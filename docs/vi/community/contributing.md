---
sidebar_position: 1
title: "Đóng góp"
description: "Cách đề xuất thay đổi, mở issue và gửi pull request."
locale: "vi"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/vi/docs/community/contributing"
---

# Đóng góp cho Verum {#contributing-to-verum}

Cảm ơn bạn đã muốn chung tay hỗ trợ. Dự án Verum phát triển nhờ các
đóng góp ở mọi quy mô — sửa lỗi tài liệu, báo cáo lỗi, kiểm thử tuân thủ,
hiện thực hóa trình biên dịch và thư viện chuẩn, cũng như các nguyên mẫu
nghiên cứu.

## Bắt đầu từ đâu {#where-to-start}

### Dùng Verum và phát hiện lỗi {#using-verum-and-found-a-bug}

Hãy mở một issue trên kho lưu trữ của dự án kèm theo:

- Kết quả đầu ra của `verum --version`.
- Ví dụ tái hiện tối giản (nếu có thể, dưới 20 dòng).
- Kết quả bạn kỳ vọng so với những gì đã xảy ra.
- Lệnh build, hệ điều hành, kiến trúc CPU.

**Nếu chính trình biên dịch gặp sự cố (panic hoặc `segmentation fault`),**
bộ công cụ đã tự động ghi một báo cáo có cấu trúc tại
`~/.verum/crashes/`. Hãy đính kèm nó bằng lệnh:

```bash
verum diagnose bundle --scrub-paths     # tệp tar.gz an toàn để chia sẻ
# hoặc, nếu đã cấu hình `gh` CLI:
verum diagnose submit --dry-run         # xem trước, sau đó bỏ --dry-run
```

Báo cáo chứa pha mà trình biên dịch đang chạy, dấu vết ngăn xếp (backtrace),
câu lệnh chính xác và tập biến môi trường đã được lọc (các biến môi trường
trông giống bí mật sẽ tự động được ẩn đi; `--scrub-paths` cũng thay `$HOME`
bằng `~` và tên người dùng bằng `<user>`). Xem
**[Công cụ → Chẩn đoán sự cố](/vi/docs/tooling/diagnostics)** để biết
quy trình đầy đủ.

### Muốn đề xuất tính năng {#want-to-suggest-a-feature}

Các bổ sung nhỏ: hãy mở một issue mô tả tình huống sử dụng.

Mọi thay đổi chạm tới bề mặt ngôn ngữ, hệ thống kiểu, mô hình kiểm chứng
hoặc ABI của thư viện chuẩn: **hãy đề xuất một RFC** trước dưới dạng
issue thiết kế hoặc pull request mô tả động lực, tác động lên văn phạm,
quy tắc hệ thống kiểu và các phương án thay thế.

Các RFC sẽ trải qua **giai đoạn góp ý kéo dài hai tuần** trước khi được
hợp nhất. Những đề xuất lớn hơn (thay đổi hệ thống kiểu, mô hình kiểm chứng)
có thể mất nhiều thời gian hơn.

### Muốn hiện thực hóa một tính năng {#want-to-implement-something}

1. **Kiểm tra [trình theo dõi issue](https://github.com/verum-lang/verum/issues)** để xem các đầu việc đang mở và trao đổi mức độ ưu tiên với các người bảo trì.
2. **Nhận việc trong một issue** trước khi bắt đầu — giúp tránh làm trùng lặp.
3. **Tạo Draft PR sớm** — gắn nhãn "WIP" trong tiêu đề, đẩy phần việc ban đầu lên
   để nhận phản hồi trước khi trau chuốt.
4. **Kiểm thử + tài liệu** là bắt buộc đối với mọi thay đổi không tầm thường.

## Thiết lập môi trường phát triển {#development-setup}

Yêu cầu tiên quyết:

- **Bộ công cụ Rust**: được cố định bởi `rust-toolchain.toml` (Rust edition 2024; `rustup` tự động cài đặt kênh nightly đã cố định khi bạn chạy `cargo`).
- **LLVM 23.1.8**: được biên dịch cục bộ tại `llvm/install/` thông qua `./llvm/build.sh` (`verum_llvm_sys` và `verum_codegen` liên kết tới bản này).
- Bản dựng mặc định biên dịch Z3 5.5.0 từ `vendor/z3`. Backend cvc5 tùy chọn sử dụng cvc5 1.5.0.
- **Hệ điều hành máy chủ**: macOS hoặc Linux bản địa; Windows được hỗ trợ qua MSVC hoặc WSL2.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# Tùy chọn: nếu làm việc với backend cvc5, hãy khởi tạo thêm submodule của nó:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # biên dịch LLVM 23.1.8 cục bộ tại llvm/install/
cargo build --release -p verum_cli
./target/release/verum --version
```

Để đặt mã nguồn LLVM, tệp build và bản cài đặt bên ngoài kho lưu trữ, hãy thiết lập `VERUM_LLVM_BUILD_ROOT` trỏ tới một thư mục tuyệt đối trước khi chạy build. Hãy dùng một thư mục mới khi thay đổi phiên bản SDK.

### Làm việc với trình biên dịch {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

Các crate cốt lõi bao gồm `verum_common`, `verum_lexer`, `verum_fast_parser`,
`verum_parser`, `verum_ast`, `verum_types`, `verum_cbgr`, `verum_smt`,
`verum_kernel`, `verum_vbc`, `verum_codegen`, `verum_verification`,
`verum_modules`, `verum_compiler`, `verum_cli`, `verum_lsp`, `verum_dap`
và `verum_workbench`.

Xem [Kiến trúc → Bản đồ crate](/vi/docs/architecture/crate-map) để biết bản đồ
toàn bộ workspace và phạm vi phụ trách của từng crate.

### Làm việc với thư viện chuẩn và bộ kiểm thử tuân thủ {#working-on-the-stdlib-and-conformance-suite}

Mã nguồn thư viện chuẩn nằm trong `core/`, còn các bộ kiểm thử tuân thủ của
nó nằm trong `core-tests/` và `vcs/specs/`:

```bash
# Kiểm tra các khế ước thư viện chuẩn core/ từ bộ kiểm thử trình biên dịch
cargo test -p verum_compiler --test core_stdlib_validation_test

# Chạy Bộ kiểm thử tuân thủ Verum (VCS)
cd vcs
make test-l0 test-l1
```

### Làm việc với trang tài liệu {#working-on-the-docs-site}

Tài liệu công khai nằm trong kho lưu trữ `website` riêng biệt, được xây dựng
với **Omnitron Lumen** và **Prism** bằng Node 24 và `pnpm`:

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # Máy chủ phát triển Lumen với live reload
pnpm check           # Các cổng kiểm tra kho ngữ liệu, bản dịch và tuân thủ của Lumen
pnpm build           # Bản dựng production đầy đủ đã kiểm chứng
```

Xem `README.md` của kho lưu trữ `website` để biết cách thiết lập registry và các
cổng kiểm chứng phát hành.

## Tiêu chuẩn mã nguồn {#code-standards}

### Rust (mã nguồn trình biên dịch) {#rust-compiler-code}

- **Định dạng**: chạy `cargo fmt --all` trước khi commit.
- **Cảnh báo và lint**: `RUSTFLAGS="-D warnings" cargo build --workspace --locked`
  và `cargo clippy --workspace --all-targets` phải sạch hoàn toàn.
- **Kiểm thử**: đặt test trong `tests/` (không dùng khối `#[cfg(test)]` nội tuyến).
  Mọi `pub fn` mới cần có chú thích rustdoc.
- **Kiểu ngữ nghĩa**: sử dụng `verum_common::{List, Text, Map, Set, Maybe, Shared}`
  tại các ranh giới giao tiếp với Verum thay vì các collection chuẩn thô của Rust.
- **Duyệt có giới hạn**: không dùng các thư viện mở rộng ngăn xếp hoặc tăng
  kích thước ngăn xếp luồng để lách đệ quy sâu; hãy dùng hàng đợi công việc
  có giới hạn tường minh và các phép toán có giới hạn về mặt cấu trúc.
- **Hàm nội tại VBC**: hiện thực hóa các phép toán nguyên thủy của ngôn ngữ và
  thư viện chuẩn dưới dạng hàm nội tại VBC (VBC intrinsics) được hạ bậc trực tiếp
  trong trình thông dịch và backend gốc — tuyệt đối không thông qua lớp đệm C/C++ tự viết.
- **Chính sách panic**: các crate thư viện **không được** panic trước đầu vào
  của người dùng (hãy lan truyền `Result`). Các crate thực thi (`verum_cli`) có
  thể báo cáo các lỗi hệ thống không thể khôi phục bằng thông báo rõ ràng.
- **Unsafe**: mọi khối `unsafe` phải có chú thích `// SAFETY:` giải thích rõ
  bất biến được bảo đảm.

### Verum (thư viện chuẩn + kiểm thử) {#verum-stdlib-tests}

- **Văn phạm**: tuân thủ nghiêm ngặt `grammar/verum.ebnf` (`type Name is ...`,
  `implement`, `mount`, `Heap`, `List`, `Text`, `f"..."`, `@macro(...)`,
  không có cú pháp macro dùng `!` kiểu Rust).
- **`verum fmt`** trước khi commit.
- **`verum lint --deny-warnings`** phải vượt qua.
- **Kiểu tinh chỉnh** ở mọi nơi bất biến đóng vai trò chịu tải.
- **Chú thích kiểm chứng**: hồ sơ dự án mặc định là `runtime` (`application`
  và `systems`) hoặc `formal` / `certified` (`research`), và
  `[verify].default_strategy` mặc định là `"formal"`; hãy chú thích tường minh
  các hàm thư viện chuẩn trọng yếu về an toàn bằng `@verify(formal)` (hoặc
  cao hơn).

### Thông điệp commit {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Các loại: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. Ví dụ:

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Quy trình pull request {#pull-request-flow}

1. Fork kho lưu trữ.
2. Tạo nhánh: `feat/short-description` hoặc `fix/short-description`.
3. Đẩy mã nguồn sớm, đánh dấu là draft.
4. Xử lý phản hồi đánh giá bằng các commit bổ sung; để người đánh giá
   theo dõi được tiến trình.
5. Giữ thông điệp commit rõ ràng và tự đầy đủ cho lịch sử dài hạn của
   kho lưu trữ.

**Không** force-push lên các nhánh PR trong quá trình đánh giá — việc đó
làm mất ngữ cảnh thảo luận.

### Danh sách kiểm tra trước khi đánh giá {#review-checklist}

Trước khi yêu cầu đánh giá:

- [ ] `cargo fmt --all -- --check` sạch.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` sạch.
- [ ] `cargo clippy --workspace --all-targets` sạch.
- [ ] `cargo test --workspace --lib --bins` đạt.
- [ ] `cd vcs && make test-l0 test-l1` đạt đối với các thay đổi về ngôn ngữ hoặc thư viện chuẩn.
- [ ] Thông điệp commit tuân theo đúng định dạng.
- [ ] Hành vi mới có kèm kiểm thử.
- [ ] Các thay đổi API công khai đã được ghi tài liệu (rustdoc và tài liệu trang web).

## Giấy phép {#licensing}

Verum là phần mềm mã nguồn mở (xem tệp `LICENSE` trong kho lưu trữ và
`Cargo.toml` của workspace để biết các điều khoản cấp phép MIT / Apache-2.0).
Khi gửi một PR, bạn xác nhận tuân thủ Developer Certificate of Origin và
đồng ý cấp phép đóng góp của mình theo giấy phép của dự án.

## Kênh trao đổi {#communication}

- **GitHub**: issue, pull request và Discussions cho các câu hỏi mở.
- **Zulip**: `verum-lang.zulipchat.com` cho trao đổi kỹ thuật hằng ngày và giờ giải đáp.
- **Bảo mật**: báo cáo lỗ hổng một cách riêng tư tới `security@verum-lang.org` thay vì mở issue công khai.

## Tương thích ngược {#backwards-compatibility}

### Trước phiên bản 1.0 {#before-1-0}

Verum đang ở giai đoạn trước 1.0. **Các thay đổi phá vỡ tương thích vẫn có thể xảy ra.**
Chúng tôi cố gắng giảm thiểu chúng và thông báo trong ghi chú phát hành;
chưa thể dựa vào semver trong giai đoạn trước 1.0.

### Sau phiên bản 1.0 {#after-1-0}

Semver ổn định. `1.x` sẽ không phá vỡ các khế ước API của `1.x-1` nếu không
có lộ trình ngừng hỗ trợ (deprecation) kéo dài ít nhất một bản phát hành phụ
(minor release).

## Quy trình ra quyết định của nhóm nòng cốt {#core-team-decision-process}

- **Đồng thuận mặc nhiên (lazy consensus)** cho các thay đổi không gây tranh cãi.
  Giữ PR mở trong 48 giờ; không có phản đối → hợp nhất.
- **Biểu quyết theo đa số** giữa các người bảo trì nòng cốt đối với các thay đổi
  ABI của ngôn ngữ / thư viện chuẩn.
- **Phê duyệt RFC** là bắt buộc đối với mọi thay đổi làm biến đổi văn phạm,
  hệ thống kiểu, mô hình kiểm chứng hoặc tập opcode VBC.

## Kỳ vọng chung {#expectations}

- **Phản hồi đánh giá**: trong vòng một tuần nếu thay đổi đang được đánh giá tích cực.
- **Theo sát issue bạn đã mở**: đóng issue kịp thời khi đã được giải quyết;
  cập nhật trạng thái nếu bạn đã chuyển sang việc khác.
- **Chào đón người mới**: mọi kỹ sư Verum đều từng là người đóng góp lần đầu.

## Ghi nhận đóng góp {#recognition}

Các đóng góp được ghi nhận trong lịch sử commit và ghi chú phát hành.
Những đóng góp nổi bật — đặc biệt là nỗ lực bền bỉ với các mô-đun thư viện chuẩn
hoặc hạ tầng kiểm chứng — sẽ được vinh danh trong các bài blog phát hành.

## Tài liệu liên quan {#related}

- **[Quy tắc ứng xử](/vi/docs/community/code-of-conduct)** — các chuẩn mực
  mà chúng ta cùng giữ gìn với nhau.
- **[Kiến trúc → Bản đồ crate](/vi/docs/architecture/crate-map)** —
  phạm vi đảm nhiệm của từng crate.
