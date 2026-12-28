---
sidebar_position: 11
title: "程式碼產生認證 — CompCert 風格的已驗證編譯"
description: "針對六個程式碼產生通道（pass）的逐通道核心消解認證，追蹤 Discharged、DischargedByFramework、AdmittedWithIou 與 NotYetAttested 狀態。"
slug: "/zh-tw/docs/verification/codegen-attestation"
locale: "zh-tw"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# 程式碼產生認證 — CompCert 風格的已驗證編譯 {#codegen-attestation-compcert-style-verified-compilation}

`theorem T` 的證明之健全性，僅能延伸至產生執行中二進位檔的**編譯器**所具備的健全性程度。Verum 的驗證管線會將證明送交 `verum_kernel`；程式碼產生管線（VBC → LLVM → 機器碼）則會讓程式通過六個正規通道（pass）。**程式碼產生認證（Codegen attestation）**是一項稽核介面，**逐通道**追蹤該通道的語意保留不變量是否已由核心消解、附帶已公開的 IOU 加以承認，或處於未認證狀態（`NotYetAttested`）。

這項紀律借鏡自 **CompCert**（Leroy 2009），其為每個編譯器階段附加**模擬定理（simulation theorems）**，以證明各階段皆保留可觀測行為。Verum 位於 `verum_kernel::codegen_attestation` 的認證清單記錄了每個通道的不變量、證明義務與消解狀態，讓各通道能個別地從已承認的 IOU 推進至具引用依據的框架證明或核心消解證明。

本頁說明六個通道識別碼、四種認證狀態、`PassAttestation` 記錄與 JSON 綱要，以及稽核閘門。

## 快速開始 {#quick-start}

模擬跨越 Verum 正規程式碼產生通道所記錄的逐通道認證狀態：

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. 六個正規程式碼產生通道 {#1-the-six-canonical-codegen-passes}

Verum 的 AOT 程式碼產生管線依序執行六個正規通道：

```text
   VBC 位元組碼
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  通用暫存器配置不變量
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  線性掃描配置器
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  LLVM IR 最終形態
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  LLVM 黑盒邊界
   └──────────────────────────┘
        ↓
   原生二進位檔
```

`CodegenPassId` 中的每個項目皆攜帶一條**模擬不變量**，斷言該通道保留可觀測行為，並搭配名為 `kernel_<pass_tag>_preserves_semantics` 的核心消解內建函式（intrinsic），以及位於 `core/verify/codegen_soundness/<pass_tag>.vr` 的引用模組。

| 通道 | 標籤 | 實作 | 核心內建函式 |
|------|-----|----------------|------------------|
| VBC Lowering | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA Construction | `ssa_construction` | LLVM `mem2reg`（委派） | `kernel_ssa_construction_preserves_semantics` |
| Register Allocation | `register_allocation` | 通用不變量 | `kernel_register_allocation_preserves_semantics` |
| Linear-Scan Regalloc | `linear_scan_regalloc` | 預設配置器 | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR Emission | `llvm_emission` | AOT 管線末端 | `kernel_llvm_emission_preserves_semantics` |
| Machine-Code Emission | `machine_code_emission` | LLVM 後端（黑盒） | `kernel_machine_code_emission_preserves_semantics` |

`MachineCodeEmission` 邊界屬於**信任轉換（trust transition）**——跨越此點後的工作皆發生於 LLVM 內部，已超出 Verum 的可信運算基（TCB）範圍。因此，此通道的認證是一個**邊界標記**（其承載訊息意指「在此點我們信任 LLVM」），而非內部消解證明。

## 2. 四種認證狀態 {#2-the-four-attestation-statuses}

`AttestationStatus` 是正規 [`DischargeStatus`](./trusted-kernel.md) 列舉的型別別名，與 `kernel_v0` 清單共用——作為所有追蹤健全性消解的 Verum 清單之單一事實來源。

`DischargeStatus` 具備四個建構子：

| 狀態 | 承載資料 | 意義 |
|-------------------------|---------|---------|
| `Discharged` | — | 由核心於內部證明。 |
| `DischargedByFramework` | `{ lemma_path, framework, citation }`——例如 `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`、`framework = "mathlib4"`、`citation = "Mathlib.Computability.Lambda.ChurchRosser"`。 | 由已登錄的上游框架解決。 |
| `AdmittedWithIou` | `{ iou }`——具名但尚未解決之證明義務的識別碼。 | 明確承認的缺口；非稽核潔淨。 |
| `NotYetAttested` | — | 尚未記錄任何認證；僅仰賴程式碼審查信任。 |

| 狀態 | 稽核潔淨 | 意義 |
|--------|:-----------:|---------|
| `Discharged` | 是 | 該通道攜帶一份經**核心消解**的模擬證明。相關證明義務已完成機械化並通過可信基礎的重新檢查。 |
| `DischargedByFramework` | 是 | 該通道的 IOU 已由已登錄框架（CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy）中經過審查的上游證明**解決**。引用三元組 `(lemma_path, framework, citation)` 精確指向審查者可獨立驗證的特定上游構件。**L4 可接受。** |
| `AdmittedWithIou { iou }` | 否 | 該通道以一項**具名但尚未解決**的結構性質 IOU 加以承認。`iou` 承載資料指明缺少的引理——明確揭露缺口，且在缺乏精確指向的上游引用或核心證明前，不符合 L4 要求。 |
| `NotYetAttested` | 否 | 該通道**沒有**認證——僅透過程式碼審查獲得信任。 |

### 2.1 消解生命週期 {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   （無證明）          （具名但尚未         （由具引用依據的          （已證明，
                        解決的 IOU）        上游證明解決）            經核心檢查）
   仰賴程式碼審查      誠實揭露缺少         符合 L4 要求的            承重級
   獲得信任            引理的缺口           信任委派                  CompCert 對等水準
```

每次狀態轉換都會使信任擴張面縮減一個層級。`is_audit_clean()` 述詞會對最右側的兩種狀態回傳 `true`；兩者皆符合稽核閘門判定**潔淨（clean）**的 L4 標準。

`verum_kernel::codegen_attestation::manifest()` 中的每個通道皆帶有 `AdmittedWithIou`，並附帶具體的文獻 IOU（CompCert §5.2、Beringer-Stark 2002 §3、George-Appel 1996 §6、Poletto-Sarkar 1999 §3、Mössenböck-Pfeiffer 2002 §4、Vellvm POPL 2012 §4–5，以及 Wang-Wilke-Leroy POPL 2020 §6）及對應的 `core/verify/codegen_soundness/<tag>.vr` 宣告。要晉升為 `DischargedByFramework`，必須將每項上游引用固定為結構化的 `(lemma_path, framework, citation)` 三元組。

關於 `DischargedByFramework` 項目的具體範例，`kernel_v0` 清單記錄了其六條由框架消解的規則——`K-Pi-Form`、`K-Lam-Intro`、`K-App-Elim`、`K-Beta`、`K-Eta` 與 `K-Sub`——並附有 `mathlib4` / `lean4_stdlib` 引用。請參閱 [kernel_v0](./kernel-v0.md) §7。

## 3. PassAttestation 記錄 {#3-the-passattestation-record}

`verum_kernel::codegen_attestation::manifest()` 中的每筆項目皆為一個 `PassAttestation`，攜帶四個欄位（`kernel_intrinsic` 則透過 `pass.kernel_intrinsic_name()` 衍生並包含於 JSON 稽核報告中）：

| 欄位 | 角色 |
|---------------------|------|
| `pass` | 受認證程式碼產生通道的 `CodegenPassId` 識別碼（`vbc_lowering`、`ssa_construction` 等）。 |
| `semantic_invariant` | 以單行陳述該通道所保留的可觀測行為。 |
| `proof_obligation` | 消解該不變量所需的具體模擬定理或邊界義務。 |
| `status` | 認證狀態（`AttestationStatus`，為 `DischargeStatus` 的別名）。 |

`proof_obligation` 會在稽核報告中逐字陳述形式化模擬目標：

- **VBC Lowering**：對於每個良型別 AST 項 `e` 與求值上下文 `K`，在 VBC 操作語意中 `K[e] ⇓ v` 當且僅當 `lower(K)[lower(e)] ⇓ lower(v)`。
- **SSA Construction**：對於每個被提升為 SSA 值 `v` 的 `alloca` 位置 `a`，受 `a` 之定義存放（store）所支配的載入（load）在 `mem2reg` 之後皆求值為 `store(v)`。
- **Register Allocation**：每個虛擬暫存器的活躍範圍／區間覆蓋在每個程式點皆與輸入資料流一致。

這些不變量與證明義務會原封不動地出現在稽核輸出中，讓稽核人員無需轉譯即可直接檢視。

## 4. 稽核閘門 — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` 會讀取 `verum_kernel::codegen_attestation::manifest()`，交叉檢查每個非待定（non-pending）項目是否同時具有對應的 `core/verify/codegen_soundness/<tag>.vr` 引用檔案與已登錄的 `kernel_<tag>_preserves_semantics` 內建函式分派器，並印出純文字或 JSON 摘要（`--format plain|json`），同時寫出 `target/audit-reports/codegen-attestation.json`（`schema_version: 2`）：

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

JSON 報告記錄了 `schema_version`、`kernel_version`、`pass_count`、`attested_count`、`admitted_count`、`pending_count`、`all_attested_claim_supported`、`vr_citations_missing`、`dispatchers_missing`、`cross_check_passed`，以及完整的逐通道陣列（`pass`、`display_name`、`kernel_intrinsic`、`semantic_invariant`、`proof_obligation`、`status`、`iou`）。缺少 `.vr` 引用或缺少核心分派器皆會導致交叉檢查失敗。

## 5. 信任委派圖 {#5-the-trust-delegation-diagram}

程式碼產生認證層位於核心端的 `theorem T` 證明與執行中的二進位檔**之間**：

```text
   theorem T ─[ 核心重新檢查 ]─────► 證明獲准
                                        │
                                        │ 使用者呼叫 verum build
                                        ▼
   T 所屬程式的 VBC 位元組碼
                │
                │  六個程式碼產生通道，各自攜帶一份
                │  語意保留認證
                ▼
                ┌──────────────────────────────────────┐
                │  Discharged            → 核心證明    │
                │  DischargedByFramework → 具引用證明  │
                │  AdmittedWithIou       → 具名 IOU    │
                │  NotYetAttested        → 僅經審查    │
                └──────────────────────────────────────┘
                │
                ▼
   在操作上滿足 T 的執行中二進位檔
```

當且僅當**每一個**通道皆完成消解時，該二進位檔才是完全經過驗證的。否則，稽核編年史（audit chronicle）會明確記錄缺口——哪些通道已消解、哪些委派給具引用依據的框架、哪些攜帶 IOU，以及哪些僅靠審查——藉此確保信任邊界始終可列舉。

## 6. 實務上的重要性 {#6-why-this-matters-in-practice}

若缺乏程式碼產生認證，「核心承認了 `T`，但 LLVM 可能會誤編譯它」這個缺口對稽核編年史而言是不可見的。即使 `verum verify` 回報成功，（舉例來說）SSA 建構中的一個臭蟲仍可能悄無聲息地產出違反 `T` 的二進位檔。

CompCert 證明了對於一個實用的 C 編譯器，這項缺口可以逐通道進行追蹤與彌合。Verum 將相同的逐通道認證紀律套用於 VBC → LLVM → 機器碼管線。

稽核閘門的角色在於對信任邊界進行明確記帳：閱讀 Verum 所建置二進位檔之編年史的稽核人員，能清楚看見哪些通道擁有已消解的證明、哪些攜帶具名 IOU，以及哪些仰賴程式碼審查。

## 7. 相關機械化稽核閘門 {#7-the-mechanisation-roadmap}

各領域的機械化追蹤位於 `verum_kernel::mechanisation_roadmap` 與 `verum_kernel::codegen_attestation`，透過三個稽核旗標呈現：

- `verum audit --htt-roadmap`——Lurie 高階拓撲斯理論（Higher Topos Theory）機械化覆蓋率表（`Mechanised`、`Partial`、`SkeletonOnly`、`AxiomCited`、`Pending`）。
- `verum audit --ar-roadmap`——Adámek-Rosický 局部可呈現範疇機械化覆蓋率表。
- `verum audit --codegen-attestation`——逐通道程式碼產生認證追蹤器（本閘門）。

## 8. 交互參照 {#8-cross-references}

- [可信核心](./trusted-kernel.md)——程式碼產生認證所建基於的核心消解層。
- [三核心架構](./two-kernel-architecture.md)——核心的差異性檢查。
- [反射塔](./reflection-tower.md)——後設健全性層。
- [健全性閘門](./soundness-gates.md)——述詞層級的形式化。
- [稽核協定](../architecture-types/audit-protocol.md)——完整稽核閘門目錄。
- [架構 → 程式碼產生](../architecture/codegen.md)——實作層級的程式碼產生管線。
- [架構 → VBC 位元組碼](../architecture/vbc-bytecode.md)——`VbcLowering` 的輸入。
