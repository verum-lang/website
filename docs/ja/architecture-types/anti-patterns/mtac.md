---
sidebar_position: 5
title: "様相・時相アンチパターン（AP-027 .. AP-032）"
description: "MTAC バンド: 時相的不整合、反事実的脆弱性、随伴の欠落、普遍性違反、幻影的進化、米田非同値リファクタリング。"
slug: "/ja/docs/architecture-types/anti-patterns/mtac"
locale: "ja"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# 様相・時相アンチパターン（AP-027 .. AP-032） {#modal-temporal-anti-patterns-ap-027-ap-032}

バンド 3 では、**様相・時相アーキテクチャ計算（modal-temporal architectural calculus）**（仕様 §20–§23 に準拠）におけるアーキテクチャ上の欠陥を扱います。このバンドのパターンは cog の `Shape` に加えて追加の入力を必要とします — 具体的には [`DiagnosticContext`](../../reference/glossary) のフィールドである `temporal_samples`、`counterfactual_pairs`、`refactorings_without_adjoint`、`claimed_universal_property` / `uniqueness_witness`、`declared_evolutions`、および `yoneda_observer_diff` です。

したがって、これらのパターンは監査ゲートがプロジェクト全体と監査ハーネスによって供給される様相・時相サンプルの両方にアクセスできる **bundle** フェーズで発火します。

本ページでは、`crates/verum_kernel/src/arch_anti_pattern.rs` から各エントリの述語を言い換えて説明します。カタログの全体構造については[アンチパターン概要](./overview.md)を、MTAC プリミティブ自体については [MTAC アーキテクチャページ](../mtac.md)を参照してください。

---

## AP-027 — TemporalInconsistency {#ap-027}

**重大度:** エラー · **フェーズ:** bundle · **バンド:** mtac

**述語.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`。（少なくとも 2 つのサンプルが提供されている場合）サンプリングされたすべての時点の組にわたって、cog の基盤は安定していなければなりません。

**重要な理由.** MTAC の `Always(Φ)` 不変条件は、未来のすべての時点において `Φ` が成り立つことを要求します。基盤の安定性はアーキテクチャにおけるその典型例です。`t₀` 時点で HoTT であり `t₁` 時点で Cubical である cog は 2 つの異なるメタ理論的基盤を持っており、時相境界を跨いで引用された定理はすべてそのメタ理論的強度を失います。

**診断メッセージ.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**是正策.** 軌跡全体で基盤を揃える（すべての時点サンプルで 1 つの基盤を維持する）か、`@arch_corpus(foundation_bridges: [...])` または `@framework(bridge_corpus, ...)` を介して明示的な基盤ブリッジを宣言します。

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**重大度:** 警告 · **フェーズ:** bundle · **バンド:** mtac

**述語.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`。宣言されたすべての反事実決定ペアは、ベース決定と代替決定の双方にわたって評価される安定性不変条件を少なくとも 1 つ指定しなければなりません。

**重要な理由.** 反事実的脆弱性は、証拠の不在から安定性を主張することのアーキテクチャ上の類似物です。`stability_invariants` リストが空の決定スワップは、代替決定が選ばれたときに何が維持されるかについて何も表明していません。

**是正策.** 各 `CounterfactualPair` の `stability_invariants` を記述し（たとえば `[ArchProposition.PublicApiUnchanged, ArchProposition.FoundationStable]`）、反事実評価器を通じて列挙されたすべての不変条件が両方の決定の下で成り立つことを検証します。

---

## AP-029 — MissedAdjoint {#ap-029}

**重大度:** 警告 · **フェーズ:** bundle · **バンド:** mtac

**述語.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`。宣言されたすべてのリファクタリングには、その逆の随伴ペアが宣言されていなければなりません（[`core.architecture.mtac`](../mtac.md) の `AdjunctionWitness` を経由）。

**重要な理由.** リファクタリングは関手 `F: Old → New` です。右随伴 `G: New → Old` を持たないリファクタリングは元に戻すことができず、アーキテクチャは選択可能性（optionality）を失います。すべての正準的なリファクタリング（`Inline ⊣ Extract`、`Specialise ⊣ Generalise`、`Decompose ⊣ Compose`、`Strengthen ⊣ Weaken`）は随伴ペアであり、その片方だけを宣言することは可逆性規律に違反します。

**是正策.** [`AdjunctionWitness`](../adjunctions)（`forward_name`、`backward_name`、`preserved`、および `gained`）内で各リファクタリングを対応する随伴と対にするか、その進化を明示的に不可逆（`Reversibility.Irreversible`）としてマークします。

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**重大度:** エラー · **フェーズ:** bundle · **バンド:** mtac

**述語.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`。主張されるすべての普遍性（universal-property）の一意性には、証人（witness）が伴わなければなりません。

**重要な理由.** 普遍性の主張（「これが X を満たす唯一の cog である」）は存在主張よりも強力であり、一意性の証人がない場合、その cog は米田正準モデル（Yoneda-canonical model）として機能できません。

**是正策.** 普遍性の主張と併せて `uniqueness_witness` を提供するか、主張を存在主張へと弱めます。

---

## AP-031 — PhantomEvolution {#ap-031}

**重大度:** 警告 · **フェーズ:** bundle · **バンド:** mtac

**述語.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`。宣言されたすべての進化パスは、空文字列や `"never"` ではなく、具体的で充足可能なトリガーを持たなければなりません。

**重要な理由.** 幻影的進化（phantom evolution）とは、決して発火し得ないトリガーとともにアーキテクチャが*宣言*している進化パスです。システムがそのトリガーに到達できないにもかかわらずアップグレードパスが存在するかのように、人間のレビュアーや自動ツールを誤導します。

**是正策.** `ArchEvolution` エントリに具体的なトリガー条件を指定するか、進化宣言を削除します。

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**重大度:** エラー · **フェーズ:** bundle · **バンド:** mtac

**述語.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`、および（AT-3 閉包チェック `check_yoneda_canonical_roster_complete_v` の下で）`yoneda_verdicts_claimed` において `equivalent: true` と主張されるすべての判定は、5 つの正準的な観測者（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）すべてを網羅していなければなりません。

**重要な理由.** アーキテクチャ上の米田原理（Yoneda principle）により、2 つのアーキテクチャが米田同値であるのは、すべての正準的観測者の射影が一致する場合に限られます（[`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda) を参照）。いずれかの観測者の射影を変化させたり、正準的観測者をチェックから省略したりしながら米田同値を主張するリファクタリングは、不健全な同値性の主張です。

**是正策.** 5 つの正準的観測者（`observer_full_canonical_roster()`）すべてが一致するようリファクタリングを更新するか、より弱い構造関係へと主張をダウングレードして影響を受ける観測者に通知します。

---

## 関連項目 {#see-also}

- [アンチパターンカタログ概要](./overview.md) — 全 46 エントリの表と証明の誠実性バンド（AP-041..AP-046）を含む索引ページ。
- [ケイパビリティ / 合成コア（AP-001..AP-010）](./classical.md)
- [境界 / ライフサイクル / ケイパビリティ存在論 + CVE 分節衛生（AP-011..AP-026 + AP-033..AP-040）](./articulation.md)
- [MTAC アーキテクチャページ](../mtac.md) — 本バンドが拡張する様相・時相プリミティブ。
- [随伴](../adjunctions.md) — AP-029 `MissedAdjoint` の形式的裏付け。
- [反事実推論](../counterfactual.md) — AP-028 `CounterfactualBrittleness` の形式的裏付け。
