---
sidebar_position: 8
title: 字面量处理器
description: '带标签字面量（sql#"..."）、带后缀字面量（42_px）、插值处理器，以及如何注册自定义处理器。'
locale: "zh"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "341511ea5ef1738e"
slug: "/zh/docs/language/meta/literal-handlers"
---

# 字面量处理器 {#literal-handlers}

字面量处理器（literal handler）是一种接收字面量原始文本并返回 `TokenStream` 的元函数。Verum 的字面量系统完全建立在这一原语之上。编译器中并没有硬编码的“特殊”字面量列表——`sql#"..."`、`json#"..."`、`rx#"..."`、`42_px`、`3.14_ft` 以及其他所有字面量形式都是用户可扩展的，由编译器按约定派发的普通元函数实现。

本页是三类字面量处理器的完整参考：**带标签字面量（tagged literals）**、**带后缀字面量（suffixed literals）**和**插值处理器（interpolation handlers）**。第四种形式——上下文自适应字面量（context-adaptive literals）——是前三种的组合，将在文末介绍。

## 为什么需要字面量处理器 {#why-literal-handlers}

动机很简单：在程序源码中将领域特定数据写成不透明的字符串既不直观也不安全。

```verum
// 没有处理器 —— 一切都是 Text，所有错误都拖到运行期：
let q: Text = "SELECT * FROM users WHERE id = ?";
let re: Text = r"^[a-z]+@[a-z]+\.[a-z]+$";
let width: Int = 120;   // 这是像素、百分比还是列数？

// 使用处理器 —— 在编译期定型，在编译期校验：
let q = sql#"SELECT * FROM users WHERE id = :id";   // SqlQuery<[id: Int]>
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";             // CompiledRegex
let width = 120_px;                                 // Pixels
```

字面量文本会在编译期被解析、被赋予精确的类型，任何语法错误都会作为指向字面量内部的编译错误暴露出来。运行期携带的是解析后的表示形式，而不是原始字符串。

## 带标签字面量 {#tagged-literals}

形式：`tag#"content"`（单行）或 `tag#"""content"""`（多行）。标签是一个标识符，用于指定已注册的处理器；内容则是定界符之间的文本。

### 注册处理器 {#registering-a-handler}

```verum
@tagged_literal("sql")
pub meta fn sql_literal(content: Text, span: Span) -> TokenStream
    using [AstAccess, CompileDiag]
{
    let parsed = match SqlParser.parse(&content) {
        Result.Ok(ast) => ast,
        Result.Err(e) => {
            CompileDiag.emit_error(&f"sql: {e.message}", e.span_within(span));
            return TokenStream.empty();
        }
    };

    let param_names = parsed.bind_params.iter().map(|p| p.name).collect();
    let param_types = parsed.infer_param_types();

    quote {
        SqlQuery<[${lift(param_types)}]>.from_parsed(
            ${lift(parsed.to_canonical())},
            ${lift(param_names)}
        )
    }
}
```

### 用法 {#usage}

```verum
let q = sql#"SELECT id, name FROM users WHERE id = :id AND active = :active";
// q 的类型为 SqlQuery<[id: Int, active: Bool]>
// 编译期错误包括：
//   - SQL 语法错误
//   - 列或表不在模式中（若 Schema 上下文可用）
//   - 绑定参数没有对应的 Verum 绑定
```

### 多行形式 {#multi-line-form}

```verum
let html = html#"""
    <div class="card">
      <h2>{title}</h2>
      <p>{body}</p>
    </div>
"""
```

处理器接收的原始内容会剥除各行共有的最小前导缩进，这符合大多数格式化排版（pretty-printing）的预期。

### 随编译器附带的标准带标签字面量 {#standard-tagged-literals-shipped-with-the-compiler}

| 标签      | 解析结果类型                      | 处理器源码模块        |
|-----------|-----------------------------------|-----------------------|
| `sql#`    | `SqlQuery<Params>`                | `core.tagged.sql`     |
| `rx#`     | `CompiledRegex`                   | `core.tagged.regex`   |
| `json#`   | `JsonValue`（已校验）             | `core.tagged.json`    |
| `uri#`    | `Uri`（符合 RFC 3986 校验）       | `core.tagged.uri`     |
| `time#`   | `Instant` / `Duration`（RFC 3339）| `core.tagged.time`    |
| `html#`   | `HtmlFragment`                    | `core.tagged.html`    |
| `css#`    | `CssRule`                         | `core.tagged.css`     |
| `shell#`  | `ShellCommand`（含转义处理）      | `core.tagged.shell`   |
| `path#`   | `Path`（已校验，不含 `..`）       | `core.tagged.path`    |
| `email#`  | `EmailAddress`（RFC 5322-lite）   | `core.tagged.email`   |
| `uuid#`   | `Uuid`                            | `core.tagged.uuid`    |
| `ipv4#`   | `Ipv4Addr`                        | `core.tagged.net`     |
| `ipv6#`   | `Ipv6Addr`                        | `core.tagged.net`     |
| `cidr#`   | `CidrBlock`                       | `core.tagged.net`     |
| `hex#`    | `Bytes`（十六进制解码）           | `core.tagged.bytes`   |
| `base64#` | `Bytes`（Base64 解码）            | `core.tagged.bytes`   |

每个标签的完整处理器源码都随附在 `core.tagged.*` 中。项目可以通过在更高优先级的作用域中定义同名标签处理器来替换标准实现；参见下文的**优先级解析**。

### 上下文需求 {#context-requirements}

带标签处理器可能需要额外的上下文：

- 纯文本校验（`rx#`、`email#`、`uuid#`）只需要 `AstAccess` + `CompileDiag`。
- 感知模式的处理器（对照类型化模式校验 `sql#`，或对照 JSON 模式校验 `json#`）需要 `Schema`。
- 读取外部资源的处理器（例如从磁盘加载模式的 `import#"..."` 处理器）需要 `BuildAssets`。

处理器的 `using [...]` 子句以与其他任何元函数相同的方式声明这些上下文需求。

## 带后缀字面量 {#suffixed-literals}

形式：`value_suffix`——紧跟下划线和标识符的数字字面量。该后缀指定了一个已注册的处理器。

### 注册处理器 {#registering-a-handler-1}

```verum
@suffixed_literal("px")
pub meta fn pixels(value: Literal, span: Span) -> TokenStream
    using [CompileDiag]
{
    match value {
        Literal.Int(n, _) => quote { Pixels(${lift(n)}) },
        Literal.Float(n, _) => {
            CompileDiag.emit_error(
                "pixels must be integral — use `.round() as Int` if necessary",
                span
            );
            TokenStream.empty()
        }
        _ => {
            CompileDiag.emit_error("px suffix requires a numeric literal", span);
            TokenStream.empty()
        }
    }
}
```

### 用法 {#usage-1}

```verum
let width: Pixels = 120_px;       // → Pixels(120)
let height: Pixels = 1080_px;     // → Pixels(1080)
let scale: Pixels = 1.5_px;       // 编译错误 —— 不是整数
```

### 标准带后缀字面量 {#standard-suffixed-literals}

单位字面量随附在 `core.units` 中：

| 后缀族       | 示例                                                | 类型                       |
|--------------|-----------------------------------------------------|----------------------------|
| 长度         | `120_px`, `2_cm`, `100_mm`, `10_m`, `2.4_km`        | `Length<UnitKind>`         |
| 时间         | `500_ms`, `30_s`, `5_min`, `2_h`, `7_days`          | `Duration<UnitKind>`       |
| 数据大小     | `1024_B`, `128_KiB`, `2_MiB`, `4_GiB`               | `DataSize<UnitKind>`       |
| 频率         | `100_Hz`, `2_kHz`, `5_MHz`, `3_GHz`                 | `Frequency<UnitKind>`      |
| 角度         | `90_deg`, `3.14_rad`, `100_gon`                     | `Angle<UnitKind>`          |
| 百分比/比率  | `50_pct`, `0.5_ratio`                               | `Percent` / `Ratio`        |
| 货币         | `100_usd`, `99.99_eur`, `150_gbp`                   | `Money<Currency>`          |

单位算术会经过类型检查：`2_km + 500_m` 是合法的，而 `2_km + 500_ms` 则是类型错误。完整的单位协议位于标准库的 `core.units` 章节。

### 感知精化类型的后缀处理器 {#refinement-aware-suffix-handlers}

后缀处理器还可以发出精化类型（refinement type）：

```verum
@suffixed_literal("port")
pub meta fn port_literal(v: Literal, span: Span) -> TokenStream
    using [CompileDiag]
{
    match v {
        Literal.Int(n, _) if n >= 1 && n <= 65535 => {
            quote { Port<{1..=65535}>.unchecked(${lift(n)}) }
        }
        Literal.Int(n, _) => {
            CompileDiag.emit_error(
                &f"port number {n} out of range [1, 65535]",
                span
            );
            TokenStream.empty()
        }
        _ => {
            CompileDiag.emit_error("port suffix requires an integer", span);
            TokenStream.empty()
        }
    }
}

// 用法：
let p = 8080_port;        // Port { 1 <= self && self <= 65535 }
let bad = 70000_port;     // 编译错误：超出范围
```

## 插值处理器 {#interpolation-handlers}

格式字面量——即以 `f"..."` 前缀或插值处理器前缀书写的字面量——可以交由自定义处理器解析，而不必使用默认格式化器。这正是 `log.info(level"message {x}")` 或 `assert(invariant"x > 0 && x < n")` 获得领域特定语义的方式。

### 注册处理器 {#registering-a-handler-2}

```verum
@interpolation_handler("sql")
pub meta fn sql_interpolation(parts: List<InterpPart>, span: Span)
    -> TokenStream
    using [AstAccess, CompileDiag]
{
    let mut sql_text = Text.new();
    let mut bind_exprs = List.new();

    for part in parts.iter() {
        match part {
            InterpPart.Literal(s) => sql_text.push_str(&s),
            InterpPart.Interpolated(expr) => {
                sql_text.push_str(&f" ?{bind_exprs.len()+1} ");
                bind_exprs.push(expr.clone());
            }
        }
    }

    let parsed = SqlParser.parse(&sql_text)?;
    quote {
        Database.execute_prepared(
            ${lift(parsed.to_canonical())},
            &[$[for e in bind_exprs { ${e}, }]]
        )
    }
}
```

### 用法 {#usage-2}

```verum
let id = 42;
let user = sql"SELECT * FROM users WHERE id = {id} AND active = true";
// 编译为预编译语句（prepared statement），其中 id 作为第一个参数绑定。
// 从构造上杜绝了 SQL 注入的可能。
```

### `InterpPart` {#interppart}

处理器接收一个片段列表：

```verum
type InterpPart is
    | Literal(Text)           // 花括号之间的一段纯文本
    | Interpolated(ExprAst);  // 单个 {expr} 分组中的内容
```

默认的 `f"..."` 处理器通过 `Display` 协议拼接各个片段；而自定义处理器可以对这些片段做任何处理。

### 常见插值处理器 {#common-interpolation-handlers}

| 前缀        | 用途                                                | 处理器源码模块           |
|-------------|-----------------------------------------------------|--------------------------|
| `f"..."`    | 默认格式化器 —— 对每个片段调用 `Display`            | `core.fmt`               |
| `sql"..."`  | 预编译 SQL；插值转换为绑定参数                      | `core.tagged.sql`        |
| `html"..."` | HTML；对插值进行 HTML 转义                          | `core.tagged.html`       |
| `shell"..."`| Shell 命令；对插值进行 Shell 转义                   | `core.tagged.shell`      |
| `log"..."`  | 带有提取字段的结构化日志记录                        | `core.tagged.log`        |
| `path"..."` | 路径；对插值进行路径转义                            | `core.tagged.path`       |

对安全性敏感的处理器（`sql`、`html`、`shell`、`path`）会在编译期自动执行转义。这正是插值处理器存在的首要原因——它们在构造层面上彻底消除了一整类注入漏洞。

## 上下文自适应字面量 {#context-adaptive-literals}

这是带标签/插值字面量与模式/上下文感知能力的组合。例如：`color#"red"` 在 `@ColorTheme(Dark)` 上下文与 `@ColorTheme(Light)` 上下文中的解析结果不同，会自动选取契合当前主题的色调。

```verum
@context_adaptive_literal("color")
pub meta fn color(content: Text, span: Span)
    -> TokenStream
    using [ProjectInfo, AstAccess, CompileDiag]
{
    // ProjectInfo 中的特性是布尔值 —— `is_feature_enabled`、
    // `enabled_features`、`default_features`。不存在键值查询，
    // 因此主题以特性开关的形式存在，未启用时则回退到默认主题，
    // 而不是报错。
    let dark = ProjectInfo.is_feature_enabled("dark_theme");
    let table = if dark { dark_palette() } else { light_palette() };

    match table.get(&content) {
        Maybe.Some(rgb) => quote { Color.new(${lift(rgb)}) },
        Maybe.None => {
            CompileDiag.emit_error(&f"no colour named `{content}` in theme", span);
            TokenStream.empty()
        }
    }
}
```

## 优先级解析 {#priority-resolution}

依赖图中的多个 cog 可能会为同一个标签或后缀定义处理器。编译器按确定性优先级进行解析：

1. **当前 cog 中的处理器**优先于导入的处理器。
2. 在导入中，**显式导入**（`mount core.tagged.sql;`）优先于传递性重导出。
3. 平局时按 cog 名称的字母顺序裁决，同时会以静态检查警告记录该冲突并列出双方名称。

项目可以通过在 `core.tagged.*` 下重导出某个处理器，或在 `verum.toml` 的 `[meta.tagged_literals]` 中列出它，使其成为整个 cog 范围的默认处理器。

## 安全属性 {#safety-attributes}

接受用户可控输入的插值处理器应当标注其安全级别。约定使用的属性如下：

| 属性                    | 含义                                                      |
|-------------------------|-----------------------------------------------------------|
| `@safe`                 | 默认值。处理器会对不安全输入进行转义或拒绝。              |
| `@unsafe`               | 处理器可能会原样输出传入内容。使用时触发警告。            |

未标注安全属性的处理器，若其自身仅进行纯字符串级转义则按 `@safe` 处理；若它会原样输出任何插值，则按 `@unsafe` 处理。对安全性要求严格的项目可以在 `verum.toml` 的 `[lint]` 下将缺失安全标注的警告提升为编译错误。

## 调试字面量 {#debugging-literals}

:::note{title="尚未实现"}

目前 `verum build` 和 `verum check` 均不接受 `--show-expansions` 标志——两者都会返回 `error: unexpected argument '--show-expansions' found`。下文描述的是计划中的工具行为。

:::

向 `verum build`（或 `verum check`）传入 `--show-expansions` 会输出构建中每个带标签字面量和插值字面量展开后的形式，从而让你看清处理器究竟生成了什么代码。

## 参见 {#see-also}

- **[带标签字面量（语言参考页）](/zh/docs/language/tagged-literals)** — 标准字面量集合的用户面向文档。
- **[宏种类](./macro-kinds)** — 字面量处理器如何融入四种宏形式。
- **[Token 流 API](./token-api)** — `InterpPart`、`Literal`、`Span`。
- **[编译模型](./compilation-model)** — 字面量展开在何时运行。
- **[诊断信息](./error-codes)** — 字面量处理器诊断的结构。
