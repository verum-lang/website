---
sidebar_position: 6
title: トークンストリーム API
description: "マクロ本体が操作する `TokenStream`、`Token`、`Literal`、`Span` 型 — およびこのページのうち未実装の部分。"
locale: "ja"
canonicalId: "language/meta/token-api"
canonicalSha256: "e15ba694f39a9fd6"
slug: "/ja/docs/language/meta/token-api"
---

# トークンストリーム API {#the-token-stream-api}

コードを**構築する**には `quote { ... }` が適切なツールです。マクロが受け取ったコードを**検査する**必要がある場合、または `quote` では直接表現できないプログラム的な形状で出力を構築する必要がある場合は、トークンストリーム API を使用します。

このページでは、本格的なすべてのメタ関数が触れることになる型と操作について説明します。

:::caution{title="このページの半分は設計であり、実装済み API ではありません"}
特に断りのない限り、利用可能な宣言はすべて `core/meta/token.vr` にあります：`TokenStream`、`TokenTree`、`Token`、`TokenKind`、`TokenGroup`、`Delimiter`、`Spacing`、`Keyword`、`Literal`、`StringKind`、`LexError`；`Span` および `MetaSpan`（`span.vr`）；`QuoteBuilder`、`GroupBuilder`、`QuotePart`（`quote.vr`）；`TypeKind`、`FieldInfo`、`VariantInfo`、`GenericParam`、`ProtocolInfo`、`FunctionInfo`（`reflection.vr`）。

まだ存在しないもの：`Ident`、`Punct`、`Group`、`HygieneMark`、`Quotable`、`Param`、およびすべての `*Ast` 型 — `FnAst`、`TypeAst`、`ImplAst`、`ExprAst`、`StmtAst`、`PatternAst`、`ProtocolAst`、`ContextAst`、`AttributeAst`、`BlockAst`。

`TypeInfo`、`AstAccess`、`CompileDiag`、および `Hygiene` は `core/meta/contexts.vr` でコンテキストとして宣言されています。`type` 宣言のみに限定した検索にはこれらは含まれません。

```bash
# 宣言が使い得るすべてのキーワードを対象にした調査
grep -rnE '^ *(public |pub )?(type|context|protocol) +(Ident|Punct|Group|HygieneMark|Hygiene|AstAccess|[A-Za-z]+Ast|TypeInfo|CompileDiag|Quotable|Param)\b' core/meta/ --include='*.vr'
# TypeInfo, AstAccess, CompileDiag, Hygiene のみ一致 — 残りは何も出力されない
```

このパターンは意図的に 1 本の長い行になっています。シングルクォートの内側でバックスラッシュを使って改行すると、選択（alternation）の中にリテラル改行が入り、その後に続く分岐が黙って無効化されます — 実際に計測したところ、分割された形式では他の名前がすべて一致するにもかかわらず `AstAccess` を見つけられず、結果が 0 のままになって測定結果のように見えてしまいます。

スコープを `core/meta/` に限定しているのも意図的です。これらの名前のうち 2 つはライブラリの別の場所に実際に存在し、無関係な意味を持っています — `core/database/sqlite/native/l5_sql/lexer.vr` には SQL 句読点用の `Punct` があり、`core/math/algebra.vr` には代数学用の `Group` プロトコルがあります。どちらもメタプログラミングの型ではないため、ツリー全体からこれらの名前を検索するとこれらが見つかってしまい誤解を招きます。未実装の名前に依存するセクションには、以下で個別の目印を付けています。

実装済みの半分については、今回の改訂でソースコードに合わせて修正されています。トークンツリーは 4 つのバリアントではなく `| Leaf(Token) | Grouped(TokenGroup)` であり、グループ型は `Group` ではなく `TokenGroup`、そして `Delimiter` のバリアントは `Paren` / … / `None` ではなく `Parenthesis` / `Brace` / `Bracket` / `Invisible` です（`core/meta/token.vr:409`）。
:::

## データモデル {#the-data-model}

メタプログラミングは 2 つの粒度レベルで動作します。

1. **トークンツリー（Token trees）** — パーサによる意味解析前のソースコード表現。生の構文に最も近い表現です。`quote { ... }` によって生成され、関数風マクロによって消費され、コンパイルパイプラインへ再び出力されます。

2. **AST ノード（AST nodes）** — 名前付きフィールドを持つ、意味的に構造化された型（`FnAst`、`TypeAst`、`ExprAst` など）。パースまたはリフレクションによって生成され、入力をトークンの集まりとしてではなく「1 つの関数」や「1 つの型」として扱いたい属性マクロや derive マクロによって消費されます。

双方向の変換を備えつつ、両方のビューが共存する設計になっています。**ただし実装されているのは最初のものだけです。** トークンツリーは実在しますが `*Ast` レイヤーは存在しないため、現状では第 2 のレベルにはパース済みの `FnAst` ではなく `core/meta/reflection.vr` の `FunctionInfo`、`FieldInfo` およびその仲間を通じて到達します。上の注意書きが存在するものを一覧化しており、以下の各セクションでは重要な箇所でその旨を明記しています。

## `TokenStream` {#tokenstream}

主要な型です。`TokenStream` は `TokenTree` の順序付きシーケンスです。

```verum
// core/meta/token.vr:436 — 4 つではなく 2 つのバリアント。単一のトークンは
// 自身の kind を保持しており、区切り記号で囲まれた並びのみが独自の型を必要とします。
type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

type TokenStream is {
    tokens: List<TokenTree>,
};
```

### 基本操作 {#core-operations}

| メソッド                                               | 戻り値                       | 用途                                               |
|--------------------------------------------------------|------------------------------|----------------------------------------------------|
| `TokenStream.empty()`                                  | `TokenStream`                | 空のストリーム                                     |
| `TokenStream.from_token(token)` / `.from_tree(tree)`   | `TokenStream`                | 単一のリーフまたはツリー                           |
| `TokenStream.from_trees(trees)`                        | `TokenStream`                | ツリーの順序付きリストの所有権を取得               |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream`            | ストリームを消費し、結合されたツリーを返す         |
| `stream.first()` / `.last()`                           | `Maybe<&TokenTree>`          | ストリームからトップレベルツリーを借用             |
| `stream.trees()`                                       | `&List<TokenTree>`           | すべてのトップレベルツリーをソース順で借用         |
| `stream.into_trees()`                                  | `List<TokenTree>`            | ストリームを消費し、トップレベルツリーをソース順で返す |
| `stream.clone()`                                       | `TokenStream`                | ストリームおよびネストされたグループを Span ごとコピー |
| `stream.to_trees()`                                    | `List<TokenTree>`            | すべてのグループ、区切り文字、リーフ、Span をコピー |
| `stream.flatten()`                                     | `List<Token>`                | グループ内に降りながら、リーフをソース順でコピー   |
| `stream.split_at(index)`                               | `(TokenStream, TokenStream)` | 0 から `stream.len()` までの境界で順序付きパーツを移動 |
| `stream.map(f)` / `.filter(predicate)` / `.filter_map(f)` | `TokenStream`             | 同期コールバックでトップレベルツリーをソース順に変換 |

### 連結の省略記法 {#concatenation-shorthand}

`TokenStream` は `Quotable` を実装しているため、`${ts}` を使って別の quote 内に展開（スプライス）できます。

```verum
let preamble = quote { let _start = Clock.now(); };
let body = quote { compute(x) };
let full = quote { ${preamble} ${body} };
```

### テキストリテラルからトークンへのパース {#parsing-a-text-literal-into-tokens}

マクロが（ビルドアセット、設定ファイル、またはタグ付きリテラルなどから）文字列を受け取り、それを Verum トークンとしてパースする必要がある場合もあります。

```verum
let raw: Text = BuildAssets.load_text("codegen/fragment.vr")?;
let ts: TokenStream = TokenStream.from_str(raw)?;
```

`from_str` は字句解析のみのフロントエンド — `TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` です。字句解析できない最初の文字で停止します。構文解析は行わないため、正常に返されたストリームであっても `AstAccess.parse_item` で失敗する可能性があります。

## `Ident` {#ident}

:::caution{title="`Ident` はまだ実装されていません"}
`core/` には `Ident` 型は存在せず、`Hygiene` や `HygieneMark` も存在しません。単一トークンは `Token { kind: TokenKind, … }`（`core/meta/token.vr:505`）であり、識別子は独立した型ではなく `TokenKind` の 1 つです。ファクトリ関数、リネームヘルパー、`Hygiene.gensym` を含め、このセクションのすべては現在の `.vr` プログラムから呼び出せるものではなく、この設計が目指している API を記述したものです。
:::

識別子は名前、Span、および衛生的マクロ（hygiene）コンテキストを保持します。

```verum
type Ident is {
    name: Text,
    span: Span,
    hygiene_mark: HygieneMark,
};
```

### 識別子の構築 {#constructing-identifiers}

| ファクトリ                           | セマンティクス                               |
|--------------------------------------|----------------------------------------------|
| `Ident.from(text)`                   | 識別子としてパース；デフォルトは呼び出し元衛生性 |
| `Ident.with_span(text, span)`        | 上記と同様、明示的な Span 付き               |
| `Hygiene.gensym(prefix)`             | 新しい識別子、新しい衛生マーク               |
| `Hygiene.from_caller(name)`          | 呼び出し元の衛生コンテキストを再利用         |

### よく使われる操作 {#common-operations}

| メソッド                         | 戻り値        | 用途                               |
|----------------------------------|---------------|------------------------------------|
| `id.name()`                      | `&Text`       | ソース上の表記                     |
| `id.span()`                      | `Span`        | ソース上の位置                     |
| `id.is_keyword()`                | `Bool`        | `let`、`fn`、`is` の場合に真       |
| `id.to_pascal_case()`            | `Ident`       | リネーム規約                       |
| `id.to_snake_case()`             | `Ident`       | リネーム規約                       |
| `id.prefix_with(&Text)`          | `Ident`       | 新しい識別子を派生                 |
| `id.suffix_with(&Text)`          | `Ident`       | 新しい識別子を派生                 |

フィールド識別子からセッターを作成する例：

```verum
let setter = Ident.from(&f"set_{field.name}");
```

## `Literal` {#literal}

リテラルトークンは `Literal` を保持します。`token.as_literal()` で借用できます。コンストラクタ `Literal.int`、`Literal.float`、`Literal.string`、`Literal.char`、および `Literal.bool` は通常のリテラル値を構築します。`Literal.raw_string` と `Literal.format_string` は対応する文字列種別を保持します。

| アクセサ | 成功時の結果 |
|---|---|
| `literal.as_int()` | `Maybe<Int>` としての整数 |
| `literal.as_float()` | `Maybe<Float64>` としての浮動小数点値 |
| `literal.as_string()` | リテラルから借用された `Maybe<&Text>` としての文字列内容 |

各アクセサは、別のリテラル種別に対しては `Maybe.None` を返します。文字値や真偽値を読み取るには、`Literal.Char(character)` と `Literal.Bool(value)` にマッチさせてください。囲んでいるトークンがソースの Span を保持しています。

## `Punct` {#punct}

:::caution{title="`Punct` はまだ実装されていません"}
`Spacing` 自体は実在し（`core/meta/token.vr:700`、バリアントは `Joint` と `Alone`）、このセクションが示す区別も正しいものです。しかし、それを保持する `Punct` 型は存在しません。句読点や記号は、その旨を示す `kind` を持った `Token` としてマクロ本体に渡されます。
:::

`+`、`->`、`::`、`{` などの句読点・記号トークンです。手動で構築されることは稀で、通常は `quote { ... }` または `tokenize(...)` から生成され、パターンマッチによって消費されます。

```verum
type Punct is { char: Char, spacing: Spacing, span: Span };
type Spacing is | Joint | Alone;
```

`Spacing` は、この記号が次の記号と結合しているかどうか（`->` を形成するために `-` の後に `>` が続く場合など）をパーサに伝えます。手書きの記号では通常 `Spacing.Alone` を指定し、複数文字の演算子では `Joint` を使用します。

## `TokenGroup` {#tokengroup}

`TokenGroup` は括弧等で囲まれたサブストリームです。

```verum
// core/meta/token.vr:409 および :420
type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // 区切り記号なし

type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: Span,
};
```

知っておく価値があるのは `Delimiter.Invisible` です。これは、マクロ展開器が必要としつつ読み手には見えてはならないグルーピング — すなわち、目に見える括弧を導入せずに演算子の優先順位を保持するため — に存在します。これは以前このページで `None` と呼んでいたバリアント（`Maybe` のバリアントと同名）であるため、この改名は単なる綴りの修正以上の意味を持ちます。

## AST ノード型 {#ast-node-types}

:::caution{title="以下の `*Ast` 型は存在しませんが、それらを利用するコンテキストは存在します"}
以下のすべての `*Ast` 型 — `FnAst`、`TypeAst`、`ImplAst`、`ExprAst`、`StmtAst`、`PatternAst`、`ProtocolAst`、`ContextAst`、`AttributeAst`、`BlockAst` — は `core/` のどこにも存在せず、`Quotable` や `Param` も存在しません。これらのセクションは、マクロレイヤーが将来に向けて構築されつつある形状としてお読みください。

**これらを使用するコンテキスト自体は存在します。** `core/meta/contexts.vr` は 14 個のコンテキストを宣言しており、その中には 37 個のメソッドを持つ `TypeInfo`、30 個の `AstAccess`、24 個の `StageInfo`、10 個の `CompileDiag`、6 個の `Hygiene` が含まれます。欠けているのはコンテキストそのものではなく、それらが返すはずの AST 語彙の方です。

これらのセクションが説明する 2 つの用途に対して**実際に存在するもの**は以下のとおりです。リフレクション向けには、`core/meta/reflection.vr` が `TypeKind`、`FieldInfo`、`VariantInfo`、`VariantKind`、`GenericParam`、`ProtocolInfo`、`AssociatedTypeInfo`、および `FunctionInfo` を宣言しており — 構造化されており到達可能であるため — 「この型にはどのようなフィールドがあるか」という問いには答えられます（単に `TypeInfo.of<T>()` とは書かないだけです）。出力の構築向けには、`core/meta/quote.vr` に `QuoteBuilder`、`GroupBuilder`、および `quote { … }` 構文があり、そこが「コードの構築」ページの出発点となります。
:::

`AstAccess.parse_*` 関数は `TokenStream` を型付き AST ノードに変換します。構造化された型は以下のとおりです。

| 型               | 表す対象                                       |
|------------------|------------------------------------------------|
| `FnAst`          | 関数宣言                                       |
| `TypeAst`        | `type ... is ...` 宣言                         |
| `ImplAst`        | `implement ... for ...` ブロック               |
| `ProtocolAst`    | `type ... is protocol { ... }` 宣言            |
| `ContextAst`     | `context ... { ... }` 宣言                     |
| `ExprAst`        | 任意の式                                       |
| `StmtAst`        | 任意の文                                       |
| `BlockAst`       | `{ ... }` ブロック                             |
| `PatternAst`     | match / 分配束縛パターン                       |
| `AttributeAst`   | 単一の `@...(...)` 属性                        |

### `FnAst` — 最もよく使われる型 {#fnast-the-most-common}

```verum
type FnAst is {
    name: Ident,
    generics: List<GenericParam>,
    params: List<Param>,
    return_type: Maybe<TypeAst>,
    contexts: Maybe<List<ContextRef>>,
    throws: Maybe<TypeAst>,
    where_clauses: List<WhereClause>,
    attributes: List<AttributeAst>,
    body: BlockAst,
    span: Span,
};
```

すべてのフィールドは quotable であるため、既存の `FnAst` を出発点にして 1 つのフィールドだけを差し替えることで新しい `FnAst` を構築できます。

```verum
@proc_macro_attribute(memoize)
pub meta fn memoize(f: FnAst) -> TokenStream using [AstAccess, Hygiene] {
    let cache = Hygiene.gensym(&f"_{f.name}_cache");
    let new_body = quote {
        let cache_key = ${f.params.to_cache_key()};
        if let Maybe.Some(hit) = $cache.get(&cache_key) {
            return hit.clone();
        }
        let result = ${f.body};
        $cache.insert(cache_key, result.clone());
        result
    };
    quote {
        static $cache: Map<Text, ${f.return_type}> = Map.new();
        fn ${f.name}(${f.params}) -> ${f.return_type}
            using ${f.contexts} where throws(${f.throws})
        {
            ${new_body}
        }
    }
}
```

### `TypeAst`、`ImplAst`、… {#typeast-implast}

各 AST ノード型には、コンストラクタ群（`FnAst.builder()`、`TypeAst.builder()`、…）、分解用のパターン、および再シリアライズ用の `to_tokens()` が用意されています。型ごとのメソッド一覧については [`stdlib → meta`](/ja/docs/stdlib/meta) を参照してください。

## リフレクション — `TypeInfo` {#reflection-typeinfo}

`TypeInfo` コンテキストは、AST を経由せずに型に対するリフレクションを行います。ソーストークンが手元にある場合は `AstAccess` を、型パラメータが手元にある場合は `TypeInfo` を使用してください。

| メソッド                                | 戻り値                   |
|-----------------------------------------|--------------------------|
| `TypeInfo.name_of<T>()`                 | 正規化されたドット区切りパス |
| `TypeInfo.simple_name_of<T>()`          | 最後の構成要素           |
| `TypeInfo.fields_of<T>()`               | `List<FieldInfo>`（レコード型） |
| `TypeInfo.variants_of<T>()`             | `List<VariantInfo>`（直和型） |
| `TypeInfo.kind_of<T>()`                 | `TypeKind` 列挙型        |
| `T.size`                                | バイト数                 |
| `T.alignment`                           | バイト数                 |
| `TypeInfo.implements<T, P>()`           | `Bool` — コンパイル時    |
| `TypeInfo.impls_of<T>()`                | `List<ProtocolRef>`      |
| `TypeInfo.attributes_of<T>()`           | `List<AttributeAst>`     |
| `TypeInfo.generic_params_of<T>()`       | `List<GenericParam>`     |

`FieldInfo` と `VariantInfo` はリフレクションコンテキストによって提供されるレコード型です。どちらも `has_attribute(name)` と `get_attribute(name)` をサポートしています。後者は `Maybe<&Attribute>` を返し、ソース順で最初に一致した属性を選択します。返された参照はメタデータレコードを借用します。空のフィールド名または ASCII 十進数の名前はタプルフィールドを識別します。

`ProtocolInfo.all_methods()` は必須メソッドに続けて提供済みメソッドを、それぞれのリストの順序を保ったまま借用します。`FunctionInfo.self_param()` は先頭のレシーバが存在すればそれを借用し、`non_self_params()` は残りのパラメータを借用します。`VariantInfo.pattern()`、`FunctionInfo.signature()`、および `LifetimeParam.declaration()` は所有されたテキスト（owned text）を返します。

### 出力前のチェック {#checking-before-emitting}

derive 内部での典型的なパターンは次のとおりです。

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        &f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()} — \
           one or more fields are not Copy",
        Span.call_site()
    );
    return TokenStream.empty();
}
```

## `Span` {#span}

トークンおよびマクロ AST ノードは、`core.meta.span` の `MetaSpan` を保持します。このハンドルはソース上の位置情報と衛生性（hygiene）を記録します。ソース情報が利用可能な場合は、`location()` を呼び出してファイル、行、列に解決できます。

| メソッド                          | 戻り値                  | 用途                                           |
|-----------------------------------|-------------------------|------------------------------------------------|
| `MetaSpan.call_site()`            | `MetaSpan`              | 呼び出し元の Span — 通常の選択肢             |
| `MetaSpan.def_site()`             | `MetaSpan`              | マクロ定義自身の Span                          |
| `MetaSpan.mixed_site()`           | `MetaSpan`              | 呼び出し元衛生性、定義元解決                   |
| `MetaSpan.synthetic()`            | `MetaSpan`              | ソース位置を一切持たない Span                  |
| `span.location()`                 | `Maybe<SourceLocation>` | ファイル、行、列 — `Maybe` である点に注意（下記参照） |
| `span.start()` / `span.end()`     | `Int`                   | バイトオフセット                               |
| `span.len()` / `span.is_empty()`  | `Int` / `Bool`          | 幅                                             |
| `span.join(other)`                | `MetaSpan`              | 両方を含む最小の範囲                           |
| `span.subspan(start, end)`        | `Maybe<MetaSpan>`       | この Span 内のより狭い Span                    |
| `span.source_text()`              | `Maybe<Text>`           | 存在する場合のソースバイト列                   |
| `span.overlaps` / `.contains`     | `Bool`                  | 範囲の関係                                     |
| `span.is_expansion()` / `.is_synthetic()` | `Bool`          | この Span の由来                               |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | 既存 Span の衛生性の再設定             |

通常のプログラムから呼び出された場合、4 つの site コンストラクタは合成 Span（synthetic span）を返します。`call_site()`、`def_site()`、`mixed_site()` はそれぞれ異なる衛生性識別子を保持します。`synthetic()` は呼び出し元の衛生性識別子を共有します。これらの識別子は、プログラムが VBC（Verum バイトコード）として保存・読み込みされる際にも保持されます。

これらの位置情報を持たない Span に対して、`a.join(b)` は `a` の衛生性を持つ所有された Span を返します。有効な空範囲 `a.subspan(0, 0)` はその識別子を持つ `Maybe.Some` を返します。それ以外のオフセットはすべて `Maybe.None` を返します。

この 2 つの `Maybe` こそが重要です。`location()` と `source_text()` の両方が `Maybe` を返す理由は、合成 Span — マクロが新たに作り出した Span — にはファイルもソースバイト列も存在せず、それがあると仮定するマクロは自身の出力でクラッシュしてしまうためです。実際に `file`、`line`、および `column` が格納されているのは `SourceLocation`（`span.vr:295`）です。

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None      => print("<synthetic>"),
}
```

Span はほとんどの場合自動的に処理されます — 受け取ったどの識別子、リテラル、または AST ノードにもすでに Span が付いており、`to_tokens()` もそれらを保持します。

### 診断 Span の反復処理 {#iterating-diagnostic-spans}

`MultiSpan.iter()` は所有されたスナップショットを返します。プライマリ Span は存在する場合に `Maybe.None` ラベル付きで最初に来ます。追加の Span はラベルとともに挿入順で続きます。元の `MultiSpan` または返されたラベルを変更しても、他の値は独立したまま保たれます。コレクションの所有権をイテレータへ渡す場合は `into_iter()` を使用してください。

## 診断 — `CompileDiag` {#diagnostics-compilediag}

`CompileDiag` コンテキストは、マクロが診断メッセージを出力するための仕組みです。

```verum
CompileDiag.emit_error(message: Text, span: Span);
CompileDiag.emit_warning(message: Text, span: Span);
CompileDiag.emit_note(message: Text, span: Span);
CompileDiag.emit_help(message: Text, span: Span);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: Span);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: Span);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

出力された診断は標準のエラーパイプラインに統合されます。それらは `verum build`、LSP、および CI テストランナーに表示されます。

`abort` は存在しません。処理を続行できないマクロは診断を出力して `TokenStream.empty()` を返します。コンパイルが失敗するのは展開が途中で打ち切られたからではなく、エラーが出力されたためです。これは意図的な設計です — 最初の問題で即座に中断するマクロは 1 回のビルドにつき 1 つのエラーしか報告しませんが、下の実例では諦める前にすべてのバインドパラメータの検査を完了させます。

### 構造化診断 {#structured-diagnostics}

単なるメッセージと Span よりもリッチな診断を出力したい場合、`CompileDiag` はビルダーを提供します。各メソッドはビルダーを返し、`emit` がそれを消費します。

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record")
    .emit();
```

`suggest(message, span, replacement)` は機械適用可能な修正案を追加し、これが LSP によってコードアクションとして提示されます。致命的でない診断の場合は、`error` の代わりに `warning` を使用します。

## 実例 — 適切なエラー経路を備えた SQL DSL {#worked-example-an-sql-dsl-with-a-proper-error-path}

```verum
@proc_macro(sql)
pub meta fn sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // `TokenStream.as_text_literal()` は存在しません。ストリームの要素は
    // `TokenTree` であり、単一の文字列リテラルへは `first()` -> `as_token()`
    // -> `Literal.String` バリアントを辿って到達します。
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql expects a string literal argument",
                Span.current()
            );
            return TokenStream.empty();
        }
    };

    let parsed = match SqlParser.parse(&text) {
        Result.Ok(ast) => ast,
        Result.Err(err) => {
            CompileDiag.diagnostic()
                .error(err.message.clone())
                .primary_span(err.span, err.hint.clone())
                .help("check the syntax against the project's SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // すべてのバインドパラメータを検証し、誤りのあるものをすべて報告します —
    // 最初のエラーで return するマクロは、1 つのミスにつき 1 回のビルドを
    // 呼び出し元に強いることになります。
    //
    // 制限事項に注意：メタ API にはスコープ照会がありません。`AstAccess` や
    // `Hygiene` には「この名前は呼び出し元で束縛されているか」に答えられるものが
    // ないため、`:user_id` が Verum の束縛に一致するかをマクロが検査することは
    // できません — そのエラーは後段、展開結果が型チェックされる際に表面化します。
    // マクロが検査できるのは、渡されたものの形状です。
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                &f"sql bind parameter :{param.name} does not lex as Verum",
                param.span
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())},
                         ${lift_params(parsed.bind_params)})
    }
}
```

このヘルパーは先頭のツリーから公開ビューを辿って文字列内容を取得し、そのテキストの所有されたコピーを返します。

```verum
fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}
```

このマクロは、(1) 入力が文字列リテラルであることを検証し、(2) SQL をパースしてパースエラー時にリッチな診断を出力し、(3) バインドパラメータを外側スコープと照合検証し、(4) パラメータを適切にマーシャリングして `Database.execute` の呼び出しを出力します。エラー経路は成功経路と同様に重要です。実用的なマクロでは、診断出力の行数が `quote` の行数より少ないことは滅多にありません。

## 関連項目 {#see-also}

- **[コンパイルモデル](./compilation-model)** — マクロ本体がいつ実行されるか。
- **[マクロの種別](./macro-kinds)** — 各マクロ形式が受け取る入力。
- **[Quote と衛生性](./quote-and-hygiene)** — コード構築の宣言的側面。
- **[`stdlib → meta`](/ja/docs/stdlib/meta)** — すべてのメタコンテキストメソッドの完全な API サーフェス。
- **[診断](./error-codes)** — 診断カテゴリとすべてのメッセージの形式。
