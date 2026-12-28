---
sidebar_position: 25
title: "标签字面量"
description: "领域类型字面量 —— sql#、json#、rx#、url#、d#、sh# 等。"
locale: "zh"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/zh/docs/language/tagged-literals"
---

# 标签字面量 {#tagged-literals}

Verum 的标签字面量会为字符串内容附加上领域标签，使编译器为其赋予领域类型（`SqlQuery`、`Regex`、`Uri`、`Json`、`ShellCommand` 等），而非普通的 `Text`。语法允许任何标识符作为标签，且编译器开箱即可识别约四十种内置标签。

其写法始终一致：

```verum
tag#"content"          // 单行 —— 处理转义序列
tag#"""content"""      // 原始多行 —— 不处理转义序列
```

:::warning{title="默认管线与独立宏展开管线中当前的校验与降级范围"}
默认 CLI 管线与独立宏展开管线对标签字面量的处理方式有所不同：

- **默认 CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）**：
  - **解析期结构检查（`verum_fast_parser`）** 仅针对 `json#`（检查合法的起始 JSON 记号以及成对匹配的 `{}` / `[]` / 引号）与 `sh#`（检查成对匹配的引号以及 `${...}` 之外不存在末尾反斜杠）运行。其他所有标签（`url#`、`ip#`、`d#`、`ver#`、`rx#`、`sql#` 等）均不经内容校验直接接受。
  - **类型检查（`verum_types`）** 会为每个可识别的标签赋予其名义类型（`Uri`、`IpAddr`、`DateTime`、`Version`、`Regex`、`SqlQuery`、`ShellCommand` 等），因此类型不匹配会被拒绝：

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    除 `json#` 与 `sh#` 之外，其他标签中格式错误的字面量主体不会被 `verum check` 拒绝：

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

  - **代码生成（`verum_vbc`）**：**`sh#"..."`** 会直接降级为 `core.shell.command.ShellCommand.new(...)`，并在 Tier 0 与 Tier 1 AOT 中均通过 `core.shell.escape.Escaper.posix` 对 `${expr}` 自动执行 POSIX 转义，同时支持显式的 `$unsafe{expr}` 拼接。其他标签字面量目前在运行时会降级为普通字符串常量。
- **`MacroExpansionPhase` + `LiteralRegistry`（`verum_compiler::api::compile_with_config`）**：
  内置标签（`d#`、`dur#`、`rx#`、`interval#`、`mat#`、`url#`/`uri#`、`email#`、`uuid#`/`guid#`、`json#`、`xml#`、`yaml#`/`yml#`、`sql#` 及方言标签，以及 `sh#`）的完整编译期内容解析器位于 `LiteralRegistry`（`crates/verum_compiler/src/literal_registry.rs`）中，并在 `MacroExpansionPhase` 处理 `LiteralKind::Tagged` 节点时运行。关于 `LiteralRegistry` API 与阶段架构，请参阅 **[字面量处理器](/zh/docs/language/meta/literal-handlers)**。

在 `sh#"..."` 之外的场景中，若运行时需要校验与领域方法，请通过各标准库类型自身的构造器（例如 `Regex.new`、`Url.parse` 或 `Uuid.parse`）来构造运行时领域对象。
:::

## 为什么使用标签字面量？ {#why-tagged-literals}

普通的 `Text` 无法向编译器传达其所承载字节的领域信息。标签字面量则附加了**领域标签**、**名义结果类型**以及（通过 `LiteralRegistry` 提供的）**编译期解析器**：

| 写法                                   | 名义类型（`verum_types`） | `LiteralRegistry` 解析器                   |
|----------------------------------------|----------------------------|--------------------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                     | JSON 解析器（+ 解析期结构检查）            |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                 | SQL 方言解析器                             |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                    | 正则表达式校验器                           |
| `url#"https://example.com/path"`       | `Uri`                      | URI 解析器（RFC 3986）                     |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                 | ISO-8601 解析器                            |
| `ip#"2001:db8::1"`                     | `IpAddr`                   | *（仅限类型；无内置解析器）*               |
| `ver#"1.2.3-rc.4"`                     | `Version`                  | *（仅限类型；无内置解析器）*               |

赋予不同的名义类型可在类型检查期间将领域字面量与无类型的 `Text` 区分开来，而 `LiteralRegistry` 则提供了在 `MacroExpansionPhase` 中使用的编译期解析器。

## 完整标签注册表 {#the-full-tag-registry}

解析器会将每个 `tag#"..."` / `tag#"""..."""` 源码字面量（使用 `LiteralKind::Contract` 的 `contract#` 除外）降级为 `LiteralKind::Composite`，并由 `verum_types` 赋予如下所示的名义类型（`crates/verum_types/src/infer/env.rs`）。未识别的标签会回退为 `Text`，除非由自定义的 `@tagged_literal` 声明进行处理。

### 数据交换 {#data-interchange}

```verum
json#"..."     → Json            // 解析期执行基本结构检查
json5#"..."    → Text            // 未在 Composite 类型表中匹配；回退为 Text
yaml#"..."     → Yaml            // 别名：yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` 会在解析期检查基本的 JSON 结构（合法的起始 JSON 记号以及成对匹配的花括号、方括号与引号），并在 `LiteralRegistry` 中执行完整的 JSON 解析：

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

`json5#` 能被词法分析器的标签语法识别，但解析器的 `Composite` 类型表未为其分配单独的名义类型，因此它会回退为 `Text`。需要名义类型与解析期结构检查时，请优先使用 `json#`。

### 查询语言 {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // 别名：graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` 目前会为 `sql#` 字面量分配非参数化的名义类型 `SqlQuery`。在 `LiteralRegistry` 中，SQL 解析器（`sql#`、`sql.postgres#`、`pg#`、`psql#`、`sql.sqlite#`、`sqlite#`、`sql.mysql#`、`mysql#`）会校验方言语法、统计 `${expr}` 参数槽位，并计算 64 位语句指纹。

### 模式匹配 {#pattern-matching}

```verum
rx#"..."       → Regex           // 别名：re#、regex#、regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // 别名：jsonpath#
```

`LiteralRegistry` 包含用于 `rx#` 与 `regex#` 的编译期正则表达式校验器（在 `MacroExpansionPhase` 中运行）。在默认 CLI 管线中，`rx#"..."` 仅赋予 `Regex` 类型，而不会校验或将该模式编译为运行时的 `Regex` 值——关于使用 `Regex.new(...)` 构造可执行模式，请参阅[实用指南 → 正则表达式](/zh/docs/cookbook/regex)与 [`text/regex`](/zh/docs/stdlib/text)。

:::danger{title="名义标签类型与 core/ 中的具体声明"}

由 `verum_types` 分配的多个标签类型属于符号名义名称，在 `core/` 中并没有与之对应的具体 `type` 声明：

- **已在 `core/` 中声明**：`Regex`、`GlobPattern`、`JsonPath`、`JsonValue`、`TomlValue`、`PathBuf`、`Url`、`IpAddr`、`Uuid`、`Time`、`Duration`、`Interval`、`Matrix`、`Vector`、`Tensor`、`SemVer` 以及 `ShellCommand`（注意 `core.net.http.Version` 是 HTTP 协议版本枚举，而非语义化版本类型）。
- **仅限名义类型（在 `core/` 中无具体 `type` 声明）**：`CsvData`、`CypherQuery`、`DateTime`、`Email`、`GraphQLQuery`、`HtmlTemplate`、`MimeType`、`SparqlQuery`、`SqlQuery`、`Timezone`、`Uri`、`Urn`、`XPathExpr`、`Xml`、`Yaml`、`CssStyles`、`CidrRange`、`MacAddr`、`Hostname`、`Base64`、`HexBytes`、`PercentEncoded`、`LuaScript`、`Assembly`、`GeoCoord`、`ChemicalFormula` 以及 `MusicNotation`。

此外，类型检查器还维护了两张独立的标签表：解析为 `LiteralKind::Composite` 的源码字面量（`crates/verum_types/src/infer/env.rs`）使用 `Uri`、`Json`、`Yaml`、`Xml`、`HtmlTemplate`、`CssStyles`、`Hostname`、`ChemicalFormula`、`MusicNotation` 与 `GeoCoord`；而面向 `LiteralKind::Tagged` 的 `infer_tagged_literal_type`（`crates/verum_types/src/infer/modules.rs`）则将这些标签映射为 `Url`、`JsonValue`、`YamlValue`、`XmlDocument`、`HtmlDocument`、`CssStylesheet`、`Host`、`Chemical`、`Musical` 与 `GeoPoint`（并将 `json5#` 映射为 `JsonValue`、将 `ratio#` 映射为 `Ratio`）。由于源码中的 `url#"..."` 走的是 `Composite` 路径，它的类型是 `Uri`，而非 `core.net.url.Url`。

与其他目前在运行时降级为普通字符串常量的标签不同，**`sh#"..."` 会直接降级为 `core.shell.command.ShellCommand`**（`ShellCommand.new(...)`），并在 Tier 0 与 Tier 1 AOT 中均通过 `Escaper.posix` 对 `${expr}` 自动执行 POSIX 转义，同时支持显式不转义的 `$unsafe{expr}` 拼接（参见[脚本模式 → `sh#` 字面量](/zh/docs/getting-started/script-mode#top-level-statements)）。在可执行代码中涉及其他领域时，请通过各标准库类型自身的构造器（`Regex.new`、`Url.parse`、`Uuid.parse` 等）来构造值。
:::

### 标识符 {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986（infer_tagged_literal_type 中为 `Url`）
uri#"..."      → Uri             // 通用 URI（infer_tagged_literal_type 中为 `Url`）
email#"..."    → Email           // 别名：mail#
path#"..."     → PathBuf         // 文件系统路径
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // 别名：guid#
urn#"..."      → Urn
```

### 时序 {#temporal}

```verum
d#"2026-04-17"                → DateTime   // 别名：date#、datetime#、dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // 别名：duration#
tz#"Europe/Warsaw"            → Timezone   // 别名：timezone#
```

所有 `d#`、`date#`、`datetime#` 与 `dt#` 字面量都会赋予名义类型 `DateTime`；请分别使用 `time#` 表示 `Time`、`dur#`/`duration#` 表示 `Duration`、`tz#`/`timezone#` 表示 `Timezone`。

### 网络 {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 或 v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // infer_tagged_literal_type 中为 `Host`
```

### 版本与编码 {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // 别名：semver#、version#
b64#"SGVsbG8="                → Base64     // 别名：base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // 别名：percent#
```

### 结构化数据 {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // 别名：matrix#
vec#"1, 2, 3"                 → Vector     // 别名：vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // infer_tagged_literal_type 中为 `Ratio`
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### 代码与脚本 {#code-script}

```verum
sh#"..."                      → ShellCommand  // 别名：shell#、bash#；POSIX 转义 `${expr}` + `$unsafe{expr}`
css#"..."                     → CssStyles     // 别名：style#（infer_tagged_literal_type 中为 `CssStylesheet`）
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // 形式化规范字面量（`LiteralKind::Contract`）
```

### 科学领域 {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // 别名：chemical#、formula#
music#"C major"               → MusicNotation    // 别名：note#、melody#
geo#"40.7128,-74.0060"        → GeoCoord         // infer_tagged_literal_type 中为 `GeoPoint`
```

## 插值：标签字面量中的 `${expr}` {#interpolation-expr-inside-tagged-literals}

标签字面量支持使用 `${expr}` 进行表达式插值——单个 `$` 按字面处理。

在 `sh#"..."` 中，VBC 代码生成器会在 Tier 0 与 Tier 1 AOT 下直接降级 `${expr}` 拼接，通过 `core.shell.escape.Escaper.posix` 转义每一个插值结果（同时可用 `$unsafe{expr}` 显式进行不转义拼接）：

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

在 `sql#` 与 `json#` 中，`${expr}` 为领域解析器标记参数或值拼接位置：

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

需要注意，`sql#` 的参数槽位提取运行在 `LiteralRegistry`（`MacroExpansionPhase`）中，而在默认 CLI 管线中目前只有 `sh#` 执行完整的 `${expr}` 运行时降级。

## 单引号与三引号 {#single-vs-triple-quotes}

| 形式                 | 是否转义 | 是否支持多行 | 闭合引号规则                                                                |
|----------------------|----------|--------------|-----------------------------------------------------------------------------|
| `tag#"..."`          | 是       | 否           | `"` 闭合字面量；内部引号使用 `\"` 转义                                      |
| `tag#"""..."""`      | 否       | 是           | 内嵌的 `"` 与 `""` 按字面处理；连续 `N >= 3` 个 `"` 会闭合，并保留末尾 `N - 3` 个字面引号 |

三引号中的内容是**原始文本**——不处理 `\n`、`\t` 等转义。内容中单独的 `"` 与双引号 `""` 无需转义；连续三个或更多个 `"` 会闭合该字面量，并在内容末尾保留 `N - 3` 个引号：

```verum
let quoted = rx#""""bar"""";    // 模式为 "bar"（4 个闭合引号 -> 1 个字面 " + """）
```

插值（`${expr}`）在单引号与三引号形式中均可用。

## 自定义标签 {#custom-tags}

用户自定义标签字面量处理器通过将 `@tagged_literal("tag")` 附加到带显式返回类型的单参数 `meta fn` 上来声明：

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // 在编译期解析 KDL，并发出构造 KdlDoc 的记号
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

在第一遍（`MetaRegistryPhase`）期间强制执行的规则：

1. 处理器**必须**在 `meta fn` 上标注 `@tagged_literal("tag")`。
2. 它**必须**恰好接收一个参数（字面量内容），并声明显式返回类型。
3. 校验错误通过 `CompileDiag.emit_error(...)`（或在表达式位置通过 `@error(...)`）报告。

关于完整的注册与分派状态（`ParsedLiteral::Custom` 与内置 `LiteralRegistry` 解析器），请参阅 **[字面量处理器](/zh/docs/language/meta/literal-handlers)**。

## 类型系统中的标签字面量 {#tagged-literals-in-the-type-system}

标签字面量的名义类型可与精化类型及 `const` 声明组合使用：

```verum
// 带精化的值：
let even: Int { self % 2 == 0 } = 42;

// 带有其名义类型的标签字面量：
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## 与 `@verify` 的交互 {#interaction-with-verify}

当验证针对正则表达式进行匹配的代码时，请使用 `Regex.new(...)` 构造已编译的 `Regex` 并调用 `.is_match(text)`（`Text.matches` 是子串迭代器，而非正则谓词）：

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

## 语法 {#grammar}

摘自[语法参考](/zh/docs/reference/grammar-ebnf)：

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## 另请参阅 {#see-also}

- **[语法](/zh/docs/language/syntax#tagged-literals)** —— 词法表层。
- **[字面量处理器](/zh/docs/language/meta/literal-handlers)** —— `LiteralRegistry`、`@tagged_literal` 与 `@interpolation_handler`。
- **[元编程](/zh/docs/language/meta/overview)** —— 编译期编程与多遍注册。
- **[`text/regex`](/zh/docs/stdlib/text)** —— `Regex` API。
- **[安全性](/zh/docs/guides/security)** —— 安全插值与注入防御。
