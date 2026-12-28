---
sidebar_position: 1
title: Cài đặt
description: "Kiểm tra tính khả dụng của bản phát hành ổn định, cài đặt bản dựng dev cho Linux, macOS hoặc Windows, hoặc biên dịch Verum từ mã nguồn."
locale: "vi"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/vi/docs/getting-started/installation"
---

# Cài đặt {#installation}

Verum được phân phối dưới dạng **một tệp nhị phân duy nhất** — `verum` — bao gồm trình biên dịch, trình thông dịch mã byte, backend LLVM AOT, máy chủ LSP, Studio, trình định dạng mã và trình chạy kiểm thử.

## Bản tải xuống ổn định {#stable-downloads}

Trang này hiện chưa có bản tải xuống ổn định nào được xác minh. Hãy thử [bản dựng dev](#quick-install-30-seconds) hoặc [biên dịch từ mã nguồn](#build-from-source).

## Tải bản dựng phát triển {#quick-install-30-seconds}

Mở [bản phát hành dev](https://github.com/verum-lang/verum/releases/tag/dev). Dùng [bảng nền tảng](#supported-platforms) để tìm tệp lưu trữ phù hợp với máy tính sẽ chạy Verum. Tải tệp lưu trữ và tệp `.sha256` tương ứng của nó vào một thư mục trống. Giữ nguyên tên cả hai tệp.

Chuyển sang các bước xác minh cho [Linux](#linux-x8664), [macOS](#macos-apple-silicon) hoặc [Windows](#windows-x64). Các bước tương tự cũng áp dụng cho [bản tải xuống ổn định](#stable-downloads).

Bản dựng `dev` được lên lịch hằng ngày lúc 06:00 UTC và cũng có thể được kích hoạt thủ công. Một nền tảng có thể bị thiếu nếu quá trình dựng của nó thất bại. Các tệp thay đổi dưới cùng một thẻ (tag), vì vậy hãy dùng một [phiên bản cố định](#versioned-releases-once-tagged) nếu bạn cần tái lập việc cài đặt.

:::tip{title="Xác minh bản cài đặt trong 30 giây"}
Sau khi `verum` được giải nén hoặc biên dịch xong, hãy chạy ba lệnh sau để xác nhận chuỗi công cụ, bộ giải SMT đi kèm và trình thông dịch đã sẵn sàng:

```bash
verum --version              # xác nhận phiên bản tệp nhị phân đang hoạt động
verum doctor                 # kiểm tra chuỗi công cụ, tệp lưu trữ stdlib và tình trạng môi trường
verum run --interp hello.vr  # chạy một kịch bản tối giản (xem Hello World)
```

Dùng `verum doctor --strict` trong CI để báo lỗi khi có cảnh báo, hoặc `verum doctor --json` cho đầu ra đọc bằng máy.
:::

## Các nền tảng được hỗ trợ {#supported-platforms}

Trên Linux, chạy `uname -m`. Chọn `x86_64` cho x64 và `aarch64` cho ARM64. Trên macOS, kiểm tra chip hoặc bộ xử lý trong **About This Mac**. Trên Windows, kiểm tra **System type** trong **Settings → System → About**. Windows ARM64 đang ở trạng thái thử nghiệm.

| Nền tảng | Target triple | Bản dựng dev |
|----------|---------------|--------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Hằng ngày |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Hằng ngày |
| macOS Apple Silicon | `aarch64-apple-darwin` | Hằng ngày |
| macOS Intel | `x86_64-apple-darwin` | Hằng ngày |
| Windows x64 | `x86_64-pc-windows-msvc` | Hằng ngày |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Thử nghiệm |
| Linux musl / khác | — | Biên dịch từ mã nguồn |

Mọi cấu hình nằm ngoài ma trận này đều yêu cầu [biên dịch từ mã nguồn](#build-from-source).

### Bản thân tệp nhị phân `verum` liên kết với những gì {#what-the-verum-binary-itself-links-against}

**CLI `verum` trên máy chủ và trình thông dịch của nó có thể sử dụng libc và các thư viện hệ thống nền tảng**. Yêu cầu triển khai là công cụ tải về phải chạy được trên một bản cài đặt sạch của hệ điều hành đích được hỗ trợ theo tài liệu, mà không cần cài riêng thư viện bên thứ ba. Hợp đồng không phụ thuộc libc (zero-libc) nghiêm ngặt áp dụng cho [các chương trình AOT được biên dịch bởi `verum build`](#what-programs-compiled-by-verum-build-link-against).

Quy trình dựng có thể tái sử dụng [binary build workflow](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml) sử dụng các đích máy chủ Rust GNU/Linux và MSVC/Windows thông thường. Nó không thiết lập một phiên bản glibc tối thiểu phổ quát hay chứng minh khả năng chạy trên mọi hệ thống sạch. Các phần phụ thuộc phải được kiểm tra trên chính tệp tạo phẩm cụ thể:

| Nền tảng | Kiểm tra tương thích CLI |
|----------|--------------------------|
| Linux | Đối chiếu trình thông dịch ELF, các thư viện `NEEDED` và phiên bản ký hiệu (`readelf -l`, `readelf -d`, `readelf --version-info`) với mức nền của bản phân phối được hỗ trợ. |
| macOS | Kiểm tra các mục nhập `otool -L` và deployment target. Có thể dùng thư viện hệ thống; không được yêu cầu các đường dẫn Homebrew bên ngoài trên bản cài đặt sạch. |
| Windows | Kiểm tra các mục nhập PE (`dumpbin /imports`) đối chiếu với mức nền Windows được hỗ trợ. Cho phép CLI dùng CRT, nhưng phải xác minh tính khả dụng của từng thành phần thời gian chạy được nhập. |

Các phát hiện về phụ thuộc theo từng bản phát hành nằm trong [báo cáo kiểm tra tạo phẩm](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json), nơi xác định rõ các bản tải xuống đã được kiểm tra. Các tệp dựng luân phiên (rolling assets) có thể thay đổi; hãy kiểm tra chính xác tệp nhị phân bạn dự định phân phối. Một tệp thực thi đóng gói sẵn tự thân không chứng minh được tính tương thích với một hệ điều hành sạch.

Các đường dẫn nhập Homebrew tuyệt đối không đạt yêu cầu macOS sạch. Trên Linux, hãy đối chiếu phiên bản ký hiệu glibc yêu cầu và các thư viện dùng chung khác với bản phân phối đích. Trên Windows, xác minh tính khả dụng của CRT trên mức nền được hỗ trợ; việc đòi hỏi cài đặt riêng bộ redistributable là không đạt yêu cầu triển khai.

Việc biên dịch từ mã nguồn cần các công cụ máy chủ liệt kê [bên dưới](#build-from-source); những công cụ dựng đó không phải yêu cầu thời gian chạy đối với người dùng cuối. [Trang kiến trúc](/vi/docs/architecture/no-libc-architecture) tách biệt kiểm tra tương thích CLI khỏi kiểm tra không phụ thuộc libc nghiêm ngặt cho mã AOT sinh ra.

Backend SMT được đóng gói sẵn trong tệp nhị phân và được điều tuyến theo hồ sơ năng lực ([điều tuyến SMT](/vi/docs/verification/smt-routing)); không cần cài riêng bộ giải nào cho quy trình mặc định. Hãy cài đặt các bộ chứng minh ngoài đã chọn khi chạy `verum audit --external-prover-replay`. Lựa chọn mặc định của lệnh này là Lean 4, Coq / Rocq và Isabelle/HOL. [Kiểm chứng bằng bộ chứng minh ngoài](/vi/docs/architecture/external-prover-verification)

### Các chương trình được biên dịch bởi `verum build` liên kết với những gì {#what-programs-compiled-by-verum-build-link-against}

Các chương trình AOT được sinh ra phải tuân thủ những ranh giới thời gian chạy nghiêm ngặt sau:

| Đích | Ranh giới thời gian chạy bắt buộc | Điểm vào |
|------|-----------------------------------|----------|
| Linux | Lời gọi hệ thống (syscall) trực tiếp vào nhân, không libc | `_start` |
| macOS | `libSystem.B.dylib`; các framework GPU được dùng tường minh sẽ thêm phụ thuộc | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, không MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Lời gọi hệ thống trực tiếp vào nhân, không libc | `_start` |
| Nhúng / bare-metal | Không có thời gian chạy HĐH | Do bo mạch định nghĩa (`ENTRY` trong tập lệnh liên kết hoặc `[linker].entry_point`) |
| WASM-WASI | Các mục nhập từ máy chủ WASI | `_start` |

`NoLibcConfig` mô tả cấu hình trình liên kết gốc, nhưng một số bước liên kết qua driver trình biên dịch vẫn có thể dùng thư viện mặc định, và các đường dẫn terminal vẫn còn phần việc chuyển đổi đặc thù theo từng đích. Lệnh in số thông thường dùng trình định dạng tự sở hữu và bộ ghi chung có nhận biết đích; các kiểm tra cục bộ trên mã sinh ra không chứng nhận cho mọi đường dẫn thời gian chạy hay mọi tệp nhị phân đã phát hành. Do đó, việc chọn AOT hay `--static-link` không chứng minh tuân thủ không phụ thuộc libc (zero-libc). Hãy kiểm toán đầu ra thực tế bằng [quy trình kiểm chứng](/vi/docs/architecture/no-libc-architecture#5-verification-procedure). Tuyên bố về ELF tĩnh đòi hỏi kiểm tra trực tiếp ELF được tạo ra, không suy diễn từ target triple hay từ một lần biên dịch thành công.

## Xác minh và giải nén tệp lưu trữ {#dev-builds-rolling-release}

Mở terminal trong thư mục chứa hai tệp vừa tải. Chạy khối lệnh tương ứng với hệ điều hành của bạn. Khối lệnh này kiểm tra mã SHA-256 và tên tệp của lưu trữ, giải nén vào một thư mục `verum-bin` mới và chạy trực tiếp bản sao đó. Điều này tránh việc vô tình thử nghiệm một bản sao cũ nằm sẵn trên `PATH`.

Nếu tổng kiểm (checksum) không khớp, hãy dừng lại. Tải lại cả hai tệp từ cùng bản phát hành đó. Tổng kiểm khớp chỉ kiểm tra tính toàn vẹn của tệp; nó không xác lập được ai là người đã phát hành các tệp đó.

### Linux (x86-64, ARM64) {#linux-x8664}

```bash
(
  set -e
  set -- verum-*-*-unknown-linux-gnu.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(sha256sum "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### macOS (Apple Silicon, Intel) {#macos-apple-silicon}

```bash
(
  set -e
  set -- verum-*-*-apple-darwin.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(shasum -a 256 "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### Windows (PowerShell, x64, ARM64) {#windows-x64}

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $files = @(Get-ChildItem -File -Filter 'verum-*-*-pc-windows-msvc.zip')
    if ($files.Count -ne 1) { throw 'Expected one archive' }
    $name = $files[0].Name
    $hash = (Get-FileHash -LiteralPath $name -Algorithm SHA256).Hash.ToLowerInvariant()
    $entry = (Get-Content -LiteralPath "$name.sha256" -Raw).TrimEnd()
    if ($entry -cnotin @("$hash  $name", "$hash *$name")) {
        throw 'SHA-256 mismatch'
    }
    New-Item -ItemType Directory -Path verum-bin | Out-Null
    Expand-Archive -LiteralPath $name -DestinationPath verum-bin
    & .\verum-bin\verum.exe --version
}
```

### Kích hoạt và cập nhật Verum {#staying-current}

Đối với bản lưu trữ ổn định, `--version` sẽ in ra thẻ phiên bản không có chữ `v` ở đầu, ví dụ `verum X.Y.Z`. Để dùng `verum` từ mọi thư mục, hãy thêm đường dẫn tuyệt đối của `verum-bin` vào `PATH` và mở một cửa sổ terminal mới.

Kiểm tra bằng `command -v verum` trên Linux hoặc macOS, hoặc `Get-Command verum -All` trong PowerShell. Nếu một bản sao khác đứng trước, hãy chỉnh lại thứ tự các thư mục trong `PATH` và chạy lại `verum --version`.

Để cập nhật, lặp lại các bước kiểm tra trong một thư mục mới và chuyển đổi `PATH` sau khi tệp thực thi mới hoạt động.

## Biên dịch từ mã nguồn {#build-from-source}

Cách này tự biên dịch bộ công cụ trên máy bạn. Hãy dùng nó cho các nền tảng nằm ngoài [ma trận bản dựng sẵn](#supported-platforms), để có một tham chiếu cố định ổn định, hoặc để chỉnh sửa trực tiếp trình biên dịch. Trình biên dịch Verum được viết bằng ngôn ngữ máy chủ và sử dụng các tính năng chưa ổn định đòi hỏi chuỗi công cụ **nightly**. Sau khi cài đặt các điều kiện tiên quyết trên máy chủ bên dưới, `cargo build` sẽ tự động quản lý việc biên dịch trình biên dịch và chuẩn bị LLVM. Cơ chế tự động hóa quá trình dựng này không ngụ ý rằng tệp thực thi kết quả không có phụ thuộc thư viện dùng chung.

### 1. Cài đặt các điều kiện tiên quyết {#1-install-prerequisites}

Quá trình biên dịch Verum chỉ cần một chuỗi công cụ Rust và các công cụ dựng C/C++ cơ bản — `cargo build` sẽ tự động kéo về mọi thứ còn lại (bao gồm cả việc biên dịch LLVM từ mã nguồn) trong lần đầu tiên.

| Công cụ | Phiên bản | Ghi chú |
|---------|-----------|---------|
| **Rust nightly** | Đúng kênh được ghim trong [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` đọc tệp toolchain và tự động tải đúng bản nightly khi bạn biên dịch lần đầu. |
| **Trình biên dịch C++** | clang 12+, gcc 9+ hoặc MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | khuyên dùng (Make cũng hoạt động) | Biên dịch nhanh hơn đáng kể. |
| **Git** | 2.30+ | Dùng để tải các submodule và các phụ thuộc gốc được sao chép tự động. |
| **Ổ đĩa** | ~50 GB trống | Phần lớn là trạng thái dựng tạm thời; cây mã nguồn sau cùng chỉ khoảng ~3 GB. |
| **RAM** | Khuyên dùng 16 GB | Bước liên kết ở mức đỉnh cần ~12–14 GB. |

#### Cài đặt theo từng nền tảng {#per-platform-install}

**Ubuntu / Debian (22.04+):**

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake ninja-build git pkg-config \
    libzstd-dev libxml2-dev libssl-dev curl
```

**Fedora / RHEL 9+:**

```bash
sudo dnf install -y \
    @development-tools cmake ninja-build git pkgconf-pkg-config \
    libzstd-devel libxml2-devel openssl-devel curl
```

**Arch Linux:**

```bash
sudo pacman -S --needed base-devel cmake ninja git pkgconf zstd libxml2 openssl curl
```

**macOS (Homebrew):**

```bash
xcode-select --install        # Bộ công cụ C/C++ của Apple
brew install cmake ninja git zstd
```

Apple Command Line Tools cung cấp `clang`, `make`, `ar`, v.v.; Homebrew cung cấp phần còn lại. macOS đã cài sẵn `git` và `curl`.

**Windows:**

Các kịch bản dựng gốc trong kho mã nguồn không hỗ trợ biên dịch MSVC thuần. Hãy dùng **WSL2** với một trong các hướng dẫn Linux ở trên (khuyên dùng) hoặc **MSYS2 / Git-Bash** cùng các gói sau:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Nếu bạn muốn bỏ qua hoàn toàn việc biên dịch LLVM trong cây mã nguồn trên Windows, hãy trỏ quá trình dựng tới một cây LLVM đã biên dịch sẵn thông qua biến môi trường `VERUM_LLVM_DIR` (xem [xử lý sự cố](#troubleshooting)).

#### Cài đặt rustup + nightly {#install-rustup-nightly}

Nếu bạn chưa có `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Sau khi `rustup` được cài đặt, `cargo` sẽ đọc `rust-toolchain.toml` ở thư mục gốc của kho lưu trữ và tự động tải đúng kênh nightly khi bạn biên dịch lần đầu — không cần bước `rustup default nightly` thủ công. Tệp toolchain cũng ghim sẵn đúng các thành phần (`rustfmt`, `clippy`, `rust-src`, `rust-analyzer`) để tích hợp trình soạn thảo hoạt động mà không cần cấu hình thêm.

### 2. Sao chép kho lưu trữ cùng các submodule {#2-clone-with-submodules}

Kho lưu trữ chứa mã nguồn các bộ giải SMT đi kèm và một vài thành phần gốc khác dưới dạng Git submodule. Hãy sao chép bằng cờ `--recursive` để tải đầy đủ chúng:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Nếu bạn đã sao chép mà quên `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Biên dịch & cài đặt trình biên dịch Verum {#3-build-install-the-verum-compiler}

Chọn một trong hai cách — cả hai đều tạo ra cùng một tệp nhị phân, chỉ khác ở chỗ `cargo` có tự đặt tệp đó vào `$PATH` giúp bạn hay không.

**Cách A — `cargo install` (khuyên dùng):** đặt tệp nhị phân vào `~/.cargo/bin` (thư mục mà `rustup` đã thêm sẵn vào `$PATH` của bạn).

```bash
cargo install --path crates/verum_cli --force
```

`--force` ghi đè bản cài đặt trước đó bằng tệp nhị phân vừa biên dịch xong; bỏ cờ này nếu đây là lần chạy đầu tiên của bạn.

**Cách B — `cargo build` + cài đặt thủ công:** giữ tệp nhị phân trong `target/release/` để bạn tự sao chép đến nơi mong muốn.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Hoặc, biến thể không cần sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # hoặc ~/.zshrc
```

Cả hai cách đều thực hiện cùng một quy trình từ đầu đến cuối ở lần chạy đầu tiên:

- các bộ giải SMT đi kèm được biên dịch và liên kết tĩnh;
- phụ thuộc LLVM gốc được biên dịch và cài đặt tự động ngay trong cây mã nguồn (~30–60 phút trên máy 4 lõi, hoàn toàn im lặng ngoại trừ các dòng `warning:` của cargo);
- mọi crate trong workspace đều được biên dịch với đầy đủ bộ tính năng mặc định (`default = ["runtime", "embedded-aot", "embedded-studio"]`, trong đó `runtime` bật `parallel-compilation`, `incremental`, `profiling`, `verification`, `distributed-cache`, `redis-cache`, và `ipfs`).

Mọi năng lực hiển thị tới người dùng — bao gồm bộ máy SMT đi kèm (`verum_smt`), sinh mã AOT LLVM nhúng (`embedded-aot`), và Verum Studio nhúng (`embedded-studio`) — đều được BẬT theo mặc định. Việc lược bỏ `embedded-aot` hoặc `embedded-studio` sẽ dựng một CLI không có sẵn biên dịch AOT hay Studio tích hợp, đòi hỏi phải có các tệp nhị phân đồng hành `verum-aot` / `verum-studio` nếu bạn vẫn cần các tính năng đó.

Hãy dự trù **10–25 phút** cho bản thân workspace Rust, cộng thêm thời gian biên dịch LLVM một lần duy nhất. Các lần biên dịch sau sẽ tái sử dụng những phụ thuộc không đổi. Thay đổi đối với trình biên dịch hoặc thư viện chuẩn có thể làm biên dịch lại kho lưu trữ thư viện chuẩn nhúng sẵn, vì vậy một lần dựng tăng tiến (incremental build) vẫn có thể mất khá nhiều thời gian.

### 4. Xác minh {#4-verify}

```bash
verum --version
verum info --all
```

Kiểm tra xem `verum info --all` có in ra phiên bản LLVM 23.1.8 đã liên kết và
tóm tắt các thành phần.

### Tùy biến các tính năng Cargo khi biên dịch {#custom-cargo-feature-builds}

`verum_cli` định nghĩa `default = ["runtime", "embedded-aot", "embedded-studio"]`, trong đó `runtime` bật `parallel-compilation`, `incremental`, `profiling`, `verification`, `distributed-cache`, `redis-cache`, và `ipfs`. Bộ máy kiểm chứng hình thức (`verum_smt`) là một phần phụ thuộc bắt buộc của `verum_cli`, trong khi sinh mã AOT LLVM (`verum_codegen`, `verum_llvm`, `verum_llvm_sys`, `verum_compiler/aot`) là tùy chọn phía sau `embedded-aot` và Verum Studio (`verum_workbench`) là tùy chọn phía sau `embedded-studio`. Việc lược bỏ `embedded-aot` hoặc `embedded-studio` sẽ dựng một CLI không có sẵn biên dịch AOT hay Studio tích hợp (đòi hỏi phải có các tệp nhị phân đồng hành `verum-aot` / `verum-studio` nếu bạn sử dụng các quy trình đó).

Để lược bỏ các tính năng bộ nhớ đệm phân tán, Redis và IPFS tùy chọn trong khi vẫn giữ nguyên sinh mã AOT và Studio tích hợp sẵn, hãy truyền `--no-default-features` và bật chính xác các tính năng bạn muốn:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Hãy bỏ `embedded-aot` nếu bạn chủ đích muốn một CLI máy chủ chỉ chạy trình thông dịch không có LLVM, hoặc giữ lại `embedded-aot` và trỏ `VERUM_LLVM_DIR` tới một bản cài đặt LLVM 23.1.8 đã biên dịch sẵn để bỏ qua bước biên dịch LLVM trong cây mã nguồn.

## Chọn một bản phát hành {#versioned-releases-once-tagged}

Mở [trang phát hành Verum](https://github.com/verum-lang/verum/releases) và chọn một phiên bản cố định như `vX.Y.Z`. Các thẻ có hậu tố như `-rc.1` xác định các bản phát hành thử nghiệm trước (prerelease). Bản dựng `dev` thay đổi theo thời gian. Để cài đặt có thể tái lập, hãy ghi lại chính xác thẻ phiên bản, target triple và tổng kiểm của tệp lưu trữ.

Khi bản phát hành bao gồm `downloads.json`, hãy kiểm tra xem `channel` có phải là `stable` và `tag` có khớp với phiên bản đã chọn hay không. Trong `downloads`, chọn mục tương ứng với hệ điều hành và CPU của bạn. Một mục có `experimental: true` vẫn chỉ có hỗ trợ thử nghiệm, ngay cả trong bản phát hành ổn định.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Tải xuống tệp có tên trùng với `filename`. Đối chiếu mã SHA-256 của tệp với `sha256` hoặc `SHA256SUMS` trước khi giải nén. `stdlib_sha256` định danh thư viện chuẩn được nhúng bên trong tệp thực thi. Báo cáo gói `<filename>.stdlib.json` ghi nhận các bước kiểm tra tệp lưu trữ, quá trình thực thi tập lệnh và thông báo chẩn đoán cho tập lệnh không hợp lệ.

## Xác minh bản cài đặt {#verify-the-install}

Đối chiếu phiên bản hiện có trên `PATH` với phiên bản bạn đã kiểm tra sau khi giải nén. `verum info --all` liệt kê các thành phần của trình biên dịch, các tính năng và phiên bản LLVM được liên kết. Dùng `--features` hoặc `--llvm` cùng `verum info` để xem báo cáo ngắn gọn hơn.

```bash
verum --version
verum info --all
```

### Kiểm tra tình trạng cài đặt {#check-installation-health}

Chạy `verum doctor` trong thư mục dự án. Lệnh này kiểm tra bản cài đặt, các bộ nhớ đệm, kho nội dung và cú pháp phân quyền. Nó chỉ đọc `verum.lock` trong thư mục hiện tại. Nếu không có tệp đó, `project_lockfile` báo đạt (pass) kèm ghi chú rằng bước kiểm tra này đã được bỏ qua.

```bash
verum doctor
verum doctor --json --strict
```

Đối với CI, phân tích từng đối tượng JSON trên mỗi dòng. Mỗi mục kiểm tra có `id`, `status` và `summary`, đồng thời có thể kèm `hint`. Một cảnh báo chẳng hạn như tệp khóa không đọc được thông thường giữ nguyên mã thoát ở mức `0`. Với `--strict`, mã thoát trở thành `1`. Một kiểm tra thất bại trả về `2` ở cả hai chế độ.

[Kiểm tra tình trạng và chẩn đoán CLI](/vi/docs/tooling/cli#health-diagnostics-verum-doctor)

### Chẩn đoán ngăn xếp kiểm chứng {#diagnose-the-verification-stack}

Chạy `verum smt-info` để kiểm tra các bộ máy, năng lực và chiến lược hiện có. `verum smt-info --json` trả về một đối tượng JSON duy nhất. Hãy kiểm tra `engines` và `capabilities` trước khi điều tra một tính năng bị thiếu. Báo cáo này không kiểm tra các chứng minh của một dự án cụ thể hay hiển thị thiết lập thời gian chờ của dự án đó.

```bash
verum smt-info
verum smt-info --json
```

## Tự động hoàn thành lệnh trên shell {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — cài đặt một lần vào bất kỳ thư mục nào trong $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` chấp nhận bất kỳ shell nào trong số `bash`, `zsh`, `fish`, `powershell` và `elvish`. Chạy `verum completions --help` để kiểm tra các lựa chọn được hỗ trợ bởi tệp nhị phân bạn đã cài đặt.

## Biên dịch chéo các chương trình Verum {#cross-compiling-verum-programs}

Trong dự án, `--target`, `--target-cpu` và `--target-features` ghi đè riêng các trường tương ứng trong `[llvm]`. Mục `[cross_compile]` không chọn đích, sysroot hay trình liên kết.

Dùng `--emit-obj` để xem tệp đối tượng có thể tái định vị trước khi liên kết. Ví dụ WASI dừng sau khi tạo tệp đối tượng. Để tạo mô-đun thực thi, hãy liên kết riêng với mã khởi động thích hợp.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

ELF tĩnh chạy không cần hệ điều hành yêu cầu tập lệnh liên kết và tệp đối tượng khởi động riêng cho bo mạch. Xem [Biên dịch chéo](/vi/docs/tooling/build-system#cross-compilation).

## Tệp kê khai dự án (`verum.toml`) {#project-manifest-verum-toml}

Các dự án sử dụng tệp kê khai `verum.toml` (tên viết hoa `Verum.toml` cũng được chấp nhận trên các hệ thống tệp phân biệt chữ hoa thường). Mục cấp cao nhất là `[cog]`, không phải `[verum]`:

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# example: http = "1.0"

[verify]
default_strategy = "static"      # runtime | static | fast | formal | proof | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
# target_triple = "riscv32-unknown-elf"
# target_cpu = "generic-rv32"
# target_features = "+m,+c"

[profile.release]
# opt_level = 3
# verification = "runtime"
```

Các mục hoạt động khác bao gồm `[dev_dependencies]`, `[build_dependencies]`, `[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`, `[linker]` (bao gồm `[linker].lto = "thin" | "full"`), `[types]`, `[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`, và `[debug]`. Bạn chỉ cần khai báo những trường muốn ghi đè; các giá trị mặc định đã được tích hợp sẵn.

Trình phân tích cú pháp tệp kê khai cũng chấp nhận `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`, và các khóa hướng tới tương lai trong `[build]` (`target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`), những khóa hiện không có tác dụng trong pha sinh mã — hãy sử dụng `[profile.*]`, `[llvm].target_triple` (hoặc cờ CLI `--target`), và `[linker].lto` cho các thiết lập tối ưu hóa, đích và LTO đang hoạt động. Trong `[build]`, `strict_codegen` và `windows_subsystem` đã được kết nối trực tiếp vào đường ống dựng.

Không hỗ trợ ghim một phiên bản chuỗi công cụ `verum` cụ thể bên trong `verum.toml` — thay vào đó hãy ghim tệp nhị phân ở tầng cài đặt.

## Tích hợp IDE {#ide-integration}

### VS Code {#vs-code}

Cài đặt [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) từ Marketplace hoặc chạy lệnh sau trong terminal. Tiện ích mở rộng yêu cầu VS Code 1.150 trở lên.

```bash
code --install-extension MaximSereda.verum-vscode
```

Tiện ích mở rộng tự động phát hiện `verum` trên `$PATH` và khởi chạy `verum lsp` cho mọi tệp `.vr`. Xem **[Tiện ích mở rộng VS Code](/vi/docs/tooling/vscode-extension)** để biết danh sách tính năng đầy đủ, các lệnh, cấu hình và cách xử lý sự cố.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum = {
  default_config = {
    cmd = { 'verum', 'lsp' },
    filetypes = { 'verum' },
    root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
    settings = {
      verum = {
        verify = { strategy = 'static' },
        inlayHints = { refinements = true, contexts = true },
      },
    },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
(lsp-register-client
 (make-lsp-client :new-connection (lsp-stdio-connection '("verum" "lsp"))
                  :major-modes '(verum-mode)
                  :server-id 'verum))
```

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

## Gỡ cài đặt {#uninstall}

Đối với cài đặt từ tệp lưu trữ, hãy xóa đường dẫn tới `verum-bin` khỏi `PATH`. Kiểm tra chắc chắn thư mục đó chỉ chứa các tệp đã giải nén trước khi xóa thư mục. Đối với cài đặt qua Cargo, hãy dùng `cargo uninstall verum_cli`. Nếu bạn đã sao chép tệp nhị phân thủ công, hãy kiểm tra đường dẫn của nó và chỉ xóa đúng bản sao đó.

Thư mục người dùng `~/.verum/` vẫn tồn tại sau khi gỡ bỏ trình biên dịch. Nó có thể chứa các thiết lập, khóa ký, số liệu thống kê kiểm chứng, bộ nhớ đệm (bao gồm các tệp thực thi tập lệnh đã biên dịch) và các bộ SDK mã nguồn thư viện chuẩn tùy chọn đã cài đặt bằng `verum stdlib install`. Hãy giữ lại mọi thiết lập hoặc khóa bạn cần trước khi xóa thư mục đó. Các tệp mã nguồn dự án nằm trong các thư mục riêng của chúng.

## Xử lý sự cố {#troubleshooting}

### `404: Not Found` ở URL tệp lưu trữ bản phát hành {#404-not-found-on-the-release-archive-url}

Kiểm tra chính xác thẻ phiên bản và tên tệp trên [trang phát hành](https://github.com/verum-lang/verum/releases). Một tệp lưu trữ có thể bị thiếu ngay cả khi thẻ phiên bản đã tồn tại. Nếu nền tảng của bạn chưa có sẵn, hãy dùng cách [biên dịch từ mã nguồn](#build-from-source).

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Tệp `rust-toolchain.toml` của kho mã nguồn ghim kênh nightly và `rustup` sẽ cố tải xuống ở lần biên dịch đầu tiên. Nếu quá trình tải xuống thất bại:

* Xác nhận `rustup` đã được cài đặt (`rustup --version`).
* Xác nhận `rustup` có thể kết nối tới `https://static.rust-lang.org` (vướng proxy / tường lửa doanh nghiệp).
* Thử cài đặt thủ công: `rustup toolchain install nightly`.

### Quá trình biên dịch gốc thất bại giữa chừng {#native-build-fails-partway-through}

Lần chạy `cargo build` đầu tiên tự động thực hiện biên dịch LLVM ngay trong cây mã nguồn. Nếu bước này thất bại, nguyên nhân thường là thiếu công cụ tiên quyết, chứ không phải lỗi của Verum. Các lỗi phổ biến và thành phần cần cài đặt:

* `cmake: command not found` — cài đặt CMake (3.20+) theo hướng dẫn cho từng nền tảng ở bước 1.
* `ninja: command not found` — cài đặt Ninja (hoặc dùng `gmake` / `make`; CMake sẽ tự lùi về đó).
* `c++: command not found` / `error: invalid C++ compiler` — cài đặt chuỗi công cụ C++ của nền tảng (`build-essential` trên hệ thống họ Debian, `xcode-select --install` trên macOS, `mingw-w64-x86_64-gcc` của MSYS2 trên Windows).
* `No space left on device` — quá trình biên dịch LLVM cần ~50 GB dung lượng đĩa tạm thời; hãy dọn `target/` và `llvm/build/` và giải phóng thêm dung lượng.
* Quá trình dựng bị ngắt khi liên kết do OOM killer — đặt `CMAKE_BUILD_PARALLEL_LEVEL=2` (hoặc thấp hơn) trước khi chạy `cargo build` để giới hạn bộ nhớ cho bước liên kết song song.

Nếu LLVM đã cài đặt xong nhưng quá trình dựng vẫn báo lỗi:

```bash
ls llvm/install/bin/llvm-config   # phải tồn tại
```

Việc thiếu `llvm-config` sau khi tự động dựng đồng nghĩa tập lệnh đã thoát sớm. Hãy kiểm tra `llvm/build.log` để tìm nguyên nhân và chạy lại `cargo build` sau khi đã khắc phục; quá trình dựng sẽ tiếp tục từ chỗ đã dừng.

### Trỏ quá trình dựng tới bản LLVM đã biên dịch sẵn {#pointing-the-build-at-a-prebuilt-llvm}

Nếu bạn đã có một cây LLVM 23.1.8 tương thích với Verum (khớp với cấu hình dự án / đích / `MinSizeRel` của `llvm/llvm.toml`), hãy bỏ qua bước tự động dựng bằng cách xuất biến `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Đặt `VERUM_LLVM_DIR` thành đường dẫn cài đặt tuyệt đối. Kiểm tra xem `bin/llvm-config --version` trong thư mục đó có báo chính xác `23.1.8` hay không. Các tệp tiêu đề (header), thư viện tĩnh và công cụ phải đến từ cùng một bản phát hành. Đối với đường ống bitcode bên ngoài, `VERUM_LLVM_BIN_DIR` có thể chọn một thư mục riêng chứa các công cụ `llvm-link`, `opt` và `llc` tương ứng.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Lỗi này chỉ ra một phần phụ thuộc của tệp thực thi máy chủ được tải xuống. Hãy kiểm tra chính xác tạo phẩm đó bằng `readelf --version-info` và `readelf -d`; không có mức glibc tối thiểu phổ quát nào được thiết lập cho tất cả các bản dựng luân phiên. Hãy dùng một bản dựng máy chủ tương thích hoặc [biên dịch từ mã nguồn](#build-from-source) bằng chuỗi công cụ của hệ thống bạn. Ma trận phát hành hiện tại chỉ có các triple GNU/Linux, chưa có tạo phẩm musl riêng biệt. Phụ thuộc libc ở CLI máy chủ được phép tồn tại; các phiên bản ký hiệu của nó phải khớp với mức nền hệ điều hành được công bố. Điều này tách biệt với [yêu cầu không phụ thuộc libc nghiêm ngặt cho các chương trình AOT được sinh ra](/vi/docs/architecture/no-libc-architecture).

### macOS: "cannot be opened because the developer cannot be verified" {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Hãy giữ nguyên Gatekeeper ở trạng thái bật. Nếu macOS không thể xác minh nhà phát triển, hãy tham khảo [hướng dẫn của Apple](https://support.apple.com/en-us/102445). Nếu bạn không thể xác nhận nguồn gốc, đừng mở tệp nhị phân đó và hãy [biên dịch từ mã nguồn](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Thử nghiệm tệp thực thi cục bộ bằng `./verum-bin/verum --version` hoặc `.\verum-bin\verum.exe --version` trong PowerShell. Nếu lệnh đó chạy được, hãy kiểm tra lại [PATH](#staying-current) của bạn.

### Kiểm chứng SMT bị quá thời gian chờ {#smt-verification-times-out}

Tăng thời gian chờ cho mỗi nghĩa vụ trong tệp kê khai của bạn:

```toml
[verify]
solver_timeout_ms = 10000
```

truyền giá trị thời gian chờ CLI cao hơn theo đơn vị giây (`verum verify --timeout 180`, mặc định `120` s), hoặc chú thích trên một hàm đơn lẻ với `timeout` (theo mili-giây):

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### Proxy doanh nghiệp chặn tải xuống {#corporate-proxy-blocks-the-download}

`curl` tôn trọng biến `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

Điều tương tự cũng áp dụng cho `cargo` / `rustup` — cả hai đều tuân theo biến môi trường chuẩn `HTTPS_PROXY` khi tải crate và chuỗi công cụ.

## Các bước tiếp theo {#next-steps}

- **[Hello, World](/vi/docs/getting-started/hello-world)** — viết và chạy chương trình đầu tiên của bạn.
- **[Mô hình tư duy & Bảng đối chiếu](/vi/docs/getting-started/mental-model)** — bảng đối chiếu cú pháp song song từ Rust, TypeScript, Go và C++ cùng năm chuyển dịch mô hình cốt lõi.
- **[Chuyến tham quan ngôn ngữ](/vi/docs/getting-started/tour)** — các tính năng chính trong ngữ cảnh thực tế.
- **[Cấu trúc dự án](/vi/docs/getting-started/project-structure)** — `verum.toml`, mô-đun, gói cog, bố cục không gian làm việc.
- **[Tham chiếu CLI](/vi/docs/reference/cli-commands)** — mọi lệnh con và cờ thực tế.
