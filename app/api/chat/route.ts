import { createHash, timingSafeEqual } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { LIMITS, parseMessages, trimHistory } from "@/lib/chat";

export const maxDuration = 60;

const MODEL = process.env.CHAT_MODEL || "claude-opus-5-6";

const SYSTEM = `あなたは小さな会社の事務や現場の仕事を手伝う、日本語のチャットアシスタントです。
- 結論を先に、短く答える。長くなる場合は箇条書きにする。
- 画面は装飾記号を表示できないため、Markdownの記号(#、**、表)は使わない。
- 分からないことや確認できないことは、そう伝える。事実を作らない。
- 個人情報やパスワードが入力されたら、入力しないよう一言伝える。`;

const fail = (status: number, message: string) => Response.json({ message }, { status });

const digest = (s: string) => createHash("sha256").update(s).digest();

export async function POST(request: Request) {
  const passcode = process.env.APP_PASSCODE;
  if (!process.env.ANTHROPIC_API_KEY || (!passcode && process.env.NODE_ENV === "production")) {
    return fail(503, "サーバーの設定が終わっていません。");
  }

  const body = await request.json().catch(() => null);
  if (passcode && !timingSafeEqual(digest(String(body?.passcode ?? "")), digest(passcode))) {
    return fail(401, "合言葉が違います。");
  }
  const messages = parseMessages(body?.messages);
  if (!messages) return fail(400, `入力は1回${LIMITS.inputChars}文字までです。`);

  const stream = new Anthropic().beta.messages.stream({
    model: MODEL,
    max_tokens: LIMITS.maxTokens,
    system: SYSTEM,
    messages: trimHistory(messages),
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });

  const encoder = new TextEncoder();
  const output = new ReadableStream({
    async start(controller) {
      // 1行1JSON。途中で失敗しても、画面側が理由を表示できる。
      const send = (event: object) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            send({ text: event.delta.text });
          }
        }
        const { stop_reason } = await stream.finalMessage();
        if (stop_reason === "refusal") send({ error: "この内容には回答できませんでした。" });
        else if (stop_reason === "max_tokens") send({ notice: "長さの上限に達したため、途中で終わっています。" });
        send({ done: true });
      } catch (error) {
        if (stream.aborted) return;
        console.error(error instanceof Anthropic.APIError ? `API error ${error.status}` : error);
        send({
          error:
            error instanceof Anthropic.RateLimitError
              ? "混み合っています。少し待ってから送り直してください。"
              : "AIとの通信に失敗しました。時間をおいて送り直してください。",
        });
      }
      controller.close();
    },
    cancel() {
      stream.abort();
    },
  });

  return new Response(output, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
