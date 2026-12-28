---
sidebar_position: 2
title: スタイルガイド
description: 命名、フォーマット、インポート、イディオム — 標準ライブラリが準拠する規約集。
locale: "ja"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/ja/docs/guides/style-guide"
---

# スタイルガイド {#style-guide}

`core/` およびコンパイラ自身で使われている規約です。`verum fmt` によって自動適用され、（オーバーライド設定付きで）`verum lint` によって強制されます。

## クイックスタート {#quick-start}

このガイドのすべての命名規則とフォーマット規則（`SCREAMING_SNAKE_CASE` の定数、`UpperCamelCase` の型およびバリアント、`snake_case` の関数、修飾付きバリアントのパターンマッチ）に従ったリファレンススニペットです。

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## スタイル早見表 {#style-cheat-sheet}

| 要素 | 規約 | 例 |
|---|---|---|
| 型、レコード、直和バリアント、プロトコル | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| 関数、メソッド、ローカル変数、フィールド、モジュール | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| 定数および静的変数 | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| 可視性 | `public`、`public(cog)`、`public(super)`、デフォルトは非公開 | `public fn open(...)` |
| フォーマット（`verum.toml` `[fmt]`） | インデント 4 スペース、`max_width = 100`、末尾カンマ、ソート済み `mount` | `verum fmt --check` |
| テスト | `tests/*.vr` 配下のトップレベル `@test` / `@property` | `verum test` |

## 命名規則 {#naming}

### 型 {#types}

`UpperCamelCase` を使用します。型コンストラクタ（バリアント）も同じ表記です。

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### プロトコル {#protocols}

`UpperCamelCase` で、通常は動詞または形容詞にします。

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### 関数・メソッド・変数 {#functions-methods-variables}

`snake_case` を使用します。

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### 定数・静的変数 {#constants-statics}

`UPPER_SNAKE_CASE` を使用します。

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### モジュール {#modules}

`lower_snake_case` を使用し、概念を表す場合は単数形、モジュールが複数のインスタンスを集約する場合は複数形にします。

```
core.net.tcp           // 概念
core.collections       // 型群のコレクション
core.math.linalg       // サブ領域
```

### ジェネリックパラメータ {#generic-parameters}

大文字 1 文字で、可能な限り意味のある文字を選びます。単一の型パラメータには `T`、キーと値には `K`/`V`、エラーには `E`、関数には `F`、状態には `S`、イテレータには `I` を使います。

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### ライフタイム {#lifetimes}

Verum ではシグネチャにライフタイム注釈を必要としません — 参照の安全性は CBGR とエスケープ解析が管理します。ライフタイムトークン（`'a`、`'b`）は可読性や他言語からの移行のためにパーサによって受理されますが、破棄されるため借用制約を強制しません。慣用的な Verum コードでは省略してください。

## フォーマット {#formatting}

最終的な基準は `verum fmt` です。主な強制ルールは次のとおりです。

- **スペース 4 つのインデント。** タブは禁止です。
- **行幅は 100 文字まで。** URL と長いリテラルは例外です。
- **末尾カンマ** を複数行のリスト / タプル / レコードに付けます。
- **1 行 1 文。** 例外として、80 文字以内の 1 行制御フロー（`if x { foo() } else { bar() }`）は許容されます。
- **型注釈は束縛側に付けます**: `let x = 42 : Int;` ではなく、`let x: Int = 42;` とします。

### 波括弧 {#braces}

開き波括弧は宣言と同じ行に置きます。

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

次のように改行してはなりません。

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### フィールド初期化子 {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

レコード更新のための `..other` は最後に置き、末尾カンマは付けません。

```verum
let v2 = User { name: "Bob", ..user };
```

## インポート {#imports}

### 並び順 {#ordering}

1. 標準ライブラリ（`mount core.*`）。
2. 外部 cog。
3. 現在の cog（`mount self.*`、`mount super.*`、`mount cog.*`、または子モジュール相対の `mount .submod.*`）。

グループ間には 1 行の空行を入れ、各グループ内はアルファベット順に並べます。

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// 例示用の外部 cog
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### グロブインポート {#glob-imports}

プレリュード風のモジュール（`mount core.*`）では許容されます。それ以外では避け、何を取り込むかを明示してください。

## 可視性 {#visibility}

- デフォルトは非公開（private）にし、エクスポートする API には `public`（`pub` も同義語として受理されます）を使います。
- cog スコープのアクセスを表現するには `public(cog)`（または `pub(cog)`）を使用します。`internal` は別の修飾子であり、アクセスチェッカでは定義元モジュール内のみに制限されています。
- 制限付きアクセスに依存する前に [インポート可視性の制限事項](/ja/docs/language/modules#visibility) を確認してください。ソースインポートではこれらの要素が拒否される場合があり、プロジェクトの読み込み経路によっては制限が保持されません。
- ドキュメント化する公開要素には `///` ドキュメントコメントを付けます。

## ドキュメント {#documentation}

- `///` ドキュメントコメントは直後の要素に紐付きます。
- `//!` インナードキュメントコメントは囲んでいるモジュールに紐付きます。
- 用例を豊富に含むドキュメントコメントを優先してください。標準ライブラリでも多用されています。

```verum
/// `Int.MAX` で飽和させながら値を 2 倍にします。
///
/// # Examples
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## エラー {#errors}

- 非自明な関数では、文字列エラーよりも型付きエラーの直和型を優先します。

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- `core.base.Error`（文字列ベースの万能型）は、ちょっとしたスクリプトや最内層のラッパーに限って使用します。
- エラー連鎖が明瞭に表示されるようエラー型に対して `Display`（および有用な箇所では `Debug`）を明示的に実装し、構造的等価性と複製には `@derive(Clone, Eq)` を使用します（通常のソースパスで `W0507` を発生させる `@derive(Debug, Display, Error)` は避けてください）。

## 篩型の規約 {#refinement-conventions}

- 篩は短く決定可能に保ちます。長くなる場合は、名前付き述語を持つ純粋ヘルパーへ切り出します。

  ```verum
  // 良い例
  type Positive is Int { self > 0 };

  // リファクタリング例
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- 飾りとして篩を付けないでください。呼び出し側にも呼び出される側にも利益がないなら、篩は取り除きます。

## 参照 {#references}

- デフォルトは `&T` にし、エスケープ解析に昇格させます。
- チェックが除去されたことをコンパイラに保証させたい場合（クリティカルなホットパス）には `&checked T` を使います。
- `&unsafe T` は、その安全義務を説明する `// SAFETY: ...` コメントを添えてのみ使用します。

## コンテキスト節 {#context-clauses}

- 注入された依存関係を論理的順序で並べます：データリソースを先頭、ロギングや通知コンテキストを 2 番目、計測／メトリクスを 3 番目に配置します。（コンテキストは `using [...]` を通じて実行時の依存性注入を宣言するものであり、`Pure`、`IO`、`Async`、`Mutates` などのコンパイラ推論による計算特性は別個に追跡され、`using` には決して現れません。）

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- 実際に使用するコンテキストだけを宣言してください。「念のため」で追加してはなりません。静的解析器が未使用のコンテキストを警告します。

## 非同期処理 {#async}

- 非同期 Future の名前は状態ではなくタスクにちなんで付けます。`user_future` ではなく `fetch_user` のようにします。
- `Poll` に対する深いネストの `match` よりも、短い `.await` チェーンを優先します。
- 呼び出し元が戻る前に完了する必要がある並行処理には、単独の `spawn` よりも `nursery { }` を優先します。

## テスト {#tests}

- テストは `src/` と分けて `tests/` 配下に配置します — `verum test` は `tests/` 配下の `.vr` ファイルを再帰的に検出します。
- 単体テストや結合テストには `@test`、パラメータ化テストには `@test_case(...)`、プロパティベーステストには `@property` を使用します。
- テスト名は `fn test_<what>_<circumstance>()` または `fn <what>_should_<outcome>()` の形式にします。

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## コミットメッセージ（cog 全体の規約） {#commit-messages-cog-wide-convention}

```
feat(area): ...       - 新機能
fix(area): ...        - バグ修正
perf(area): ...       - パフォーマンス改善
refactor(area): ...   - 機能変更を伴わない整理
docs(area): ...       - ドキュメントのみの変更
test(area): ...       - テストのみの変更
build(area): ...      - ビルドシステムの変更
```

## フォーマッタ設定 {#formatter-configuration}

`verum fmt` は `verum.toml`（または `.verum.toml`）で設定します。

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

CI では `verum fmt --check` を、エディタの保存時フォーマット連携では `verum fmt --stdin` を使用してください。`fmt: off` のようなインラインコメントマーカーは `verum fmt` によって認識されません。実行ごとにパースエラー時の挙動を上書きするには `--on-parse-error fallback|skip|error` を使用します。

## 関連項目 {#see-also}

- **[ベストプラクティス](/ja/docs/guides/best-practices)** — より大きな視点での設計パターン。
- **[FAQ](/ja/docs/guides/faq)** — よくある質問への簡潔な回答。
