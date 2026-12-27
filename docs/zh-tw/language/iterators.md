---
sidebar_position: 24
title: 迭代器
description: "Iterator 協定、延遲轉接器、終結器，以及決定閉包參數需要幾個星號的參考規則。"
locale: "zh-tw"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/zh-tw/docs/language/iterators"
---

# 迭代器 {#iterators}

迭代器（iterator）是指任何能夠回應 `next` 方法的型別：

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

本頁介紹的所有其他功能——轉接器、終結器、`for` 迴圈、推導式（comprehensions）——皆建構在這個方法之上。只要型別實作了它，就能透過協定的預設方法免費獲得整套操作介面。

## 快速開始 {#quick-start}

使用 `while let` 驅動會產生 `Maybe` 的狀態步進器，並搭配借用 `&List<Int>` 的 `for` 迴圈：

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## 取得迭代器 {#getting-one}

在集合上呼叫 `iter()` 會產生一個進行**借用（borrows）**的迭代器：

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // 產生 &Int — xs 保持不變
```

這一點比表面上看起來更重要；如果某個閉包始終無法通過型別檢查，請務必閱讀下方的[參考規則](#references-and-how-many-stars)章節。

## 延遲轉接器 vs 急切方法 {#lazy-adapters-vs-eager-methods}

Verum 同時提供這兩種方式，而它們的差異直接體現在型別上：

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — 尚未計算任何元素
let b = xs.map(|x| x + 1);          // List<Int>   — 已計算並配置記憶體
```

`xs.iter().map(f)` 會建立一個小型記錄（record），用來持有來源迭代器與閉包。此時尚未觸及任何元素。而 `xs.map(f)` 則會立即走訪整個串列，並傳回一個新的串列。

當你需要串接多個操作時，請選用延遲（lazy）形式——它會將整條管線融合成單次走訪，且不會在過程中配置任何中間記憶體：

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // 單次走訪，無中間 List 配置
```

當你直接需要容器本身，且沒有需要融合的管線時，請選用急切（eager）形式。`xs.map(f)` 表達直白且略過了轉接器包裝。

在**終結器（terminator）**要求取值之前，整條管線不會執行任何動作。`count`、`sum`、`fold`、`collect`、`any`、`for` 等方法會驅動管線執行；若沒有終結器，該管線就只是個靜靜存放在變數中的值。

## 參考，以及需要幾個星號 {#references-and-how-many-stars}

`iter()` 產生 `&T`，因此對 `List<Int>` 而言，`Self.Item` 的型別是 `&Int`。由此衍生出兩條規則，合起來就能解釋你所寫的每一個 `*`：

**算術運算會穿透參考。** 接收 `Self.Item` 的閉包會取得 `&Int`，而算術運算會自動讀取其中的值：

```verum
xs.iter().map(|x| x + 1)      // x 為 &Int；x + 1 的結果為 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**述詞（Predicates）接收的是元素的參考**，也就是更深一層的參考。`filter`、`any`、`all`、`find` 與 `position` 宣告為 `fn(&Self.Item) -> Bool`。當直接對 `xs.iter()` 呼叫時，`Self.Item` 是 `&Int`，因此其參數型別為 `&&Int`，進行比較時便需要兩個星號（相對地，在 `.map(|x| x + 1)` 之後，`Self.Item` 成為擁有所有權的 `Int`，因此 `.filter(|x| *x > 12)` 只需要一個星號）：

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | 不是 `*n`，也不是 `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

請記住這個原則：**轉換閉包接收元素本身，述詞閉包接收元素的參考。** 如果比較運算出現編譯錯誤，試著多加一個星號；如果還是報錯，代表你寫在轉換閉包那一側，應該減去一個星號。

在需要取值的地方隨時都可以明確寫出 `*`；當運算式較複雜時，明確寫出會更容易閱讀：

```verum
xs.iter().map(|x| *x * *x)    // 與 |x| x * x 相同，但更易閱讀
```

**印出（Printing）同樣會穿透參考。** 從 `match` 取出元素時會繫結成 `&Int`，無論是在 f-string 中或使用明確的 `*`，都會讀取背後的實際數值而非記憶體位址：

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

記錄型別的元素也是如此：對繫結的 `&Point` 存取 `p.x` 會直接讀取欄位，不需要星號。

## 轉接器 {#adapters}

每個轉接器都會傳回一個新的延遲迭代器。所有轉接器皆可彼此組合，並搭配任何終結器使用。

| 轉接器 | 產生結果 |
|---|---|
| `map(f)` | 對每個元素套用 `f` |
| `filter(p)` | 滿足 `p` 的元素 —— `p` 接收 `&Item` |
| `filter_map(f)` | `f` 傳回 `Maybe.Some` 的元素 |
| `flat_map(f)` / `flatten()` | 將每個元素映射為迭代器並攤平 |
| `take(n)` | 前 `n` 個元素 |
| `skip(n)` | 略過前 `n` 個後的所有元素 |
| `take_while(p)` | 直到 `p` 首次失敗為止的所有元素 |
| `skip_while(p)` | 從 `p` 首次失敗起的所有元素 |
| `step_by(n)` | 每隔 `n` 個取一個元素 |
| `enumerate()` | `(index, item)` 配對 |
| `zip(other)` | 兩兩配對，在較短的一側結束時停止 |
| `chain(other)` | 先走訪此迭代器，接著走訪另一個 |
| `rev()` | 從後往前走訪 —— 需要實作 `DoubleEndedIterator` |
| `peekable()` | 增加 `peek()` / `peek_mut()`，查看下一個元素而不消耗它 |
| `inspect(f)` | 元素不變，對每個元素呼叫 `f` |
| `dedup()` | 將連續重複的元素摺疊為單一元素 |
| `copied()` / `cloned()` | 從 `&T` 的迭代器產生擁有所有權的值 |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // 兩個長度的較小值
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## 終結器 {#terminators}

每個終結器都會消耗迭代器並產生一個結果值。

| 終結器 | 傳回值 |
|---|---|
| `count()` | 元素數量（`Int`） |
| `sum()` / `product()` | 總和 / 乘積（`Self.Item`，無須型別引數；亦提供 `sum_by(f)` / `product_by(f)`） |
| `fold(init, f)` | 由左至右對元素以 `f` 進行摺疊 |
| `reduce(f)` | 與 `fold` 類似，但以第一個元素作為初始值 —— `Maybe<Self.Item>` |
| `collect()` | 實作了 `FromIterator<Self.Item>` 的容器 |
| `any(p)` / `all(p)` | `Bool`，支援短路求值 |
| `find(p)` / `position(p)` | 第一個符合條件的元素 / 其索引 —— `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | 兩個容器 —— 滿足 `p` 的元素在前，其餘在後 |
| `for_each(f)` | 無傳回值；對每個元素呼叫 `f` |

`collect` 需要知道要建構哪種容器。請在變數繫結處加上型別標註（`let doubled: List<Int> = ...collect();`），或在運算式上下文（例如 `print(...)`）中於呼叫處指定容器型別：

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` 也遵循相同規則 —— 兩個結果容器的型別由繫結處的型別標註決定：

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## for 迴圈 {#for-loops}

`for` 迴圈會以宣告的 `Item` 型別繫結每個元素。對於集合型別，`IntoIterator.IntoIter` 指定了用來產生這些元素的迭代器。在泛型程式碼中，呼叫端必須滿足所選實作的約束條件。例如，迭代 `BTreeMapIter<K, V>` 需要 `K: Ord` 並產生 `(&K, &V)`。

對共享切片 `&[T]` 進行迴圈會產生指向原始儲存空間的 `&T`。對 `&mut [T]` 進行迴圈則透過 `&mut T` 提供對每個槽位的寫入權限。提前離開迴圈時，每個元素仍保留在原本的所有者中。若槽位本身存放的是參考，共享迴圈會將該槽位借用為 `&&T`。

對於整數串列，迭代器支援對元素進行算術運算。

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## 自訂迭代器 {#writing-your-own}

只要實作 `next`，其餘所有介面功能就會自動具備：

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

若型別也支援從尾端反向走訪，可實作 `DoubleEndedIterator`——它 `extends Iterator` 並新增了 `next_back`。這正是 `rev()` 所要求的協定。

## 目前限制 {#current-limitation}

在轉接器**之後**套用 `rev()`，目前不會保留轉接器的轉換邏輯：

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map 遺失了
```

在未經轉接的迭代器上使用 `rev()`（或在 `map` **之前**套用 `rev()`）則能正常運作：

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

任何使用者自訂的 `DoubleEndedIterator`，若在 `next_back` 中直接對內部迭代器的 `next_back()` 串接方法呼叫，也會遇到相同的問題。將中間結果繫結到帶有型別標註的區域變數是可靠的替代方案：

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## 延伸閱讀 {#see-also}

- **[推導式](/zh-tw/docs/language/comprehensions)** — `[expr for x in xs if cond]`、`map{...}`、`set{...}` 與 `gen{...}`。
- **[產生器函式](/zh-tw/docs/language/functions#generator-functions)** — 搭配 `yield` 使用的 `fn*` 與 `async fn*`。
- **[`core.collections`](/zh-tw/docs/stdlib/collections)** — `List`、`Deque`、`Map`、`Set` 以及集合的迭代器方法。
