// Build step: create the schema in Neon and load the guideline index once (from data/seed.json.gz,
// written by `uv run python -m saathi.export`). Safe to run on every build; it loads only an empty database.
import { neon } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const url = process.env.DATABASE_URL;
if (!url) {
  console.warn("seed: DATABASE_URL not set, skipping");
  process.exit(0);
}
const sql = neon(url);
const schema = [
  "create extension if not exists vector",
  "create table if not exists documents (id serial primary key, file text unique not null, title text not null)",
  `create table if not exists chunks (id serial primary key, doc_id int not null references documents on delete cascade, page int not null,
     text text not null, tsv tsvector generated always as (to_tsvector('simple', text)) stored, embedding vector(384) not null, box jsonb)`,
  "create index if not exists chunks_tsv on chunks using gin (tsv)",
  "create index if not exists chunks_embedding on chunks using hnsw (embedding vector_cosine_ops)",
  "create table if not exists facilities (id serial primary key, district text not null, name text not null, phone text, level int not null default 1)",
  `create table if not exists events (id bigserial primary key, at timestamptz not null default now(), district text, lang text not null,
     kind text not null check (kind in ('answer','refer','refuse')), file text, page int)`,
  "create index if not exists events_at on events (at)",
];
for (const statement of schema) await sql.query(statement);

const [{ n }] = await sql.query("select count(*)::int as n from chunks");
if (n > 0) {
  console.log(`seed: ${n} chunks already loaded`);
  process.exit(0);
}
const data = JSON.parse(gunzipSync(readFileSync(new URL("../data/seed.json.gz", import.meta.url))).toString());
for (const doc of data.documents) {
  const [{ id }] = await sql.query("insert into documents (file, title) values ($1, $2) returning id", [doc.file, doc.title]);
  const chunks = data.chunks.filter((c) => c.file === doc.file).map((c) => ({ ...c, embedding: `[${c.embedding.join(",")}]` }));
  for (let i = 0; i < chunks.length; i += 100) {
    await sql.query(
      `insert into chunks (doc_id, page, text, embedding, box)
       select $1, x.page, x.text, x.embedding::vector, x.box from jsonb_to_recordset($2::jsonb) as x(page int, text text, embedding text, box jsonb)`,
      [id, JSON.stringify(chunks.slice(i, i + 100))],
    );
  }
  console.log(`seed: ${doc.file}, ${chunks.length} chunks`);
}
