---
sidebar_position: 9
title: 元函式
description: "@ 前綴編譯期函式與運算式位置編譯器原語的完整登錄表。"
locale: "zh-tw"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/zh-tw/docs/reference/meta-functions"
---

# 元函式 {#meta-functions}

Verum 一致採用 `@` 前綴來表示編譯期與編譯器內建結構：宣告屬性（`@derive(Clone)`）、使用者自訂巨集（`@sql_query("...")`），以及本文件所記錄的運算式位置**元函式（meta functions）**。語言中任何地方都不存在 Rust 風格的 `!` 後綴。

編譯器會依據單一權威登錄表（`crates/verum_ast/src/meta_fn.rs::REGISTRY`）來驗證每一個運算式位置的 `@name(...)` 呼叫，該登錄表由解析器（`verum_fast_parser`）、型別檢查器（`verum_types`）與 VBC（Verum 位元組碼）程式碼產生器（`verum_vbc`）共同使用。

## 心智模型與文法 {#mental-model-and-grammar}

文法直接在 `meta_function_name` 之下枚舉了二十一個核心元函式名稱；其餘已登錄的運算式位置形式則透過 `meta_call` 進入運算式位置：

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

一個結合編譯期組態、語彙記號字串化與多型數值運算的最小範例：

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### 登錄表強制檢查與診斷訊息 {#registry-enforcement-and-diagnostics}

在型別推斷指派結果型別之前，每一個位於運算式位置的 `@name(...)` 都會針對 `verum_ast::meta_fn::REGISTRY`（以及開放的 `@builtin_*` 命名空間）進行檢查。不會有任何項目靜默地降級為 `Unit` 或 `nil`。

| 錯誤碼 | 條件 | 範例 |
|--------|------|------|
| `E0410` | 未知的元函式（強制編譯錯誤）：`@name` 既不在 `verum_ast::meta_fn::REGISTRY` 中，也不在 `@builtin_*` 中，亦非作用範圍內的 `meta` 宣告。當編輯距離在 3 以內時會附上「您是否是指（did you mean）」建議。 | `@zzznotathing(1)` |
| `E0441` | `@name` 符合模組中宣告的 `meta` 巨集，但運算式層級的巨集展開尚未進行降階（lowering）。 | `@my_macro(1)` |
| `E0442` | `@name` 在登錄表中標記為 `Status::Unimplemented`（由語言保留，尚無降階實作）。會依名稱明確拒絕，而非回傳 `nil`。 | `@type_name(Int)` |
| `E0443` | 引數數量違反已登錄的 `Arity` 合約（`Exact`、`Range` 或 `AtLeast`）。 | `@abs(1, 2, 3)` 或 `@abs()` |
| `E0444` | 引數種類違反已登錄的 `ArgKind` 合約（`TextLiteral`、`Ident`、`Numeric`、`Float`、`Interval`），或在值位置使用了立方型別標記。 | `@sqrt("text")` 或 `@intrinsic(foo)` |
| `E0445` | 由程式自身的 `@error("...")` 呼叫所引發的編譯期診斷錯誤。 | `@error("unsupported target")` |
| `E0446` | 參數數量非零的元函式在未帶括號的情況下以裸名引用（無法作為一級值傳遞；請以 lambda 包裝）。 | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="不帶括號的 @name 與 @name()"}

零參數元函式（`@file`、`@line`、`@column`、`@module`、`@function`、`@builtin_i0`、`@builtin_i1`）可寫為帶括號或不帶括號：`@file` 與 `@file()` 完全相同。

參數數量非零且為精確數量的元函式，不能直接以裸名作為函式值傳遞。請將它們包裝在 lambda 中：

```verum
// 會以 E0446 拒絕：
// integrate(@sin, 0.0, 3.14159265, 100000)

// 有效寫法：
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## 編譯期求值與立方區間 {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **參數數量：** `AtLeast(1)`（`[Any]`） · **文法清單：** 是 · **狀態：** 已實作

在需要常數求值的上下文中（例如陣列大小或常數宣告）強制對運算式進行編譯期求值。`@const` 需要編譯期值降階；無法在 VBC 程式碼產生之前具象化（materialise）的運算式會被拒絕。

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### 立方區間原語 {#cubical-interval-primitives}

六個已登錄的區間運算會在立方型別核心中執行，並對 `Interval` 運算元進行檢查：

| 函式 | 參數數量 | 參數 | 回傳 | 狀態 |
|------|----------|------|------|------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | 已實作 |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | 已實作 |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | 已實作 |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | 已實作 |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | 已實作 |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | 已實作 |

- `@builtin_i0` 與 `@builtin_i1` 產生區間端點 `0` 與 `1`。
- `@builtin_interval_rev(i)` 計算端點反轉（`1 - i`）。
- `@builtin_interval_meet(i, j)` 與 `@builtin_interval_join(i, j)` 計算笛摩根格（De Morgan lattice）的交（`i ∧ j`）與併（`i ∨ j`）。
- `@builtin_interval_eq(i, j)` 比較兩個區間項是否相等。

### 空面上的 `Glue` {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` 建構型別為 `Glue<A>(@builtin_i0, family, evidence)` 的值。請直接傳入原語端點。名為 `i0` 的變數無法確立該面為空。編譯器會檢查 `family: pure fn(Interval) -> Type`、`evidence: fn(i: Interval) -> Equiv<family(i), A>`（其中 `core.math.hott.I` 為標準程式庫中 `Interval` 的別名），以及 `base: A`。由於此面上沒有牆壁（walls），因此不會執行任何等價映射。

重複投影可回傳相同的基礎值（base）。為維持所有權語意，`@builtin_glue_empty` 會以 `E405` 拒絕仿射（affine）基礎值或獨佔借用。

`@builtin_unglue(g)` 會回傳儲存在已檢查值 `g` 中的型別 `A` 全域基礎值。傳入 `Glue` 以外的值會引發 `E0444`。此執行期規則不會在非空面上建構圖形，也不會在核心中允許未經檢查的 `Glue` 項。

### 開放的 `@builtin_*` 命名空間 {#the-open-builtin-namespace}

`@builtin_*` 命名空間包含上述已登錄的區間與 `Glue` 運算。對於在 `REGISTRY` 中沒有條目的名稱，編譯器會使用標準程式庫宣告以及任何專用的型別規則。下列立方運算各有其專屬規則。

- `@builtin_hcomp(phi, walls, base)` — 在區間範圍 `phi: Interval`、牆壁族 `Interval -> A` 與基礎見證 `base: A` 上進行齊次合成（3 個引數）。
- `@builtin_path_app(p, i)` — 將立方路徑 `Path` `p` 套用於 `i: Interval`（2 個引數）。
- `@builtin_transport(p, x)` — 沿著型別路徑 `p` 傳送（transport）`x`（2 個引數）。

在值位置使用立方**型別**標記（例如型別層級的 `@builtin_*` 別名目標）會以 `E0444` 拒絕。

## 編譯期診斷訊息 {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **參數數量：** `Exact(1)`（`[TextLiteral]`） · **文法清單：** 是 · **狀態：** 已實作

發出帶有文字字面訊息的編譯期錯誤（`E0445`）並中止編譯。引數必須為文字字面（否則報 `E0444`）。

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **參數數量：** `Exact(1)`（`[TextLiteral]`） · **文法清單：** 是 · **狀態：** 已實作

發出帶有文字字面訊息的編譯期警告並繼續編譯，求值結果為 `()`。引數必須為文字字面。

```verum
@warning("deprecated configuration flag enabled");
```

## 語彙記號操作 {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **參數數量：** `Exact(1)`（`[Any]`） · **文法清單：** 是 · **狀態：** 已實作

不對 `expr` 求值，直接將 `expr` 格式化後的原始碼文字作為編譯期 `Text` 常數回傳。

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **參數數量：** `AtLeast(0)`（`[Any]`） · **文法清單：** 是 · **狀態：** 已實作

在編譯期將零個或多個字面引數折疊為單一 `Text` 常數。不帶引數的 `@concat()` 為有效寫法，求值結果為空字串 `""`。非字面引數會在降階階段被拒絕。

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## 建置組態 {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **參數數量：** `Exact(1)`（`[CfgPredicate]`） · **文法清單：** 是 · **狀態：** 已實作

透過 `CfgEvaluator` 求值編譯期組態述詞，並產生 `Bool` 常數。支援的述詞形式如下：

- 功能旗標：`@cfg(feature = "async")`
- 目標 OS / 架構 / 指標寬度 / 位元組序：`@cfg(target_os = "linux")`、`@cfg(target_arch = "aarch64")`、`@cfg(target_pointer_width = "64")`
- 平台家族 / 模式：`@cfg(unix)`、`@cfg(windows)`、`@cfg(debug)`、`@cfg(test)`
- 組合子：`@cfg(all(unix, feature = "tls"))`、`@cfg(any(debug, test))`、`@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

作為宣告或區塊屬性使用時，`@cfg` 會在型別檢查之前排除未啟用的項目、方法、變體分支、酬載欄位與陳述式區塊。參見[屬性](/zh-tw/docs/language/attributes#conditional-compilation-cfg)與[屬性登錄表](/zh-tw/docs/reference/attribute-registry#conditional-compilation)。

## 原始碼位置 {#source-location}

全部五個原始碼位置元函式皆接受零個引數（`Exact(0)`），皆列於 `meta_function_name` 中，且可採裸名（`@file`）或呼叫（`@file()`）形式撰寫。

:::caution{title="@file、@line 與 @column 目前的程式碼產生輸出"}

`@module()` 與 `@function()` 會產生所在模組路徑與函式名稱。`@line()` 與 `@column()` 目前求值結果為 `0`，而 `@file()` 在個別呼叫的原始碼位置尚未貫穿串接至 VBC 程式碼產生之前，會回傳所在模組前綴。

:::

### `@file()` {#file}

以 `Text` 回傳目前原始碼位置的檔案識別字。

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

以 `Int` 回傳原始碼行號。

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

以 `Int` 回傳從 1 起始的原始碼欄號。

### `@module()` {#module}

以 `Text` 回傳目前模組的點號分隔路徑（例如 `"cog.net.server"`）。

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

以 `Text` 回傳所在函式的簡單名稱。

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## 數值運算 {#numeric}

十四個數值元函式會直接降階為單一 VBC 指令。它們透過 `meta_call` 進入運算式位置，且每一個都已實作固定參數數量與數值引數檢查。

其中五個為**對 `Numeric` 多型**（`Int` 或 `Float`）：若所有引數皆為 `Int`，結果即為 `Int`；若任一引數為 `Float`，結果會擴展為 `Float`：

| 函式 | 參數數量 | 參數 | 回傳 | 狀態 |
|------|----------|------|------|------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` 或 `Float` | 已實作 |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` 或 `Float` | 已實作 |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` 或 `Float` | 已實作 |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` 或 `Float` | 已實作 |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` 或 `Float` | 已實作 |

另外九個為**浮點輸入、`Float` 輸出**（整數引數會自動強制轉型）：

| 函式 | 參數數量 | 參數 | 回傳 | 狀態 |
|------|----------|------|------|------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | 已實作 |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | 已實作 |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | 已實作 |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | 已實作 |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | 已實作 |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | 已實作 |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | 已實作 |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | 已實作 |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | 已實作 |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// 多型 Int 遞迴關係式：
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## 後端逃生門 {#backend-escape-hatches}

這些低階形式直接針對 VBC、內嵌組譯、LLVM 或 MLIR。應用程式碼應優先使用一般標準程式庫函式；這些名稱主要供 `core/` 與低階系統程式碼使用。

| 函式 | 參數數量 | 參數 | 回傳 | 狀態 | 備註 |
|------|----------|------|------|------|------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 依內建原語推斷 | 已實作 | 分派具名 VBC 內建原語。第一個引數必須為文字字面（裸識別字將報 `E0444`）。 |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | 依上下文推斷 | 已實作 | 依裸運算碼識別字發出 VBC 內建原語（用於 `core/math/`）。第一個引數必須為識別字。 |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | 已實作 | 內嵌組譯 / 記憶體屏障陳述式（例如 `@asm("lfence")`）。在循序執行的 Tier 0 直譯器中求值為無操作 `()`；原生碼產生則針對 Tier 1。 |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 依上下文推斷 / `()` | 已實作 | 運算式位置的 LLVM 後端逃生門；在 Tier 0 中求值為 `()`。 |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 依上下文推斷 / `()` | 已實作 | 通常作為宣告屬性撰寫（`@llvm_only(reason = "...")`）；亦可用於運算式位置，降階方式與 `@llvm` 相同。 |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **未實作**（`E0442`） | 已保留；呼叫時拒絕。 |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **未實作**（`E0442`） | 已保留；呼叫時拒絕。 |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **未實作**（`E0442`） | 已保留；呼叫時拒絕。 |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **未實作**（`E0442`） | 已保留；呼叫時拒絕。 |

## 執行期內省 {#runtime-introspection}

| 函式 | 參數數量 | 參數 | 回傳 | 狀態 | 備註 |
|------|----------|------|------|------|------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | 已實作 | 透過 VBC `GetTag` 擷取和型別值的判別標籤索引。 |
| `@has_gpu()` | `Exact(0)` | — | — | **未實作**（`E0442`） | 已保留；呼叫時拒絕。 |

## 錯誤處理與非同步 {#error-handling-and-async}

| 函式 | 參數數量 | 參數 | 回傳 | 狀態 | 備註 |
|------|----------|------|------|------|------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | 已實作 | 在 VBC `TryBegin`/`TryEnd` 邊界內對 `expr` 求值（若傳入零參數閉包則加以呼叫），回傳 `Result.Ok(v)` 或 `Result.Err(exc)`。 |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | 已實作 | 從 `expr` 或零參數閉包中擷取 CBGR 記憶體安全違規並回傳為 `Result.Err(...)`。 |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | 已實作 | 在 Tier 0 中同步執行非同步運算式並產出其結果。 |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | 已實作 | 接受 1 或 2 個引數（同時用於 1 個引數的 nursery 修飾子如 `nursery @timeout(100.ms) { ... }` 與 2 個引數的呼叫形式）；產出第一個引數的求值結果。 |

## 記憶體與 CBGR {#memory-and-cbgr}

| 函式 | 參數數量 | 參數 | 回傳 | 狀態 | 備註 |
|------|----------|------|------|------|------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | 已實作 | 轉移 `val` 的所有權並抑制其解構子。 |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | 已實作 | 測試參考 / 指標是否相同（`CmpI::Eq`）。 |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | 已實作 | 讀取參考所攜帶的 CBGR 世代（generation）。 |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | 已實作 | 讀取配置標頭中儲存的 CBGR 世代。 |

## 集合與解包 {#collections-and-unwrapping}

| 函式 | 參數數量 | 參數 | 回傳 | 狀態 | 備註 |
|------|----------|------|------|------|------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | 已實作 | 擷取 `Maybe<T>` 或帶資料變體的第 0 個酬載欄位；若不存在則觸發 panic。 |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | 已實作 | 配置一個空的 `List<T>`，並可選擇性提供容量提示。 |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | 已實作 | 配置一個空的緊湊位元組 `List<Byte>`（每個元素佔 1 位元組；省略時預設容量為 16）。 |

## 型別內省 {#type-introspection}

:::caution{title="已保留並拒絕（E0442）"}

以下全部十三個運算式位置的型別內省元函式皆在 `verum_ast::meta_fn::REGISTRY` 中登錄為 `Status::Unimplemented`。在運算式位置呼叫其中任何一個都會以 `E0442` 明確拒絕並指出該元函式名稱，而不會回傳 `nil`：

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

若要取得大小、對齊、步幅（stride）、型別名稱與型別 ID，請使用[型別屬性](/zh-tw/docs/language/type-properties)（`T.size`、`T.alignment`、`T.stride`、`T.name`、`T.id`）。在 `meta fn` 宣告內部，請使用 `TypeInfo` 元上下文（`core.meta.contexts.TypeInfo`）。

:::

所有接受型別的形式皆以括號中的**位置引數**傳入型別（`@type_name(T)`、`@fields_of(T)`、`@size_of(T)`），而非作為泛型型別引數。

| 函式 | 參數數量 | 參數 | 文法清單 | 預定回傳型別 | 狀態 |
|------|----------|------|----------|--------------|------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | 是 | `Text`（建議改用 `T.name`） | **未實作**（`E0442`） |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | 是 | `List<(Text, Type)>` | **未實作**（`E0442`） |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | 是 | `Type` | **未實作**（`E0442`） |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | 是 | `List<(Text, Type)>` | **未實作**（`E0442`） |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | 是 | `List<(Text, Type)>` | **未實作**（`E0442`） |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | 是 | 欄位運算式 | **未實作**（`E0442`） |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | 是 | `Bool` | **未實作**（`E0442`） |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | 是 | `Bool` | **未實作**（`E0442`） |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | 是 | `Bool` | **未實作**（`E0442`） |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | 是 | `Bool` | **未實作**（`E0442`） |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | 否 | `Int`（改用 `T.size`） | **未實作**（`E0442`） |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | 否 | `Int`（改用 `T.alignment`） | **未實作**（`E0442`） |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | 否 | `Int`（改用 `T.id`） | **未實作**（`E0442`） |

### 預定表面簽章 {#intended-surface-signatures}

- **`@type_name(T)`** — `T` 的標準名稱，型別為 `Text`（例如 `"cog.models.User"`）。等價於 `T.name`。
- **`@type_of(expr)`** — `expr` 的編譯期型別值。
- **`@type_fields(T)` / `@fields_of(T)`** — 依宣告順序排列的記錄型別欄位描述子。
- **`@variants_of(T)`** — 和型別的變體描述子。
- **`@field_access(instance, "field")`** — 透過字面欄位名稱進行編譯期欄位存取。
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — `Bool` 分類述詞。
- **`@implements(T, P)`** — `Bool` 協定一致性測試。
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — 已由型別屬性 `T.size`、`T.alignment` 與 `T.id` 取代。

```verum
// meta fn 內部預定的反射寫法（使用 TypeInfo 方法）：
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## 建置資產與專案資訊元內建函式 {#build-asset-and-project-info-meta-builtins}

:::caution{title="不在 @ 運算式登錄表中（使用 @ 呼叫將產生 E0410）"}

下列資產載入與版本標記輔助函式是登錄於 `BuildAssets` 與 `ProjectInfo` 之下的元直譯器內建函式（`crates/verum_compiler/src/meta/builtins/build_assets.rs` 與 `project_info.rs`），**並非**位於 `verum_ast::meta_fn::REGISTRY`。在一般運算式位置撰寫 `@embed(...)`、`@embed_glob(...)`、`@codegen(...)`、`@version_stamp()`、`@project_git_revision()` 或 `@project_build_time_ms()` 將會產生強制編譯錯誤 `E0410`。

在 `meta fn` 內部，請透過 `BuildAssets` 與 `ProjectInfo` 上下文（`core.meta.contexts`）存取建置資產與專案中繼資料。

:::

### 建置資產沙箱內建函式（`BuildAssets`） {#build-asset-sandbox-builtins-buildassets}

所有路徑皆相對於專案根目錄與設定的資產目錄進行解析：

- 絕對路徑（例如 `/etc/passwd`）會在任何檔案系統呼叫之前被拒絕。
- 路徑遍歷（`..`）會因沙箱錯誤而失敗。
- 逃離專案根目錄的符號連結無法通過路徑解析檢查。
- 路徑必須為字面的專案相對路徑，不支援環境變數展開。

| 內建函式 | 簽章 | 說明 | `@` 運算式狀態 |
|----------|------|------|----------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | 相對於專案根目錄載入檔案位元組 | 寫作 `@embed` 時報 `E0410`（僅限元內建函式） |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | 依字典序遞迴比對專案檔案（最大走訪深度 64；支援 `*`、`?` 與獨立的 `**`） | 寫作 `@embed_glob` 時報 `E0410`（僅限元內建函式） |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | 相對於專案根目錄讀取 UTF-8 文字 | 僅限元內建函式 |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | 將根表格 TOML 檔案解析為編譯期 `Map` | 僅限元內建函式 |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | 解析 TOML 檔案（`1` 個參數回傳 `Map<Text, Any>`）；若指定 `fn_name`（`2` 個參數），則對該 map 呼叫使用者 `meta fn` `fn_name` 並回傳 `Any`（通常為 `List<Item>`） | 寫作 `@codegen` 時報 `E0410`（僅限元內建函式） |
| `asset_exists(path)` | `(Text) -> Bool` | 檢查資產路徑是否存在 | 僅限元內建函式 |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | 列出專案根目錄下的目錄項目 | 僅限元內建函式 |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | 回傳 `(size, mtime_ns, is_dir, is_file, is_symlink)` | 僅限元內建函式 |

### 版本標記內建函式（`ProjectInfo`） {#version-stamping-builtins-projectinfo}

管線會將專案中繼資料（`Verum.toml` 版本、git 修訂版本與建置時間戳記）填入 meta 上下文。當無法擷取 git 修訂版本或系統時鐘（或未填入 meta 上下文中）時，`project_git_revision()` 會退回 `""`，而 `project_build_time_ms()` 會退回 `0`：

| 內建函式 | 簽章 | 後備值 | `@` 運算式狀態 |
|----------|------|--------|----------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | 寫作 `@version_stamp` 時報 `E0410`（僅限元內建函式） |
| `project_git_revision()` | `() -> Text` | `""` | 寫作 `@project_git_revision` 時報 `E0410`（僅限元內建函式） |
| `project_build_time_ms()` | `() -> UInt` | `0` | 寫作 `@project_build_time_ms` 時報 `E0410`（僅限元內建函式） |

## 完整登錄表摘要 {#complete-registry-summary-all-66-rows-builtin}

以下全部 68 個已登錄條目皆與 `crates/verum_ast/src/meta_fn.rs::REGISTRY` 逐字對應（外加開放的 `@builtin_*` 命名空間）。標記為**未實作**的列在呼叫時會以 `E0442` 拒絕。

| 元函式 | 參數數量 | 參數種類 | 文法清單 | 回傳 | 狀態 |
|--------|----------|----------|----------|------|------|
| `@const` | `AtLeast(1)` | `[Any]` | 是 | 運算式的值 | 已實作 |
| `@builtin_i0` | `Exact(0)` | `[]` | 否 | `Interval` | 已實作 |
| `@builtin_i1` | `Exact(0)` | `[]` | 否 | `Interval` | 已實作 |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | 否 | `Interval` | 已實作 |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | 否 | `Interval` | 已實作 |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | 否 | `Interval` | 已實作 |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | 否 | `Bool` | 已實作 |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | 否 | `Glue<A>(@builtin_i0, family, evidence)` | 已實作 |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | 否 | `A` | 已實作 |
| `@builtin_*`（開放命名空間） | 由宣告定義 | 由宣告定義 | 否 | 由宣告定義 | 由宣告定義 |
| `@error` | `Exact(1)` | `[TextLiteral]` | 是 | `!`（`E0445`） | 已實作 |
| `@warning` | `Exact(1)` | `[TextLiteral]` | 是 | `()` | 已實作 |
| `@stringify` | `Exact(1)` | `[Any]` | 是 | `Text` | 已實作 |
| `@concat` | `AtLeast(0)` | `[Any]` | 是 | `Text` | 已實作 |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | 是 | `Bool` | 已實作 |
| `@file` | `Exact(0)` | `[]` | 是 | `Text` | 已實作（模組前綴） |
| `@line` | `Exact(0)` | `[]` | 是 | `Int` | 已實作（回傳 `0`） |
| `@column` | `Exact(0)` | `[]` | 是 | `Int` | 已實作（回傳 `0`） |
| `@module` | `Exact(0)` | `[]` | 是 | `Text` | 已實作 |
| `@function` | `Exact(0)` | `[]` | 是 | `Text` | 已實作 |
| `@type_name` | `Exact(1)` | `[TypeName]` | 是 | — | 未實作（`E0442`） |
| `@type_fields` | `Exact(1)` | `[TypeName]` | 是 | — | 未實作（`E0442`） |
| `@type_of` | `Exact(1)` | `[Any]` | 是 | — | 未實作（`E0442`） |
| `@fields_of` | `Exact(1)` | `[TypeName]` | 是 | — | 未實作（`E0442`） |
| `@variants_of` | `Exact(1)` | `[TypeName]` | 是 | — | 未實作（`E0442`） |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | 是 | — | 未實作（`E0442`） |
| `@is_struct` | `Exact(1)` | `[TypeName]` | 是 | — | 未實作（`E0442`） |
| `@is_enum` | `Exact(1)` | `[TypeName]` | 是 | — | 未實作（`E0442`） |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | 是 | — | 未實作（`E0442`） |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | 是 | — | 未實作（`E0442`） |
| `@size_of` | `Exact(1)` | `[TypeName]` | 否 | —（改用 `T.size`） | 未實作（`E0442`） |
| `@align_of` | `Exact(1)` | `[TypeName]` | 否 | —（改用 `T.alignment`） | 未實作（`E0442`） |
| `@type_id` | `Exact(1)` | `[TypeName]` | 否 | —（改用 `T.id`） | 未實作（`E0442`） |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | 由內建原語定義 | 已實作 |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | 否 | 依上下文推斷 | 已實作 |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | 否 | — | 未實作（`E0442`） |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | — | 未實作（`E0442`） |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | — | 未實作（`E0442`） |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | `()` | 已實作 |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | 依上下文推斷 | 已實作 |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | 依上下文推斷 | 已實作 |
| `@with_params` | `AtLeast(1)` | `[Any]` | 否 | — | 未實作（`E0442`） |
| `@get_tag` | `Exact(1)` | `[Any]` | 否 | `Int` | 已實作 |
| `@has_gpu` | `Exact(0)` | `[]` | 否 | — | 未實作（`E0442`） |
| `@abs` | `Exact(1)` | `[Numeric]` | 否 | `Int` 或 `Float` | 已實作 |
| `@sqrt` | `Exact(1)` | `[Float]` | 否 | `Float` | 已實作 |
| `@sin` | `Exact(1)` | `[Float]` | 否 | `Float` | 已實作 |
| `@cos` | `Exact(1)` | `[Float]` | 否 | `Float` | 已實作 |
| `@tan` | `Exact(1)` | `[Float]` | 否 | `Float` | 已實作 |
| `@log` | `Exact(1)` | `[Float]` | 否 | `Float` | 已實作 |
| `@exp` | `Exact(1)` | `[Float]` | 否 | `Float` | 已實作 |
| `@floor` | `Exact(1)` | `[Float]` | 否 | `Float` | 已實作 |
| `@ceil` | `Exact(1)` | `[Float]` | 否 | `Float` | 已實作 |
| `@round` | `Exact(1)` | `[Float]` | 否 | `Float` | 已實作 |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | 否 | `Int` 或 `Float` | 已實作 |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | 否 | `Int` 或 `Float` | 已實作 |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | 否 | `Int` 或 `Float` | 已實作 |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | 否 | `Int` 或 `Float` | 已實作 |
| `@catch` | `Exact(1)` | `[Any]` | 否 | `Result<T, E>` | 已實作 |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | 否 | `Result<T, E>` | 已實作 |
| `@block_on` | `Exact(1)` | `[Any]` | 否 | `T` | 已實作 |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | 否 | `T` | 已實作 |
| `@forget` | `Exact(1)` | `[Any]` | 否 | `()` | 已實作 |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | 否 | `Bool` | 已實作 |
| `@get_generation` | `Exact(1)` | `[Any]` | 否 | `Int` | 已實作 |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | 否 | `Int` | 已實作 |
| `@unwrap` | `Exact(1)` | `[Any]` | 否 | `T` | 已實作 |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | 否 | `List<T>` | 已實作 |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | 否 | `List<Byte>` | 已實作 |

## 延伸閱讀 {#see-also}

- **[屬性](/zh-tw/docs/language/attributes)** — `@derive`、`@verify`、`@repr`、`@cfg` 與宣告屬性規則。
- **[屬性登錄表](/zh-tw/docs/reference/attribute-registry)** — 所有已登錄宣告屬性的目標與語意。
- **[元程式設計](/zh-tw/docs/language/meta/overview)** — `meta fn`、`quote` 與分階段巨集。
- **[內建函式](/zh-tw/docs/reference/builtins)** — 執行期對應函式（`print`、`assert`、`panic`）。
- **[型別屬性](/zh-tw/docs/language/type-properties)** — `T.name`、`T.size`、`T.alignment`、`T.stride` 與 `T.id`。
