---
sidebar_position: 1
title: 安装
description: "安装 Verum——获取 Linux、macOS 或 Windows 的每日预构建 dev 版本，或从源码构建。"
locale: "zh"
canonicalId: "getting-started/installation"
canonicalSha256: "1058f77556469e78"
slug: "/zh/docs/getting-started/installation"
---

# 安装 {#installation}

Verum 以**单一二进制文件** `verum` 的形式发布，其中包含编译器、解释器、LSP 服务器、Studio、格式化工具和测试运行器。发布归档包即打包该可执行文件。当前构建可能仍需要系统或第三方共享库；请参阅下方[依赖状态](#what-the-verum-binary-itself-links-against)。

有两种方式可以获取它：

- **[Dev 构建](#dev-builds-rolling-release)** — 面向全部六个受支持平台的预构建二进制文件，**每天**自动重新构建并发布到滚动更新的 `dev` 版本中。这是体验 Verum 最快捷的方式：无需工具链，无需编译。
- **[从源码构建](#build-from-source)** — 自行编译工具链。适用于预构建矩阵之外的平台，或当你想参与编译器开发时。

:::info{title="虽为预发布阶段，但每日自动预构建"}

Verum 尚未标记带版本号的 `0.1.0` 正式版本——语言仍在积极开发中。取而代之的是，持续集成任务会发布一个**滚动 `dev` 版本**：按每日计划重新构建完整平台矩阵，并将唯一的 [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) 标签强制移动到最新构建的提交上，因此其产物始终反映最近的某个 `main` 提交。这些都是前沿构建——每天之间都可能发生快速变化。请参阅下方**[Dev 构建](#dev-builds-rolling-release)**。

当首个 `v*` 标签落地时，[发布工作流](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)将发布带版本号的归档包（`verum-v0.1.0-<triple>.tar.gz`）；下方保留的[版本化发布](#versioned-releases-once-tagged)一节作为该流程的前瞻性参考。
:::

## 支持的平台 {#supported-platforms}

滚动 `dev` 版本每天构建**六个**目标三元组（target triple）。其中五个为非实验性平台；Windows-on-ARM 为尽力构建，某些日期的发布产物中可能会缺失。

| 平台 | 目标三元组 | Dev 构建 |
|----------|---------------|-----------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ 每日 |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ 每日 |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ 每日 |
| macOS Intel | `x86_64-apple-darwin` | ✅ 每日 |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ 每日 |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ 实验性 |
| Linux musl / 其他 | — | 从源码构建 |

超出此矩阵的任意平台都需要[从源码构建](#build-from-source)。

### `verum` 二进制文件自身的链接依赖 {#what-the-verum-binary-itself-links-against}

**宿主 `verum` CLI 及其解释器可以使用 libc 和基线系统库**。部署要求是：下载的工具能够在其文档记载的受支持目标操作系统的纯净安装环境中运行，无需单独安装第三方库。严格的零 libc（no-libc）契约适用于[由 `verum build` 生成的 AOT 程序](#what-programs-compiled-by-verum-build-link-against)。

可复用的[二进制构建工作流](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)使用常规的 Rust GNU/Linux 和 MSVC/Windows 宿主目标。它并不保证通用的最低 glibc 版本，也不直接证明纯净系统可移植性。必须针对具体产物检查依赖项：

| 平台 | CLI 兼容性检查 |
|----------|-------------------------|
| Linux | 将 ELF 解释器、`NEEDED` 库及符号版本（`readelf -l`、`readelf -d`、`readelf --version-info`）与受支持发行版基线进行比对。 |
| macOS | 检查 `otool -L` 导入项和部署目标。可以使用系统库；但不得要求纯净安装环境中存在外部 Homebrew 路径。 |
| Windows | 根据受支持的 Windows 基线检查 PE 导入项（`dumpbin /imports`）。CLI 允许使用 CRT，但必须验证每个导入运行时组件的可用性。 |

特定发布版本的依赖检查结果属于[产物检查报告](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json)，其中标明了受检下载产物。滚动产物会变化；请检查你打算分发的确切二进制文件。仅靠打包出一个可执行文件本身，并不足以证明与纯净操作系统的兼容性。

绝对 Homebrew 导入路径不满足纯净 macOS 要求。在 Linux 上，应将所需的 glibc 符号版本及其他共享库与目标发行版进行比对。在 Windows 上，应验证受支持基线上的 CRT 可用性；若需要额外安装独立的可再发行组件包，则不满足部署要求。

从源码构建需要[下文](#build-from-source)列出的宿主工具；这些构建工具不是最终用户的运行时要求。[架构文档页面](/zh/docs/architecture/no-libc-architecture)将 CLI 兼容性检查与严格的生成 AOT 程序检查区分开来。

SMT 后端已内置于二进制文件中，并通过能力配置进行路由（[SMT 路由](/zh/docs/verification/smt-routing)）；默认工作流无需单独安装求解器。运行 `verum audit --external-prover-replay` 时请安装所选的外部证明器。其默认选择为 Lean 4、Coq / Rocq 和 Isabelle/HOL。[外部证明器验证](/zh/docs/architecture/external-prover-verification)

### `verum build` 编译出的程序链接什么 {#what-programs-compiled-by-verum-build-link-against}

生成的 AOT 程序必须遵守以下严格的运行时边界：

| 目标平台 | 所需的运行时边界 | 入口点 |
|--------|---------------------------|-------------|
| Linux | 直接内核系统调用，无 libc | `_start` |
| macOS | `libSystem.B.dylib`；显式使用的 GPU 框架会添加依赖 | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`，无 MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | 直接内核系统调用，无 libc | `_start` |
| 嵌入式 / 裸机 | 无操作系统运行时 | `Reset_Handler` |
| WASM-WASI | WASI 宿主导入 | `_start` |

`NoLibcConfig` 描述了原生链接器配置，但某些编译器驱动链接仍可能使用默认库，而且终端路径上仍保留着面向特定目标平台的迁移工作。常规数值打印现已采用自有格式化器和通用的目标感知写入器；聚焦生成代码的检查并不能认证每一条运行时路径或每一个已发布的二进制文件。因此，选择 AOT 或 `--static-link` 并不直接证明其符合无 libc（no-libc）规范。请使用[验证流程](/zh/docs/architecture/no-libc-architecture#5-verification-procedure)审计实际输出。静态 ELF 声明需要检查生成的 ELF 文件本身，而不能从目标三元组或编译成功外推得出。

## Dev 构建（滚动发布） {#dev-builds-rolling-release}

今天最快用上 Verum 的方式：从滚动 [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) 发布页下载预构建二进制文件。使用下载产物无需编译 LLVM 或 Verum，但仍适用其[共享库要求](#what-the-verum-binary-itself-links-against)。

**`dev` 版本如何运作。** GitHub Actions 任务**每天一次（06:00 UTC）**——以及在重要修复后按需——重新构建完整的六三元组平台矩阵，随后将唯一的 `dev` 标签强制移动到已构建的提交并替换全部资产。因此，在语言处于 `0.1.0` 之前阶段时，该发布页始终只保存最近一次 `main` 提交对应的二进制文件并每日刷新，不会堆积大量发布对象。

:::caution{title="这些是开发快照"}
`dev` 二进制文件追踪 `main` 分支的最新状态，其行为可能每天都在变化。它们非常适合体验语言并跟进其进展，但如果你需要为项目固定一个稳定的参考点，请从源码构建指定提交。dev 构建之间目前不提供向后兼容性保证。
:::

每次运行都会为每个三元组发布一个 `verum-dev-<triple>.tar.gz`（Linux / macOS）或 `verum-dev-<triple>.zip`（Windows）归档包，以及配套的 `.sha256` 文件。其中的二进制文件即[上文](#what-the-verum-binary-itself-links-against)所述的 `verum` 工具链。

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

对于 Linux ARM64，请将每条 URL 中的 `x86_64-unknown-linux-gnu` 替换为 `aarch64-unknown-linux-gnu`。

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper 会隔离下载的二进制文件；清除扩展属性：
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

对于 Intel macOS，请将 `aarch64-apple-darwin` 替换为 `x86_64-apple-darwin`。

### Windows (x64) {#windows-x64}

从 [`dev` 发布页](https://github.com/verum-lang/verum/releases/tag/dev)下载 `verum-dev-x86_64-pc-windows-msvc.zip` 及其 `.sha256`，校验后将 `verum.exe` 加入 `PATH`：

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

Windows-on-ARM（`aarch64-pc-windows-msvc`）属于尽力构建，某些日子可能会缺失——如果找不到该资产，请改用（通过 WSL2 的）源码构建。

### 保持最新 {#staying-current}

没有 `verum upgrade` 命令。要更新到最新的 dev 构建，只需重新下载对应平台的归档包并原地替换二进制文件——上述 `dev` URL 始终指向最新的每日构建。已在运行中的进程会继续持有旧的 inode，直到重启为止。

## 从源码构建 {#build-from-source}

此路径由你自行编译工具链。适用于[预构建矩阵](#supported-platforms)之外的平台、需要固定稳定参考版本，或参与编译器开发。Verum 编译器使用宿主语言编写，并使用了需要 **nightly** 工具链的不稳定特性。在安装下方宿主前置依赖后，`cargo build` 会管理编译器构建和 LLVM 准备过程。这种构建自动化并不意味着生成的可执行文件没有共享库依赖。

### 1. 安装前置依赖 {#1-install-prerequisites}

构建 Verum 只需要 Rust 工具链和标准的 C/C++ 构建基础工具——`cargo build` 会在首次构建时自动拉取其余所有内容（包括 LLVM 源码构建）。

| 工具 | 版本 | 说明 |
|------|---------|-------|
| **Rust nightly** | [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) 中指定的精确通道 | 首次构建时，`cargo` 会读取工具链文件并自动下载对应的 nightly 版本。 |
| **C++ 编译器** | clang 12+、gcc 9+ 或 MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | 推荐（Make 也可） | 构建速度显著更快。 |
| **Git** | 2.30+ | 用于子模块拉取及自动克隆原生依赖。 |
| **磁盘空间** | ~50 GB 可用空间 | 其中大部分为构建过程中的临时状态；最终目录树稳定在约 ~3 GB。 |
| **内存** | 推荐 16 GB | 链接峰值步骤需要约 ~12–14 GB。 |

#### 各平台安装方法 {#per-platform-install}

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

Apple Command Line Tools 提供 `clang`、`make`、`ar` 等工具；其余由 Homebrew 提供。macOS 已自带 `git` 和 `curl`。

**Windows：**

仓库内的原生构建脚本不支持原生 MSVC 构建。请使用 **WSL2** 配合上述 Linux 配方之一（推荐），或使用 **MSYS2 / Git-Bash** 并安装以下软件包：

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

如果你想在 Windows 上完全跳过树内 LLVM 构建，可以通过 `VERUM_LLVM_DIR` 环境变量将构建指向预构建的 LLVM 目录树（请参阅[故障排查](#troubleshooting)）。

#### 安装 rustup + nightly {#install-rustup-nightly}

如果你尚未安装 `rustup`：

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

安装好 `rustup` 后，`cargo` 会在首次构建时读取仓库根目录下的 `rust-toolchain.toml` 并自动下载对应的 nightly 通道——无需手动执行 `rustup default nightly`。该工具链文件还固定了所需组件（`rustfmt`、`clippy`、`rust-src`、`rust-analyzer`），使编辑器集成无需额外配置即可使用。

### 2. 连同子模块一起克隆 {#2-clone-with-submodules}

仓库将内置 SMT 求解器源码及少量其他原生依赖作为 Git 子模块包含在内。请使用 `--recursive` 克隆以一并获取它们：

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

如果你已经克隆但没有加 `--recursive`：

```bash
git submodule update --init --recursive
```

### 3. 构建并安装 Verum 编译器 {#3-build-install-the-verum-compiler}

以下两条路径任选其一——它们产出完全相同的二进制文件，区别仅在于是否由 `cargo` 为你将其放入 `$PATH`。

**选项 A — `cargo install`（推荐）：** 将二进制文件安装到 `~/.cargo/bin`（`rustup` 已将其加入 `$PATH`）。

```bash
cargo install --path crates/verum_cli --force
```

`--force` 会用新构建的二进制文件覆盖先前的安装；如果是首次运行，可省略该标志。

**选项 B — `cargo build` + 手动安装：** 将二进制文件保留在 `target/release/` 下，由你自行复制到目标位置。

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# 或者无需 sudo 的方案：
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # 或 ~/.zshrc
```

两条路径在首次运行时的端到端工作内容相同：

- 静态编译并链接内置 SMT 求解器；
- 自动在树内构建并安装原生 LLVM 依赖（在 4 核机器上约需 30–60 分钟，除 cargo `warning:` 行外全程静默）；
- 以完整默认特性集编译所有工作区 crate（`verification`、`parallel-compilation`、`incremental`、`profiling`、`distributed-cache`、`redis-cache`、`ipfs`）。

所有面向用户的能力均默认开启——无需记住 `--features verification` 这样的开启参数。仅当你出于特定原因需要分发受限二进制文件时才禁用个别特性（例如使用 `--no-default-features --features parallel-compilation` 构建不含验证功能的版本）。

除一次性的 LLVM 构建外，Rust 工作区本身的编译预计需要 **10–25 分钟**。后续构建会复用未变更的依赖。对编译器或标准库的修改可能触发重新构建内嵌的标准库归档，因此增量构建仍可能耗时较长。

### 4. 验证 {#4-verify}

```bash
verum --version
verum info --all
```

你应当能在 `verum info --all` 输出中看到版本号 `0.1.0` 以及 LLVM 21.x 链接状态行。

### 精简构建（省略选定特性） {#stripped-builds-omit-selected-features}

默认构建包含所有面向用户的能力。如果你出于特定原因需要剔除其中某项（例如不含 SMT 求解器的 CI 容器、嵌入式工具链等），请传入 `--no-default-features` 并仅重新启用你实际需要的子集：

```bash
# 不含验证功能的构建——移除 `verum verify` 和精化检查。
# `verum run` / `check` / `test` / REPL 仍可正常工作。
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM 始终会被链接进来（代码生成后端不受特性标志控制）；若要完全跳过 LLVM 构建，目前需要通过 `VERUM_LLVM_DIR` 指向预构建 LLVM，或等待预构建二进制标签发布。

## 版本化发布（打标后） {#versioned-releases-once-tagged}

当首个 `v*` 标签被推送后，[发布工作流](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)将发布正式的（非预发布）GitHub Release，附带自动生成的发布说明，并为每个三元组提供一个归档包，采用与 dev 构建相同的六平台矩阵和打包方式——仅文件名中的版本字符串有所变化：

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS，例如 verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz
verum-<tag>-<triple>.zip         # Windows
```

每个归档包都附带一个配套的 `.sha256` 文件，且发布页还会提供一份汇总的 `SHA256SUMS` 文件。安装方式与上文[dev 构建步骤](#dev-builds-rolling-release)完全一致——只需将 `dev` URL 替换为版本化 URL（`.../releases/download/<tag>/verum-<tag>-<triple>...`）。在首个标签落地之前，请使用 dev 构建或源码构建；版本化 URL 目前会返回 404。

## 验证安装 {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

如需完整的构建、后端和特性详情，请运行 `verum info --all`：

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

如果你只需要查看其中某一部分，可使用 `verum info --features` 和 `verum info --llvm` 缩小输出范围。

### 检查安装健康状态 {#check-installation-health}

```bash
verum doctor
```

该命令会检查编译器版本、用户目录、缓存、内容存储、权限语法以及（如果存在）项目锁定文件。使用 `verum doctor --json` 可输出机器可读的报告。请参阅 [CLI 健康检查与诊断](/zh/docs/tooling/cli#health-diagnostics-verum-doctor)。

### 诊断验证栈 {#diagnose-the-verification-stack}

使用 **`verum smt-info`** 获取求解器诊断信息：

```bash
verum smt-info
```

它会报告 SMT 求解器的可用性、回退路由以及当前的每模块超时配置。如果精化验证或 `@verify(formal)` 验证义务表现异常，请先从这里排查。

## Shell 自动补全 {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — 安装一次到 $fpath 中的任意目录即可
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` 支持 `bash`、`zsh`、`fish`、`powershell` 和 `elvish`。运行 `verum completions --help` 可查看你所安装的二进制文件支持的选项。

## 交叉编译 Verum 程序 {#cross-compiling-verum-programs}

编译器在 `verum build` 上接受 `--target <triple>` 标志，并将该三元组直接传递给 LLVM 代码生成器：

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

目前**没有 `verum target list`** / **没有 `verum target add`** / **没有 `verum sdk install`** 命令。这在实际使用中意味着：

- CLI 不会校验三元组字符串——如果你传入了后端不认识的三元组，错误将来自 LLVM。
- 最终链接需要目标平台工具链（`ld`、`lld` 或对应平台的链接器）以及目标所需的任何 SDK/sysroot。这些工具不由 `verum` 提供；请通过系统包管理器或常规交叉编译环境自行安装。
- 对于嵌入式 / WASM，请在 `verum.toml` 中设置 `[cross_compile]` 和 `[llvm]`（见下文）以固定目标 CPU 和特性。

## 项目清单（`verum.toml`） {#project-manifest-verum-toml}

项目使用 `verum.toml` 清单文件（在大小写敏感的文件系统上也接受首字母大写的 `Verum.toml`）。顶层配置节是 `[cog]`，而不是 `[verum]`：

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
default_strategy = "static"      # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # 可选 — 覆盖宿主机三元组
target_cpu     = "native"
target_features = []

[build]
# 构建期配置项
```

其他实际支持的配置节包括：`[dev_dependencies]`、`[build_dependencies]`、`[features]`、`[profile]`、`[workspace]`、`[lsp]`、`[registry]`、`[optimization]`、`[lto]`、`[pgo]`、`[cross_compile]`、`[types]`、`[runtime]`、`[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]`、`[debug]`。你只需填写要覆盖的字段；其余均内置默认值。

目前尚未实现在清单文件内部固定特定 `verum` 版本——请改为在安装层固定二进制文件版本。

## IDE 集成 {#ide-integration}

### VS Code {#vs-code}

安装 **Verum Language Support** 扩展：

```
ext install verum-lang.verum
```

该扩展会自动检测 `$PATH` 中的 `verum`，并在打开任意 `.vr` 文件时启动 `verum lsp`。完整功能列表、命令、配置与故障排查请参阅 **[VS Code 扩展](/zh/docs/tooling/vscode-extension)**。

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
# 通过 cargo install 安装：
cargo uninstall verum_cli

# 手动复制到 /usr/local/bin：
sudo rm /usr/local/bin/verum
```

移除编译器后，用户目录 `~/.verum/` 仍会保留。其中可能包含设置、签名密钥、验证统计信息、缓存（包括已编译的脚本可执行文件），以及通过 `verum stdlib install` 安装的可选标准库源码 SDK。在删除该目录之前，请先保留你所需的任何设置或密钥。项目源码文件则存放在各自的目录中。

## 故障排查 {#troubleshooting}

### 发布归档 URL 返回 `404: Not Found` {#404-not-found-on-the-release-archive-url}

如果**版本化** URL（`.../releases/download/v0.1.0/...`）返回 404，说明目前还没有该标签——尚未发布任何 `v*` 正式版本。请改用 **[dev 构建](#dev-builds-rolling-release)** 或 **[从源码构建](#build-from-source)**。

如果 **dev** URL（`.../releases/download/dev/verum-dev-<triple>...`）返回 404，请检查文件名中的三元组是否与你的平台完全匹配（例如应为 `x86_64-unknown-linux-gnu`，而不是 `linux-x86_64`）——资产文件名使用完整的 LLVM 目标三元组。实验性的 `aarch64-pc-windows-msvc` 资产也可能在某天因构建分支失败而确实缺失；遇到这种情况请改用源码构建。

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

仓库的 `rust-toolchain.toml` 固定了 nightly 通道，首次构建时 `rustup` 会尝试下载它。如果下载失败：

* 确认已安装 `rustup`（`rustup --version`）。
* 确认 `rustup` 能够访问 `https://static.rust-lang.org`（排查代理或企业防火墙限制）。
* 尝试手动安装：`rustup toolchain install nightly`。

### 原生构建在中途失败 {#native-build-fails-partway-through}

首次执行 `cargo build` 会自动运行树内 LLVM 构建。如果失败，通常意味着缺少前置依赖，而不是 Verum 本身的缺陷。常见失败及需要安装的组件如下：

* `cmake: command not found` — 按照步骤 1 中对应平台的配方安装 CMake（3.20+）。
* `ninja: command not found` — 安装 Ninja（或使用 `gmake` / `make`；CMake 会自动回退）。
* `c++: command not found` / `error: invalid C++ compiler` — 安装对应平台的 C++ 工具链（Debian 系为 `build-essential`，macOS 为 `xcode-select --install`，Windows 上为 MSYS2 的 `mingw-w64-x86_64-gcc`）。
* `No space left on device` — LLVM 构建需要约 ~50 GB 的临时磁盘空间；请清理 `target/` 和 `llvm/build/` 并腾出空间。
* 链接阶段因 OOM killer 终止 — 在 `cargo build` 之前设置 `CMAKE_BUILD_PARALLEL_LEVEL=2`（或更低）以限制并行链接步骤的内存占用。

如果 LLVM 已完成安装但构建仍然报错：

```bash
ls llvm/install/bin/llvm-config   # 应当存在
```

自动构建结束后仍缺少 `llvm-config`，说明构建脚本提前退出了。请检查 `llvm/build.log` 查找原因，修复后重新运行 `cargo build`；构建会从中断处继续。

### 将构建指向预构建的 LLVM {#pointing-the-build-at-a-prebuilt-llvm}

如果你已经拥有与 Verum 兼容的 LLVM 21 目录树（匹配 `llvm/llvm.toml` 中的 project / target / `MinSizeRel` 配置），可通过导出 `VERUM_LLVM_DIR` 跳过自动构建：

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

该目录必须包含 `bin/llvm-config`；构建会在启动时校验主版本号，并拒绝任何低于 21 的版本。

### Linux：`GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

此错误指明所下载宿主可执行文件存在未满足的依赖项。请使用 `readelf --version-info` 和 `readelf -d` 检查该具体资产；所有滚动构建并不存在统一的最低 glibc 版本。请使用兼容的宿主构建，或使用你的系统工具链[从源码构建](#build-from-source)。当前发布矩阵仅包含 GNU/Linux 三元组，没有单独的 musl 资产。宿主 CLI 允许存在 libc 依赖，但其符号版本必须匹配所声明的操作系统基线。这与[针对生成 AOT 程序的严格无 libc 要求](/zh/docs/architecture/no-libc-architecture)是两回事。

### macOS：“无法打开，因为无法验证开发者” {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

（一旦发布预构建归档包时可能遇到。）Gatekeeper 会拦截下载的二进制文件。清除隔离属性即可：

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

二进制文件不在 `$PATH` 中。请将其重新安装到 `/usr/local/bin`（在 Linux 和 macOS 上默认都在 `$PATH` 中），或者把你使用的安装目录加入 `$PATH`：

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### SMT 验证超时 {#smt-verification-times-out}

提高清单中单个验证义务的超时时间：

```toml
[verify]
solver_timeout_ms = 10000
```

或者仅针对单个函数提高超时时间：

```verum
@verify(formal, timeout_ms = 10000)
fn hard_to_prove() { ... }
```

### 企业代理拦截下载 {#corporate-proxy-blocks-the-download}

`curl` 支持 `https_proxy` / `HTTPS_PROXY`：

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

`cargo` / `rustup` 同样如此——两者在拉取 crate 和工具链时都会遵循标准的 `HTTPS_PROXY` 环境变量。

## 下一步 {#next-steps}

- **[Hello, World](/zh/docs/getting-started/hello-world)** — 编写并运行你的第一个程序。
- **[语言概览](/zh/docs/getting-started/tour)** — 在具体语境中了解主要特性。
- **[项目结构](/zh/docs/getting-started/project-structure)** — `verum.toml`、模块、cog 包与工作区布局。
- **[CLI 参考](/zh/docs/reference/cli-commands)** — 每一个真实存在的子命令与标志。
