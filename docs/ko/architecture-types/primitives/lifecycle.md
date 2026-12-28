---
sidebar_position: 5
title: "Lifecycle — CVE 7-기호 분류 체계"
description: "Verum이 모든 아키텍처 아티팩트의 성숙도를 부호화하는 방식: 일곱 개의 정규 CVE 글리프에 대응되는 아홉 가지 배리언트입니다."
slug: "/ko/docs/architecture-types/primitives/lifecycle"
locale: "ko"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — CVE 7-기호 분류 체계 {#lifecycle-cve-7-symbol-taxonomy}

모든 Verum cog는 자신의 `ModuleShape.lifecycle`(커널의 `Shape.lifecycle`)을
선언합니다. 이는 [CVE 7-기호 분류 체계](../cve/seven-symbols.md)에서 해당
아티팩트가 차지하는 위치입니다. 이 선언은 감사 메커니즘, 린터, 컴파일러의
안티패턴 카탈로그, 그리고 개발자용 뷰와 감사자용 뷰를 모두 렌더링하는
이중 청중 표면(dual-audience surface)에서 읽습니다.

이 페이지는 운영 레퍼런스입니다. 일곱 기호의 배경이 되는 개념적 이야기는
[CVE — 구성 가능 / 검증 가능 / 실행 가능](../cve/overview.md)을, 정규 글리프
표는 [CVE — 일곱 개의 정규 기호](../cve/seven-symbols.md)를 먼저 읽으시기
바랍니다. 이 페이지는 두 문서를 전제로 합니다.

## 1. Lifecycle 배리언트 {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

아홉 가지 배리언트가 있으며, 그중 일곱 가지는 정규 CVE 글리프에 대응하고
나머지 두 가지(`Plan`과 `Obsolete`)는 하위 호환성을 위해 유지되는 ATS-V
레거시 배리언트입니다.

| 배리언트 | CVE 글리프(`lifecycle_cve_glyph`) | 태그(`lifecycle_tag`) | 순위(`lifecycle_rank`) | 성숙 코퍼스 허용 여부 |
|---------|-----------------------------------|-----------------------|-------------------------|---------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | 예(완전한 CVE 폐포 필요) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | 예 |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | 예 |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | 예 |
| `Plan(target_completion)` | `"Plan"` (레거시) | `"plan"` | 3 | 주석이 없을 때의 레거시 기본값 |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | 커널은 `@plan(...)`을 요구함(`AP-034`, 현재 컴파일러/CLI에서 무조건 발생) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | 아니오 — `strict: true`에서 금지(`AP-035`; 코퍼스 플래그 미연결) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | 아니오 — 인용 시 `AP-033` 발생 |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, 레거시) | `"obsolete"` | 0 | 아니오 — 제거 전 교체 필요 |

## 2. 선언 위치 {#2-declaration-sites}

cog는 자신의 `module …;` 문에 붙는 `@arch_module(...)` 속성에서 Lifecycle을
한 번 선언합니다.

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

두 가지 따름정리가 도출됩니다.

1. **cog당 하나의 Lifecycle.** Lifecycle은 함수별 속성이 아니라 모듈 수준의
   주장입니다. 함수 수준의 검증 세분화는 `@verify(strategy)`(검증 사다리)를
   통해 표현합니다.
   (`verum_kernel::arch_parse::parse_lifecycle`에서 `Hypothesis(...)`는
   현재 `ConfidenceLevel.Medium`으로 정규화되고, `Conditional(...)`은
   조건 목록을 비어 있는 상태로 정규화하며, `Retracted(...)`는
   `replacement`를 `Maybe.None`으로 정규화합니다. `@plan(...)`은 아직
   `DiagnosticContext.has_plan_attribute`로 파싱되지 않습니다.)
2. **기본값과 엄격성.** `@arch_module(...)`에서 `lifecycle`을 생략하면
   `shape_default_for_unannotated()`가 기본값으로
   `Lifecycle.Plan("unspecified")`를 설정합니다. `strict: true`가 설정되면
   파서는 완전한 CVE 폐포(`cve_closure` 또는 세 개의 평면 `cve_closure_*`
   필드)를 요구하고, `AP-035`는 `Lifecycle.Interpretation`을 거부하며,
   `AP-037`은 `declarations.purpose`를 요구하고, `Lifecycle.Theorem(...)`에
   대해서는 `AP-038`이 `declarations.substrate`를 요구합니다.

## 3. Lifecycle 순서와 인용 규율 {#3-lifecycle-ordering-and-citation-discipline}

`Lifecycle` 위의 부분 순서 집합(poset)은 아키텍처 검사기에서 *핵심적인 하중을
담당*합니다. [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)은
모든 직접 인용에 대해 단일하고 엄격한 순위 부등식을 강제합니다.

> 순위가 `R`인 Lifecycle을 가진 cog는 순위가 `≥ R`인 Lifecycle을 가진
> cog만 인용할 수 있습니다(`citing.lifecycle.rank() > cited.lifecycle.rank()`일
> 때마다 위반이 발생합니다).

순위 순서는 다음과 같습니다.

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

순위 부분 순서의 귀결은 다음과 같습니다.

- `[T]` `Theorem` cog(순위 6)는 `[T]` cog(순위 6)를 인용할 수 있습니다.
  엄격하게 더 낮은 순위의 cog(예: 5인 `[D]`/`[C]`, 4인 `[P]`, 또는 2인
  `[H]`)를 인용하면 `AP-009`가 발생합니다.
- `[D]` `Definition` 또는 `[C]` `Conditional` cog(순위 5)는 `[T]`(6), `[D]`(5),
  또는 `[C]`(5)를 인용할 수 있지만, `[P]`(4), `Plan`(3), `[H]`(2), `[I]`(1),
  또는 `[✗]`/`[O]`(0)는 인용할 수 없습니다.
- `[P]` `Postulate` cog(순위 4)는 순위 `≥ 4`를 인용할 수 있으며, 부분 순서를
  따라 아래로도 동일하게 적용됩니다.

흔한 함정은 *추이적(transitive)* 생애주기 퇴행입니다. cog `A`(순위 6)가
cog `B`(순위 6)를 인용하고, 다시 `B`가 cog `C`(순위 2 `[H]`)를 인용하는
경우입니다. 직접 간선 `A → B`는 `AP-009`를 만족하지만, 2-홉 체인 `A → B → C`는
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`를 통해
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)을
발생시킵니다.

## 4. 배리언트별 운영 가이드 {#4-variant-by-variant-operational-guide}

각 배리언트에는 *언제 사용할지*, *어떤 추가 속성을 붙일지*, 그리고 *어떻게
성숙시킬지*에 대한 권장 규율이 있습니다.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**사용 시점:** cog가 완전히 증명되었고, 선언된 `VerifyStrategy`에서 검증
주장이 이행(discharge)되며, 세 가지 CVE 축(구성 가능, 검증 가능, 실행
가능)이 모두 닫혀 있을 때 사용합니다.

**동반 속성:** 공개 함수의 `@verify(certified)`(또는 다른 강력한 전략),
완전한 `cve_closure`(레코드 `cve_closure: CveClosure { ... }` 또는 평면
`cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E`), 그리고 선택적으로
인용된 외부 결과를 위한 `@framework(...)` 마커를 함께 사용합니다. **엄격
모드**에서는 cog가 다음도 선언해야 합니다.

- `declarations.purpose: Maybe.Some(Purpose { ... })` — 감사를 경계 짓는
  선언된 임계값([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  인지 기질 공개([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — `Foundation`이 여섯 개의
  CHL 도메인 프로파일 `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  **바깥**에 있을 때마다 필수([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**E 축의 의미.** [CVE 3-축 §3.0](../cve/three-axes.md#three-senses)에 따라
`[T]` Theorem은 **`StructuralReadiness`** 의미의 E를 요구합니다. "현재
프로덕션에서 실행 중"(`CurrentExecution`)과 "과거에 실행됨"(`PostFactumChronicle`)은
서로 다른 개념이며, 이를 구조적 준비 상태와 혼동하는 것은 레지스터 충돌입니다.

**강제 방식.** 완전히 닫힌 CVE 삼중쌍 없이 `Lifecycle.Theorem(...)`을 선언하면
**`strict` 플래그와 무관하게** `verum_kernel::arch_anti_pattern`에서 `Error`
심각도로 [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)가
발생합니다(AT-2 폐포 `check_theorem_cve_required_v`). `CveIncomplete`는
미이행 의무(`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`)로 분류되므로, 일반
컴파일에서는 증명 부채가 의존 모듈로 연쇄 전파되지 않도록 `ATS-V-AP-010`을
포함한 경고로 표시하는 반면, `verum arch check --strict`와 `verum audit`는
이를 실패 오류로 처리합니다(또한 `strict: true`는 파싱 시점에 세 CVE 필드를
모두 요구합니다). 표준 라이브러리 헤더가 기본으로 `Lifecycle.Definition`을
사용하는 이유가 바로 여기에 있습니다. 정리를 주장하지 않고 표면만 정의하는
모듈은 그 사실을 정직하게 밝히고, CVE 폐포가 갖춰졌을 때 함께 `Theorem`으로
승격합니다.

**성숙 경로:** 없음 — `[T]`는 종단 상태입니다. `[T]`를 *철회*하려면
`Lifecycle.Retracted(reason, Maybe.Some(replacement))`로 전이하시기 바랍니다.

**예제:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**사용 시점:** cog가 *경계(boundary)* — 타입, capability 온톨로지 항목, 설정
상수 — 를 확립할 때 사용합니다. 증명할 정리가 없으며, 정의 자체가 내용입니다.

**동반 속성:** 프로토콜 파생을 위한 `@derive(...)`, FFI 관련 레코드를 위한
`@repr(C)`.

**성숙 경로:** 없음 — `Definition`은 종단 상태입니다. 경계에 형식적 의무
이행이 필요한 정리가 추가되면 완전한 CVE 폐포와 함께 `Conditional` 또는
`Theorem`으로 승격하시기 바랍니다.

**예제:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**사용 시점:** cog가 *열거된 가정 아래에서* 증명되었을 때 사용합니다. 가정
바깥에서는 cog의 주장이 적용되지 않습니다. 증명이 외부 불변식(OS 보장,
하드웨어 동작, 또는 명시적 프로토콜 전제 조건)에 의존할 때 유용합니다.

**동반 속성:** 조건부 속성을 이행하는 함수에 `@verify(formal)`(또는 더 강한
전략)을 사용합니다.

**성숙 경로:** 조건을 이행하여(`[T]`로 이동) 승격하거나, 조건을 만족할 수
없다면 `[H]`로 강등합니다.

**예제:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(참고: `parse_lifecycle`은 현재 `Lifecycle.Conditional(...)`을 허용하고
파싱된 `Shape`에 빈 조건 목록을 저장합니다.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**사용 시점:** cog가 내부 증명 *없이*, 동료 심사를 거친 논문, 공개된 증명
코퍼스, 또는 커널 의무 이행 공리와 같은 외부 인용의 근거에 의해 수용될 때
사용합니다.

**동반 속성:** 공리화된(postulated) 공리에 `@framework(name, "citation")`
또는 `@kernel_discharge("...")`를 부여하여 `verum audit --framework-axioms`와
`verum audit --arch-discharges`가 이를 열거할 수 있도록 합니다.

**성숙 경로:** 일반적으로 종단 상태입니다. 공준을 내재화하려면(외부 신뢰를
내부 증명으로 대체하려면) `[C]` 또는 `[T]`로 승격하고 프레임워크 공리
인용을 제거하시기 바랍니다.

**예제:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(레거시)* {#4-5-plan-targetcompletion-text-legacy}

**사용 시점:** 약정된 작업이지만 아직 구현되지 않았을 때 사용합니다. 외부
인용의 뒷받침을 지니는 `[P]` Postulate와는 구별됩니다. 또한 주석이 없는
경우 `shape_default_for_unannotated()`에서 기본 `lifecycle`로 사용됩니다
(`Lifecycle.Plan("unspecified")`).

**유지 이유.** 기존 `@arch_module(lifecycle: Lifecycle.Plan(...))` 선언은
하위 호환성을 위해 계속 지원됩니다.

**대체 지침.** 새 코드에서는 `Lifecycle.Hypothesis(ConfidenceLevel.Medium)`에
명시적 성숙 계획을 짝짓고(`@plan(...)`은 아직
`DiagnosticContext.has_plan_attribute`에 연결되지 않음에 유의), 인용된
가정에는 `Postulate`를, 조건부 증명에는 `Conditional`을 사용하는 것이
좋습니다.

**감사 처리.** `Plan`은 순위 `3`(순위 2인 `Hypothesis`보다 높고 순위 4인
`Postulate`보다 낮음)과 태그 `"plan"` / 글리프 `"Plan"`을 가집니다. 그
자체로 오류를 유발하지는 않지만, 더 높은 순위의 cog(`Theorem`, `Definition`,
`Conditional`, `Postulate`)가 `Plan` cog를 인용하면 `AP-009 LifecycleRegression`이
발생합니다.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**사용 시점:** 아직 증명이나 테스트가 없는 가설 단계 또는 활발한 설계 단계일 때
사용합니다. 커널 술어 `check_hypothesis_without_maturation_plan`에서는
`ctx.has_plan_attribute`가 없는 `[H]` cog가
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)를
발생시킵니다(엄격 모드에서는 `Error`, 소프트 모드에서는 `Warning`). 현재
컴파일러 및 CLI 패스에서는 `@plan(...)`이 아직 `has_plan_attribute`로
파싱되지 않으므로, `AP-034`가 모든 `Lifecycle.Hypothesis` cog에서
발생합니다(또한 `parse_lifecycle`은 파싱된 신뢰 수준을
`ConfidenceLevel.Medium`으로 정규화합니다).

**동반 속성:** `@plan(target: "...", milestones: [...])`
(`has_plan_attribute`에 연결될 때까지 문서화 관례).

**성숙 경로:** cog가 성숙함에 따라 다음과 같이 전이합니다.

- 명시적 가설 아래 증명이 확보되면 `Conditional(...)`로,
- 완전한 CVE 폐포와 함께 무조건적 증명이 확보되면 `Theorem(...)`으로, 또는
- 가설이 폐기되거나 반증되면 `Retracted(...)`로 전이합니다.

**예제:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**사용 시점:** 세 가지 CVE 축이 모두 부재하고 성숙 계획도 없는 상태로 cog가
작성되었을 때 사용합니다. *오직 과도기적 용도*입니다. 성숙한 코퍼스에는
`[I]` 항목이 0개여야 합니다. 즉 모든 Interpretation은 배포 전에 더 높은
상태로 성숙하거나 제거되어야 합니다.

`strict: true` 모드에서(또는 커널 검사에서 `ctx.in_mature_corpus`가 설정된
경우 — 현재 `phase_ats_v`와 `verum audit --arch-corpus`는
`in_mature_corpus`를 `false`로 남겨두므로 컴파일러/CLI 경로에서는
`strict: true`만 이를 발동시킴) `Lifecycle.Interpretation(...)`을 선언하면
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)가
발생하며(`Error`), `lifecycle_is_mature_corpus_forbidden`은 오직
`Interpretation`에 대해서만 `true`를 반환합니다.

**성숙 경로:** 증명하거나(`→ [T]` / `[C]`), 계획과 함께 강등하거나(`→ [H]` +
`@plan(...)`), 삭제합니다.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**사용 시점:** 아티팩트가 반증되었거나, 사용 중단(deprecated)되었거나,
범위에서 제외되어 의도적으로 철회되었을 때 사용합니다. 이 기록은 감사
연대기에 *부정적 사례(negative example)*로 보존됩니다.

철회되지 않은 모든 Lifecycle에서 `[✗]` cog를 인용하면 인용하는 cog의
순위와 관계없이 `Error` 심각도로
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)가
발생합니다. (`[✗]` cog가 다른 `[✗]` cog를 인용하는 것은 연대기 연결을 위해
허용됩니다.)

**예제:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(참고: `parse_lifecycle`은 현재 첫 번째 문자열 인수를 `reason`으로
캡처하고 `replacement`를 `Maybe.None`으로 설정합니다.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(레거시)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**사용 시점:** 사용 중단되었고 제거가 예정된 경우입니다. `[✗]` Retracted보다
덜 엄격합니다. 호출자가 마이그레이션하는 동안 아티팩트는 계속 동작하며,
이를 인용해도 `AP-033`은 발생하지 않습니다(다만 더 높은 순위의 cog가
순위 0인 `Obsolete` cog를 인용하면 여전히 `AP-009 LifecycleRegression`이
발생합니다).

**대체 지침.** 새 코드에서는 명시적 철회에
`Lifecycle.Retracted(reason, Maybe.Some(replacement))`를, `[D]` 경계 모듈에는
`Lifecycle.Definition`을 사용하는 것이 좋습니다.

## 5. 컴파일 타임 검사 요약 {#5-compile-time-checks-summary}

아키텍처 타입 검사기는 `verum_kernel::arch_anti_pattern` 및
`verum_kernel::arch_parse`에서 다음과 같은 Lifecycle 관련 검사를 강제합니다.

| 검사 | 코드 / 오류 | 발동 시점 |
|-------|--------------|---------------|
| 인용하는 cog의 순위가 인용되는 cog보다 엄격하게 높음 | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | 직접 인용 |
| 추이적 체인(`depth ≥ 2`)이 더 낮은 순위의 cog에 도달함 | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | 추이적 피어 탐색 |
| 완전한 CVE 폐포가 없는 `Lifecycle.Theorem(...)` (또는 CVE 축이 누락된 `strict: true`) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | 선언 / 아키텍처 검사 |
| 활성 cog가 `[✗]` `Retracted` cog를 인용함 | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | 직접 인용 |
| `has_plan_attribute`가 없는 `[H]` `Hypothesis` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | 선언 위치 (`@plan` 미연결로 인해 현재 모든 `Hypothesis` cog에서 발생) |
| `strict: true` (또는 커널 `in_mature_corpus`) 내의 `[I]` `Interpretation` | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | 선언 위치 (컴파일러/CLI에서는 `strict: true`) |
| `declarations.substrate`가 없는 엄격한 `[T]` `Theorem` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | 선언 위치 |
| `declarations.anchoring` 없이 비-CHL 기초론 아래에 있는 `[T]` `Theorem` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | 선언 위치 |

이 모든 검사는 런타임 오버헤드 없이 컴파일 타임이나 감사 시점에 정적으로
실행됩니다.

## 6. 감사 시점 열거 {#6-audit-time-enumeration}

`verum audit --arch-corpus`는 주석이 달린 모든 cog를 순회하고, 코퍼스
전반에 걸쳐 46개의 안티패턴 검사를 모두 실행하며, cog별 표를 출력하고,
`target/audit-reports/arch-corpus.json`(각 cog의 `lifecycle_tag`,
`foundation`, `stratum`, `mount_count`, `violations`를 기록)을 작성합니다.

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

`--format json`을 전달하면 후속 아카이브나 생애주기 분포 질의를 위해
구조화된 JSON 페이로드를 표준 출력(stdout)으로 직접 내보냅니다.

## 7. 프로그래밍 방식 접근 {#7-programmatic-access}

양측 모두 [`cross-side-pin`](../cross-side-pin.md)으로 고정된 정렬된 순수
데이터 접근자를 노출합니다.

**Verum 측 (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — 단일 토큰 태그
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — 정규 글리프
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — `AP-009`와 `AP-024`에서 사용하는
  정수 순위 `0..=6`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  `Interpretation(_)`일 때만 `true`.

**커널 측 (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — `{ tag, cve_glyph, rank }`를
  반환하는 단일 진실 공급원.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()`, 그리고
  `lifecycle.is_mature_corpus_forbidden()` — `meta()`에 대한 투영.

## 8. 상호 참조 {#8-cross-references}

- [CVE 개요](../cve/overview.md) — 보편적 정확성 프레임.
- [CVE — 일곱 개의 정규 기호](../cve/seven-symbols.md) — 글리프 레퍼런스.
- [CVE — 7개 계층](../cve/seven-layers.md) — 계층화된 CVE 적용에서
  Lifecycle이 위치하는 곳.
- [Shape](./shape.md) — Lifecycle이 하나의 필드로 포함되는 집합적 전달체.
- [안티패턴 AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [안티패턴 AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [안티패턴 AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [안티패턴 AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [안티패턴 AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [안티패턴 AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
