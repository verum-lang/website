---
sidebar_position: 4
title: Xử lý sự cố
description: Các lỗi thường gặp và cách khắc phục.
locale: "vi"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/vi/docs/guides/troubleshooting"
---

# Xử lý sự cố {#troubleshooting}

Các hướng dẫn ngắn gọn cho những lỗi thường gặp. Để tra cứu một mã chẩn đoán cụ thể, hãy chạy
`verum explain E####` (ví dụ: `verum explain E310` hoặc
`verum explain E0601`).

## Bắt đầu nhanh {#quick-start}

Giữ cho các biểu thức `match` khớp vét cạn qua mọi biến thể của một kiểu tổng để trình biên dịch không bao giờ báo lỗi `E0601`:

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## Phân loại nhanh — từ triệu chứng đến lệnh {#symptom-to-command}

| Triệu chứng | Lệnh đầu tiên cần chạy | Thông tin nhận được |
|---|---|---|
| Lỗi cú pháp, mount hoặc kiểu dữ liệu | `verum check` | Chẩn đoán frontend nhanh, không sinh mã hay liên kết |
| Mã lỗi lạ (`E####` / `W####`) | `verum explain E####` | Giải thích quy tắc, ví dụ tái hiện tối giản và mẫu sửa lỗi |
| Lỗi tinh chỉnh / `requires` / `ensures` | `verum verify` (hoặc `verum verify --dump-smt <DIR>`) | In phản ví dụ cụ thể từ bộ giải và tùy chọn xuất các truy vấn `.smt2` |
| Lỗi thoát `&checked T` (`E310`) hoặc kiểm tra CBGR ngoài ý muốn | `verum analyze --escape` | Báo cáo phân tích thoát chỉ ra vì sao tham chiếu vẫn giữ ở Tầng 0 |
| Trình biên dịch sập hoặc báo lỗi nội bộ | `verum diagnose show` | Kiểm tra gói sự cố cục bộ đã ghi lại cùng dấu vết thực thi |
| Sự cố chuỗi công cụ, trình liên kết hoặc môi trường đích | `verum doctor` | Kiểm tra tình trạng chuỗi công cụ, target và đường dẫn môi trường |

## Lỗi biên dịch {#build-errors}

### Vi phạm kiểu tinh chỉnh hoặc hợp đồng {#refinement-or-contract-violation}

Khi `verum verify` phát hiện một hậu điều kiện hoặc nghĩa vụ tinh chỉnh
bị vi phạm, nó in ra báo cáo kiểm chứng theo từng hàm chứa
nghĩa vụ không đạt cùng một phản ví dụ thay vì khối lỗi biên dịch
kiểu rustc. Xem
[công cụ → LSP](/vi/docs/tooling/lsp#diagnostics) để xem ví dụ thực tế
về đầu ra chẩn đoán này.

Để thỏa mãn tiền điều kiện hoặc nghĩa vụ tinh chỉnh tại điểm gọi:
1. Thu hẹp giá trị bằng một biểu thức bảo vệ trước khi gọi (`if input != 0 { divide(10, input) }`), *hoặc*
2. Mang ràng buộc tinh chỉnh trên tham số của hàm gọi (`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

Phân tích thoát (escape analysis) không thể chứng minh tham chiếu `&checked T` nằm trọn
trong vòng đời của đối tượng đích (hoặc phát hiện xung đột mượn hay
lỗi sử dụng sau khi di chuyển). Có hai cách xử lý:
1. Dùng tham chiếu được quản lý `&T` và chấp nhận kiểm tra CBGR (cảnh báo
   `W1009` cho biết các tham chiếu được giữ ở Tầng 0); *hoặc*
2. Cấu trúc lại lời gọi sao cho đối tượng đích của tham chiếu chứng minh được là cục bộ và
   không bị thoát ra ngoài.

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

Thêm các nhánh khớp còn thiếu. Trình biên dịch sẽ báo rõ những mẫu nào chưa được
biểu thức `match` bao phủ.

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

Viết sai đường dẫn `mount`, hoặc phụ thuộc chưa được khai báo trong
`verum.toml`. Hãy chạy `verum check` — lệnh này xác thực các lệnh nhập và phân giải
mô-đun trước khi sinh mã.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

Hệ thống của bạn đang thiếu trình liên kết (linker). Trên Debian/Ubuntu:
`apt install build-essential`; trên Arch: `pacman -S base-devel`; trên
macOS: `xcode-select --install`.

## Sự cố kiểm chứng {#verification-issues}

### "Bộ máy kiểm chứng đã quá thời gian chờ" {#the-verification-engine-timed-out}

Trong `verum.toml`, `[verify].solver_timeout_ms` mặc định là `10_000` ms
(10 giây), với các hệ số chiến lược (`fast` 0.3×, `thorough` 2×,
`certified` 3×, `synthesize` 5×). Trên CLI, `verum verify --timeout`
mặc định là `120` giây. Các nguyên nhân thường gây quá thời gian chờ:

- Lượng từ không giới hạn: `forall x: Int. P(x)` → hãy giới hạn miền lại — `forall x in 0..n. P(x)`.
- Phi tuyến tính nặng: nâng cấp lên `@verify(thorough)` hoặc chạy
  `verum verify --solver portfolio` để thử nhiều chiến lược kiểm chứng cùng lúc.
- Kết quả bộ nhớ đệm cũ: chạy `verum clean` rồi thử lại.

Tăng giới hạn thời gian cho từng dự án trong `verum.toml`:

```toml
[verify]
solver_timeout_ms = 30_000
```

### "Các hậu phương kiểm chứng bất đồng về nghĩa vụ" {#verification-backends-disagreed-on-obligation}

Một lần chạy kiểm chứng chéo hai bộ máy (`@verify(reliable)` hoặc
`@verify(certified)`) phát hiện hai hậu phương độc lập cho kết quả trái ngược nhau. Hãy thu thập
mã nguồn gây lỗi cùng với dấu vết kiểm chứng và các truy vấn được xuất ra
để có thể điều tra vấn đề:

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### "Tôi thấy rõ nghĩa vụ của mình đúng, nhưng kiểm chứng tự động không chứng minh được" {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

Ba hướng giải quyết:
1. **Thêm một vị từ trợ giúp thuần túy** đặt tên cho thuộc tính then chốt để bộ
   kiểm chứng có thể tái sử dụng đoạn suy luận đó thay vì phải suy diễn lại từ đầu.
2. **Cung cấp gợi ý qua `have`** bên trong khối chứng minh:
   `have h: x < y by auto;`.
3. **Nâng cấp lên `@verify(proof)`** (hoặc `@verify(certified)` khi bạn
   cũng cần chứng chỉ chứng minh có thể xuất được) rồi viết chiến thuật chứng minh
   một cách tường minh.

### "Không thể phản xạ hàm được đánh dấu phản xạ — NotReflectable" {#cannot-reflect-a-reflected-function-notreflectable}

Hàm đã vi phạm cổng tính đúng đắn (thuần túy + toàn phần + đóng).
Hãy kiểm tra:
- Thuần túy (Pure): không IO, không biến đổi trạng thái, không ngữ cảnh.
- Toàn phần (Total): bao phủ mọi đầu vào. Dùng thước đo `decreases` cho đệ quy.
- Đóng (Closed): không bắt giữ biến tự do nào từ môi trường ngoài.

Xem [phản xạ tinh chỉnh → giới hạn](/vi/docs/verification/refinement-reflection).

## Sự cố khi chạy {#runtime-issues}

### "UseAfterFreeError" {#useafterfreeerror}

CBGR đã bắt được một tham chiếu treo hoặc phần đầu thế hệ/kỷ nguyên (generation/epoch) không hợp lệ.
`UseAfterFreeError` mang theo:
- Tên kiểu đối tượng đích (`type_name`).
- Thế hệ và kỷ nguyên kỳ vọng (`expected_gen`, `expected_epoch`)
  so với cặp `(actual_gen, actual_epoch)` thực tế quan sát được (`actual`).
- Một mô tả chẩn đoán `description`.

Lỗi này thường chỉ ra một `&unsafe T` bị giữ vượt quá vòng đời của đối tượng
đích, một vùng cấp phát (arena) bị đặt lại trong khi tay cầm vẫn đang sống, hoặc một tham chiếu
tồn tại lâu hơn vùng cấp phát của nó. Hãy rà soát mọi chú thích `SAFETY` của từng khối `&unsafe`
và đảm bảo bất biến được khẳng định luôn đúng.

### "stack overflow" {#stack-overflow}

Đệ quy quá sâu. Bạn có thể:
- Viết lại thành vòng lặp với danh sách công việc (worklist) tường minh.
- Tăng kích thước ngăn xếp cho tác vụ được sinh ra trong `verum.toml`:
  `[runtime] task_stack_size = 4_194_304` (0 dùng mặc định của hệ điều hành).
- Dùng kỹ thuật trampoline / truyền tiếp phần còn lại (continuation-passing style) cho các chuỗi
  gọi đệ quy hỗ tương.

### "attempt to panic during panic" {#attempt-to-panic-during-panic}

Một hàm hủy (`fn drop`) đã gây panic trong khi tiến trình đang
cuộn ngược ngăn xếp (unwinding). Hãy đảm bảo `drop` không bao giờ thất bại: nuốt hoặc ghi log lỗi bên trong nó,
đừng lan truyền lỗi ra ngoài.

### "nursery task panicked" {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

Với `on_error: cancel_all`, các tác vụ anh em sẽ bị hủy và nursery
trả về `NurseryError.Panic(msg)`. Hãy bắt lỗi bằng
`recover { NurseryError.Panic(msg) => ... }` nếu panic đó
có thể phục hồi được; nếu không thì để nó lan truyền tiếp.

## Sự cố hiệu năng {#performance-issues}

### "Vòng lặp nóng của tôi chạy chậm" {#my-hot-loop-is-slow}

Chạy `verum analyze --escape` để kiểm tra tỷ lệ thăng cấp CBGR và xem
tại sao từng tham chiếu cụ thể vẫn bị giữ lại ở Tầng 0:

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

Tỷ lệ thăng cấp thấp đồng nghĩa với việc hầu hết các tham chiếu `&T` đều phải thực hiện kiểm tra
tại thời điểm chạy. Các lựa chọn:
1. Tái cấu trúc để các tham chiếu không thoát ra ngoài — ví dụ như duyệt qua một
   tập hợp cục bộ hoặc lát cắt (slice).
2. Yêu cầu `&checked T` một cách tường minh; trình biên dịch sẽ báo rõ tại sao nó
   không thể chứng minh được tính an toàn.
3. Đối với các vòng lặp bên trong đã được xác nhận là đường nóng, hãy dùng `&unsafe T` kèm theo giải trình
   `// SAFETY: ...`.

### "Quá trình dựng chậm" {#build-is-slow}

```bash
verum build --timings
```

sẽ in thời gian thực thi của từng pha. Các thủ phạm thường gặp:
- Kiểm chứng hợp đồng và kiểu tinh chỉnh trên một tệp lớn có nhiều
  hàm `@verify(formal)`: giới hạn phạm vi kiểm chứng hình thức cho các hàm
  trọng yếu, hoặc định nghĩa các hồ sơ đặt tên `[verify.profiles.<name>]` trong
  `verum.toml` rồi chọn chúng bằng `verum verify --verify-profile <name>`.
- Sinh mã LLVM AOT trên một cog lớn: tăng `codegen_units` trong
  `[profile.release]` (tăng mức độ song song, đổi lại giảm nhẹ khả năng nội tuyến xuyên đơn vị).

### "Tệp nhị phân bản phát hành quá lớn" {#release-binary-too-large}

Tinh chỉnh tối ưu hóa bản phát hành và LTO trong `verum.toml`:

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

Tước bỏ ký hiệu gỡ lỗi khi dựng thông qua các cờ CLI:

```bash
verum build --release --lto full --strip
```

Xuất VBC bằng `verum build --emit-vbc` và kiểm tra mã hợp ngữ `.vbc.txt` được sinh ra
để phát hiện các hàm phình to bất thường (mở rộng macro diện rộng là
một nguyên nhân phổ biến).

## Sự cố chuỗi công cụ {#toolchain-issues}

### "verum: command not found" sau khi cài đặt {#verum-command-not-found-after-install}

Trình cài đặt đặt tệp nhị phân tại `~/.verum/bin`. Hãy thêm đường dẫn này vào `PATH`:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### "verum.toml not found" {#verum-toml-not-found}

Bạn đang chạy `verum build` bên ngoài thư mục dự án. Hãy
`cd` vào thư mục dự án, hoặc truyền đường dẫn dự án (hoặc tệp `.vr`)
như tham số vị trí: `verum build path/to/project`.

### "LSP không phản hồi" {#lsp-not-responding}

Trong trình soạn thảo của bạn, hãy kiểm tra kênh đầu ra Verum Language Server (ví
dụ: Output → Verum Language Server trong VS Code, hoặc `:LspLog` trong
Neovim). Các nguyên nhân thường gặp:
- Sai tệp nhị phân `verum` trong `PATH`; kiểm tra bằng `verum --version`.
- Không gian làm việc thiếu `verum.toml`; LSP cần một thư mục gốc của dự án.
- Dự án lớn khi mở lần đầu; quá trình lập chỉ mục ban đầu có thể mất vài chục
  giây.

### "`@verify(proof)` hoặc `@verify(certified)` cần một biểu thức chứng minh" {#verify-proof-or-verify-certified-needs-a-proof-term}

Các chiến lược yêu cầu biểu thức chứng minh được nhân kiểm tra sẽ từ chối các khai báo
có nghĩa vụ không thể giải phóng nếu thiếu thân chứng minh. Hãy bắt đầu với
`proof by auto;` trên định lý hoặc bổ đề rồi tinh chỉnh từng bước bằng
các chiến thuật (`have`, `induction`, `rewrite`, `smt`). Xem
[kiểm chứng → chứng minh](/vi/docs/verification/proofs).

## Sự cố đóng gói {#packaging-issues}

### "Publication archive checksum mismatch" {#publication-archive-checksum-mismatch}

Trình khách tính hàm băm chính xác trên từng byte của tệp lưu trữ mã nguồn và so sánh kết quả với
mã kiểm tổng trong siêu dữ liệu xuất bản trước khi gửi yêu cầu HTTP. Hãy tạo lại tệp lưu trữ
và siêu dữ liệu của nó cùng nhau, đồng thời đảm bảo tệp lưu trữ không bị thay đổi
giữa lúc tính mã băm và lúc tải lên.

Xung đột phiên bản trên sổ đăng ký là một phản hồi riêng biệt từ máy chủ. Xem
[xuất bản](/vi/docs/tooling/cog-packages#publishing) để biết các kiểm tra ở phía trình khách và
giới hạn tích hợp của sổ đăng ký.

### "Dependency version conflict" {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Căn chỉnh lại các ràng buộc phiên bản trong `[dependencies]` giữa các cog (ví
dụ: nâng cấp `cog-a` lên bản phát hành tương thích `2.0` hoặc chọn một
phiên bản `cog-b` tương thích), sau đó làm mới `Verum.lock` bằng
`verum deps update`.

## Sự cố sập trình biên dịch (panic, SIGSEGV, …) {#compiler-crashes-panics-sigsegv}

Nếu `verum` bị sập — xảy ra panic hoặc chết với `[1] … segmentation fault` —
chuỗi công cụ đã tự động ghi lại chi tiết. Đừng chạy lại kèm
ghi log tùy chỉnh; chỉ cần đọc báo cáo mà trình báo cáo sự cố vừa ghi ra.

### Định vị báo cáo {#locate-the-report}

```bash
verum diagnose list
```

Mỗi dòng hiển thị đường dẫn báo cáo, loại sự cố (`panic` hoặc tín hiệu nghiêm trọng),
thông báo, danh tính bản dựng và *pha được biết gần nhất* của đường ống
biên dịch. Pha đó thường đã đủ để phân loại nguyên nhân sập.

### Đọc báo cáo gần nhất {#read-the-most-recent-report}

```bash
verum diagnose show                       # dạng đầy đủ dễ đọc cho người
verum diagnose show --json                # dạng có cấu trúc
verum diagnose show --scrub-paths         # an toàn để dán công khai
```

Báo cáo chứa:

- câu lệnh `verum …` chính xác, thư mục làm việc hiện tại (cwd) và các biến môi trường đã lọc;
- danh tính bản dựng (phiên bản `verum`, git SHA, hồ sơ, đích biên dịch,
  phiên bản `rustc`) — đủ để bất kỳ ai cũng có thể tái tạo bản dựng;
- chuỗi dấu vết dẫn xuống tới pha gặp lỗi
  (ví dụ: `compiler.phase.generate_native`, `compiler.phase.verify`);
- dấu vết ngăn xếp Rust (backtrace).

Nếu dấu vết ngăn xếp chỉ hiển thị các ký hiệu LLVM đã biến dạng tên, hãy dựng lại với
hồ sơ `release-debug-tables` và thử lại — bảng dòng mã sẽ nằm trong một gói
`.dSYM` / `.dwp` bên ngoài và trình báo cáo sẽ tự động nhận diện chúng:

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # tái hiện sự cố sập
verum diagnose show                              # file:line lúc này đã phân giải được
```

### Gửi báo cáo lỗi {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # tệp tar.gz để đính kèm
verum diagnose submit --dry-run                  # hoặc để gh tự thực hiện
```

Lệnh `submit` soạn sẵn một issue GitHub thông qua `gh` CLI, được điền trước
bản tóm tắt của báo cáo mới nhất (đã làm sạch đường dẫn). Xem
**[Công cụ → Chẩn đoán sự cố sập](/vi/docs/tooling/diagnostics)** để biết
quy trình đầy đủ.

## Tìm thêm trợ giúp {#getting-more-help}

- `verum explain E####` — giải thích chi tiết về một mã chẩn đoán.
- [Chẩn đoán sự cố sập](/vi/docs/tooling/diagnostics) — báo cáo,
  chuỗi dấu vết, xử lý tín hiệu.
- [Bảng thuật ngữ](/vi/docs/reference/glossary) — định nghĩa mọi thuật ngữ.
- [Câu hỏi thường gặp (FAQ)](/vi/docs/guides/faq) — các câu hỏi khái niệm thường gặp.
- Thảo luận GitHub trên kho lưu trữ của dự án
- IRC / Matrix: #verum trên libera.chat
