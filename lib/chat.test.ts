import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS, parseMessages, shouldSend, trimHistory, type Message } from "./chat.ts";

const u = (content: string): Message => ({ role: "user", content });
const a = (content: string): Message => ({ role: "assistant", content });

test("正しい会話はそのまま通る", () => {
  assert.deepEqual(parseMessages([u("a"), a("b"), u("c")]), [u("a"), a("b"), u("c")]);
});
test("不正な形は拒否する", () => {
  for (const bad of [null, [], [a("x")], [u(" ")], [{ role: "system", content: "x" }, u("a")], [u(1 as never)]]) {
    assert.equal(parseMessages(bad), null);
  }
});
test("長すぎる入力は拒否する", () => {
  assert.equal(parseMessages([u("あ".repeat(LIMITS.inputChars + 1))]), null);
});
test("余分な項目は落とす", () => {
  assert.deepEqual(parseMessages([{ role: "user", content: "a", extra: 1 }]), [u("a")]);
});
test("古い履歴から削り、先頭は必ず user", () => {
  const big = "x".repeat(LIMITS.historyChars / 2);
  const out = trimHistory([u(big), a(big), u("次"), a("はい"), u("最後")]);
  assert.deepEqual(out, [u("次"), a("はい"), u("最後")]);
});
test("Enterで送信、Shift+Enterと変換中は送らない", () => {
  const key = (o: object) => shouldSend({ key: "Enter", shiftKey: false, isComposing: false, keyCode: 13, ...o });
  assert.equal(key({}), true);
  assert.equal(key({ shiftKey: true }), false);
  assert.equal(key({ isComposing: true }), false);
  assert.equal(key({ keyCode: 229 }), false);
  assert.equal(key({ key: "a" }), false);
});
test("往復が多くても、サーバーが受け付ける件数に絞る", () => {
  const many: Message[] = [];
  for (let i = 0; i < 60; i++) many.push(u(`質問${i}`), a(`返答${i}`));
  many.push(u("最後"));
  const out = trimHistory(many);
  assert.ok(out.length <= LIMITS.historyMessages);
  assert.equal(out[0].role, "user");
  assert.deepEqual(out.at(-1), u("最後"));
  assert.notEqual(parseMessages(out), null);
});
