---
sidebar_position: 2
title: 風格指南
description: 命名、格式化、匯入、慣用法——標準程式庫所遵循的慣例。
locale: "zh-tw"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/zh-tw/docs/guides/style-guide"
---

# 風格指南 {#style-guide}

`core/` 與編譯器本身所採用的慣例。由 `verum fmt` 自動套用，並由 `verum lint`（支援局部覆寫）強制執行。

## 快速開始 {#quick-start}

以下參考範例遵循本指南中的所有命名與格式化規則（`SCREAMING_SNAKE_CASE` 常數、`UpperCamelCase` 型別與變體、`snake_case` 函式，以及完整限定的變體比對）：

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## 風格速查表 {#style-cheat-sheet}

| 項目 | 慣例 | 範例 |
|---|---|---|
| 型別、記錄、和型別變體、協定 | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| 函式、方法、區域變數、欄位、模組 | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| 常數與靜態變數 | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| 可見性 | `public`、`public(cog)`、`public(super)`、預設為私有 | `public fn open(...)` |
| 格式化（`verum.toml` `[fmt]`） | 4 個空格、`max_width = 100`、尾隨逗號、排序後的掛載 | `verum fmt --check` |
| 測試 | `tests/*.vr` 下的頂層 `@test` / `@property` | `verum test` |

## 命名 {#naming}

### 型別 {#types}

使用 `UpperCamelCase`。型別建構子（變體）亦採用相同的大小寫規則。

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### 協定 {#protocols}

使用 `UpperCamelCase`，通常為動詞或形容詞。

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### 函式、方法、變數 {#functions-methods-variables}

使用 `snake_case`。

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### 常數與靜態變數 {#constants-statics}

使用 `UPPER_SNAKE_CASE`。

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### 模組 {#modules}

使用 `lower_snake_case`；代表抽象概念時使用單數，當模組匯集多個實例或項目時使用複數。

```
core.net.tcp           // 單一概念
core.collections       // 型別集合
core.math.linalg       // 子領域
```

### 泛型參數 {#generic-parameters}

單一字母、大寫，並盡可能具語意。單一型別參數使用 `T`，鍵／值使用 `K`/`V`，錯誤使用 `E`，函式使用 `F`，狀態使用 `S`，迭代器使用 `I`。

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### 生命週期 {#lifetimes}

Verum 在函式簽章中不需要生命週期標註——CBGR（基於權能與世代的參考）與逃逸分析會負責管理參考安全性。為了可讀性或從其他語言遷移的便利性，剖析器會接受生命週期語彙單元（`'a`、`'b`），但它們會被直接丟棄且不會強制任何借用約束。撰寫道地的 Verum 程式碼時請省略它們。

## 格式化 {#formatting}

`verum fmt` 是格式規範的最終裁決者。其強制執行的關鍵規則包含：

- **4 個空白字元縮排。** 不可使用 Tab。
- **每行寬度上限 100 字元。** URL 與長字面值可例外。
- **尾隨逗號**：多行串列／元組／記錄皆須加上尾隨逗號。
- **每行一個陳述式。** 例外：80 字元以內的單行控制流程（`if x { foo() } else { bar() }`）。
- **型別標註緊跟隨繫結名稱**：寫成 `let x: Int = 42;`，而非 `let x = 42 : Int;`。

### 大括號 {#braces}

左大括號與宣告放在同一行：

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

絕不換行放置：

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### 欄位初始化器 {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

用於記錄更新的 `..other` 必須放在最後，且不加尾隨逗號：

```verum
let v2 = User { name: "Bob", ..user };
```

## 匯入 {#imports}

### 排序 {#ordering}

1. 標準程式庫（`mount core.*`）。
2. 外部 cog。
3. 目前 cog（`mount self.*`、`mount super.*`、`mount cog.*`，或子模組相對路徑 `mount .submod.*`）。

各群組之間空一行。同一群組內依字母順序排列。

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// 示意性的外部 cog
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### 萬用字元匯入 {#glob-imports}

僅允許用於 prelude 風格的模組（`mount core.*`）。其他情境應避免使用；請明確列出你要匯入的項目。

## 可見度 {#visibility}

- 預設為私有。使用 `public`（`pub` 亦為可接受的同義關鍵字）匯出公開 API。
- 使用 `public(cog)`（或 `pub(cog)`）表示僅限目前 cog 範圍存取。`internal` 是一個獨立的修飾詞，在存取檢查器中仍僅限於定義該項目的模組內部使用。
- 在依賴受限存取前，請先查閱[匯入可見度限制](/zh-tw/docs/language/modules#visibility)：原始碼匯入可能會拒絕這類項目，且部分專案載入路徑並不會保留其存取限制。
- 有文件記錄的公開項目應加上 `///` 文件註解。

## 文件 {#documentation}

- `///` 文件註解會附著於其後的項目。
- `//!` 內部文件註解會附著於包圍它的模組。
- 優先撰寫附帶豐富範例的文件註解；標準程式庫亦大量採用此風格。

```verum
/// 將數值加倍，並在 `Int.MAX` 處飽和截斷。
///
/// # Examples
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## 錯誤處理 {#errors}

- 對於非平凡的函式，優先採用具型別的錯誤和型別，而非純文字錯誤：

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- 僅將 `core.base.Error`（基於文字的萬用錯誤型別）保留給快速指令碼與最內層的包裝層使用。
- 為您的錯誤型別顯式實作 `Display`（並在有幫助時實作 `Debug`），使錯誤鏈能清晰呈現，並使用 `@derive(Clone, Eq)` 處理結構相等與複製（避免在一般原始碼路徑上使用 `@derive(Debug, Display, Error)`，該用法會發出 `W0507`）。

## 精化型別慣例 {#refinement-conventions}

- 保持精化條件簡短且可判定。較長的條件應抽取出至具名述詞的純粹輔助函式中。

  ```verum
  // 良好
  type Positive is Int { self > 0 };

  // 重構後
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- 切勿為了裝飾而加上精化條件。若對呼叫端與被呼叫端皆無助益，請移除該精化。

## 參考 {#references}

- 預設使用 `&T`。讓逃逸分析自動進行階層提升。
- 當你需要編譯期保證該檢查已被消除時（關鍵熱路徑），請使用 `&checked T`。
- 僅在搭配 `// SAFETY: ...` 註解說明安全義務時，才使用 `&unsafe T`。

## 上下文子句 {#context-clauses}

- 依邏輯順序排列注入的依賴項：資料資源優先、日誌或通知上下文其次、量測與指標最後。（上下文透過 `using [...]` 宣告執行期依賴注入；由編譯器推斷的計算屬性如 `Pure`、`IO`、`Async` 或 `Mutates` 則分開追蹤，絕不出現在 `using` 中。）

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- 精確宣告你實際使用的項目——切勿「以防萬一」而多加任何上下文。靜態分析器會標記未使用的上下文。

## 非同步 {#async}

- 依任務而非狀態來命名非同步 future：使用 `fetch_user`，而非 `user_future`。
- 優先使用簡短的 `.await` 鏈，而非針對 `Poll` 進行深層巢狀 `match`。
- 對於必須在呼叫端回傳前完成的並行工作，優先使用 `nursery { }`，而非獨立的 `spawn`。

## 測試 {#tests}

- 將測試保存在 `tests/` 目錄下，與 `src/` 分離——`verum test` 會遞迴探索 `tests/` 下的 `.vr` 檔案。
- 使用 `@test` 撰寫單元與整合測試案例、使用 `@test_case(...)` 撰寫參數化測試案例，並使用 `@property` 撰寫基於屬性的測試。
- 測試函式應命名為 `fn test_<what>_<circumstance>()` 或 `fn <what>_should_<outcome>()`。

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## 提交訊息（cog 整體慣例） {#commit-messages-cog-wide-convention}

```
feat(area): ...       - 新功能
fix(area): ...        - 臭蟲修復
perf(area): ...       - 效能提升
refactor(area): ...   - 不改變功能之重構
docs(area): ...       - 僅限文件變更
test(area): ...       - 僅限測試變更
build(area): ...      - 建置系統變更
```

## 格式化器設定 {#formatter-configuration}

在 `verum.toml`（或 `.verum.toml`）中設定 `verum fmt`：

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

在 CI 中使用 `verum fmt --check`，並在編輯器的儲存時格式化（format-on-save）整合中使用 `verum fmt --stdin`。`verum fmt` 不辨識如 `fmt: off` 等行內註解標記；請於單次執行時透過 `--on-parse-error fallback|skip|error` 覆寫語法剖析錯誤處理原則。

## 延伸閱讀 {#see-also}

- **[最佳實務](/zh-tw/docs/guides/best-practices)** —— 更宏觀的設計模式。
- **[常見問題](/zh-tw/docs/guides/faq)** —— 常見問題的快速解答。
