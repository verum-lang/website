---
sidebar_position: 8
title: 字面量处理器
description: '带标签字面量（sql#"..."、rx#"..."、json#"..."、sh#"..."）、LiteralRegistry 解析器、带标签插值（${expr}）、@tagged_literal 与 @interpolation_handler。'
locale: "zh"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/zh/docs/language/meta/literal-handlers"
---

# 字面量处理器 {#literal-handlers}

Verum 的字面量处理器架构通过名义领域类型与 `LiteralRegistry` 中的编译期解析器，将领域特定字面量——SQL 查询、正则表达式、日期、URI、JSON 文档以及 Shell 命令——与无类型的 `Text` 字符串区分开来。

文法（`grammar/verum.ebnf`）支持：

- **带标签字面量（Tagged literals）** — `tag#"content"`（支持转义的普通字符串）和 `tag#"""content"""`（原始多行字符串）。
- **带标签插值字面量（Tagged interpolated literals）** — `tag#"prefix ${expr} suffix"` 和 `tag#"""... ${expr} ..."""`，将领域标签与 `${expr}` 插值结合起来。
- **格式化字符串与安全插值处理器** — 内置的 `f"..."` / `fmt"..."`，以及使用 `@interpolation_handler("name")` 声明的自定义处理器。

:::warning{title="流水线范围：MacroExpansionPhase 与默认 CLI"}

通过 `LiteralRegistry::parse_literal` 进行的完整编译期解析会在 `MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）处理 `LiteralKind::Tagged` 节点时运行。

默认的 CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）当前**不会**调用 `LiteralRegistry::parse_literal`：它仅在解析期对 `json#` 和 `sh#` 执行基础结构检查（`verum_fast_parser`），在 `verum_types` 中赋予名义标签类型，并将 `sh#` 直接降级为带 POSIX 转义（`Escaper.posix`）的 `core.shell.command.ShellCommand.new(...)`，而不会校验其他标签中的内容。完整的默认 CLI 类型表与降级行为请参阅 **[带标签字面量](/zh/docs/language/tagged-literals)**。

:::

## 快速开始 {#quick-start}

使用由编译器直接检查的内置格式化字面量（`f"..."`）和带类型整数字面量（`0xFF_u8`）：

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

## 为什么需要字面量处理器 {#why-literal-handlers}

```verum
// 普通 Text —— 无领域类型：
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// 带标签字面量 —— 名义领域类型，配有 LiteralRegistry 解析器：
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

当 `MacroExpansionPhase` 调用 `LiteralRegistry::parse_literal` 时，受支持带标签字面量内部的语法错误会在编译期报告，并附带该字面量的源码位置范围（span）。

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

三引号 `"""..."""` 表示原始多行字符串（不进行反斜杠转义处理；内嵌的 `"` 与 `""` 按字面处理，连续 `N >= 3` 个引号会结束该字面量并保留 `N - 3` 个末尾字面引号），同时在带标签插值字面量中仍允许 `${expr}` 插值：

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

### `LiteralRegistry` 中的内置带标签字面量 {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry`（`crates/verum_compiler/src/literal_registry.rs`）为 `MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）预注册了以下内置带标签字面量解析器：

| 标签 | `ParsedLiteral` 变体 | 说明 |
|------|----------------------|------|
| `d#`、`date#`、`datetime#` | `DateTime`（Unix 时间戳） | ISO 8601 日期 / 日期时间（例如 `d#"2025-01-15T10:30:00Z"`） |
| `duration#`、`dur#` | `Duration`（纳秒） | 时长字面量（例如 `dur#"500ms"`、`duration#"2h30m"`） |
| `rx#`、`regex#` | `Regex` | 正则表达式校验器 |
| `interval#` | `Interval` | 带有闭/开边界的数值区间（例如 `interval#"[0, 100)"`） |
| `mat#`、`matrix#` | `Matrix` | 按行主序排列的浮点矩阵（例如 `mat#"[[1, 2], [3, 4]]"`） |
| `url#`、`uri#` | `Uri` | RFC 3986 URI / URL 解析器 |
| `email#` | `Email` | 电子邮件地址解析器 |
| `uuid#`、`guid#` | `Uuid` | 规范化的 UUID 解析器 |
| `json#` | `Json` | JSON 解析器（在默认 CLI 中也会在解析期执行结构检查） |
| `xml#` | `Xml` | XML 文档解析器 |
| `yaml#`、`yml#` | `Yaml` | YAML 文档解析器 |
| `sql#`、`sql.postgres#`、`pg#`、`psql#`、`sql.sqlite#`、`sqlite#`、`sql.mysql#`、`mysql#` | `Sql` | SQL 解析器，附带方言标签、`${expr}` 参数槽位以及 64 位语句指纹 |

另有两个标签在 `LiteralRegistry::register_builtin_handlers()` 之外处理：

- **`sh#`**：未预注册在 `LiteralRegistry` 的处理器表中（尽管存在 `ParsedLiteral::ShellCmd` 分支）；在 VBC 代码生成（`verum_vbc`）中直接降级为 `core.shell.command.ShellCommand.new(...)`，其中 `${expr}` 会通过 `core.shell.escape.Escaper.posix` 自动转义（`$unsafe{...}` 绕过转义）。
- **`contract#"..."`**：在文法中识别，用于形式化验证契约注解。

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

:::note{title="内置与自定义 @tagged_literal 处理器的当前分发机制"}

在 `MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）中，上表列出的内置标签会针对 `LiteralKind::Tagged` 节点在 `LiteralRegistry` 中运行编译期解析器；而用户定义的 `@tagged_literal("tag")` 处理器会在 Pass 1 期间完成校验与注册，目前产生 `ParsedLiteral::Custom`，而非内联执行用户 Verum 函数体。

在默认 CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）中，不会调用 `LiteralRegistry::parse_literal`：带标签字面量在 `verum_types` 中获得名义类型，对 `json#` 和 `sh#` 运行基础的解析期结构检查，且 `sh#` 直接降级为 `ShellCommand.new(...)`。请参阅 **[带标签字面量](/zh/docs/language/tagged-literals)**。

:::

## 插值处理器 {#interpolation-handlers}

内置字符串插值使用 `f"Hello {name}"`（或 `fmt"..."`），通过 `Display` 格式化每个 `{expr}`，并支持可选的格式说明符（`{val:.2}`）。

对于特定领域的安全插值（例如参数化查询或自动转义标记语言），Pass 1（`MetaRegistryPhase`）支持在双参数 `meta fn` 上使用 `@interpolation_handler("name")`：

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

在默认 CLI 流水线的可执行代码中，`sh#"ls -la ${dir}"` 会在 Tier 0 和 Tier 1 AOT 下直接降级为带自动 POSIX `${expr}` 转义的 `ShellCommand.new(...)`；而 `sql#"SELECT * FROM users WHERE id = ${id}"` 的参数槽位解析则在 `MacroExpansionPhase` 下的 `LiteralRegistry` 中运行（在 `MacroExpansionPhase` 之外运行时执行查询，请使用 `core.database` 中的参数化查询 API）。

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
