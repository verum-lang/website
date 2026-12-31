---
sidebar_position: 11
title: "configuration（組態設定）"
description: "格式無關的組態子系統 — ConfigValue 樞紐、FormatRegistry、TOML 1.0 與 JSON 配接器、受能力檢查的跨格式轉換與 ConfigError 分類體系。"
status: partial
status_detail: "直譯器一致性測試已於 core-tests/configuration/{error,format,value,merge,convert,toml,json} 全面通過，涵蓋格式 ID、ConfigError 路由、ConfigValue Clone/Debug/Eq、覆蓋合併、受能力檢查的轉換以及 TOML 1.0 / JSON 往返。直譯器下 FormatRegistry 的 shared-dyn 清理與原生 AOT 一致性將另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/zh-tw/docs/stdlib/configuration"
---

# `core.configuration` — 通用組態子系統 {#core-configuration-universal-configuration-subsystem}

`core.configuration` 在 **Ring 2（data）**層級提供統一介面，透過共用的 `ConfigValue` 表示法在各種格式之間解析、序列化與轉換組態文件。內建配接器涵蓋 **TOML 1.0**（`core.configuration.toml`）與 **JSON**（`core.configuration.json`），而自訂格式亦可透過 `ConfigFormat` 協定接入相同的 `FormatRegistry`。

**何時選擇 `core.configuration` 與 `core.encoding`：**

- 針對人類撰寫的組態檔（資訊清單、服務設定、TOML 文件）、依路徑／副檔名／MIME 自動偵測格式，以及搭配明確損失策略的受能力檢查跨格式轉換，請使用 `core.configuration`。
- 針對無需組態樞紐抽象的線路格式（wire-format）機器資料交換（JSON、Base64、hex、varint、JSON Pointer），請直接使用 [`core.encoding`](/zh-tw/docs/stdlib/encoding)。

## 快速入門 {#quick-start}

### 純 TOML 剖析與格式識別碼輔助函式（不需磁碟 I/O 即可執行） {#pure-toml-helpers}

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

### 依檔案路徑自動偵測格式 {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // 透過 builtin_registry() 依檔名副檔名自動偵測格式。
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

    // 透過 builtin_registry() 將已剖析的 ConfigValue 序列化為 JSON。
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## 選擇組態 API {#choosing-a-configuration-api}

| 需求 | API | 說明 |
| --- | --- | --- |
| 直接剖析或格式化 TOML 1.0 | `core.configuration.toml.{parse, stringify, stringify_pretty}` | 直接的 `TomlValue` / `TomlError` 介面，無登錄表查詢開銷 |
| 依據檔案名稱自動偵測組態格式 | `load_text_for_path(text, &filename)` | 透過 `builtin_registry()` 將 `.toml` 與 `.json` 路由至 `ConfigValue` |
| 使用明確的格式識別碼解析或輸出 | `load_text` / `dump_text`（`format_id_toml()`、`format_id_json()`） | 確定性地選取格式，不仰賴副檔名 |
| 進行具保真度檢查的跨格式文件轉換 | `convert(text, &src_id, &dst_id, policy)` | 強制套用 `LossPolicy`，並在目標格式缺乏來源型別時回報 `ConversionWarning` |
| 在基礎預設值之上疊加環境覆寫設定 | `merge_values` / `merge_tables`（`core.configuration.value`） | 針對 `ConfigValue` 資料表執行遞迴深層覆蓋合併 |
| 線路格式機器資料交換（JSON、Base64、hex、varint） | [`core.encoding`](/zh-tw/docs/stdlib/encoding) | 較低階的編解碼器，不含組態樞紐或覆蓋抽象層 |

## 模組配置 {#module-layout}

| 檔案 | 內容 |
| --- | --- |
| `mod.vr` | 根目錄重新匯出、`builtin_registry`、`load_text`、`load_text_for_path`、`dump_text`、`convert`。 |
| `value.vr` | `ConfigValue` 14 變體代數資料型別（ADT）、述詞（`is_*`）、存取子（`as_*`）、`type_name`、建構子與遞迴覆蓋合併（`merge_values`、`merge_tables`）。 |
| `format.vr` | `ConfigFormat`、`ConfigFormatOptions`、`FormatCapabilities`、`FormatRegistry`、查詢與偵測輔助函式。 |
| `convert.vr` | `LossPolicy`、`ConversionWarning`、`ConvertedDocument`、`convert_value_to_text`、`convert_text`、`validate_conversion`。 |
| `error.vr` | `FormatId`、`ConfigError`、`ConfigErrorKind`、`ConfigErrorCategory`、`config_err`、`with_path`、`category`、`config_error_kind_name` 以及正準 `format_id_*` 輔助函式。 |
| `toml.vr` | TOML 1.0 解析器（`parse`、`parse_table`）、序列化器（`stringify`、`stringify_pretty`）、`TomlValue`、`TomlError`、`TomlErrorKind`、`to_config_value`、`from_config_value`、`TomlFormat`、`toml_format`、`register`。 |
| `json.vr` | 基於 `core.encoding.json` 的 JSON 配接器（`JsonFormat`、`json_format`），包含 `json_to_config_value`、`json_from_config_value`、`from_json_error` 與 `register_json_format`。 |

## 頂層進入點（`core.configuration`） {#top-level-entry-points-core-configuration}

模組根節點維護一個延遲初始化的單例登錄表（`builtin_registry()`），在首次存取時發布 TOML 與 JSON 配接器。

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | 回傳已預先填入 TOML 與 JSON 的共用登錄表。 |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | 使用為 `format_id` 登錄的配接器解析 `text`。 |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | 依據 `filename` 的副檔名自動偵測格式並解析 `text`。 |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | 使用為 `format_id` 登錄的配接器序列化 `value`。 |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | 以 `src_id` 解析、依 `policy` 套用能力檢查，再以 `dst_id` 序列化。 |

## `ConfigValue` — 通用值樞紐 {#configvalue-universal-value-hub}

`ConfigValue` 實作了 `Clone`（遞迴深層複製）、`Debug`、結構性的 `PartialEq` 與 `Eq`。每個格式配接器都會解析為 `ConfigValue`，並將支援的變體序列化回文字。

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

### 述詞、存取子與建構子 {#predicates-accessors-and-constructors}

下列所有函式皆定義於 `core.configuration.value`，並在 `core.configuration` 重新匯出：

| 群組 | 函式 | 備註 |
| --- | --- | --- |
| 述詞（`&ConfigValue -> Bool`） | `is_null`、`is_bool`、`is_int`、`is_float`、`is_number`、`is_string`、`is_bytes`、`is_datetime`、`is_duration`、`is_array`、`is_table`、`is_tagged` | `is_number` 比對 `ConfigInt` 或 `ConfigFloat`；`is_datetime` 比對全部四種時間變體。 |
| 值存取子 | `as_bool(&ConfigValue) -> Maybe<Bool>`、`as_int(&ConfigValue) -> Maybe<Int>`、`as_float(&ConfigValue) -> Maybe<Float>` | `as_float` 亦會將 `ConfigInt` 擴寬為 `Float`。 |
| 借用存取子 | `as_string -> Maybe<&Text>`、`as_bytes -> Maybe<&List<Byte>>`、`as_array -> Maybe<&List<ConfigValue>>`、`as_table -> Maybe<&Map<Text, ConfigValue>>` | 不需複製即可借用酬載。 |
| 診斷 | `type_name(&ConfigValue) -> Text` | 回傳 `"null"`、`"bool"`、`"int"`、`"float"`、`"string"`、`"bytes"`、`"offset-datetime"`、`"local-datetime"`、`"local-date"`、`"local-time"`、`"duration"`、`"array"`、`"table"` 或 `"tagged:<tag>"`。 |
| 建構子 | `null()`、`bool_v(Bool)`、`int_v(Int)`、`float_v(Float)`、`string_v(Text)`、`array_v(List<ConfigValue>)`、`table_v(Map<Text, ConfigValue>)`、`empty_table()`、`empty_array()` | 供程式化建構使用的簡潔值建構函式。 |
| 覆蓋合併 | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`、`merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | 不可變遞迴合併：巢狀 `ConfigTable` 項目逐鍵合併，而來自 `overlay` 的純量與陣列會取代 `base`。 |

## `ConfigFormat`、`FormatCapabilities` 與 `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### `ConfigFormat` 協定與 `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` 擴展了 `Send + Sync`，因此配接器可在 `FormatRegistry` 內安全地跨執行緒共用：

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

`ConfigFormatOptions` 攜帶一個公開欄位 `payload: ConfigValue`。`empty_options()` 會建構空表格；沒有可組態選項的配接器會呼叫 `options.require_empty(format_id)`，對任何非空酬載回傳 `ConfigErrorKind.UnsupportedFeature`。

### `FormatCapabilities` {#formatcapabilities}

`FormatCapabilities` 的每個欄位皆為公開 `Bool`。`default_capabilities()` 會啟用 `has_null`、`has_heterogeneous_arrays` 與 `single_root`，並將其餘欄位設為 `false`：

| 欄位 | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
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

`FormatRegistry` 在 `RwLock` 下儲存 `Shared<dyn ConfigFormat>` 項目。查詢會複製 `Shared` 控制代碼並在執行配接器程式碼前釋放讀取鎖。副檔名、路徑與 MIME 查詢皆採 ASCII 不分大小寫比對。

| 函式 | 簽章 | 說明 |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | 建立空的私有登錄表。 |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | 登錄配接器；拒絕重複的 `format_id`。 |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | 依精確 `FormatId` 查詢。 |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 比對副檔名（不含前導點），不分大小寫。 |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 擷取最終路徑區段的副檔名並進行比對。 |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 比對已登錄的 MIME 型別，不分大小寫。 |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | 快照所有已登錄的 `FormatId` 值。 |

:::note{title="直譯器解構子注意事項"}
在直譯器下，於成功完成登錄表查詢與配接器呼叫之後銷毀最後一個 `Shared<dyn ConfigFormat>` 擁有者，目前會回報一個清理錯誤。
:::

## 跨格式轉換與 `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` 組合了解析、能力檢查、強制轉型與序列化：

| 項目 | 簽章／欄位 | 說明 |
| --- | --- | --- |
| `LossPolicy` | `Reject`、`Accept`、`AcceptWithWarnings` | 選擇當目的地不支援某功能時是要失敗（`ConfigErrorKind.LossyConversion`）、靜默強制轉型，或強制轉型並產生結構化警告。 |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | 描述一個被強制轉型的值及其點／索引路徑（根節點為 `""`）。 |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | 目的文字加上收集到的警告（在 `Reject` 與 `Accept` 下為空清單）。 |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | 試跑走訪，為每個將會遺失的值回傳 `"<path>: <feature>"` 項目（根節點為 `"<root>: <feature>"`；`ConfigLocalDate`/`ConfigLocalTime` 為 `"local-date-or-time"`；不會遞迴進入 `ConfigTagged` 酬載）；空清單表示無損轉換。 |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | 依 `policy` 將 `value` 強制轉型為符合 `dst.capabilities()` 的值並轉為字串。 |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | 使用 `src` 解析 `source`，再透過 `convert_value_to_text` 轉入 `dst`。 |

當 `policy` 為 `Accept` 或 `AcceptWithWarnings` 時，目的格式 `FormatCapabilities` 所缺少的功能會依下表進行強制轉型：

| 來源變體 | 檢查的目的能力 | 強制轉型後的表示法 |
| --- | --- | --- |
| `ConfigNull` | `has_null` | 空字串 `""`（`coerced_to: "empty-string"`）。 |
| `ConfigBytes` | `has_bytes` | 標準填補 Base64 字串（`coerced_to: "base64-string"`）。 |
| `ConfigOffsetDateTime` | `has_offset_datetime` | RFC 3339 字串（`coerced_to: "string"`）。 |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | RFC 3339 字串（`coerced_to: "string"`）。 |
| `ConfigDuration` | `has_duration` | 精簡持續時間文字（`"0s"`、`"Xns"`、`"Xms"`、`"Xs"`、`"Xm"`、`"Xh"`，負數持續時間帶有前導 `"-"`；`coerced_to: "string"`）。 |
| `ConfigTagged(tag, payload)` | *（一律為有損）* | 剝除標籤並遞迴強制轉型 `payload`（`coerced_to: "untagged-payload"`）。 |
| 異質 `ConfigArray` | `has_heterogeneous_arrays` | 字串化元素值陣列（null 為 `""`、布林值為 `"true"`/`"false"`、整數與浮點數為十進位文字、字串為原始文字、位元組為 Base64、時間值為 RFC 3339、持續時間為精簡文字、標籤值為無標籤酬載、巢狀陣列為 `[a, b]`，而巢狀表格為 `{k=v}`；`coerced_to: "string-array"`）。 |

## 內建格式配接器 {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` 實作了嚴格的 [TOML 1.0.0](https://toml.io/en/v1.0.0) 解析器與序列化器，並內建資源上限（深度 128、字串 32 MiB、陣列 1,000,000 個元素、表格 1,000,000 個鍵）。

- **`TomlValue`（10 個變體）：** `TomlString(Text)`、`TomlInt(Int)`、`TomlFloat(Float)`、`TomlBool(Bool)`、`TomlOffsetDateTime(Rfc3339Time)`、`TomlLocalDateTime(Rfc3339Time)`、`TomlLocalDate(Rfc3339Time)`、`TomlLocalTime(Rfc3339Time)`、`TomlArray(List<TomlValue>)`、`TomlTable(Map<Text, TomlValue>)`。
- **`TomlError` 與 `TomlErrorKind`：** `TomlError` 公開了 `kind(&self) -> &TomlErrorKind`、`position(&self) -> (Int, Int)`（1 起始行號與 UTF-8 位元組欄號）與 `message(&self) -> &Text`，並實作 `Display`、`Debug`、`PartialEq` 與 `Eq`。`TomlErrorKind` 具備 16 個變體（`UnexpectedEof`、`UnexpectedChar`、`InvalidEscape`、`InvalidNumber`、`InvalidUnicode`、`InvalidDateTime`、`DuplicateKey`、`DepthLimit`、`StringTooLong`、`TableTooLarge`、`ArrayTooLarge`、`TrailingGarbage`、`EmptyKey`、`KeyAfterValue`、`RedefineSuperTable`、`TypeMismatchInArray`）。

| 函式 | 簽章 | 說明 |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | 將 TOML 文件解析為 `TomlValue.TomlTable`。 |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | 直接解析為根表格映射。 |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | 精簡的內聯表示法。 |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | 鍵與子表格經排序的多行表格排版，同時保留表格陣列元素的順序。 |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | 無損嵌入 `ConfigValue`。 |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | 部分逆轉換；以 `UnsupportedFeature` 拒絕 `ConfigNull`、`ConfigBytes`、`ConfigDuration` 與 `ConfigTagged`。 |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | `ConfigFormat` 配接器（`format_id = "toml"`、副檔名 `"toml"`、MIME `"application/toml"` 與 `"text/x-toml"`）。 |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | 在 `reg` 中登錄 `TomlFormat`。 |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` 將 `core.encoding.json` 包裝為 `ConfigFormat` 配接器（`format_id = "json"`、副檔名 `"json"`、MIME `"application/json"`）。不同於 `core.configuration.toml`，其轉換輔助函式皆帶有 `json_` 前綴：

| 函式 | 簽章 | 說明 |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | 建構 JSON `ConfigFormat` 配接器。 |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | 保留 `JsonInt`、`JsonFloat`、`JsonNull`、陣列與物件的無損嵌入。 |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | 拒絕非有限浮點數（`InvalidNumber`）與非 JSON 變體，例如位元組、日期時間、持續時間與標籤值（`UnsupportedFeature`）。 |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | 轉換 `JsonError`，同時保留行號、欄號、位元組偏移與訊息。 |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | 在 `registry` 中登錄 `JsonFormat`。 |

## 錯誤分類體系 {#error-taxonomy}

`ConfigError` 攜帶來源 `format_id`、結構化 `kind`、來源座標（`line` 與 `column` 以 1 為起始索引且欄號以 UTF-8 位元組計算；`byte_offset` 以 0 為起始索引）、人類可讀的 `message` 以及選用的文件 `path`：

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` 會將 `path` 設為 `Maybe.None`。
- `with_path(err: ConfigError, path: Text) -> ConfigError` 會附加 `Maybe.Some(path)`，同時保留所有其他欄位。
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` 將每個種類映射至五層級的 `ConfigErrorCategory`（`EcClient`、`EcUpstream`、`EcResource`、`EcConversion`、`EcInternal`）。`ConfigError`、`ConfigErrorKind` 與 `ConfigErrorCategory` 皆實作 `Display`、`Debug`、`PartialEq`、`Eq` 與 `Clone`。
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` 會回傳正準變體名稱。請注意，`config_error_kind_name` 位於 **`core.configuration.error`**，且**不會**在 `core.configuration` 根節點重新匯出。

### `FormatId` 與正準輔助函式 {#formatid-and-canonical-helpers}

`FormatId` 是接受 1–32 個 ASCII 位元組的精化 `Text`：第一個位元組必須為小寫 `a`–`z`，其餘位元組可為 `a`–`z`、`0`–`9`、`_` 或 `-`。它直接在其底層 `Text` 載體上實作 `PartialEq`、`Eq`、`Clone`、`Hash` 與 `Debug`。

`core.configuration.error`（於根節點重新匯出）定義了 13 個正準 `FormatId` 工廠函式：`format_id_toml`、`format_id_json`、`format_id_yaml`、`format_id_jsonc`、`format_id_json5`、`format_id_ini`、`format_id_properties`、`format_id_hcl`、`format_id_hocon`、`format_id_nestedtext`、`format_id_kdl`、`format_id_cue` 與 `format_id_dhall`。僅有 TOML 與 JSON 內建了配接器；其餘識別碼則保留給登錄於 `FormatRegistry` 的自訂配接器使用。

### `ConfigErrorKind` 變體 {#configerrorkind-variants}

| 群組 | `ConfigErrorCategory` | 變體 |
| --- | --- | --- |
| 語法 | `EcClient` | `UnexpectedEof`、`UnexpectedChar`、`InvalidEscape`、`InvalidNumber`、`InvalidUnicode`、`InvalidDateTime`、`InvalidDuration`、`InvalidIndent`、`InvalidEncoding`、`TrailingGarbage` |
| 結構 | `EcClient` | `EmptyKey`、`DuplicateKey`、`KeyAfterValue`、`RedefineSuperTable`、`TypeMismatchInArray`、`UnclosedBlock` |
| 語意／結構描述 | `EcClient` | `SchemaViolation`、`RefinementViolation`、`UnknownField`、`ValueOutOfRange`、`InvalidReference`、`CircularReference` |
| 資源限制 | `EcResource` | `DepthLimit`、`StringTooLong`、`TableTooLarge`、`ArrayTooLarge`、`TotalSizeExceeded` |
| 轉換 | `EcConversion` | `LossyConversion`、`UnsupportedFeature` |
| I/O | `EcUpstream` | `IoFileNotFound`、`IoPermissionDenied`、`IoOther` |

## TOML ↔ JSON 實務範例 {#worked-toml-json-examples}

### 直接配接器組合（無損子集） {#direct-adapter-composition-lossless-subset}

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

### 附帶警告的受能力檢查轉換 {#capability-checked-conversion-with-warnings}

當 TOML 文件包含原生日期時間（JSON 所缺乏的型別）時，`LossPolicy.AcceptWithWarnings` 會將其強制轉型為 RFC 3339 字串並回報確切的文件路徑：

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

### 疊加組態與環境變數 {#layering-configuration-and-environment-variables}

使用 `merge_values` / `merge_tables` 在不更動輸入的情況下疊加預設值、檔案設定與環境變數覆寫（`core.configuration` 不包含內建的具型別結構描述繫結器或範本插值器）：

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

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`、`ConfigErrorKind`、`ConfigErrorCategory`、`category`、`config_err` 與 `with_path`。 |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) 與 [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — `ConfigValue` 述詞、存取子、遞迴 `Clone`/`Debug`/`Eq` 與 `merge_values`/`merge_tables`。 |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) 與 [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — 協定選項與能力已在直譯器下獲得涵蓋；`Shared<dyn ConfigFormat>` 清理將另行追蹤。 |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — `LossPolicy` 驗證、強制轉型與巢狀路徑診斷。 |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — TOML 1.0 解析器、美化寫入器、表格路徑與資訊清單測試資料。 |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — JSON 配接器來回轉換與錯誤轉譯。 |

## 另請參閱 {#see-also}

- [`core.encoding`](/zh-tw/docs/stdlib/encoding) — 底層的 JSON 與 Base64 編解碼器。
- [`core.time`](/zh-tw/docs/stdlib/time) — 嵌入於 `ConfigValue` 中的 `Rfc3339Time` 與 `Duration` 載體。
- [`core.cog`](/zh-tw/docs/stdlib/cog) — 使用 `core.configuration.toml` 解析的套件資訊清單。
- [`core.base`](/zh-tw/docs/stdlib/base) — 用於處理序環境變數覆蓋的 `core.base.env.vars()`。
