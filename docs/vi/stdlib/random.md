---
sidebar_position: 9
title: random — an toàn so với tất định
description: "Hai loại ngẫu nhiên dưới cùng một tên, để lựa chọn được thực hiện một lần, có chủ ý, ngay tại dòng mount."
status: partial
locale: "vi"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
slug: "/vi/docs/stdlib/random"
---

# `core.random` — tính ngẫu nhiên, được tách theo bảo đảm mà nó mang lại {#core-random-randomness-split-by-the-guarantee-it-carries}

Hai loại tính ngẫu nhiên cùng tồn tại ở đây, và việc chọn nhầm loại là một
thất bại hoàn toàn âm thầm: đầu ra trông ngẫu nhiên như nhau trong một bài
kiểm thử và trong trình gỡ lỗi. Chúng nằm cạnh nhau, dưới cùng một cái tên,
để lựa chọn được thực hiện một lần, có chủ ý, ngay tại dòng `mount`.

| mô-đun | bảo đảm | dùng cho |
|---|---|---|
| `core.random.secure` | không thể đoán trước đối với kẻ địch đã thấy bất kỳ lượng đầu ra trước đó nào | mọi lượt lấy mang tính bí mật: khóa, nonce, IV, salt, token phiên, làm mù chia sẻ khóa, token đặt lại |
| `core.random.deterministic` | một hạt giống tái lập chính xác toàn bộ luồng | Monte Carlo, mô phỏng, kiểm thử thuộc tính, xáo trộn, khởi tạo tensor |

## Quy tắc lựa chọn {#the-choice-rule}

Nếu kẻ địch không được phép dự đoán giá trị, hãy dùng `secure`. Nếu một lượt
chạy phải lặp lại được từ một hạt giống, hãy dùng `deterministic`. Không có
gì cần cả hai — một lượt lấy phải không thể đoán trước thì không bao giờ có
thể tái lập được.

Tốc độ không phải là lý do để tìm đến `deterministic`: CSPRNG của nền tảng
chỉ tốn một lời gọi hệ thống được khấu hao trên một bộ đệm, và mọi giao thức
thực tế đều lấy ít tính ngẫu nhiên hơn nhiều so với lượng dữ liệu mà nó băm.

Việc quan sát một vài đầu ra của `deterministic` (PCG, XorShift128+,
SplitMix64) sẽ tiết lộ trạng thái bên trong của nó, đó là điều khiến nó
không thể dùng cho bất kỳ thứ gì bí mật — và chính xác là điều khiến nó hữu
ích cho một mô phỏng có thể tái lập.

## `core.random.secure` {#core-random-secure}

`core.random.secure` lấy từ CSPRNG của hệ điều hành thông qua các phép toán
ngẫu nhiên VBC tại thời gian chạy (`RandomU64`, được bộc lộ qua
`@intrinsic("random_u64")`, và `RandomFloat`). Cả trình thông dịch Tầng 0 và
AOT Tầng 1 đều hạ tầng các lượt lấy này thông qua một thẩm quyền CSPRNG HĐH
duy nhất đã được kiểm tra:

- **Linux** → lời gọi hệ thống `getrandom(2)` trực tiếp có thử lại `EINTR` (không dùng libc).
- **macOS** → `getentropy(3)` thông qua `libSystem`.
- **Windows** → `BCryptGenRandom` (Tầng 0) / `ProcessPrng` (AOT Tầng 1).
- **Các đích khác** → hủy tiến trình (không dự phòng bằng PRNG gieo mầm theo đồng hồ hay ở không gian người dùng).

Các lượt lấy dấu phẩy động trích xuất một `Float` IEEE 754 đều trong `[0.0, 1.0)`
từ 53 bit cao nhất của một từ mật mã 64-bit (`(bits >> 11) * 2^-53`), sao cho
mọi giá trị nhị phân biểu diễn được trong `[0.0, 1.0)` có xác suất ngang nhau
và việc làm tròn không bao giờ tạo ra `1.0`. Các lượt lấy `RandomFloat` co giãn
theo khoảng xác thực cận số `Float`/`Int` (từ chối toán hạng không phải số bằng
lỗi không khớp kiểu) và bảo toàn kiểu thanh ghi dấu phẩy động trên cả trình thông
dịch và sinh mã gốc.

Mã thời gian chạy và bộ cấp phát cấp thấp cần một lượt lấy lát cắt byte có thể
thất bại (như gieo mầm khóa mã hóa con trỏ heap trong `core.mem.init_encoding_keys`)
sẽ gọi `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.
Trên Linux hàm này phát hành các lời gọi hệ thống `getrandom(2)` trực tiếp; trên
Windows nó gọi `BCryptGenRandom`; trên macOS nó chia khối thông qua
`core.sys.darwin.libsystem.safe_getentropy(buf, len)`, vốn điều phối qua
`@intrinsic("sys_getentropy", buf, len)` ở cả Tầng 0 và AOT Tầng 1 (xác thực
`0 <= len <= 256` và `buf` khác null khi `len > 0`). Trong AOT Tầng 1,
`verum_sys_getentropy` sử dụng entropy HĐH theo bộ ba đích (Darwin `getentropy`
+ `__error`, lời gọi hệ thống nội tuyến `SYS_GETRANDOM` trực tiếp trên Linux thử
lại `-EINTR`, Windows `ProcessPrng`, và `-ENOSYS` trên các đích không được hỗ trợ)
mà không có stub điền số 0 và không có libc ngoài các ABI HĐH đã được tài liệu hóa.

Các CSPRNG của HĐH này tái gieo mầm từ entropy phần cứng (RDRAND trên x86,
`arch_get_random_*` trên ARM, tính ngẫu nhiên PMU, ngắt vật lý) và thỏa mãn
các yêu cầu trình sinh bit ngẫu nhiên `NIST SP 800-90B`.

### Khi bạn cần các byte ngẫu nhiên {#when-you-need-random-bytes}

Phần lớn thời gian bạn không cần — các API cấp cao tự xử lý việc đó:

- `X25519.generate_secret_key()` — sử dụng CSPRNG.
- `ml_kem_keygen(variant)` — sử dụng CSPRNG.
- `ml_dsa_sign(...)` — sử dụng CSPRNG cho việc ký có che chắn (hedged signing).

Khi bạn cần trực tiếp các byte ngẫu nhiên thô (ví dụ, sinh một nonce cho một
giao thức tùy chỉnh), hãy dùng các hàm trợ giúp trong `core.random.secure`:

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // dạng kích thước cố định
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // dạng tại chỗ kích thước động

let salt: List<Byte> = secure_random_bytes(16); // dạng tiện lợi có cấp phát
```

Cả ba đều là các hàm tự do trong `core.random.secure`. Sử dụng
`List.from_elem(value, n)` để khởi tạo một danh sách có độ dài `n`, và độ dài
chính là thứ mà `fill_secure` điền vào (nó đọc `buf.len()`, vì vậy một danh
sách `with_capacity` có độ dài bằng 0 sẽ trả về rỗng).

Dùng `fill_secure_array<N>` cho khóa hoặc nonce có kích thước cố định và truyền
độ dài đã khai báo của nó làm `N`. Dùng `fill_secure` để điền vào danh sách
hiện có, hoặc `secure_random_bytes(n)` để cấp phát một `List<Byte>` mới gồm `n`
byte ngẫu nhiên an toàn. Một lượt lấy entropy HĐH thất bại sẽ chấm dứt tiến trình
trước khi bất kỳ hàm nào trong số này kịp trả về cho người gọi. Do đó, các bộ
sinh khóa và nonce chỉ công bố kết quả sau khi mọi lượt lấy bắt buộc đều thành công.

### Những gì KHÔNG được dùng {#what-not-to-use}

**Không** sử dụng `core.random.deterministic` hoặc bất kỳ PRNG không gian người
dùng nào khác cho mục đích mật mã. Chúng là các bộ sinh tất định, tái lập được,
được tối ưu hóa cho tốc độ — hoàn hảo cho mô phỏng và kiểm thử, chí mạng cho mật mã.

Quy tắc ngón tay cái: **nếu đầu ra từng được dùng làm khóa, nonce, IV, salt
hoặc tính ngẫu nhiên chữ ký**, nó bắt buộc phải đến từ `core.random.secure`
(hoặc `core.sys.common.random_bytes` cho các lượt lấy entropy HĐH cấp thấp có thể thất bại).

### Thất bại không hề âm thầm {#failure-is-not-silent}

Một yêu cầu tính ngẫu nhiên an toàn hoặc thành công hoặc tiến trình dừng lại.
Cố ý không có PRNG dự phòng và không có đường dẫn "cố gắng hết sức": người gọi
yêu cầu tính ngẫu nhiên an toàn vì một khóa, nonce, salt hoặc token phiên phụ
thuộc vào nó, và một câu trả lời có thể đoán được còn tệ hơn không có câu trả
lời — nó thất bại âm thầm, vượt qua mọi bài kiểm thử, và bị kẻ tấn công tìm ra
thay vì chúng ta.

### Mã hóa dây bytecode và số học không dấu được kiểm tra {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **Phong bì dây thoát `0xFF`.** `RandomU64` và `RandomFloat` mã hóa bên trong
  phong bì opcode mở rộng thoát `0xFF` có tiền tố độ dài, và bộ giải mã từ chối
  các byte toán hạng thừa bên trong một phong bì. Các opcode RNG trần chưa thoát
  kiểu cũ chỉ còn giải mã được phục vụ di trú và bị từ chối trước khi thực thi
  cho tới khi được mã hóa lại.
- **Chia và lấy dư không dấu được kiểm tra.** Trên cả trình thông dịch VBC và
  hạ tầng AOT gốc, phép chia và lấy dư số nguyên không dấu (`UDivI` và `UModI`)
  kiểm tra kiểu toán hạng trên các số nguyên nội tuyến, số nguyên 64-bit đóng
  hộp và số nguyên 128-bit. Việc trộn lẫn một số nguyên không dấu 64-bit hẹp
  với một toán hạng 128-bit sẽ mở rộng bằng 0 mẫu bit 64-bit (bảo toàn bit 63
  thay vì mở rộng dấu), các toán hạng không phải số nguyên ném lỗi không khớp
  kiểu, và số chia bằng 0 ném lỗi chia cho 0 một cách rõ ràng.

## `core.random.deterministic` {#core-random-deterministic}

Các bộ sinh tái lập được (PCG, XorShift128+, SplitMix64) và các phân phối xác
suất (đều, chuẩn, mũ), cùng các tiện ích xáo trộn và hoán vị. Được viết bằng
thuần Verum; một `RandomKey` giúp một luồng mang tính hàm và có thể song song hóa.

## Xem thêm {#see-also}

- [`core.subtle`](/vi/docs/stdlib/subtle) — so sánh hằng thời gian và xóa về 0
- [`core.hash`](/vi/docs/stdlib/hash) — hàm băm, được nhóm theo bảo đảm
