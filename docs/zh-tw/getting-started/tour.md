---
sidebar_position: 5
title: 語言導覽
description: 十分鐘快速瀏覽 Verum — 型別、協定、精化型別、參考、上下文、並行、驗證與後設程式設計。
locale: "zh-tw"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/zh-tw/docs/getting-started/tour"
---

# 語言導覽 {#language-tour}

十分鐘、十一項核心特性、毫無贅言。這是一趟快速的語法巡禮——每個程式碼片段都是真實的 Verum 程式碼，
而非虛擬碼，不過後方數個章節為了聚焦於單一特性而有所精簡。

## 30 秒立即試用 {#try-it-in-30-seconds}

將這段獨立的程式複製到 `tour.vr` 並執行 `verum run --interp tour.vr`：

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

請將下方十一個章節視為地圖；欲查看每項特性的完整可執行版本，請參閱頁面末尾連結的章節。

## 1. 型別與函式 {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` 宣告一個記錄型別。
- 函式主體即為運算式；最後一個運算式的值即為回傳值。
- 回傳運算式結尾不加分號。

## 2. 和型別 {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` 宣告一個和型別。
- `Heap<T>` 是具備擁有權的堆積配置。`Tree<T>` 具有自我參考特性，因此必須間接配置。
- 使用萬用字元欄位繫結 `..` 對和型別進行 `match` 模式比對。

## 3. 泛型與協定 {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` 定義一個介面。
- `implement<T: Bound> P for X { ... }` 提供實作。
- `&Self` 是接收者型別；沒有多餘的 `self:` 語法噪音。

## 4. 精化型別 {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT 會在結果上消解此精化條件
}
```

精化述詞是型別本身的一部分。當數值從無約束型別流向受精化型別的邊界時會進行檢查，
並在證明成功後於執行時期完全消除。SMT 權能路由器（`verum_smt::SmtBackendSwitcher`）
會依據述詞所使用的理論組合，選擇單一配接器或投資組合式求解後端。

## 5. 三層參考模型 {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* 目標 < 15 ns 的 CBGR 檢查 */ }
fn proven (x: &checked T) { /* 0 ns — 編譯器已驗證 */ }
fn escape (x: &unsafe T)  { /* 0 ns — 須提供手動安全性證明 */ }
```

從 `&T` 開始撰寫，並進行效能剖析。當逃逸分析證明某個參考不可能成為懸置參考時，
將其晉升為 `&checked T`。僅當存在編譯器無法驗證、且您願意透過人工檢視來承擔的安全性義務時，
才使用 `&unsafe T`。CBGR（基於權能與世代的參考）檢查實作於 `verum_cbgr`，
其設計預算為 `< 15 ns`。

## 6. 明確上下文 {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

沒有全域狀態，沒有 `@Autowired`。上下文在函式簽章中宣告、沿著呼叫圖傳遞，
並在靜態解析完成後消除。

## 7. 非同步與結構化並行 {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` 與 `.await`。
- `nursery { ... }` 是結構化並行的作用域：所有透過 `spawn` 啟動的工作，
  都會在 `nursery` 回傳前完成匯合或取消。
- 上下文會自動跨越 `spawn` 邊界傳遞。

## 8. 驗證 {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` 為後置條件。
- `invariant` 與 `decreases` 讓迴圈得以自動完成驗證消解。
- `@verify(formal)` 會要求 SMT 層級的驗證。Verum 沿著單調階梯提供了
  **13 種驗證策略**——`runtime`、`static`、`fast`、`complexity_typed`、`formal`、
  `proof`、`thorough`、`reliable`、`certified`、`coherent_static`、`coherent_runtime`、
  `coherent` 與 `synthesize`——外加受稽核追蹤的 `assume` 逃生艙口
  （可透過 `verum audit --proof-honesty` 檢視證明與公理清冊，並透過
  `verum audit --framework-axioms` 檢視外部公設）。請參閱[漸進式驗證](/zh-tw/docs/verification/gradual-verification)。

## 9. 相依型別與定理 {#9-dependent-types-and-theorems}

相依型別讓型別得以相依於數值，而 `theorem` 宣告讓您能與一般程式碼並列陳述並檢查代數性質：

```verum
/// 相依對偶（Σ-型別）：以長度索引的向量。
type SizedVec is n: Int, data: [Int; n];

/// 相依函式（Π-型別）：回傳型別取決於引數的數值。
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Σ-型別（`n: Int, data: [Int; n]`）與 Π-型別（`[Int; n]`）可與精化型別及一般泛型共存。
- `requires` / `ensures` 將受檢查的契約直接附著於函式與定理。
- `proof by ...` 會呼叫內建戰術（tactics）——包含 `trivial`、`assumption`、`contradiction`、
  `intro`/`intros`、`exact`、`apply`、`simp`、`unfold`、`rewrite`、`omega`、`ring`、
  `field`、`induction`、`cases`、`blast`、`auto`、`smt`，以及更高階的領域戰術
  （`cubical`、`category_simp`、`category_law`、`descent_check`）。請參閱
  [戰術目錄](/zh-tw/docs/reference/tactics)。

## 10. 後設程式設計 {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` 會為 `Clone`、`PartialEq`、`Eq`、`Hash`，以及（針對非空記錄型別的）
  `Ord` 與 `Default` 產生決定性的協定實作。請參閱[衍生實作](/zh-tw/docs/language/meta/derives)。
- `meta fn` 在編譯期執行，並使用相同的 Verum 語法與型別系統；`quote { ... }` 則以衛生方式建構 AST 片段。
- 內建編譯期後設函式（`@file()`、`@line()`、`@stringify(...)`、`@const(...)`、`@cfg(...)`）
  一律使用 `@` 前綴——絕不使用 Rust 風格的 `!`。

## 11. 可信核心 {#11-the-trusted-kernel}

所有的證明工作——包含戰術、SMT 消解、立方化簡，以及明確引註的
`@framework(id, "citation")` 公理——皆會產生證明項，並由 `verum_kernel` 進行檢查；
`verum_kernel` 是 LCF 風格的核心，也是 Verum 堆疊中**唯一**受信任的檢查器。
它嚴格受限於單一審閱者／單一工作階段的稽核預算，並附帶完整的程式庫測試套件以釘死每一條型別規則。

```bash
$ verum audit --framework-axioms    # 列舉所有假設的外部公理
$ cargo test -p verum_kernel        # 重新執行可信核心測試套件
```

核心之外任何位置的錯誤，只會表現為「拒絕了有效的程式」或「憑證重播失敗」，
而絕不會導致「接受了錯誤的定理」。請參閱**[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)**。

## 深入探索：形式化證明與立方 HoTT {#going-deeper-formal-proofs-cubical-hott}

當您熟悉日常使用的 Verum（記錄型別、協定、精化型別、上下文與 `requires` / `ensures` 契約）後，
只要應用領域需要，隨時可以選擇啟用更深層的形式化驗證層級：

- **[形式化證明](/zh-tw/docs/verification/proofs)** — 結構歸納、演算式（`calc`）推導鏈、
  `have` / `show` 步驟與自訂戰術。
- **[立方與 HoTT](/zh-tw/docs/verification/cubical-hott)** — 路徑型別
  （`HottPath<T>(a, b)`）、`transport`、`hcomp`，以及用於高階等式推理的計算單值性（computational univalence）。
- **[框架公理](/zh-tw/docs/verification/framework-axioms)** — 附帶引用標記的外部數學假設，
  可透過 `verum audit --framework-axioms` 進行稽核。

## 下一步 {#where-to-next}

上述每項特性皆有專屬章節：

- **心智模型與對照表**：[/docs/getting-started/mental-model](/zh-tw/docs/getting-started/mental-model)
- **型別**：[/docs/language/types](/zh-tw/docs/language/types)
- **精化型別**：[/docs/language/refinement-types](/zh-tw/docs/language/refinement-types)
- **相依型別**：[/docs/language/dependent-types](/zh-tw/docs/language/dependent-types)
- **參考與記憶體**：[/docs/language/memory-model](/zh-tw/docs/language/memory-model)
- **上下文系統**：[/docs/language/context-system](/zh-tw/docs/language/context-system)
- **非同步**：[/docs/language/async-concurrency](/zh-tw/docs/language/async-concurrency)
- **漸進式驗證**（13 種策略 + `assume`、雙層分派）：[/docs/verification/gradual-verification](/zh-tw/docs/verification/gradual-verification)
- **形式化證明**：[/docs/verification/proofs](/zh-tw/docs/verification/proofs)
- **立方與 HoTT**：[/docs/verification/cubical-hott](/zh-tw/docs/verification/cubical-hott)
- **框架公理**（可信邊界）：[/docs/verification/framework-axioms](/zh-tw/docs/verification/framework-axioms)
- **可信核心**（LCF 風格 TCB）：[/docs/architecture/trusted-kernel](/zh-tw/docs/architecture/trusted-kernel)
- **後設程式設計**：[/docs/language/meta/overview](/zh-tw/docs/language/meta/overview)
