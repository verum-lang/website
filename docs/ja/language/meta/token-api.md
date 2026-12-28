---
sidebar_position: 6
title: "トークンストリーム API"
description: "Verum 標準ライブラリに含まれる TokenStream、Token、Literal、TokenGroup、MetaSpan、CompileDiag、および core.meta.reflection の各型について解説します。"
locale: "ja"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/ja/docs/language/meta/token-api"
---

# トークンストリーム API {#the-token-stream-api}

`quote { ... }` は構文を構築するための宣言的な手段です。メタ関数が入力トークンを検査したり、スパンを操作したり、型メタデータを照会したり、構造化された診断メッセージを出力したりする必要がある場合は、`core.meta` 配下の標準ライブラリモジュールを使用します。

| モジュール | 主な宣言 |
|--------|------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | 14 種類のメタコンテキスト（`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`）、不透明な AST ハンドル（`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`）、および `ToTokens` |

## クイックスタート {#quick-start}

```verum
mount core.meta.token.{TokenStream, Delimiter};

fn build_and_inspect_tokens() {
    let head = TokenStream.ident("point");
    let parsed = TokenStream.from_str("x + y").unwrap();
    let grouped = parsed.wrap(Delimiter.Parenthesis);
    let combined = head + grouped;
    assert(!combined.is_empty());
    assert_eq(combined.len(), 2);
    assert(combined.flatten().len() >= 4);
}
```

## データモデル {#the-data-model}

メタプログラミングは、次の 2 つのレベルで構文を検査します。

1. **トークンツリー（`core.meta.token`）** — `TokenTree` 要素（`Leaf(Token)` または `Grouped(TokenGroup)`）の括弧対応が取れた列です。`quote { ... }`、`QuoteBuilder`、および `TokenStream.from_str(...)` によって生成されます。
2. **リフレクションおよび不透明な AST ハンドル（`core.meta.reflection` および `AstAccess`）** — `TypeInfo` が返す構造化リフレクションレコード（`FieldInfo`、`VariantInfo`、`FunctionInfo`、`ProtocolInfo`、`TypeKind`）と、`AstAccess` を通じてパースおよび走査される不透明なコンパイラ AST ハンドル（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`）です。

:::info{title="独立した Ident、Punct、*Ast 構造体群は存在しません"}

識別子と記号（パンクチュエーション）は独立した構造体型ではなく、`Token` 上の `TokenKind` バリアント（`TokenKind.Ident(Text)` および `TokenKind.Punct(Char, Spacing)`）です。同様に、`core.meta` には公開の `FnAst`、`TypeAst`、`BlockAst`、`Quotable` といった構造体も存在しません。トークンには `Token` / `TokenStream`、トークン変換には `ToTokens`、パース済み AST ノードには `AstAccess` ハンドル（`MetaExpr`、`Item`、`MetaBlock` など）、構造化メタデータには `core.meta.reflection`（`FunctionInfo`、`FieldInfo`、`VariantInfo`）を使用してください。

:::

## `TokenStream` {#tokenstream}

`TokenStream` は、全体を覆う `MetaSpan` を伴う `TokenTree` 値の順序付き列です（`core.meta.token`）。

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### コア操作 {#core-operations}

| メソッド | 戻り値 | 用途 |
|--------|---------|---------|
| `TokenStream.empty()` | `TokenStream` | 空のストリームを作成する |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | 単一のリーフまたはトークンツリーから作成する |
| `TokenStream.from_trees(trees)` | `TokenStream` | 順序付き `List<TokenTree>` の所有権を受け取って作成する |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | 単一トークンのストリームを簡便に構築するコンストラクタ |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | `Text` のソース文字列をトークンへ字句解析する |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | ストリームのサイズと全体を覆うスパンを取得する |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | ストリームを消費して結合する（`Add` による `+` もサポート） |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | 先頭または末尾のトップレベルツリーを借用する |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | トップレベルツリーをソース順で借用する |
| `stream.into_trees()` | `List<TokenTree>` | ストリームを消費してトップレベルツリーのリストを取り出す |
| `stream.clone()` | `TokenStream` | スパンを含め、ストリームと入れ子のグループをディープコピーする |
| `stream.to_trees()` | `List<TokenTree>` | すべてのツリー、デリミタ、リーフ、およびスパンをコピーする |
| `stream.flatten()` | `List<Token>` | 入れ子のグループを横断して、すべてのリーフトークンをソース順でコピーする |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | トップレベルツリーの境界でスライスまたは分割する |
| `stream.wrap(delimiter)` | `TokenStream` | ストリームを `TokenGroup` で囲む |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | トップレベルツリーをソース順で変換する |
| `stream.with_span(span)` | `TokenStream` | `span` をストリームとそのツリーに適用する |

### トークンストリームの結合 {#combining-token-streams}

`TokenStream` は `Add`（`a + b`）を実装しており、`quote { ... }` 内に直接スプライスできます。

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### テキストからトークンへの字句解析 {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` は字句解析器のみを実行します。上位の文法チェックは行わず、最初の不正な字句シーケンスで停止します。文法を検証するには、得られたストリームを `AstAccess.parse_expr` または `AstAccess.parse_item` に渡してください。

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.BuildAssets;

meta fn load_tokens() -> TokenStream using [BuildAssets] {
    match BuildAssets.load_text("codegen/fragment.vr") {
        Result.Ok(raw) => match TokenStream.from_str(raw) {
            Result.Ok(ts) => ts,
            Result.Err(_) => TokenStream.empty(),
        },
        Result.Err(_) => TokenStream.empty(),
    }
}
```

## `Token`、`TokenKind`、および `Spacing` {#token-tokenkind-and-spacing}

`TokenTree` のリーフは `Token { kind: TokenKind, span: MetaSpan }` です。

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // 直後に別の記号が続く（例: `->` における `-`）
    | Alone;  // 後続のトークンから分離されている
```

### `Token` のコンストラクタとアクセサ {#constructors-and-accessors-on-token}

| メソッド | 戻り値 | 用途 |
|--------|---------|---------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | 識別子トークンを作成する |
| `Token.keyword(kw)` | `Token` | キーワードトークンを作成する |
| `Token.literal(lit)` | `Token` | リテラルトークンを作成する |
| `Token.punct(ch, spacing)` | `Token` | 記号トークンを作成する |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | 識別子か判定し、識別子名を抽出する |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | キーワードか判定し、キーワードを抽出する |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | リテラルか判定し、リテラルペイロードを借用する |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | 記号か判定し、記号情報を抽出する |
| `token.with_span(span)` | `Token` | トークンの `MetaSpan` を置き換える |

衛生的な新しい識別子名を構築するには、`Hygiene.gensym("prefix")` または `Hygiene.stage_unique_ident("prefix")`（どちらも `Text` を返します）を呼び出し、`Token.ident(...)` または `TokenStream.ident(...)` でラップします。

## `Literal` {#literal}

トークンのリテラルペイロードは `token.as_literal()` で借用します。`Literal.int`、`Literal.float`、`Literal.string`、`Literal.char`、および `Literal.bool` コンストラクタは標準的なリテラルを構築し、`Literal.raw_string` と `Literal.format_string` は文字列種別メタデータを保持します。

| アクセサ | 結果 |
|----------|--------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>`（リテラルから借用） |

各アクセサは他のリテラル種別に対して `Maybe.None` を返します。文字リテラルおよび真偽値リテラルには、`Literal.Char(c)` および `Literal.Bool(b)` を直接マッチさせてください。囲んでいる `Token` がソースの `MetaSpan` を保持します。

## `TokenGroup` と `Delimiter` {#tokengroup-and-delimiter}

`TokenGroup` は、デリミタで囲まれ括弧対応が取れたサブストリームを表します。

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // 可視のデリミタを持たないグループ化

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` は、診断メッセージや整形済み出力に可視の丸括弧を導入することなく、展開時の演算子優先順位を保持します。グループの検査やアンラップには `group.delimiter()`、`group.tokens()`、`group.tokens_mut()`、および `group.into_tokens()` を使用します。

## `AstAccess` と不透明な AST ハンドル {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` は、`TokenStream` の値を不透明なコンパイラハンドル（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`）へとパースし、エラー回復パース（`parse_*_recovery`）、AST 走査（`visit_expr`、`visit_type`、`visit_item`、`visit_all_exprs`）、およびプリティプリント（`pretty_print`、`pretty_print_expr`、`pretty_print_type`）をサポートします。

これらのハンドル型のうち 4 種類（`MetaExpr`、`core.meta.contexts.Type`、`Item`、および `Pattern`、加えて `TokenStream`）が `ToTokens`（`meta fn to_tokens(&self) -> TokenStream using AstAccess`）を実装しており、元のトークン順とスパンを保持します（`Statement` と `MetaBlock` は `ToTokens` を実装していません）。

## リフレクション — `TypeInfo` と `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

コンパイル時にジェネリック型パラメータ `T` を検査する場合は、`TypeInfo` を使用します。

| メソッド | 戻り値 |
|--------|---------|
| `TypeInfo.name_of<T>()` | 正規のドット区切り型名（`Text`） |
| `TypeInfo.simple_name_of<T>()` | 非修飾の型名（`Text`） |
| `TypeInfo.module_of<T>()` | 定義元のモジュールパス（`Text`） |
| `TypeInfo.kind_of<T>()` | `TypeKind`（`Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`, `Tuple`, `Array`, …） |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` |
| `TypeInfo.generics_of<T>()` | `List<GenericParam>` |
| `TypeInfo.protocols_of<T>()` | `List<ProtocolInfo>` |
| `TypeInfo.implements<T, P>()` | `Bool` |
| `TypeInfo.attributes_of<T>()` | `List<Attribute>` |
| `TypeInfo.functions_of<T>()` | `List<FunctionInfo>` |
| `TypeInfo.is_copy<T>()` / `.is_send<T>()` / `.is_sync<T>()` / `.is_sized<T>()` | `Bool` |
| `TypeInfo.memory_layout_of<T>()` / `.field_offset<T>(name)` | `List<FieldOffset>` / `Maybe<FieldOffset>` |
| `T.size` / `T.alignment` / `T.stride` | `Int`（型プロパティ） |

`FieldInfo` および `VariantInfo` は `name`、`index`、`attributes`、`doc`、`span` を持ち、さらに `has_attribute(name)` および `get_attribute(name) -> Maybe<&Attribute>`（ソース順で最初に一致した属性を返します）を備えています。空のフィールド名または ASCII 10 進数の名前はタプルフィールドを識別します。

`ProtocolInfo.all_methods()` は、必須メソッドに続いて提供済みメソッドを順番に借用します。`FunctionInfo.self_param()` はレシーバが存在する場合にそれを借用し、`non_self_params()` は残りのパラメータを借用します。`VariantInfo.pattern()`、`FunctionInfo.signature()`、および `LifetimeParam.declaration()` は所有権付きの `Text` を返します。

### 出力前の制約チェック {#checking-constraints-before-emitting}

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()}: not Copy",
        Hygiene.call_site(),
    );
    return TokenStream.empty();
}
```

## `MetaSpan` {#metaspan}

トークン、属性、およびリフレクションレコードは `core.meta.span` の `MetaSpan`（`core.tracing.data.Span` とは別物です）を保持します。ソース情報が利用可能な場合に `MetaSpan` を `SourceLocation`（ファイル、行、列、オフセット）へ解決するには、`location()` を呼び出します。

| メソッド | 戻り値 | 用途 |
|--------|---------|---------|
| `MetaSpan.call_site()` | `MetaSpan` | マクロ呼び出し箇所 |
| `MetaSpan.def_site()` | `MetaSpan` | マクロ定義箇所 |
| `MetaSpan.mixed_site()` | `MetaSpan` | 定義箇所の衛生性を伴う呼び出し箇所の位置 |
| `MetaSpan.synthetic()` | `MetaSpan` | ソース位置を持たない合成スパン |
| `span.location()` | `Maybe<SourceLocation>` | ファイル、行、列、オフセット（非合成スパンの場合） |
| `span.start()` / `span.end()` | `Int` | バイトオフセット |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | バイト幅 |
| `span.join(other)` | `MetaSpan` | 両者を覆う最小のスパン |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | より狭い半開区間のサブスパン |
| `span.source_text()` | `Maybe<Text>` | スパンが覆うソーステキスト |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | 範囲述語 |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | 生成元フラグ |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | スパンの衛生性タグを付け替える |

通常の実行時コードで呼び出された場合、4 つの位置コンストラクタは互いに異なる衛生性 ID を持つ合成スパンを返します（`call_site()`、`def_site()`、`mixed_site()` はそれぞれ異なり、`synthetic()` は呼び出し箇所と同じ衛生性 ID を共有します）。位置情報を持たない実行時スパンでは、`a.join(b)` は `a` の衛生性を持つスパンを返し、`a.subspan(0, 0)` は `Maybe.Some(...)` を返す一方、それ以外の区間はすべて `Maybe.None` を返します。

合成スパンにはファイルもソースバイト列も存在しないため、`location()` および `source_text()` は必ずパターンマッチで処理してください。

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### 診断スパンの反復処理（`MultiSpan`） {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` は所有権付きのスナップショットを返し、最初にラベル `Maybe.None` のプライマリスパンを生成し、続いてラベル付きスパンを挿入順に生成します。元の `MultiSpan` を変更しても既存のイテレータには影響しません。所有権を移動する場合は `into_iter()` を使用してください。

## 診断 — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` はメタ関数向けの診断 API です。

```verum
CompileDiag.emit_error(message: Text, span: MetaSpan);
CompileDiag.emit_warning(message: Text, span: MetaSpan);
CompileDiag.emit_note(message: Text, span: MetaSpan);
CompileDiag.emit_help(message: Text, span: MetaSpan);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

`abort` は存在しません。エラーを出力して `TokenStream.empty()` を返すことで、1 回のコンパイルパスで複数の診断メッセージを蓄積できます。

### 構造化診断（`DiagnosticBuilder`） {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

致命的でない診断には `.warning(...)` を、機械的に適用可能なコードアクションには `.suggest(message, span, replacement)` を使用してください。

## 実例 — トークンストリームからリテラルを抽出して検証する {#worked-example-extracting-and-validating-a-token-stream-literal}

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}

type ParsedSql is { canonical: Text, bind_params: List<BindParam> };

implement ParsedSql {
    fn to_canonical_sql(&self) -> Text { self.canonical.clone() }
}

public meta fn check_sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "expected a single string literal argument",
                Hygiene.call_site(),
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
                .help("check the query against the configured SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // バインドパラメータ構文を検証する（すべてのエラーを 1 回のパスで収集）。
    // スコープ解決は後の Pass 3 型チェックで行われます。
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                f"SQL bind parameter :{param.name} is not a valid Verum identifier",
                param.span,
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())})
    }
}
```

## 関連項目 {#see-also}

- **[コンパイルモデル](./compilation-model)** — メタ関数がいつ実行されるか。
- **[マクロの種類](./macro-kinds)** — 4 つのマクロ形式。
- **[クォートと衛生性](./quote-and-hygiene)** — `quote { ... }` と `QuoteBuilder`。
- **[`stdlib → meta`](/ja/docs/stdlib/meta)** — 14 種類のメタコンテキストの完全な API リファレンス。
- **[診断](./error-codes)** — メタエラーコードとリンターからの助言。
