---
sidebar_position: 8
title: 一個服務，展現所有特性
description: 使用 Verum 具備而多數語言沒有的特性所建構的套件登錄庫——每一項特性皆因真實規則而存在。
locale: "zh-tw"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/zh-tw/docs/guides/one-service-every-feature"
---

# 一個服務，展現所有特性 {#one-service-every-feature}

套件登錄庫是觀察 Verum 用武之地的絕佳場景。它具有至關重要且易於陳述的規則：已發佈的版本絕不倒退、上傳權杖只能花用一次、簽章必須被記錄、時間是輸入而非環境中隱含的事實。以下每一條規則皆透過型別系統表達或由編譯器證明，且每個章節都會說明採用替代方案原本會付出的代價。

這裡沒有任何紙上談兵的願景——以下程式碼片段節錄自一個已編譯且可執行的套件登錄庫服務，僅在與所展示特性無關處省略了儲存層與輔助樣板程式碼。

## 不變量存在於型別之中 {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

*精化型別*會攜帶其述詞。`Component` 並不是「我們在建構子中驗證過的 `Int`」——它就是非負整數本身，而且編譯器在該型別出現的任何地方都知道這件事。

替代方案則是智慧建構子加上一則註解，且該不變量在每個使用點都必須重新確認，因為型別本身早已遺忘了這項約束。

## 核心規則是經過證明的，而非僅靠測試 {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures` 會由形式驗證引擎針對**所有**輸入進行消解（discharge）。測試套件只是抽樣；這則不然。

這兩個函式都在證明邊界傳遞了記錄層級的事實：

- `rank` 接受一個其*欄位*帶有精化約束的記錄（`v.major >= 0`、`v.minor >= 0`、`v.patch >= 0`）。驗證器會將每個欄位的精化條件傳播至證明上下文中，因此無需在 `requires` 中重複約束，即可證明該線性組合為非負值。
- `bump_patch` 回傳一個記錄字面值，並對 `result` 的欄位宣告後置條件。回傳記錄字面值中的顯式 `field: value` 初始化器會直接繫結 `result` 的每個欄位，因此 `result.patch > v.patch` 同樣能在靜態時期完成消解。

當後置條件不成立時，編譯器不會只是拒絕編譯——它還會交回打破該條件的具體數值：

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

這就是「你的證明失敗了」與「這是你的反例」之間的差別。

## 消耗權杖是編譯期屬性 {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

重放發佈權杖是一種供應鏈攻擊。`affine` 會讓第二次使用成為**編譯錯誤**，在寫下錯誤的當下就被捕獲——而不是等到第二次請求已經被接受之後，才在網路呼叫的另一端發現違反唯一性約束。

## 遺失稽核記錄同樣是編譯錯誤 {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum 將多數語言混為一談的兩種義務區分開來：

| 修飾詞 | 義務 | 丟棄它 |
|---|---|---|
| `affine` | 至多一次 | 允許——代表客戶端放棄了 |
| `linear` | 恰好一次 | **拒絕**——記錄將會遺失 |

```
error<E303>: linear value `r` must be consumed exactly once
```

Rust 的移動語意為你提供了第一列的能力。第二列——一個絕不能被悄悄丟棄的值——才是透明度日誌真正需要的保證，兩者截然不同。

## 由編譯器判定何謂純粹函式 {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

計算屬性——包含 `Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Spawns`、`Divergent` 與 `FFI`——是**從函式主體推斷出來的**。`pure` 並非編譯器無條件相信的承諾，而是一項會被實際檢查的主張：

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

請注意*不會*被拒絕的情況：`pure fn` 可以對自身的區域變數賦值。將結果累積進 `let mut acc` 的迴圈，與將其展開前對應的摺疊（fold）運算同樣純粹，因為沒有任何呼叫端能觀察到該區域變異。計算屬性追蹤的是可觀察的副作用，而非語法層面的可變性。

在 Haskell 中，這種分層必須透過單子轉換器（monad transformer）手動建構。而在這裡，它是由編譯器自動推斷的，並會對照該推斷結果來檢查標註。

## 時間是輸入，而非環境中隱含的事實 {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

`using [Clock]` 子句是函式簽章的一部分：閱讀程式碼的人能一眼看出函式需要哪些環境能力，而測試也能在不更動受測程式碼的前提下提供固定的時鐘。

這是作為語言結構而非框架的相依性注入。不需要容器、不需要全域變數、不需要反射——且該需求直接顯現於型別之中。

## 大小是型別的一部分 {#a-size-is-part-of-the-type}

登錄庫負責儲存摘要。完整摘要為 32 位元組，而顯示預覽為 8 位元組；將兩者混用正是導致兩個套件共用同一個位址的那類臭蟲。

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

在需要長摘要的地方傳入短摘要會引發編譯錯誤，且編譯器會明確指出各自的寬度：

```
error<E400>: Type mismatch: expected '32', found '8'
```

不是執行期斷言、不是常數上方的一則註解，也不是程式碼審查時的口頭慣例。C++ 透過樣板也能做到這點，但代價是冗長難讀的診斷訊息；而多數語言則根本做不到。

## 關於設計的主張即是一項宣告 {#a-claim-about-the-design-is-a-declaration}

`requires` 與 `ensures` 描述單一函式的承諾。它們無法描述整體設計所保證的性質——「重新發佈絕不會讓套件版本倒退」是關於兩個操作之間*關係*的主張，無法單獨掛載在任何一個函式上。

在多數語言中，這樣的主張只存在於設計文件中，並隨著時間逐漸與實作脫節。在這裡，它是一項由編譯器負責消解的宣告：

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

第二個宣告正是登錄庫將版本號碼打包進空間不足的整數時容易出錯的規則：`1.2.1000` 絕不能超越 `1.3.0`。作為一個定理，欄位寬度成為該編碼方式*經過證明*的性質，而不只是常數旁的一則註解——只要把 `rank` 中的 `1000` 改掉，建置就會立刻停止。

無法失敗的證明就什麼也沒證明，因此這裡提供對照組。將上界放寬為 `patch < 2000` 會允許 `patch = 1500`，主張隨之不成立，該定理也會遭到拒絕：

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

定理會在編譯期完成消解。執行期不會執行它們；執行的是仰賴它們所確立性質的一般程式碼。

## 三層參考模型，依每次使用自行抉擇 {#three-tiers-of-reference-chosen-per-use}

登錄庫鏡像站需要分發套件位元組。每次請求都複製資料太浪費資源；直接交出原始指標則是鏡像站出現 CVE 漏洞的常見原因。多數語言為整個程式一次決定了答案：

- 垃圾回收器——安全，但你必須為每一次記憶體配置永遠付出代價；
- C——零成本，但安全性論證只存在於程式碼審查的慣例中；
- Rust——零成本且安全，但生命週期必須在每一步皆可證明，導致無法證明的結構形狀便無法表達。

Verum 將其改為針對每個參考所做的決定，並提供安全的預設值：

```verum
type Blob is { name: Text, size: Int };

// Tier 0 —— 無須多寫任何標註，參考預設具備世代檢查
pure fn describe(b: &Blob) -> Text { b.name }

// Tier 1 —— 同樣的存取，透過「證明」移除了檢查
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| 階層 | 語法 | 成本 | 由誰承擔安全論證 |
|---|---|---|---|
| 0 | `&T` | `< 15 ns` 預算 | 執行時期——解參考時進行世代比對 |
| 1 | `&checked T` | 0 | 編譯器——逃逸分析已證明其安全 |
| 2 | `&unsafe T` | 0 | 開發者本人，且必須明確寫出 |

`&checked` 是比 `&T` 更強的主張，而非更弱：編譯器無法證明的參考，**根本無法寫成這種形式**。

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` 生命週期不足
}
```

這個階層集合也是封閉的——`&totallyfake T` 會觸發語法剖析錯誤，而不會被當成未知修飾詞悄悄忽略。

真正重要的是舉證責任的方向。Tier 0 是不額外撰寫任何註記時預設得到的保護，因此未經深思的情況預設就是安全的；而降級至更低成本的階層則是有意識、局部化且對閱讀者一目了然的選擇。

## 這一切匯聚成什麼 {#what-this-adds-up-to}

上述每一項特性都取代了某種脆弱的替代品：一則驗證註解、一個只能抽樣的測試、一個資料庫約束、一項程式碼審查慣例、一個模擬框架、一個全域變數。這才是關鍵所在——並不在於這門語言擁有多少特性，而在於每一項特性都接管了原本由替代方案勉強應付的工作。
