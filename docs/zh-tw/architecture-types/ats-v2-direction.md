---
sidebar_position: 90
title: "ATS-V-2 — 推論優先架構"
description: "推論優先的架構型別系統：計算所得的權能列、釘選意圖、雙向判定、有界協定接縫，以及 verum arch query 契約。"
locale: "zh-tw"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/zh-tw/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — 推論優先 {#ats-v-2-inference-first}

本節各處文件所記錄的 ATS-V-1 是一套*宣告式*（declarative）系統：
作者撰寫 `@arch_module(...)`，由編譯器稽核所宣告的斷言。
宣告式註記的實務經驗顯示出該方向容易誘發的失敗模式——
若註記層未持續與實際程式碼比對，便會累積看似確鑿的錯誤資訊
（詳見 [Architecture-as-Types 部落格文章](/zh-tw/blog/architecture-as-types) 中的更新附註）。

ATS-V-2 反轉了真實性的方向：編譯器優先直接從程式碼推論權能事實（capability facts），
再將這些推論出的事實與作者撰寫的任何 `@arch_module(...)` 釘選（pin）進行比對。

## 雙層法則 {#the-two-layer-law}

1. **推論的形狀（Inferred Shape）。** 編譯器為可辨識的操作收集權能事實，
   並透過已解析的呼叫（包含相互遞迴的輔助函式）將其傳播出去。
   編譯工作階段可為先前已編譯的模組提供摘要。
   單一檔案查詢會列出無法解析的掛載（mounted）被呼叫端。
   高階函式摘要可為回呼函式保留開放列（open row），直到呼叫端傳入引數為止。
2. **釘選的形狀（Pinned Shape）。** 模組可使用 `requires` 約束所需的權能。
   比對過程會找出超出該約束的推論權能（`escalations`）。
   當所有追蹤的邊與列變數（row variables）皆已解析時，
   也會找出未出現於萃取事實中的已宣告權利（`dead_rights`）。
   省略 `requires` 不會對此介面施加約束；`requires: []` 則明確不允許任何所需權能。
   `exposes` 獨立宣告對外提供的介面，並不會賦予在函式本體中行使這些權能的權限。

每一項事實皆帶有其出處（provenance）。
`computed` 事實直接來自本體分析。
`cited` 事實則依賴所宣告的界限（例如協定的 `@max_shape` 或 FFI 註記）。
在遞迴呼叫鏈中任何位置遇到的引用，都會傳播至依賴它的呼叫端。
缺席的回呼引數會使該列維持開放狀態；
若要將回呼封閉為純函式（pure），其實際引數必須提供空列。

## 有界接縫 {#bounded-seams}

- **協定宣告 `@max_shape(...)`** —— 其實作的上限（例如
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`）。
  透過協定型別參數進行的呼叫會將該界限貢獻為引用事實（cited fact），
  並維持呼叫端摘要的封閉性。
  型別抹除不會「洗白」權能：將值存入協定型別的槽位時，仍依相同界限進行判定。
- **Extern / FFI** 絕不會跨外部邊界進行推論：
  它帶有強制性的釘選，並以作者的權威記錄為 `cited`。

## 程序層級強制邊界 {#process-level-enforcement-boundary}

ATS-V-2 的另一項設計目標，是將宣告的權能形狀編譯為作業系統層級的強制執行——
由 Shape 衍生出的程序系統呼叫（syscall）過濾器，
並搭配靜態跨網域值流檢查（cross-domain value-flow checking），
在編譯期拒絕攜帶目標網域所不允許權利的有效負載（payload）。
由於作業系統系統呼叫過濾器只能收窄權限，
因此放寬權利需要建立新的程序邊界，而非修改既有的過濾器。

**目前限制：** 程序層級系統呼叫過濾器輸出與跨網域權能流強制執行目前屬於設計規格，
編譯器尚未產生相關輸出。
靜態推論、協定 `@max_shape` 接縫與 `verum arch query` 比對是目前已實作的介面。

## 目前的查詢與推論介面 {#what-ships-today}

- **`verum arch query --at FILE [--json]`** —— 報告推論所得的權能介面、
  作者撰寫的釘選、逐原子（per-atom）出處（`computed` 或 `cited: <source>`）、
  逐函式摘要（`function`、`atoms`、`open_over`）以及 `unresolved_calls`。
  在 JSON 輸出中：
  - `comparison` 區分 `unpinned`、`partial`、`ground_match` 與 `ground_difference`。
  - `partial` 結果會保留已知的 `escalations`，並將 `dead_rights` 維持為 `null`
    （開放列或未解析的呼叫使系統無法斷言某項權利為未使用）。
  - `pinned` 報告作者撰寫的 `requires` 約束；`pinned_exposes` 則單獨報告 `exposes`。
    在這兩個欄位中，`null` 表示省略，`[]` 表示明確為空。
    僅有非權能的中繼資料並不會建立空約束。
  - 無效的 `@arch_module(...)` 宣告會使查詢失敗。
  - `ground_match` 比對萃取出的權能事實與 `requires` 約束；
    它並不會建立行為等價性，也不會驗證 `exposes` 介面。
- **跨模組的遞移推論（Transitive, cross-module inference）**，
  位於編譯器的 ATS-V 階段（`crates/verum_compiler/src/pipeline/ats_v_phase.rs`），
  提供與本節各處文件所記錄相同的 `ATS-V-AP-001`（`CapabilityEscalation`）診斷。
- **協定 `@max_shape` 宣告**，依模組收集至編譯器工作階段中，
  並於協定型別的呼叫接縫處強制執行。
