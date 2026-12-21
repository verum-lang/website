---
sidebar_position: 25
title: タグ付きリテラル
description: "コンパイル時検証付きリテラル — sql#、json#、rx#、url#、d# など。"
locale: "ja"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/ja/docs/language/tagged-literals"
---

# タグ付きリテラル {#tagged-literals}

Verum のタグ付きリテラルは、バイト列と、強く型付けされたコンパイル時検証済みの値とをつなぐ架け橋です。文法上は任意の識別子をタグとして使用でき、約 40 種類のタグがコンパイラに標準で組み込まれており、`Text` ではなく実際の型（`SqlQuery`、`Regex`、`Uri` など）を生成します。

記法は常に共通です。

```verum
tag#"content"          // 単一行 — エスケープが処理される
tag#"""content"""      // 生文字列、複数行 — エスケープなし
```

コンパイラは構文解析時に各タグ付きリテラルへ固有の**型**を割り当てます。この仕組みの前半部分は機能しており、`Int` が期待される箇所に `Uri` が渡された場合を検出するうえで重要な役割を果たします。

:::warning{title="内容は検証されません"}
明らかに不正な内容であっても、**あらゆる**タグで受け入れられます。この主張を裏付けるプローブ全体は 3 つのファイルで構成されており、そのまま再実行して確認できます。

```verum
// bad.vr — 以下のリテラルはすべて各タグに対して意味を成さない
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr` は診断メッセージを一切出さずに終了コード **0** で終了します。すべてのリテラルを正しい形式のものに置き換えても同様に 0 で終了しますが、それだけでは何も証明になりません（ファイルを無視するチェッカでも両方 0 を返すためです）。そこで、このプローブには**必ず失敗するべき** 3 つ目のファイルが含まれています。

```verum
// mustfail.vr — 対照実験
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

この対照実験は 2 つの点を示しています。1 つ目はチェッカがこのファイルを実際に読み取っていること、2 つ目はタグがリテラルに `Text` ではなく `Uri` という型を**確実に付与している**ことです。型は割り当てられますが、内容だけが検査されずに通過します。したがって、不正な形式のリテラルは現在コンパイルエラーにならないため、値を利用する側で失敗に対処する設計にしてください。
:::

## なぜタグ付きリテラルなのか {#why-tagged-literals}

単なる `Text` では、それが保持するバイト列の形状についてコンパイラに何の情報も伝わりません。タグ付きリテラルは、**文法**と**結果の型**をリテラルに結び付けます。

| 記述例                                 | 得られる型         | 検証器                         |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | JSON5 緩和パーサ               |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | SQL 文法                       |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | 正規表現コンパイラ             |
| `url#"https://example.com/path"`       | `Uri`              | URL パーサ（RFC 3986）         |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | ISO-8601 パーサ                |
| `ip#"2001:db8::1"`                     | `IpAddr`           | IPv4/IPv6 パーサ               |
| `ver#"1.2.3-rc.4"`                     | `Version`          | セマンティックバージョニングパーサ |

重要な性質として、不正な形式の値は Verum プログラム内に**存在し得ない**という点があります。検証器はコードが生成される前に実行されます。

## 完全なタグレジストリ {#the-full-tag-registry}

文法ではタグをカテゴリ別に分類しています。以下のすべてのカテゴリがコンパイラに受理され、カスタムタグはユーザー定義マクロへとフォールバックします。

### データ交換 {#data-interchange}

各リテラルを `Int` が要求される箇所に渡し、コンパイラが報告する型名を確認した結果の型は以下のとおりです。

```verum
json#"..."     → Json
json5#"..."    → Text            // 独立した型ではない — 下記参照
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` は例外で、単なる `Text` を生成します。つまり表記上の別名に過ぎず、他のタグが持つ型規律を一切備えていません。型チェッカの支援が必要な場合は `json#` を記述してください。

`json#` は JSON5 に近い**緩和された**文法を実装しています。

```verum
let cfg = json#"""
    {
        name: "verum",       // 引用符なしのキー
        features: [
            "refinement",
            "dependent",     // 末尾カンマも可
        ],
        /* ブロックコメントも可 */
        quoted_ok: 'single quotes too',
    }
""";
```

上記の緩和文法の例はこのタグが*想定する用途*を示したものですが、ページ冒頭の警告にあるとおり、現在はこの文法に対する内容検査は実際には行われないため、JSON でない中身であってもコンパイルが通ります。

### クエリ言語 {#query-languages}

```verum
sql#"..."      → SqlQuery        // 一般的な拡張を含む SQL-92
gql#"..."      → GraphQLDoc      // 別名: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

SQL リテラルは*構造化クエリ型付け（structured query typing）*に参加し、コンパイラはクエリ内のバインド変数からパラメータ型と結果行の形状を推論します。

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### パターンマッチング {#pattern-matching}

```verum
rx#"..."       → Regex           // 別名: re#, regex#
glob#"..."     → GlobPattern     // シェル形式のグロブ
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

正規表現リテラルはコンパイル時に検証されますが、正規表現オブジェクトへとコンパイルされる**わけではありません**。現在の `rx#"..."` の実際の挙動を実測した [cookbook/regex](/ja/docs/cookbook/regex) の危険警告ボックスを参照してください。公開 API は [`text/regex`](/ja/docs/stdlib/text) です。

:::danger{title="このページにある 18 形式のうち 10 個は存在しない型を指しています"}

コメントを除外したうえで（コメント内の名前を宣言と誤認しないようにして）、`core/` 内で宣言されているすべての型を調査した結果は以下のとおりです。

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # 何も一致しない
```

存在しない型: `csv` → `CsvData`、`cypher` → `CypherQuery`、**`d`/`date` → `DateTime`**、`email` → `Email`、`gql` → `GraphQLQuery`、`mime` → `MimeType`、`sparql` → `SparqlQuery`、`sql` → `SqlQuery`、`urn` → `Urn`、`xpath` → `XPathExpr`。

存在し型として利用可能なもの: `Regex`、`GlobPattern`、`JsonPath`、`JsonValue`、`PathBuf`、`Url`、`Uuid`、`Duration`、および `ShellCommand`。実行時に単なる文字列を保持してメソッド呼び出しが `Text` へディスパッチされる他のタグとは異なり、**`sh#"..."` は `core.shell.command.ShellCommand`**（`ShellCommand.new(...)`）へ直接ローワリングされ、Tier 0 と Tier 1 AOT の両方で `Escaper.posix` による `${expr}` の自動 POSIX エスケープと明示的な非エスケープ展開 `$unsafe{expr}` を備えています（[スクリプトモード → `sh#` リテラル](/ja/docs/getting-started/script-mode#top-level-statements) を参照）。その他のタグにおける現在のプレーン文字列としての挙動は、正規表現のページに記載されています。

さらに、`url#` についてはコンパイラの 2 つの箇所で食い違いがあります。一方のテーブルでは `Url`、もう一方では `Uri` とされており、`Uri` はどこにも宣言されていません。そのため、存在しない型に対する `"for type Uri"` のメソッド欠落エラーがチェッカから報告されます。

`sh#"..."` を除き、以下のタグ一覧は意図された設計サーフェスとして参照し、実行するコードでは各型自身のコンストラクタ経由で型付き値を構築してください。
:::

### 識別子 {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // 汎用 URI（URL の上位集合）
email#"..."    → EmailAddress    // RFC 5321 ローカル部 + ドメイン部
path#"..."     → Path            // プラットフォーム対応ファイルシステムパス
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### 時間・日時 {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

別名: `date#`、`time#`、`datetime#`。コンパイラは内容を検査して `d#"..."` の種別を自動判別するため、明示的な種別指定は不要です。

### ネットワーキング {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 または v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### バージョニング・エンコーディング {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // 別名: semver#
b64#"SGVsbG8="                → Bytes         // Base64 検証済み
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // パーセントエンコード済み → Text
```

### 構造化データ {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // 行優先行列
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### コード・スクリプト {#code-script}

```verum
sh#"..."                      → ShellCommand  // POSIX エスケープ `${expr}` + `$unsafe{expr}` 展開
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // 形式仕様
```

### 科学技術 {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## タグ付きリテラル内の式展開：`${expr}` {#interpolation-expr-inside-tagged-literals}

タグ付きリテラルは、**キャプチャ安全な（capture-safe）**置換を伴う式展開（interpolation）をサポートしています。エスケープ構文は常に `${expr}` であり、単独の `$` は文字どおりの `$` として扱われます。

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

生成される SQL は**パラメータ化**されており、文字列連結は行われません。`${table}` は SQL 検証器によって識別子位置として解釈され、`${id}` はパラメータとして推論されます。これがタグ付きリテラルによってインジェクションを無力化する仕組みです。どこに展開を許して安全とするかを決めるのはプログラマではなく検証器です。

JSON の例は以下のとおりです。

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

JSON 検証器は JSON 値が期待される位置にのみ `${...}` の展開を許可するため、キーの位置に生バイト列を展開するとエラーになります。

```verum
// エラー: JSON のキー位置に ${user.field_name} を配置している
let bad = json#"{\"${user.field_name}\": 1}";
```

## 単一引用符と三重引用符 {#single-vs-triple-quotes}

| 形式                 | エスケープ | 複数行 | `"""` の二重化ルール |
|----------------------|------------|--------|----------------------|
| `tag#"..."`          | あり       | 不可   | 該当なし             |
| `tag#"""..."""`      | なし       | 可     | `""""..."""" `       |

三重引用符の内容は**生文字列（raw）**であり、`\n` も `\t` も処理されません。唯一のエスケープは四重引用符ルールで、内容中の `"""` は `""""` と記述します。

```verum
let literal = rx#""""bar"""";   // 文字列 bar""" にマッチする正規表現
```

式展開（`${expr}`）は単一引用符と三重引用符のどちらの形式でも機能します。

## カスタムタグ {#custom-tags}

タグレジストリはコンパイラ組み込みの検証器については閉じていますが、ユーザーコードに対しては開かれています。未知のタグと同じ名前のユーザー定義マクロ（`meta fn foo`）を定義すると、構文解析時にそのリテラルをインターセプトします。

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // コンパイル時に KDL を構文解析し、KdlDoc を出力する
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

カスタムタグの規則は以下のとおりです。

1. マクロは**必ず** `meta fn` として宣言し、`TokenStream` を返す必要があります。
2. マクロ名がそのままタグになります。
3. 本体はリテラルの内容を `tt`（トークンツリー — 生の UTF-8 バイト列をラップしたもの）として受け取ります。
4. 検証エラーは `@error(...)` で報告し、コンパイルはそのマクロの診断メッセージを出力して中断されます。

## 型システムにおけるタグ付きリテラル {#tagged-literals-in-the-type-system}

タグ付きリテラルの結果型は型システム全体と連携します。

```verum
// 篩型付きのリテラル:
let even: Int { self % 2 == 0 } = 42;

// 長さが制約された正規表現（コンパイル時）:
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// const コンテキストでのタグ付きリテラル:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

結果に対する篩は、検証の後に検査されます。

## `@verify` との連携 {#interaction-with-verify}

タグ付きリテラルは、SMT で検証されるコードにおいて特に有用です。

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

正規表現は検証時に一度だけコンパイルされます。SMT エンジンは任意の文字列全体ではなく、そのパターン集合について推論を行います。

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

- **[構文](/ja/docs/language/syntax#tagged-literals)** — 字句レベルのタグ一覧。
- **[メタプログラミング](/ja/docs/language/meta/overview)** — カスタムタグの定義方法。
- **[`text/regex`](/ja/docs/stdlib/text)** — `Regex` API。
- **[セキュリティ](/ja/docs/guides/security)** — インジェクション対策としてのタグ付きリテラル。
