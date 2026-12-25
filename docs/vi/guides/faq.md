---
sidebar_position: 1
title: Câu hỏi thường gặp
description: Giải đáp những câu hỏi bạn đặt ra trước khi cài đặt.
locale: "vi"
canonicalId: "guides/faq"
canonicalSha256: "447b7e531c7b521b"
slug: "/vi/docs/guides/faq"
---

# Câu hỏi thường gặp {#frequently-asked-questions}

## Ngôn ngữ {#language}

### Mức độ ổn định hiện tại ra sao? {#what-is-the-current-stability}

Bộ tính năng đã được tài liệu hóa đều đã được triển khai và kiểm thử: kiểu tinh chỉnh,
kiểu phụ thuộc, HoTT lập phương (cubical HoTT), kiểm chứng SMT, trình thông dịch VBC (mã byte Verum),
biên dịch trước LLVM AOT — tất cả được đóng gói trong một tệp thực thi `verum` duy nhất.
1 506 trên 1 507 bài kiểm tra tuân thủ đạt (99,93 %). Vẫn còn một số điểm gợn
xung quanh các tính năng mới hơn (chuẩn hóa lập phương, MLIR GPU).
Hãy chuẩn bị cho một số va vấp của người dùng tiên phong.

### Tốc độ của nó nhanh đến mức nào? {#how-fast-is-it}

Các bản build LLVM-AOT giữ **ngưỡng ngang bằng với C gốc (1×)** — một tác vụ
chạy dưới mức ngang bằng được coi là một khiếm khuyết cần khắc phục, chứ không phải một dải sai số
có thể chấp nhận.
[Mô hình tham chiếu CBGR](/vi/docs/language/cbgr) chỉ cộng thêm 1.2–1.7 ns
(đo được trên benchmark `production_targets`, thấp hơn nhiều so với mục tiêu thiết kế
≤ 15 ns) vào các phép giải tham chiếu chưa được nâng cấp — không thể nhận thấy
trong phần lớn mã nguồn; chỉ đo được trong các vòng lặp chặt (nơi phân tích thoát
thường tự loại bỏ nó hoàn toàn).

### Tôi có thể dùng nó cho lập trình nhúng / bare-metal không? {#can-i-use-it-for-embedded-bare-metal-work}

Có. `verum.toml` hỗ trợ `runtime = "embedded"` (bộ cấp phát ngăn xếp,
không heap) và `runtime = "no_runtime"` (nhân hệ điều hành / bootloader). Các chương trình AOT được sinh ra
yêu cầu lời gọi hệ thống trực tiếp trên Linux/FreeBSD, libSystem trên macOS,
kernel32/ntdll trên Windows, và các hạ tầng bare-metal cho mục tiêu nhúng.
Vẫn còn các khoảng trống trong triển khai gốc; hãy tham khảo [trạng thái AOT không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture)
trước khi dựa vào một tạo phẩm cho việc triển khai độc lập (freestanding). CLI máy chủ
và trình thông dịch có yêu cầu tương thích trên hệ điều hành sạch riêng biệt và
có thể sử dụng libc.

### Nó có bộ thu gom rác (garbage collection) không? {#does-it-have-garbage-collection}

Không. CBGR là mô hình bộ nhớ: quyền sở hữu duy nhất (`Heap<T>`),
chia sẻ đếm tham chiếu nguyên tử (`Shared<T>`), và tham chiếu mượn
(`&T`) mang theo bộ đếm thế hệ được kiểm tra khi giải tham chiếu
(1.2–1.7 ns). Không có khoảng dừng GC.

### Còn lập trình bất đồng bộ (async) thì sao? {#what-about-async}

Được hỗ trợ như công dân hạng nhất: `async fn`, `.await`, bộ thực thi chia sẻ công việc (work-stealing),
channel / mutex / rwlock bất đồng bộ, đồng thời có cấu trúc thông qua `nursery`,
`select` như một biểu thức từ khóa. Xem
[async](/vi/docs/stdlib/async).

### Nó có chạy trên Windows / macOS / Linux không? {#does-it-work-on-windows-macos-linux}

Cả ba nền tảng, cộng thêm WASM, nhúng và không runtime (no-runtime). Các mục tiêu iOS và Android
hiện chưa được hỗ trợ.

---

## Kiểm chứng {#verification}

### Đây có phải là một trình chứng minh định lý không? {#is-this-a-theorem-prover}

Nó *có khả năng* thực hiện các chứng minh ở tầm cỡ trình chứng minh định lý (xem
[chứng minh](/vi/docs/verification/proofs)), nhưng bạn không bắt buộc phải dùng đến mức đó.
Phần lớn mã nguồn sử dụng [kiểu tinh chỉnh](/vi/docs/language/refinement-types) +
`@verify(formal)`, mang lại cảm giác như "kiểm tra kiểu cực mạnh", chứ không phải
"chứng minh định lý".

### Tôi có phải chứng minh mọi thứ không? {#do-i-have-to-prove-everything}

Không. Kiểm chứng là một [phổ liên tục](/vi/docs/foundations/gradual-verification).
Mặc định là `@verify(static)` — phân tích luồng dữ liệu, CBGR và kiểm tra tinh chỉnh
không cần SMT. Bạn chỉ chủ động chọn `@verify(formal)` hoặc mạnh hơn
ở những nơi thực sự quan trọng.

### Nó sử dụng bộ giải SMT nào? {#which-smt-solver-does-it-use}

Tầng ngôn ngữ độc lập với backend. Bộ công cụ đóng gói các bộ thích ứng bộ giải (solver adapter)
phía sau bộ định tuyến năng lực — các lý thuyết khác nhau
(LIA / bitvector / mảng so với chuỗi, số học phi tuyến, SyGuS,
tìm mô hình hữu hạn) sẽ được định tuyến tới các bộ thích ứng khác nhau; `@verify(thorough)`
kiểm chứng chéo qua lại giữa chúng.
Xem [định tuyến SMT](/vi/docs/verification/smt-routing).

### Điều gì xảy ra khi bộ giải bị quá thời gian? {#what-happens-when-the-solver-times-out}

Mặc định 5 giây cho mỗi nghĩa vụ chứng minh. Khi quá thời gian, cơ chế dự phòng sẽ thử lại bằng một
bộ giải khác. Có thể cấu hình trong `verum.toml [verify]` thông qua
`solver_timeout_ms` và ghi đè theo từng mô-đun bằng `[verify.modules."my.module"]`.

### Tôi có thể kiểm tra chứng minh của một thư viện ngoài mà không cần kiểm chứng lại không? {#can-i-check-proofs-of-an-external-library-without-re-verifying}

Có — mã mang theo chứng minh (proof-carrying code). Một kho lưu trữ VBC nhúng sẵn các `ProofCertificate`
cho các nghĩa vụ của nó; bên sử dụng có thể kiểm chứng gói ngoại tuyến mà không cần
chạy toàn bộ trình biên dịch. Xem
[proof → PCC](/vi/docs/stdlib/proof#proof-carrying-code-pcc-vr).

---

## Kiểu dữ liệu {#types}

### Kiểu tinh chỉnh có thực sự tốn 0 chi phí lúc chạy không? {#do-refinement-types-really-have-zero-runtime-cost}

Có. Mọi tinh chỉnh đều bị xóa sau khi kiểm tra kiểu. Giá trị lúc chạy chỉ đơn thuần là
một `Int` (hoặc bất kỳ kiểu cơ sở nào của nó).

### Tôi có thể dùng chúng để mô hình hóa miền nghiệp vụ không? {#can-i-use-them-for-domain-modelling}

Đó chính là công dụng chính:

```verum
type Port     is Int  { 1 <= self && self <= 65535 };
type Email    is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type NonEmpty is List { self.len() > 0 };
```

Xem [các mẫu tinh chỉnh](/vi/docs/cookbook/refinements).

### Sự khác biệt giữa `List<T>` và `Vec<T>` là gì? {#what-s-the-difference-between-list-and-vec}

Không có `Vec`. Theo nguyên lý [trung thực ngữ nghĩa](/vi/docs/foundations/semantic-honesty):
kiểu mô tả ý nghĩa, không mô tả bố cục bộ nhớ. `List<T>` mang ý nghĩa một tập hợp
có thứ tự. Triển khai mặc định là một bộ đệm liên tiếp có thể mở rộng;
ngày mai nó có thể thay đổi — mà không cần sửa mã nguồn.

### Tôi vẫn có thể làm những việc unsafe ở tầng thấp chứ? {#can-i-still-do-unsafe-low-level-stuff}

Có: `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn`,
và các khối `extern "C"`. Dùng cho FFI, I/O ánh xạ bộ nhớ, triển khai
bộ cấp phát, và các thao tác nguyên thủy bên trong `core.mem`.

---

## Công cụ {#tooling}

### Hỗ trợ IDE? {#ide-support}

Đầy đủ LSP 3.17. Tiện ích mở rộng VS Code ([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)), cấu hình Neovim,
cấu hình `lsp-mode` cho Emacs trong phần [Cài đặt](/vi/docs/getting-started/installation).
Tính năng: chẩn đoán thời gian thực kèm phản ví dụ, tự động hoàn thành,
gợi ý kiểu nội tuyến, gợi ý tầng tham chiếu CBGR, gợi ý tinh chỉnh, sửa lỗi nhanh.

### Trình gỡ lỗi? {#debugger}

`verum dap` triển khai Debug Adapter Protocol. Hoạt động với mọi
giao diện tương thích DAP (VS Code, nvim-dap, IntelliJ).

### Registry gói? {#package-registry}

`verum package publish`, `search`, và `install` sử dụng URL
`[registry].index` của dự án. Dịch vụ registry và quy trình hoàn chỉnh từ xuất bản tới build
đang được phát triển. Việc xuất bản mã nguồn chấp nhận các phụ thuộc registry có phiên bản;
các phụ thuộc cục bộ và Git phải được thay thế tường minh trước khi
xuất bản. Tệp kê khai CLI từ chối các trường phụ thuộc IPFS. Xem
[Gói Cog](/vi/docs/tooling/cog-packages) để biết các lệnh được hỗ trợ và các giới hạn hiện tại.

### Tôi có thể viết một tệp thực thi duy nhất gọi ra C không? {#can-i-write-one-binary-that-calls-out-to-c}

Có. Khối `extern "C"` đi kèm hợp đồng ranh giới (tiền điều kiện,
hiệu ứng bộ nhớ, an toàn luồng, chuyển giao quyền sở hữu, giao thức báo lỗi).
Xem [FFI](/vi/docs/language/ffi).

### Lệnh tương đương `cargo add` ở đâu? {#where-s-cargo-add}

`verum deps add <dep>`. Toàn bộ lệnh công cụ: xem
[Tham chiếu CLI](/vi/docs/reference/cli-commands).

---

## Học tập {#learning}

### Tôi nên bắt đầu từ đâu? {#where-do-i-start}

1. [Cài đặt](/vi/docs/getting-started/installation) (`curl ... | sh`).
2. [Hello, World](/vi/docs/getting-started/hello-world) (5 phút).
3. [Tham quan ngôn ngữ](/vi/docs/getting-started/tour) (10 phút).
4. Chọn một [công thức cookbook](/vi/docs/cookbook) giống với tác vụ của bạn.
5. Đọc [triết lý](/vi/docs/foundations/principles) khi bạn muốn
   hiểu *tại sao*.

### Tôi đã biết Rust / TypeScript / Go. Bảng tra cứu nhanh ở đâu? {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Từ Rust](/vi/docs/migrating/from-rust)
- [Từ TypeScript](/vi/docs/migrating/from-typescript)
- [Từ Go](/vi/docs/migrating/from-go)

### Thứ tự học được khuyến nghị cho các tính năng nâng cao là gì? {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **Kiểu tinh chỉnh** — được dùng ở khắp nơi; hãy bắt đầu từ đây.
2. **Hệ thống ngữ cảnh** — `using [...]` thay thế biến toàn cục.
3. **Đồng thời có cấu trúc** — `nursery`, `select`.
4. **Tham chiếu ba tầng** — ban đầu CBGR gần như vô hình; khi
   hiệu năng trở nên quan trọng, hãy nâng cấp lên `&checked T`.
5. **`@verify(formal)`** — chú thích một hàm quan trọng; xem
   bộ giải báo cho bạn điều gì.
6. **Kiểu phụ thuộc / lập phương** — chỉ tìm đến khi bạn có một
   lý do cụ thể.

---

## Thiết kế {#design}

### Tại sao không có `null`? {#why-no-null}

Bởi vì cho phép null mặc định dẫn đến những sai lầm trị giá hàng tỷ đô la.
`Maybe<T>` biến sự vắng mặt thành một trường hợp tường minh mà trình biên dịch buộc
bạn phải xử lý.

### Tại sao có ba tầng tham chiếu? {#why-three-reference-tiers}

Bởi vì nếu chỉ có một tầng thì hoặc lúc nào cũng phải trả chi phí kiểm tra (1.2–1.7 ns — nhỏ,
nhưng không miễn phí trong vòng lặp nóng), hoặc lúc nào cũng bằng 0 (quá mất an toàn để làm mặc định).
Phân tích thoát (escape analysis)
tự động nâng cấp `&T` lên `&checked T` khi chứng minh được là an toàn; bạn
giữ được sự tiện dụng, còn trình biên dịch làm phần việc nặng nhọc.

### Tại sao dùng `@` mà không dùng `!` cho macro? {#why-not-for-macros}

Bởi vì `!` trong Rust là toán tử phủ định logic NOT trong Verum, và không có đối số macro nào
được truyền theo vị trí theo kiểu đó; tiền tố `@` nhất quán với
các cấu trúc thời điểm biên dịch khác (`@derive`, `@cfg`, `@verify`, và
macro do người dùng định nghĩa `@sql_query`).

### Tại sao đặt tên trình quản lý gói là `cog`? {#why-name-the-package-manager-cog}

Bởi vì "package" đã quá tải nghĩa, "crate" đã bị lấy mất, và một **cog** (bánh răng) là
thứ ăn khớp với những bánh răng khác để vận hành một cỗ máy lớn hơn. Phép ẩn dụ này
xứng đáng với giá trị của nó.

### Tại sao lại dùng tiếng Latin? {#why-latin}

*Verum* có nghĩa là "sự thật". Ngôn ngữ này được xây dựng xoay quanh việc làm cho các chân lý của chương trình
có thể kiểm tra được bằng máy. Và đó là cái tên ngắn gọn, khác biệt nhất
mà chúng tôi có thể tìm ra.

---

## Xem thêm {#see-also}

- **[Khắc phục sự cố](/vi/docs/guides/troubleshooting)** — khi mọi thứ
  trục trặc.
- **[Thực hành tốt nhất](/vi/docs/guides/best-practices)** — cách người dùng có kinh nghiệm
  cấu trúc mã nguồn.
- **[Triết lý](/vi/docs/foundations/principles)** — lý do đằng sau thiết kế.
