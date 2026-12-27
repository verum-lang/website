---
sidebar_position: 7
title: "無 libc（No-libc）—— 承重級架構不變量"
description: "橫跨所有層級的原始碼層級無 C/C++ 中介層規則、所產生 AOT 程式的嚴格無 libc 契約、可攜式主機 CLI 需求、其餘檢查與產出物驗證。"
locale: "zh-tw"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/zh-tw/docs/architecture/no-libc-architecture"
---

# 無 libc 架構 {#no-libc-architecture}

**狀態：適用兩項各自獨立的架構邊界 —— 橫跨所有層級的原始碼層級無 C/C++ 中介層規則，以及針對所產生 AOT 程式的嚴格無 libc 相依性契約。
主機 CLI 另有獨立的作業系統相容性與封裝需求。**

## 快速開始 {#quick-start}

執行直接透過 VBC intrinsic 降階的純 Verum 位元組處理，完全不使用專案撰寫的 C/C++ 墊片或 libc 呼叫：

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

## 原始碼層級邊界（所有層級） {#source-level-boundary-all-tiers}

語言與標準程式庫原語皆實作為 **VBC（Verum 位元組碼）intrinsic**。
Intrinsic 登錄表擁有其識別；
直譯器（Tier 0）直接執行其 VBC 操作，而原生後端（Tier 1）則將該 VBC 操作直接降階為目標機器指令或 LLVM IR。

**任何層級皆不得使用專案自行撰寫的 C/C++ 中介層來實作 Verum 操作。**
將 C/C++ 墊片（shim）編譯為目的檔或 LLVM bitcode、將其嵌入 Rust 中或進行靜態連結，同樣都在禁止之列。
不帶動態 libc 匯入的靜態執行檔，並不足以作為已遵守此原始碼邊界的證據。
編譯器主機端對 LLVM、LLD 與 TableGen 的繫結，以及獨立的基準測試基線，屬於主機工具鏈與量測基礎設施 —— 並非 Verum 操作的實作。
關於 VBC intrinsic 分派、回傳參考與 FFI 位元組緩衝區契約，請參閱 **[Intrinsic、值複製與 ABI 契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts)**。

## 二進位與執行期邊界 {#binary-and-runtime-boundaries}

Verum 產生的 **AOT 程式**（Tier 1），包括其輸出的執行期、程式庫與目的檔，皆必須遵守下述無 libc 邊界。
在 macOS 上，Apple 所支援的 `libSystem.B.dylib` ABI 是已記錄在案的平台例外。

**`verum` CLI 與 VBC 直譯器**（Tier 0）可以使用 libc 與其他基線系統程式庫。
它們必須能在每個已記錄受支援目標作業系統的乾淨安裝環境中執行，無需額外單獨安裝第三方程式庫。
這代表必須定義並測試作業系統基線，而非假設建置機器上的每一個程式庫都存在於使用者的系統中。
出現 Homebrew OpenSSL 路徑屬於封裝缺陷；主機工具使用 libc 則不構成 AOT 無 libc 違規。

建置編譯器本身另外需要已記錄的 Rust/C++/LLVM 主機工具鏈。
建置先決條件、CLI 部署相依性與所產生程式的相依性是三項各自獨立的檢查。
單一檔案下載成功，或在建置主機上成功執行 `--version`，對乾淨的目標機器而言皆無法證明其中任何一項。

直譯器處理常式與 AOT 降階必須實作相同的語言與平台操作契約。
允許在 Tier 0 使用基線作業系統程式庫，並不允許主機 libc 呼叫洩漏至產生的 AOT 程式碼中。

## 1. 各平台替換策略 {#1-per-platform-replacement-strategy}

| AOT 目標平台 | 規定的產生執行期邊界 |
|--------|---------------------------|
| Linux | 直接核心系統呼叫（syscall）：x86_64 上使用 `syscall`，aarch64 上使用 `svc #0`；不使用 glibc 或 musl。 |
| macOS | Apple 所支援的 `libSystem.B.dylib` ABI，包括其作業系統與執行緒進入點。 |
| Windows | `kernel32.dll` + `ntdll.dll`；不使用 MSVC CRT 或 UCRT。 |
| FreeBSD | 直接核心系統呼叫。 |
| Embedded | 裸機（bare-metal）設施；無作業系統執行期。 |

macOS 使用受支援的系統程式庫 ABI，而非仰賴不穩定的直接系統呼叫介面。
Windows 使用宣告的 DLL 邊界。
GPU 框架與應用程式請求的外來程式庫（foreign libraries）會引入額外相依性，必須另外揭露並稽核。
WASM-WASI 程式使用其主機的 WASI 匯入；那是另一套獨立的執行期邊界，不能宣稱為獨立原生執行檔。

## 2. 為何這很重要 {#2-why-this-matters}

AOT 契約使作業系統存取與執行期相依性變得明確。
在 Linux 上，滿足此契約可移除對發行版 libc 版本的相依；核心功能與目標架構仍會限制相容性。
這同時也使執行期實作可供檢視。
無論是此設計本身或缺少連結程式庫，都不足以證明特定程式的安全性或效能。

## 3. 這排除了什麼 {#3-what-this-rules-out}

下列項目是針對合規產生 AOT 執行期的要求，而非對目前每條實作路徑的描述，亦非禁止主機 CLI 使用 libc：

- 檔案、網路、時間與程序操作必須使用上述目標邊界。
  不得以 `open`、`socket`、`clock_gettime` 與 `__errno_location` 等 Linux libc 包裝函式取代直接系統呼叫。
- 記憶體配置必須使用 Verum 自身的配置器與作業系統映射原語，而非來自 C 執行期的 `malloc`、`calloc`、`realloc` 或 `free`。
- 位元組與字串操作必須使用內部實作或適當的 LLVM intrinsic。
  LLVM 可能會將 intrinsic 降階為程式庫呼叫，因此最終目的檔與連結結果仍需接受檢查。
- 數字格式化與剖析必須使用內部實作，而非 libc 的 `printf`、`snprintf`、`strtol` 或 `strtod`。
- 執行緒處理必須遵循平台邊界。
  Linux 不得相依於 `pthread`；macOS 的 pthread 進入點屬於允許的 libSystem 邊界一部分。
  Windows 使用其作業系統 API。
- 錯誤處理必須遵循目標 ABI：例如，Linux 系統呼叫結果會攜帶負的 errno 值；macOS 可使用 libSystem 的 `__error`。

## 4. 目標三元組紀律 {#4-the-target-triple-discipline}

產生程式碼中依平台而異的決策 —— 系統呼叫編號、結構佈局、errno 進入點與呼叫慣例 —— 都必須讀取**目標（target）**三元組。
主機端的 `#[cfg(target_os = "...")]` 判斷不能用來代替所請求的目標平台。

`crates/verum_codegen/src/llvm/target_triple.rs` 提供典範的 Linux / Darwin / Windows 與架構述詞。
連結組態、進入點與目標程式庫都必須與該同一個目標一致。

## 5. 驗證程序 {#5-verification-procedure}

請以**不同的準則**稽核確切的 CLI 下載產出與確切的產生程式。
記錄其目標平台、建置組態與總和檢查碼（checksum）。
例如：

```bash
# Linux: inspect without executing the binary.
readelf -l ./verum          # program interpreter, if present
readelf -d ./verum          # NEEDED shared libraries, if present
readelf --version-info ./verum
nm -u ./verum               # undefined symbols; also inspect emitted objects

# Repeat for the program produced by verum build.
readelf -l ./program
readelf -d ./program

# macOS: imported libraries and frameworks.
otool -L ./verum
otool -L ./program

# Windows: imported DLLs.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

對於**所產生的 Linux AOT 程式**，必須拒絕 glibc/musl 以及非預期的執行期程式庫。
若要宣稱**完全靜態 ELF**，還必須檢查其不含程式直譯器（program interpreter）且無任何動態程式庫相依性；單純靜態連結並不能排除靜態連結進來的 libc。
因此也必須檢查符號表與連結輸入。
對於所產生的 macOS 與 Windows 程式，請將匯入項目與 AOT 平台邊界及任何明確請求的功能程式庫進行比對。

對於**主機 CLI**，請將匯入項目與符號版本與乾淨的受支援作業系統安裝環境進行比對，然後在該基線上執行相容性測試。
Linux 的 glibc 符號需求屬於相容性限制，而非 CLI 無 libc 違規。
不得假設每台安裝機器上都存在 OpenSSL、C++ 執行期程式庫與 Windows CRT 元件；請在既定基線上驗證可用性，並封裝或移除缺少的相依性。
無 libc AOT 冒煙檢查無法取代這項乾淨主機測試。

`scripts/ci/check_no_libc_link.sh` 會在獨立的暫存工作區中建置**所產生的 AOT 冒煙程式**，或透過 `--artifact PATH` 檢查既有的執行檔。
檢查工具會依產出物本身格式選擇 ELF、Mach-O 或 PE，獨立於主機平台之外。
未知匯入、缺少工具、檢查失敗、格式錯誤的輸出與不支援的格式皆會產生非成功結果。
Linux 控制組不允許任何動態執行期或使用者空間載入器；macOS 控制組僅允許 libSystem；Windows 控制組僅允許 kernel32/ntdll，且同時檢查延遲匯入（delayed imports）。
明確的應用程式 FFI 或權能程式庫需要另外稽核。

迴歸測試涵蓋相依性判斷與冒煙測試隔離。
對真實 ELF、PE 與 Mach-O 主機 CLI 產出物的檢查已依 AOT 政策拒絕其相依性；所產生的 Darwin 控制組則通過檢查。
相依性檢查不會執行該產出物。
這些檢查無法證實不存在靜態 libc、完整的執行期涵蓋範圍，或 Linux/Windows 實際執行狀況。
主機 CLI 相容性仍屬於另一項獨立的發行需求。

## 6. 實作與其餘檢查 {#6-implementation-and-remaining-checks}

Linux AOT 程式碼產生透過直接降階為目標感知的 LLVM IR 與 Linux 系統呼叫，消除了多項歷史上的 libc 洩漏：

- **Errno 與程序／執行緒識別**：Linux AOT 避開 glibc 的 `__errno_location`、`getpid` 與 `gettid`，直接從負的 Linux 系統呼叫回傳值推導 errno，並直接發出 `SYS_getpid` / `SYS_gettid`。
- **數學與記憶體原語**：浮點數餘數（`fmod`）與大量記憶體／字串常式（`memcpy`、`strlen`）使用自有的內聯降階或目標安全的 LLVM intrinsic，而非匯入 libc 符號。
- **目標三元組紀律**：整個 `verum_codegen` 中依平台而異的降階決策皆透過 `crates/verum_codegen/src/llvm/target_triple.rs` 讀取 `module.get_triple()`，消除了交叉編譯期間主機端 `#[cfg(target_os = "...")]` 的洩漏。
- **數字格式化**：一般整數與 `Float` 列印使用自有的格式化器與共用的目標感知寫入器。
  聚焦型產生程式碼檢查涵蓋混合輸出順序、極小與極大有限 `f64` 值、帶正負號的零、部分寫入以及目標匯入。

這些檢查涵蓋原始碼降階、LLVM/JIT 執行與輸出的目的檔；完整的 CLI 執行與目標系統驗收仍屬獨立項目。

下列項目仍需產生 AOT 驗收測試：

| 層面 | 目前限制 |
|---------|--------------------|
| 數字格式化 | 預設的 f64 列印與浮點數轉文字使用共用的自有格式化器。明確精度、僅限原始碼的轉換與其餘呈現模式需要獨立的語意檢查。成功的格式化檢查並不保證所有輸出或連結器路徑皆已通過驗證。 |
| 連結器備援 | 位於 `crates/verum_codegen/src/link.rs` 的 `NoLibcConfig::nostdlib_cc_driver_enabled` 預設為停用（可透過 `VERUM_NOSTDLIB_CC_DRIVER` 選擇啟用）。因此編譯器驅動程式備援路徑仍可能為所產生的程式加入預設執行期程式庫。原始碼中存在無 libc 組態，並不代表每一次最終連結都使用了它。 |

標準程式庫終端機路徑（`core/term/raw/termios.vr` 與 `core/term/event/source.vr`）不含任何 `@ffi("libc")` 宣告：
Linux 終端機控制使用直接 `ioctl` 系統呼叫（`core.sys.linux.syscall`），macOS 使用已記錄的 `libSystem` 邊界（`core.sys.darwin.libsystem`），而就緒狀態輪詢（readiness polling）則經由 `core.sys.common` 與 Windows `kernel32.dll` 路由。

下列主機層面適用的是**獨立的可攜性需求**，而非一概禁止使用 libc：

| 主機層面 | 必須檢查的項目 |
|--------------|----------------------|
| 隨附 CLI | 建置工作流程會對 `--version` 進行冒煙測試，並檢查封裝執行檔是否帶有外部 Git/OpenSSL 相依性。該檢查並未認證 Linux 符號版本、Windows 執行期可用性或在乾淨作業系統上的執行狀況。[安裝](../getting-started/installation.md#what-the-verum-binary-itself-links-against) 連結了產出物檢查證據並說明所需的相容性檢查。 |
| 直譯器網路功能 | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` 使用 `std::net` 與 libc socket 操作。這些屬於允許的主機實作選擇，前提是符合受支援的作業系統基線並與 AOT 維持 API 一致性。 |
| 直譯器 FFI | `crates/verum_vbc/src/ffi/platform/linux.rs` 使用 libc 動態載入與記憶體映射函式。其主機相依性與明確請求的外來程式庫需要各自的部署檢查；不得讓它們成為隱含的 AOT 執行期相依性。 |

Linux 例外處理降階現已改用 LLVM SJLJ intrinsic；Darwin 則使用 libSystem 的 `_setjmp` / `longjmp`。
這消除了過去「Linux 主體必定呼叫 libc」的舊說法，但產出的產出物仍需要各自的連結與執行檢查。

單一 AOT 冒煙程式通過檢查，僅能證明該程式所受檢的邊界。
其他輸出路徑仍需各自的檢查與執行驗證。
完整的 AOT 無 libc 一致性尚未全部完成；CLI 可攜性則另外獨立驗證。

## 7. 負責人與機制 {#7-owner-and-mechanism}

程式碼產生與執行期維護者負責嚴格的產生 AOT 邊界與原始碼層級無 C/C++ 中介層不變量。
直譯器維護者必須跨層級維持語言與平台操作語意的一致性。
發行維護者則負責 CLI 與乾淨受支援作業系統基線之間的相容性。
審查時必須載明受影響的產出物並套用其對應檢查；AOT 違規與主機封裝缺陷必須保持各自可見，不可將兩項需求混為一談。

## 8. 交叉參考 {#8-cross-references}

- [Intrinsic、值複製與 ABI 契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts) —— VBC intrinsic 分派權威、回傳參考、值複製、FFI 位元組緩衝區與跨目標降階
- [標準程式庫 → Intrinsics](/zh-tw/docs/stdlib/intrinsics) —— 編譯器提供的 VBC intrinsic 介面
- [安裝與隨附二進位檔相依性](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [架構 → 編譯管線](./compilation-pipeline.md)
- [架構 → 程式碼產生](./codegen.md)
- [架構 → 執行期層級](./runtime-tiers.md)
- [驗證 → 程式碼產生證明](../verification/codegen-attestation.md)
