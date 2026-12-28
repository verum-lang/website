---
sidebar_position: 4
title: "CVE — 일곱 가지 표준 기호"
description: "모든 Verum 산출물을 분류하는 7개 기호 분류학: [T] [D] [C] [P] [H] [I] [✗]."
slug: "/ko/docs/architecture-types/cve/seven-symbols"
locale: "ko"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — 일곱 가지 표준 기호 {#cve-seven-canonical-symbols}

## 문서 CVE 자기 적용 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` 정의(일곱 가지 기호는 여기서 정의되며, 다운스트림
위치들은 이 정의를 사용합니다). 교차 측 고정 검사:
`crates/verum_kernel/tests/k_arch_v_alignment.rs`의
`pin_lifecycle_variants_aligned`.

모든 Verum 산출물은 일곱 가지 표준 CVE 상태 중 정확히 하나를 지니며,
이는 간결한 기호(glyph)로 표출됩니다. 이 기호들은 감사 보고서 전반,
[`Lifecycle`](../primitives/lifecycle.md) ATS-V 기본 요소, 그리고 컴파일러,
린터, LSP가 출력하는 진단 메시지에서 사용됩니다.

이 일곱 가지는 [CVE 진리표](./seven-configurations.md)의 *모든* 생산적
셀을 포괄합니다. 표에 표시되지 않은 구성들은 누락된 것이 아니라 실제로는
과도기적이거나 도달 불가능한 상태입니다("검증 가능하지만 구성적이지 않은"
주장은 안정적이지 않습니다).

## 1. 분류학 한눈에 보기 {#1-the-taxonomy-at-a-glance}

| 기호 | 배리언트 이름 | C | V | E | 한 줄 요약 |
|---|---|---|---|---|---|
| `[T]` | Theorem | 존재 | 존재 | 존재 | 완전 폐쇄 — 증명되었고 실행 가능하며 가장 강력한 주장. |
| `[D]` | Definition | 존재 | 자명 | 존재 | 선언에 의해 설정된 경계; 증명할 내용 없음. |
| `[C]` | Conditional | 조건부 | 조건부 | 조건부 | 나열된 가설 하에서 증명됨. |
| `[P]` | Postulate | 존재 | 외부 | 존재 | 외부 인용을 통해 수용됨. |
| `[H]` | Hypothesis | 부분적 | 부재 | 부재 | 성숙 계획을 갖춘 추측성 상태. |
| `[I]` | Interpretation | 부재 | 부재 | 부재 | 기술(descriptive) 전용; 과도기적 상태. |
| `[✗]` | Retracted | 해당 없음 | 해당 없음 | 해당 없음 | 철회됨; 부정적 예시로 기록 보존. |

별도의 레거시 상태인 `Obsolete`(`lifecycle_cve_glyph`가 `"O"`로 렌더링)는
"사용 중단됨, 제거 예정"을 위해 유지됩니다. 이는 `[✗]` 철회(Retracted)보다
*덜* 엄격합니다. 즉, 산출물은 여전히 작동하지만 교체될 예정입니다. 새
코드에서는 의도적인 거둠에 대해 `[✗]`를 사용하는 것이 좋습니다.

### 1.1. E(실행 가능성)의 세 가지 의미 {#three-senses-of-e}

CVE-E 축은 "실행 가능(executable)"의 운용상 서로 다른 세 가지 의미를
명확히 구분합니다. 표준적인 명확화는
[세 축 §3.0](./three-axes.md#three-senses)을 참조하십시오.

| 의미 | 뜻 | E 축의 표준인가? |
|---|---|---|
| **구조적 준비 상태(Structural readiness)** | 산출물이 적절한 환경에 배포 가능한 작동 표현을 허용함 | 예 — 이것이 바로 E 축입니다 |
| **현재 실행(Current execution)** | 산출물이 현재 프로덕션에서 실행 중임 | 더 강함 — L0 성숙도를 특징지으며, E 축이 아닙니다 |
| **사후 연대기(Post-factum chronicle)** | 과거 실행의 누적 이력 | §15 안티프래질리티 연대기의 재료이며, E 축이 아닙니다 |

Verum 측 `ExecutabilitySense` 열거형
(`core.architecture.types.ExecutabilitySense`)은 세 가지를 모두
노출하며, 건전성 고정 검사 `executability_sense_canonical_unique`
(`core/architecture/types.vr`)는 정확히 하나(`StructuralReadiness`)만이
CVE-E를 정초하도록 강제합니다. 이 의미들을 혼동하는 것은 레지스터 충돌이며
조용한 감사 연대기 결함을 낳습니다(감사에서는 "실행 가능"으로 읽히지만
산출물을 배포할 수 없거나, 그 반대가 발생함).

일곱 가지 기호 분류학은 **구조적 준비 상태라는 의미**에서 E를 다룹니다.
`[T]` 정리(Theorem)는 산출물이 단순히 "오늘 실행 중"이거나 "어제 실행되었음"이
아니라 배포 가능할 것을 요구합니다.

## 2. Lifecycle 부분순서(poset) {#2-the-lifecycle-poset}

일곱 가지 기호(및 레거시 `Plan`과 `Obsolete`)는 `rank` 아래에서
부분순서(partial order)를 이룹니다.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
안티패턴은 이 순서를 사용하여 높은 순위의 산출물에서 엄격히 더 낮은
순위의 피인용 산출물로 향하는 인용을 거부합니다.

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (peers)     │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V legacy — committed but not built)    │
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (peers)         │
                                                            │
   ↑ 높은 순위의 산출물은 높은 순위의 산출물을 인용할 수 있음 ──┘
   ↓ 높은 순위의 산출물은 낮은 순위의 산출물을 인용해서는 안 됨
```

이 부분순서는 전순서(total order)가 아닙니다. `[D]`와 `[C]`는 동등
순위(rank 5)이고, `[✗]`와 `[O]`는 동등 순위(rank 0)입니다. 이 부분순서는
import, mount 및 `composes_with` 간선 전반에 걸쳐 보존됩니다. `[T]`
cog가 `[H]` cog를 인용하면 인용하는 cog의 이름, 인용되는 cog의 이름,
그리고 순위 차이를 담은 컴파일 타임 `LifecycleRegression` 진단이 발생합니다.

## 3. 기호별 상세 명세 {#3-glyph-by-glyph-specification}

### 3.1 `[T]` 정리(Theorem) — 완전한 CVE 폐쇄 {#3-1-t-theorem-full-cve-closure}

**배리언트:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — 세 축 모두 긍정적입니다.

**생성자:** 명시적, 계산 가능, 일급(first-class).
**검사:** 알고리즘적, 유계, 커널 검사 가능.
**실행 가능:** 런타임 검증 폴백 없이 실행 가능한 코드로 추출됨.

**사용 시기:** 산출물이 완전히 증명되었고, 증명이 신뢰 커널에 의해
재검사되었으며, 런타임 동작이 명세와 일치할 때 사용합니다. Verum이 내릴
수 있는 가장 강력한 주장입니다. `Theorem` cog는 다른 모든 생명주기에서
인용될 수 있고, 모든 타겟으로 추출될 수 있으며, "안전 필수(safety-critical)"
레이블을 붙일 수 있는 유일한 생명주기입니다.

**구체적 예시:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

`@verify(certified)` 데코레이션은 교차 검증된 검증 엔진으로 사후 조건을
해소하고, 증명 인증서를 내보낸 뒤, 커널을 통해 이를 재검사합니다.
`Lifecycle.Theorem("v1.0")` 어노테이션은(AT-2 / `AP-010`에 따른 필수
CVE-폐쇄 필드들과 함께) 이 사실을 아키텍처 계층에 고정합니다.

### 3.2 `[D]` 정의(Definition) — 선언에 의한 경계 {#3-2-d-definition-boundary-by-fiat}

**배리언트:** `Lifecycle.Definition`

**CVE:** C ∧ 자명 ∧ E — 생성자 존재, 검사 자명(정의에는 검증할 내용이
없음), 자명한 의미에서 실행 가능(정의는 자기 자신으로 축약됨).

**사용 시기:** 산출물이 *경계* — 타입 선언, 기능 권한 온톨로지 항목,
기초 상수 — 를 설정할 때 사용합니다. 증명해야 할 정리가 없으며, 정의
*자체*가 내용입니다.

**구체적 예시:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl`은 이 코드베이스에서 데이터베이스 URL이 무엇을 의미하는지
정의합니다. 정의 자체에 대해 증명할 정리는 없으며, `DatabaseUrl`을 생성하는
다운스트림 코드가 정제를 만족해야 하지만 정의의 CVE 상태는 `[D]`입니다.

### 3.3 `[C]` 조건부(Conditional) — 가설 하에서 증명됨 {#3-3-c-conditional-proven-under-hypotheses}

**배리언트:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *나열된 조건들에 대해 상대적*입니다. 조건 밖에서는
산출물이 정의되지 않으며, 조건 안에서는 `[T]` 정리처럼 읽힙니다.

**사용 시기:** 증명이 산출물 자체에서는 해소하지 않는 가정들 — 전형적으로
기능 권한 제한, 환경 불변식, 또는 외부 건전성 주장 — 에 의존할 때
사용합니다. 다운스트림 감사자가 호출 지점에서 조건들을 검증할 수 있도록
조건들은 원문 그대로 나열됩니다.

**구체적 예시:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

이 함수의 정확성은 `fs.realpath`가 정규 경로를 반환한다는 조건 — 주변
OS가 프로그램에 보장해야 하는 성질 — 에 달려 있습니다. 감사자는 외부에서
조건들을 검증하며, 산출물 자체는 `[C]`입니다.

### 3.4 `[P]` 공준(Postulate) — 인용을 통해 수용됨 {#3-4-p-postulate-accepted-via-citation}

**배리언트:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ 외부 ∧ E — 생성자 존재, 검사는 신뢰할 수 있는 외부 기반에
위임됨, 실행 가능.

**사용 시기:** 산출물이 내부 증명 *없이* 외부 인용 — 동료 심사를 거친 논문,
공개된 증명 코퍼스, 커널 해소 공리 — 의 힘으로 수용될 때 사용합니다.
인용은 필수이며 기계가 읽을 수 있어야 합니다.

**구체적 예시:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

이 cog는 자신의 내용이 커널의 `K-Universe-Ascent` 규칙에 놓여 있으며,
그 규칙 자체가 신뢰 기반에 의해 수용됨을 선언합니다. `@framework(...)`는
모듈 내부의 `axiom` / `theorem` / `lemma` / `corollary` 선언에
부착되며(`module` 헤더 자체에는 부착되지 않음), 이를 통해
`verum audit --framework-axioms`가 인용된 각 항목을 나열할 수
있습니다.

### 3.5 `[H]` 가설(Hypothesis) — 계획을 동반한 추측 {#3-5-h-hypothesis-speculative-with-a-plan}

**배리언트:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C-부분적 ∧ V-부재 ∧ E-부재 — 정식화는 존재할 수 있으나 검사도
없고 실행 가능 형태도 없습니다.

**사용 시기:** 산출물이 팀이 걸고 있는 하나의 *가설적 시도(bet)* —
정식화되고 신뢰도 등급(`Low` / `Medium` / `High`)이 부여되었지만 아직
증명되거나 구현되지 않은 상태 — 일 때 사용합니다. `[H]` 산출물은 성숙
계획과 짝을 이룹니다. 커널 카탈로그에서 계획이 없는 가설은
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)을
촉발합니다. (현재 파서/컴파일러 패스에서는 `@plan(...)`이 아직
`DiagnosticContext.has_plan_attribute`에 연결되어 있지 않아 현재는
모든 `Lifecycle.Hypothesis` cog에서 `AP-034`가 발생합니다. 또한
`parse_lifecycle`은 `Hypothesis(...)`를 `ConfidenceLevel.Medium`으로,
`Conditional(...)`을 빈 조건 목록으로, `Retracted(...)`를
`replacement: Maybe.None`으로 정규화합니다.)

**구체적 예시:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

이 cog는 활발히 설계 중입니다. 프로덕션 코드는 이를 인용해서는 안 됩니다.
`[T]` 정리(rank 6)나 그보다 높은 순위의 cog에서 `[H]`(rank 2)를 인용하면
`AP-009 LifecycleRegression`이 촉발됩니다(다중 홉 사슬은
`AP-024 TransitiveLifecycleRegression`을 촉발합니다).

### 3.6 `[I]` 해석(Interpretation) — 기술 전용 {#3-6-i-interpretation-descriptive-only}

**배리언트:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** C-부재 ∧ V-부재 ∧ E-부재 — 세 축 중 어느 것도 존재하지 않습니다.
산출물은 *오직* 기술적 산문으로만 존재합니다.

**사용 시기:** *과도기* — 산출물이 기록되기는 했지만 아직 상위 상태 중
어느 것으로도 재발화(re-articulate)되지 않았을 때 사용합니다. 성숙한
코퍼스에는 `[I]` 항목이 0개여야 합니다.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)는
`strict: true` 모드나 성숙한 코퍼스 내부에 선언된 cog의 모든 `[I]`
어노테이션을 플래그 처리합니다. 이 진단은 작성자에게 상태를 격상시키거나
(계획을 갖춘 `[H]`, 조건을 갖춘 `[C]`, 또는 그 이상) 어노테이션을
제거하도록 강제합니다.

**이 상태가 존재하는 이유:** 초기 아키텍처 탐색 중에는 C/V/E 장치가
실현되기 전에 일부 산출물이 먼저 기록됩니다. 이 상태를 "todo" 대신
`[I]`로 명명함으로써 팀이 이를 명시적으로 성숙시키거나 명시적으로
철회하도록 강제합니다. 즉, `[I]`에서 "프로덕션 상태"로 슬그머니 넘어가는
경로는 존재하지 않습니다.

### 3.7 `[✗]` 철회(Retracted) — 거두어짐 {#37-retracted--withdrawn}

**배리언트:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** 해당 없음 — 산출물이 거두어졌습니다.

**사용 시기:** 이전에 선언된 산출물이 반박되었거나, 사용 중단되었거나,
교체되었을 때 사용합니다. 기록은 감사 연대기에 *부정적 예시*로 보존되지만,
어떤 활성 cog도 `[✗]`를 인용할 수 없습니다.

`[✗]` 어노테이션은 반드시 다음을 포함해야 합니다.

1. `reason` — 왜 철회되었는가? (반박됨, 교체됨, 범위에서 제거됨 등)
2. 선택적 `replacement` — 이를 대체하는 산출물의 표준 이름(있는 경우).

활성 생명주기에서 `[✗]` cog를 인용하면 컴파일 타임 오류
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033))가
발생합니다.

## 4. 레거시 `Plan` 및 `Obsolete` 배리언트 {#4-the-legacy-plan-and-obsolete-variants}

하위 호환성을 위해 두 개의 `Lifecycle` 배리언트가 추가로 존재합니다.

- **`Plan(target_completion: Text)`** — "약속되었으나 아직 구현되지 않음"을
  뜻하는 ATS-V 레거시 배리언트입니다. `[P]` 공준(Postulate)과 구별되며,
  `lifecycle_cve_glyph`는 문자 그대로 `"Plan"`(7개 기호 알파벳 외부)을
  반환합니다. 새 코드에서는 `[H]` 가설(성숙 계획을 동반하되, `@plan(...)`은
  아직 `has_plan_attribute`에 연결되어 있지 않음에 유의)이나 스텁 구현을
  갖춘 `[D]` 정의를 사용하는 것이 좋습니다.
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** — "사용 중단됨,
  제거 예정"을 뜻하는 레거시 배리언트입니다(`lifecycle_cve_glyph`에 의해
  `"O"`로 렌더링됨; 커널 필드 `deprecation_reason`). `[✗]` 철회(Retracted)와
  구별됩니다. 산출물은 여전히 작동하지만 교체될 예정입니다. 역사적
  산출물은 이 배리언트를 유지하며, 새로운 사용 중단 선언은 `[✗]`를
  사용하는 것이 좋습니다.

일곱 가지 표준 기호가 *기본* 분류학이며, 레거시 배리언트는 마이그레이션을
위해 존재합니다.

## 5. 표면별 기호 렌더링 {#5-glyph-rendering-across-surfaces}

| 표면 | `[T]` 정리(Theorem)의 렌더링 |
|---|---|
| 소스 코드(Verum) | `Lifecycle.Theorem("v1.0")` |
| 진단 메시지 | `[T]` |
| 커널 `verum_kernel::arch::Lifecycle::meta()` | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| 감사 코퍼스 JSON (`--arch-corpus`) | `"lifecycle_tag": "theorem"` |
| LSP 호버 (`verum_lsp/src/hover.rs`) | 아직 렌더링되지 않음 (LSP 호버는 현재 `@arch_module` / `Lifecycle` 기호가 아닌 항목 타입/문서를 표시함) |

`verum export`는 `typed-ir`과 `owl2-fs`만 지원하며, 외부 증명 보조기 정리 내보내기(`coq`, `lean`, `agda`, `dedukti`, `metamath`)는 종료 코드 `106`과 함께 안전하게 실패(fail-closed) 거부합니다(추상 커널 규칙 스키마 카탈로그만 `verum audit --kernel-soundness`를 통해 별도로 출력됩니다).

렌더링은 버전 전반에 걸쳐 안정적입니다. 표준 기호 토큰은 `"T"`, `"D"`,
`"C"`, `"P"`, `"H"`, `"I"`, `"✗"`(유니코드 투표 X, U+2717)이며, 레거시
`Obsolete`용 `"O"`와 레거시 `Plan`용 `"Plan"`이 추가됩니다.

## 6. cog의 CVE 기호에 대한 프로그래밍 방식 접근 {#6-programmatic-access-to-a-cog-s-cve-glyph}

**Rust 커널 측**에서는 `verum_kernel::arch::Lifecycle`이
`.cve_glyph() -> &'static str`, `.tag() -> &'static str`, 그리고
`.rank() -> u8`을 노출합니다(모두 `verum_kernel::arch::Lifecycle::meta()`에 대한 얇은 프로젝션).

**Verum 표준 라이브러리 측**에서는 `core.architecture.types`가
`ModuleShape.lifecycle`에 대해 대응하는 순수 데이터 함수
`lifecycle_cve_glyph`, `lifecycle_tag`, 그리고 `lifecycle_rank`를
노출합니다.

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

도구 및 Verum 측 소비자는 배리언트 이름에서 기호를 다시 유도하지 말고
이 표준 접근자를 호출해야 합니다. 전체 `Lifecycle` 타입 선언 및 헬퍼
목록은 [`core.architecture.types.Lifecycle`](../primitives/lifecycle.md)를
참조하십시오.

## 7. 교차 참조 {#7-cross-references}

[세 축 §5](./three-axes.md#5-cross-references)에서 도입된 관례에 따른
관계 표지입니다.

- *프레임:* [세 축](./three-axes.md) — 구성 조합이 이 일곱 기호를 산출하는 직교 C/V/E 축.
- *프레임:* [일곱 가지 구성](./seven-configurations.md) — 각 기호의 기저를 이루는 진리표 의미론.
- *정교화:* [일곱 개 계층](./seven-layers.md) — 객체 / 증명 / 방법 / 기초 / 형상 / 의사소통 / 프레임 전반에 걸친 CVE 프레임의 계층별 적용.
- *정교화:* [발화 위생](./articulation-hygiene.md) — 자기 적용에 대한 CVE-L6 레지스터 금지 사항.
- *운용화:* [primitives/lifecycle](../primitives/lifecycle.md) — 이 기호들을 담는 ATS-V `Lifecycle` 기본 요소.
- *운용화:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) 및 [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) — 생명주기 순서를 소비하는 안티패턴.
