---
sidebar_position: 12
title: Lint ルール
description: "Verum ドキュメント: Lint ルール。"
locale: "ja"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/ja/docs/reference/lint-rules"
---

# Lint ルールカタログ {#lint-rules-catalogue}

ここにまとめられた Lint ルールは **safety**（安全性）、**verification**（検証）、**performance**（パフォーマンス）、**style**（スタイル）の 4 つのカテゴリに分類され、プリセットを選択した際にそれぞれ異なる意味を持ちます。

- `strict` プリセットは、すべての **safety** および **verification** の警告を *error* に昇格させます。「一切の見逃しを許さない」厳格なラインを求める CI ゲートで使用します。
- `relaxed` プリセットは、warning を *info* に、info を *hint* に降格させます。ビルドを失敗させない IDE フレンドリーな提案モードです。
- `recommended` プリセット（デフォルト）は、各ルールを組み込みの深刻度のまま維持します。両者の中間にあたります。

すべてのルールは安定したケバブケース（kebab-case）の名前を持ちます。`[lint.severity]`、`@allow / @deny / @warn` 属性、および `--severity` フィルタに渡すのはこの名前であり、リンターが同じものを 2 通りの綴りで書かせることはありません。

ターミナルを離れずにバイナリ自体からルールを調べたり出力したりするには、以下のように実行します。

```bash
verum lint --list-rules                # カテゴリ付きのアルファベット順ダンプ
verum lint --explain unused-import     # 1 つのルールの完全なドキュメントと例
```

設定については **[リファレンス → Lint 設定](/ja/docs/reference/lint-configuration)** を参照してください。
CLI の使い方については **[リファレンス → CLI コマンド → `verum lint`](/ja/docs/reference/cli-commands#verum-lint)** を参照してください。

:::tip{title="ルール記述テンプレート"}
以下の各ルールエントリは同じ形式に従っています。

- `` ### `<rule-name>` — *<level>* [— <category>] `` 見出し。
- ルールが捕捉するバグの形状を説明する 1 行要約。
- **発火する例（fires-on）** — ルールをトリガーする最小限のスニペット。
- **発火しない例（silent-on）** — 修正後の形式を示すスニペット。
- `[lint.<section>]` 配下の設定項目（ルールに設定がある場合）。
- 関連ルールへの相互参照。

カスタムルールを作成する際も同じテンプレートに従うと、生成されたドキュメントページがこのカタログの他の部分と統一感のある見た目になります。
:::

## 検証 {#verification}

Verum 独自のカテゴリです。他の言語にはこのレイヤーが存在しないため他のリンターでは表現できない、篩型、形式検証、および証明の正当性のギャップを扱います。

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

篩型のパラメータまたは戻り値を持つ関数に `@verify` アノテーションがありません。篩型は証明義務を表すものであり、それを証明しない関数は実行時にチェックの負担を押し付けることになります。

```verum
// 発火する
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// 抑制される — 義務が形式的に検査されるようになる
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — AST 駆動 {#redundant-refinement-hint-ast-driven}

常に `true` に評価される篩述語は、篩のない基底型に対して何も制約を追加しません — `{ … }` を削除して簡素化してください。

```verum
// 発火する（述語が常に true）
type Always is Int{ true };

// 抑制される — 境界に意味がある
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — AST 駆動 {#empty-refinement-bound-error-ast-driven}

**値が存在しない（no inhabitants）**篩境界です — この型は決して値を持つことができません。ほとんどの場合コピー＆ペーストのミスです。診断メッセージには空の範囲が出力されます。

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

公開関数が篩なしの生の `Int` / `Text` パラメータを受け取るか返しています。型システムが使用制約を表現できないため、あらゆる呼び出し元が任意の値を渡せてしまい、バグが実行時まで検出されません。デフォルトではオフです。有効にするには以下のように設定します。

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// 発火する（生の Int パラメータ）
public fn add(a: Int, b: Int) -> Int { a + b }

// 抑制される — 使用制約が型レベルで明示されている
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

関数がシグネチャの任意の位置で篩型を使用していますが、`@verify(...)` がありません。そのままでは型レベルの義務が実行時にしか検査されず、篩型の静的検証としての価値が失われます。有効にするには以下のように設定します。

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// 発火する
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// 抑制される — @verify（任意の戦略）がある
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

すべての公開関数は `runtime`、`static`、`formal` などの検証戦略を宣言すべきです。すべてのプロジェクトがすべての公開関数を形式検証したいわけではないため、デフォルトは `hint` です。有効にするには以下のように設定します。

```toml
[lint.verification_policy]
public_must_have_verify = true
```

セキュリティ重視のコードベースでは、これにより「`@verify` の付け忘れ」をビルドエラーに変えることができます。

## 安全性 {#safety}

### `parse-error` — *error* {#parse-error-error}

メタ・ルールです。パーサーの失敗を構造化診断として表面化させ、そのファイルでは Lint パイプラインの AST 側半分がスキップされたことをユーザーに知らせます。上記のテキストスキャンルールは引き続き実行されますが、AST 駆動パス（篩型 / ケイパビリティ / コンテキスト / 線形性 / ファイル横断）はパース済みの `Module` を必要とするため実行され**ません**。

パーサーエラー 1 件につき 1 つの問題が出力されます（パーサーが回復可能な場合は小さなリストを報告することがあります）。診断にはパーサー自身のスパンとメッセージが含まれ、`suggestion` フィールドがある場合はパーサーの回復ヒントが入ります。

```text
// 発火する — 波括弧の不一致
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// 抑制される — 整形式
fn main() { let x = 1; }
```

このルールは常にオンです。AST カバレッジが失われるのはユーザーの選択ではなく常に壊れたファイルを反映しているため、`[lint.severity]` や `@allow` で抑制することはできません。抑制するにはパースエラーを修正してください。

### `missing-context-decl` — *error* {#missing-context-decl-error}

スコープ内に対応する `using [Logger]` 宣言がないまま、関数がコンテキスト（例：`Logger.info(...)`）を使用しています。実行時にはコンテキスト欠落パニックで失敗するところを、リント時に捕捉します。

```verum
// 発火する — Database が宣言されていない
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// 抑制される
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

`mut` 変数が `spawn` クロージャによってキャプチャされています。親とスポーンされたタスクの双方が同じメモリに書き込めるため、データ競合のリスクがあります。

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // 発火する
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

コンテキストなしのエラー伝播です — `?` は*何を試みていたのか*を伝えずに内部エラーをそのまま再スローします。結果として得られるメッセージが実用的になるよう、`.context("…")` を追加してください。

```verum
let bytes = fs.read("config.json")?;            // 発火する
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

`Result<T, E>`（または任意の `@must_use` 型）を返す関数の結果が検査されずに破棄されています。エラーが黙って消えてしまいます。

```verum
// 発火する — エラーが破棄されている
write_to_disk(&buf);

// 抑制される — 明示的な処理
let _ = write_to_disk(&buf);          // 意図的な破棄
write_to_disk(&buf)?;                 // 伝播
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

手動のリソース解放メソッド（`close()` や `free()`）を定義している型に自動デストラクタ実装がありません。呼び出し側が明示的な `close()` 呼び出しを忘れないことに依存すると、早期リターンやエラーパスでリソースがリークします。

`core.base.protocols` にある Verum の標準ライブラリデストラクタプロトコルは `Drop`（`fn drop(&mut self)`）であり、所有された値がスコープを抜けるとランタイムによって自動的に呼び出されます。

```verum
// 発火する — デストラクタプロトコルがない手動の close()
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// core.base.protocols.Drop を用いた慣用的な RAII クリーンアップ
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="現在のテキストスキャン検査"}
`missing-cleanup` のテキストスキャンパスは現在、`implement Drop for <Type>` ではなく `implement Cleanup for <Type>` ヘッダを検査します。リソース型が `Drop` を実装しているにもかかわらず `missing-cleanup` が発火する場合は、宣言に `@allow("missing-cleanup", reason = "implements Drop")` を付けて抑制してください。
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

タイムアウトなしのブロッキング呼び出し（`recv`、`await`、`join`）です。停止したピアによって呼び出し元が永久にハングする可能性があるため、デッドラインを指定してください。

```verum
let v = rx.recv();                              // 発火する — 永久にブロックする
let v = timeout(5.secs(), rx.recv_fut()).await; // 抑制される
```

`recv_with_timeout` は存在しません。`Receiver` が提供するのは同期的な `recv` / `try_recv` と await 可能な `recv_fut()` であり、デッドラインは `core.async.timer` にある汎用コンビネータ `timeout(duration, future)` から与えます。（`send_timeout` は存在しますが非対称な片割れであり、そのドキュメントコメント自体が書かれたことのない `recv_timeout` に言及しています。）

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

公開関数が API で `&unsafe T` を露出しています。unsafe ティアはゼロオーバーヘッドですが、すべての呼び出し箇所で手動の安全性証明を必要とします。公開サーフェスから排除することで、すべての利用者ではなく実装者のコード内に証明を閉じ込めることができます。

```verum
// 発火する
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// 抑制される — unsafe な内部実装を checked なサーフェスの背後にラップする
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // ティアはキャストメソッドではなく参照の一部です: `&unsafe x` と書き、
    // `x.as_unsafe()` とは決して書きません — そのようなメソッドはどこにも宣言されておらず、
    // 文法にも存在しません。
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

関数が `unsafe { ... }` ブロックを宣言しているにもかかわらず、`@cap(...)` 属性を持っていません。Verum のケイパビリティシステムはあらゆる安全性緩和を型レベルで明示します。このルールはその規約を静的な検査へと変換します。（注：`@cap(...)` は現在コンパイラの属性バリデータに未登録であり、`W0400` を出力します。[属性レジストリ](/ja/docs/reference/attribute-registry)を参照してください。）

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // 発火する

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // 抑制される
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

FFI 宣言についても同様です。外部境界のケイパビリティを追跡可能に保つため、`@ffi(...)` または `@extern(...)` が付いたアイテムも `@cap(...)` を宣言すべきです。

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // 発火する

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // 抑制される
```

### `forbidden-context` — *error* {#forbidden-context-error}

プロジェクトの `[lint.context_policy.modules]` がそのモジュールパスで禁止しているコンテキスト（`using [X]`）を関数が使用しています。デフォルトではオフです。ルールを宣言してオプトインします。

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

最も具体的な一致が優先されます（`"core.math.*"` は `"core.*"` に勝ちます）。診断メッセージにはモジュールパス、違反したコンテキスト、一致した glob、および理由が表示されます。

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## パフォーマンス {#performance}

### `large-copy` — *warn* {#large-copy-warn}

256 バイト以上（デフォルト）のレコードが参照渡しではなく値渡しされており、呼び出しごとに大量のバイトをコピーしています。

```verum
fn render(scene: Scene) { … }         // 発火する（Scene が大きい）
fn render(scene: &Scene) { … }        // 抑制される
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

CBGR（ケイパビリティ付き世代参照）で管理された参照の間接参照を多数含むタイトなループです。1 回の間接参照ごとに `< 15 ns` の目標オーバーヘッドがかかりますが、コンパイラが安全性を証明できる `&checked` に昇格させると 0 ns に削減されます。

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // 発火する — &data は管理参照
}
// 昇格後:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

容量制限のない `unbounded_channel()` は、不均衡な生成負荷がかかった際に OOM まで増加する可能性があります。上限を明示的に指定してください。

```verum
let (tx, rx) = unbounded_channel();              // 発火する
let (tx, rx) = bounded(1024);       // 抑制される
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

この地点より後で使われない値に対する `.clone()` です — ムーブすればコストがかかりませんでした。借用を取り除くリファクタリングを行った際によく発生します。

```verum
// 発火する — `name` は最後の使用箇所で消費されるためクローン不要
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// 抑制される — ムーブ版は文字数も少なく高速
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` は末尾の `.clone()` を自動的に除去します。ボットの `fix.edits` ペイロードには LSP コードアクション用の正確なバイト範囲が含まれます。

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

`[lint.cbgr_budgets]` で宣言されたモジュールごとの CBGR 間接参照コストのバジェットを強制します。実効の間接参照あたりコストが `max_check_ns` バジェットを上回るモジュール内で管理された CBGR 参照（`&` / `&mut`）を使用するとこのルールが発火します。ホットな参照を `&checked`（コンパイラ証明済み、0 ns）または `&unsafe`（手動の安全性証明、0 ns）に昇格させてください。

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # オプションのプロファイル JSON

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = 管理参照を禁止
```

解決時は最も具体的なモジュールパターンが選択され、該当しない場合は `default_check_ns` にフォールバックします。`measurements` が以下のスキーマに一致する読み取り可能な JSON プロファイルを指している場合、モジュールに記録された `deref_ns_p99` が `max_check_ns` と比較されます（`max_check_ns < deref_ns_p99` の場合に発火します）。

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

`measurements` が省略された場合、存在しない場合、またはパースできない場合は、静的な間接参照あたり 15 ns の推定値を用いて強制されます（設定されたファイルのパースに失敗した場合は stderr に警告が出力されます）。バジェットが 15 ns 未満のモジュールでは、すべての管理 `&` / `&mut` 参照に対して静的にフラグが立てられます。

## スタイル {#style}

### `unused-import` — *warn* {#unused-import-warn}

ファイル内で一度も使われていないインポートを含む `mount` 文です。ファイルがパースできる場合は AST ベースで判定し、パースできない場合はテキストスキャンにフォールバックします。

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

有効な Verum としてコンパイルできない、あるいはかつて有効だったが削除された Rust 風の記法やその他の非推奨構文です。診断メッセージには正しい置換先が出力されます。

| Rust 風の記法 | Verum |
|---------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` パス区切り文字 | `.` |

`Box::new(x)` については、提案された変更を手動で適用してください。`Vec<T>` などの他の検出結果には `verum lint --fix` が適用できる編集情報が含まれます。

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

本体が空または `()` のみの `match` アームです。アームを削除して（`_` のキャッチオールに処理させる）、あるいは本体を追加してください。

### `todo-in-code` — *warn* {#todo-in-code-warn}

本番コード（すなわち `tests/` や `benches/` 以外）に含まれる `TODO` / `FIXME` / `HACK` コメントです。`[lint.severity]` または `[lint.per_file_overrides]` を使って深刻度を設定したり、パスごとに抑制したりできます。

### `single-variant-match` — *hint* {#single-variant-match-hint}

`_` 以外のアームが 1 つしかない `match` です。`if let` の方が短く明瞭です。

```verum
// 発火する
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// 推奨
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

明示的な型注釈がない複雑な式（チェーンされたメソッド呼び出し、ジェネリック呼び出し）です。型注釈を付けることで、推論された型が読み手に見えるようになります。

### `shadow-binding` — *info* {#shadow-binding-info}

`let` 束縛が外側のスコープの束縛をシャドウイングしています。`@allow("shadow-binding")` で局所的に抑制するか、`[lint.severity]` 配下で深刻度を調整してください。

```verum
let x = 1;
{
    let x = 2;     // 発火する
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

識別子がプロジェクトの `[lint.naming]` 規約に一致していません。対象構文は `fn`、`type`、`const`、`variant`、`field`、`module`、`generic` です。認識される値は以下の通りです。

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # FFI / 規約の例外
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // 発火する（fn は snake_case である必要あり）
type bad_type is Int;    // 発火する（type は PascalCase である必要あり）
```

### `max-line-length` — *hint* {#max-line-length-hint}

ソース行が `[lint.style].max_line_length` 文字を超えています。バイト数ではなく UTF-8 の*文字数*をカウントします。デフォルトは 100 で、0 に設定すると無効になります。

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

関数本体が `[lint.style].max_fn_lines` を超えています。長さはアイテムのソーススパン（`fn` キーワードから閉じ波括弧まで）から計算されます。デフォルトは 80 です。

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

関数が `[lint.style].max_fn_params` より多くのパラメータを宣言しています。デフォルトは 5 です。

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

`match` 式が `[lint.style].max_match_arms` より多くのアームを持っています。AST を走査するため、ネストされた `match` は独立して検査されます。デフォルトは 12 です。

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

公開関数または公開型に `///` ドキュメントコメントがありません。検出処理はアイテムの直前のソース行を空行と `@` 属性をスキップしながら上方向にスキャンし、`///` が見つかれば抑制され、それ以外のものが見つかれば発火します。

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // 発火する

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // 抑制される
```

### `architecture-violation` — *error* {#architecture-violation-error}

`mount` がレイヤー境界を越えている（`allow_imports` に含まれていない）か、明示的な禁止ルールに一致しています。デフォルトではオフです。レイヤーや禁止ルールを宣言してオプトインします。

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

レイヤーの解決：最も具体的な先頭セグメントプレフィックス一致で解決されます。
禁止ルールの解決：`"core.crypto"` のようなキーは `core.crypto` およびその配下のすべてのネストされたパス（`core.crypto.sign`, …）を対象とします。glob パターンも使用できます（`"core.*"`）。

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

正規表現の `pattern` ではなく `[lint.custom.ast_match]` ブロックを使用する、`[[lint.custom]]` 内のすべてのユーザー作成エントリをカバーするメタ・ルールです。各ユーザールールは自身の `name` で診断を出力し、標準の深刻度フロー（`[lint.severity]`、ファイルごとの上書き、ソース内 `@allow(...)`、`--severity` フィルタ）に参加します。

AST マッチャーは次の 4 つの形状を公開しており、Rust でパスを書かずにほとんどのチームが表現したいパターンを網羅しています。

| `kind` | セレクタ | 発火対象 |
|--------|-----------|----------|
| `method_call` | `method = "<name>"` | `recv.method(args)` 呼び出し |
| `call` | `path = "<a.b.c>"` | ドット区切りパスの自由関数呼び出し（`a.b.c(args)`） |
| `attribute` | `name = "<attr>"` | `@attr` が付いたアイテム |
| `unsafe_block` | （なし） | すべての `unsafe { … }` ブロック |

実例：

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

AST パターンルールは正規表現ルールよりも厳密に高精度です — `verum_ast.Visitor` 経由でパース済みモジュールを走査するため、文字列リテラルやコメント内のテキストには発火しません。完全なスキーマは [`[[lint.custom]]` · AST パターンルール](/ja/docs/reference/lint-configuration#ast-pattern-rules) に記載されています。

## ファイル横断ルール {#cross-file-rules}

これらのルールは 1 ファイルずつではなく、組み立てられたコーパス全体に対して動作します。すべてのファイル単位パスが完了した後の集約後フェーズで実行されるため、完全なマウントグラフ + 公開シンボルの全集合 + すべてのファイルのソースを参照できます。循環検出、デッドコード検索、公開 API の一貫性など、プロジェクト全体の視野を必要とするルールに適しています。

### `circular-import` — *error* {#circular-import-error}

マウントグラフ上で DFS を行い、すべての循環をその入口ノードで 1 回ずつ、メッセージ内の完全なチェーン（`a → b → c → a`）とともに報告します。コーパス内で完結している循環のみに発火します — 標準ライブラリの再エクスポートを経由して循環が隠蔽されるより難解なケースは `mount-cycle-via-stdlib` が捕捉します。

```verum
// 発火する — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a は b に依存
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // そして b は a に依存 — 循環
public fn from_b() { a.from_a(); }
```

標準的な修正方法：共有されている型を、双方からマウントできる第 3 のリーフモジュールへ切り出します。

### `orphan-module` — *hint* {#orphan-module-hint}

`src/` 配下にある `.vr` ファイルのうち、他のどのファイルからもマウントされていないものです。エントリポイント規約（`main.vr` / `lib.vr` / `mod.vr`）および、すでにマウントされているプレフィックスをドット区切り名に持つファイル（`mount foo` は `foo.bar` を暗黙的にカバーします）はスキップされます。

### `dead-module` — *hint* {#dead-module-hint}

マウントグラフを辿ってどのエントリポイントからも到達できないファイルです。`orphan-module` との違いは、`orphan-module` が*「誰からもマウントされていない」*であるのに対し、`dead-module` は*「エントリポイントからのどのマウントチェーンもそこに到達しない」*という点です — チェーン自体がデッドコードであれば、マウントされていながら到達不能なファイルになり得ます。

### `unused-public` — *hint* — オプトイン {#unused-public-hint-opt-in}

他のどのファイルにも独立した識別子として名前が現れない公開シンボルです。ヒューリスティックな判定であり、修飾付きのリネームやリフレクション的な使用は対象外です。コンシューマがワークスペース外に存在するライブラリプロジェクトでの不要な報告を避けるため、デフォルトではオフです。オプトインするには以下のように設定します。

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

自身のファイル内に呼び出し元がない非公開シンボルです。`unused-public` を補完するものであり、両者を合わせることで可視性境界の両側にあるデッドコードを網羅します。`main` / `init` / `_start` は実行時エントリポイントとして外部から参照されるためスキップされます。

```verum
// 発火する — helper は非公開で一度も呼ばれていない
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// 抑制される — main が helper を呼び出している
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

将来使うために意図的に残しているシンボルについては、宣言に `@allow("unused-private")` を付けてください。ファイル全体でルールを無効化することなく、その 1 つのアイテムだけ警告を抑えられます。

### `inconsistent-public-doc` — *hint* — オプトイン {#inconsistent-public-doc-hint-opt-in}

モジュールが K 個の公開シンボルをエクスポートしており、そのうち M 個に `///` ドキュメントコメントがあるとき、0 < M < K の場合（一貫性がないケース）に発火します。すべてに付いている場合と一切付いていない場合は放置されます（ドキュメントを不要とするモジュールも正当に存在するため、それはユーザーの判断に委ねられます）。オプトインするには以下のように設定します。

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

ユーザーコーパスのファイルが、プレフィックスの後の最初のセグメントがトップレベルのユーザー名前空間と重なる標準ライブラリパス（`core.X`、またはレガシーな `stdlib.X`）をマウントしています。標準ライブラリがリンターからはブラックボックスに見えるために `circular-import` が見逃してしまう往復循環を捕捉します。誤検出はまれですが発生し得るため、そのパスが別名への正当なフォワードである場合は `@allow("mount-cycle-via-stdlib")` で抑制してください。

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

公開シンボルのシグネチャが `&unsafe` または `unsafe fn` に言及しています。プロジェクトの公開 API 境界における意図しない unsafe サーフェスの漏洩を捕捉します。シグネチャのスキャンは宣言のソースに対するテキストレベルで行われますが、これらのトークンは安全なコードには実質的に現れないため誤検出率は低いです。

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

論理積内の真偽値等価チェック（たとえば `flag == true && ...` や `a == false && ...`）を検出する AST 駆動の検証パス（`lint_engine.rs` の `BoolEqInConjunctionPass`）です。直接の真偽値述語や否定を用いた方が明瞭であり、冗長な SMT エンコーディングを回避できます。

## 深刻度 / カテゴリ相互参照表 {#severity-category-cross-reference}

| ルール | カテゴリ | デフォルト | 実装 |
|------|------|---------|----------------|
| `missing-context-decl` | safety | error | text-scan |
| `deprecated-syntax` | style | error | text-scan + autofix |
| `mutable-capture-in-spawn` | safety | error | text-scan |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | text-scan |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | text-scan |
| `missing-error-context` | safety | warn | text-scan |
| `large-copy` | performance | warn | text-scan |
| `unused-result` | safety | warn | text-scan |
| `missing-cleanup` | safety | warn | text-scan |
| `unbounded-channel` | performance | warn | text-scan |
| `missing-timeout` | safety | warn | text-scan |
| `redundant-clone` | performance | warn | text-scan |
| `empty-match-arm` | style | warn | text-scan |
| `todo-in-code` | style | warn | text-scan |
| `unsafe-ref-in-public` | safety | warn | text-scan |
| `cbgr-hotspot` | performance | info | text-scan |
| `single-variant-match` | style | hint | text-scan |
| `missing-type-annotation` | style | hint | text-scan |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST**  |
| `verify-implied-by-refinement` | verification | warn | **AST**  |
| `public-must-have-verify` | verification | hint | **AST**  |
| `unsafe-without-capability` | safety | warn | **AST**  |
| `ffi-without-capability` | safety | warn | **AST**  |
| `forbidden-context` | safety | error | **AST**  |
| `architecture-violation` | style | error | **AST**  |
| `cbgr-budget-exceeded` | performance | warn | **AST**  |
| `naming-convention` | style | warn | **AST**  |
| `max-line-length` | style | hint | **AST**  |
| `max-fn-lines` | style | hint | **AST**  |
| `max-fn-params` | style | hint | **AST**  |
| `max-match-arms` | style | hint | **AST**  |
| `public-must-have-doc` | style | hint | **AST**  |
| `circular-import` | style | error | **AST** (corpus) |
| `orphan-module` | style | hint | **AST** (corpus) |
| `unused-public` | style | hint | **AST** (corpus, opt-in) |
| `unused-private` | style | hint | **AST** (corpus) |
| `dead-module` | style | hint | **AST** (corpus) |
| `inconsistent-public-doc` | style | hint | **AST** (corpus, opt-in) |
| `mount-cycle-via-stdlib` | style | warn | **AST** (corpus) |
| `pub-exports-unsafe` | safety | warn | text-scan |
| `parse-error` | safety | error | parser meta-rule |
| `custom-ast-rule` | style | warn | **AST** (user-authored) |
| `shadow-binding` | style | info | text-scan |

AST 駆動ルール（`verum_ast.Visitor` 上に構築）はその関心領域において誤検出がゼロです — `redundant-refinement` がテキストスキャンルールのように文字列リテラルやコメント内の `{ true }` に惑わされることはありません。これら 2 つのエンジンは互いに補完し合います。AST ルールは*構造*を読み取り、テキストスキャンルールは*文字列*を読み取るため、それぞれがある形状の証拠に適したツールとなっています。

## コンパイラ内部の Lint ファミリー {#compiler-internal-lint-families}

上記のスタンドアロンな `verum lint` ルールは**ケバブケース（kebab-case）**の識別子を使用し、`verum lint --list-rules` によって列挙されます。これとは別に、組み込み（intrinsic）、ステージドメタ（staged-meta）、および標準ライブラリサブシステムにおける乖離を捕捉するため、コンパイル時（`verum build`）に発火するコンパイラ内部の Lint 群（`verum_compiler::lint` で定義）が存在します。これらは**スネークケース（snake_case）**の識別子と、3 つの予約範囲から割り当てられた `Wxxxx` / `Exxxx` コードを使用します。

* `09xx` — 組み込み呼び出し診断（`W0900`–`W0903`、`E0900`–`E0906`）。
* `10xx` — ステージドメタ評価診断（`W1000`–`W1002`、`E1000`–`E1005`）。
* `05xx` — stdlib API ハザード（`W0505` / `E0500`）。

`verum build` では、`-D <name>`、`-W <name>`、`-A <name>`、および `-F <name>` によって `verum_compiler::lint::LintConfig` が受け付けるビルド Lint（すべての `intrinsic_*` / `missing_intrinsic` ルール、`missing_docs`、`missing_param_docs`、`doc_integrity`、および `warnings`）を設定できます。これらのコンパイラ内部ファミリーは `verum lint` カタログとは別個のものであり、`verum lint --list-rules` には表示されません。

### `intrinsic_*` — 組み込み呼び出し診断 {#intrinsic-intrinsic-call-diagnostics}

`@intrinsic("name")` アノテーション付きの関数がレジストリ形状と一致しない方法で参照されたときに発火します。

| ルール | デフォルト | Warn / Error コード | 発火条件 |
|------------------------------|---------|-------------------|----------------------------------------------------------------------|
| `missing_intrinsic` | warn | `W0901` / `E0901` | レジストリエントリが存在しない `@intrinsic("name")` への参照。 |
| `intrinsic_arg_count` | error | `W0900` / `E0902` | 登録済み組み込み関数呼び出し箇所での引数の数の誤り。 |
| `intrinsic_arg_type` | error | `W0900` / `E0903` | 引数型の誤り — 組み込み関数の型チェックが呼び出し形状を拒否しました。 |
| `intrinsic_protocol_bound` | error | `W0900` / `E0904` | 引数型が組み込み関数のプロトコル境界（例：`+` に対する `Add`）を満たしていません。 |
| `intrinsic_platform` | error | `W0900` / `E0905` | 現在のターゲットプラットフォームではその組み込み関数が利用できません。 |
| `intrinsic_const_eval` | error | `W0900` / `E0906` | `@const` 評価された組み込み関数呼び出しが発散したか、型付きエラーを生成しました。 |
| `intrinsic_deprecated` | warn | `W0902` / `E0900` | 登録済みだが非推奨の組み込み関数への参照。置換先を提案します。 |
| `intrinsic_unstable` | warn | `W0903` / `E0900` | 不安定な組み込み関数への参照。allow へ設定変更すると警告が消えます。 |

### ステージドメタ診断 {#staged-meta-diagnostics}

ステージ規律に違反したときにステージドメタ評価器（`meta fn` / `meta(N)` / `@const` / `@derive` / `@cfg` 時評価パス）から発火します。

| ルール | デフォルト | Warn / Error コード | 発火条件 |
|-------------------------|---------|-------------------|----------------------------------------------------------------------------------------------|
| `stage_mismatch` | error | `W1000` / `E1001` | `meta` / `meta(N)` 関数内の `quote { ... }` が誤ったステージのコードを生成している（Stage N は Stage N−1 を生成しなければならない）。 |
| `cross_stage_call` | error | `W1000` / `E1002` | 高ステージの `meta` 関数が、下位ステージを呼び出すコードを生成する代わりに下位ステージ関数を直接呼び出している。 |
| `stage_overflow` | error | `W1000` / `E1003` | 関数が `Verum.toml` で設定された `max_stage_level` を超えるステージを宣言している。 |
| `cyclic_stage` | error | `W1000` / `E1004` | `meta` 関数間のステージ呼び出しグラフに循環が含まれている（コンパイル時に停止しなくなる）。 |
| `invalid_stage_escape` | error | `W1000` / `E1005` | ステージエスケープ `$(stage N){ expr }`（または `lift(expr)`）が無効または未束縛のステージを指定している。 |
| `unused_stage` | warn | `W1001` / `E1000` | `meta(N)` 関数が定義されているが、コンパイル中に一度も呼び出されていない。 |
| `stage_downgrade` | warn | `W1002` / `E1000` | `meta(N)` 関数が Stage N−2 以下のコードしか生成せず、より低いステージへダウングレードできる。 |

### Stdlib API ハザード {#stdlib-api-hazards}

| ルール | デフォルト | Warn / Error コード | 発火条件 |
|-------------------|---------|-------------------|-------------------------------------------------------------------------------------------------|
| `map_get_hazard` | warn | `W0505` / `E0500` | `Map.get_or(key, default)` または `Maybe` 戻り値に対するパターンマッチが推奨されるイディオムである箇所で `Map.get(key)` が使用されています。 |

## ルール深刻度の制御方法 {#how-to-control-rule-severity}

最も細かい単位から最も粗い単位まで、3 つの方法があります。

```toml
# 1. ルールごと、名前指定（最も精密）
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. プリセット指定
[lint]
extends = "strict"           # safety/verification の警告をエラーに昇格

# 3. カテゴリ別 — 上記のプリセット表を通じて暗黙的に指定。
```

さらにソース自体の中での呼び出し箇所制御も可能です — ケバブケースのルール名は文字列リテラルとしてクォートする必要があります（クォートなしでは `unused-import` は減算としてパースされます）。重複する場合は最も具体的なソーススパンが優先され、`@allow` は設定の深刻度ルックアップが実行される前に一致する診断を抑制します。

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* この型をより厳しいチェックに戻す */ };
```

`@allow` / `@deny` / `@warn` に渡すルール名は、`verum lint --list-rules` に表示されるケバブケース識別子と同じものです。

## 関連項目 {#see-also}

- **[リファレンス → Lint 設定](/ja/docs/reference/lint-configuration)** — 完全なスキーマ。
- **[リファレンス → CLI コマンド → `verum lint`](/ja/docs/reference/cli-commands#verum-lint)** — フラグ一覧。
- **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`。
