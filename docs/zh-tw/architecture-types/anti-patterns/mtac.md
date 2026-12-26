---
sidebar_position: 5
title: "模態時序反模式 (AP-027 .. AP-032)"
description: "MTAC 區段：時序不一致、反事實脆弱性、遺漏伴隨、泛性質違規、幽靈演進、Yoneda 不等價重構。"
slug: "/zh-tw/docs/architecture-types/anti-patterns/mtac"
locale: "zh-tw"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# 模態時序反模式 (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

第 3 區段涵蓋**模態時序架構演算（MTAC）**中的架構缺陷（依規格 §20–§23）。此區段中的模式除了需要 cog `Shape` 之外，還需要額外輸入——具體而言是 [`DiagnosticContext`](../../reference/glossary) 欄位 `temporal_samples`、`counterfactual_pairs`、`refactorings_without_adjoint`、`claimed_universal_property` / `uniqueness_witness`、`declared_evolutions` 與 `yoneda_observer_diff`。

因此，這些模式會在 **bundle** 階段觸發，此時稽核閘道已能存取完整專案以及由稽核測試框架提供的模態時序樣本。

本頁改寫自 `crates/verum_kernel/src/arch_anti_pattern.rs` 中各條目的述詞。關於目錄的整體結構，請參閱[反模式總覽](./overview.md)。關於 MTAC 原語本身，請參閱 [MTAC 架構頁面](../mtac.md)。

---

## AP-027 — TemporalInconsistency {#ap-027}

**嚴重性：** error · **階段：** bundle · **區段：** mtac

**述詞。** `forall (t1, shape1), (t2, shape2) ∈ DiagnosticContext.temporal_samples. shape1.foundation == shape2.foundation`。在每一對取樣時間點（當提供至少兩個樣本時）之間，cog 的基礎必須維持穩定。

**重要性。** MTAC `Always(Φ)` 不變量要求 `Φ` 在每個未來的時間點皆成立。基礎穩定性是此要求在架構上的典型實例：若一個 cog 在 `t₀` 時為 HoTT、在 `t₁` 時為 Cubical，則它跨越了兩個不同的後設理論基礎，任何跨越該時序邊界所引用的定理都會喪失其後設理論強度。

**診斷訊息。**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**補救方法。** 將整條軌跡上的基礎對齊（在各時間樣本間維持單一基礎），或透過 `@arch_corpus(foundation_bridges: [...])` 或 `@framework(bridge_corpus, ...)` 宣告明確的基礎橋接。

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**嚴重性：** warning · **階段：** bundle · **區段：** mtac

**述詞。** `forall pair ∈ DiagnosticContext.counterfactual_pairs. !pair.stability_invariants.is_empty()`。每一組宣告的反事實決策對都必須指定至少一個穩定性不變量，以在基準決策與替代決策之間進行評估。

**重要性。** 反事實脆弱性在架構上相當於以「缺乏反證」來宣稱穩定性：當決策替換附帶空的 `stability_invariants` 清單時，便無法斷言在選擇替代決策時有哪些性質得以存續。

**補救方法。** 在每個 `CounterfactualPair` 上填入 `stability_invariants`（例如 `[ArchProposition.PublicApiUnchanged, ArchProposition.FoundationStable]`），並透過反事實評估器驗證所有列出的不變量在兩種決策下皆成立。

---

## AP-029 — MissedAdjoint {#ap-029}

**嚴重性：** warning · **階段：** bundle · **區段：** mtac

**述詞。** `DiagnosticContext.refactorings_without_adjoint.is_empty()`。每次宣告的重構都必須（透過 [`core.architecture.mtac`](../mtac.md) 中的 `AdjunctionWitness`）宣告其逆向伴隨對。

**重要性。** 重構是函子 `F: Old → New`。沒有右伴隨 `G: New → Old` 的重構便無法還原——架構會因此喪失選擇彈性。每一組典型重構（`Inline ⊣ Extract`、`Specialise ⊣ Generalise`、`Decompose ⊣ Compose`、`Strengthen ⊣ Weaken`）皆為伴隨對；僅宣告其中一半會違反可逆性紀律。

**補救方法。** 在 [`AdjunctionWitness`](../adjunctions) 中為每次重構配對其伴隨對偶（`forward_name`、`backward_name`、`preserved` 與 `gained`），或將該演進明確標記為不可逆（`Reversibility.Irreversible`）。

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**嚴重性：** error · **階段：** bundle · **區段：** mtac

**述詞。** `DiagnosticContext.claimed_universal_property.is_some() ⇒ DiagnosticContext.uniqueness_witness.is_some()`。每一項宣稱的泛性質唯一性都必須附帶見證。

**重要性。** 泛性質宣稱（「這是滿足 X 的唯一 cog」）比存在性宣稱更強；若沒有唯一性見證，該 cog 便無法作為 Yoneda 典型模型。

**補救方法。** 在宣稱泛性質的同時提供 `uniqueness_witness`，或將宣稱弱化為存在性宣稱。

---

## AP-031 — PhantomEvolution {#ap-031}

**嚴重性：** warning · **階段：** bundle · **區段：** mtac

**述詞。** `forall e : ArchEvolution ∈ DiagnosticContext.declared_evolutions. !e.trigger.is_empty() ∧ e.trigger != "never"`。每條宣告的演進路徑都必須帶有具體且可滿足的觸發條件，而非空字串或 `"never"`。

**重要性。** 幽靈演進是指架構*宣告*了一條永遠不會觸發的演進路徑。這會誤導人類審查者與自動化工具，使其以為系統存在升級路徑，但實際上永遠無法抵達該觸發條件。

**補救方法。** 為 `ArchEvolution` 條目提供具體的觸發條件，或移除該演進宣告。

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**嚴重性：** error · **階段：** bundle · **區段：** mtac

**述詞。** `forall (observer, equivalent) ∈ DiagnosticContext.yoneda_observer_diff. equivalent == true`，且（在 AT-3 閉包檢查 `check_yoneda_canonical_roster_complete_v` 下）`yoneda_verdicts_claimed` 中每個宣稱 `equivalent: true` 的判定結果都必須涵蓋全部五位典型觀察者（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）。

**重要性。** 根據架構 Yoneda 原理，當且僅當每位典型觀察者的投影一致時，兩個架構才是 Yoneda 等價的（參閱 [`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)）。若某項重構宣稱 Yoneda 等價，卻改變了任一觀察者的投影——或在檢查中遺漏了典型觀察者——即構成不健全的等價宣稱。

**補救方法。** 更新重構以使全部五位典型觀察者（`observer_full_canonical_roster()`）達成一致，或將該宣稱降級為較弱的結構關係並通知受影響的觀察者。

---

## 另請參閱 {#see-also}

- [反模式目錄總覽](./overview.md) — 包含完整 46 項表格與證明誠實區段（AP-041..AP-046）的索引頁。
- [權能 / 組合核心 (AP-001..AP-010)](./classical.md)
- [邊界 / 生命週期 / 權能本體論 + CVE 表達衛生 (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [MTAC 架構頁面](../mtac.md) — 本區段所擴展的模態時序原語。
- [伴隨](../adjunctions.md) — `AP-029 MissedAdjoint` 的形式化基礎。
- [反事實推理](../counterfactual.md) — `AP-028 CounterfactualBrittleness` 的形式化基礎。
