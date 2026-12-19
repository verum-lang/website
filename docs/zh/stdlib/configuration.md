---
sidebar_position: 11
title: "configuration（配置子系统）"
description: "通用配置子系统——支持跨格式（TOML / YAML / JSON / INI / env）的解析、序列化、校验、转换、合并与插值。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/configuration"
canonicalSha256: "e4996773e2ccfa4c"
slug: "/zh/docs/stdlib/configuration"
---

# `core.configuration` — 通用配置子系统 {#core-configuration-universal-configuration-subsystem}

一个统一的接口层，用于在任意受支持格式下对配置进行解析、序列化、校验、转换、合并与插值。

## 架构概览 {#architecture-summary}

```
┌──────────────────────────────────────────────────────────┐
│ Layer 4 — 本模块：Configuration<T>::load*                │
├──────────────────────────────────────────────────────────┤
│ Layer 3 — schema, path, merge, env, convert              │
├──────────────────────────────────────────────────────────┤
│ Layer 2 — 格式协议与注册表、错误                         │
├──────────────────────────────────────────────────────────┤
│ Layer 1 — 格式适配器（TOML 与 JSON）                     │
├──────────────────────────────────────────────────────────┤
│ Layer 0 — 值层（ConfigValue ADT — 范畴枢纽）             │
└──────────────────────────────────────────────────────────┘
```

**范畴论定位**：本模块是 `ConfigValue` 上的**切片范畴（slice category）**，其对象为带类型的记录 `T`，其态射为保持精化约束的加载/保存适配器。`Configuration<T>` 类型是通用的闭包：任何可派生 `@derive(ConfigSchema)` 的 `T` 都能够以完全相同的调用点形式在所有已注册格式中自动加载与保存。

## 模块布局 {#layout}

| 文件 | 内容说明 |
|---|---|
| `mod.vr` | 重导出 + `Configuration<T>::load*` 用户 API |
| `value.vr` | `ConfigValue` 代数数据类型 — 面向所有格式的范畴枢纽 |
| `format.vr` | `ConfigFormat`、选项、能力描述与格式注册表 |
| `convert.vr` | `ConfigValue ↔ Verum 类型` 转换 |
| `error.vr` | `ConfigError` 错误分类体系 |
| `toml.vr` | TOML 解析器、写入器与配置适配器 |
| `json.vr` | 基于 `core.encoding.json` 构建的 JSON 适配器 |

## ConfigValue — 范畴枢纽 {#configvalue-the-categorical-hub}

```verum
// 每个变体均以 `Config` 为前缀，共有十四个变体：四种 TOML 日期/时间形态
// 分别作为独立分支，此外字节序列、时间间隔与带标签包装器也包含在该模型中。
public type ConfigValue is
      ConfigNull
    | ConfigBool(Bool)
    | ConfigInt(Int)
    | ConfigFloat(Float)
    | ConfigString(Text)
    | ConfigBytes(List<Byte>)
    | ConfigOffsetDateTime(Rfc3339Time)
    | ConfigLocalDateTime(Rfc3339Time)
    | ConfigLocalDate(Rfc3339Time)
    | ConfigLocalTime(Rfc3339Time)
    | ConfigDuration(Duration)
    | ConfigArray(List<ConfigValue>)
    | ConfigTable(Map<Text, ConfigValue>)
    | ConfigTagged(Text, Heap<ConfigValue>);
```

格式注册表会保留每一个已注册的适配器。`get_format` 按已注册的标识符进行查找，并返回指向同一适配器的句柄。路径与 MIME 检测采用大小写不敏感比较，并在释放注册表读锁后调用适配器。缺失的标识符、扩展名或 MIME 类型会返回 `Maybe.None`。重复注册相同的标识符将返回错误。

当前解释器在成功查找并调用适配器之后，当已注册的 `dyn ConfigFormat` 的最后一个共享所有者被销毁时，会报告一个错误。

适配器将源文本解析为 `ConfigValue`，并将受支持的值序列化回文本。调用方可以将一个适配器生成的值直接传递给另一个适配器。

## 格式协议与选项 {#format-protocol-and-options}

`ConfigFormat` 通过 `format_id()`、`display_name()`、`extensions()` 和 `mime_types()` 来标识适配器。其 `parse` 和 `stringify` 方法在文本与 `ConfigValue` 之间进行转换。对应的 `parse_with_options` 和 `stringify_with_options` 方法接收一个 `&ConfigFormatOptions` 参数。

`ConfigFormatOptions.payload` 是一个公开的 `ConfigValue`。`empty_options()` 构造一个空表。仅接受该默认值的适配器会调用 `options.require_empty(format_id)`。非空表或任何其他值会返回 `ConfigErrorKind.UnsupportedFeature`，并携带该格式标识符、零值源码坐标以及作为路径的 `Maybe.None`。

`capabilities()` 返回带有公开字段的 `FormatCapabilities`，调用方可在转换前检查这些字段。`default_capabilities()` 将 `has_null`、`has_heterogeneous_arrays` 和 `single_root` 设为 `true`。注释保留、字节序列、带偏移和本地日期时间、时间间隔、引用以及键顺序保留均默认为 `false`。每个适配器提供其编解码器所支持的能力集。

TOML 适配器将 `has_heterogeneous_arrays` 报告为 `true`。例如，`parse_table` 会按顺序将 `items = [1, true, "two"]` 读取为整数、布尔值和字符串。TOML 表使用 `Map`，因此 `preserves_key_order` 为 `false`。

TOML 写入器按排序顺序输出表名与键，并保留数组条目（包括表数组）的顺序。

JSON 适配器保留整数、浮点数、字符串、布尔值、null、数组和对象。其写入器对非有限浮点数返回 `InvalidNumber`，对字节序列、日期和时间间隔等值返回 `UnsupportedFeature`。格式错误的文档会携带 JSON 解析器的行号、列号与字节偏移量。

对于跨格式转换，`convert_value_to_text` 会应用目标格式所声明的能力。在 `LossPolicy.AcceptWithWarnings` 策略下，发往 JSON 的字节值会变成采用标准填充 Base64 字母表的字符串。返回的 `ConvertedDocument` 暴露 `text` 和 `warnings`。每条警告都会标明原始 `feature`、其 `coerced_to` 表示形式以及源文档中的 `path`。当目标格式无法直接表示该值时，使用 `LossPolicy.Reject` 可直接返回转换错误。

## 带类型的 `Configuration<T>` {#typed-configuration}

```verum
public type Configuration<T> is { value: T };

public fn load_str<T: ConfigSchema>(
    source: &Text,
    format: &Text,
) -> Result<Configuration<T>, ConfigError>;

public fn load_file<T: ConfigSchema>(
    path: &Text,
) -> Result<Configuration<T>, ConfigError>;  // 根据扩展名推断格式

public fn save_str<T: ConfigSchema>(
    config: &Configuration<T>,
    format: &Text,
) -> Result<Text, ConfigError>;

public fn save_file<T: ConfigSchema>(
    config: &Configuration<T>,
    path: &Text,
) -> Result<(), ConfigError>;
```

在任意记录类型上使用 `@derive(ConfigSchema)` 即可生成 `ConfigValue ↔ T` 的转换逻辑。精化类型在整个往返过程中都会得到保留：`port: Int { > 0 && < 65536 }` 会在加载时拒绝越界值，并返回一个结构化的 `ConfigError`，其 `kind` 为 `ConfigErrorKind.RefinementViolation`，`path` 携带字段路径，`message` 携带可读的错误原因。

## 错误分类体系 {#error-taxonomy}

`ConfigError` 携带报告该错误的格式、结构化错误类别以及消息文本。调用方可以直接读取每个字段。对于定位到源码中的错误，`line` 和 `column` 从 1 开始计数。`column` 统计从行首起算的 UTF-8 字节数。`byte_offset` 统计从文档开头起算的字节数，从 0 开始。

```verum
public type ConfigError is {
    public format_id: FormatId,
    public kind: ConfigErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
    public path: Maybe<Text>,
};
```

`config_err` 构造一个 `path` 为 `Maybe.None` 的错误。`with_path(error, path)` 返回带有该文档路径的错误，同时保留格式、错误类别、源码位置与消息。对于来自 JSON 的诊断信息，请使用 `format_id_json()`。`core.configuration.json.from_json_error` 可将解析器诊断信息转换为配置错误分类体系，并保留其报告的坐标和消息。

`FormatId` 接受 1–32 个 ASCII 字节：首字符必须是小写字母 `a`–`z`，其余字符可以是小写字母、数字、`_` 或 `-`。它是一个精化的 `Text`，具有显式的 `PartialEq`、`Eq`、`Hash` 和 `Debug` 实现。比较与哈希通过只读借用观察底层文本。相等的标识符与它们的文本载体具有相同的哈希值。调试格式化使用文本格式化器对标识符进行加引号和转义。

`kind` 标识具体的失败原因。

| 分组 | 类别 |
|---|---|
| 语法错误 | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| 结构错误 | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| 限制错误 | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| 带类型加载器 | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` |
| 引用错误 | `InvalidReference` `CircularReference` |
| 转换错误 | `LossyConversion` `UnsupportedFeature` |
| I/O 错误 | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## 合并与插值 {#merge-interpolation}

```verum
public fn merge(base: ConfigValue, overlay: ConfigValue) -> ConfigValue;
public fn interpolate(value: &mut ConfigValue, env: &Map<Text, Text>)
    -> Result<(), ConfigError>;
```

合并采用深度递归方式：`Table` 的键递归求并集，`Array` 由覆盖层直接替换，标量值由覆盖层胜出。插值会针对传入的环境变量映射展开 `${ENV_VAR}` / `${ENV_VAR:-default}` 语法。

## 实现状态 {#status}

| 文件 | 状态 |
|---|---|
| `mod.vr` | **undocumented** —— 完整的加载/保存接口 —— 尚无一致性测试套件 |
| `value.vr` | 十四种值变体 —— [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) |
| `format.vr` | 选项与能力字段已有可执行覆盖；注册表生命周期与初始化仍在验证中。[格式测试](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) |
| `convert.vr` | **unverified** —— ConfigValue ↔ T（含精化约束保留）—— [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) |
| `error.vr` | **regression-only** —— 完整错误分类体系 —— [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) |
| `toml.vr` | 嵌套表、表数组、有序写入、类型化错误与往返测试。[TOML 测试](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) |
| `json.vr` | 嵌套对象往返、标识符、错误坐标与不支持选项处理。[JSON 测试](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) |

## 组合示例 {#composition-example}

该函数用于转换包含与 JSON 兼容值的 TOML 文档。例如，`answer = 42` 会生成 `{"answer":42}`。若任一操作失败，调用方将收到对应的解析或序列化错误。

```verum
mount core.configuration.error.ConfigError;
mount core.configuration.format.ConfigFormat;
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn toml_to_json(source: &Text) -> Result<Text, ConfigError> {
    let value = toml_format().parse(source)?;
    json_format().stringify(&value)
}
```

使用 `core.base.env.vars()` 读取进程环境变量的快照。每次迭代产生一个包含名称及其值的 `(Text, Text)` 二元组。

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // 按你的合并策略将其折叠到你自己的覆盖层中
}
```

目前尚无现成的 `configuration.from_env::<T>()` 将该迭代器桥接为带类型的覆盖层，也没有将路径、解析和合并打包成单次调用的 `Configuration<T>::load*` 便捷接口。应用代码需要基于这些原语自行组装默认值、文件配置和环境变量覆盖层。

范畴论基础（`ConfigValue` 上的切片范畴）保证了这些组合满足结合律并保持单位元性质——将默认值、用户配置与环境变量配置合并的结果与分组方式无关。
