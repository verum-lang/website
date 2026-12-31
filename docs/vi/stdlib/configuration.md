---
sidebar_position: 11
title: "Cấu hình (configuration)"
description: "Hệ thống con cấu hình độc lập định dạng — trung tâm giá trị ConfigValue, FormatRegistry, bộ điều hợp TOML 1.0 và JSON, chuyển đổi chéo định dạng có kiểm tra năng lực và phân loại ConfigError."
status: partial
status_detail: "Các bài kiểm thử tuân thủ trên trình thông dịch đã đạt trên toàn bộ core-tests/configuration/{error,format,value,merge,convert,toml,json}, bao phủ các ID định dạng, định tuyến ConfigError, ConfigValue Clone/Debug/Eq, gộp lớp phủ, chuyển đổi có kiểm tra năng lực và khứ hồi TOML 1.0 / JSON. Việc dọn dẹp shared-dyn của FormatRegistry dưới trình thông dịch và độ tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/vi/docs/stdlib/configuration"
---

# `core.configuration` — Hệ thống con cấu hình phổ quát {#core-configuration-universal-configuration-subsystem}

`core.configuration` cung cấp một bề mặt thống nhất tại **Ring 2 (data)** để phân tích cú pháp, tuần tự hóa và chuyển đổi các tài liệu cấu hình qua các định dạng thông qua một biểu diễn `ConfigValue` dùng chung. Các bộ điều hợp tích hợp bao phủ **TOML 1.0** (`core.configuration.toml`) và **JSON** (`core.configuration.json`), còn các định dạng tùy chỉnh được gắn vào cùng `FormatRegistry` đó thông qua giao thức `ConfigFormat`.

**Khi nào chọn `core.configuration` thay vì `core.encoding`:**

- Dùng `core.configuration` cho các tệp cấu hình do con người biên soạn (bản kê khai, thiết lập dịch vụ, tài liệu TOML), tự động nhận diện định dạng theo đường dẫn/phần mở rộng/MIME và chuyển đổi chéo định dạng có kiểm tra năng lực kèm chính sách mất mát dữ liệu tường minh.
- Dùng trực tiếp [`core.encoding`](/vi/docs/stdlib/encoding) cho trao đổi dữ liệu máy ở định dạng truyền dẫn (JSON, Base64, hex, varint, JSON Pointer) mà không cần lớp trừu tượng trung tâm cấu hình.

## Bắt đầu nhanh {#quick-start}

### Hàm trợ giúp phân tích TOML thuần và định danh định dạng (chạy được không cần I/O đĩa) {#pure-toml-helpers}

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

### Tự động nhận diện định dạng từ đường dẫn tệp {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Tự động nhận diện định dạng từ phần mở rộng tên tệp qua builtin_registry().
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

    // Tuần tự hóa ConfigValue đã phân tích dưới dạng JSON qua builtin_registry().
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Chọn API cấu hình {#choosing-a-configuration-api}

| Nhu cầu | API | Ghi chú |
| --- | --- | --- |
| Phân tích cú pháp hoặc định dạng TOML 1.0 trực tiếp | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Bề mặt `TomlValue` / `TomlError` trực tiếp với chi phí tra cứu sổ đăng ký bằng không |
| Tự động nhận diện định dạng cấu hình từ tên tệp | `load_text_for_path(text, &filename)` | Định tuyến `.toml` và `.json` qua `builtin_registry()` thành `ConfigValue` |
| Phân tích cú pháp hoặc xuất dữ liệu với định danh định dạng tường minh | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Lựa chọn định dạng tất định mà không phụ thuộc vào phần mở rộng tệp |
| Chuyển đổi tài liệu giữa các định dạng có kiểm tra độ trung thực | `convert(text, &src_id, &dst_id, policy)` | Cưỡng chế `LossPolicy` và báo cáo `ConversionWarning` khi định dạng đích thiếu kiểu của định dạng nguồn |
| Xếp lớp cấu hình mặc định nền với ghi đè theo môi trường | `merge_values` / `merge_tables` (`core.configuration.value`) | Gộp lớp phủ sâu đệ quy trên các bảng `ConfigValue` |
| Trao đổi dữ liệu máy ở định dạng truyền dẫn (JSON, Base64, hex, varint) | [`core.encoding`](/vi/docs/stdlib/encoding) | Các bộ mã hóa/giải mã cấp thấp hơn không kèm lớp trừu tượng trung tâm cấu hình hay lớp phủ |

## Bố cục mô-đun {#module-layout}

| Tệp | Nội dung |
| --- | --- |
| `mod.vr` | Xuất lại tại gốc, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | Kiểu dữ liệu đại số `ConfigValue` gồm 14 biến thể, vị từ (`is_*`), bộ truy cập (`as_*`), `type_name`, hàm tạo và gộp lớp phủ đệ quy (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, các hàm trợ giúp tra cứu & nhận diện. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` và các hàm trợ giúp chuẩn tắc `format_id_*`. |
| `toml.vr` | Bộ phân tích TOML 1.0 (`parse`, `parse_table`), bộ tuần tự hóa (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | Bộ điều hợp JSON (`JsonFormat`, `json_format`) trên `core.encoding.json` với `json_to_config_value`, `json_from_config_value`, `from_json_error` và `register_json_format`. |

## Điểm đầu vào cấp cao nhất (`core.configuration`) {#top-level-entry-points-core-configuration}

Gốc mô-đun duy trì một sổ đăng ký đơn thể được khởi tạo lười (`builtin_registry()`) nhằm công bố các bộ điều hợp TOML và JSON ở lần truy cập đầu tiên.

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Trả về sổ đăng ký dùng chung đã điền sẵn TOML và JSON. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Phân tích `text` bằng bộ điều hợp đã đăng ký cho `format_id`. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Tự động nhận diện định dạng từ phần mở rộng của `filename` và phân tích `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Tuần tự hóa `value` bằng bộ điều hợp đã đăng ký cho `format_id`. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Phân tích với `src_id`, áp dụng kiểm tra năng lực dưới `policy` và tuần tự hóa với `dst_id`. |

## `ConfigValue` — Trung tâm giá trị phổ quát {#configvalue-universal-value-hub}

`ConfigValue` triển khai `Clone` (sao chép sâu đệ quy), `Debug`, `PartialEq` theo cấu trúc và `Eq`. Mọi bộ điều hợp định dạng đều phân tích thành `ConfigValue` và tuần tự hóa các biến thể được hỗ trợ ngược về văn bản.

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

### Vị từ, bộ truy cập và hàm tạo {#predicates-accessors-and-constructors}

Tất cả các hàm dưới đây được định nghĩa trong `core.configuration.value` và được xuất lại tại `core.configuration`:

| Nhóm | Các hàm | Ghi chú |
| --- | --- | --- |
| Vị từ (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` khớp `ConfigInt` hoặc `ConfigFloat`; `is_datetime` khớp cả bốn biến thể thời gian. |
| Bộ truy cập giá trị | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` cũng mở rộng `ConfigInt` thành `Float`. |
| Bộ truy cập mượn | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Mượn tải trọng mà không cần nhân bản. |
| Chẩn đoán | `type_name(&ConfigValue) -> Text` | Trả về `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` hoặc `"tagged:<tag>"`. |
| Hàm tạo | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Các hàm tạo giá trị ngắn gọn cho khởi tạo bằng mã. |
| Gộp lớp phủ | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Gộp đệ quy bất biến: các mục `ConfigTable` lồng nhau được gộp theo từng khóa trong khi các giá trị vô hướng và mảng từ `overlay` thay thế `base`. |

## `ConfigFormat`, `FormatCapabilities` và `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### Giao thức `ConfigFormat` và `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` mở rộng `Send + Sync` để các bộ điều hợp có thể được chia sẻ an toàn giữa các luồng bên trong `FormatRegistry`:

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

`ConfigFormatOptions` mang một trường công khai `payload: ConfigValue`. `empty_options()` tạo một bảng rỗng; các bộ điều hợp không có tùy chọn cấu hình gọi `options.require_empty(format_id)`, vốn trả về `ConfigErrorKind.UnsupportedFeature` trên mọi tải trọng khác rỗng.

### `FormatCapabilities` {#formatcapabilities}

Mọi trường của `FormatCapabilities` đều là một `Bool` công khai. `default_capabilities()` bật `has_null`, `has_heterogeneous_arrays` và `single_root` và đặt tất cả các trường khác thành `false`:

| Trường | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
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

`FormatRegistry` lưu trữ các mục `Shared<dyn ConfigFormat>` dưới một `RwLock`. Các thao tác tra cứu nhân bản handle `Shared` và giải phóng khóa đọc trước khi chạy mã bộ điều hợp. Tra cứu theo phần mở rộng, đường dẫn và MIME không phân biệt chữ hoa/thường ASCII.

| Hàm | Chữ ký | Mô tả |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Tạo một sổ đăng ký riêng tư rỗng. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Đăng ký một bộ điều hợp; từ chối các `format_id` trùng lặp. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Tra cứu theo `FormatId` chính xác. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Khớp phần mở rộng (không có dấu chấm đứng trước), không phân biệt hoa thường. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Trích xuất phần mở rộng của đoạn đường dẫn cuối cùng và đối khớp. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Khớp kiểu MIME đã đăng ký, không phân biệt hoa thường. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Chụp nhanh tất cả các giá trị `FormatId` đã đăng ký. |

:::note{title="Lưu ý về hàm hủy trong trình thông dịch"}
Dưới trình thông dịch, việc hủy chủ sở hữu `Shared<dyn ConfigFormat>` cuối cùng sau một lần tra cứu sổ đăng ký và gọi bộ điều hợp thành công hiện đang báo một lỗi dọn dẹp.
:::

## Chuyển đổi chéo định dạng và `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` kết hợp phân tích cú pháp, kiểm tra năng lực, ép kiểu và tuần tự hóa:

| Thành phần | Chữ ký / Trường | Mô tả |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Chọn việc các tính năng không được định dạng đích hỗ trợ sẽ thất bại (`ConfigErrorKind.LossyConversion`), ép kiểu âm thầm, hay ép kiểu kèm cảnh báo có cấu trúc. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Mô tả một giá trị đã ép kiểu và đường dẫn dấu chấm/chỉ số của nó (`""` tại gốc). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Văn bản đích cộng với các cảnh báo đã thu thập (rỗng dưới `Reject` và `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Duyệt thử trả về các mục `"<path>: <feature>"` (`"<root>: <feature>"` tại gốc; `"local-date-or-time"` cho `ConfigLocalDate`/`ConfigLocalTime`; không đệ quy vào phần tải `ConfigTagged`) cho mọi giá trị sẽ bị mất; danh sách rỗng nghĩa là không mất mát. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Ép kiểu `value` sang `dst.capabilities()` dưới `policy` và chuyển thành chuỗi. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Phân tích `source` bằng `src`, rồi chạy `convert_value_to_text` sang `dst`. |

Khi `policy` là `Accept` hoặc `AcceptWithWarnings`, các tính năng vắng mặt trong `FormatCapabilities` của đích được ép kiểu như sau:

| Biến thể nguồn | Năng lực đích được kiểm tra | Biểu diễn sau ép kiểu |
| --- | --- | --- |
| `ConfigNull` | `has_null` | Chuỗi rỗng `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | Chuỗi Base64 có đệm chuẩn (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | Chuỗi RFC 3339 (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | Chuỗi RFC 3339 (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Văn bản khoảng thời gian thu gọn (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, kèm dấu `"-"` ở đầu cho khoảng thời gian âm; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(luôn gây mất mát)* | Tước bỏ thẻ và ép kiểu đệ quy `payload` (`coerced_to: "untagged-payload"`). |
| `ConfigArray` không đồng nhất | `has_heterogeneous_arrays` | Mảng các giá trị phần tử đã chuỗi hóa (`""` cho null, `"true"`/`"false"` cho boolean, văn bản thập phân cho số nguyên/số thực, văn bản thô cho chuỗi, Base64 cho byte, RFC 3339 cho thời gian, văn bản thu gọn cho khoảng thời gian, phần tải bỏ thẻ cho giá trị gắn thẻ, `[a, b]` cho mảng lồng nhau và `{k=v}` cho bảng lồng nhau; `coerced_to: "string-array"`). |

## Các bộ điều hợp định dạng tích hợp sẵn {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` hiện thực trình phân tích và tuần tự hóa [TOML 1.0.0](https://toml.io/en/v1.0.0) nghiêm ngặt với các giới hạn tài nguyên tích hợp (độ sâu 128, chuỗi 32 MiB, mảng 1.000.000 phần tử, bảng 1.000.000 khóa).

- **`TomlValue` (10 biến thể):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` & `TomlErrorKind`:** `TomlError` công khai `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (dòng đánh số từ 1 và cột byte UTF-8) và `message(&self) -> &Text`, và triển khai `Display`, `Debug`, `PartialEq` và `Eq`. `TomlErrorKind` có 16 biến thể (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Hàm | Chữ ký | Mô tả |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Phân tích tài liệu TOML thành `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Phân tích trực tiếp thành bản đồ bảng gốc. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Biểu diễn nội tuyến thu gọn. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Bố cục bảng nhiều dòng với khóa/bảng con đã sắp xếp trong khi vẫn bảo toàn thứ tự phần tử mảng bảng. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Nhúng không mất mát vào `ConfigValue`. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Nghịch đảo bộ phận; từ chối `ConfigNull`, `ConfigBytes`, `ConfigDuration` và `ConfigTagged` với `UnsupportedFeature`. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | Bộ điều hợp `ConfigFormat` (`format_id = "toml"`, phần mở rộng `"toml"`, MIME `"application/toml"` và `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Đăng ký `TomlFormat` vào `reg`. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` bọc `core.encoding.json` thành một bộ điều hợp `ConfigFormat` (`format_id = "json"`, phần mở rộng `"json"`, MIME `"application/json"`). Khác với `core.configuration.toml`, các hàm trợ giúp chuyển đổi của nó mang tiền tố `json_`:

| Hàm | Chữ ký | Mô tả |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Khởi tạo bộ điều hợp `ConfigFormat` cho JSON. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Nhúng không mất mát bảo toàn `JsonInt`, `JsonFloat`, `JsonNull`, mảng và đối tượng. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Từ chối số thực không hữu hạn (`InvalidNumber`) và các biến thể không thuộc JSON như byte, ngày giờ, khoảng thời gian và giá trị gắn thẻ (`UnsupportedFeature`). |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Chuyển đổi `JsonError` trong khi bảo toàn dòng, cột, độ lệch byte và thông điệp. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Đăng ký `JsonFormat` vào `registry`. |

## Phân loại lỗi {#error-taxonomy}

Một `ConfigError` mang `format_id` phát sinh, `kind` có cấu trúc, tọa độ nguồn (`line` và `column` đánh số từ 1 với cột byte UTF-8; `byte_offset` đánh số từ 0), `message` dễ đọc và `path` tài liệu tùy chọn:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` đặt `path` thành `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` gắn `Maybe.Some(path)` trong khi bảo toàn mọi trường khác.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` ánh xạ từng loại lỗi tới `ConfigErrorCategory` năm mức (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`). `ConfigError`, `ConfigErrorKind` và `ConfigErrorCategory` đều triển khai `Display`, `Debug`, `PartialEq`, `Eq` và `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` trả về tên biến thể chuẩn tắc. Lưu ý rằng `config_error_kind_name` nằm trong **`core.configuration.error`** và **không** được xuất lại tại gốc `core.configuration`.

### `FormatId` và các hàm trợ giúp chuẩn tắc {#formatid-and-canonical-helpers}

`FormatId` là một `Text` tinh chế (refined) chấp nhận 1–32 byte ASCII: byte đầu tiên phải là chữ thường `a`–`z`, và các byte còn lại có thể là `a`–`z`, `0`–`9`, `_` hoặc `-`. Nó triển khai `PartialEq`, `Eq`, `Clone`, `Hash` và `Debug` trực tiếp trên vật mang `Text` nền tảng của mình.

`core.configuration.error` (được xuất lại tại gốc) định nghĩa 13 hàm tạo `FormatId` chuẩn tắc: `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue` và `format_id_dhall`. Chỉ TOML và JSON đi kèm bộ điều hợp tích hợp; các định danh còn lại được dành riêng cho các bộ điều hợp tùy chỉnh đăng ký với `FormatRegistry`.

### Các biến thể `ConfigErrorKind` {#configerrorkind-variants}

| Nhóm | `ConfigErrorCategory` | Các biến thể |
| --- | --- | --- |
| Cú pháp | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Cấu trúc | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Ngữ nghĩa / lược đồ | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Giới hạn tài nguyên | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Chuyển đổi | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| I/O | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Ví dụ minh họa TOML ↔ JSON {#worked-toml-json-examples}

### Kết hợp bộ điều hợp trực tiếp (tập con không mất mát) {#direct-adapter-composition-lossless-subset}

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

### Chuyển đổi có kiểm tra năng lực kèm cảnh báo {#capability-checked-conversion-with-warnings}

Khi một tài liệu TOML chứa một ngày giờ gốc (thứ mà JSON không có), `LossPolicy.AcceptWithWarnings` ép kiểu nó thành một chuỗi RFC 3339 và báo cáo đường dẫn tài liệu chính xác:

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

### Phủ lớp cấu hình và biến môi trường {#layering-configuration-and-environment-variables}

Dùng `merge_values` / `merge_tables` để phủ lớp các giá trị mặc định, thiết lập từ tệp và ghi đè từ môi trường mà không làm biến đổi đầu vào (`core.configuration` không bao gồm trình gắn lược đồ định kiểu tích hợp sẵn hay trình nội suy mẫu):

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

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` và `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) và [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — vị từ, bộ truy cập `ConfigValue`, `Clone`/`Debug`/`Eq` đệ quy và `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) và [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — tùy chọn giao thức và năng lực được bao phủ dưới trình thông dịch; việc dọn dẹp `Shared<dyn ConfigFormat>` được theo dõi riêng. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — xác thực, ép kiểu `LossPolicy` và chẩn đoán đường dẫn lồng nhau. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — trình phân tích, trình ghi in đẹp, đường dẫn bảng và dữ liệu mẫu bản kê khai TOML 1.0. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — khứ hồi bộ điều hợp JSON và chuyển đổi lỗi. |

## Xem thêm {#see-also}

- [`core.encoding`](/vi/docs/stdlib/encoding) — bộ giải mã/mã hóa JSON và Base64 nền tảng.
- [`core.time`](/vi/docs/stdlib/time) — các vật mang `Rfc3339Time` và `Duration` được nhúng trong `ConfigValue`.
- [`core.cog`](/vi/docs/stdlib/cog) — bản kê khai gói được phân tích bằng `core.configuration.toml`.
- [`core.base`](/vi/docs/stdlib/base) — `core.base.env.vars()` cho lớp phủ môi trường tiến trình.
