---
sidebar_position: 3
title: "Nén tiêu đề QPACK (RFC 9204)"
description: "Bảng tĩnh và bảng động, mã hóa số nguyên có tiền tố, bộ mã hóa/giải mã Huffman, chỉ thị luồng bộ mã hóa/giải mã và các API phần trường."
status: partial
status_detail: "Các bộ điều hợp phiên core.net.http3.qpack đã ổn định trong core-tests/net/http3/qpack, và các bộ kiểm thử chi tiết core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} có độ bao phủ một phần trên trình thông dịch; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/vi/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK điều chỉnh HPACK cho các luồng QUIC không theo thứ tự của HTTP/3. Thay vì biến đổi bảng động trực tiếp bên trong các khối tiêu đề yêu cầu, QPACK cô lập các cập nhật bảng sang các luồng một chiều chuyên dụng là *bộ mã hóa (encoder)* và *bộ giải mã (decoder)* nhằm tránh tắc nghẽn đầu hàng (head-of-line blocking) giữa các yêu cầu độc lập.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Tra cứu một mục tĩnh chuẩn tắc trong RFC 9204 Phụ lục A (:method: GET = chỉ số 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Mã hóa và giải mã một phần trường QPACK không trạng thái (RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## Bố cục mô-đun con (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Mô-đun | Vai trò |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 Phụ lục A — 99 mục tĩnh (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Bảng động giới hạn theo byte với cơ chế loại bỏ mục cũ nhất trước có theo dõi tham chiếu |
| `core.net.h3.qpack.integer` | Bộ mã hóa/giải mã số nguyên có tiền tố (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Bộ mã hóa và giải mã Huffman chuẩn tắc RFC 7541 Phụ lục B |
| `core.net.h3.qpack.encoder` | Bộ mã hóa phần trường không trạng thái (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Bộ giải mã phần trường và `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Bộ mã hóa/giải mã chỉ thị luồng bộ mã hóa và luồng bộ giải mã |
| `core.net.h3.qpack.session` | `QpackSession` có trạng thái điều phối mã hóa động (`encode_stream`) và cả hai luồng điều khiển |

## Số nguyên có tiền tố (§4.1.1) {#prefixed-integers-4-1-1}

Các số nguyên được đóng gói vào `N` bit thấp của một byte mã lệnh, tràn sang các byte tiếp nối 7-bit (bit cao được bật) khi `value >= 2^N - 1`:

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

Ví dụ với tiền tố 5-bit:

| Giá trị | Các byte đường truyền |
| ---: | --- |
| `10` | `0x0A` (mã lệnh `0x00`) |
| `31` | `0x1F 0x00` (cực đại nội tuyến + tiếp nối 0) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (mã lệnh `0xC0`) |

## Bảng tĩnh và bảng động (§3.2) {#static-and-dynamic-tables-3-2}

### Bảng tĩnh (`static_table`) {#static-table-statictable}

99 mục bất biến (`0..=98`), bao gồm `:authority` (`0`), `:path: /` (`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`), `:status: 200` (`25`), `:status: 500` (`71`) và `user-agent` (`95`).

Dùng `core.net.h3.qpack.static_table.get(index)` để đọc một mục. Một trường chỉ mục tĩnh có chỉ số `>= 99` trả về `QpackDecodeError.InvalidIndex(index)`. Truyền một trường chỉ mục động cho `decode_field_section` không trạng thái sẽ trả về `DynamicTableNotSupported`; hãy dùng `QpackSession` hoặc `core.net.http3.qpack.QpackDecoder` cho các tham chiếu động.

### Bảng động (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` thiết lập trần theo byte và bắt đầu ở dung lượng hoạt động bằng `0`. `set_capacity` từ chối các giá trị vượt quá `max_capacity` với `DynamicTableError.CapacityExceedsSettings`. Mỗi mục tiêu tốn `name.len() + value.len() + 32` byte. Quá trình loại bỏ ưu tiên xóa mục cũ nhất chưa được tham chiếu trước và từ chối loại bỏ các mục đang có tham chiếu luồng chưa hoàn tất. `insert` và `duplicate` trả về `Result<UInt64, DynamicTableError>` mang chỉ số tuyệt đối được gán, được tra cứu qua `get_by_absolute`.

## Chỉ thị luồng bộ mã hóa và bộ giải mã (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Luồng bộ mã hóa (§4.3.1) {#encoder-stream-4-3-1}

| Bit cao | Chỉ thị | Độ rộng tiền tố |
| :---: | --- | :---: |
| `001` | Set Dynamic Table Capacity | 5 bit |
| `1T` | Insert with Name Reference (`T=1` tĩnh, `T=0` động) | 6 bit |
| `01H` | Insert with Literal Name (`H=1` Huffman) | 5 bit |
| `000` | Duplicate mục động hiện có | 5 bit |

### Luồng bộ giải mã (§4.3.2) {#decoder-stream-4-3-2}

| Bit cao | Chỉ thị | Độ rộng tiền tố |
| :---: | --- | :---: |
| `1` | Section Acknowledgement (`stream_id`) | 7 bit |
| `01` | Stream Cancellation (`stream_id`) | 6 bit |
| `00` | Insert Count Increment (`delta`) | 6 bit |

## Phần trường (§4.5) {#field-sections-4-5}

Mọi tải trọng `HEADERS` hoặc `PUSH_PROMISE` đều bắt đầu bằng tiền tố 2 trường:

```text
[Encoded Required Insert Count (8-bit prefix)]
[Sign-bit + Delta Base (7-bit prefix)]
[field lines...]
```

Một khối chỉ dùng bảng tĩnh bắt đầu bằng `0x00 0x00`. Các mã lệnh dòng trường (`T` = tĩnh, `N` = không bao giờ lập chỉ mục, `H` = Huffman):

| Bit cao | Biểu diễn dòng trường | Tiền tố |
| :---: | --- | :---: |
| `1T` | Dòng trường theo chỉ mục | 6 bit |
| `01NT` | Dòng trường nguyên văn có tham chiếu tên | 4 bit |
| `001NH` | Dòng trường nguyên văn có tên nguyên văn | 3 bit |
| `0001` | Dòng trường theo chỉ mục, hậu cơ sở (post-base) | 4 bit |
| `0000N` | Dòng trường nguyên văn có tham chiếu tên hậu cơ sở | 3 bit |

Ví dụ, các giả tiêu đề tĩnh `GET https://example.com/` được mã hóa thành `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Bộ giải mã/mã hóa Huffman (RFC 7541 Phụ lục B) {#huffman-codec-rfc-7541-appendix-b}

Các giá trị chuỗi nguyên văn mang một cờ `H` đứng đầu và độ dài byte có tiền tố 7-bit (tên nguyên văn sử dụng tiền tố độ dài 3-bit trong các dòng trường `001NHxxx` và tiền tố 5-bit trong các chỉ thị bộ mã hóa `InsertWithLiteralName` dạng `01Hxxxxx`). Bộ mã hóa chỉ chọn mã hóa Huffman khi kết quả ngắn hơn hẳn các byte thô. Bộ giải mã chấp nhận 0–7 bit `1` đệm EOS ở cuối và từ chối mã EOS hoàn chỉnh, phần đệm dài hơn 7 bit hoặc từ mã bị cắt cụt.

:::note{title="Lưu ý về biên dịch native trên macOS"}
Trình thông dịch thực hiện khứ hồi đầy đủ bảng chữ cái Huffman 256 byte. Quá trình biên dịch AOT native trên macOS hiện dừng lại khi hạ thấp mảng làm việc kích thước cố định của bộ giải mã.
:::

## API phiên có trạng thái (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

Dùng `core.net.h3.qpack.{encode_field_section, decode_field_section}` cho các phần trường không trạng thái trên `QpackHeaderField`. Đối với nén động có trạng thái trên các giá trị `HeaderField` của HTTP/2, hãy khởi tạo `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` với dung lượng bảng và giới hạn luồng bị chặn đã thương lượng:

1. Gọi `encode` trên một `QpackEncoder` khả biến, nối phần trường và mọi chỉ thị luồng bộ mã hóa vào các bộ đệm đầu ra riêng biệt.
2. Nạp các byte luồng bộ mã hóa theo đúng thứ tự vào `QpackDecoder.feed_encoder_stream` (các chỉ thị chưa hoàn chỉnh được đệm qua nhiều lần gọi), sau đó gọi `decode` với `stream_id` và phần trường hoàn chỉnh.
3. Khi gặp `DecodeOutput.Blocked`, hãy giữ lại phần đã mã hóa và thử lại sau khi có thêm cập nhật từ bộ mã hóa, hoặc gọi `cancel_stream` khi từ bỏ luồng. Vượt quá giới hạn luồng bị chặn đã thương lượng sẽ trả về `BlockedStreamLimitExceeded`.
4. Rút phản hồi của bộ giải mã bằng `take_decoder_stream` và nạp cho `feed_decoder_stream` của đồng cấp để các tham chiếu bảng động đang chờ có thể được giải phóng.

## Xem thêm {#see-also}

- [Tổng quan `core.net.h3`](/vi/docs/stdlib/net/http3/) — bản đồ mô-đun và bảng tuân thủ.
- [Các khung HTTP/3](/vi/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` và các tiền tố luồng QPACK.
- [`core.net.http2`](/vi/docs/stdlib/http2) — HPACK dùng chung bảng Huffman RFC 7541.
