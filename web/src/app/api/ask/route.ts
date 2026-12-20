import Anthropic from "@anthropic-ai/sdk";
import { AnsweringUnavailable, ask } from "@/lib/server/answer";

export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const q = typeof body?.q === "string" ? body.q.trim() : "";
  const district = typeof body?.district === "string" && body.district.length <= 60 ? body.district : null;
  if (q.length < 2 || q.length > 500) return Response.json({ error: "q must be 2 to 500 characters" }, { status: 422 });
  try {
    return Response.json(await ask(q, district));
  } catch (e) {
    // No credentials, or the model unavailable: the app shows its "try again" message.
    if (e instanceof Anthropic.AnthropicError || e instanceof AnsweringUnavailable) return Response.json({ error: "answering is unavailable" }, { status: 503 });
    throw e;
  }
}
