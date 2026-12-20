import Anthropic from "@anthropic-ai/sdk";
import { db } from "./db";
import { search, type Hit } from "./search";
import { isDanger, langOf, type Lang } from "../danger";

// Port of api/saathi/answer.py for the Vercel build. Keep the two in step.
const MODEL = process.env.SAATHI_MODEL ?? "claude-opus-5-5";
// Cosine similarity of the closest chunk (e5-small). Real questions scored 0.838 and up,
// off-topic 0.799, an off-scope drug dose 0.820. Claude decides the ones above the line.
const MIN_SIMILARITY = 0.825;
const PASSAGES = 5;

const TEXT = {
  refer: {
    en: "Danger sign. Refer now. Call 108 for an ambulance and take her to the nearest hospital.",
    hi: "यह खतरे का लक्षण है। तुरंत रेफर करें। 108 पर एम्बुलेंस बुलाएं और नज़दीकी अस्पताल ले जाएं।",
    pa: "ਇਹ ਖ਼ਤਰੇ ਦੀ ਨਿਸ਼ਾਨੀ ਹੈ। ਤੁਰੰਤ ਰੈਫ਼ਰ ਕਰੋ। 108 'ਤੇ ਐਂਬੂਲੈਂਸ ਬੁਲਾਓ ਅਤੇ ਨੇੜੇ ਦੇ ਹਸਪਤਾਲ ਲੈ ਜਾਓ।",
  },
  refuse: {
    en: "The guidelines do not cover this. Please ask your ANM or the doctor.",
    hi: "यह जानकारी दिशानिर्देशों में नहीं है। कृपया अपनी ANM या डॉक्टर से पूछें।",
    pa: "ਇਹ ਜਾਣਕਾਰੀ ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼ਾਂ ਵਿੱਚ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੀ ANM ਜਾਂ ਡਾਕਟਰ ਨੂੰ ਪੁੱਛੋ।",
  },
} as const;
const LANG_NAME = { en: "English", hi: "Hindi (Devanagari script)", pa: "Punjabi (Gurmukhi script)" };

const SYSTEM = `You help ASHA community health workers in India with maternal health questions.

You are given numbered passages from official Ministry of Health guidelines. Rules:
- Answer only from the passages. Never add facts, doses or advice that are not in them.
- If the passages do not answer the question, set answerable to false and leave answer empty.
- If the question describes a woman who has a danger sign now (bleeding, convulsions, high blood
  pressure, severe headache or blurred vision, high fever, severe pain, leaking water, the baby not
  moving, breathlessness, unconsciousness), set danger to true.
- Write the answer in the language you are told, in plain words a health worker uses, at most three
  short sentences. It will be read aloud, so no lists, no markdown and no passage numbers in the text.
- Put the numbers of the passages you used in cited.`;

const SCHEMA = {
  type: "object",
  properties: {
    danger: { type: "boolean" },
    answerable: { type: "boolean" },
    answer: { type: "string" },
    cited: { type: "array", items: { type: "integer" } },
  },
  required: ["danger", "answerable", "answer", "cited"],
  additionalProperties: false,
};

type Verdict = { danger: boolean; answerable: boolean; answer: string; cited: number[] };
export type Citation = { file: string; title: string; page: number; text: string; box: number[] | null };
export type Result =
  | { kind: "answer"; lang: Lang; text: string; citations: Citation[] }
  | { kind: "refuse"; lang: Lang; text: string }
  | { kind: "refer"; lang: Lang; text: string; facility: { name: string; phone: string | null } | null };

let client: Anthropic | undefined;

async function claude(q: string, lang: Lang, hits: Hit[]): Promise<Verdict> {
  client ??= new Anthropic();
  const passages = hits.map((h, i) => `[${i + 1}] (${h.title}, page ${h.page})\n${h.text}`).join("\n\n");
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: `Passages:\n\n${passages}\n\nAnswer in ${LANG_NAME[lang]}.\n\nQuestion: ${q}` }],
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  } as unknown as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming); // fallbacks is newer than these SDK types
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return { danger: false, answerable: false, answer: "", cited: [] };
  const block = response.content.find((b: { type: string }) => b.type === "text");
  return JSON.parse(block && "text" in block ? block.text : "{}");
}

export async function ask(q: string, district: string | null): Promise<Result> {
  const lang = langOf(q);
  if (isDanger(q)) return refer(lang, district);

  const { hits, similarity } = await search(q, PASSAGES);
  const refuse: Result = { kind: "refuse", lang, text: TEXT.refuse[lang] };
  if (!hits.length || similarity < MIN_SIMILARITY) return log(district, refuse);

  const out = await claude(q, lang, hits);
  if (out.danger) return refer(lang, district);
  const cited = [...new Set(out.cited)].sort((a, b) => a - b);
  // Citation check: an answer must cite, and only passages it was given.
  if (!out.answerable || !out.answer?.trim() || !cited.length || !cited.every((n) => n >= 1 && n <= hits.length)) return log(district, refuse);
  const citations = cited.map((n) => {
    const { file, title, page, text, box } = hits[n - 1];
    return { file, title, page, text, box };
  });
  return log(district, { kind: "answer", lang, text: out.answer.trim(), citations });
}

async function refer(lang: Lang, district: string | null): Promise<Result> {
  const rows = district
    ? await db().query("select name, phone from facilities where district = $1 order by level desc limit 1", [district])
    : [];
  const facility = rows[0] ? { name: rows[0].name as string, phone: rows[0].phone as string | null } : null;
  return log(district, { kind: "refer", lang, text: TEXT.refer[lang], facility });
}

/** Usage for the supervisor view. No question text is stored: only the kind of reply, the language,
 *  the district and the first cited page (the topic). */
async function log(district: string | null, result: Result): Promise<Result> {
  const top = result.kind === "answer" ? result.citations[0] : undefined;
  await db().query("insert into events (district, lang, kind, file, page) values ($1, $2, $3, $4, $5)", [
    district, result.lang, result.kind, top?.file ?? null, top?.page ?? null,
  ]);
  return result;
}
