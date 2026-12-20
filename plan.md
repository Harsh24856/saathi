# Saathi build plan

Source brief: `saathi.md` (voice assistant for ASHA workers, extends MatriCare, evaluated through Verdict).

## Layout

```
web/    Next.js PWA: worker app (/ask), supervisor dashboard (/supervisor), public site (/)
api/    Python FastAPI: ingest, retrieval, answers, speech
  data/guidelines/   official guideline PDFs (not committed)
eval/   evaluation set (JSONL) and the runner that feeds Verdict
```

## Decisions

- **Retrieval lives in Postgres.** One `chunks` table holds text, page, document and a `vector` column (pgvector). Keyword search uses Postgres full-text search with the `simple` config, because Hindi and Punjabi have no Postgres stemmer. The two result lists are merged with reciprocal rank fusion, then a cross-encoder reranks the top 30.
- **Multilingual models.** Embeddings: `intfloat/multilingual-e5-small` (384 dims, runs on CPU). Reranker: `BAAI/bge-reranker-v2-m3`. Both load lazily and can be swapped with env vars.
- **Chunks follow pages.** A chunk never crosses a page, so every citation is a real page number.
- **Danger signs are checked before retrieval** by a keyword list in both scripts plus a model check. A match skips the chat and returns "refer now".
- **Worker app stays light.** Only GSAP and one Paper Shaders `MeshGradient` load on `/ask`. R3F, ShaderGradient, Vanta and Lenis load only on `/` and `/supervisor`. At most two WebGL contexts live at once; tier picked from `src/lib/tier.ts`, never from `hardwareConcurrency`.
- **Privacy.** No audio is stored. Questions are stored without names; area is the only location kept.

## Phases

### 1. Retrieval (4 days): done, recall@5 = 1.00 (7/7)
- [x] `api/` project with uv, FastAPI, psycopg, pypdf
- [x] Schema: `documents`, `chunks` (text, page, `tsvector`, `vector(384)`)
- [x] Ingest: PDF to pages to chunks (page-bounded, about 120 words, 30 overlap), text via pypdfium2
- [x] Hybrid search: full-text + vector, reciprocal rank fusion, reranker
- [x] `GET /search?q=` returns chunks with document and page
- [x] Evaluation set format and `saathi.evaluate` reporting citation recall@5 (`eval/questions.jsonl`: 7 labelled, 2 danger, 2 refusals)
- [x] Unit tests for chunking and fusion
- **Run it:**
  ```
  brew install pgvector postgresql@18   # server on port 5433, set in its postgresql.conf
  brew services start postgresql@18 && /opt/homebrew/opt/postgresql@18/bin/createdb -p 5433 saathi
  cd api && uv sync --extra ml
  uv run python -m saathi.ingest data/guidelines/*.pdf
  uv run python -m saathi.evaluate ../eval/questions.jsonl   # prints top pages for unlabelled questions
  uv run uvicorn saathi.main:app --reload                    # GET /search?q=...
  ```
- [x] Guidelines ingested (561 chunks), eval labelled by reading the pages
- **Sources** (in `api/data/guidelines/`, not committed):
  - `anc-sba-guidelines-2010.pdf`: MoHFW, Guidelines for Antenatal Care and Skilled Attendance at Birth by ANMs/LHVs/SNs (2010), 140 pages, copy from nhmodisha.gov.in
  - `cho-maternal-health-en.pdf`: MoHFW, Maternal Health Guidance Booklet for CHOs (2022), nhm.gov.in
  - Not used: the Hindi CHO booklet (Kruti Dev font, extracts as garbage; needs a converter or OCR), ASHA Module 6 (hbnc-hbyc.mohfw.gov.in unreachable)
- **Results:** without the reranker recall@5 is 0.71 (both Punjabi folic-acid and breastfeeding questions miss). With it, 1.00.
- **Open issues for phase 2:**
  - Query latency is 6 s or more on this Mac, mostly the reranker over 30 hits. Plan: Claude rewrites the question into English before search (it is a call we make anyway), which should lift Punjabi first-stage recall so the reranker can score 10 hits instead of 30.
  - The 2010 guidelines say TT and IFA for 100 days; current national policy is Td and 180 days. Add the current MoHFW ANC and anaemia (Anemia Mukt Bharat) guidance before answers go live, or answers will be out of date.
  - Neither document gives a calcium dose, so that question is now an expected refusal.
  - Page numbers are PDF page indexes, not the printed page numbers.

### 2. Answers and safety (3 days): built; paid answer eval skipped
- [x] Claude answer (`claude-opus-5-5`, structured JSON output, effort low, server-side refusal fallback): answer only from the numbered passages, cite at least one, reply in the question's language
- [x] Citation check: cited passages must be in the retrieved set and the answer non-empty, else refuse
- [x] Refusal when the top reranker score is below 0.02 (off-topic scored 0.00, real questions 0.07 and up)
- [x] Danger-sign router in English, Hindi and Punjabi (word-start matching, so ਦੌਰਾਨ is not ਦੌਰਾ); also refers when Claude flags danger; nearest facility from `facilities`, else "call 108"
- [x] Evaluation set: 7 cited, 3 refusals, 7 danger routes; `--answers` mode; all 7 danger routes caught offline with no false refers
- [ ] Skipped for now (billed): `uv run python -m saathi.evaluate ../eval/questions.jsonl --answers`. Needs Anthropic credentials; about 8 of the 17 questions reach Claude
- Open: `facilities` is empty. Add real facility names and phone numbers per district before a field pilot.

### 3. Voice (3 days): done
- [x] Speech-to-text: Whisper large-v3 turbo (one model for all three languages; IndicConformer skipped). Punjabi often comes back in Devanagari, so `to_gurmukhi` maps it back (the two Unicode blocks share one layout)
- [x] Text-to-speech: Meta MMS VITS voices (`mms-tts-pan`, `-hin`, `-eng`); digits spelled out. CC-BY-NC: swap before any commercial use
- [x] The browser speaks the answer itself when it has a voice for the language (works offline, no data), else `/api/speak`
- [x] Worker app `/ask`: record (30 s cap), voice orb (Paper `MeshGradient`, speed follows mic level), GSAP voice-state timeline, cited passages revealed with ScrollTrigger, red "refer now" card with a call-108 button and vibration, typed fallback, mic-denied, error and empty states
- Measured on this Mac (MPS): Whisper 5 to 17 s a clip warm, the first call several minutes while it loads. Retrieval warm 6 to 10 s. Too slow for the field: next step is a smaller STT model or a GPU host

### 4. PWA and offline (3 days): built
- [x] Manifest (`/manifest.webmanifest`, start URL `/ask`), icons, hand-written `public/sw.js`
- [x] Cached: app shell, Next static files, guideline page images (pre-fetched when an answer cites them), spoken answers
- [x] Offline question queue in IndexedDB (audio or text), asked again on the `online` event
- [x] Last 20 answers kept on the device
- [ ] Test on a low-end Android phone over throttled 3G (not possible here)

### 5. Supervisor dashboard and public site (3 days): built
- [x] `/supervisor`: R3F tile map of Punjab's 23 districts, raised by referral count, camera moves to the picked district; totals, most-cited guideline pages, 7/30/90-day range. Only `events` rows (no question text); CSS tile map on the low tier
- [x] `/`: ShaderGradient hero, LiquidMetal logo, Vanta `WAVES` behind "how it works" (THREE passed in), Lenis on the GSAP ticker, reveals with ScrollTrigger
- [x] Guideline page with a liquid-glass-js lens: on `/` (draggable demo) and in `/ask` ("See the page" opens the cited page with the lens over the located passage, from `/api/locate`)
- [x] WebGL budget: at most two contexts (hero gradient + logo); each effect mounts near its section and is disposed off screen; device tier from `src/lib/tier.ts`
- [ ] Move Saathi from `lab.ts` to `projects.ts` in the portfolio; `npm run bake:art saathi` (portfolio repo is not in this workspace)
- Notes: ShaderGradient 2.4 targets three 0.169; `Hero3D.tsx` shims two renamed shader chunks. Lenis is on `/` only: the guideline reader is a fixed, single-page view with nothing to scroll

### 6. Vercel build (lighter, free): live at https://saathi-livid.vercel.app
The full API (PyTorch, Whisper, reranker, MMS voices: about 1 GB of packages and 4.5 GB of models) cannot run in a Vercel function (250 MB, no GPU). The Vercel build is the same app with these swaps:
- [x] API moved into Next.js route handlers: `/api/ask`, `/api/stats` (`web/src/lib/server/`), Neon over HTTP
- [x] Query embedding with transformers.js and an 8-bit ONNX copy of the same e5-small model (cosine 0.998 against the Python vectors); downloaded into `/tmp` on a cold start (144 MB)
- [x] No reranker: recall@5 falls from 7/7 to 5/7; refusal now cuts at cosine similarity 0.825 (real questions 0.838 and up, off-topic 0.799)
- [x] Speech in and out by the browser (Web Speech API): Chrome sends audio to Google; no Punjabi voice on many phones, so the answer is then text only. Voice needs a connection; typed questions still queue offline
- [x] Guideline pages and passage boxes exported once (`uv run python -m saathi.export`) to `web/public/pages/` and `web/data/seed.json.gz`; the build step `scripts/seed.mjs` loads Neon when it is empty
- [x] Danger router ported to TypeScript with a check against the eval set (`node --test src/lib/danger.test.ts`)
- [x] Pushed to GitHub, imported in Vercel (root `web`), Neon `saathi-db` (free, iad1) connected, deployed. Checked live: pages, danger referral, off-topic refusal, supervisor stats; model cold start about 5 s
- [ ] Set `ANTHROPIC_API_KEY` in Vercel for answers (billed; skipped for now)
- [ ] Or set `GROQ_API_KEY` (free tier): answers from `openai/gpt-oss-120b` with strict JSON output, used only when no Anthropic key is set; expect weaker Punjabi and Hindi

### Run it
```bash
cd api && uv run uvicorn saathi.main:app --port 8000
cd web && npm run dev
```
Then open `/` (public site), `/ask` (worker app) and `/supervisor`.

## Done when

A worker asks in Punjabi on a slow connection, hears a spoken answer and sees the cited guideline page; every danger-sign question routes to "refer now"; the evaluation set passes.

## Skills per phase

Defaults from `saathi.md`, plus: `claude-api` (phase 2), `vectorlab-ux-skills:forms` and `errors` (phase 4), `zizi-skills:i18n` (phases 3 to 5), `snagly:i18n-audit` and `snagly:accessibility-audit` (end of each UI phase), `zizi-skills:security-and-hardening` (phases 2 and 4), `gsap-*`, `threejs-webgl`, `design-taste-frontend`, `ui-ux-pro-max`, `landing-page-design`, `vercel-react-best-practices` (phases 3 and 5).
