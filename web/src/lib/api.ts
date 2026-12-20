// Client for the Saathi API routes and the on-device store for offline use.

export type Lang = "pa" | "hi" | "en";
export type Citation = { file: string; title: string; page: number; text: string; box: number[] | null };
export type Result =
  | { kind: "answer"; lang: Lang; text: string; citations: Citation[] }
  | { kind: "refuse"; lang: Lang; text: string }
  | { kind: "refer"; lang: Lang; text: string; facility: { name: string; phone: string | null } | null };
export type Saved = { id?: number; question: string; result: Result; at: number };
export type Queued = { id?: number; lang: Lang; district: string | null; text: string; at: number };

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

export async function ask(q: string, district: string | null): Promise<Result> {
  const res = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ q, district }),
  });
  return json<Result>(res);
}

// Guideline pages are static files, rendered from the PDFs by `uv run python -m saathi.export`.
export const pageUrl = (c: Pick<Citation, "file" | "page">) => `/pages/${encodeURIComponent(c.file)}/${c.page}.webp`;

// IndexedDB: "queue" holds questions asked offline, "answers" the last answers for offline reading.
const KEEP = 20;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("saathi", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("queue", { keyPath: "id", autoIncrement: true });
      req.result.createObjectStore("answers", { keyPath: "id", autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(store, mode).objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const queue = {
  add: (item: Queued) => tx("queue", "readwrite", (s) => s.add(item)),
  all: () => tx<Queued[]>("queue", "readonly", (s) => s.getAll()),
  remove: (id: number) => tx("queue", "readwrite", (s) => s.delete(id)),
};

export const answers = {
  async add(item: Saved) {
    await tx("answers", "readwrite", (s) => s.add(item));
    const all = await answers.all();
    for (const old of all.slice(KEEP)) await tx("answers", "readwrite", (s) => s.delete(old.id!));
  },
  all: async () => (await tx<Saved[]>("answers", "readonly", (s) => s.getAll())).sort((a, b) => b.at - a.at),
};

/** Ask everything queued while offline. Stops at the first network failure and keeps the rest. */
export async function flushQueue(onAnswer: (s: Saved) => void): Promise<void> {
  for (const item of await queue.all()) {
    const result = await ask(item.text, item.district);
    const saved = { question: item.text, result, at: Date.now() };
    await answers.add(saved);
    await queue.remove(item.id!);
    onAnswer(saved);
  }
}
