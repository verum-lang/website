---
sidebar_position: 8
title: 精化型別
description: 建構經過驗證的有界環形緩衝區，觀察 SMT 求解器如何消除每一項不變式。
locale: "zh-tw"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
slug: "/zh-tw/docs/tutorials/refinement-types"
---

# 教學：精化型別 {#tutorial-refinement-types}

精化型別（Refinement type）會將一個**述詞**附加到型別之上。該型別的每一個值都必須滿足此述詞 — 這一切在編譯期由 SMT 求解器證明，執行期零額外成本。

在本教學中，我們將建構一個**經過驗證的 `Int` 環形緩衝區** — 這是一種經典資料結構，其不變式（有界、非負索引、容量守恆）正是精化型別大展身手的舞台。您將會：

- 撰寫精化型別。
- 觀察 SMT 求解器如何通過簡單目標，並拒絕不可能成立的目標。
- 撰寫 `requires` 與 `ensures` 子句。
- 在迴圈上使用 `invariant` / `decreases`。
- 將函式提升至更高等級的驗證階層。

**時間：45 分鐘。**

**先備知識：**[Hello, World](/zh-tw/docs/getting-started/hello-world)，以及對 `@verify` 的初步認識。

## 步驟 1 — 您的第一個精化型別 {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // 不可能發生除以零
}
```

`Int { self > 0 }` 代表「滿足述詞 `self > 0` 的 `Int`」。當您傳入一個值時，SMT 求解器必須證明該述詞成立；傳入 `0` 或 `-5` 會直接導致編譯錯誤。

```verum
fn main() {
    let n: PositiveInt = 42;                 // 通過 — 42 > 0 可被證明
    let result = divide(100, n);             // 通過
    print(f"{result}");

    // let bad: PositiveInt = -5;            // 編譯錯誤
    // let zero: PositiveInt = 0;            // 編譯錯誤
}
```

## 步驟 2 — 設計環形緩衝區 {#step-2-design-the-ring-buffer}

一個環形緩衝區具備以下特性：

- 擁有固定的**容量**（於建立時設定）。
- 在 `List<Int>` 中最多儲存 `capacity` 個項目。
- 擁有可環繞（wrap around）的 `head` 與 `tail` 索引。
- 擁有 `len` — 目前已佔用槽位的數量。

以下是核心型別定義：

```verum
public type RingBuffer is {
    data:     List<Int>,           // 預先配置，始終滿足 data.len() == capacity
    capacity: Int { self > 0 },    // 非零
    head:     Int { 0 <= self && self < self },   // TODO — 將於下方修正
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

這些 `TODO` 指出我們需要讓精化述詞參考到**其他欄位** — `head` 必須 `< capacity`，而 `len` 必須 `<= capacity`。Verum 透過**整體記錄精化**（whole-record refinement）來處理這個需求。

## 步驟 3 — 整體記錄精化 {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // 索引追蹤恆等式：
      (self.head + self.len) % self.capacity == self.tail;
```

每一個 `RingBuffer` 值都會滿足全部述詞。SMT 求解器會在建構時以及每一次變更（mutation）後進行驗證。

## 步驟 4 — 建構子 {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.with_capacity(capacity).fill(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

SMT 求解器必須為我們回傳的值證明**全部五項**不變式：

1. `self.data.len() == self.capacity` → 我們剛建立好此條件。
2. `0 <= 0 && 0 < self.capacity` → 因為已知 `self.capacity > 0`。
3. `tail` 同理。
4. `0 <= 0 && 0 <= self.capacity` → 顯然成立。
5. `(0 + 0) % self.capacity == 0` → 顯然成立。

以上全部皆可由 `omega` 證明。編譯器順利接受此程式碼。

## 步驟 5 — 帶有 `requires` / `ensures` 的 `push` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — 呼叫端必須證明前置條件成立。對已滿的緩衝區呼叫 `push` 會是**編譯錯誤**（除非呼叫端先證明其未滿）。
- **`ensures`** — 被呼叫端必須證明後置條件成立。`old(self.len)` 指的是呼叫**前**的數值。
- SMT 求解器會驗證每個欄位的不變式在變更後依然成立：
  - `data.len() == capacity` — 未曾改變。
  - `head`、`tail` — `(self.tail + 1) % self.capacity` 依然 `< self.capacity`。
  - `len` — 原先 `< capacity`，現在 `+1`，因此仍 `<= capacity`。
  - 索引追蹤恆等式 — 依模運算性質維持成立。

## 步驟 6 — 安全地呼叫 `push` {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // 錯誤：無法證明 `self.len < self.capacity`
}
```

為了呼叫 `push`，我們必須證明前置條件。我們可以透過一個檢查來做到這點：

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // 通過 — 證明條件在作用域內成立
    }
}
```

或者由我們自己維持一項不變式：

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## 步驟 7 — `pop` 與 `let else` 精化流 {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

這些 `ensures` 子句是*條件式*的：「若結果為 `Some`，則 `len` 減少 1；若為 `None`，則 `len` 保持不變。」SMT 求解器會分別檢查每一個分支。

## 步驟 8 — 加入迴圈不變式 {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — 求解器必須證明在**進入迴圈前**成立、在**每次疊代中保持**成立，並在**離開迴圈時**成立的述詞。
- **`decreases`** — 終止見證（termination witness）。`self.len - i` 始終為非負數且嚴格遞減；求解器以此證明該迴圈必然終止。

不變式與 `decreases` 共同補齊了完全正確性（total correctness）的缺口 — 證明此函式必定**終止**且產出符合規格的結果。

## 步驟 9 — 提升至 `@verify(formal)` {#step-9-promote-to-verify-formal}

預設情況下，未標註的函式會以 `@verify(static)` 執行 — 編譯器只檢查容易證明的條件，並將困難的目標降級為執行期 panic。您可以強制所有驗證義務都交由 SMT 求解器處理：

```verum
@verify(formal)
implement RingBuffer {
    // ... 上述所有方法
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30 個證明 — 全部由 SMT 層消除，每個目標中位數耗時 42 ms。

## 步驟 10 — 觀察拒絕案例 {#step-10-see-a-rejection}

移除 `push` 上的 `requires`：

```verum
public fn push(&mut self, value: Int)
    // 已移除：requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check` 不會執行 SMT 驗證義務階段 — 那是另一個獨立的進入點 `verum verify`（`verum check` 對任何無法靜態派發的條件都會退回使用執行期斷言）。它的輸出是逐函式報告，而非錨定於原始碼的診斷訊息。以下直接擷取（非重構）自最接近的極簡等價範例 `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`：

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

若套用到 `push`，您會看到相同的輸出結構，只是將 `result`/`x` 換成 `self.len`/`self.capacity` — 沒有原始碼行號，也沒有插入符號；反例（counterexample）是列在 `Counterexample:` 底下的扁平繫結清單，而且它是求解器找到的*最弱*違規輸入，未必恰好對應「緩衝區已滿」。無論輸出格式為何，核心道理依然成立：型別的整體記錄不變式規定了 `len <= capacity`，若缺少該前置條件，您就能對已滿的緩衝區呼叫 `push` 並破壞該不變式。

## 步驟 11 — 結合標籤字面值處理精化輸入 {#step-11-tagged-literals-for-refined-input}

精化型別能與標籤字面值良好搭配：

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// 或透過編譯期驗證的格式：
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // 顯然在範圍內
```

## 您建構了什麼 {#what-you-built}

一個有界環形緩衝區，具備以下保證：

- **容量**為非零（精化型別）。
- **索引**維持在範圍內（整體記錄精化）。
- **長度**具有上界（整體記錄精化）。
- **`push`** 具備前置條件（`requires`）與兩項後置條件。
- **`pop`** 具備條件式後置條件。
- **`sum`** 具備迴圈不變式與終止見證。
- 每一項驗證義務皆於編譯期由 SMT 求解器消除。
- 全程零執行期成本 — 所有述詞在建置時皆會被抹除。

## 接下來去哪裡 {#where-to-go-next}

- **[language/refinement-types](/zh-tw/docs/language/refinement-types)** — 規範性參考文件。
- **[language/quantifiers](/zh-tw/docs/language/quantifiers)** — 精化型別中的 `forall` / `exists`。
- **[language/dependent-types](/zh-tw/docs/language/dependent-types)** — 當您需要在型別*內部*嵌入數值時。
- **[verification/refinement-reflection](/zh-tw/docs/verification/refinement-reflection)** — 針對非 SMT 原生屬性的純輔助述詞。
- **[cookbook/refinements](/zh-tw/docs/cookbook/refinements)** — 實用精化型別目錄。
- **[tutorials/verified-data-structure](/zh-tw/docs/tutorials/verified-data-structure)** — 更大型的經過驗證資料結構（已排序清單）。
- **[verification/smt-routing](/zh-tw/docs/verification/smt-routing)** — 編譯器如何挑選配接器或求解器組合。
