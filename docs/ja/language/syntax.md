---
sidebar_position: 2
title: 構文
description: Verum の字句および構文サーフェス全体の解説。
locale: "ja"
canonicalId: "language/syntax"
canonicalSha256: "275d43e5ead39b76"
slug: "/ja/docs/language/syntax"
---

# 構文 {#syntax}

Verum の具象構文は[文法リファレンス](/ja/docs/reference/grammar-ebnf)で定義されています。このページは、厳密な文法の 1 つ下のレイヤであり機能別ドキュメントの 1 つ上のレイヤにあたる、読みやすいガイドです。

## 字句構造 {#lexical-structure}

### キーワード {#keywords}

**予約語**として識別子に使用できないのは次の 3 つだけです。

```
let   fn   is
```

残りの 109 個のキーワードは**文脈依存キーワード（contextual keyword）**であり、文法上期待される位置ではキーワードとして扱われ、それ以外の場所では通常の識別子として使用できます。たとえば、`async` は `fn` の直前またはブロック式の先頭でのみキーワードとなり、それ以外の場所では有効な変数名になります。

文脈依存キーワードのカテゴリは以下のとおりです（完全な一覧は[キーワード](/ja/docs/reference/keywords)を参照してください）。

| カテゴリ            | 主なメンバー（抜粋）                                                 |
|---------------------|----------------------------------------------------------------------|
| **Primary**         | `type`, `where`, `using`                                             |
| **Control**         | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Async**           | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modifiers**       | `pub`, `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `default` |
| **Visibility**      | `public`, `internal`, `protected`, `private`                         |
| **Module**          | `module`, `mount`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `crate`, `as`, `provide`, `ffi` |
| **Contracts**       | `ensures`, `requires`, `invariant`, `decreases`, `result`, `some`    |
| **Proof**           | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `tactic` |
| **Types**           | `affine`, `linear`, `stream`, `tensor`, `dyn`, `checked`, `view`, `Self`, `Type`, `Level`, `universe` |
| **Values**          | `true`, `false`, `null`                                              |

完全かつ規範的な列挙は **[キーワード](/ja/docs/reference/keywords)** にあります。

### 識別子 {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

識別子は Unicode の文字、数字、およびアンダースコアからなる列で、先頭は文字またはアンダースコアです。型名とコンストラクタには慣例として `UpperCamelCase`、関数と変数には `snake_case`、定数には `SCREAMING_SNAKE_CASE` が用いられます。これらの命名規則はコンパイラによって強制されるものではありません。

### 数値リテラル {#numeric-literals}

整数リテラルおよび浮動小数点数リテラルには、桁区切り文字としてのアンダースコアと、省略可能な型接尾辞を含めることができます。

```verum
42             // Int（デフォルト）
42i32          // i32
42u64          // u64
1_000_000      // アンダースコア区切り
0xFF           // 16 進数
0o77           // 8 進数
0b1010         // 2 進数
0xDEAD_BEEF    // 区切り付き 16 進数
0xFFu8         // 接尾辞付き 16 進数

3.14           // Float（デフォルト、f64）
3.14f32        // f32
2.7e-3         // 指数表記
1.5e10f64      // 明示的な f64
```

整数接尾辞:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

浮動小数点数接尾辞:

```
f32  f64
```

### 文字列リテラル {#string-literals}

4 つの形式があります。

```verum
"hello"                           // 通常文字列（エスケープを処理）
"""raw
multiline
no \n escapes"""                  // 生の複数行文字列

b"bytes only, ASCII"              // バイト文字列 — &[Byte] を生成
f"interpolated {expr}"            // フォーマットリテラル — 埋め込み式を検査
```

バイト文字列リテラルはイミュータブルな `&[Byte]` 値を生成します。長さには埋め込まれたゼロバイトも含まれます。`\xNN` エスケープは 1 バイトを表します。束縛を可変（`mut`）にすると、リテラルの読み取り専用ストレージを保ったまま参照先を差し替えることができます。

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` は、式展開付き文字列リテラルへと書き換える**コンパイル時の脱糖（desugar）**であり、`f"…"` とまったく同じローワリングパイプラインを共有します。どちらの形式も `Text` 値を生成します。

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"（指定子は取り除かれる）
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

`format` でサポートされるプレースホルダ形式は以下のとおりです。

| 形式         | 意味                                  |
|--------------|---------------------------------------|
| `{}`         | 無名位置プレースホルダ                |
| `{:spec}`    | 指定子付き無名プレースホルダ（指定子は破棄される） |
| `{{` / `}}`  | エスケープされたリテラル `{` / `}`    |

位置指定プレースホルダ（`{0}`）および名前付きプレースホルダ（`{x}`）は `format(...)` の脱糖ではサポート**されません**。名前付き埋め込みには `f"{x}"` を直接使用してください。

アリティ規則: `{…}` プレースホルダの個数は、`fmt` の後に渡された引数の個数と等しくなければなりません。個数が一致しない場合、呼び出しは書き換えられずに残り、型検査で `undefined function: format` が報告されます。

### `f"…"` における書式指定子 {#format-specifiers-in-f}

上記の `format(...)` 脱糖（指定子を破棄する）とは異なり、**f-string リテラルは指定子を実際に描画**します。展開される値には以下の形式が適用されます。

| 指定子 | 効果 | 例 → 出力 |
|-----------|--------|------------------|
| `{:?}` | デバッグ表現 | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | 16 進数、小文字 / 大文字 | `f"{255:x}"` → `ff` |
| `{:b}` | 2 進数 | `f"{5:b}"` → `101` |
| `{:o}` | 8 進数 | `f"{8:o}"` → `10` |
| `{:N}` | 最小幅 `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | ゼロ埋め幅 | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | 左寄せ / 右寄せ | `f"[{42:<6}]"` → `[42    ]` |
| `{:.N}` | 浮動小数点精度（小数点以下 N 桁） | `f"{3.14159:.2}"` → `3.14` |
| `{:^N}` | 中央揃え | `f"[{42:^6}]"` → `[  42  ]` |
| `{:+}` | 明示的な符号 | `f"{42:+}"` → `+42` |

数値はデフォルトで右寄せになり、`<`/`>`/`^` で上書きできます。精度と幅は組み合わせることができます（`f"{3.14159:8.2}"` → `    3.14`）。

上記の各行はフォーマット検証プローブによってカバーされています。このページで以前は「まだ配線中」と記載していた中央揃えと `+` フラグも、どちらも動作します。

:::note{title="`{:e}` は受理されるが無視されます"}
`f"{31415.9:e}"` は `3.14159e4` ではなく `31415.9` を出力します。指定子は拒否されずに構文解析のうえで破棄されるため、指数表記を要求したプログラムでも診断メッセージなしに通常表記が出力されます。`LowerExp` / `UpperExp` プロトコルは `core/text/format.vr` に存在しますが、そこへルーティングされる経路がありません。

この影響が最も顕著なのは通常表記が実用的でない場合であり、たとえば `Float.max` は 309 桁の 10 進数として出力されます。
:::

生の複数行文字列における**唯一の**二重引用符ルールは次のとおりです。

```verum
r1 = """content with " inside""";        // 問題なし — 単独の引用符は許可
r2 = """""value""""";                    // 内部の """ は """" として二重化する
```

三重引用符で囲まれた内容は生文字列（`\n`、`\t`、`\x00` はそのままの文字）ですが、`${...}` による式展開だけは常に展開されます。

### タグ付きリテラル {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

タグ付きリテラルはタグの文法によって**コンパイル時に検証**され、型付きの値（`JsonValue`、`SqlQuery`、`Regex`、`Url`、`DateTime`、`IpAddress` など）を生成します。完全なレジストリは **[タグ付きリテラル](/ja/docs/language/tagged-literals)** を参照してください。

### 文字リテラル {#character-literals}

```verum
'a'          // 単一文字
'\n'         // エスケープ
'\\'         // バックスラッシュ
'\''         // アポストロフィ
'\x7F'       // 16 進数
'\u{1F600}'  // 16 進コードポイントによる Unicode スカラー値
```

### エスケープシーケンス {#escape-sequences}

| エスケープ    | 意味                  |
|---------------|-----------------------|
| `\n`          | 改行                  |
| `\r`          | 復帰                  |
| `\t`          | タブ                  |
| `\0`          | ヌルバイト            |
| `\a`          | ベル                  |
| `\b`          | バックスペース        |
| `\f`          | 改ページ              |
| `\v`          | 垂直タブ              |
| `\\`          | バックスラッシュ      |
| `\'`          | アポストロフィ        |
| `\"`          | 二重引用符            |
| `\xNN`        | 16 進バイト           |
| `\u{NN..NN}`  | Unicode コードポイント |

エスケープは `"..."` と `f"..."` では処理されますが、`"""..."""` やタグ付き生リテラルでは処理**されません**。

### ブールリテラル {#boolean-literals}

```verum
true   false
```

### 文脈適応型リテラル {#context-adaptive-literals}

少数の非文字列リテラルには専用の構文があります。

```verum
#FF0000             // 16 進カラー（RGB — 16 進 6 桁）
#FF0000FFu8         // RGBA — 16 進 8 桁
@tag                // アットリテラル（タグ値）
$identifier         // ドルリテラル（シェル / マクロ変数）
```

### コメント {#comments}

```verum
// 行コメント
/* ブロックコメント（ネスト不可 — 最初の */ で終了する） */
/// ドキュメントコメント — 直後の項目に付与される
//! 内部ドキュメントコメント — 囲んでいる項目に付与される
```

### 演算子 {#operators}

完全な優先順位表は **[演算子](/ja/docs/reference/operators)** にあります。上位の演算子ファミリーは以下のとおりです。

| ファミリー          | 演算子                                           |
|---------------------|--------------------------------------------------|
| 算術                | `+` `-` `*` `/` `%` `**`                         |
| 比較                | `==` `!=` `<` `>` `<=` `>=`                      |
| 論理                | `&&` `\|\|` `!`                                  |
| ビット演算          | `&` `\|` `^` `<<` `>>` `~`                       |
| 代入                | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| 範囲                | `..` `..=`                                       |
| パイプ              | `\|>`                                            |
| 合成                | `>>` `<<`                                        |
| 矢印                | `->` `=>`                                        |
| オプショナル        | `?.` `??` `?`                                    |
| パス・メンバー      | `.` `::`                                         |

キーワードのように振る舞う特殊な演算子:

- `is` — パターンテスト（`value is Some(x)`、`x is Int`）
- `as` — 型アスクライブ / キャスト（`x as Int`、`x as &T`）
- `.await` — Future の待機（`fut.await`）

## トップレベル項目 {#top-level-items}

ファイル（モジュール）は項目の列です。**項目（item）**は次のいずれかです。

```verum
mount core.io;                             // インポート（標準ライブラリモジュール）
public type Color is Red | Green | Blue;   // 型定義
public const MAX: Int = 1024;              // 定数
public static mut LOG_LEVEL: Int = 0;      // 可変静的変数
module net { /* ネストされたモジュール */ }   // サブモジュール
fn main() { /* … */ }                      // 関数（組み込み関数には ctx 不要）
implement Display for Color { /* … */ }    // プロトコル実装
context Database { /* … */ }               // コンテキスト定義
type Serializable is protocol { /* … */ }; // プロトコル（型種別として）
extern "C" { fn c_fn(x: Int) -> Int; }     // FFI
ffi OpenSSL extends Crypto { /* … */ }     // FFI 境界
pattern Even(n: Int) -> Bool = n % 2 == 0; // アクティブパターン
meta fn sql_query(input: tt) { /* … */ }   // メタ（マクロ）定義
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
    proof by auto;                         // 定理
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C>(c: C) -> Bool
    ensures true;                          // フレームワーク公理
@verify(formal) fn critical() { /* … */ }  // 属性付き項目
```

### 可視性 {#visibility}

`public` と `pub` は等価です。宣言がモジュールアクセスチェッカに到達すると、チェッカは次の形式を区別します。

- `pub` — 任意のモジュールから可視です。
- `pub(cog)` — 同じ cog 内から可視です。`pub(crate)` も受理される表記です。
- `pub(super)` — 直接の親モジュールからのみ可視です。
- `pub(in path)` — 指定したモジュールおよびそのサブツリー内から可視です。
- *（指定なし）* または `private` — 定義元のモジュールに限定された非公開です。
- `internal` および `protected` — 現在のチェッカでは定義元のモジュールに限定されます。`internal` は `pub(cog)` の別名ではなく、`protected` も実装型やサブモジュールへのアクセスを許可しません。

ソースインポートではこれらの規則が適用される前に制限付き宣言が拒否される場合があり、プロジェクトの読み込み経路によっては制限が保持されないこともあります。インポートおよび修飾アクセスの制限事項については、**[モジュール → 可視性](/ja/docs/language/modules#visibility)** を参照してください。

### 項目に対する属性 {#attributes-on-items}

項目には 1 つ以上の `@` 属性を前置できます。

```verum
@derive(Debug, Clone, Eq)
@repr(C)
pub type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

**[属性](/ja/docs/language/attributes)** および **[reference/attribute-registry](/ja/docs/reference/attribute-registry)** を参照してください。

## 式指向 {#expression-oriented}

ほぼすべてが式です。`if`、`match`、`{}`、`loop`、および制御フローキーワードはすべて値を生成します。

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

ブロック `{ s1; s2; expr }` は `expr` を返します。末尾の `;` は `expr` を値が `()` の文へと変換します。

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
let (a, b) = pair;                 // 分解束縛
let mut counter = 0;               // 可変束縛
let Some(user) = find(id) else {   // `let else` — パターン不一致時に発散
    return not_found();
};
counter += 1;                      // 代入
(a, b) = (b, a);                   // 分解代入
defer cleanup();                   // スコープ終了時に必ず実行される
errdefer log_error();              // エラー終了時のみ実行される
provide Clock = SystemClock.new(); // コンテキストの提供
foo();                             // 式文
```

文は `;` で終わりますが、文位置にあるブロック状の式（`if`、`match`、`loop`、`{}`）は自動的に終端されます。

### パターン位置 {#pattern-positions}

パターンは次の箇所に現れます。

- `match` アーム
- `let` 束縛
- 関数パラメータ
- `if let` / `while let` ガード
- `for` ループ束縛
- `let else`（反駁可能パターン）
- 分解代入の対象

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

完全な文法は **[パターン](/ja/docs/language/patterns)** を参照してください。

## 行末とセミコロン {#line-endings-and-semicolons}

セミコロンは文を区切ります。ブロック内の最後の式はそのブロックの値となり、後ろに `;` を付け**ません**。`;` を付けると `()` と評価される文に変わります。

```verum
fn two() -> Int { 1 + 1 }          // 2 を返す
fn unit() -> ()  { 1 + 1; }        // () を返す
```

行末の改行は意味を持ちません。Verum プログラムは文が 1 行に書かれていても複数行にまたがっていても影響を受けません。

## パス {#paths}

**パス**は項目を指すドット区切りの識別子列です。

| | |
|---|---|
| `core.io.print` |  |
| `core.collections.Map` |  |
| `core.math.frameworks.lurie_htt.sheafification_is_infinity_topos` |  |
| `self.field` |  |
| `super.function` |  |
| `crate.types.User` |  |

ルート:

- `core` — 標準ライブラリのルート（すべての Verum インストールに同梱されるパッケージ: `core.io`、`core.collections`、`core.math`、`core.async`、`core.net`、`core.security` など）
- `crate` — 現在の cog のルート
- `self` — 現在のモジュール
- `super` — 親モジュール

## ジェネリクスと型引数 {#generics-and-type-arguments}

型パラメータは項目名の後に山括弧で記述します。

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

明示的な型を指定して呼び出す場合も、型位置および呼び出し箇所の型引数の両方で同じ山括弧を使用します。

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum には **Rust 風の turbofish はありません**。`::<T>` 構文は [`grammar/verum.ebnf`](../reference/grammar-ebnf.md) においてトークンとして存在しません。文法は先読み（lookahead）のみで `foo<T>(args)` と `foo < T` を曖昧さなく区別します。

## `using` コンテキスト句 {#using-context-clauses}

`using [...]` 句は関数または関数型の戻り値型の後に記述します。

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

コンテキストが 1 つだけの場合は角括弧を省略できます。

```verum
fn read(path: &Path) -> Text using FileSystem;
```

完全な構文では、**否定**、**条件付き**、**変換済み**、および**エイリアス付き**のコンテキスト指定をサポートしています。

```verum
fn pure() using [!IO, !Random, !State<_>]            // 否定 — 使用してはならない
fn maybe_track() using [Analytics if cfg.prod]       // 条件付き
fn tx() using [Database.transactional()]             // 変換済み
fn dual() using [Database as primary,                // エイリアス付き
                 Database as replica]
```

:::note{title="`transactional()` は構文であり、標準提供される変換子ではありません"}
変換済み形式は実際の文法 — `grammar/verum.ebnf` における `transformed_context = context_path, context_transform, {…}` および `context_transform = '.', identifier, ['(', [transform_args], ')']` — であり、構文解析されます。適合性（conformance）仕様にも `using TransactionalContexts = [Database.transactional(), Cache.scoped()]` という記述があります。

しかし、`transactional` は `core/` が提供する変換子ではありません。`scoped` も同様です。変換位置には任意の識別子を指定できますが、標準ライブラリにはそこに配置できる変換子が同梱されていないため、上記の行は現在呼び出せる実例ではなく構文上の形を示したものです（この表現がこのページおよびその出典である `core/context/provider.vr` 自身のドキュメントコメントにおいて、動作例のように読める形で記載されています）。
:::

詳細は **[コンテキストシステム](/ja/docs/language/context-system)** を参照してください。

## `where` 句 {#where-clauses}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    requires from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }
```

境界および依存型付けのための 3 種類の `where` 形式と、独自のキーワードを使う兄弟の契約句があります。

- `where T: Bound` — ジェネリック制約。
- `where meta ...` — ジェネリックパラメータに関するコンパイル時不変条件。
- `requires ...` / `ensures ...` — 契約仕様。これらはそれぞれのシグネチャ行に独立して書かれる**裸の**句であり、事前条件ごとに `requires`、事後条件ごとに `ensures` を記述します（1 行にカンマで連結することはできません）。`where` とキーワードを組み合わせた `where requires` / `where ensures` 形式は構文解析**されません**。完全な文法と 2 つの注意点の概要は [verification → contracts](/ja/docs/verification/contracts) を参照してください。

## 注釈と篩 {#annotations-and-refinements}

型および関数には篩（満たさなければならない述語）を付与できます。

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

**[篩型](/ja/docs/language/refinement-types)** を参照してください。

## 代入 {#assignments}

分解代入はパターン文法を再利用します。形式の全一覧は **[分解](/ja/docs/language/destructuring)** を参照してください。

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## このページで省略している内容 {#what-this-page-omits}

多くの機能には専用の解説ページがあります。このページでは**構造的**な表層 — 文法の形と終端記号の規則 — のみを扱っています。意味論や詳細については以下を参照してください。

- 型: **[型](/ja/docs/language/types)**
- 関数: **[関数](/ja/docs/language/functions)**
- パターン: **[パターン](/ja/docs/language/patterns)**
- メモリ: **[参照](/ja/docs/language/references)**
- 非同期処理: **[非同期と並行性](/ja/docs/language/async-concurrency)**
- コンテキスト: **[コンテキストシステム](/ja/docs/language/context-system)**
- 証明: **[証明 DSL](/ja/docs/language/proof-dsl)**

## 関連項目 {#see-also}

- **[文法 (EBNF)](/ja/docs/reference/grammar-ebnf)** — 規範となる文法。
- **[キーワード](/ja/docs/reference/keywords)** — 完全なキーワード一覧。
- **[演算子](/ja/docs/reference/operators)** — 優先順位表。
- **[タグ付きリテラル](/ja/docs/language/tagged-literals)** — タグレジストリ。
