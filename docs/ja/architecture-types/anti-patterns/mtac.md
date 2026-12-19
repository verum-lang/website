---
sidebar_position: 5
title: "様相・時相アンチパターン（AP-027 .. AP-032）"
description: "MTAC バンド: 時相的不整合、反事実的脆弱性、随伴の欠落、普遍性違反、幻影的進化、米田非同値リファクタリング。"
slug: "/ja/docs/architecture-types/anti-patterns/mtac"
locale: "ja"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "17c16c0fdacbb116"
---

# 様相・時相アンチパターン（AP-027 .. AP-032） {#modal-temporal-anti-patterns-ap-027-ap-032}

バンド 3 では、**様相・時相アーキテクチャ計算（modal-temporal architectural calculus）**（仕様 §20–§23 に準拠）におけるアーキテクチャ上の欠陥を扱います。このバンドのパターンは cog の `Shape` に加えて追加の入力を必要とします — 具体的には [`DiagnosticContext`](../../reference/glossary) のフィールドである `temporal_samples`、`counterfactual_pairs`、`refactorings_without_adjoint`、`claimed_universal_property` / `uniqueness_witness`、`declared_evolutions`、および `yoneda_observer_diff` です。

したがって、これらのパターンは監査ゲートがプロジェクト全体と開発者 / 監査ハーネスが提供した様相・時相サンプルの両方にアクセスできる **bundle** フェーズで発火します。

本ページでは、正準アンチパターンカタログおよびそのパターン別述語から各エントリの述語を言い換えて説明します。カタログの全体構造については[アンチパターン概要](./overview.md)を、MTAC プリミティブ自体については [MTAC アーキテクチャページ](../mtac.md)を参照してください。

---

## AP-027 — TemporalInconsistency {#ap-027}

**重大度:** エラー · **フェーズ:** bundle · **安定版導入:** v0.2

**述語.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. サンプリングされたすべての時点の組にわたって、cog の基盤は安定していなければなりません。

**重要な理由.** MTAC の `Always(Φ)` 不変条件は、未来のすべての時点において `Φ` が成り立つことを要求します。基盤の安定性はアーキテクチャにおけるその典型例です。t₀ 時点で HoTT であり t₁ 時点で Cubical である cog は実質的に 2 つの異なるアーキテクチャを持っており、時相境界を跨いで引用された定理はすべてそのメタ理論的強度を失います。

**診断メッセージ.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at Future(1735689600))
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**是正策.** 軌跡全体で基盤を揃える（1 つの基盤を選んで維持する）か、基盤の変更が意味保存的であることを証明する明示的な `@arch_corpus(foundation_bridge, ...)` を追加します。

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**重大度:** エラー · **フェーズ:** bundle · **安定版導入:** v0.2

**述語.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
forall inv ∈ pair.stability_invariants. holds(inv, pair.base) ∧
holds(inv, pair.alternative)`. すべての反事実ペアの安定性不変条件は、ベースとなる決定と代替決定の双方の下で成り立たなければなりません。

**重要な理由.** 反事実的脆弱性は、「X を選んだからこそ動作している」のアーキテクチャ上の類似物です — システムは恣意的な決定のおかげでテストを通過しており、別の決定（異なるフレームワークの選択、異なるトポロジ）を取ると、監査が構造的であると信じていた不変条件が暗黙のうちに破綻します。

**是正策.** 両方の決定の下で不変条件が成り立つように cog を一般化する（アーキテクチャ上の修正）か、反事実ペアの契約からその不変条件を削除します（宣言上の修正 — 脆弱性を正直に認める）。

---

## AP-029 — MissedAdjoint {#ap-029}

**重大度:** エラー · **フェーズ:** bundle · **安定版導入:** v0.2

**述語.** `forall refactor ∈
DiagnosticContext.refactorings_without_adjoint.
exists adjoint(refactor)`. 主張されるすべてのリファクタリングには、その逆の随伴ペアが宣言されていなければなりません（[`arch_mtac`](../mtac.md) の `AdjunctionWitness` に準拠）。

**重要な理由.** リファクタリングは関手 `F: Old → New` です。右随伴 `G: New → Old` を持たないリファクタリングは元に戻すことができず、アーキテクチャは選択可能性（optionality）を失います。すべての正準的なリファクタリング（Inline ⊣ Extract、Specialise ⊣ Generalise、Decompose ⊣ Compose、Strengthen ⊣ Weaken）は随伴ペアであり、その片方だけを宣言するのは見落としです。

**是正策.** リファクタリング宣言に逆関手を追加します。[`AdjunctionWitness`](../adjunctions) は `forward_name`、`backward_name` に加え、`preserved` / `gained` プロパティリストを保持します。

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**重大度:** ヒント · **フェーズ:** bundle · **安定版導入:** v0.2

**述語.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. 主張されるすべての普遍性（universal-property）の一意性には、証人（witness）が伴わなければなりません。

**重要な理由.** 普遍性の主張（「これが X を満たす*唯一の* cog である」）は存在主張よりも強力であり、一意性の証人がない場合、その主張はカテゴリーエラー（圏論的誤謬）となります。

**是正策.** 一意性の証人（証明項または構造的論証）を提供するか、主張を存在主張へと弱めます。

---

## AP-031 — PhantomEvolution {#ap-031}

**重大度:** エラー · **フェーズ:** bundle · **安定版導入:** v0.2

**述語.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
satisfiable(e.trigger)`. 宣言されたすべての進化パスは、充足可能なトリガーを持たなければなりません。

**重要な理由.** 幻影的進化（phantom evolution）とは、アーキテクチャが*約束*しているにもかかわらずトリガーできない進化パスです。監査記録はプロジェクトのロードマップにおいてその進化を荷重を担うものとして扱いますが、実際にはシステムがそのトリガーに到達することはなく、その進化はデッドコードとなります。

**是正策.** 宣言から幻影的進化を削除するか、何らかの現実的な状態で充足可能になるようにトリガーを変更します。

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**重大度:** ヒント · **フェーズ:** bundle · **安定版導入:** v0.2

**述語.** `forall refactor.
yoneda_equivalent(refactor.before, refactor.after) ∨
declared_observer_change(refactor)`. 「米田同値（Yoneda-equivalent）」であると主張されるリファクタリングは、すべての観測者射影を実際に保存しなければなりません（[`yoneda_equivalent`](../../verification/proofs) に準拠）— あるいは、観測者関手が真に変化する場合には、リファクタリングはその変更を明示的に宣言しなければなりません。

**重要な理由.** 米田非同値性は観測可能なアーキテクチャ変更の最も強い形態であり、少なくとも 1 つの下流コンシューマにとって cog が*異なって見える*ことを意味します。「安全」であると主張されながら米田非同値であるリファクタリングは、隠れた破壊的変更です。

**是正策.** 米田同値性を回復する（通常は 5 つの正準的な観測者 — `EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary` — すべてを保存することによって行う）か、リファクタリングに観測者変更のアノテーションを付与して下流コンシューマに通知します。

---

## 関連項目 {#see-also}

- [アンチパターンカタログ概要](./overview.md) — 全 32 エントリの表を含む索引ページ。
- [ケイパビリティ / 合成コア（AP-001..AP-010）](./classical.md)
- [境界 / ライフサイクル / ケイパビリティ存在論（AP-011..AP-026）](./articulation.md)
- [MTAC アーキテクチャページ](../mtac.md) — 本バンドが拡張する様相・時相プリミティブ。
- [随伴](../adjunctions.md) — AP-029 `MissedAdjoint` の形式的裏付け。
- [反事実推論](../counterfactual.md) — AP-028 `CounterfactualBrittleness` の形式的裏付け。
