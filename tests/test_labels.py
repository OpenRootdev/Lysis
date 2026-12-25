import pytest

from lysis.features.labels import linked_issues


def test_linked_issues():
    pr = {"body": "Fixes #12 and closes: #34. See #99."}
    assert linked_issues(pr) == {12, 34}


@pytest.mark.parametrize("body", ["closes #42", "fixes #42", "Resolved: #42"])
def test_linked_issues_recognizes_closing_keywords(body):
    assert linked_issues({"body": body}) == {42}


@pytest.mark.parametrize("pr", [{}, {"body": None}, {"body": ""}, {"body": "Related to #42."}])
def test_linked_issues_without_a_closing_reference(pr):
    assert linked_issues(pr) == set()
