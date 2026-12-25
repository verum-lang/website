---
sidebar_position: 11
title: "configuration（組態設定）"
description: "格式無關的組態子系統 — ConfigValue 模型、FormatRegistry、TOML 與 JSON 配接器、受能力檢查的跨格式轉換與 ConfigError 分類體系。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/zh-tw/docs/stdlib/configuration"
---

# `core.configuration` — 通用組態子系統 {#core-configuration-universal-configuration-subsystem}

透過共用的 `ConfigValue` 表示法，在各已登錄格式之間解析、序列化與轉換組態文件的統一介面。

## 架構摘要 {#architecture-summary}

```text
┌───────────────────────────────────────────────────────────────────┐
│ Layer 3 — 進入點：load_text、dump_text、convert、registry          │
├───────────────────────────────────────────────────────────────────┤
│ Layer 2 — 格式協定 + 登錄表、轉換、錯誤分類體系                    │
├───────────────────────────────────────────────────────────────────┤
│ Layer 1 — 內建格式配接器（TOML 與 JSON）                           │
├───────────────────────────────────────────────────────────────────┤
│ Layer 0 — 值（ConfigValue ADT — 通用核心樞紐）                     │
└───────────────────────────────────────────────────────────────────┘
```

每種組態格式皆實作 `ConfigFormat`，將文字解析為 `ConfigValue`，並將 `ConfigValue` 序列化回文字。任兩種格式之間的轉換都會透過 `ConfigValue` 組合，並依據目的格式所宣告的 `FormatCapabilities` 進行驗證。

## 配置結構 {#layout}

| 檔案 | 內容 |
|---|---|
| `mod.vr` | 重新匯出項目、`builtin_registry`、`load_text`、`load_text_for_path`、`dump_text`、`convert` |
| `value.vr` | `ConfigValue` ADT、述詞（`is_*`）、存取子（`as_*`）、`type_name`、建構輔助函式 |
| `format.vr` | `ConfigFormat`、`ConfigFormatOptions`、`FormatCapabilities`、`FormatRegistry` |
| `convert.vr` | `LossPolicy`、`ConversionWarning`、`ConvertedDocument`、`convert_value_to_text`、`convert_text`、`validate_conversion` |
| `error.vr` | `FormatId`、`ConfigError`、`ConfigErrorKind`、`ConfigErrorCategory`、`config_err`、`with_path`、`category` |
| `toml.vr` | TOML 1.0 解析器（`parse`、`parse_table`）、寫入器（`stringify`、`stringify_pretty`）與 `TomlFormat` 配接器 |
| `json.vr` | 建構於 `core.encoding.json` 之上的 JSON 配接器（`JsonFormat`）（`to_config_value`、`from_config_value`、`from_json_error`） |

## ConfigValue — 範疇核心樞紐 {#configvalue-the-categorical-hub}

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

`core.configuration.value` 亦提供型別述詞（`is_null`、`is_bool`、`is_int`、`is_float`、`is_number`、`is_string`、`is_bytes`、`is_datetime`、`is_duration`、`is_array`、`is_table`、`is_tagged`）、回傳 `Maybe` 的存取子（`as_bool`、`as_int`、`as_float`、`as_string`、`as_bytes`、`as_array`、`as_table`）、`type_name` 以及建構捷徑（`null`、`bool_v`、`int_v`、`float_v`、`string_v`、`array_v`、`table_v`、`empty_table`、`empty_array`）。

`FormatRegistry` 透過 `Shared<dyn ConfigFormat>` 持有每個已登錄的配接器。`get_format` 會查詢其已登錄的識別碼，並回傳指向同一個配接器的控制代碼。路徑、副檔名與 MIME 偵測（`detect_by_path`、`detect_by_extension`、`detect_by_mime`）會以不區分大小寫的方式比對，並在釋放登錄表讀取鎖定後呼叫配接器。找不到的識別碼、副檔名或 MIME 型別會產生 `Maybe.None`。對相同識別碼重複登錄兩次會回傳 `Result.Err`。

在成功查詢並呼叫配接器之後，當已登錄 `dyn ConfigFormat` 的最後一個共享擁有者遭到銷毀時，直譯器目前會回報錯誤。

配接器將來源文字解析為 `ConfigValue`，並將受支援的值序列化回文字。呼叫端可將某個配接器產生的值傳遞給另一個配接器。

## 格式協定與選項 {#format-protocol-and-options}

`ConfigFormat` 擴展了 `Send + Sync`，並透過 `format_id()`、`display_name()`、`extensions()` 與 `mime_types()` 識別配接器。其 `parse` 與 `stringify` 方法在文字與 `ConfigValue` 之間進行轉換。對應的 `parse_with_options` 與 `stringify_with_options` 方法則接收一個 `&ConfigFormatOptions` 引數。

`ConfigFormatOptions.payload` 是公開的 `ConfigValue`。`empty_options()` 會建構一個空表。僅接受此預設值的配接器會呼叫 `options.require_empty(format_id)`。非空表或任何其他值皆會回傳 `ConfigErrorKind.UnsupportedFeature`，並帶有該格式識別碼、為零的原始碼座標，以及作為路徑的 `Maybe.None`。

`capabilities()` 會回傳具有公開欄位的 `FormatCapabilities`，呼叫端可在轉換前檢視這些欄位。`default_capabilities()` 會將 `has_null`、`has_heterogeneous_arrays` 與 `single_root` 設為 `true`。註解保留、位元組、具偏移與本地日期時間、持續時間、參考以及鍵順序保留皆預設為 `false`。每個配接器會提供其編解碼器所支援的能力集。

TOML 配接器（`toml_format()`）回報的 `has_heterogeneous_arrays` 為 `true`。舉例來說，`parse_table` 會將 `items = [1, true, "two"]` 依序讀取為整數、布林值與字串。TOML 表格使用 `Map`，因此 `preserves_key_order` 為 `false`。TOML 寫入器會以排序後的順序輸出表格名稱與鍵，並保留陣列項目（包含表格陣列）的順序。

JSON 配接器（`json_format()`）會保留整數、浮點數、字串、布林值、null、陣列與物件。對於非有限浮點數（non-finite floats），其寫入器會回傳 `ConfigErrorKind.InvalidNumber`；對於位元組、日期與持續時間等值，則會回傳 `ConfigErrorKind.UnsupportedFeature`。格式錯誤的文件會附帶 JSON 解析器的行號、欄號與位元組偏移量。

對於跨格式轉換，`convert_value_to_text` 與 `convert_text` 會套用目的端所宣告的能力（而 `validate_conversion(value, dst_caps)` 會在不寫出輸出的情況下回報將會遺失的特性）。在 `LossPolicy.AcceptWithWarnings` 下，目標為 JSON 的位元組值會轉為標準填補（padded）Base64 字母表的字串。回傳的 `ConvertedDocument` 公開了 `text` 與 `warnings`。每個 `ConversionWarning` 皆會標明原始的 `feature`、其 `coerced_to` 表示法，以及在來源文件中的 `path`。使用 `LossPolicy.Reject` 可在目的端無法直接表示該值時回傳 `ConfigErrorKind.LossyConversion` 錯誤，或使用 `LossPolicy.Accept` 靜默強制轉型。

## 頂層進入點 {#top-level-entry-points}

`core.configuration` 匯出了一個惰性初始化的內建登錄表（`builtin_registry()`），預先填入 TOML 與 JSON 配接器，以及四個便利函式：

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

實作 `ConfigFormat` 的自訂配接器可新增至以 `registry_new()` 建立的私有登錄表，或透過 `register_format` 新增至 `builtin_registry()`。

## 錯誤分類體系 {#error-taxonomy}

`ConfigError` 帶有回報錯誤的格式、結構化種類與錯誤訊息。呼叫端可直接讀取各欄位。對於在原始碼中定位的錯誤，`line` 與 `column` 從 1 開始計算；`column` 計算從行首起算的 UTF-8 位元組數。`byte_offset` 則從文件開頭起算位元組數，起始值為 0。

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

`config_err` 會建構一個將 `path` 設為 `Maybe.None` 的錯誤。`with_path(error, path)` 會回傳帶有該文件路徑的錯誤，並保留格式、種類、原始碼位置與訊息。`config_error_kind_name(&kind)` 會回傳標準變體名稱，而 `category(&kind)` 會將每個 `ConfigErrorKind` 對應至五層級的 `ConfigErrorCategory`（`EcClient`、`EcUpstream`、`EcResource`、`EcConversion`、`EcInternal`）。

`core.configuration.error` 提供了標準的 `FormatId` 輔助函式（`format_id_toml`、`format_id_json`、`format_id_yaml`、`format_id_jsonc`、`format_id_json5`、`format_id_ini`、`format_id_properties`、`format_id_hcl`、`format_id_hocon`、`format_id_nestedtext`、`format_id_kdl`、`format_id_cue`、`format_id_dhall`）。僅 TOML 與 JSON 隨附內建配接器；其餘識別碼則保留給自訂或外部配接器使用。`core.configuration.json.from_json_error` 會將 `JsonError` 轉譯為 `ConfigError`，同時保留其回報的座標與訊息。

`FormatId` 接受 1–32 個 ASCII 位元組：第一個必須為小寫 `a`–`z`，其餘可為小寫字母、數字、`_` 或 `-`。它是一個精化的 `Text`，並具備明確的 `PartialEq`、`Eq`、`Clone`、`Hash` 與 `Debug` 實作。比較與雜湊會透過唯讀借用觀察底層文字；相等的識別碼與其文字載體具有相同的雜湊值。Debug 格式化會直接以雙引號包覆已驗證的識別碼，因為允許的 ASCII 字母表中不包含任何需要跳脫的字元。

`kind` 用於識別具體的失敗原因：

| 分類 | 種類 |
|---|---|
| 語法（Syntactic） | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| 結構（Structural） | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| 資源上限（Resource limits） | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| 語意 / 結構描述（Semantic / schema） | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| 轉換（Conversion） | `LossyConversion` `UnsupportedFeature` |
| I/O | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## 組合範例 {#composition-example}

此函式會轉換包含與 JSON 相容之值的 TOML 文件。例如，`answer = 42` 會產生 `{"answer":42}`。若任一操作失敗，呼叫端會收到解析或序列化錯誤。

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

使用 `core.base.env.vars()` 可讀取行程環境變數的快照。每次迭代會產生一個包含名稱與其值的 `(Text, Text)` 配對。

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // 依您的合併策略，將其折疊進您自己的覆寫層（overlay）中
}
```

`core.configuration` 並未內建具型別的結構描述載入器、遞迴覆寫層合併器或環境變數插值器。應用程式碼應直接利用 `ConfigValue`、`ConfigFormat` 與 `core.base.env.vars()` 來組裝預設值、已解析文件與環境覆寫層。
