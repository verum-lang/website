---
sidebar_position: 35
title: "core.compress — Các codec nén"
description: "Các bộ giải mã/mã hóa Gzip, DEFLATE thô, zlib, Brotli, Zstd (kèm từ điển) và LZ4 thuần Verum với giải mã có giới hạn, bảo vệ chống bom giải nén và điều phối thuật toán lúc chạy."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua cho mod_gzip, mod_lz4, mod_brotli và mod_zstd (stable) và bao phủ bề mặt điều phối cấp cao nhất Algorithm và CompressError trong core-tests/compress/mod (partial); sự tương đương native AOT đầy đủ vẫn đang được theo dõi."
locale: "vi"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/vi/docs/stdlib/compress"
---

# `core.compress` — Các codec nén {#core-compress-compression-codecs}

`core.compress` cung cấp các bộ mã hóa một lần và bộ giải mã có giới hạn bằng Verum thuần túy ở **Vòng 5 (domain)** bao phủ **Gzip** (RFC 1952), **DEFLATE thô** (RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932), **Zstandard** (RFC 8878, bao gồm từ điển thô và từ điển đã huấn luyện), **LZ4** (khung và khối thô), và **Identity** (truyền qua không nén).

Mọi bộ giải mã đều áp đặt một trần dương tường minh `max_output_bytes` để ngăn chặn bom giải nén và dàn dựng các byte đã giải mã theo kiểu giao dịch để bất kỳ lỗi nào cũng giữ nguyên vẹn bộ đệm đích của bên gọi.

## Chọn codec nén {#choosing-a-compression-codec}

| Codec / API | Mô-đun | Phù hợp nhất cho | Ghi chú |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Lưu trữ đa dụng, RPC và các payload nhỏ lặp lại | Tỉ lệ nén và tốc độ cao; hỗ trợ từ điển thô và từ điển đã huấn luyện (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Bộ nhớ đệm siêu nhanh, khung WAL và đường ống thời gian thực | Đóng khung (`encode`/`decode` kèm XXH32) hoặc khối thô (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Tài nguyên HTTP/web tĩnh (`Content-Encoding: br`) | Tỉ lệ nén văn bản/HTML/JS cao nhất |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | HTTP truyền thống (`gzip`), kho lưu trữ `.tar.gz` và tương thích phổ quát | Gzip RFC 1952 (`Gzip`), zlib RFC 1950 và DEFLATE thô RFC 1951 |
| **Điều phối động** | `core.compress.Algorithm` | Thương lượng tiêu đề `Content-Encoding` lúc chạy | `Algorithm.from_content_encoding` + `encode`/`decode` cấp cao nhất (bao gồm `Identity`) |

## Bắt đầu nhanh {#quick-start}

### Giải mã một thành viên gzip {#decode-a-gzip-member}

Chương trình hoàn chỉnh này giải mã một thành viên gzip cố định và kiểm chứng đầu ra (chạy bằng `verum run --tier interpret`):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Một thành viên gzip hoàn chỉnh chứa các byte UTF-8 của "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Điều phối `Content-Encoding` lúc chạy và từ điển Zstd {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### Khung LZ4 so với khối thô {#lz4-frames-vs-raw-blocks}

Dùng `Lz4.encode` / `Lz4.decode` cho các luồng đóng khung tự mô tả có checksum XXH32 cho khối và nội dung, hoặc `Lz4.encode_raw` / `Lz4.decode_raw` khi vùng chứa bao ngoài đã cung cấp đóng khung và kiểm tra toàn vẹn:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Chọn codec {#choosing-a-codec}

| Codec | Kiểm tra toàn vẹn | Từ điển | Trường hợp sử dụng tiêu biểu |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (cộng CRC-16 tiêu đề tùy chọn) | Không | HTTP `Content-Encoding: gzip`, kho lưu trữ `.tar.gz`, tương tác công cụ khả chuyển. |
| `Deflate` | Không có | Không | Luồng RFC 1951 thô bên trong vùng chứa cấp cao hơn (WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | Bị từ chối (`DictionaryMismatch`) | Luồng `IDAT` PNG và payload đóng khung RFC 1950. |
| `Brotli` | Kiểm tra hợp lệ luồng bit | Từ điển tĩnh RFC 7932 nhúng sẵn | HTTP `Content-Encoding: br` cho tài nguyên HTML, CSS, JavaScript và JSON. |
| `Zstd` | XXH64 tùy chọn (kiểm chứng khi giải mã) | Tiền tố lịch sử thô hoặc từ điển RFC 8878 đã huấn luyện | Gói `.tar.zst`, payload RPC, trang cơ sở dữ liệu, từ điển thông điệp nhỏ. |
| `Lz4` | XXH32 (chế độ khung) / Không có (chế độ thô) | Bị từ chối (`DictionaryMismatch`) | Đường ống nhạy cảm độ trễ, bộ đệm IPC/RDMA, khối nhật ký. |
| `Identity` | Không có | Không | Phương án dự phòng thương lượng truyền thẳng với cùng rào chắn `max_output_bytes`. |

## Bố cục mô-đun {#module-layout}

| Mô-đun | Các mục xuất | Checksum / đóng khung |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, giao thức `Codec`, các hàm tự do `encode` và `decode`. | Bộ điều phối lúc chạy xuyên suốt mọi codec + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Codec DEFLATE dùng chung; CRC-32 + ISIZE cho gzip, Adler-32 cho zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | Luồng bit RFC 7932 + từ điển tĩnh nhúng sẵn. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | Khung RFC 8878, kiểm chứng checksum nội dung XXH64, từ điển thô & đã huấn luyện. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | Khung chuẩn/có thể bỏ qua của LZ4 (checksum khối & nội dung XXH32) + khối thô. |

## `Algorithm` và thương lượng HTTP {#algorithm-and-http-negotiation}

`Algorithm` có bảy biến thể và triển khai `Display`, `Debug`, `PartialEq` và `Eq`:

| Biến thể | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Ghi chú |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Khớp `"gzip"` (không phân biệt hoa thường ASCII) | Vùng chứa RFC 1952 bao quanh DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Khớp `"deflate"` | DEFLATE RFC 1951 thô (không lớp bọc). |
| `Algorithm.Zlib` | `"deflate"` | *(chọn tường minh `Algorithm.Zlib`)* | Vùng chứa zlib RFC 1950; dùng chung token HTTP với `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Khớp `"br"` | Codec tối ưu văn bản dày đặc theo RFC 7932. |
| `Algorithm.Zstd` | `"zstd"` | Khớp `"zstd"` | Codec điều chỉnh được tốc độ/tỉ lệ nén theo RFC 8878. |
| `Algorithm.Lz4` | `"lz4"` | Khớp `"lz4"` | Codec khung/khối tốc độ cao. |
| `Algorithm.Identity` | `"identity"` | Khớp `"identity"` | Truyền qua không nén. |

Các token không xác định trả về `Maybe.None`. Vì token `"deflate"` của HTTP mang tính nhập nhằng, `from_content_encoding` ánh xạ nó sang `Algorithm.Deflate` thô; hãy chọn tường minh `Algorithm.Zlib` khi đầu bên kia dùng đóng khung zlib.

## Giao thức `Codec` so với các kiểu đơn vị codec {#codec-protocol-vs-unit-codec-structs}

`core.compress` định nghĩa một giao thức một lần `Codec` song song với các hàm tự do điều phối lúc chạy:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Phương thức nội tại trên các kiểu đơn vị codec dựng sẵn"}
Các kiểu đơn vị codec dựng sẵn (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) phơi bày `ALGORITHM`, `encode`, `decode` và các phần mở rộng đặc thù codec dưới dạng các mục nội tại (inherent) thay vì các khối `implement Codec for ...`. Hãy gọi trực tiếp chúng (chẳng hạn `Gzip.encode(...)`) khi thuật toán đã biết tĩnh, hoặc dùng `core.compress.encode(algo, ...)` và `core.compress.decode(algo, ...)` để điều phối lúc chạy.
:::

## Các phương thức codec và mức độ nén {#codec-methods-and-compression-levels}

Mọi bộ mã hóa trả về `Result<Int, CompressError>` với số byte được nối thêm vào `out`. Mọi bộ giải mã nhận `input: &[Byte]`, một `max_output_bytes: Int` dương và `out: &mut List<Byte>`, trả về số lượng byte đã giải mã được nối thêm.

| Codec | Phương thức | Mức nén (mặc định / dự phòng khi ngoài dải) | Hành vi giải mã |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` lưu trữ thẳng, `1..=9` độ sâu tìm kiếm (mặc định & dự phòng `6`). | `decode` đọc 1+ thành viên gzip hoàn chỉnh liên tiếp; `decode_single` chấp nhận đúng một thành viên. Kiểm tra CRC16 tiêu đề (nếu có), CRC-32 payload và ISIZE. Từ chối byte thừa kể cả đệm 0. |
| `Deflate` | `encode`, `decode` | `0` lưu trữ thẳng, `1..=9` độ sâu tìm kiếm (mặc định & dự phòng `6`). | Giải mã một luồng DEFLATE thô hoàn chỉnh (khối lưu trữ, Huffman cố định và Huffman động); từ chối byte thừa. |
| `Zlib` | `encode`, `decode` | `0` lưu trữ thẳng, `1..=9` độ sâu tìm kiếm (mặc định & dự phòng `6`). | Giải mã một luồng zlib, kiểm tra các bit kiểm tra CMF/FLG và phần đuôi Adler-32. Luồng có từ điển đặt trước thất bại với `DictionaryMismatch`. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (mặc định & dự phòng `4`); `window_bits` `10..=24` (mặc định & dự phòng `22`). | Giải mã một luồng RFC 7932 hoàn chỉnh dùng từ điển tĩnh nhúng sẵn; từ chối bit đệm cuối khác 0 và byte thừa. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` và các mức nhanh âm `-131072..=-1` (mặc định, `0`, & dự phòng `3`). | Giải mã các khung chuẩn và khung có thể bỏ qua nối tiếp nhau, kiểm chứng kích thước nội dung khai báo và checksum XXH64 khi có. Bộ mã hóa ghi tối đa một kết quả khớp trên mỗi khối nén và lược bỏ checksum tùy chọn. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (mặc định & dự phòng `1`). | `encode` ghi các khối 64 KiB độc lập kèm checksum XXH32 cho khối & nội dung. `decode` đọc các khung chuẩn và có thể bỏ qua (kể cả các khối phụ thuộc); ID từ điển đặt trước thất bại với `DictionaryMismatch`. `encode_raw`/`decode_raw` thao tác trên một khối đơn không đóng khung. |

### Từ điển Zstandard {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` và `Zstd.decode_with_dict(input, dict, max_output_bytes, out)` chấp nhận một [từ điển RFC 8878](https://www.rfc-editor.org/rfc/rfc8878.html#section-5) đã huấn luyện (mang số ma thuật `0xec30a437`, một ID từ điển khác 0, bảng entropy và các độ lệch lặp lại) hoặc một tiền tố lịch sử thô:

- Từ điển đã huấn luyện nhúng ID của chúng vào tiêu đề khung; ID bị thiếu hoặc không khớp tạo ra `CompressError.DictionaryMismatch`.
- Tiền tố thô không mang ID; bên gọi phải cung cấp chính xác cùng lát cắt byte ở cả khâu mã hóa lẫn giải mã.

## Bảo vệ chống bom giải nén và ngữ nghĩa giao dịch {#decompression-bomb-protection-and-transactional-semantics}

Mọi bộ giải mã đều cưỡng chế ba bất biến an toàn:

1. **Biên dương bắt buộc:** `max_output_bytes <= 0` thất bại ngay lập tức với `CompressError.OutputTooLarge { limit: max_output_bytes }`. Biên này giới hạn tổng số byte được nối thêm trên toàn bộ các thành viên hoặc khung nối tiếp nhau.
2. **Đầu ra theo giao dịch:** Bộ giải mã dàn dựng các byte đã giải mã trong một bộ đệm nội bộ và chỉ nối vào `out` sau khi mọi bước đóng khung, checksum và kiểm tra byte thừa đều thành công. Mọi lỗi — kể cả ở thành viên thứ hai sau khi thành viên trước đó thành công — đều giữ nguyên vẹn các byte hiện có trong `out`.
3. **Lịch sử cô lập:** Các byte đã có sẵn trong `out` trước lời gọi không bao giờ hiển thị đối với các tham chiếu ngược LZ77.

:::caution{title="Hoạch định bộ nhớ và giới hạn phân tầng"}
Vì bộ giải mã dàn dựng đầu ra đã giải mã trước khi nối vào `out`, mức bộ nhớ đỉnh trong quá trình giải mã có thể lên tới gấp đôi kích thước payload đã giải mã. Hãy luôn giới hạn kích thước đầu vào nén trước khi giải mã, chọn `max_output_bytes` thực tế, và — đối với các kho lưu trữ nén như `.tar.gz` — hãy nối tiếp quá trình giải nén với [trình đọc tar nghiêm ngặt](/vi/docs/stdlib/archive#strict-complete-stream-reading) cùng `TarReadLimits` riêng của nó. Checksum (CRC-32, Adler-32, XXH32, XXH64) chỉ phát hiện lỗi hỏng dữ liệu; chúng không xác thực người gửi không đáng tin cậy.
:::

## Phân loại lỗi {#error-taxonomy}

`CompressError` triển khai `Display`, `Debug`, `PartialEq` và `Eq`:

| Biến thể | Trường công khai / payload | Khi nào được trả về |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Số ma thuật sai, tiêu đề/cây/tham chiếu ngược không hợp lệ, cắt cụt, sai lệch checksum, đệm khác 0 hoặc byte thừa. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, phần mở rộng vượt quá `max_output_bytes`, hoặc tràn kích thước danh sách đầu ra. |
| `DictionaryMismatch` | *(không có)* | Thiếu/lệch ID từ điển Zstd, hoặc cờ từ điển đặt trước được bật trong luồng zlib hoặc LZ4. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Lỗi được khai báo cho một thuật toán không khả dụng. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Lỗi được khai báo khi bộ nhớ đầu ra cố định không đủ. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Lỗi được khai báo cho mức bộ mã hóa không hợp lệ. |
| `IoFailure` | `(Text)` | Lỗi I/O hoặc tràn biên kích thước (ví dụ, kiểm tra kích thước của `Zstd.encode`). |

## Giới hạn hiện tại {#current-limitations}

- **Chẩn đoán biên dịch nguồn AOT mã gốc của Brotli:** Dưới trình thông dịch, `Brotli` mã hóa và giải mã sạch các luồng tham chiếu. Biên dịch `br_compressed` trong `core/compress/mod_brotli.vr` qua hậu phương LLVM có thể báo `Unproven native array storage`; hãy chạy các dự án bị ảnh hưởng bằng `verum run --tier interpret`.
- **API bộ đệm một lần:** Các bộ điều hợp bọc luồng `Read`/`Write` chưa được cung cấp; các codec thao tác trên các lát cắt hoàn chỉnh trên bộ nhớ và bộ đệm `List<Byte>`.

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — độ bao phủ cho token `Algorithm`, phân tích không phân biệt hoa thường và `CompressError`. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — DEFLATE thô, gzip đa thành viên, lỗi CRC/ISIZE và zlib dưới trình thông dịch. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — khối thô, luồng đóng khung, giới hạn, độ lệch hỏng và checksum XXH32 dưới trình thông dịch. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — biến đổi từ điển tĩnh, ngữ cảnh khối, giới hạn giải mã và luồng sai định dạng dưới trình thông dịch. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — checksum, từ điển thô/đã huấn luyện, khung nối tiếp, giải mã Huffman/FSE và giới hạn dưới trình thông dịch. |

## Xem thêm {#see-also}

- [`core.archive`](/vi/docs/stdlib/archive) — đóng gói tar kết hợp phía trên `core.compress`.
- [`core.encoding`](/vi/docs/stdlib/encoding) — các codec JSON, Base64, hex và varint.
- [`core.net`](/vi/docs/stdlib/net) — tích hợp truyền tải `Content-Encoding` của HTTP.
