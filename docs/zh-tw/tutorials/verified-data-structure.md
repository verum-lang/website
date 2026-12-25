---
sidebar_position: 3
title: "經過驗證的資料結構"
description: "實作已排序清單——並使用 SMT 證明排序不變量。"
locale: "zh-tw"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "496cb43a04995bb3"
slug: "/zh-tw/docs/tutorials/verified-data-structure"
---

# 經過驗證的資料結構 {#a-verified-data-structure}

**預計時間：60 分鐘。先備知識：[精化型別](/zh-tw/docs/language/refinement-types)、[漸進式驗證](/zh-tw/docs/verification/gradual-verification)。**

我們將建立 `SortedList<T>`——一個由型別系統保證已排序的清單。編譯器會證明每一次變更操作都維持該不變量。

## 1. 型別定義 {#1-the-type}

`src/sorted_list.vr`：

```verum
mount core.collections.List;

/// 精化型別的已排序清單：每個操作都會維持 `xs[i] <= xs[i+1]`。
public type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// 具名述詞——可映射至 SMT。
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

到此為止，`SortedList<T>` 是 `List<T>` 的精化型別——編譯器要求此型別的每一個值都必須滿足 `is_sorted`。

## 2. 建構 {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // 空洞為真：空清單沒有任何相鄰元素對。
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

編譯器會檢查這兩個 `ensures` 子句。空洞量詞會立即完成驗證——第一個證明只需花費求解器約 8 ms。

## 3. 插入 {#3-insertion}

這是困難的情況。我們需要證明將元素插入正確位置後，清單依然保持已排序狀態。

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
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
fn remove_at<T: Ord>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(result.0),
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
fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(result),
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
        invariant is_sorted(&out)
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant is_sorted(&out)
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

迴圈不變量才是真正關鍵的功夫。每一行分別編碼了：
1. 迴圈索引皆在有效邊界內。
2. 輸出的長度等於已消耗索引的總和。
3. 目前為止的輸出已排序。
4. 輸出中的每個元素都 ≤ `a` 中尚未消耗的每個元素。
5. 對 `b` 亦同。

具備這五個不變量，求解器就能完成後置條件的驗證。若缺少 (4) 與 (5)，則無法完成——最後推進來的元素會留下未經證明的相鄰關係。

## 6. 測試 {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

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
    fn insert_preserves_sort_forall(xs: SortedList<Int>, x: Int) {
        let ys = insert(xs.clone(), x);
        assert(is_sorted(&ys));
        assert_eq(ys.len(), xs.len() + 1);
    }
}
```

性質測試對於精化型別的程式碼特別有價值——它能以隨機輸入交叉驗證求解器的證明。

## 7. 執行 {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal,   9 ms)
   [verify] SortedList.merge       ✓ (formal, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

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
