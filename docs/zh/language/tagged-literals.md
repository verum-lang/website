---
sidebar_position: 25
title: "标签字面量"
description: "编译期校验的字面量 —— sql#、json#、rx#、url#、d# 等。"
locale: "zh"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/zh/docs/language/tagged-literals"
---

# 标签字面量 {#tagged-literals}

Verum 的标签字面量是连接字节串与强类型、编译期校验值的桥梁。语法允许任何标识符作为标签；编译器开箱即可识别约四十种标签，并生成真实的类型（`SqlQuery`、`Regex`、`Uri` 等），而非 `Text`。

其写法始终一致：

```verum
tag#"content"          // 单行 —— 处理转义序列
tag#"""content"""      // 原始多行 —— 不处理转义序列
```

编译器在解析期会为每个标签字面量赋予其各自的**类型**——这一半机制已经可用，并且对于捕获将 `Uri` 用在需要 `Int` 的场景这类错误至关重要。

:::warning{title="字面量内容尚未经过校验"}
明显无效的内容目前会被**所有**标签接受。完整的探针包含三个文件，并随本说明一同给出，以便你自行复测：

```verum
// bad.vr —— 下方每个字面量对于其标签而言都是无意义的无效内容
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

`verum check bad.vr` 退出码为 **0**，没有任何诊断信息。将每个字面量替换为格式正确的内容后，退出码同样为 0，这本身并不能证明什么——一个忽略该文件的检查器也会返回两次 0。因此该探针还包含第三个**必须**失败的文件：

```verum
// mustfail.vr —— 对照组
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

该对照组起到两个作用：它证明检查器确实读取了这个文件，同时也证明标签确实赋予了字面量特定的类型——`Uri`，而非 `Text`。类型已经分配，只是内容本身未被检查。因此，格式错误的字面量目前不会引发编译错误；请在使用该值的位置做好失败处理。
:::

## 为什么使用标签字面量？ {#why-tagged-literals}

普通的 `Text` 无法向编译器传达其所承载字节的结构形状。标签字面量则附加了**语法**与**结果类型**：

| 写法                                   | 得到类型           | 校验器                         |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | 宽松 JSON5 解析器              |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | SQL 语法                       |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | 正则表达式编译器               |
| `url#"https://example.com/path"`       | `Uri`              | URL 解析器（RFC 3986）         |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | ISO-8601 解析器                |
| `ip#"2001:db8::1"`                     | `IpAddr`           | IPv4/IPv6 解析器               |
| `ver#"1.2.3-rc.4"`                     | `Version`          | 语义化版本解析器               |

关键特性在于：格式错误的值在 Verum 程序中**无法存在**。校验器会在任何代码生成之前运行。

## 完整标签注册表 {#the-full-tag-registry}

语法按类别对标签进行分组。下方列出的所有类别均被编译器接受；自定义标签则会回退至用户定义的宏。

### 数据交换 {#data-interchange}

结果类型通过在需要 `Int` 的位置传入各字面量并读取编译器报告的类型来验证：

```verum
json#"..."     → Json
json5#"..."    → Text            // 不是独立类型 —— 见下文
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` 是一个特例：它生成普通的 `Text`，因此仅在拼写上是别名，不具备其他标签所提供的类型约束。如果你希望获得类型检查器的帮助，请使用 `json#`。

`json#` 实现了**宽松**语法——接近于 JSON5：

```verum
let cfg = json#"""
    {
        name: "verum",       // 无引号键名
        features: [
            "refinement",
            "dependent",     // 允许尾随逗号
        ],
        /* 允许块注释 */
        quoted_ok: 'single quotes too',
    }
""";
```

上方的宽松语法示例展示了该标签的设计用途；如本页顶部的警告所示，目前字面量内容尚未按该语法进行实际检查，因此完全不是 JSON 的内容也能通过编译。

### 查询语言 {#query-languages}

```verum
sql#"..."      → SqlQuery        // 带常见扩展的 SQL-92
gql#"..."      → GraphQLDoc      // 别名：graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

SQL 字面量参与*结构化查询类型检查*：编译器根据查询中的绑定变量推导出参数类型以及结果行结构。

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### 模式匹配 {#pattern-matching}

```verum
rx#"..."       → Regex           // 别名：re#、regex#
glob#"..."     → GlobPattern     // shell 风格通配符
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

正则表达式字面量在编译期进行校验。它们**不会**被编译为真正的正则对象——请参阅 [cookbook/regex](/zh/docs/cookbook/regex) 上的危险提示框，其中实测了 `rx#"..."` 目前的实际行为。其公共 API 位于 [`text/regex`](/zh/docs/stdlib/text)。

:::danger{title="本页中的十八种形式里有十种指向了不存在的类型"}

对 `core/` 中声明的每个类型进行普查（剔除注释，以免将注释中的名称误认为声明）：

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nothing
```

缺失的类型：`csv` → `CsvData`、`cypher` → `CypherQuery`、**`d`/`date` → `DateTime`**、`email` → `Email`、`gql` → `GraphQLQuery`、`mime` → `MimeType`、`sparql` → `SparqlQuery`、`sql` → `SqlQuery`、`urn` → `Urn`、`xpath` → `XPathExpr`。

存在且可作为类型使用的有：`Regex`、`GlobPattern`、`JsonPath`、`JsonValue`、`PathBuf`、`Url`、`Uuid`、`Duration` 以及 `ShellCommand`。与其他目前在运行时仅存储普通字符串、导致方法调用分派到 `Text` 的标签不同，**`sh#"..."` 会直接降级为 `core.shell.command.ShellCommand`**（`ShellCommand.new(...)`），并在 Tier 0 与 Tier 1 AOT 下均通过 `Escaper.posix` 自动对 `${expr}` 执行 POSIX 转义，同时支持显式不转义的 `$unsafe{expr}` 拼接（参见[脚本模式 → `sh#` 字面量](/zh/docs/getting-started/script-mode#top-level-statements)）。其余标签当前的普通字符串行为详见正则表达式页面。

编译器的两半部分对 `url#` 也存在分歧：一张表写着 `Url`，另一张表写着 `Uri`，而 `Uri` 在任何地方都没有声明——检查器会在一个根本不存在的类型上报告“缺少类型 `Uri` 的方法”。

除 `sh#"..."` 外，请将下方标签注册表视为预期设计界面，并在运行代码时通过各类型自身的构造器来构造带类型的值。
:::

### 标识符 {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // 通用 URI（URL 的超集）
email#"..."    → EmailAddress    // RFC 5321 本地部分+域名
path#"..."     → Path            // 文件系统路径，平台感知
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### 时序 {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

别名：`date#`、`time#`、`datetime#`。编译器通过检查内容来消除 `d#"..."` 的歧义——无需显式指定种类。

### 网络 {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 或 v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### 版本与编码 {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // 别名：semver#
b64#"SGVsbG8="                → Bytes         // 经 base64 校验
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // 百分号编码 → Text
```

### 结构化数据 {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // 行主序矩阵
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### 代码与脚本 {#code-script}

```verum
sh#"..."                      → ShellCommand  // POSIX 转义 `${expr}` + `$unsafe{expr}` 拼接
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // 形式化规范
```

### 科学领域 {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## 插值：标签字面量中的 `${expr}` {#interpolation-expr-inside-tagged-literals}

标签字面量支持具备**捕获安全**替换语义的表达式插值。转义标记始终是 `${expr}`——单个 `$` 按字面处理。

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

生成的 SQL 是**参数化**的——不会发生字符串拼接。`${table}` 会被 SQL 校验器解释为标识符位置；`${id}` 则被推导为参数。这正是标签字面量消除注入风险的方式：由校验器而非程序员决定何处拼接是安全的。

对于 JSON：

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

JSON 校验器要求 `${...}` 拼接出现在期望 JSON 值的位置；将原始字节拼接到键位置属于错误：

```verum
// 错误：${user.field_name} 出现在 JSON 键位置
let bad = json#"{\"${user.field_name}\": 1}";
```

## 单引号与三引号 {#single-vs-triple-quotes}

| 形式                 | 是否转义 | 是否支持多行 | `"""` 的双写规则        |
|----------------------|----------|--------------|-------------------------|
| `tag#"..."`          | 是       | 否           | 不适用                  |
| `tag#"""..."""`      | 否       | 是           | `""""..."""" `          |

三引号中的内容是**原始文本**——不处理 `\n`、`\t` 等转义。唯一的转义是四引号规则：内容中的 `"""` 写作 `""""`。

```verum
let literal = rx#""""bar"""";   // 匹配字符串 bar""" 的正则表达式
```

插值（`${expr}`）在单引号与三引号形式中均可用。

## 自定义标签 {#custom-tags}

标签注册表对编译器内置校验器是封闭的，但对用户代码是开放的。当某个用户定义的宏（`meta fn foo`）的名称与未知标签匹配时，它会在解析期拦截该字面量：

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // 在编译期解析 KDL，生成 KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

自定义标签规则：

1. 该宏**必须**声明为 `meta fn` 并返回 `TokenStream`。
2. 宏名即标签名。
3. 宏体以 `tt`（标记树——封装后的原始 UTF-8 字节）接收字面量内容。
4. 校验错误通过 `@error(...)` 报告；编译将以该宏的诊断信息中止。

## 类型系统中的标签字面量 {#tagged-literals-in-the-type-system}

标签字面量的结果类型可与完整的类型系统交互：

```verum
// 带精化的标签字面量：
let even: Int { self % 2 == 0 } = 42;

// 带编译期长度精化的正则表达式：
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// 处于 const 上下文中的标签字面量：
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

对结果的精化检查在校验之后进行。

## 与 `@verify` 的交互 {#interaction-with-verify}

标签字面量对于经过 SMT 验证的代码尤为有用：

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

正则表达式在验证期仅编译一次。SMT 引擎针对模式集合进行推理，而非针对任意字符串。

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

- **[语法](/zh/docs/language/syntax#tagged-literals)** —— 词法注册表。
- **[元编程](/zh/docs/language/meta/overview)** —— 定义自定义标签。
- **[`text/regex`](/zh/docs/stdlib/text)** —— `Regex` API。
- **[安全性](/zh/docs/guides/security)** —— 将标签字面量作为防御注入攻击的手段。
