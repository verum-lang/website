---
sidebar_position: 25
title: タグ付きリテラル
description: "ドメイン型付きリテラル — sql#、json#、rx#、url#、d#、sh# など。"
locale: "ja"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/ja/docs/language/tagged-literals"
---

# タグ付きリテラル {#tagged-literals}

Verum のタグ付きリテラルは、文字列リテラルにドメインタグを付与することで、コンパイラが単なる `Text` ではなくドメイン固有の型（`SqlQuery`、`Regex`、`Uri`、`Json`、`ShellCommand` など）を割り当てられるようにする仕組みです。文法上は任意の識別子をタグとして使用でき、約 40 種類の組み込みタグが標準でコンパイラに認識されます。

記法は常に共通です。

```verum
tag#"content"          // 単一行 — エスケープが処理される
tag#"""content"""      // 生文字列、複数行 — エスケープなし
```

:::warning{title="パイプラインごとの検証およびローワリング範囲の現状"}
タグ付きリテラルの扱いは、デフォルトの CLI パイプラインと独立したマクロ展開パイプラインとで異なります。

- **デフォルトの CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）**:
  - **パース時の構造チェック（`verum_fast_parser`）** は、`json#`（先頭の有効な JSON トークンと `{}` / `[]` / 引用符の対応）および `sh#`（引用符の対応と `${...}` 外の末尾バックスラッシュ不在）に対してのみ実行されます。その他のすべてのタグ（`url#`、`ip#`、`d#`、`ver#`、`rx#`、`sql#` など）は、内容の検証なしで受理されます。
  - **型チェック（`verum_types`）** は、認識された各タグにその公称型（`Uri`、`IpAddr`、`DateTime`、`Version`、`Regex`、`SqlQuery`、`ShellCommand` など）を割り当てるため、型の不一致は拒否されます。

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    `json#` と `sh#` 以外のタグにおける不正な形式の本体は、`verum check` では拒否されません。

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **コード生成（`verum_vbc`）**: **`sh#"..."`** は、`core.shell.escape.Escaper.posix` による `${expr}` の自動 POSIX エスケープおよび明示的な `$unsafe{expr}` スプライスを伴って `core.shell.command.ShellCommand.new(...)` へ直接ローワリングされ、Tier 0 と Tier 1 AOT の双方で動作します。その他のタグ付きリテラルは、現在のところ実行時にはプレーンな文字列定数にローワリングされます。
- **`MacroExpansionPhase` + `LiteralRegistry`（`verum_compiler::api::compile_with_config`）**:
  組み込みタグ（`d#`、`dur#`、`rx#`、`interval#`、`mat#`、`url#`/`uri#`、`email#`、`uuid#`/`guid#`、`json#`、`xml#`、`yaml#`/`yml#`、`sql#` ＋方言タグ、および `sh#`）向けの完全なコンパイル時内容パーサは `LiteralRegistry`（`crates/verum_compiler/src/literal_registry.rs`）に実装されており、`MacroExpansionPhase` が `LiteralKind::Tagged` ノードを処理する際に実行されます。`LiteralRegistry` API とパスアーキテクチャについては、**[リテラルハンドラ](/ja/docs/language/meta/literal-handlers)** を参照してください。

`sh#"..."` 以外において、実行時の検証やドメインメソッドが必要な場合は、各標準ライブラリ型自身のコンストラクタ（たとえば `Regex.new`、`Url.parse`、`Uuid.parse` など）を通じて実行時ドメインオブジェクトを構築してください。
:::

## なぜタグ付きリテラルなのか {#why-tagged-literals}

単なる `Text` では、それが保持するバイト列のドメインについてコンパイラに何の情報も伝わりません。タグ付きリテラルは、**ドメインタグ**、**公称結果型**、および（`LiteralRegistry` を通じた）**コンパイル時パーサ**をリテラルに結び付けます。

| 記述例                                 | 公称型（`verum_types`） | `LiteralRegistry` パーサ       |
|----------------------------------------|------------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                 | JSON パーサ（＋パース時構造チェック） |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`             | SQL 方言パーサ                 |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                | 正規表現バリデータ             |
| `url#"https://example.com/path"`       | `Uri`                  | URI パーサ（RFC 3986）         |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`             | ISO-8601 パーサ                |
| `ip#"2001:db8::1"`                     | `IpAddr`               | *（型のみ。組み込みパーサなし）* |
| `ver#"1.2.3-rc.4"`                     | `Version`              | *（型のみ。組み込みパーサなし）* |

異なる公称型を割り当てることで、型チェック中にドメインリテラルと型付けされていない `Text` とを分離でき、一方で `LiteralRegistry` が `MacroExpansionPhase` で使用されるコンパイル時パーサを提供します。

## 完全なタグレジストリ {#the-full-tag-registry}

パーサはすべての `tag#"..."` / `tag#"""..."""` ソースリテラル（`LiteralKind::Contract` を使用する `contract#` を除く）を `LiteralKind::Composite` へローワリングし、`verum_types` は以下に示す公称型を割り当てます（`crates/verum_types/src/infer/env.rs`）。認識されないタグは、カスタムの `@tagged_literal` 宣言で処理されない限り `Text` にフォールバックします。

### データ交換 {#data-interchange}

```verum
json#"..."     → Json            // パース時の基本構造チェックあり
json5#"..."    → Text            // Composite 型付け表に一致せず Text にフォールバック
yaml#"..."     → Yaml            // 別名: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` はパース時に基本的な JSON 構造（先頭の有効な JSON トークンと波括弧・角括弧・引用符の対応）をチェックし、`LiteralRegistry` 内で完全な JSON をパースします。

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#` はレキサのタグ文法には認識されますが、パーサの `Composite` 型付けテーブルが独立した公称型を割り当てていないため、`Text` にフォールバックします。公称型付けとパース時の構造チェックが必要な場合は `json#` を使用してください。

### クエリ言語 {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // 別名: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` は現在、`sql#` リテラルにパラメータ化されていない公称型 `SqlQuery` を割り当てます。`LiteralRegistry` では、SQL パーサ（`sql#`、`sql.postgres#`、`pg#`、`psql#`、`sql.sqlite#`、`sqlite#`、`sql.mysql#`、`mysql#`）が方言構文を検証し、`${expr}` パラメータスロット数をカウントして、64 ビットの文フィンガープリントを計算します。

### パターンマッチング {#pattern-matching}

```verum
rx#"..."       → Regex           // 別名: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // 別名: jsonpath#
```

`LiteralRegistry` には `rx#` と `regex#` 向けのコンパイル時正規表現バリデータが含まれています（`MacroExpansionPhase` で実行されます）。デフォルトの CLI パイプラインでは、`rx#"..."` はパターンを検証したり実行時 `Regex` 値へコンパイルしたりすることなく `Regex` 型を割り当てます — `Regex.new(...)` を使って実行可能なパターンを構築する方法については、[クックブック → 正規表現](/ja/docs/cookbook/regex) および [`text/regex`](/ja/docs/stdlib/text) を参照してください。

:::danger{title="公称タグ型と core/ 内の具象宣言の対応状況"}

`verum_types` が割り当てるいくつかのタグ型は、`core/` に対応する具象の `type` 宣言を持たない記号的な公称名です。

- **`core/` で宣言されているもの**: `Regex`、`GlobPattern`、`JsonPath`、`JsonValue`、`TomlValue`、`PathBuf`、`Url`、`IpAddr`、`Uuid`、`Time`、`Duration`、`Interval`、`Matrix`、`Vector`、`Tensor`、`SemVer`、および `ShellCommand`（なお `core.net.http.Version` はセマンティックバージョンの型ではなく HTTP プロトコルバージョンの列挙型です）。
- **公称名のみ（`core/` に具象型宣言がないもの）**: `CsvData`、`CypherQuery`、`DateTime`、`Email`、`GraphQLQuery`、`HtmlTemplate`、`MimeType`、`SparqlQuery`、`SqlQuery`、`Timezone`、`Uri`、`Urn`、`XPathExpr`、`Xml`、`Yaml`、`CssStyles`、`CidrRange`、`MacAddr`、`Hostname`、`Base64`、`HexBytes`、`PercentEncoded`、`LuaScript`、`Assembly`、`GeoCoord`、`ChemicalFormula`、および `MusicNotation`。

さらに、型チェッカは 2 つの別個のタグテーブルを保持しています。`LiteralKind::Composite` としてパースされるソースリテラル（`crates/verum_types/src/infer/env.rs`）は `Uri`、`Json`、`Yaml`、`Xml`、`HtmlTemplate`、`CssStyles`、`Hostname`、`ChemicalFormula`、`MusicNotation`、および `GeoCoord` を使用するのに対し、`LiteralKind::Tagged` 向けの `infer_tagged_literal_type`（`crates/verum_types/src/infer/modules.rs`）は同じタグをそれぞれ `Url`、`JsonValue`、`YamlValue`、`XmlDocument`、`HtmlDocument`、`CssStylesheet`、`Host`、`Chemical`、`Musical`、および `GeoPoint` にマッピングします（また `json5#` を `JsonValue` に、`ratio#` を `Ratio` にマッピングします）。ソース上の `url#"..."` は `Composite` パスを通るため、`core.net.url.Url` ではなく `Uri` として型付けされます。

現在のところ実行時にはプレーンな文字列定数へとローワリングされる他のタグとは異なり、**`sh#"..."` は `core.shell.command.ShellCommand`**（`ShellCommand.new(...)`）へ直接ローワリングされ、Tier 0 と Tier 1 AOT の双方で `Escaper.posix` による `${expr}` の自動 POSIX エスケープと明示的な非エスケープスプライス `$unsafe{expr}` を備えています（[スクリプトモード → `sh#` リテラル](/ja/docs/getting-started/script-mode#top-level-statements) を参照）。実行コードで他のドメインの値を扱う場合は、各標準ライブラリ型自身のコンストラクタ（`Regex.new`、`Url.parse`、`Uuid.parse` など）を通じて構築してください。
:::

### 識別子 {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986（infer_tagged_literal_type では `Url`）
uri#"..."      → Uri             // 汎用 URI（infer_tagged_literal_type では `Url`）
email#"..."    → Email           // 別名: mail#
path#"..."     → PathBuf         // ファイルシステムパス
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // 別名: guid#
urn#"..."      → Urn
```

### 時間・日時 {#temporal}

```verum
d#"2026-04-17"                → DateTime   // 別名: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // 別名: duration#
tz#"Europe/Warsaw"            → Timezone   // 別名: timezone#
```

`d#`、`date#`、`datetime#`、および `dt#` リテラルはすべて公称型 `DateTime` を割り当てます。`Time` には `time#`、`Duration` には `dur#`/`duration#`、`Timezone` には `tz#`/`timezone#` を使用してください。

### ネットワーキング {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 または v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // infer_tagged_literal_type では `Host`
```

### バージョニング・エンコーディング {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // 別名: semver#, version#
b64#"SGVsbG8="                → Base64     // 別名: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // 別名: percent#
```

### 構造化データ {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // 別名: matrix#
vec#"1, 2, 3"                 → Vector     // 別名: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // infer_tagged_literal_type では `Ratio`
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### コード・スクリプト {#code-script}

```verum
sh#"..."                      → ShellCommand  // 別名: shell#, bash#; POSIX エスケープ済み `${expr}` + `$unsafe{expr}`
css#"..."                     → CssStyles     // 別名: style#（infer_tagged_literal_type では `CssStylesheet`）
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // 形式仕様リテラル（`LiteralKind::Contract`）
```

### 科学技術 {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // 別名: chemical#, formula#
music#"C major"               → MusicNotation    // 別名: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // infer_tagged_literal_type では `GeoPoint`
```

## タグ付きリテラル内の式展開：`${expr}` {#interpolation-expr-inside-tagged-literals}

タグ付きリテラルは `${expr}` による式展開（interpolation）をサポートしています — 単独の `$` は文字どおりの `$` として扱われます。

`sh#"..."` では、VBC コード生成器が Tier 0 と Tier 1 AOT の双方で `${expr}` スプライスを直接ローワリングし、展開された各値を `core.shell.escape.Escaper.posix` でエスケープします（一方 `$unsafe{expr}` はエスケープせずにテキストを明示的にスプライスします）。

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

`sql#` と `json#` では、`${expr}` がドメインパーサ向けのパラメータまたは値スプライス位置を示します。

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

なお、`sql#` のパラメータスロット抽出は `LiteralRegistry`（`MacroExpansionPhase`）で実行され、デフォルトの CLI パイプラインで完全な `${expr}` の実行時ローワリングを行うのは現在のところ `sh#` のみです。

## 単一引用符と三重引用符 {#single-vs-triple-quotes}

| 形式                 | エスケープ | 複数行 | 閉じ引用符ルール |
|----------------------|------------|--------|------------------|
| `tag#"..."`          | あり       | 不可   | `"` でリテラルを閉じる。内部の引用符は `\"` でエスケープ |
| `tag#"""..."""`      | なし       | 可     | 埋め込まれた `"` および `""` はそのまま文字になる。`N >= 3` 個の連続した `"` は末尾に `N - 3` 個のリテラル引用符を残して閉じる |

三重引用符の内容は**生文字列（raw）**であり、`\n` も `\t` も処理されません。本文内の単独の `"` や二重の `""` はエスケープする必要がありません。3 つ以上連続する `"` でリテラルが閉じられ、内容の末尾に `N - 3` 個の引用符が残ります。

```verum
let quoted = rx#""""bar"""";    // パターンは "bar"（閉じ引用符 4 個 -> リテラル " が 1 個 + """）
```

式展開（`${expr}`）は単一引用符と三重引用符のどちらの形式でも機能します。

## カスタムタグ {#custom-tags}

ユーザー定義のタグ付きリテラルハンドラは、1 パラメータを取り明示的な戻り値型を持つ `meta fn` に `@tagged_literal("tag")` を付与して宣言します。

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // コンパイル時に KDL をパースし、KdlDoc を構築するトークンを出力する
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

パス 1（`MetaRegistryPhase`）で強制されるルールは以下のとおりです。

1. ハンドラは `meta fn` 上に `@tagged_literal("tag")` を**必ず**付与する必要があります。
2. パラメータはちょうど 1 つ（リテラル内容）を取り、明示的な戻り値型を宣言する**必要**があります。
3. 検証エラーは `CompileDiag.emit_error(...)`（または式位置の `@error(...)`）を通じて報告します。

登録およびディスパッチの状況（`ParsedLiteral::Custom` 対 組み込み `LiteralRegistry` パーサ）の詳細は、**[リテラルハンドラ](/ja/docs/language/meta/literal-handlers)** を参照してください。

## 型システムにおけるタグ付きリテラル {#tagged-literals-in-the-type-system}

タグ付きリテラルの公称型は、篩や `const` 宣言と自然に合成できます。

```verum
// 篩付きの値:
let even: Int { self % 2 == 0 } = 42;

// 公称型を伴うタグ付きリテラル:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## `@verify` との連携 {#interaction-with-verify}

正規表現に対してマッチングを行うコードを検証する場合は、`Regex.new(...)` でコンパイル済み `Regex` を構築し、`.is_match(text)` を呼び出してください（`Text.matches` は正規表現述語ではなく部分文字列イテレータです）。

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

## 文法 {#grammar}

[文法リファレンス](/ja/docs/reference/grammar-ebnf)からの抜粋です。

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## 関連項目 {#see-also}

- **[構文](/ja/docs/language/syntax#tagged-literals)** — 字句レベルの構文表面。
- **[リテラルハンドラ](/ja/docs/language/meta/literal-handlers)** — `LiteralRegistry`、`@tagged_literal`、および `@interpolation_handler`。
- **[メタプログラミング](/ja/docs/language/meta/overview)** — コンパイル時プログラミングとマルチパス登録。
- **[`text/regex`](/ja/docs/stdlib/text)** — `Regex` API。
- **[セキュリティ](/ja/docs/guides/security)** — 安全な式展開とインジェクション防御。
