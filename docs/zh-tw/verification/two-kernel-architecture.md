---
sidebar_position: 8
title: 差異化核心驗證
description: "直接證明檢查與 NbE 證明檢查、基於清單的原則包裝器，以及跨實作驗證的範圍。"
slug: "/zh-tw/docs/verification/two-kernel-architecture"
locale: "zh-tw"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# 差異化核心驗證 {#differential-kernel-verification}

Verum 的登錄檔會對同一份憑證執行多種驗證機制。直接檢查器與 NbE 檢查器使用不同的演算法。`kernel_v0` 插槽則以額外的清單檢查與元理論原則檢查包裝直接檢查器。這項區分決定了比較結果能夠揭露哪些種類的共通缺陷。

## 快速開始 {#quick-start}

驗證一個 Verum 的置換檢查器與 NbE 檢查器會以相同方式驗證的封閉算術恆等式：

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. 為何需要多個核心？ {#1-why-multiple-kernels}

獨立的實作可能因置換、轉換、型別判定或宇宙處理的缺陷而產生分歧。在有效與無效的憑證上進行比較，能使這類分歧具備可重現性。意見一致並不排除共通規格錯誤、共用輔助函式錯誤，或是未測試到的案例。

比較的單位是受支援片段中的憑證，而非更廣泛的 `verum_kernel` crate 所表示的每一項功能。結果必須標明參與的實作項目，以及它們的檢查是否在選定的限制內完成。

## 2. 可信基礎核心 — 演算法 A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` 檢查一種帶有相依函式、相依對偶、宇宙層級運算式以及具已實作傳輸消去子的內涵式等式型別之 de Bruijn `Term` 語言。它會執行明確的位移／置換與轉換檢查。

封閉的 `Certificate` 包含項（term）與其宣稱的型別。`Certificate::verify` 會在空上下文中檢查宣稱的型別與該項。任意的 SMT、精化、立方（cubical）與框架公理節點並不屬於此語言。請參閱[規則參考](./trusted-kernel.md)。

## 3. NbE 核心 — 演算法 B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` 使用求值正規化（Normalisation by Evaluation，NbE）來檢查相同的項語言。項會求值為值與閉包；引用還原（quotation）則重建正規形式以進行比較。

求值與繫結子（binder）處理的演算法與直接檢查器不同。這些實作共用語法、層級表示法與錯誤型別，包括層級輔助函式。因此，共用宇宙正規化中的缺陷可能會同時影響兩者。「不同演算法」是一項實用的工程屬性，並非對完全實作獨立性的宣稱。

## 4. kernel_v0 清單驗證器 — 演算法 C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` 會執行下列操作：

1. 呼叫直接檢查器 `Certificate::verify`。
2. 檢查啟動清單的解除狀態（discharge-status）原則。
3. 針對設定的上限檢查宣告的元理論需求。
4. 檢查對應的嚴格內建函式分派結果。

此包裝器可偵測清單或原則的偏移。它無法獨立推翻在第一步中已與其共用的錯誤項判定，也不會將 Verum 語言啟動語料庫編譯並執行為一個獨立的證明檢查器。「演算法 C」這個標籤命名的是登錄檔中的一個插槽，而非第三個獨立的轉換實作。

其權威定義可見於 [`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs)。

## 5. 差異化閘道 {#5-the-differential-gate}

從已選取目標二進位檔的 Verum 檢出目錄執行：

```bash
verum audit --differential-kernel --format json
```

該稽核會使用來自 `verum_kernel::canonical_battery` 的標準測試組。登錄檔會回報一致接受、一致拒絕，或伴有參與檢查器診斷訊息的分歧。測試組包含預期應拒絕的案例：接受所有輸入是一種缺陷，而非成功的稽核。

`verum check-proof file.vproof` 使用直接檢查器，不會隱式執行整個登錄檔。需要多重檢查的使用者必須呼叫所選的比較設定檔，並保留其結果。

來自單一檢查器的錯誤可能反映出不支援的輸入、資源限制或原則限制。在斷言另一個檢查器接受了無效定理之前，請先調查具體結果。格式錯誤的憑證與錯誤的數學命題也是不同的宣稱。

## 6. 變異模糊測試層 {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

變異稽核會探索對種子憑證所做的變更，並保留一致性的反例。涵蓋範圍取決於種子語料庫、變異操作與預算。最小化的分歧是實用的迴歸證據；沒有分歧並不代表對演算或其所有實作的窮盡驗證。

若要進行跨語言比較：

```bash
verum audit --differential-lean-checker --format json
```

這會執行以 Lean 撰寫的可執行 Verum 參考檢查器。這不同於在 Lean 中證明該檢查器的健全性，也不同於將每個 Verum 證明匯出為 Lean 自身型別理論中的推導。請參閱[Lean 比較協定](../architecture/differential-lean-checker.md)。

## 7. 活性錨點 — 稽核自身的檢查 {#7-liveness-pin-the-audit-s-own-check}

蓄意永遠接受的檢查器是實用的測試替身：它在拒絕控制組上必須產生分歧。這可確保測試架構確實比較了實際結果。正向控制組則可進一步防止損壞的永遠拒絕實作看起來像是成功通過。

請將這些控制組與生產權威路徑分開。測試替身可用於驗證稽核流程，但絕不可貢獻授權定理的投票。

## 8. 實務上的重要性 {#8-why-this-matters-in-practice}

對理論管理系統而言，比較收據（receipt）會標明產物、檢查它的機制、各自的結果以及任何分歧。它支援精確的迴歸報告與檢查器更新後的重新檢查。[Noesis 設定檔](./knowledge-systems.md)將這份證據與基礎假設及轉譯宣稱分開存放。

這項技術已有先例。Lean 自身的文件即描述了獨立的檢查器實作；Verum 的貢獻必須依其實作的涵蓋範圍與實用整合度來評斷，而非宣稱其他系統缺乏獨立檢查。[Lean 的核心文件](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/)。

## 9. 信任委派 {#9-the-trust-delegation}

每份獲接受的憑證仍取決於選定檢查器的正確性、解碼器與執行環境。比較演算法能降低遭遇某些實作錯誤的風險，但無法消除共用程式碼、編譯器或硬體的相依性，也無法證明形式陳述與預期外部宣稱之間的對應關係。

清單條目與框架引文記錄了額外的假設；它們無法替代缺失的推導。請將證明檢查、假設清冊與編譯保留證據保持區隔。

## 10. 自託管合約 {#10-self-hosting-contract}

自託管檢查器需要以 Verum 撰寫的可執行實作、鎖定的啟動／編譯器路徑，以及針對相同憑證語言的比較測試。其自身的編譯與元理論仍需要明確的信任論證。現有的清單包裝器無法僅透過讀取以 Verum 撰寫的宣告來建立這些屬性。

## 11. 交叉參考 {#11-cross-references}

- [證明項規則](./trusted-kernel.md)
- [核心信任邊界](../architecture/trusted-kernel.md)
- [行程內差異化協定](../architecture/three-kernel-differential.md)
- [外部證明器重播](../architecture/external-prover-verification.md)
- [知識系統驗證設定檔](./knowledge-systems.md)
