---
title: 解析与验证 JSON
description: 将运行期文本解析为 JsonValue、验证应用字段并构建 JSON 输出。
locale: "zh"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/zh/docs/cookbook/json"
---

# 解析与验证 JSON {#parse-and-validate-json}

`core.encoding.json` 将运行期文本解析为 `JsonValue`——一棵由 null、布尔值、数字、字符串、数组和对象构成的显式树结构。通过检查你所需的字段，将该树解码为你的应用记录。

`parse` 和 `parse_strict` 并不是泛型反序列化器。它们既不接受类型参数，也不会因为类型标注就返回你的记录类型。`Serialize` 和 `Deserialize` 协议描述的是另一套独立的序列化接口；为类型派生它们并不会把 `json.parse(&text)` 变成记录转换。

## 快速开始 {#quick-start}

在字节大小上限内严格解析 JSON，通过 `stringify` 确认往返序列化结果，并验证重复的对象键会被拒绝：

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Duplicate keys are rejected by parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## 解析文档 {#parse-a-document}

当输入契约要求限制文档大小并拒绝重复的对象键时，请使用 `parse_strict`：

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

该字节上限统计的是整个 UTF-8 源文本的字节数，包含空白字符和转义序列。解析器会在构造 JSON 字符串与容器之前拒绝超大的文档。不过，这无法限制输入层在向其提供 `Text` 之前所做的内存分配。

重复键检测会在每个对象内部比较解码后的键名。例如，`{"name": 1, "\u006eame": 2}` 会被拒绝；而在两个兄弟对象中使用相同的键名则是允许的。嵌套对象同样会被检查。两个完整文档解析入口均会拒绝尾部多余内容、注释以及尾随逗号。

兼容性入口 `parse(source: &Text)` 没有由调用方指定的文档字节上限，并且对于重复键会保留最后一个值。`decode` 具有相同的行为。所有这些入口都保留了实现本身的嵌套深度、字符串长度和集合大小限制。

对于以 `&[Byte]` 形式到达的有界传输输入，请使用 `decode_bytes_strict(bytes, max_bytes)`——它会在原始字节位置拒绝无效的 UTF-8，强制执行 `max_bytes` 上限，并拒绝解码后的重复对象键。你也可以在调用 `parse_strict` 之前，先使用 `Text.from_utf8(bytes)` 预先校验 UTF-8。相比之下，`decode_bytes` 使用有损 UTF-8 转换并调用兼容性解析器。

## 显式解码类型化记录 {#decode-a-typed-record-explicitly}

下面的解码器要求 `host` 为字符串，且 `port` 为 1 到 65535 之间的整数。它将语法错误与模式（schema）错误区分开来。本示例会忽略额外的对象字段；如果你的输入契约禁止多余字段，请添加允许键检查。

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

例如，`{"host":"localhost","port":8080}` 符合预期结构。`{"host":"localhost","port":"8080"}` 会在整数检查阶段失败，而缺少 `port` 则会产生另一条模式错误。范围校验属于 `parse_config` 的职责；JSON 解析器并不了解应用程序的端口规则。

请在你的解码器中自行决定默认值、重命名键、嵌套记录以及未知字段的处理方式。仅凭一次成功的 JSON 解析并不会确立任何此类策略。

## 读取动态值 {#read-dynamic-values}

当值的结构是在运行期决定的时，请将其保留为 `JsonValue`。各个访问器返回 `Maybe`（`is_null()` 返回 `Bool`），使你能够显式处理缺失值或类型不匹配的值：

| 访问器 | 返回值 |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`；仅匹配整数变体 |
| `as_float()` | `Maybe<Float>`；也会转换整数变体 |
| `as_string()` | `Maybe<Text>`；克隆字符串载荷 |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

模块还导出了可变访问器 `as_array_mut()` 和 `as_object_mut()`，以及 `Map<Text, JsonValue>` 的别名 `JsonMap`。

`core.base.data.parse_json(input: Text)` 是另一个独立的解析器，返回 `Result<Data, DataError>`。`Data` 与 `JsonValue` 拥有不同的变体和访问器。JSON 解析器不提供类似 `Data.try_into<User>()` 的记录转换；请使用上文的显式解码方法或单独实现的反序列化器。

## 构建 JSON 输出 {#build-json-output}

构造一个 `JsonValue` 并将其传给 `stringify`、`encode`（`stringify` 的别名）或 `stringify_pretty`。沿用上面的 `ServerConfig`：

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

构造器 `json_null`、`json_bool`、`json_int`、`json_float`、`json_string`、`json_array` 和 `json_object` 分别包装对应的值变体。`json_number` 是浮点数构造器的别名。

两个序列化函数都会返回完整的 `Text`。美化打印使用固定的两个空格缩进；没有传入写入器接收端（writer-sink）或格式化选项的参数。请通过你选用的 I/O API 将返回的文本写出。

## 处理解析器错误 {#handle-parser-errors}

`JsonError` 是一个记录类型。你可以读取它的 `line`、`column`、`byte_offset` 和 `message` 字段以输出诊断信息，或匹配 `kind` 以实现特定策略。行号和列号均从 1 开始计数（其中列号按源文本字节数计算），而 `byte_offset` 则从输入起始处以 0 为起点计数。

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

严格解析器在共享的语法与限制错误之外，增加了以下错误类型：

| 类型 | 含义 |
|---|---|
| `DuplicateKey` | 解码后的对象键在同一对象内重复出现 |
| `DocumentTooLarge` | 源文本字节长度超过 `max_bytes` |
| `InvalidLimit` | `max_bytes` 为负数 |

空文档仍会解析失败。零字节上限不允许任何非空 JSON 文档通过。诸如缺少应用字段之类的模式错误由解码器负责处理（正如上面的 `ConfigError.Schema`），它们不属于 `JsonErrorKind` 变体。

## 处理 JSON Lines {#process-json-lines}

解析会构造一棵完整的值树。该模块中没有基于事件的 JSON 解析器或流式序列化器。对于 JSON Lines，请在输入层对每一整行进行分帧和长度限制，然后每次解析一行：

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

请根据你的文件格式要求处理空行。每条被接受的行都会生成一个 `JsonValue`，之后再应用你的记录解码器。逐行解析限制了传给解析器的文档大小，但输入读取器本身同样需要自己的行长度限制。

`parse_value` 接收后面跟有更多输入的前导值。它的结果不包含已消耗字节数或游标位置，因此不提供增量流分帧能力。

## 表示细节 {#representation-details}

- **内存：** 解析得到的字符串拥有 `Text` 存储的所有权；数组和对象拥有 `List` 和 `Map` 存储的所有权。请勿假定零分配解析。
- **数字：** `JsonInt` 存储 `Int`；小数或指数形式使用 `JsonFloat`。超出 `Int` 范围的整数字面量会回退为浮点数，这可能丢失精度。请显式校验精确的数值要求。
- **浮点数输出：** JSON 没有 `NaN` 或无穷大值。请在序列化前校验有限性；对于此类值，`stringify` 会直接返回 `Text` 而不会返回错误结果。
- **对象键顺序：** 序列化遵循 map 的迭代顺序，不会对键进行排序。切勿将普通 `stringify` 的输出当作用于数字签名的规范化（canonical）JSON。

这些运行期 API 定义于 [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)。[带标签字面量](/zh/docs/language/tagged-literals)使用独立的编译器路径；解析运行期 `Text` 时不会运行它们的编译期校验。

## 延伸阅读 {#see-also}

- [编码参考](/zh/docs/stdlib/encoding) — JSON 值、入口函数及其他数据格式。
- [基础库](/zh/docs/stdlib/base) — 独立的 `Data`、`Serialize` 与 `Deserialize` 接口。
- [文本辅助工具](/zh/docs/stdlib/text) — 文本与 UTF-8 转换。
