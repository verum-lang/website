---
sidebar_position: 2
title: キーワード
description: Verum のすべての予約語と文脈キーワードを用途別に分類して解説します。
locale: "ja"
canonicalId: "reference/keywords"
canonicalSha256: "c6b5eaebb8c02abf"
slug: "/ja/docs/reference/keywords"
---

# キーワード {#keywords}

Verum では、識別子として一切使用できない**予約語（reserved keywords）**と、文法上期待される位置でのみキーワードとして機能し、それ以外の場所では通常の識別子となる**文脈キーワード（contextual keywords）**を区別します。

## 予約語 — わずか 3 つ {#reserved-only-3}

以下の 3 つのトークンは、識別子として**決して**使用できません。

| キーワード | 用途 |
|---|---|
| `let` | 変数束縛（`let x = ...`）。 |
| `fn` | 関数定義（`fn foo() { ... }`）。 |
| `is` | 型定義の区切り（`type T is …`）、パターンテスト。 |

パーサーはこれら 3 つのトークンを無条件でキーワードとして認識します。

```verum
let let = 42;               // 構文エラー — `let` は予約語
let fn = foo;               // 構文エラー — `fn` は予約語
let is = true;              // 構文エラー — `is` は予約語

let fn_pointer = foo;       // 問題なし — キーワードで「始まる」識別子名
let is_valid = true;        // 同じ理由で問題なし
```

キーワードはトークン全体で判定されます。`fn_pointer` や `is_valid` は通常の識別子であり、コンパイラに受理されます。

## 文脈キーワード — 109 個 {#contextual-109}

文脈キーワードは、文法が期待する位置においてのみキーワードの役割を果たします。それ以外の位置では通常の識別子として扱われます。

たとえば、`async` は `fn` の直前またはブロック式の先頭に置かれた場合にのみキーワードになります。

```verum
async fn fetch() { ... }        // キーワード
let async = 42;                 // 識別子 — 合法
print(async);                   // 識別子 — 合法
```

以下に、用途別に分類した文脈キーワードの全一覧を示します。典拠となるのは字句解析器（レキサー）のトークンテーブルであり、そこには 112 個の `#[token("…")]` キーワードが定義されています。そのうち 3 つが予約語であるため、残りの 109 個が文脈キーワードとなります。このページではそのすべてを記載しています。

### 可視性 {#visibility}

```
pub    public    internal    protected    private
```

アイテムの先頭で使用します。`private` は明示的な指定です（可視性指定を省略した場合と同じ意味になります）。

### 宣言 {#declarations}

```
type    module    mount    link        implement   context   protocol
extends const     static   meta        ffi         extern    pattern
using   layer
```

それぞれがトップレベルまたはネストされたアイテムを導入します。文法上の対応するアイテム生成規則を参照してください。`link` は `mount` の別表記であり、文法の `mount_stmt` はどちらも受け付けます。`using [...]` は関数が要求するコンテキストを宣言するもので、コンテキストシステム全体の中核となるキーワードです。`layer` は複数の `provide` 文を名前付きのバンドルにまとめます（`layer AppLayer { provide Ctx = expr; }`）。

`volatile` はアイテムのキーワードではなくポインタ型の修飾子（MMIO 用の `*volatile UInt32` など）であり、後述の型システムに属します。

### 制御フロー {#control-flow}

```
if    else    match    return    for    while    loop    break    continue    in
```

`in` は `for p in iter`、`provide X = v in { ... }`、および量化子の束縛（`forall x in S. P`）に現れます。

### 非同期処理と構造化並行性 {#async-and-structured-concurrency}

```
async    await    spawn       defer    errdefer    try
yield    throws   select      nursery  recover     finally
biased   on_cancel
```

- `biased` — `select` において分岐の優先順位を付けるマーカーです。
- `on_cancel` — `nursery` ブロックにアタッチされるハンドラーです。

### 関数修飾子 {#function-modifiers}

```
pure    mut    const    unsafe    move    ref    default    cofix
```

- `cofix` — 余帰納的不動点（coinductive fixpoint）。[language/copatterns](/ja/docs/language/copatterns) を参照してください。
- `default` は文脈依存です。`implement` ブロック内で `default` が付いたメソッドは、特殊化（specialisation）によってオーバーライド可能になります。それ以外の場所（変数名を含む）では通常の識別子です。

### メタプログラミング {#metaprogramming}

```
meta    quote    lift    stage
```

- `quote { ... }` — 準クォート（quasi-quotation）。
- `lift(expr)` — ステージ間リフト（cross-stage lift）。
- `stage` — `$(stage N){ expr }` および `quote(N){ ... }` のみに現れます。

### パスと self {#paths-and-self}

```
self    super    crate    Self
```

- `self` — 現在のインスタンス（小文字）、またはパス内の現在のモジュール。
- `Self` — 実装対象の型（大文字）。プロトコルおよび impl ブロック内で使用します。
- `super` — 親モジュール。
- `crate` — cog のルートモジュール。

### 契約と検証 {#contracts-and-verification}

```
where    requires    ensures    invariant    decreases    result
```

- `requires` — 事前条件。
- `ensures` — 事後条件。`result` は戻り値を指します。
- `invariant` / `decreases` — ループ契約。

### 証明 DSL {#proof-dsl}

```
theorem    lemma       axiom        corollary    proof
calc       have        show         suffices     obtain
by         qed         induction    cases        contradiction
forall     exists      tactic       from         implies
assumption
```

タクティク名も識別子ではなくキーワードです。

```
auto    blast    simp    smt    ring    field    omega    trivial
```

[language/proof-dsl](/ja/docs/language/proof-dsl) および [reference/tactics](/ja/docs/reference/tactics) を参照してください。

### 型システム {#type-system}

```
some                  (* 存在型: some T: Protocol                              *)
dyn                   (* 動的ディスパッチ: dyn Protocol                         *)
unknown               (* トップ型 — `!` の双対                                *)
universe              (* 宇宙多相: universe u                                   *)
Type                  (* カインド / 型の型: Type, Type(0), Type(u)              *)
Prop                  (* 証明無関係な命題の宇宙                                 *)
Level                 (* 宇宙レベルカインド: u: Level                           *)
max                   (* レベル算術: max(u, v)                                  *)
imax                  (* Prop への Π のための非可述的 max                       *)
view                  (* パターンレベルのビュー演算子                           *)
affine                (* アフィン型修飾子: type affine Foo is …                 *)
linear                (* 線形型修飾子: type linear Foo is …                     *)
stream                (* ストリームリテラル / パターン接頭辞                    *)
tensor                (* テンソルリテラルと型接頭辞: tensor<3, 4> Float32       *)
checked               (* &checked 参照、ケイパビリティ参照修飾子                *)
with                  (* ケイパビリティ型: T with [Read, Write]                 *)
gen                   (* ジェネレータ式接頭辞                                   *)
set                   (* 集合内包表記接頭辞                                     *)
typeof                (* 式の実行時型                                           *)
```

セマンティクスについては、以下の言語ドキュメントを参照してください。

- [`affine` / `linear`](/ja/docs/language/linearity) — リソースカインド型。
- [`Prop` / `Type(n)` / `universe` / `Level` / `max`](/ja/docs/language/universes) — 宇宙階層。
- [依存関数](/ja/docs/language/dependent-types) — `Π` はカーネルにおけるこの型の名称であり、キーワードではありません。`Pi (x: A) . B` は構文エラーになります。依存関数は通常の `fn` として記述します。
- [`tensor`](/ja/docs/language/tensor-types) — 形状付きテンソル型とリテラル。
- [行多相](/ja/docs/language/row-polymorphism) — `| r` による拡張可能レコード。

### 値 {#values}

```
true    false    null
```

- `null` — 生ポインタ型における `Maybe.None` に相当します。安全なコードでは `Maybe.None` を使用してください。

### ボトム型 {#the-bottom-type}

```
!       (* never 型 — 型位置で使用: `fn diverge() -> !` *)
```

`!` は式位置（論理否定 / ビット否定）と型位置（never 型）の双方で使われるトークンです。パーサーは文脈によってこれらを区別します。

## 疑似キーワード {#pseudo-keywords}

### `default` {#default}

`implement` ブロック内における文脈キーワードです。

```verum
implement Display for T {
    default fn fmt(&self) -> Text { ... }       // ここでは `default` はキーワード
}

let default = 42;                               // ここでは `default` は識別子
```

### `self` / `Self` {#self-self}

小文字の `self` は値パラメータ、大文字の `Self` は実装対象の型を表します。

```verum
implement Foo for Bar {
    fn method(&self) -> Self { ... }           // Self = Bar
}
```

### `in`, `as` {#in-as}

どちらも文脈キーワードです。`in` はパターン / 量化子 / `provide` に現れ、`as` はキャスト、エイリアス、および `mount` のリネームに現れます。

ただし、どちらも文法が期待する位置だけでなく、あらゆる場所でキーワードとして扱われます。

```verum
let as = 5;                    // error<E071>: `as` is a reserved keyword
let in = 5;                    // error<E071>: `in` is a reserved keyword

for x in 0..10 { ... }         // キーワードとしての `in`
let y = 3.0 as Int;            // キャスト演算子としての `as`
```

上記の生成規則で名前が挙げられていないため、ここに記載しています — 下記の[字句解析器による予約語](#reserved-by-the-lexer)を参照してください。

## 字句解析器による予約語 {#reserved-by-the-lexer}

上記の生成規則では言及されていないものの、さらに 20 個の単語が字句解析器（レキサー）によって確保されており、識別子として使用すると拒否されます。文法ではこれらを `lexer_only_reserved` として定義しています。

`as` · `checked` · `cofix` · `coinductive` · `extern` · `false` · `in` ·
`inductive` · `inject` · `lift` · `move` · `private` · `quote` · `ref` ·
`throw` · `true` · `typeof` · `unknown` · `view` · `with`

```verum
let move = 5;               // error<E071>: `move` is a reserved keyword
let view = 5;               // error<E071>: `view` is a reserved keyword
let other = 5;              // 問題なし
```

したがって「予約語は 3 つ」という表現は文法の `reserved_keyword` 生成規則に関するものであり、作者が束縛に使える名前についての話ではありません。束縛位置では合計 23 個の単語が拒否されます。

## なぜこれほど予約語が少ないのか {#why-so-few-reserved}

完全に予約されているのは、最も基本的な 3 つのトークン（`let`、`fn`、`is`）だけです。それ以外のすべては、文法が期待しない文脈では識別子として使用できます。これは意図的な設計判断です。**キーワードは言語の語彙とともに増えますが、作者が命名に使える自由度はそれによって狭められるべきではない**、という考え方に基づいています。

クォートやエスケープ構文を一切使わずに、変数に `async`、`impl`、`move`、`pattern` といった名前を付けることができます — コンパイラが位置によって曖昧性を解消します。

## キーワードのように見える演算子 {#operators-that-look-like-keywords}

以下のトークンはキーワードでは**ありません** — キーワードに似た綴りを持つ演算子です。

| トークン | 種類 |
|---|---|
| `is` | 予約語。パターンテスト演算子。 |
| `as` | 文脈キーワード。型キャスト演算子。 |
| `.await` | 後置演算子（ドット + キーワード）。 |
| `in` | 文脈キーワード。演算子ではありません。 |

## 文法リファレンス {#grammar-reference}

キーワードの正規リストは、[文法リファレンス](/ja/docs/reference/grammar-ebnf)の `keyword` 生成規則です。

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

これに、キーワード風のリテラル（`true`、`false`、`null`）を定義する `token` 生成規則と、型システム用キーワード（`Self`、`Type`、`Level`、`unknown`）を定義する `type` 生成規則が加わります。

## 関連項目 {#see-also}

- **[構文](/ja/docs/language/syntax)** — 文脈におけるキーワードの現れ方。
- **[演算子](/ja/docs/reference/operators)** — 演算子様のトークン。
- **[文法](/ja/docs/reference/grammar-ebnf)** — 完全な文法定義。
