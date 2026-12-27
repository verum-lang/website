---
sidebar_position: 10
title: "Biên dịch tăng dần"
description: "Bộ nhớ đệm biên dịch, ranh giới vô hiệu hóa, kiểm tra thư viện chuẩn song song và phân tích hiệu năng."
locale: "vi"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/vi/docs/architecture/incremental-compilation"
---

# Biên dịch tăng dần {#incremental-compilation}

Verum sử dụng nhiều bộ nhớ đệm khác nhau ở các giai đoạn biên dịch khác nhau.
Một mô-đun đã phân tích cú pháp, một tập lệnh đã biên dịch và một tệp đối
tượng gốc có các đầu vào và điều kiện hợp lệ khác nhau. Việc trúng đệm ở một
bộ nhớ đệm không chứng minh rằng phần còn lại của bản dựng có thể được bỏ qua.

## Bắt đầu nhanh {#quick-start}

Chạy một mô-đun thuần túy tất định có dấu vân tay nội dung giữ nguyên ổn định qua các lần chạy `verum check` / `verum build` tăng dần lặp lại:

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## Ranh giới bộ nhớ đệm {#cache-boundaries}

| Bộ nhớ đệm | Công việc được tái sử dụng | Phạm vi |
|---|---|---|
| Mô-đun đã phân tích cú pháp | Phân tích cú pháp mã nguồn | Trạng thái bộ nạp mô-đun, cùng mã băm mã nguồn và siêu dữ liệu tệp |
| Phân tích tăng dần | Dấu vân tay giao diện bất biến theo vị trí & mã băm mục | Phân tích trình biên dịch & LSP; chỉnh sửa chỉ trong thân hàm tái sử dụng kết quả kiểm tra bên tiêu thụ đã lưu đệm và làm mới vị trí định nghĩa mà không cần kiểm tra kiểu lại các bên tiêu thụ không đổi |
| `CheckCache` CLI bền vững | Kết luận `verum check` sạch cho toàn dự án và chẩn đoán cảnh báo | `target/.verum-check-cache/v1.bin`, định khóa theo dấu vân tay dự án BLAKE3 (tắt qua `VERUM_NO_CHECK_CACHE=1`) |
| Kho lưu trữ thư viện chuẩn & siêu dữ liệu `VRMETA2` | Thân thư viện đã biên dịch và siêu dữ liệu kiểu `CoreMetadataIndex` phân mảnh | Kho lưu trữ `.vbca` đã xác thực cùng siêu dữ liệu `VRMETA2` phân mảnh không sao chép được giải mã theo yêu cầu cho từng mô-đun thư viện chuẩn được tham chiếu |
| Mã byte tập lệnh | Biên dịch toàn bộ tập lệnh | `verum run` và bao đóng phụ thuộc được ghi nhận của nó |
| Đối tượng gốc | Hạ tầng LLVM và phát sinh tệp đối tượng | Các lần biên dịch AOT lặp lại đủ điều kiện với cùng đầu vào |

Các cơ chế này không tạo thành một bộ nhớ đệm đồng nhất theo từng hàm cho VBC
(mã byte Verum), LLVM IR, tệp đối tượng và chứng chỉ chứng minh. Hạ tầng phân
tích tăng dần không đảm bảo rằng mọi lệnh đều bỏ qua mọi hàm không thay đổi.

## Định danh bộ nhớ đệm {#cache-identity}

Mã byte tập lệnh, `CheckCache` bền vững và bộ nhớ đệm đối tượng gốc đều bao
gồm hàm băm nội dung của tệp thực thi trình biên dịch. Một trình biên dịch đã
thay đổi không thể tái sử dụng mục nhập chỉ vì phiên bản, độ dài tệp và dấu
thời gian của nó trùng khớp. Một tệp thực thi giống hệt được sao chép sang
đường dẫn khác vẫn giữ nguyên định danh nội dung đó. Các tệp thực thi phải giữ
tính bất biến trong suốt thời gian chạy.

### CheckCache CLI bền vững {#persistent-cli-checkcache}

`verum check` lưu bền vững các kết luận kiểm tra dự án sạch (`0` lỗi) vào
`target/.verum-check-cache/v1.bin`. Khóa bộ nhớ đệm BLAKE3 bao gồm:

- định danh nội dung tệp thực thi trình biên dịch,
- định danh thư viện chuẩn đã phân giải và các ghi đè môi trường (`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- chế độ dựng, chế độ kiểm chứng, bộ ba đích/CPU/tính năng, cờ `cfg` và các tính năng ngôn ngữ,
- các byte manifest `Verum.toml`, và
- mọi mục `(module_path, physical_path, content_blake3)` đã sắp xếp trên các mô-đun dự án và các cog phụ thuộc đường dẫn cục bộ.

Các lần chạy thất bại không bao giờ được lưu đệm. Các lần chạy sạch nhưng phát
sinh cảnh báo sẽ tuần tự hóa các bản ghi `Diagnostic` đó và phát lại chúng một
cách trung thực khi trúng đệm. Lỗi I/O đĩa được hạ cấp âm thầm, và việc đặt
`VERUM_NO_CHECK_CACHE=1` sẽ bỏ qua hoàn toàn bộ nhớ đệm.

### Dấu vân tay giao diện bất biến theo vị trí và siêu dữ liệu VRMETA2 phân mảnh {#interface-fingerprinting-and-vrmeta2}

Trong quá trình phân tích tăng dần ở IDE và trình biên dịch, các giao diện
mô-đun được xuất được tạo dấu vân tay độc lập với độ lệch byte nguồn và thân
hàm. Khi một chỉnh sửa chỉ nằm trong thân hàm diễn ra ở một phần phụ thuộc,
các bên tiêu thụ có dấu vân tay giao diện quan sát được không đổi sẽ tái sử
dụng kết quả kiểm tra kiểu đã lưu đệm trong khi các vị trí định nghĩa được làm
mới tại chỗ. Các thay đổi đối với chữ ký xuất khẩu, định nghĩa kiểu hoặc tái
xuất khẩu sẽ làm mất hiệu lực dấu vân tay giao diện và kiểm tra lại các bên
tiêu thụ phụ thuộc.

Siêu dữ liệu kiểu của thư viện chuẩn được phân phối ở định dạng nhị phân
`VRMETA2` phân mảnh được mở thông qua `CoreMetadataIndex`. Việc mở một chỉ mục
`VRMETA2` nhúng sẵn hoặc đi kèm chỉ giải mã trước thư mục mô-đun cấp cao nhất
gọn nhẹ (không sao chép đối với tệp đi kèm bản phát hành được nhúng) và nạp từng
phân mảnh mô-đun riêng lẻ một cách lười biếng ở lần nhập đầu tiên, tránh việc
giải tuần tự hóa toàn bộ thư viện chuẩn khi khởi động kiểm tra nguội hoặc LSP.

Khóa tập lệnh cũng bao gồm các byte mã nguồn, cờ biên dịch và lược đồ mã byte.
Quá trình tra cứu kiểm tra mã nguồn và siêu dữ liệu phụ thuộc đã ghi nhận. Nếu
không thể đọc được định danh trình biên dịch, khóa tập lệnh sẽ không thể tạo.

Khóa đối tượng gốc bao gồm các byte mã nguồn đầu vào, hàm băm tệp thực thi
trình biên dịch, hàm băm kho lưu trữ thư viện chuẩn nhúng được chọn cùng siêu
dữ liệu khai báo khớp với nó, và cấu hình đích cùng cấu hình hạ tầng—nhờ vậy
các tệp nhị phân SDK độc lập có thể tái sử dụng các đối tượng AOT đã lưu đệm
mà không cần cây mã nguồn `core/` nằm kế bên. Nếu không có định danh trình
biên dịch, việc tái sử dụng đối tượng cho lần biên dịch đó sẽ bị vô hiệu hóa.
Bộ nhớ đệm gốc bị bỏ qua khi khóa của nó không thể bao phủ lần biên dịch, bao
gồm ghi đè nguồn thư viện chuẩn tường minh, khai báo được chèn vào, các mô-đun
dự án được hợp nhất hoặc các cog ngoài, các bản dựng không có kho lưu trữ thư
viện nhúng, và các chế độ đòi hỏi đầu ra LLVM trực tiếp như LTO hoặc xuất IR.

Việc chấp nhận từ bộ nhớ đệm không thay thế các nghĩa vụ kiểm chứng của chương
trình. Xem [bộ nhớ đệm kiểm chứng](/vi/docs/architecture/verification-pipeline#5-6-caching)
để biết luồng kiểm chứng riêng biệt.

## Biên dịch thư viện chuẩn {#standard-library-compilation}

Trình tiền biên dịch thư viện chuẩn chụp nhanh các đầu vào mã nguồn trước khi
kiểm tra và xuất kho lưu trữ. Định danh bên sản xuất của nó bao phủ bao đóng
phụ thuộc Cargo cục bộ và các đầu vào dựng được hỗ trợ. Manifest Cargo, tệp
khóa, mã nguồn phụ thuộc cục bộ và cấu hình trình biên dịch đều tham gia vào
quá trình vô hiệu hóa. Đây không phải là khẳng định về thực thi cô lập hoàn toàn
đối với mọi biến môi trường build-script tùy ý hoặc công cụ gốc bên ngoài.

Các kiểm tra mã nguồn gốc độc lập sử dụng trạng thái kiểm tra kiểu cô lập và
một nhóm worker có giới hạn. Tất cả các mô-đun được chọn đều phải đạt trước
khi bước hạ tầng được tiến hành. Các lỗi độc lập được thu thập cùng nhau; các
chẩn đoán cuối cùng giữ nguyên thứ tự mã nguồn. Một lần chạy thất bại sẽ không
công bố kho lưu trữ tạm thời của nó như một kết quả thành công.

Từ một bản sao mã nguồn Verum, ngân sách worker có thể được chọn tường minh:

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` chọn chế độ tiếp nhận tuần tự. Bỏ qua tùy chọn này sẽ dùng mặc
định song song khả dụng của trình biên dịch. Ngân sách worker kiểm soát các
phép kiểm tra mã nguồn độc lập; nó không làm cho mọi pha sinh mã hoặc liên kết
đều chạy song song. Các bản dựng trình biên dịch tự động chấp nhận cùng ngân
sách đó thông qua `VERUM_PRECOMPILE_THREADS`.

Kho lưu trữ được công bố cùng siêu dữ liệu tương ứng và biên nhận bên sản
xuất. Một kho lưu trữ đã lưu đệm phải khớp với các đầu vào đó; một bản dựng
thành công cũ không đủ điều kiện cho một cây mã nguồn hoặc trình biên dịch khác.
Xem [tài liệu tham khảo CLI](/vi/docs/tooling/cli) để biết cách tạo và cài đặt
kho lưu trữ.

## Công cụ kiểm tra {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` quản lý bộ nhớ đệm mã byte tập lệnh, thông thường nằm dưới
`~/.verum/script-cache`. Lệnh này không báo cáo tỷ lệ trúng đệm theo từng hàm
của trình biên dịch hoặc quản lý bộ nhớ đệm đối tượng gốc. Các đối tượng gốc sử
dụng thư mục `target/aot-object-cache` của dự án.

Để điều tra trình biên dịch, `RUST_LOG=verum_compiler::profile=info` hiển thị
các khoảng thời gian pha biên dịch đã ghi nhận. Thêm
`verum_compiler::phases::semantic_analysis=debug` giúp nhận diện các phép kiểm
tra mã nguồn thư viện chuẩn và các worker của chúng. Hãy lưu giữ thông tin
chính xác về bên sản xuất, ảnh chụp mã nguồn, đích, số lượng worker và kết quả
tiến trình cùng với số đo.

## Diễn giải hiệu năng {#interpreting-performance}

Hãy đo riêng biệt các bản dựng sạch, bản dựng lại khi bộ nhớ đệm ấm và các
lượt chẩn đoán thất bại. Một lượt tiếp nhận thất bại không phải là thời gian
biên dịch đầy đủ. Một bản dựng trình biên dịch chưa tối ưu hóa cũng là một phép
đo khác với một tệp thực thi được phân phối đã tối ưu hóa.

Số lượng worker có thể cải thiện thông lượng ở những nơi các phép kiểm tra độc
lập với nhau, đồng thời làm tăng mức sử dụng bộ nhớ đồng thời. Hãy so sánh các
tải công việc đầy đủ trong cùng điều kiện; cả việc trúng đệm lẫn một mẫu thử
song song nhỏ đều không chứng minh được mức tăng tốc phổ quát hay tính tất định
từng byte cho mọi bản dựng gốc.

## Xem thêm {#see-also}

- [Quy trình biên dịch](/vi/docs/architecture/compilation-pipeline)
- [Hiệu năng](/vi/docs/guides/performance)
- [Mô-đun và nhập khẩu](/vi/docs/language/modules)
