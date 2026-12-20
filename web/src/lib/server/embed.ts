// Same model as the Python ingest (intfloat/multilingual-e5-small), as 8-bit ONNX so it runs in a
// Vercel function. Downloaded on a cold start into /tmp, the only writable directory there.
const MODEL = "Xenova/multilingual-e5-small";

type Extractor = (text: string, opts: { pooling: "mean"; normalize: boolean }) => Promise<{ data: Float32Array }>;
let extractor: Promise<Extractor> | undefined;

export async function embedQuery(q: string): Promise<number[]> {
  // Loaded on first use, so danger-sign referrals never wait on (or fail with) the model runtime.
  extractor ??= import("@huggingface/transformers").then(({ env, pipeline }) => {
    env.cacheDir = "/tmp/hf";
    return pipeline("feature-extraction", MODEL, { dtype: "q8" }) as unknown as Promise<Extractor>;
  });
  const out = await (await extractor)(`query: ${q}`, { pooling: "mean", normalize: true });
  return Array.from(out.data);
}
