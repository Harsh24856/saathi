import { db } from "@/lib/server/db";

/** Supervisor view, from logged usage only. */
export async function GET(request: Request) {
  const days = Math.min(365, Math.max(1, Number(new URL(request.url).searchParams.get("days")) || 30));
  const sql = db();
  const [districts, topics, [totals]] = await Promise.all([
    sql.query(
      `select district, count(*) filter (where kind = 'refer')::int as refer, count(*) filter (where kind = 'answer')::int as answer,
              count(*) filter (where kind = 'refuse')::int as refuse
       from events where at > now() - make_interval(days => $1) and district is not null
       group by district order by 2 desc, 3 desc`,
      [days],
    ),
    sql.query(
      `select e.file, e.page, d.title, count(*)::int as count,
              (select left(c.text, 160) from chunks c where c.doc_id = d.id and c.page = e.page order by c.id limit 1) as snippet
       from events e join documents d on d.file = e.file
       where e.kind = 'answer' and e.at > now() - make_interval(days => $1)
       group by e.file, e.page, d.title, d.id order by 4 desc limit 8`,
      [days],
    ),
    // All events, with or without a district, so "All districts" matches what was asked.
    sql.query(
      `select count(*) filter (where kind = 'refer')::int as refer, count(*) filter (where kind = 'answer')::int as answer,
              count(*) filter (where kind = 'refuse')::int as refuse
       from events where at > now() - make_interval(days => $1)`,
      [days],
    ),
  ]);
  return Response.json({ days, districts, topics, totals }, { headers: { "Cache-Control": "no-store" } });
}
