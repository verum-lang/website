---
sidebar_position: 6
title: 立方型別論與 HoTT
description: "Verum 文件：立方型別論與 HoTT。"
locale: "zh-tw"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/zh-tw/docs/verification/cubical-hott"
---

# 立方型別論與 HoTT {#cubical-type-theory-and-hott}

Verum 的型別系統包含一個**立方（cubical）**片段——路徑型別、高階歸納型別（HIT）與計算性單值公理（computational univalence）。這使得純粹的 SMT 無法表達的等式推理成為可能。

:::caution{title="執行路徑運算"}

位元組碼直譯器可在任一區間端點上求值反身路徑（reflexive path）。對於整數點，此函式會回傳 `54`。

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

若該點本身是一個函式，在直譯器中呼叫路徑應用的結果會引發 `callable ownership requires a declared function carrier` 錯誤。在原生 AOT 降階（`crates/verum_codegen/src/llvm/instruction.rs`）中，`CubicalSubOpcode::PathRefl` 會直接降階為原生 IR（`lower_value_identity`），而 `CubicalSubOpcode::PathApp` 則會在 LLVM 降階期間明確以 `LlvmLoweringError::unsupported` 失敗，而非發出未解析的連結符號。

原始碼檢查器會檢視 `@builtin_*` 運算式的運算元（包含閉包主體）。它會追蹤可能透過結果帶出呼叫端的借用（borrows）。例如，將 `@builtin_refl(&x)` 作為指向區域變數 `x` 的參考回傳會遭到拒絕。

原始碼檢查器仍可能接受型別為 `HottPath<Int>(2, 5)` 的輸入作為型別為 `HottPath<Int>(5, 2)` 的結果。對稱性的證明需要將路徑反轉。
:::

函式 `core.math.hott.happly<A: Copy, B>(f, g, p, x)` 接收兩個函式之間的路徑，並將其套用於型別為 `A` 的點 `x`。求值該路徑可能會重複使用該點。`Copy` 約束可防止獨佔參考透過結果遭到複製。

`core.math.cubical.Square<A>` 的引數以四個頂點 `a00, a01, a10, a11` 開頭。頂邊從 `a00` 到 `a01`，底邊從 `a10` 到 `a11`，左邊從 `a00` 到 `a10`，右邊從 `a01` 到 `a11`。原始碼檢查器在此邊界上可接受反轉的邊。

## 快速開始 {#quick-start}

使用 `core.math.hott` 中的反身路徑（`refl(x)`）構造見證 `HottPath<T>(x, x)` 的路徑：

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## 為何採用立方型別論 {#why-cubical}

傳統等式通常屬於下列兩者之一：
- **命題等式（Propositional）**：`a == b` 是一個命題；證明存在於獨立的宇宙中。
- **定義等式（Definitional）**：若 `a` 與 `b` 規約為相同的正規範式則 `a ≡ b`；過於粗糙。

**路徑等式（Path equality）** 更為理想：`HottPath<A>(a, b)` 是在型別 `A` 中從 `a` 到 `b` 的一條_連續路徑_。路徑可以組合、反轉並傳輸值——而且它們具有計算性，意味著 `transport refl x` 確實會規約為 `x`。

## 路徑型別 {#path-types}

標準程式庫中的 `core/math/hott.vr` 宣告了該型別及其引入／消去形式。以下是正規簽章——編譯器會透過 `verum_vbc::codegen::expressions::try_compile_builtin` 中的 `@builtin_refl` / `@builtin_transport` / `@builtin_sym` / `@builtin_trans` 分支，將每個 `@builtin_*` 繫結至 `CubicalExtended` VBC 子操作：

```verum
// 型別 A 中從 a 到 b 的路徑。概念上為從區間 [0, 1] 映至 A 的函式，
// 滿足 p(i0) = a 且 p(i1) = b。
public type HottPath<A>(a: A, b: A) is @builtin_path;

// 反身性
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// 反路徑（對稱性）
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// 串接（遞移性）
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

`@builtin_path` 宣告會繫結一個載體型別（carrier type）與兩個端點。在宣告模組中，兩個端點型別都必須解析為該載體型別。透明型別別名可以命名該載體。

兩種形式都會抵達其程式碼產生（codegen）分支並發出對應的 `CubicalExtended` 子操作。型別檢查器接受 `builtin_` 命名空間；降階（lowering）過程必須保留所選取的操作。

## 區間 `I` {#the-interval-i}

`core.math.hott` 提供兩個閉端點 `i0` 與 `i1`。反轉運算會交換兩者。交（meet）選取較低端點，聯（join）選取較高端點。這些運算各自接收型別為 `I` 的座標。

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` 會比較兩個端點並回傳 `Bool`。

## 傳輸 (Transport) {#transport}

傳輸運算會沿著型別層級的路徑移動一個值：

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

核心性質：`transport(refl(A), x) ≡ x` 會在定義上規約。沿著非 `refl` 路徑的傳輸會執行該路徑中所編碼的計算——對於單值路徑，這就是該等價函式。

## 高階歸納型別 (HIT) {#higher-inductive-types}

高階歸納型別（HIT）允許路徑建構子：

```verum
// 圓：一個點與一個非平凡迴圈。
type Circle is
    | Base
    | Loop() = Base..Base;

// 區間：兩個端點與兩者之間的一條路徑。
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// 命題截斷：任兩個元素皆為路徑等價。
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

對 HIT 進行模式比對時必須同時處理值建構子與路徑建構子；編譯器會檢查一致性（coherence）。

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## 計算性單值公理 (Computational Univalence) {#computational-univalence}

單值公理（univalence axiom）指出：_型別等價蘊涵型別相等_。Verum 的立方正規化器（cubical normaliser）以計算方式實作此性質。`ua` 在 `core/math/hott.vr` 中被宣告為一條 Verum 公理：

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

由於 `ua` 在 `core/math/hott.vr` 中宣告時未帶有 `@framework(...)` 屬性，因此不會被 `verum audit --framework-axioms` 回報（該工具會列舉帶有 `@framework` 註記的宣告）。給定具體等價時，沿 `ua(e)` 的傳輸會依立方正規化器的規則（實作於 `verum_smt/src/cubical_tactic.rs`）進行規約：

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

具名核心在 `crates/verum_kernel/src/support.rs::normalize_core` 中實作了針對反身性的一般 `Transport` 與反身性 `PathOver` 規約。這些規則並未確立完整的 Kan 纖維性（Kan-fibrancy）義務。

原始的具名 `CoreTerm::HComp` 與 `CoreTerm::Glue` 會因 `UnsupportedCubical` 錯誤而遭到拒絕。系統保留了它們的語法以供診斷使用，但型別檢驗與正規化都不會將變數名稱解讀為面證據（face evidence），也不會為任意的 `CoreTerm::HComp` 或 `CoreTerm::Glue` 項指派通用規則。抽象匯出的規則綱要或目錄條目並不能代表具名核心會予以接受。

`crates/verum_kernel/src/cofibration.rs` 中的面代數（face algebra）提供標準的有限聯、交、蘊涵與端點限制。其不可變正規範式會移除矛盾、重複子句與被吸收的子句。驗證剖析器僅在針對明確作用域檢查過所有提及的維度（包括在簡化過程中消失的維度）後，才會降階至此共用代數。這僅檢查面公式；並不消除立方項其餘的義務。特別要注意，`(i = 0) ∨ (i = 1)` 並不等同於整個區間。

`crates/verum_kernel/src/interval.rs` 提供一個獨立的 De Morgan 區間代數：端點、維度、交、聯、對合（involution）與代換。其標準運算式保留了 `i ∧ ~i ≠ 0` 與 `i ∨ ~i ≠ 1`；將區間視為布林值會使立方推理失效。端點投影會將區間運算式映射至共用面代數。`crates/verum_kernel/src/ctx.rs` 中的 `Context::extend_dimension` 與 `Context::check_interval` 會檢查獨立的維度命名空間。`Context::assume_face` 會加入有作用域的面假設；`entails_face` 檢查覆蓋性，而 `intervals_equal` 則在假設的每一個析取項下檢查區間相等。自由維度保有其完整的 De Morgan 結構：僅在端點處一致並不足夠。即使在矛盾的假設下，作用域錯誤仍會遭到拒絕。在面上的通用區間代換會與端點投影交換（commute）。

與原始 `CoreTerm::Glue` 分離的是，`crates/verum_kernel/src/total_glue.rs` 在有界 `Pi`/`Sigma`/`Path` 片段（每個輸入至多 256 個 AST 節點、巢狀深度 16、空公理登錄檔以及相符的封閉宇宙層級）上提供**推導出的嚴格膠合（strict-Glue）規則**：

- **全體面（`GlueIndex` / `TotalGlue`）：** `GlueIndex::introduce` 在非矛盾的 `Context` 中於被蘊涵的面上檢查嚴格同構（`f : T → A`、`g : A → T`、定義截面、收縮與三角一致性），並回傳經檢查的 `Sigma`-圖見證，其 `TotalGlue::unglue` 與 `GlueIndex::unglue_function` 會透過一般的 `Pi`/`Sigma`/`Path` 判斷進行重播。`GlueIndex::unglue_from_equivalence` 在推導 `T → A` 之前，會對照嚴格定義路徑驗證特化 `GlueEquivalence` 的每一個欄位（`forward`、`backward`、`fwd`、`bwd` 以及巢狀 `GlueHalfAdjoint` 的 `proof`）。
- **有限部分覆蓋（`GlueCover` / `PartialGlue`）：** `GlueCover::introduce` 檢查全域載體與基底以及覆蓋有作用域之面的有限牆系統（總計至多 8 個子句且每個子句至多 16 個字面項），驗證精確的牆覆蓋性以及在每個非空牆交集處於纖維、兩個映射與點上的兩兩重疊一致性，並支援全域投影（`project`）、單牆限制（`restrict`）、區間重新索引（`reindex`）、參數抽象化（`unglue_function`）以及附帶可重播 `GlueAgreement` 路徑的項實例化（`instantiate`）。

區間運算式並非纖維宇宙（fibrant universe）中的一般項。這些推導出的嚴格膠合規則僅涵蓋有界 `Pi`/`Sigma`/`Path` 片段中的嚴格同構；它們不提供一般立方路徑繫結子、一般 `HComp` Kan 組合、任意相依等價，亦不提供針對原始 `CoreTerm::Glue` 或 VBC 執行期值的型別檢驗與規約規則。

具名項 `Transport(p, x)` 要求 `p : Path(Type(u), A, B)` 與 `x : A`，並回傳 `B` 型別的項。僅當 `p` 正規化為 `Refl(A)` 時它才會規約為 `x`。中性路徑（neutral paths）保持顯式。諸如 `i1`、`true` 或 `1` 等區域名稱不具計算權威。序列化的具名項使用帶有 `path` 與 `value` 欄位的 `Transport` 標籤；帶有規則性引數的舊版 `Transp` 酬載會遭到拒絕。

此操作並未實作廣義的立方 `transp`。該操作需要具型別的區間以及在指定面上的常數性判斷，如 [Cubical Agda transport 規則](https://agda.readthedocs.io/en/latest/language/cubical.html#transport) 所述。具名核心並未提供該判斷。其反身性規則屬於一般的恆等消去（identity elimination），不得被表述為 Cubical Agda 的定義等式。

對於 `PathOver(M, p, x, y)`，具名核心要求證據 `p : Path(B, a, b)`、型別族 `M : B → U`，以及端點 `x : M(a)` 與 `y : M(b)`。路徑型別註記無法替代路徑證據。`PathOver(M, Refl(a), x, y)` 會規約為同質路徑 `Path(M(a), x, y)`。若是一個原本為中性的迴圈僅因端點重合，並不足以授權此規約。這是 [A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf) 中所描述之相依路徑的反身情形。在檢查高階歸納消去（higher inductive elimination）的路徑一致性證據之前，該消去仍會遭到拒絕；請參閱[目前限制](/zh-tw/docs/architecture/verification-pipeline#current-limitations)。

## Cubical Agda 清單 {#cubical-agda-inventory}

匯出的 `verification/external/agda/KernelSoundness.agda` 描述了語法並列出支援的規則名稱與省略項目。Agda 的立方模式可以檢查這些宣告。該產物並不包含為 Verum 檢查器推導傳輸、組合或膠合的證明。原生檢查器在需要邊界證據的地方會拒絕 `HComp` 與 `Glue`。CLI 重播會執行 Lean、Coq 與 Isabelle。[外部證明器驗證](/zh-tw/docs/architecture/external-prover-verification)

應用場景：
- **商型別（Quotient types）**：將 `Q = A / R` 表達為 HIT、證明泛性質，並以計算方式使用它。
- **運算行為編碼**：將自由單子（free monads）等計算結構編碼為程式片段之間的等價關係。
- **數學形式化**：群、環、範疇等「等價」與「相等」不應分歧的領域。

## 證明抹除 {#proof-erasure}

立方機制會在 VBC 程式碼產生階段（`verum_compiler::phases::proof_erasure`）被**抹除**。路徑、傳輸與 HIT 路徑分支會編譯為恆等／直通（passthrough）操作。您的程式碼會以全速執行；這些型別純粹是編譯期工具。

## `Equiv<A, B>` {#equiv}

等價是一個函式 `A → B` 配對雙邊反函式，再加上完整的 HoTT 一致性套件。標準程式庫的 `core/math/hott.vr` 將該型別宣告為：

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

此記錄儲存了四個獨立的純函式值。在 `core.math.hott` 內部，`(e.forward)(a)` 會將儲存在 `e.forward` 中的函式套用至 `a`。匯入該模組的程式無法讀取這些私有欄位。`proof` 欄位攜帶準反演見證（quasi-inverse witness）`IsEquiv<A, B>`。

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* HoTT 一致性——證明 f(g(f(a))) = f(a) 的兩種方式一致 */
};
```

在 `core.math.hott` 內部建構時會提供所有四個函式與證明記錄。欄位型別允許分別提供這四個函式。

## 立方證明策略 {#tactics-for-cubical}

文法在其 `tactic_name` 產生式中公開了三個立方專用策略：`cubical`、`category_simp` 與 `category_law`，再加上下降驗證器（descent verifier）`descent_check`。

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` 會派發至立方正規化器（`verum_smt::cubical_tactic`），其會對 `CubicalNorm` 上的 `lhs == rhs` 等式進行正規化——涵蓋路徑規約（上述八條規則）以及沿著 `refl` / `ua(e)` / `sym(ua(e))` 的傳輸正規化。通用的 HIT 路徑分支一致性檢查與 `Glue` / `Unglue` 規約並未實作於 `verum_smt::cubical_tactic` 中（推導出的嚴格膠合規則另行實作於 `verum_kernel::total_glue`）。

路由細節請參閱 `verum_smt/src/cubical_tactic.rs`。

## 限制 {#limitations}

- 立方片段中的**可判定等式**並非普遍成立；部分路徑目標需要顯式證明項，而非 `by auto`。
- **HIT 模式比對**需要針對路徑建構子分支提供一致性證明——當義務屬於語法層級時編譯器會自動產生，否則會要求使用者提供。
- **效能**：對於大量使用商型別的程式碼，立方規約在編譯期可能會相當耗時。快取機制有助於緩解此問題。
- **隨附標準程式庫介面回報 `Unit`。** 當您自行寫出上述宣告時可正常運作——區域宣告的 `type MyPath<A>(a, b) is @builtin_path;` 搭配其 `@builtin_refl` 建構子能順利編譯並執行。但呼叫**封存檔（archived）**中的宣告則不行：`mount core.math.hott.{refl}; let x: Int = refl(7);` 會回應 `expected 'Int', found 'Unit'`，可見該封存檔並未保留 `refl` 所宣告的回傳型別。本頁提及的其餘部分——公理、正規化器、子操作——皆已存在並經過檢查。

## 適用時機 {#when-to-use}

- 將代數結構（群、單子、環）形式化。
- 需要實際進行計算的商型別。
- 希望將運算或程式等價關係作為重寫規則使用。
- 研究用途——在您的領域中應用 HoTT。

對於大多數 Verum 程式碼——CRUD、協定、系統邏輯——精化型別與相依型別已經足夠。立方型別論則在您需要時隨時可供使用。

## 延伸閱讀 {#see-also}

- **[相依型別](/zh-tw/docs/language/dependent-types)** — 表層語法中的 Σ、Π、路徑，以及它們如何與語言其餘部分交織運作。
- **[證明](/zh-tw/docs/verification/proofs)** — 策略 DSL 與證明核心在重新檢查每個立方證明項時所扮演的角色。
- **[框架公理](/zh-tw/docs/verification/framework-axioms)** — 假設外部 HoTT 相關結果（Lurie HTT ∞-拓撲斯、Baez–Dolan 一致性、Schreiber DCCT 超凝聚），其機械化不在本系統實作範圍內。
- **[架構 → SMT 整合](/zh-tw/docs/architecture/smt-integration)**
  — 立方策略派發機制。
- **[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)**
  — 支援的路徑規則以及原生證明接受的邊界。
