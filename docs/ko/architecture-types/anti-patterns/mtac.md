---
sidebar_position: 5
title: "양상-시간 안티패턴 (AP-027 .. AP-032)"
description: "MTAC 밴드: 시간적 불일치, 반사실적 취약성, 수반 누락, 보편 성질 위반, 유령 진화, 요네다 비동치 리팩터링."
slug: "/ko/docs/architecture-types/anti-patterns/mtac"
locale: "ko"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# 양상-시간 안티패턴 (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

밴드 3은 **양상-시간 아키텍처 미적분(MTAC)**(명세 §20–§23 기준)에서의 아키텍처 결함을 다룹니다. 이 밴드의 패턴은 cog `Shape` 이외의 추가 입력, 구체적으로는 [`DiagnosticContext`](../../reference/glossary)의 필드인 `temporal_samples`, `counterfactual_pairs`, `refactorings_without_adjoint`, `claimed_universal_property` / `uniqueness_witness`, `declared_evolutions`, 그리고 `yoneda_observer_diff`를 필요로 합니다.

따라서 이러한 패턴은 감사 게이트가 전체 프로젝트와 감사 하네스가 제공하는 양상-시간 샘플에 접근할 수 있는 **bundle** 단계에서 발동합니다.

이 페이지는 `crates/verum_kernel/src/arch_anti_pattern.rs`에 정의된 각 항목의 술어를 풀어 설명합니다. 카탈로그의 전체 구조는 [안티패턴 개요](./overview.md)를 참고하십시오. MTAC 프리미티브 자체에 대해서는 [MTAC 아키텍처 페이지](../mtac.md)를 참고하십시오.

---

## AP-027 — TemporalInconsistency {#ap-027}

**심각도:** 오류 · **단계:** bundle · **밴드:** mtac

**술어.** `forall (t1, shape1), (t2, shape2) ∈ DiagnosticContext.temporal_samples. shape1.foundation == shape2.foundation`. (두 개 이상의 샘플이 제공될 때) 샘플링된 모든 시점 쌍에 걸쳐 cog의 기반(foundation)은 안정적으로 유지되어야 합니다.

**중요한 이유.** MTAC `Always(Φ)` 불변식은 모든 미래 시점에서 `Φ`가 성립할 것을 요구합니다. 기반 안정성은 아키텍처에서 이 불변식의 정규 인스턴스입니다. `t₀` 시점에는 HoTT였다가 `t₁` 시점에 Cubical인 cog는 두 개의 서로 다른 메타이론적 기반을 가지며, 시간 경계를 넘어 인용된 모든 정리는 메타이론적 강도를 잃게 됩니다.

**진단 출력.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**해결 방법.** 궤적 전반에 걸쳐 기반을 정렬(모든 시간 샘플에서 하나의 기반 유지)하거나, `@arch_corpus(foundation_bridges: [...])` 또는 `@framework(bridge_corpus, ...)`를 통해 명시적인 기반 브리지를 선언하십시오.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**심각도:** 경고 · **단계:** bundle · **밴드:** mtac

**술어.** `forall pair ∈ DiagnosticContext.counterfactual_pairs. !pair.stability_invariants.is_empty()`. 선언된 모든 반사실적(counterfactual) 결정 쌍은 기본 결정과 대안 결정 전반에 걸쳐 평가되는 하나 이상의 안정성 불변식을 명시해야 합니다.

**중요한 이유.** 반사실적 취약성은 증거의 부재로부터 안정성을 주장하는 것의 아키텍처적 유사체입니다. 비어 있는 `stability_invariants` 목록을 가진 결정 교체는 대안 결정이 선택되었을 때 무엇이 유지되는지에 대해 아무것도 단언하지 않습니다.

**해결 방법.** 각 `CounterfactualPair`에 `stability_invariants`를 채우고(예: `[ArchProposition.PublicApiUnchanged, ArchProposition.FoundationStable]`), 반사실적 평가기를 통해 나열된 모든 불변식이 두 결정 모두에서 성립하는지 검증하십시오.

---

## AP-029 — MissedAdjoint {#ap-029}

**심각도:** 경고 · **단계:** bundle · **밴드:** mtac

**술어.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`. 선언된 모든 리팩터링은 ([`core.architecture.mtac`](../mtac.md)의 `AdjunctionWitness`를 통해) 역 수반 쌍이 선언되어 있어야 합니다.

**중요한 이유.** 리팩터링은 함자 `F: Old → New`입니다. 우수반 `G: New → Old`가 없는 리팩터링은 되돌릴 수 없으며, 아키텍처는 선택권(optionality)을 잃게 됩니다. 모든 정규 리팩터링(`Inline ⊣ Extract`, `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`, `Strengthen ⊣ Weaken`)은 수반 쌍입니다. 한쪽만 선언하는 것은 가역성 규율을 위반합니다.

**해결 방법.** 각 리팩터링을 [`AdjunctionWitness`](../adjunctions)의 수반 짝(`forward_name`, `backward_name`, `preserved`, `gained`)과 쌍으로 묶거나, 해당 진화를 비가역적(`Reversibility.Irreversible`)으로 명시적으로 표시하십시오.

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**심각도:** 오류 · **단계:** bundle · **밴드:** mtac

**술어.** `DiagnosticContext.claimed_universal_property.is_some() ⇒ DiagnosticContext.uniqueness_witness.is_some()`. 주장된 모든 보편 성질(universal-property) 유일성에는 반드시 증거(witness)가 수반되어야 합니다.

**중요한 이유.** 보편 성질 주장("이것은 X를 만족하는 유일한 cog이다")은 존재 주장보다 더 강합니다. 유일성 증거 없이는 해당 cog가 요네다-정규(Yoneda-canonical) 모델의 역할을 할 수 없습니다.

**해결 방법.** 보편 성질 주장과 함께 `uniqueness_witness`를 제공하거나, 주장을 존재 주장으로 약화하십시오.

---

## AP-031 — PhantomEvolution {#ap-031}

**심각도:** 경고 · **단계:** bundle · **밴드:** mtac

**술어.** `forall e : ArchEvolution ∈ DiagnosticContext.declared_evolutions. !e.trigger.is_empty() ∧ e.trigger != "never"`. 선언된 모든 진화 경로는 빈 문자열이나 `"never"`가 아니라 구체적이고 충족 가능한 트리거를 가져야 합니다.

**중요한 이유.** 유령 진화(phantom evolution)는 아키텍처가 결코 발동할 수 없는 트리거와 함께 *선언*하는 진화 경로입니다. 이는 시스템이 결코 해당 트리거에 도달할 수 없음에도 업그레이드 경로가 존재한다고 사람 검토자와 자동화 도구를 오도합니다.

**해결 방법.** `ArchEvolution` 항목에 구체적인 트리거 조건을 제공하거나 해당 진화 선언을 제거하십시오.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**심각도:** 오류 · **단계:** bundle · **밴드:** mtac

**술어.** `forall (observer, equivalent) ∈ DiagnosticContext.yoneda_observer_diff. equivalent == true`, 그리고 (AT-3 폐포 검사 `check_yoneda_canonical_roster_complete_v` 하에서) `yoneda_verdicts_claimed`에 주장된 모든 `equivalent: true` 판정은 다섯 명의 정규 관찰자(`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`)를 모두 포함해야 합니다.

**중요한 이유.** 아키텍처 요네다 원리(architectural Yoneda principle)에 따르면, 두 아키텍처가 요네다-동치인 것은 모든 정규 관찰자의 투영(projection)이 일치할 때뿐입니다([`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda) 참고). 어떤 관찰자의 투영을 변경하거나 정규 관찰자를 검사에서 누락한 채 요네다-동치라고 주장하는 리팩터링은 건전하지 못한 동치 주장입니다.

**해결 방법.** 다섯 명의 정규 관찰자(`observer_full_canonical_roster()`)가 모두 일치하도록 리팩터링을 수정하거나, 주장을 더 약한 구조적 관계로 낮추고 영향을 받는 관찰자에게 알리십시오.

---

## 함께 보기 {#see-also}

- [안티패턴 카탈로그 개요](./overview.md) — 전체 46개 항목 표와 증명 정직성 밴드(AP-041..AP-046)가 포함된 색인 페이지.
- [권한 / 합성 코어 (AP-001..AP-010)](./classical.md)
- [경계 / 생명주기 / 권한 온톨로지 + CVE 서술 위생 (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [MTAC 아키텍처 페이지](../mtac.md) — 이 밴드에서 확장하는 양상-시간 프리미티브.
- [수반(Adjunctions)](../adjunctions.md) — AP-029 `MissedAdjoint`의 형식적 근거.
- [반사실적 추론](../counterfactual.md) — AP-028 `CounterfactualBrittleness`의 형식적 근거.
