---
sidebar_position: 4
title: 合約
description: "Verum 文件：合約。"
locale: "zh-tw"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/zh-tw/docs/verification/contracts"
---

# 合約 {#contracts}

合約將前置條件、後置條件與不變量附加到函式與迴圈上。它們是連結「我認為這會成立」與「編譯器已證明這會成立」之間的橋樑。

:::note{title="`verum check` 不會執行 SMT 義務檢查階段"}
`verum check` 會進行型別檢查，對於無法靜態派發的項目則退回至執行期斷言——它不會呼叫求解器，因此無法回報任何類型的合約失敗。`verum verify` 才是專門透過 SMT 消除 `requires`/`ensures`/精化義務並能在失敗時報錯的入口點。若您想查看合約違反且 `verum check` 沒有回報任何錯誤，這是預期行為——請改用 `verum verify`。
:::

## 子句語法一覽 {#clause-syntax-at-a-glance}

Verum 接受兩種等價形式的合約子句。

**獨立形式（Bare form）**——每個子句關鍵字單獨佔據簽章中的一行。每個前置條件各自使用一個 `requires`；每個後置條件各自使用一個 `ensures`。這是整個標準程式庫與 `vcs/specs/L1-core/proof/contracts/` 下 VCS 一致性規格所採用的形式：

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

**`where` 形式**——適用於僅含單一 `ensures` 的單行簽章：

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

目前編譯器強制執行兩個語法限制：

1. `where requires` 無法剖析——請在獨立的簽章行上使用單純的 `requires` 關鍵字。
2. 每個前置條件／後置條件都必須各自使用關鍵字；在同一行以逗號串接（例如 `requires a, b, c` 或 `ensures x, y`）會剖析失敗。每個子句皆須重複該關鍵字。

## `requires` — 前置條件 {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

多個前置條件：重複使用 `requires` 關鍵字（不可在同一行以逗號串接）。

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

每個呼叫端都必須滿足所有 `requires` 子句的合取——這是本節提出的規範主張，但就實測結果而言目前尚未成立。已直接使用 `verum verify` 檢查以字面值 `0` 呼叫 `fn divide(a: Int, b: Int) -> Int requires b != 0 { a / b }` 的情況：`divide` 與其呼叫端均回報 `Proved`，而非失敗。**原先此處的輸出紀錄已被移除而非修正**——該輸出無論在格式上（實為每個函式附帶原始反例的報告，而非錨定原始碼的 `error[...]` 區塊）從未符合真實的 `verum verify` 輸出，且鑑於該主張本身無法重現，展示「修正後」的輸出紀錄反而會將通過的檢查誤導為失敗。呼叫端是否會強制檢查前置條件的建立仍是一個待解決的問題，而非文件缺漏。

前置條件能自然地與精化型別組合。上述寫法等價於：

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

當前置條件僅涉及單一參數時，優先採用精化型別形式；當條件橫跨多個參數或參考外部狀態時，優先採用 `requires` 子句：

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — 後置條件 {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

每個 `ensures` 關鍵字接受一個布林運算式；多個子句透過重複該關鍵字進行合取。`result` 參考函式的回傳值。

## 迴圈 `invariant` 與 `decreases` {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** 在進入迴圈時與每次疊代結束後皆須成立。
- **`decreases`** 是一個良基度量（well-founded measure），在每次疊代中嚴格遞減——用以證明終止性。

若未明確提供 `decreases`，編譯器會嘗試從迴圈結構推斷（例如 `while i < n` 搭配 `i += 1`）。當推斷失敗時，由您明確提供。

## `throw` 與錯誤框架 {#throw-and-the-error-frame}

帶有 `throws(E)` 的函式承諾在其錯誤情況下也遵守合約：

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int64 = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## 合約中的 `forall` / `exists` {#forall-exists-in-contracts}

有界量詞是一等公民：

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

無界量詞（`forall i: Int. ...`）雖被允許，但可能會降低證明效能；求解器通常需要觸發條件（triggers）。

## `old()` — 參考先前狀態 {#old-referring-to-prior-state}

在會修改狀態的方法後置條件中，`old(self.field)` 參考進入呼叫時該欄位的值：

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## 合約繼承 {#contract-inheritance}

協定可以宣告合約；實作必須滿足這些合約：

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

每一個 `implement Stack<T> for X` 都必須滿足這些合約；編譯器會針對每個實作的每個方法發出一個證明義務。

## 將合約作為文件 {#contracts-as-documentation}

通過驗證的合約同時也能作為文件。文件產生工具（`verum doc`）會將它們擷取至產生的參考文件中：

```verum
/// 從 `from` 轉帳 `amount` 至 `to`，假設兩個帳戶皆不相同且 `from` 具有足夠餘額。
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## 分離邏輯（精選案例） {#separation-logic-selected-cases}

分離斷言表達堆積（heap）單元格的精確所有權與互斥組合（disjoint composition）。明確的 SMT API 為 `verum_smt::separation_logic::SepLogicEncoder`。它會檢查斷言之間的蘊涵關係；它本身並不證明函式主體的記憶體存取，也不提供可重播的核心憑證。原始碼呼叫保留其宣告語意；函式名稱本身不會選取空間語意。

目前支援的核心涵蓋空堆積、單例所有權、分離合取以及有界純量邏輯。一般陣列分割與遞迴配置尚未由此編碼器建立。確切語意、不支援的情況與原始碼整合邊界請參閱[分離邏輯](./separation-logic.md)。

## 延伸閱讀 {#see-also}

- **[漸進式驗證](/zh-tw/docs/verification/gradual-verification)** —
  各項合約於何時接受檢查。
- **[精化反射](/zh-tw/docs/verification/refinement-reflection)**
  — 使用反射述詞擴展合約詞彙。
- **[證明](/zh-tw/docs/verification/proofs)** — 當合約需要手動消除義務時的處理方式。
