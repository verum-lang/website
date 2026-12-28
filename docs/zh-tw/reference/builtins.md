---
sidebar_position: 8
title: "內建函式"
description: "Verum 編譯器提供的內建函式、基本型別與無巨集語言建構的權威登錄表。"
locale: "zh-tw"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/zh-tw/docs/reference/builtins"
---

# 內建函式 {#built-in-functions}

Verum **沒有 `!` 後綴的巨集**。`print`、`assert`、`panic` 與 `join` 等日常操作皆以一般函式呼叫語法呼叫；字串內插使用 `f"..."` 字面值；模式測試使用 `is` 運算子；而編譯期元程式設計則使用 `@` 前綴（`@cfg`、`@const`、`@derive`、`@stringify`、`@concat`）。

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

語法參考（`grammar/verum.ebnf`，§2.20）：

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## 輸入 / 輸出 {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

將 `value` 格式化並寫入標準輸出，並在結尾加上換行字元。列印多個值或格式化欄位時，請使用 `f"..."` 格式化字面值：

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` 是具備編譯期 `IO` **計算屬性**的編譯器內建函式（因此在 `pure fn` 中呼叫它會在編譯期遭到拒絕）。它**不需要** `using [...]` 執行期上下文子句——使用者宣告的執行期上下文（`Logger`、`Database`、`Clock`……）仍需透過 `using [...]` 與 `provide` 明確傳遞。

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

將 `value` 寫入標準錯誤輸出。與 `print` 相同，它帶有 `IO` 計算屬性且不需要 `using [...]` 上下文子句。

```verum
eprint(f"Error: could not open {path}");
```

若需較底層的串流控制柄（`stdout()`、`stderr()`、`stdin()`、`read_line()`），請掛載 `core.io.stdio`。

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

使用 `value` 的 `Debug` 實作將其格式化，寫入標準錯誤輸出並附上換行，接著原封不動傳回 `value`，以便直接插入運算式中使用。由 `core.base.panic` 匯出並包含於 `core.prelude`。

```verum
let total = dbg(a + b) * 2;
```

---

## 斷言 {#assertions}

斷言會在執行期檢查不變量，並在失敗時呼叫 `panic`。在 `@verify(static)` 或 `@verify(formal)` 下，驗證器亦會對其進行靜態檢查，因此可證明的反例會在編譯期即被攔截。

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

除非 `condition` 為 `true`，否則觸發 panic。

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

這兩個斷言都會先對 `left` 再對 `right` 各求值一次，並使用與 `left == right` 相同的相等性比較。當兩者不相等時，`assert_eq` 會觸發 panic；當兩者相等時，`assert_ne` 會觸發 panic。傳入第三個 `Text` 引數即可覆寫預設的失敗訊息。

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

在 debug 建置中與 `assert` 完全相同，而在 **release 建置中會完全省略**（`verum build --release`）——當除錯斷言停用時，條件本身完全不會被求值。適合用於熱路徑（hot path）中成本較高的不變量檢查。

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

`core.base.panic` 模組（於 `core.prelude` 重新匯出）亦提供 `debug_assert_eq`、`debug_assert_ne`、`assert_some`、`assert_none`、`assert_ok`、`assert_err`、`assert_approx_eq`、`assert_between`、`assert_is_sorted`、`assert_contains`、`assert_panics`、`catch_unwind`、`catch_unwind_async`、`resume_unwind` 以及 `unsafe fn unreachable_unchecked`。

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

在編譯期對 `condition` 求值（摺疊字面值、算術、比較、`offset_of(T, field)`，以及諸如 `T.size`、`T.alignment` 與 `T.stride` 等型別屬性）。成功時不產生任何執行期程式碼；若條件為 `false` 或無法在編譯期摺疊，則編譯失敗。

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## 控制流 {#control-flow}

控制流內建函式傳回 **never 型別**（`!`）並帶有 `Divergent` 計算屬性。編譯器會將呼叫之後的任何程式碼視為不可達。

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

以錯誤訊息（必要時透過 `f"..."` 格式化）終止目前的工作（task）或程序。在啟用堆疊展開（unwinding）的託管執行期中，panic 會向上傳播至外層的 nursery 或 `catch_unwind` 邊界；在裸機組態（`@cfg(runtime = "embedded")` 或 `@cfg(runtime = "no_runtime")`）下，`panic` 會呼叫嵌入式 panic 處理常式或中止執行。

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

標記程式不變量保證絕不會執行的分支；若在執行期抵達該分支則觸發 panic。

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

以 `"not implemented"`（或提供的訊息）觸發 panic。適用於刻意留空的協定或介面 stub。

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

以預設訊息 `"not yet implemented"`（或提供的訊息）觸發 panic。可在開發期間作為尚未完成分支的佔位符；`verum lint` 會標記殘留的 `todo()` 呼叫。

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## 非同步基元 {#async-primitives}

非同步組合子需要非同步執行上下文；請參閱[非同步與並行](/zh-tw/docs/language/async-concurrency)。語法定義了六個內建非同步名稱（`join`、`try_join`、`join_all`、`select_any`、`ready`、`pin`），由編譯器與 `core.async` / `core.base.memory` 提供支援。

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// 編譯器內建實作支援 2 個以上的 future；core.async 亦匯出 join3、join4、join_all（join5 位於 core.async.select）。
```

`join(...)` 是由編譯器處理的**可變參數（variadic）**內建函式：它接受兩個以上的 future、並行輪詢它們，並在每個 future 都完成後解析為對應參數個數（arity）的輸出元組（與 `core.async` 重新匯出的固定參數個數輔助函式 `join3` 與 `join4`，以及位於 `core.async.select` 的 `join5` 不同）。

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

與 `join` 類似，但在遇到第一個 `Result.Err` 時立即短路（short-circuit）。`core.async.select` 亦提供 `try_join3` 與 `try_join_all`。

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

並行執行同質 future 的動態清單，並依輸入順序以 `List<T>` 傳回其輸出。

### `select_any` / `select_all` {#selectany-selectall}

在語法中，`select_any` 保留了動態競速呼叫名稱；在 `core.async` 中，針對 future 清單的動態競速則由 `select_all` 提供（同時亦有針對兩個 future 的 `select_either` 與 `race`，以及用於異質分支的內建 `select { ... }` 運算式）：

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` 傳回 `{ value, index, remaining }`，其中 `remaining` 保存尚未完成的 future。空清單會產生 `Result.Err(SelectError.EmptyInput)`。

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

將同步值包裝為 `Future<Output = T>`，在首次輪詢時立即解析（從 `core.async` 匯出）。

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// core.base.memory 中的前導型別：
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

將值釘選於穩定的記憶體位址，使自參考（self-referential）future 與產生器能夠安全地被輪詢。`Pin<T>` 位於 `core.base.memory`（包含於 `core.prelude`）；請使用 `Pin.new(value)` 建構已釘選的值。

---

## 基本型別與前導模組 {#primitive-types-and-prelude}

### 語法基本型別 {#grammar-primitive-types}

語法（`grammar/verum.ebnf`）與解析器直接定義了下列內建型別：

| 型別 | 意義 |
|---|---|
| `Int` | 預設 64 位元有符號整數（`Int64`）。 |
| `Float` | 預設 64 位元 IEEE 754 浮點數（`Float64`）。 |
| `Bool` | 布林值（`true` / `false`）。 |
| `Char` | Unicode 純量值（`'a'`、`'λ'`）。 |
| `Text` | 具所有權的 UTF-8 語意文字型別。 |
| `()` | 單元型別（單一值 `()`）。 |
| `!` | Never / 底型別（發散運算式；為所有型別的子型別）。 |
| `unknown` | 頂型別（所有型別的超型別；需要透過 `is` 或 `match` 進行型別縮限）。 |
| `Interval` | 具有端點 `i0` 與 `i1` 的立方（cubical）區間型別。 |
| `Prop` | 與證明無關之命題（proof-irrelevant propositions）的宇宙（`Prop : Type(1)`）。 |

### 固定寬度數值型別（`core.base.primitives`） {#fixed-width-numeric-types-core-base-primitives}

除了 `Int` 與 `Float` 之外，`core.base.primitives`（包含於 `core.prelude`）還提供明確位元寬度的整數與浮點數型別：

- **有符號整數**：`Int8`、`Int16`、`Int32`、`Int64`、`Int128`、`ISize`
- **無符號整數**：`UInt8`（別名為 `Byte`）、`UInt16`、`UInt32`、`UInt64`、`UInt128`、`USize`
- **IEEE 754 浮點數**：`Float32`、`Float64`

### 精選前導模組（位於 `core/mod.vr` 的 `core.prelude`） {#curated-prelude-core-prelude-in-core-mod-vr}

每個 Verum 模組都會自動掛載 `core.prelude`，其中僅包含語言本身所依賴的名稱：

- **核心載體**：`Maybe<T>`（`Some`、`None`）、`Result<T, E>`（`Ok`、`Err`）、`Ordering`（`Less`、`Equal`、`Greater`）、`Error`
- **語意集合與文字**：`Text`、`List<T>`、`Map<K, V>`、`Set<T>`
- **記憶體與儲存格**：`Heap<T>`、`Shared<T>`、`Pin<T>`、`Cell<T>`、`RefCell<T>`、`drop`
- **核心協定與迭代**：`Eq`、`PartialEq`、`Ord`、`PartialOrd`、`Clone`、`Copy`、`Default`、`Debug`、`Display`、`Hash`、`Send`、`Sync`、`Unpin`、`Iterator`、`IntoIterator`、`Range`、`RangeInclusive`、`range`、`range_inclusive`
- **Panic 與斷言輔助函式**：`panic`、`abort`、`exit`、`assert`、`assert_eq`、`assert_ne`、`debug_assert`、`debug_assert_eq`、`debug_assert_ne`、`unreachable`、`unimplemented`、`todo`、`dbg`

其餘一切——檔案系統 I/O、同步基元、數學、網路、時間與標準上下文——皆須透過 `mount` 明確掛載。

---

## 時間與系統內建指令 {#time-system-intrinsics}

宣告於 `core.intrinsics.runtime.time`（並由 `core.intrinsics` 重新匯出）。於需要處明確掛載：

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

這些內建指令在 Linux（VDSO `clock_gettime`）、macOS（`libSystem` `mach_absolute_time` / `gettimeofday`）與 Windows（`kernel32` `QueryPerformanceCounter` / `GetSystemTimeAsFileTime`）上皆直接降階為作業系統時鐘基元，無需相依於 libc。

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

來自不透明、單調遞增時鐘的奈秒數。僅用於計算經過時間差——不受牆上時鐘調整（NTP 跳變、日光節約時間）影響：

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

自 Unix 紀元（`1970-01-01T00:00:00Z` UTC）起算的奈秒數。用於時間戳記與日誌；請勿用於測量時間間隔，因為牆上時鐘可能會倒退跳變。

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

自 Unix 紀元起算的整數秒數。注意事項與 `realtime_nanos` 相同。

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

作業系統回報的邏輯 CPU 數量。適用於決定工作執行緒池大小。

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

將目前的作業系統執行緒阻塞至少指定的持續時間。在 `async` 函式內部，建議優先使用來自 `core.async.timer` 的可取消計時器（`sleep_ms(...).await` / `sleep(...).await`），以免阻塞執行器執行緒。

---

## 格式化字串（`f"..."`） {#format-strings-f}

Verum 提供一等（first-class）格式化字面值 `f"..."`（以及原始多行 `f"""..."""`），其中的 `{expr}` 內插會直接進行剖析與型別檢查。完整字面值語法請參閱[標籤字面值](/zh-tw/docs/language/tagged-literals)。

格式規格在 `{...}` 內緊接於冒號之後：

```verum
f"{value:04}"                 // 以零填充至寬度 4
f"{price:.2}"                 // 小數點後 2 位
f"{p:>10}"                    // 靠右對齊，寬度 10
f"{msg:^.20}"                 // 置中對齊，截斷至 20
f"{bytes:#x}"                 // 帶 0x 前綴的十六進位
f"{value:?}"                  // 除錯格式
```

格式規格迷你語言：

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## 無巨集語言建構 {#macro-less-language-constructs}

在其他語言中屬於巨集的幾種建構，在 Verum 中均為原生語法形式或具 `@` 前綴的編譯期函式：

| 需求 | Verum 語法 | 種類 |
|---|---|---|
| 格式化字串 | `f"x = {x}, y = {y}"` | 格式化字串字面值 |
| 模式謂詞 | `value is Some(x)` | `is` 比較運算式 |
| 非同步多工 | `select { a = f1.await => ..., b = f2.await => ... }` | `select` 運算式 |
| 結構化並行 | `nursery { spawn task_a(); spawn task_b(); }` | `nursery` 運算式 |
| 陣列 / 集合字面值 | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | 字面值與建構函式 |
| 編譯期元函式 | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | `@` 前綴元函式（`verum_ast::meta_fn::REGISTRY`） |
| 編譯期佈局與識別屬性 | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | 型別屬性 |

位於運算式位置的 `@name(...)` 呼叫會針對 `verum_ast::meta_fn::REGISTRY`（加上開放的 `@builtin_*` 命名空間）進行驗證。具有 `Status::Unimplemented` 的保留反射名稱（例如 `@type_name`、`@type_fields`、`@type_of` 與 `@size_of`）會以 `E0442` 遭到拒絕，而非靜默傳回 `nil`；請改用型別屬性（`T.name`、`T.size`、`T.alignment`、`T.id`）。

---

## 延伸閱讀 {#see-also}

- **[元函式](/zh-tw/docs/reference/meta-functions)** — 具 `@` 前綴的編譯期對應項目（`@const`、`@cfg`、`@stringify`、`@concat`、`@file`、`@line`）與完整的 `meta_fn::REGISTRY` 狀態表。
- **[非同步與並行](/zh-tw/docs/language/async-concurrency)** — `select`、`nursery`、`spawn` 與 `core.async`。
- **[標籤字面值](/zh-tw/docs/language/tagged-literals)** — `f"..."` 與標籤字面值（`json#"..."`、`sql#"..."`、`rx#"..."`）。
- **[語法（EBNF）](/zh-tw/docs/reference/grammar-ebnf)** — 完整語法規格。
