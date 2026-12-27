---
sidebar_position: 2
title: 語意誠實
description: "型別名稱表達值的語意，而非其儲存方式。"
locale: "zh-tw"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/zh-tw/docs/foundations/semantic-honesty"
---

# 語意誠實 {#semantic-honesty}

> 型別名稱是一項關於**值代表什麼意義**的承諾，而不是**它如何被儲存**的說明。

這項貫徹始終的單一規則，正是 Verum 讀起來呈現出如今樣貌的原因——它也是本語言的[工程原則](/zh-tw/docs/foundations/principles)第二條。本頁說明它的含義、成本與禁止事項。

## 快速入門 {#quick-start}

透過可執行的程式片段直接體驗 Verum 的語意詞彙（`Text`、`List`、`Map`、`Maybe`）：

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## 操作性命名的問題 {#the-problem-with-operational-names}

在大多數系統語言中，預設的集合型別稱為 `Vec<T>`（Rust）、`vector<T>`（C++）或 `ArrayList<T>`（Java）。這些名稱描述的是記憶體佈局：一塊可增長的連續儲存陣列。

但 API 的使用者很少關心儲存佈局。他們關心的是：

- 它是有序的；
- 他們可以在均攤 O(1) 時間內從尾端推入元素；
- 他們可以在 O(1) 時間內以索引存取元素。

他們並不在乎儲存空間是否連續、是否採用倍數成長策略，或者是否配置在堆積上。這些都屬於實作選擇。

當名稱本身*就是*實作時，三種成本便會隨之累積：

1. **改名即重構。** 因為現在也需要從前端推入元素而把 `Vec` 改成 `VecDeque`，代表必須修改每一個呼叫點——就連那些只在乎「該型別有序」的呼叫點也不例外。
2. **洩漏細節的公開 API。** 函式簽章 `fn process(xs: &Vec<Int>)` 禁止呼叫者傳入替代的底層儲存實作，即便函式主體從未依賴緩衝區的幾何結構或容量也一樣。
3. **文件漂移。** 型別名稱變成了微最佳化暗示，而非行為保證。讀者再也無法分辨當初選擇 `HashMap` 是為了追求平均 O(1) 效能，還是單純因為程式設計師只知道這一種映射型別。

當名稱代表的是*語意*時，實作就能自由演進——而且確實如此。

## Verum 如何命名事物 {#how-verum-names-things}

| 概念                              | 型別            | 所避免的操作性名稱       |
|-----------------------------------|-----------------|--------------------------|
| 有序集合                          | `List<T>`       | `Vec`、`ArrayList` |
| 鍵值映射                          | `Map<K, V>`     | `HashMap`、`Dict` |
| 無序集合                          | `Set<T>`        | `HashSet`         |
| 有序映射                          | `BTreeMap<K, V>` | `TreeMap`         |
| 雙端佇列                          | `Deque<T>`      | `VecDeque`        |
| 優先佇列                          | `BinaryHeap<T>` | `PriorityQueue`   |
| UTF-8 文字                        | `Text`          | `String`、`str`   |
| 具所有權的堆積配置                | `Heap<T>`       | `Box`             |
| 原子參考計數配置                  | `Shared<T>`     | `Arc`、`Rc`、`shared_ptr` |
| 選擇性值                          | `Maybe<T>`      | `Option`、`Optional` |
| 可失敗結果                        | `Result<T, E>`  | —                 |
| 內部可變性儲存格                  | `Cell<T>`, `RefCell<T>` | —          |
| 受管理的作用域參考                | `&T`            | `*const T`、`*mut T` |
| 原始位元組緩衝區元素              | `Byte`, `Bytes` | `u8`、`Vec<u8>`   |

### 棘手的案例 {#the-tough-cases}

上表中有幾個名稱*仍然*帶有實作色彩：

- `BTreeMap<K, V>` — 「B-tree」是一種具體的資料結構。
- `BinaryHeap<T>` — 「binary heap」是一種具體的資料結構。
- `Shared<T>` — 單一的原子參考計數控制代碼（`core.base.memory`）；「Shared」一詞直接表達跨執行緒共享所有權的語意，避免暴露 `Arc` / `Rc` 的分裂詞彙，而 `Weak<T>` 則命名不具所有權的弱參考控制代碼。
- `Cell<T>` 與 `RefCell<T>` — `core.base.cell` 保留了常見的區分：替換值式的內部可變性（`Cell<T>`）與動態借用檢查式的內部可變性（`RefCell<T>`），此外還有 `OnceCell<T>` 與 `LazyCell<T>`。

這條規則比「絕不提及任何資料結構」來得更有彈性。它的真義是：*絕不讓名稱把介面鎖死在一個未來合理會改變的實作細節上。* 對於 `Map<K, V>` 而言，內部的雜湊表策略可以持續演進，而不必重新命名每個公開簽章；名稱維持不變。但對於 `BTreeMap<K, V>` 而言，「B-樹」本身就是關鍵特徵——使用者選擇 B-樹正是看中它的有序走訪、對數時間區間查詢以及快取局部性。如果只叫它 `OrderedMap`，反而會隱藏當初選擇它背後的演算法契約。

### `Heap` 與 `Box` {#heap-vs-box}

`Heap<T>` 是堆積上的具所有權配置。這個名稱非常誠實：*這個值就住在堆積上*。它不會宣稱自己是個智慧指標，也不會宣稱自己以任何神奇的方式參與借用檢查器。它就是把一個值維持在堆積上存活的載體。

`Box<T>` 擁有相同的語意，但在使用它的語言中，這個名稱宣傳的是儲存方式（一個*箱子*），而非存放位置。Verum 偏好 `Heap<T>`，因為語言的其餘部分討論的是生命週期與位置——一個值存在於*哪裡*——而 `Box` 談論的則是佈局。

## 你每天都能感受到的後果 {#consequences-you-feel-every-day}

### 測試更清晰 {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

這段簽章完全沒有談及底層記憶體該如何佈局。模擬物件（mocks）、屬性生成器與測試夾具可以圍繞著語意契約自由組合，而不必遷就特定的配置器或緩衝區策略。

### 文件更精簡 {#documentation-is-shorter}

API 文件讀起來就像自然的散文。「回傳一串使用者清單」既精準又切題。`List<T>` 的文件不需要以「一個具所有權、可增長、連續且配置於堆積上的 `T` 元素緩衝區」作為開頭——因為在 Verum 中，`List<T>` *就是*一個 `T` 的串列，僅此而已。

### 重構更局部化 {#refactoring-is-local}

因為現在需要 O(1) 的前端推入而把內部的 `List` 換成 `Deque`，只會影響定義處以及確實依賴佇列語意的程式碼。僅進行疊代的程式碼完全不需更動。

### 驗證更容易 {#verification-is-easier}

精化述詞談論的是邏輯性質——`self.is_sorted()`、`self.len() > 0`——而不是緩衝區的幾何形狀。驗證引擎對 `List<T>` 進行推論，遠比對 `Vec<T, A: Allocator>` 推論來得輕鬆許多。`Allocator` 參數不帶有任何邏輯資訊；它之所以存在，純粹是因為該語言選擇將實作細節暴露在每一個集合型別簽章中。

### 跨目標的表示法自由度 {#representation-freedom-across-targets}

正因為使用者程式碼是以語意契約而非固定儲存機制來命名 `List<T>` 與 `Map<K, V>`，標準程式庫實作與目標設定檔才能在不破壞呼叫者簽章的前提下，調校內部表示法與配置器底層。這份自由之所以存在，完全是因為*使用者當初沒有寫下任何不必要的佈局承諾*。

## 逃生口 {#the-escape-hatches}

當你真正關心記憶體佈局時——例如 FFI 邊界、快取局部性微最佳化、特定記憶體對齊——Verum 提供了顯式的逃生口。

### 要求更窄的權能契約 {#request-a-narrower-capability-contract}

```verum
// 將資源或上下文型別衰減至恰好所需的權能：
type ReadOnlyDb is Database with [Read];
```

權能衰減（capability attenuation）會限縮 API 被允許執行的動作，同時保留權能子型別關係：持有更廣泛權能集合（例如 `Database with [Read, Write]`）的呼叫者，可以將其傳入預期 `Database with [Read]` 的位置。

### 降階至固定陣列或 `@repr(C)` 佈局 {#drop-to-fixed-arrays-or-repr-c-layouts}

當你需要固定、緊密排列的連續佈局，或是必須跨越 C ABI 邊界時，請明確宣告你的佈局決策：

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

`@repr(C)` 屬性與原始指標 `*mut Byte` 讓佈局承諾顯式化；這個型別不會假裝自己是一個語意上的 `List<Byte>`。同樣地，固定大小堆疊陣列（`[T; N]`）與切片（`&[T]`）也在佈局本身就是契約的一部分時，直接表達連續記憶體。

### 為了效能使用分層參考 {#use-a-tiered-reference-for-performance}

[三層參考系統](/zh-tw/docs/language/references)是避開執行期參考檢查最常見的途徑：當逃逸分析能證明 CBGR（基於權能與世代的參考）檢查並非必要時，將 `&List<T>` 升級為 `&checked List<T>`；或是當你自行承擔安全性證明責任時，升級為 `&unsafe List<T>`。

## 語意誠實*不是*什麼 {#what-semantic-honesty-is-not}

- 它不是「任何地方都不准提及實作」。當 B-樹本身就是重點時，我們就會直接命名 B-樹。
- 它不是「到處都必須使用抽象協定」。協定往往是一種較弱的妥協——一個*只*針對抽象集合協定泛型的函式，經常會同時在編譯時間與可讀性上付出代價。具體的語意誠實型別才是預設選擇；泛型協定則用於進一步的一般化。
- 它不是「禁止在使用者程式碼中使用操作性名稱」。如果你的程式確實需要一個 SwissTable，就大膽叫它 `SwissTable`。這條規則適用的是*標準程式庫的公開介面*。

## 我們為此付出的代價 {#what-we-pay-for}

語意誠實並非毫無代價。具體而言：

- **標準程式庫中顯式的協定接線。** `List<T>` 實作了 `Index<Int>`、`IndexMut<Int>`、`Length`、`IntoIterator`、`FromIterator<T>` 與 `Extend<T>`，讓泛型函式只需依賴所需的確切行為性質，而不必耦合到具體的儲存策略。
- **語意型別與 FFI 佈局型別之間的明確區隔。** 跨越 C ABI 邊界時必須顯式使用 `@repr(C)` 記錄、緊密排列的 `[Byte; N]` 陣列或原始指標，而非假設每個標準集合型別都具備 C 相容佈局。
- **學習成本。** 熟悉 `Vec` / `HashMap` / `Option` 的學習者需要花一兩分鐘來對應這些名稱。過了那一兩分鐘之後，他們閱讀 Verum 程式的速度會比閱讀原先熟悉的語言更快。

這項權衡是刻意為之：標準程式庫紀律上的一點額外付出，能換來語言整個生命週期中大幅減少的使用者程式碼變動成本。

## 這項原則出現在哪裡 {#where-the-rule-shows-up}

- **集合** — [`stdlib/collections`](/zh-tw/docs/stdlib/collections)（`List`、`Map`、`Set`、`Deque`、`BTreeMap`、`BinaryHeap`）。
- **記憶體** — [`stdlib/mem`](/zh-tw/docs/stdlib/mem)（CBGR 參考與配置器）與 [`stdlib/base`](/zh-tw/docs/stdlib/base)（`Heap`、`Shared`、`Weak`）。
- **文字** — [`stdlib/text`](/zh-tw/docs/stdlib/text)（`Text`，而非 `String`）。
- **錯誤與選擇性** — [`stdlib/base`](/zh-tw/docs/stdlib/base)（`Maybe`、`Result`，沒有 `Option`）。
- **記憶體配置** — [`cookbook/arenas`](/zh-tw/docs/cookbook/arenas)。

## 延伸閱讀 {#see-also}

- **[工程原則](/zh-tw/docs/foundations/principles)** — 原則 2。
- **[語言比較](/zh-tw/docs/foundations/comparisons)** — 這套命名在 Rust、Swift、Haskell 旁邊看起來如何。
- **[語言概覽](/zh-tw/docs/language/overview)** — 語意誠實在型別堆疊中的位置。
- **[`stdlib/collections`](/zh-tw/docs/stdlib/collections)** — 集合型別目錄。
