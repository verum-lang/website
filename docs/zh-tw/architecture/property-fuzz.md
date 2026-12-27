---
sidebar_position: 13
title: "屬性模糊測試"
description: "基於變異與生成的屬性模糊測試，涵蓋標準測試組種子清單。每次迭代挑選一個種子、抽樣 1 至 3 個元素的變異鏈並套用，接著將變異體送入預設核心登錄庫（Slot A / B / C）執行。任何不一致會自動縮減至最小失敗案例；取樣偏差則透過各變異、各種子與鏈長分佈的覆蓋率檢測呈現。"
locale: "zh-tw"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/zh-tw/docs/architecture/property-fuzz"
---

# 屬性模糊測試 {#property-fuzz}

> 狀態：承載關鍵驗證的 CI 閘門。每次釋出執行 500 次模糊測試迭代。出現不一致時會自動縮減為最小失敗案例以供排查；閘門通過時，覆蓋率檢測會揭露任何取樣偏差。

## 快速開始 {#quick-start}

執行一個具有代表性的決定性代數對合性質（`reverse(reverse(xs)) == xs`），展現 Verum 的屬性測試與模糊測試不變量：

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. 為何存在此閘門 {#1-why-this-gate-exists}

標準的 24 組憑證測試集（canonical 24-cert battery）涵蓋了人工設計的表面測試案例 —— 也就是核心作者預期會測試的形狀。然而，兩個核心即使在所有人工設計的憑證上結果一致，仍可能在策展人未曾想到的邊角案例上產生分歧。兩個演算法截然不同的核心卻共用一條快速拒絕路徑，正是典型的盲點：兩者在面對同一族格式錯誤的項（malformed terms）時都會提早拒絕並表現一致，但在面對接近良好型別（near-well-typed）的形狀時卻可能出現細微差異。

**屬性模糊測試** 是長尾測試的互補機制：它取用接受路徑（accept-path）的標準憑證作為 **種子（seeds）**，套用結構化變異（每次迭代 1 至 3 個），並將每個變異體送入所有已登錄的核心中執行。屬性不變量為：

> *對於每個變異體，所有已登錄的核心都必須得出相同的判決（接受或拒絕）。*

意見分歧即為稽核失敗訊號 —— 這正是核心實作存在缺陷的情況。全部 500 次迭代皆純粹在單一處理程序內執行，無須任何外部相依性，使此閘門在 CI 中保持輕量。

此閘門與 [`--differential-kernel`](./three-kernel-differential.md)（透過同一個登錄庫執行 *人工精選* 的標準測試組）以及 [`--differential-lean-checker`](./differential-lean-checker.md)（跨語言 Rust↔Lean 執行人工精選測試組）相輔相成。

## 2. 架構 {#2-architecture}

```
        seed_certificates() (15 個接受路徑標準憑證 +
                             1 個手寫 K-組合子深層種子 = 16 個種子)
                       ↓
     [迭代 N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 從 11 種文法中挑選 1–3 個變異
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (verdicts + shrink reports + coverage)
```

## 3. 種子清單 {#3-seed-roster}

種子集取自 **標準測試組的接受路徑憑證** —— 亦即每個已登錄核心都會接受的 15 個憑證。這與 `--differential-kernel` 共用同一份種子清單：任一閘門中的迴歸測試都能鍛鍊相同的項表面。

另外補充一個手寫種子 —— **K 組合子（K combinator）**（`λA. λB. λa. λ_. a`，型別為 `ΠA. ΠB. Πa. Π_. A`）—— 它具有 4 層綁定器（binder）巢狀深度，比標準測試組中的任何案例都更深。這讓變異鏈有空間觸及淺層標準種子單獨無法產生的新穎結構。

總計：16 個種子。將新的接受路徑憑證加入標準測試組時，它會自動被納入模糊測試的種子清單中。

## 4. 變異文法 {#4-mutation-grammar}

共計 11 種變異涵蓋了核心的關鍵承載邊界：

| 變異 | 作用說明 | 典型效果 |
|------|----------|----------|
| `LiftAllUniverses { delta }` | 對項與型別中所有的 `Universe(level)` 加上 `delta`，並遞迴走訪 `Level::Succ`/`Max` 的 `Concrete` 加數 | 通常保持可型別化（累積性測試） |
| `LiftTermUniversesOnly { delta }` | 僅提升項（term）側的宇宙層級 | 通常破壞型別 —— 兩個核心必須以相同方式拒絕 |
| `LiftClaimedTypeUniversesOnly { delta }` | 僅提升型別（type）側的宇宙層級 | 通常破壞型別 —— 同上 |
| `ReplaceTermWithUniverseZero` | 將項替換為 `Universe(Concrete(0))` | 通常破壞型別 |
| `ReplaceClaimedTypeWithUniverseZero` | 將型別替換為 `Universe(Concrete(0))` | 通常破壞型別 |
| `ReplaceTermWithFreeVariable { idx }` | 將項替換為 `Var(idx)`（在空上下文中為自由變數） | 必須拒絕為 `UnboundVariable` |
| `AppToNonFunction` | 將項包裝為 `App(term, Universe(0))` | 必須拒絕（對非函式進行套用） |
| `WrapTermInExtraLam { domain }` | 將項包裝在額外一層 lambda 之中 | 通常破壞型別（項的型別改變） |
| `SwapTermAndType` | 交換 `term` 與 `claimed_type` 欄位 | 通常破壞型別 |
| `PiDomainToUniverseZero` | 將頂層 Pi 綁定器的定義域替換為 `Universe(0)` | 常破壞主體相容性 |
| `LamDomainToUniverseZero` | 將頂層 Lam 綁定器的定義域替換為 `Universe(0)` | 常破壞型別 |

一條 **變異鏈（mutation chain）** 是依序套用的 1 至 3 個變異。長度超過 3 的變異鏈會趨於飽和（變異不再產生新穎結構），並浪費 CI 運算預算。`MAX_MUTATION_CHAIN_LEN = 3` 即為此常數。

## 5. 決定性與可重現性 {#5-determinism-reproducibility}

虛擬亂數產生器（PRNG）採用以測試活動的 `base_seed` 常數（`0xA174_F022_5EE7_DEAD`）播種的 xorshift64*。不依賴 `rand` crate —— 核心維持極簡的相依性表面。

**相同種子 → 相同變異體序列。** 在 CI 中發現的任何意見分歧，皆可使用記錄下的種子在本機重跑來進行二分定位（bisectable）；稽核報告中確切的 `(iteration, seed_index, chain_tags)` 三元組可唯一識別出失敗的變異體。

## 6. 案例縮減 {#6-shrinking}

當發現意見分歧時，測試架構會 **自動縮減（automatically shrinks）** 變異鏈至最小失敗案例。

演算法：貪婪單元素移除法（greedy 1-element-removal），反覆執行直到達到不動點。在每一步中，嘗試從變異鏈中移除一個變異（遍歷每個位置），並透過登錄庫重新執行。第一個仍能 *維持* 意見分歧的移除結果會成為新的變異鏈；如此反覆迭代。當移除任何單一元素都無法維持意見分歧時便終止。

對於 `MAX_MUTATION_CHAIN_LEN = 3`，每次縮減至多只需呼叫登錄庫 6 次 —— 相較於 CI 執行時間預算，其成本微乎其微。

縮減至空變異鏈屬於最高優先級的缺陷類別：單靠種子本身就產生分歧，意味著核心實作的偏移存在於 *未經變異* 的人工精選測試表面上。此情況會在稽核輸出中獨立標註回報。

## 7. 覆蓋率檢測 {#7-coverage-instrumentation}

每次測試活動都會記錄三個覆蓋率維度：

* **`per_mutation_hits`** —— 每個變異標籤的命中次數。若某個變異在 500 次迭代中命中次數為零，則屬異常警訊（可能是 `sample_mutation` 缺陷或標籤重新命名所致）。
* **`per_seed_hits`** —— 每個種子索引的命中次數。在涵蓋 16 個種子的 500 次迭代測試活動中，每個種子應有約 31 次命中（輪詢排程）。
* **`chain_length_distribution`** —— 所觀測到的變異鏈長度直方圖。索引 `i` 儲存變異鏈長度為 `i+1` 的迭代次數。在 `1..=MAX_MUTATION_CHAIN_LEN` 範圍內的分佈應大致均勻。

當閘門 **通過** 時，這些數據會呈現在純文字格式輸出中 —— 藉此在取樣偏差掩蓋核心缺陷前先行揪出。

## 8. 此閘門旨在捕捉的缺陷 {#8-defects-this-gate-is-designed-to-catch}

此閘門能捕捉到 `--differential-kernel`（人工精選測試組）無法捕捉的缺陷類別：

* **單一核心中錯誤的 de Bruijn 位移（shift）** —— 一種能與自身保持一致、卻與基於閉包（closure-based）的核心產生分歧的位移錯誤。深度提升宇宙層級的變異鏈能充分鍛鍊這類位移連鎖效應。
* **宇宙層級算術的差一錯誤（off-by-one）** —— 每個以 `LiftAllUniverses` 為首的變異鏈都會探測宇宙層級階梯。
* **η-等價性（η-equivalence）偏移** —— `WrapTermInExtraLam` 會產生 η-可歸約式（η-redex）形狀；缺少 η-等價性處理的核心將會產生分歧。
* **被遮蔽綁定器上的代換捕獲（substitution-capture）** —— 串聯的定義域重寫（先 `PiDomainToUniverseZero` 再 `WrapTermInExtraLam`）會建構出變數遮蔽模式。

## 9. 本機執行 {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# JSON 輸出（完整分歧細節 + 覆蓋率矩陣）。
verum audit --differential-kernel-fuzz --format json
```

輸出（節錄 —— 通過閘門時）：

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. CI 整合 {#10-wiring-in-ci}

作為 `verum audit --bundle` 的一部分。無外部相依性 —— 完全以行程內 Rust 執行。

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. 維護 {#11-maintenance}

**新增種子**：將一個接受路徑憑證附加至標準測試組。模糊測試種子清單會自動納入該憑證。

**新增變異**：

1. 在 differential-fuzz 模組的 `Mutation` 列舉中新增一個變體。
2. 實作其 `apply_mutation` 分支。
3. 擴充該變體的穩定診斷標籤。
4. 擴充 `sample_mutation` 以抽樣該變體。
5. 執行 `verum audit --differential-kernel-fuzz`；新的標籤應出現在覆蓋率矩陣中且命中次數大於零。

**排查意見分歧**：

1. 從稽核報告中讀取分歧細節與縮減後的最小變異鏈。
2. 將最小變異鏈套用至 `seed_certificates()[seed_index]` 以重建該變異體。
3. 獨立單步追蹤產生分歧的核心 —— 根據 `crates/verum_kernel/src/proof_tree.rs` 與 `crates/verum_proof/src/proof_checker.rs` 中的型別規則給出錯誤判決的核心即為缺陷所在。
4. 將一個反映該最小變異體的迴歸測試憑證加入標準測試組，使該缺陷不再靜默復發。

## 12. 交叉參考 {#12-cross-references}

- [可信核心](./trusted-kernel.md) —— Slot A。
- [三核心差分驗證](./three-kernel-differential.md) —— 人工精選測試組的姊妹閘門（相同的登錄庫，不同的輸入分佈）。
- [差分 Lean 檢查器](./differential-lean-checker.md) —— 跨語言互補機制。
- [`verum audit` CLI 介面](../tooling/cli.md#kernel-soundness-band-13-gates) —— 完整的稽核旗標對照表。
