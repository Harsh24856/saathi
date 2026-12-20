import threading
from contextlib import closing
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field

from saathi import answer, speech
from saathi.search import connect, search

app = FastAPI(title="Saathi")
GUIDELINES = Path(__file__).parent.parent / "data" / "guidelines"
PAGES = Path(__file__).parent.parent / "data" / "pages"
MAX_AUDIO = 5 * 1024 * 1024  # about 5 minutes of opus; questions are seconds long
Lang = Literal["hi", "pa", "en"]
# ponytail: one lock for all model calls (torch on MPS is not safe across threads); a model server
# per process or a queue when one machine serves many workers.
models = threading.Lock()


class Question(BaseModel):
    q: str = Field(min_length=2, max_length=500)
    district: str | None = Field(default=None, max_length=60)


@app.post("/ask")
def ask_route(body: Question):
    with closing(connect()) as conn, models:
        try:
            return answer.ask(body.q, conn, body.district)
        except answer.anthropic.APIError as e:  # network, auth, rate limit: the app shows a retry
            raise HTTPException(503, f"Answer service unavailable: {type(e).__name__}") from e


@app.get("/search")
def search_route(q: str = Query(min_length=2, max_length=500), k: int = Query(5, ge=1, le=20)):
    with closing(connect()) as conn, models:
        return search(q, k, conn)


@app.post("/transcribe")
async def transcribe_route(request: Request, lang: Lang):
    audio = await request.body()
    if not 0 < len(audio) <= MAX_AUDIO:
        raise HTTPException(413, "Audio must be between 1 byte and 5 MB")
    with models:
        try:
            return {"text": speech.transcribe(audio, lang)}
        except ValueError as e:  # ffmpeg could not decode it
            raise HTTPException(400, "Could not read the audio") from e


@app.get("/speak")
def speak_route(text: str = Query(min_length=1, max_length=600), lang: Lang = "hi"):
    # GET, so the service worker can cache the last answers' audio for offline replay.
    with models:
        wav = speech.speak(text, lang)
    return Response(wav, media_type="audio/wav", headers={"Cache-Control": "public, max-age=604800"})


def _known_page(file: str, page: int) -> None:
    """404 unless file and page belong to an ingested document. Also rules out path tricks."""
    with closing(connect()) as conn:
        known = conn.execute(
            "select 1 from chunks c join documents d on d.id = c.doc_id where d.file = %s and c.page = %s limit 1",
            (file, page),
        ).fetchone()
    if not known:
        raise HTTPException(404)


@app.get("/pages/{file}/{page}.webp")
def page_image(file: str, page: int):
    """A guideline page as an image, rendered once and kept on disk."""
    _known_page(file, page)
    out = PAGES / file / f"{page}.webp"
    if not out.exists():
        import pypdfium2 as pdfium

        out.parent.mkdir(parents=True, exist_ok=True)
        pdf = pdfium.PdfDocument(GUIDELINES / file)
        pdf[page - 1].render(scale=1.6).to_pil().save(out, "WEBP", quality=70)
    return Response(out.read_bytes(), media_type="image/webp", headers={"Cache-Control": "public, max-age=31536000, immutable"})


@app.get("/stats")
def stats(days: int = Query(30, ge=1, le=365)):
    """Supervisor view, from logged usage only."""
    with closing(connect()) as conn:
        districts = conn.execute(
            """select district, count(*) filter (where kind = 'refer'), count(*) filter (where kind = 'answer'),
                      count(*) filter (where kind = 'refuse')
               from events where at > now() - make_interval(days => %s) and district is not null
               group by district order by 2 desc, 3 desc""",
            (days,),
        ).fetchall()
        topics = conn.execute(
            """select e.file, e.page, d.title, count(*),
                      (select left(c.text, 160) from chunks c where c.doc_id = d.id and c.page = e.page order by c.id limit 1)
               from events e join documents d on d.file = e.file
               where e.kind = 'answer' and e.at > now() - make_interval(days => %s)
               group by e.file, e.page, d.title, d.id order by 4 desc limit 8""",
            (days,),
        ).fetchall()
    return {
        "days": days,
        "districts": [{"district": d, "refer": r, "answer": a, "refuse": f} for d, r, a, f in districts],
        "topics": [{"file": f, "page": p, "title": t, "count": n, "snippet": s} for f, p, t, n, s in topics],
    }


@app.get("/locate")
def locate(file: str, page: int, text: str = Query(min_length=10, max_length=300)):
    """Where a cited passage sits on its page, as fractions of the page (top-left origin)."""
    import pypdfium2 as pdfium

    _known_page(file, page)
    pdf_page = pdfium.PdfDocument(GUIDELINES / file)[page - 1]
    tp = pdf_page.get_textpage()
    width, height = pdf_page.get_size()
    words = text.split()
    # Chunk text was cleaned and re-spaced, so try a few short runs of words until one is found.
    for start in (0, 8, 16, 24):
        found = tp.search(" ".join(words[start : start + 5]), match_case=False).get_next()
        if found:
            first = found[0]
            boxes = [tp.get_charbox(i) for i in range(first, min(first + 400, tp.count_chars()))]
            left, bottom = min(b[0] for b in boxes), min(b[1] for b in boxes)
            right, top = max(b[2] for b in boxes), max(b[3] for b in boxes)
            return {"x": left / width, "y": 1 - top / height, "w": (right - left) / width, "h": (top - bottom) / height}
    raise HTTPException(404, "Passage not found on page")
