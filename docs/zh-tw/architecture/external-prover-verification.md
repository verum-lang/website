---
sidebar_position: 10
title: 外部證明器驗證
description: "匯出核心規則結構描述的適用範圍、假設與後端涵蓋範圍。"
locale: "zh-tw"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/zh-tw/docs/architecture/external-prover-verification"
---

# 外部證明器驗證 {#external-prover-verification}

Verum 會匯出一組抽象型別判斷（typing judgment）供外部審查。Lean 與 Coq
可透過套用該判斷的對應建構子，檢查規則的結論是否由其陳述的前提推導而出。例如，函式套用規則會取得「函式具備相依函式型別」以及「其引數具備定義域型別」的證據，並推論出該套用運算的型別為將引數代入綁定變數後的陪定義域。

此結果僅針對匯出檔案中所定義的型別系統。若要證明 Rust 實作確實檢查了這些前提，需要對可執行檢查器建立對應性證明；而將該判斷與 Verum 原始碼關聯起來，亦需為語法剖析與詳述（elaboration）提供正當性證明。[驗證管線](./verification-pipeline.md)

## 快速開始 {#quick-start}

在執行外部證明器稽核測試組之前，先透過 Verum 的 SMT 管線在本機驗證一項健全的單調性命題：

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## 規則涵蓋範圍 {#rule-coverage}

位於 `core/verify/kernel_soundness/` 的 Rust 規則登錄表與 Verum 清單共描述了 38 個規則識別碼。

| 清單狀態 | 規則數 | 含義 |
|---|---:|---|
| `Proved` | 21 | Lean 與 Coq 模型皆具備從宣告規則之前提推導至結論的局部推導證明。 |
| `UnverifiedFrameworkReference` | 7 | 結構規則具備局部結構描述推導與獨立引文；所引用結果的適用性尚未經過驗證。 |
| `Unsupported` | 5 | 可執行核心拒絕該操作，或無規則授權所陳述的推論；匯出時省略該推論規則。 |
| `ModelUnavailable` | 5 | 原生檢查需要模型中欠缺的資訊；匯出時省略該推論規則。 |
| `Admitted` | 0 | 匯出器會記錄未解義務的原因，並省略其定理。 |

該七項參考對應於相依函式形成（formation）、lambda 引入、函式套用、相依對偶型別形成、配對（pairing），以及兩個投影（projection）運算。相關的 Lean 與 Coq 規則引理皆使用局部建構子；列出這些引理相依項目的證明檢查器可看見其所使用的宣告。框架識別碼與書目引文可於信任報告中查閱。[框架公理](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

五項 `Unsupported` 項目各自對應不同的拒絕原因。

| 規則 | 省略原因 |
|---|---|
| `K_HComp`、`K_Glue` | 原生檢查器因邊界與一致性檢查尚未實作而拒絕合成（composition）與黏合（gluing）。 |
| `K_Smt` | 不透明的求解器封裝未提供經檢查的重構結果。即使核心辨識該求解器標籤，仍會予以拒絕。 |
| `K_Eps_Mu`、`K_Round_Trip` | 沒有任何原生規則授權將任意型別從執行階段轉移至表達階段，或僅依據往返（round-trip）宣稱便指派復原後的型別。 |

針對 `ModelUnavailable`，此區別可在原生進入點直接觀察到。公理參考會從公理登錄表取得其型別；歸納型別形成需要宣告登錄表與參數檢查；正性（positivity）需要分析建構子引數，而消去（elimination）則需依據已登錄的宣告檢查各分支。Omega 精化形成會檢查模態深度的序數上界。模型目前缺乏針對 `K_FwAx`、`K_Inductive`、`K_Pos`、`K_Elim` 與 `K_Refine_Omega` 的這類判斷。省略推論規則仍允許匯出器描述該操作的項語法（term syntax）。

## 各後端檢查內容 {#what-each-backend-checks}

| 後端 | 涵蓋範圍 |
|---|---|
| Lean 4 | 將支援的結構描述編碼為歸納的 `Typing` 關係。逐條規則的引理皆套用其建構子。 |
| Coq / Rocq | 將支援的結構描述編碼為歸納的 `Typing` 關係，並檢查對應引理的建構子證明。 |
| Isabelle/HOL | 檢查變數、宇宙（universe）、相依函式與相依對偶的九條結構規則；其證明涵蓋範圍止於該片段。 |
| Cubical Agda | 呈現規則清單並記錄引文與省略項目，未提供逐條規則的型別證明。 |

在精化引入中，宣告的前提包含針對所提出值進行實例化後的述詞見證（witness）；在商型別（quotient）消去中，前提包含案例函式尊重該關係的證據；在模態合取中，每個元件皆具備型別前提且結論具備種類（sort）`Prop`。代換（substitution）的健全性、這些前提與 Rust 實作的對應性，以及完整演算系統的一致性，均屬於獨立的後設理論（metatheoretic）義務。

## 執行稽核 {#running-the-audits}

在 Verum 的原始碼檢出環境中，將 Verum CLI 加入 `PATH` 後，於 `core/` 專案目錄執行下列指令。第一條指令會回報宣告的涵蓋範圍，並在 `target/audit-reports/kernel-soundness/` 下產生 Lean 與 Coq 檔案。其 JSON 中的 `backend_models` 項目會針對全部 38 條目錄規則統計型別結構描述的推導數量：Lean 與 Coq 各涵蓋 28 條，Isabelle 涵蓋 9 條，Agda 涵蓋 0 條。權威欄位會顯示 `external_replay: "not_run"` 與 `implementation_correspondence: "not_established"`。第二條指令則會列出分類、引文與省略原因。

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` 會在 `target/audit-reports/kernel-soundness/` 下重新產生 Lean（`KernelSoundness.lean`）、Coq（`kernel_soundness.v`）與 Isabelle（`KernelSoundness.thy`）檔案，接著分別透過 `lake build` 呼叫 Lean、透過 `coqc` 呼叫 Coq，以及透過 `isabelle build` 呼叫 Isabelle。`--backend` 接受 `lean`、`coq`、`isabelle` 或 `all`，預設會執行全部三個可重播的後端。搭配 `--format json` 時，驅動程式還會寫出 `target/audit-reports/kernel-soundness/external-prover-replay.json`。請安裝 `verification/external/lean/lean-toolchain` 中指定的 Lean 版本。位於 `verification/external/agda/KernelSoundness.agda` 的 Agda 清單不屬於此 CLI 重播流程的範圍。

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| JSON 重播判定 | 解讀方式 |
|---|---|
| `SchemaElaborated` | 工具已在目標的定義與假設下接受所產生的結構描述。 |
| `IouOnly` | 重播驅動程式回報了明確的承認標記（admission marker）。 |
| `HardError` | 重播失敗；報告中包含診斷輸出。 |
| `NotAvailable` | 找不到所選的工具或其專案。搭配 `--strict` 時會導致指令失敗。 |

JSON 摘要會區分 `execution_passes` 與 `schema_elaboration_complete`。例如，缺少某個證明器可能僅屬建議性質，但同時會使詳述狀態維持未完成。請將範圍欄位與程序執行結果一併解讀。驅動程式亦會回報 `axiom_dependencies: "not_inspected"` 與 `implementation_correspondence: "not_established"`。

若要在同一組憑證上比較可執行決策，請使用差異化檢查器。它會針對測試集中每一筆輸入，比對 Rust 與 Lean 的接受或拒絕結果；其結論僅適用於實際受測的憑證。[差異化 Lean 檢查器](./differential-lean-checker.md)
