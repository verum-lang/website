---
sidebar_position: 1
title: 安装
description: 安装 Verum——获取 Linux、macOS 或 Windows 的每日预构建 dev 版本，或从源码构建。
locale: "zh"
canonicalId: "getting-started/installation"
canonicalSha256: "25bb3711960fa006"
slug: "/zh/docs/getting-started/installation"
---

# 安装 {#installation}

Verum 以**单个二进制文件**——`verum`——的形式分发，其中完整包含了编译器、字节码解释器、LLVM AOT 后端、LSP 服务器、Verum Studio、格式化工具与测试运行器。

## 快速安装（30 秒） {#quick-install-30-seconds}

从滚动发布的 [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) 版本中下载每日预构建二进制文件，并验证 `verum --version`：

**macOS (Apple Silicon)：**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

**Linux (x86_64)：**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

需要 **Windows PowerShell**、**Linux ARM64**、**Intel macOS** 或 SHA-256 校验命令？请跳转至 **[Dev 构建（滚动发布）](#dev-builds-rolling-release)**。
想要自己编译工具链？请跳转至**[从源码构建](#build-from-source)**。关于纯净操作系统安装环境下的共享库要求，请参阅**[依赖状态](#what-the-verum-binary-itself-links-against)**。

:::info{title="尚未正式发布，但每日提供预构建"}

Verum 尚未标记带版本号的 `0.1.0` 正式版本——语言目前仍处于积极开发中。在此期间，持续集成任务会发布一个**滚动 `dev` 版本**：完整的平台矩阵会按日定时重新构建，并将唯一的 [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) 标签强制移动到最新构建的提交上，因此其产物始终对应 `main` 分支的某个近期提交。这些属于前沿开发构建——每日之间可能会有较快变动。请参阅下方的 **[Dev 构建](#dev-builds-rolling-release)**。

当首个 `v*` 标签落地后，带版本号的归档包（`verum-v0.1.0-<triple>.tar.gz`）将由[发布工作流](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)构建分发；下方的[版本化发布](#versioned-releases-once-tagged)一节作为该流程的前瞻参考保留。
:::

## 支持的平台 {#supported-platforms}

滚动 `dev` 发布每天构建**六个**目标三元组（target triple）。其中五个为非实验性平台；Windows-on-ARM 为尽力构建（best-effort），在某天的发布产物中可能会偶尔缺失。

| 平台 | 目标三元组 | Dev 构建 |
|------|------------|----------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ 每日构建 |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ 每日构建 |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ 每日构建 |
| macOS Intel | `x86_64-apple-darwin` | ✅ 每日构建 |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ 每日构建 |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ 实验性 |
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
| 嵌入式 / 裸机 | 无操作系统运行时 | `Reset_Handler` |
| WASM-WASI | WASI 宿主导入 | `_start` |

`NoLibcConfig` 描述了原生链接器配置，但某些编译器驱动的链接过程仍可能使用默认库，并且终端输出路径仍保留了部分特定于目标平台的迁移工作。目前普通数值打印已改用自有格式化器及通用的目标感知写入器；聚焦型生成代码检查并不能为所有运行时路径或已发布二进制文件提供认证。因此，选择 AOT 或 `--static-link` 本身并不证明符合无 libc 一致性。请使用[验证流程](/zh/docs/architecture/no-libc-architecture#5-verification-procedure)审计实际输出。要声明产物为静态 ELF，必须实际检查生成的 ELF 文件，而不能仅凭目标三元组或编译成功来外推。

## Dev 构建（滚动发布） {#dev-builds-rolling-release}

当前运行 Verum 最快的方式：从滚动发布的 [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) 版本下载预构建二进制文件。使用下载的产物无需自行编译 LLVM 或 Verum，但仍需满足其[共享库要求](#what-the-verum-binary-itself-links-against)。

**`dev` 发布的工作方式。**一个 GitHub Actions 任务**每天一次（06:00 UTC）**——以及在重要修复后按需——重新构建完整的六平台三元组矩阵，然后将唯一的 `dev` 标签强制移动到新构建的提交并替换所有产物。因此，该发布始终只包含一个近期 `main` 提交的二进制文件，每日刷新。在语言达到 `0.1.0` 之前，不会堆积大量历史发布对象。

:::caution{title="这些是开发快照"}
`dev` 二进制文件追踪 `main` 分支的最新状态，其行为可能每天都在变化。它们非常适合体验语言并跟进开发进展，但如果你需要为项目固定一个稳定的参考点，请使用从源码构建的固定版本。目前在各 dev 构建之间尚不提供向后兼容性保证。
:::

每次构建都会按三元组发布一个 `verum-dev-<triple>.tar.gz`（Linux / macOS）或 `verum-dev-<triple>.zip`（Windows）归档包，以及对应的 `.sha256` 校验文件。其中的二进制文件即为[上文](#what-the-verum-binary-itself-links-against)所述的 `verum` 工具链。

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

对于 Linux ARM64，请将每个 URL 中的 `x86_64-unknown-linux-gnu` 替换为 `aarch64-unknown-linux-gnu`。

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper 会对下载的二进制文件施加隔离属性；请清除 xattr：
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

对于 Intel macOS，请将 `aarch64-apple-darwin` 替换为 `x86_64-apple-darwin`。

### Windows (x64) {#windows-x64}

从 [`dev` 发布页面](https://github.com/verum-lang/verum/releases/tag/dev)下载 `verum-dev-x86_64-pc-windows-msvc.zip` 及其 `.sha256` 文件，校验哈希并将 `verum.exe` 加入 `PATH`：

```powershell
$base = "https://github.com/verum-lang/verum/releases/download/dev"
$asset = "verum-dev-x86_64-pc-windows-msvc.zip"
Invoke-WebRequest "$base/$asset" -OutFile $asset
Invoke-WebRequest "$base/$asset.sha256" -OutFile "$asset.sha256"
# 校验（对比两个哈希值）：
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# 将 $env:USERPROFILE\verum 添加到你的 PATH，然后运行：
verum --version
```

Windows-on-ARM（`aarch64-pc-windows-msvc`）为尽力构建，某些日期可能会缺席——如果缺少该产物，请改用（通过 WSL2）从源码构建。

### 保持更新 {#staying-current}

目前没有 `verum upgrade` 命令。要更新到最新的 dev 构建，请重新下载对应平台的归档包并原地替换二进制文件——上述 `dev` URL 始终解析为最新的每日构建。已在运行中的进程会继续持有旧的 inode，直到重启为止。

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
- 使用完整的默认特性集（`verification`、`parallel-compilation`、`incremental`、`profiling`、`distributed-cache`、`redis-cache`、`ipfs`）编译工作区中的每一个 crate。

所有面向用户的能力默认全部开启——无需额外记忆 `--features verification` 这类启用参数。仅当你有明确理由要交付受限二进制文件时才禁用个别特性（例如使用 `--no-default-features --features parallel-compilation` 来构建不含验证功能的版本）。

除了一次性的 LLVM 构建之外，Rust 工作区本身预计还需 **10–25 分钟**。后续构建会复用未发生变更的依赖。对编译器或标准库的修改可能会触发重新构建内嵌的标准库归档，因此增量构建仍可能消耗较长时间。

### 4. 验证 {#4-verify}

```bash
verum --version
verum info --all
```

在 `verum info --all` 的输出中，你应当能看到版本 `0.1.0` 以及 `LLVM-linked-21.x` 对应行。

### 精简构建（省略部分特性） {#stripped-builds-omit-selected-features}

默认构建会附带所有面向用户的能力。如果你有明确理由希望剔除其中某项（例如不含 SMT 求解器的 CI 容器、嵌入式工具链等），请传入 `--no-default-features` 并仅重新启用你实际需要的子集：

```bash
# 不含验证功能的构建——移除 `verum verify` 与精化类型检查。
# `verum run` / `check` / `test` / REPL 仍可正常工作。
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM 始终会被链接（codegen 后端并不受特性开关控制）；要完全跳过 LLVM 构建，目前需要通过 `VERUM_LLVM_DIR` 指向预构建的 LLVM，或等待后续带版本标签的预构建二进制产物。

## 版本化发布（打 tag 后） {#versioned-releases-once-tagged}

当首个 `v*` 标签被推送后，[发布工作流](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)将发布一个常规（非预发布）GitHub Release，附带自动生成的发行说明以及每个平台三元组一个归档包，其六平台矩阵与打包方式与 dev 构建相同——仅文件名中的版本字符串有所变化：

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS，例如 verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz
verum-<tag>-<triple>.zip         # Windows
```

每个归档包都会随附匹配的 `.sha256` 文件，且该 Release 还会额外附带一个汇总的 `SHA256SUMS` 文件。安装方式与上方的 [dev 构建步骤](#dev-builds-rolling-release)完全一致——只需将 `dev` URL 替换为版本化 URL（`.../releases/download/<tag>/verum-<tag>-<triple>...`）。在首个标签落地前，请使用 dev 构建或从源码构建；版本化 URL 目前会返回 404。

## 验证安装 {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

如需查看完整的构建、后端与特性详情，请使用 `verum info --all`：

```bash
$ verum info --all
Verum Compiler Information
==================================================
Version: 0.1.0
Repository: https://github.com/verum-lang/verum

Features:
  ✓ Refinement types with SMT verification
  ✓ CBGR memory management (<15ns overhead)
  ✓ Bidirectional type checking
  ✓ Stream comprehensions
  ✓ Context system (DI)

LLVM Backend:
  Status: linked against LLVM 21.x

Components:
  Lexer:        verum_lexer v0.1.0
  Parser:       verum_parser + verum_fast_parser v0.1.0
  Type Checker: verum_types v0.1.0
  Kernel:       verum_kernel v0.1.0   (LCF-style trusted checker)
  SMT Solver:   solver-adapter pool (via verum_smt capability router)
  CBGR Runtime: verum_cbgr v0.1.0

Usage:
  Project commands: verum build, verum run, verum test
  Single file commands: verum run <file.vr>, verum check <file.vr>
  Verification: verum verify, verum audit --framework-axioms
  For help: verum --help
```

如果你只需要其中某一部分信息，`verum info --features` 和 `verum info --llvm` 可以缩小输出范围。

### 检查安装健康状态 {#check-installation-health}

```bash
verum doctor
```

该命令会检查编译器版本、用户目录、缓存、内容存储、权限语法，以及在存在项目锁文件时检查该锁文件。使用 `verum doctor --json` 可输出机器可读报告。请参阅 [CLI 健康检查与诊断](/zh/docs/tooling/cli#health-diagnostics-verum-doctor)。

### 诊断验证技术栈 {#diagnose-the-verification-stack}

使用 **`verum smt-info`** 查看求解器诊断信息：

```bash
verum smt-info
```

它会报告 SMT 求解器可用性、回退路由以及当前的按模块超时配置。如果精化类型验证或 `@verify(formal)` 验证义务表现异常，请从这里开始排查。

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

编译器在 `verum build` 上接受 `--target <triple>` 标志，该标志会将三元组直接传递给 LLVM 代码生成器：

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

目前**没有 `verum target list`** / **没有 `verum target add`** / **没有 `verum sdk install`** 命令。在实际使用中这意味着：

- CLI 不会校验该三元组字符串——如果你传入了后端不认识的三元组，LLVM 会报错。
- 最终链接需要目标平台工具链（`ld`、`lld` 或该平台的链接器）以及该目标所需的任何 SDK/sysroot。这些不由 `verum` 提供；请通过系统包管理器或常规交叉编译配置来安装。
- 对于嵌入式 / WASM，请在 `verum.toml` 中设置 `[cross_compile]` 和 `[llvm]`（见下文）以固定目标 CPU 与特性。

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
default_strategy = "static"      # runtime | static | fast | complexity_typed | formal | proof | thorough | reliable | certified | coherent_static | coherent_runtime | coherent | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # 可选——覆盖宿主机目标
target_cpu     = "native"
target_features = []

[build]
# 构建期调节参数
```

其他实际存在的配置节包括：`[dev_dependencies]`、`[build_dependencies]`、`[features]`、`[profile]`、`[workspace]`、`[lsp]`、`[registry]`、`[optimization]`、`[lto]`、`[pgo]`、`[cross_compile]`、`[types]`、`[runtime]`、`[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]`、`[debug]`。只需填写你要覆盖的字段即可；默认值已全部内置。

目前尚未实现在清单文件内固定特定 `verum` 版本的功能——请改为在安装层固定二进制版本。

## IDE 集成 {#ide-integration}

### VS Code {#vs-code}

安装 **Verum Language Support** 扩展：

```
ext install verum-lang.verum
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

使用与你当初安装时相对应的方式移除编译器：

```bash
# 若使用 cargo install 安装：
cargo uninstall verum_cli

# 若手动复制到 /usr/local/bin：
sudo rm /usr/local/bin/verum
```

移除编译器后，用户目录 `~/.verum/` 仍会保留。其中可能包含设置、签名密钥、验证统计信息、缓存（包括已编译的脚本可执行文件）以及通过 `verum stdlib install` 安装的可选标准库源码 SDK。在删除该目录之前，请先保留你所需的设置或密钥。项目源码文件存放在各自的项目目录中。

## 故障排查 {#troubleshooting}

### 发布归档 URL 返回 `404: Not Found` {#404-not-found-on-the-release-archive-url}

如果**版本化** URL（`.../releases/download/v0.1.0/...`）返回 404，说明目前尚无该标签——还没有切出任何 `v*` 正式发布。请改用 **[dev 构建](#dev-builds-rolling-release)** 或**[从源码构建](#build-from-source)**。

如果 **dev** URL（`.../releases/download/dev/verum-dev-<triple>...`）返回 404，请检查文件名中的三元组是否与你的平台完全匹配（例如 `x86_64-unknown-linux-gnu`，而不是 `linux-x86_64`）——产物名称使用的是完整的 LLVM 目标三元组。实验性的 `aarch64-pc-windows-msvc` 产物也可能在某天构建分支失败时确实缺失；此时请回退到从源码构建。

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

如果你已经拥有与 Verum 兼容的 LLVM 21 目录树（匹配 `llvm/llvm.toml` 的 project / target / `MinSizeRel` 配置），可以通过导出 `VERUM_LLVM_DIR` 来跳过自动构建：

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

该目录必须包含 `bin/llvm-config`；构建会在启动时校验主版本号，并拒绝任何低于 21 的版本。

### Linux：`GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

此错误表明所下载的宿主机可执行文件存在共享库版本依赖不匹配。请使用 `readelf --version-info` 和 `readelf -d` 检查该具体产物；所有滚动构建之间并没有统一的通用最低 glibc 版本保证。请使用兼容的宿主机版本，或使用你的系统工具链[从源码构建](#build-from-source)。当前发布矩阵仅提供 GNU/Linux 三元组，暂未单独提供 musl 产物。宿主机 CLI 允许依赖 libc，但其符号版本必须与所声明的操作系统基线匹配。这与[生成 AOT 程序的严格无 libc 要求](/zh/docs/architecture/no-libc-architecture)是分开的。

### macOS：“无法打开，因为无法验证开发者” {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

（一旦发布预构建归档包后可能遇到。）Gatekeeper 会拦截下载的二进制文件。清除隔离属性即可：

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

二进制文件不在 `$PATH` 中。请将其重新安装到 `/usr/local/bin`（Linux 与 macOS 的默认 `$PATH` 均包含此路径），或将你使用的目录加入环境变量：

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### SMT 验证超时 {#smt-verification-times-out}

在清单文件中提高单个验证义务的超时时间：

```toml
[verify]
solver_timeout_ms = 10000
```

或针对单个函数设置：

```verum
@verify(formal, timeout_ms = 10000)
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
