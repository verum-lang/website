---
sidebar_position: 22
title: 立方型別論 / HoTT 目錄
description: "Verum 文件：立方型別論 / HoTT 目錄。"
locale: "zh-tw"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/zh-tw/docs/tooling/cubical"
---

# `verum cubical` — 立方型別論 + HoTT 原語目錄 {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum 是基礎中立（foundation-neutral）的：古典邏輯、立方型別論與 HoTT
皆可在每個語料庫的切換設定下共存。本頁涵蓋立方 / HoTT 層的**具型別原語清單**——
即證明核心所檢查、且證明在需要路徑歸納、傳輸、黏合或單價性（univalence）時所引用的基礎建構塊。

## 快速開始 {#quick-start}

在可執行的模組中，從 `core.math.hott` 建構型別為 `HottPath<T>(x, x)` 的反身性見證（reflexivity witness）`refl(x)`：

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## 心智模型 {#mental-model}

立方型別論以**具型別的路徑**取代命題相等性。在 `A` 中從 `x` 到 `y` 的路徑
是一個型別為 `Path A x y` 的具型別物件。函式以函子方式作用於路徑（`ap`），
路徑可以反轉（`sym`）與合成（`trans`），而通用消去元（`J` / 路徑歸納）
則讓您將任意跨越路徑的動機（motive）化約為自反的情況。

在路徑之上，立方層加入了：

- **傳輸（Transport）**（`transp` / `coe` / `subst`）— 沿著一條型別線移動項。為基礎計算原語。
- **合成（Composition）**（`hcomp` / `comp`）— 填補立方體；使路徑在計算上表現良好的 Kan 纖維性（Kan-fibrancy）結構。
- **黏合（Glue）**（`Glue` / `unglue`）— 沿著某個面貼上部分型別。這是使**單價性具構造性**的原語。
- **單價性（Univalence）**（`ua : Equiv A B → Path U A B`）— 等價的型別即相等（在 `U` 中）。可從 `Glue` 構造性地推導而出。

Verum 將這些原語作為單一的具型別目錄隨附提供；IDE、文件與 CI 皆消費同一份資料。

## 子命令參考 {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

列出每個目錄項目及其單行語意摘要。`--category` 依概念群組篩選；有效值為
`identity`、`path_ops`、`induction`、`transport`、`composition`、`glue`、`universe`。

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

單一原語的完整結構化文件：簽章、語意、標準範例、它所參與的計算規則，
以及穩定的文件錨點。

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

別名：`transport` → `transp`、`ua` → `univalence`、`J` / `path_induction` → `j_rule`、
`coercion` → `coe` 等。未知的名稱會產生非零結束狀態。

### `rules` {#rules}

完整的計算規則清單——目錄中所記錄的每一條化約規則。目錄共記錄了 **32 條標準規則**，
涵蓋恆等（`path-refl`、`path-J`、`path-J-refl-elim`）、路徑運算（`sym-sym-id`、
`sym-refl`、`trans-assoc`、`ap-trans`、`apd-refl`）、傳輸（`transp-const`、
`transp-fill`、`coe-uncurry`、`subst-refl`）、合成（`hcomp-id-when-empty-system`、
`comp-collapses-to-hcomp`）、黏合（`glue-on-true-face`、`glue-on-false-face`、
`glue-equiv`、`unglue-glue`）、等價（`equiv-id`、`equiv-trans`、`equiv-sym`）
以及單價性（`ua-id`、`ua-trans`、`ua-sym`、`ua-unique`）。

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

剖析並驗證 CCHM 面公式（face formula）——驅動 `hcomp` / `comp` / `Glue` 的邊界條件。

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

剖析器接受標準 Unicode 文法（`∧` / `∨` / `⊤` / `⊥`）以及 ASCII 替代寫法
（`/\` / `\/` / `top` / `bot` / `and` / `or`）。優先順序：`∧` 結合度高於 `∨`；
括號可覆寫優先順序。常數：`0` / `1` / `⊤` / `⊥` / `top` / `bot`。

JSON 輸出會提供剖析後的 AST + 標準算繪結果 + 自由變數——適合需要以程式化方式
檢視立方體邊界結構的 IDE 整合工具。

## 17 個標準原語 {#the-17-canonical-primitives}

### 恆等 (3) {#identity-3}

- **`path`** — 具型別相等性。`Path A x y` 是 `A` 中從 `x` 到 `y` 的路徑型別。
- **`path_over`** — 基底路徑上的異質路徑（heterogeneous path）。用於相依函子性。
- **`refl`** — 自反性。`refl A x : Path A x x`。

### 路徑運算 (4) {#path-operations-4}

- **`sym`** — 路徑對稱性。對合（involutive）：`sym (sym p) ≡ p`。
- **`trans`** — 路徑串接。具結合律；左單位元與右單位元皆為 `refl`。
- **`ap`** — 路徑上的函子作用。
- **`apd`** — 相依函子作用。

### 歸納 (1) {#induction-1}

- **`j_rule`**（別名：`j`、`path_induction`）— J 規則。
  路徑歸納；將作用於 `refl` 的消去元化約為基礎情況。

### 傳輸 (3) {#transport-3}

- **`transp`**（別名：`transport`）— 沿著一條型別線傳輸。HoTT 原語。
- **`coe`**（別名：`coercion`）— 跨越一條型別路徑進行強制轉換。可定義為 `transp`。
- **`subst`** — 沿著路徑替換。

### 合成 (2) {#composition-2}

- **`hcomp`** — 同質合成。驅動 Kan 纖維性的 CCHM 原語。
- **`comp`** — 異質合成。`hcomp` 在變動型別線上的推廣。

### 黏合 (2) {#glue-2}

- **`glue`** — 沿著一個面黏合部分型別。實現單價性的關鍵原語。
- **`unglue`** — 黏合項的解構子（destructor）。

### 宇宙 (2) {#universe-2}

- **`equiv`** — 具型別等價的型別。
- **`univalence`**（別名：`ua`）— `Equiv A B → Path U A B`。
  可從 `Glue` 構造性地推導而出。`ua-unique` 強制要求在標準路徑意義下的唯一性。

## 實作邊界 {#implementation-boundaries}

CLI 公開了原語目錄、具名計算規則，以及支援 Unicode 與 ASCII 語法、優先順序、
括號與自由變數追蹤的面公式剖析器。剖析與算繪面公式並不代表認證立方證明。

程式庫使用者可以透過 `verum_verification::cubical` 中的 `FaceFormula::lower_scoped`
檢查明確的維度範疇（dimension scope），並降階（lower）至核心的標準面代數。
未知的維度會在簡化前遭到拒絕。正規化會保留兩個端點面與整個區間之間的區別。

具名核心支援一般的路徑傳輸與相依路徑形成。在完整的邊界與相干性（coherence）
判斷實作完成之前，通用的 `CoreTerm::HComp`、任意的 `CoreTerm::Glue` 與高階歸納消去
會遭到 `verum_kernel::infer` 拒絕；而 `verum_kernel::total_glue` 則針對全面（total faces）
與有限部分覆蓋（finite partial covers）提供了衍生的嚴格同構黏合規則
（`TotalGlue`、`PartialGlue`、`GlueCover`）。目錄中的數學規則描述的是完整的立方運算；
它們並非證明每一項運算在一般情況下皆已實作。請參閱
[立方證明邊界](/zh-tw/docs/verification/cubical-hott#computational-univalence)。

## CI 用法 {#ci-usage}

釘選目錄形狀，使未來任何新增或移除原語卻未同步更新下游消費端的提交都會失敗：

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## 交叉參考 {#cross-references}

- **[策略目錄](/zh-tw/docs/tooling/tactic-catalogue)** — 驅動證明主體的
  組合子介面；立方原語是策略所操作的核心層級運算。
- **[驗證 → cubical-hott](/zh-tw/docs/verification/cubical-hott)**
  — 驗證端的整合：立方原語如何參與 `@verify(formal)`。
- **[自動論文產生器](/zh-tw/docs/tooling/auto-paper)** — 每個原語的
  `doc_anchor` 都會在算繪論文時被使用，以產生穩定的跨格式超連結。
