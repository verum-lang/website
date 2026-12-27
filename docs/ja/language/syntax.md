---
sidebar_position: 2
title: "構文"
description: "Verum の字句構造および構文の全体像。"
locale: "ja"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/ja/docs/language/syntax"
---

# 構文 {#syntax}

Verum の具象構文は[文法リファレンス](/ja/docs/reference/grammar-ebnf)によって定義されています。このページは読者向けのガイドであり、EBNF 文法より 1 段階抽象度が高く、各機能のリファレンスページより 1 段階大まかな全体像を扱います。

Rust、TypeScript、Go、または C++ からの移行である場合は、主要な構文規約を並べて対照できる **[メンタルモデルとロゼッタストーン](/ja/docs/getting-started/mental-model)** から始めることをお勧めします。

- **統一された型定義形式**: `type Name is ...;` でレコード、直和型、ニュータイプ、型エイリアス、篩型、およびプロトコルを定義します。
- **すべてドット区切り**: モジュール、型、バリアント、および関連項目の区切りには `.` を使用します — Verum では `::` を一切使用しません。
- **コンパイル時は常に `@`、決して `!` は使わない**: 属性（`@derive(...)`）、メタ関数（`@cfg(...)`）、およびマクロ（`@sql_query(...)`）には `@` を使用します。組み込み関数（`print(...)`、`assert(...)`、`panic(...)`）は通常の関数呼び出しです。
- **式指向のブロック**: `if`、`match`、`loop`、および `{ ... }` は値を生成します。末尾に `;` を付けるとブロックの値が破棄され、`()` になります。

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## 構文クイックリファレンス表 {#syntax-quick-reference}

| 構成要素 | Verum の構文 | 備考 |
|---|---|---|
| レコード（struct） | `type Point is { x: Float, y: Float };` | `type` 宣言はセミコロンで終端します |
| 直和型（enum） | `type Result<T, E> is Ok(T) \| Err(E);` | `.` で修飾します（`Result.Ok(v)`） |
| プロトコル（trait） | `type Show is protocol { fn show(&self) -> Text; };` | `implement Show for T { ... }` で実装します |
| ニュータイプと篩型 | `type Port is Int { 1 <= self && self <= 65535 };` | 静的解析または SMT により検査されます |
| インポート | `mount core.collections.{List, Map};` | すべてドット区切り — `::` は使いません |
| フォーマット文字列 | `f"x={x}, y={y:.2}"` | `format!` マクロはありません |
| 組み込み関数とマクロ | `print("hi")`, `assert(ok)`, `@derive(Clone)` | コンパイル時は `@` を使用し、`!` は使いません |
| パターンテスト | `val is Maybe.Some(x)` | `matches!` に代わる構文です |

## 字句構造 {#lexical-structure}

### キーワード {#keywords}

Verum はコアとなる予約語彙を小さく保っています。文法全体を通じて無条件に予約されているのは、次の **3 個のコアキーワード**のみです。

```
let   fn   is
```

さらに、**51 個のキーワード**が束縛位置（`let <name> = ...`、関数パラメータ、およびパターン束縛）で拒否されます。これには制御フロー語（`if`, `else`, `match`, `for`, `while`, `loop`, `return`, `break`, `continue`）、宣言および修飾子語（`type`, `mount`, `async`, `mut`, `ref`, `const`, `static`, `unsafe`, `public`, `pub`, `private`, `where`, `move`, `with`, `checked`, `view`）、および真偽値リテラル（`true`, `false`）が含まれます。

残りのキーワードは**文脈依存キーワード（contextual keyword）**であり、文法上そのキーワードが期待される位置でのみキーワードとして機能し、それ以外の場所では通常の識別子として扱われます。たとえば、`protocol` は `type Show is protocol { ... };` ではプロトコルを導入しますが、`let protocol = "https";` では通常の変数名になります。

キーワードの分類は以下の通りです（3 個のコア予約語、束縛位置で拒否される 51 個のキーワード、およびすべての文脈依存キーワードの完全な規範的分類については **[キーワード](/ja/docs/reference/keywords)** を参照してください）。

| カテゴリ | 代表的なメンバー |
|---------------------|----------------------------------------------------------------------|
| **コア予約語** | `let`, `fn`, `is` |
| **主要語** | `type`, `where`, `using` |
| **制御** | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **非同期とエラー** | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **修飾子** | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **可視性** | `public`, `pub`, `internal`, `protected`, `private` |
| **モジュールとコンテキスト** | `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **契約** | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some` |
| **証明** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **型** | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **値** | `true`, `false` |

Verum には `null` キーワードやリテラルがありません。不在は `Maybe.None` で表します。完全な一覧は規範的であり、**[キーワード](/ja/docs/reference/keywords)** に記載されています。

### 識別子 {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

識別子は Unicode 文字、数字、およびアンダースコアの並びであり、先頭は文字またはアンダースコアで始まります。慣例として、型名とコンストラクタには `UpperCamelCase`、関数と変数には `snake_case`、定数には `SCREAMING_SNAKE_CASE` が用いられます。これらの命名規約はコンパイラによって強制されません。

### 数値リテラル {#numeric-literals}

整数リテラルおよび浮動小数点数リテラルには、桁区切りとしてのアンダースコアと省略可能な型サフィックスを含めることができます。

```verum
42             // Int（デフォルト、64 ビット符号付き）
42i32          // Int32
42u64          // UInt64
1_000_000      // アンダースコアによる区切り
0xFF           // 16 進数
0o77           // 8 進数
0b1010         // 2 進数
0xDEAD_BEEF    // 区切り付き 16 進数
0xFF_u8        // サフィックス付き 16 進数（アンダースコアで 16 進数字とサフィックスを分離）

3.14           // Float（デフォルト、Float64）
3.14f32        // Float32
2.7e-3         // 指数表記
1.5e10f64      // 明示的な Float64
```

10 進数、2 進数、および 8 進数の整数リテラルでは、直接繋げたサフィックス（`42u64`、`0b1010u8`）とアンダースコアで区切ったサフィックス（`42_u64`）の両方が使用できます。16 進数リテラルでは、16 進数字の `a–f` と曖昧にならないよう、サフィックスの前にアンダースコアが必要です（`0xFF_u8`）。

整数サフィックス：

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

浮動小数点数サフィックス：

```
f32  f64
```

### 文字列リテラル {#string-literals}

4 種類の形式があります。

```verum
"hello"                           // 通常の文字列（エスケープを処理）
"""raw
multiline
no \n escapes"""                  // 生の複数行文字列

b"bytes only, ASCII"              // バイト文字列 — &[Byte] を生成
f"interpolated {expr}"            // フォーマットリテラル — Text を生成
```

バイト文字列リテラルはイミュータブルな `&[Byte]` 値を生成します。その長さには埋め込まれたヌルバイトも含まれます。`\xNN` エスケープは 1 バイトを符号化します。束縛をミュータブルにすると、リテラルの読み取り専用ストレージを保ったまま参照を差し替えることができます。

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` は、展開式を含む文字列リテラルへと書き換えられ、`f"…"` と同じローワリングパイプラインを共有する**コンパイル時糖衣構文（desugar）**です。どちらの形式も `Text` 値を生成します。

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  （書式指定子は破棄）
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

`format` でサポートされるプレースホルダ形式は次の通りです。

| 形式 | 意味 |
|--------------|---------------------------------------|
| `{}` | 匿名位置スプライス |
| `{:spec}` | 書式指定子付き匿名スプライス（指定子は破棄） |
| `{{` / `}}` | エスケープされたリテラル `{` / `}` |

位置指定（`{0}`）および名前付き（`{x}`）のプレースホルダは `format(...)` の糖衣構文ではサポート**されません**。名前付きスプライスには `f"{x}"` を直接使用してください。

アリティ規則：`{…}` プレースホルダの個数は `fmt` の後に渡される引数の個数と一致しなければなりません。個数が一致しない場合、呼び出しは書き換えられずに残り、型チェックで `undefined function: format` が報告されます。

### `f"…"` の書式指定子 {#format-specifiers-in-f}

書式指定子を破棄する上記の `format(...)` 糖衣構文とは異なり、**f-string リテラルは書式指定子を実際に適用します**。埋め込まれる値に対して次の形式が適用されます。

| 指定子 | 効果 | 例 → 出力 |
|-----------|--------|------------------|
| `{:?}` | デバッグ表現 | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | 16 進数（小文字 / 大文字） | `f"{255:x}"` → `ff` |
| `{:b}` | 2 進数 | `f"{5:b}"` → `101` |
| `{:o}` | 8 進数 | `f"{8:o}"` → `10` |
| `{:N}` | 最小幅 `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | ゼロ埋め幅 | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | 左寄せ / 右寄せ | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | 中央寄せ | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | 浮動小数点精度（小数点以下 `N` 桁） | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | 明示的な符号 | `f"{42:+}"` → `+42` |

数値はデフォルトで右寄せになります。`<`、`>`、および `^` は配置を上書きします。精度と幅は組み合わせることができます（`f"{3.14159:8.2}"` → `    3.14`）。

:::note{title="`{:e}` は受理されますが無視されます"}
`f"{31415.9:e}"` は `3.14159e4` ではなく `31415.9` を出力します — この指定子はパース後に破棄され拒否されないため、指数表記を要求するプログラムは診断メッセージなしに通常の 10 進表記の出力を受け取ることになります。`core/text/format.vr` には `LowerExp` および `UpperExp` プロトコルが存在しますが、書式指定子のローワリングはまだそれらへディスパッチしません。
:::

生の複数行文字列（`"""..."""`）はエスケープシーケンスを処理せず、文字列補間も行いません。埋め込まれた `"` や `""` にエスケープは不要です。3 つ以上の連続した `"` の並びでリテラルが閉じられ、閉じる `"""` を超える余分な引用符は末尾のリテラル引用符として保持されます：

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value"（末尾 4 つの引用符 -> 1 つのリテラル " + """）
let r3 = """""double-quoted""""";            // ""double-quoted""（末尾 5 つの引用符 -> 2 つのリテラル "" + """）
```

文字列補間を伴う複数行文字列には、`f"""..."""`（`{expr}` スプライスと生のリテラル部分を持ちます）または `sql#"""..."""` のようなタグ付き複数行リテラル（`${expr}` 補間をサポートします）を使用してください。

### タグ付きリテラル {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

タグ付きリテラルは、通常の `Text` ではなく公称型（`Json`、`SqlQuery`、`Regex`、`Uri`、`DateTime`、`IpAddr`、`ShellCommand`、…）を割り当てるドメインタグを持ちます。デフォルトの CLI パイプラインでは、`json#` と `sh#` に構文解析時の構造チェックが行われ、`sh#` は `ShellCommand` に直接ローワリングされます。`LiteralRegistry` による完全なコンパイル時コンテンツ解析は `MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）で実行されます。完全なレジストリと現在の検証境界については **[タグ付きリテラル](/ja/docs/language/tagged-literals)** を参照してください。

### 文字リテラル {#character-literals}

```verum
'a'          // 単純な Unicode スカラー値
'\n'         // エスケープ
'\\'         // バックスラッシュ
'\''         // アポストロフィ
'\x7F'       // 16 進バイト
'\u{1F600}'  // 16 進コードポイントによる Unicode スカラー値
```

単一バイト文字リテラルは `b` 接頭辞（`b'a'`、`b'\n'`、`b'\x41'`）を用い、`Byte` 型を持ちます。

### エスケープシーケンス {#escape-sequences}

| エスケープ | 意味 |
|---------------|-----------------------|
| `\n` | 改行 |
| `\r` | 復帰 |
| `\t` | タブ |
| `\0` | ヌルバイト |
| `\a` | ベル |
| `\b` | バックスペース |
| `\f` | 改ページ |
| `\v` | 垂直タブ |
| `\\` | バックスラッシュ |
| `\'` | アポストロフィ |
| `\"` | 二重引用符 |
| `\xNN` | 16 進バイト |
| `\u{NN..NN}` | Unicode コードポイント |

エスケープは `"..."` と `f"..."` では処理されますが、`"""..."""`、`f"""..."""`、および生のタグ付きリテラル（`tag#"""..."""`）では処理され**ません**。

### 真偽値リテラル {#boolean-literals}

```verum
true   false
```

### 文脈適応リテラル {#context-adaptive-literals}

16 進カラーリテラルには専用の独立したリテラル構文があります。

```verum
#FF0000             // 16 進カラー（RGB — 6 桁の 16 進数）
#FF0000FF           // 16 進カラー（RGBA — 8 桁の 16 進数）
```

16 進カラーリテラルは型サフィックスなしの 6 桁（RGB）または 8 桁（RGBA）の 16 進数字を取ります。その他のシジル形式は独立したリテラルではなく特定の構文コンテキストに属します。`@name(...)` はコンパイル時メタ関数を呼び出し（未知の名前は `E0410` を発生）、`$ident` / `${expr}` は `quote { ... }` / `meta` 本体内部でのみ有効なステージングスプライスです（外部では `M401`）。

### コメント {#comments}

```verum
// 行コメント
/* ブロックコメント /* 入れ子のブロックコメントもサポートされます */ */
/// ドキュメントコメント — 後続の項目に付加されます
//! 内部ドキュメントコメント — 囲んでいる項目に付加されます
```

ブロックコメント（`/* ... */`）は任意の深さまで**きれいにネスト**できるため、すでにブロックコメントを含む領域をそのままコメントアウトできます。

### 演算子 {#operators}

完全な優先順位表とプロトコルオーバーロード表は **[演算子](/ja/docs/reference/operators)** にあります。大まかな分類は次の通りです。

| 分類 | 演算子 |
|---------------------|--------------------------------------------------|
| 算術 | `+` `-` `*` `/` `%` `**` |
| 比較 | `==` `!=` `<` `>` `<=` `>=` |
| 論理 | `&&` `\|\|` `!` |
| ビット演算 | `&` `\|` `^` `<<` `>>` `~` |
| 代入 | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| 範囲 | `..` `..=` |
| パイプ | `\|>` |
| 矢印 | `->` `=>` |
| 仕様記述 | `implies` `<->` |
| オプショナル | `?.` `??` `?` |
| パス / メンバ | `.` |

Verum ではモジュールパス、関連項目、バリアントコンストラクタ、フィールドアクセス、およびメソッド呼び出しに一貫して `.` を使用し、`::` は一切使用しません。

キーワードのような振る舞いをする特殊な演算子：

- `is` — パターンおよび型テスト（`value is Some(x)`、`x is Int`、`value is not None`）。
- `as` — 型変換 / キャスト（`x as Int`、`x as &T`）。
- `in` — 所属テスト（`k in keys`）およびループ / 量化子の反復。
- `.await` — Future の待機（`fut.await`）。

## トップレベル項目 {#top-level-items}

ファイル（モジュール）は項目の並びです。**項目（item）**は以下のいずれかです。

```verum
mount core.io;                                           // インポート（標準ライブラリモジュール）
public type Color is Red | Green | Blue;                 // 型定義
public const MAX: Int = 1024;                            // 定数
public static mut LOG_LEVEL: Int = 0;                    // ミュータブルな静的変数
module net { /* 入れ子のモジュール */ }                  // サブモジュール
fn main() { /* … */ }                                    // 関数
implement Display for Color { /* … */ }                  // プロトコル実装
context Database { /* … */ }                             // コンテキスト定義
layer AppLayer { provide Database = Pool.new(); }        // コンテキストレイヤー
type Serializable is protocol { /* … */ };               // プロトコル（型種別として）
extern "C" { fn c_fn(x: Int) -> Int; }                   // extern FFI ブロック
ffi OpenSSL extends Crypto { /* … */ }                   // FFI 境界
pattern Even(n: Int) -> Bool = n % 2 == 0;               // アクティブパターン
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // メタ関数
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // 定理
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // フレームワーク公理
@verify(formal) fn critical() { /* … */ }                // 属性付き項目
```

### 可視性 {#visibility}

`public` が正規の可視性修飾子です（同等の短縮形として `pub` も受理されます）。モジュールアクセスチェッカは、宣言が到達した際に以下の形式を区別します。

- `public` — どのモジュールからも参照可能。
- `public(cog)` — 同一 cog 内から参照可能。
- `public(super)` — 直接の親モジュールからのみ参照可能。
- `public(in path)` — 指定されたモジュールおよびそのサブツリー内から参照可能。
- *（指定なし）* または `private` — 定義元のモジュール内でのみ参照可能（プライベート）。
- `internal` および `protected` — 現在のチェッカでは定義元のモジュールに限定されます。`internal` は `public(cog)` のエイリアスではなく、`protected` も実装型やサブモジュールへのアクセスを許可しません。

ソースインポートではこれらのルールが適用される前に制限された宣言が拒否される場合があり、また一部のプロジェクト読み込みパスではこれらの制限が保持されません。インポートおよび修飾付きアクセスの制限事項については **[モジュール → 可視性](/ja/docs/language/modules#visibility)** を参照してください。

### 項目に対する属性 {#attributes-on-items}

項目には 1 つ以上の `@`-属性を前置できます。

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

**[属性](/ja/docs/language/attributes)** および **[属性レジストリ](/ja/docs/reference/attribute-registry)** を参照してください。

## 式指向 {#expression-oriented}

ほぼすべての構文要素が式です。`if`、`match`、`{}`、`loop`、および制御フロー構文はすべて値を生成します。

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

ブロック `{ s1; s2; expr }` は `expr` を返します。末尾に `;` を付けると、`expr` は値 `()` に評価される文へと変換されます。

```verum
fn two() -> Int { 1 + 1 }       // 2 を返す
fn unit() -> ()  { 1 + 1; }     // () を返す
```

### 発散式 {#divergent-expressions}

決して戻らない式は `!`（never）型を持ちます。コンパイラはそれらの後に続くあらゆる式を到達不能として扱います。

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`、`unreachable`、`unimplemented`、`todo`、`return`、`break`、`continue`、および `throw` は発散式です。

## 文 {#statements}

```verum
let x = 42;                        // 束縛
let (a, b) = pair;                 // 分配束縛
let mut counter = 0;               // ミュータブル束縛
let Some(user) = find(id) else {   // `let else` — パターン失敗時に発散
    return not_found();
};
counter += 1;                      // 代入
(a, b) = (b, a);                   // 分配代入
defer cleanup();                   // スコープ脱出時に常に実行
errdefer log_error();              // エラー脱出時にのみ実行
provide Clock = SystemClock.new(); // コンテキストの提供
foo();                             // 式文
```

文は `;` で終わりますが、文の位置にあるブロック状の式（`if`、`match`、`loop`、`{}`）は自動的に終端されます。

### パターンの出現位置 {#pattern-positions}

パターンは次の位置に出現します。

- `match` アーム
- `let` 束縛
- 関数パラメータ
- `if let` / `while let` ガード
- `for` ループの束縛
- `let else`（反駁可能パターン）
- 分配代入のターゲット

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

完全な文法については **[パターン](/ja/docs/language/patterns)** を参照してください。

## 行末とセミコロン {#line-endings-and-semicolons}

セミコロンは文を区切ります。ブロック内の最後の式はそのブロックの値となり、末尾に `;` を付け**ません**。末尾に `;` を追加すると、`()` に評価される文へと変わります。

```verum
fn two() -> Int { 1 + 1 }          // 2 を返す
fn unit() -> ()  { 1 + 1; }        // () を返す
```

行末の改行には構文上の意味がなく、Verum プログラムは文が 1 行で書かれていても複数行にわたって書かれていても影響を受けません。

## パス {#paths}

**パス（path）**は、ある項目を命名するドット区切りの識別子列です。

| パス | 役割 |
|------|------|
| `core.io.print` | 標準ライブラリ関数 |
| `core.collections.Map` | 標準ライブラリ型 |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | フレームワーク公理 |
| `self.field` | 現在のインスタンスまたは現在のモジュール |
| `super.function` | 親モジュールの項目 |
| `cog.types.User` | 現在の cog ルートの項目 |

ルート：

- `core` — すべての Verum インストールに同梱される標準ライブラリのルート（`core.io`、`core.collections`、`core.math`、`core.async`、`core.net`、`core.security` など）。
- `cog` — 現在の cog（パッケージ）のルート。
- `self` — 現在のモジュール。
- `super` — 親モジュール。

## ジェネリクスと型引数 {#generics-and-type-arguments}

型パラメータは項目名の後に山括弧で記述します。

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

明示的な型を伴う呼び出しでも、型位置と呼び出し箇所の型引数の双方で同じ山括弧を使用します。

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum には **Rust スタイルのターボフィッシュ（turbofish）は存在しません**。`::<T>` は[文法リファレンス](/ja/docs/reference/grammar-ebnf)において有効な Verum 構文ではありません。パーサは先読みのみで `foo<T>(args)` と `foo < T` を曖昧さなく区別します。

## `using` コンテキスト節 {#using-context-clauses}

`using [...]` 節は実行時依存性（コンテキスト）を宣言し、正規の位置としては関数または関数型の戻り値型の後に記述します。

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

単一のコンテキストの場合は角括弧を省略できます。

```verum
fn read(path: &Path) -> Text using FileSystem;
```

完全な構文では、**負（negative）**、**条件付き（conditional）**、**変換済み（transformed）**、および**エイリアス付き（aliased）**のコンテキスト指定をサポートしています。

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // 負 — 使用してはならない
fn maybe_track() using [Analytics if cfg.prod]       // 条件付き
fn tx() using [Database.transactional()]             // 変換済み
fn dual() using [Database as primary,                // エイリアス付き
                 Database as replica]
```

:::note{title="コンテキスト変換の文法と標準搭載の変換子"}
変換済みコンテキスト形式は、文法上の `transformed_context = context_path, context_transform, { ... }`（ここで `context_transform = '.', identifier, ['(', [transform_args], ')']`）によってパースされます。変換位置には任意の識別子を指定できますが、`transactional()` や `scoped()` のような名前は文法上の形状を示す例であり、`core/` に標準搭載されている組み込み変換子ではありません。
:::

詳細については **[コンテキストシステム](/ja/docs/language/context-system)** を参照してください。

## Where 節と契約 {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

シグネチャ制約と契約節は、次の 4 つの明確に異なる形式に従います。

- **`where T: Bound`** / **`where type U.Item: Bound`** — ジェネリック型および関連型の制約。
- **`where meta ...`** — ジェネリックなメタパラメータに対するコンパイル時不変条件。
- **裸の `requires` / `ensures` / `decreases`** — 関数および定理シグネチャにおける契約節。カンマ区切りで連結した式（`requires a > 0, b > 0` / `ensures result >= a, result >= b`）と、別々の行に繰り返して記述した節の両方がパースされ、それらの述語が連言（論理積）として結合されます。`decreases m, n` は辞書式順序による停止性尺度（termination measure）を宣言します。
- **`where ensures ...`** — 1 行シグネチャで便利な、簡潔な事後条件の略記法（`where ensures result >= 0`、またはカンマ区切りの `where ensures p1, ensures p2`）。事前条件には常に裸の `requires` を使用します（`where requires` はパースされません）。

いずれの契約節にも、実行時に消去される証明専用仕様であることを示す `@ghost` を前置でき、また `contract#"..."` / `contract#"""..."""` の契約リテラルも受理されます。契約の意味論の詳細は **[検証 → 契約](/ja/docs/verification/contracts)** を参照してください。

## 注釈と篩 {#annotations-and-refinements}

型および関数には篩（満たさなければならない述語）を付与できます。

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

**[篩型](/ja/docs/language/refinement-types)** を参照してください。

## 代入 {#assignments}

分配代入はパターン文法を再利用します。形式の完全な一覧については **[分配束縛](/ja/docs/language/destructuring)** を参照してください。

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## このページで省略している内容 {#what-this-page-omits}

多くの機能にはそれぞれ専用のページがあります。このページでは**構造的**な表面構文 — 文法の概形と終端記号の規則 — を扱いました。意味論と詳細については以下を参照してください。

- 型: **[型](/ja/docs/language/types)**
- 関数: **[関数](/ja/docs/language/functions)**
- パターン: **[パターン](/ja/docs/language/patterns)**
- メモリ: **[メモリモデル](/ja/docs/language/memory-model)** および **[参照](/ja/docs/language/references)**
- 非同期: **[非同期と並行性](/ja/docs/language/async-concurrency)**
- コンテキスト: **[コンテキストシステム](/ja/docs/language/context-system)**
- 証明: **[証明 DSL](/ja/docs/language/proof-dsl)**

## 関連項目 {#see-also}

- **[メンタルモデルとロゼッタストーン](/ja/docs/getting-started/mental-model)** — Rust、TypeScript、Go、C++ からの構文早見表。
- **[文法 (EBNF)](/ja/docs/reference/grammar-ebnf)** — 規範的文法。
- **[キーワード](/ja/docs/reference/keywords)** — 完全なキーワード一覧。
- **[演算子](/ja/docs/reference/operators)** — 演算子優先順位表。
- **[タグ付きリテラル](/ja/docs/language/tagged-literals)** — タグのレジストリ。
