"""Export the ingested guidelines for the Vercel build of the web app.

Writes, under ../web:
  public/pages/<file>/<page>.webp  every guideline page as an image (served as static files)
  data/seed.json.gz                documents and chunks with embeddings and the passage box on the page

Run after ingest: uv run python -m saathi.export
"""

import gzip
import json
from pathlib import Path

import pypdfium2 as pdfium

from saathi.main import GUIDELINES
from saathi.search import connect

WEB = Path(__file__).resolve().parents[2] / "web"


def passage_box(textpage, size, text: str):
    """Where a chunk sits on its page, as fractions of the page (top-left origin), or None."""
    width, height = size
    words = text.split()
    # Chunk text was cleaned and re-spaced, so try a few short runs of words until one is found.
    for start in (0, 8, 16, 24):
        found = textpage.search(" ".join(words[start : start + 5]), match_case=False).get_next()
        if found:
            first = found[0]
            boxes = [textpage.get_charbox(i) for i in range(first, min(first + 400, textpage.count_chars()))]
            left, bottom = min(b[0] for b in boxes), min(b[1] for b in boxes)
            right, top = max(b[2] for b in boxes), max(b[3] for b in boxes)
            return [round(v, 4) for v in (left / width, 1 - top / height, (right - left) / width, (top - bottom) / height)]
    return None


def main() -> None:
    conn = connect()
    docs = conn.execute("select id, file, title from documents order by id").fetchall()
    out = {"documents": [], "chunks": []}
    for doc_id, file, title in docs:
        out["documents"].append({"file": file, "title": title})
        pdf = pdfium.PdfDocument(GUIDELINES / file)
        rows = conn.execute("select page, text, embedding from chunks where doc_id = %s order by id", (doc_id,)).fetchall()
        pages_dir = WEB / "public" / "pages" / file
        pages_dir.mkdir(parents=True, exist_ok=True)
        cache = {}
        for page, text, embedding in rows:
            if page not in cache:
                p = pdf[page - 1]
                p.render(scale=1.6).to_pil().save(pages_dir / f"{page}.webp", "WEBP", quality=70)
                cache[page] = (p.get_textpage(), p.get_size())
            tp, size = cache[page]
            out["chunks"].append({
                "file": file, "page": page, "text": text,
                "embedding": [round(float(x), 5) for x in embedding.to_list()],
                "box": passage_box(tp, size, text),
            })
        print(file, len(rows), "chunks,", len(cache), "pages")
    target = WEB / "data" / "seed.json.gz"
    target.parent.mkdir(exist_ok=True)
    with gzip.open(target, "wt", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    print("wrote", target, target.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
