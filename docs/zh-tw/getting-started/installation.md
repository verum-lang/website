---
sidebar_position: 1
title: 安裝
description: "確認穩定版發布狀態、為 Linux、macOS 或 Windows 安裝開發版建置，或從原始碼建置 Verum。"
locale: "zh-tw"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/zh-tw/docs/getting-started/installation"
---

# 安裝 {#installation}

Verum 以**單一二進位檔** `verum` 發布，內含編譯器、位元組碼直譯器、LLVM AOT 後端、LSP 伺服器、Studio、格式化工具與測試執行器。

## 穩定版下載 {#stable-downloads}

本頁尚未列出經過驗證的穩定版下載。你可以試用[開發版建置](#quick-install-30-seconds)或[從原始碼建置](#build-from-source)。

## 下載開發版建置 {#quick-install-30-seconds}

開啟 [dev release](https://github.com/verum-lang/verum/releases/tag/dev) 頁面。使用[平台表](#supported-platforms)尋找對應執行 Verum 電腦的封存檔。將封存檔與相符的 `.sha256` 檔案下載到空資料夾中，並保持兩個檔名不變。

請前往 [Linux](#linux-x8664)、[macOS](#macos-apple-silicon) 或 [Windows](#windows-x64) 的驗證步驟。相同的步驟也適用於[穩定版下載](#stable-downloads)。

`dev` 建置每日於 06:00 UTC 排程建置，亦可手動觸發。若某平台建置失敗，該平台可能暫時缺席。由於檔案會在同一個標籤下變動，若需要可重現的安裝環境，請改用[固定版本](#versioned-releases-once-tagged)。

:::tip{title="在 30 秒內驗證您的安裝"}
解壓縮或建置完成 `verum` 後，請執行以下三個指令，確認工具鏈、內嵌 SMT 求解器與直譯器皆已就緒：

```bash
verum --version              # 確認目前啟用的二進位檔版本
verum doctor                 # 檢查工具鏈、標準程式庫封存檔與環境健康狀態
verum run --interp hello.vr  # 執行最小指令碼（參閱 Hello World）
```

在 CI 中可使用 `verum doctor --strict` 於出現警告時失敗，或使用 `verum doctor --json` 取得機器可讀的輸出。
:::

## 支援平台 {#supported-platforms}

在 Linux 上執行 `uname -m`，x64 請選擇 `x86_64`，ARM64 請選擇 `aarch64`。在 macOS 上，於**關於這台 Mac**檢查晶片或處理器。在 Windows 上，於**設定 → 系統 → 關於**檢查**系統類型**。Windows ARM64 目前為實驗性支援。

| 平台 | 目標三元組（Target triple） | 開發版建置 |
|------|-----------------------------|------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | 每日 |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | 每日 |
| macOS Apple Silicon | `aarch64-apple-darwin` | 每日 |
| macOS Intel | `x86_64-apple-darwin` | 每日 |
| Windows x64 | `x86_64-pc-windows-msvc` | 每日 |
| Windows ARM64 | `aarch64-pc-windows-msvc` | 實驗性 |
| Linux musl / 其他 | — | 從原始碼建置 |

此矩陣以外的任何平台都需要[從原始碼建置](#build-from-source)。

### `verum` 二進位檔本身的連結對象 {#what-the-verum-binary-itself-links-against}

**主機端 `verum` CLI 與其直譯器可使用 libc 與基準系統程式庫。**部署要求是下載的工具能在文件記載之支援目標作業系統的全新安裝環境上執行，無須另外安裝第三方程式庫。嚴格的無 libc 合約僅適用於[由 `verum build` 編譯產生的 AOT 程式](#what-programs-compiled-by-verum-build-link-against)。

可重用的[二進位建置工作流程](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)使用一般的 Rust GNU/Linux 與 MSVC/Windows 主機目標。它本身並不確立通用的最低 glibc 版本或證明純淨系統的可攜性；相依性必須針對實際產出的資產進行檢查：

| 平台 | CLI 相容性檢查 |
|------|----------------|
| Linux | 將 ELF 直譯器、`NEEDED` 程式庫與符號版本（`readelf -l`、`readelf -d`、`readelf --version-info`）與支援發行版的基準版本進行比對。 |
| macOS | 檢查 `otool -L` 匯入項目與部署目標。可使用系統程式庫；在全新安裝環境上不得依賴外部 Homebrew 路徑。 |
| Windows | 針對支援的 Windows 基準版本檢查 PE 匯入項目（`dumpbin /imports`）。CLI 允許使用 CRT，但必須驗證每個匯入的執行期元件皆可使用。 |

特定版本的相依性發現歸屬[產物檢查報告](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json)，其中標明了受檢的下載項目。滾動更新的資產可能會變動，請檢查你打算發布的實際二進位檔。僅憑單一封裝執行檔本身，並不足以證明其與純淨作業系統相容。

絕對路徑的 Homebrew 匯入無法通過純淨 macOS 的要求。在 Linux 上，請將所需的 glibc 符號版本與其他共用程式庫與目標發行版進行比對。在 Windows 上，請於支援的基準環境驗證 CRT 可用性；若需要額外安裝可轉散發套件（redistributable），則不符合部署要求。

從原始碼建置需要[下方](#build-from-source)列出的主機工具；這些建置工具並非終端使用者的執行期需求。[架構頁面](/zh-tw/docs/architecture/no-libc-architecture)清楚區分了 CLI 相容性檢查與嚴格的產生 AOT 檢查。

SMT 後端已內嵌於二進位檔中，並透過能力設定檔路由（[SMT 路由](/zh-tw/docs/verification/smt-routing)）；預設工作流程無須額外安裝求解器。執行 `verum audit --external-prover-replay` 時，請安裝所選用的外部證明器，其預設選擇為 Lean 4、Coq / Rocq 與 Isabelle/HOL。[外部證明器驗證](/zh-tw/docs/architecture/external-prover-verification)

### 由 `verum build` 編譯的程式之連結對象 {#what-programs-compiled-by-verum-build-link-against}

產生的 AOT 程式必須遵守以下嚴格的執行期邊界：

| 目標平台 | 必要執行期邊界 | 進入點 |
|----------|----------------|--------|
| Linux | 直接核心系統呼叫，無 libc | `_start` |
| macOS | `libSystem.B.dylib`；明確使用的 GPU 框架會增加相依性 | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`，無 MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | 直接核心系統呼叫，無 libc | `_start` |
| 嵌入式 / 裸機 | 無作業系統執行期 | 由開發板定義（連結指令碼 `ENTRY` 或 `[linker].entry_point`） |
| WASM-WASI | WASI 主機匯入 | `_start` |

`NoLibcConfig` 描述了原生連結器組態，但部分編譯器驅動程式連結仍可能使用預設程式庫，且終端路徑仍保留特定目標的遷移作業。一般數值印出使用自有格式化器與共通的目標感知寫入器；聚焦式的產生程式碼檢查並不能認證每一條執行期路徑或每一個已發布的二進位檔。因此，選用 AOT 或 `--static-link` 並不能證明符合無 libc 規範。請使用[驗證程序](/zh-tw/docs/architecture/no-libc-architecture#5-verification-procedure)稽核實際輸出。任何靜態 ELF 聲明都必須實際檢查產出的 ELF，而非從目標三元組或編譯成功來推斷。

## 驗證並解壓縮封存檔 {#dev-builds-rolling-release}

在包含這兩個檔案的資料夾中開啟終端機，並執行對應你作業系統的命令區塊。該指令碼會檢查封存檔的 SHA-256 與檔名、將其解壓縮到新的 `verum-bin` 資料夾，並直接執行該複本，以避免誤用到 `PATH` 上較舊的版本。

若總和檢查碼（checksum）失敗，請立即停止，並從同一個發布版本重新下載兩個檔案。總和檢查碼相符只能驗證檔案完整性，無法證明是由誰發布這些檔案。

### Linux（x86-64、ARM64） {#linux-x8664}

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

### macOS（Apple Silicon、Intel） {#macos-apple-silicon}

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

### Windows（PowerShell、x64、ARM64） {#windows-x64}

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

### 啟用與更新 Verum {#staying-current}

若是穩定版封存檔，`--version` 應會印出不含開頭 `v` 的標籤版本，例如 `verum X.Y.Z`。若要在任何目錄都能使用 `verum`，請將 `verum-bin` 的絕對路徑加入 `PATH` 並開啟新的終端機。

在 Linux 或 macOS 上執行 `command -v verum`，或在 PowerShell 中執行 `Get-Command verum -All` 進行確認。若優先找到的是其他複本，請調整 `PATH` 中目錄的順序並重新執行 `verum --version`。

若要更新，請在新的資料夾中重複上述檢查步驟，確認新執行檔可正常運作後再切換 `PATH`。

## 從原始碼建置 {#build-from-source}

此路徑會由你親自編譯工具鏈。適用於[預建矩陣](#supported-platforms)以外的平台、需要固定版本的參考環境，或想要修改編譯器程式碼時。Verum 編譯器以主機語言撰寫，並使用了需要 **nightly** 工具鏈的不穩定特性。安裝好下方的主機端先決條件後，`cargo build` 會管理編譯器建置與 LLVM 準備作業。此建置自動化並不代表產出的執行檔沒有共用程式庫相依性。

### 1. 安裝先決條件 {#1-install-prerequisites}

建置 Verum 只需要 Rust 工具鏈與標準 C/C++ 建置基礎工具——首次執行 `cargo build` 時，會自動拉取其他所有項目（包含 LLVM 原始碼建置）。

| 工具 | 版本 | 備註 |
|------|------|------|
| **Rust nightly** | 鎖定於 [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) 中的精確頻道 | 首次建置時，`cargo` 會讀取工具鏈檔案並自動下載正確的 nightly 版本。 |
| **C++ 編譯器** | clang 12+、gcc 9+ 或 MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | 建議使用（Make 亦可） | 建置速度明顯更快。 |
| **Git** | 2.30+ | 用於抓取子模組與自動複製原生相依項目。 |
| **磁碟空間** | ~50 GB 可用空間 | 大部分為暫存建置狀態；最終目錄約佔 ~3 GB。 |
| **記憶體（RAM）** | 建議 16 GB | 連結階段峰值約需 ~12–14 GB。 |

#### 各平台安裝方式 {#per-platform-install}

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
xcode-select --install        # Apple's C/C++ toolchain
brew install cmake ninja git zstd
```

Apple Command Line Tools 會提供 `clang`、`make`、`ar` 等工具；其餘由 Homebrew 提供。macOS 本身已內建 `git` 與 `curl`。

**Windows：**

儲存庫內的原生建置指令碼不支援原生 MSVC 建置。請使用 **WSL2** 搭配上述任一 Linux 方案（建議），或使用 **MSYS2 / Git-Bash** 並安裝以下套件：

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

如果你想在 Windows 上完全略過樹內（in-tree）LLVM 建置，可透過 `VERUM_LLVM_DIR` 環境變數將建置指向預先建置的 LLVM 目錄樹（請參閱[疑難排解](#troubleshooting)）。

#### 安裝 rustup 與 nightly {#install-rustup-nightly}

如果你尚未安裝 `rustup`：

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

安裝 `rustup` 後，`cargo` 會在首次建置時讀取儲存庫根目錄的 `rust-toolchain.toml` 並自動下載正確的 nightly 頻道——不需手動執行 `rustup default nightly`。該工具鏈檔案同時鎖定了正確的元件（`rustfmt`、`clippy`、`rust-src`、`rust-analyzer`），讓編輯器整合不需額外設定即可運作。

### 2. 連同子模組複製儲存庫 {#2-clone-with-submodules}

儲存庫將內建的 SMT 求解器原始碼及其他少數原生相依項目作為 Git 子模組存放。請加上 `--recursive` 複製以一併取得：

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

如果你已經在未加 `--recursive` 的情況下複製了儲存庫：

```bash
git submodule update --init --recursive
```

### 3. 建置並安裝 Verum 編譯器 {#3-build-install-the-verum-compiler}

以下兩種方式任選其一——產出的二進位檔完全相同，差別僅在於是否由 `cargo` 幫你放到 `$PATH` 中。

**選項 A — `cargo install`（建議）：** 會將二進位檔放入 `~/.cargo/bin`（`rustup` 已將該路徑加入 `$PATH`）。

```bash
cargo install --path crates/verum_cli --force
```

`--force` 會以剛建置好的二進位檔覆蓋先前安裝的版本；若這是你第一次執行，可省略此旗標。

**選項 B — `cargo build` + 手動安裝：** 將二進位檔保留在 `target/release/` 下，由你自行複製到所需位置。

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Or, no-sudo variant:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # or ~/.zshrc
```

兩種方式在第一次建置時都會執行相同的完整流程：

- 靜態編譯並連結內建的 SMT 求解器；
- 自動在樹內建置並安裝原生 LLVM 相依項目（在 4 核心機器上約需 30–60 分鐘，除了 cargo `warning:` 行外全程靜默）；
- 使用完整的預設功能集（`default = ["runtime", "embedded-aot", "embedded-studio"]`，其中 `runtime` 會啟用 `parallel-compilation`、`incremental`、`profiling`、`verification`、`distributed-cache`、`redis-cache` 與 `ipfs`）編譯所有工作區 crate。

所有使用者可見的能力——包含內建的 SMT 引擎（`verum_smt`）、內嵌 LLVM AOT 程式碼產生（`embedded-aot`）與內嵌 Verum Studio（`embedded-studio`）——預設皆為開啟（ON）。若省略 `embedded-aot` 或 `embedded-studio`，建置出的 CLI 將不含內建 AOT 編譯或 Studio，若仍需使用這些功能則需要搭配同級的 `verum-aot` / `verum-studio` 執行檔。

除了只需一次的 LLVM 建置外，Rust 工作區本身的編譯約需 **10–25 分鐘**。後續建置會重用未變更的相依項目。對編譯器或標準程式庫的修改可能會觸發內嵌標準程式庫封存檔的重建，因此增量建置仍可能需要相當時間。

### 4. 驗證 {#4-verify}

```bash
verum --version
verum info --all
```

檢查 `verum info --all` 是否印出已連結的 LLVM 23.1.8 版本與元件摘要。

### 自訂 Cargo 功能建置 {#custom-cargo-feature-builds}

`verum_cli` 定義了 `default = ["runtime", "embedded-aot", "embedded-studio"]`，其中 `runtime` 會啟用 `parallel-compilation`、`incremental`、`profiling`、`verification`、`distributed-cache`、`redis-cache` 與 `ipfs`。形式化驗證引擎（`verum_smt`）是 `verum_cli` 的無條件相依項目，而 LLVM AOT 程式碼產生（`verum_codegen`、`verum_llvm`、`verum_llvm_sys`、`verum_compiler/aot`）則置於選用功能 `embedded-aot` 之後，Verum Studio（`verum_workbench`）則置於選用功能 `embedded-studio` 之後。省略 `embedded-aot` 或 `embedded-studio` 會建置出不含內建 AOT 編譯或 Studio 的 CLI（若使用這些工作流程，將需要同級的 `verum-aot` / `verum-studio` 執行檔）。

若要在保留內建 AOT 程式碼產生與 Studio 的同時省略選用的分散式快取、Redis 與 IPFS 功能，請傳入 `--no-default-features` 並精確啟用所需功能：

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

若刻意想建置不含 LLVM 的純直譯器主機端 CLI，可省略 `embedded-aot`；若保留 `embedded-aot` 並想略過樹內 LLVM 建置，則可將 `VERUM_LLVM_DIR` 指向預先建置的 LLVM 23.1.8 安裝目錄。

## 選擇發布版本 {#versioned-releases-once-tagged}

開啟 [Verum releases](https://github.com/verum-lang/verum/releases) 頁面並選擇固定版本，例如 `vX.Y.Z`。帶有 `-rc.1` 等後綴的標籤代表預發布版（prerelease）。`dev` 建置會隨時間變動；若要可重現的安裝，請記錄確切的標籤、目標三元組與封存檔總和檢查碼。

當發布版本包含 `downloads.json` 時，請確認 `channel` 為 `stable` 且 `tag` 與所選版本相符。在 `downloads` 中選擇符合你作業系統與 CPU 的項目。即使在穩定版中，標記為 `experimental: true` 的項目仍屬於實驗性支援。

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

下載 `filename` 所指定的檔案，並在解壓縮前將其 SHA-256 與 `sha256` 或 `SHA256SUMS` 進行比對。`stdlib_sha256` 用於識別內嵌於執行檔中的標準程式庫。套件報告 `<filename>.stdlib.json` 記錄了封存檔檢查結果、指令碼執行結果以及無效指令碼的診斷資訊。

## 驗證安裝 {#verify-the-install}

將目前 `PATH` 上的版本與你解壓縮後核對的版本進行比對。`verum info --all` 會列出編譯器元件、啟用功能與已連結的 LLVM 版本。若只需要精簡報告，可為 `verum info` 加上 `--features` 或 `--llvm`。

```bash
verum --version
verum info --all
```

### 檢查安裝健康狀態 {#check-installation-health}

在專案目錄中執行 `verum doctor`。它會檢查安裝狀態、快取、內容儲存區與權限語法。它只會讀取目前目錄下的 `verum.lock`；若該檔案不存在，`project_lockfile` 會回報通過並附註已略過該項檢查。

```bash
verum doctor
verum doctor --json --strict
```

在 CI 環境中，可逐行解析輸出（每行一個 JSON 物件）。每項檢查都包含 `id`、`status` 與 `summary`，並可能附帶 `hint`。像無法讀取鎖定檔案這類警告通常會回傳結束代碼 `0`，加上 `--strict` 則會變為 `1`。檢查失敗在任何模式下皆回傳 `2`。

[CLI 健康檢查與診斷](/zh-tw/docs/tooling/cli#health-diagnostics-verum-doctor)

### 診斷驗證堆疊 {#diagnose-the-verification-stack}

執行 `verum smt-info` 以檢視可用的引擎、能力與策略。`verum smt-info --json` 會回傳單一 JSON 物件。在排查缺少功能前，請先檢查 `engines` 與 `capabilities`。此報告不會檢查專案的證明或顯示專案的逾時設定。

```bash
verum smt-info
verum smt-info --json
```

## Shell 自動補全 {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — install once into any directory on $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` 接受 `bash`、`zsh`、`fish`、`powershell` 與 `elvish`。執行 `verum completions --help` 可查看你所安裝的二進位檔支援哪些選項。

## 交叉編譯 Verum 程式 {#cross-compiling-verum-programs}

在專案中，`--target`、`--target-cpu` 和 `--target-features` 分別覆寫 `[llvm]` 中的對應欄位。`[cross_compile]` 不負責選擇目標、sysroot 或連結器。

使用 `--emit-obj` 可在連結前檢查可重定位目的檔。WASI 範例只產生目的檔。若要產生可執行的模組，還需要另外連結合適的啟動程式碼。

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

裸機靜態 ELF 需要開發板專用的連結指令碼與啟動目的檔。參閱[交叉編譯](/zh-tw/docs/tooling/build-system#cross-compilation)。

## 專案資訊檔（`verum.toml`） {#project-manifest-verum-toml}

專案使用 `verum.toml` 資訊檔（在區分大小寫的檔案系統上亦接受大寫開頭的 `Verum.toml`）。頂層區段是 `[cog]`，而非 `[verum]`：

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
default_strategy = "static"      # runtime | static | fast | complexity_typed | formal | proof | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
# target_triple = "riscv32-unknown-elf"
# target_cpu = "generic-rv32"
# target_features = "+m,+c"

[profile.release]
# opt_level = 3
# verification = "runtime"
```

其他作用中區段包括 `[dev_dependencies]`、`[build_dependencies]`、`[features]`、`[profile]`、`[workspace]`、`[lsp]`、`[registry]`、`[linker]`（包含 `[linker].lto = "thin" | "full"`）、`[types]`、`[runtime]`、`[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]` 與 `[debug]`。只需要填寫你要覆寫的欄位即可；其餘皆有內建預設值。

資訊檔剖析器亦接受 `[optimization]`、`[lto]`、`[pgo]`、`[cross_compile]`，以及前瞻性的 `[build]` 鍵（`target`、`opt_level`、`incremental`、`lto`、`codegen_units`、`panic`），這些項目目前在程式碼產生階段並不生效——請使用 `[profile.*]`、`[llvm].target_triple`（或 CLI `--target`）與 `[linker].lto` 來控制實際生效的最佳化、目標與 LTO 設定。在 `[build]` 之中，`strict_codegen` 與 `windows_subsystem` 已實際接入建置管線。

不支援在 `verum.toml` 中鎖定特定的 `verum` 工具鏈版本——請改在安裝層級固定二進位檔版本。

## IDE 整合 {#ide-integration}

### VS Code {#vs-code}

從 Marketplace 安裝 [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)，或在終端機中執行以下指令。此擴充功能需要 VS Code 1.150 或更新版本。

```bash
code --install-extension MaximSereda.verum-vscode
```

擴充功能會自動偵測 `$PATH` 上的 `verum`，並在開啟任何 `.vr` 檔案時啟動 `verum lsp`。完整功能清單、命令、組態與疑難排解請參閱 **[VS Code 擴充功能](/zh-tw/docs/tooling/vscode-extension)**。

### Neovim（nvim-lspconfig） {#neovim-nvim-lspconfig}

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

### Emacs（lsp-mode） {#emacs-lsp-mode}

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

## 解除安裝 {#uninstall}

若為封存檔安裝，請從 `PATH` 移除 `verum-bin` 的路徑，並在刪除該資料夾前確認裡面只包含解壓縮出來的檔案。若為 Cargo 安裝，請執行 `cargo uninstall verum_cli`。若你是手動複製二進位檔，請確認其路徑並僅移除該複本。

移除編譯器後，使用者目錄 `~/.verum/` 仍會保留。其中可能包含設定檔、簽署金鑰、驗證統計資料、快取（包含已編譯的指令碼執行檔），以及透過 `verum stdlib install` 安裝的選用標準程式庫原始碼 SDK。刪除該目錄前請先備份任何需要的設定或金鑰。專案原始碼檔案皆位於各自獨立的目錄中。

## 疑難排解 {#troubleshooting}

### 發布封存檔 URL 回傳 `404: Not Found` {#404-not-found-on-the-release-archive-url}

請在[發布頁面](https://github.com/verum-lang/verum/releases)確認確切的標籤與檔名。即使標籤存在，特定平台的封存檔仍可能缺席。若不支援你的平台，請改為[從原始碼建置](#build-from-source)。

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

儲存庫的 `rust-toolchain.toml` 鎖定了 nightly 頻道，`rustup` 會在首次建置時嘗試下載它。如果下載失敗：

* 確認已安裝 `rustup`（`rustup --version`）。
* 確認 `rustup` 可以連線至 `https://static.rust-lang.org`（檢查代理伺服器或公司防火牆限制）。
* 嘗試手動安裝：`rustup toolchain install nightly`。

### 原生建置在中途失敗 {#native-build-fails-partway-through}

第一次執行 `cargo build` 時會自動執行樹內 LLVM 建置。若建置失敗，通常代表缺少先決條件而非 Verum 本身的錯誤。常見失敗與對應安裝項目：

* `cmake: command not found` — 依照步驟 1 的各平台說明安裝 CMake（3.20+）。
* `ninja: command not found` — 安裝 Ninja（或改用 `gmake` / `make`；CMake 會自動退回）。
* `c++: command not found` / `error: invalid C++ compiler` — 安裝該平台的 C++ 工具鏈（Debian 系列為 `build-essential`、macOS 為 `xcode-select --install`、Windows MSYS2 為 `mingw-w64-x86_64-gcc`）。
* `No space left on device` — LLVM 建置約需 ~50 GB 暫存磁碟空間；請清理 `target/` 與 `llvm/build/` 並釋放空間。
* 建置在連結階段遭 OOM killer 終止 — 在執行 `cargo build` 前設定 `CMAKE_BUILD_PARALLEL_LEVEL=2`（或更低），以限制平行連結步驟的記憶體用量。

若 LLVM 已完成安裝但建置仍回報錯誤：

```bash
ls llvm/install/bin/llvm-config   # should exist
```

自動建置後若缺少 `llvm-config`，代表指令碼提前結束。請檢查 `llvm/build.log` 找出原因，修正後重新執行 `cargo build`；建置會從中斷處繼續。

### 將建置指向預先建置的 LLVM {#pointing-the-build-at-a-prebuilt-llvm}

如果你已有相容於 Verum 的 LLVM 23.1.8 目錄樹（符合 `llvm/llvm.toml` 的 project / target / `MinSizeRel` 組態），可透過匯出 `VERUM_LLVM_DIR` 略過自動建置：

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

請將 `VERUM_LLVM_DIR` 設為絕對安裝路徑，並確認該目錄下的 `bin/llvm-config --version` 嚴格輸出 `23.1.8`。標頭檔、靜態程式庫與工具必須來自同一份發布版。針對外部 bitcode 管線，可使用 `VERUM_LLVM_BIN_DIR` 指定包含對應 `llvm-link`、`opt` 與 `llc` 的獨立目錄。

### Linux：`GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

此錯誤源自所下載主機執行檔的相依性。請使用 `readelf --version-info` 與 `readelf -d` 檢查該實際資產；所有滾動建置並無統一固定的最低 glibc 版本。請改用相容的主機建置，或使用你系統的工具鏈[從原始碼建置](#build-from-source)。目前的發布矩陣僅提供 GNU/Linux 三元組，並無獨立的 musl 資產。主機 CLI 允許相依 libc，但其符號版本必須符合宣告的作業系統基準版本。這與[產生 AOT 程式的嚴格無 libc 要求](/zh-tw/docs/architecture/no-libc-architecture)屬於不同規範。

### macOS：「無法打開，因為無法驗證開發者」 {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

請保持 Gatekeeper 開啟。若 macOS 無法驗證開發者，請參閱 [Apple 官方指引](https://support.apple.com/en-us/102445)。若你無法確認檔案來源，請勿開啟該二進位檔，改為[從原始碼建置](#build-from-source)。

### `verum: command not found` {#verum-command-not-found}

請先用 `./verum-bin/verum --version`（或在 PowerShell 中用 `.\verum-bin\verum.exe --version`）測試本機執行檔。若能正常執行，請檢查你的 [PATH](#staying-current)。

### SMT 驗證逾時 {#smt-verification-times-out}

在資訊檔中調高每個義務的逾時時間：

```toml
[verify]
solver_timeout_ms = 10000
```

傳入較高的 CLI 逾時秒數（`verum verify --timeout 180`，預設為 `120` 秒），或針對單一函式標註 `timeout`（單位為毫秒）：

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### 公司代理伺服器阻擋下載 {#corporate-proxy-blocks-the-download}

`curl` 支援 `https_proxy` / `HTTPS_PROXY`：

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

`cargo` 與 `rustup` 亦同——兩者在抓取 crate 與工具鏈時都會遵循標準的 `HTTPS_PROXY` 環境變數。

## 下一步 {#next-steps}

- **[Hello, World](/zh-tw/docs/getting-started/hello-world)** — 撰寫並執行你的第一個程式。
- **[心智模型與語言對照表](/zh-tw/docs/getting-started/mental-model)** — 從 Rust、TypeScript、Go 與 C++ 轉來的並列語法對照，以及五個核心典範轉移。
- **[語言導覽](/zh-tw/docs/getting-started/tour)** — 在脈絡中認識主要語言特性。
- **[專案結構](/zh-tw/docs/getting-started/project-structure)** — `verum.toml`、模組、cog 套件、工作區配置。
- **[CLI 參考](/zh-tw/docs/reference/cli-commands)** — 每個實際支援的子命令與旗標。
