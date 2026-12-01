import time

import httpx
import pytest

from lysis.ingestion.github_client import GitHubClient, RateLimitError


def make_client(handler, tmp_path):
    http = httpx.Client(transport=httpx.MockTransport(handler), base_url="https://api.github.com")
    return GitHubClient(token="x", cache_dir=tmp_path, client=http)


def test_etag_cache_serves_304(tmp_path):
    seen = []

    def handler(request):
        etag = request.headers.get("If-None-Match")
        seen.append(etag)
        if etag == '"abc"':
            return httpx.Response(304)
        return httpx.Response(200, json=[{"number": 1}], headers={"ETag": '"abc"'})

    gh = make_client(handler, tmp_path)
    assert gh.get("/repos/o/r/issues") == [{"number": 1}]
    assert gh.get("/repos/o/r/issues") == [{"number": 1}]
    assert seen == [None, '"abc"']


def test_retries_after_rate_limit(tmp_path):
    responses = [
        httpx.Response(403, headers={"X-RateLimit-Remaining": "0", "Retry-After": "0"}),
        httpx.Response(200, json=[{"number": 2}]),
    ]
    gh = make_client(lambda request: responses.pop(0), tmp_path)
    assert gh.get("/x") == [{"number": 2}]


def test_list_issues_skips_prs(tmp_path):
    data = [{"number": 1}, {"number": 2, "pull_request": {}}]
    gh = make_client(lambda request: httpx.Response(200, json=data), tmp_path)
    assert gh.list_issues("o", "r") == [{"number": 1}]
    
def test_get_retries_on_network_error(tmp_path, monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)
    calls = []

    def handler(request):
        calls.append(1)
        if len(calls) == 1:
            raise httpx.ReadError("boom")
        return httpx.Response(200, json={"ok": 1})

    http = httpx.Client(transport=httpx.MockTransport(handler), base_url="https://api.github.com")
    gh = GitHubClient(token="x", cache_dir=tmp_path, client=http)
    assert gh.get("/x") == {"ok": 1}
    
def test_retries_on_502(tmp_path, monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)
    responses = [httpx.Response(502), httpx.Response(200, json=[{"number": 3}])]
    gh = make_client(lambda request: responses.pop(0), tmp_path)
    assert gh.get("/x") == [{"number": 3}]


def test_cache_first_skips_network(tmp_path):
    ok = httpx.MockTransport(lambda r: httpx.Response(200, json=[1], headers={"ETag": "x"}))
    gh = GitHubClient(token="x", cache_dir=tmp_path, client=httpx.Client(transport=ok, base_url="https://api.github.com"))
    assert gh.get("/x") == [1]

    def boom(request):
        raise AssertionError("network used")

    gh.http = httpx.Client(transport=httpx.MockTransport(boom), base_url="https://api.github.com")
    assert gh.get("/x", cache_first=True) == [1]
    

def test_wait_respects_deadline(tmp_path):
    gh = GitHubClient(token="x", cache_dir=tmp_path, client=httpx.Client(base_url="https://api.github.com"))
    gh.deadline = time.monotonic() + 10
    with pytest.raises(RateLimitError):
        gh._wait(httpx.Response(403, headers={"Retry-After": "60"}))

    
