create extension if not exists vector;

create table if not exists documents (
  id serial primary key,
  file text unique not null,
  title text not null
);

-- One row per chunk. A chunk never crosses a page, so page is always a real citation.
create table if not exists chunks (
  id serial primary key,
  doc_id int not null references documents on delete cascade,
  page int not null,
  text text not null,
  -- 'simple': Postgres has no Hindi or Punjabi stemmer.
  tsv tsvector generated always as (to_tsvector('simple', text)) stored,
  embedding vector(384) not null
);

create index if not exists chunks_tsv on chunks using gin (tsv);
create index if not exists chunks_embedding on chunks using hnsw (embedding vector_cosine_ops);

-- Referral targets, filled in per district by the programme team. Empty means "call 108" only.
create table if not exists facilities (
  id serial primary key,
  district text not null,
  name text not null,
  phone text,
  level int not null default 1  -- 1 PHC, 2 CHC/FRU, 3 district hospital
);

-- Usage for the supervisor view. Deliberately no question text, audio or worker identity.
create table if not exists events (
  id bigserial primary key,
  at timestamptz not null default now(),
  district text,
  lang text not null,
  kind text not null check (kind in ('answer', 'refer', 'refuse')),
  file text,
  page int
);
create index if not exists events_at on events (at);
