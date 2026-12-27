---
sidebar_position: 11
title: 差異化 Lean 檢查器
description: "Verum 可信基礎核心與獨立 Lean 可執行檔（verum_replay_checker）之間的逐憑證一致性閘道。兩者皆會執行 24 份憑證的標準測試組；每份憑證的判定結果必須一致。三方證明器重播檢查健全性匯出結果的後設理論形狀，而此閘道則檢查操作核心——與獨立重新實作擁有相同的接受／拒絕判定。"
locale: "zh-tw"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/zh-tw/docs/architecture/differential-lean-checker"
---

# 差異化 Lean 檢查器 {#differential-lean-checker}

> 狀態：承重 CI 閘道。每次發佈時，24 份憑證標準測試組都會同時透過可信基礎核心與 Lean ReferenceChecker 執行；只要有任何一份憑證的判定結果不一致，稽核即告失敗。

## 快速開始 {#quick-start}

執行一條有界結合律，讓獨立的證明檢查器在其執行期檢查之外也能一致地完成驗證：

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. 設立此閘道的原因 {#1-why-this-gate-exists}

結構描述稽核會檢查所宣告的規則清冊，並匯出抽象型別判定。Lean 與 Coq 可重播受支援的規則結構描述。Isabelle 檢查結構片段。Agda 則記錄該清冊。[外部證明器驗證](./external-prover-verification.md)

差異化檢查器所問的問題是：原生檢查器與其 Lean 對應實作是否會接受或拒絕同一份憑證。

若任一核心存在未以「後設理論形狀不符」顯現的錯誤——例如錯誤的 de Bruijn 位移、遺漏的 eta 情況、不正確的替換、宇宙算術中差一（off-by-one）的錯誤——這正是後設理論檢查器無法捕捉到的錯誤類型。真正承重的解法，就是**讓同一份憑證同時跑過兩個實作並比較其判定結果**。

這正是 `--differential-lean-checker` 的作用。此設計模式所揭露的代表性錯誤類型，請參閱 [§5](#5-bug-class-this-gate-is-designed-to-catch)。

## 2. 兩個核心 {#2-the-two-kernels}

| 核心 | 實作方式 |
|--------|----------------|
| **可信基礎（Trusted-base）** | 基於 de Bruijn `Term` 演算的核心雙向型別檢查器。為判定的權威來源。 |
| **Lean 參考實作** | 在 Lean 4 中針對結構完全相同的 `Term` ADT 所做的獨立重新實作（`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`）。反映四項經強化的核心不變式：η-完備性、宇宙溢位防護、WHNF 燃料上限，以及宣告型別驗證。 |

這兩個實作是依據同一份型別規則規格（`crates/verum_kernel/src/proof_tree.rs` 與 `crates/verum_proof/src/proof_checker.rs`）分別獨立撰寫的——設計上它們只有在其中一方有錯誤時才會產生歧異。

## 3. 24 份憑證標準測試組 {#3-the-24-cert-canonical-battery}

此測試組（`crates/verum_kernel/src/canonical_battery.rs` 中的 `canonical_battery()`）經過人工精心設計，用以覆蓋每一條承重核心路徑，並作為單一真實來源存放在核心 crate 中：同一批 24 份憑證會同時流經此閘道（Rust↔Lean 跨語言）**以及**同行程內的 N 核心閘道（[三核心差異化](./three-kernel-differential.md)）。只需在一處編輯測試組，兩個閘道就會自動取得新的測試覆蓋範圍。

### 接受路徑憑證（15 份憑證——兩個核心都必須接受） {#accept-path-certificates-15-certs-both-kernels-must-accept}

| 憑證 ID | 項（Term） | 宣告型別 | 測試的核心規則 |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | 最低宇宙層級的 T-Univ |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | 宇宙塔中段的 T-Univ |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | `U(0)` 上的 T-Lam-Intro + T-Var |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | `U(3)` 上的 T-Lam-Intro + T-Var |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | 多型恆等函式（深度 2） |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form（定義域／陪域取 `max`） |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | 宇宙塔頂端邊界 |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + 外層繫結器查找 |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | 較高宇宙層級的 T-Pi-Form |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | `U(0)` 上的恆等箭頭 |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | 深層繫結器查找（深度 3） |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | 透過 β/η 歸約的 T-Conv |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | 巢狀 T-Pi-Form（深度 2） |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | 巢狀 T-Lam-Intro（深度 2） |

### 拒絕路徑憑證（9 份憑證——兩個核心都必須拒絕） {#reject-path-certificates-9-certs-both-kernels-must-reject}

| 憑證 ID | 項（Term） | 宣告型別 | 拒絕原因 |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | 違反 T-Univ（跳過了一個宇宙層級） |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | 空上下文中出現未繫結變數的 T-Var |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | T-Conv 不符（函式被宣告為 `U(0)`） |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | T-App-Elim 定義域不符（`U(5)` 對 `U(0)`） |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | T-App-Elim 套用於非函式 |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | 精確的宇宙後繼者絕不可繞回至 `0` |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | `claimed_type` 驗證：其本身必須是一個型別 |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | 巢狀 T-App-Elim 定義域不符 |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | T-Conv 不符（函式被宣告為 `U(1)`） |

合計：24 份憑證（15 份接受 + 9 份拒絕）。此測試組在迴歸測試下保持封閉——任何針對核心所發現的新缺陷，都會在 `canonical_battery()` 中新增一筆迴歸測試項目。

## 4. 協定流程 {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 筆 CanonicalCert 項目      │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ 可信基礎核心       │           │ 序列化測試組       │
  │                    │           │ → JSON 檔案        │
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ 針對每份憑證執行   │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (Lean exe) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ 執行 Lean exe      │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → JSON 判定結果    │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ 交叉檢查             │
                 │ 逐憑證 ok 欄位       │
                 │ 一致性               │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total: 24, Agreements:   │
               │ 24, Disagreements: 0     │
               └──────────────────────────┘
```

Lean 可執行檔（`verum_replay_checker`）是定義於 `verification/external/lean/lakefile.toml` 的 Lake 目標。Rust 稽核測試架（`crates/verum_cli/src/commands/audit.rs` 中的 `load_differential_battery()`）會按需建置該執行檔（首次建置後即快取），接著以測試組 JSON 路徑作為第一個命令列引數呼叫執行。輸出會從 stdout 讀取、剖析，並與 Rust 的判定結果交叉比對。

判定結果僅比對 `ok : Bool` 欄位——錯誤標籤僅為方便診斷閱讀而儲存，並**不**要求兩個實作之間完全一致（不同的錯誤分類屬於實作選擇，而非正確性宣稱）。

## 5. 此閘道旨在捕捉的錯誤類型 {#5-bug-class-this-gate-is-designed-to-catch}

差異化模式能捕捉唯有兩個結構不同的核心針對相同輸入產生歧異時才會顯現的演算法分歧。迴歸測試組中的一個代表性案例是：宇宙塔頂端邊界。當核心的憑證驗證器推論 `claimed_type` 的種類（kind）時，`Universe(u32::MAX)` 會在計算其後繼者時觸發 `UniverseOverflow`——即使該 `claimed_type` 本身*確實*是宇宙塔頂端的一個有效型別。Lean 的 `Nat` 是無界的，因此單純的 Lean 實作會接受該憑證，而可信基礎核心則會正確地予以拒絕。

Verum 的解決方案：憑證驗證會將來自種類檢查步驟的 `UniverseOverflow` 視為「`claimed_type` 位於宇宙塔頂端——仍然是一個型別」。緊接著針對推論型別與宣告型別所做的定義相等性（definitional-equality）檢查，會在下游捕捉任何真正的型別不符。這份邊界憑證（`defect-2-univ-max-minus-one-ok`）已永久納入迴歸測試組中。

## 通用追蹤憑證 {#general-trace-certificates}

可攜式檢查器支援完整的一階資料型別宣告、自有建構子、相依建構子欄位、索引家族（indexed families）、相依歸納與經檢查的區域定義。索引域構成一個相依望遠鏡（dependent telescope）；建構子結果索引與遞迴欄位索引都必須對照它進行檢查。`verification/certificates/check_indexed_induction.py` 會重播一個通用的索引向量長度定理，並拒絕遭到更動的索引或歸納證據。獨立的 Lean 參考檢查器消費同一份序列化憑證；它不會依據定理名稱或中繼資料來選取證明規則。

`verification/certificates/generate_conservative_refinement.py` 會建構有限執行與觀測保留（observation preservation）的封閉通用證明。這些證明對狀態與動作型別、轉移函式、狀態相依的動作提升與投影進行量化。在每個執行的容許動作上皆要求步驟交換性（step commutation）。結論會保留已造訪的狀態以及明確區分的繼續（continue）、停止（stop）與拒絕（refuse）結果，包含終端與拒絕酬載。觀測保留另額外要求逐點觀測交換性。

請從 Verum 儲存庫根目錄執行驗收檢查：

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

執行器會使用實際的有界原生行程與獨立的 Lean 重播。對照測試會在保留原始形式陳述的同時，更動延續狀態、結果分類、酬載、遞迴容許性與觀測證據。拒絕必須真正抵達證明檢查階段；解碼錯誤或資源預算耗盡不計為成功的負面控制（negative control）。

這些證明屬於條件執行律（conditional execution laws）。它們並不確立學習、搜尋或選取品質、初始提升狀態的普遍可得性，亦不保證特定執行期對轉移與傳遞前提的實作。獨立參考檢查器的一致同意亦不構成對 Rust 檢查器實作正確性的證明。

## 6. 本機執行 {#6-running-locally}

請從 Verum 儲存庫根目錄執行下列指令。`verification/external/lean/lean-toolchain` 選定了確切的 Lean 版本；本機檢查與 CI 請直接沿用該鎖定版本，不要另行維護第二個版本。


```bash
# Default — runs trusted-base kernel + Lean exe, reports per-cert verdicts.
verum audit --differential-lean-checker

# JSON output for machine consumption.  Battery + Rust verdicts
# saved to target/audit-reports/differential-lean/battery.json;
# Lean verdicts and final verdict to stdout.
verum audit --differential-lean-checker --format json
```

先決條件：
- 透過 elan 安裝 Lean 4：<https://leanprover.github.io/get_started/>
- Lake 建置步驟是增量式的：初次建置會編譯 `verum_replay_checker`，後續執行則會重複使用已快取的二進位檔。

## 7. 在 CI 中接線整合 {#7-wiring-in-ci}

此閘道是 `verum audit --bundle`（整合性稽核）的一部分。請連同三方證明器重播一起加入 GitHub Actions 矩陣：

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (required for both gates)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

CI 失敗模式：若有任一憑證判定不一致，測試架會以非零結束碼終止，並印出不一致的憑證 ID 及雙方的判定結果。除錯調查模式如下：

1. 從測試組 JSON 中讀取該憑證的 `term` 與 `claimed_type`。
2. 分別單步執行兩個實作（原生檢查器透過 `cargo test -p verum_proof` 與 `cargo test -p verum_kernel canonical_battery -- --nocapture`；Lean 則透過 `lake env lean` 執行 `ReferenceChecker.lean`）。
3. 依據 `crates/verum_kernel/src/proof_tree.rs` 與 `crates/verum_proof/src/proof_checker.rs` 中型別規則產生*錯誤*判定的那個核心，就是存在錯誤的一方。

## 8. 維護 {#8-maintenance}

**新增憑證**至測試組時：

1. 在 `crates/verum_kernel/src/canonical_battery.rs` 的 `canonical_battery()` 尾端加上一筆 `CanonicalCert::accept(...)` 或 `CanonicalCert::reject(...)` 項目。請使用穩定的 kebab-case ID 以便日後迴歸參照；`crates/verum_cli/src/commands/audit.rs` 中的 `load_differential_battery()` 會直接從此單一真實來源投影取得資料。
2. 執行 `verum audit --differential-lean-checker` 與 `verum audit --differential-kernel`。更新後的測試組必須在合併前達成一致通過。

**發現核心歧異**（亦即閘道失敗）時：

1. 在 `canonical_battery()` 中新增一份最小可重現的失敗迴歸憑證。
2. 修復表現異常的核心，並將該缺陷類別記錄於標準測試組註解與核心單元測試中。
3. 確認該憑證在所有檢查器之間轉為一致通過。

## 9. 交互參照 {#9-cross-references}

- 所產生規則結構描述的適用範圍與假設說明於[外部證明器驗證](./external-prover-verification.md)。
- [可信核心](./trusted-kernel.md) —— 本閘道為其提供多一層差異化複審意見的可信計算基礎（TCB）。
- [`verum audit` CLI 介面](../tooling/cli.md#kernel-soundness-band-13-gates) —— 完整的稽核旗標列表。
