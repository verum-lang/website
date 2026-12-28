---
sidebar_position: 8
title: "代數資料型別"
description: "Verum 說明文件：代數資料型別。"
locale: "zh-tw"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/zh-tw/docs/verification/adt-encoding"
---

# 代數資料型別 {#algebraic-data-types}

Verum 的驗證層使用兩個互補的 SMT 公理家族來編碼已宣告的變體型別
（`type T is A | B | C;`）：**兩兩互斥（pairwise disjointness）**與
**窮舉性（exhaustiveness）**。兩者結合後，無需向求解器上下文引入專用的
ADT 資料型別，即可為 SMT 層提供關於該變體類（sort）居留元（inhabitant）
的完整資訊——整個編碼完全建立在未解釋整數常數之上，使每個 SMT 查詢都保持在
後端能夠良好處理的理論組合中。

本頁說明此編碼方式、其所支援的斷言，以及驗證器為您發出的公理。

## 快速開始 {#quick-start}

定義一個和型別（`Shape`）與純窮舉比對函式（`shape_weight`），其建構子與投影可簡潔地轉譯為 SMT 代數資料型別：

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## 編碼契約 {#the-encoding-contract}

針對每個模組層級的變體宣告

```verum
public type Color is Red | Green | Blue;
```

驗證器在檢查模組內的任何定理之前，都會發出兩組事實：

### 1. 兩兩互斥 {#1-pairwise-disjointness}

每對相異建構子對應一條公理：

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* 個建構子會產生 *N·(N−1)/2* 條公理。這些公理會在
`ProofSearchEngine::try_smt_discharge` 中與使用者層級的 `requires`
及標準程式庫不變量一併斷言於求解器上。

### 2. 窮舉性 {#2-exhaustiveness}

針對每個定理參數 `p: Color`，假設

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

會在目標送交求解器之前加入該證明義務的假設集合中。配合兩兩互斥，
這代表求解器知道：

* `p` 恰好取自已宣告建構子值之一，且
* 這些值彼此互異。

窮舉性是逐參數發出的——型別為非變體型別的參數不會收到任何額外假設。

## 可證明的內容 {#what-you-can-prove}

此編碼支援所有可在無參數變體（列舉）上表達的斷言：

### 自反性與同一性 {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### 相異性 {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

使用互斥公理。

### 窮舉性 {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

使用針對 `c` 的窮舉性假設。

### 基於否定的情況消去 {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

由窮舉性加上 `requires` 推導而出。

### 變體上的模式比對 {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

比對轉譯器會將其降階為 `ite` 鏈，並利用互斥公理在各分支間傳遞建構子同一性。

## 適用範圍與限制 {#scope-and-limits}

**適用範圍內**（完全自動化）：

* 無參數變體——沒有承載資料的 `type T is A | B | C;`。
* 兩兩相等／相異斷言。
* 針對已宣告建構子的窮舉性斷言。
* 帶有字面值或建構子參考鑑別式的 `match` 運算式。
* 上述各項的組合——`requires`/`ensures` 鏈、合取、析取與蘊含。

**目前限制**（無參數建構子編碼尚未處理）：

* 帶有承載資料引數的變體——`Maybe.Some(T)`、`Cons(T, List<T>)`。
  目前的編碼可以陳述 `Maybe.None != Maybe.Some`，因為建構子參考是相異的 SMT 符號，
  但無法拆解 `Maybe.Some(v)` 項並對 `v` 進行推理。
* 建構子引數模除下的結構相等——兩個 `Cons(1, [2,3])` 項因成分相同而相等。
* 歸納遞迴原則——將 `∀c: T. P(c)` 化約為逐情況推理。

對於這類斷言，請使用 `@verify(certified)` 策略或附帶明確情況主體的
`proof by induction` 主體；底層求解器層具備原生 ADT 資料型別支援
（透過 `@verify(synthesize)` 的 SyGuS 路徑啟用）。Verum 亦透過型別轉譯器
為 `Type::Variant` 發出真正的 SMT 資料型別——每個變體都會成為帶有
承載資料型別欄位的建構子，且結構相同的變體型別會快取為相同的類（sort）。

## 登錄檔的填充方式 {#how-the-registry-is-populated}

在每次證明驗證通道（pass）開始時，`proof_verification::variants::ProofVariants::collect`
會走訪本地與公開掛載（publicly mounted）、帶有 `TypeDeclBody::Variant` 主體的
`ItemKind::Type` 宣告，接著由 `ProofVariants::register_theorems` 填充
`ProofSearchEngine`：

1. **本地有限零元變體**（`FiniteVariant::from_declaration` 且 `constructors.len() > 1`）
   會透過 `engine.register_local_variant(finite)` 登錄，在每次 `try_smt_discharge`
   求解器上下文中提供成對建構子互斥性與封閉窮盡性。
2. **其他變體型別**會透過 `engine.register_variant_type(name, constructors)` 登錄，
   並在定理參數的型別為變體時，由假設推敲通道查詢使用。

不對標準程式庫進行硬編碼——同一套機制無差別地套用於使用者自訂型別、
標準程式庫型別（`Maybe`、`Result`）以及外部語料庫型別。

## 健全性 {#soundness}

此編碼在建構上即具保守性：

* 互斥公理陳述 `T.A != T.B`——對於任何將相異值賦予相異語法建構子的詮釋皆為健全，
  而這正是語言所宣告的語意。
* 窮舉性公理陳述對已宣告建構子的析取——對於任何封閉變體型別皆為健全。Verum
  在此層級不具開放／可擴充變體。
* 錯誤斷言會失敗：
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  （省略 `Color.Blue`）會正確回報反例 `c = Color.Blue`。

偽定理健全性迴歸測試驗證了省略任何已宣告建構子皆會導致該驗證義務遭到拒絕，並以缺失的變體作為反例。

## 實作指標 {#implementation-pointers}

* `proof_verification::variants` 模組（`crates/verum_compiler/src/phases/proof_verification/variants.rs`）：
  * `ProofVariants::collect(module, mounted)`——收集本地與已掛載的變體宣告。
  * `ProofVariants::register_theorems(engine)`——在證明搜尋引擎上登錄有限本地變體與變體型別。
  * `ProofVariants::register_reflection(registry)`——為精化反射登錄變體型別名稱。
* `proof_search` 模組：
  * `ProofSearchEngine::register_local_variant`——有限變體互斥性與窮盡性登錄。
  * `ProofSearchEngine::register_variant_type`——變體登錄檔。
  * `try_smt_discharge`——斷言位置。
* `translate` 模組：
  * 欄位存取分支負責區分 `Type.Variant`（大寫接收者）與記錄欄位存取，
    確保 `c == Color.Red` 兩側指向相同的 SMT 符號。

## 延伸閱讀 {#further-reading}

* [SMT 路由](smt-routing.md)——求解器配接器如何分派。
* [精化反射](refinement-reflection.md)——在求解器層級展開使用者函式。
* [證明](proofs.md)——策略表層與證明主體形式。
