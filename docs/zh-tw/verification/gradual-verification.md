---
sidebar_position: 1
title: "漸進式驗證"
description: "Verum 文件：漸進式驗證。"
locale: "zh-tw"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/zh-tw/docs/verification/gradual-verification"
---

# 漸進式驗證 {#gradual-verification}

> 單一程式即可橫跨整個驗證光譜——原型開發使用執行期檢查，一般程式碼使用靜態分析，關鍵不變量使用形式化證明，核心則使用經過交叉驗證的認證證明。

Verum 中的驗證是**語意導向，而非綁定特定後端**。您選擇想要證明到什麼程度（*意圖*）；編譯器則選擇採用的技術（*實作*）。這讓內部求解器得以持續演進而不需修改使用者程式碼，也讓單一專案能依檔案混合使用不同策略。

## 快速開始 {#quick-start}

將一般輔助函式的 `@verify(static)` 與必須透過 SMT 證明後置條件（`ensures result >= 0`）的 `@verify(formal)` 混合使用：

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## 選擇起始策略 {#choosing-a-starting-strategy}

隨著程式碼逐漸成熟，大多數專案會依序攀登這四個階梯：

| 階段 | 屬性 | 獲得的保證 | 典型用途 |
|---|---|---|---|
| 1. 原型開發 | `@verify(runtime)` | 動態斷言檢查，零 SMT 編譯額外開銷 | 探索性腳本與實驗分支 |
| 2. 日常程式碼 | `@verify(static)` | 型別檢查、CBGR 分析與快速結構檢查 | 應用程式邏輯的預設值 |
| 3. 核心不變量 | `@verify(formal)` | 經能力路由的 `requires`/`ensures` 與精化型別 SMT 證明 | 領域不變量、剖析器、狀態機 |
| 4. 關鍵保證 | `@verify(thorough)` / `reliable` / `certified` | 組合求解器競速、跨求解器一致驗證與核心重檢證書 | 密碼學原語、配置器、安全核心 |

## 雙層架構 {#two-layer-architecture}

Verum 中的驗證意圖會經過**兩個獨立的層級**。理解這兩層的差異，決定了您寫出的註記是「剛好能通過編譯」，還是能將驗證義務精準導向您期望的處理路徑。

### 第一層——編譯期梯度（`VerificationLevel`） {#layer-1-compile-time-gradient-verificationlevel}

這是一個粗粒度的三向開關 `Runtime | Static | Proof`，負責驅動*管線（pipeline）*決策：是否呼叫 SMT 層、是否產生執行期斷言檢查、是否產出證明證書。定義於 `verum_verification::level`。

### 第二層——運作策略（`VerifyStrategy`） {#layer-2-operational-strategy-verifystrategy}

這是針對單一驗證義務的十三策略列舉 `Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`，負責驅動*求解器與驗證*決策：選用哪個後端、逾時時間設定多積極、是否啟用多引擎競速（portfolio）、是否要求交叉驗證、是否強制執行運作連貫性，以及是否將目標視為程式合成問題。定義於 `verum_smt::verify_strategy`；策略感知切換器輔助函式位於 `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`。

您撰寫的每一個 `@verify(strategy)` 屬性都會同時投影到*這兩個*層級——粗粒度梯度控制管線，細粒度策略控制求解器。

## 十三種策略 {#the-thirteen-strategies}

語法產生式 `verify_strategy`（參見[語法參考 — 函式](../reference/grammar-ebnf.md#2-5-functions)）允許十三個標準關鍵字，涵蓋九種核心策略、三種*連貫性（coherence）*策略，以及一種*複雜度型別（complexity-typed）*策略。每種策略都具備**截然不同**的運作行為（不會將 `proof` 摺疊成 `formal` 的別名，也不會將 `reliable` 摺疊成 `thorough`）：

| 策略                | ν-序數         | 梯度     | 實際行為 | 適用時機 |
|---------------------|:--------------:|----------|----------|----------|
| `runtime`           | 0              | Runtime  | 僅執行期斷言檢查；不使用 SMT | 原型開發、開發階段建置 |
| `static`            | 1              | Static   | 靜態型別層級驗證；快速路徑上不呼叫求解器 | 預設快速路徑 |
| `fast`              | 2              | Proof    | 使用 0.3× 逾時的能力路由器；`unknown` 不會阻擋建置 | 迭代開發 |
| `complexity_typed`  | 3              | Proof    | 有界算術驗證（V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0）；多項式時間；CI 預算 ≤ 30 秒 | 密碼學協定、即時系統、嵌入式系統 |
| `formal`            | ω              | Proof    | 完整 SMT 驗證，由能力路由器挑選後端 | 建議的正式環境預設值 |
| `proof`             | ω + 1          | Proof    | 使用者提供的策略區塊（tactic block）；由核心重新檢查。強於 SMT 且支援歸納法。 | 定理、基礎引理 |
| `thorough`          | ω · 2          | Proof    | 2× 逾時的組合競速（portfolio race）——最先成功者勝出；強制要求 `decreases` / `invariant` / `frame` | 高難度驗證義務 |
| `reliable`          | ω · 2 + 1      | Proof    | `thorough` + 兩個求解器配接器必須同時回傳 UNSAT；任何分歧 → UNKNOWN | 關鍵程式碼、安全性稽核 |
| `certified`         | ω · 2 + 2      | Proof    | `reliable` + 交叉驗證與核心形成檢查（原生證書使用 `.vproof` / `verum-native/1`） | 安全性關鍵程式碼、經交叉驗證的稽核 |
| `coherent_static`   | ω · 2 + 3      | Proof    | α-證書 + 符號化 ε-宣告；複雜度為 `\|P\|·\|φ\|` 的多項式；CI ≤ 60 秒 | 弱連貫性；正式環境備援方案 |
| `coherent_runtime`  | ω · 2 + 4      | Proof    | α-證書 + 執行期 ε-監控器；軌跡有界（trace-bounded）；CI ≤ 5 分鐘 | 混合連貫性；執行期監控 |
| `coherent`          | ω · 2 + 5      | Proof    | 透過 108.T 橋接進行 α/ε 雙向檢查；單重指數時間；CI ≤ 30 分鐘 | 需要完整運作連貫性的安全關鍵程式碼 |
| `synthesize`        | ≤ ω · 3 + 1    | Proof    | 將目標視為合成問題；能力路由器分派至具備合成能力的配接器（基於 SyGuS） | 程式合成、填補空洞（hole filling）、不變量產生 |

**嚴格單調性。** ν-序數被固定為讓階梯維持嚴格單調遞增：

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**連貫性三元組。** `coherent_*` 家族實作了定理 18.T1（運作連貫性）：對於具有屬性 `φ` 的程式 `P`，嚴格的 `coherent` 策略會同時驗證靜態 α-證書與針對對偶 `T_108(φ)` 的執行期 ε-監控器，只要任一側失敗或兩側結果不一致，便拒絕判定。多項式與軌跡有界變體則提供實務上的備援方案。關於標準程式庫載體型別與語意，請參見[運作連貫性](./coherence.md)。

**`complexity_typed` 策略。** 將目標導向有界算術階層（bounded-arithmetic stratum，依 `core.math.frameworks.bounded_arithmetic` 涵蓋 V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0）。驗證時間相對於系統的複雜度類別為*多項式時間*，且弱 AFN-T 結果（定理 137.T）保證弱階層內無法實現 L_Abs——有界算術驗證嚴格弱於完整算術驗證，但換取了可預測且易於處理的效能預算。

Diakrisis ν-不變量存在於可數序數層級；Verum 的 `verum_smt::verify_strategy::NuOrdinal` 列舉精確編碼了這十三個階層，使 CI 檢查能斷言每種策略皆具有獨立序階。定理層級座標所採用的完整 Cantor 正規形編碼，請參見 [MSFS 座標頁面](msfs-coord.md#2-the-ordinal-type)。

**Synthesize 的正交性。** `synthesize` 與線性階梯呈現*模態正交*：它回傳 `(GoalShape, WitnessShape)` 配對而非布林判定，因此其 ν 值為**上界**而非固定值。成功的合成會收斂至其見證策略（witness-strategy）的 ν 值（依 MSFS 定理 4.4）。

`proof` 是未傳入 `--mode` 時 `verum verify` 所選用的模式；不帶引數的 `@verify` 則預設為 `formal`（完整 SMT 消解）。

### 分派邏輯所在位置 {#where-the-dispatch-lives}

當編譯器在函式上看到 `@verify(thorough)` 時，呼叫鏈如下：

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   （當提供結構化的 `ast_assertions` 時，由 `verum_verification::ladder_dispatch::dispatch_via_smt_solver` 呼叫；正式編譯器驗證階段尚未直接建構 `SmtBackendSwitcher`）
   會暫時切換至 `BackendChoice::Portfolio`，並行執行所有具備能力的後端，採用最先成功的結果，最後還原呼叫端的後端設定。

`certified` 還會將組合執行與 `verum_smt::portfolio_executor::solve_cross_validate` 配對使用，該函式會執行兩種正交的驗證技術，一旦兩者結果不一致便引發強制錯誤——藉此攔截求解器或編碼落差，而不會將其混入已接受的定理中。

### 專案層級對應設定 {#project-level-mapping}

關於對應的專案層級組態與各模組覆寫設定，請參見下方的 `[verify]` / `[verify.modules."..."]` 結構描述。

## 指定策略 {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

對應的 CLI 呼叫方式（包含 `compare`、`cubical` 與 `dependent` CLI 驅動模式）：

```bash
verum verify --mode runtime      # runtime assertions only
verum verify --mode proof        # full SMT (default)
verum verify --mode thorough     # portfolio race + mandatory termination/invariants
verum verify --mode certified    # cross-validated + kernel-rechecked certificates
verum verify --mode compare      # runtime + proof side-by-side
verum verify --mode cubical      # cubical-tactic focused proof
verum verify --mode dependent    # dependent-type focused proof
```

在專案層級中，可於 `verum.toml` 的 `[verify]` 區段設定預設值（注意：各模組 `[verify.modules."..."]` 覆寫鍵雖由清單結構描述剖析作為前瞻性欄位，目前尚未串接至驗證分派）：

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # write .verum/state/smt-stats.json
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

策略專屬的逾時倍率會自動套用：`fast 0.3×`、`thorough 2×`、`certified 3×`、`synthesize 5×`。

## 各策略的實際運作內容 {#what-each-strategy-actually-does}

### `runtime` {#runtime}

精化型別會轉為 `assert` 呼叫；`ensures` 子句會轉為回傳後檢查。檢查失敗時會使目前任務發生 panic。適合快速迭代開發。

### `static` {#static}

- **資料流分析**：依據控制流縮窄型別。`if x > 0 { ... }` 會在分支內強化 `x` 的型別約束。
- **CBGR（基於權能與世代的參考）**：世代檢查省略、逃逸分析、參考層級提升（詳見 **[CBGR 內部機制](/zh-tw/docs/architecture/cbgr-internals#compile-time-analysis-suite)**）。
- **精化型別檢查**：透過子型別規則檢查述詞；在快速路徑上不呼叫求解器。

### `formal` {#formal}

當精化或合約無法以語法方式消解時，編譯器會將其翻譯為 SMT-LIB 並透過**能力路由器**分派（參見 **[SMT 路由](/zh-tw/docs/verification/smt-routing)**）。路由器會依據義務所涉及的理論組合挑選配接器。

驗證結果會以 SMT-LIB 指紋作為鍵值進行快取——只要函式或其相依項目未變動，證明便持續有效。編譯時間僅與*新增*驗證義務的數量呈線性成長。

### `proof` {#proof}

使用由使用者明確提供的 `proof { … }` / `proof by …` 策略區塊，並交由證明核心檢查，支援歸納法以及超越純自動化 SMT 消解的結構化步驟。

### `fast` {#fast}

行為類似 `formal`，但求解器逾時時間縮減為基準值的 30%，且會略過非平凡策略（組合競速、證明擷取）。需要超過數百毫秒才能求解的目標會直接回傳「unknown」，而不會阻擋建置流程。

### `thorough` {#thorough}

並行競速執行可用的策略——直接 SMT、附帶量詞提示的 SMT、證明搜尋、同餘閉包（congruence closure）——並採用最先成功的結果，同時強制要求 `decreases`、`invariant` 與 `frame` 規格。逾時時間為基準值的 2×。

### `reliable` {#reliable}

執行 `thorough` 且要求獨立的求解器配接器皆同意 `unsat`。後端之間的任何分歧皆會成為 `unknown`，而不會靜默採納單一側的結果。

### `certified` {#certified}

執行 `reliable` 並透過正交驗證技術（`solve_cross_validate`）進行交叉驗證與核心形成檢查。兩條管線之間若出現任何分歧，將直接觸發強制建置錯誤。封閉的原生證明項透過 `verum check-proof`（`.vproof`）與可攜式 `verum-native/1` 檢查器進行檢查。請注意 `verum export` 支援 `typed-ir` 與 `owl2-fs`，並會在寫入任何輸出之前以結束代碼 `106` 拒絕外部證明輔助器格式（Lean、Coq、Agda、Dedukti、Metamath）——參見[證明匯出](./proof-export.md)。

### `synthesize` {#synthesize}

將目標視為*合成問題*：給定規格後，自動產生滿足該規格的項（函式本體、見證、策略）。適合用來填補證明義務，或依據合約產生骨架程式碼。

## 證明義務 {#proof-obligations}

當編譯器無法在語法層級消解義務時，會產生如下格式的證明義務：

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

該義務會透過能力路由器進行分派，並依據所選策略送交單一配接器、組合執行器或策略求值器處理。

## 遙測與統計資訊 {#telemetry-and-stats}

遙測功能預設開啟，可透過 `[verify] enable_telemetry` 關閉。在建置觸及任何驗證作業後，可執行：

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # machine-readable
$ verum smt-stats --reset       # clear after printing
```

當 `[verify] persist_stats = true`（預設值）時，統計資料會持久化儲存於 `.verum/state/smt-stats.json`。

## 框架公理——讓可信邊界清晰可見 {#framework-axioms-making-trusted-boundaries-visible}

並非每個定理都能——或應該——從第一原理重新證明。有些成果來自數學界的其他領域：Lurie 的高階拓撲斯理論（Higher Topos Theory）、Schreiber 的微分凝聚（Differential Cohesion）、Connes 的重建定理、Petz 對單調量子度量的分類、Arnold–Mather 突變正規形、Baez–Dolan 三重範疇連貫性等等。Verum 允許您將這些成果*假設*為公理，同時讓邊界維持絕對明確。

### 宣告框架公理 {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` 是具型別的屬性。識別碼為簡短、機器可讀的框架名稱（依慣例對應 `core/math/frameworks/<name>.vr` 下的檔案）；引用字串則是人類可讀的自由格式出處說明，指向所假設的具體成果。

### 列舉可信邊界 {#enumerating-the-trusted-boundary}

在接受一份證明語料庫之前，每位外部審查者都會想看見它所依賴的可信成果的確切集合。Verum 可依需求輸出該集合：

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

格式錯誤的 `@framework(...)` 屬性（引數形狀錯誤）會使指令以非零狀態碼結束，讓 CI 得以把關「無隱藏公理」。

### 分層定理標籤 {#stratified-theorem-tags}

對於需要區分嚴格、框架條件式與分層定理的語料庫（Unitary Holonomic Monism 形式化即為典型範例），其慣例是在 `@framework` 行上標記每條公理的原因，並將 `verum audit --framework-axioms` 的輸出作為權威稽核軌跡——只需簡單的檔案 `grep`，就能查明每個定理的可信基礎。

## 可信核心——`verum_kernel` {#the-trusted-kernel-verumkernel}

上述所有證明機制（`verum_types` 中的詳述、`verum_verification` 中的策略、`verum_smt` 中的 SMT 分派、立方 NbE、框架公理註冊表）最終都會產出位於**明確型別演算（explicit typed calculus）**中的證明項。一個獨立的 crate——`verum_kernel`，嚴格維持在單一審查者／單一工作階段即可完整稽核的規模預算內——是**唯一的可信檢查器**。若核心接受某個項，該定理即視為已證明；若核心拒絕某個項，任何下游階段都無法補救。

此核心公開三個進入點：

| 進入點              | 角色 |
|---------------------|------|
| `infer`             | 給定一個 `CoreTerm` 與公理註冊表，回傳該項推論出的型別或具型別的 `KernelError`。 |
| `verify_full`       | 給定一個 `CoreTerm` 與*預期*型別，確認 `infer` 的結果與預期型別一致。 |
| `replay_smt_cert`   | 驗證 `SmtCertificate` 封套（結構描述版本、已知後端、非空軌跡、規則標籤、義務雜湊），接著回傳 `Err(KernelError.UnsupportedSmtCertificate)`，因為不透明的求解器軌跡不會在核心內獨立重建或獲得信任。（`replay_smt_cert_with_obligation` 在呼叫 `replay_smt_cert` 之前會額外驗證預期的義務雜湊。） |

每個進入點皆以唯讀方式接收型別上下文與公理註冊表作為輸入。

此邊界直接導出兩項性質：

1. **SMT 證書不受核心信任。** 由於 `replay_smt_cert` 在完成封套檢查後會無條件以 `Err(KernelError.UnsupportedSmtCertificate)` 拒絕不透明的求解器軌跡，SMT 結果無法靜默轉換為經核心檢查的證明項。僅由 SMT 消解的義務（`fast`、`formal`、`thorough`、`reliable` 以及由 SMT 支援的 `certified` 檢查）仍須信任 SMT 求解器與翻譯管線；獨立的核心准入需要透過 `infer` 與 `verify_full` 檢查封閉的原生證明項（`.vproof` / `verum-native/1`）。

2. **策略位於 TCB 之外。** 每一個建構 `CoreTerm` 的策略皆須將該項提交給核心進行型別檢查。有缺陷的策略可能建構失敗，或建構出型別錯誤的項，但永遠無法說服 `verum_kernel` 接受型別錯誤的推導。

因此，對於原生證明項驗證而言，明確的可信計算基包含：

- 主機編譯器及其連結的相依項目（無可避免），
- `verum_kernel::{check, infer, verify_full}` 迴圈及其子常式（`substitute`、`structural_eq`、宇宙規則），以及
- 透過 `AxiomRegistry::register` 註冊的公理（每條皆附帶其 `FrameworkId` 歸屬）。

對於改由 SMT 消解而非原生 `CoreTerm` 的義務，SMT 求解器後端與 `verum_smt::translate` 翻譯階段屬於這些義務信任邊界的一部分。完整的可信邊界說明請參見[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)。

## 沿著階梯向上推進 {#moving-up-the-ladder}

不存在必須一次到位的大轉換日——各函式可獨立升級：

1. 先以 `@verify(runtime)` 撰寫程式碼。
2. 標註不變量；編譯器會回報在 `@verify(static)` 層級成功證明的項目。
3. 為您關心的不變量補上 `ensures` / 精化型別，並加上 `@verify(formal)`。
4. 對於難以證明的不變量，升級至 `@verify(thorough)` 或 `@verify(reliable)`。
5. 對於最關鍵的 0.01% 程式碼，使用 `@verify(certified)` 進行交叉驗證檢查，透過 `verum check-proof` 重新檢查封閉的原生證明項，並使用 `verum audit` 稽核假設。

## `core.verify` 標準程式庫介面 {#the-core-verify-stdlib-surface}

需要對自身驗證態勢進行推論的程式庫程式碼，可使用 `core.verify` 底下公開的使用者端鏡像型別（對應內部策略型別）：

| 模組                        | 公開介面                                                                                  |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [`VerificationLevel` 策略](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + `evaluate_attempt` 策略分派 |
| `core.verify.certificate`   | `CertificateSummary`（`verum_kernel::SmtCertificate` 封套欄位的唯讀檢視）+ `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | `CoherenceCert` 協定、`CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`、`RoundTripWitness`、`IdentityCoherenceCert` 與 `verify_alpha_epsilon_correspondence`（參見[運作連貫性](./coherence.md)） |

`core.verify` 下的後設理論驗證模組（`kernel_soundness`、`kernel_v0`、`kernel_self_soundness`、`codegen_soundness`、`separation_soundness`）是以限定路徑（qualified path）掛載，而非於 `core.verify.*` 傘狀命名空間重新匯出。

若呼叫端想要套用與編譯器一致的「證明或退回（prove or fall-back）」語意，可呼叫 `evaluate_attempt(level, attempt) -> outcome`。結果對照表如下：

| 層級    | `Proven`     | `Failed(r)`                | `Unattempted`                |
|---------|--------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`  | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| 所有其他策略，包含 `Fast` 與連貫性模式 | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

原始碼 API 與編譯器對每一種策略皆採用此策略。
`allows_runtime_fallback` 僅對 `Runtime` 與 `Static` 為真；單憑序數階位並不會決定是否退回。`Failed(r)` 會保留其失敗原因，而 `Unattempted` 則會產生遺漏嘗試診斷。呼叫 `evaluate_attempt` 只是將傳入的結果對應至對應處置；它不會執行求解器或建立證明。

真實證書的建構仍保留在核心側；`CertificateSummary` 是唯讀檢視，因此使用者程式碼無法偽造軌跡位元組。封套帶有 `schema_version` 欄位與自由格式的 `metadata` 鍵值清單作為診斷脈絡；`validate_schema` 會拒絕任何版本超過核心目前 `CERTIFICATE_SCHEMA_VERSION` 的證書。

## 延伸閱讀 {#see-also}

- **[精化反射](/zh-tw/docs/verification/refinement-reflection)**
  ——讓反射後的述詞可供求解器使用。
- **[SMT 路由](/zh-tw/docs/verification/smt-routing)**——能力路由器如何在可用 SMT 後端之間做選擇。
- **[合約](/zh-tw/docs/verification/contracts)**——`requires`、`ensures`、`invariant`。
- **[證明](/zh-tw/docs/verification/proofs)**——策略 DSL。
- **[立方與 HoTT](/zh-tw/docs/verification/cubical-hott)**——高階等式推理。
- **[參考 → verum.toml](/zh-tw/docs/reference/verum-toml#verify-formal-verification)**
  ——完整的 `[verify]` 結構描述。
- **[架構 → 驗證管線](/zh-tw/docs/architecture/verification-pipeline)**
  ——求解器端的內部機制。
- **[架構 → 可信核心](/zh-tw/docs/architecture/verification-pipeline#trusted-kernel)**
  ——具名與可攜式檢查路徑、它們的可信邊界，以及目前的涵蓋範圍限制。
