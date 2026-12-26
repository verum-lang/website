---
sidebar_position: 1
title: 參與貢獻
description: 如何提出變更建議、回報 Issue 以及提交 Pull Request。
locale: "zh-tw"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/zh-tw/docs/community/contributing"
---

# 參與 Verum 貢獻 {#contributing-to-verum}

感謝您願意伸出援手。Verum 專案仰賴各種規模的貢獻而成長——包括文件修正、錯誤回報、一致性測試、編譯器與標準程式庫實作，以及研究原型。

## 從何開始 {#where-to-start}

### 使用 Verum 時發現錯誤 {#using-verum-and-found-a-bug}

請在專案儲存庫建立 Issue，並附上以下資訊：

- `verum --version` 的輸出結果。
- 最小重現範例（盡可能控制在 20 行以內）。
- 預期結果與實際發生情況的對比。
- 建置指令、作業系統與 CPU 架構。

**若編譯器本身發生崩潰（panic 或 `segmentation fault`），**工具鏈已於 `~/.verum/crashes/` 寫入結構化報告。請使用下列指令附上該報告：

```bash
verum diagnose bundle --scrub-paths     # safe-to-share tar.gz
# or, if `gh` CLI is configured:
verum diagnose submit --dry-run         # preview, then drop --dry-run
```

該報告包含編譯器當時所處的階段、堆疊回溯（backtrace）、確切的指令，以及經過濾的環境變數（疑似機密的環境變數會自動遮罩；`--scrub-paths` 還會將 `$HOME` 替換為 `~`，並將使用者名稱替換為 `<user>`）。完整工作流程請參閱 **[工具鏈 → 崩潰診斷](/zh-tw/docs/tooling/diagnostics)**。

### 想建議新功能 {#want-to-suggest-a-feature}

小型新增功能：請建立 Issue 描述使用情境。

任何涉及語言表層語法、型別系統、驗證模型或標準程式庫 ABI 的變動：請先**提出 RFC**，以設計 Issue 或 Pull Request 的形式說明動機、文法影響、型別系統規則與替代方案。

RFC 在合併前會經過**兩週的意見徵詢期**。較大型的提案（如型別系統變更、驗證模型）可能需要更長時間。

### 想動手實作功能 {#want-to-implement-something}

1. **查看 [Issue 追蹤系統](https://github.com/verum-lang/verum/issues)** 了解進行中的工作，並與維護者討論優先順序。
2. **在開始前先於 Issue 中認領**——避免重複開發。
3. **盡早建立 Draft PR**——在標題標註「WIP」，推送初步實作，在打磨細節前先取得回饋。
4. 任何非微小的變更都必須附上**測試與文件**。

## 開發環境設定 {#development-setup}

前置需求：

- **Rust 工具鏈**：由 `rust-toolchain.toml` 鎖定版本（Rust 2024 edition；執行 `cargo` 時，`rustup` 會自動安裝鎖定的 nightly 通道）。
- **LLVM 23.1.8**：透過 `./llvm/build.sh` 在本機建置於 `llvm/install/`（`verum_llvm_sys` 與 `verum_codegen` 會連結至此版本）。
- 預設建置會從 `vendor/z3` 編譯 Z3 5.5.0。選用的 cvc5 後端則使用 cvc5 1.5.0。
- **主機作業系統**：原生支援 macOS 或 Linux；Windows 透過 MSVC 或 WSL2 支援。

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# Optional: if working on the cvc5 backend, also initialize its submodule:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # builds local LLVM 23.1.8 under llvm/install/
cargo build --release -p verum_cli
./target/release/verum --version
```

若要將 LLVM 原始碼、建置檔案與安裝檔保存在儲存庫外部，請在執行建置前將 `VERUM_LLVM_BUILD_ROOT` 設為一個絕對路徑目錄。變更 SDK 版本時請使用全新的目錄。

### 開發編譯器 {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

核心 crate 包含 `verum_common`、`verum_lexer`、`verum_fast_parser`、`verum_parser`、`verum_ast`、`verum_types`、`verum_cbgr`、`verum_smt`、`verum_kernel`、`verum_vbc`、`verum_codegen`、`verum_verification`、`verum_modules`、`verum_compiler`、`verum_cli`、`verum_lsp`、`verum_dap` 以及 `verum_workbench`。

完整的工作區架構圖以及各 crate 的職責，請參閱 [架構 → Crate 總覽](/zh-tw/docs/architecture/crate-map)。

### 開發標準程式庫與一致性測試套件 {#working-on-the-stdlib-and-conformance-suite}

標準程式庫原始碼位於 `core/`，其一致性測試套件則位於 `core-tests/` 與 `vcs/specs/`：

```bash
# Validate core/ stdlib contracts from the compiler test suite
cargo test -p verum_compiler --test core_stdlib_validation_test

# Run the Verum Conformance Suite (VCS)
cd vcs
make test-l0 test-l1
```

### 開發文件網站 {#working-on-the-docs-site}

公開文件位於獨立的 `website` 儲存庫，使用 Node 24 與 `pnpm` 搭配 **Omnitron Lumen** 與 **Prism** 建置：

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # Lumen dev server with live reload
pnpm check           # Lumen corpus, translation, and conformance gates
pnpm build           # Full verified production build
```

登錄檔設定與發布驗證關卡請參閱 `website` 儲存庫的 `README.md`。

## 程式碼規範 {#code-standards}

### Rust（編譯器程式碼） {#rust-compiler-code}

- **程式碼排版**：提交前請執行 `cargo fmt --all`。
- **警告與靜態檢查（Lint）**：`RUSTFLAGS="-D warnings" cargo build --workspace --locked` 與 `cargo clippy --workspace --all-targets` 必須零警告通過。
- **測試**：將測試置於 `tests/` 目錄中（不要使用行內 `#[cfg(test)]` 區塊）。每個新增的 `pub fn` 都必須撰寫 rustdoc 文件註解。
- **語意型別**：在面向 Verum 的邊界處請使用 `verum_common::{List, Text, Map, Set, Maybe, Shared}`，而非原生的 Rust 標準集合型別。
- **有界走訪**：請勿使用堆疊擴展程式庫或調高執行緒堆疊大小來規避深層遞迴；請使用明確的有界工作佇列與結構上有界的操作。
- **VBC（Verum 位元組碼）內建函式（Intrinsics）**：語言與標準程式庫原語必須實作為 VBC 內建函式，並直接在直譯器與原生後端中降階（lowering）——絕不透過專案自撰的 C/C++ 墊片（shim）。
- **Panic 規範**：程式庫 crate **絕不可**因使用者輸入而觸發 panic（請向上傳遞 `Result`）。執行檔 crate（`verum_cli`）可在發生無法復原的系統錯誤時回報清楚的錯誤訊息。
- **Unsafe**：每個 `unsafe` 區塊都必須附帶 `// SAFETY:` 註解，說明該不變量成立的理由。

### Verum（標準程式庫與測試） {#verum-stdlib-tests}

- **文法**：嚴格遵循 `grammar/verum.ebnf`（`type Name is ...`、`implement`、`mount`、`Heap`、`List`、`Text`、`f"..."`、`@macro(...)`，不使用 Rust 風格的 `!` 巨集語法）。
- 提交前執行 **`verum fmt`**。
- 必須通過 **`verum lint --deny-warnings`**。
- 凡是承載關鍵不變量之處，皆應使用**精化型別**。
- **驗證標註**：專案設定檔預設為 `runtime`（`application` 與 `systems`）或 `formal` / `certified`（`research`），且 `[verify].default_strategy` 預設為 `"formal"`；請對安全性關鍵的標準程式庫函式明確標註 `@verify(formal)`（或更高等級）。

### Commit 訊息格式 {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

類型包含：`feat`、`fix`、`perf`、`refactor`、`docs`、`test`、`build`、`chore`、`ci`。範例：

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Pull Request 流程 {#pull-request-flow}

1. Fork 本儲存庫。
2. 建立分支：`feat/short-description` 或 `fix/short-description`。
3. 盡早推送並標記為 Draft。
4. 以額外的 Commit 回應審查回饋；讓審查者能清楚看到修改脈絡。
5. 保持 Commit 訊息清晰且獨立完整，以利儲存庫長期的歷史追蹤。

審查期間請**勿**對 PR 分支執行 force-push——這會導致討論脈絡遺失。

### 審查檢查清單 {#review-checklist}

請求審查前請確認：

- [ ] `cargo fmt --all -- --check` 通過且無格式差異。
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` 零警告通過。
- [ ] `cargo clippy --workspace --all-targets` 零警告通過。
- [ ] `cargo test --workspace --lib --bins` 全部通過。
- [ ] 若涉及語言或標準程式庫變更，`cd vcs && make test-l0 test-l1` 全部通過。
- [ ] Commit 訊息符合規範格式。
- [ ] 新增行為均附有測試。
- [ ] 公開 API 變更已補齊文件（包含 rustdoc 與網站文件）。

## 授權條款 {#licensing}

Verum 為開放原始碼專案（MIT / Apache-2.0 授權條款請參閱儲存庫的 `LICENSE` 檔案與工作區 `Cargo.toml`）。提交 PR 即代表您證明符合「開發者原創聲明（Developer Certificate of Origin）」，並同意依專案授權條款授權您的貢獻。

## 溝通管道 {#communication}

- **GitHub**：用於 Issue、Pull Request，以及開放式問題的 Discussions。
- **Zulip**：`verum-lang.zulipchat.com` 用於日常技術討論與辦公時間。
- **安全性回報**：請私下將漏洞回報至 `security@verum-lang.org`，切勿建立公開的 Issue。

## 向後相容性 {#backwards-compatibility}

### 1.0 版之前 {#before-1-0}

Verum 目前尚處於 1.0 版之前。**破壞性變更仍會發生。** 我們會盡力減少這類變更並在發行說明中公告；在 1.0 版之前無法依賴語意化版本控制（semver）的相容性保證。

### 1.0 版之後 {#after-1-0}

穩定的語意化版本控制（semver）。在未提供至少一個次要版本（minor release）的棄用過渡期前，`1.x` 不會破壞 `1.x-1` 的 API 合約。

## 核心團隊決策流程 {#core-team-decision-process}

- 針對無爭議的變更採**消極共識（Lazy consensus）**。將 PR 開放 48 小時；若無異議即可合併。
- 針對語言或標準程式庫 ABI 的變更，由核心維護者進行**多數決**。
- 任何更改文法、型別系統、驗證模型或 VBC（Verum 位元組碼）作業碼集合的提案，均須取得 **RFC 核准**。

## 社群期許 {#expectations}

- **及時回應審查**：若變更正處於積極審查階段，請於一週內回覆。
- **持續追蹤您開啟的 Issue**：問題解決後請及時關閉；若已轉向其他工作，也請更新狀態。
- **歡迎新手**：每位 Verum 工程師都曾是初次貢獻者。

## 貢獻致謝 {#recognition}

所有貢獻都會記錄在 Commit 歷史與發行說明中。重大貢獻——特別是對標準程式庫模組或驗證基礎設施的長期投入——也會在版本發布部落格文章中特別致謝。

## 相關文件 {#related}

- **[行為準則](/zh-tw/docs/community/code-of-conduct)**——我們共同遵守的行為規範。
- **[架構 → Crate 總覽](/zh-tw/docs/architecture/crate-map)**——各個 crate 的職責說明。
