---
sidebar_position: 5
title: "多階段引述"
description: "Verum 中的 N 層階段化元程式設計——meta(N)、quote(M)、跨階段 lift、$(stage N){ ... } 與 $$ 跳脫。"
locale: "zh-tw"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/zh-tw/docs/language/meta/staging"
---

# 多階段引述 {#multi-stage-quoting}

在單階段元程式設計中，`meta fn` 於**階段 1** 執行，並為**階段 0**（執行期）產生程式碼。Verum 將此一般化為 **N 階段引述**：階段 2 函式產生階段 1 元函式，階段 3 函式產生階段 2 函式，依此類推。

## 快速入門 {#quick-start}

將編譯期分階段求值（求值為 `const` 常數的 `@const fn`）與 `fn main()` 中的階段 0 執行期執行清楚分離：

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## 階段與階段算術 {#stages-and-stage-arithmetic}

| 階段 | 語法 | 產生目標 |
|:----:|------|----------|
| 0 | `fn`（執行期） | 於執行期執行 |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` 或 `quote(0) { ... }` → 階段 0 程式碼 |
| 2 | `meta(2) fn` | `quote { ... }` 或 `quote(1) { ... }` → 階段 1 的 `meta fn` 程式碼 |
| 3 | `meta(3) fn` | `quote { ... }` 或 `quote(2) { ... }` → 階段 2 的 `meta(2) fn` 程式碼 |

基本的階段一致性不變式（`grammar/verum.ebnf` 的 `meta_modifier` 與 `quote_expr`，由錯誤碼 **`M405`** 強制執行）：

> 在階段 `N` 的函式內，無參數的 `quote { ... }` 以階段 `N - 1` 為目標。
> 明確指定的 `quote(M) { ... }` **必須滿足 `M < N`**。

在 `meta(2) fn` 內部直接撰寫 `quote(2) { ... }` 屬於階段錯誤（`M405: Quote stage 2 >= current stage 2`）；階段 2 函式應使用 `quote(1) { ... }`（或無參數的 `quote { ... }`）引述**階段 1** 程式碼，而在該產生的階段 1 `meta fn` 內部，再使用 `quote(0) { ... }`（或無參數的 `quote { ... }`）引述**階段 0** 程式碼。

## 何時值得使用多階段 {#when-multi-stage-is-worth-it}

大多數編譯期程式碼只需要階段 1。當你面臨真正的雙層產生問題時，才適合採用 `meta(2)`：

- **產生巨集的程式庫**——程式庫依據使用者提供的綱要或協定，產生特化的階段 1 衍生或編解碼器。
- **階段化特化**——階段 2 輸出針對固定維度或記憶體配置特化的階段 1 產生器，隨後階段 1 再將其展開為執行期核心。
- **策略產生器**——階段 2 產生可重複使用的階段 1 證明策略。

## 宣告階段 2 函式 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // 階段 2 使用 quote(1)（或無參數的 quote）產生階段 1 程式碼：
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // 階段 1 使用 quote(0)（或無參數的 quote）產生階段 0 執行期程式碼：
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

由外而內閱讀：

1. `meta(2) fn generator_for<T>` 在階段 2 執行。
2. `quote(1) { ... }` 將階段從 2 降至 1，產生階段 1 `meta fn inner()` 的語彙標記。
3. 在 `inner()` 內部，`quote(0) { ... }` 將階段從 1 降至 0，產生一個執行期函式。

## 跨階段參考 {#cross-stage-references}

在階段 `N` 建立的繫結**不會隱含地對**以階段 `N - 1` 或更低階段為目標的引述區塊可見；你必須明確跨越階段邊界。共有三種機制處理此需求：

### `lift(expr)`——將值提升為語彙標記 {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` 在目前階段對 `expr` 求值，並將其值作為語彙標記字面值嵌入引述輸出中（為 `$(stage current){ expr }` 的語法糖）：

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // 階段 1 繫結
    quote(0) {
        let y: Int = lift(x);    // 在階段 0 程式碼中烘焙為字面值 42
    }
}
```

### `$(stage N){ expr }`——顯式階段跳脫 {#stage-n-expr-explicit-stage-escape}

在階段 `N` 對 `expr` 求值，並將結果接合至外層引述中：

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### 多階段接合深度（`$`、`$$`、`$$$`） {#multi-stage-splice-depth}

前導 `$` 字元的數量決定接合要往外讀取多少層引述：

- `$var`——從外層引述的產生端接合（在階段 `N` 產生器中為階段 `N - 1`，或在階段 0 引述中為階段 1）。
- `$$var`——從再往外一層的引述接合（從階段 2 接合至巢狀在階段 1 引述內的階段 0 引述）。
- `$$$var`——從再往外兩層接合（從階段 3 接合至階段 0）。

相同規則適用於運算式接合（`${expr}`、`$${expr}`）與重複展開（`$[for ...]`、`$$[for ...]`）。

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // 從階段 2 原樣接合至階段 0
            }
        }
    }
}
```

若在內層 `quote(0)` 中寫成 `$body`，編譯器會尋找名為 `body` 的階段 1 繫結，而不是階段 2 的參數。

## 階段不匹配錯誤 {#stage-mismatch-errors}

編譯器會追蹤每個函式、引述與繫結的階段，並在違規時發出結構化的 `M` 系列錯誤與 `W10xx` 靜態檢查警告：

| 錯誤碼 | 原因 | 修正方式 |
|--------|------|----------|
| `M006` | `meta(N)` 或 `quote(M)` 中的階段層級無效 | 使用有效的非負整數階段層級 |
| `M007` | 違反階段一致性 | 保持跨階段呼叫由較高階段有序指向較低階段 |
| `M405` | `QuoteStageError`：`quote(target)` 的 `target >= current` | 確保 `target < current`（例如在 `meta(2) fn` 內使用 `quote(1)`） |
| `M406` | `LiftTypeMismatch`：值無法提升為語彙標記 | 在呼叫 `lift(...)` 前先擷取可提升的表示形式（基本型別、`Text`、`TokenStream`、`List`） |
| `W1000` / `W1001` / `W1002` | 階段靜態檢查：引述階段不匹配、未使用的階段，或階段降級 | 使階段標註與實際引述巢狀層級一致 |

## `lift` 的限制 {#lift-limits}

具備標準編譯期語彙標記表示形式的值才能被提升（例如 `Int`、`Float`、`Bool`、`Char`、`Text`、`TokenStream`、`Token`，以及由可提升值組成的 `List`）。沒有原始碼表示形式的值無法提升，並會以 **`M406`** 失敗：

- 函式指標或閉包。
- 參考（`&T`、`&checked T`、`&unsafe T`）。
- 不透明的執行期控制碼（socket、檔案描述子、互斥鎖）。

請在呼叫 `lift(...)` 前先擷取可序列化的中繼資料（名稱、計數、基本常數）。

## 階段化與衛生性 {#staging-and-hygiene}

每個階段都維護自己的衛生性範疇集合。當需要產生跨越巢狀階段仍保持區隔的識別字時，請使用 `Hygiene.stage_unique_ident(base)`（或 `StageInfo.stage_unique_ident(base)`）：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // 階段 2 產生的獨立繫結
                let $inner_name = 2;   // 階段 1 產生的獨立繫結
                $$outer_name + $inner_name
            }
        }
    }
}
```

## 多階段程式碼除錯 {#debugging-multi-stage-code}

1. **`StageInfo` 上下文（`core.meta.contexts.StageInfo`）**——直接在 `meta fn` 內部查詢階段狀態，並透過 `CompileDiag.emit_note(...)` 記錄：
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - 各階段限制：`stage_iteration_limit()`、`stage_recursion_limit()`、`stage_memory_limit()`、`stage_timeout_ms()`。

2. **階段不匹配診斷**——在診斷訊息中連同違規跨距一起回報目前階段、目標階段與修正提示。

## 實務範例——階段化核心特化 {#practical-example-staged-kernel-specialisation}

階段 2 產生器接收編譯期張量維度，並輸出針對該形狀特化的階段 1 元函式；後者接著輸出將計算好的圖磚大小烘焙其中的階段 0 執行期函式：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## 延伸閱讀 {#see-also}

- **[編譯模型](./compilation-model)**——多階段管線與沙盒保證。
- **[引述與衛生性](./quote-and-hygiene)**——單階段引述與範疇集合衛生性。
- **[語彙標記串流 API](./token-api)**——`TokenStream`、`Token`、`MetaSpan` 與 `StageInfo`。
- **[診斷](./error-codes)**——`M006`、`M007`、`M405`、`M406` 與 `W1000`–`W1002`。
