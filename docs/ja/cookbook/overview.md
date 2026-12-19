---
sidebar_position: 1
title: "クックブック"
description: "タスク指向のレシピ集 — 一般的な Verum タスク向けの実装コード。"
slug: "/ja/docs/cookbook"
locale: "ja"
canonicalId: "cookbook/overview"
canonicalSha256: "b39c5fb2afb69063"
---

# クックブック {#cookbook}

実際の作業で必要になるタスク向けの、短く焦点の絞られたレシピ集です。各レシピは自己完結しているため、プロジェクトの出発点としてそのままコピーして使えます。

より長いガイド付きの構築手順をお探しの場合は **[チュートリアル](/ja/docs/tutorials)** を参照してください。

## データの取り込み {#getting-data-in}

- **[ファイルを 1 行ずつ読み込む](/ja/docs/cookbook/file-io)** — `BufReader`、
  非同期バリアント、安全な書き込み。
- **[JSON を型付きレコードにパースする](/ja/docs/cookbook/json)** —
  コンパイル時検証済み JSON リテラル、`@derive(Deserialize)`、
  補間付き `json#"""..."""`、動的な `Data` アクセス。
- **[境界でのバリデーション](/ja/docs/cookbook/validation)** — システム境界での篩型、
  型付きエラーレスポンス。
- **[正規表現](/ja/docs/cookbook/regex)** — コンパイル時検証済み
  `rx#"..."` リテラル、キャプチャグループ、アンカー指定。

## 外部との通信 {#talking-to-the-world}

- **[HTTP クライアント](/ja/docs/cookbook/http-client)** — 型付きレスポンス、
  リトライ、TLS 設定。
- **[HTTP サーバー](/ja/docs/cookbook/http-server)** — ルーティング、コンテキストベースの DI、
  テストモックを備えた最小構成の型付きサーバー。
- **[TCP ソケット](/ja/docs/cookbook/tcp)** — エコーサーバー、フレーミング、
  ハーフクローズ処理。
- **[DNS ルックアップ](/ja/docs/cookbook/dns)** — A/AAAA レコード、SRV、MX、
  タイムアウト。

## コードの実行 {#running-code}

- **[非同期の基礎](/ja/docs/cookbook/async-basics)** — `spawn`、`.await`、
  `select`、キャンセル。
- **[チャネル](/ja/docs/cookbook/channels)** — MPSC、ブロードキャスト、
  バックプレッシャー付きワンショット。
- **[ジェネレータ](/ja/docs/cookbook/generators)** — 同期 `fn*` および非同期
  `async fn*` イテレータ。
- **[`nursery` による構造化並行性](/ja/docs/cookbook/nursery)** —
  並列フェッチ、有界並列性、キャンセルセマンティクス。
- **[レジリエンス](/ja/docs/cookbook/resilience)** — リトライ、サーキットブレーカ、
  スーパービジョンポリシー。
- **[スケジューラ](/ja/docs/cookbook/scheduler)** — インターバル、cron 風トリガー、
  優先度付きキュー。

## コレクションと状態 {#collections-state}

- **[コレクションのイディオム](/ja/docs/cookbook/collections)** — グループ化、
  カウント、ソート、`Map.entry` パターン。
- **[内部可変性](/ja/docs/cookbook/interior-mutability)** —
  `Cell` / `RefCell` / `OnceCell` / `LazyCell` の判断ツリー。
- **[タスク間での状態共有](/ja/docs/cookbook/shared-state)** —
  `Shared<Mutex<T>>`、デッドロック回避、アトミックな代替手段。
- **[所有権の共有](/ja/docs/cookbook/shared-ownership)** — `Shared<T>` のセマンティクス、
  `Weak<T>` による循環参照の解消。

## 証明を行う型 {#types-that-prove-things}

- **[篩型のパターン](/ja/docs/cookbook/refinements)** — 正数 /
  非ゼロ / 範囲内、長さインデックス付きコレクション、パターン検証済みテキスト、
  パラメータ間の篩。
- **[形状安全なテンソル](/ja/docs/cookbook/shape-safe)** —
  コンパイル時の行列積 / 畳み込み形状チェックを備えた `Tensor<T, Shape>`。
- **[`calc` 証明](/ja/docs/cookbook/calc-proofs)** — 関数本体内での等式推論。
- **[`@verify(formal)` の追加](/ja/docs/cookbook/adding-verification)** —
  実行時チェックを SMT 証明済み不変条件へ昇格させる。
- **[リフレクションされた述語](/ja/docs/cookbook/logic-functions)** —
  ソルバーの語彙を健全に拡張する。
- **[SMT 失敗のデバッグ](/ja/docs/cookbook/smt-debug)** — 反例診断、
  タイムアウト、戦略のエスカレーション。

## メモリ {#memory}

- **[実践における参照](/ja/docs/cookbook/references)** —
  `&T` vs `&checked T` vs `&unsafe T` の使い分け。
- **[アリーナ](/ja/docs/cookbook/arenas)** — `GenerationalArena<T>`、一括解放、
  パーサー木。

## メタプログラミング {#metaprogramming}

- **[`@derive(...)` を書く](/ja/docs/cookbook/write-a-derive)** —
  `@derive(DisplayAll)` の完全なウォークスルー。（中で示されている `verum expand-macros` ステップは未実装ですが、derive が何をするかの解説自体は正確です。）

## システム {#systems}

- **[CLI ツール](/ja/docs/cookbook/cli-tool)** — 引数パース、
  サブコマンド、設定ファイル、カラーエラー出力、終了コード。
- **[Elm ループを用いた TUI](/ja/docs/cookbook/tui)** — 7 層ターミナルフレームワーク、
  シーン、イベント処理。
- **[FFI](/ja/docs/cookbook/ffi)** — C ライブラリの呼び出し、境界契約、
  所有権の移転。

## 関連項目 {#see-also}

- **[チュートリアル](/ja/docs/tutorials)** — URL 短縮サービス、パーサーコンビネータ、
  検証済みデータ構造、ETL パイプライン、MNIST 分類器を構築する、より長いエンドツーエンドのガイド。
- **[ガイド](/ja/docs/guides/best-practices)** — FAQ、パフォーマンス、セキュリティ、
  トラブルシューティング。
