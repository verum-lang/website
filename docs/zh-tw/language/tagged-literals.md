---
sidebar_position: 25
title: 標籤字面值
description: "編譯期驗證的字面值 — sql#、json#、rx#、url#、d# 等。"
locale: "zh-tw"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/zh-tw/docs/language/tagged-literals"
---

# 標籤字面值 {#tagged-literals}

Verum 的標籤字面值（tagged literal）是位元組字串與強型別、編譯期驗證值之間的橋樑。語法允許任何識別碼作為標籤；編譯器開箱即識別約四十種標籤，並產生真實型別（`SqlQuery`、`Regex`、`Uri` 等）而非單純的 `Text`。

其拼寫方式始終一致：

```verum
tag#"content"          // 單行 — 會處理跳脫序列
tag#"""content"""      // 原始多行 — 不處理跳脫序列
```

編譯器會在剖析期賦予每個標籤字面值專屬的**型別**——這一半機制運作正常，也正是捕捉在需要 `Int` 處誤用 `Uri` 的關鍵所在。

:::warning{title="內容並未經過驗證"}
明顯無效的內容仍會被**所有**標籤接受。完整驗證探針包含三個檔案，並隨附於此說明中供您重新執行驗證：

```verum
// bad.vr — 以下每個字面值對其標籤而言皆無意義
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

`verum check bad.vr` 會以 **0** 結束且不產生任何診斷訊息。將每個字面值替換為格式正確的內容同樣會以 0 結束，但這本身無法證明任何事——一個直接忽略檔案的檢查器也會兩次都回傳 0。因此探針包含第三個「必須失敗」的檔案：

```verum
// mustfail.vr — 對照組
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

該對照組發揮兩項作用：它證實檢查器確實讀取了此檔案，且標籤確實賦予了字面值一個型別——是 `Uri`，而非 `Text`。型別已經指派，只是內容尚未接受檢查。因此，格式錯誤的字面值目前不會觸發編譯錯誤；請在取用該值的位置自行規劃錯誤處理。
:::

## 為何需要標籤字面值？ {#why-tagged-literals}

普通的 `Text` 無法告知編譯器其所攜帶位元組的結構形狀。標籤字面值則會附加一個**語法**與一個**結果型別**：

| 撰寫內容                               | 取得型別           | 驗證機制                       |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | 寬鬆 JSON5 剖析器              |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | SQL 語法                       |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | 正規表示式編譯器               |
| `url#"https://example.com/path"`       | `Uri`              | URL 剖析器（RFC 3986）         |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | ISO-8601 剖析器                |
| `ip#"2001:db8::1"`                     | `IpAddr`           | IPv4/IPv6 剖析器               |
| `ver#"1.2.3-rc.4"`                     | `Version`          | 語意化版本剖析器               |

其重要性質在於：格式錯誤的值**不可能存在**於 Verum 程式中。驗證器會在產生任何程式碼之前執行。

## 完整標籤登錄表 {#the-full-tag-registry}

語法依類別將標籤分組。以下列出的每個類別皆為編譯器所接受；自訂標籤則會退回交由使用者定義的巨集處理。

### 資料交換 {#data-interchange}

以下為各標籤的結果型別，透過將字面值傳遞給預期 `Int` 的位置並讀取編譯器所報告的型別驗證而得：

```verum
json#"..."     → Json
json5#"..."    → Text            // 非獨立型別 — 詳見下文
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` 是個特例：它會產生普通的 `Text`，因此在拼寫上僅作為別名，不具備其他標籤所帶有的型別紀律。若需要檢查器的協助，請改寫 `json#`。

`json#` 實作了**寬鬆（relaxed）**語法——接近 JSON5：

```verum
let cfg = json#"""
    {
        name: "verum",       // 未加引號的鍵名
        features: [
            "refinement",
            "dependent",     // 允許結尾逗號
        ],
        /* 允許區塊註解 */
        quoted_ok: 'single quotes too',
    }
""";
```

上述寬鬆語法範例展示了該標籤的設計用途；請留意本頁頂端警告所述的現況：目前內容實際上並未針對該語法進行檢查，因此完全不是 JSON 的主體同樣也能通過編譯。

### 查詢語言 {#query-languages}

```verum
sql#"..."      → SqlQuery        // 含常見擴充的 SQL-92
gql#"..."      → GraphQLDoc      // 別名：graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

SQL 字面值會參與*結構化查詢型別檢查（structured query typing）*：編譯器會從查詢的繫結變數推論參數型別與結果列形狀。

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### 模式比對 {#pattern-matching}

```verum
rx#"..."       → Regex           // 別名：re#、regex#
glob#"..."     → GlobPattern     // shell 風格萬用字元比對
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

正規表示式字面值會在編譯期進行驗證，但**不會**被編譯為正規表示式物件——請參閱 [cookbook/regex](/zh-tw/docs/cookbook/regex) 上的危險提示方塊，其中實測了 `rx#"..."` 目前的實際行為。其公開 API 為 [`text/regex`](/zh-tw/docs/stdlib/text)。

:::danger{title="本頁所述十八種形式中有十種指涉不存在的型別"}

針對 `core/` 中宣告的所有型別進行普查（已剝除註解，避免註解內的名稱被誤認為宣告）：

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # 無任何結果
```

不存在的型別：`csv` → `CsvData`、`cypher` → `CypherQuery`、**`d`/`date` → `DateTime`**、`email` → `Email`、`gql` → `GraphQLQuery`、`mime` → `MimeType`、`sparql` → `SparqlQuery`、`sql` → `SqlQuery`、`urn` → `Urn`、`xpath` → `XPathExpr`。

實際存在且可作為型別使用的項目：`Regex`、`GlobPattern`、`JsonPath`、`JsonValue`、`PathBuf`、`Url`、`Uuid`、`Duration` 與 `ShellCommand`。不同於其他標籤——它們目前在執行期儲存為普通字串，因此方法呼叫會分派至 `Text`——**`sh#"..."` 會直接降階為 `core.shell.command.ShellCommand`**（`ShellCommand.new(...)`），在 Tier 0 與 Tier 1 AOT 中皆會透過 `Escaper.posix` 對 `${expr}` 自動套用 POSIX 跳脫，並支援明確的非跳脫內插 `$unsafe{expr}`（參閱[指令碼模式 → `sh#` 字面值](/zh-tw/docs/getting-started/script-mode#top-level-statements)）。至於其他標籤，正規表示式頁面記錄了目前的普通字串行為。

編譯器的兩半部分對於 `url#` 也存在歧見：一份對照表稱之為 `Url`，另一份稱之為 `Uri`，而 `Uri` 在任何地方皆未宣告——檢查器將針對一個不存在的型別回報「型別 `Uri` 缺少方法」。

除了 `sh#"..."` 之外，請將下方的標籤登錄表視為預期表層設計，並在實際執行程式碼時透過各型別自身的建構子建立具型別的值。
:::

### 識別碼 {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // 通用 URI（URL 的超集）
email#"..."    → EmailAddress    // RFC 5321 local+domain
path#"..."     → Path            // 檔案系統路徑，具備平台感知能力
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### 時間 {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

別名：`date#`、`time#`、`datetime#`。編譯器會檢視內容來消歧義 `d#"..."`——無需明確指定種類。

### 網路 {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 或 v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### 版本控制與編碼 {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // 別名：semver#
b64#"SGVsbG8="                → Bytes         // 經 Base64 驗證
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // 百分比編碼 → Text
```

### 結構化資料 {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // 列優先矩陣
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### 程式碼 / 指令碼 {#code-script}

```verum
sh#"..."                      → ShellCommand  // POSIX 跳脫的 `${expr}` + `$unsafe{expr}` 內插
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // 形式規格
```

### 科學領域 {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## 內插：標籤字面值中的 `${expr}` {#interpolation-expr-inside-tagged-literals}

標籤字面值支援具備**捕獲安全（capture-safe）**替換機制的運算式內插。跳脫前綴一律為 `${expr}`——單獨的 `$` 則視為字面字元。

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

產生的 SQL 會經過**參數化**——不會進行字串串接。SQL 驗證器會將 `${table}` 解讀為識別碼位置；`${id}` 則會被推論為參數。這正是標籤字面值消除注入攻擊的方式：由驗證器而非程式設計師決定哪些位置允許內插。

對於 JSON：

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

JSON 驗證器要求 `${...}` 內插必須位於預期 JSON 值的位置；將原始位元組內插到鍵（key）的位置屬於錯誤：

```verum
// 錯誤：${user.field_name} 位於 JSON 鍵的位置
let bad = json#"{\"${user.field_name}\": 1}";
```

## 單引號與三重引號 {#single-vs-triple-quotes}

| 形式                 | 處理跳脫？ | 多行？ | `"""` 重複規則          |
|----------------------|------------|--------|-------------------------|
| `tag#"..."`          | 是         | 否     | 不適用                  |
| `tag#"""..."""`      | 否         | 是     | `""""..."""" `          |

三重引號的內容是**原始（raw）**的——不處理 `\n`，也不處理 `\t`。唯一的跳脫規則是四重引號規則：內容中的 `"""` 必須寫成 `""""`。

```verum
let literal = rx#""""bar"""";   // 比對字串 bar""" 的正規表示式
```

單引號與三重引號形式皆支援內插（`${expr}`）。

## 自訂標籤 {#custom-tags}

標籤登錄表對編譯器的內建驗證器而言是封閉的，但對使用者程式碼則是開放的。名稱與未知標籤相符的使用者定義巨集（`meta fn foo`）會在剖析期攔截該字面值：

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // 在編譯期剖析 KDL，發出一個 KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

自訂標籤的規則：

1. 巨集**必須**宣告為 `meta fn` 並回傳 `TokenStream`。
2. 巨集名稱即為標籤名稱。
3. 主體會以 `tt`（token tree——包裝後的原始 UTF-8 位元組）接收字面值內容。
4. 驗證錯誤透過 `@error(...)` 回報；編譯將會中止並顯示該巨集的診斷訊息。

## 型別系統中的標籤字面值 {#tagged-literals-in-the-type-system}

標籤字面值的結果型別會與完整的型別系統互動：

```verum
// 精化標籤字面值：
let even: Int { self % 2 == 0 } = 42;

// 具精化長度的正規表示式（編譯期）：
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// 作為 const 上下文的標籤字面值：
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

結果型別上的精化條件會在驗證之後進行檢查。

## 與 `@verify` 的互動 {#interaction-with-verify}

標籤字面值對於經過 SMT 驗證的程式碼特別有價值：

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

正規表示式在驗證期只會編譯一次。SMT 引擎是針對模式集合進行推理，而非針對任意字串。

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

- **[語法](/zh-tw/docs/language/syntax#tagged-literals)** — 詞法登錄表。
- **[元程式設計](/zh-tw/docs/language/meta/overview)** — 定義自訂標籤。
- **[`text/regex`](/zh-tw/docs/stdlib/text)** — `Regex` API。
- **[安全性](/zh-tw/docs/guides/security)** — 將標籤字面值作為防範注入攻擊的防線。
