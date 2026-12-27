---
sidebar_position: 9
title: "核心信任邊界"
description: "獨立的 verum_proof 雙重檢查器（verum-native/1）、verum_source_proof 跨處理程序邊界、更廣泛的 verum_kernel CoreTerm 基礎設施，以及憑證重播、求解器證明與稽核登錄庫的確切保證。"
locale: "zh-tw"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/zh-tw/docs/architecture/trusted-kernel"
---

# 核心信任邊界 {#kernel-trust-boundaries}

Verum 將證明建構與證明檢查分離。其邊界是一份可執行的合約：由特定的檢查器在特定的型別下接受特定的項（term）。檢查堆疊由三個獨立的 crate 構成——`verum_proof`、`verum_source_proof` 與 `verum_kernel`——僅僅指名一個 crate 並不足以辨識究竟行使了哪一項信任合約。

架構目標是打造一種能讓證明、可執行程式與明確假設保持連結的系統程式語言。要建立可靠的連結，必須先區分以下介面：

| 介面 | Crate | 輸入與權威性 | 通過檢查所確立的保證 |
|---|---|---|---|
| `admission::replay`（`verum-native/1`） | `verum_proof` | 嚴格 JSON `Judgment`（`profile`、`statement`、`certificate`），同時由 `proof_checker`（替換 + WHNF）與 `proof_checker_nbe`（NbE）**雙重**檢查 | 兩種演算法皆在所選基礎（`Intensional` 或選擇性啟用的 `FunctionExtensionality`）下接受位於 `statement == claimed_type` 的封閉 `Term` |
| `process::worker_with_limits`（`verum-proof`） | `verum_proof` | 在受作業系統 `setrlimit` 上限與掛鐘時間（wall-clock）監管的隔離子處理程序中檢查同一份 `verum-native/1` 判斷 | 相同的雙重檢查器判決，外加一份已驗證的 `WorkerReceipt`，將不受信任的輸入與主處理程序隔離 |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | 嚴格的 `SourceRequest`（`verum-source-pi-id/1` 或 `verum-source-finite/1`），在隔離的工作處理程序中透過 `verum_fast_parser` 解析並推敲（elaborate）為 `verum-native/1` 判斷 | 確切的 UTF-8 原始碼位元組與區段（span）符合 SHA-256 繫結、有界解碼強制執行 JSON 封套與 `AdmissionLimits` 預算，且推敲後的判斷通過 `verum_proof`；**並不**認證編譯器降階或原生執行 |
| `proof_checker::Certificate::verify` 與 `proof_checker_nbe::verify_certificate` | `verum_proof`（由 `verum_kernel` 重新匯出） | 封閉 `Term` 與 `claimed_type` | 針對依賴函式、配對、恆等型別、一階/索引資料型別與區域定義進行直接的單一演算法檢查 |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | 更廣泛的具名 `CoreTerm`、上下文與公理/歸納登錄庫 | 在該 API 的規則與已註冊假設下獲得接受 |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | `SmtCertificate` 封套與預期的證明義務雜湊 | 進行封套檢查與目標關聯，隨後明確拒絕（`KernelError::UnsupportedSmtCertificate`），直到具備逐規則的受檢重建能力為止 |
| 稽核登錄庫與 `VerificationVerdict::StructuralOnly` | `verum_kernel` | 規則清單、引用文獻與宣告需求 | 結構檢查與出處紀錄（`StructuralOnly`），與 `Discharged` 定理重播截然不同 |

原始碼來源：
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs)、
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs)、
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs)、
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs)、
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs)、
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs)、
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs)。

## 快速開始 {#quick-start}

執行一個無需外部公理即可完成驗證的封閉算術定理及其可執行的 `main`：

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## 核心所在位置 {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Verum 原始碼宣告"] --> SP["verum_source_proof<br/>(隔離工作處理程序: pi-id/1 或 finite/1)"]
    SP --> C["封閉 verum-native/1 Judgment"]
    P["直接憑證產生器"] --> C
    C --> ADM["verum_proof::admission<br/>(嚴格解碼 + 結構邊界)"]
    ADM --> A["proof_checker (替換 + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(兩者必須一致)"]
    B --> V
    S["SMT 求解器結果 + SmtCertificate"] --> R["verum_kernel 封套 + 雜湊檢查"]
    R --> W["拒絕: UnsupportedSmtCertificate"]
    F["框架宣告與清單"] --> T["VerificationVerdict::StructuralOnly"]
```

對於極簡憑證路徑而言，無須信任策略搜尋與推敲能產出良型（well-typed）的項：產出結果會再次接受檢查。然而，檢查一個項並不能確立其宣稱型別就是使用者意圖陳述的命題。將原始碼陳述、匯入的定義與憑證繫結起來，是產生端與消費端各自獨立的義務。

AST 至極簡目標的橋接明確拒絕定理參數與 `requires` 子句、原始碼函式合約以及原始碼精化型別。這些路徑會在建構核心目標之前回傳 `UnsupportedExpression`。明確的形式化 `VerificationGoal` 輸入則維持為獨立的 API。關於可接受片段與拒絕結果，請參閱[原始碼至目標邊界](../verification/knowledge-systems.md#source-to-goal-boundary)。

## `verum_proof` 與 `verum-native/1` 雙重檢查器 {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof`（`#![forbid(unsafe_code)]`）是獨立的可攜式證明項檢查器 crate；`verum_kernel::proof_checker` 與 `verum_kernel::proof_checker_nbe` 則是其模組的薄層重新匯出。

准入進入點 `verum_proof::admission::replay` 針對設定檔 **`verum-native/1`** 強制執行嚴格的多階段管線（內涵式 intensional；驗證器亦可明確選擇啟用 `verum-native-funext/1` 以支援函式外延性，且提交的產物無法靜默強化所選設定檔）：

1. **嚴格解碼與結構邊界（`AdmissionLimits`）**：在不造成遞迴反序列化溢位的情況下，強制執行最大輸入位元組數、迭代式 JSON 容器巢狀深度、節點數量與項深度上限；拒絕未知或重複的 JSON 欄位。
2. **作用域與陳述繫結**：檢查所有 de Bruijn 變數皆在其繫結器內封閉，且 `judgment.statement == judgment.certificate.claimed_type`。
3. **雙重獨立項檢查**：**同時**執行替換/WHNF 檢查器（`Certificate::verify_with_foundation`）與正規化求值檢查器（`proof_checker_nbe::verify_certificate_with_foundation`）。兩者皆必須成功，方能回傳 `ReplayOutcome::Accepted`。
4. **具型別的作業結果與檢查器身分**：每次失敗都會對應至明確的 `ReplayOutcome`（`Accepted`、`Rejected`、`Unsupported`、`ResourceExhausted`、`Inconclusive`），使正規化燃料（fuel）耗盡或結構限制永遠不會偽裝成語意拒絕。每份 `Report` 皆攜帶涵蓋准入原則、設定檔與檢查器原始碼的 BLAKE3 `checker_identity()` 摘要。

針對不受信任的輸入，`verum_proof::process`（及 `verum-proof` 執行檔）會在隔離的子處理程序中執行證明重播，搭配作業系統 `setrlimit` 上限（`RLIMIT_CPU`、`RLIMIT_STACK`、`RLIMIT_FSIZE`、`RLIMIT_CORE = 0`，以及非 macOS Unix 上的 `RLIMIT_AS`）與父處理程序的掛鐘時間監管，並在接受判決前先驗證回傳的 `WorkerReceipt`。

## `verum_source_proof` 跨處理程序原始碼邊界 {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` 在正式解析器（`verum_fast_parser`）與 `verum_proof` 之上，提供了選擇性啟用的精確原始碼推敲功能：

- **兩種明確設定檔**：`verum-source-pi-id/1` 會推敲選定的頂層 `theorem`、`lemma` 或 `corollary` 宣告（包含以 `forall` 撰寫的依賴乘積，或透過明確項套用 `law(j)` 具現化的僅限後設層級之 rank-2 依賴法則假設 `fn<i: meta X>() -> E(...)`，同時拒絕帶有需要明確語意之屬性的宣告）；`verum-source-finite/1` 則檢查全體有限原始碼片段的合約。
- **精確原始碼繫結**：每份 `SourceReport` 皆繫結完整原始碼位元組的 SHA-256 摘要、確切的 UTF-8 宣告區段、推敲器身分，以及內嵌的 `verum-native/1` `Report` 與 `Judgment`（`SourceOutcome`：`Verified`、`Rejected`、`Unsupported`、`Inconclusive`、`Unavailable`）。
- **跨處理程序隔離與有界報告解碼**：不受信任的原始碼請求會在有界的工作處理程序（`WORKER_LIMITS`、`verum-source-replay` 執行檔）中執行，而非在伺服器或 IDE 的處理程序內執行。呼叫端透過 `SourceReport::decode_for(&bytes, &request)`（或 `SourceReport::decode_bounded` + `validate_for`）解碼並驗證工作處理程序輸出；該流程會執行迭代式 `O(1)` 堆疊的 JSON 封套檢查（`REPORT_JSON_NESTING_LIMIT`），並強制執行 `AdmissionLimits` 結構邊界——在普通堆疊上即可處理超過 128 層 JSON 容器的合法證明報告——接著再驗證設定檔、宣告、原始碼/區段雜湊、推敲器身分與原生檢查器一致性。
- **範疇限制**：兩種原始碼設定檔皆不認證編譯器降階、位元組碼執行或原生程式碼產生。

對於 Pi/Id 證明圖，`verum-source-replay --modules-review` 會提出待審核的目標。請將核准的目標與輸入分開儲存。`verum-source-replay --modules-replay approved.json` 會依據該目標核對完整的匯入圖，並將每個封閉判斷交給同一目錄下的 `verum-proof` 檢查。單憑目標提案無法證明定理成立。

## CoreTerm 演算 {#the-coreterm-calculus}

兩種項語言各有明確分工：

- **`proof_checker::Term`** 使用 de Bruijn 索引、宇宙層級運算式、依賴函式與配對、恆等型別、自反性（reflexivity）以及端點索引的傳輸消去子（transport eliminator）。它亦支援帶有依賴欄位與索引的完整一階資料型別宣告、自有建構子、索引歸納以及受檢的區域定義。它不包含任何任意的 `Axiom`、SMT、精化或立方（cubical）建構子。
- **`term::CoreTerm`** 則是推敲與驗證基礎設施所使用的較廣泛具名繫結器表示法。它亦能表示精化、立方運算、商型別（quotient）、歸納型別、模態（modality）以及已註冊的公理。某個建構子的存在，並不證明每種表層語言用法皆能降階為極簡憑證語言。

關於可接受片段，請參閱[證明項規則參考](../verification/trusted-kernel.md)。消費端必須指明儲存產物所採用的演算系統；兩者無法僅憑更改格式標籤而互換。

## 型別規則 {#typing-rules}

極簡憑證檢查器從空上下文開始。它先驗證宣稱型別、推導證明項的型別，接著檢查轉換（conversion）。宇宙層級與依賴替換皆屬於此檢查的一部分。一個獲得接受的開放上下文（open-context）判斷是以該上下文為條件的；在其假設被解除（discharged）或抽象化之前，它並非封閉定理。

具名的 `verify_full` 接收一份公理登錄庫；`verify_with_inductives` 亦接收一份歸納登錄庫。它們的信任邊界包含該等路徑所使用的受檢宣告與明確假設。通過登錄庫稽核並不能取代針對特定證明及其完整陳述進行檢查。

對於具名的 `CoreTerm::Refine`，型別形成（formation）要求一個位於某宇宙中的基底型別，以及在經精化繫結器擴充之上下文中一個型別為 `Prop` 的開放述詞。檢查器會正規化推導出的述詞型別，並獨立強制執行深度限制。普通的布林值、資料值、型別或其他命題的證明皆不能取代該命題本身。布林原始碼述詞必須先經過受檢反射（checked reflection）轉換為命題，方能跨越此邊界。型別形成僅確立該精化是一個型別；它既不提供居留元（inhabitant），也不證明其述詞的任何實例。此規則並未為獨立的可攜式憑證演算擴充精化建構子。

## substitute 函式 {#the-substitute-function}

極簡檢查器透過 de Bruijn 位移與替換來實作避免捕捉（capture avoidance）。較廣泛的 `CoreTerm` 實作則採用具名繫結器與全新名稱產生。兩種演算法運作於不同的載體上，並分別進行測試。

替換測試能夠偵測具體的實作缺陷；而完整的後設理論保存定理（preservation theorem）則必須額外關聯所有可容許的輸入、上下文與歸約。這是兩種不同性質的證據。

## 定義等價性 {#definitional-equality}

轉換取決於所選的檢查器及其可用的環境。較廣泛的正規化器在獲得透明登錄庫定義時可以將其展開；不透明的公理則維持不透明。因此，加入登錄庫可能會促成無登錄庫呼叫無法確立的等價關係。共用的正規化程式碼並不使各進入點得以互換。

有界檢查器可能無法完成轉換。消費端必須保留該資源結果，而非推論該命題為假。[知識系統設定檔](../verification/knowledge-systems.md)規範了如何在儲存的驗證證據中保留此一區分。

## `AxiomRegistry` {#axiomregistry}

該登錄庫記錄具名宣告、宣告型別與框架歸屬。透明定義與不透明假設扮演不同角色：定義具有可供檢查的本體；公設（postulate）則擴充可被假設的範圍。文獻引用僅描述假設的出處，而非確立該假設的證明項。

基礎設定檔分類可以揭露已宣告的不相容性與未解析的引用，但無法證明相對一致性，也無法在任意基礎之間建構忠實的詮釋（faithful interpretation）。

## SMT 憑證 {#the-smt-certificate}

`SmtCertificate` 攜帶封套版本、後端身分、追蹤位元組、證明義務雜湊與診斷中繼資料。可執行核心會先驗證封套，隨後回報 `UnsupportedSmtCertificate`：不透明的求解器輸出不具備受檢重建，無法產生公理見證或證明。格式錯誤的封套則會保留其具體的驗證錯誤。

`replay_smt_cert_with_obligation` 會在拒絕不支援的證據前額外比對所提供的預期雜湊。這能偵測出屬於不同證明義務的封套；然而雜湊相符既不是證明，也不構成採信求解器結果的許可。預期雜湊必須來自消費端目標，而非憑證本身。

准入需要逐規則的受檢重建，或套用於確切證明義務之上的經驗證決策程序。求解器診斷與追蹤紀錄對於調查依然是有用的證據，但並非極簡的 `.vproof` 推導。抽象規則清單將 `K_Smt` 記錄為 `Unsupported`，並將其排除於匯出的推論規則與定理彙總之外。在 `verum_kernel::verdict` 中，結構檢查、清單稽核與引用檢查皆回報 `VerificationVerdict::StructuralOnly`——明確與 `VerificationVerdict::Discharged` 分隔——使診斷觀察絕不賦予定理解除（theorem-discharge）的權威。

## 可信計算基礎（TCB）列舉 {#tcb-enumeration}

對於封閉的極簡憑證而言，執行邊界包含所選檢查器、憑證解碼器、主機工具鏈/執行期與機器；語意邊界則額外包含 `claimed_type` 與使用者意圖陳述之間的對應關係。

較廣泛的路徑會加入各自額外的假設：登錄庫、求解器證明（attestation）、外部證明假設或編譯語意。請將這些相依性持續附著於結果上。自舉（self-hosting）改變的是實作語言，其本身並不會移除編譯器信任或確立一致性。

`KernelV0Kernel` 會先呼叫直接憑證檢查器，再檢查其啟動期清單與宣告的後設理論需求。因此它增加的是原則檢查，而非獨立的第三種項檢查演算法。見[差分驗證](../verification/two-kernel-architecture.md)。

## 測試涵蓋範圍 {#test-coverage}

在 Verum 語言簽出目錄中執行：

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

稽核指令會使用選定路徑上的 `verum` 執行檔。請記錄其身分，並將正向與拒絕控制組連同報告一併保存。通過的測試套件為已執行的案例提供證據；乾淨的清單或檢查器之間的一致，並非整個實作健全性的證明。

## 延伸閱讀 {#see-also}

- [知識系統驗證設定檔](../verification/knowledge-systems.md) — 可重現檢查與 Noesis 整合合約。
- [可信證明項檢查器](../verification/trusted-kernel.md) — 規則、憑證語言與限制。
- [外部證明器驗證](./external-prover-verification.md) — 外部工具通過所確立的保證。
- [驗證管線](./verification-pipeline.md) — 面向編譯器的整合架構。
