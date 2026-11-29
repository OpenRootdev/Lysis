
"""FastAPI backend: uvicorn lysis.api:app --reload"""
import json
import os
from functools import lru_cache
from typing import Annotated, Any, Literal

import httpx
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse, StreamingResponse
from pydantic import BaseModel, Field

from lysis.catalog import load_catalog
from lysis.cli import rank_repo
from lysis.diagram import generate_diagram
from lysis.explain import explain_issue
from lysis.feedback import log_feedback
from lysis.ingestion.github_client import GitHubClient, RateLimitError
from lysis.limits import SlidingWindow, TTLCache
from lysis.models.artifact import load_meta, load_model

load_dotenv()
app = FastAPI(title="Lysis", version="0.1.0")
ORIGINS = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_methods=["GET", "HEAD", "POST"],
    allow_headers=["*"],
)

@app.middleware("http")
async def security_headers(request: Request, call_next):
    resp = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "no-referrer"
    resp.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    resp.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
    if not request.url.path.startswith(("/docs", "/openapi", "/redoc")):
        resp.headers["Content-Security-Policy"] = (
            "default-src 'none'; frame-ancestors 'none'"
        )
    return resp

REPO = r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$"
PER_IP = SlidingWindow(int(os.getenv("RATE_PER_IP", "30")))
GLOBAL = SlidingWindow(int(os.getenv("RATE_GLOBAL", "300")))
CACHE = TTLCache(ttl=600)
FEEDBACK = SlidingWindow(int(os.getenv("RATE_FEEDBACK", "60")))
REPOS = SlidingWindow(int(os.getenv("RATE_REPOS", "120")))
DIAGRAM_REQ = SlidingWindow(int(os.getenv("RATE_DIAGRAM_REQ", "20")))
DIAGRAM_PER_IP = SlidingWindow(int(os.getenv("RATE_DIAGRAM_PER_IP", "5")))
DIAGRAM_GLOBAL = SlidingWindow(int(os.getenv("RATE_DIAGRAM_GLOBAL", "30")))


class Vote(BaseModel):
    repo: str = Field(pattern=REPO)
    issue_number: int = Field(ge=1)
    score: float = Field(ge=0, le=1)
    helpful: bool
    model_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")


def client_ip(request: Request):
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"

def limit_ip(request: Request):
    if not PER_IP.allow(client_ip(request)):
        raise HTTPException(
            429, "Too many requests, try again later.", headers={"Retry-After": "60"}
        )

def limit_feedback(request: Request):
    if not FEEDBACK.allow(client_ip(request)):
        raise HTTPException(
            429, "Too many votes, try again later.", headers={"Retry-After": "60"}
        )

def limit_repos(request: Request):
    if not REPOS.allow(client_ip(request)):
        raise HTTPException(
            429, "Too many requests, try again later.", headers={"Retry-After": "60"}
        )


@lru_cache(maxsize=1)
def _catalog():
    return load_catalog()


def get_catalog():
    try:
        return _catalog()
    except FileNotFoundError as e:
        raise HTTPException(503, "Catalog not available") from e
        
@lru_cache(maxsize=1)
def _model():
    return load_model(), load_meta()


def get_model():
    return _model()


def get_gh():
    return GitHubClient()


@app.api_route("/health", methods=["GET", "HEAD"])
def health():
    return {"status": "ok"}


@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse("/docs")


@app.get("/model")
def model_info(m: Annotated[Any, Depends(get_model)]):
    return m[1]


@app.get("/rank", dependencies=[Depends(limit_ip)])
def rank(
    repo: Annotated[str, Query(pattern=REPO)],
    gh: Annotated[Any, Depends(get_gh)],
    m: Annotated[Any, Depends(get_model)],
    top: Annotated[int, Query(ge=1, le=30)] = 10,
    explain: bool = False,
    insights: bool = False,
):
    key = (repo.lower(), top, explain, insights)
    cached = CACHE.get(key)
    if cached is not None:
        return cached
    if not GLOBAL.allow("all"):
        raise HTTPException(
            429, "The service is busy, try again in a few minutes.", headers={"Retry-After": "300"}
        )
    try:
        out = rank_repo(gh, repo, m[0], top, insights=insights)
    except RateLimitError as e:
        raise HTTPException(
            429, "GitHub rate limit reached, try again later.", headers={"Retry-After": "300"}
        ) from e
    except httpx.HTTPStatusError as e:
        code = 404 if e.response.status_code == 404 else 502
        raise HTTPException(code, f"GitHub error {e.response.status_code}") from e
    except httpx.HTTPError as e:
        raise HTTPException(502, "GitHub unreachable") from e
    rows = out.drop(columns=["body"]).to_dict("records")
    ins = out.attrs.get("insights")
    if ins:
        for row, d in zip(rows, ins.pop("drivers")):
            row["drivers"] = d
    if explain:
        for row, body in zip(rows[:5], out["body"].tolist(), strict=False):
            row["why"] = explain_issue(row["full_title"], body)
    result = {"repo": repo, "model_date": m[1]["trained_at"][:10], "issues": rows}
    if ins:
        result["insights"] = ins
    CACHE.set(key, result)
    return result

@app.post("/feedback", status_code=201, dependencies=[Depends(limit_feedback)])
def feedback(vote: Vote):
    ok = log_feedback(
        vote.repo, vote.issue_number, vote.score, vote.helpful, vote.model_date
    )
    if not ok:
        raise HTTPException(502, "Could not save feedback")
    return {"saved": True}


@app.get("/repos/meta", dependencies=[Depends(limit_repos)])
def repos_meta(cat: Annotated[Any, Depends(get_catalog)]):
    langs = sorted({r["language"] for r in cat["repos"] if r["language"]})
    return {**cat["meta"], "languages": langs, "levels": ["beginner", "intermediate", "advanced"]}


@app.get("/repos", dependencies=[Depends(limit_repos)])
def repos(
    cat: Annotated[Any, Depends(get_catalog)],
    language: Annotated[str | None, Query(pattern=r"^[a-z0-9+#.-]{1,30}$")] = None,
    level: Literal["beginner", "intermediate", "advanced"] | None = None,
    top: Annotated[int, Query(ge=1, le=50)] = 20,
    active_only: bool = True,
):
    rows = [
        r
        for r in cat["repos"]
        if (language is None or r["language"] == language)
        and (level is None or r["level"] == level)
        and (r["active"] or not active_only)
    ]
    return {"model_date": cat["meta"]["model_date"], "total": len(rows), "repos": rows[:top]}



def limit_diagram(request: Request):
    if not DIAGRAM_REQ.allow(client_ip(request)):
        raise HTTPException(
            429, "Too many requests, try again later.", headers={"Retry-After": "60"}
        )


@app.get("/diagram", dependencies=[Depends(limit_diagram)])
def diagram(
    request: Request,
    repo: Annotated[str, Query(pattern=REPO)],
    gh: Annotated[Any, Depends(get_gh)],
):
    ip = client_ip(request)

    def budget():
        return DIAGRAM_PER_IP.allow(ip) and DIAGRAM_GLOBAL.allow("all")

    def stream():
        for event in generate_diagram(gh, repo, budget):
            yield json.dumps(event) + "\n"

    return StreamingResponse(
        stream(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )
