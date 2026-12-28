---
sidebar_position: 12
title: "三核心差分驗證"
description: "針對標準 24 份憑證測試集的 N 路一致性閘門：Slot A（proof_checker 雙向型別檢查 + WHNF）、Slot B（proof_checker_nbe 正規化求值）、Slot C（kernel_v0 清單驅動驗證器）。逐一比對兩種項檢查演算法與直接檢查器原則包裝器的憑證判決；一旦出現歧見即判定稽核失敗。"
locale: "zh-tw"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "a1dd892da0c354b9"
slug: "/zh-tw/docs/architecture/three-kernel-differential"
---

# 三核心差分驗證 {#three-kernel-differential}

> 狀態：承載關鍵責任的 CI 閘門。每次發布皆透過三個已註冊的處理程序內驗證槽（verification slot）執行 24 份憑證的標準測試集；兩兩之間的判決歧見會導致稽核失敗。

## 快速開始 {#quick-start}

驗證一個簡潔的分配律算術恆等式，讓三個差分核心都能一致地完成檢查：

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. 為何設立此閘門 {#1-why-this-gate-exists}

核心結構定義（schema）稽核盤點了 38 條規則。外部重播則檢查各個選定證明器所編碼的子集。[外部證明器驗證](./external-prover-verification.md)

差分 Lean 檢查器閘門負責**跨語言比對執行期核心判決與獨立的 Lean 重新實作**（[differential-lean-checker](./differential-lean-checker.md)）。

上述兩者皆未檢查這個問題：

> *多個處理程序內的核心實作彼此之間是否一致？*

可信基礎（`crates/verum_proof/src/proof_checker.rs`，由 `verum_kernel` 重新匯出，見[核心信任邊界](./trusted-kernel.md)）執行帶有明確替換（explicit substitution）與 WHNF 的雙向型別檢查。登錄庫中同時包含另外兩個驗證槽：

* **`proof_checker_nbe.rs`**（`crates/verum_proof/src/proof_checker_nbe.rs`）——正規化求值（Normalisation by Evaluation）。採用基於閉包（closure）的語意求值加上層級索引引述（level-indexed quote）。演算法不同，但輸入/輸出關係相同。
* **`kernel_v0` 清單驗證器**——錨定於可信基礎的結構判決，接著執行**正交的**後設健全性（meta-soundness）檢查：每條 `kernel_v0` 規則皆須通過稽核淨化檢驗、後設健全性足跡必須落在 `ZFC + 2 strongly-inaccessibles` 範圍內，且每條規則對應的嚴格內建函式皆須透過標準登錄庫正向分派。

Slot B 因求值演算法不同，能揭露 Slot A 中的項檢查（term-checking）缺陷。Slot C 則呼叫 Slot A 再加上原則檢查，因此會共用該次呼叫所產生的任何項判決。三槽之間的一致因此並不構成三個彼此獨立的推導；且兩種項演算法亦共用語法與宇宙層級（universe-level）輔助函式。

關於此設計旨在浮現的代表性錯誤類型，請參閱 [§4](#4-bug-class-this-gate-is-designed-to-catch)。

## 2. 三個核心 {#2-the-three-kernels}

| 槽位 | 演算法 |
|------|--------|
| **A** | 帶有明確替換 + WHNF 的雙向型別檢查（`proof_checker.rs`）。此為可信基礎。 |
| **B** | 採用閉包 + 層級索引引述的正規化求值（`proof_checker_nbe.rs`）。在結構上與 Slot A 相異。 |
| **C** | 清單驅動的後設健全性驗證器（`kernel_v0`）。錨定於 Slot A 的結構判決，隨後走訪啟動期規則登錄庫，斷言稽核純淨性 + 後設健全性足跡 + 嚴格內建函式分派。 |

預設的 `KernelRegistry` 會註冊全部三者。任何新的驗證槽必須先明定其演算系統、信任相依性與終止行為，方能有意義地加入比較。

## 3. 標準測試集 {#3-the-canonical-battery}

單一的 24 份憑證庫——標準測試集登錄庫（canonical-battery registry）——是**所有**核心差分稽核的唯一真實來源。本閘門與 `--differential-lean-checker` 皆取用此庫：前者將其送入 Slot A / B / C，後者則送入 Rust 核心 + Lean ReferenceChecker 執行檔。一份測試集、兩道閘門、互補涵蓋。

測試集涵蓋以下項目：

| 區段 | 憑證 ID | 測試的核心規則 |
|------|---------|----------------|
| 宇宙形成 | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + 宇宙塔頂端邊界 |
| 變數查詢 | `var0-empty-ctx-fails` | T-Var（反向測試） |
| 恆等函式 | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| 多型恆等函式 | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var（深度 2） |
| Pi 型別形成 | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| 函式套用 | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| 宇宙溢位邊界 | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | 拒絕 `Universe(u32::MAX)` + 塔頂逃生口 |
| 宣稱型別驗證 | `defect-4-claimed-is-value` | `claimed_type` 本身必須為型別 |
| 常數函式 | `const-fn` | T-Lam-Intro 深度 2 |
| 深層繫結器 | `deep-var` | T-Var 深度 3 |
| η-歸約項 | `eta-via-id-application` | 經由 η 的 T-Conv |
| 型別不符 | `id-claimed-as-universe` | T-Conv（反向測試） |

總計：24 份憑證。新增條目即會為每個核心釘選一條迴歸測試——該憑證會自動流經 Slot A / B / C 以及 Lean ReferenceChecker。

## 4. 此閘門旨在捕捉的錯誤類型 {#4-bug-class-this-gate-is-designed-to-catch}

差分模式能捕捉唯有在兩個結構相異的核心對同一輸入產生歧見時才會顯現的演算法錯誤。此閘門曾捕捉到的兩個代表性案例如下：

1. **宇宙塔頂端溢位。** NbE 核心（Slot B）接受了 `Universe(u32::MAX) : Universe(0)`，因為其 `Term::Universe(n)` 分支使用了樸素的 `n + 1` 算術，在 release 建置中溢位回繞為 0——而雙向核心（Slot A）則正確拒絕。兩個核心現已統一改道經由 `Level::checked_succ`，當具體載體觸及 `u32::MAX` 時回傳 `None`（→ `UniverseOverflow`）。符號載體（`Var`/`Succ`/`Max`）則是無界的，因此依建構即不可能溢位。

2. **對非函式頭端（head）進行套用。** NbE 核心接受了 `App(Universe(MAX-1), x) ≡ Universe(MAX-1)`，因為 `apply_value` 的回退路徑靜默丟棄了該套用。Slot A 透過 `NotAFunction` 予以拒絕；Slot B 的靜默坍縮則造成了錯誤接受（false accept）。修復方式為引入 `Neutral::NStuck(Arc<Value>)`：非函式頭端會包裝為 `NApp(NStuck(f), x)`，使 `def_eq` 能從結構上看見該套用，絕不將 `App(stuck, x)` 等同於裸 `stuck`。同一閘門現亦對非標準審視項（scrutinee）上的 `Fst`/`Snd` 與 `J(_, _, scrutinee)` 進行包裝。

在這兩個案例中，錯誤若未經此閘門，都會在 NbE 的 release 建置中靜默流出。差分閘門在首次針對標準測試集執行時即捕捉到它們；這兩個邊界情況現皆已釘選為迴歸測試與屬性模糊測試（property-fuzz）不變量。

## 5. 本機執行方式 {#5-running-locally}

```bash
# 預設 — 執行全部三個核心，印出逐憑證判決矩陣。
verum audit --differential-kernel

# 供機器讀取的 JSON 輸出。報告寫入至
# target/audit-reports/differential-kernel.json。
verum audit --differential-kernel --format json
```

無需外部相依性——全部三個核心皆在 Rust 處理程序內執行。

## 6. CI 串接設定 {#6-wiring-in-ci}

屬於 `verum audit --bundle`（傘狀稽核）的一部分。

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

CI 失敗模式：報告會列舉每一份出現歧見的憑證，以及哪些核心接受、哪些核心拒絕。除錯調查步驟：

1. 從 `crates/verum_kernel/src/canonical_battery.rs` 讀取該憑證的 `term` 與 `claimed_type`。
2. 獨立單步追蹤發生歧見的核心。每個核心各自擁有 `verify` 進入點；標記出失敗的歸約步驟。
3. 依據 `crates/verum_kernel/src/proof_tree.rs` 與 `crates/verum_proof/src/proof_checker.rs` 中的型別規則，產生*錯誤*判決的那個核心即存在錯誤。

## 7. 維護規範 {#7-maintenance}

當**新增憑證**至標準測試集時：

1. 將一個 `CanonicalCert::accept(id, term, claimed_type)`（或 `::reject(...)`）附加到 `crates/verum_kernel/src/canonical_battery.rs` 中的 `canonical_battery()`。每份憑證皆透過 `expected_outcome: ReplayOutcome` 欄位（`ReplayOutcome::Accepted`、`ReplayOutcome::Rejected` 等）攜帶其預期結果，因此無需額外維護平行的判決對照表。
2. 在合併前執行 `verum audit --differential-kernel` 與 `verum audit --differential-lean-checker`。兩道閘門皆須達成一致共識，且各核心的健全性測試必須與 `cert.expected_outcome` 相符。

當**發現核心歧見**時：

1. 檢視報告以確認是*哪一個*槽位出現歧見。
2. 將 Slot A 的判決對照型別規則進行交叉核對——Slot A 是可信基礎，因此除非型別規則本身有所變更，否則應以它為準。
3. 修正行為異常的槽位，並將該缺陷類別記錄於標準測試集註解與核心單元測試中。
4. 確認歧見已轉為一致通過。

## 8. 交叉參考 {#8-cross-references}

- [可信核心](./trusted-kernel.md) — Slot A。
- [差分 Lean 檢查器](./differential-lean-checker.md) — 跨語言互補檢查（可信基礎核心 ↔ Lean ReferenceChecker 對同一標準測試集進行驗證）。
- 關於已匯出規則結構定義的各後端涵蓋範圍，請參閱[外部證明器驗證](./external-prover-verification.md)。
- [`verum audit` CLI 介面](../tooling/cli.md#kernel-soundness-band-13-gates) — 完整稽核旗標一覽表。
