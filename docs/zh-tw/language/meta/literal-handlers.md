---
sidebar_position: 8
title: 字面值處理器
description: '標記字面值（sql#"..."、rx#"..."、json#"..."、sh#"..."）、LiteralRegistry 剖析器、標記插值（${expr}）、@tagged_literal 與 @interpolation_handler。'
locale: "zh-tw"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/zh-tw/docs/language/meta/literal-handlers"
---

# 字面值處理器 {#literal-handlers}

Verum 的字面值處理器架構透過具名領域型別（nominal domain types）與 `LiteralRegistry` 中的編譯期剖析器，將領域專屬的字面值——SQL 查詢、正規表示式、日期、URI、JSON 文件與 shell 指令——與無型別的 `Text` 字串區隔開來。

文法（`grammar/verum.ebnf`）支援：

- **標記字面值（Tagged literals）** — `tag#"content"`（含跳脫字元的一般字串）與 `tag#"""content"""`（原始多行字串）。
- **標記插值字面值（Tagged interpolated literals）** — `tag#"prefix ${expr} suffix"` 與 `tag#"""... ${expr} ..."""`，將領域標記與 `${expr}` 插值結合在一起。
- **格式字串與安全插值處理器** — 內建的 `f"..."` / `fmt"..."` 以及使用 `@interpolation_handler("name")` 宣告的自訂處理器。

:::warning{title="管線範圍：MacroExpansionPhase 與預設 CLI 的差異"}

透過 `LiteralRegistry::parse_literal` 進行的完整編譯期剖析，會在 `MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）處理 `LiteralKind::Tagged` 節點時執行。

預設的 CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）目前並**不會**呼叫 `LiteralRegistry::parse_literal`：它僅對 `json#` 與 `sh#` 執行基礎的剖析期結構檢查（`verum_fast_parser`），在 `verum_types` 中指派具名標記型別，並將 `sh#` 直接降階為帶有 POSIX 跳脫（`Escaper.posix`）的 `core.shell.command.ShellCommand.new(...)`，而不會驗證其他標記的內容。完整的預設 CLI 型別對照表與降階行為，請參閱 **[標記字面值](/zh-tw/docs/language/tagged-literals)**。

:::

## 快速入門 {#quick-start}

使用由編譯器直接檢查的內建格式字面值（`f"..."`）與具型別整數字面值（`0xFF_u8`）：

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## 為何需要字面值處理器 {#why-literal-handlers}

```verum
// 純 Text — 沒有領域型別：
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// 標記字面值 — 具名領域型別，搭配 LiteralRegistry 剖析器：
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

當 `MacroExpansionPhase` 叫用 `LiteralRegistry::parse_literal` 時，受支援標記字面值內部的語法錯誤會在編譯期回報，並附帶該字面值的原始碼範圍。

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

三重引號 `"""..."""` 為原始多行字串（不處理反斜線跳脫；內嵌的 `"` 與 `""` 皆視為字面字元，而連續 `N >= 3` 個引號會關閉字面值並保留 `N - 3` 個尾端字面引號），同時在標記插值字面值中仍允許 `${expr}` 插值：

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

### `LiteralRegistry` 中的內建標記字面值 {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry`（`crates/verum_compiler/src/literal_registry.rs`）為 `MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）預先登錄了這些內建標記字面值剖析器：

| 標記 | `ParsedLiteral` 變體 | 說明 |
|--------|-------------------------|-------------|
| `d#`、`date#`、`datetime#` | `DateTime`（Unix 時間戳記） | ISO 8601 日期／日期時間（例如 `d#"2025-01-15T10:30:00Z"`） |
| `duration#`、`dur#` | `Duration`（奈秒） | 持續時間字面值（例如 `dur#"500ms"`、`duration#"2h30m"`） |
| `rx#`、`regex#` | `Regex` | 正規表示式驗證器 |
| `interval#` | `Interval` | 帶有包含／排除邊界的數值區間（例如 `interval#"[0, 100)"`） |
| `mat#`、`matrix#` | `Matrix` | 列優先順序（row-major order）的浮點矩陣（例如 `mat#"[[1, 2], [3, 4]]"`） |
| `url#`、`uri#` | `Uri` | RFC 3986 URI / URL 剖析器 |
| `email#` | `Email` | 電子郵件地址剖析器 |
| `uuid#`、`guid#` | `Uuid` | 正規化 UUID 剖析器 |
| `json#` | `Json` | JSON 剖析器（在預設 CLI 中亦於剖析期進行結構檢查） |
| `xml#` | `Xml` | XML 文件剖析器 |
| `yaml#`、`yml#` | `Yaml` | YAML 文件剖析器 |
| `sql#`、`sql.postgres#`、`pg#`、`psql#`、`sql.sqlite#`、`sqlite#`、`sql.mysql#`、`mysql#` | `Sql` | SQL 剖析器，附帶方言標記、`${expr}` 參數插槽與 64 位元陳述式指紋 |

在 `LiteralRegistry::register_builtin_handlers()` 之外，另會處理兩個額外標記：

- **`sh#`**：未預先登錄於 `LiteralRegistry` 的處理器表中（儘管存在 `ParsedLiteral::ShellCmd` 分支）；在 VBC 程式碼產生（`verum_vbc`）中會直接降階為 `core.shell.command.ShellCommand.new(...)`，並透過 `core.shell.escape.Escaper.posix` 自動跳脫 `${expr}`（`$unsafe{...}` 可繞過跳脫）。
- **`contract#"..."`**：在文法中識別，用於形式化驗證契約註記。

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

:::note{title="內建與自訂 @tagged_literal 處理器目前的分派行為"}

在 `MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）中，上述內建標記會針對 `LiteralKind::Tagged` 節點執行其在 `LiteralRegistry` 中的編譯期剖析器；而使用者定義的 `@tagged_literal("tag")` 處理器則會在 Pass 1 期間接受驗證與登錄，目前會產生 `ParsedLiteral::Custom`，而非行內執行該使用者 Verum 主體。

在預設的 CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）中，不會叫用 `LiteralRegistry::parse_literal`：標記字面值會在 `verum_types` 中取得具名型別，`json#` 與 `sh#` 會執行基礎的剖析期結構檢查，且 `sh#` 會直接降階為 `ShellCommand.new(...)`。請參閱 **[標記字面值](/zh-tw/docs/language/tagged-literals)**。

:::

## 插值處理器 {#interpolation-handlers}

內建字串插值使用 `f"Hello {name}"`（或 `fmt"..."`），透過 `Display` 並搭配可選的格式指定子（`{val:.2}`）來格式化每個 `{expr}`。

對於領域專屬的安全插值（例如參數化查詢或自動跳脫標記語言），Pass 1（`MetaRegistryPhase`）支援在雙參數 `meta fn` 上使用 `@interpolation_handler("name")`：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

在預設 CLI 管線的可執行程式碼中，`sh#"ls -la ${dir}"` 會在 Tier 0 與 Tier 1 AOT 兩者上直接降階為 `ShellCommand.new(...)`，並對 `${expr}` 自動執行 POSIX 跳脫；`sql#"SELECT * FROM users WHERE id = ${id}"` 的參數插槽剖析則是在 `MacroExpansionPhase` 下於 `LiteralRegistry` 中執行（在 `MacroExpansionPhase` 之外，請於執行期執行查詢時使用 `core.database` 中的參數化查詢 API）。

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
