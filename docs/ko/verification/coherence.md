---
title: "연산 정합성(Operational coherence) (VVA-6 표준 라이브러리 표면)"
sidebar_position: 20
description: "alpha-cert / epsilon-cert 연산 정합성을 위한 표준 라이브러리 전달자, 3치 결정 가능성 판정 및 검증 수준입니다."
locale: "ko"
canonicalId: "verification/coherence"
canonicalSha256: "907b665d379d99b5"
slug: "/ko/docs/verification/coherence"
---

# 연산 정합성 (VVA-6 표준 라이브러리 표면) {#operational-coherence-vva-6-stdlib-surface}

VVA Part B의 **VVA-6** 장에서는 α-인증서와 ε-인증서를 연관 짓는 연산 정합성
규율(MSFS §10 및 Diakrisis 18.T₁ / 18.T₂ / 18.T₃의 AC/OC 이중성)을
명세합니다. 전체 커널 수준의 결정 규칙은 아직 보류 중이지만, 표준 라이브러리는
사용자 코드와 감사 워커 모두가 소비하는 타입 지정 전달자 프로토콜, 왕복 증거
표현, 3치(three-valued) 결정 가능성 판정 및 검증 수준 표면을 제공합니다.

## 빠른 시작 {#quick-start}

동일한 계약이 여러 검증 전략에 걸쳐 일관되게 해소되도록 `@verify(formal)` 아래에서 다중 절 사후 조건(`result >= a`, `result >= b`, `result >= 0`)을 증명해 보겠습니다:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## 검증 사다리의 Coherent 전략 {#coherent-strategies-on-the-verification-ladder}

세 가지 연산 정합성 전략은 컴파일러 AST(`verum_ast::attr::VerificationMode`)와
표준 라이브러리(`core.verify.level.VerificationLevel`) 전반에 공유됩니다:

| 전략 | ν | 동작 |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + 기호적 ε-명제. 다항 시간; CI 예산 ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + 런타임 ε-모니터. 트레이스 유계; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | α/ε 양방향 검사(엄격). 단일 지수 시간; ≤ 30 min |

`core.verify.level.VerificationLevel`은 12개의 배리언트(`Runtime`, `Static`,
`Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`)를 노출하는 반면,
컴파일러 AST `verum_ast::attr::VerificationMode`는 14개의 배리언트(동일한 12개에
`@verify(complexity_typed)`용 `ComplexityTyped`와 `@verify(assume)`용 `Assume`을
추가)를 정의합니다.

술어 `requires_coherence_checker(level)`은 `level`이 세 가지 Coherent
배리언트 중 하나일 때만 `true`를 반환하므로, 검증 디스패치가 연산 정합성
검증 의무를 표준 SMT 포트폴리오와 구분할 수 있습니다.

## `core/verify/coherence.vr` — 표준 라이브러리 표면 {#core-verify-coherence-vr-stdlib-surface}

`core.verify.coherence` 모듈은 왕복 증거, 판정 분류기, 양방향 전달자
프로토콜, 보조 투영 함수 및 항등 참조 인스턴스를 내보냅니다:

```verum
mount core.verify.coherence;

// Diakrisis 108.T 왕복 항등성
// α → ε(α) → α(ε(α)) ≃ α 및 쌍대 ε → α(ε) → ε(α(ε)) ≃ ε에 대한 구성적 증거.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// α-cert ⟺ ε-cert 대응을 위한 3치(three-valued) 분류기.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict`는 `PartialEq`, `Eq`, `Display`, `Debug`도 구현합니다.

### `RoundTripWitness` 배리언트 {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — α-cert와 ε-cert가 구성상 일치할 때
  (예: 자동 유도된 `epsilon(α)` 실행 기록) 사용하는 자명한 구성적 항등 증거입니다.
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — 왕복 동치를
  확립하는 짝지어진 표현(articulation) 태그와 실행(enactment) 태그를 담은
  명시적 증거입니다.

### `CoherenceVerdict` 배리언트 {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — 유한하게 공리화된 정리로, Diakrisis 18.T₂에
  따라 α/ε 모두 단일 지수 시간 내에 종료됩니다. 프로덕션 준비가 완료된
  정합성 행에 대해 기대되는 판정입니다.
* **`CoherenceVerdict.SemiDecidable { bound }`** — 균일한 종료 한계 없이
  준결정(semi-decision) 절차가 존재하는 경우입니다(예: Lurie HTT나
  Schreiber DCCT처럼 비도달 기수(inaccessible cardinal)를 가로지르는
  프레임워크 공리화). `bound`에는 준결정 절차의 형태를 설명하는 인용 텍스트가
  담깁니다.
* **`CoherenceVerdict.Undecidable { reason }`** — 일반적으로 α-cert / ε-cert
  대응이 결정 불가능한 경우입니다(예: 게이지 동치 검사가 co-RE인 분류 스택 인식
  MSFS 정리).

`coherence_verdict_is_decidable`은 `CoherenceVerdict.Decidable`일 때만
`true`를 반환합니다. `coherence_verdict_tag`는 구조화된 감사 출력을 위해
`"Decidable"`, `"SemiDecidable"`, 또는 `"Undecidable"`을 렌더링합니다.

### `CoherenceCert` 접근자 {#coherencecert-accessors}

각 접근자는 인증서를 대여(borrow)하며, 표현과 실행 기록에 대한 참조는 해당
대여에 묶여 유지됩니다. 구체적인 인증서와 대여된 `dyn CoherenceCert` 값
모두 분류를 지원합니다. 구현은 `round_trip_witness`, `is_round_trip_id`,
`verdict`를 순수(pure)하게 유지해야 합니다.

`verify_alpha_epsilon_correspondence`는 인증서에 선언된 판정을 반환하며,
`cert_is_production_ready`는 왕복 증거가 존재하고(`is_round_trip_id()`)
판정이 `CoherenceVerdict.Decidable`일 것을 모두 요구합니다.

| 접근자 | 반환 타입 | 증명 내용 |
|---|---|---|
| `theorem_identifier()` | `Text` | 인증된 정리의 안정적인 식별자(감사 워커가 상호 참조에 사용) |
| `articulation_witness()` | `&Articulation` | AC 측 α-cert 투영(프레임워크 + 인용) |
| `enactment_witness()` | `&Enactment` | DC 측 ε-cert 투영(추론된 α + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | `α(ε(α)) ≃ α` 및 `ε(α(ε)) ≃ ε`에 대한 구성적 증거; 왕복 증거가 확립되지 않은 경우 `Maybe.None` |
| `is_round_trip_id()` | `Bool` | 파생 질의: `round_trip_witness()`가 `Maybe.Some(_)`일 때만 `true` |
| `verdict()` | `CoherenceVerdict` | 3치 결정 가능성 분류 |

## 구체적 참조 인스턴스 {#concrete-reference-instance}

`IdentityCoherenceCert`는 자명하게 정합적인 항등 사례 — 즉, α-cert와
ε-cert가 일치하는 정리(예: VVA §11.3에 따라 ε가 자동 유도된 `epsilon(α)`이며,
`α(epsilon(α)) = α`가 Diakrisis 108.T의 자동 유도 왕복인 정리) — 를 위한
즉시 사용 가능(drop-in) 인스턴스입니다:

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert`는 `round_trip_witness()`에서
`Maybe.Some(RoundTripWitness.Identity)`를, `is_round_trip_id()`에서 `true`를,
`verdict()`에서 `CoherenceVerdict.Decidable`을 반환합니다.

## 감사 워커와 커널 규칙 경계 {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent`(및 `--format json`)는 프로젝트 선언에서
`@verify(coherent)`, `@verify(coherent_static)`, `@verify(coherent_runtime)`
어노테이션을 스캔합니다. 커널 수준의 양방향 대응 규칙이 아직 보류 중인 동안
감사 워커는 일치하는 각 선언을 `"status": "Pending"`으로 나열합니다:

```bash
verum audit --coherent
verum audit --coherent --format json
```

현재 사용자 코드는 `core.verify.coherence`를 통해 구체적인 `CoherenceCert`
인스턴스를 구성할 수 있으며, `verify_alpha_epsilon_correspondence`는 커널
재검사 대응 검사가 결합될 안정적인 호출 지점 시그니처를 제공합니다.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel`은 단조 ν-서수 순서로 12가지 검증
전략을 모두 노출합니다:

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

`core/verify/level.vr`의 모든 투영 헬퍼(`parse_level`, `to_annotation`,
`nu_omega_coeff`, `nu_finite_offset`, `nu_render`, `requires_smt`,
`allows_runtime_fallback`, `emits_certificate`, `requires_coherence_checker`,
`is_stricter_than`)가 12개 배리언트를 모두 처리합니다:

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

`emits_certificate`에서는:

* `VerificationLevel.Coherent`가 `true`를 반환합니다(`CoherenceCert` 양방향
  증거를 방출함).
* `VerificationLevel.CoherentStatic`과 `VerificationLevel.CoherentRuntime`은
  `false`를 반환합니다(기호적 SMT 판정 또는 런타임 트레이스 유계 모니터링만
  수행함).

## 관련 표면 {#related-surfaces}

* **[점진적 검증](./gradual-verification.md)** — Coherent 배리언트를
  포함한 전체 검증 전략 사다리.
* **[감사 프로토콜](../architecture-types/audit-protocol.md)** —
  `verum audit --coherent`를 포함한 `verum audit` 게이트 카탈로그.
* **[AC/OC 이중 계층](./actic-dual.md)** — 양방향 증거를 뒷받침하는
  `core.action.*` Articulation / Enactment 전달자.
* **[MSFS 좌표](./msfs-coord.md)** — Coherent 검증 수준을 지닌 정리들에 대한
  `(Framework, ν, τ)` 투영.
