---
sidebar_position: 3
title: 最佳實務
description: 標準程式庫與生產環境 Verum 程式碼共同收斂出的慣用模式。
locale: "zh-tw"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/zh-tw/docs/guides/best-practices"
---

# 最佳實務 {#best-practices}

資深開發者共同收斂出的慣用法與組織原則。簡潔、有明確立場，並附上原因說明。

## 快速開始 {#quick-start}

使用精簡的精化型別（`PositiveLimit`）為邊界不變量建模，回傳具型別的領域錯誤和型別（`ParseFailure`），並在不觸發 panic 的情況下明確處理錯誤：

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## 問題與 Verum 慣用法對照 {#problem-to-idiom}

| 問題 | 慣用的 Verum 結構 | 延伸閱讀 |
|---|---|---|
| 在邊界處強制執行領域不變量 | 精化型別（`Int { self > 0 }`）+ 新類型（newtype） | [實戰範例 → 精化型別](/zh-tw/docs/cookbook/refinements) |
| 簡潔地傳播具型別錯誤 | `Result<T, E>` + `?` + `throws(...)` | [語言規格 → 錯誤處理](/zh-tw/docs/language/error-handling) |
| 注入可模擬的 DB / Logger / Clock | `context` + `using [...]` + `provide` | [語言規格 → 上下文系統](/zh-tw/docs/language/context-system) |
| 執行具備清理保證的並行任務 | `nursery { spawn ... }` + `join_all` | [標準程式庫 → `core.async`](/zh-tw/docs/stdlib/async) |
| 不需生命週期標註即可安全維護共享狀態 | `&T`（CBGR）、`&checked T`、`Mutex<T>`、`Shared<T>` | [實戰範例 → 參考](/zh-tw/docs/cookbook/references) |
| 系統化地測試定律與邊界案例 | 位於 `tests/` 下的 `@test`、`@test_case`、`@property` | [工具鏈 → 測試](/zh-tw/docs/tooling/testing) |
| 窮舉式證明關鍵不變量 | `requires` / `ensures` / `invariant` + `verum verify` | [驗證 → 契約](/zh-tw/docs/verification/contracts) |

## 先為領域建模，再為資料建模 {#model-your-domain-then-your-data}

Verum 提供精化型別、和型別、記錄與新類型（newtype）。在塑造新領域時，請依以下順序選用：

1. **精化型別**用來捕捉不變量：
   `type Port is Int { 1 <= self && self <= 65535 };`、
   `type NonEmpty<T> is List<T> { self.len() > 0 };`。
2. **和型別**用來捕捉必須窮舉處理的互斥選項：
   `type Outcome is Success(Data) | Failure(Reason);`。
3. **記錄**用來將具名欄位打包：
   `type User is { id: UserId, name: Text, email: Text };`。
4. **新類型**用來區分結構相同的原始型別：
   `type UserId is (Int) { self > 0 };`。

只要新類型能勝任，就不要直接使用普通的 `Int` 或 `Text`。

## 讓無效狀態無法被表示 {#make-invalid-states-unrepresentable}

編譯器只能防範你已寫入型別中的錯誤。將防禦性的執行期檢查，替換為型別層級的編碼：

```verum
// 較弱——每個呼叫端都必須記得檢查
fn process(user: User, is_authenticated: Bool) { ... }

// 較強——型別本身就代表檢查已完成
fn process(user: AuthenticatedUser) { ... }
```

## 保持精化條件精簡 {#keep-refinements-small}

簡短且可判定的述詞僅需花費 SMT 求解器幾毫秒；包含量詞、字串處理與跨參數參考的複雜述詞則可能耗費數秒。若精化條件變得龐大，請抽取出具名的純粹輔助述詞——這能重用證明片段並大幅加速求解器。

## 從 `@verify(static)` 起步，並在有價值處升級 {#start-with-verify-static-upgrade-where-it-pays}

`application` 與 `systems` 設定檔預設為 `@verify(runtime)`（而在你調用 `verum verify` 時，`[verify].default_strategy` 預設為 `"formal"`），因此若你希望在不啟用 SMT 的情況下進行快速的編譯期資料流／CBGR 檢查，請選擇性加入 `@verify(static)`。當契約真正對數值進行推論時，請使用 `@verify(formal)`；對於安全關鍵程式碼（密碼學、協定不變量與核心），則使用 `@verify(thorough)`。

## 優先採用結構化並行 {#prefer-structured-concurrency}

任何應在呼叫端回傳前完成的 `spawn`，都應置於 `nursery` 之內。射後不理的任務（指標發佈器、長期執行的迴圈）則應歸屬於 `Supervisor` 管理。單純的裸 `spawn` 僅適用於生命週期極短、「現在去執行就好，我們不在乎結果」的工作。

## 讓上下文成為型別簽章的一部分 {#make-contexts-part-of-the-type-signature}

如果你的函式使用 `Database`，請明確宣告：`using [Database]`。不要將其隱藏在「全域設定」背後。編譯器會跨 `spawn` 與 `.await` 自動傳播該宣告；測試時無需任何模擬（mocking）框架即可透過 `provide` 提供模擬實作。

將常見的上下文集合群組為 `using Name = [...]`：

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## 優先選擇 `&T`，其次 `&checked T`，最後才是 `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **預設使用 `&T`。** 逃逸分析會自動提升大多數的參考。
- **僅在連 `< 15 ns` 的 CBGR 檢查都至關重要時才明確要求 `&checked T`**，並由編譯器證明你可以安全略過檢查。
- **只有在需要 FFI 或底層原語時才使用 `&unsafe T`**；且必須搭配 `// SAFETY: ...` 註解說明。

## 回傳 `Result<T, E>`，並使用 `?` 傳播錯誤 {#return-result-propagate-with}

不要在可恢復的錯誤上觸發 panic。面對無效輸入就 panic 的程式庫，遠比回傳 `Result` 的程式庫更難組合。

## 在程式庫邊界使用具型別的錯誤和型別 {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

呼叫端可以精確地進行 `match`；下游的變更也不會破壞呼叫端的錯誤處理邏輯。

## 擁抱 `Maybe`，取代哨兵值 {#embrace-maybe-over-sentinel-values}

使用 `Maybe.None` 比使用 `-1`、`""` 或 `List.new()` 作為佔位值更為清晰。編譯器會強制要求處理缺值情況；而哨兵值則容易隨著時間腐化出錯。

## 保持函式簡短；毫不留情地萃取輔助函式 {#keep-functions-short-extract-ruthlessly}

Verum 詳盡的型別簽章會讓冗長的函式顯得笨重。這是一項刻意設計的特性——它促使你將邏輯拆分為小巧、可組合的單元。致力於撰寫契約清晰直觀的函式，讓型別系統本身成為文件。

## 優先使用迭代器而非索引迴圈 {#prefer-iterators-to-index-based-loops}

```verum
// 不建議
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// 建議
for x in xs.iter() {
    process(x);
}
```

迭代器易於組合、具備邊界安全性，且無須重構即可直接切換為平行或惰性求值變體。

## 將 `@test` 測試套件組織於 `tests/` 底下 {#write-test-near-the-code-under-test}

`verum test` 會遞迴探索 `tests/` 底下 `.vr` 檔案中的頂層 `@test`、`@test_case` 與 `@property` 函式（`src/` 內部的行內 `@cfg(test)` 模組不會被 `verum test` 探索）。請在 `tests/` 中鏡像對應你的 `src/` 模組結構 —— 例如將 `src/date.vr` 與 `tests/date_test.vr` 配對 —— 讓單元測試易於定位，同時不將僅供測試使用的輔助函式混入生產環境原始碼中。

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## 為代數性質撰寫屬性測試 {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

Verum 的測試執行器內建了屬性測試功能。請將它用於資料結構不變量、剖析器往返轉換（round-trip），以及任何規格可表達為數學恆等式的情境。

## 保持 `@bench` 基準測試框架聚焦 {#keep-bench-harnesses-focused}

`verum bench` 會探索 `benches/`、`tests/` 與 `src/` 底下的零參數 `@bench` 函式（將它們放在 `benches/` 中可將基準測試設定與程式庫程式碼分離）：

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

使用 `verum bench` 執行。保持基準測試的實質意義：除非你確實要量測建構子的成本，否則不要拿建構子負擔沉重的程式碼來做比較。

## 文件是一等交付成果 {#documentation-is-a-first-class-deliverable}

為每個 `public` 項目加上 `///` 文件註解。當簽章本身不足以自明時，請附上簡短範例。文件產生器（`verum doc`）會將這些內容萃取成可瀏覽的文件網站。

## 組織一個 cog {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # 公開 API 再匯出
│   ├── types.vr           # 核心型別
│   ├── parser.vr          # 每個檔案專注於單一概念
│   ├── serde.vr
│   └── internal/          # 非公開輔助模組
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## 命名慣例——依優先順序 {#naming-surface-in-order}

1. **名詞** —— `User`、`Request`、`Connection`。
2. **形容詞** —— `Sorted<T>`、`Validated`、`NonEmpty<T>`。
3. **動詞** —— `process`、`validate`、`connect`。
4. **副詞**（罕見）—— `eagerly_collect`、`lazily_map`。僅在同時存在低成本與高成本兩種變體且皆值得保留時使用。

## 勿過度參數化 {#don-t-over-parameterise}

一個接受 `Collection<Display + Hash + Ord>` 的函式很可能承擔了過多責任。在多型確實帶來價值之前，請偏向使用具體型別。當你擁有兩個以上的具體呼叫端時，再行引入泛型。

## 先效能剖析，再最佳化 {#optimise-after-profiling}

`verum profile` 與 `verum bench` 是你的真實依據。在量測之前切勿手動最佳化——CBGR（基於權能與世代的參考）的逃逸分析表現出奇地優秀，而 LLVM 更是如此。兩者結合往往能擊敗手寫的「高效能」程式碼。

## 延伸閱讀 {#see-also}

- **[風格指南](/zh-tw/docs/guides/style-guide)** —— 更底層的格式與命名規範。
- **[精化模式](/zh-tw/docs/cookbook/refinements)**。
- **[Nursery](/zh-tw/docs/cookbook/nursery)**。
