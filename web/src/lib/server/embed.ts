import { env, pipeline } from "@huggingface/transformers";

// Same model as the Python ingest (intfloat/multilingual-e5-small), as 8-bit ONNX so it runs in a
// Vercel function. Downloaded on a cold start into /tmp, the only writable directory there.
env.cacheDir = "/tmp/hf";
const MODEL = "Xenova/multilingual-e5-small";

type Extractor = (text: string, opts: { pooling: "mean"; normalize: boolean }) => Promise<{ data: Float32Array }>;
let extractor: Promise<Extractor> | undefined;

export async function embedQuery(q: string): Promise<number[]> {
  extractor ??= pipeline("feature-extraction", MODEL, { dtype: "q8" }) as unknown as Promise<Extractor>;
  const out = await (await extractor)(`query: ${q}`, { pooling: "mean", normalize: true });
  return Array.from(out.data);
}
