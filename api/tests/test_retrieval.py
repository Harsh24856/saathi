from saathi.evaluate import passed
from saathi.ingest import chunk_pages
from saathi.search import rrf


def test_chunks_stay_on_their_page():
    pages = [" ".join(f"a{i}" for i in range(200)), "", "short page"]
    chunks = list(chunk_pages(pages, size=120, overlap=30))
    assert [p for p, _ in chunks] == [1, 1, 3]  # empty page 2 yields nothing
    first, second = chunks[0][1].split(), chunks[1][1].split()
    assert len(first) == 120 and first[0] == "a0"
    assert second[0] == "a90" and second[-1] == "a199"  # 30-word overlap, ends at page end
    assert chunks[2] == (3, "short page")


def test_rrf_rewards_agreement():
    # 2 is mid-ranked in both lists; agreement beats a single top rank.
    assert rrf([1, 2, 3], [4, 2, 5])[0] == 2
    assert set(rrf([1], [])) == {1}
    assert rrf([], []) == []


def test_eval_pass_needs_file_and_page():
    hits = [{"file": "anc.pdf", "page": 12}]
    assert passed(hits, [["other.pdf", 1], ["anc.pdf", 12]])
    assert not passed(hits, [["other.pdf", 12]])
    assert not passed(hits, [["anc.pdf", 14]])


def test_clean_rejoins_ligatures_only_before_lowercase():
    from saathi.ingest import clean

    assert clean("identifi cation of\x02 fl uid") == "identification of  fluid"
    assert clean("wifi Network") == "wifi Network"
