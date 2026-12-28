export type Message = { role: "user" | "assistant"; content: string };

export const LIMITS = {
  inputChars: 2000, // 1回の入力
  historyChars: 12000, // APIに送る履歴の合計
  historyMessages: 99, // 画面から送る件数の上限(サーバーは100件まで受け付ける)
  maxTokens: 2000, // 1回の返答の上限(思考分を含む)
  replyChars: 20000, // 履歴に含まれる返答1件の上限
};

export function parseMessages(value: unknown): Message[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) return null;
  const out: Message[] = [];
  for (const item of value) {
    const { role, content } = (item ?? {}) as Record<string, unknown>;
    if (role !== "user" && role !== "assistant") return null;
    if (typeof content !== "string" || !content.trim()) return null;
    if (content.length > (role === "user" ? LIMITS.inputChars : LIMITS.replyChars)) return null;
    out.push({ role, content });
  }
  return out[out.length - 1].role === "user" ? out : null;
}

// 新しい方から上限まで残す。APIの履歴は user から始める。
export function trimHistory(messages: Message[]): Message[] {
  let total = 0;
  let start = messages.length - 1;
  for (let i = messages.length - 1; i >= 0; i--) {
    total += messages[i].content.length;
    if (total > LIMITS.historyChars || messages.length - i > LIMITS.historyMessages) break;
    start = i;
  }
  while (messages[start].role !== "user") start++;
  return messages.slice(start);
}

export function shouldSend(e: { key: string; shiftKey: boolean; isComposing: boolean; keyCode: number }) {
  return e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229;
}
