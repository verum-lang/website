---
sidebar_position: 8
title: 字面量处理器
description: '编译期带标签字面量（`sql#"..."`、`rx#"..."`、`json#"..."`、`sh#"..."`）、带标签插值（`${expr}`）、`@tagged_literal` 与 `@interpolation_handler`。'
locale: "zh"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/zh/docs/language/meta/literal-handlers"
---

# 字面量处理器 {#literal-handlers}

Verum 会在编译期校验领域特定字面量，而不是将 SQL 查询、正则表达式、日期、URI、JSON 文档或 Shell 命令留作未经检查的 `Text` 字符串。

文法（`grammar/verum.ebnf`）支持：

- **带标签字面量（Tagged literals）** — `tag#"content"`（支持转义的普通字符串）和 `tag#"""content"""`（原始多行字符串）。
- **带标签插值字面量（Tagged interpolated literals）** — `tag#"prefix ${expr} suffix"` 和 `tag#"""... ${expr} ..."""`，将编译期领域解析与安全的 `${expr}` 插值结合起来。
- **格式化字符串与安全插值处理器** — 内置的 `f"..."` / `fmt"..."`，以及使用 `@interpolation_handler("name")` 声明的自定义处理器。

## 为什么需要字面量处理器 {#why-literal-handlers}

```verum
// 不使用带标签字面量 —— 普通 Text，错误要等到运行期才暴露：
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// 使用带标签字面量 —— 在编译期完成解析与校验：
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

带标签字面量内部的语法错误会在编译期报告，并附带该字面量的源码位置范围（span）。

## 带标签字面量 {#tagged-literals}

语法（`grammar/verum.ebnf`）：

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### 多行形式 {#multi-line-form}

三引号 `"""..."""` 表示原始多行字符串（不进行反斜杠转义处理；若需表示字面三引号请写作 `""""`），同时在带标签插值字面量中仍允许 `${expr}` 插值：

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

### 编译器内置的带标签字面量 {#built-in-tagged-literals-shipped-with-the-compiler}

编译器在 `LiteralRegistry`（`crates/verum_compiler/src/literal_registry.rs`）中预注册了以下内置带标签字面量解析器：

| 标签 | 解析后的表示 | 说明 |
|------|--------------|------|
| `d#`、`date#`、`datetime#` | `DateTime`（Unix 时间戳） | ISO 8601 日期 / 日期时间（例如 `d#"2025-01-15T10:30:00Z"`） |
| `duration#`、`dur#` | `Duration`（纳秒） | 时长字面量（例如 `dur#"500ms"`、`duration#"2h30m"`） |
| `rx#`、`regex#` | `Regex` | 编译期校验的正则表达式 |
| `interval#` | `Interval` | 带有闭/开边界的数值区间（例如 `interval#"[0, 100)"`） |
| `mat#`、`matrix#` | `Matrix` | 按行主序排列的浮点矩阵（例如 `mat#"[[1, 2], [3, 4]]"`） |
| `url#`、`uri#` | `Uri` | 符合 RFC 3986 校验的 URI / URL |
| `email#` | `Email` | 经过校验的电子邮件地址 |
| `uuid#`、`guid#` | `Uuid` | 经过校验和规范化的 UUID |
| `json#` | `Json` | 编译期校验的 JSON 值 |
| `xml#` | `Xml` | 编译期校验的 XML 文档 |
| `yaml#`、`yml#` | `Yaml` | 编译期校验的 YAML 文档 |
| `sql#`、`sql.postgres#`、`pg#`、`psql#`、`sql.sqlite#`、`sqlite#`、`sql.mysql#`、`mysql#` | `Sql` | 编译期校验的 SQL，附带方言标签、`${expr}` 参数槽位以及 64 位语句指纹 |
| `sh#` | `ShellCmd` | Shell 命令模板，降级为 `core.shell.exec.sh()`，其中 `${expr}` 会通过 `core.shell.escape.Escaper.posix` 自动转义（在 `unsafe` 内可使用 `$unsafe{...}` 绕过转义） |

此外，文法中还识别用于形式化验证契约注解的 `contract#"..."`。

### 注册自定义 `@tagged_literal` 处理器 {#registering-a-custom-taggedliteral-handler}

自定义带标签字面量处理器在 Pass 1（`MetaRegistryPhase`）中通过在 `meta fn` 上附加 `@tagged_literal("tag")` 来注册。注册阶段会校验该处理器满足以下条件：

1. 声明为 `meta fn`。
2. **仅接收一个参数**（即字面量文本）。
3. 声明显式返回类型。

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

:::note{title="自定义 `@tagged_literal` 处理器的当前分发机制"}

上表列出的内置标签会在 `LiteralRegistry` 中运行完整的编译期解析器。用户定义的 `@tagged_literal("tag")` 处理器会在 Pass 1 期间在 `LiteralRegistry` 中完成校验与注册，而目前在编译期调用任意用户 Verum 处理函数时会产生 `ParsedLiteral::Custom`，而非内联执行用户函数体。

:::

## 插值处理器 {#interpolation-handlers}

内置字符串插值使用 `f"Hello {name}"`（或 `fmt"..."`），通过 `Display` 格式化每个 `{expr}`，并支持可选的格式说明符（`{val:.2}`）。

对于特定领域的安全插值（例如参数化查询或自动转义标记语言），Pass 1（`MetaRegistryPhase`）支持在双参数 `meta fn` 上使用 `@interpolation_handler("name")`：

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

对于日常代码中的 SQL 与 Shell 模板，当前建议优先使用内置的带标签插值形式 `sql#"SELECT * FROM users WHERE id = ${id}"` 和 `sh#"ls -la ${dir}"`，它们会直接在编译器内完成编译期解析、参数化和 POSIX 转义。

## Linter 安全注解（`@safe` / `@unsafe`） {#linter-safety-annotations-safe-unsafe}

元检查器（meta linter，`crates/verum_compiler/src/meta/linter/`）会分析 `meta fn` 处理器（包括插值处理器）是否存在注入与安全隐患（SQL 注入、命令注入、路径遍历、未转义的字符串拼接或外部输入格式化）：

- `@safe` 断言该处理器通过所有元检查器的安全检查；若发现不安全模式，检查器会发出硬错误。
- `@unsafe` 标记刻意输出未转义输入的处理器；调用点会发出警告。
- 未加注解但被检测到不安全模式的处理器会收到警告，并被自动标记为 `@unsafe`。

## 复合字面量与上下文自适应字面量 {#composite-and-context-adaptive-literals}

文法（`grammar/verum.ebnf` §1.5.4）还定义了复合字面量（`ident#"..."`、`ident#(...)`、`ident#[...]`、`ident#{...}`）以及裸上下文自适应字面量（`#RRGGBB` / `#RRGGBBAA` 十六进制颜色字面量、`@ident`、`$ident`）的语法产生式。诸如 `@suffixed_literal` 或 `@context_adaptive_literal` 等自定义注册属性目前不属于编译器属性注册表的一部分；对于领域单位，请使用上述内置带标签字面量或普通带类型构造函数（`Duration.from_millis(500)`、`Money.from_cents(...)`）。

## 另请参阅 {#see-also}

- **[带标签字面量（语言指南）](/zh/docs/language/tagged-literals)** — 面向用户的 Verum 字面量语法指南。
- **[宏的种类](./macro-kinds)** — 字面量处理器在四种宏形式中的定位。
- **[Token 流 API](./token-api)** — `TokenStream`、`Literal`、`MetaSpan` 与 `CompileDiag`。
- **[编译模型](./compilation-model)** — Pass 1 注册与沙箱规则。
- **[诊断信息](./error-codes)** — 元编程错误码与检查器建议。
