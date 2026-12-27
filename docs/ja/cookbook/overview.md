---
sidebar_position: 1
title: "クックブック"
description: "タスク指向のレシピ集 — 一般的な Verum タスク向けの実装コード。"
slug: "/ja/docs/cookbook"
locale: "ja"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# クックブック {#cookbook}

実際の作業で必要になるタスク向けの、短く焦点の絞られたレシピ集です。各レシピは自己完結しているため、プロジェクトの出発点としてそのままコピーして使えます。

より長いガイド付きの構築手順をお探しの場合は **[チュートリアル](/ja/docs/tutorials)** を参照してください。

## クイックスタート {#quick-start}

クックブックのすべてのレシピは自己完結しており、`verum run` でそのまま実行できます。

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## データの取り込み {#getting-data-in}

- **[ファイルを 1 行ずつ読み込む](/ja/docs/cookbook/file-io)** — `BufReader`、
  非同期バリアント、安全な書き込み。
- **[JSON のパースと検証](/ja/docs/cookbook/json)** — `JsonValue` への厳格なランタイムパース、明示的な型付きレコードデコード、エラー処理、および JSON Lines。
- **[境界でのバリデーション](/ja/docs/cookbook/validation)** — システム境界での篩型、
  型付きエラーレスポンス。
- **[正規表現](/ja/docs/cookbook/regex)** — `Regex.new` によるパターンのコンパイル、一致とキャプチャの抽出、置換、および分割。

## 外部との通信 {#talking-to-the-world}

- **[HTTP クライアント](/ja/docs/cookbook/http-client)** — 型付きレスポンス、
  リトライ、TLS 設定。
- **[HTTP サーバー](/ja/docs/cookbook/http-server)** — ルーティング、コンテキストベースの DI、
  テストモックを備えた最小構成の型付きサーバー。
- **[TCP ソケット](/ja/docs/cookbook/tcp)** — エコーサーバー、フレーミング、
  ハーフクローズ処理。
- **[DNS ルックアップ](/ja/docs/cookbook/dns)** — A/AAAA レコード、SRV、MX、
  タイムアウト。
- **[QUIC クライアント](/ja/docs/cookbook/quic-client)** — QUIC クライアントのアドバタイズとトランスポートパラメータ。
- **[QUIC サーバー](/ja/docs/cookbook/quic-server)** — QUIC サーバーのトランスポートパラメータとリスナー API。
- **[HTTP/3 クライアント](/ja/docs/cookbook/h3-client)** — QUIC 上での `H3Client` 設定、リクエスト、レスポンス。
- **[HTTP/3 サーバー](/ja/docs/cookbook/h3-server)** — コールバックまたは非同期 HTTP/3 ハンドラによる UDP エンドポイント。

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
- **[スケジューラ](/ja/docs/cookbook/scheduler)** — `TimerInterval` と `Interval` ループ、ジッター付きタイマー、`CronExpr` スケジュール、およびデッドラインヒープ。

## コレクションと状態 {#collections-state}

- **[コレクションのイディオム](/ja/docs/cookbook/collections)** — グループ化、
  カウント、ソート、`Map.entry` パターン。
- **[内部可変性](/ja/docs/cookbook/interior-mutability)** —
  `Cell` / `RefCell` / `OnceCell` / `LazyCell` の判断ツリー。
- **[タスク間での状態共有](/ja/docs/cookbook/shared-state)** —
  `Shared<T>`、アトミック、`Mutex<T>`、`RwLock<T>`、チャネルベースのアクター。
- **[所有権の共有](/ja/docs/cookbook/shared-ownership)** — `Shared<T>` のセマンティクス、
  `Weak<T>` による循環参照の解消。

## 証明を行う型 {#types-that-prove-things}

- **[篩型のパターン](/ja/docs/cookbook/refinements)** — 正数 /
  非ゼロ / 範囲内、長さインデックス付きコレクション、パターン検証済みテキスト、
  パラメータ間の篩。
- **[形状安全な配列](/ja/docs/cookbook/shape-safe)** —
  コンパイル時次元チェックを備えた `StaticVector` / `StaticMatrix` と、実行時形状の `DynTensor<T>`。
- **[`calc` 証明](/ja/docs/cookbook/calc-proofs)** — 関数本体内での等式推論。
- **[`@verify(formal)` の追加](/ja/docs/cookbook/adding-verification)** —
  実行時チェックを SMT 証明済み不変条件へ昇格させる。
- **[リフレクション対応の述語](/ja/docs/cookbook/logic-functions)** —
  検証器が自動展開できる純粋関数の書き方。
- **[SMT 失敗のデバッグ](/ja/docs/cookbook/smt-debug)** — 反例診断、
  タイムアウト、戦略のエスカレーション。
- **[OWL 2 推論](/ja/docs/cookbook/owl2-reasoning)** — オントロジー分類、整合性検証、`count_o`、および Functional-Style Syntax のラウンドトリップ。

## メモリ {#memory}

- **[実践における参照](/ja/docs/cookbook/references)** —
  `&T` vs `&checked T` vs `&unsafe T` の使い分け。
- **[アリーナ](/ja/docs/cookbook/arenas)** — `GenerationalArena`、スナップショットと一括リセット、`MemStackAllocator`、およびスコープ付きアロケーションコンテキスト。

## メタプログラミング {#metaprogramming}

- **[`@derive(...)` を書く](/ja/docs/cookbook/write-a-derive)** —
  `@derive(DisplayAll)` と `@derive(Getters)` の完全なウォークスルー。

## システム {#systems}

- **[CLI ツール](/ja/docs/cookbook/cli-tool)** — `core.cli` アプリケーションとサブコマンド、TOML 設定ファイル、エラーチェーン、終了コード、およびスピナー。
- **[Elm ループを用いた TUI](/ja/docs/cookbook/tui)** — 7 層ターミナルフレームワーク、
  シーン、イベント処理。
- **[FFI](/ja/docs/cookbook/ffi)** — C ライブラリの呼び出し、境界契約、
  所有権の移転。
- **[シェルスクリプティング](/ja/docs/cookbook/shell-scripting)** — 型安全なエスケープ、構造化並行性、型付きコマンド DSL。

## テストとリンティング {#testing-linting}

- **[テストレシピ](/ja/docs/cookbook/testing-recipes)** — `@property` テスト、`@test_case`、モックコンテキスト、`catch_unwind`、ベンチマークベースライン。
- **[リンターレシピ](/ja/docs/cookbook/linter-recipes)** — ベースライン、pre-commit フック、PR 専用ゲート、カスタム AST ルール。

## 関連項目 {#see-also}

- **[チュートリアル](/ja/docs/tutorials)** — URL 短縮サービス、パーサーコンビネータ、
  検証済みデータ構造、ETL パイプライン、MNIST 分類器を構築する、より長いエンドツーエンドのガイド。
- **[ガイド](/ja/docs/guides/best-practices)** — FAQ、パフォーマンス、セキュリティ、
  トラブルシューティング。
