---
sidebar_position: 29
title: 餘模式與餘歸納
description: "透過觀察定義的無限資料結構 — `cofix`、餘模式主體與生產性。"
locale: "zh-tw"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/zh-tw/docs/language/copatterns"
---

# 餘模式與餘歸納 {#copatterns-coinduction}

Verum 中大多數的資料都是**歸納式（inductive）**的：由建構子建立，並透過模式比對消耗。清單為 `Nil | Cons(head, tail)`；你由下而上建構它，並由上而下解構它。

餘歸納（coinductive）資料則恰恰相反：**透過觀察（observation）來定義，每次只消耗一步，且潛在為無限長**。`Stream<Int>` 不是有限的整數清單，而是一項承諾——對於每一個自然數 *n*，回答「第 n 個元素是什麼？」。

Verum 為此提供的語法是帶有**餘模式主體（copattern body）**的 `cofix` 函式修飾詞。

## 基本形態 {#the-basic-shape}

作為對比，以下為歸納式定義：

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

餘歸納式——由其觀察 `.head` 與 `.tail` 所定義的 `Stream<T>`：

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

每個分支（arm）回答一項觀察。整個數值就是*觀察函式*：詢問 `.head` 得到 `n`；詢問 `.tail` 得到延續（continuation）。

產生的串流是惰性的——直到觀察被觸發前都不會執行任何運算。`nats_from(0).tail().tail().head()` 會求值為 `2`，而無須建構無限長的清單。

## 語法定義 {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

此主體**僅**適用於標記為 `cofix` 的函式。每個分支將一項**觀察**——指向某個協定方法的 `.name`——與該觀察觸發時應回傳的運算式配對。

## 生產性 {#productivity}

要讓 `cofix fn` 具備良好定義，每一項觀察都必須**取得進展（make progress）**——亦即在遞迴之前必須產出*某些東西*。生產性（productivity）檢查為結構性檢查：

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // 進展：交付 1
    .tail => ones(),            // 尾端呼叫自身，但 .head 已被處理
}
```

在 `.head` 中未經防衛建構子就直接遞迴的定義應當會遭到拒絕：

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // 無進展
    .tail => bad(),
}
```

這是歸納法終止性檢查的對偶：歸納法要求輸入縮小；餘歸納法要求輸出成長。

:::warning{title="餘模式型別推論限制"}
語法剖析器接受帶有餘模式主體的 `cofix` 函式，且編譯器也接線了結構生產性檢查（`check_cofix_productivity`），但針對 `copattern body` 運算式的型別推論尚未完整；在生產性檢查執行之前，無論是有生產性還是無生產性的定義皆會回報 `Type inference for expression kind 'copattern body' requires additional context`。
:::

## 餘歸納協定與型別 {#coinductive-protocols}

`cofix` 函式所對應的協定可宣告為一般協定：

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

語法亦提供專用的 `coinductive` 與 `codata` 型別定義（`coinductive_def`），可直接依其觀察（以方法解構子或記錄欄位的形式）宣告型別：

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// 記錄形式拼寫（`codata` 為上下文識別字）：
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

只要協定或餘歸納型別的觀察回傳相同型別（或另一個餘歸納型別），即可作為 `cofix` 的目標型別。

## 實戰範例：Hamming 數列 {#worked-example-hamming-numbers}

Hamming 數列（形式為 2^i · 3^j · 5^k 的數）是教科書等級的餘歸納定義。

:::caution{title="說明性餘歸納定義"}
`merge3` 與 `map_stream` 是使用者自訂的串流組合子，而非 `core/` 匯出的項目（下一節將展示 `map_stream` 與 `take`；`core.async.stream` 提供的是另一種非同步 `Stream`）。餘模式主體同時受限於上述型別推論限制，因此請將此定義視為餘模式形態的說明範例，而非可直接執行的程式碼片段。
:::

```verum
// 說明用的餘模式形態（依賴使用者自訂的 `merge3` 與 `map_stream`，
// 且受限於上述的餘模式推論限制）。
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## 組合子：`take`、`zip`、`map_stream` {#combinators-take-zip-mapstream}

餘歸納程式庫的樣貌相當直覺：

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` 是一般的（歸納式）函式：它從串流上剝下有限長度的前綴。你以歸納遞迴消耗餘歸納值，並以餘歸納遞迴產生它——兩者絕不會在定義的同一側混用。

## 互模擬證明 {#bisimulation-proofs}

證明兩個串流相等需要互模擬（bisimulation）：兩者的 `.head` 必須一致，且兩個 `.tail` 觀察之間存在互模擬關係。雖然驗證子系統包含內部的餘歸納互模擬檢查（`CoinductiveChecker`），但 `bisimulation` 並非 `grammar/verum.ebnf` 中的表面策略（surface tactic）——在 Verum 原始碼中撰寫 `proof by bisimulation` 會遭到證明步驟語法剖析器拒絕。

請參閱 [verification/cubical-hott](/zh-tw/docs/verification/cubical-hott) 了解路徑相等性與 `cubical` 策略。

## `cofix` 與 `async` {#cofix-and-async}

`cofix` 可與 `async` 組合。非同步餘歸納函式會產生一個觀察時會執行 I/O 的 `Stream`：

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

每次觀察都會執行一次匯流排讀取；只要底層匯流排未失敗，串流便會無限延伸。

## 與產生器（`fn*`）的關係 {#relationship-with-generators-fn}

產生器（`fn*`）是其指令式（imperative）的對應機制。產生器使用 `yield` 逐步產出數值，但其形態是一個在每個 yield 點將控制權交還呼叫端的**函式**。而 `cofix` 定義則是**資料**：一個依需求回應觀察的物件。

| 特性                              | `fn* 產生器`           | `cofix` 串流          |
|-----------------------------------|------------------------|-----------------------|
| 形態                              | 帶有 `yield` 的指令式  | 觀察式（observational）|
| 所需協定                          | `Iterator`             | 使用者自訂            |
| 自然結果型別                      | `Iterator<T>`          | 餘歸納型別            |
| 互模擬證明                        | 間接                   | 透過 `cofix` 直接進行 |
| 與 `async` 組合                   | 是                     | 是                    |

對於控制流繁重的生產者，請使用產生器；對於資料流繁重的無限數值，請使用 `cofix`。

## 延伸閱讀 {#see-also}

- **[模式](/zh-tw/docs/language/patterns)** —— 用於**歸納式**解構。
- **[函式 → 產生器](/zh-tw/docs/language/functions#generator-functions)**。
- **[證明 DSL](/zh-tw/docs/language/proof-dsl)** —— 結構化證明與表面策略。
- **[verification/cubical-hott](/zh-tw/docs/verification/cubical-hott)**。
