---
sidebar_position: 1
title: メタプログラミング
description: "Verum メタプログラミングシステム — コンパイル時と実行時で同一の言語を使用し、属性、derive、マクロ、quote、リテラルハンドラ、およびコンパイル時リフレクションを統合します。"
locale: "ja"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/ja/docs/language/meta/overview"
---

# メタプログラミング {#metaprogramming}

Verum におけるメタプログラミングは独立した方言ではありません。**コンパイル時に使用する言語は実行時に使用する言語と同一であり**、同じ型システム、モジュール解決、コンテキスト、およびツールチェインを、より早いステージで実行します。`macro_rules!` と手続きマクロの分裂はなく、構文のどこにも `!` 接尾辞はありません。

このページはこのサブシステムの全体図です。Verum におけるすべてのコンパイル時表面構文（`@attribute`、`@derive`、`@cfg(...)`、`@const(...)`、`sql#"..."`、`f"..."`、`meta fn`、および `quote { ... }`）は、ここで説明する機構を通じて解決されます。

コンパイル時評価は式形式のサブセットをサポートしており、構文が受理されることは評価器のサポートを立証するものではありません。丸括弧は計算を保持します。サポートされていない評価は暗黙のクォーテーションではなく診断を生成します：結果が評価済みの値ではなく構文であるべき場合は `quote { ... }` を使用してください。未実体化のジェネリックパラメータを持つメタ宣言は、単に値パラメータを持たないという理由だけでは実行されません。

## クイックスタート {#quick-start}

コンパイル時に `@const` 関数を評価して `const` アイテムに値を設定し、`@file()` でコンパイル時のソースメタデータを検査します：

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## コンパイル時 Verum が提供する機能 {#what-compile-time-verum-gives-you}

表現力の昇順に 4 つのケイパビリティがあります：

1. **コンパイル時評価** — `@const`、定数畳み込み、および純粋なコンパイル時計算。コンパイル中に計算された値が出力へ畳み込まれます。
2. **コード生成** — derive（`@derive`）、カスタム derive マクロ（`@derive_macro`）、属性変換、関数形式 `meta fn`、および宣言的 `meta` ルール。
3. **コンパイル時リフレクション** — 型付きメタコンテキストを通じて、型、フィールド、バリアント、プロトコル、属性、プロジェクトメタデータ、およびモジュール依存関係を検査します。
4. **リテラル拡張** — タグ付きリテラル（`sql#"..."`、`rx#"..."`、`json#"..."`、`sh#"..."`）および安全な補間ハンドラ（`@interpolation_handler`）。

4つすべてが、実行時コンテキストと同じ `using [...]` 節を通じて明示的なケイパビリティ要件を宣言する、決定論的でサンドボックス化されたコンパイル時環境で実行されます。

## 1枚の図で見るメンタルモデル {#mental-model-in-one-picture}

```text
ソース (.vr)
    │
    │  パス 1: 全ファイルを構文解析し、アイテムとメタハンドラを登録
    ▼
メタレジストリ  ────────┐
    │                  │
    │  パス 2:         │  ハンドラは次の情報をもって実行:
    │  マクロを展開    │  • 完全な型メタデータ
    │                  │  • トークンストリーム / AST 入力
    │  ◄──────────────┘  • 衛生性コンテキスト
    ▼
展開済み AST
    │
    │  パス 3: 型検査、CBGR（ケイパビリティ付き世代参照）、コンテキスト、検証
    ▼
VBC（Verum バイトコード） → インタプリタ / AOT
```

マルチパスアーキテクチャは鶏と卵の問題を解決します：マクロは検査するための宣言を必要とする一方、型検査は先にマクロが展開されていることを必要とします。展開前にすべてのモジュールにわたって宣言を登録することで、両方のパスが一貫したプログラムを参照できます。[コンパイルモデル](./compilation-model)を参照してください。

## 表面構文の一覧 {#the-surface-forms-at-a-glance}

### 属性 — コンパイル時アノテーション {#attributes-compile-time-annotations}

宣言位置の `@` プレフィックス付き構文はすべて、コンパイラの属性レジストリに対して検証される属性です：

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — `implement P for T` を合成します。通常のソースパスで展開される derive については [Derive](./derives) を参照してください。
- `@verify(strategy)` — アイテムに対する検証戦略を選択します。
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` — 型のメモリレイアウトを制御します。
- `@cfg(predicate)` — アイテム、メソッド、フィールド、バリアント、およびブロックに対する条件付きコンパイル。
- `@differentiable(wrt = "...")` — 自動微分。
- `@specialize` — プロトコル実装の特殊化。

完全な一覧については[属性](/ja/docs/language/attributes)および[属性レジストリ](/ja/docs/reference/attribute-registry)を参照してください。

### `meta fn` — コンパイル時関数 {#meta-fn-the-compile-time-function}

`meta fn` は純粋なコンパイル時関数です。パラメータ、ジェネリック境界、篩型、および `using [...]` メタコンテキストに対して通常の Verum 構文を使用し、通常は `TokenStream` を返します：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

`meta fn` はステージ 1（コンパイル時）で[メタサンドボックス](./compilation-model#the-meta-sandbox)内にて実行されます。

### `quote { ... }` — 構造化されたコード構築 {#quote-structured-code-construction}

`quote { ... }` は Verum 構文から直接 `TokenStream` を構築し、スプライス演算子がコンパイル時の値を取り込みます：

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` は、クォートされた構文内へ値をスプライスします。名前、リテラル、およびストリームからのプログラム的な構築については、[トークンストリームの構築](./quote-and-hygiene#building-token-streams)を参照してください。
- `$var` は識別子に対する `${var}` の省略記法です。
- `$[for x in xs { ... }]` はシーケンスにわたってトークンテンプレートを反復します。
- `$(stage N){ expr }` はステージ `N` で `expr` を評価し、その結果をスプライスします。
- `$$var` はネストされた quote 内のステージ境界を越えます（[ステージング](./staging)を参照）。
- `lift(value)` は現在のステージでコンパイル時の値をトークンへ持ち上げます。

完全なリファレンス：[Quote と衛生性](./quote-and-hygiene)。

### トークンストリームとリフレクション {#token-streams-and-reflection}

メタ関数がトークンや型メタデータを直接検査する必要がある場合は、`core.meta.token` の `TokenStream` / `TokenTree` / `Token`、`AstAccess` を介した不透明な AST ハンドル（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`）、および `core.meta.reflection` のリフレクションレコード（`FieldInfo`、`VariantInfo`、`FunctionInfo`、`ProtocolInfo`、`TypeKind`）を使用します。[トークンストリーム API](./token-api)を参照してください。

### リテラルハンドラ {#literal-handlers}

タグ付きリテラル（`d#"..."`、`rx#"..."`、`json#"..."`、`sql#"..."`、`sh#"..."`）は、`verum_types` において公称ドメイン型を割り当て、`LiteralRegistry` 内のコンパイル時パーサと組み合わされます（`verum_compiler::api::compile_with_config` の `MacroExpansionPhase` 中に呼び出されます）。デフォルトの CLI である `CompilationPipeline`（`verum check`、`verum run`、`verum build`）では、`LiteralRegistry` のコンテンツ検証は実行されず、`json#` と `sh#` に対して構文解析時の基本的な構造チェックが行われ、`sh#` は `ShellCommand.new(...)` に直接ローワリングされます。ユーザー定義ハンドラは `@tagged_literal("tag")` および `@interpolation_handler("name")` で宣言されます。[タグ付きリテラル](/ja/docs/language/tagged-literals)および[リテラルハンドラ](./literal-handlers)を参照してください。

### 4種類のマクロ {#the-four-macro-kinds}

Verum はコンパイル時構文生成を 4 つの表面形式に整理しています（[マクロの種類](./macro-kinds)を参照）：

- **Derive** — 型宣言上の `@derive(P)`。`implement` ブロックを生成します。
- **属性** — アイテム上の `@name(args)`。宣言を検査または変換します。
- **関数形式** — 式または文の位置における `@name(args)` / `@name[...]` / `@name{...}`。`@` プレフィックスを使用します（`!` は使いません）。
- **宣言的** — `meta name(x: expr) { pattern => expr }` によるルールベースの書き換え（`grammar/verum.ebnf` `meta_def`）。

## 14種類のコンパイル時コンテキスト {#the-fourteen-compile-time-contexts}

すべてのメタ関数は、`using [...]` を用いてコンパイル時のケイパビリティを宣言します。`core.meta.contexts` には 14 種類のメタコンテキストが定義されています：

| コンテキスト | 主な役割 |
|--------------|----------|
| `TypeInfo` | 型リフレクション — 名前、フィールド、バリアント、ジェネリクス、プロトコル、レイアウト |
| `AstAccess` | トークンストリームの AST ハンドルへの構文解析、AST ビジット、フォーマット、スパン |
| `CompileDiag` | エラー、警告、注記、ヘルプ、および構造化された診断ビルダー |
| `Hygiene` | `gensym`、`call_site` / `def_site` / `mixed_site`、`invocation_id`、`stage_unique_ident` |
| `BuildAssets` | プロジェクトスコープのファイル読み取り（`load`、`load_text`、`exists`、`list_dir`、`metadata`） |
| `MetaRuntime` | ビルド構成、コンパイラバージョン、有効なサンドボックスリソース制限 |
| `MacroState` | 呼び出し間キャッシュ（`cache_get`、`cache_set`、`memo`）および依存関係追跡 |
| `SourceMap` | 生成されたコードの出所追跡およびスパンマッピング |
| `StageInfo` | 現在のステージ、quote ターゲットステージ、生成チェーン、ステージごとの制限 |
| `ProjectInfo` | Cog マニフェストメタデータ、依存関係、有効な機能、ターゲットトリプル |
| `CodeSearch` | 関数、型、使用箇所、およびモジュールに対するコードベースクエリ |
| `Schema` | 生成された `TokenStream` の構造検証 |
| `DepGraph` | モジュール依存グラフ、循環検出、トポロジカル順序 |
| `MetaBench` | コンパイル時のタイミング、メモリ使用量、およびカウンタ |

標準コンテキストグループ（同様に `core.meta.contexts` 内）はよく使われるサブセットをまとめたものです：
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`、
`MetaTypes = [TypeInfo]`、`MetaSafe = [TypeInfo, AstAccess, CompileDiag]`、
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`、
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`、
および `MetaFull`。完全な API の詳細は **[標準ライブラリ → meta](/ja/docs/stdlib/meta)** にあります。

## 1文で理解する衛生性（Hygiene） {#hygiene-in-one-sentence}

`quote { ... }` 内で導入された識別子は呼び出し側の束縛を誤って捕捉することができず、quote 内へスプライスされた識別子は元のスコープマークを保持します。[Quote と衛生性](./quote-and-hygiene)を参照してください。

## 1段落で理解するステージング {#staging-in-one-paragraph}

通常の `meta fn` はステージ 1 で実行され、その内部の `quote { ... }` または `quote(0) { ... }` はステージ 0 の実行時コードを生成します。別のコンパイル時関数を生成するコンパイル時関数が必要な場合は、`meta(2) fn` 内に `quote(1) { ... }` を記述します（ターゲットステージは常に現在のステージより厳密に小さくなります）。クロスステージの値には `lift(value)` または `$(stage N){ expr }` を使用します。[ステージング](./staging)を参照してください。

## 1段落で理解するメタサンドボックス {#the-meta-sandbox-in-one-paragraph}

すべての `meta fn` は決定論的サンドボックス内で実行され、ネットワーク I/O、クロック、乱数、プロセス生成、`unsafe` コード、および可変グローバル変数が禁止されています。許可されているファイルシステムアクセスは、`BuildAssets` を通じた読み取り専用・プロジェクトスコープの読み込みのみです。これによりコンパイルはその入力の純粋関数となり、再現可能なビルドとインクリメンタルキャッシュが可能になります。[コンパイルモデル → サンドボックス](./compilation-model#the-meta-sandbox)を参照してください。

## 用途別の選択ガイド {#when-to-reach-for-what}

| 課題 | ツール |
|------|--------|
| `Clone`、`PartialEq`、`Eq`、`Hash`、`Ord`、または `Default` を追加する | `@derive(...)` |
| カスタム derive ハンドラを定義する | `meta fn` 上の `@derive_macro("Name")` |
| コンパイル時評価を定数へインライン化する | `@const(expr)` または `meta fn` |
| ドメイン型付き SQL、正規表現、JSON、URI、またはシェルリテラルを記述する | 組み込みタグ付きリテラル（`sql#`、`rx#`、`json#`、`uri#`、`sh#`） |
| ドメイン固有のタグ付きリテラルを追加する | `meta fn` 上の `@tagged_literal("tag")` |
| 補間された値を自動的にエスケープする | `meta fn` 上の `@interpolation_handler("name")` |
| 構文をパターンマッチしてより単純な構文へ変換する | 宣言的 `meta name(params) { pattern => expr }` |
| プロジェクトのスキーマファイルからコードを生成する | `using [BuildAssets, Schema, CompileDiag]` を伴う `meta fn` |
| ステージ 2 ジェネレータからステージ 1 の `meta fn` を生成する | `quote(1) { ... }` を返す `meta(2) fn` |

## 小規模な完全例 {#a-complete-small-example}

`TypeInfo`、`Hygiene`、および `CompileDiag` を使用して、レコード型向けに `to_url_query()` と `from_url_query()` を合成するカスタム derive ハンドラです：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`、`percent_decode`、`UrlError`、および `UrlErrorKind`（`MissingScheme`、`InvalidScheme`、`InvalidAuthority`、`InvalidPort`、`InvalidPercentEscape`、`UrlTooLong`）は `core.net.url` に含まれています（`parse_query_map` は `k=v&...` のペアを `Map<Text, Text>` に分割するアプリケーションローカルのヘルパーです）。`$[for item in list { ... }]` は（`list.iter()` ではなく）裸のリスト識別子を取り、クォートされた生のトークンツリーを展開する点に注意してください — `quote` の前にステージ 1 の識別子（`Token.ident`、`lift`）を計算し、得られたトークンストリームを反復内部へスプライスします。

:::note{title="ユーザー定義 derive の現在の展開状況"}

`@derive_macro("Name")` はパス 1 の間にコンパイラの `MetaRegistry` へハンドラを登録します。通常のソースコンパイルパスでは、組み込みの derive（`Clone`、`PartialEq`、`Eq`、`Hash`、さらにプロジェクトビルドでは `Ord` と `Default`）が直接展開される一方、適用されない derive 名は `W0507` を生成します。[導出されたプロトコル実装](./derives)を参照してください。

:::

## 可観測性 {#observability}

- `CompileDiag` による診断は標準のコンパイラパイプライン（`verum build`、`verum check`、LSP、および CI）を通じて流れます。
- コンパイル時のタイミングおよびメモリメトリクスは `MetaBench` コンテキスト経由でプログラム的に取得できます。
- 専用の CLI マクロ展開ダンプフラグ（`expand-macros`、`--show-expansions`）は、現在 `verum build` や `verum check` には実装されていません。

## 関連資料 {#further-reading}

メタプログラミングガイドの残りのページ：

- **[コンパイルモデル](./compilation-model)** — マルチパスパイプライン、サンドボックス、決定性保証、およびリソース制限。
- **[マクロの種類](./macro-kinds)** — derive、属性、関数形式、および宣言的形式。
- **[Quote と衛生性](./quote-and-hygiene)** — `quote { ... }`、スプライス演算子、`QuoteBuilder`、および sets-of-scopes 衛生性。
- **[ステージング](./staging)** — マルチステージの `meta(N)` と `quote(M)`、`lift`、`$(stage N){ ... }`、および `$$` エスケープ。
- **[トークンストリーム API](./token-api)** — `TokenStream`、`Token`、`Literal`、`MetaSpan`、`CompileDiag`、および `core.meta.reflection`。
- **[Derive](./derives)** — 同梱されている derive と生成コードの正確なセマンティクス。
- **[リテラルハンドラ](./literal-handlers)** — 組み込みタグ付きリテラル、`@tagged_literal`、および `@interpolation_handler`。
- **[診断](./error-codes)** — `M0xx`–`M6xx`、`E0410`、`E0441`–`E0446`、`W0400`–`W0403`、`W0507`、`W1000`–`W1002`、および `MetaLinter` の助言。

関連セクションのページ：

- **[属性](/ja/docs/language/attributes)** — 宣言属性の使用ガイド。
- **[リファレンス → メタ関数](/ja/docs/reference/meta-functions)** — 式位置の `@name(...)` 関数の完全なレジストリ。
- **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry)** — 登録されているすべての宣言属性と、その対象およびセマンティクス。
- **[標準ライブラリ → meta](/ja/docs/stdlib/meta)** — すべてのメタコンテキストの API サーフェス。
- **[クックブック → derive を書く](/ja/docs/cookbook/write-a-derive)** — タスク指向のウォークスルー。
- **[Proof DSL](/ja/docs/language/proof-dsl)** — タクティクおよび証明の統合。
