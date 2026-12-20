"""Ingest guideline PDFs: uv run python -m saathi.ingest data/guidelines/*.pdf"""

import re
import sys
from collections.abc import Iterator
from pathlib import Path

import pypdfium2 as pdfium

from saathi.search import connect, embed


def clean(text: str) -> str:
    """Drop control-char bullets and rejoin words split at fi/fl ligatures ("identifi cation")."""
    text = re.sub(r"[\x00-\x08\x0b-\x1f]", " ", text)
    return re.sub(r"(fi|fl) (?=[a-z])", r"\1", text)


def chunk_pages(pages: list[str], size: int = 120, overlap: int = 30) -> Iterator[tuple[int, str]]:
    """Split each page into word windows. Yields (1-based page, text). Never crosses a page."""
    step = size - overlap
    for page_no, text in enumerate(pages, 1):
        words = text.split()
        for start in range(0, max(len(words) - overlap, 1), step):
            if piece := words[start : start + size]:
                yield page_no, " ".join(piece)


def ingest(path: Path, conn) -> int:
    # pdfium, not pypdf: pypdf hits its stream limit on the 2010 ANC guidelines.
    # Page numbers are PDF page indexes (1-based), matching the rendered page image.
    pdf = pdfium.PdfDocument(path)
    pages = [clean(pdf[i].get_textpage().get_text_bounded()) for i in range(len(pdf))]
    chunks = list(chunk_pages(pages))
    if not chunks:
        raise ValueError(f"{path.name}: no text found (scanned PDF? run OCR first)")
    title = pdf.get_metadata_dict().get("Title") or path.stem
    vectors = embed([t for _, t in chunks], "passage")

    with conn.transaction():
        conn.execute("delete from documents where file = %s", (path.name,))  # re-ingest replaces
        doc_id = conn.execute(
            "insert into documents (file, title) values (%s, %s) returning id", (path.name, title)
        ).fetchone()[0]
        with conn.cursor() as cur:
            cur.executemany(
                "insert into chunks (doc_id, page, text, embedding) values (%s, %s, %s, %s)",
                [(doc_id, page, text, vec) for (page, text), vec in zip(chunks, vectors)],
            )
    return len(chunks)


def main(paths: list[str]) -> None:
    conn = connect()
    conn.execute((Path(__file__).parent / "schema.sql").read_text())
    conn.commit()
    for p in map(Path, paths):
        print(f"{p.name}: {ingest(p, conn)} chunks")


if __name__ == "__main__":
    main(sys.argv[1:])
