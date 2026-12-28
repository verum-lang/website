---
title: "集合型別"
description: "List、Map、Set、Deque、BinaryHeap、BTreeMap —— 各種操作的慣用法與實務範例。"
locale: "zh-tw"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/zh-tw/docs/cookbook/collections"
---

# 集合型別 {#collections}

Verum 的標準集合型別 —— `List`、`Map`、`Set`、`Deque`、`BinaryHeap`、`BTreeMap`、`BTreeSet` —— 共用一套一致且語意誠實（semantic-honest）的命名規範。各集合型別皆實作了 `IntoIterator`、`Clone`、`Debug`、`Eq` 與 `Default`，並提供 `.iter()`／`.iter_mut()` 疊代器。

關於每種型別的規範性 API 介面，請參閱 [`stdlib/collections`](/zh-tw/docs/stdlib/collections)。

## 建構 {#constructing}

```verum
// 空集合
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// 常值與顯式建構子
let xs = [1, 2, 3, 4, 5];                    // 清單常值
let ys = [0; 10];                             // 10 個 0 的複本
let zs = List.from([1, 2, 3]);               // 從陣列顯式建構

// 從疊代器建立
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// 指定初始容量的建構子
let big: List<Int> = List.with_capacity(1024);

// 從範圍建立
let r: List<Int> = (0..100).collect();
```

`Map`、`Set` 等集合也依循相同模式：

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## 存取 {#access}

以下呼叫形式為 API 參考摘錄，而非獨立可執行的程式。

```verum
xs[0]                                // 超出邊界時會觸發 panic
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // 鍵不存在時會觸發 panic
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

當索引或鍵可能不存在時，請優先使用 `.get` 而非 `[]` —— `.get` 會傳回 `Maybe`，並可搭配 `?` 俐落地提前短路返回。

### Map 值與可變存取 {#map-values-and-mutable-access}

`get` 以傳值方式接收鍵。其傳回的 `Maybe<V>` 結果並非對映射表儲存空間的借用，不過 `V` 內部的參考仍可能與其他物件形成別名。`get_mut` 則接收借用的鍵，並傳回指向既有值槽位的可變參考。請讓該借用維持在映射表的生命週期之內，並在進行插入、移除、清空、容量變更或其他雜湊表重建操作前結束該借用。借用語法並不保證所有失效的參考都能被偵測到。

以下完整範例對比了 `get` 傳回的純量值，以及透過 `get_mut` 進行寫入的行為。它可於直譯器下執行；原生 AOT 與其他 Map 操作另有獨立的[支援限制](/zh-tw/docs/stdlib/collections#map-support)。

```verum
mount core.collections.map.Map;
mount core.base.maybe.Maybe;

fn main() {
    let mut counts: Map<Text, Int> = Map.new();
    counts.insert("apple", 3);
    let before = counts.get("apple").unwrap();
    assert(counts.get("pear") is Maybe.None);
    assert(counts.get_mut(&"pear") is Maybe.None);

    match counts.get_mut(&"apple") {
        Maybe.Some(value) => { *value = *value + 1; },
        Maybe.None => panic("missing key"),
    }

    assert_eq(before, 3);
    assert_eq(counts.get("apple").unwrap(), 4);
    print("map-access: ok");
}
```

```text
map-access: ok
```

## 修改 {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1)；會改變元素順序

map.insert(key, value) -> Maybe<V>  // 傳回舊值
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // 若為新插入則為 true
set.remove(value) -> Bool           // 若原本存在則為 true
```

## Entry API {#the-entry-api}

**Entry API** 是標準程式庫針對「插入或更新」所宣告的介面形式：

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

只需要一次查詢，而不必寫成 `.contains_key + .get + .insert` 的繁瑣組合。

:::warning

**已知限制：** 直譯器中的 entry API 尚未實作完整。
它無論在已有元素的映射表或空映射表上都可能失敗。直譯器內部維護著獨立的 `Map` 項目表示法，導致像是 `entry`、`get_key_value` 與 `remove_entry` 等原始碼層級的方法無法可靠地讀取資料。此處的 entry 程式碼片段僅說明標準程式庫所宣告的 API 形式，並非目前受支援的實務寫法。請參閱 [Map 支援狀態](/zh-tw/docs/stdlib/collections#map-support) 以了解目前的後端邊界。

基本的查詢與更新操作是由直譯器的執行期路徑處理；基本查詢能成功執行，並不代表 entry API 已經過驗證可用。

請改用顯式查詢搭配插入的做法：

```verum
mount core.collections.{Map, List};

fn main() {
    let words: List<Text> = List.from([ "a", "b", "a" ]);
    let mut counts: Map<Text, Int> = Map.new();
    for word in words.iter() {
        let n = counts.get_or(word.clone(), 0);
        counts.insert(word.clone(), n + 1);
    }
    print(f"a={counts.get_or(\"a\", 0)} b={counts.get_or(\"b\", 0)}");
}
```

```text
a=2 b=1
```

這種寫法會多付出一次查詢的成本，但能避開尚未實作完整的 entry API。

:::

```verum
// or_insert、or_insert_with、or_default：
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// and_modify：
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// 針對項目進行模式匹配：
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## 疊代 {#iteration}

每個集合型別都支援疊代：

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - 具所有權的 T（消耗 xs）

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // 具所有權的 (K, V)（消耗 map）
```

對於 `Map`，`iter_mut` 與 `values_mut` 會產出借用的值，而 `drain` 則會移除項目並產出具所有權的 `(K, V)` 配對。請在變更雜湊表結構前，先結束所有疊代器與仍存在的借用。疊代器限制請參閱 [Map 支援狀態](/zh-tw/docs/stdlib/collections#map-support)。

### 組合子管線 {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// 分組是 `List` 上的方法，而非疊代器配接器：沒有 `into_group_map`。
// `group_by` 會直接回覆 `Map<K, List<T>>`，因此各組數量只需對每組呼叫 `len()`。
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## 計數 {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

此範例使用了 entry API，因此帶有與上方 [Entry API](#the-entry-api) 相同的直譯器限制；在實際執行時請改在 `fold` 內使用 `get_or` 搭配 `insert`。

或者使用推導式（comprehension）：

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

（請參閱[語言／推導式](/zh-tw/docs/language/comprehensions)。）

## 分組 {#grouping}

```verum
// `List.group_by(&self, key_fn)` —— 直接定義在清單本身上，且會直接
// 傳回映射表。不存在 `into_group_map_by`。
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

除了方法之外，`core.collections` 還包含兩個獨立的 `group_by` 自由函式，兩者的回傳型別各不相同：`map.vr` 中的版本接收疊代器並回覆 `Map<K, List<T>>`，而 `list.vr` 中的版本接收 `&List` 並回覆 `List<(K, List<T>)>` —— 也就是關聯清單（association list），而非映射表。請依照你想要的回傳型別選用。

或者手動分組：

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

與 [Entry API](#the-entry-api) 具有相同限制。請先以 `get_or` 讀取群組清單、執行 `push`，再透過 `insert` 寫回。

## 排序 {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // 穩定排序，原地進行
xs.sort_unstable();                   // 較快，但不保證穩定性
xs.sort_by(|a, b| a.cmp(b));          // 自訂比較器
xs.sort_by_key(|x| key(x));           // T → K

// 產生新的已排序清單：
let ys = xs.sorted();                 // 複製 + 排序

// BTreeMap/BTreeSet 本身即為有序 —— 會依鍵值順序疊代。
for (k, v) in &btree_map { ... }
```

### Top-K {#top-k}

若要取得最大的 K 個項目，`BinaryHeap` 的時間複雜度為 O(n log k)，而非 O(n log n)：

```verum
// `BinaryHeap` 已內建提供 `top_k` 與 `bottom_k`；此處保留實作寫法
// 旨在展示 `Reverse` 包裝器的用法。實際程式碼中請直接呼叫 `heap.top_k(k)`。
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` 會將最大堆積（max-heap）反轉為最小堆積（min-heap）。`BinaryHeap`（預設為最大堆積）搭配 `Reverse` 是慣用的 Top-K 寫法。

## 去重複 {#deduplication}

```verum
// 保留首次出現的順序：
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// 無序的唯一元素（雜湊 Set 不保證順序）：
let unique: Set<Int> = xs.iter().cloned().collect();

// 排序後去重：
xs.sort();
xs.dedup();                           // 移除連續重複項目

// 依鍵值去重：
xs.dedup_by_key(|x| x.id);
```

## 滑動視窗與分塊 {#sliding-windows-and-chunks}

在 `List<T>` 上，`windows` 與 `chunks` 會傳回即時求值的 `List<List<T>>`（要求 `T: Clone`）。在切片（`&[T]`）上，它們則會傳回惰性求值的 `Windows<T>` 與 `Chunks<T>` 疊代器，並產出 `&[T]`：

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## 集合運算 {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// 這四個方法皆會直接傳回建構完成的 `Set<T>` —— 即時建構，而非惰性檢視。
// 此處沒有疊代器，不需要也不支援 `.cloned().collect()`。
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## 雙端佇列（Deque）—— 前端與後端 {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // 旋轉
d.rotate_right(3);
```

## BTreeMap —— 有序映射表 {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// 透過有序疊代進行有界切片（BTreeMap.range 預期接收 RangeBounds<K>，
// 但內建 Range 型別目前尚未實作該協定）：
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 與 2
}
```

當你需要**有序疊代**或已排序的鍵走訪（`first_key_value`、`last_key_value`、`keys`、`values`）時，請選用 `BTreeMap`。`Map`（基於雜湊）在單純的鍵值查詢上速度更快，但不會維護順序。

## 容量與重新配置 {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // 確保至少可再容納 500 個元素
xs.shrink_to_fit();                   // 縮減未使用的空間
xs.shrink_to(100);                    // 縮減至至少保留 100

let cap = xs.capacity();
let n = xs.len();
```

當你預先知道最終大小時，預先配置容量可避免重新雜湊（rehashing）或擴容重新配置的開銷。

## 記憶體佈局說明 {#memory-layout-notes}

依據[語意誠實原則](/zh-tw/docs/foundations/semantic-honesty)：

- `List<T>` 底層可能是連續緩衝區、環狀緩衝區或繩索結構（rope）—— 由設定檔導向最佳化（profile-guided optimisation）決定。請勿依賴特定的底層佈局。
- `Map<K, V>` 可能是 Swiss-table、B 樹或完美雜湊。
- `Set<T>` 在底層就是 `Map<T, ()>`。
- `Deque<T>` 與 `BinaryHeap<T>` 則依其名稱承諾對應的資料結構實作。

`with [...]` 子句屬於**權能（capability）**限縮 —— 它用於限制值可被執行的用途（`Read`、`Write`、`Network`、`FileSystem` 或自訂權能名稱），而非指定記憶體佈局：

```verum
type ReadOnlyLog is List<Text> with [Read];
```

語意型別本身不提供指定**特定**記憶體佈局的旋鈕。針對位元組導向的 FFI，請使用[封裝位元組緩衝區建構方式](../language/types.md#byte-buffers-and-ffi)：單純像是 `[Byte; 64]` 這樣的型別，並不足以確立任意回傳值的儲存佈局。`@repr(C)` 會固定記錄型別的欄位順序以供 FFI 使用。受支援的[陣列轉清單回傳轉換](../language/types.md#returning-an-array-as-a-list)會配置清單儲存空間並複製元素；其結果並不保證為連續的原始位元組。

## 常見陷阱 {#pitfalls}

### `xs.remove(i)` 的時間複雜度為 O(n) {#xs-remove-i-is-o-n}

它會搬移後方所有元素。若不需維持元素順序而希望以 O(1) 時間移除，請使用 `.swap_remove(i)`。

### `map[key]` 在鍵不存在時會觸發 panic {#map-key-panics-on-missing}

在正式程式碼中請使用 `.get(key)` 搭配 `match`／`?`，而不要使用 `map[key]`。

### 疊代器失效 {#iterator-invalidation}

修改 `List`／`Map` 會使指向其中的借用失效：

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // 編譯錯誤：&xs 仍處於作用中
```

請將借用移出作用域，或重新調整程式碼結構。

### 不要為了讀取而對集合呼叫 `clone()` {#don-t-clone-a-collection-to-read}

```verum
// 錯誤 —— 會複製整個集合：
for x in xs.clone() { ... }

// 正確：
for x in &xs { ... }
```

## 延伸閱讀 {#see-also}

- **[`stdlib/collections`](/zh-tw/docs/stdlib/collections)** —— 規範性 API 參考。
- **[`stdlib/base`](/zh-tw/docs/stdlib/base)** —— `Iterator` 與配接器。
- **[語言／型別](/zh-tw/docs/language/types)** —— 型別語法中的集合型別。
- **[推導式](/zh-tw/docs/language/comprehensions)** —— 清單／映射表／集合推導式。
- **[泛型](/zh-tw/docs/language/generics)** —— 針對集合元素型別進行參數化。
