---
title: "core.protobuf — Bộ mã hóa/giải mã định dạng dây Protocol Buffers"
description: "Bộ mã hóa / giải mã cấp thấp cho định dạng dây Protocol Buffers chuẩn tắc (google.protobuf của Google). Mã hóa tag / varint / cố định / phân định độ dài với trình đọc dạng luồng Cursor và các hàm trợ giúp xem không sao chép."
status: regression-only
locale: "vi"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c78847b78dd5578a"
slug: "/vi/docs/stdlib/protobuf"
---

# `core.protobuf` — Bộ mã hóa/giải mã định dạng dây Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

Bộ mã hóa / giải mã cấp thấp cho định dạng dây Protocol Buffers chuẩn tắc.
Đủ để tự xây dựng thủ công bố cục thông điệp cho máy khách và máy chủ gRPC
hoặc Connect, tích hợp với các dịch vụ bên ngoài giao tiếp bằng protobuf,
hoặc triển khai các giao thức nhị phân chuyên biệt tái sử dụng từ vựng đóng
khung varint / phân định độ dài.

Mô-đun này không cung cấp tính năng sinh mã theo lược đồ từ tệp `.proto`;
`core.protobuf` chủ ý dừng lại ở tầng dây để người gọi có thể kết hợp nó với
bất kỳ ADT nào mình chọn.

## Căn chỉnh đặc tả {#spec-alignment}

| Khía cạnh | Tài liệu gốc |
|---------|-----------|
| Định dạng dây | [Đặc tả định dạng dây Protocol Buffers của Google](https://protobuf.dev/programming-guides/encoding/) |
| Mã hóa Varint | Cơ số 128 little-endian; MSB = bit tiếp nối |
| Mã hóa số nguyên có dấu ZigZag | `(n << 1) ^ (n >> 31)` (32-bit), `(n << 1) ^ (n >> 63)` (64-bit) |
| Fixed32 / Fixed64 | `bitcast` IEEE 754 cho `float` / `double`; little-endian |
| Phân định độ dài | Tiền tố độ dài varint, sau đó là `len` byte thô |
| Kiểu dây nhóm (3, 4) | Bị từ chối — chỉ dành cho proto2, đã bị loại bỏ theo đặc tả |

## Bố cục mô-đun {#module-layout}

| Mô-đun con | Mục đích |
|-----------|---------|
| `core.protobuf.wire` | `WireType`, bộ mã hóa/giải mã varint / ZigZag / cố định / phân định độ dài, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Các kiểu dây {#wire-types}

| Giá trị dây | Biến thể | Dùng cho |
|------------|---------|----------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, thông điệp nhúng, lặp đóng gói |
| 3 | *(không có biến thể — bị từ chối)* | bắt đầu nhóm proto2; `WireType` không mô hình hóa nó và `WireType.from_u8` trả về `ProtobufError.UnsupportedGroup` |
| 4 | *(không có biến thể — bị từ chối)* | kết thúc nhóm proto2; như trên |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Mã hóa thẻ (Tag) {#tag-encoding}

Một thẻ là một varint bằng `(field_number << 3) | wire_type`:

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

Số hiệu trường `0` được dành riêng (quá trình giải mã từ chối nó bằng
`ProtobufError.InvalidFieldNumber(0)`).

## API bộ mã hóa {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

Quy tắc:

- `write_string` / `write_bytes` gắn thêm varint độ dài ở đầu, sau đó nối
  các byte thô (không xác thực lại UTF-8 khi ghi — bề mặt `Text` bảo đảm
  UTF-8 ngay từ khi khởi tạo).
- `write_float32` / `write_float64` phát ra mẫu bit IEEE 754 thông qua
  `to_bits` + `write_fixed32 / _64` — không chồng lấn (zero-aliasing),
  không chuyển đổi vòng qua `Text`.
- Việc cấu thành một thông điệp đầy đủ tuân thủ nghiêm ngặt thứ tự thẻ-trước-tải-sau:

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## Mã hóa varint có dấu ZigZag {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Được triển khai bởi bốn hàm trợ giúp thuần túy:

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` kết hợp `encode_zigzag_*` với
`write_varint`; `read_sint32` / `read_sint64` kết hợp phép nghịch đảo.

## API bộ giải mã (cấp thấp) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Mỗi hàm trả về `(decoded_value, new_pos)` để người gọi có thể nối tiếp
các lượt đọc từ cùng một bộ đệm mà không cần tự quản lý biến vị trí tường minh.
`new_pos - pos` là số byte đã tiêu thụ.

## Trình đọc dạng luồng — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // chuyển tiếp các trường không xác định
    }
}
```

Bảng tham chiếu phương thức của Cursor:

| Phương thức | Trả về |
|--------|---------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | số nguyên đã giải mã |
| `read_fixed32` / `read_fixed64` | đã giải mã theo little-endian |
| `read_bool()` | `Bool` từ varint (`0` ↔ `false`, khác 0 ↔ `true`) |
| `read_string()` | `Text` đã xác thực UTF-8 (sinh `InvalidUtf8` khi đầu vào lỗi) |
| `read_bytes()` | `List<Byte>` được sở hữu |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — chế độ xem không sao chép vào `buf` |
| `skip(wire_type)` | tiến qua một trường có hình dạng không xác định |
| `at_end()` | `Bool` — đúng khi `pos == buf.len()` |

Dạng `read_length_delim_view` là đường dẫn tối quan trọng về hiệu năng
cho các bộ giải mã gRPC / Connect không sao chép — người gọi cắt lát trực tiếp
vào bộ đệm nguồn thay vì cấp phát một `List<Byte>` mới.

## Mô hình lỗi {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| Biến thể | Khi nào |
|---------|------|
| `UnexpectedEof` | Trình đọc chạm cuối bộ đệm ở giữa trường |
| `VarintOverflow` | Chuỗi tiếp nối varint vượt quá 10 byte (giới hạn đặc tả) |
| `InvalidWireType { bits }` | 3 bit thấp không thuộc `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | Tiền tố phân định độ dài > phần bộ đệm còn lại |
| `InvalidUtf8` | `read_string` thất bại khi xác thực giá trị vô hướng Unicode |
| `InvalidFieldNumber(0)` | Số hiệu trường 0 (được đặc tả dành riêng) |
| `UnsupportedGroup` | Kiểu dây 3 hoặc 4 (các nhóm proto2 đã lỗi thời) |

## Lưu ý về hiệu năng {#performance-notes}

- Đọc / ghi varint là một vòng lặp chặt được giới hạn ở 10 byte (mức trần
  theo đặc tả để ngăn tràn `UInt64`). `VarintOverflow` kích hoạt nếu đầu vào
  độc hại giữ bit tiếp nối được bật quá 10 byte.
- Các thao tác đọc / ghi độ rộng cố định là một lệnh nạp / lưu little-endian
  duy nhất; trên x86-64 chúng biên dịch thành `MOV` (đường dẫn AOT) hoặc một
  lệnh sao chép bộ nhớ 4/8 byte (trình thông dịch).
- `read_length_delim_view` trả về cặp `(offset, len)` để người gọi có thể cắt
  lát vào bộ đệm đầu vào mà không sao chép — đường dẫn nóng cho gRPC không sao chép.
- Xác thực UTF-8 trong `read_string` sử dụng cùng DFA như
  `core.text.text.from_utf8`; có đường dẫn nhanh cho ASCII hợp lệ.

## Chuyển tiếp trường không xác định {#unknown-field-forwarding}

Một máy chủ gRPC triển khai lược đồ phiên bản N phải chuyển tiếp nguyên vẹn
các trường không xác định từ yêu cầu đến sang các dịch vụ thượng nguồn. Lời gọi
`Cursor.skip(wire_type)` tiến qua một trường bất kỳ mà không kiểm tra tải
trọng của nó — kết hợp với việc ghi nhận khoảng bộ đệm đang chạy, điều này
cho phép người gọi phát lại các byte thô không xác định trong phản hồi.

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## Xem thêm {#see-also}

- [`stdlib/encoding`](/vi/docs/stdlib/encoding) — bộ mã hóa/giải mã JSON / CBOR /
  MessagePack / Base64 / varint khi định dạng dây không phải là protobuf.
- [`stdlib/http2`](/vi/docs/stdlib/http2) — tầng truyền tải mà gRPC / Connect chạy trên đó.
- [Hướng dẫn ngôn ngữ protobuf](https://protobuf.dev/programming-guides/proto3/) của Google
  về các quy ước lược đồ `.proto`.
