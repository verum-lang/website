---
title: "證明誠實度稽核"
sidebar_position: 18
description: "透過 verum audit --proof-honesty 依證明主體形狀分類頂層公理、定理、引理與推論。"
locale: "zh-tw"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/zh-tw/docs/verification/proof-honesty"
---

# 證明誠實度稽核 {#proof-honesty-audit}

`verum audit --proof-honesty` 會依據證明主體的形狀，將頂層的公理、定理、引理與推論進行分類。它有助於找出缺少的主體、淺層包裝以及高度集中的相依關係。它不會對回報的證明項進行型別檢查，也不會確立形式化陳述是否忠實表達了原始定理。

很長的證明主體也可能證明了錯誤的命題。一行的證明項也可能證明了正確的命題。請用步驟數來協助組織審查工作。憑證重播則是另一項獨立的檢查。

## 輔助稽核 {#companion-audits-v2--v3-trusted-boundary-surfaces}

| 旗標 | 觀測到的證據 |
|---|---|
| `--proof-honesty` | 宣告種類與語法層級的證明主體形狀。 |
| `--kernel-discharged-axioms` | 內建函式標註、診斷性計算與引文。 |
| `--apply-graph` | 具名相依項目及其解析結果。 |
| `--reflection-tower` | 宣告的宇宙足跡（universe footprints）與有限反射取樣。 |
| `--bridge-admits` | 已註冊的橋接假設及其出處。 |
| `--framework-soundness` | 框架引文中繼資料及其分類。 |
| `--coord-consistency` | 指派給宣告及其相依項目的座標。 |

### 證據不等於證明權威 {#evidence-not-just-a-count}

`--kernel-discharged-axioms` 使用結構描述第 3 版。它會回報 `proof_status: "structural_only"`、`discharge_count: 0` 以及一個獨立的 `citation_count`。其 `evidence_breakdown` 會保留證據的來源：

- `computed`：執行了一項診斷性計算；光憑這一點並不能為受標註的定理提供證明項。
- `cited`：記錄了一筆參考文獻；單純引用並未檢查其內容與形式化轉譯是否正確。
- `needs_structural_args`：分派器缺乏執行其診斷所需的結構化輸入。

當遇到這些未經驗證的內建函式義務或格式錯誤的標註時，指令會以非零狀態結束。歷史遺留的指令名稱並不會改變這項合約。

`--apply-graph` 同樣會將 `dependencies_resolved` 與 `proof_status` 分開回報、統計 `unverified_theorems`，並在存在這類義務時讓證明關卡失敗。已解析的名稱並不會檢查套用動作（application）、其引數或前提。

通用的核心判定 `StructuralOnly` 會在彙總期間保留這道邊界。關於正樣本與證明義務解除之間類似的區隔，請參閱[反射塔](./reflection-tower.md)。

## 標準程式庫證明涵蓋率 {#standard-library-proof-coverage}

單純計算 `theorem` 宣告數量或扣除 `axiom` 宣告數量，並無法獲得任何健全的涵蓋率估計。請針對每項宣稱的結果，逐一審查其數學陳述、量化物件、假設與實際證明。載體存取器、數值邊界、引文年份或宣告標記雖然能表達有用的中繼資料，卻無法證明具名定理。

原始碼層級的涵蓋率清單必須明確區分：未檢查的陳述、假定的陳述、在明確假設下經過檢查的判定，以及具備已驗證來源對應關係且經過檢查的判定。針對每項獲准接受的結果，都應保留其假設清單與檢查器識別資訊。

## 快速開始 {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

使用輸出結果來挑選需要人工檢視的宣告。請另外獨立執行實際的證明認證；此指令不會隱含執行證明認證。

### 可執行的實質契約 {#runnable-substantive-contract}

撰寫將輸出與輸入關聯起來的非空洞後置條件，讓證明誠實度檢查器在不觸發恆真式（tautology）診斷的情況下接受該定理：

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## 分類語意 {#classification-semantics}

| 型態 | 稽核發現的內容 |
|---|---|
| `axiom-placeholder` | 公理宣告，包含私有公理。 |
| `theorem-admitted` | 主體中出現 `admit` 或 `sorry`，即使位於巢狀策略內亦然。 |
| `theorem-vacuous` | 合約檢查標記了該陳述，例如因為結論重複了前提。 |
| `theorem-no-proof-body` | 該宣告沒有證明主體。 |
| `theorem-trivial-true` | 主體不包含任何可計數的步驟。此標籤對命題的真偽不作任何保證。 |
| `theorem-axiom-only` | 唯一的證明標頭（head）符合同一檔案中的某個公理宣告。同名的定理參數優先權較高。 |
| `theorem-single-application` | 單一次套用（application）至另一個目標，包含未解析的名稱。 |
| `theorem-single-step` | 其他單一步驟，例如求解器策略或單純假設（bare hypothesis）。 |
| `theorem-multi-step` | 多於一個可計數的步驟。 |

走訪器會計算證明項與 `exact` 運算式中的巢狀呼叫和閉包。它將 `apply` 連同其引數計為單一策略。即使特定執行路徑可能會跳過某些分支，它仍會走訪所有分支。認許（admission）的優先順序高於所有其他主體分類。

標頭屬於語法層級的線索。稽核無法確立某個呼叫實際解析至哪個匯入的宣告，也無法得知憑證遞移使用了哪些公理。參數可以提供證據，而 `requires` 子句可以讓結果成為條件式的。但兩者都無法確立見證值確實存在。

## JSON 結構描述（v3） {#json-schema-v3}

| 欄位 | 內容 |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`、`"syntax-only"`、`false`。 |
| `scanned_files`, `parsed_files` | 檢視的檔案數，以及取得可用語法樹的檔案數。 |
| `parse_errors`, `parse_error_details` | 清單無法讀取或剖析的檔案，含路徑與原因。 |
| `rejected_files`, `source_errors`, `source_error_details` | 已剖析但帶有阻斷性診斷訊息的檔案、診斷訊息數量及其細節。來自這些檔案的資料列仍維持可見。 |
| `totals`, `by_lineage` | 依型態統計的計數。路徑元件 `msfs` 與 `diakrisis` 定義了兩個譜系（lineage）群組。 |
| `rows` | 檔案、宣告名稱、型態、步驟計數、`parameter_count` 與 `requires_count`。 |

對於單一具名步驟，`head` 會給出名稱，而 `head_origin` 則描述對應的宣告或參數。未匹配到的名稱其來源標記為 `unresolved`。當沒有單一裸名稱時，這兩個欄位皆為 null。`review_required` 旗標會突顯淺層或缺失的主體、認許（admissions）、合約發現的問題以及公理宣告。此值為 false 並不代表證明已經過驗證。

即使 JSON 清單中包含資料列，失敗的檔案檢查仍會產生非零的結束狀態。在使用統計數字之前，請同時檢查結束狀態與診斷陣列。

## CI 關卡模式 {#ci-gate-pattern}

專案可以利用此清單來拒絕缺少證明主體或未預期的公理宣告。這類檢查強制維持原始碼整潔度（source hygiene）。切勿將「更多證明步驟」當作正確性的代理指標：那樣只會變相鼓勵將證明項拆成毫無意義的中間繫結。

若要進行證明准入，請要求一致的形式化陳述、明確的假設，以及成功的憑證重播。請加入修改結論、前提或繫結變數的負面控制測試，並要求它們遭到拒絕。語法清單與憑證關卡各自服務於不同的目的。

## 將 `axiom` 晉升為 `theorem` {#promoting-axiom-to-theorem}

1. 以完整的作用域與假設陳述原始數學命題。
2. 定義賦予這些詞彙形式化意義的載體與關係。
3. 建構該確切陳述的證明項。任何剩餘前提都屬於產出之條件式定理的一部分，必須維持可見。
4. 檢查該證明項、保留其原始碼對應關係，並驗證對結論進行實質竄改的案例會遭到拒絕。

將斷言替換為傳回 `true` 的存取器、直接假定結論，或堆疊 `apply` 步驟，都無法完成這個程序。實用的抽象定理可以對介面進行量化，但將其套用至具體模型時，仍然必須先確立該介面的各項條件。

## `core.math` 提供的載體協定 {#carrier-protocols-shipped-in-core-math}

諸如 `core.math.s_definable.class_s_s`、`core.math.absolute_layer`、`core.math.strata` 與 `core.math.diakrisis_primitive` 等模組提供了載體介面。它們的名稱與布林存取器本身並不能認證對應的數學結果。舉例來說，一個非負的閉包深度欄位在沒有表示證明與閉包證明的情況下，並不能確立某個物件屬於特定的語意閉包類別。

## 彙總型 `theorem` 宣告 {#aggregator-theorem-declarations}

合併多個具名結果時，必須檢查它們套用時的確切型別與前提。解析 `apply` 圖中的每一個相依項目雖然有用，但並不能證明彙總後的結論。當部分相依項目已經擁有有效的原生憑證時，適用完全相同的規則：它們的判定必須與彙總證明所採用的陳述完全一致。

## 相關介面 {#related-surfaces}

- [證明匯出](./proof-export.md)：獲准的格式與原始碼連結認證。
- [框架公理](./framework-axioms.md)：明確的信任清單。
- [核心模組對照表](./kernel-module-map.md)：檢查器與診斷模組。
- [稽核協定](../architecture-types/audit-protocol.md)：各關卡的證據與結束行為。
