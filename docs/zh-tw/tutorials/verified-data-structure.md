---
sidebar_position: 3
title: "經過驗證的資料結構"
description: "實作已排序清單——並使用 SMT 證明排序不變量。"
locale: "zh-tw"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/zh-tw/docs/tutorials/verified-data-structure"
---

# 經過驗證的資料結構 {#a-verified-data-structure}

**預計時間：60 分鐘。先備知識：[精化型別](/zh-tw/docs/language/refinement-types)、[漸進式驗證](/zh-tw/docs/verification/gradual-verification)。**

我們將建立 `SortedList<T>`——一個由型別系統保證已排序的清單。編譯器會證明每一次變更操作都維持該不變量。

## 快速開始 {#quick-start}

在加入正式的 SMT 證明之前，先直接在 `fn main()` 中執行核心的排序插入不變量檢查：

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## 專案設定 {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

依下方所示建立 `src/sorted_list.vr`，接著執行 `verum verify` 以消解 `@verify(formal)` 證明義務（注意：`List<T>` 亦提供內建的 `is_sorted(&self)` 方法用於執行期檢查；此處我們定義一個純自由述詞，讓 SMT 求解器能直接將其映射）。

## 1. 型別定義 {#1-the-type}

`src/sorted_list.vr`：

```verum
mount core.collections.List;

/// 精化型別的已排序清單：每個操作都會維持 `xs[i] <= xs[i+1]`。
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// 具名述詞——可映射至 SMT。
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

到此為止，`SortedList<T>` 是 `List<T>` 的精化型別——編譯器要求此型別的每一個值都必須滿足 `is_sorted`。

## 2. 建構 {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // 空洞為真：空清單沒有任何相鄰元素對。
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

編譯器會檢查這兩個 `ensures` 子句。空洞量詞會立即完成驗證。

## 3. 插入 {#3-insertion}

這是困難的情況。我們需要證明將元素插入正確位置後，清單依然保持已排序狀態。

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point 會回傳第一個滿足 out[i] >= x 的索引 i。
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**求解器需要證明的內容**：

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

SMT 後端能透過以下條件推導出結果：

1. `pos` 滿足 `∀ j < pos. xs[j] < x` 以及 `∀ j ≥ pos. xs[j] ≥ x`（`partition_point` 經映射後的定義）。
2. 原本的 `xs` 已經排序（來自輸入型別）。
3. 對 `i` 進行分案討論：唯一需要關注的情況是 `i = pos - 1` 或 `i = pos`，即新元素相鄰的位置。

## 4. 移除 {#4-removal}

```verum
@verify(formal)
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

前置條件 `0 <= index < xs.len()` 確保索引存取安全；求解器會證明刪除一個元素後依然保持已排序（任何剩餘的相鄰元素對，原本在輸入中就已是相鄰或遞增的一對）。

## 5. 合併 {#5-merge}

```verum
@verify(formal)
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

迴圈不變量才是真正關鍵的功夫。每個迴圈皆攜帶維持 `is_sorted(&out)` 與 `out.len() == i + j` 所需的歸納事實：
1. 迴圈索引維持在邊界內（`0 <= i <= a.len()`、`0 <= j <= b.len()`），且一旦離開主迴圈，至少有一個輸入已消耗完畢（`i == a.len() || j == b.len()`）。
2. 輸出的長度等於已消耗索引的總和（`out.len() == i + j`）。
3. 目前為止的輸出已排序。
4. 輸出中的每個元素都 ≤ `a` 中尚未消耗的每個元素（且在 `b` 可能仍有剩餘元素時對 `b` 亦同）。

兩個尾端迴圈也必須同樣保持長度與上界不變量——否則，求解器無法消解 `result.len() == a.len() + b.len()`，也無法證明每個附加的尾端元素仍 ≥ 先前 `out` 的最大值。

## 6. 測試 {#6-tests}

`verum test` 會探索 `tests/` 目錄下 `.vr` 檔案中的頂層 `@test` 與 `@property` 函式。請建立 `tests/sorted_list_test.vr`：

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

@test
fn insert_preserves_sort() {
    let xs: SortedList<Int> = empty();
    let xs = insert(xs, 3);
    let xs = insert(xs, 1);
    let xs = insert(xs, 2);
    assert(is_sorted(&xs));
    assert_eq(xs, [1, 2, 3]);
}

@test
fn merge_produces_sorted() {
    let a: SortedList<Int> = [1, 3, 5];
    let b: SortedList<Int> = [2, 4, 6];
    let c = merge(a, b);
    assert_eq(c, [1, 2, 3, 4, 5, 6]);
}

@property
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

請注意 `insert_preserves_sort_forall` 會先產生一般的 `List<Int>`，再將其排序後傳入 `insert`。`@property` 執行器會針對數值型 `Int` 精化型別（例如 `Int{ it >= 0 && it <= 100 }`）自動推導有界產生器，但諸如 `is_sorted(self)` 之類的結構性集合述詞若直接置於參數上，則會退回無約束產生——從產生的 `List<Int>` 建構出合法的 `SortedList<Int>`，可確保每個取樣案例皆滿足前置條件並能乾淨地縮減（shrink）。

## 7. 執行 {#7-run}

使用 `verum verify` 執行形式化驗證，並使用 `verum test` 執行單元測試與性質測試：

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

預設情況下，`@property` 會執行 256 組產生的測試案例（可透過 `verum.toml` 中的 `[test].proptest_cases` 或 `@property(runs = ...)` 進行組態）。

## 疑難排解 {#troubleshooting}

如果 `merge` 驗證耗時超過 5 秒，請嘗試：

- 僅針對 `merge` 升級為 `@verify(thorough)`——這會讓可用的求解器配接器（adapter）與基於策略的證明搜尋競速執行；專精於量詞推理的配接器在巢狀 `forall` 上通常更快。
- 將不變量 4 與 5 拆分成各自具名描述相鄰性質的輔助述詞。
- 讓證明快取在多次建置間持續保存（預設開啟），首次較慢的建置便不會重複發生。

## 你學到了什麼 {#what-you-learned}

- 將 `SortedList<T>` 定義為 `List<T>` 的精化型別。
- 映射述詞（reflected predicates）——會轉換成 SMT 定義的純函式。
- `where ensures` 後置條件。
- 迴圈不變量：**每一個**歸納步驟都必須明確寫出。
- 用於終止性證明的 `decreases`。
- SMT 求解器負責證明不變量；你負責撰寫它們。

## 下一步 {#next}

- **[證明](/zh-tw/docs/verification/proofs)** —— 當 SMT 不敷使用時，撰寫證明項（proof term）。
- **[SMT 路由](/zh-tw/docs/verification/smt-routing)** —— 求解器配接器如何決定要分派哪些任務。
- **[精化模式](/zh-tw/docs/cookbook/refinements)** —— 常見的慣用寫法。
