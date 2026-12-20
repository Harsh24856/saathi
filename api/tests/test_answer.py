import pytest

from saathi import answer

HIT = {"file": "anc.pdf", "title": "ANC", "page": 37, "text": "IFA for 100 days", "score": 0.7}


class FakeConn:
    """Records event inserts; no facilities."""

    def __init__(self):
        self.events = []

    def execute(self, sql, args=()):
        if sql.startswith("insert into events"):
            self.events.append(args)
        return self

    def fetchone(self):
        return None

    def commit(self):
        pass


@pytest.fixture
def conn(monkeypatch):
    monkeypatch.setattr(answer, "search", lambda q, k, c: [HIT])
    return FakeConn()


def llm(**out):
    base = {"danger": False, "answerable": True, "answer": "Take it daily.", "cited": [1]}
    return lambda q, lang, hits: base | out


@pytest.mark.parametrize("q", [
    "ਗਰਭਵਤੀ ਔਰਤ ਨੂੰ ਬਹੁਤ ਖੂਨ ਪੈ ਰਿਹਾ ਹੈ, ਕੀ ਕਰੀਏ?",
    "गर्भवती महिला को दौरे पड़ रहे हैं, क्या करें?",
    "उसे तेज़ सिरदर्द और धुंधला दिख रहा है",  # nukta form still matches "तेज"
    "She has heavy BLEEDING",
])
def test_danger_signs_refer_without_calling_claude(conn, q):
    def boom(*_):
        raise AssertionError("Claude must not be called for a danger sign")

    assert answer.ask(q, conn, llm=boom)["kind"] == "refer"


@pytest.mark.parametrize("q", ["खून की कमी (एनीमिया) की जांच कैसे करें?", "How is blood pressure measured?"])
def test_anaemia_and_routine_bp_questions_are_not_danger(q):
    assert not answer.is_danger(q)


def test_language_follows_script():
    assert answer.lang_of("ਗਰਭ") == "pa" and answer.lang_of("गर्भ") == "hi" and answer.lang_of("pregnancy") == "en"


def test_grounded_answer_keeps_citation_and_logs_topic(conn):
    out = answer.ask("How long is IFA given?", conn, district="Moga", llm=llm())
    assert out["kind"] == "answer" and out["citations"][0]["page"] == 37
    assert conn.events == [("Moga", "en", "answer", "anc.pdf", 37)]


@pytest.mark.parametrize("bad", [
    {"cited": []},              # no citation
    {"cited": [2]},             # cites a passage it was not given
    {"answerable": False},
    {"answer": "  "},
])
def test_uncited_or_unanswerable_is_refused(conn, bad):
    assert answer.ask("How long is IFA given?", conn, llm=llm(**bad))["kind"] == "refuse"


def test_model_danger_flag_refers(conn):
    assert answer.ask("She feels very unwell today", conn, llm=llm(danger=True))["kind"] == "refer"


def test_low_retrieval_score_refuses_before_claude(conn, monkeypatch):
    monkeypatch.setattr(answer, "search", lambda q, k, c: [HIT | {"score": 0.0}])
    assert answer.ask("मेरे फोन का रिचार्ज कैसे करूं?", conn, llm=None)["kind"] == "refuse"


@pytest.mark.parametrize("q", [
    "ਗਰਭ ਦੌਰਾਨ ਕਿੰਨੀ ਵਾਰ ਜਾਂਚ ਕਰਵਾਉਣੀ ਚਾਹੀਦੀ ਹੈ?",   # ਦੌਰਾਨ = during, not ਦੌਰਾ = fit
    "गर्भावस्था के दौरान आयरन क्यों?",
    "क्या खून आयरन से बढ़ता है?",
    "What are the benefits of IFA?",
])
def test_word_start_matching_avoids_false_danger(q):
    assert not answer.is_danger(q)


def test_punjabi_transcript_in_devanagari_becomes_gurmukhi():
    from saathi.answer import is_danger
    from saathi.speech import to_gurmukhi

    assert to_gurmukhi("गर्भवती औरत नूं खून आ रिहा है।") == "ਗਰ੍ਭਵਤੀ ਔਰਤ ਨੂਂ ਖੂਨ ਆ ਰਿਹਾ ਹੈ।"
    assert is_danger(to_gurmukhi("बहुत खून आ रिहा है"))
