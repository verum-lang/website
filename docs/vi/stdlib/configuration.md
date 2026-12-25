---
sidebar_position: 11
title: "Cấu hình (configuration)"
description: "Hệ thống con cấu hình độc lập định dạng — mô hình ConfigValue, FormatRegistry, bộ điều hợp TOML và JSON, chuyển đổi chéo định dạng có kiểm tra năng lực và phân loại ConfigError."
status: regression-only
locale: "vi"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/vi/docs/stdlib/configuration"
---

# `core.configuration` — Hệ thống con cấu hình phổ quát {#core-configuration-universal-configuration-subsystem}

Một giao diện thống nhất để phân tích cú pháp, tuần tự hóa và chuyển đổi các tài liệu cấu hình qua các định dạng đã đăng ký thông qua một biểu diễn `ConfigValue` dùng chung.

## Tóm tắt kiến trúc {#architecture-summary}

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Tầng 3 — điểm đầu vào: load_text, dump_text, convert, registry       │
├──────────────────────────────────────────────────────────────────────┤
│ Tầng 2 — giao thức định dạng + sổ đăng ký, chuyển đổi, phân loại lỗi │
├──────────────────────────────────────────────────────────────────────┤
│ Tầng 1 — các bộ điều hợp định dạng tích hợp (TOML và JSON)           │
├──────────────────────────────────────────────────────────────────────┤
│ Tầng 0 — giá trị (ConfigValue ADT — trung tâm phổ quát)              │
└──────────────────────────────────────────────────────────────────────┘
```

Mỗi định dạng cấu hình triển khai `ConfigFormat`, phân tích văn bản thành `ConfigValue` và tuần tự hóa ngược `ConfigValue` thành văn bản. Việc chuyển đổi giữa hai định dạng bất kỳ được kết hợp thông qua `ConfigValue` và được xác thực dựa trên `FormatCapabilities` do định dạng đích khai báo.

## Bố cục {#layout}

| Tệp | Nội dung bên trong |
|---|---|
| `mod.vr` | Tái xuất khẩu (re-exports), `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | Kiểu dữ liệu đại số `ConfigValue`, các vị từ (`is_*`), bộ truy cập (`as_*`), `type_name`, hàm trợ giúp tạo giá trị |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | Trình phân tích cú pháp TOML 1.0 (`parse`, `parse_table`), trình ghi (`stringify`, `stringify_pretty`) và bộ điều hợp `TomlFormat` |
| `json.vr` | Bộ điều hợp JSON (`JsonFormat`) xây dựng trên `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## ConfigValue — trung tâm phạm trù {#configvalue-the-categorical-hub}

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

`core.configuration.value` cũng cung cấp các vị từ kiểu (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), các bộ truy cập trả về `Maybe` (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name`, và các hàm tạo rút gọn (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

Một `FormatRegistry` lưu giữ từng bộ điều hợp đã đăng ký phía sau `Shared<dyn ConfigFormat>`. `get_format` tra cứu định danh đã đăng ký và trả về một tay cầm tới cùng bộ điều hợp đó. Các hàm phát hiện theo đường dẫn, phần mở rộng và MIME (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) so sánh không phân biệt chữ hoa/thường và gọi các bộ điều hợp sau khi giải phóng khóa đọc của sổ đăng ký. Định danh, phần mở rộng hoặc kiểu MIME bị thiếu sẽ trả về `Maybe.None`. Việc đăng ký cùng một định danh hai lần sẽ trả về `Result.Err`.

Trình thông dịch hiện tại báo lỗi khi chủ sở hữu dùng chung cuối cùng của một `dyn ConfigFormat` đã đăng ký bị hủy, sau một lần tra cứu và gọi bộ điều hợp thành công.

Các bộ điều hợp phân tích văn bản nguồn thành `ConfigValue` và tuần tự hóa các giá trị được hỗ trợ ngược lại thành văn bản. Bên gọi có thể truyền giá trị do một bộ điều hợp tạo ra sang một bộ điều hợp khác.

## Giao thức định dạng và tùy chọn {#format-protocol-and-options}

`ConfigFormat` mở rộng `Send + Sync` và nhận diện một bộ điều hợp thông qua `format_id()`, `display_name()`, `extensions()` và `mime_types()`. Các phương thức `parse` và `stringify` của nó chuyển đổi qua lại giữa văn bản và `ConfigValue`. Các phương thức tương ứng `parse_with_options` và `stringify_with_options` nhận một đối số `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` là một `ConfigValue` công khai. `empty_options()` tạo một bảng rỗng. Các bộ điều hợp chỉ chấp nhận giá trị mặc định này sẽ gọi `options.require_empty(format_id)`. Một bảng không rỗng hoặc bất kỳ giá trị nào khác sẽ trả về `ConfigErrorKind.UnsupportedFeature` với định danh định dạng đó, tọa độ nguồn bằng không và `Maybe.None` làm đường dẫn.

`capabilities()` trả về `FormatCapabilities` với các trường công khai mà bên gọi có thể kiểm tra trước khi chuyển đổi. `default_capabilities()` đặt `has_null`, `has_heterogeneous_arrays` và `single_root` thành `true`. Việc bảo toàn chú thích, byte, ngày-giờ có độ lệch và cục bộ, khoảng thời gian (duration), tham chiếu và bảo toàn thứ tự khóa mặc định là `false`. Mỗi bộ điều hợp cung cấp các năng lực mà codec của nó hỗ trợ.

Bộ điều hợp TOML (`toml_format()`) báo cáo `has_heterogeneous_arrays` là `true`. Ví dụ, `parse_table` đọc `items = [1, true, "two"]` lần lượt là một số nguyên, một giá trị boolean và một chuỗi. Các bảng TOML sử dụng `Map`, do đó `preserves_key_order` là `false`. Trình ghi TOML phát ra tên bảng và các khóa theo thứ tự đã sắp xếp, đồng thời giữ nguyên thứ tự các phần tử mảng, bao gồm cả mảng bảng (arrays of tables).

Bộ điều hợp JSON (`json_format()`) bảo toàn số nguyên, giá trị dấu phẩy động, chuỗi, boolean, null, mảng và đối tượng. Trình ghi của nó trả về `ConfigErrorKind.InvalidNumber` cho các số thực không hữu hạn và `ConfigErrorKind.UnsupportedFeature` cho các giá trị như byte, ngày tháng và khoảng thời gian. Một tài liệu sai định dạng mang theo dòng, cột và độ lệch byte của trình phân tích cú pháp JSON.

Đối với chuyển đổi chéo định dạng, `convert_value_to_text` và `convert_text` áp dụng các năng lực đã khai báo của định dạng đích (và `validate_conversion(value, dst_caps)` báo cáo các tính năng sẽ bị mất mà không ghi đầu ra). Với `LossPolicy.AcceptWithWarnings`, một giá trị byte hướng tới JSON sẽ trở thành một chuỗi trong bảng chữ cái Base64 có đệm chuẩn. `ConvertedDocument` trả về để lộ `text` và `warnings`. Mỗi `ConversionWarning` xác định `feature` ban đầu, biểu diễn `coerced_to` của nó và `path` trong tài liệu nguồn. Sử dụng `LossPolicy.Reject` để trả về lỗi `ConfigErrorKind.LossyConversion` khi định dạng đích không thể biểu diễn trực tiếp giá trị đó, hoặc `LossPolicy.Accept` để ép kiểu một cách âm thầm.

## Các điểm đầu vào cấp cao nhất {#top-level-entry-points}

`core.configuration` xuất khẩu một sổ đăng ký tích hợp được khởi tạo lười (`builtin_registry()`) đã được điền sẵn các bộ điều hợp TOML và JSON, cùng với bốn hàm tiện ích:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Các bộ điều hợp tùy chỉnh triển khai `ConfigFormat` có thể được thêm vào một sổ đăng ký riêng tư được tạo bằng `registry_new()` hoặc thêm vào `builtin_registry()` thông qua `register_format`.

## Phân loại lỗi {#error-taxonomy}

Một `ConfigError` mang theo định dạng đã báo cáo nó, một loại (kind) có cấu trúc và một thông báo. Bên gọi có thể đọc trực tiếp từng trường. Đối với lỗi có vị trí trong mã nguồn, `line` và `column` bắt đầu từ một. Cột đếm theo số byte UTF-8 kể từ đầu dòng. `byte_offset` đếm số byte kể từ đầu tài liệu, bắt đầu từ không.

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

`config_err` tạo một lỗi với `path` được đặt thành `Maybe.None`. `with_path(error, path)` trả về một lỗi với đường dẫn tài liệu đó và giữ nguyên định dạng, loại lỗi, vị trí nguồn và thông báo. `config_error_kind_name(&kind)` trả về tên biến thể chuẩn tắc, và `category(&kind)` ánh xạ mỗi `ConfigErrorKind` vào `ConfigErrorCategory` năm cấp (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` cung cấp các hàm trợ giúp `FormatId` chuẩn tắc (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Chỉ TOML và JSON đi kèm bộ điều hợp tích hợp sẵn; các định danh còn lại có sẵn cho các bộ điều hợp tùy chỉnh hoặc bên ngoài. `core.configuration.json.from_json_error` chuyển dịch một `JsonError` thành `ConfigError` trong khi vẫn bảo toàn tọa độ và thông báo được báo cáo của nó.

`FormatId` chấp nhận 1–32 byte ASCII: byte đầu tiên phải là chữ thường `a`–`z`, và phần còn lại có thể là chữ cái thường, chữ số, `_` hoặc `-`. Đây là một `Text` tinh chỉnh với các triển khai `PartialEq`, `Eq`, `Clone`, `Hash` và `Debug` tường minh. Phép so sánh và băm quan sát văn bản nền thông qua các tham chiếu mượn chỉ đọc; các định danh bằng nhau có cùng mã băm với vật mang văn bản của chúng. Định dạng `Debug` bọc trực tiếp định danh đã được xác thực trong dấu ngoặc kép vì bảng chữ cái ASCII được phép không chứa ký tự nào cần thoát (escape).

`kind` xác định lỗi cụ thể:

| Nhóm | Các loại (Kinds) |
|---|---|
| Cú pháp | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Cấu trúc | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Giới hạn tài nguyên | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Ngữ nghĩa / lược đồ | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Chuyển đổi | `LossyConversion` `UnsupportedFeature` |
| I/O | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Ví dụ kết hợp {#composition-example}

Hàm này chuyển đổi một tài liệu TOML chứa các giá trị tương thích JSON. Ví dụ, `answer = 42` tạo ra `{"answer":42}`. Bên gọi nhận được lỗi phân tích cú pháp hoặc tuần tự hóa nếu một trong hai thao tác thất bại.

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

Sử dụng `core.base.env.vars()` để đọc bản chụp nhanh của môi trường tiến trình. Mỗi lần lặp trả về một cặp `(Text, Text)` chứa tên và giá trị của nó.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // gộp vào lớp phủ (overlay) của riêng bạn theo chiến lược hợp nhất bạn muốn
}
```

Không có trình nạp lược đồ có định kiểu, bộ hợp nhất lớp phủ đệ quy hay bộ nội suy biến môi trường tích hợp sẵn trong `core.configuration`. Mã ứng dụng tự lắp ghép các giá trị mặc định, tài liệu đã phân tích cú pháp và các lớp phủ môi trường trực tiếp từ `ConfigValue`, `ConfigFormat` và `core.base.env.vars()`.
