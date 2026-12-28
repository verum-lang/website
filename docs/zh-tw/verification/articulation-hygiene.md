---
sidebar_position: 18
title: "表述衛生（Articulation Hygiene）"
description: "Verum 說明文件：表述衛生（Articulation Hygiene）。"
locale: "zh-tw"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/zh-tw/docs/verification/articulation-hygiene"
---

# 表述衛生（Articulation Hygiene） {#articulation-hygiene}

> Verum 中的每個「self-X」表層形式皆可分解為 `(Φ, Φ^κ, t)`，其中
> Φ 為顯式自函子，Φ^κ 為其 κ 次迭代，而 t 為終端物件或不動點物件。
> 深度見證在編譯期即阻斷 Yanofsky 悖論模式，無需針對個別悖論設計補丁。

表述衛生（Articulation Hygiene）是核心 [`K-Refine`](trusted-kernel.md)
深度檢查在表層語法上的配套機制。`K-Refine` 在 CoreTerm 層級強制執行嚴格的
M-迭代深度分層，而表述衛生則將相同的紀律提升至 Verum 的表層語法：每個遞迴型別、
共遞迴觀測、HIT 路徑胞元、遞迴函式或包含 `self` 的協定主體，都必須允許一個
`(Φ, κ, t)` 分解，其中 Φ 為顯式自函子而 κ 為深度見證。

本頁對 [VVA](../architecture/verification-pipeline.md) §13 具規範性效力。

---

## 快速開始 {#quick-start}

使用不同的具名包裝型別來保留概念邊界，而非將獨立階層摺疊為原始整數：

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. 原則（NO-19） {#1-principle-no-19}

衛生原則是一條單一的改寫律：

> **NO-19.** 每個以反身方式指涉自身的 Verum 表層形式（`Self`、`This`、
> `Same`、`Own`、建構子引數中出現該型別自身名稱、`@recursive` /
> `@corecursive` 標記、HIT 的路徑胞元變體、meta 內的引述語法）都必須可化約為
> 三元組 `(Φ, Φ^κ, t)`，其中：
>
> - **Φ** 是承載範疇上的**顯式**自函子；
> - **Φ^κ** 是其 κ 次迭代，且 κ 為明確的序數（1、ω、ω^op、…）；
> - **t** 是經由該迭代所到達的**具名**終端物件或不動點物件。

此三元組是一個**深度見證**：`(Φ, κ, t)` 的存在意味著自我指涉經過了明確數量的
M-迭代步驟，使核心能拒絕任何會強迫 `dp(self) ≥ dp(carrier) + 1` 的反身用法。
這正是 [Yanofsky 2003](https://arxiv.org/abs/math/0305282) 指出為泛用悖論模式
所需的關鍵不等式；在表層將其阻斷，即可一舉封鎖 Russell、Curry、Cantor、
Burali-Forti、Tarski、Lawvere、Girard、Gödel 式對角線論證、Löb 以及
Grelling–Nelson 等所有悖論。

在此議題上，Verum 位於兩個極端之間：

- **Coq / Lean / Agda**：透過對歸納建構子實施嚴格正性檢查來禁止非直謂性，
  再針對剩餘問題逐案修補（Coq 的 `Set` 非直謂-`Prop` 切換開關、Lean 的
  商公理健全性證明、Agda 的 `--without-K`）。每個系統各自內建了**不同**的一套
  悖論阻斷機制。
- **Haskell / OCaml**：完全不阻斷悖論（若 `forall a. a` 存在居留元，System F
  即允許 Russell 型別賦值；健全性仰賴執行期）。

Verum 的立場是：以單一規則（`K-Refine` 加上作為其表層提升的表述衛生）同時封鎖
所有悖論模式，且實作成本以 §13.2 分解表的大小為上界——僅八列。

---

## 2. 衛生對照表（§13.2） {#2-the-hygiene-table-13-2}

| 表層形式 | 分解 `(Φ, κ, t)` |
|---|---|
| `Self`（位於協定主體內） | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| 可變 `&mut self` | `(Id_via_write, 1, current)` |
| `type T is Base \| Rec(T)` 中的歸納 `Rec(...)` | `(T_succ, ω, least_fp)` |
| 共歸納 `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| 帶有 `Loop() = Base..Base` 的 HIT `S1` | `(loop_action, ω, base)` |
| 引述 `quote { expr }`（meta） | `(Meta_lift, 1, expr_ast)` |

**解讀三元組。** 每個三元組應解讀為：該表層形式指涉將 Φ 對 t 迭代 κ 次後的結果。

- `(Id, 1, receiver_object)`——最簡分解：協定主體內的 `self` 即為接收者，
  經過一次恆等函子套用。
- `(T_succ, ω, least_fp)`——歸納型別為**後繼函子** `T_succ(X) = Base + Rec(X)`
  的最小不動點，從 `Base` 出發經過 ω 次迭代到達。
- `(T_prod_A, ω^op, greatest_fp)`——共歸納型別為 `T_prod_A(X) = A × X` 的
  **最大**不動點（ω^op = 逆極限建構）。
- `(loop_action, ω, base)`——HIT 路徑胞元變體 `Loop() = Base..Base`
  代表迴路 `Loop : base = base` 經過 ω 次迭代後的作用。
- `(Meta_lift, 1, expr_ast)`——在 meta 系統中引述運算式，是語法至 AST
  提升函子 `Meta_lift` 的一次套用。

這些分解在兩處發揮作用：**作為文件**，讓讀者能理解每個建構的範疇結構；
**作為編譯器紀律**，為核心提供明確的 κ 以代入 `K-Refine` 的 `dp` 計算中。

---

## 3. 編譯器強制執行 {#3-compiler-enforcement}

衛生機制分為兩個階段——一個呈現語料庫概況的**報告器（reporter）**，以及一個
將無法分解的自我指涉轉為編譯期錯誤的強制性**核心通道（kernel pass）**。

### 3.1 稽核報告器 {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # 適合 CI 使用
```

報告器會走訪目前專案資訊清單目錄下的每一個 `.vr` 檔案（不接受位置路徑引數），檢視型別與函式宣告，並依據 §13.2 對照表將每個自我指涉的表層形式分類。它不具強制約束力——其目標是呈現語料庫的衛生概況，供作者檢視。

可辨識的表層形式：

| 偵測到的表層形式 | 衛生類別 | 分解 |
|---|---|---|
| `type T is Base \| Rec(T)`（Path 自我參考） | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)`（Generic 自我參考） | `inductive` | 同上 |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base`（路徑胞元變體） | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)`（newtype 主體） | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

遞迴走訪器刻意採取保守策略：它會深入 `TypeKind::{Path, Generic, Tuple, Array,
Slice, Function, Reference, DependentApp, PathType}`，以便偵測透過任何巢狀型別
位置發生的遞迴，但不會追蹤型別別名。朝此方向的保守性（偽陰性）是可以接受的；
反方向（過度標記）則會阻斷合法程式碼。

**輸出範例：**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

JSON 輸出鏡像相同資料並帶有 `schema_version: 1`，供確定性的 CI 流程取用。

### 3.2 嚴格衛生閘道 {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

嚴格閘道將衛生檢查從建議性報告提升為強制性 CI 失敗條件。它會走訪專案資訊清單目錄下的每一個 `.vr` 檔案並檢視函式主體：

1. 具有 `self` 接收者參數的方法（其中 `self` 以及諸如 `Self.Item` 或 `&mut self` 等關聯投影合法地繫結於外圍宣告）皆獲允許。
2. 自由函式（free functions）會跨其運算式樹遞迴檢查，以偵測原始、未經分解的 `self` 出現處。
3. 自由函式主體中的任何原始 `self` 皆會以錯誤代碼 `E_HYGIENE_UNFACTORED_SELF` 回報，導致 `verum audit --hygiene-strict` 以非零狀態碼結束。

在 CI 中啟用嚴格衛生檢查後，未經分解的 `self` 參考將以機械方式使建置失敗；`--hygiene` 則提供涵蓋歸納、共歸納、HIT、newtype、遞迴與共遞迴表層形式的配套建議概況。

---

## 4. 完整範例 {#4-worked-examples}

### 4.1 `Nat`——標準歸納型別 {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

報告器分類：`inductive`，分解為 `(T_succ, ω, least_fp)`。後繼函子
`T_succ(X) = 1 + X` 在從 `Zero` 出發經 ω 次迭代後取得其最小不動點——這正是將
ℕ 建構為 maybe-單子初始代數的經典做法。

以 `K-Refine` 的術語來說：`dp(Nat) = 1`（比其建構子所在的宇宙高一個 M-迭代階），
因此任何定義於 `Nat` 上的述詞都必須滿足 `dp(P) < 2`——即 `P` 位於宇宙 ≤ 1。
像 `Nat.eq` 這樣的述詞位於宇宙 0 且滿足該不等式；而對角線述詞
`λ n. ¬(P_n n)`（Russell 式）則會將 `dp(P)` 推過門檻而遭到拒絕。

### 4.2 `Stream<A>`——標準共歸納型別 {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

報告器分類：`coinductive`，分解為 `(T_prod, ω^op, greatest_fp)`。函子
`T_prod_A(X) = A × X` 的最大不動點為其逆極限——即歸納情形的範疇對偶。生產性
（每個觀測步驟皆終止）是 `K-Refine` 在共遞迴端的要求。

### 4.3 `S1`——圓（HIT） {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

報告器分類：`higher-inductive`，分解為 `(path_action, ω, base)`。路徑胞元變體
`Loop() = Base..Base` 代表承載體中一個迴路的作用——這正是區分 HIT 與一般歸納型別
的同倫論內涵。分解中的 κ = ω 表示允許該迴路作用進行任意多次迭代
（在同倫中 `Loop ∘ Loop ∘ Loop = Loop`）。

### 4.4 `@recursive` 與 `@corecursive` 函式 {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` 分解為 `(unfold_f, ω, fix_f)`——函式顯式展開至其不動點。
`@corecursive` 則對偶地分解為 `(corec_g, ω^op, fix_g)`。該屬性是報告器進行
分類的表層標記；核心通道還會額外檢查主體內的終止性／生產性。

---

## 5. 與其他系統的比較 {#5-relation-to-other-systems}

| 系統 | 如何阻斷 Yanofsky 悖論模式 |
|---|---|
| Coq | 對 `Inductive` 進行嚴格正性檢查；非直謂-`Prop` 切換開關；逐公理健全性審查（良基遞迴使用 `Acc`）。 |
| Lean 4 | 嚴格正性；商公理健全性內建於核心；無非直謂 `Type`。 |
| Agda | `--without-K` 旗標；正性檢查器；無非直謂性；可選的 sized types。 |
| Idris 2 | 量化型別論（Quantitative Type Theory）；全體性檢查器拒絕非生產性共遞迴。 |
| F* | 搭配 SMT 消解的精化子型別；無內建 HIT 支援。 |
| Verum（本系統） | 單一核心規則 `K-Refine`（`dp(P) < dp(A) + 1`）＋作為其表層提升的表述衛生。§13.2 對照表即為自我指涉表層形式的**完整**列舉；每種形式都對應至一個可讓核心代入深度檢查的三元組。 |

Verum 所做的權衡是**以統一性換取隨意擴張的廣度**：單一規則即可涵蓋所有悖論形態，
代價是每個自我指涉建構都必須在 §13.2 中佔有一筆條目。新的自我指涉建構必須先
擴充衛生對照表，才能在表層語法中合法使用。

---

## 6. 程式碼庫中的對應位置 {#6-where-to-look-in-the-codebase}

| 介面 | 來源 |
|---------|--------|
| 報告器——`verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs`（`audit_hygiene_with_format`） |
| 嚴格閘道——`verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs`（`audit_hygiene_strict_with_format`），透過 `crates/verum_cli/src/commands/audit_gate.rs` 閘控 |
| `E_HYGIENE_UNFACTORED_SELF` 診斷 | `crates/verum_cli/src/commands/audit.rs` |
| 表層形式迴歸測試集 | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| 核心端基元 | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. 實作介面——核心端的基元 {#7-implementation-surface-the-kernel-side-primitives}

表述衛生紀律位於三個核心模組中（收錄於
[核心模組對照表](./kernel-module-map.md)）：

| 模組 | 角色 |
|--------|------|
| `verum_kernel::factorisation` | `FactorisationSystem` + `Factorisation` 資料型別、`is_orthogonal` 可判定述詞、`factorise` 演算法建構器、`build_epi_mono_factorisation`（HTT 5.2.8.4）、`build_n_truncation_factorisation`（HTT 5.2.8.16）、`build_localisation_factorisation`（HTT 5.2.7.5）、`factorisation_uniqueness`、`closure_under_composition` |
| `verum_kernel::depth` | `m_depth(term)` 用於有限 M-迭代深度（Diakrisis T-2f*）；`m_depth_omega(term) -> OrdinalDepth` 用於序數值模態深度（定理 136.T 超限分層）；`check_refine_omega` 為核心規則進入點，依據 `md^ω(P) < md^ω(A) + 1` 把關精化型別形成 |
| `verum_kernel::truncation` | n-截斷 `τ_{≤n}`（Lurie HTT 5.5.6），用於 `(loop_action, ω, base)` HIT 路徑胞元分解 |

§1 中的 `(Φ, κ, t)` 三元組直接對應至：
- `Φ` ↔ `FactorisationSystem.left_class_name` / `Factorisation.left_factor` 類別產生元，
- `κ` ↔ `OrdinalDepth` 康托正規式值，
- `t` ↔ `truncation::Truncation` 紀錄（攜帶 `level: Ordinal`）。

CLI 的 `verum audit --hygiene` 與 `--hygiene-strict` 通道是走訪專案宣告的 AST 走訪器，
會以 `E_HYGIENE_UNFACTORED_SELF` 拒絕未經分解的原始 `self` 參考（獨立於核心內的
`verum_kernel::{factorisation, depth, truncation}` 基元）。

## 8. 延伸閱讀 {#8-further-reading}

- [核心模組對照表](./kernel-module-map.md)——本紀律所用核心模組的完整清冊。
- [可信核心](./trusted-kernel.md)——`K-Refine` 規則及其後設理論。
- [Cubical / HoTT 入門](./cubical-hott.md)——HIT 路徑胞元，亦即
  `(loop_action, ω, base)` 分解的來源。
- [框架公理](./framework-axioms.md)——受公理約束的表層形式如何與衛生檢查互動。
- [反射塔](./reflection-tower.md)——衛生紀律所從屬的基於 MSFS 的後設健全性層。
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
