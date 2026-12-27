---
sidebar_position: 2
title: 建置系統
description: "Verum 文件：建置系統。"
locale: "zh-tw"
canonicalId: "tooling/build-system"
canonicalSha256: "f5e0b6fc763e98c9"
slug: "/zh-tw/docs/tooling/build-system"
---

# 建置系統 {#build-system}

`verum build` 會以增量與平行方式執行完整的編譯管線
（參閱[架構](/zh-tw/docs/architecture/compilation-pipeline)）。

## 快速開始 {#quick-start}

在 `verum run --interp` 或 `verum build` 下驗證一個包含編譯期常數（`const`）與原始碼中繼資料（`@file()`）的極簡獨立模組：

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## 設定檔 {#profiles}

三個內建設定檔：

- **`dev`**（預設）— 快速編譯、包含除錯資訊、啟用 CBGR（基於權能與世代的參考）、`@verify(runtime)`。
- **`release`** — LLVM `-O3`、LTO、積極的 CBGR 提升（`cbgr_checks = "optimized"`）。
- **`bench`** — release 最佳化，同時保留除錯符號以便效能剖析。

### 設定檔比較 {#profile-comparison}

| 設定檔 | 呼叫方式 | 最佳化 | 除錯資訊 | CBGR 與驗證預設值 |
|---|---|---|---|---|
| `dev` | `verum build` | 快速編譯（`opt_level = 0`） | 啟用 | 完整 CBGR 檢查、`@verify(runtime)` |
| `release` | `verum build --release` | `-O3` + LTO | 停用 | 逃逸提升 CBGR（`optimized`） |
| `bench` | `verum bench` | `-O3` | 啟用（供效能剖析器使用） | Release 最佳化並保留符號表 |

關於完整的資訊清單結構描述（`[profile.*]`、`[linker]`、`[runtime]`、`[verify]`），請參閱 **[`verum.toml` 參考](/zh-tw/docs/reference/verum-toml)**。

在 `verum.toml` 中自訂（來自 `Profile` 的 `[profile.<name>]` 欄位）：

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
lto           = true           # true | false
codegen_units = 1              # fewer = better optimisation, slower compile
debug         = false
incremental   = false          # force clean build per change
cbgr_checks   = "optimized"    # all | optimized | proven | audit-points

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

## 增量編譯 {#incremental-compilation}

以來源與相依性雜湊為鍵的逐函式指紋。修改 `src/lib.vr` 時，
只會使實際變更的函式及其遞移下游失效。儲存於 `target/.verum-cache/`。

在 50 K-LOC 專案中修改一行後的典型重建時間：約 200 ms。

## 平行化 {#parallelism}

- **推論**：透過 `rayon` 逐模組平行執行。
- **MIR 最佳化**：逐函式平行執行。
- **程式碼產生**：逐轉譯單元平行執行，可透過 `codegen-units` 設定。
- **SMT 驗證**：逐驗證義務平行執行，共用快取。

`verum build -j 16` 可明確設定平行度層級。

## 交叉編譯 {#cross-compilation}

`--target <triple>` 指定程式碼產生的目標平台，優先於 `Verum.toml` 中的 `[llvm].target_triple`。兩者都省略時使用主機平台。僅設定 `[linker].target` 無法變更程式碼產生的目標。產生可執行檔還需要連結器支援該目標。若要檢視程式碼或使用開發板廠商的連結器，可讓建置在連結前結束。

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

若要用 `verum build --target thumbv7em-none-eabi` 連結靜態 ELF 韌體映像檔，請在 `Verum.toml` 中指定開發板所需的兩個檔案。相對路徑以資訊清單所在目錄為基準。

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` 定義記憶體配置。可重定位目的檔 `startup.o` 必須符合目標平台、匯出重設處理常式，並在可執行區段中參照 `verum_main`。透過 `entry_point` 指定該處理常式，或在指令碼中使用 `ENTRY(Reset_Handler)`。對於 Thumb，進入點位址的第 0 位元必須為 1。

使用內建的 ELF 連結器 LLD，並取消設定環境變數 `VERUM_USE_SYSTEM_LINKER`。請勿指定程式庫、搜尋路徑、匯出符號、`extra_flags`、連結時間最佳化（LTO）或 `--strip`。連結時會檢查 ELF 結構。請在開發板上測試啟動和記憶體初始化。

[安裝 → 交叉編譯 Verum 程式](/zh-tw/docs/getting-started/installation#cross-compiling-verum-programs)

## 建置指令碼 — 刻意不提供 {#build-scripts-there-are-none-on-purpose}

Verum 沒有 `build.vr`，也沒有建置指令碼階段。建置指令碼本質上是
型別檢查器看不見的第二支程式，只能透過 stdout 慣例與建置系統溝通；
它通常用來處理的兩件事，在這裡是一等語言建構。

**原生程式庫**直接在使用處宣告，連結指令會直接從宣告推導而出：

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**編譯期資產讀取與程式碼產生**由 `meta` 函式負責，它們會在編譯期間執行，
並像其他函式一樣接受型別檢查。`BuildAssets` 為唯讀且受限於專案目錄內；
`CompileDiag` 則將缺少的輸入轉化為真正的診斷訊息，而非失敗的處理程序：

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

參閱 [meta/staging](/zh-tw/docs/language/meta/staging) 以了解 `meta` 函式何時執行，
以及 [meta/token-api](/zh-tw/docs/language/meta/token-api) 以了解如何產生程式碼而非讀取資料。

## 功能旗標 {#features}

類似 Cargo 風格的功能旗標（feature flags）：

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## 連結 {#linking}

CLI 旗標處理常見情境；`[linker]` 資訊清單區段則涵蓋各平台的覆寫設定。

**快速切換**（與 CLI 旗標一對一對應）：

```bash
verum build --lto thin            # link-time optimisation
verum build --lto full            # max wins, longer link
verum build --static-link         # request static linking; inspect the output
verum build --strip               # strip all symbols
verum build --strip-debug         # strip only debug info, keep names
```

**資訊清單區段**：

```toml
[linker]
# Global defaults
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Per-platform overrides — merged with the global defaults on the
# matching target.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

明確要求的外部程式庫仍會是該程式的相依性。
無論是 `--static-link` 或靜態包含外部程式庫，都無法證明符合
[無 libc 一致性](/zh-tw/docs/architecture/no-libc-architecture)。

設定檔範圍的覆寫（正式環境最佳化僅在 `release` 中生效）：

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

給定建置的優先順序：`CLI 旗標 > [profile.<active>.linker] >
[linker.<os>] > [linker] > 預設值`。

## 輸出中間產物 {#emitting-intermediate-artefacts}

當您需要逐步檢視編譯器的輸出時：

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (LLVM IR, human-readable)
verum build --emit-bc       # → *.bc    (LLVM bitcode, for external LTO)
verum build --emit-types    # → source-adjacent *.vtyp (restricted type snapshot)
verum build --emit-vbc      # → *.vbc.txt (VBC disassembly)
verum build --keep-temps    # don't delete scratch files after build
```

省略 `-o` 或 `--output` 時，單檔建置會在原始碼檔旁產生 `.o` 或 `.s`。對於專案，`--emit-obj` 產生 `target/debug/<cog>.o` 或 `target/release/<cog>.o`，`--emit-asm` 則在與 `src/` 目錄同層的位置產生 `src.s`。

`--emit-obj` 和 `--emit-asm` 都會讓建置在連結前結束。請分開使用 `--emit-obj` 與 `--emit-asm`、`--emit-llvm`、`--emit-bc`、`--emit-vbc`。指定 `--emit-llvm` 或 `--emit-bc` 後，建置仍可能繼續執行連結。

`--emit-types` 會在輸入原始碼旁匯出一個選用的 `.vtyp` 快照。
其原始碼擷取器支援一組受限的明確型別標註。對於無法保留的契約，
它會回報錯誤，包括泛型或依賴上下文的宣告、推論的回傳型別，以及匯入宣告的識別身分。
隱含的 prelude 也屬於匯入，因此使用它的普通模組目前尚未受此匯出器支援。
匯出錯誤不得被視為成功的快照。標準程式庫 VBC 封存檔與其型別檢查中繼資料
使用獨立的格式。

## 降級即為建置錯誤 {#degradation-is-a-build-error}

當編譯器無法妥善完成某項工作時，它會選擇停止，而不是產出能連結成功卻表現異常的產物。
兩個例子：單態化失敗會讓泛型呼叫點解析到被抹除的主體，而簽章衝突則會留下
有宣告卻無主體的函式——二進位檔能連結通過，但呼叫時只會讀到垃圾值。
兩者都會使建置失敗，且錯誤訊息會指出確切位置。

如果您需要較寬容的舊版行為——例如對上游變更進行二分除錯（bisect），
或交付一個已知且可接受某處降級的建置版本——請明確要求：

```bash
verum build --lenient          # degraded sites warn instead of failing
```

此旗標為整個行程層級且需刻意啟用：優先修復所回報的位置，
僅在您確定這一次可以接受降級時才保留使用 `--lenient`。

## 輸出目錄 {#output}

```
target/
├── debug/
│   ├── myprog            # executable (or myprog.cog for a library)
│   ├── myprog.vbc        # bytecode
│   └── deps/             # dependency artefacts
├── release/
│   └── myprog            # LTO'd, stripped
├── bench/drivers/        # `verum bench --aot` synthesised drivers
├── test/                 # per-test binaries + coverage profraw
│   ├── pbt-regressions.json  # PBT regression database
│   └── coverage/
└── .verum-cache/         # incremental fingerprints
```

## `cargo` 風格的工作區 {#cargo-like-workspace}

```toml
# verum.toml at workspace root
[workspace]
members = ["core", "api", "cli", "tools/*"]
default-members = ["api", "cli"]

[workspace.dependencies]
serde = "1.4"
```

工作區成員共用同一個鎖定檔案；共同的相依性共用版本。

## 延伸閱讀 {#see-also}

- **[Cog 套件](/zh-tw/docs/tooling/cog-packages)** — 套件散布。
- **[verum.toml 參考](/zh-tw/docs/reference/verum-toml)** — 資訊清單結構描述。
- **[架構 → 編譯管線](/zh-tw/docs/architecture/compilation-pipeline)**
  — `verum build` 實際執行的步驟。
