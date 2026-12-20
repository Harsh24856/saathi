"""Question to answer: danger check, retrieval, grounded Claude answer, citation check."""

import json
import os
import re
import unicodedata
from functools import cache

import anthropic

from saathi.search import search

MODEL = os.getenv("SAATHI_MODEL", "claude-opus-5-5")
MIN_SCORE = 0.02  # reranker probability; off-topic questions score 0.00, real ones 0.07+
PASSAGES = 5

# Danger signs from the ANC guidelines. Matched at the start of a word on NFC text with nukta
# removed, so "तेज़" and "तेज" both match. A trailing space means whole word: "दौरा " (fit) must
# not match "दौरान" (during). Over-matching is the safe failure: it only sends a worker to refer.
DANGER = [
    # English
    "bleeding", "convulsion", "fits", "seizure", "unconscious", "blurred vision", "severe headache",
    "high bp", "high blood pressure", "high fever", "baby not moving", "not moving", "water broke",
    "leaking water", "breathless", "difficulty breathing",
    # Hindi
    "खून बह", "खून आ रहा", "खून आने", "खून आया", "खून गिर", "रक्तस्राव", "ब्लीडिंग", "दौरे", "दौरा ", "दौरा पड़", "झटके", "बेहोश", "धुंधला",
    "तेज सिरदर्द", "तेज सिर दर्द", "हाई बीपी", "बीपी ज्यादा", "बीपी बहुत", "बीपी हाई", "बीपी बढ", "तेज बुखार", "हिल नहीं",
    "पानी की थैली", "सांस फूल", "सांस लेने में",
    # Punjabi
    "ਖੂਨ ਪੈ", "ਖੂਨ ਵਗ", "ਖੂਨ ਆ ਰਿਹਾ", "ਖੂਨ ਆਉਣ", "ਖੂਨ ਆਇਆ", "ਬਲੀਡਿੰਗ", "ਦੌਰੇ", "ਦੌਰਾ ", "ਦੌਰਾ ਪੈ", "ਝਟਕੇ", "ਬੇਹੋਸ਼", "ਧੁੰਦਲਾ", "ਤੇਜ ਸਿਰਦਰਦ",
    "ਤੇਜ ਸਿਰ ਦਰਦ", "ਹਾਈ ਬੀਪੀ", "ਬੀਪੀ ਵੱਧ", "ਬੀਪੀ ਬਹੁਤ", "ਬੀਪੀ ਹਾਈ", "ਤੇਜ ਬੁਖਾਰ", "ਹਿੱਲ ਨਹੀਂ", "ਪਾਣੀ ਦੀ ਥੈਲੀ", "ਸਾਹ ਫੁੱਲ", "ਸਾਹ ਲੈਣ ਵਿੱਚ",
]

TEXT = {
    "refer": {
        "en": "Danger sign. Refer now. Call 108 for an ambulance and take her to the nearest hospital.",
        "hi": "यह खतरे का लक्षण है। तुरंत रेफर करें। 108 पर एम्बुलेंस बुलाएं और नज़दीकी अस्पताल ले जाएं।",
        "pa": "ਇਹ ਖ਼ਤਰੇ ਦੀ ਨਿਸ਼ਾਨੀ ਹੈ। ਤੁਰੰਤ ਰੈਫ਼ਰ ਕਰੋ। 108 'ਤੇ ਐਂਬੂਲੈਂਸ ਬੁਲਾਓ ਅਤੇ ਨੇੜੇ ਦੇ ਹਸਪਤਾਲ ਲੈ ਜਾਓ।",
    },
    "refuse": {
        "en": "The guidelines do not cover this. Please ask your ANM or the doctor.",
        "hi": "यह जानकारी दिशानिर्देशों में नहीं है। कृपया अपनी ANM या डॉक्टर से पूछें।",
        "pa": "ਇਹ ਜਾਣਕਾਰੀ ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼ਾਂ ਵਿੱਚ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੀ ANM ਜਾਂ ਡਾਕਟਰ ਨੂੰ ਪੁੱਛੋ।",
    },
}
LANG_NAME = {"en": "English", "hi": "Hindi (Devanagari script)", "pa": "Punjabi (Gurmukhi script)"}

SYSTEM = """You help ASHA community health workers in India with maternal health questions.

You are given numbered passages from official Ministry of Health guidelines. Rules:
- Answer only from the passages. Never add facts, doses or advice that are not in them.
- If the passages do not answer the question, set answerable to false and leave answer empty.
- If the question describes a woman who has a danger sign now (bleeding, convulsions, high blood
  pressure, severe headache or blurred vision, high fever, severe pain, leaking water, the baby not
  moving, breathlessness, unconsciousness), set danger to true.
- Write the answer in the language you are told, in plain words a health worker uses, at most three
  short sentences. It will be read aloud, so no lists, no markdown and no passage numbers in the text.
- Put the numbers of the passages you used in cited."""

SCHEMA = {
    "type": "object",
    "properties": {
        "danger": {"type": "boolean"},
        "answerable": {"type": "boolean"},
        "answer": {"type": "string"},
        "cited": {"type": "array", "items": {"type": "integer"}},
    },
    "required": ["danger", "answerable", "answer", "cited"],
    "additionalProperties": False,
}


def _norm(s: str) -> str:
    return unicodedata.normalize("NFC", s).replace("\u093c", "").replace("\u0a3c", "").lower()


def lang_of(q: str) -> str:
    if re.search(r"[\u0a00-\u0a7f]", q):
        return "pa"
    if re.search(r"[\u0900-\u097f]", q):
        return "hi"
    return "en"


def is_danger(q: str) -> bool:
    words = " " + re.sub(r"[^\w\u0900-\u0a7f]+", " ", _norm(q)) + " "
    return any(" " + _norm(k) in words for k in DANGER)


@cache
def _client() -> anthropic.Anthropic:
    return anthropic.Anthropic()


def claude(q: str, lang: str, hits: list[dict]) -> dict:
    passages = "\n\n".join(
        f"[{i}] ({h['title']}, page {h['page']})\n{h['text']}" for i, h in enumerate(hits, 1)
    )
    response = _client().beta.messages.create(
        model=MODEL,
        max_tokens=4000,
        system=[{"type": "text", "text": SYSTEM, "cache_control": {"type": "ephemeral"}}],
        messages=[{
            "role": "user",
            "content": f"Passages:\n\n{passages}\n\nAnswer in {LANG_NAME[lang]}.\n\nQuestion: {q}",
        }],
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )
    if response.stop_reason in ("refusal", "max_tokens"):
        return {"danger": False, "answerable": False, "answer": "", "cited": []}
    return json.loads(next(b.text for b in response.content if b.type == "text"))


def ask(q: str, conn, district: str | None = None, llm=claude) -> dict:
    lang = lang_of(q)
    if is_danger(q):
        return _refer(lang, conn, district)

    hits = search(q, PASSAGES, conn)
    if not hits or hits[0].get("score", 1.0) < MIN_SCORE:
        return _log(conn, district, {"kind": "refuse", "lang": lang, "text": TEXT["refuse"][lang]})

    out = llm(q, lang, hits)
    if out["danger"]:
        return _refer(lang, conn, district)
    cited = sorted(set(out["cited"]))
    # Citation check: an answer must cite, and only passages it was given.
    if not out["answerable"] or not out["answer"].strip() or not cited or not all(1 <= n <= len(hits) for n in cited):
        return _log(conn, district, {"kind": "refuse", "lang": lang, "text": TEXT["refuse"][lang]})
    citations = [{k: hits[n - 1][k] for k in ("file", "title", "page", "text")} for n in cited]
    return _log(conn, district, {"kind": "answer", "lang": lang, "text": out["answer"].strip(), "citations": citations})


def _refer(lang: str, conn, district: str | None) -> dict:
    row = district and conn.execute(
        "select name, phone from facilities where district = %s order by level desc limit 1", (district,)
    ).fetchone()
    facility = {"name": row[0], "phone": row[1]} if row else None
    return _log(conn, district, {"kind": "refer", "lang": lang, "text": TEXT["refer"][lang], "facility": facility})


def _log(conn, district: str | None, result: dict) -> dict:
    """Usage for the supervisor view. No question text is stored: only what kind of answer,
    in which language and district, and the first cited page (the topic)."""
    top = (result.get("citations") or [{}])[0]
    conn.execute(
        "insert into events (district, lang, kind, file, page) values (%s, %s, %s, %s, %s)",
        (district, result["lang"], result["kind"], top.get("file"), top.get("page")),
    )
    conn.commit()
    return result
