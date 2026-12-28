---
sidebar_position: 25
title: 標籤字面值
description: "領域型別化字面值 — sql#、json#、rx#、url#、d#、sh# 等。"
locale: "zh-tw"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/zh-tw/docs/language/tagged-literals"
---

# 標籤字面值 {#tagged-literals}

Verum 的標籤字面值（tagged literal）會將領域標籤附加至字串內容，使編譯器賦予領域型別（`SqlQuery`、`Regex`、`Uri`、`Json`、`ShellCommand`、…），而非單純的 `Text`。語法允許任何識別碼作為標籤，編譯器開箱即識別約四十種內建標籤。

其拼寫方式始終一致：

```verum
tag#"content"          // 單行 — 會處理跳脫序列
tag#"""content"""      // 原始多行 — 不處理跳脫序列
```

:::warning{title="目前各管線間的驗證與降階範圍"}
標籤字面值的處理方式在預設 CLI 管線與獨立巨集展開管線之間有所不同：

- **預設 CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）**：
  - **剖析期結構檢查（`verum_fast_parser`）** 僅針對 `json#`（有效的開頭 JSON 語彙記號與成對的 `{}` / `[]` / 引號）與 `sh#`（成對引號且在 `${...}` 之外無尾隨反斜線）執行。所有其他標籤（`url#`、`ip#`、`d#`、`ver#`、`rx#`、`sql#`、…）皆會在不檢查內容的情況下通過剖析。
  - **型別檢查（`verum_types`）** 會為每個識別出的標籤指派其名義型別（`Uri`、`IpAddr`、`DateTime`、`Version`、`Regex`、`SqlQuery`、`ShellCommand`、…），因此型別不符會被拒絕：

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    除 `json#` 與 `sh#` 之外的標籤，即使內容格式錯誤也不會被 `verum check` 拒絕：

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

  - **程式碼生成（`verum_vbc`）**：**`sh#"..."`** 會直接降階為 `core.shell.command.ShellCommand.new(...)`，在 Tier 0 與 Tier 1 AOT 中皆會透過 `core.shell.escape.Escaper.posix` 對 `${expr}` 自動套用 POSIX 跳脫，並支援明確的非跳脫內插 `$unsafe{expr}`。其他標籤字面值目前在執行期皆降階為普通字串常數。
- **`MacroExpansionPhase` + `LiteralRegistry`（`verum_compiler::api::compile_with_config`）**：
  內建標籤（`d#`、`dur#`、`rx#`、`interval#`、`mat#`、`url#`/`uri#`、`email#`、`uuid#`/`guid#`、`json#`、`xml#`、`yaml#`/`yml#`、`sql#` 加上方言標籤，以及 `sh#`）的完整編譯期內容剖析器位於 `LiteralRegistry`（`crates/verum_compiler/src/literal_registry.rs`），並在 `MacroExpansionPhase` 處理 `LiteralKind::Tagged` 節點時執行。關於 `LiteralRegistry` API 與階段架構，請參閱 **[字面值處理器](/zh-tw/docs/language/meta/literal-handlers)**。

在 `sh#"..."` 之外的情境中，若執行期需要驗證與領域方法，請透過各標準程式庫型別自身的建構子（例如 `Regex.new`、`Url.parse` 或 `Uuid.parse`）來建構執行期領域物件。
:::

## 為何需要標籤字面值？ {#why-tagged-literals}

普通的 `Text` 無法告知編譯器其所攜帶位元組的所屬領域。標籤字面值則會附加一個**領域標籤**、一個**名義結果型別**，以及（透過 `LiteralRegistry`）一個**編譯期剖析器**：

| 撰寫內容                               | 名義型別（`verum_types`） | `LiteralRegistry` 剖析器                  |
|----------------------------------------|--------------------------|-------------------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                   | JSON 剖析器（+ 剖析期結構檢查）           |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`               | SQL 方言剖析器                            |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                  | 正規表示式驗證器                          |
| `url#"https://example.com/path"`       | `Uri`                    | URI 剖析器（RFC 3986）                    |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`               | ISO-8601 剖析器                           |
| `ip#"2001:db8::1"`                     | `IpAddr`                 | *（僅具型別；無內建剖析器）*              |
| `ver#"1.2.3-rc.4"`                     | `Version`                | *（僅具型別；無內建剖析器）*              |

指派各自獨立的名義型別能在型別檢查期間將領域字面值與未定型別的 `Text` 區隔開來，而 `LiteralRegistry` 則提供在 `MacroExpansionPhase` 中使用的編譯期剖析器。

## 完整標籤登錄表 {#the-full-tag-registry}

剖析器會將每個 `tag#"..."` / `tag#"""..."""` 原始碼字面值（使用 `LiteralKind::Contract` 的 `contract#` 除外）降階為 `LiteralKind::Composite`，而 `verum_types` 會指派如下所示的名義型別（`crates/verum_types/src/infer/env.rs`）。未識別的標籤除非由自訂 `@tagged_literal` 宣告處理，否則皆退回為 `Text`。

### 資料交換 {#data-interchange}

```verum
json#"..."     → Json            // 剖析期執行基本結構檢查
json5#"..."    → Text            // 未於 Composite 定型中比對；退回為 Text
yaml#"..."     → Yaml            // 別名：yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` 會在剖析期檢查基本的 JSON 結構（有效的開頭 JSON 語彙記號與成對的大括號、中括號及引號），並在 `LiteralRegistry` 中剖析完整的 JSON：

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

`json5#` 受詞法分析器的標籤語法識別，但剖析器的 `Composite` 定型表並未為其指派獨立的名義型別，因此會退回為 `Text`。當需要名義型別檢查與剖析期結構檢查時，請優先使用 `json#`。

### 查詢語言 {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // 別名：graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` 目前會為 `sql#` 字面值指派非參數化的名義型別 `SqlQuery`。在 `LiteralRegistry` 中，SQL 剖析器（`sql#`、`sql.postgres#`、`pg#`、`psql#`、`sql.sqlite#`、`sqlite#`、`sql.mysql#`、`mysql#`）會驗證方言語法、計算 `${expr}` 參數槽位數，並計算 64 位元陳述式指紋。

### 模式比對 {#pattern-matching}

```verum
rx#"..."       → Regex           // 別名：re#、regex#、regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // 別名：jsonpath#
```

`LiteralRegistry` 包含針對 `rx#` 與 `regex#` 的編譯期正規表示式驗證器（於 `MacroExpansionPhase` 中執行）。在預設 CLI 管線中，`rx#"..."` 會指派 `Regex` 型別，而不會將模式驗證或編譯為執行期 `Regex` 值——欲透過 `Regex.new(...)` 建構可執行的模式，請參閱 [實用指南 → 正規表示式](/zh-tw/docs/cookbook/regex) 與 [`text/regex`](/zh-tw/docs/stdlib/text)。

:::danger{title="名義標籤型別 vs core/ 中的具體宣告"}

由 `verum_types` 指派的多個標籤型別為符號名義名稱，在 `core/` 中並無對應的具體 `type` 宣告：

- **已宣告於 `core/`**：`Regex`、`GlobPattern`、`JsonPath`、`JsonValue`、`TomlValue`、`PathBuf`、`Url`、`IpAddr`、`Uuid`、`Time`、`Duration`、`Interval`、`Matrix`、`Vector`、`Tensor`、`SemVer` 與 `ShellCommand`（請注意，`core.net.http.Version` 是 HTTP 協定版本列舉，而非語意化版本型別）。
- **僅名義存在（無具體 `core/` 型別宣告）**：`CsvData`、`CypherQuery`、`DateTime`、`Email`、`GraphQLQuery`、`HtmlTemplate`、`MimeType`、`SparqlQuery`、`SqlQuery`、`Timezone`、`Uri`、`Urn`、`XPathExpr`、`Xml`、`Yaml`、`CssStyles`、`CidrRange`、`MacAddr`、`Hostname`、`Base64`、`HexBytes`、`PercentEncoded`、`LuaScript`、`Assembly`、`GeoCoord`、`ChemicalFormula` 與 `MusicNotation`。

此外，型別檢查器中維護了兩份獨立的標籤表：被剖析為 `LiteralKind::Composite` 的原始碼字面值（`crates/verum_types/src/infer/env.rs`）使用 `Uri`、`Json`、`Yaml`、`Xml`、`HtmlTemplate`、`CssStyles`、`Hostname`、`ChemicalFormula`、`MusicNotation` 與 `GeoCoord`；而針對 `LiteralKind::Tagged` 的 `infer_tagged_literal_type`（`crates/verum_types/src/infer/modules.rs`）則將這些標籤對應至 `Url`、`JsonValue`、`YamlValue`、`XmlDocument`、`HtmlDocument`、`CssStylesheet`、`Host`、`Chemical`、`Musical` 與 `GeoPoint`（同時亦將 `json5#` 對應至 `JsonValue`、將 `ratio#` 對應至 `Ratio`）。由於原始碼中的 `url#"..."` 採用 `Composite` 路徑，其型別推斷結果為 `Uri` 而非 `core.net.url.Url`。

不同於其他標籤——目前在執行期皆降階為普通字串常數——**`sh#"..."` 會直接降階為 `core.shell.command.ShellCommand`**（`ShellCommand.new(...)`），在 Tier 0 與 Tier 1 AOT 中皆會透過 `Escaper.posix` 對 `${expr}` 自動套用 POSIX 跳脫，並支援明確的非跳脫內插 `$unsafe{expr}`（參閱[指令碼模式 → `sh#` 字面值](/zh-tw/docs/getting-started/script-mode#top-level-statements)）。至於可執行程式碼中的其他領域，請透過各標準程式庫型別自身的建構子（`Regex.new`、`Url.parse`、`Uuid.parse` 等）來建構值。
:::

### 識別碼 {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986（在 infer_tagged_literal_type 中為 `Url`）
uri#"..."      → Uri             // 通用 URI（在 infer_tagged_literal_type 中為 `Url`）
email#"..."    → Email           // 別名：mail#
path#"..."     → PathBuf         // 檔案系統路徑
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // 別名：guid#
urn#"..."      → Urn
```

### 時間 {#temporal}

```verum
d#"2026-04-17"                → DateTime   // 別名：date#、datetime#、dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // 別名：duration#
tz#"Europe/Warsaw"            → Timezone   // 別名：timezone#
```

所有 `d#`、`date#`、`datetime#` 與 `dt#` 字面值皆會指派名義型別 `DateTime`；請使用 `time#` 表示 `Time`、`dur#`/`duration#` 表示 `Duration`，以及 `tz#`/`timezone#` 表示 `Timezone`。

### 網路 {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 或 v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // 在 infer_tagged_literal_type 中為 `Host`
```

### 版本控制與編碼 {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // 別名：semver#、version#
b64#"SGVsbG8="                → Base64     // 別名：base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // 別名：percent#
```

### 結構化資料 {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // 別名：matrix#
vec#"1, 2, 3"                 → Vector     // 別名：vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // 在 infer_tagged_literal_type 中為 `Ratio`
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### 程式碼 / 指令碼 {#code-script}

```verum
sh#"..."                      → ShellCommand  // 別名：shell#、bash#；POSIX 跳脫的 `${expr}` + `$unsafe{expr}`
css#"..."                     → CssStyles     // 別名：style#（在 infer_tagged_literal_type 中為 `CssStylesheet`）
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // 形式規格字面值（`LiteralKind::Contract`）
```

### 科學領域 {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // 別名：chemical#、formula#
music#"C major"               → MusicNotation    // 別名：note#、melody#
geo#"40.7128,-74.0060"        → GeoCoord         // 在 infer_tagged_literal_type 中為 `GeoPoint`
```

## 內插：標籤字面值中的 `${expr}` {#interpolation-expr-inside-tagged-literals}

標籤字面值支援以 `${expr}` 進行運算式內插——單獨的 `$` 視為字面字元。

在 `sh#"..."` 中，VBC 程式碼生成器會在 Tier 0 與 Tier 1 AOT 中直接降階 `${expr}` 拼接，透過 `core.shell.escape.Escaper.posix` 跳脫每個內插值（而 `$unsafe{expr}` 則明確拼接未跳脫的文字）：

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

在 `sql#` 與 `json#` 中，`${expr}` 會為領域剖析器標記參數或值的拼接位置：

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

請注意，`sql#` 參數槽位擷取執行於 `LiteralRegistry`（`MacroExpansionPhase`），而在預設 CLI 管線中，目前僅有 `sh#` 執行完整的 `${expr}` 執行期降階。

## 單引號與三重引號 {#single-vs-triple-quotes}

| 形式                 | 處理跳脫？ | 多行？ | 結尾引號規則 |
|----------------------|------------|--------|--------------|
| `tag#"..."`          | 是         | 否     | `"` 結束字面值；內部引號請以 `\"` 跳脫 |
| `tag#"""..."""`      | 否         | 是     | 內嵌的 `"` 與 `""` 視為字面字元；連續 `N >= 3` 個 `"` 會以結尾保留 `N - 3` 個字面引號的方式結束字面值 |

三重引號的內容是**原始（raw）**的——不處理 `\n`，也不處理 `\t`。主體內單獨的 `"` 與成對的 `""` 無需跳脫；連續三個或更多個 `"` 會結束該字面值，並在內容尾端保留 `N - 3` 個引號：

```verum
let quoted = rx#""""bar"""";    // 模式為 "bar"（4 個結尾引號 -> 1 個字面 " + """）
```

單引號與三重引號形式皆支援內插（`${expr}`）。

## 自訂標籤 {#custom-tags}

使用者自訂的標籤字面值處理器是透過將 `@tagged_literal("tag")` 附加至單一參數且帶有明確回傳型別的 `meta fn` 來宣告：

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // 在編譯期剖析 KDL 並發出建構 KdlDoc 的語彙記號
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Pass 1（`MetaRegistryPhase`）期間強制執行的規則：

1. 處理器**必須**在 `meta fn` 上攜帶 `@tagged_literal("tag")`。
2. 處理器**必須**恰接收一個參數（字面值內容）並宣告明確的回傳型別。
3. 驗證錯誤透過 `CompileDiag.emit_error(...)`（或在運算式位置透過 `@error(...)`）回報。

關於完整的登錄與分派狀態（`ParsedLiteral::Custom` vs 內建 `LiteralRegistry` 剖析器），請參閱 **[字面值處理器](/zh-tw/docs/language/meta/literal-handlers)**。

## 型別系統中的標籤字面值 {#tagged-literals-in-the-type-system}

標籤字面值的名義型別可與精化條件及 `const` 宣告組合使用：

```verum
// 精化值：
let even: Int { self % 2 == 0 } = 42;

// 帶有其名義型別的標籤字面值：
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## 與 `@verify` 的互動 {#interaction-with-verify}

在驗證針對正規表示式進行比對的程式碼時，請使用 `Regex.new(...)` 建構已編譯的 `Regex` 並呼叫 `.is_match(text)`（`Text.matches` 為子字串疊代器，而非正規表示式述詞）：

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

## 語法定義 {#grammar}

摘自[語法參考](/zh-tw/docs/reference/grammar-ebnf)：

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## 延伸閱讀 {#see-also}

- **[語法](/zh-tw/docs/language/syntax#tagged-literals)** — 詞法介面。
- **[字面值處理器](/zh-tw/docs/language/meta/literal-handlers)** — `LiteralRegistry`、`@tagged_literal` 與 `@interpolation_handler`。
- **[元程式設計](/zh-tw/docs/language/meta/overview)** — 編譯期程式設計與多趟登錄機制。
- **[`text/regex`](/zh-tw/docs/stdlib/text)** — `Regex` API。
- **[安全性](/zh-tw/docs/guides/security)** — 安全內插與注入防禦。
