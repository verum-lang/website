---
sidebar_position: 11
title: "configuration（配置子系统）"
description: "格式无关的配置子系统 —— ConfigValue 模型、FormatRegistry、TOML 与 JSON 适配器、带能力校验的跨格式转换以及 ConfigError 错误分类体系。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/zh/docs/stdlib/configuration"
---

# `core.configuration` — 通用配置子系统 {#core-configuration-universal-configuration-subsystem}

通过共享的 `ConfigValue` 表示，在所有已注册格式之间提供统一的配置文档解析、序列化与转换接口。

## 架构概览 {#architecture-summary}

```text
┌───────────────────────────────────────────────────────────────────┐
│ Layer 3 — entry points: load_text, dump_text, convert, registry   │
├───────────────────────────────────────────────────────────────────┤
│ Layer 2 — format protocol + registry, conversion, error taxonomy  │
├───────────────────────────────────────────────────────────────────┤
│ Layer 1 — built-in format adapters (TOML and JSON)                │
├───────────────────────────────────────────────────────────────────┤
│ Layer 0 — value (ConfigValue ADT — universal hub)                 │
└───────────────────────────────────────────────────────────────────┘
```

每种配置格式都实现 `ConfigFormat`，负责将文本解析为 `ConfigValue` 并将 `ConfigValue` 序列化回文本。任意两种格式之间的转换均经由 `ConfigValue` 组合完成，并依据目标格式声明的 `FormatCapabilities` 进行校验。

## 模块布局 {#layout}

| 文件 | 内容 |
|---|---|
| `mod.vr` | 重导出、`builtin_registry`、`load_text`、`load_text_for_path`、`dump_text`、`convert` |
| `value.vr` | `ConfigValue` 代数数据类型、谓词（`is_*`）、访问器（`as_*`）、`type_name`、构造辅助函数 |
| `format.vr` | `ConfigFormat`、`ConfigFormatOptions`、`FormatCapabilities`、`FormatRegistry` |
| `convert.vr` | `LossPolicy`、`ConversionWarning`、`ConvertedDocument`、`convert_value_to_text`、`convert_text`、`validate_conversion` |
| `error.vr` | `FormatId`、`ConfigError`、`ConfigErrorKind`、`ConfigErrorCategory`、`config_err`、`with_path`、`category` |
| `toml.vr` | TOML 1.0 解析器（`parse`、`parse_table`）、写入器（`stringify`、`stringify_pretty`）以及 `TomlFormat` 适配器 |
| `json.vr` | 基于 `core.encoding.json` 构建的 JSON 适配器（`JsonFormat`、`to_config_value`、`from_config_value`、`from_json_error`） |

## `ConfigValue` — 范畴论枢纽 {#configvalue-the-categorical-hub}

```verum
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

`core.configuration.value` 还提供类型谓词（`is_null`、`is_bool`、`is_int`、`is_float`、`is_number`、`is_string`、`is_bytes`、`is_datetime`、`is_duration`、`is_array`、`is_table`、`is_tagged`）、返回 `Maybe` 的访问器（`as_bool`、`as_int`、`as_float`、`as_string`、`as_bytes`、`as_array`、`as_table`）、`type_name` 以及便捷构造函数（`null`、`bool_v`、`int_v`、`float_v`、`string_v`、`array_v`、`table_v`、`empty_table`、`empty_array`）。

`FormatRegistry` 通过 `Shared<dyn ConfigFormat>` 保存每个已注册的适配器。`get_format` 按已注册标识符查找并返回指向同一适配器的句柄。按路径、扩展名与 MIME 类型的检测（`detect_by_path`、`detect_by_extension`、`detect_by_mime`）均忽略大小写，并在释放注册表读锁后再调用适配器。缺少标识符、扩展名或 MIME 类型时返回 `Maybe.None`。重复注册同一标识符会返回 `Result.Err`。

目前在解释器中，当成功完成查找与适配器调用后，销毁已注册 `dyn ConfigFormat` 的最后一个共享所有者时会报告错误。

适配器将源文本解析为 `ConfigValue`，并将支持的值序列化回文本。调用方可以将一个适配器产生的值直接传递给另一个适配器。

## 格式协议与选项 {#format-protocol-and-options}

`ConfigFormat` 扩展自 `Send + Sync`，通过 `format_id()`、`display_name()`、`extensions()` 和 `mime_types()` 标识适配器。其 `parse` 与 `stringify` 方法在文本与 `ConfigValue` 之间转换，对应的 `parse_with_options` 与 `stringify_with_options` 方法额外接收一个 `&ConfigFormatOptions` 参数。

`ConfigFormatOptions.payload` 是公开的 `ConfigValue`。`empty_options()` 构造一个空表。仅接受此默认值的适配器会调用 `options.require_empty(format_id)`；传入非空表或其他任意值会返回 `ConfigErrorKind.UnsupportedFeature`，并携带该格式标识符、零源位置坐标及 `Maybe.None` 路径。

`capabilities()` 返回带公开字段的 `FormatCapabilities`，调用方可在转换前进行检查。`default_capabilities()` 将 `has_null`、`has_heterogeneous_arrays` 和 `single_root` 设为 `true`，而注释保留、字节数组、带偏移量与本地日期时间、时长、引用以及键顺序保留默认均为 `false`。各适配器按其编解码器的能力返回相应配置。

TOML 适配器（`toml_format()`）将 `has_heterogeneous_arrays` 报告为 `true`。例如，`parse_table` 会按顺序将 `items = [1, true, "two"]` 解析为整数、布尔值和字符串。TOML 表采用 `Map` 存储，因此 `preserves_key_order` 为 `false`。TOML 写入器会按排序顺序输出表名与键，并保留数组条目（包括表数组）的顺序。

JSON 适配器（`json_format()`）保留整数、浮点数、字符串、布尔值、null、数组与对象。其写入器对非有限浮点数返回 `ConfigErrorKind.InvalidNumber`，对字节数组、日期和时长等值返回 `ConfigErrorKind.UnsupportedFeature`。格式错误的文档会携带 JSON 解析器报告的行号、列号与字节偏移量。

跨格式转换时，`convert_value_to_text` 与 `convert_text` 会遵循目标格式声明的能力（`validate_conversion(value, dst_caps)` 可在不生成输出的情况下列出将会丢失的特性）。使用 `LossPolicy.AcceptWithWarnings` 时，面向 JSON 的字节值会转换为标准带填充 Base64 字母表的字符串。返回的 `ConvertedDocument` 暴露 `text` 和 `warnings`，每条 `ConversionWarning` 都指明原始 `feature`、转换后的表示 `coerced_to` 以及源文档中的 `path`。若希望在目标格式无法直接表示某值时返回 `ConfigErrorKind.LossyConversion` 错误，请使用 `LossPolicy.Reject`；若希望静默转换，请使用 `LossPolicy.Accept`。

## 顶层入口点 {#top-level-entry-points}

`core.configuration` 导出一个惰性初始化的内置注册表（`builtin_registry()`，预装了 TOML 和 JSON 适配器）以及四个便捷函数：

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

实现 `ConfigFormat` 的自定义适配器可通过 `register_format` 注册到 `registry_new()` 创建的私有注册表或 `builtin_registry()` 中。

## 错误分类体系 {#error-taxonomy}

`ConfigError` 携带报错格式、结构化错误种类及错误消息，调用方可直接读取各个字段。对于带源码位置的错误，`line` 与 `column` 均从 1 开始计数，`column` 按自当前行首起的 UTF-8 字节计数，`byte_offset` 按自文档起始位置起的 0 起始字节计数。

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

`config_err` 构造一个 `path` 为 `Maybe.None` 的错误。`with_path(error, path)` 返回附带该文档路径的新错误，同时保留格式、种类、源位置和消息。`config_error_kind_name(&kind)` 返回规范的变体名，`category(&kind)` 将每个 `ConfigErrorKind` 映射至五级 `ConfigErrorCategory`（`EcClient`、`EcUpstream`、`EcResource`、`EcConversion`、`EcInternal`）。

`core.configuration.error` 提供规范的 `FormatId` 辅助函数（`format_id_toml`、`format_id_json`、`format_id_yaml`、`format_id_jsonc`、`format_id_json5`、`format_id_ini`、`format_id_properties`、`format_id_hcl`、`format_id_hocon`、`format_id_nestedtext`、`format_id_kdl`、`format_id_cue`、`format_id_dhall`）。仅 TOML 和 JSON 随库内置了适配器，其余标识符供自定义或外部适配器使用。`core.configuration.json.from_json_error` 将 `JsonError` 转换为 `ConfigError`，并保留其坐标和错误消息。

`FormatId` 接受 1–32 个 ASCII 字节：首字节必须是小写字母 `a`–`z`，其余字节可以是小写字母、数字、`_` 或 `-`。它是一个带有显式 `PartialEq`、`Eq`、`Clone`、`Hash` 与 `Debug` 实现的精化 `Text`。比较与哈希均通过只读借用观察底层文本；相等的标识符与其底层文本具有相同的哈希值。由于允许的 ASCII 字符集不包含需要转义的字符，`Debug` 格式化直接用双引号包裹已校验的标识符。

`kind` 标识具体故障类型：

| 分组 | 种类 |
|---|---|
| 语法错误 | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| 结构错误 | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| 资源限制 | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| 语义 / 模式 | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| 转换错误 | `LossyConversion` `UnsupportedFeature` |
| I/O 错误 | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## 组合示例 {#composition-example}

以下函数将包含 JSON 兼容值的 TOML 文档转换为 JSON。例如，`answer = 42` 会生成 `{"answer":42}`。若解析或序列化任意一步失败，调用方都会收到对应错误。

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

使用 `core.base.env.vars()` 读取进程环境的快照。每次迭代产出一个包含变量名和变量值的 `(Text, Text)` 二元组。

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // fold into your own overlay however your merge strategy wants it
}
```

`core.configuration` 不提供内置的类型化模式加载器、递归覆盖层合并器或环境变量插值器。应用代码可直接基于 `ConfigValue`、`ConfigFormat` 与 `core.base.env.vars()` 组合默认值、解析结果与环境覆盖层。
