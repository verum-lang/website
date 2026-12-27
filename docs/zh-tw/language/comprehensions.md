---
sidebar_position: 26
title: 推導式
description: 具備統一子句語法的清單、串流、映射、集合與產生器推導式。
locale: "zh-tw"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/zh-tw/docs/language/comprehensions"
---

# 推導式 {#comprehensions}

Verum 提供五種形式的推導式，全部共用相同的子句語法。唯一不同的只有**容器**——亦即該運算式所產生的結果型別。

| 形式                              | 語法                                   | 結果型別            |
|-----------------------------------|----------------------------------------|---------------------|
| 清單推導式                        | `[expr for p in iter …]`               | `List<T>`           |
| 串流推導式                        | `stream[expr for p in iter …]`         | `Stream<T>`         |
| 映射推導式                        | `{key: val for p in iter …}`           | `Map<K, V>`         |
| 集合推導式                        | `set{expr for p in iter …}`            | `Set<T>`            |
| 產生器運算式                      | `gen{expr for p in iter …}`            | 存在型別 `Iterator<T>`（`some I: Iterator<Item = T>`） |

共用的子句語法如下：

```text
for pattern in iterable         // 提取元素
let pattern [: Type] = expr     // 繫結中間值
if condition                    // 過濾條件
```

在第一個 `for` 之後，可以依任意順序串接任意數量的子句。

及早求值（eager）的清單、固定陣列、映射或集合皆可儲存參考。每個參考都會保留其所指向儲存空間的生命週期，即使透過 `let` 子句賦予新名稱亦同。只要呼叫端維持輸入切片存活，函式即可回傳指向該輸入切片的參考。指向區域變數或每次疊代值的參考，則會在其擁有者離開作用域時失效。

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## 清單 — `[expr for ... ]` {#lists-expr-for}

清單推導式採及早求值，預設結果為 `List<T>`。當預期型別為固定陣列時，單一未過濾的半開區間即可決定其精確長度。例如，`let sequence: [Int; 3] = [i for i in 1..4];` 會儲存 1、2 與 3。當 `N` 為相同的常數參數時，區間 `0..N` 亦符合 `[T; N]`。執行時期邊界或過濾條件則無法決定陣列長度。

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

編譯器會合一運算式型別以決定元素型別；若型別推論無法消歧義，請為目標繫結加上型別標註。

## 串流 — `stream[expr for ...]` {#streams-stream-expr-for}

惰性（lazy）、拉取式（pull-based）的推導式語法（亦接受顯式的 `yield`，例如 `stream[yield n for n in source]`）。該運算式經型別檢查後為 `Stream<T>`。

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="stream[...] 推導式的目前限制"}
在目前的型別檢查器中，`stream[...]` 推導式會產生泛型型別 `Stream<T>`，該型別尚未直接公開 `StreamExt` 組合子（`take`、`collect`、`next`……）或 `Iterator` 實作：

- 在 `stream[...]` 值上呼叫 `.collect()`、`.take()` 或 `.next()` 會因 `error<E400>: no method named ... found for type 'Stream<Int>'` 而被拒絕。
- 使用 `for` 疊代 `stream[...]` 值會因 `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator` 而被拒絕。

若要使用具備組合子（`take`、`filter`、`map`、`chunks`、`throttle`、`collect`……）的可運作非同步串流，請使用 `core.async.stream` 建構子（`iter`、`stream_from_fn`、`stream_unfold`、`stream_repeat`……）以及 `Stream` / `StreamExt` 協定來建立具體串流。
:::

串流推導式接受任何可疊代物件或 `Stream<T>` 來源，例如來自文字的各行內容：

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

有關 `Stream` 與 `StreamExt` 組合子（`take`、`filter`、`map`、`chunks`、`throttle`……），請參閱 [`stdlib/async`](/zh-tw/docs/stdlib/async)。

## 映射 — `{key: val for ... }` {#maps-key-val-for}

產生 `Map<K, V>`。透過值運算式後方的 `for` 關鍵字與映射字面值區分。

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// 交換鍵與值：
let inverse = {v: k for (k, v) in original};
```

會先對鍵運算式求值，再對值運算式求值；重複鍵的處理遵循映射的既定行為（見 [`stdlib/collections`](/zh-tw/docs/stdlib/collections)）。

## 集合 — `set{expr for ... }` {#sets-set-expr-for}

前綴 `set` 用於區分區塊與映射字面值，產生 `Set<T>`。

```verum
// `split_once` 回傳 `Maybe<(Text, Text)>`——分隔符號兩側的半部。
// 型別中沒有 `Text.after_at`。
//
// 子句可以是 `if <expression>`、`let <pattern> = <expression>`，或另一個
// `for`（語法：`comprehension_clause`）。沒有 `if let`：條件防衛
// 與繫結必須拆成兩個依序排列的子句。
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="let 子句必須是不可反駁的——它不會進行過濾"}

推導式的 `let` 子句會針對每一筆資料進行一次繫結，且必須永遠成功比對。若撰寫可反駁的限定變體模式，例如 `let Maybe.Some((_, domain)) = email.split_once(&"@")`，會在編譯時期遭到拒絕並出現 `error<E429>: a qualified variant pattern cannot bind in a comprehension's 'let' clause — the clause binds once per row and must always match`。

請先用 `if` 子句進行過濾，再使用 `let` 進行繫結：

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // 先由 `if` 過濾，再由 `let` 繫結比對後的值。
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## 產生器 — `gen{expr for ... }` {#generators-gen-expr-for}

所有容器形式中最惰性的一種——不進行實體化（materialisation），也不需要串流管線，只遵循疊代器協定。`gen{…}` 運算式會求值為 `Generator<T>`；函式可以該具體名稱回傳，或將其隱藏在標準的存在型別回傳語法 `some I: Iterator<Item = T>` 之後（文法亦接受用於靜態協定型別的 `implement Protocol` 與 `impl Protocol`，而 `some` 則為慣用的存在型別形式；參閱[泛型 → 存在型別](/zh-tw/docs/language/generics#existential-types)）。

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

透過疊代器協定消耗產生器（或將其隱藏在 `some I: Iterator<Item = T>` 之後）：

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="gen{...} 運算式的目前限制"}
儘管 `core.async.generator.Generator<T>` 實作了 `Iterator`，為 `gen{...}` 運算式推導出的泛型 `Generator<T>` 型別在型別檢查器中尚未接通 `Iterator` 方法分派：呼叫 `.collect()` 或 `.next()` 會產生 `error<E400>`，而以 `for` 驅動則會產生 `error<E405>`。若要使用可執行的惰性疊代器，請改用 `core.async.generator` 中的建構子（`Generator.from_fn`、`generator_from_fn`、`generator_unfold`、`generator_range`、`generator_repeat`、`generator_successors`），或定義產生器函式（`fn*`）。
:::

有一項語法剖析器注意事項：若直接將產生器放在可疊代位置（`for v in gen{…}`），其中的 `{` 會被讀取為迴圈主體——請先將產生器繫結至 `let`，或加上括號 `(gen{…})`。這與 `if` 條件中記錄字面值的消歧義規則相同。

產生器運算式是無須定義具名疊代器型別即可回傳疊代器的最簡方式。若需要帶狀態的疊代器——亦即含有 `yield` 暫停點者——請改為定義產生器函式（`fn*`）。請參閱**[函式中的產生器](/zh-tw/docs/language/functions#generator-functions)**。

## 子句詳解 {#clauses-in-detail}

### `for` 子句 {#for-clause}

清單推導式使用與 `for` 迴圈相同的疊代器與元素型別。疊代借用的清單會借出每個元素，因此運算式可在呼叫端保留該清單的同時檢視其欄位。

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

多個 `for` 子句會形成巢狀結構（最左側為最外層）：

```verum
[(a, b)
    for a in xs
    for b in ys]       // xs × ys 的笛卡兒積
```

### `let` 子句 {#let-clause}

繫結中間變數——避免在主體與後續子句中重複計算同一數值：

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### `if` 子句 {#if-clause}

過濾條件。會在所有前置 `for`/`let` 子句進入作用域後執行：

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // 半徑為 r 的圓盤
```

## 串流字面值 {#stream-literals}

除了推導式之外，串流還針對常見形狀提供了**字面值**語法：

```verum
let fives  = stream[5, 5, 5, ...];       // 無限循環的 5
let nats   = stream[0, 1, 2, ...];       // 偵測到的規律：0, 1, 2, 3, ...
let counts = stream[0..];                // 無限遞增區間
let lazy_r = stream[0..100];             // 惰性區間 [0, 100)
let inc    = stream[0..=100];            // 惰性區間 [0, 100]
```

語法剖析器（`stream_literal_expr`）接受串流字面值並具備 VBC 降階（lowering），不過目前串流字面值的獨立型別推論仍需額外的型別上下文。若要使用可執行的串流，請改用 `core.async.stream` 中的建構子（`iter`、`stream_once`、`stream_empty`、`stream_repeat`、`stream_repeat_n`、`stream_from_fn`、`stream_unfold`、`interval`；參閱 [`stdlib/async`](/zh-tw/docs/stdlib/async)）。

## 串流模式 {#stream-patterns}

與串流字面值及推導式相輔相成的是針對串流前綴的**模式比對**：

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` 是一個捕捉剩餘串流（仍為惰性）的識別碼。`stream[...all]` 則會繫結整個串流而不消耗任何元素。

串流模式會**惰性地**消耗元素：`stream[a, b, ...rest]` 只會拉取兩個值，並保留 `rest` 供後續疊代使用。

## 語法糖展開（供進階了解） {#desugaring-for-the-curious}

推導式等價於對底層疊代器協定進行巢狀呼叫。例如：

```verum
[f(x) for x in xs if p(x)]
```

會展開為：

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

針對非清單容器——`Stream`、`Map`、`Set` 以及存在型別 `some I: Iterator`——編譯器會直接發出巢狀形式，不會配置中間的 `List`。

## 選擇指南 {#when-to-choose-which}

| 若你需要                                                 | 請使用                  |
|----------------------------------------------------------|-------------------------|
| 立即取得記憶體內的集合                                   | **清單推導式**          |
| 無限或高成本的輸入來源                                   | **串流推導式**          |
| 以計算出的鍵索引的查詢結構                               | **映射推導式**          |
| 去除重複元素                                             | **集合推導式**          |
| 傳遞給另一個組合子的疊代器                               | **產生器運算式**        |

## 語法定義 {#grammar}

節錄自[語法參考](/zh-tw/docs/reference/grammar-ebnf)：

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## 延伸閱讀 {#see-also}

- **[模式](/zh-tw/docs/language/patterns)** —— `for`/`let` 子句中的解構。
- **[函式 → 產生器](/zh-tw/docs/language/functions#generator-functions)** —— `fn*` 形式。
- **[`stdlib/async`](/zh-tw/docs/stdlib/async)** —— `Stream` API。
- **[`stdlib/collections`](/zh-tw/docs/stdlib/collections)** —— `List`、`Map`、`Set`。
