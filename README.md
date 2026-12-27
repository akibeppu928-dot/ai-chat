# AIチャット(サンプル)

Claude APIの返答を、少しずつ表示するチャット画面です。

## できること
- Enterで送信、Shift+Enterで改行(日本語変換の確定のEnterでは送信しません)
- 返答のストリーミング表示(届いた文字を1〜数文字ずつ描画)
- 同じセッション内の会話履歴(再読み込みで消えます)
- 返答の停止、会話の消去

## 自分で決めたこと
- システムプロンプト: 事務・現場の仕事向け。結論を先に短く、分からないことは分からないと言う
- トークン上限: 入力は1回2000文字、送る履歴は12000文字まで(古い順に削る)、返答は max_tokens 2000
- エラー表示: 合言葉の誤り、混雑、通信失敗、回答の拒否、長さ上限を日本語で表示。失敗した入力は入力欄に戻す
- 公開デモは合言葉が必要(APIの使いすぎを防ぐため)

## 使ったもの
Next.js / Tailwind CSS / Claude API(公式SDK `@anthropic-ai/sdk`)

## 動かし方
`.env.example` を `.env.local` にコピーして、`ANTHROPIC_API_KEY` と `APP_PASSCODE` を設定します。

    npm install
    npm run dev
    node --test lib/chat.test.ts

公開デモ: https://ai-chat-rho-gray.vercel.app

## 確認していないこと
- 実機での日本語変換中のEnter

公開版はスマホ実機でも確認しました(本人確認)。
