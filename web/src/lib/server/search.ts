import { db } from "./db";
import { embedQuery } from "./embed";

const CANDIDATES = 30;

export type Hit = { id: number; text: string; page: number; file: string; title: string; box: number[] | null };

/** Reciprocal rank fusion of several rankings of ids. */
export function rrf(rankings: number[][], k = 60): number[] {
  const score = new Map<number, number>();
  for (const ranking of rankings) ranking.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + 1 / (k + i + 1)));
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** Hybrid search: keyword (Postgres full text, words ORed) and meaning (pgvector), fused.
 *  No reranker on Vercel (it needs PyTorch), so `similarity` of the closest chunk decides refusals. */
export async function search(q: string, k: number): Promise<{ hits: Hit[]; similarity: number }> {
  const sql = db();
  const vector = `[${(await embedQuery(q)).join(",")}]`;
  const [keyword, nearest] = await Promise.all([
    sql.query(
      `select c.id from chunks c, to_tsquery('simple', replace(plainto_tsquery('simple', $1)::text, '&', '|')) q
       where c.tsv @@ q order by ts_rank_cd(c.tsv, q) desc limit $2`,
      [q, CANDIDATES],
    ),
    sql.query(`select id, 1 - (embedding <=> $1::vector) as sim from chunks order by embedding <=> $1::vector limit $2`, [vector, CANDIDATES]),
  ]);
  const ids = rrf([keyword.map((r) => r.id), nearest.map((r) => r.id)]).slice(0, k);
  if (!ids.length) return { hits: [], similarity: 0 };
  const rows = await sql.query(
    `select c.id, c.text, c.page, c.box, d.file, d.title from chunks c join documents d on d.id = c.doc_id where c.id = any($1)`,
    [ids],
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  return { hits: ids.map((id) => byId.get(id) as Hit), similarity: Number(nearest[0]?.sim ?? 0) };
}
