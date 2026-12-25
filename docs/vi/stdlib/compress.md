---
title: "core.compress — Các codec nén"
description: "Nén Gzip, DEFLATE thô, zlib, LZ4, Brotli và Zstd, giải mã có giới hạn và lựa chọn codec."
status: regression-only
locale: "vi"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/vi/docs/stdlib/compress"
---

# `core.compress` — Các codec nén {#core-compress-compression-codecs}

Gzip, DEFLATE thô, zlib, LZ4, Brotli và Zstd cung cấp các bộ mã hóa và bộ giải mã
có giới hạn được viết bằng Verum. `Identity` sao chép các byte mà không nén.

## Giải mã một thành viên gzip {#decode-one-gzip-member}

Chương trình hoàn chỉnh này giải mã một thành viên gzip cố định và kiểm chứng đầu ra của nó.
Chạy chương trình trong một dự án bằng lệnh `verum run --tier interpret`.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Một thành viên gzip hoàn chỉnh chứa các byte UTF-8 của "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

Ví dụ này kiểm chứng quá trình thực thi bằng trình thông dịch. Nó không khẳng định
hỗ trợ AOT gốc cho mọi thao tác nén.

## Hợp đồng giải mã {#decoding-contract}

Các phương thức giải mã bên dưới nhận `input: &[Byte]`, một giá trị dương
`max_output_bytes: Int` và `out: &mut List<Byte>`. Chúng trả về
`Result<Int, CompressError>` với số lượng byte được nối thêm khi thành công.

| Phương thức | Đầu vào được chấp nhận |
|---|---|
| `Gzip.decode` | Một hoặc nhiều thành viên gzip hoàn chỉnh liên tiếp. |
| `Gzip.decode_single` | Chính xác một thành viên gzip hoàn chỉnh. |
| `Deflate.decode` | Một luồng DEFLATE thô hoàn chỉnh, không có vỏ bọc (container). |
| `Zlib.decode` | Một luồng zlib duy nhất với cửa sổ, phần đầu (header) và tổng kiểm Adler-32 hợp lệ. |
| `Lz4.decode` | Các khung LZ4 hoàn chỉnh, bao gồm khung có thể bỏ qua (skippable frames) và khối phụ thuộc. |
| `Lz4.decode_raw` | Một khối LZ4 thô duy nhất. |
| `Brotli.decode` | Chính xác một luồng Brotli hoàn chỉnh. |
| `Zstd.decode` | Các khung Zstandard hoàn chỉnh, bao gồm các khung nối tiếp và khung có thể bỏ qua. |
| `Zstd.decode_with_dict` | Các khung Zstandard có tiền tố lịch sử dùng chung hoặc từ điển đã huấn luyện. |

Giới hạn được áp dụng cho tổng số byte được nối thêm trên tất cả các thành viên hoặc khung.
Các byte đầu ra đã có trước đó được giữ nguyên. Khi thất bại, `out` không thay đổi,
kể cả khi một thành viên sau thất bại sau khi thành viên trước đó đã được giải mã đúng.
Bộ giải mã dàn dựng đầu ra trước khi nối thêm vào đích, vì vậy hãy dự trù bộ nhớ cho cả
bộ đệm đã giải mã và đích thay vì coi API này là một trình đọc dạng luồng (streaming reader).

Quá trình giải mã Gzip xác thực các phần đầu (header), các trường phần đầu tùy chọn, CRC của phần đầu khi
có mặt, CRC32 của tải trọng (payload) và ISIZE. DEFLATE hỗ trợ các khối lưu trữ nguyên bản (stored), Huffman cố định
và Huffman động. Cây mã không hợp lệ, ký hiệu dành riêng, tham chiếu ngược không thể xảy ra
và đầu vào bị cắt cụt đều bị từ chối. Các byte thừa ở cuối, bao gồm cả phần đệm bằng số không,
đều bị từ chối; `decode_single` cũng từ chối thành viên gzip thứ hai.
Kiểm tra CRC và độ dài phát hiện hỏng dữ liệu. Chúng không xác thực người gửi.

## Luồng Brotli {#brotli-streams}

Sử dụng `Algorithm.Brotli` cho nội dung HTTP được mã hóa bằng `br`. Bộ giải mã
tự động sử dụng [từ điển tĩnh RFC 7932](https://www.rfc-editor.org/rfc/rfc7932.html#section-8).
Các tham chiếu ngược có thể vượt qua ranh giới siêu khối (meta-block) trong
cửa sổ của luồng. Các byte đã có sẵn trong `out` không bao giờ đi vào lịch sử đó.

Giới hạn `max_output_bytes` chặn tổng đầu ra kết hợp của tất cả các siêu khối.
`Brotli.decode` kiểm tra phần đệm cuối cùng trước khi nối thêm bất kỳ byte nào.
Việc bị cắt cụt, các bit đệm khác không và dữ liệu thừa ở cuối, bao gồm cả luồng
thứ hai, sẽ tạo ra lỗi `CorruptInput`. Khi có lỗi, `out` giữ nguyên nội dung ban đầu.

Trình thông dịch có thể đọc các luồng từ các công cụ Brotli tham chiếu và
ghi các luồng mà chúng có thể giải mã. Khi biên dịch bộ giải mã từ mã nguồn,
backend LLVM có thể báo `Unproven native array storage` cho thao tác đọc mảng đóng gói
trong [`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr).
Nếu gặp chẩn đoán này, hãy chạy dự án bằng `verum run --tier interpret`.

## Khung và từ điển Zstandard {#zstandard-frames-and-dictionaries}

Sử dụng `Algorithm.Zstd` cho các khung thông thường. Bộ giải mã chấp nhận các khối thô, khối byte lặp lại
và khối nén. Nó kiểm tra kích thước nội dung được khai báo và xác minh 32 bit thấp
của tổng kiểm XXH64 khi có mặt. Mỗi khung bắt đầu với lịch sử mới.
Nội dung trước đó của đích không thể đáp ứng một tham chiếu ngược.

Để nén bằng từ điển, hãy gọi `Zstd.encode_with_dict(input, dict, level, out)`
và `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`. Truyền cùng một lát cắt
byte làm `dict` ở cả hai phía. Một [từ điển Zstandard](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
đã huấn luyện bao gồm định danh, bảng entropy và khoảng cách khớp ban đầu. Khi một khung
chỉ định định danh từ điển khác không, việc thiếu hoặc sai khác định danh sẽ tạo ra
lỗi `DictionaryMismatch`. Lịch sử thô không có định danh. Hãy tự theo dõi tiền tố đúng
một cách riêng biệt vì bộ giải mã không thể phát hiện chắc chắn một tiền tố thô khác.

## Giới hạn và lỗi {#limits-and-errors}

Giới hạn đầu vào đã nén trước khi gọi bộ giải mã và chọn ngân sách đầu ra thực tế
cho ứng dụng. Giới hạn giãn nở dương không thay thế cho các giới hạn về kích thước yêu cầu đến,
số yêu cầu đồng thời hoặc định dạng bên trong các byte đã giải mã. Đối với tệp lưu trữ tar nén gzip,
hãy giải mã trước, sau đó gọi [trình đọc tar nghiêm ngặt](/vi/docs/stdlib/archive#strict-complete-stream-reading)
với chính sách tài nguyên riêng của nó.

| Lỗi | Ý nghĩa |
|---|---|
| `CorruptInput(Text)` | Đóng khung không hợp lệ, bị cắt cụt, sai tổng kiểm hoặc dữ liệu nén hỏng. |
| `OutputTooLarge { limit }` | Giới hạn đầu ra không dương hoặc mức giãn nở vượt quá ngân sách. |
| `UnsupportedAlgorithm(Algorithm)` | Lỗi được khai báo cho thuật toán không khả dụng. |
| `BufferTooSmall { need, have }` | Lỗi được khai báo khi vùng lưu trữ đầu ra cố định không đủ. |
| `InvalidLevel { algo, level }` | Lỗi được khai báo cho mức bộ mã hóa không hợp lệ. |
| `DictionaryMismatch` | Từ điển không tương thích hoặc không khả dụng. |
| `IoFailure(Text)` | Lỗi I/O hoặc thông tin tràn kích thước (ví dụ: các kiểm tra kích thước của `Zstd.encode`). |

Các giao diện zlib và LZ4 không chấp nhận từ điển đặt trước. Các luồng khai báo
từ điển sẽ thất bại với lỗi `DictionaryMismatch`.

## Chọn mức nén {#choose-a-compression-level}

Đối với `Gzip.encode`, `Deflate.encode` và `Zlib.encode`, mức 0 lưu trữ các khối
mà không nén. Các mức từ 1 đến 9 thiết lập độ sâu tìm kiếm cho các chuỗi lặp lại.
Bộ mã hóa ghi các khối stored hoặc Huffman cố định. Mức nằm ngoài phạm vi
sẽ chọn mức 6.

`Lz4.encode` ghi các khối độc lập có kích thước tối đa 64 KiB kèm tổng kiểm khối và tổng kiểm
nội dung. Các mức từ 1 đến 12 kiểm soát mức độ nỗ lực tìm kiếm. Các giá trị khác chọn
mức 1. Sử dụng `Lz4.encode_raw` khi định dạng bao quanh đã cung cấp sẵn việc đóng khung
và trình đọc kỳ vọng một khối duy nhất.

`Brotli.encode` chấp nhận các mức từ 0 đến 11 và sử dụng cửa sổ 22 bit.
Mức cao hơn cho phép bảng tìm kiếm lớn hơn và các khớp ngắn hơn. Mức nằm ngoài phạm vi
chọn mức 4. Sử dụng `Brotli.encode_with(input, level, window_bits, out)` để đặt cửa sổ
từ 10 đến 24 bit. Các thiết lập cửa sổ khác chọn 22.

`Zstd.encode` sử dụng các khối thô, các dãy byte lặp lại và các phép khớp với
các byte trước đó. Nó ghi tối đa một phép khớp cho mỗi khối nén. Các mức 1–5
và 6–22 chọn hai kích thước bảng tìm kiếm. Các mức âm xuống tới −131072
chọn bảng nhỏ hơn, với bước nhảy tìm kiếm bị chặn ở 64 byte. Mức 0 và các giá trị
ngoài phạm vi này chọn mức 3. Bộ mã hóa bỏ qua tổng kiểm nội dung tùy chọn.
Con số mức nén không hàm ý cùng một tỷ lệ nén như ở các bộ mã hóa khác.

## Bố cục mô-đun {#module-layout}

| Mô-đun | Kiểu dữ liệu và thao tác |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. Bộ mã hóa và giải mã DEFLATE dùng chung với đóng khung gzip và zlib. |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with` và `Brotli.decode`. |
| `core.compress.mod_zstd` | Khung Zstandard, lịch sử thô và từ điển đã huấn luyện. |
| `core.compress.mod_lz4` | Khung LZ4 và các khối thô. |

Các triển khai Verum sử dụng CRC32 cho gzip, Adler-32 cho zlib, XXH32
cho LZ4 và XXH64 cho khung Zstandard. Kiểm tra riêng các phần phụ thuộc của từng tệp thực thi gốc.

## Lựa chọn thuật toán {#algorithm-selection}

`Algorithm` chứa `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4` và
`Identity`. `content_encoding()` trả về một token HTTP;
`Algorithm.from_content_encoding(&Text)` phân tích các token không phân biệt chữ hoa/thường và
trả về `Maybe.None` cho token không xác định.

| Thuật toán | Token |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

Hàm trợ giúp ánh xạ token `deflate` mơ hồ sang `Deflate` thô. Khi một
giao thức yêu cầu đóng khung zlib, hãy chọn tường minh `Algorithm.Zlib`.

## Giao thức và điều phối {#protocol-and-dispatch}

`Codec` khai báo một hằng số liên kết `ALGORITHM` cùng các phương thức `encode` và `decode`.
Thao tác mã hóa nhận một mức nén; thao tác giải mã nhận một giới hạn đầu ra. Cả hai đều nhận
một lát cắt byte và danh sách đầu ra khả biến, và trả về số byte được nối thêm
thông qua `Result<Int, CompressError>`. Các kiểu đơn vị codec tích hợp sẵn (`Gzip`,
`Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) để lộ `ALGORITHM`, `encode` và
`decode` như các mục nội tại (inherent items) thay vì các khối `implement Codec for ...`.

Truyền một `Algorithm` vào các hàm tự do `encode` và `decode` để chọn một
codec tại thời điểm chạy. Với `Algorithm.Identity`, cả hai hàm đều nối thêm các byte đầu vào
vào đích hiện có. Thao tác giải mã yêu cầu một giới hạn dương. Nếu đầu vào vượt quá giới hạn đó,
hãy khớp `CompressError.OutputTooLarge { limit }` để đọc giới hạn đã cung cấp. Đích vẫn
chứa chính xác các byte trước đó của nó.

## Xem thêm {#see-also}

- [Đóng gói lưu trữ](/vi/docs/stdlib/archive) — các mục được đặt tên bên trong các byte đã giải mã.
- [Định dạng mã hóa](/vi/docs/stdlib/encoding) — biểu diễn dữ liệu, bao gồm JSON và Base64.
- [Mạng](/vi/docs/stdlib/net) — tích hợp HTTP và tầng truyền tải.
- [Triển khai bộ giải mã](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
