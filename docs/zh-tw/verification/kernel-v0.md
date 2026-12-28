---
sidebar_position: 6
title: "kernel_v0——Verum 的啟動後設理論"
description: "Verum 端的啟動規則描述、規則清單，以及稽核政策與可執行自舉檢查器之間的邊界。"
slug: "/zh-tw/docs/verification/kernel-v0"
locale: "zh-tw"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0`——Verum 的啟動後設理論 {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` 是主機實作之可信基礎證明項檢查器在 **Verum 語言端**的鏡像。它位於 `core/verify/kernel_v0/`，並提供一份可人工稽核的 10 條規則描述，供啟動清單及其稽核使用。它的存在並不能確立其他每一條核心規則，也不代表已具備自舉（self-hosted）的檢查實作。

其架構目標是實現一個具備可驗證啟動鏈的可執行 Verum 檢查器。目前的註冊表插槽是一個 Rust 包裝器：它會呼叫直接檢查器，接著檢視規則清單與政策。要達成真正的自舉，還需要額外的實作以及編譯信任論證。

關於分層的三規則階層架構，請參閱[可信核心](./trusted-kernel.md)。關於三核心差異測試——包含將 `kernel_v0` 作為第三個演算法插槽——請參閱[三核心架構](./two-kernel-architecture.md)。

## 快速開始 {#quick-start}

驗證一個在核心信任邊界下可乾淨通過檢查的最小保序引理：

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. 架構概觀 {#1-the-architectural-picture}

```text
Verum 端規則描述 → 啟動清單與引用
                                           ↓
.vproof → 直接執行 Certificate::verify → 清單／政策檢查
                                           ↓
                              kernel_v0 註冊表插槽裁決
```

此清單會將規則分類為「結構已清償」、歸屬於特定框架，或帶有未清償的義務。空的未清償 IOU 列表只是該分類下的一項屬性；它並不意味著每一個被引用的結果都已作為區域證明進行過證明重播，也不代表實作的健全性可由該列表推導出來。

## 2. 10 條最小規則 {#2-the-10-minimal-rules}

| 規則 | 檔案 | 狀態 | 說明 |
|------|------|--------|-------------|
| K-Var | `rules/k_var.vr` | Proved | 環境中的變數查詢：`Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)`——宇宙分層，對層級運算式（`Concrete`/`Var`/`Succ`/`Max`）具多型性 |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Π-型別形成：`(A:U(n)) → (B:U(m))` 位於 `U(max(n,m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | λ 引入：在繫結子（binder）下主體的型別給出 Π 型別 |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | 應用消去＋替換 |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | β-規約 `(λx.M) N ⤳ M[N/x]` 保持型別不變 |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | 當 `x ∉ FV(f)` 時的 η-等價 `λx.(f x) ≡ f` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | 子型別化（宇宙累積性） |
| K-FwAx | `rules/k_fwax.vr` | Proved | 感知基礎理論的公理准入（僅限 Prop） |
| K-Pos | `rules/k_pos.vr` | Proved | 正性檢查（Berardi 1998——非正性 ⇒ ⊥） |

這十條規則的啟動清單使用其自有的 `DischargeStatus`。它將四條規則分類為結構已清償，並將六條分類為 `DischargedByFramework`。該標籤僅記錄了一項引用。獨立的核心規則結構清單則針對未驗證的引用使用 `UnverifiedFrameworkReference`，並明確追蹤缺少的模型判斷。[框架公理](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

稽核閘道 `verum audit --kernel-v0-roster` 會走訪此清單，並確認每條規則都擁有對應的 `.vr` 檔案。清單與檔案系統之間的漂移會導致建置失敗。

## 3. 可信基礎——稽核人員檢閱的內容 {#3-trust-base-what-the-auditor-reads}

可信基礎精簡到足以讓稽核人員從頭到尾完整閱讀：

| 元件 | 信任貢獻 |
|---|---|
| `proof_checker` 模組 | 擴展 CoC 檢查器（具宇宙多型的 Π/Σ/Id、一階索引歸納型別以及透明區域定義）——17 條規則，雙向 `infer` + `check` |
| `kernel_v0/` Verum 原始碼 | 可人工稽核的 10 條規則鏡像；每條規則對應一個檔案，加上健全性引理 |
| 清單驗證器 | 結構型別檢查 + 清單稽核潔淨度 + 後設健全性足跡 + 逐規則嚴格內建函式分派 |

Verum 端的描述讓判斷與義務得以在語言內部被檢視。要達成完整的自舉宣稱，還需要實際執行該檢查器、透過其編譯器保持語意不變，以及一條明確的啟動信任鏈。僅僅更換實作語言並不能清償這些義務。

## 4. 差異核心的角色 {#4-the-differential-kernel-role}

`kernel_v0` 是 `verum audit --differential-kernel` 中的**第三個插槽**：

| 插槽 | 實作 | 狀態 |
|------|----------------|--------|
| 1 | `proof_checker`（演算法 A——雙向檢查 + WHNF） | 啟用中 |
| 2 | `proof_checker_nbe`（演算法 B——NbE） | 啟用中 |
| 3 | `KernelV0Kernel`（演算法 C——取用 Verum 原始碼 `kernel_v0/` 清單的清單驅動驗證器） | 啟用中 |

差異閘道的不變量隨之強化：每個憑證都會在所選的註冊表插槽之間進行比較。第三個插槽依賴於第一個插槽；若出現不一致，則必須同時檢視項檢查與政策結果。

## 5. 檔案配置 {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← 架構概觀
├── mod.vr                    ← 模組彙整器
├── core_term.vr              ← CoreTerm 歸納型別（鏡像 proof_checker::Term）
├── context.vr                ← Context（de Bruijn 索引的型別堆疊）
├── judgment.vr               ← Γ ⊢ t : T 判斷（良型別性）
├── soundness.vr              ← 頂層健全性引理
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← 引理概觀
    ├── mod.vr                ← 引理彙整器
    ├── beta.vr               ← β-匯流性（Newman 引理）
    ├── eta.vr                ← η-匯流性
    ├── sub.vr                ← 子型別化的自反性／遞移性
    ├── subst.vr              ← 替換引理
    └── cartesian.vr          ← 環境的笛卡兒閉性
```

每個檔案都是便於人工閱讀的 Verum 原始碼。

## 6. 逐條規則的詳盡程度——`K-Var` 實作範例 {#6-per-rule-verbosity-k-var-worked-example}

代表性檔案（`rules/k_var.vr`）提供以下內容：

- 判斷：針對良構環境的 `Γ ⊢ Var(n) : Γ[n]`。
- Verum 編碼 `introduce_var`（定義於 `judgment.vr` 並由 `rules/k_var.vr` 重新匯出），傳回 `Maybe<Derivation>`——當查詢成功時傳回變數推導，否則傳回 `None`。
- 算術索引邊界健全性定理 `k_var_sound`（`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`），標註有 `@verify(formal)` 與 `@kernel_discharge("kernel_var_strict")`，並透過 `proof by auto;` 清償。

10 個規則檔案皆採用相同的結構——判斷 + 編碼 + 引理 + 清償或待證條目（admit）。稽核人員無須依賴外部程式庫即可從頭到尾完整閱讀該檔案。

## 7. 檢視啟動清冊 {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json` 會列出每個清單條目的規則名稱、引理符號、原始檔案與啟動狀態。分類為 `discharged_by_framework` 的列還會包含區域引理路徑、框架識別符與上游引用。此稽核會將清冊與原始檔案進行比對；要驗證所引用的證明及其與啟動規則的對應關係，則需要額外的獨立證據。

## 8. 為何需要獨立的 Verum 端鏡像 {#8-why-a-separate-verum-side-mirror}

此鏡像揭露了預期的判斷、它們之間的相依性及其在原始碼層級的呈現形式。它支援清單漂移檢查，並為未來可執行的 Verum 檢查器提供介面。

現有的差異閘道會比較直接演算法與 NbE 演算法；其啟動插槽會在重用直接裁決的同時，額外對鏡像的清單執行檢查。這是一項具有明確邊界的實用稽核基礎設施，但並不能作為第二套實作已經在 Verum 中運行的證據。

## 9. 交叉參考 {#9-cross-references}

- [可信核心](./trusted-kernel.md)——三層規則架構。
- [三核心架構](./two-kernel-architecture.md)——差異比較層，其中 `kernel_v0` 註冊為第三個演算法插槽（演算法 C）。
- [反射塔](./reflection-tower.md)——位於各核心之上的後設健全性層。
- [健全性閘道](./soundness-gates.md)——述詞層級的形式化。
- [稽核協定](../architecture-types/audit-protocol.md)——`--kernel-v0-roster` 與 `--soundness-iou` 閘道。
