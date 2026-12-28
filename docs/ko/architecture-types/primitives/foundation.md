---
sidebar_position: 6
title: "Foundation — 메타이론 프로파일"
description: "Foundation 프리미티브: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff 및 CustomFoundation — 모든 cog는 자신의 증명 코퍼스가 기반을 두는 기초론적 프로파일을 선언합니다."
slug: "/ko/docs/architecture-types/primitives/foundation"
locale: "ko"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — 메타이론 프로파일 {#foundation-meta-theoretic-profile}

ATS-V에서 **기초론(foundation)**은 cog의 증명 코퍼스가 기반을 두는 메타이론
프로파일입니다. Verum의 검증 메커니즘은 여러 기초론을 허용하지만, 모든 쌍이
자동으로 호환되는 것은 아닙니다. 명시적인 함자 다리(functor-bridge) 없이
서로 모순되는 기초론을 가진 두 cog를 합성하면
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005)가 발생합니다.

Foundation 프리미티브는 *"이 cog의 증명 코퍼스는 어떤 수학적 우주 아래에서
성립하는가?"*라는 질문에 답합니다. 교차 기초론 인용과 기초론 프로파일은
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts`, 그리고 `verum audit --arch-corpus`를
통해 감사할 수 있습니다.

## 1. Foundation 배리언트 {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

여섯 개의 정규 프로파일과 하나의 사용자 정의 탈출구가 있습니다(커널 측에서는
`verum_kernel::arch::Foundation::Custom { name, framework_corpus }`로
미러링됩니다).

| Foundation | 태그(`foundation_tag`) | 해석 | 일반적 용도 |
|------------|------------------------|---------|-------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Zermelo-Fraenkel 집합론 + 2개의 강도달불가능 기수 | 기본값. Verum의 커널 규칙은 이 프로파일 아래에서 건전합니다. |
| **`Hott`** | `"hott"` | 호모토피 타입 이론(단일가 기초론) | 고차 귀납적 타입, 동치-대-등식(equivalences-as-equality). |
| **`Cubical`** | `"cubical"` | 입방 타입 이론(Cubical Type Theory) | HoTT 경로 타입의 계산적 해석. |
| **`Cic`** | `"cic"` | 귀납적 구성의 미적분(Calculus of Inductive Constructions) | Coq/Rocq 스타일 의존 귀납 타입 이론. |
| **`Mltt`** | `"mltt"` | Martin-Löf 타입 이론 | 의존 타입 이론의 직관주의 핵심. |
| **`Eff`** | `"eff"` | 유효 토포스(Effective Topos) | Hyland의 실현 가능성 토포스(구성적 실현 가능성 의미론). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | 프로젝트 고유 | 등록된 프레임워크 코퍼스를 인용하는 사용자 정의 기초론. |

## 2. 기본값 — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

`@arch_module(...)`이 기초론을 지정하지 않으면 컴파일러는 기본값으로
`Foundation.ZfcTwoInacc`를 사용합니다. 이는 다음이 성립하는 기초론입니다.

- Verum의 커널 규칙의 건전성이 증명됩니다.
- 신뢰 기반 커널(trusted-base kernel)의 우주 계층을 해석할 수 있습니다.
- 리플렉션 타워의 유한 리플렉션 진단이 이행(discharge)됩니다.

### 태그 사용 관례 {#tag-usage-convention}

`Foundation` 배리언트 타입에는 일곱 개의 생성자가 있지만, `core/math/hott.vr`와
`core/math/cubical.vr`를 포함해 `core/` 전반에서 표준 태그는 `ZfcTwoInacc`입니다.
이 모듈들은 HoTT와 cubical 프리미티브를 *노출*하지만, 그 `.vr` 소스 자체는
Verum의 표준 ZFC 메타이론으로 구현되어 있습니다.

비-ZFC 정규 배리언트(`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)는 자체 `.vr`
의미론이 건전성을 위해 해당 기초론의 공리를 필요로 하는 cog를 위해 예약되어
있습니다. `verum_kernel::arch_anti_pattern`에서 인용된 공리와 모순되는 기초론을
주장하는 것은 [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)에
해당합니다(현재 커널 테스트/프로브에서 실행되며, `foundation_forgeries`는 아직
`phase_ats_v`나 `verum audit --arch-corpus`에 의해 채워지지 않음).

## 3. Foundation 호환성 표 {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)`(`verum_kernel::arch::Foundation::directly_subsumed_by`를
미러링함)은 명시적인 다리 없이 오직 항등 관계와 두 개의 비대칭 정규 포함
관계만 인식합니다.

| `src` | `target` | 정당화 |
|-------|----------|---------------|
| `F` | `F` (모든 정규 `F`) | 항등성(반사성) |
| `Mltt` | `Cic` | CIC는 Martin-Löf 타입 이론(MLTT + 귀납적 패밀리)을 포섭함 |
| `Hott` | `Cubical` | 입방 타입 이론은 Book HoTT를 포섭함 |

`foundation_directly_subsumed_by`는 의도적으로 **비대칭**입니다.
`foundation_directly_subsumed_by(Cic, Mltt)`는 `false`이며,
`foundation_directly_subsumed_by(Cubical, Hott)`도 `false`입니다
(`core.architecture.types`의 `foundation_canonical_inclusions_hold()`로 고정됨).

두 cog `A`와 `B`를 합성할 때 `check_foundation_drift`(`AP-005`),
`compose(A, B)`, 그리고 `CorpusInvariant.FoundationConsistency`는
`A.foundation == B.foundation`이거나 어느 한 방향으로 직접 포섭이 성립할 때만
(`Mltt ↔ Cic`, `Hott ↔ Cubical`) 그 쌍을 허용합니다. `ZfcTwoInacc ↔ Hott`,
`ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt`, 또는 `CustomFoundation`이 포함된
모든 쌍과 같은 교차 패러다임 쌍에는 명시적 함자 다리가 필요합니다.

## 4. 기초론 연결하기 — `@framework(bridge_corpus, ...)` 및 `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

호환되지 않는 기초론에 속한 두 cog를 합성해야 할 때, ATS-V는 두 가지 속성
표면을 통해 교차 기초론 이음매를 문서화합니다.

1. `@framework(bridge_corpus, "...")`를 통한 **연결 공리 또는 정리 위의 인용 마커**:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. `@arch_corpus(foundation_bridges: [...])`를 통한 **코퍼스 수준 다리 선언**
   (`verum_kernel::arch_parse::parse_arch_corpus`가 파싱하며, 현재 커널 단위
   테스트 외부에는 컴파일러/CLI 호출자가 없음):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

현재 검사기 연결 상태에 관한 참고 사항:

- `@framework(bridge_corpus, "...")`는 프로젝트의 기계 판독 가능한 신뢰 경계
  (trusted boundary)의 일부로서 `verum audit --framework-axioms` 및
  `verum audit --foundation-profiles`에 표시되어, 감사자에게 해석 정리를
  명시적으로 드러냅니다.
- 현재 `check_foundation_drift`(`AP-005`)와
  `check_foundation_consistency`(`CorpusInvariant.FoundationConsistency`) 모두
  `foundation_bridges`나 `@framework(bridge_corpus, ...)`를 근거로 호환되지
  않는 기초론 쌍을 억제하지 않으며, 다리 인식 기반의 자동 억제는 아직 컴파일러나
  CLI에 연결되지 않았습니다.

## 5. 기초론이 중요한 이유 — 건전성 귀결 {#5-why-foundations-matter-soundness-consequences}

ATS-V가 임의의 교차 기초론 합성을 허용하지 않고 기초론을 명시적으로 추적하는
데에는 두 가지 이유가 있습니다.

### 5.1 서로 다른 기초론은 양립 불가능한 공리를 가집니다 {#5-1-different-foundations-have-incompatible-axioms}

Voevodsky의 단일가 공리(univalence axiom)는 `Hott`와 `Cubical`에서는 성립하지만,
고전적 `MlttUip` / `Cic` 환경의 UIP(항등 증명의 유일성)와는 양립할 수 없습니다.
격리나 명시적 다리 없이 단일가에 의존하는 cog와 UIP에 의존하는 cog를
합성하면 모순이 도출됩니다.

Foundation 프리미티브는 조용한 교차 패러다임 합성을 방지하며, 직접 간선은
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005)를 통해,
다중 홉 체인(`depth ≥ 2`)은
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)를 통해
포착합니다.

### 5.2 서로 다른 기초론은 서로 다른 우주 계층을 가집니다 {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc`는 두 개의 강도달불가능 기수(`κ₁ < κ₂`)를 통해 우주를
모델링하는 반면, `Cic`, `Mltt`, `Hott`는 각각 고유한 누적성(cumulativity)과
우주 다형성 규율을 지닙니다. 명시적 해석 없이 서로 다른 기초론의 우주
가정을 섞어 쓰면 건전하지 못한 우주 수준 추론이 발생합니다.

## 6. 기초론과 프레임워크 인용 감사하기 {#6-auditing-foundations-and-framework-citations}

네 가지 `verum audit` 플래그가 프로젝트의 기초론 표면을 검사합니다.

- **`verum audit --framework-axioms`** — `axiom`, `theorem`, `lemma`,
  `corollary` 선언에 부착된 모든 `@framework(name, "citation")` 마커를
  프레임워크 이름별로 묶어 열거합니다.

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — 모든 `@framework(...)` 인용을
  기저 논리 기초론(`verum_kernel::foundation_profile`의 `FoundationProfile`)으로
  분류하고, 기초론별 개수와 미해결 프레임워크 이름을 출력하며, 양립 불가능한
  쌍(예: UIP ⊥ 단일가)에 플래그를 지정하고,
  `target/audit-reports/foundation-profiles.json`을 작성합니다.
- **`verum audit --framework-conflicts`** — 인용된 서로 다른 프레임워크
  이름들을 알려진 비호환성 행렬과 대조하여 검사하고 충돌 시 0이 아닌 종료
  코드로 종료합니다.
- **`verum audit --arch-corpus`** — 주석이 달린 모든 cog의 선언된
  `@arch_module(foundation: ...)` 태그와 cog 간 `AP-005` / `AP-019` 위반
  사항을 `target/audit-reports/arch-corpus.json`에 보고합니다.

## 7. 사용자 정의 기초론 {#7-custom-foundations}

여섯 개의 정규 프로파일 이외의 기초론이 필요한 프로젝트는 Verum 측에서
`Foundation.CustomFoundation(name, framework_corpus)`를 생성합니다(커널 측의
`verum_kernel::arch::Foundation::Custom { name, framework_corpus }`를
미러링함).

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

사용자 정의 기초론의 특성은 다음과 같습니다.

- 사람이 읽을 수 있는 `name`과 `framework_corpus` 인용을 모두 보유하며,
  `foundation_tag`를 통해 `"custom"` 태그로 렌더링됩니다.
- `foundation_directly_subsumed_by`에 대해 **불투명(opaque)**하므로, 다른
  기초론과의 모든 합성에는 명시적 다리가 필요합니다.
- 명시적인 `declarations.anchoring` 필드 없이 `Lifecycle.Theorem(...)`과
  짝지어지면 [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)을
  발생시킵니다(사용자 정의 기초론은 여섯 개의 CHL 도메인 프로파일 밖에 있기
  때문입니다).

**파서 제한 사항:** `verum_kernel::arch_parse::parse_foundation`은
`@arch_module(foundation: ...)`에서 여섯 개의 정규 단위 배리언트(`ZfcTwoInacc`,
`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)만 허용합니다. 사용자 정의 기초론
아래에서 동작하는 cog는 프로그래밍 방식의 `Foundation.CustomFoundation(...)` 값과
함께 `@framework(<corpus>, "<citation>")`를 통해 외부 코퍼스를 인용합니다.

## 8. Foundation 안티패턴 {#8-foundation-anti-patterns}

네 가지 안티패턴이 선언, 본문, 그리고 cog 간 그래프 전반에 걸쳐 기초론
규율을 강제합니다.

| 안티패턴 | 범위 | 발동 조건 |
|--------------|-------|---------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | 직접 합성 | 다리 없이 기초론이 같지도 않고 직접 포섭되지도 않는(`Mltt → Cic`, `Hott → Cubical`) 두 cog를 합성함 |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | 다중 홉(`depth ≥ 2`) | 추이적 `composes_with` 체인이 다리 없이 호환되지 않는 기초론에 도달함 |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | 선언 ↔ 인용 | 선언된 `Shape.foundation`이 인용된 프레임워크 공리와 모순됨 (테스트/프로브에서 실행되는 커널 술어; `foundation_forgeries`는 컴파일러/CLI에 아직 연결되지 않음) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | 선언 ↔ 본문 | 본문이 `Shape.foundation`에 의해 직접 포섭되지 않는 외부 기초론의 구문을 인용함 |

또한 [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)은
여섯 개의 CHL 도메인 기초론 밖에 있는 모든 `[T]` `Theorem` cog가
`declarations.anchoring`을 명시적으로 선언하도록 요구합니다.

## 9. 실전 예제 — 다중 기초론 프로젝트 {#9-worked-example-multi-foundation-project}

ZFC 기반의 프로덕션 cog, HoTT 기반의 연구 cog, 그리고 명시적 코퍼스 다리를
결합한 프로젝트입니다.

```verum
// 프로덕션 cog — ZFC 기반
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// 연구 cog — HoTT 기반
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// 다리 cog — 명시적 프레임워크 인용
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus`는 각 cog의 선언된 기초론을 열거하고(다리로 연결되지
않은 교차 기초론 피어를 `AP-005` / `AP-019`를 통해 플래그 지정),
`verum audit --framework-axioms`와 `verum audit --foundation-profiles`는
핵심 역할을 하는 `@framework(bridge_corpus, ...)` 인용을 표면화합니다.
(`@arch_corpus(foundation_bridges: ...)`는 커널 테스트에서
`verum_kernel::arch_parse::parse_arch_corpus`에 의해 파싱되며, CLI에서
`AP-005`를 억제하도록 아직 연결되지는 않았습니다.)

## 10. 상호 참조 {#10-cross-references}

- [Lifecycle 프리미티브](./lifecycle.md) — Foundation과 함께 합성되는 CVE 7-기호
  분류 체계.
- [Stratum 프리미티브](./stratum.md) — Foundation과 짝을 이루는 논리적 허용성
  계층(stratum).
- [Shape](./shape.md) — 집합적 전달체.
- [안티패턴 AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [안티패턴 AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [안티패턴 AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [안티패턴 AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [검증 → 프레임워크 공리](../../verification/framework-axioms.md) —
  `@framework(...)` 인용 및 목록화 메커니즘.
- [검증 → 리플렉션 타워](../../verification/reflection-tower.md) —
  Foundation이 참여하는 메타이론 계층.
