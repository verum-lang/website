---
sidebar_position: 1
title: 安装
description: "查看稳定版的发布情况，安装适用于 Linux、macOS 或 Windows 的开发版，或从源码构建 Verum。"
locale: "zh"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/zh/docs/getting-started/installation"
---

# 安装 {#installation}

Verum 以**单个二进制文件**——`verum`——的形式分发，其中完整包含了编译器、字节码解释器、LLVM AOT 后端、LSP 服务器、Verum Studio、格式化工具与测试运行器。

## 下载稳定版 {#stable-downloads}

本页暂未提供经过核验的稳定版压缩包。你可以[安装开发版](#quick-install-30-seconds)或[从源码构建](#build-from-source)。

## 下载开发版 {#quick-install-30-seconds}

打开 [dev 发布页](https://github.com/verum-lang/verum/releases/tag/dev)，对照[平台表](#supported-platforms)选择运行 Verum 的计算机所需的压缩包。将压缩包和同名的 `.sha256` 文件下载到一个空文件夹中，保留原文件名。

请按系统查看校验步骤：[Linux](#linux-x8664)、[macOS](#macos-apple-silicon) 或 [Windows](#windows-x64)。这些命令也适用于[稳定版](#stable-downloads)。

`dev` 构建计划每天在 UTC 06:00 运行，也可手动触发。如果某平台构建失败，发布页可能缺少对应的压缩包。同一标签下的文件会更新。要复现安装环境，请选择[固定版本](#versioned-releases-once-tagged)。

:::tip{title="30 秒验证安装结果"}
解压或构建 `verum` 后，运行以下三条命令即可确认工具链、内置 SMT 求解器与解释器均已就绪：

```bash
verum --version              # 确认当前生效的二进制版本
verum doctor                 # 检查工具链、标准库归档与环境健康状态
verum run --interp hello.vr  # 执行最小示例脚本（见 Hello World）
```

在 CI 中可使用 `verum doctor --strict` 在出现警告时失败，或使用 `verum doctor --json` 获取机器可读输出。
:::

## 支持的平台 {#supported-platforms}

在 Linux 上运行 `uname -m`，x64 选择 `x86_64`，ARM64 选择 `aarch64`。在 macOS 上，打开“关于本机”查看芯片或处理器。在 Windows 上，打开“设置 → 系统 → 系统信息”查看系统类型。Windows ARM64 支持仍属实验性质。

| 平台 | 目标三元组 | Dev 构建 |
|------|------------|----------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | 每日构建 |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | 每日构建 |
| macOS Apple Silicon | `aarch64-apple-darwin` | 每日构建 |
| macOS Intel | `x86_64-apple-darwin` | 每日构建 |
| Windows x64 | `x86_64-pc-windows-msvc` | 每日构建 |
| Windows ARM64 | `aarch64-pc-windows-msvc` | 实验性 |
| Linux musl / 其他 | — | 从源码构建 |

此矩阵之外的任何平台均需通过[从源码构建](#build-from-source)获取。

### `verum` 二进制文件本身链接的库 {#what-the-verum-binary-itself-links-against}

**宿主机上的 `verum` CLI 及其解释器可以使用 libc 和基础系统库。**其部署要求是：下载的工具能够在文档记录的支持目标操作系统的纯净安装环境上运行，无需单独安装第三方库。严格的无 libc 契约仅适用于[生成的 AOT 程序](#what-programs-compiled-by-verum-build-link-against)。

可复用的[二进制构建工作流](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)使用常规的 Rust GNU/Linux 和 MSVC/Windows 宿主机目标。它本身并不保证统一的最低 glibc 版本，也不直接证明跨纯净系统的可移植性。必须针对具体产物检查其依赖项：

| 平台 | CLI 兼容性检查 |
|------|----------------|
| Linux | 将 ELF 解释器、`NEEDED` 库与符号版本（`readelf -l`、`readelf -d`、`readelf --version-info`）同所支持发行版的基线进行比对。 |
| macOS | 检查 `otool -L` 导入项与部署目标版本。允许使用系统库；不得在纯净安装环境上依赖外部 Homebrew 路径。 |
| Windows | 对照所支持的 Windows 基线检查 PE 导入项（`dumpbin /imports`）。CLI 允许使用 CRT，但必须验证每个被导入运行时组件的可用性。 |

特定发布版本的依赖检查结果记录在[产物检查报告](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json)中，其中标明了所检查的下载产物。滚动产物会不断变化；请务必检查你准备分发的那个具体二进制文件。仅凭一个已打包的可执行文件本身，并不能证明其与纯净操作系统的兼容性。

绝对 Homebrew 路径导入不符合纯净 macOS 环境的要求。在 Linux 上，请将所需的 glibc 符号版本及其他共享库与目标发行版进行对比。在 Windows 上，请验证所支持基线上 CRT 的可用性；若要求用户额外安装可再发行组件包（redistributable），则不符合部署要求。

从源码构建需要[下文](#build-from-source)列出的宿主机工具；这些构建工具不是最终用户的运行时依赖。[架构文档](/zh/docs/architecture/no-libc-architecture)将 CLI 兼容性检查与严格针对生成 AOT 程序的检查明确区分开来。

SMT 后端已内置于二进制文件中，并通过能力配置文件进行路由（[SMT 路由](/zh/docs/verification/smt-routing)）；默认工作流无需单独安装求解器。仅当运行 `verum audit --external-prover-replay` 时，才需要安装所选的外部证明器。其默认选择为 Lean 4、Coq / Rocq 和 Isabelle/HOL。[外部证明器验证](/zh/docs/architecture/external-prover-verification)

### 由 `verum build` 编译的程序链接的库 {#what-programs-compiled-by-verum-build-link-against}

生成的 AOT 程序必须遵守以下严格的运行时边界：

| 目标平台 | 要求的运行时边界 | 入口点 |
|----------|------------------|--------|
| Linux | 直接内核系统调用，无 libc | `_start` |
| macOS | `libSystem.B.dylib`；显式使用的 GPU 框架会增加相应依赖 | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`，无 MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | 直接内核系统调用，无 libc | `_start` |
| 嵌入式 / 裸机 | 无操作系统运行时 | 由开发板定义（链接脚本 `ENTRY` 或 `[linker].entry_point`） |
| WASM-WASI | WASI 宿主导入 | `_start` |

`NoLibcConfig` 描述了原生链接器配置，但某些编译器驱动的链接过程仍可能使用默认库，并且终端输出路径仍保留了部分特定于目标平台的迁移工作。普通数值打印使用自有格式化器及通用的目标感知写入器；聚焦型生成代码检查并不能为所有运行时路径或已发布二进制文件提供认证。因此，选择 AOT 或 `--static-link` 本身并不证明符合无 libc 一致性。请使用[验证流程](/zh/docs/architecture/no-libc-architecture#5-verification-procedure)审计实际输出。要声明产物为静态 ELF，必须实际检查生成的 ELF 文件，而不能仅凭目标三元组或编译成功来外推。

## 校验并解压 {#dev-builds-rolling-release}

在存放这两个文件的文件夹中打开终端，执行对应系统的命令。命令会校验压缩包的 SHA-256 和文件名，将其解压到新建的 `verum-bin` 文件夹，并直接运行其中的程序，避免误用 `PATH` 中的旧版。

若校验和不符，请停止安装，并从同一版本重新下载这两个文件。校验和一致可以确认文件的完整性，但单凭这一点无法确认发布者身份。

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

### 配置 PATH 和更新 Verum {#staying-current}

稳定版的 `--version` 输出应与去掉开头 `v` 的标签一致，例如 `verum X.Y.Z`。要在任意文件夹中运行 `verum`，请将 `verum-bin` 的绝对路径加入 `PATH`，然后打开新终端。

在 Linux 或 macOS 上运行 `command -v verum`，在 PowerShell 中运行 `Get-Command verum -All`。如果排在第一位的是其他版本，请调整 `PATH` 中的目录顺序并再次运行 `verum --version`。

更新时，请在新文件夹中重复校验步骤。确认新版本可以运行后再修改 `PATH`。

## 从源码构建 {#build-from-source}

这条路径由你自己编译工具链。适用于[预构建矩阵](#supported-platforms)之外的平台、需要固定在稳定引用提交上的场景，或参与编译器开发。Verum 编译器使用宿主语言编写，并使用了需要 **nightly** 工具链的不稳定特性。安装好下方的宿主机前置依赖后，`cargo build` 会自动管理编译器构建与 LLVM 准备过程。需要注意的是，这种构建自动化并不意味着最终生成的可执行文件没有任何共享库依赖。

### 1. 安装前置依赖 {#1-install-prerequisites}

Verum 构建只需要一套 Rust 工具链与标准的 C/C++ 构建基础工具——其余一切（包括 LLVM 源码构建）都会在首次构建时由 `cargo build` 自动拉取并完成。

| 工具 | 版本 | 说明 |
|------|------|------|
| **Rust nightly** | 固定在 [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) 中的精确频道 | 首次构建时，`cargo` 会读取该工具链文件并自动下载对应的 nightly 版本。 |
| **C++ 编译器** | clang 12+、gcc 9+ 或 MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | 推荐（Make 也可用） | 显著加快构建速度。 |
| **Git** | 2.30+ | 用于拉取子模块及自动克隆的原生依赖。 |
| **磁盘空间** | 约 50 GB 可用空间 | 其中大部分为构建期临时状态；最终目录树稳定在约 3 GB 左右。 |
| **内存** | 推荐 16 GB | 链接步骤峰值需要约 12–14 GB 内存。 |

#### 各平台安装步骤 {#per-platform-install}

**Ubuntu / Debian (22.04+)：**

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake ninja-build git pkg-config \
    libzstd-dev libxml2-dev libssl-dev curl
```

**Fedora / RHEL 9+：**

```bash
sudo dnf install -y \
    @development-tools cmake ninja-build git pkgconf-pkg-config \
    libzstd-devel libxml2-devel openssl-devel curl
```

**Arch Linux：**

```bash
sudo pacman -S --needed base-devel cmake ninja git pkgconf zstd libxml2 openssl curl
```

**macOS (Homebrew)：**

```bash
xcode-select --install        # Apple 的 C/C++ 工具链
brew install cmake ninja git zstd
```

Apple Command Line Tools 会提供 `clang`、`make`、`ar` 等工具；Homebrew 负责提供其余部分。macOS 已自带 `git` 和 `curl`。

**Windows：**

仓库内置的原生构建脚本不支持原生 MSVC 构建。请使用 **WSL2** 并参考上方的某一个 Linux 方案（推荐），或使用 **MSYS2 / Git-Bash** 并安装以下软件包：

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

如果你希望在 Windows 上完全跳过树内（in-tree）LLVM 构建，可以通过 `VERUM_LLVM_DIR` 环境变量将构建指向一套预构建的 LLVM 目录树（参阅[故障排查](#troubleshooting)）。

#### 安装 rustup 与 nightly {#install-rustup-nightly}

如果你尚未安装 `rustup`：

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

安装 `rustup` 后，首次构建时 `cargo` 会从仓库根目录读取 `rust-toolchain.toml` 并自动下载对应的 nightly 频道——无需手动执行 `rustup default nightly`。该工具链文件还固定了所需组件（`rustfmt`、`clippy`、`rust-src`、`rust-analyzer`），因此编辑器集成无需额外配置即可工作。

### 2. 克隆仓库（含子模块） {#2-clone-with-submodules}

仓库以 Git 子模块的形式携带了内置 SMT 求解器源码及少量其他原生依赖。请使用 `--recursive` 进行克隆以便一并拉取：

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

如果你此前克隆时未使用 `--recursive`：

```bash
git submodule update --init --recursive
```

### 3. 构建并安装 Verum 编译器 {#3-build-install-the-verum-compiler}

任选以下一种方式——它们产出的二进制文件完全相同，仅在于是否由 `cargo` 自动将其放入你的 `$PATH` 中。

**方案 A——`cargo install`（推荐）：**将二进制文件安装到 `~/.cargo/bin`（`rustup` 已自动将其加入你的 `$PATH`）。

```bash
cargo install --path crates/verum_cli --force
```

`--force` 会用新构建的二进制文件覆盖先前的安装；如果是首次运行，可以省略该标志。

**方案 B——`cargo build` + 手动安装：**将二进制文件保留在 `target/release/` 下，由你自行复制到目标路径。

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# 或者无需 sudo 的方案：
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # 或 ~/.zshrc
```

无论选择哪种方式，首次运行都会执行相同的端到端构建流程：

- 编译并静态链接内置的 SMT 求解器；
- 在树内自动构建并安装原生 LLVM 依赖（在 4 核机器上约需 30–60 分钟，除 cargo 的 `warning:` 行外全程静默）；
- 使用完整的默认特性集（`default = ["runtime", "embedded-aot", "embedded-studio"]`，其中 `runtime` 启用了 `parallel-compilation`、`incremental`、`profiling`、`verification`、`distributed-cache`、`redis-cache` 和 `ipfs`）编译工作区中的每一个 crate。

所有面向用户的能力——包括捆绑的 SMT 引擎（`verum_smt`）、内嵌 LLVM AOT 代码生成（`embedded-aot`）以及内嵌 Verum Studio（`embedded-studio`）——均默认开启。省略 `embedded-aot` 或 `embedded-studio` 将构建出不含内置 AOT 编译或 Studio 的 CLI，如果你仍需使用这些功能，则需要配套的 `verum-aot` / `verum-studio` 二进制文件。

除了一次性的 LLVM 构建之外，Rust 工作区本身预计还需 **10–25 分钟**。后续构建会复用未发生变更的依赖。对编译器或标准库的修改可能会触发重新构建内嵌的标准库归档，因此增量构建仍可能消耗较长时间。

### 4. 验证 {#4-verify}

```bash
verum --version
verum info --all
```

确认 `verum info --all` 输出了所链接的 LLVM 23.1.8 版本以及组件摘要。

### 自定义 Cargo 特性构建 {#custom-cargo-feature-builds}

`verum_cli` 定义了 `default = ["runtime", "embedded-aot", "embedded-studio"]`，其中 `runtime` 启用了 `parallel-compilation`、`incremental`、`profiling`、`verification`、`distributed-cache`、`redis-cache` 和 `ipfs`。形式化验证引擎（`verum_smt`）是 `verum_cli` 的无条件依赖，而 LLVM AOT 代码生成（`verum_codegen`、`verum_llvm`、`verum_llvm_sys`、`verum_compiler/aot`）通过 `embedded-aot` 可选启用，Verum Studio（`verum_workbench`）通过 `embedded-studio` 可选启用。省略 `embedded-aot` 或 `embedded-studio` 将构建出不含内置 AOT 编译或 Studio 的 CLI（若使用相应工作流，则需要同级 `verum-aot` / `verum-studio` 二进制文件）。

若要在保留内置 AOT 代码生成与 Studio 的同时省略可选的分布式缓存、Redis 与 IPFS 特性，请传入 `--no-default-features` 并准确启用所需的特性：

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

如果你有意只需要不含 LLVM 的纯解释器宿主机 CLI，可去掉 `embedded-aot`；或者保留 `embedded-aot` 并通过 `VERUM_LLVM_DIR` 指向预构建的 LLVM 23.1.8 安装目录以跳过树内 LLVM 构建。

## 选择发行版 {#versioned-releases-once-tagged}

打开 [Verum 发行版列表](https://github.com/verum-lang/verum/releases)，选择格式为 `vX.Y.Z` 的固定版本。`-rc.1` 等后缀表示预发布版本。`dev` 构建会持续更新。要复现安装环境，请记录确切的标签、目标三元组和压缩包校验和。

如果发行版包含 `downloads.json`，请确认 `channel` 的值为 `stable`，并且 `tag` 与所选版本一致。在 `downloads` 中找到与操作系统和处理器架构匹配的条目。标记为 `experimental: true` 的平台在稳定版中仍属于实验性支持。

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

下载 `filename` 指定的文件，解压前将其 SHA-256 与 `sha256` 或 `SHA256SUMS` 核对。`stdlib_sha256` 表示可执行文件内嵌标准库的哈希值。`<filename>.stdlib.json` 报告记录了压缩包检查结果、脚本运行结果以及对错误脚本的诊断结果。

## 验证安装 {#verify-the-install}

核对从 `PATH` 运行的版本是否与解压后检查的版本一致。`verum info --all` 会列出编译器组件、功能和链接的 LLVM 版本。如需简短报告，请使用 `verum info --features` 或 `verum info --llvm`。

```bash
verum --version
verum info --all
```

### 检查安装健康状态 {#check-installation-health}

在项目目录中运行 `verum doctor`，检查安装状态、缓存、内容存储和权限语法。该命令仅在当前目录中查找 `verum.lock`。如果文件不存在，`project_lockfile` 会显示 `pass`，并注明已跳过检查。

```bash
verum doctor
verum doctor --json --strict
```

在 CI 中，请将每行解析为独立的 JSON 对象。每项检查都包含 `id`、`status` 和 `summary`，有时还会包含 `hint`。如果只有警告，例如无法读取 `verum.lock`，默认退出码为 `0`，加上 `--strict` 时为 `1`。检查失败时，两种模式都返回 `2`。

[CLI 健康检查与诊断](/zh/docs/tooling/cli#health-diagnostics-verum-doctor)

### 诊断验证技术栈 {#diagnose-the-verification-stack}

`verum smt-info` 会显示可用的引擎、功能和策略。`verum smt-info --json` 返回单个 JSON 对象。如果缺少某项功能，请先检查 `engines` 和 `capabilities`。此命令不会检查项目的证明，也不会显示项目的超时设置。

```bash
verum smt-info
verum smt-info --json
```

## Shell 自动补全 {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — 一次性安装到 $fpath 中的任意目录
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` 支持 `bash`、`zsh`、`fish`、`powershell` 和 `elvish`。运行 `verum completions --help` 可查看你当前安装的二进制文件所支持的选项。

## 交叉编译 Verum 程序 {#cross-compiling-verum-programs}

在项目中，`--target`、`--target-cpu` 和 `--target-features` 分别覆盖 `[llvm]` 中的对应字段。`[cross_compile]` 不负责选择目标、sysroot 或链接器。

使用 `--emit-obj` 可以在链接前检查可重定位目标文件。WASI 示例只生成目标文件。要生成可运行的模块，还需单独链接合适的启动代码。

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

裸机静态 ELF 需要开发板专用的链接脚本和启动目标文件。参见[交叉编译](/zh/docs/tooling/build-system#cross-compilation)。

## 项目清单（`verum.toml`） {#project-manifest-verum-toml}

项目使用 `verum.toml` 清单文件（在区分大小写的文件系统上也支持首字母大写的 `Verum.toml`）。顶层配置节是 `[cog]`，而非 `[verum]`：

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# 示例：http = "1.0"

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

其他生效中的配置节包括：`[dev_dependencies]`、`[build_dependencies]`、`[features]`、`[profile]`、`[workspace]`、`[lsp]`、`[registry]`、`[linker]`（包括 `[linker].lto = "thin" | "full"`）、`[types]`、`[runtime]`、`[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]` 和 `[debug]`。只需填写你要覆盖的字段即可；默认值已全部内置。

清单解析器也接受 `[optimization]`、`[lto]`、`[pgo]`、`[cross_compile]` 以及 `[build]` 中面向未来的键（`target`、`opt_level`、`incremental`、`lto`、`codegen_units`、`panic`），但它们目前在代码生成中不起作用——请使用 `[profile.*]`、`[llvm].target_triple`（或 CLI `--target`）以及 `[linker].lto` 来进行实际的优化、目标平台与 LTO 控制。在 `[build]` 中，`strict_codegen` 和 `windows_subsystem` 已实际接入构建管线。

不支持在 `verum.toml` 清单文件内固定特定的 `verum` 工具链版本——请改为在安装层固定二进制版本。

## IDE 集成 {#ide-integration}

### VS Code {#vs-code}

从 Marketplace 安装 [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)，或在终端中运行以下命令。此扩展需要 VS Code 1.150 或更高版本。

```bash
code --install-extension MaximSereda.verum-vscode
```

该扩展会自动检测 `$PATH` 中的 `verum`，并在打开任意 `.vr` 文件时启动 `verum lsp`。完整的功能列表、命令、配置项和故障排查请参阅 **[VS Code 扩展](/zh/docs/tooling/vscode-extension)**。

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

## 卸载 {#uninstall}

若使用压缩包安装，请从 `PATH` 移除 `verum-bin` 的路径。删除该文件夹前，请确认其中只有解压得到的文件。若使用 Cargo 安装，请运行 `cargo uninstall verum_cli`。若手动复制过可执行文件，请核对路径后仅删除该副本。

移除编译器后，用户目录 `~/.verum/` 仍会保留。其中可能包含设置、签名密钥、验证统计信息、缓存（包括已编译的脚本可执行文件）以及通过 `verum stdlib install` 安装的可选标准库源码 SDK。在删除该目录之前，请先保留你所需的设置或密钥。项目源码文件存放在各自的项目目录中。

## 故障排查 {#troubleshooting}

### 发布归档 URL 返回 `404: Not Found` {#404-not-found-on-the-release-archive-url}

在[发布页](https://github.com/verum-lang/verum/releases)核对标签和完整文件名。即使标签存在，也可能缺少所需的压缩包。如果没有对应的平台版本，请[从源码构建](#build-from-source)。

### 下载失败：`error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

仓库的 `rust-toolchain.toml` 固定了 nightly 频道，首次构建时 `rustup` 会尝试下载它。如果下载失败：

* 确认已安装 `rustup`（`rustup --version`）。
* 确认 `rustup` 能够访问 `https://static.rust-lang.org`（排查代理或企业防火墙限制）。
* 尝试手动安装：`rustup toolchain install nightly`。

### 原生构建在中途失败 {#native-build-fails-partway-through}

首次 `cargo build` 会自动运行树内 LLVM 构建。如果失败，通常指向缺少某项前置依赖，而不是 Verum 本身的缺陷。常见失败与应安装的组件：

* `cmake: command not found`——按第 1 步中的各平台安装方案安装 CMake（3.20+）。
* `ninja: command not found`——安装 Ninja（或改用 `gmake` / `make`；CMake 会自动回退）。
* `c++: command not found` / `error: invalid C++ compiler`——安装对应平台的 C++ 工具链（Debian 系为 `build-essential`，macOS 为 `xcode-select --install`，Windows 上为 MSYS2 的 `mingw-w64-x86_64-gcc`）。
* `No space left on device`——LLVM 构建需要约 50 GB 的临时磁盘空间；请清理 `target/` 和 `llvm/build/` 并释放磁盘空间。
* 链接阶段被 OOM killer 终止——在执行 `cargo build` 前设置 `CMAKE_BUILD_PARALLEL_LEVEL=2`（或更低）以限制并行链接步骤的内存占用。

如果 LLVM 已完成安装但构建仍报错：

```bash
ls llvm/install/bin/llvm-config   # 应当存在
```

自动构建完成后若缺少 `llvm-config`，说明构建脚本提前退出了。请检查 `llvm/build.log` 了解原因，修复后重新运行 `cargo build`；构建会从中断处继续。

### 将构建指向预构建的 LLVM {#pointing-the-build-at-a-prebuilt-llvm}

如果你已经拥有与 Verum 兼容的 LLVM 23.1.8 目录树（匹配 `llvm/llvm.toml` 的 project / target / `MinSizeRel` 配置），可以通过导出 `VERUM_LLVM_DIR` 来跳过自动构建：

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

请将 `VERUM_LLVM_DIR` 设置为安装目录的绝对路径。在该目录运行 `bin/llvm-config --version`，确认输出恰好为 `23.1.8`。头文件、静态库和工具必须来自同一发行版。如果使用外部工具处理位码，可以用 `VERUM_LLVM_BIN_DIR` 单独指定包含同版本 `llvm-link`、`opt` 和 `llc` 的目录。

### Linux：`GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

此错误表明所下载的宿主机可执行文件存在共享库版本依赖不匹配。请使用 `readelf --version-info` 和 `readelf -d` 检查该具体产物；所有滚动构建之间并没有统一的通用最低 glibc 版本保证。请使用兼容的宿主机版本，或使用你的系统工具链[从源码构建](#build-from-source)。当前发布矩阵仅提供 GNU/Linux 三元组，暂未单独提供 musl 产物。宿主机 CLI 允许依赖 libc，但其符号版本必须与所声明的操作系统基线匹配。这与[生成 AOT 程序的严格无 libc 要求](/zh/docs/architecture/no-libc-architecture)是分开的。

### macOS：“无法打开，因为无法验证开发者” {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

请保持 Gatekeeper 开启。如果 macOS 无法验证开发者身份，请参阅 [Apple 的说明](https://support.apple.com/en-us/102445)。若无法确认文件来源，请勿打开该文件，改为[从源码构建](#build-from-source)。

### `verum: command not found` {#verum-command-not-found}

运行 `./verum-bin/verum --version`，在 PowerShell 中则运行 `.\verum-bin\verum.exe --version`。如果本地程序运行正常，请检查 [PATH 设置](#staying-current)。

### SMT 验证超时 {#smt-verification-times-out}

在清单文件中提高单个验证义务的超时时间：

```toml
[verify]
solver_timeout_ms = 10000
```

也可以通过 CLI 传入更高的超时秒数（`verum verify --timeout 180`，默认 `120` 秒），或使用 `timeout`（单位为毫秒）注解单个函数：

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### 企业代理拦截了下载 {#corporate-proxy-blocks-the-download}

`curl` 会遵守 `https_proxy` / `HTTPS_PROXY` 环境变量：

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

`cargo` 和 `rustup` 同样如此——两者在拉取 crate 与工具链时都会遵守标准的 `HTTPS_PROXY` 环境变量。

## 下一步 {#next-steps}

- **[Hello, World](/zh/docs/getting-started/hello-world)**——编写并运行你的第一个程序。
- **[心智模型与对照速查表](/zh/docs/getting-started/mental-model)**——来自 Rust、TypeScript、Go 和 C++ 的对照语法映射，以及五大核心范式转变。
- **[语言导览](/zh/docs/getting-started/tour)**——在上下文中浏览主要语言特性。
- **[项目结构](/zh/docs/getting-started/project-structure)**——`verum.toml`、模块、cog 包与工作区布局。
- **[CLI 参考](/zh/docs/reference/cli-commands)**——所有实际可用的子命令与标志。
