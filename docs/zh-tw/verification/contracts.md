---
sidebar_position: 4
title: 合約
description: "Verum 文件：合約。"
locale: "zh-tw"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/zh-tw/docs/verification/contracts"
---

# 合約 {#contracts}

合約將前置條件、後置條件與不變量附加到函式與迴圈上。它們是連結「我認為這會成立」與「編譯器已證明這會成立」之間的橋樑。

:::note{title="verum check 不會執行 SMT 義務檢查階段"}
`verum check` 會進行型別檢查，對於無法靜態派發的項目則退回至執行期斷言——它不會呼叫求解器，因此無法回報任何類型的合約失敗。`verum verify` 才是專門透過 SMT 消除 `requires`/`ensures`/精化義務並能在失敗時報錯的入口點。若您想查看合約違反且 `verum check` 沒有回報任何錯誤，這是預期行為——請改用 `verum verify`。
:::

## 選擇契約形式 {#choosing-a-contract-form}

| 形式 | 附加對象 | 最適用情境 |
|---|---|---|
| 精化型別（`Int { self != 0 }`） | 型別定義或參數 | 隨值在任何傳遞或儲存處皆成立的不變量 |
| `requires` | 函式簽章 | 關聯多個引數的前置條件（例如 `lo <= hi`、`idx < xs.len()`） |
| `ensures` | 函式簽章 | 針對 `result` 及與輸入之間關係的後置條件 |
| `old(expr)` | `ensures` 內部 | 將已變更的呼叫後狀態關聯至呼叫前狀態（例如 `self.len == old(self.len) + 1`） |
| `invariant` / `decreases` | `while` / `for` 迴圈與遞迴 | 歸納迴圈性質與良基終止度量（well-founded termination measure） |

## 快速入門 — 通過與反例 {#quick-start}

撰寫一個帶有前置條件與後置條件的函式，接著執行 `verum verify`，讓 SMT 求解器證明（或反駁）該義務：

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

執行 `verum verify` 會在所有滿足 `hi >= 0` 的輸入上消解該後置條件：

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

如果您破壞了 `else if` 分支（`if x < 0 { 0 } else { x }`），求解器會產生一個具體的反例，而非靜默的執行期錯誤：

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### 可執行的合約檢查 {#runnable-contract-check}

執行一個由 `requires` 與 `ensures` 子句守護的函式，驗證器會在執行前檢查這些條件：

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## 子句語法一覽 {#clause-syntax-at-a-glance}

Verum 接受兩種等價形式的合約子句。

**獨立形式（Bare form）**——每個子句關鍵字引入一個或多個以逗號分隔的述詞（即 `grammar/verum.ebnf` 中的 `requires_clause` / `ensures_clause`）。在獨立行上重複使用關鍵字是整個標準程式庫與 `vcs/specs/L1-core/proof/contracts/` 下 VCS 一致性規格所採用的慣例：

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

在單一 `requires` 或 `ensures` 子句上使用以逗號分隔的清單（例如 `requires pre1, pre2` 或 `ensures post1, post2`）會由同一條規則剖析並以相同方式進行合取。

**`where` 形式**——適用於後置條件（`where ensures expr`）：

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

請注意 `where requires` 無法剖析——請務必在簽章上使用獨立的 `requires` 關鍵字撰寫前置條件。

## `requires` — 前置條件 {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

多個前置條件既可重複使用 `requires` 關鍵字，亦可在單一 `requires` 子句上以逗號分隔述詞：

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

從語意上來說，在驗證被呼叫端函式主體時，`requires` 子句會被假設為前提，並陳述呼叫端預期應滿足的前置條件。

:::note{title="目前的呼叫端強制執行邊界"}
`verum verify` 在檢查被呼叫端函式主體時會假設 `requires` 子句成立，但跨任意呼叫點的呼叫端 `requires` 子句消解尚未統一強制執行。若需要於呼叫點立即拒絕，請將精化型別直接附加於參數上（例如 `b: Int { self != 0 }`），或明確進行守衛檢查。
:::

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

每個 `ensures` 子句接受一個或多個以逗號分隔的布林運算式；重複 `ensures` 會將所有後置條件進行合取。`result` 參考函式的回傳值。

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
    let n: Int = s.parse_int()?;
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
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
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
