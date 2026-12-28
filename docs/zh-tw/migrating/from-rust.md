---
sidebar_position: 1
title: "從 Rust 遷移"
description: "為轉向 Verum 的 Rust 開發者提供逐概念對照指南。"
locale: "zh-tw"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/zh-tw/docs/migrating/from-rust"
---

# 從 Rust 遷移 {#migrating-from-rust}

Rust 開發者對 Verum 會感到相當熟悉。下方的整體對照表能讓您迅速上手撰寫程式碼；細微差異則會標註於**差異**說明中。

:::tip{title="Rust 開發者最常碰到的前 5 個編譯器錯誤"}
1. **字串字面值轉為 `&Text`（`E400`）：** `"hello"` 屬於擁有所有權的 `Text` 型別；當函式預期 `&Text` 時，請傳入 `&"hello"`。
2. **帶有 `!` 的 Rust 巨集：** Verum 沒有 `!` 巨集語法 —— 請改寫為 `print(...)`、`assert(...)`、`assert_eq(a, b)`、`panic(...)`、`f"x={x}"` 與 `@derive(...)`。
3. **保留／不可繫結的短詞（`E071`）：** `view`、`checked`、`match`、`is`、`ref`、`move` 無法作為變數名稱使用。
4. **路徑使用 `.` 而非 `::`：** 請寫作 `Maybe.Some(x)`、`Result.Ok(v)`、`mount core.base.env;`（Verum 原始碼中絕不使用 `::`）。
5. **契約在 `verum check` 下未失敗：** `verum check` 僅執行型別檢查；請執行 `verum verify` 以調用 SMT 求解器驗證 `requires`/`ensures`/精化條件。
:::

## 快速入門 {#quick-start}

執行這個精簡範例，體驗 Verum 對應於 Rust `struct`、`impl`、`Vec`、`String` 與 `Option` 的直接等價寫法：

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## 快速參考 {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>`（相同） |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>`（原子參考計數；沒有獨立的非原子 `Rc`） |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` —— 函式 + 格式化字面值 |
| `format!("x = {}", x)` | `f"x = {x}"` —— 字面值，無需巨集 |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` —— 運算子，無需巨集 |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;`（相同） |
| `?` operator | `?` 運算子（相同） |
| `async fn f() -> T` | `async fn f() -> T`（相同） |
| `.await` | `.await`（相同） |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;`（子模組；帶點號的 `module a.b;` 宣告目前檔案的模組路徑） |
| `pub`, `pub(crate)`, `pub(super)` | `public`（`pub` 亦為可接受的同義詞）、`public(cog)`、`public(super)` |
| （無對應） | `public(in path)` —— 限制於具名子樹中 |
| （無對應） | `protected` —— 由存取檢查器限制僅於定義模組內存取 |
| `unsafe { ... }` | `unsafe { ... }`（相同） |
| `&T` | `&T`（但受 CBGR 檢查） |
| `&'a T` | `&T` —— CBGR 會檢查解參考；`'a` 會被解析但直接捨棄 |
| （無對應） | `&checked T` —— 經證明安全的零成本參考 |
| （無對應） | `&unsafe T` —— 未經檢查的零成本參考 |
| `*const T`, `*mut T` | `*const T`, `*mut T`（相同） |

可見度拼寫並不代表與 Rust 具備完全相同的存取規則。
`public(super)`（`pub(super)`）僅授予直接父模組存取權。`internal` 不同於 `public(cog)`，仍然僅限於定義模組內使用；`protected` 也不會透過存取檢查授予實作型別或子模組存取權。原始碼匯入與專案載入路徑在保留受限宣告的方式上亦有所不同。在依賴這些修飾詞作為匯入邊界之前，請先參閱[模組 → 可見度](/zh-tw/docs/language/modules#visibility)。

---

## 所有權與借用 {#ownership-borrowing}

核心模型相同，差異如下：

**函式簽章中無生命週期標註。** CBGR（基於權能與世代的參考）的執行期世代檢查吸收了 Rust 生命週期分析原本在靜態時期追蹤的工作。語法上仍可接受 —— `fn f<'a>(x: &'a T)` 能夠通過解析 —— 但生命週期標註會被捨棄且不具任何約束力，因此它並不是處理 CBGR 無法表達之情境的逃生出口。當您希望編譯器拒絕需要執行期檢查的程式碼時，請使用 `&checked T`。

**三層參考模型。** `&T` 受 CBGR 檢查（設計預算為 < 15 ns，每次解參考通常僅為個位數奈秒的前半段 —— 僅為單次快取列本地的世代與 epoch 比對）。逃逸分析會在編譯期將多數 `&T` 升級為 `&checked T`（零成本）。當您希望編譯器拒絕任何會被迫進行執行期檢查的程式碼時，請**明確**使用 `&checked T`。`&unsafe T` 則用於 FFI 與原語實作。

**不再「與借用檢查器搏鬥」。** Rust 開發者過去為了滿足生命週期而必須重構的程式碼，Verum 大多能直接接受 —— 代價僅是極小的執行期成本，且逃逸分析往往能將其消除。

---

## 列舉 → 和型別 {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

建構語法為 `Shape.Circle { radius: 1.0 }`（使用點號 `.`）—— 變體建構函式位於型別的命名空間之下。

---

## Trait → 協定 {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`。關聯型別同樣是 `type Item;`（相同）。預設方法可直接提供於協定主體內。

**協定擴充**：

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**一致性（Coherence）**：遵循與 Rust 相同的「孤兒規則（orphan rule）」—— 協定或型別兩者中至少有一方應屬於提供該實作的 cog。在預設的 `strict` 一致性模式下，未帶有 `@specialize` 的重疊實作會成為硬錯誤（`error<E405>`），而未重疊的孤兒實作目前則會發出 `[coherence]` 警告而非使編譯失敗。請將此警告視為您應該修正的錯誤（在橋接外部型別與協定時，請使用 newtype 包裝器）。

---

## 錯誤處理 {#error-handling}

- `Result<T, E>` —— 相同的 API（`map`、`map_err`、`and_then`、`or_else`、`unwrap`、`unwrap_or_else`、`?`）。
- `Option<T>` → `Maybe<T>` —— 相同的 API。
- `thiserror` 風格的錯誤和型別：在您的和型別上明確實作 `Display`（以及 `Debug`）（在一般編譯路徑上，內建衍生會展開 `Clone`、`Hash`、`PartialEq`、`Eq`，以及記錄型別上的 `Ord`／`Default`；`@derive(Debug, Display, Error)` 目前會發出 `W0507`）。
- `anyhow::Error`：使用 `core.base.result.Error`（亦匯出為 `core.base.Error` —— 一個攜帶 `message: Text` 的輕量萬用錯誤型別），並在關鍵之處搭配您自訂的具型別錯誤。

**`throws(E)`**：適用於可拋出特定錯誤型別的函式 —— 類似 Swift 6。在函式內部使用 `throw E`，並以 `?` 進行傳播。

**`try { } recover { } finally { }`**：結構化錯誤處理。類似語句層級的 `match` 區塊，並保證執行清理邏輯。

---

## 疊代器 {#iterators}

相同的心智模型。每個集合都具備 `.iter()`、`.iter_mut()`、`.into_iter()`。所有的組合器（`map`、`filter`、`fold` 等）一應俱全。請參閱 [標準程式庫 → base → Iterator](/zh-tw/docs/stdlib/base#iterator-and-adapters)。

---

## 巨集 {#macros}

沒有 `!`。所有編譯期建構皆使用 `@`：

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // 函式呼叫 + 格式化字面值
let s = f"hi {x}";             // 透過格式化字面值產生 Text
let xs = [1, 2, 3];            // 清單字面值，完全不需要巨集
@derive(Clone)
type Foo is { ... };            // 屬性
```

**撰寫您自己的程序式巨集**：`meta fn` + `quote { ... }`。請參閱[超程式設計](/zh-tw/docs/language/meta/overview)。

---

## 非同步 {#async}

- `async fn`、`.await`、`Future<Output = T>` —— 相同。
- `tokio::spawn` → `spawn`。
- `tokio::task::JoinHandle` → `JoinHandle<T>`。
- `futures::select!` → `select { ... }` —— 非巨集，而是關鍵字運算式。
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)`（或以 `channel<T>()` 建立無界通道）。
- `tokio::time::sleep` → `sleep(duration).await`。
- `async_scoped` / `tokio_scoped` → 內建 `nursery { ... }` —— 完整的結構化並行。
- 無需透過 `Pin<Box<Future>>` 裝箱來實現 async-trait —— 協定原生支援非同步方法。

---

## No-std 與嵌入式開發 {#no-std-embedded}

`Verum.toml`（亦接受 `verum.toml`）：

```toml
[language]
profile = "systems"          # 允許使用 unsafe 與原始指標

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # 或於程式碼中使用 @cfg(runtime = "embedded")
```

您無需使用 `#![no_std]`，而是宣告 `systems` 設定檔（profile）並以 `@cfg(runtime = "embedded")` 保護需要配置器的程式碼。Verum 的標準程式庫統一收整於 `core` 之下；當啟用嵌入式執行期組態時，依賴作業系統的執行期層會被省略，嵌入式程式碼將以堆疊或自訂配置器儲存空間為目標。

---

## Unsafe {#unsafe}

`unsafe { ... }` 區塊、`unsafe fn`、`extern "C"` 區塊 —— 形式相同。額外提供：`&unsafe T` 作為明確的參考層級（持有它不需要包在 `unsafe` 區塊內；對其解參考時才需要 `unsafe`）。

---

## 驗證 —— 全新特性 {#verification-the-new-part}

這正是 Verum 存在的意義，Rust 中並無對應的功能。

**精化型別**：

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

型別系統會拒絕無法證明 `b != 0` 的呼叫端。形式化驗證引擎會在可行時進行證明；資料流分析則會跨越控制流限縮型別範圍；任何編譯器無法證明之處，您都會收到帶有反例的詳細診斷訊息。

**契約（Contracts）**：

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // 靜態驗證
{ ... }
```

可分階段漸進升級：
1. 從 `@verify(runtime)` 起步 —— 將精化條件作為執行期斷言。
2. 在不變量關鍵之處加入精化型別。
3. 升級至 `@verify(formal)` —— 由形式化驗證引擎證明驗證義務。
4. 進一步提升至 `@verify(thorough)` 以啟用強制性的不變量／框架／終止性檢查，使用 `@verify(reliable)` 進行獨立雙引擎交叉驗證，或採用 `@verify(certified)` 產生經可信核心檢查且可匯出的證明憑證。

請參閱[漸進式驗證](/zh-tw/docs/verification/gradual-verification)。

---

## 工具鏈 {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test`（相容於 libtest 的旗標集；詳見下文） |
| `cargo bench` | `verum bench`（時間預算取樣、基準線比較） |
| `proptest!` 巨集 | `@property fn(args)` 屬性 —— 內建，無需外部套件 |
| `cargo-llvm-cov` | `verum test --coverage`（插入函式計數器檢測；磁碟／`llvm-cov` 匯出尚未實作） |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml`（亦接受 `verum.toml`） |
| `Cargo.lock` | `Verum.lock`（亦接受 `verum.lock`） |
| `rustup` | 不需要 —— `verum` 為單一獨立的執行檔 |

---

## 測試 {#testing}

Verum 的測試介面直接內建於 `verum` 二進位檔中 —— 無需另外安裝 `proptest`、`criterion` 或 `insta` 等套件（`verum test --coverage` 亦提供基礎的函式計數器檢測，但磁碟／`llvm-cov` 匯出尚未實作）。整體心智對應大致維持 libtest 的風格，並原生內建特性測試：

```rust
// Rust —— 需依賴外部套件
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum —— 原生內建
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

顯著差異：

- **無 `#[cfg(test)]`** —— 測試統一置於 `tests/` 目錄下，絕不內嵌於原始檔中。以單檔結構取代了 `mod tests` 的樣板程式碼。
- **無 `proptest!` 區塊** —— `@property` 只是套用於一般函式上的一般屬性。精化型別會直接引導產生器，省去了大部分 `Strategy` 樣板程式碼。
- **內建迴歸資料庫** —— 失敗的隨機種子會持久化儲存至 `target/test/pbt-regressions.json` 並於下次執行時優先重播；將該檔案納入版控即可獲得永久的 CI 涵蓋率。無需像 `proptest-regressions/` 般的獨立目錄。
- **內建基準線（Baselines）** —— `verum bench --save-baseline main`、`--baseline main`、`--noise-threshold 5.0` 皆隨二進位檔內建提供。輸出格式支援 `table`、`json`、`csv` 與 `markdown`。
- **輸出格式**：`--format pretty | terse | json | junit | tap | sarif`。無需 `cargo2junit` 或 `tap-junit` 等轉接器。

完整參考請參閱 **[工具鏈 → 測試](/zh-tw/docs/tooling/testing)**；**[教學 → 測試實戰演練](/zh-tw/docs/tutorials/testing-walkthrough)** 則呈現了 Rust 開發者所熟悉的測試驅動開發循環。

---

## 常見的初期痛點 {#common-first-pain-points}

1. **「為什麼沒有生命週期標註？」** —— CBGR 會在執行期處理大多數情況。當您希望編譯器保證零執行期開銷時，請使用 `&checked T`。
2. **「為什麼建構函式要使用點號？」** —— 變體與關聯函式都位於型別的命名空間下（`Shape.Circle { ... }`、`List.new()`）。這在記錄型別、和型別與協定之間保持完全一致。
3. **「`cargo add` 在哪裡？」** —— `verum deps add <dep>`。相依性管理動詞位於 `deps` 之下（`add` / `remove` / `update` / `list`），套件庫動詞則位於 `package` 之下（`publish` / `search` / `install`）。
4. **「要如何表達 `Box<dyn Trait>`？」** —— `Heap<dyn Protocol>`。
5. **「`mem::replace` / `mem::take` 在哪裡？」** —— `core.base.memory.replace`（亦為 `core.intrinsics.memory.replace`）會就地替換數值並傳回先前的數值；`core.base.memory.take` 會以 `T.default()` 替換實作 `Default` 的數值並傳回先前的數值。`Maybe<T>` 也提供 `take(&mut self) -> Maybe<T>`。（請注意 `List.take(n)` 與此無關 —— 它會傳回前 `n` 個元素。）
6. **「為什麼是 `f"{x}"` 而不是 `format!("{x}")`？」** —— 格式化字串是語言層級的字面值，而非巨集。編譯器會直接驗證它們。

---

## 延伸閱讀 {#see-also}

- **[語言導覽](/zh-tw/docs/getting-started/tour)** —— 10 分鐘快速入門。
- **[工程原則](/zh-tw/docs/foundations/principles)** —— 為何 Verum 做出不同的設計抉擇。
- **[驗證光譜](/zh-tw/docs/verification/gradual-verification)** —— Rust 所不具備的特性。
