---
sidebar_position: 7
title: "Không phụ thuộc libc — bất biến kiến trúc chịu tải"
description: "Quy tắc không có tầng trung gian C/C++ ở mức mã nguồn trên mọi tầng, quy định không phụ thuộc libc nghiêm ngặt cho chương trình AOT sinh ra, yêu cầu tính khả chuyển của CLI máy chủ, các kiểm tra còn lại và xác minh tạo tác."
locale: "vi"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/vi/docs/architecture/no-libc-architecture"
---

# Kiến trúc không phụ thuộc libc {#no-libc-architecture}

**Trạng thái: hai ranh giới kiến trúc riêng biệt được áp dụng — quy tắc không có
tầng trung gian C/C++ ở mức mã nguồn trên mọi tầng, và hợp đồng không phụ thuộc
libc nghiêm ngặt cho các chương trình AOT được sinh ra. CLI máy chủ có một yêu
cầu riêng về tính tương thích hệ điều hành và đóng gói.**

## Bắt đầu nhanh {#quick-start}

Chạy xử lý byte thuần Verum được hạ bậc trực tiếp thông qua các hàm nội tại VBC mà không dùng bất kỳ shim C/C++ tự viết hay lời gọi libc nào:

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## Ranh giới mức mã nguồn (mọi tầng) {#source-level-boundary-all-tiers}

Các hàm nguyên thủy của ngôn ngữ và thư viện chuẩn được triển khai dưới dạng
**nội tại VBC (mã byte Verum)**. Sổ đăng ký nội tại sở hữu định danh của chúng;
trình thông dịch (Tầng 0) thực thi trực tiếp phép toán VBC của chúng, và backend
gốc (Tầng 1) hạ trực tiếp phép toán VBC đó xuống chỉ thị máy đích hoặc LLVM IR.

**Không cho phép bất kỳ tầng trung gian C/C++ nào do dự án tự viết để triển
khai các phép toán Verum ở bất kỳ tầng nào.** Việc biên dịch một shim C/C++
thành tệp đối tượng hoặc LLVM bitcode, nhúng nó vào Rust, hoặc liên kết tĩnh
nó đều bị cấm như nhau. Một tệp thực thi tĩnh không có nhập khẩu libc động
không phải là bằng chứng cho thấy ranh giới mã nguồn này đã được tôn trọng. Các
liên kết của trình biên dịch máy chủ tới LLVM, LLD và TableGen, cũng như các
mốc chuẩn đo lường độc lập, là hạ tầng chuỗi công cụ máy chủ và hạ tầng đo đạc
— không phải là triển khai của các phép toán Verum. Xem
**[Hợp đồng Nội tại, Sao chép giá trị & ABI](/vi/docs/architecture/intrinsic-and-abi-contracts)**
để biết các hợp đồng điều phối nội tại VBC, tham chiếu trả về và bộ đệm byte
FFI.

## Ranh giới nhị phân và thời gian chạy {#binary-and-runtime-boundaries}

Các **chương trình AOT** do Verum sinh ra (Tầng 1), bao gồm thời gian chạy,
thư viện và các tệp đối tượng được phát sinh của chúng, phải tuân thủ ranh giới
không phụ thuộc libc dưới đây. Trên macOS, ABI `libSystem.B.dylib` được Apple
hỗ trợ là ngoại lệ nền tảng đã được tài liệu hóa.

**CLI `verum` và trình thông dịch VBC** (Tầng 0) có thể sử dụng libc và các
thư viện hệ thống nền tảng khác. Chúng phải chạy được trên một bản cài đặt sạch
của từng hệ điều hành đích được hỗ trợ đã tài liệu hóa, mà không đòi hỏi phải
cài đặt riêng các thư viện bên thứ ba. Điều này đồng nghĩa với việc định nghĩa
và kiểm thử một mức nền hệ điều hành, chứ không giả định rằng mọi thư viện trên
máy dựng đều tồn tại trên hệ thống của người dùng. Các đường dẫn OpenSSL của
Homebrew là một lỗi đóng gói; việc công cụ máy chủ dùng libc không phải là vi
phạm quy tắc không phụ thuộc libc của AOT.

Việc biên dịch chính trình biên dịch còn đòi hỏi chuỗi công cụ máy chủ
Rust/C++/LLVM đã tài liệu hóa. Điều kiện tiên quyết để dựng, các phụ thuộc
triển khai CLI và các phụ thuộc của chương trình sinh ra là ba phép kiểm tra
riêng biệt. Việc tải một tệp đơn lẻ hoặc chạy `--version` thành công trên máy
dựng không chứng minh được bất kỳ điều nào trong số đó cho một máy đích sạch.

Các bộ xử lý của trình thông dịch và các bước hạ tầng AOT phải triển khai cùng
một hợp đồng ngôn ngữ và phép toán nền tảng. Việc được phép dùng các thư viện
hệ điều hành nền tảng ở Tầng 0 không cho phép các lệnh gọi libc máy chủ rò rỉ
vào mã AOT được sinh ra.

## 1. Chiến lược thay thế theo từng nền tảng {#1-per-platform-replacement-strategy}

| Đích AOT | Ranh giới thời gian chạy sinh ra bắt buộc |
|--------|---------------------------|
| Linux | Lời gọi hệ thống nhân trực tiếp: `syscall` trên x86_64, `svc #0` trên aarch64; không dùng glibc hoặc musl. |
| macOS | ABI `libSystem.B.dylib` được Apple hỗ trợ, bao gồm các điểm vào hệ điều hành và luồng của nó. |
| Windows | `kernel32.dll` + `ntdll.dll`; không dùng MSVC CRT hoặc UCRT. |
| FreeBSD | Lời gọi hệ thống nhân trực tiếp. |
| Nhúng (Embedded) | Phương tiện bare-metal; không có thời gian chạy hệ điều hành. |

macOS sử dụng ABI thư viện hệ thống được hỗ trợ thay vì phụ thuộc vào một giao
diện lời gọi hệ thống trực tiếp không ổn định. Windows sử dụng ranh giới DLL đã
công bố. Các khung GPU và thư viện ngoại lai do ứng dụng yêu cầu đưa vào các
phụ thuộc bổ sung và phải được công bố cũng như kiểm toán riêng. Các chương
trình WASM-WASI sử dụng các nhập khẩu WASI của máy chủ; đó là một ranh giới
thời gian chạy riêng biệt, không phải khẳng định về một tệp thực thi gốc độc
lập.

## 2. Vì sao điều này quan trọng {#2-why-this-matters}

Hợp đồng AOT làm cho việc truy cập hệ điều hành và các phụ thuộc thời gian chạy
trở nên tường minh. Trên Linux, việc đáp ứng hợp đồng này loại bỏ sự phụ thuộc
vào phiên bản libc của bản phân phối; các tính năng nhân và kiến trúc đích vẫn
ràng buộc khả năng tương thích. Nó cũng giúp phần triển khai thời gian chạy sẵn
sàng cho việc kiểm tra. Cả thiết kế này lẫn sự vắng mặt của một thư viện liên
kết đều không chứng minh được tính bảo mật hay hiệu năng cho một chương trình
cụ thể.

## 3. Những gì quy tắc này loại trừ {#3-what-this-rules-out}

Đây là các yêu cầu cho một thời gian chạy AOT sinh ra đạt chuẩn tuân thủ,
không phải mô tả mọi đường dẫn triển khai hiện tại hay lệnh cấm libc đối với
CLI máy chủ:

- Các phép toán tệp, mạng, thời gian và tiến trình phải sử dụng ranh giới của
  đích nêu trên. Các hàm bọc libc trên Linux như `open`, `socket`,
  `clock_gettime` và `__errno_location` không được phép thay thế lời gọi hệ
  thống trực tiếp.
- Việc cấp phát bộ nhớ phải dùng bộ cấp phát của Verum và các phép ánh xạ bộ
  nhớ nguyên thủy của hệ điều hành, thay vì `malloc`, `calloc`, `realloc` hoặc
  `free` từ một thời gian chạy C.
- Các phép toán byte và chuỗi phải dùng triển khai nội bộ hoặc các nội tại
  LLVM phù hợp. LLVM có thể hạ một nội tại xuống một lệnh gọi thư viện, vì vậy
  tệp đối tượng và liên kết cuối cùng vẫn cần được kiểm tra.
- Việc định dạng và phân tích số phải dùng triển khai nội bộ thay vì `printf`,
  `snprintf`, `strtol` hoặc `strtod` từ libc.
- Quản lý luồng phải tuân theo ranh giới nền tảng. Linux không được phụ thuộc
  vào `pthread`; các điểm vào pthread của macOS nằm trong ranh giới libSystem
  được phép. Windows dùng các API hệ điều hành của mình.
- Xử lý lỗi phải tuân theo ABI đích: ví dụ, kết quả lời gọi hệ thống Linux
  mang giá trị errno âm; macOS có thể dùng `__error` của libSystem.

## 4. Kỷ luật bộ ba đích {#4-the-target-triple-discipline}

Các quyết định theo từng nền tảng trong mã sinh ra — số hiệu lời gọi hệ thống,
bố cục cấu trúc, điểm vào errno và quy ước gọi hàm — phải đọc bộ ba **đích**.
Các quyết định theo `#[cfg(target_os = "...")]` của máy chủ không thể thay thế
cho đích được yêu cầu.

`crates/verum_codegen/src/llvm/target_triple.rs` cung cấp các vị từ chuẩn tắc
cho Linux / Darwin / Windows và kiến trúc. Cấu hình liên kết, điểm vào và thư
viện đích phải nhất quán với cùng bộ ba đích đó.

## 5. Quy trình xác minh {#5-verification-procedure}

Kiểm toán đúng tệp CLI tải về và đúng chương trình được sinh ra theo **các
tiêu chí khác nhau**. Ghi lại đích, cấu hình dựng và mã kiểm tra của chúng.
Ví dụ:

```bash
# Linux: kiểm tra mà không cần thực thi tệp nhị phân.
readelf -l ./verum          # trình thông dịch chương trình, nếu có
readelf -d ./verum          # các thư viện dùng chung NEEDED, nếu có
readelf --version-info ./verum
nm -u ./verum               # các ký hiệu chưa định nghĩa; đồng thời kiểm tra các đối tượng được phát sinh

# Lặp lại cho chương trình được tạo bởi verum build.
readelf -l ./program
readelf -d ./program

# macOS: các thư viện và framework được nhập khẩu.
otool -L ./verum
otool -L ./program

# Windows: các DLL được nhập khẩu.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

Đối với một **chương trình AOT Linux được sinh ra**, loại bỏ glibc/musl và các
thư viện thời gian chạy ngoài ý muốn. Một khẳng định **ELF tĩnh hoàn toàn**
còn đòi hỏi kiểm tra rằng không có trình thông dịch chương trình và không có
phụ thuộc thư viện động nào; bản thân việc liên kết tĩnh không loại trừ một
libc được liên kết tĩnh. Hãy kiểm tra cả các ký hiệu lẫn đầu vào liên kết. Đối
với các chương trình macOS và Windows được sinh ra, so sánh các nhập khẩu với
ranh giới nền tảng AOT và bất kỳ thư viện tính năng nào được yêu cầu tường
minh.

Đối với **CLI máy chủ**, so sánh các nhập khẩu và phiên bản ký hiệu với một
bản cài đặt hệ điều hành được hỗ trợ sạch, sau đó chạy các bài kiểm thử tương
thích trên mức nền đó. Yêu cầu ký hiệu glibc trên Linux là ràng buộc tương
thích, không phải vi phạm quy tắc không phụ thuộc libc của CLI. Không được giả
định OpenSSL, các thư viện thời gian chạy C++ và các thành phần Windows CRT có
sẵn trên mọi bản cài đặt; hãy xác minh tính sẵn có trên mức nền đã nêu và đóng
gói hoặc loại bỏ các phụ thuộc bị thiếu. Phép kiểm tra nhanh không phụ thuộc
libc của AOT không thay thế được phép kiểm tra trên máy chủ sạch này.

`scripts/ci/check_no_libc_link.sh` dựng một **chương trình thử nghiệm nhanh AOT
được sinh ra** trong một không gian làm việc tạm thời duy nhất, hoặc kiểm tra
một tệp thực thi có sẵn với `--artifact PATH`. Bộ kiểm tra tự chọn ELF, Mach-O
hoặc PE từ tạo tác, độc lập với máy chủ. Các nhập khẩu lạ, công cụ bị thiếu,
lỗi kiểm tra, đầu ra sai định dạng và định dạng không được hỗ trợ đều trả về
kết quả không thành công. Các mẫu kiểm soát Linux không cho phép bất kỳ thời
gian chạy động hay trình nạp không gian người dùng nào; các mẫu kiểm soát
macOS cho phép đúng libSystem; các mẫu kiểm soát Windows cho phép
kernel32/ntdll và kiểm tra cả các nhập khẩu trễ (delayed imports). Các thư
viện FFI ứng dụng hoặc thư viện năng lực tường minh cần một cuộc kiểm toán
riêng.

Các bài kiểm thử chống thoái lui bao phủ các quyết định phụ thuộc và tính cô
lập của kiểm tra nhanh. Các lần kiểm tra trên những tạo tác CLI máy chủ ELF,
PE và Mach-O thực tế đã từ chối các phụ thuộc của chúng theo chính sách AOT;
các mẫu kiểm soát Darwin sinh ra đã đạt. Việc kiểm tra phụ thuộc không thực
thi tạo tác. Các kiểm tra này không chứng minh sự vắng mặt của libc tĩnh, mức
độ bao phủ thời gian chạy hoàn chỉnh hay việc thực thi trên Linux/Windows.
Tính khả chuyển của CLI máy chủ vẫn là một yêu cầu phát hành riêng biệt.

## 6. Triển khai và các kiểm tra còn lại {#6-implementation-and-remaining-checks}

Sinh mã AOT cho Linux loại bỏ nhiều điểm rò rỉ libc trong lịch sử bằng cách hạ
trực tiếp thông qua LLVM IR nhận biết đích và các lời gọi hệ thống Linux:

- **Errno và định danh tiến trình/luồng**: Linux AOT tránh `__errno_location`,
  `getpid`, và `gettid` của glibc, suy xuất trực tiếp errno từ giá trị trả về
  âm của lời gọi hệ thống Linux và phát trực tiếp `SYS_getpid` / `SYS_gettid`.
- **Hàm nguyên thủy toán học và bộ nhớ**: Phép chia lấy dư dấu phẩy động
  (`fmod`) và các hàm bộ nhớ/chuỗi khối lớn (`memcpy`, `strlen`) sử dụng các
  bước hạ tầng nội tại tự sở hữu hoặc các nội tại LLVM an toàn theo đích thay
  vì nhập khẩu ký hiệu libc.
- **Kỷ luật bộ ba đích**: Các quyết định hạ tầng theo từng nền tảng trên khắp
  `verum_codegen` đọc `module.get_triple()` thông qua
  `crates/verum_codegen/src/llvm/target_triple.rs`, loại bỏ các điểm rò rỉ
  `#[cfg(target_os = "...")]` theo máy chủ trong quá trình biên dịch chéo.
- **Định dạng số**: Phép in số nguyên thông thường và `Float` sử dụng bộ định
  dạng tự sở hữu và một trình ghi chung nhận biết đích. Các kiểm tra mã sinh ra
  tập trung bao phủ thứ tự đầu ra hỗn hợp, các giá trị `f64` hữu hạn rất nhỏ
  và rất lớn, số không có dấu, ghi từng phần và các nhập khẩu đích.

Các kiểm tra này bao phủ việc hạ tầng mã nguồn, thực thi LLVM/JIT và các đối
tượng được phát sinh; việc thực thi CLI hoàn chỉnh và nghiệm thu trên hệ thống
đích vẫn là riêng biệt.

Những hạng mục sau vẫn đòi hỏi nghiệm thu AOT sinh ra:

| Bề mặt | Giới hạn hiện tại |
|---------|--------------------|
| Định dạng số | Phép in f64 mặc định và chuyển đổi số thực sang văn bản dùng chung bộ định dạng tự sở hữu. Độ chính xác tường minh, chuyển đổi chỉ từ mã nguồn và các chế độ hiển thị còn lại cần các kiểm tra ngữ nghĩa riêng. Một phép kiểm tra định dạng thành công không chứng nhận cho mọi đường dẫn đầu ra hoặc trình liên kết. |
| Dự phòng trình liên kết | `NoLibcConfig::nostdlib_cc_driver_enabled` trong `crates/verum_codegen/src/link.rs` mặc định tắt (bật tùy chọn qua `VERUM_NOSTDLIB_CC_DRIVER`). Do đó phương án dự phòng qua trình điều khiển trình biên dịch có thể thêm các thư viện thời gian chạy mặc định vào các chương trình được sinh ra. Sự tồn tại của một cấu hình không phụ thuộc libc trong mã nguồn không phải là bằng chứng rằng mọi liên kết cuối cùng đều sử dụng nó. |

Các đường dẫn đầu cuối (terminal) của thư viện chuẩn (`core/term/raw/termios.vr`
và `core/term/event/source.vr`) không chứa khai báo `@ffi("libc")` nào: điều
khiển terminal trên Linux dùng lời gọi hệ thống `ioctl` trực tiếp
(`core.sys.linux.syscall`), macOS dùng ranh giới `libSystem` đã tài liệu hóa
(`core.sys.darwin.libsystem`), và thăm dò sẵn sàng (readiness polling) đi qua
`core.sys.common` và `kernel32.dll` của Windows.

Các bề mặt máy chủ dưới đây có một **yêu cầu khả chuyển riêng biệt**, không
phải lệnh cấm toàn diện đối với libc:

| Bề mặt máy chủ | Những gì phải kiểm tra |
|--------------|----------------------|
| CLI phân phối | Quy trình dựng kiểm tra nhanh `--version` và kiểm tra tệp thực thi đóng gói để phát hiện các phụ thuộc Git/OpenSSL bên ngoài. Phép kiểm tra đó không chứng nhận phiên bản ký hiệu Linux, tính sẵn có của thời gian chạy Windows hay khả năng thực thi trên một hệ điều hành sạch. [Cài đặt](../getting-started/installation.md#what-the-verum-binary-itself-links-against) liên kết bằng chứng kiểm tra tạo tác và giải thích các phép kiểm tra tương thích bắt buộc. |
| Mạng trình thông dịch | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` sử dụng `std::net` và các phép toán socket của libc. Đây là các lựa chọn triển khai máy chủ được phép, miễn là tuân thủ mức nền hệ điều hành được hỗ trợ và tương đương API với AOT. |
| FFI trình thông dịch | `crates/verum_vbc/src/ffi/platform/linux.rs` sử dụng các hàm nạp động và ánh xạ của libc. Các phụ thuộc máy chủ của nó và các thư viện ngoại lai được yêu cầu tường minh cần các kiểm tra triển khai riêng; chúng không được trở thành phụ thuộc thời gian chạy AOT ngầm định. |

Hạ tầng ngoại lệ trên Linux hiện sử dụng các nội tại LLVM SJLJ; Darwin sử
dụng `_setjmp` / `longjmp` của libSystem. Điều này loại bỏ khẳng định cũ rằng
thân hàm trên Linux nhất thiết gọi libc, nhưng tạo tác kết quả vẫn cần các
kiểm tra liên kết và thực thi riêng.

Một chương trình thử nghiệm nhanh AOT đạt chỉ chứng minh ranh giới đã được
kiểm tra của riêng chương trình đó. Các đường dẫn phát sinh khác vẫn cần các
kiểm tra rà soát và thực thi. Sự tuân thủ không phụ thuộc libc hoàn toàn ở AOT
vẫn chưa hoàn tất; tính khả chuyển của CLI được xác thực riêng biệt.

## 7. Chủ sở hữu và cơ chế {#7-owner-and-mechanism}

Các người bảo trì sinh mã và thời gian chạy chịu trách nhiệm cho ranh giới
AOT sinh ra nghiêm ngặt và bất biến không có tầng trung gian C/C++ ở mức mã
nguồn. Các người bảo trì trình thông dịch phải bảo toàn ngữ nghĩa ngôn ngữ và
phép toán nền tảng trên mọi tầng. Các người bảo trì phát hành chịu trách nhiệm
cho tính tương thích của CLI với một mức nền hệ điều hành được hỗ trợ sạch.
Các lượt rà soát phải nêu rõ tạo tác nào bị ảnh hưởng và áp dụng các phép kiểm
tra tương ứng; các vi phạm AOT và lỗi đóng gói máy chủ phải luôn hiển thị rõ
ràng mà không đánh đồng hai yêu cầu với nhau.

## 8. Tham chiếu chéo {#8-cross-references}

- [Hợp đồng Nội tại, Sao chép giá trị & ABI](/vi/docs/architecture/intrinsic-and-abi-contracts) — thẩm quyền điều phối nội tại VBC, tham chiếu trả về, sao chép giá trị, bộ đệm byte FFI và hạ tầng liên đích
- [Thư viện chuẩn → Nội tại](/vi/docs/stdlib/intrinsics) — bề mặt nội tại VBC do trình biên dịch cung cấp
- [Cài đặt và các phụ thuộc của tệp nhị phân phân phối](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Kiến trúc → Quy trình biên dịch](./compilation-pipeline.md)
- [Kiến trúc → Sinh mã](./codegen.md)
- [Kiến trúc → Các tầng thời gian chạy](./runtime-tiers.md)
- [Kiểm chứng → Chứng thực sinh mã](../verification/codegen-attestation.md)
