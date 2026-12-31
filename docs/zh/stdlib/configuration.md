---
sidebar_position: 11
title: "configuration（配置子系统）"
description: "格式无关的配置子系统 —— ConfigValue 模型中心、FormatRegistry、TOML 1.0 与 JSON 适配器、带能力校验的跨格式转换以及 ConfigError 错误分类体系。"
status: partial
status_detail: "解释器一致性测试已在 core-tests/configuration/{error,format,value,merge,convert,toml,json} 全面通过，涵盖格式 ID、ConfigError 路由、ConfigValue Clone/Debug/Eq、叠加合并、带能力校验的转换以及 TOML 1.0 / JSON 往返。解释器下 FormatRegistry 的 shared-dyn 清理与原生 AOT 对等性将另行跟踪。"
locale: "zh"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/zh/docs/stdlib/configuration"
---

# `core.configuration` — 通用配置子系统 {#core-configuration-universal-configuration-subsystem}

`core.configuration` 在 **Ring 2（data）**层提供了一套统一的接口，用于通过共享的 `ConfigValue` 表示在不同格式间解析、序列化和转换配置文档。内置适配器覆盖 **TOML 1.0**（`core.configuration.toml`）和 **JSON**（`core.configuration.json`），自定义格式可通过 `ConfigFormat` 协议接入同一个 `FormatRegistry`。

**何时选择 `core.configuration` 而非 `core.encoding`：**

- 当处理人工编写的配置文件（清单、服务配置、TOML 文档）、按路径/扩展名/MIME 自动检测格式以及执行带有显式损失策略的能力校验跨格式转换时，请使用 `core.configuration`。
- 当需要直接进行机器线协议交换（JSON、Base64、十六进制、varint、JSON Pointer）而无需配置中心抽象时，请直接使用 [`core.encoding`](/zh/docs/stdlib/encoding)。

## 快速开始 {#quick-start}

### 纯 TOML 解析与格式标识符辅助函数（无需磁盘 I/O 即可运行） {#pure-toml-helpers}

```verum
mount core.configuration.toml.{parse, stringify_pretty};
mount core.configuration.{format_id_json, format_id_toml};
mount core.configuration.error.{ConfigErrorKind, config_error_kind_name};

fn main() {
    let src = "name = \"orders-api\"\nport = 8080\n";
    let doc = parse(&src).unwrap();
    let rendered = stringify_pretty(&doc);
    assert(rendered.contains("orders-api"));
    assert(rendered.contains("8080"));
    assert(format_id_toml() != format_id_json());
    let name = config_error_kind_name(&ConfigErrorKind.UnexpectedEof);
    assert_eq(name, "UnexpectedEof");
    print(f"configuration ok: toml={format_id_toml()}, kind={name}\n");
}
```

### 根据文件路径自动检测格式 {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // 通过 builtin_registry() 根据文件名扩展名自动检测格式。
    let filename = "Verum.toml";
    let doc = load_text_for_path(toml_source, &filename)?;
    let root = as_table(&doc).unwrap();
    let k_name = "name".to_text();
    let k_port = "port".to_text();
    let name_val = root.get_key_value(&k_name).unwrap().1;
    let port_val = root.get_key_value(&k_port).unwrap().1;
    let name = as_string(name_val).unwrap();
    let port = as_int(port_val).unwrap();
    assert(!name.is_empty());
    assert(port > 0);

    // 通过 builtin_registry() 将解析后的 ConfigValue 序列化为 JSON。
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## 选择配置 API {#choosing-a-configuration-api}

| 需求 | API | 说明 |
| --- | --- | --- |
| 直接解析或格式化 TOML 1.0 | `core.configuration.toml.{parse, stringify, stringify_pretty}` | 直接暴露 `TomlValue` / `TomlError` 接口，零注册表查找开销 |
| 根据文件名自动检测配置格式 | `load_text_for_path(text, &filename)` | 通过 `builtin_registry()` 将 `.toml` 与 `.json` 路由并解析为 `ConfigValue` |
| 使用显式格式标识符解析或序列化 | `load_text` / `dump_text`（`format_id_toml()`、`format_id_json()`） | 确定性地选择格式，不依赖文件扩展名 |
| 执行带保真度检查的跨格式文档转换 | `convert(text, &src_id, &dst_id, policy)` | 强制执行 `LossPolicy`，并在目标格式缺少源类型时报告 `ConversionWarning` |
| 在基础默认值之上叠加环境覆盖项 | `merge_values` / `merge_tables`（`core.configuration.value`） | 对 `ConfigValue` 表执行递归深度叠加合并 |
| 机器线协议数据交换（JSON、Base64、十六进制、varint） | [`core.encoding`](/zh/docs/stdlib/encoding) | 更底层的编解码器，不含配置中心或叠加合并抽象 |

## 模块布局 {#module-layout}

| 文件 | 内容 |
| --- | --- |
| `mod.vr` | 根模块重导出、`builtin_registry`、`load_text`、`load_text_for_path`、`dump_text`、`convert`。 |
| `value.vr` | `ConfigValue` 14 变体 ADT、谓词（`is_*`）、访问器（`as_*`）、`type_name`、构造函数与递归叠加合并（`merge_values`、`merge_tables`）。 |
| `format.vr` | `ConfigFormat`、`ConfigFormatOptions`、`FormatCapabilities`、`FormatRegistry`、查找与检测辅助函数。 |
| `convert.vr` | `LossPolicy`、`ConversionWarning`、`ConvertedDocument`、`convert_value_to_text`、`convert_text`、`validate_conversion`。 |
| `error.vr` | `FormatId`、`ConfigError`、`ConfigErrorKind`、`ConfigErrorCategory`、`config_err`、`with_path`、`category`、`config_error_kind_name` 以及规范的 `format_id_*` 辅助函数。 |
| `toml.vr` | TOML 1.0 解析器（`parse`、`parse_table`）、序列化器（`stringify`、`stringify_pretty`）、`TomlValue`、`TomlError`、`TomlErrorKind`、`to_config_value`、`from_config_value`、`TomlFormat`、`toml_format`、`register`。 |
| `json.vr` | 基于 `core.encoding.json` 的 JSON 适配器（`JsonFormat`、`json_format`），附带 `json_to_config_value`、`json_from_config_value`、`from_json_error` 与 `register_json_format`。 |

## 顶层入口点（`core.configuration`） {#top-level-entry-points-core-configuration}

模块根维护一个惰性初始化的单例注册表（`builtin_registry()`），在首次访问时发布 TOML 和 JSON 适配器。

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | 返回预先填充了 TOML 和 JSON 的共享注册表。 |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | 使用为 `format_id` 注册的适配器解析 `text`。 |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | 根据 `filename` 的扩展名自动检测格式并解析 `text`。 |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | 使用为 `format_id` 注册的适配器序列化 `value`。 |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | 使用 `src_id` 解析，在 `policy` 下应用能力校验，并使用 `dst_id` 序列化。 |

## `ConfigValue` — 通用值中心 {#configvalue-universal-value-hub}

`ConfigValue` 实现 `Clone`（递归深拷贝）、`Debug`、结构化的 `PartialEq` 和 `Eq`。每个格式适配器都会解析为 `ConfigValue`，并将受支持的变体序列化回文本。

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

### 谓词、访问器与构造函数 {#predicates-accessors-and-constructors}

以下所有函数均定义在 `core.configuration.value` 中并在 `core.configuration` 处重新导出：

| 分组 | 函数 | 说明 |
| --- | --- | --- |
| 谓词（`&ConfigValue -> Bool`） | `is_null`、`is_bool`、`is_int`、`is_float`、`is_number`、`is_string`、`is_bytes`、`is_datetime`、`is_duration`、`is_array`、`is_table`、`is_tagged` | `is_number` 匹配 `ConfigInt` 或 `ConfigFloat`；`is_datetime` 匹配全部四种时间变体。 |
| 值访问器 | `as_bool(&ConfigValue) -> Maybe<Bool>`、`as_int(&ConfigValue) -> Maybe<Int>`、`as_float(&ConfigValue) -> Maybe<Float>` | `as_float` 还会将 `ConfigInt` 拓宽为 `Float`。 |
| 借用访问器 | `as_string -> Maybe<&Text>`、`as_bytes -> Maybe<&List<Byte>>`、`as_array -> Maybe<&List<ConfigValue>>`、`as_table -> Maybe<&Map<Text, ConfigValue>>` | 借用载荷而无需克隆。 |
| 诊断 | `type_name(&ConfigValue) -> Text` | 返回 `"null"`、`"bool"`、`"int"`、`"float"`、`"string"`、`"bytes"`、`"offset-datetime"`、`"local-datetime"`、`"local-date"`、`"local-time"`、`"duration"`、`"array"`、`"table"` 或 `"tagged:<tag>"`。 |
| 构造函数 | `null()`、`bool_v(Bool)`、`int_v(Int)`、`float_v(Float)`、`string_v(Text)`、`array_v(List<ConfigValue>)`、`table_v(Map<Text, ConfigValue>)`、`empty_table()`、`empty_array()` | 用于编程式构造的简洁值构建器。 |
| 叠加合并 | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`、`merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | 不可变递归合并：嵌套的 `ConfigTable` 条目按键逐项合并，而来自 `overlay` 的标量和数组会替换 `base`。 |

## `ConfigFormat`、`FormatCapabilities` 与 `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### `ConfigFormat` 协议与 `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` 扩展自 `Send + Sync`，因此适配器可以在 `FormatRegistry` 内部安全地跨线程共享：

```verum
public type ConfigFormat is protocol extends Send + Sync {
    fn format_id(&self) -> FormatId;
    fn display_name(&self) -> Text;
    fn extensions(&self) -> List<Text>;
    fn mime_types(&self) -> List<Text>;
    fn capabilities(&self) -> FormatCapabilities;
    fn parse(&self, source: &Text) -> Result<ConfigValue, ConfigError>;
    fn parse_with_options(&self, source: &Text, options: &ConfigFormatOptions) -> Result<ConfigValue, ConfigError>;
    fn stringify(&self, value: &ConfigValue) -> Result<Text, ConfigError>;
    fn stringify_with_options(&self, value: &ConfigValue, options: &ConfigFormatOptions) -> Result<Text, ConfigError>;
};
```

`ConfigFormatOptions` 携带公开字段 `payload: ConfigValue`。`empty_options()` 构建一个空表；没有可配置选项的适配器会调用 `options.require_empty(format_id)`，在遇到任何非空载荷时返回 `ConfigErrorKind.UnsupportedFeature`。

### `FormatCapabilities` {#formatcapabilities}

`FormatCapabilities` 的每个字段都是公开的 `Bool`。`default_capabilities()` 启用 `has_null`、`has_heterogeneous_arrays` 和 `single_root`，并将其他所有字段设为 `false`：

| 字段 | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
| --- | --- | --- |
| `preserves_comments` | `false` | `false` |
| `has_null` | `true` | `false` |
| `has_bytes` | `false` | `false` |
| `has_offset_datetime` | `false` | `true` |
| `has_local_datetime` | `false` | `true` |
| `has_duration` | `false` | `false` |
| `has_references` | `false` | `false` |
| `has_heterogeneous_arrays` | `true` | `true` |
| `preserves_key_order` | `false` | `false` |
| `single_root` | `true` | `true` |

### `FormatRegistry` {#formatregistry}

`FormatRegistry` 在 `RwLock` 保护下存储 `Shared<dyn ConfigFormat>` 条目。查找操作会在运行适配器代码之前克隆 `Shared` 句柄并释放读锁。扩展名、路径和 MIME 查找对 ASCII 大小写不敏感。

| 函数 | 签名 | 说明 |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | 创建一个空的私有注册表。 |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | 注册一个适配器；拒绝重复的 `format_id`。 |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | 按精确 `FormatId` 查找。 |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 匹配扩展名（不含前导点），大小写不敏感。 |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 提取路径末段的扩展名并匹配。 |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 匹配已注册的 MIME 类型，大小写不敏感。 |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | 快照返回所有已注册的 `FormatId` 值。 |

:::note{title="解释器析构注意事项"}
在解释器下，成功执行注册表查找和适配器调用之后销毁最后一个 `Shared<dyn ConfigFormat>` 所有者时，目前会报告一个清理错误。
:::

## 跨格式转换与 `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` 组合了解析、能力检查、类型强制转换和序列化：

| 项 | 签名 / 字段 | 说明 |
| --- | --- | --- |
| `LossPolicy` | `Reject`、`Accept`、`AcceptWithWarnings` | 选择当目标不支持某些特性时是失败（`ConfigErrorKind.LossyConversion`）、静默强制转换，还是带结构化警告进行强制转换。 |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | 描述单个被强制转换的值及其点号/索引路径（根路径为 `""`）。 |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | 目标文本加上收集到的警告（在 `Reject` 和 `Accept` 下为空）。 |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | 预检遍历，为每个将丢失的值返回 `"<path>: <feature>"` 条目（根路径下为 `"<root>: <feature>"`；`ConfigLocalDate`/`ConfigLocalTime` 对应 `"local-date-or-time"`；不会递归进入 `ConfigTagged` 载荷）；空列表表示无损。 |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | 在 `policy` 下将 `value` 强制转换以匹配 `dst.capabilities()` 并序列化为文本。 |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | 使用 `src` 解析 `source`，随后调用 `convert_value_to_text` 写入 `dst`。 |

当 `policy` 为 `Accept` 或 `AcceptWithWarnings` 时，目标 `FormatCapabilities` 中缺失的特性会按如下规则进行强制转换：

| 源变体 | 检查的目标能力 | 强制转换后的表示 |
| --- | --- | --- |
| `ConfigNull` | `has_null` | 空字符串 `""`（`coerced_to: "empty-string"`）。 |
| `ConfigBytes` | `has_bytes` | 标准填充的 Base64 字符串（`coerced_to: "base64-string"`）。 |
| `ConfigOffsetDateTime` | `has_offset_datetime` | RFC 3339 字符串（`coerced_to: "string"`）。 |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | RFC 3339 字符串（`coerced_to: "string"`）。 |
| `ConfigDuration` | `has_duration` | 紧凑时长文本（`"0s"`、`"Xns"`、`"Xms"`、`"Xs"`、`"Xm"`、`"Xh"`，负时长带有前导 `"-"`；`coerced_to: "string"`）。 |
| `ConfigTagged(tag, payload)` | *（总是有损）* | 剥离标签并递归强制转换 `payload`（`coerced_to: "untagged-payload"`）。 |
| 异构 `ConfigArray` | `has_heterogeneous_arrays` | 字符串化元素值数组（null 为 `""`、布尔值为 `"true"`/`"false"`、整数/浮点数为十进制文本、字符串为原始文本、字节数组为 Base64、时间类型为 RFC 3339、时长为紧凑文本、带标签值为无标签载荷、嵌套数组为 `[a, b]`、嵌套表为 `{k=v}`；`coerced_to: "string-array"`）。 |

## 内置格式适配器 {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` 实现了严格的 [TOML 1.0.0](https://toml.io/en/v1.0.0) 解析器与序列化器，并内置资源上限（深度 128、字符串 32 MiB、数组 1,000,000 个元素、表 1,000,000 个键）。

- **`TomlValue`（10 个变体）：** `TomlString(Text)`、`TomlInt(Int)`、`TomlFloat(Float)`、`TomlBool(Bool)`、`TomlOffsetDateTime(Rfc3339Time)`、`TomlLocalDateTime(Rfc3339Time)`、`TomlLocalDate(Rfc3339Time)`、`TomlLocalTime(Rfc3339Time)`、`TomlArray(List<TomlValue>)`、`TomlTable(Map<Text, TomlValue>)`。
- **`TomlError` 与 `TomlErrorKind`：** `TomlError` 暴露 `kind(&self) -> &TomlErrorKind`、`position(&self) -> (Int, Int)`（从 1 开始的行号与 UTF-8 字节列号）以及 `message(&self) -> &Text`，并实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`。`TomlErrorKind` 共有 16 个变体（`UnexpectedEof`、`UnexpectedChar`、`InvalidEscape`、`InvalidNumber`、`InvalidUnicode`、`InvalidDateTime`、`DuplicateKey`、`DepthLimit`、`StringTooLong`、`TableTooLarge`、`ArrayTooLarge`、`TrailingGarbage`、`EmptyKey`、`KeyAfterValue`、`RedefineSuperTable`、`TypeMismatchInArray`）。

| 函数 | 签名 | 说明 |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | 将 TOML 文档解析为 `TomlValue.TomlTable`。 |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | 直接解析为根表映射。 |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | 紧凑的单行内联表示。 |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | 键与子表按键名排序的多行表布局，同时保留表数组的元素顺序。 |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | 无损嵌入 `ConfigValue`。 |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | 部分逆变换；以 `UnsupportedFeature` 拒绝 `ConfigNull`、`ConfigBytes`、`ConfigDuration` 和 `ConfigTagged`。 |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | `ConfigFormat` 适配器（`format_id = "toml"`，扩展名 `"toml"`，MIME `"application/toml"` 与 `"text/x-toml"`）。 |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | 在 `reg` 中注册 `TomlFormat`。 |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` 将 `core.encoding.json` 封装为 `ConfigFormat` 适配器（`format_id = "json"`，扩展名 `"json"`，MIME `"application/json"`）。与 `core.configuration.toml` 不同，其转换辅助函数带有 `json_` 前缀：

| 函数 | 签名 | 说明 |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | 构造 JSON `ConfigFormat` 适配器。 |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | 无损嵌入，保留 `JsonInt`、`JsonFloat`、`JsonNull`、数组与对象。 |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | 拒绝非有限浮点数（`InvalidNumber`）以及字节、日期时间、时长和带标签值等非 JSON 变体（`UnsupportedFeature`）。 |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | 转换 `JsonError`，同时保留行号、列号、字节偏移量和消息。 |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | 在 `registry` 中注册 `JsonFormat`。 |

## 错误分类体系 {#error-taxonomy}

`ConfigError` 携带源 `format_id`、结构化 `kind`、源码坐标（`line` 和 `column` 从 1 开始并以 UTF-8 字节计列；`byte_offset` 从 0 开始）、人类可读的 `message` 以及可选的文档 `path`：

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` 将 `path` 设为 `Maybe.None`。
- `with_path(err: ConfigError, path: Text) -> ConfigError` 附加 `Maybe.Some(path)` 并保留所有其他字段。
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` 将每种错误类别映射到五级 `ConfigErrorCategory`（`EcClient`、`EcUpstream`、`EcResource`、`EcConversion`、`EcInternal`）。`ConfigError`、`ConfigErrorKind` 与 `ConfigErrorCategory` 均实现了 `Display`、`Debug`、`PartialEq`、`Eq` 和 `Clone`。
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` 返回规范的变体名。注意 `config_error_kind_name` 位于 **`core.configuration.error`** 中，**并未**在 `core.configuration` 根模块重新导出。

### `FormatId` 与规范辅助函数 {#formatid-and-canonical-helpers}

`FormatId` 是接受 1–32 个 ASCII 字节的精化 `Text`：首字节必须为小写 `a`–`z`，其余字节可为 `a`–`z`、`0`–`9`、`_` 或 `-`。它直接基于底层的 `Text` 载体实现了 `PartialEq`、`Eq`、`Clone`、`Hash` 和 `Debug`。

`core.configuration.error`（在根模块重新导出）定义了 13 个规范 `FormatId` 工厂函数：`format_id_toml`、`format_id_json`、`format_id_yaml`、`format_id_jsonc`、`format_id_json5`、`format_id_ini`、`format_id_properties`、`format_id_hcl`、`format_id_hocon`、`format_id_nestedtext`、`format_id_kdl`、`format_id_cue` 与 `format_id_dhall`。仅 TOML 和 JSON 自带内置适配器；其余标识符保留供向 `FormatRegistry` 注册自定义适配器时使用。

### `ConfigErrorKind` 变体 {#configerrorkind-variants}

| 分组 | `ConfigErrorCategory` | 变体 |
| --- | --- | --- |
| 语法错误 | `EcClient` | `UnexpectedEof`、`UnexpectedChar`、`InvalidEscape`、`InvalidNumber`、`InvalidUnicode`、`InvalidDateTime`、`InvalidDuration`、`InvalidIndent`、`InvalidEncoding`、`TrailingGarbage` |
| 结构错误 | `EcClient` | `EmptyKey`、`DuplicateKey`、`KeyAfterValue`、`RedefineSuperTable`、`TypeMismatchInArray`、`UnclosedBlock` |
| 语义 / 模式错误 | `EcClient` | `SchemaViolation`、`RefinementViolation`、`UnknownField`、`ValueOutOfRange`、`InvalidReference`、`CircularReference` |
| 资源限制 | `EcResource` | `DepthLimit`、`StringTooLong`、`TableTooLarge`、`ArrayTooLarge`、`TotalSizeExceeded` |
| 转换错误 | `EcConversion` | `LossyConversion`、`UnsupportedFeature` |
| I/O 错误 | `EcUpstream` | `IoFileNotFound`、`IoPermissionDenied`、`IoOther` |

## TOML ↔ JSON 实战示例 {#worked-toml-json-examples}

### 直接组合适配器（无损子集） {#direct-adapter-composition-lossless-subset}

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

### 带警告的能力校验转换 {#capability-checked-conversion-with-warnings}

当 TOML 文档包含原生日期时间（JSON 不支持）时，`LossPolicy.AcceptWithWarnings` 会将其强制转换为 RFC 3339 字符串并报告精确的文档路径：

```verum
mount core.configuration.{
    ConfigError, ConvertedDocument, LossPolicy, convert_text,
};
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn export_manifest_json(toml_doc: &Text) -> Result<ConvertedDocument, ConfigError> {
    let src = toml_format();
    let dst = json_format();
    let converted = convert_text(toml_doc, &src, &dst, LossPolicy.AcceptWithWarnings)?;
    for w in converted.warnings.iter() {
        print(f"coerced {w.path}: {w.feature} -> {w.coerced_to}");
    }
    Result.Ok(converted)
}
```

### 叠加配置与环境变量 {#layering-configuration-and-environment-variables}

使用 `merge_values` / `merge_tables` 在不修改输入的前提下叠加默认值、文件配置与环境变量覆盖（`core.configuration` 不内置类型化模式绑定器或模板插值器）：

```verum
mount core.base.env.vars;
mount core.configuration.{ConfigValue, merge_tables, string_v};

fn overlay_env_prefix(base: &Map<Text, ConfigValue>, prefix: &Text) -> Map<Text, ConfigValue> {
    let mut env_layer: Map<Text, ConfigValue> = Map.new();
    for (key, value) in vars() {
        if key.starts_with(prefix) {
            let trimmed = key.substring(prefix.len(), key.len()).to_lowercase();
            env_layer.insert(trimmed, string_v(value));
        }
    }
    merge_tables(base, &env_layer)
}
```

## 状态 {#status}

| 文件 | 状态 | 说明 |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`、`ConfigErrorKind`、`ConfigErrorCategory`、`category`、`config_err` 与 `with_path`。 |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) 与 [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — `ConfigValue` 谓词、访问器、递归 `Clone`/`Debug`/`Eq` 与 `merge_values`/`merge_tables`。 |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) 与 [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — 协议选项与能力已在解释器下获得覆盖；`Shared<dyn ConfigFormat>` 清理将另行跟踪。 |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — `LossPolicy` 校验、强制转换与嵌套路径诊断。 |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — TOML 1.0 解析器、美化写入器、表路径与清单夹具。 |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — JSON 适配器往返与错误转换。 |

## 另见 {#see-also}

- [`core.encoding`](/zh/docs/stdlib/encoding) — 底层 JSON 与 Base64 编解码器。
- [`core.time`](/zh/docs/stdlib/time) — 嵌入在 `ConfigValue` 中的 `Rfc3339Time` 与 `Duration` 载体。
- [`core.cog`](/zh/docs/stdlib/cog) — 使用 `core.configuration.toml` 解析的包清单。
- [`core.base`](/zh/docs/stdlib/base) — 用于进程环境变量叠加的 `core.base.env.vars()`。
