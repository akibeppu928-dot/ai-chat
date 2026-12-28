"use client";

import { useEffect, useRef, useState } from "react";
import { LIMITS, shouldSend, trimHistory, type Message } from "@/lib/chat";

export default function Page() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [passcode, setPasscode] = useState("");
  const [reply, setReply] = useState<string | null>(null); // 表示中の返答
  const [status, setStatus] = useState("");
  const abort = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true); // 一番下を見ているときだけ自動で追いかける
  const lastTop = useRef(0);
  const busy = reply !== null;

  // 上へ動かしたら追いかけるのをやめ、一番下の近くに戻ったら再開する。
  function track(el: HTMLDivElement) {
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (el.scrollTop < lastTop.current && gap > 1) follow.current = false;
    else if (gap < 40) follow.current = true;
    lastTop.current = el.scrollTop;
  }

  useEffect(() => {
    const el = log.current;
    if (!el) return;
    // scrollイベントより先に文字が増えることがあるので、動かす前にも確かめる
    if (el.scrollTop < lastTop.current) track(el);
    if (follow.current) el.scrollTop = el.scrollHeight;
    lastTop.current = el.scrollTop;
  }, [messages, reply, status]);

  async function submit() {
    const content = input.trim();
    if (!content || busy) return;
    const history: Message[] = [...messages, { role: "user", content }];
    setMessages(history);
    setInput("");
    setReply("");
    setStatus("");
    follow.current = true;
    lastTop.current = 0;

    const controller = new AbortController();
    abort.current = controller;
    let received = "";
    let shown = 0;
    let note = "";
    let failed = false;
    // 届いた文字を少しずつ出す。たまった分が多いときは速くする。
    const timer = setInterval(() => {
      if (shown >= received.length) return;
      shown += Math.max(1, Math.floor((received.length - shown) / 40));
      setReply(Array.from(received.slice(0, shown)).join(""));
    }, 16);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: trimHistory(history), passcode }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message ?? "送信に失敗しました。");
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let done = false;
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += chunk.value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const event = JSON.parse(line);
          if (event.text) received += event.text;
          if (event.notice) note = event.notice;
          if (event.error) throw new Error(event.error);
          if (event.done) done = true;
        }
      }
      if (!done) throw new Error("返答が途中で切れました。送り直してください。");
      while (shown < received.length && !controller.signal.aborted) {
        await new Promise((r) => setTimeout(r, 16));
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        failed = true;
        note = error instanceof TypeError ? "通信できませんでした。" : (error as Error).message;
      }
    } finally {
      clearInterval(timer);
      if (abort.current === controller) {
        if (failed || !received) {
          // 失敗した回は履歴に残さず、入力欄に戻して送り直せるようにする
          setMessages(messages);
          setInput(content);
        } else {
          setMessages([...history, { role: "assistant", content: received }]);
        }
        setReply(null);
        setStatus(note);
        abort.current = null;
      }
    }
  }

  function reset() {
    abort.current?.abort();
    abort.current = null;
    setMessages([]);
    setReply(null);
    setStatus("");
  }

  const shownMessages: Message[] = reply ? [...messages, { role: "assistant", content: reply }] : messages;

  return (
    <main className="mx-auto flex h-dvh w-full max-w-2xl flex-col gap-3 p-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold">AIチャット(サンプル)</h1>
        <button type="button" onClick={reset} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          会話を消す
        </button>
      </header>
      <label className="flex items-center gap-2 text-sm">
        <span className="shrink-0">合言葉</span>
        <input
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
        />
      </label>

      <div
        ref={log}
        onScroll={(e) => track(e.currentTarget)}
        className="flex-1 space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3"
      >
        {shownMessages.length === 0 && !busy && (
          <p className="text-sm text-slate-500">
            質問を入力してください。会話はページを再読み込みすると消えます。個人情報は入力しないでください。
          </p>
        )}
        {shownMessages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <p
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 leading-relaxed ${
                m.role === "user" ? "bg-blue-600 text-white" : "bg-slate-100"
              }`}
            >
              <span className="sr-only">{m.role === "user" ? "あなた: " : "AI: "}</span>
              {m.content}
            </p>
          </div>
        ))}
        {reply === "" && <p className="text-sm text-slate-500">考えています…</p>}
      </div>

      <p role="status" className="text-sm text-red-700 empty:hidden">{status}</p>

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            const { key, shiftKey, nativeEvent } = e;
            if (shouldSend({ key, shiftKey, isComposing: nativeEvent.isComposing, keyCode: e.keyCode })) {
              e.preventDefault();
              submit();
            }
          }}
          rows={2}
          maxLength={LIMITS.inputChars}
          aria-label="メッセージ"
          placeholder="メッセージを入力"
          className="min-w-0 flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
        />
        {busy ? (
          <button key="stop" type="button" onClick={() => abort.current?.abort()} className="rounded-xl border border-slate-300 bg-white px-4 py-3">
            停止
          </button>
        ) : (
          <button key="send" type="submit" disabled={!input.trim()} className="rounded-xl bg-blue-600 px-4 py-3 text-white disabled:opacity-40">
            送信
          </button>
        )}
      </form>
      <p className="text-center text-xs text-slate-500">Enterで送信、Shift+Enterで改行</p>
    </main>
  );
}
