---
sidebar_position: 2
title: "권한 / 합성 코어 (AP-001 .. AP-010)"
description: "처음 10가지 ATS-V 안티패턴: 권한 규율, 합성 대수, 생명주기 순서, 기반 드리프트, 레지스터 혼합, 트랜잭션/리소스 걸침, CVE-폐포 완전성."
slug: "/ko/docs/architecture-types/anti-patterns/classical"
locale: "ko"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "3b834e9daff1f655"
---

# 권한 / 합성 코어 (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

밴드 1은 8개의 [ATS-V 프리미티브](../primitives/overview.md)와
[CVE-폐포(CVE-closure)](../cve/overview.md) 규율에서 직접 도출되는 10가지 핵심 아키텍처 결함을 다룹니다. 이 밴드의 패턴은 **arch-check**(cog별 검사) 또는 **post-arch**(cog 간 피어 해석) 단계에서 발동하며, 각각에 대한 구체적인 해결 방법이 있습니다.

이 페이지는 운영 레퍼런스입니다. 각 항목은 `crates/verum_kernel/src/arch_anti_pattern.rs`가 검사하는 술어(predicate), 중요한 이유, 대표적인 진단 출력, 그리고 정규 해결 방법을 설명합니다.

카탈로그의 전체 구조는 [안티패턴 개요](./overview.md)를 참고하십시오. 술어 수준의 형식화는 [검증 → 건전성 게이트](../../verification/soundness-gates.md)를 참고하십시오.

---

## AP-001 — CapabilityEscalation {#ap-001}

**심각도:** 엄격 모드에서 오류, 소프트 모드에서 경고 · **단계:** arch-check · **밴드:** core

**술어.** `@arch_module(requires: [...])`가 작성된 경우, `forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`. 생략된 `requires` 필드는 빈 제약으로 취급되지 않지만, 일단 `requires`가 명시적으로 선언되면 cog 본문은 그 밖의 어떤 권한(capability)도 호출할 수 없습니다.

**중요한 이유.** 권한 선언은 아키텍처의 감사 추적입니다. 선언하지 않은 권한을 *사용*하는 cog는 감사되지 않은 표면입니다. `@arch_module` 속성을 읽는 감사자는 해당 cog가 무해하다고 결론짓겠지만, 런타임 동작은 이와 다릅니다.

**진단 출력.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**해결 방법.** 추론된 권한을 `requires` 목록에 추가하거나, 본문에서 해당 사용을 제거하십시오.

```verum
// Before — body uses database read, attribute only declares logger read.
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// After — declaration matches inferred capability surface.
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**심각도:** 오류 · **단계:** arch-check · **밴드:** core

**술어.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`. (`@quantity(1)` 하의) 선형 / 아핀 권한은 벗어나지 않고 발행 스코프 내에서 소비되어야 합니다.

**중요한 이유.** 선형 권한은 복제되어서는 안 되는 리소스(일회용 토큰, 반드시 닫아야 하는 파일 핸들, 반드시 행사해야 하는 인가)를 인코딩합니다. 발행 스코프 밖으로 빠져나가게 두면 다중성 계약이 깨져 호출자가 실수로 이중 지출할 수 있습니다.

**진단 출력.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**해결 방법.** 스코프 내에서 권한을 소비하거나, 복제가 허용되는 경우 `@quantity(1)`을 `@quantity(omega)`로 변경하십시오.

---

## AP-003 — DependencyCycle {#ap-003}

**심각도:** 오류 · **단계:** post-arch · **밴드:** core

**술어.** `acyclic(composes_with_graph)`. cog는 `@arch_module(composes_with: [...])` 선언의 어떤 순환(cycle)에도 참여해서는 안 됩니다.

**중요한 이유.** 아키텍처 합성은 일반 그래프가 아니라 포레스트(forest)입니다. 순환이 있다는 것은 아키텍처에 정초된(well-founded) 구성 순서가 없다는 뜻이며, 기저 사례 없이 cog들이 상호 의존하고 있음을 의미합니다. 이는 대개 순환을 끊어야 할 프로토콜 경계가 누락되었음을 나타냅니다.

**탐지.** 해당 cog가 포함된 모든 순환(자기 루프, 또는 강연결 컴포넌트를 이루는 둘 이상의 cog)이 트리거됩니다. 하류의 *어떤* 순환 컴포넌트에 단순히 도달 가능하다고 해서 트리거되지는 않습니다. 이 검사는 하류에서 순환에 도달하는지가 아니라 이 cog가 순환에 직접 참여하는지를 묻습니다.

**진단 출력.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**해결 방법.** 두 cog가 모두 사용하는 프로토콜 경계(`type ... is protocol { ... }`)를 도입하거나, 공유 관심사를 세 번째 cog로 추출하여 순환을 끊으십시오.

---

## AP-004 — TierMixing {#ap-004}

**심각도:** 오류 · **단계:** arch-check · **밴드:** core

**술어.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`. 티어 호환성(`tier_compatible_with` 및 커널 `verum_kernel::arch::Tier::compatible_with` 기준):

- 동일 티어 간 합성은 항상 호환됩니다.
- `MultiTier(allowed)`는 `allowed`에 포함된 모든 티어와 호환됩니다.
- `Check` 티어는 타입 검사 전용이므로 모든 런타임 티어(`Interp`, `Aot`, `Gpu`)와 호환되지 않습니다.
- 명시적인 티어 브리지 없이 서로 다른 런타임 티어를 교차하는 것은 호환되지 않습니다.

**중요한 이유.** Tier 0(`Interp`), Tier 1(`Aot`), Tier 2(`Gpu`)는 서로 다른 실행 의미론, 호출 규약, 런타임 불변식을 가집니다. 명시적인 브리지 없이 티어를 넘나들면 티어 격리가 깨집니다.

**해결 방법.** `at_tier`를 호출되는 티어가 포함된 `MultiTier`로 변경하거나, 티어 교차 경계를 기술하는 명시적 `@bridge_tier(from: Tier.X, to: Tier.Y)` 어노테이션(`verum_kernel::arch_parse::parse_bridge_tier`로 파싱됨)을 도입하십시오.

---

## AP-005 — FoundationDrift {#ap-005}

**심각도:** 오류 · **단계:** post-arch · **밴드:** core

**술어.** `forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`. 두 cog는 기반(foundation)이 같거나 한쪽이 다른 쪽에 *직접 포섭*(정규 포함 관계만 허용: `Mltt → Cic` 및 `Hott → Cubical`)될 때만 합성할 수 있습니다. 패러다임을 넘나드는 합성에는 `@framework(bridge_corpus, ...)` 또는 `@arch_corpus(foundation_bridges: [...])`를 통해 인용된 명시적 함자-브리지(functor-bridge)가 필요합니다.

**중요한 이유.** 기반은 메타이론적 강도 가정을 수반합니다. HoTT cog와 ZFC 전용 cog를 합성하면 명백히 다른 우주 상승(universe ascent) / 누적성(cumulativity) 규율이 뒤섞이며, 브리지 없이는 한 기반에서 증명된 정리를 다른 기반에서 인용할 수 없습니다.

**해결 방법.** 기반을 정렬(합성되는 cog를 동일한 기반 안으로 이동)하거나, 술어를 충실하게 변환하는 함자-브리지 선언을 추가하십시오.

---

## AP-006 — RegisterMixing {#ap-006}

**심각도:** 오류 · **단계:** arch-check · **밴드:** core

**술어.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`. CVE §6.7(L6 반철학적 불변식)에 따라, 형식 정리는 권위 호소적, 현상학적, 전통적, 해석적 또는 존재론적 선언 출처를 핵심 정당화 근거로 인용해서는 안 됩니다. 금지된 레지스터 분류 체계는 [`ForbiddenRegisterKind`](../../reference/glossary)(`AuthoritativeAppeal`, `Phenomenological`, `Traditional`, `Interpretive`, `OntologicalDeclaration`)입니다.

**중요한 이유.** 형식 증명의 핵심 정당화 근거는 구조적이거나 커널에서 해제되었거나 형식적으로 인용된 것이어야 합니다. 권위에 대한 호소("X가 그렇게 말했다")는 증명 수준에서의 아키텍처 결함이며, 추이적 인용 규율 아래에서 합성되지 않습니다.

**해결 방법.** 금지된 레지스터 인용을 구조적이거나 커널에서 해제되었거나 형식적으로 인용된 참조로 교체하십시오.

---

## AP-007 — TxStraddling {#ap-007}

**심각도:** 오류 · **단계:** arch-check · **밴드:** core

**술어.** `forall tx : Affine. !crosses_async(tx)`. (`@quantity(1)` 하에 유지되는) 아핀 트랜잭션은 자신의 비동기 스코프를 넘어 존속해서는 안 됩니다.

**중요한 이유.** `await` 지점을 가로질러 유지되는 트랜잭션은 모호해집니다. 일시 중단된 태스크가 여전히 트랜잭션 락을 보유하고 있을까요? 비동기 런타임마다 답이 다르며, 아키텍처 규칙은 구조적 금지를 통해 이 모호성을 제거합니다.

**해결 방법.** `await` 지점 이전에 커밋/롤백하거나, 구조적 동시성이 스코프를 강제하도록 트랜잭션 보유 블록을 `nursery { ... }` 내부로 재구성하십시오.

---

## AP-008 — ResourceStraddling {#ap-008}

**심각도:** 오류 · **단계:** arch-check · **밴드:** core

**술어.** `forall h : LinearResource. !escapes_scope(h)`. 파일 핸들, 데이터베이스 연결, 뮤텍스 등 모든 선형 리소스는 자신의 발행 스코프 내에서(명시적으로 닫히거나 스코프 종료 시 해제되어) 해제되어야 합니다.

**중요한 이유.** 선형 리소스에는 타입 시스템이 추적하는 불변식이 있습니다. 닫힌 파일 핸들은 읽을 수 없어야 하며, 해제된 뮤텍스는 두 번 보유할 수 없습니다. 리소스가 스코프를 벗어나면 그 불변식은 이를 강제할 수 없는 컨텍스트로 누출됩니다.

**해결 방법.** 모든 종료 경로가 스코프 내에서 핸들을 해제하도록 `defer resource.close()`를 사용하거나, `@quantity(1)`을 통해 소유권을 호출자에게 명시적으로 반환하십시오.

---

## AP-009 — LifecycleRegression {#ap-009}

**심각도:** 오류 · **단계:** post-arch · **밴드:** core

**술어.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`. 상위 등급 아티팩트는 엄격히 하위 등급인 아티팩트를 인용해서는 안 됩니다(`citing.lifecycle.rank() > cited.lifecycle.rank()`일 때마다 위반이 발생합니다). 등급 순서는 고정되어 있습니다(`lifecycle_rank` 및 커널 `verum_kernel::arch::Lifecycle::rank` 기준):

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`.

**중요한 이유.** 인용은 핵심 강도(load-bearing strength)를 전파합니다. 정리 `[T]`가 가설 `[H]`를 인용하면 그 정리는 가설만큼만 강할 수 있습니다. 성숙한 코퍼스임을 표방하는 문서는 역방향 인용을 통해 스스로를 조용히 약화시켜서는 안 됩니다.

**진단 출력.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**해결 방법.** 인용된 아티팩트를 최소한 인용하는 아티팩트의 등급 이상으로 성숙시키거나, 인용하는 아티팩트의 등급을 명시적으로 낮추십시오.

---

## AP-010 — CveIncomplete {#ap-010}

**심각도:** 엄격 모드 및 `Lifecycle.Theorem`에서 오류(미충족 의무) · **단계:** arch-check · **밴드:** core

**술어.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`, 그리고 무조건적으로 `Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`. 두 전제 중 하나에 해당하는 cog는 세 가지 CVE-폐포 축을 모두 선언해야 합니다:

- **C** — 구성적 증거(Constructive witness: 함수 또는 생성자 경로).
- **V** — 검증 전략(Verification strategy: 9가지 `@verify(...)` 사다리 단계 중 하나).
- **E** — 실행 가능한 아티팩트(Executable artefact: 진입점 또는 감사 명령).

`arch_anti_pattern.rs`에서 `check_cve_incomplete`는 `strict: true`일 때 `Error`를 발생시키며(비엄격 cog에서는 `None` 반환), 짝을 이루는 AT-2 폐포 검사 `check_theorem_cve_required_v`는 `strict` 여부와 무관하게 `Lifecycle.Theorem(…)`에 대해 `Error` 심각도로 `CveIncomplete`를 발생시킵니다([Lifecycle §4.1](../primitives/lifecycle.md) 및 [레드팀 폐포](../red-team.md) 참고). `AntiPatternCode.CveIncomplete`는 미충족 의무(`is_unmet_obligation()`)로 분류되므로 일반 컴파일에서는 동일한 안정 코드의 경고로 표시되지만, `verum arch check --strict`와 `verum audit`에서는 실패 오류로 처리됩니다. 또한 `@arch_module(strict: true)`는 파싱 시점에 세 가지 CVE 축을 모두 요구합니다(`ArchParseError.MissingRequired`).

**중요한 이유.** CVE-폐포는 운영 엔지니어링 계약입니다. 모든 주장은 구성적 증거, 검증 메커니즘, 실행 가능한 아티팩트를 갖추어야 합니다. 축이 하나라도 빠지면 해당 주장은 CVE 규율 아래에서 합성되지 않습니다.

**해결 방법.** 누락된 축을 레코드 표기법

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

또는 평면 필드 `cve_closure_C: "…", cve_closure_V_strategy: Certified, cve_closure_E: "…"`(두 표기법 모두 동일한 삼중항으로 전달됨)으로 추가하거나, **아니면** 생명주기를 솔직한 상태(`Definition` / `Conditional` / `Postulate` / `Plan` / `Hypothesis`)로 강등하십시오.

---

## 함께 보기 {#see-also}

- [안티패턴 카탈로그 개요](./overview.md) — 전체 46개 항목 표와 증명 정직성 밴드(AP-041..AP-046)가 포함된 색인 페이지.
- [경계 / 생명주기 / 권한 온톨로지 + CVE 서술 위생 (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [양상-시간 안티패턴 (AP-027..AP-032)](./mtac.md)
- [CVE 3축 폐포](../cve/overview.md)
- [ATS-V 프리미티브 — 권한, 기반, 티어, 생명주기](../primitives/overview.md)
