---
sidebar_position: 9
title: メタ関数
description: "@ 接頭辞のコンパイル時関数および式位置のコンパイラプリミティブの完全なレジストリ。"
locale: "ja"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/ja/docs/reference/meta-functions"
---

# メタ関数 {#meta-functions}

Verum は、宣言属性（`@derive(Clone)`）、ユーザー定義マクロ（`@sql_query("...")`）、
そしてここで解説する式位置の**メタ関数**に至るまで、コンパイル時およびコンパイラ
組み込みの構文に一貫して `@` 接頭辞を使用します。言語のどこにも Rust スタイルの
`!` 接尾辞は存在しません。

コンパイラは、パーサ（`verum_fast_parser`）、型チェッカ（`verum_types`）、および
VBC（Verum バイトコード）コード生成器（`verum_vbc`）で共有される単一の正規
レジストリ（`crates/verum_ast/src/meta_fn.rs::REGISTRY`）に対して、式位置の
すべての `@name(...)` 呼び出しを検証します。

## メンタルモデルと文法 {#mental-model-and-grammar}

文法では 21 個のコアメタ関数名を `meta_function_name` 配下に直接列挙しています。
残りの登録済み式位置フォームは `meta_call` を通じて式位置に到達します：

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

コンパイル時構成、トークン文字列化、および多相数値演算を組み合わせた最小限の例：

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### レジストリによる強制と診断 {#registry-enforcement-and-diagnostics}

式位置に出現するすべての `@name(...)` は、型推論が結果型を割り当てる前に
`verum_ast::meta_fn::REGISTRY`（およびオープンな `@builtin_*` 名前空間）に対して
チェックされます。暗黙的に `Unit` や `nil` へフォールバックすることはありません。

| コード | 条件 | 例 |
|--------|------|-----|
| `E0410` | 未知のメタ関数（コンパイルエラー）：`@name` が `verum_ast::meta_fn::REGISTRY` にも `@builtin_*` にも存在せず、スコープ内の `meta` 宣言にも一致しません。編集距離 3 以内に候補がある場合は "did you mean" の提案が含まれます。 | `@zzznotathing(1)` |
| `E0441` | `@name` はモジュール内で宣言された `meta` マクロに一致しますが、式レベルのマクロ展開がまだローワリングされていません。 | `@my_macro(1)` |
| `E0442` | `@name` は `Status::Unimplemented` として登録されています（言語で予約済みですが、ローワリングが存在しません）。`nil` を返すのではなく、名前を示して拒否されます。 | `@type_name(Int)` |
| `E0443` | 引数の個数が登録済みの `Arity` 契約（`Exact`、`Range`、または `AtLeast`）に違反しています。 | `@abs(1, 2, 3)` または `@abs()` |
| `E0444` | 引数の種類が登録済みの `ArgKind` 契約（`TextLiteral`、`Ident`、`Numeric`、`Float`、`Interval`）に違反しているか、キュービカル型マーカーが値位置で使用されています。 | `@sqrt("text")` または `@intrinsic(foo)` |
| `E0445` | プログラム自身の `@error("...")` 呼び出しによって発生したコンパイル時診断。 | `@error("unsupported target")` |
| `E0446` | 引数個数が 0 ではないメタ関数が括弧なしで裸のまま指定されています（ファーストクラスの値として渡すことはできません。ラムダでラップしてください）。 | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="裸の @name と @name()"}

アリティが 0 のメタ関数（`@file`、`@line`、`@column`、`@module`、`@function`、
`@builtin_i0`、`@builtin_i1`）は、括弧あり・なしのどちらでも記述できます：
`@file` と `@file()` は同一です。

アリティが 0 ではない正確なアリティを持つメタ関数は、関数値として裸のまま渡す
ことはできません。ラムダでラップしてください：

```verum
// E0446 で拒否される：
// integrate(@sin, 0.0, 3.14159265, 100000)

// 有効：
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## コンパイル時評価とキュービカル区間 {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **アリティ:** `AtLeast(1)` (`[Any]`) · **文法リスト:** あり · **状態:** 実装済み

配列サイズや定数宣言など、定数評価が要求される文脈において式のコンパイル時評価を
強制します。`@const` にはコンパイル時の値ローワリングが必要であり、VBC コード生成
より前に実体化できない式は拒否されます。

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### キュービカル区間プリミティブ {#cubical-interval-primitives}

登録された 6 つの区間演算は、検査済みの `Interval` オペランドを用いてキュービカル
型カーネル内で実行されます：

| 関数 | アリティ | 引数 | 戻り値 | 状態 |
|------|----------|------|--------|------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | 実装済み |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | 実装済み |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | 実装済み |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | 実装済み |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | 実装済み |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | 実装済み |

- `@builtin_i0` と `@builtin_i1` は区間の端点 `0` と `1` を生成します。
- `@builtin_interval_rev(i)` は端点反転（`1 - i`）を計算します。
- `@builtin_interval_meet(i, j)` と `@builtin_interval_join(i, j)` はド・モルガン束の
  交わり（meet: `i ∧ j`）および結び（join: `i ∨ j`）を計算します。
- `@builtin_interval_eq(i, j)` は 2 つの区間項の等価性を比較します。

### 空の面における `Glue` {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` は型 `Glue<A>(@builtin_i0, family, evidence)` の値を構成します。端点を表すプリミティブ `@builtin_i0` を直接指定してください。変数名が `i0` であることだけでは、面が空であることを証明できません。コンパイラは `family: pure fn(Interval) -> Type`、`evidence: fn(i: Interval) -> Equiv<family(i), A>`（`core.math.hott.I` は `Interval` の標準ライブラリエイリアスです）、および `base: A` を検査します。空の面には壁がないため、同値写像は適用されません。

射影を繰り返すと、同じ基底値を何度も取り出せます。そのため、`@builtin_glue_empty` は基底値がアフィン型の値または排他的借用の場合、エラー `E405` で拒否します。

`@builtin_unglue(g)` は検査済みの値 `g` から型 `A` の大域的な基底値を取り出します。`Glue` 型以外の引数を渡すとエラー `E0444` が発生します。この実行規則では空でない面上のグラフは構成できません。カーネルは未検査の `Glue` 項を受理しません。

### オープンな `@builtin_*` 名前空間 {#the-open-builtin-namespace}

`@builtin_*` 名前空間には、上記の登録済みの区間演算と `Glue` 演算が含まれます。`REGISTRY` に登録されていない名前には、標準ライブラリの宣言と専用の型付け規則が適用されます。以下のキュービカル演算にはそれぞれ固有の規則があります。

- `@builtin_hcomp(phi, walls, base)` — 区間範囲 `phi: Interval`、壁族
  `Interval -> A`、および基底証人 `base: A` に対する同質合成（homogeneous
  composition）を行います（引数 3 つ）。
- `@builtin_path_app(p, i)` — キュービカル `Path` `p` を `i: Interval` に適用
  します（引数 2 つ）。
- `@builtin_transport(p, x)` — 型のパス `p` に沿って `x` を輸送（transport）
  します（引数 2 つ）。

キュービカル**型**マーカー（型レベルの `@builtin_*` エイリアスターゲットなど）を
値位置で使用すると、`E0444` で拒否されます。

## コンパイル時診断 {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **アリティ:** `Exact(1)` (`[TextLiteral]`) · **文法リスト:** あり · **状態:** 実装済み

リテラルメッセージを伴うコンパイル時エラー（`E0445`）を発行し、コンパイルを
中断します。引数はテキストリテラルでなければなりません（それ以外は `E0444`）。

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **アリティ:** `Exact(1)` (`[TextLiteral]`) · **文法リスト:** あり · **状態:** 実装済み

リテラルメッセージを伴うコンパイル時警告を発行してコンパイルを続行し、`()` に
評価されます。引数はテキストリテラルでなければなりません。

```verum
@warning("deprecated configuration flag enabled");
```

## トークン操作 {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **アリティ:** `Exact(1)` (`[Any]`) · **文法リスト:** あり · **状態:** 実装済み

`expr` を評価することなく、整形されたソーステキストをコンパイル時 `Text` 定数と
して返します。

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **アリティ:** `AtLeast(0)` (`[Any]`) · **文法リスト:** あり · **状態:** 実装済み

0 個以上のリテラル引数をコンパイル時に単一の `Text` 定数へ畳み込みます。引数
0 個の `@concat()` も有効であり、空文字列 `""` に評価されます。リテラル以外の
引数はローワリング時に拒否されます。

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## ビルド構成 {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **アリティ:** `Exact(1)` (`[CfgPredicate]`) · **文法リスト:** あり · **状態:** 実装済み

`CfgEvaluator` を介してコンパイル時構成述語を評価し、`Bool` 定数を生成します。
サポートされている述語形式：

- フィーチャーフラグ：`@cfg(feature = "async")`
- ターゲット OS / アーキテクチャ / ポインタ幅 / エンディアン：`@cfg(target_os = "linux")`、
  `@cfg(target_arch = "aarch64")`、`@cfg(target_pointer_width = "64")`
- プラットフォームファミリ / モード：`@cfg(unix)`、`@cfg(windows)`、`@cfg(debug)`、
  `@cfg(test)`
- コンビネータ：`@cfg(all(unix, feature = "tls"))`、`@cfg(any(debug, test))`、
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

宣言属性またはブロック属性として使用した場合、`@cfg` は型検査の前に非アクティブな
項目、メソッド、バリアントケース、ペイロードフィールド、および文ブロックを除外
します。[属性](/ja/docs/language/attributes#conditional-compilation-cfg)および
[属性レジストリ](/ja/docs/reference/attribute-registry#conditional-compilation)を
参照してください。

## ソース位置 {#source-location}

5 つのソース位置メタ関数はすべて引数 0 個（`Exact(0)`）を取り、`meta_function_name`
に列挙されており、裸の形（`@file`）でも呼び出し形式（`@file()`）でも記述できます。

:::caution{title="@file、@line、および @column の現在のコード生成出力"}

`@module()` と `@function()` は囲むモジュールパスと関数名を生成します。
`@line()` と `@column()` は現在 `0` に評価され、`@file()` は呼び出し箇所ごとの
ソース位置がまだ VBC コード生成に引き回されていないため、囲むモジュールの接頭辞を
返します。

:::

### `@file()` {#file}

現在のソース位置のファイル識別子を `Text` として返します。

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

ソースの行番号を `Int` として返します。

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

1 始まりのソース列番号を `Int` として返します。

### `@module()` {#module}

現在のモジュールのドット区切りパスを `Text` として返します（例：`"cog.net.server"`）。

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

囲む関数の単純名を `Text` として返します。

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## 数値演算 {#numeric}

14 個の数値メタ関数は単一の VBC 命令へ直接ローワリングされます。これらは
`meta_call` を通じて式位置に入り、すべて固定アリティおよび数値引数チェックを
伴って実装されています。

以下の 5 つは **`Numeric` 上で多相**（`Int` または `Float`）です。すべての引数が
`Int` であれば結果は `Int` になり、いずれかの引数が `Float` であれば結果は
`Float` へ拡張されます：

| 関数 | アリティ | 引数 | 戻り値 | 状態 |
|------|----------|------|--------|------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` または `Float` | 実装済み |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` または `Float` | 実装済み |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` または `Float` | 実装済み |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` または `Float` | 実装済み |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` または `Float` | 実装済み |

以下の 9 つは **`Float` 入力・`Float` 出力** です（整数引数は暗黙変換されます）：

| 関数 | アリティ | 引数 | 戻り値 | 状態 |
|------|----------|------|--------|------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | 実装済み |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | 実装済み |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | 実装済み |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | 実装済み |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | 実装済み |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | 実装済み |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | 実装済み |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | 実装済み |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | 実装済み |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// 多相 Int 漸化式：
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## バックエンドのエスケープハッチ {#backend-escape-hatches}

これらの低水準フォームは VBC、インラインアセンブリ、LLVM、または MLIR を直接
ターゲットにします。アプリケーションコードでは通常の標準ライブラリ関数を優先すべき
であり、これらの名前は主に `core/` および低水準システムコード向けに存在します。

| 関数 | アリティ | 引数 | 戻り値 | 状態 | 備考 |
|------|----------|------|--------|------|------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 組み込み命令から推論 | 実装済み | 名前付き VBC 組み込み命令をディスパッチします。第 1 引数はテキストリテラルでなければなりません（裸の識別子には `E0444`）。 |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | 文脈から推論 | 実装済み | 裸のオペコード識別子で VBC 組み込み命令を出力します（`core/math/` で使用）。第 1 引数は識別子でなければなりません。 |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | 実装済み | インラインアセンブリ / バリア文（例：`@asm("lfence")`）。逐次実行の Tier 0 インタプリタでは no-op として `()` に評価され、ネイティブ出力は Tier 1 を対象とします。 |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 文脈から推論 / `()` | 実装済み | 式位置における LLVM バックエンドのエスケープハッチ。Tier 0 では `()` に評価されます。 |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 文脈から推論 / `()` | 実装済み | 通常は宣言属性（`@llvm_only(reason = "...")`）として記述しますが、`@llvm` と同じローワリングで式位置でも受け付けられます。 |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **未実装** (`E0442`) | 予約済み。呼び出し時に拒否されます。 |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **未実装** (`E0442`) | 予約済み。呼び出し時に拒否されます。 |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **未実装** (`E0442`) | 予約済み。呼び出し時に拒否されます。 |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **未実装** (`E0442`) | 予約済み。呼び出し時に拒否されます。 |

## 実行時イントロスペクション {#runtime-introspection}

| 関数 | アリティ | 引数 | 戻り値 | 状態 | 備考 |
|------|----------|------|--------|------|------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | 実装済み | VBC `GetTag` を介して直和型値の判別タグインデックスを抽出します。 |
| `@has_gpu()` | `Exact(0)` | — | — | **未実装** (`E0442`) | 予約済み。呼び出し時に拒否されます。 |

## エラー処理と非同期 {#error-handling-and-async}

| 関数 | アリティ | 引数 | 戻り値 | 状態 | 備考 |
|------|----------|------|--------|------|------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | 実装済み | VBC `TryBegin`/`TryEnd` 境界内で `expr`（0 引数クロージャが渡された場合はそれを呼び出す）を評価し、`Result.Ok(v)` または `Result.Err(exc)` を返します。 |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | 実装済み | `expr` または 0 引数クロージャから発生した CBGR（ケイパビリティ付き世代参照）メモリ安全性違反を `Result.Err(...)` として捕捉します。 |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | 実装済み | Tier 0 で非同期式を同期的に実行し、その結果を返します。 |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | 実装済み | 1 個または 2 個の引数を受け取ります（`nursery @timeout(100.ms) { ... }` のような 1 引数の nursery 修飾子としても、2 引数の呼び出し形式としても使用）。評価された第 1 引数を返します。 |

## メモリと CBGR {#memory-and-cbgr}

| 関数 | アリティ | 引数 | 戻り値 | 状態 | 備考 |
|------|----------|------|--------|------|------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | 実装済み | `val` の所有権を移動し、デストラクタの実行を抑制します。 |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | 実装済み | 参照/ポインタの同一性を検査します（`CmpI::Eq`）。 |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | 実装済み | 参照が保持している CBGR 世代を読み取ります。 |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | 実装済み | アロケーションヘッダに格納されている CBGR 世代を読み取ります。 |

## コレクションとアンラップ {#collections-and-unwrapping}

| 関数 | アリティ | 引数 | 戻り値 | 状態 | 備考 |
|------|----------|------|--------|------|------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | 実装済み | `Maybe<T>` またはデータを持つバリアントのペイロードフィールド 0 を抽出します。値が存在しない場合はパニックします。 |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | 実装済み | 省略可能な容量ヒントを指定して空の `List<T>` を割り当てます。 |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | 実装済み | 空のパック済みバイト列 `List<Byte>` を割り当てます（要素あたり 1 バイト。省略時のデフォルト容量は 16）。 |

## 型イントロスペクション {#type-introspection}

:::caution{title="予約済みかつ拒否される機能（E0442）"}

以下の 13 個の式位置型イントロスペクション用メタ関数はすべて、
`verum_ast::meta_fn::REGISTRY` に `Status::Unimplemented` として登録されて
います。これらのいずれかを式位置で呼び出すと、`nil` を返すのではなく、その
メタ関数名を明示した `E0442` で拒否されます：

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

サイズ、アラインメント、ストライド、型名、および型 ID については、
[型プロパティ](/ja/docs/language/type-properties)（`T.size`、`T.alignment`、
`T.stride`、`T.name`、`T.id`）を使用してください。`meta fn` 宣言の内部では、
`TypeInfo` メタコンテキスト（`core.meta.contexts.TypeInfo`）を使用します。

:::

型を受け取るフォームはすべて、ジェネリック型引数ではなく括弧内の**位置引数**
として型を渡します（`@type_name(T)`、`@fields_of(T)`、`@size_of(T)`）。

| 関数 | アリティ | 引数 | 文法リスト | 想定される戻り値 | 状態 |
|------|----------|------|------------|------------------|------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | あり | `Text`（`T.name` を推奨） | **未実装** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | あり | `List<(Text, Type)>` | **未実装** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | あり | `Type` | **未実装** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | あり | `List<(Text, Type)>` | **未実装** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | あり | `List<(Text, Type)>` | **未実装** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | あり | フィールド式 | **未実装** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | あり | `Bool` | **未実装** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | あり | `Bool` | **未実装** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | あり | `Bool` | **未実装** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | あり | `Bool` | **未実装** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | なし | `Int`（`T.size` を使用） | **未実装** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | なし | `Int`（`T.alignment` を使用） | **未実装** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | なし | `Int`（`T.id` を使用） | **未実装** (`E0442`) |

### 想定されている表面シグネチャ {#intended-surface-signatures}

- **`@type_name(T)`** — `T` の正規名を `Text` として返します（例：
  `"cog.models.User"`）。`T.name` と等価です。
- **`@type_of(expr)`** — `expr` のコンパイル時型値。
- **`@type_fields(T)` / `@fields_of(T)`** — レコード型の宣言順のフィールド記述子。
- **`@variants_of(T)`** — 直和型のバリアント記述子。
- **`@field_access(instance, "field")`** — リテラルフィールド名によるコンパイル時
  フィールドアクセス。
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — `Bool` 型の分類述語。
- **`@implements(T, P)`** — `Bool` 型のプロトコル適合性テスト。
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — 型プロパティ `T.size`、
  `T.alignment`、および `T.id` によって置き換えられました。

```verum
// meta fn 内における想定リフレクション形式（TypeInfo メソッドを使用）：
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## ビルドアセットとプロジェクト情報のメタ組み込み関数 {#build-asset-and-project-info-meta-builtins}

:::caution{title="@ 式レジストリには含まれない（@ 付きで呼ぶと E0410）"}

以下のアセット読み込みおよびバージョン埋め込み用ヘルパーは、`BuildAssets` および
`ProjectInfo`（`crates/verum_compiler/src/meta/builtins/build_assets.rs` および
`project_info.rs`）配下のメタインタプリタ組み込み関数として登録されており、
`verum_ast::meta_fn::REGISTRY` には登録されて**いません**。通常の式位置で
`@embed(...)`、`@embed_glob(...)`、`@codegen(...)`、`@version_stamp()`、
`@project_git_revision()`、または `@project_build_time_ms()` を記述すると、
コンパイルエラー `E0410` で失敗します。

`meta fn` 内では、`BuildAssets` および `ProjectInfo` コンテキスト
（`core.meta.contexts`）を通じてビルドアセットとプロジェクトメタデータに
アクセスしてください。

:::

### ビルドアセット用サンドボックス組み込み関数（`BuildAssets`） {#build-asset-sandbox-builtins-buildassets}

すべてのパスはプロジェクトルートおよび構成されたアセットディレクトリに対する
相対パスとして解決されます：

- 絶対パス（`/etc/passwd` など）はファイルシステム呼び出しの前に拒否されます。
- パストラバーサル（`..`）はサンドボックスエラーで失敗します。
- プロジェクトルート外へ抜けるシンボリックリンクはパス解決チェックで失敗します。
- パスは環境変数展開を行わないリテラルのプロジェクト相対パスです。

| 組み込み関数 | シグネチャ | 説明 | `@` 式の状態 |
|--------------|-----------|------|--------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | プロジェクトルートからの相対パスでファイルのバイト列を読み込みます | `@embed` は `E0410`（メタ組み込みのみ） |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | 辞書順でプロジェクトファイルを再帰的に一致させます（最大探索深度 64。`*`、`?`、および単独の `**` に対応） | `@embed_glob` は `E0410`（メタ組み込みのみ） |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | プロジェクトルートからの相対パスで UTF-8 テキストを読み込みます | メタ組み込みのみ |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | ルートテーブルの TOML ファイルをコンパイル時 `Map` へパースします | メタ組み込みのみ |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | TOML ファイルをパースします（引数 `1` つでは `Map<Text, Any>` を返します）。`fn_name`（引数 `2` つ）を指定すると、そのマップに対してユーザーの `meta fn` `fn_name` を呼び出し、`Any`（通常は `List<Item>`）を返します | `@codegen` は `E0410`（メタ組み込みのみ） |
| `asset_exists(path)` | `(Text) -> Bool` | アセットパスが存在するかどうかを確認します | メタ組み込みのみ |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | プロジェクトルート配下のディレクトリエントリを一覧表示します | メタ組み込みのみ |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | `(size, mtime_ns, is_dir, is_file, is_symlink)` を返します | メタ組み込みのみ |

### バージョン埋め込み用組み込み関数（`ProjectInfo`） {#version-stamping-builtins-projectinfo}

パイプラインはプロジェクトメタデータ（`Verum.toml` のバージョン、Git リビジョン、およびビルドタイムスタンプ）を
メタコンテキストに設定します。Git リビジョンまたはシステムクロックの取得が利用できない
（またはメタコンテキストに設定されていない）場合、`project_git_revision()` は `""` に、
`project_build_time_ms()` は `0` にフォールバックします：

| 組み込み関数 | シグネチャ | フォールバック | `@` 式の状態 |
|--------------|-----------|----------------|--------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `@version_stamp` は `E0410`（メタ組み込みのみ） |
| `project_git_revision()` | `() -> Text` | `""` | `@project_git_revision` は `E0410`（メタ組み込みのみ） |
| `project_build_time_ms()` | `() -> UInt` | `0` | `@project_build_time_ms` は `E0410`（メタ組み込みのみ） |

## 完全なレジストリ一覧 {#complete-registry-summary-all-66-rows-builtin}

以下の登録済み全 68 エントリは `crates/verum_ast/src/meta_fn.rs::REGISTRY` と厳密に一致します
（これに加えてオープンな `@builtin_*` 名前空間があります）。**未実装** と記された行は
呼び出し時に `E0442` で拒否されます。

| メタ関数 | アリティ | 引数の種類 | 文法リスト | 戻り値 | 状態 |
|----------|----------|------------|------------|--------|------|
| `@const` | `AtLeast(1)` | `[Any]` | あり | 式の値 | 実装済み |
| `@builtin_i0` | `Exact(0)` | `[]` | なし | `Interval` | 実装済み |
| `@builtin_i1` | `Exact(0)` | `[]` | なし | `Interval` | 実装済み |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | なし | `Interval` | 実装済み |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | なし | `Interval` | 実装済み |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | なし | `Interval` | 実装済み |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | なし | `Bool` | 実装済み |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | なし | `Glue<A>(@builtin_i0, family, evidence)` | 実装済み |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | なし | `A` | 実装済み |
| `@builtin_*`（オープン名前空間） | 宣言定義 | 宣言定義 | なし | 宣言定義 | 宣言定義 |
| `@error` | `Exact(1)` | `[TextLiteral]` | あり | `!` (`E0445`) | 実装済み |
| `@warning` | `Exact(1)` | `[TextLiteral]` | あり | `()` | 実装済み |
| `@stringify` | `Exact(1)` | `[Any]` | あり | `Text` | 実装済み |
| `@concat` | `AtLeast(0)` | `[Any]` | あり | `Text` | 実装済み |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | あり | `Bool` | 実装済み |
| `@file` | `Exact(0)` | `[]` | あり | `Text` | 実装済み（モジュール接頭辞） |
| `@line` | `Exact(0)` | `[]` | あり | `Int` | 実装済み（`0` を返す） |
| `@column` | `Exact(0)` | `[]` | あり | `Int` | 実装済み（`0` を返す） |
| `@module` | `Exact(0)` | `[]` | あり | `Text` | 実装済み |
| `@function` | `Exact(0)` | `[]` | あり | `Text` | 実装済み |
| `@type_name` | `Exact(1)` | `[TypeName]` | あり | — | 未実装 (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | あり | — | 未実装 (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | あり | — | 未実装 (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | あり | — | 未実装 (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | あり | — | 未実装 (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | あり | — | 未実装 (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | あり | — | 未実装 (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | あり | — | 未実装 (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | あり | — | 未実装 (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | あり | — | 未実装 (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | なし | —（`T.size` を使用） | 未実装 (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | なし | —（`T.alignment` を使用） | 未実装 (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | なし | —（`T.id` を使用） | 未実装 (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | なし | 組み込み命令定義 | 実装済み |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | なし | 文脈から推論 | 実装済み |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | なし | — | 未実装 (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | なし | — | 未実装 (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | なし | — | 未実装 (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | なし | `()` | 実装済み |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | なし | 文脈から推論 | 実装済み |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | なし | 文脈から推論 | 実装済み |
| `@with_params` | `AtLeast(1)` | `[Any]` | なし | — | 未実装 (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | なし | `Int` | 実装済み |
| `@has_gpu` | `Exact(0)` | `[]` | なし | — | 未実装 (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | なし | `Int` または `Float` | 実装済み |
| `@sqrt` | `Exact(1)` | `[Float]` | なし | `Float` | 実装済み |
| `@sin` | `Exact(1)` | `[Float]` | なし | `Float` | 実装済み |
| `@cos` | `Exact(1)` | `[Float]` | なし | `Float` | 実装済み |
| `@tan` | `Exact(1)` | `[Float]` | なし | `Float` | 実装済み |
| `@log` | `Exact(1)` | `[Float]` | なし | `Float` | 実装済み |
| `@exp` | `Exact(1)` | `[Float]` | なし | `Float` | 実装済み |
| `@floor` | `Exact(1)` | `[Float]` | なし | `Float` | 実装済み |
| `@ceil` | `Exact(1)` | `[Float]` | なし | `Float` | 実装済み |
| `@round` | `Exact(1)` | `[Float]` | なし | `Float` | 実装済み |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | なし | `Int` または `Float` | 実装済み |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | なし | `Int` または `Float` | 実装済み |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | なし | `Int` または `Float` | 実装済み |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | なし | `Int` または `Float` | 実装済み |
| `@catch` | `Exact(1)` | `[Any]` | なし | `Result<T, E>` | 実装済み |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | なし | `Result<T, E>` | 実装済み |
| `@block_on` | `Exact(1)` | `[Any]` | なし | `T` | 実装済み |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | なし | `T` | 実装済み |
| `@forget` | `Exact(1)` | `[Any]` | なし | `()` | 実装済み |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | なし | `Bool` | 実装済み |
| `@get_generation` | `Exact(1)` | `[Any]` | なし | `Int` | 実装済み |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | なし | `Int` | 実装済み |
| `@unwrap` | `Exact(1)` | `[Any]` | なし | `T` | 実装済み |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | なし | `List<T>` | 実装済み |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | なし | `List<Byte>` | 実装済み |

## 関連項目 {#see-also}

- **[属性](/ja/docs/language/attributes)** — `@derive`、`@verify`、`@repr`、
  `@cfg`、および宣言属性の規則。
- **[属性レジストリ](/ja/docs/reference/attribute-registry)** — ターゲットおよび
  意味論を含む、すべての登録済み宣言属性。
- **[メタプログラミング](/ja/docs/language/meta/overview)** — `meta fn`、
  `quote`、およびステージドマクロ。
- **[組み込み関数](/ja/docs/reference/builtins)** — 実行時側の対応機能
  （`print`、`assert`、`panic`）。
- **[型プロパティ](/ja/docs/language/type-properties)** — `T.name`、`T.size`、
  `T.alignment`、`T.stride`、および `T.id`。
