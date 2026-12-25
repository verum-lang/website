---
sidebar_position: 3
title: Nén tiêu đề QPACK (RFC 9204)
description: Bảng tĩnh + bảng động, mã hóa số nguyên có tiền tố, bộ mã hóa/giải mã Huffman, chỉ thị luồng bộ mã hóa / bộ giải mã và các phần trường.
locale: "vi"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/vi/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK là biến thể của HPACK được điều chỉnh cho cơ chế truyền luồng không theo thứ tự
của HTTP/3. Khác với việc cập nhật bảng động ngay trong luồng của HPACK, QPACK
tách biệt các thao tác biến đổi bảng sang các luồng *bộ mã hóa (encoder)* và *bộ giải mã (decoder)*
riêng biệt để các phần trường trên luồng yêu cầu có thể tham chiếu bảng mà không
gây ra tắc nghẽn đầu hàng (head-of-line blocking).

Cấu trúc mô-đun của `core.net.h3.qpack`:

| Mô-đun | Vai trò |
|--------|---------|
| `qpack.static_table` | RFC 9204 Phụ lục A — 99 mục tĩnh |
| `qpack.dynamic_table` | Bảng giới hạn dung lượng theo byte với cơ chế loại bỏ mục cũ nhất trước |
| `qpack.integer` | Bộ mã hóa/giải mã số nguyên có tiền tố (§4.1.1) |
| `qpack.huffman` | Bộ mã hóa / bộ giải mã Huffman (RFC 7541 Phụ lục B) |
| `qpack.encoder` | Bộ phát phần trường |
| `qpack.decoder` | Bộ phân tích phần trường + `QpackHeaderField` |
| `qpack.instructions` | Các mã thao tác (opcode) trên luồng bộ mã hóa + bộ giải mã |
| `qpack.session` | Lớp bao gắn kết bộ mã hóa/bộ giải mã với các luồng tương ứng |

## Số nguyên có tiền tố (§4.1.1) {#prefixed-integers-4-1-1}

Số nguyên được mã hóa với một tiền tố có độ dài thay đổi ở các bit thấp
của byte đầu tiên cùng các byte tiếp nối có bit cao nhất được bật:

```
if value < 2^N - 1:
    emit [opcode | value]           ← tiền tố N-bit + opcode
else:
    emit [opcode | (2^N - 1)]       ← mặt nạ tràn
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← bit tiếp nối được bật
        remaining /= 128
    emit [remaining]                ← byte cuối, bit cao nhất bằng 0
```

Ví dụ (tiền tố 5-bit với opcode 0x00):

| Giá trị | Định dạng truyền |
|--------:|------------------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (mức trần nội tuyến rồi 0 byte tiếp nối) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (với opcode 0xC0, tiền tố 5-bit) |

Xem [`qpack_integer_kat`](#references).

## Bảng tĩnh (§3.2.2) {#static-table-3-2-2}

99 mục được cố định theo đặc tả. Một số hàng tiêu biểu:

| Chỉ mục | Tên | Giá trị |
|--------:|-----|---------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

Dùng `core.net.h3.qpack.static_table.get(index)` để đọc một mục. Bộ giải mã
trường trả về tên và giá trị theo chỉ mục đúng thứ tự. Một trường chỉ mục tĩnh
có chỉ mục 99 sẽ trả về `QpackDecodeError.InvalidIndex(99)`. Một trường chỉ mục
động trong bộ giải mã phần trường sẽ trả về `DynamicTableNotSupported`.
Hãy dùng một phiên (session) để giải mã các phần có tham chiếu đến mục động.

## Bảng động (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` thiết lập giới hạn trên theo byte. Bảng
khởi đầu với dung lượng bằng không. `set_capacity` từ chối các giá trị vượt
quá giới hạn với lỗi `DynamicTableError.CapacityExceedsSettings`. Mỗi mục tiêu
tốn độ dài byte UTF-8 của tên và giá trị cộng thêm 32 byte. Quá trình loại bỏ
bắt đầu từ mục cũ nhất và dừng lại tại mục vẫn còn tham chiếu.

`insert` và `duplicate` trả về chỉ mục tuyệt đối kiểu `UInt64`.
`get_by_absolute` trả về `Maybe<DynEntry>`. Các phần trường sử dụng chỉ mục
tương đối so với cơ sở của phần (section base), bao gồm cả chỉ mục hậu cơ sở
(post-base) cho các mục mới hơn.

Xem [`qpack_dynamic_table`](#references).

## Chỉ thị luồng bộ mã hóa (§4.3.1) {#encoder-stream-instructions-4-3-1}

Phân loại opcode (các bit cao của byte đầu tiên):

| Opcode | Chỉ thị | Độ rộng tiền tố |
|:------:|---------|:---------------:|
| `001` | Set Dynamic Table Capacity | 5 bit |
| `1T`  | Insert with Name Reference (T = cờ tĩnh) | 6 bit |
| `01H` | Insert with Literal Name (H = cờ Huffman) | 5 bit |
| `000` | Duplicate (tham chiếu mục hiện có) | 5 bit |

Bố cục byte opcode:

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → tĩnh, T=0 → động)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

Xem [`qpack_instructions_kat`](#references).

## Chỉ thị luồng bộ giải mã (§4.3.2) {#decoder-stream-instructions-4-3-2}

| Opcode | Chỉ thị | Độ rộng tiền tố |
|:------:|---------|:---------------:|
| `1`    | Section Acknowledgement | 7 bit |
| `01`   | Stream Cancellation | 6 bit |
| `00`   | Insert Count Increment | 6 bit |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## Phần trường (§4.5) {#field-sections-4-5}

Phần trường (field section) là phần tải (payload) của khung `HEADERS` hoặc
`PUSH_PROMISE`. Tiền tố:

```
[Encoded Required Insert Count (tiền tố 8-bit, varint)]
[Bit dấu + Delta Base (tiền tố 7-bit, varint)]
[các dòng trường...]
```

Một phần chỉ dùng bảng tĩnh bắt đầu bằng `0x00 0x00`. Các bit cao của byte tiếp
theo xác định dạng biểu diễn. `T` chọn bảng tĩnh khi được bật, `N` đánh dấu
trường không bao giờ được lập chỉ mục và `H` biểu thị tên mã hóa Huffman.

| Opcode | Dòng trường | Tiền tố |
|:------:|-------------|:-------:|
| `1T` | Chỉ mục (Indexed) | 6 bit |
| `01NT` | Giá trị nguyên văn có tham chiếu tên | 4 bit |
| `001NH` | Giá trị nguyên văn với tên nguyên văn | 3 bit |
| `0001` | Chỉ mục, hậu cơ sở (post-base) | 4 bit |
| `0000N` | Giá trị nguyên văn với tham chiếu tên hậu cơ sở | 3 bit |

Ví dụ — `:method: GET` (chỉ mục tĩnh 17):

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — dòng trường chỉ mục, tĩnh
```

Ví dụ — dòng yêu cầu ba trường cho `GET https://example.com/`:

```
[0x00 0x00]
[0xD1]             ← :method GET (tĩnh 17)
[0xD7]             ← :scheme https (tĩnh 23)
[0xC1]             ← :path / (tĩnh 1)
```

Xem [`qpack_field_section_kat`](#references).

## Bộ mã hóa/giải mã Huffman (RFC 7541 Phụ lục B) {#huffman-codec-rfc-7541-appendix-b}

QPACK tái sử dụng bảng Huffman của HPACK. Các chuỗi bên trong dòng trường
mang một bit dẫn đầu biểu thị mã hóa Huffman hay nguyên văn:

```
[H x x x x x x x]   ← H = cờ Huffman, tiền tố 7-bit cho độ dài
[các byte đã mã hóa...]
```

Bộ mã hóa chỉ chọn Huffman khi độ dài sau mã hóa ngắn hơn hẳn so với
độ dài byte thô. Xem [`qpack_huffman_roundtrip`](#references)
và [`rfc9204_qpack_huffman`](#references).

Bộ giải mã công khai chấp nhận từ không đến bảy bit 1 ở cuối từ tiền tố
EOS. Nó từ chối mã EOS hoàn chỉnh trong đầu vào, phần đệm dài hơn và các
từ mã chưa hoàn chỉnh. Với bảng mã RFC, `www.example.com` dùng 89 bit nội
dung và chiếm 12 byte. Trình thông dịch cũng thực hiện khứ hồi (round-trip)
toàn bộ bảng chữ cái 256 byte. Biên dịch gốc trên macOS hiện dừng lại khi
hạ tầng (lowering) mảng làm việc kích thước cố định của bộ giải mã.

## Bề mặt API {#api-surface}

Dùng `core.net.h3.qpack.encode_field_section` và `decode_field_section`
cho các phần phi trạng thái với `QpackHeaderField`. Đối với các giá trị
`HeaderField` của HTTP/2, `core.net.http3.qpack` cung cấp `QpackEncoder` và
`QpackDecoder`. Mỗi thực thể sở hữu trạng thái phiên khả biến. Hãy khởi tạo
cả hai với dung lượng bảng và giới hạn luồng bị chặn đã thỏa thuận.

1. Gọi `encode` trên một bộ mã hóa khả biến. Phương thức này nối phần trường
   và mọi cập nhật luồng bộ mã hóa vào các bộ đệm đầu ra riêng biệt.
2. Nạp các cập nhật theo thứ tự vào `feed_encoder_stream`. Một lần gọi có thể
   chỉ cung cấp một phần của chỉ thị. Gọi `decode` trên bộ giải mã khả biến
   với ID luồng và phần trường hoàn chỉnh.
3. Khi gặp `DecodeOutput.Blocked`, hãy giữ lại đầu vào và thử lại trên cùng
   luồng đó sau khi có thêm cập nhật đến. Nếu hủy bỏ luồng, gọi `cancel_stream`.
   Việc vượt quá giới hạn đã đàm phán trả về `BlockedStreamLimitExceeded`.
4. Gửi các byte từ `take_decoder_stream` tới `feed_decoder_stream` của phía
   đối tác. Phản hồi bao gồm các xác nhận, mức tăng bộ đếm chèn và các lệnh hủy
   giải phóng những tham chiếu còn tồn đọng.

## Tài liệu tham chiếu {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`
