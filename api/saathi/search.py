"""Hybrid retrieval: Postgres full-text + pgvector, fused with RRF, then reranked."""

import os
from functools import cache

import psycopg
from pgvector.psycopg import register_vector

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://localhost:5433/saathi")  # PostgreSQL 18: pgvector bottle needs 18+
EMBED_MODEL = os.getenv("SAATHI_EMBED_MODEL", "intfloat/multilingual-e5-small")
RERANK_MODEL = os.getenv("SAATHI_RERANK_MODEL", "BAAI/bge-reranker-v2-m3")  # "" turns reranking off
CANDIDATES = 30  # per retriever
RERANK_TOP = 30  # fused hits the cross-encoder scores. 15 halves query time but drops Punjabi recall to 0.71


def connect() -> psycopg.Connection:
    conn = psycopg.connect(DATABASE_URL)
    register_vector(conn)
    return conn


@cache
def _embedder():
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(EMBED_MODEL)


@cache
def _reranker():
    from sentence_transformers import CrossEncoder

    return CrossEncoder(RERANK_MODEL, max_length=256)  # chunks are ~120 words


def embed(texts: list[str], kind: str):
    """kind is "query" or "passage": e5 models need that prefix."""
    return _embedder().encode([f"{kind}: {t}" for t in texts], normalize_embeddings=True)


def rrf(*rankings: list[int], k: int = 60) -> list[int]:
    """Reciprocal rank fusion of ranked id lists, best first."""
    scores: dict[int, float] = {}
    for ranking in rankings:
        for rank, id_ in enumerate(ranking):
            scores[id_] = scores.get(id_, 0.0) + 1.0 / (k + rank + 1)
    return sorted(scores, key=lambda i: -scores[i])


def search(q: str, k: int = 5, conn: psycopg.Connection | None = None) -> list[dict]:
    conn = conn or connect()
    # OR the words: questions are long and AND would match almost nothing.
    keyword = [r[0] for r in conn.execute(
        """select c.id from chunks c,
                  to_tsquery('simple', replace(plainto_tsquery('simple', %s)::text, '&', '|')) q
           where c.tsv @@ q order by ts_rank_cd(c.tsv, q) desc limit %s""",
        (q, CANDIDATES),
    )]
    vector = [r[0] for r in conn.execute(
        "select id from chunks order by embedding <=> %s limit %s",
        (embed([q], "query")[0], CANDIDATES),
    )]
    ids = rrf(keyword, vector)[:RERANK_TOP if RERANK_MODEL else k]
    if not ids:
        return []

    rows = {r[0]: r for r in conn.execute(
        """select c.id, c.text, c.page, d.file, d.title
           from chunks c join documents d on d.id = c.doc_id where c.id = any(%s)""",
        (ids,),
    )}
    hits = [{"id": i, "text": rows[i][1], "page": rows[i][2], "file": rows[i][3], "title": rows[i][4]} for i in ids]

    if RERANK_MODEL:
        scores = _reranker().predict([(q, h["text"]) for h in hits])
        for h, s in zip(hits, scores):
            h["score"] = float(s)
        hits.sort(key=lambda h: -h["score"])
    return hits[:k]
