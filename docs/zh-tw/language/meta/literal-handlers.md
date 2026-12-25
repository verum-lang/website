---
sidebar_position: 8
title: 字面值處理器
description: '編譯期標記字面值（`sql#"..."`、`rx#"..."`、`json#"..."`、`sh#"..."`）、標記插值（`${expr}`）、`@tagged_literal` 與 `@interpolation_handler`。'
locale: "zh-tw"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/zh-tw/docs/language/meta/literal-handlers"
---

# 字面值處理器 {#literal-handlers}

Verum 會在編譯期驗證領域專屬的字面值，而不會將 SQL 查詢、正規表示式、日期、URI、JSON 文件或 shell 指令留作未經檢查的 `Text` 字串。

文法（`grammar/verum.ebnf`）支援：

- **標記字面值（Tagged literals）** — `tag#"content"`（含跳脫字元的一般字串）與 `tag#"""content"""`（原始多行字串）。
- **標記插值字面值（Tagged interpolated literals）** — `tag#"prefix ${expr} suffix"` 與 `tag#"""... ${expr} ..."""`，將編譯期領域剖析與安全的 `${expr}` 插值結合在一起。
- **格式字串與安全插值處理器** — 內建的 `f"..."` / `fmt"..."` 以及使用 `@interpolation_handler("name")` 宣告的自訂處理器。

## 為何需要字面值處理器 {#why-literal-handlers}

```verum
// 不使用標記字面值 — 純 Text，錯誤要等到執行期才會發現：
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// 使用標記字面值 — 在編譯期進行剖析與驗證：
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

標記字面值內部的語法錯誤會在編譯期回報，並附帶該字面值的原始碼範圍。

## 標記字面值 {#tagged-literals}

語法（`grammar/verum.ebnf`）：

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### 多行形式 {#multi-line-form}

三重引號 `"""..."""` 為原始多行字串（不處理反斜線跳脫；若要表示字面意義的三重引號請寫 `""""`），同時在標記插值字面值中仍允許 `${expr}` 插值：

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### 編譯器隨附的內建標記字面值 {#built-in-tagged-literals-shipped-with-the-compiler}

編譯器在 `LiteralRegistry`（`crates/verum_compiler/src/literal_registry.rs`）中預先登錄了以下內建標記字面值剖析器：

| 標記 | 剖析後表示法 | 說明 |
|--------|-----------------------|-------------|
| `d#`、`date#`、`datetime#` | `DateTime`（Unix 時間戳記） | ISO 8601 日期／日期時間（例如 `d#"2025-01-15T10:30:00Z"`） |
| `duration#`、`dur#` | `Duration`（奈秒） | 持續時間字面值（例如 `dur#"500ms"`、`duration#"2h30m"`） |
| `rx#`、`regex#` | `Regex` | 編譯期驗證的正規表示式 |
| `interval#` | `Interval` | 帶有包含／排除邊界的數值區間（例如 `interval#"[0, 100)"`） |
| `mat#`、`matrix#` | `Matrix` | 列優先順序（row-major order）的浮點矩陣（例如 `mat#"[[1, 2], [3, 4]]"`） |
| `url#`、`uri#` | `Uri` | 符合 RFC 3986 驗證的 URI / URL |
| `email#` | `Email` | 經過驗證的電子郵件地址 |
| `uuid#`、`guid#` | `Uuid` | 經過驗證與正規化的 UUID |
| `json#` | `Json` | 編譯期驗證的 JSON 值 |
| `xml#` | `Xml` | 編譯期驗證的 XML 文件 |
| `yaml#`、`yml#` | `Yaml` | 編譯期驗證的 YAML 文件 |
| `sql#`、`sql.postgres#`、`pg#`、`psql#`、`sql.sqlite#`、`sqlite#`、`sql.mysql#`、`mysql#` | `Sql` | 編譯期驗證的 SQL，附帶方言標記、`${expr}` 參數插槽與 64 位元陳述式指紋 |
| `sh#` | `ShellCmd` | 降階為 `core.shell.exec.sh()` 的 shell 指令範本，其中 `${expr}` 會透過 `core.shell.escape.Escaper.posix` 自動跳脫（`$unsafe{...}` 可在 `unsafe` 內繞過跳脫） |

此外，文法中亦識別 `contract#"..."` 以用於形式化驗證契約註記。

### 登錄自訂 `@tagged_literal` 處理器 {#registering-a-custom-taggedliteral-handler}

自訂標記字面值處理器會在 Pass 1（`MetaRegistryPhase`）中，透過將 `@tagged_literal("tag")` 附加至 `meta fn` 來登錄。登錄階段會驗證該處理器：

1. 宣告為 `meta fn`。
2. **僅接受一個參數**（字面值文字）。
3. 宣告顯式的傳回型別。

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="目前自訂 `@tagged_literal` 處理器的分派行為"}

上述內建標記會執行 `LiteralRegistry` 中完整的編譯期剖析器。使用者定義的 `@tagged_literal("tag")` 處理器雖會在 Pass 1 期間於 `LiteralRegistry` 中接受驗證與登錄，但目前在編譯期呼叫任意使用者 Verum 處理器函式時，會產生 `ParsedLiteral::Custom`，而非行內執行該使用者主體。

:::

## 插值處理器 {#interpolation-handlers}

內建字串插值使用 `f"Hello {name}"`（或 `fmt"..."`），透過 `Display` 並搭配可選的格式指定子（`{val:.2}`）來格式化每個 `{expr}`。

對於領域專屬的安全插值（例如參數化查詢或自動跳脫標記語言），Pass 1（`MetaRegistryPhase`）支援在雙參數 `meta fn` 上使用 `@interpolation_handler("name")`：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

在現今一般程式碼中撰寫 SQL 與 shell 範本時，請優先使用內建的標記插值形式 `sql#"SELECT * FROM users WHERE id = ${id}"` 與 `sh#"ls -la ${dir}"`，它們會直接在編譯器中執行編譯期剖析、參數化與 POSIX 跳脫。

## Lint 檢查器安全性註記（`@safe` / `@unsafe`） {#linter-safety-annotations-safe-unsafe}

Meta lint 檢查器（`crates/verum_compiler/src/meta/linter/`）會針對注入與安全性風險分析 `meta fn` 處理器——包含插值處理器（SQL 注入、指令注入、路徑遍歷、未跳脫的字串串接或格式化外部輸入）：

- `@safe` 斷言處理器通過所有 meta lint 安全檢查；若發現任何不安全模式，lint 檢查器將發出硬錯誤（hard error）。
- `@unsafe` 標記有意輸出未跳脫輸入的處理器；呼叫端將會發出警告。
- 未標註的處理器若偵測到不安全模式，會收到警告並自動標記為 `@unsafe`。

## 複合與上下文自適應字面值 {#composite-and-context-adaptive-literals}

文法（`grammar/verum.ebnf` §1.5.4）亦為複合字面值（`ident#"..."`、`ident#(...)`、`ident#[...]`、`ident#{...}`）與裸上下文自適應字面值（`#RRGGBB` / `#RRGGBBAA` 十六進位色彩字面值、`@ident`、`$ident`）定義了語法產生式。諸如 `@suffixed_literal` 或 `@context_adaptive_literal` 等自訂登錄屬性並不屬於編譯器屬性登錄表的一部分；若需領域單位，請使用上述內建標記字面值或一般的具型別建構式（`Duration.from_millis(500)`、`Money.from_cents(...)`）。

## 延伸閱讀 {#see-also}

- **[標記字面值（語言頁面）](/zh-tw/docs/language/tagged-literals)** — Verum 字面值語法的使用者指南。
- **[巨集種類](./macro-kinds)** — 字面值處理器如何融入四種巨集形式。
- **[語彙記號串流 API](./token-api)** — `TokenStream`、`Literal`、`MetaSpan` 與 `CompileDiag`。
- **[編譯模型](./compilation-model)** — Pass 1 登錄與沙盒規則。
- **[診斷](./error-codes)** — meta 錯誤碼與 lint 建議。
