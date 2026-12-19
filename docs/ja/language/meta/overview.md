---
sidebar_position: 1
title: メタプログラミング
description: "Verum のメタプログラミングシステム — コンパイル時と実行時で同一の言語を用い、属性、derive、マクロ、quote、リテラルハンドラ、コンパイル時リフレクションを統合します。"
locale: "ja"
canonicalId: "language/meta/overview"
canonicalSha256: "55efc339007ea158"
slug: "/ja/docs/language/meta/overview"
---

# メタプログラミング {#metaprogramming}

Verum のメタプログラミングは別の方言ではありません。**コンパイル時に使用する言語は、実行時に使用する言語と同一**であり、同じ型システム、同じモジュール解決、同じコンテキスト、同じツール群を持ち、ただより早い段階で実行されるだけです。第 2 の文法も、`macro_rules!` 対手続きマクロのような分裂も、通常の式とは異なる構文解析を行う準クォート（quasi-quote）も存在しません。

このページはこのサブシステムの全体図です。Verum でコンパイル時に実行されるすべての表面構文 — `@attribute`、`@derive`、`@sql_query(...)`、`sql#"..."`、`120_px`、`f"..."`、`@cfg(...)`、`@const`、カスタムの `meta fn`、証明タクティクス — は、ここで説明する機構を通じて解決されます。より詳細な各ページで、それぞれのコンポーネントを詳しく解説します。

コンパイル時評価は式の構文の一部のみをサポートしています。構文が受理されても、評価器がサポートしているとは限りません。括弧は計算を保持します。サポートされていない評価は暗黙のクォートではなく診断エラーになります。評価された値ではなく構文そのものを結果としたい場合は `quote { ... }` を使用してください。未インスタンス化のジェネリックパラメータを持つメタ宣言は、単に値パラメータを持たないという理由だけでは実行されません。

## コンパイル時 Verum でできること {#what-compile-time-verum-gives-you}

表現力の順に 4 つの能力があります。

1. **コンパイル時評価** — `@const`、定数畳み込み、コンパイル時算術。コンパイル中に値が計算され、出力に畳み込まれます。
2. **コード生成** — 属性マクロ、derive、関数型マクロ、宣言的マクロ。宣言または入力トークンツリーを、生成されたソースへと変換します。
3. **コンパイル時リフレクション** — 型、フィールド、バリアント、プロトコル実装、属性、プロジェクトマニフェスト、依存関係グラフを検査します。既存の構造に基づいてコード生成を駆動します。
4. **リテラル拡張** — タグ付き（`sql#"..."`、`rx#"..."`）、サフィックス付き（`120_px`、`100_ms`）、補間（`sql"... {id}"`）、およびコンテキスト適応型リテラル。すべて同じプリミティブの上に構築されています。

これら 4 つはすべて決定論的でサンドボックス化されたコンパイル時環境で実行され、実行時の依存性注入に使うのと同じ `using [...]` 句を通じて明示的なケイパビリティ要件を宣言します。

## 1 枚の図で見るメンタルモデル {#mental-model-in-one-picture}

```
source (.vr)
    │
    │  パス 1: 全ファイルを構文解析し、すべてのアイテムを登録
    ▼
meta registry  ────────┐
    │                  │
    │  パス 2:         │  マクロに以下を渡して呼び出す:
    │  マクロを展開     │  • 完全な型情報
    │                  │  • 注釈対象の AST
    │  ◄──────────────┘  • 衛生性（ハイジーン）コンテキスト
    ▼
expanded AST
    │
    │  パス 3: 型検査、CBGR、コンテキスト、検証
    ▼
VBC（Verum バイトコード） → インタプリタ / AOT
```

マルチパスアーキテクチャは鶏と卵の問題を解決します。マクロは検査のために型を必要とし、型は先にマクロが展開されることを必要とします。Verum は**何かを展開する前にすべてを登録する**ことでこれを回避し、両方のパスが整合性のあるプログラム像を見られるようにします。詳細は[コンパイルモデル](./compilation-model)を参照してください。

## 表面構文の概要 {#the-surface-forms-at-a-glance}

### 属性 — コンパイル時呼び出し {#attributes-compile-time-invocations}

Verum の `@` プレフィックス付き構文はすべて属性呼び出しであり、登録されたメタ関数へディスパッチされます。

```verum
@derive(Clone, Debug, Serialize)
@verify(formal)
@repr(C)
pub type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — `implement P for T` を合成します。同梱の derive と独自に書く方法については [Derive](./derives) を参照してください。
- `@verify(strategy)` — 注釈対象のアイテムに対する検証戦略を設定します。
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` — メモリレイアウトを制御します。
- `@cfg(feature = "x")` — 条件付きコンパイル。
- `@differentiable` — 自動微分の計装を行います。
- `@specialize(shape = [...])` — 形状特殊化されたバリアントを生成します。
- 40 以上の標準属性が同梱されており、そのすべてがあなた自身でも書ける `meta fn` です。

### `meta fn` — 中心的な仕組み {#meta-fn-the-workhorse}

`meta fn` はコンパイル時関数です。入力はトークンツリーまたは型付き AST ノードであり、出力はプログラムにスプライスバックされるトークンストリームです。

```verum
meta fn square<T: Numeric>() -> TokenStream
    using [TypeInfo]
{
    let name = TypeInfo.simple_name_of<T>();
    quote {
        pub fn ${Ident.from(&f"square_{name.to_lower()}")}(x: ${lift_type(&TypeInfo.name_of<T>())})
            -> ${lift_type(&TypeInfo.name_of<T>())}
        {
            x * x
        }
    }
}
```

`meta fn` は通常の Verum 関数のすべてのルール（宣言されたコンテキスト、型付きパラメータ、ジェネリック境界、篩型）に従います。唯一の違いは、ステージ 1（コンパイル時）で実行されることと、その本体が[メタサンドボックス](./compilation-model#the-meta-sandbox)の対象になることです。

### `quote { ... }` — 構造化された AST 構築 {#quote-structured-ast-construction}

Verum の準クォートです。波括弧内のトークンが出力 AST になり、スプライス演算子がメタ時の値を参照します。

```verum
quote {
    pub fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` は式をメタ時に評価し、その値を quote された構文にスプライスします。名前、リテラル、既存ストリームからトークンを構築するコードについては、[トークンストリームビルダー](./quote-and-hygiene#building-token-streams)を参照してください。
- `$var` は `var` が識別子である場合の `${var}` の省略記法です。
- `$[for x in xs { ... }]` は反復処理を行います。
- `$(stage N){ expr }` は指定されたステージで評価します。
- `$$var` はステージ境界を越えます（応用：[ステージング](./staging)を参照）。
- `lift(value)` は quote 可能な値をスプライスするための構文糖衣です。

完全なリファレンス：[Quote と衛生性](./quote-and-hygiene)。

### トークンストリームと AST ノード {#token-streams-and-ast-nodes}

同じ仕組みの命令型インターフェースです。マクロが入力を構造的に検査する必要がある場合（たとえば関数を受け取り、その戻り値型を知る必要がある場合）、生の `TokenStream` ではなく型付き AST ノード（`FnAst`、`TypeAst`、`ExprAst` など）を受け取ります。完全な API は[トークンストリーム API](./token-api) ページに記載されています。

### リテラルハンドラ {#literal-handlers}

タグ付き（`sql#"..."`、`rx#"..."`）、サフィックス付き（`120_px`、`2_MiB`）、および補間（`sql#"SELECT * FROM t WHERE id = {x}"`）リテラルは、すべて特定のリテラル形式に登録されたメタ関数にすぎません。新しいものを追加でき、標準のものは通常の `core.tagged.*` モジュールとして同梱されています。完全な分類については[リテラルハンドラ](./literal-handlers)を参照してください。

### 4 種類のマクロ {#the-four-macro-kinds}

Verum はマクロのために 4 つの表面構文（derive、属性、関数型、宣言的）を提供しています。これらは構文上の出現位置、受け取る入力、および期待される出力形状が異なります。専用の[マクロの種類](./macro-kinds)ページでそれぞれ詳しく説明していますが、1 段落でまとめると次のようになります。

- **Derive** — 型に対する `@derive(P)`。型の AST を受け取り、`implement` ブロックを出力します。
- **属性（Attribute）** — 任意のアイテムに対する `@name(args)`。アイテムの AST を受け取り、変換・ラップされたアイテムを出力します。
- **関数型（Function-like）** — 式位置の `@name(tokens)`。任意のトークンを受け取り、式またはブロックを出力します。Verum は属性と同じ `@` プレフィックスを使用し、表面構文のどこにも Rust 風の `!` サフィックスはありません（EBNF §2.20.6 を参照）。
- **宣言的（Declarative）** — `macro vec3 { ... }` パターンルール形式。パターンマッチされたトークンを受け取り、パターン置換されたトークンを出力します。展開が最も高速で、表現力は最も限定的です。

## 14 種類のコンパイル時コンテキスト {#the-fourteen-compile-time-contexts}

すべてのメタ関数のケイパビリティは、実行時コンテキストと同じ構文を用いて `using [...]` で宣言されます。この言語には 14 種類のコンパイル時メタコンテキストが同梱されています。

| コンテキスト    | 主な役割                                                 |
|-----------------|----------------------------------------------------------|
| `TypeInfo`      | 型リフレクション — 名前、フィールド、バリアント、サイズ、アラインメント |
| `AstAccess`     | AST の検査と出力、トークン操作                           |
| `CompileDiag`   | エラー、警告、注記、ヘルプ、構造化診断                   |
| `Hygiene`       | `gensym`、呼び出し元/定義元スパン、マーク管理            |
| `BuildAssets`   | プロジェクトスコープのファイル読み取り（`load_text`、`load_bytes`） |
| `MetaRuntime`   | ビルド設定（ターゲット OS/アーキテクチャ、機能フラグ、上限） |
| `MacroState`    | 呼び出し間のキャッシュ、ビルドごとの状態                 |
| `SourceMap`     | スパン操作、来歴追跡                                     |
| `StageInfo`     | 現在のメタステージ、ターゲットステージ、ステージ越境情報 |
| `ProjectInfo`   | マニフェストフィールド、ワークスペースメンバー、有効な機能 |
| `CodeSearch`    | パターンによる定義 / 呼び出し元 / 使用箇所の検索         |
| `Schema`        | 生成されたコードの構造的検証                             |
| `DepGraph`      | アイテム間の依存関係グラフ                               |
| `MetaBench`     | マクロ展開のマイクロベンチマーク                         |

それぞれがメソッドのドキュメント化された型付きプロトコルです。必要な最小限のセットのみを使用してください。宣言したものの使用されていないコンテキストがあると、リンターは警告（`ML605 unused meta context`）を出力します。完全な API サーフェスは **[stdlib → meta](/ja/docs/stdlib/meta)** にあります。

## 1 文でわかる衛生性（ハイジーン） {#hygiene-in-one-sentence}

`quote { ... }` 内で導入された識別子が呼び出し側のスコープの束縛を意図せず参照してしまうことはなく、quote に*スプライス*された識別子は元の束縛位置を保持します。マーク、構文コンテキスト、明示的キャプチャのエスケープハッチを含む完全なルールは、[Quote と衛生性](./quote-and-hygiene)ページにあります。

## 1 段落でわかるステージング {#staging-in-one-paragraph}

通常の `meta fn` はステージ 1 にあり、その本体にはステージ 0（プログラム本体）を対象とする `quote { ... }` ブロックを含めることができます。別のメタ関数を生成するメタ関数が必要な場合 — ライブラリ生成ライブラリ、ステージ化特殊化、またはタクティク生成など — は、ネストされた `quote(2) { ... }` を伴う `meta(2)` を使用してください。クロスステージ参照には `lift(value)` または `$(stage N){ expr }` が必要です。詳細：[ステージング](./staging)。

## 1 段落でわかるメタサンドボックス {#the-meta-sandbox-in-one-paragraph}

すべての `meta fn` は、I/O、時計、乱数、プロセス生成、および可変グローバル変数を拒否するサンドボックス内で実行されます。許可されている唯一の「外部」操作は、`BuildAssets` コンテキストを通じてプロジェクト内のファイルを読み取ることです。サンドボックスによりコンパイルが入力に対する純粋関数であることが保証され、その結果として証明付き cog（proof-carrying cogs）、インクリメンタルコンパイルキャッシュ、再現可能なビルドがすべて機能します。詳細：[コンパイルモデル → サンドボックス](./compilation-model#the-meta-sandbox)。

## 用途別の使い分け {#when-to-reach-for-what}

| 課題                                                 | ツール                                              |
|------------------------------------------------------|-----------------------------------------------------|
| 型に `Clone` / `Debug` を追加する                    | `@derive(...)`                                      |
| ゲッター / セッターを生成する                        | カスタム derive（`@proc_macro_derive(Accessors)`） |
| 関数へのすべての呼び出しをトレースする               | 属性マクロ（`@traced`）                             |
| コンパイル時計算を定数にインライン化する             | `@const(expr)` または短い `meta fn`                 |
| 型付きの SQL / 正規表現 / URI リテラルを導入する     | タグ付きリテラルハンドラ                            |
| 単位付きの数値リテラルを導入する                     | サフィックス付きリテラルハンドラ                    |
| 補間値を自動的にエスケープする（SQL、HTML）          | 補間ハンドラ                                        |
| 構文をパターンマッチしてより単純な構文に変換する     | 宣言的マクロ（`macro name { rule => ... }`）        |
| 型リフレクションを必要とする DSL を構築する          | `TypeInfo` を用いる関数型マクロ                     |
| 外部スキーマファイルからコードを生成する             | `BuildAssets` + `Schema` を用いる属性マクロ         |
| derive 可能なプロトコルをエクスポートするライブラリを配布する | `@meta_macro(derive = "...")` + 公開         |
| 別のメタ関数からメタ関数を生成する                   | `meta(2) fn ... -> quote(2) { ... }`                |

## 完結した小さな例 {#a-complete-small-example}

レコード型に対して `to_url_query()` と `from_url_query()` を合成し、各フィールドを `UrlEncode` プロトコル経由でマッピングする `@derive(UrlLike)` です。

```verum
@proc_macro_derive(UrlLike)
pub meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            &f"@derive(UrlLike) requires at least one field on {name}",
            Span.current()
        );
        return TokenStream.empty();
    }

    let tmp = Hygiene.gensym("parts");

    quote {
        implement UrlLike for ${name} {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for f in fields.iter() {
                    $tmp.push(&f"{${lift(f.name.to_text())}}={percent_encode(&self.${f.name}.to_text())}");
                }]
                $tmp.join(&"&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_url_query(q)?;
                Result.Ok(Self {
                    $[for f in fields.iter() {
                        ${f.name}: map.get(${lift(f.name.to_text())})
                            .ok_or(UrlError.missing(${lift(f.name.to_text())}))
                            .and_then(|v| percent_decode(v))?,
                    }]
                })
            }
        }
    }
}
```

`percent_encode` / `percent_decode` は `core.net.url` にある自由関数であり、`Text` のメソッドではありません — `url_encode` や `url_decode` は存在しません。`percent_decode` は `Result<Text, UrlError>` を返すため、デコード分岐はマップ検索に対する 2 つ目の `?` ではなく `and_then` を経由します。

使用例：

```verum
@derive(UrlLike)
type SearchRequest is { q: Text, page: Int, per_page: Int };

let r = SearchRequest { q: "verum", page: 1, per_page: 20 };
let qs = r.to_url_query();           // "q=verum&page=1&per_page=20"
let back = SearchRequest.from_url_query(&qs)?;
```

衛生性、`TypeInfo`、`CompileDiag`、quote スプライス、フィールド反復、エスケープに配慮した診断など、このページのすべてがこの 30 行のメタ関数 1 つで機能しています。

## 可観測性 {#observability}

- `verum expand-macros [--filter "@name"] [--show-hygiene] [--stages]` — **未実装**。下記の注意を参照してください。

:::warning{title="`verum expand-macros` は存在しません"}
`verum expand-macros --help` は `error: unexpected argument` を返し（サブコマンド未認識）、この名前は `verum --help` のどこにも現れません。この名前であれ `expand` であれ、現在マクロ展開をダンプするコマンドはありません。
:::
- `CompileDiag` の診断は標準のエラーパイプライン（`verum build`、LSP、CI）に組み込まれます。
- 各メタ呼び出しの時間とメモリ使用量は `verum build --timings` で確認でき、要求に応じて `MetaBench` に供給されます。

## 関連資料 {#further-reading}

メタプログラミングセクションの残りのページ：

- **[コンパイルモデル](./compilation-model)** — マルチパスアーキテクチャ、サンドボックス、決定性保証、バジェット。
- **[マクロの種類](./macro-kinds)** — 4 つの表面構文、使い分け、合成ルール。
- **[Quote と衛生性](./quote-and-hygiene)** — `quote { ... }`、スプライス演算子、マークベースの衛生性、キャプチャ属性。
- **[ステージング](./staging)** — マルチステージのクォート、`lift`、クロスステージ参照、`$$` エスケープ。
- **[トークンストリーム API](./token-api)** — `TokenStream`、`Ident`、`Literal`、`FnAst`、`TypeAst`、`CompileDiag`、`Span`。
- **[Derive カタログ](./derives)** — 同梱されている 9 つの derive と生成コードの正確なセマンティクス。
- **[リテラルハンドラ](./literal-handlers)** — タグ付き、サフィックス付き、補間、コンテキスト適応型リテラル。
- **[エラーコード](./error-codes)** — メタサブシステムが出力するすべての `M4xx`、`M5xx`、`ML6xx`、および `E4xxx`。

関連セクション：

- **[属性](/ja/docs/language/attributes)** — ユーザー向けの属性リファレンス。
- **[リファレンス → メタ関数](/ja/docs/reference/meta-functions)** — `@` プレフィックス付きの組み込み関数（`@const`、`@cfg`、`@stringify` など）。
- **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry)** — すべての標準 `@` 属性の対象とセマンティクス。
- **[stdlib → meta](/ja/docs/stdlib/meta)** — すべてのメタコンテキストの API サーフェス。
- **[クックブック → derive を書く](/ja/docs/cookbook/write-a-derive)** — タスク指向のウォークスルー。
- **[証明 DSL](/ja/docs/language/proof-dsl)** — タクティクシステムがメタとどのように合成されるか。
