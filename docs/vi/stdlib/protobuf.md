---
sidebar_position: 36
title: "core.protobuf — Bộ mã hóa/giải mã định dạng dây Protocol Buffers"
description: "Bộ mã hóa định dạng dây Protocol Buffers cấp thấp và bộ giải mã luồng ProtobufCursor với các nguyên thủy varint, ZigZag, độ rộng cố định và phân định độ dài có giới hạn."
status: partial
status_detail: "core-tests/protobuf/wire ở trạng thái stable và core-tests/protobuf/error có độ bao phủ partial dưới trình thông dịch; sự tương đương native AOT đầy đủ vẫn đang được theo dõi."
locale: "vi"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/vi/docs/stdlib/protobuf"
---

# `core.protobuf` — Bộ mã hóa/giải mã định dạng dây Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` cung cấp một bộ mã hóa cấp thấp và bộ giải mã dạng luồng cho [định dạng dây Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) ở **Vòng 5 (domain)**. Mô-đun này mang lại cho bạn các nguyên thủy tầng dây cần thiết để dựng phong bì gRPC/Connect, tương tác liên thông với các dịch vụ protobuf bên ngoài, hoặc đóng khung giao thức nhị phân tùy chỉnh mà không cần kéo theo bộ sinh mã.

Việc sinh mã `.proto` theo lược đồ được giữ có chủ ý bên ngoài mô-đun này — hãy kết hợp trực tiếp `core.protobuf` với các kiểu Verum thông thường.

## Khởi động nhanh: mã hóa và giải mã một thông điệp {#quick-start}

Ví dụ này mã hóa một thông điệp gồm các trường varint, số nguyên có dấu ZigZag, chuỗi và fixed64, sau đó giải mã nó bằng `Cursor` (bí danh tái xuất của `ProtobufCursor`) đồng thời bỏ qua các trường chưa biết:

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## Chọn nguyên thủy tầng dây protobuf {#choosing-a-protobuf-primitive}

| Nhu cầu | Nguyên thủy dây | Ghi chú |
| --- | --- | --- |
| Số nguyên không âm, giá trị boolean và enum (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Varint cơ số 128 gọn nhẹ (1–10 byte); tránh dùng cho số nguyên âm xuất hiện thường xuyên |
| Số nguyên có dấu trong đó giá trị âm phổ biến (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Áp dụng mã hóa ZigZag để `-1`, `-2`, ... chỉ chiếm 1 byte thay vì 10 byte |
| Mã băm, tập bit hoặc số thực dấu phẩy động IEEE độ rộng cố định 32/64-bit | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Bố cục little-endian 4 hoặc 8 byte cố định (`WireType.Fixed32` / `WireType.Fixed64`) |
| Chuỗi UTF-8, khối byte, thông điệp nhúng hoặc trường lặp đóng gói | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Tải trọng có tiền tố độ dài, bị giới hạn khi giải mã bởi `MAX_LENGTH_DELIM` |
| Giải mã tương thích xuôi với các trường chưa biết | `cursor.skip(wire_type)` | Bước qua các số trường không nhận diện được; từ chối các nhóm proto2 đã lỗi thời với `UnsupportedGroup` |
| Tệp cấu hình người đọc được hoặc tải trọng JSON/Base64/hex | [`core.configuration`](/vi/docs/stdlib/configuration) / [`core.encoding`](/vi/docs/stdlib/encoding) | Ưu tiên các bộ mã hóa/giải mã văn bản/cấu hình khi khả năng đọc không cần lược đồ quan trọng hơn độ gọn nhị phân trên dây |

## Bố cục mô-đun {#module-layout}

| Mô-đun | Thành phần xuất ra |
| --- | --- |
| `core.protobuf` | Tái xuất ở gốc: `WireType`, `Cursor` (bí danh của `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Mô-đun định nghĩa cho `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`**, và mọi hàm mã hóa/giải mã. |
| `core.protobuf.error` | `ProtobufError` và `DecodeResult<T> is Result<T, ProtobufError>`. |

## Các kiểu dây và thẻ {#wire-types-and-tags}

`WireType` mô hình hóa bốn kiểu dây protobuf đang hoạt động và từ chối tường minh các thẻ nhóm proto2 đã lỗi thời (`3` và `4`):

| Giá trị dây | Biến thể `WireType` | Kiểu trường Protobuf |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, thông điệp nhúng, trường lặp đóng gói |
| `3`, `4` | *(bị từ chối)* | Bắt đầu/kết thúc nhóm proto2 lỗi thời — `WireType.from_u8` trả về `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(bị từ chối)* | `WireType.from_u8` trả về `ProtobufError.InvalidWireType(b)` |

Các phương thức và hàm trợ giúp thẻ:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — tính `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — phát ra `tag_value` dưới dạng varint

Số trường `0` được đặc tả protobuf dành riêng; `read_tag` từ chối nó với `ProtobufError.InvalidFieldNumber(0)`.

## API bộ mã hóa {#encoder-api}

Mọi bộ mã hóa đều nối các byte little-endian vào `out: &mut List<Byte>`:

| Hàm | Chữ ký | Mã hóa dây |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Varint không dấu cơ số 128 (1–10 byte). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | ZigZag 32-bit + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | ZigZag 64-bit + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | Số nguyên little-endian 4 byte. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | Số nguyên little-endian 8 byte. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | Mẫu bit IEEE 754 `f32` qua `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | Mẫu bit IEEE 754 `f64` qua `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` hoặc `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Độ dài byte varint + các byte UTF-8 thô. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Độ dài byte varint + các byte thô. |

Các hàm trợ giúp chuyển đổi ZigZag thuần túy cũng được xuất ra:

- `encode_zigzag_32(n: Int32) -> UInt32` và `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` và `decode_zigzag_64(n: UInt64) -> Int64`

## Các hàm giải mã phi trạng thái {#stateless-decoder-functions}

Mỗi bộ giải mã cấp thấp nhận `buf: &[Byte]` và độ lệch byte `pos: Int`, trả về `Result<(T, Int), ProtobufError>` gồm giá trị đã giải mã và vị trí con trỏ đã cập nhật:

| Hàm | Chữ ký | Xác thực |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Giới hạn 10 byte; từ chối các bit tràn ở byte thứ 10 (`(b & 0x7F) > 1`) bằng `ProtobufError.VarintOverflow` để các mã hóa không chuẩn tắc không thể bí danh hóa các giá trị `UInt64`. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + giải mã ZigZag 32-bit. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + giải mã ZigZag 64-bit. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | Đọc little-endian 4 byte; `UnexpectedEof` nếu còn ít hơn 4 byte. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Đọc little-endian 8 byte; `UnexpectedEof` nếu còn ít hơn 8 byte. |

:::note{title="Chưa có các hàm trợ giúp read_float32 / read_float64"}
`core.protobuf.wire` cung cấp `write_float32` và `write_float64`, nhưng hiện chưa có các hàm đọc tương ứng `read_float32` và `read_float64`. Hãy giải mã các trường float/double IEEE 754 bằng cách đọc mẫu bit thô với `read_fixed32` hoặc `read_fixed64` (hoặc `Cursor.read_fixed32` / `Cursor.read_fixed64`) rồi chuyển đổi các bit trong mã bên gọi.
:::

## Trình đọc dạng luồng — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (được tái xuất tại `core.protobuf` dưới tên `Cursor`) sở hữu một bản sao `buf: List<Byte>` và theo dõi `pos: Int`. **Cả `buf` lẫn `pos` đều là riêng tư (private)** — hãy kiểm tra tiến độ con trỏ qua `position()` và `at_end()`, và đọc các lát cắt nhúng qua `read_length_delim_view()`.

```verum
// Được định nghĩa trong core.protobuf.wire (các trường là private):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Phương thức | Chữ ký | Hành vi |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Sao chép `buf` vào một `List<Byte>` nội bộ (`List.from_slice(buf)`) bắt đầu tại `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true` khi `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Độ lệch byte hiện tại tính từ đầu bộ đệm. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Giải mã varint thẻ, xác thực kiểu dây, từ chối số trường `0`. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Đọc varint 64-bit không dấu. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Đọc varint có dấu ZigZag. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Đọc số nguyên little-endian 4 byte hoặc 8 byte. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Đọc varint (`0` là `false`, khác 0 là `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Xác thực độ dài so với `MAX_LENGTH_DELIM` và biên bộ đệm, dịch `pos`, và trả về các độ lệch `(start, len)` mà không cấp phát bản sao. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Đọc lát cắt phân định độ dài và xác thực UTF-8 (`InvalidUtf8` nếu byte không hợp lệ). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Đọc lát cắt phân định độ dài vào một `List<Byte>` có sở hữu. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Tiến qua một trường có kiểu dây đã cho. |

### Giới hạn an toàn cho đầu vào thù địch (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` là **`32 * 1024 * 1024`** (32 MiB) và phải được mount từ `core.protobuf.wire` (không được tái xuất tại gốc `core.protobuf`). `read_length_delim_view` phòng thủ trước các cuộc tấn công hết bộ nhớ (OOM) và tràn số nguyên qua ba lớp:

1. Từ chối độ dài dây vượt quá `Int.MAX` (trả về `LengthTooLarge` với `declared: -1` và `limit: MAX_LENGTH_DELIM`).
2. Từ chối độ dài dây vượt quá `MAX_LENGTH_DELIM` trước mọi cấp phát (trả về `LengthTooLarge`).
3. Kiểm tra `pos + len` để phát hiện cuộn vòng và vượt biên bộ đệm (trả về `InvalidLength`).

## Thông điệp nhúng và chuyển tiếp trường chưa biết {#embedded-messages-and-unknown-field-forwarding}

Vì các trường bộ đệm và độ lệch của `ProtobufCursor` là riêng tư, hãy giữ lát cắt `wire: &[Byte]` gốc bên cạnh `cursor` khi giải mã thông điệp lồng nhau hoặc bảo toàn nguyên vẹn từng byte các trường chưa biết:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Giải mã thông điệp lồng nhau phân định độ dài mà không sao chép lát cắt trước.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Chuyển tiếp nguyên văn một trường chưa biết sang bộ đệm protobuf đầu ra.
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## Mô hình lỗi {#error-model}

`ProtobufError` cài đặt `Display`, `Debug`, `PartialEq`, và `Eq`, còn `DecodeResult<T>` là `Result<T, ProtobufError>`:

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| Biến thể | Tải trọng | Khi nào được trả về |
| --- | --- | --- |
| `UnexpectedEof` | *(không có)* | Đầu vào kết thúc giữa thẻ, giữa varint, hoặc giữa trường cố định. |
| `VarintOverflow` | *(không có)* | Varint vượt quá 10 byte hoặc mang các bit cao không hợp lệ ở byte thứ 10. |
| `InvalidWireType` | `(UInt8)` | 3 bit thấp của thẻ nằm ngoài `{0, 1, 2, 3, 4, 5}` (cụ thể là `6` hoặc `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | Tải trọng phân định độ dài vượt quá số byte còn lại trong bộ đệm. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | Độ dài khai báo vượt quá `MAX_LENGTH_DELIM` (32 MiB) hoặc `Int.MAX`. |
| `InvalidUtf8` | *(không có)* | `read_string` gặp các byte UTF-8 không hợp lệ. |
| `InvalidFieldNumber` | `(UInt64)` | Thẻ giải mã ra số trường dành riêng `0`. |
| `UnsupportedGroup` | *(không có)* | Kiểu dây nhóm proto2 lỗi thời `3` hoặc `4`. |

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Chỉ tái xuất ở gốc. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — các biến thể `ProtobufError`, ma trận bằng nhau, `Display`, và `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, varint 10-byte chuẩn tắc, ZigZag, độ rộng cố định, `ProtobufCursor`, `MAX_LENGTH_DELIM`, và `skip` dưới trình thông dịch. |

## Xem thêm {#see-also}

- [`core.encoding`](/vi/docs/stdlib/encoding) — bộ mã hóa/giải mã JSON, Base64, hex, và varint độc lập.
- [`core.net` / HTTP/2](/vi/docs/stdlib/http2) — đóng khung HTTP/2 được dùng bên dưới gRPC và Connect.
- [`core.compress`](/vi/docs/stdlib/compress) — nén thông điệp gzip và Zstd.
