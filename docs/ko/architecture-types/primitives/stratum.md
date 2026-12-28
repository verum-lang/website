---
sidebar_position: 8
title: "Stratum — 논리적 허용 계층"
description: "MsfsStratum 기본 요소: cog의 논리적 허용 가능성 프로파일(LFnd / LCls / LClsTop / LAbs — 구성적 / 고전적 / 고전적+반영 / 절대적)입니다. LAbs는 AFN-T α에 의해 무조건 허용되지 않습니다(AP-011)."
slug: "/ko/docs/architecture-types/primitives/stratum"
locale: "ko"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — 논리적 허용 계층 {#stratum-logical-admissibility-stratum}

ATS-V에서 **계층(stratum)**은 cog의 **논리적 허용 가능성 프로파일**입니다.
즉, 해당 cog의 콘텐츠가 어떤 추론 원리를 사용할 수 있는지, 그리고 계층 격자
전반에서 어떻게 합성되는지를 나타냅니다. Stratum 기본 요소는 *"이 cog가
얼마나 많은 논리적 약정(commitment)을 지니는가?"*라는 질문에 답합니다.

:::info{title="이름 차용 — 𝔐의 MSFS 계층화가 아닙니다"}
배리언트 이름 `LFnd` / `LCls` / `LClsTop` / `LAbs`는 MSFS([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781))에서
차용한 것이지만, ATS-V의 stratum은 **다른 대상**을 측정합니다. 본래 MSFS에서
계층은 모듈라이 공간 `𝔐`의 객체들을 **역할별**로 분류합니다 — `L_Fnd` = 풍부한
기반 (R1)–(R5), `L_Cls` = *분류자(classifier)* (M1)–(M5)(∞-코스모스나 일가성
기반과 같은 메타-프레임워크이지 "고전적 시스템"이 아님), `L_Cls^⊤` = 최대 분류자.
반면 ATS-V의 stratum은 cog의 *추론 약정*을 구성적 → 고전적 → 고전적 + 반영 →
절대적 순으로 등급화합니다. 두 사다리는 오직 최상단에서만 만납니다. 즉, 여기서
`LAbs`가 허용되지 않는 이유는 AFN-T가 그 지점에서 `L_Abs = ∅`임을 증명하기
때문입니다. 정리에 대한 논문에 충실한 MSFS 좌표는 [MSFS 좌표](../../verification/msfs-coord.md)를
참조하십시오.
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

논리적 약정이 증가하는 순서대로 네 가지 계층이 존재합니다:

| 계층 | 태그 (`stratum_tag`) | 해석 | 허용 여부 (`stratum_is_admissible`) |
|---------|---------------------|---------|-----------------------------------------|
| **`LFnd`** | `"l_fnd"` | 기초 수준(Foundational level) — 구성적 기반 콘텐츠 | `true` (기본값) |
| **`LCls`** | `"l_cls"` | 고전 수준(Classical level) — 고전적 추론 원리 | `true` |
| **`LClsTop`** | `"l_cls_top"` | 최상위 고전 수준(Classical-top level) — 최상위 반영(reflection)을 포함한 고전적 추론 | `true` |
| **`LAbs`** | `"l_abs"` | 절대 수준(Absolute level) — 절대적 / 반영적 정량화 | `false` — AFN-T α(MSFS 정리 5.1)에 의해 **무조건 허용 불가** |

## 1. 왜 계층화가 필요한가? {#1-why-a-stratification}

MSFS 규율은 형식적 기반(formal foundations)의 근본적인 문제를 다룹니다.
증명 이론적 강도가 높아질수록 더 강력한 추론 원리를 얻게 되지만, 동시에
더 강한 메타이론적 약정도 함께 짊어지게 됩니다. 명시적 계층화는 강력한 콘텐츠의
*주소 지정 가능성*을 유지하면서도, 무제약 주장이 불가능한 절대 경계에 도달하는
것을 방지합니다.

Verum의 `MsfsStratum`은 이러한 계층화를 일급 개념으로 만듭니다. cog의 계층은
`@arch_module(stratum: ...)`에 선언되며,
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)와
코퍼스 불변식 [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim)에 의해 강제됩니다.

## 2. 네 가지 계층 상세 {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — 기초 계층 {#2-1-lfnd-foundational}

기본 수준입니다. 이 계층의 콘텐츠는 다음과 같습니다:

- 고전적 공리(LEM, AC) 없이 구성적 추론을 사용합니다.
- 모든 `Foundation` 프로파일 아래에서 허용됩니다.

이는 `shape_default_for_unannotated()`의 기본 계층입니다. 대부분의
애플리케이션 및 표준 라이브러리 cog는 `LFnd`에 머뭅니다.

### 2.2 `LCls` — 고전 계층 {#2-2-lcls-classical}

고전 수준입니다. 이 계층의 콘텐츠는 다음과 같습니다:

- 고전적 원리(예: LEM 또는 AC)를 사용할 수 있습니다.
- 고전적 기반(`ZfcTwoInacc`, `Cic`)과 자연스럽게 짝을 이룹니다.
- 순수 구성적 기반(`Hott`, `Cubical`) 아래에서는 고전적 가정을 명시적 조건이나
  브리지로 격리해야 합니다.

### 2.3 `LClsTop` — 최상위 반영을 포함한 고전 계층 {#2-3-lclstop-classical-with-top-level-reflection}

최상위 고전 수준은 허용 사다리의 꼭대기에서 반영 원리에 대해 추론하는
최상위 반영(top-level reflection)을 추가합니다:

- 고전적 원리와 반영 타워 이행(reflection-tower discharge)을 결합합니다
  ([반영 타워](../../verification/reflection-tower.md) 참조).
- ATS-V에서 가장 높은 허용 계층입니다(`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — 절대 계층 {#2-4-labs-absolute}

절대 수준은 무제한 절대 정량화를 나타내며, AFN-T α(MSFS 정리 5.1)에 의해
균일하게 공집합(`L_Abs = ∅`)임이 증명되었습니다:

- `stratum_is_admissible(MsfsStratum.LAbs)`는 무조건 `false`를 반환합니다
  (`core.architecture.types`의 `stratum_l_abs_unique_inadmissible()` 및
  `verum_kernel::arch`의 `msfs_stratum_l_abs_is_inadmissible`로 고정됨).
- `stratum: MsfsStratum.LAbs` 선언은 `Error` 심각도의
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)와
  코퍼스 불변식 [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim)에서
  무조건 실패합니다.

이 배리언트가 `MsfsStratum`에 존재하는 이유는 정확히 절대 경계를 주장하려는
시도를 조용히 무시하는 대신 표현 가능하고 파싱 가능하며 검사기가 결정론적으로
거부할 수 있도록 하기 위함입니다.

## 3. 계층 허용 가능성 검사 {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`)는 cog가
`stratum: MsfsStratum.LAbs`를 선언할 때마다 `Error` 심각도로 발생합니다:

```verum
// 오류: ATS-V-AP-011 AbsoluteBoundaryAttempt 유발 (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

진단 요약:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

해결 방법은 언제나 cog의 실제 추론 규율에 맞는 허용 계층을
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` 중에서 선택하는 것입니다.

## 4. 왜 `LAbs`에는 재정의가 없는가 — 헬퍼와 합성 {#4-why-labs-has-no-override-helpers-and-composition}

티어 간 호출(`@bridge_tier`)이나 기반 간 접합(`@framework(bridge_corpus, ...)`)과
달리, `MsfsStratum.LAbs`는 **어떠한** 재정의 애트리뷰트나 인증서 우회 경로도
허용하지 않습니다. AFN-T α가 해당 계층이 비어 있음을 증명하므로 단일 cog 검사
(`AP-011`)와 전체 코퍼스 검사(`CorpusInvariant.NoLAbsClaim`) 모두 이를
무조건 거부합니다.

`verum_kernel::arch_composition`의 쌍별 합성 `compose(A, B)` 전반에서:

- `A.stratum` 또는 `B.stratum` 중 하나라도 `LAbs`이면 합성은
  `AP-011 AbsoluteBoundaryAttempt`로 거부됩니다.
- 그렇지 않으면, 합성된 shape는 허용 사슬 `LFnd < LCls < LClsTop`에서
  **하한(meet)**(`min`)을 취합니다. 예를 들어 `LFnd` cog와 `LCls` cog를
  합성하면 `LFnd`가 됩니다.

`core.architecture.types`의 순수 데이터 헬퍼(`verum_kernel::arch::MsfsStratum`에
미러링됨):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `LAbs`에 대해 `false`,
  `LFnd`, `LCls`, `LClsTop`에 대해 `true`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — `LAbs`가 유일한
  허용 불가 배리언트임을 단언하는 건전성 핀(soundness pin).

## 5. MSFS 좌표 및 기반 정렬 감사 {#5-the-msfs-coordinate-and-foundation-alignment-audits}

ATS-V의 cog별 `(Foundation, MsfsStratum)` 선언은 Verum의 정리 수준 MSFS
좌표 장치와 함께 작동합니다:

- **`verum audit --arch-corpus`**는 애너테이션된 모든 cog를 순회하며 각 cog의
  `foundation`과 `stratum` 태그를 보고하고, 코퍼스에 연결된 안티패턴 검사를
  실행합니다. 여기에는 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (허용되지 않는 `LAbs`)과 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (cog 간 기반 불일치)가 포함됩니다. 본문 대 선언 기반 검사인
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)는
  컴파일러의 `phase_ats_v`에서 실행됩니다(`verum audit --arch-corpus`는
  `foreign_foundation_constructs`를 비워 둠에 유의).
- **`verum audit --coord`**, **`--coord-consistency`**, **`--no-coord`**는
  증명 항(proof term)에 대해 정리 수준 MSFS 좌표 `(Framework, ν, τ)`를
  계산하고 검증합니다([MSFS 좌표](../../verification/msfs-coord.md) 참조).

권장되는 `(Foundation, Stratum)` 조합 규율:

| Foundation | Stratum | 전형적 Lifecycle |
|------------|---------|-------------------|
| `ZfcTwoInacc` | `LFnd` | 허용되는 모든 상태 (`Definition`, `Conditional`, `Postulate`, CVE 폐쇄가 있는 `Theorem`) |
| `ZfcTwoInacc` | `LCls` | 명시적 고전 가정을 가진 `Definition` / `Conditional` / `Theorem` |
| `ZfcTwoInacc` | `LClsTop` | 반영 타워 이행 아래의 `Postulate` / `Conditional` |
| `Hott` / `Cubical` | `LFnd` | 구성적 일가/입방체(cubical) 콘텐츠 |
| 임의의 값 | `LAbs` | **금지됨** (`AP-011` 및 `CorpusInvariant.NoLAbsClaim`) |

## 6. 계층과 레지스터 혼합 패턴 {#6-stratum-and-the-register-mixing-pattern}

Stratum(`MsfsStratum`)과 [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)은
서로 다르면서 상호 보완적인 검사입니다:

- **`MsfsStratum`**은 `AP-011`과 `CorpusInvariant.NoLAbsClaim`에 의해 강제되는
  cog의 *논리적 추론 약정*(`LFnd` / `LCls` / `LClsTop` / 금지된 `LAbs`)을 등급화합니다.
- **`AP-006 RegisterMixing`**은 CVE L6 반철학적 레지스터 금지
  (`verum_kernel::arch_anti_pattern::check_register_mixing`)를 강제합니다.
  즉, 형식 정리는 cog가 어떤 허용 계층을 차지하든 관계없이 금지된 인식론적 레지스터
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`)를 핵심 근거로
  인용해서는 안 됩니다.

`LCls`나 `LClsTop`에서도 핵심 근거는 구조적이거나 커널에서 이행되거나
`@framework(...)`를 통해 형식적으로 인용된 상태로 유지되어야 합니다.

## 7. 기본 계층 동작 {#7-default-stratum-behaviour}

명시적 `stratum:` 필드가 없는 cog는 `shape_default_for_unannotated()`를 통해
`MsfsStratum.LFnd`를 기본값으로 사용합니다. 이는 가장 보수적인 허용 수준이며,
cog는 기본적으로 구성적으로 유지되고 필요할 때만 명시적으로 `LCls` 또는
`LClsTop`을 선택합니다.

## 8. 실전 예제 — 다중 계층 프로젝트 {#8-worked-example-multi-stratum-project}

```verum
// LFnd-stratum: 프로덕션 코드, 구성적 기반
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// LCls-stratum: 고전적 정리에 사용되는 고전 콘텐츠
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// LClsTop-stratum: 최상위 반영을 포함한 고전 계층
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

코퍼스 감사는 애너테이션된 모든 cog를 순회하며 기반, 계층, 마운트 수, 위반 수를
출력합니다:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

cog당 한 행씩 출력되며 `Stratum` 열에는 표준 태그(`l_fnd`, `l_cls`, `l_cls_top`)가
표시됩니다. `--format json`을 전달하면 `target/audit-reports/arch-corpus.json`에서
`stratum` 필드를 프로그래밍 방식으로 검사하거나 집계할 수 있습니다.

대다수의 cog를 `LFnd`에 두는 것이 건전한 기준선이며, `LCls`나 `LClsTop`으로의
상승은 의도적이고 명시적이어야 합니다.

## 9. 상호 참조 {#9-cross-references}

- [Foundation 기본 요소](./foundation.md) — Stratum과 짝을 이루는 메타이론적 프로파일.
- [Lifecycle 기본 요소](./lifecycle.md) — CVE 7-기호 분류체계.
- [Composition 기본 요소](./composition.md) — `LFnd < LCls < LClsTop`에서의 하한(meet) 의미론.
- [Corpus 기본 요소](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [안티패턴 AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  CVE L6 금지 인식론적 레지스터 인용.
- [안티패턴 AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  표준 계층 허용 가능성 검사 (`stratum ≠ LAbs`).
- [안티패턴 AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  본문 대 선언 기반 정렬.
- [Verification → MSFS coord](../../verification/msfs-coord.md)
  — 정리 수준 `(Framework, ν, τ)` MSFS 좌표 장치.
- [Verification → reflection tower](../../verification/reflection-tower.md)
  — 반영 타워 진단.
