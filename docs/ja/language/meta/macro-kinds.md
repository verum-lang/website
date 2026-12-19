---
sidebar_position: 3
title: 4 種類のマクロ
description: "derive マクロ、属性マクロ、関数型マクロ、宣言的マクロ — それぞれの使い分け、構文、およびコンパイラによる処理方法。"
locale: "ja"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "88e2273036511d43"
slug: "/ja/docs/language/meta/macro-kinds"
---

# 4 種類のマクロ {#the-four-macro-kinds}

Verum には 4 つのマクロ表面構文が用意されています。これらは構文上どこに現れるか、どのような入力を受け取るか、そしてどのような出力形状を生成することが期待されるかによって異なります。4 つとも究極的には `meta fn` — トークンツリーを操作する純粋なコンパイル時関数 — ですが、表面構文を簡潔に保つため、コンパイラは各形式を区別して扱います。

| 種類               | 構文                              | 入力                        | 典型的な出力                 |
|--------------------|-----------------------------------|-----------------------------|------------------------------|
| **Derive**         | 型に対する `@derive(Protocol)`    | 型宣言の AST                | 1 つ以上の `implement` ブロック |
| **属性（Attribute）** | 任意のアイテムに対する `@name(args)` | アイテム AST + 引数         | 変換後のアイテム             |
| **関数型（Function-like）** | 式・文の位置の `@name(…)`  | 任意のトークンツリー        | 式またはブロック             |
| **宣言的（Declarative）** | `macro_rules` 風のパターン  | パターンマッチされたトークン | パターン置換されたトークン   |

このページの残りの部分では、それぞれについて順に説明します。

## derive マクロ {#derive-macros}

組み込みの derive は型宣言を読み取り、プロトコル実装を生成します。`Clone`、`PartialEq`、`Eq`、`Hash` はレコード型および直和型のバリアントに格納されたフィールドを使用します。プロジェクトコンパイラは空でないレコードに対して順序付けとデフォルト値も生成します。[派生プロトコル実装](./derives)を参照してください。

`meta fn` はコンパイル時関数を定義します。ユーザー定義の derive 登録は利用できません。プロジェクトソース内でサポートされていない `@derive` リクエストがあると `W0507` が発生します。

## 属性マクロ {#attribute-macros}

属性マクロは宣言に付与され、それを変換します。入力は注釈対象アイテムの AST であり、出力はそのアイテムを置き換えます。これは最も柔軟な形式であり、最も悪用されやすい形式でもあります。derive マクロでは制限が強すぎるものの、関数型マクロではアイテムの構造を隠しすぎてしまう場合に属性マクロを使用してください。

### 構文と構造 {#shape}

```verum
@proc_macro_attribute(traced)
pub meta fn traced_fn(f: FnAst) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    // f.name は Ident、f.params は List<Param>、f.body は BlockAst などです。
    let span_var = Hygiene.gensym("_tracer_span");
    quote {
        fn ${f.name}(${f.params}) -> ${f.return_type} using ${f.contexts} {
            let ${span_var} = Tracer.start_span(${lift(f.name.to_text())});
            let _result = ${f.body};
            Tracer.end_span(${span_var});
            _result
        }
    }
}
```

### 使用例 {#usage}

```verum
@traced
fn compute(x: Int) -> Int using [Tracer] {
    x * x + 1
}
```

### 合成 {#composition}

属性は上から下の順に合成されます。次のように記述した場合、

```verum
@traced
@verify(formal)
@traced
pure fn add(x: Int, y: Int) -> Int { x + y }
```

展開器は `@derive`、次に `@verify(formal)`、次に `@traced` を実行します。マクロ作成者は `AstAccess.attribute_chain()` を通じて現在の呼び出し順序を問い合わせ、前処理と後処理のどちらを行うかを決定できます。

### 変更型とラップ型 {#mutating-vs-wrapping}

属性マクロには慣例的に 2 つのスタイルがあります。

- **ラップ型（Wrapping）**（上記の `@traced`）：元の関数を受け取り、それを呼び出す新しい関数を出力します。
- **変更型（Mutating）**（`@derive` 風）：構造を調べ、追加のアイテムを合成し、元のアイテムはそのまま残します。

どちらも表現可能です。慣例として、属性が振る舞いを追加する場合はラップ型を、プロトコル実装を追加する場合は変更型を優先します。

## 関数型マクロ {#function-like-macros}

関数型マクロは式または文の位置に現れ、任意のトークンツリーを消費します。DSL、インラインコードジェネレータ、またはコンパイラに組み込まれていないパターンのための簡潔な構文が必要な場合に使用します。

### 構文と構造 {#shape-1}

```verum
@proc_macro(sql_query)
pub meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // `TokenStream` には `as_text_literal` はありません。メンバーは
    // `TokenTree` であり、文字列リテラルには要素を辿ってアクセスします —
    // `first()` -> `as_token()` -> `Literal.String`。
    // 具体的な辿り方は [token-api](/docs/language/meta/token-api) を参照してください。
    let query_text = text_literal_of(&tokens)?;
    let parsed = match sql.parse(&query_text) {
        Result.Ok(p) => p,
        Result.Err(e) => {
            CompileDiag.emit_error(&f"sql: {e.message}", e.span);
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)}, ${lift(parsed.param_names())})
    }
}
```

### 使用例 {#usage-1}

```verum
let rows = @sql_query("SELECT * FROM users WHERE id = :id");
```

角括弧（配列風）や波括弧（ブロック風）を好む DSL のために、`@name[…]` および `@name{…}` 形式も存在します。

```verum
let m = @matrix[
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
];

```

ここでの `@matrix` は同梱されているマクロではなく、そのような DSL の一例を表しています。その名前のマクロは登録されていないため、実際に記述すると `warning<E0410>: unknown meta-function` が発生し、式の型は `Unit` になります。このブロックが示しているのは角括弧の構文です。

波括弧で区切られた呼び出しは、生のトークンツリーではなく式（EXPRESSION）として構文解析されるため、HTML のように内容が Verum ではない DSL は現在そのまま通りません。`quote { <div> }` は `quote` がトークンツリーを取るため通りますが、`@html_block{ <div> }` は「standalone comparison operator is not a valid expression」というエラーになります。DSL マクロが取るべき意図された形状は次のとおりです。

```text
let dsl = @html_block{
    <div class="card">
      <h2>{title}</h2>
    </div>
};
```

3 つの形式のセマンティクスはすべて同一です。パーサーがどの閉じ区切り文字を期待するかだけが異なります。

### 式位置とアイテム位置 {#expression-vs-item-position}

関数型マクロは次の位置に現れることができます。

- **式（expression）**位置：出力は式として構文解析できる必要があります。
- **文（statement）**位置：出力は文またはブロックとして構文解析できる必要があります。
- **アイテム（item）**位置：出力は 1 つ以上の宣言を含むことができます。

コンパイラは構文上のコンテキストから期待される形状を選択し、展開結果が一致しない場合は診断を報告します。

## 宣言的マクロ（パターンベース） {#declarative-macros-pattern-based}

宣言的マクロは純粋な構文主導の書き換えであり、メタ関数本体は不要です。Rust の `macro_rules!` や Scheme の `syntax-rules` に対する Verum の回答です。

### 構文と構造 {#shape-2}

```text
@declarative
pub macro vec3 {
    ( $x:expr , $y:expr , $z:expr ) => quote {
        Vec3 { x: $x, y: $y, z: $z }
    };

    ( $v:expr ; $n:expr ) => quote {
        {
            let value = $v;
            Vec3 { x: value, y: value, z: value }
        }
    };
}
```

### 使用例 {#usage-2}

```verum
let a = @vec3!(1.0, 2.0, 3.0);   // 最初のルールに一致
let b = @vec3!(0.0; 3);          // 2 番目のルールに一致
```

### トークンツリーフラグメント {#token-tree-fragments}

パターン内では、`$name:kind` が指定された種類のトークンツリーをキャプチャします。サポートされている種類は次のとおりです。

| 種類          | 一致対象                                         |
|---------------|--------------------------------------------------|
| `expr`        | 完全な式                                         |
| `stmt`        | 文                                               |
| `ty`          | 型式                                             |
| `pat`         | パターン                                         |
| `ident`       | 識別子                                           |
| `literal`     | リテラルトークン                                 |
| `path`        | ドット区切りまたは `::` 区切りのパス             |
| `block`       | `{ ... }` ブロック                               |
| `meta`        | メタトークン（属性合成で使用）                   |
| `tt`          | 単一のトークンツリー（任意の形状）               |

### 繰り返し {#repetition}

フラグメントは `$( … )sep` で繰り返すことができます。ここで `sep` は任意の区切りトークンです。

```text
@declarative
pub macro println {
    ( $fmt:literal $( , $arg:expr )* ) => quote {
        IO.println(&f"${fmt}"$(, ${arg})*)
    };
}

@println("x = {}, y = {}", x, y);
```

### どの形式を選ぶべきか {#when-to-reach-for-each-form}

必要最小限の表現力を持つ形式を選んでください。

1. 型の形状からプロトコルを導出する場合 → **derive マクロ**。
2. 単一のアイテム（関数、型、impl）を変換する場合 → **属性マクロ**。
3. 入力が意味解析を伴わない純粋な構文パターンマッチングである場合 → **宣言的マクロ**。
4. 型リフレクションやビルド資産アクセスを交えながら、トークンツリーに対する任意の計算が必要な場合 → **関数型マクロ**。

必要以上に強力な形式を使うと、マクロは読みにくく、保守しづらくなり、コンパイルも遅くなります。宣言的マクロはメタインタプリタを起動する必要がないため、関数型マクロよりも厳密に高速に展開されます。

## マクロ内部でのエラー処理 {#error-handling-inside-macros}

どの形式も `CompileDiag` を通じてコンパイルエラーを出力できます。

```verum
CompileDiag.emit_error("can only derive for records", span);
CompileDiag.emit_warning("this macro is deprecated — prefer @NewApi",
                         Span.call_site());
CompileDiag.emit_note("see docs at /docs/language/meta/...",
                      Span.call_site());
return TokenStream.empty();   // スプライスするものはなく、エラーはすでに出力されています
```

出力された診断は通常の Verum エラーパイプラインに組み込まれます。`verum build` の出力に現れ、LSP はそれらをインライン表示し、完全に構造化されている（重大度、クラス、プライマリおよびセカンダリのスパン、注記、ヘルプ）ため、テストスイートでプログラム的に一致判定を行えます。[診断](./error-codes)を参照してください。

## コンテキストシステムとの統合 {#integration-with-the-context-system}

すべてのマクロは `using [...]` でケイパビリティを宣言します。マクロが要求*できる*コンテキストの集合は、[stdlib → meta](/ja/docs/stdlib/meta) に記載されている 14 個のコンパイル時メタコンテキストです。最も一般的な組み合わせは次のとおりです。

| 用途                                    | 使用するコンテキスト                              |
|-----------------------------------------|---------------------------------------------------|
| 単純な derive                           | `[TypeInfo, AstAccess]`                           |
| 診断を出力する derive                   | `[TypeInfo, AstAccess, CompileDiag]`              |
| 新規識別子を必要とする derive           | `[TypeInfo, AstAccess, Hygiene]`                  |
| プロジェクト状態を読み取る属性          | `[AstAccess, ProjectInfo, CompileDiag]`           |
| リテラルハンドラ                        | `[AstAccess, CompileDiag]`                        |
| スキーマ駆動のコードジェネレータ        | `[BuildAssets, TypeInfo, Schema, CompileDiag]`    |
| ビルド時機能フラグ                      | `[ProjectInfo, CompileDiag]`                      |

一度も使用しないコンテキストを要求したマクロはリンター警告を出力します。宣言していないコンテキストを使用したマクロは `MacroError` となり、コンパイラは展開を拒否します。

## 関連項目 {#see-also}

- **[コンパイルモデル](./compilation-model)** — マルチパスパイプラインでマクロがどのようにスケジュールされるか。
- **[Quote と衛生性](./quote-and-hygiene)** — `quote { ... }` テンプレート言語。
- **[トークンストリーム API](./token-api)** — マクロ本体が操作する `TokenStream`、`FnAst`、および関連型。
- **[Derive](./derives)** — 同梱されている derive カタログと生成コードの正確なセマンティクス。
- **[診断](./error-codes)** — 診断のカテゴリと構造。
