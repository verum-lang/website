---
sidebar_position: 10
title: "分離邏輯"
description: "精確的堆積所有權、支援的分離斷言，以及 SMT 蘊涵檢查與程式驗證之間的邊界。"
slug: "/zh-tw/docs/verification/separation-logic"
locale: "zh-tw"
canonicalId: "verification/separation-logic"
canonicalSha256: "6c5e2ee53c477d45"
---

# 分離邏輯 {#separation-logic}

分離邏輯（Separation logic）用來描述程式在記憶體中所擁有的內容。
指向斷言（points-to assertion）擁有單一儲存格；
分離合取（separating conjunction）則將斷言組合於互不相交的儲存格上。
這使得區域推理（local reasoning）成為可能：
一項操作可以在無須描述無關區域內每一個儲存格的情況下，維持該區域不受影響。

Verum 的 SMT 分離編碼器負責檢查堆積斷言之間的蘊涵關係。
單靠它本身並不會驗證函式主體的執行，也不會產生經核心檢查的證明。
在為記憶體安全宣稱挑選所需證據時，這項區別至關重要。

## 快速開始 {#quick-start}

僅透過單一 `&mut` 參考（`swap_slots`）異動互不相交的欄位，完全不產生任何別名衝突：

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## 與 Verum 標準程式庫及驗證層的關係 {#relationship-to-stdlib}

| 層級 | 位置 | 提供的能力 |
|---|---|---|
| 代數分離邏輯模型 | [`core.logic.separation`](/zh-tw/docs/stdlib/logic) | 供使用者工具與測試使用的純 Verum 資料型別（`HeapAssertion`、分離合取、框架規則模型） |
| SMT 蘊涵編碼器（本頁） | `verum_smt::separation_logic::SepLogicEncoder` | 針對 `PartialHeap` 斷言執行自動求解器檢查（`Valid` / `Invalid` / `Unknown`） |
| 程式層級堆積三元組 | `verum_verification::separation_logic::verify_triple` | 基於相同空間代數的單一顯式堆積指令檢查 |
| 可信證明採信 | `verum_kernel` | 認證證明宣稱所需的獨立核心重新檢查 |

## 堆積斷言 {#heap-assertions}

蘊涵後端為 `verum_smt::separation_logic::SepLogicEncoder`。
其空間操作使用共用的 `verum_smt::partial_heap::PartialHeap` 代數。
它以一個值陣列與一個布林配置對照表來表示部分堆積，兩者皆以 64 位元位址作為索引。
值為 64 位元字組（word）。
僅有已配置的儲存格屬於該堆積。

下方的記法描述的是邏輯，而非可執行的 Verum 語法。

| 斷言 | 意義 |
|-----------|---------|
| `emp` | 所擁有的定義域為空。 |
| `x ↦ v` | 所擁有的定義域恰好僅包含 `x`，其值為 `v`。 |
| `P ∗ Q` | 整個所擁有的定義域分割為兩個互不相交的部分，分別滿足 `P` 與 `Q`。 |
| `P ∧ Q`, `P ∨ Q` | 在同一堆積上的一般合取或析取。 |
| `pure(b)` | 獨立於堆積所有權之外的布林命題。它不要求空堆積。 |
| `∃x. P`, `∀x. P` | 對字組值進行量化，具有詞法綁定與遮蔽（shadowing）語意。 |
| `P −∗ Q` | 任何滿足 `P` 的不相交擴充都會使合併後的堆積滿足 `Q`。 |
| 具名述詞 | 由其名稱、所有引數與所擁有堆積構成的不透明關係。它無法檢視未擁有的值。 |

舉例來說，`x ↦ a ∗ y ↦ b` 要求相異的位址，並恰好擁有兩個儲存格。
它並不會蘊涵 `x ↦ a`：該結論會丟棄第二個擁有的儲存格。
相較之下，`P ∗ emp` 與 `emp ∗ P` 具有與 `P` 相同的意義。
分割見證（partition witness）對於每一條斷言皆為區域性的，包含結論中的斷言在內。

重複出現的自由變數在整個驗證義務中保持其識別身份。
綁定變數僅在其量詞主體內隱藏外層變數。
具名述詞沒有隱含定義：假設某個述詞並不能推得不同名稱、不同引數或特定形狀。

## 純量運算式與不支援的記憶體配置 {#scalar-expressions-and-unsupported-layouts}

編碼器接受布林邏輯、字組相等性與有號比較，以及字組加法、減法、乘法與取負。
算術運算以 64 位元字組大小為模數（modulo）。
整數常值必須落在有號 64 位元範圍內，且為無後綴或明確標註 `i64`。
其他位寬、無號後綴、單位後綴、任意呼叫與不支援的運算式形式都會產生編碼錯誤。
同一個驗證義務中，變數不能同時作為布林值與字組使用。
這些是編碼器自身的語意，並非針對任意原始碼型別或受檢算術的轉譯保證。

空的串列區段（list-segment）基底情況要求相等的端點與空堆積。
非空的串列區段、樹、區塊（block）與陣列區段在此編碼器中缺乏精確的配置／定義域定義，因此會遭到拒絕。
增加展開預算並不會補齊這項缺失的定義。
達到工作上限也絕不會將未完成的斷言替換為 `true`。

## 結果與證據 {#results-and-evidence}

`verify_entailment` 會詢問前提與結論的否定是否能同時成立：

| 結果 | 解讀 |
|--------|----------------|
| `Valid` | 求解器判定所編碼的反例條件為不可滿足。 |
| `Invalid` | 求解器找到了所編碼蘊涵關係的反例。 |
| `Unknown` | 求解器無法判定，包含逾時或理論支援不完整。 |
| 編碼錯誤 | 該斷言使用了編碼器無法表示的語意。 |

`verum_smt::separation_recognizer` 中的顯式 AST 解讀 API 會將編碼錯誤對應為 `Unknown`。
它不會解析原始碼宣告。
求解器結果是針對所編碼斷言的證據。
可信核心認證則額外需要對同一命題提供由可信核心檢查的證明。

## 顯式堆積指令 {#explicit-heap-commands}

Rust 相容性 API `verum_verification::separation_logic::verify_triple`
與其診斷性求解器支援變體會使用相同的空間代數檢查單一顯式堆積指令。
此前端採用數學整數位址與數值。
它不會靜默將其改為環繞（wrapping）機器字組，也不會建立與任意 Verum 函式主體之間的對應關係。

寫入會更新所指定位址的值並保留其他儲存格。
載入會在求值位址後將選定的值指派給目標；釋放則會將該儲存格從所擁有的定義域中移除。
即使後置條件為 `true`，每項操作仍必須確立所有權。
配置（allocation）要求有可用位址、保留已佔用的儲存格，並針對每一個全新選擇檢查後置條件。
資源耗盡不會使驗證義務空洞地通過。

支援的純量項包含整數常值與變數、加法、減法、乘法、取負、絕對值，以及基於受支援整數比較的條件式。
空間量詞會依詞法綁定整數。
欄位需要已宣告的配置；結構化與布林堆積值則需要顯式表示法。
此 API 會拒絕這些缺失的解讀與不支援的純公式。
求解器的不確定性仍視為錯誤。
較舊的符號公式產生輔助函式並不在此指令驗證路徑的涵蓋範圍內。

## 原始碼整合與區域推理 {#source-integration-and-local-reasoning}

原始碼定理與通用 SMT 轉譯會保留函式呼叫的原始宣告形式。
諸如 `emp` 與 `points_to` 等名稱本身並不賦予任何特殊的邏輯權威。
定理驗證器檢查的是實際命題與其證明主體；
相符的前置條件與後置條件無法替代該命題，也無法繞過失敗的策略。

編譯器會回傳一個包含繁飾後目標、初始假設與證據種類（假設、策略解除或顯式承認）的 `ProofSummary`。
這份中繼資料並非核心憑證。
綁定於宣告的空間述詞繁飾與分離邏輯專用的原始碼至核心證明鏈目前尚未實作。
請僅依照其文件化的解讀來使用顯式 SMT 斷言 API。

`core/logic/separation.vr` 與 `verum_kernel::separation_logic` 中的 `HeapPredicate` 和 `HoareTriple` 載體用來描述斷言與三元組。
它們的存在並不代表已具備文字酬載的無損繁飾、主體驗證或證明重播能力。
不透明的文字並非可執行的堆積模型。

當操作無法修改某個無關的堆積區域時，框架規則（frame rule）會保留該區域。
將此規則套用於真實程式時，需要完整的所有權足跡以及該操作實際的記憶體存取資訊。
現有的足跡輔助函式尚未針對任意配置或具名述詞建立這一點。
不應由本文所述的基本蘊涵支援直接推斷出具備通用自動框架化（automatic framing）與陣列區域證明能力。

針對一般程式合約，請從[合約](./contracts.md)開始閱讀。
關於證明證據及其信任邊界，請參閱[可信核心](./trusted-kernel.md)。
