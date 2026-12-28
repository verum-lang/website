---
sidebar_position: 3
title: 4種類のマクロ
description: "Verum における derive、属性、関数形式、および宣言的マクロ — 構文、入力、文法フラグメント、およびコンパイラサポート。"
locale: "ja"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/ja/docs/language/meta/macro-kinds"
---

# 4種類のマクロ {#the-four-macro-kinds}

Verum は、4つのコンパイル時マクロ形式にわたって統一された `@` プレフィックス構文を採用しています。言語内のどこにも `!` マクロ接尾辞は存在せず、すべてのコンパイル時ハンドラは `meta` を用いて宣言されます。

| 種類 | 構文 | 登録 / 宣言 | 典型的な出力 |
|------|------|-------------|--------------|
| **Derive** | 型上の `@derive(Protocol)` | 組み込み、または `meta fn` 上の `@derive_macro("Name")` | 1つ以上の `implement` ブロック |
| **属性** | アイテム上の `@name(args)` | 宣言属性または `meta fn` ハンドラ | 注釈付き / 変換されたアイテム |
| **関数形式** | `@name(...)`、`@name[...]`、`@name{...}` | コンパイラのメタ関数または `meta fn` | 式、文、またはアイテム |
| **宣言的** | `@name(...)` | `meta name(params) { pattern => expr }` | パターン書き換えされた式 |

## クイックスタート {#quick-start}

宣言的な `@derive(...)` 属性マクロと組み込みの式メタ関数（`@file()`）を、実行可能なモジュール内で組み合わせます：

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## 現在のエンドツーエンド対応と診断状況 {#macro-support-matrix}

| 形式 | 現在のコンパイラ対応状況 | 備考 |
|---|---|---|
| 組み込み `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` | 通常のソースおよびプロジェクトビルドでエンドツーエンド対応 | プロジェクトビルドではさらに `Ord` と `Default` も展開される |
| `@derive(...)` 経由で呼び出されるカスタム `@derive_macro("Name")` | `MetaRegistryPhase` で登録。通常のソースパスでは警告 `W0507` が出力される | ポータブルなソースコンパイルが必要な場合は明示的な `implement` ブロックを使用 |
| 組み込みの宣言属性（`@verify`、`@repr`、`@cfg`、`@inline`、`@extern`、`@arch_module`） | パーサ、検証、型チェック、コード生成を通じてエンドツーエンド対応 | コンパイラの属性レジストリと照合してチェックされる |
| 組み込みの式メタ関数（`@cfg(...)`、`@file()`、`@line()`、…） | 実装済みの登録エントリに対してエンドツーエンド対応 | メタ関数レジストリの未実装エントリは呼び出し箇所で明確に拒否される |
| カスタム属性 / 関数形式 / 宣言的 `meta` マクロ | パースされメタ評価器にステージングされる | 現在のコンパイル時コンテキスト対応表は[メタプログラミング概要](./overview)を参照 |

## Derive マクロ {#derive-macros}

組み込みの derive は型宣言を検査し、通常の型チェック済み `implement` ブロックを生成します：

- **通常のソースパス：** `Clone`（`Copy` フィールド上の `@clone(copy)` を含む）、`PartialEq`、`Eq`、`Hash`、`TypedRow`、および `MysqlTypedRow`。
- **プロジェクトビルド：** さらに `Ord`（`PartialOrd` は標準ライブラリのブランケット実装によって提供されます）および空でないレコードに対する `Default`。

完全な規則については[導出されたプロトコル実装](./derives)を参照してください。

パス 1（`MetaRegistryPhase`）では、カスタム derive ハンドラは `meta fn` に `@derive_macro("Name")` を付与して登録します：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

通常のソースコンパイルパスでは、サポートされていない derive やユーザー定義の derive を `@derive(...)` で要求すると警告 `W0507` が出力されます。

## 属性マクロ {#attribute-macros}

属性は宣言（`type`、`fn`、`implement`、`module`、`field`、`variant`）に付与され、上から下の順に積み重なります。組み込み属性（`@verify`、`@repr`、`@cfg`、`@inline`、`@extern`、`@extract` など）は `attr_validation.rs` によって検証され、コンパイラパスによってディスパッチされます。

アイテムのトークンストリームを操作する `meta fn` は、`AstAccess` を通じてトークンを受け取り、`quote { ... }` 経由で変換された構文を出力します：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### 積み重ねと合成 {#stacking-and-composition}

複数の宣言属性は宣言された順序で積み重なります：

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

対象との互換性（`W0401`、および関数上の `@repr` に対するハードエラー）、競合するペア（`W0402`）、および重複不可の重複（`W0403`）は、属性スタック全体にわたって検査されます。

## 関数形式マクロ {#function-like-macros}

関数形式の呼び出しは、丸括弧、角括弧、または波括弧を伴う `@` プレフィックスを使用します（`grammar/verum.ebnf` `meta_call`）：

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

式位置では、コンパイラはすべての `@name(...)` 呼び出しを `verum_ast::meta_fn::REGISTRY` に対して検証します：

- 組み込みの式位置メタ関数（`@const`、`@cfg`、`@stringify`、`@concat`、`@abs`、`@max`、`@intrinsic`、`@vbc` など）は[リファレンス → メタ関数](/ja/docs/reference/meta-functions)に一覧表示されています。
- 未知の `@name(...)` は **`E0410`** でコンパイル失敗となります（ハードエラーであり、暗黙的に `Unit` として型付けされることは決してありません）。
- ユーザー宣言の `meta` マクロを式位置で呼び出すと **`E0441`**（マクロ名を明記）で失敗します。式レベルのマクロ展開は未実装です。

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// 呼び出し構文（常に @ プレフィックスであり、! は使わない）:
let rows = @sql_query("SELECT id, name FROM users");
```

区切り文字に関する注意：パーサでは、式位置の波括弧区切り `@name{ ... }` は、その内部を任意の外部構文ではなく Verum 式として構文解析します（バランスの取れたトークンツリーを受け入れる `quote { ... }` とは異なります）。SQL、JSON、シェルコマンドなどの埋め込みドメイン言語には、[タグ付きリテラル](./literal-handlers)（`sql#"..."`、`json#"..."`、`sh#"..."`）の使用を推奨します。

## 宣言的マクロ（`meta` ルール） {#declarative-macros-meta-rules}

Verum の宣言的マクロ形式は `meta` キーワードを使用します（独立した `macro` キーワードはありません）。正規の文法（`grammar/verum.ebnf` `meta_def`、`crates/verum_fast_parser/src/decl.rs::parse_meta` に実装）は次のとおりです：

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### 形式と使用法 {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// @ プレフィックスを付けて呼び出す:
let origin = @vec3(0.0, 0.0, 0.0);
```

そして Verum の組み込み `print(...)` を用いたロギングルール：

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// 次のように呼び出す:
@log_value("count", count);
```

:::note{title="meta ルールの展開状況"}

パーサは `meta name(params) { pattern => expr }` 宣言を受理し、同一モジュール内の `meta` 宣言に一致する呼び出しに対しては未知の名前警告（`E0410`）を抑制します。型検査時、ユーザー宣言の `meta` マクロを呼び出すと **`E0441`**（式レベルのマクロ展開は未実装）を報告します。評価が必要な場合は通常の `fn` を使用してください。

:::

### サポートされている `meta_fragment` 指定子 {#supported-metafragment-specifiers}

`grammar/verum.ebnf` は `meta` パラメータ上で 9 種類のフラグメント指定子を定義しています（注：`parse_meta_fragment` は現在 `TokenKind::Ident` のみに一致するため、字句解析器がキーワードトークンとして出力する `type` と `pattern` は現時点ではパーサによって拒否され、残りの 7 種類は問題なくパースされます）：

| 指定子 | 一致対象 | パーサの状況 |
|--------|----------|--------------|
| `expr` | 式 | 受理 |
| `stmt` | 文 | 受理 |
| `type` | 型式 | 文法のみ（キーワードとして字句解析） |
| `pattern` | match または束縛パターン | 文法のみ（キーワードとして字句解析） |
| `ident` | 識別子 | 受理 |
| `path` | ドット区切りのモジュールまたは型パス（例：`core.io.print`） | 受理 |
| `tt` | 任意のバランスの取れたトークンツリー | 受理 |
| `item` | トップレベルのアイテム宣言 | 受理 |
| `block` | `{ ... }` ブロック | 受理 |

Rust のフラグメント名（`ty`、`pat`、`literal`、`meta`）は Verum のフラグメント指定子として**有効ではありません**。

## 適切な形式の選択 {#choosing-the-right-form}

目的に適合する最も狭いメカニズムを選択してください：

1. **通常の `fn` またはジェネリック関数** — 実行時の抽象化またはインライン化で十分な場合（コンパイル時の複雑さゼロ）。
2. **`@derive(...)`** — 型のフィールドからプロトコル実装が機械的に導出できる場合（`Clone`、`PartialEq`、`Eq`、`Hash`、`Ord`、`Default`）。
3. **タグ付きリテラル（`sql#"..."`、`rx#"..."`、`json#"..."`、`sh#"..."`）** — 埋め込みドメイン構文のコンパイル時検証が必要な場合。
4. **宣言的 `meta` ルール** — 9つの `meta_fragment` カテゴリにわたる純粋な構文書き換え。
5. **`quote { ... }` を伴う `meta fn`** — リフレクション（`TypeInfo`）、診断（`CompileDiag`）、およびプロジェクトアセット（`BuildAssets`）を組み合わせた汎用的なコンパイル時コード生成。

## メタ関数内のエラー処理 {#error-handling-inside-meta-functions}

`MetaSpan` スパン（`Hygiene.call_site()`、`Hygiene.def_site()`、または `MetaSpan.call_site()` から取得）を使用して、`CompileDiag` 経由で診断を出力します：

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` には `abort` がありません。1回のビルドでコンパイラが複数の診断を報告できるように、エラーを出力して `TokenStream.empty()` を返してください。

## メタコンテキストシステムとの統合 {#integration-with-the-meta-context-system}

すべての `meta fn` は、`core.meta.contexts` 内の 14 種類のコンテキストから必要なコンパイル時ケイパビリティを `using [...]` で宣言します：

| タスク | 推奨コンテキスト |
|--------|------------------|
| 単純な derive | `[TypeInfo, AstAccess]` または `MetaCore` |
| 診断と新しい名前を伴う derive | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| プロジェクトを認識した生成 | `[AstAccess, ProjectInfo, CompileDiag]` |
| リテラルハンドラ | `[AstAccess, CompileDiag]` |
| スキーマ駆動コード生成 | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| マルチステージジェネレータ | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

必要なコンテキストを宣言せずにメタ組み込み機能を使用すると **`M201`**（`MissingContext`）が発生します。完全なコンテキスト API については **[標準ライブラリ → meta](/ja/docs/stdlib/meta)** を参照してください。

## 関連項目 {#see-also}

- **[コンパイルモデル](./compilation-model)** — マルチパス登録とサンドボックス規則。
- **[Quote と衛生性](./quote-and-hygiene)** — `quote { ... }`、`QuoteBuilder`、および衛生性。
- **[トークンストリーム API](./token-api)** — `TokenStream`、`Token`、`MetaSpan`、および `core.meta.reflection`。
- **[Derive](./derives)** — 同梱されている derive カタログ。
- **[診断](./error-codes)** — `M0xx`–`M6xx` および `E0410`/`E0441`–`E0446`。
