---
title: 生成器（同步與非同步）
description: 'fn* 與 async fn* — 使用 yield 的惰性序列、組合子、錯誤傳播與背壓。'
locale: "zh-tw"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/zh-tw/docs/cookbook/generators"
---

# 生成器 {#generators}

生成器是一種能**惰性（lazily）**產生序列的函式，它會在產生每個數值之間暫停執行，而不是事先將所有數值計算完畢。Verum 提供兩種形式：

- `fn*` — 同步生成器，產生一個迭代器（`Iterator<Item = T>`）。
- `async fn*` — 非同步生成器，產生一個非同步迭代器（`AsyncIterator<Item = T>`，搭配 `for await` 消耗）。標準程式庫中較底層的輪詢式（poll-based）對應型別為 `Stream<Item = T>`（位於 `core.async.stream`），其 `StreamExt` 協定提供了串流組合子。

當 `fn*` 生成器帶有值參數時，位元組碼直譯器可能會在第一次 `yield` 之前拒絕其首次恢復（resume）。標準程式庫亦提供基於回呼的迭代器與串流，能夠進行 yield、回報待處理工作，並在完成時釋放其狀態。參見[標準程式庫生成器建構函式](/zh-tw/docs/stdlib/async#generators)。

關於餘歸納（coinductive，以觀察為導向）的對應機制，請參閱 [language/copatterns](/zh-tw/docs/language/copatterns)。生成器屬於指令式——由您透過 `yield` 驅動；`cofix` 函式則屬於觀察式——由消費者透過請求 `.head` / `.tail` 來驅動。

## 同步生成器 — `fn*` {#sync-generator-fn}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        let next = a + b;
        a = b;
        b = next;
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T` 用於宣告生成器。`yield value` 會產出下一個項目並暫停執行；當下次呼叫該迭代器的 `.next()` 時便會恢復執行。

### 帶有狀態 {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

在內部實作中，編譯器會將生成器編譯為一個**狀態機**——每一個 `yield` 都是一個暫停點，而生成器的區域變數則會成為該狀態的欄位。

### 參數化 {#parameterised}

```verum
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

生成器可以接收引數，並與其他迭代器互動。

## 消耗同步生成器 {#consuming-sync-generators}

可使用 `for` 迴圈驅動生成器，或呼叫 `next()` 拉取數值直到序列耗盡：

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

生成器本身就是迭代器，因此配接器鏈（adapter chain）同樣適用——下方範例是對生成器運算式操作，並以 `collect` 具體化：

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

請從源頭限制無窮序列——例如在生成器主體中使用帶有結束條件的 `while` 迴圈，或在 `gen{…}` 中使用有界範圍——而不要依賴下游的配接器來停止它。

完整的 `Iterator` 協定皆可適用——包含 `.map`、`.filter`、`.flat_map`、`.zip`、`.chain`、`.cycle`、`.step_by` 等。詳見 [`stdlib/base`](/zh-tw/docs/stdlib/base)。

## 非同步生成器 — `async fn*` {#async-generator-async-fn}

適用於涉及暫停等待（網路、檔案、串流）的序列：

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` 接受的路徑為 `&Text`，而非 `&Path`。
    // `BufReader<R: Read>` 透過 `into_inner()` 包裝底層的 `File`。
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` 回傳 `IoResult<Maybe<Text>>` —— 檔案結尾為
        // `Maybe.None`，而非零位元組數。此處並沒有 `read_line_async`。
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### 使用 `for await` 消耗 {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await` 是 `for` 的非同步對應語法。每次迭代都會等待（await）下一個項目，因此消費者與生產者會以協作的方式輪流執行。

### 串流對組合子十分友善 {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` 為 `Stream` 擴充了多種組合子與匯聚端（sink）：

| 配接器 | 配接器 | 配接器 |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

範例：透過 `Stream` 管線搭配 `Http1Client` 擷取一組 URL：

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

若需要針對進行中的（in-flight）future 限制並行數量，而非使用循序執行的 `.then(...)`，請改用 `.for_each_concurrent(Maybe.Some(16), |url| ...)`。

## 關閉生成器 {#closing-a-generator}

語言層級的生成器（`fn*`）會在被丟棄（drop）時釋放所擷取的資源，並未定義 `.close()` 方法。`core.async.generator` 中的標準程式庫生成器型別（`Generator`、`AsyncGenerator`、`FnGenerator`、`UnfoldGenerator`、`RangeGenerator`、`RepeatGenerator`、`SuccessorGenerator`）則提供明確的 `close()` 與 `has_next()` 方法，以便進行決定性的提早清理：

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // 釋放狀態並標記為已耗盡
assert(!g.has_next());
```

呼叫 `close()` 之後，後續對 `.next()` 的呼叫皆會傳回 `Maybe.None`。

## 生成器的錯誤傳播 {#error-propagation-from-generators}

會 yield `Result<T, E>` 的 `async fn*` 相當常見。以下為一個輔助函式範例：

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
        }
    }
}
```

在 `async fn*` 上使用 `throws(E)` 時，生成器只會 yield `T` 值；一旦發生錯誤，錯誤傳播會直接短路（short-circuit）中止 `for await` 迴圈：

```verum
for await line in try_lines(path) {
    process(line);
}
// 若生成器拋出錯誤，`for await` 會直接傳回該錯誤。
```

這在語意上等價於 yield `Result<T, E>` 的生成器，但寫起來更符合人體工學。

## 背壓 {#backpressure}

非同步生成器會在 `.await` 點暫停。拉取速度較慢的消費者會自然節流生產速度較快的生產者——這就是**內建的背壓機制**，無需額外的通道（channel）。

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // 生產端會等待我們處理完成
    }
}
```

## 生成器運算式 — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

對於單次使用的惰性序列，請直接使用生成器運算式——無需特地定義函式：

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

請參閱 [language/comprehensions](/zh-tw/docs/language/comprehensions) —— `gen` 是五種推導式（comprehension）形式之一。

## 常見陷阱 {#gotchas}

### 在 `fn*` 主體外使用 `yield` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // 編譯錯誤：yield 僅於 fn* / async fn* 內有效
}
```

### 在生成器中使用 `return value;` {#return-value-in-a-generator}

生成器無法使用 `return` 傳回數值——僅能使用無引數的 `return` 來結束序列。若您需要產出最後一個值，請先將它 yield 出來，再執行 return。

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### 對無窮生成器呼叫 `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` 將會永遠執行下去。若只需要有限的前綴項目，請務必在 `.collect()` 之前加上 `.take(n)`。

### 僅在 `.await` 點進行取消 {#cancellation-only-at-await-points}

非同步生成器僅會在 `.await` 之間回應取消訊號。若 `async fn*` 內部包含長時間執行的同步區塊，將會延遲取消的生效。請插入 `yield_now().await` 來新增取消檢查點。

## 編譯期與執行期——生成器即為 VBC {#compile-time-vs-runtime-generators-are-vbc}

生成器在 VBC（Verum 位元組碼）中會被編譯為狀態機。生成器所擷取的區域變數會成為狀態欄位；`yield` 則會轉換為「回傳並保存恢復點」。產生的程式碼執行速度極快——其額外開銷大約與手寫的迭代器記錄相當。

## 延伸閱讀 {#see-also}

- **[language/async-concurrency](/zh-tw/docs/language/async-concurrency#generators-fn-and-async-fn)** — 生成器語法規範。
- **[language/comprehensions](/zh-tw/docs/language/comprehensions)** — `gen{ ... }` 運算式。
- **[language/copatterns](/zh-tw/docs/language/copatterns)** — 作為觀察式對偶機制的 `cofix`。
- **[`stdlib/base`](/zh-tw/docs/stdlib/base)** — `Iterator`。
- **[`stdlib/async`](/zh-tw/docs/stdlib/async)** — `Stream`。
