---
title: "연산 정합성(Operational coherence) (VVA-6 표준 라이브러리 미리보기)"
sidebar_position: 20
description: "Verum 문서: 연산 정합성(Operational coherence) (VVA-6 표준 라이브러리 미리보기)."
locale: "ko"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/ko/docs/verification/coherence"
---

# 연산 정합성 (VVA-6 표준 라이브러리 미리보기, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

VVA Part B의 **VVA-6** 장에서는 α-cert ⟺ ε-cert 대응(MSFS §10 +
Diakrisis 18.T₁ / 18.T₂ / 18.T₃의 AC/OC 이중성)을 결정하는 커널 규칙을
요구합니다. 전체 커널 규칙은 커널 계층에서 프리프린트 의존성으로 차단되어
있으며, **M4.E**는 해당 커널 규칙이 도입될 때 결합될 표준 라이브러리 측
표면을 미리 제공합니다.

## 3-전략 검증 사다리(Three-strategy verify ladder) {#three-strategy-verify-ladder}

해당하는 `@verify(...)` 전략은 Rust 측(`verum_ast::attr::VerificationMode`)에
이미 구현되어 있으며, 이제 Verum 표준 라이브러리(`core/verify/level.vr::VerificationLevel`)에도
동일하게 반영되었습니다.

| 전략 | ν | 동작 |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + 기호적 ε-명제. 다항 시간; CI 예산 ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + 런타임 ε-모니터. 트레이스 유계; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | α/ε 양방향 검사(엄격). 단일 지수 시간; ≤ 30 min |

M4.E 이전에는 표준 라이브러리 `VerificationLevel`에 기본 9개 전략만 있었고
Coherent 삼중 전략은 Rust 측에만 존재하여 표준 라이브러리와 Rust 간 불일치가
발생했습니다. M4.E 이후에는 양쪽 모두 12개의 배리언트(Runtime / Static /
Fast / Formal / Proof / Thorough / Reliable / Certified / **CoherentStatic /
CoherentRuntime / Coherent** / Synthesize)에 대해 일치합니다.

새로운 술어 `requires_coherence_checker(level)`은 수준이 세 가지 Coherent
배리언트 중 하나일 때만 `true`를 반환하며, SMT 디스패치 분기인
`verum_smt::coherence`가 표준 포트폴리오 대신 연산 정합성 검사기로
라우팅하는 데 사용됩니다.

## `core/verify/coherence.vr` — 표준 라이브러리 표면 {#core-verify-coherence-vr-stdlib-surface}

이 모듈은 다음을 제공합니다.

```verum
mount core.verify.coherence;

// α-cert ⟺ ε-cert 대응을 위한 3치(three-valued) 분류기.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### `CoherenceVerdict` 배리언트 {#coherenceverdict-variants}

* **`Decidable`** — 유한하게 공리화된 정리로, Diakrisis 18.T₂에 따라
  α/ε 모두 단일 지수 시간 내에 종료됩니다. 이는 말뭉치 `audit-reports/round-trip.json`이
  "프로덕션 준비 완료(ready for production)" 행에 대해 기대하는 판정입니다.
* **`SemiDecidable { bound }`** — 준결정(semi-decision) 절차는 존재하지만
  균일한 종료 한계가 없는 경우입니다. 일반적인 사례는 프레임워크 공리화가
  비도달 기수(inaccessible cardinal)를 가로지르는 경우(Lurie HTT, Schreiber DCCT)입니다.
  `bound`는 준결정 절차의 형태를 설명하는 인용 텍스트입니다.
* **`Undecidable { reason }`** — 일반적으로 α-cert / ε-cert 대응이
  결정 불가능한 경우입니다. 일반적인 사례는 게이지 동치 검사기가
  co-RE(여재귀 열거 가능)인 분류 스택 인식 MSFS 정리입니다.

### `CoherenceCert` 접근자 {#coherencecert-accessors}

각 접근자는 인증서를 대여(borrow)합니다. 그 표현과 실행 기록에 대한 참조는
해당 대여에 묶여 유지됩니다. 구체적인 인증서와 대여된 `dyn CoherenceCert`
모두 분류를 지원합니다. 구현은 `is_round_trip_id`와 `verdict`를 순수(pure)하게
유지해야 합니다. 첫 번째 검증 함수는 인증서에 선언된 판정을 반환합니다.
준비 여부 검사는 왕복 항등성(round-trip identity)과 결정 가능(decidable)
판정을 모두 요구합니다.

| 접근자 | 반환 타입 | 증명 내용 |
|---|---|---|
| `theorem_identifier()` | `Text` | 인증된 정리의 안정적인 식별자(감사 워커가 상호 참조에 사용) |
| `articulation_witness()` | `&Articulation` | AC 측 α-cert 투영(프레임워크 + 인용) |
| `enactment_witness()` | `&Enactment` | DC 측 ε-cert 투영(추론된 α + ε) |
| `is_round_trip_id()` | `Bool` | `α(ε(α)) ≃ α`이고 `ε(α(ε)) ≃ ε`일 때만 `true` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | 3치 결정 가능성 분류 |

## 구체적 참조 인스턴스 {#concrete-reference-instance}

`IdentityCoherenceCert`는 자명하게 정합적인 항등 사례 — 즉, α-cert와
ε-cert가 동일한 정리(예: VVA §11.3에 따라 ε가 자동 유도된 `epsilon(α)`이며,
`α(epsilon(α)) = α`가 Diakrisis 108.T의 자동 유도 왕복인 정리) — 를 위한
즉시 사용 가능(drop-in) 인스턴스입니다.

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

이 인스턴스는 항상 `is_round_trip_id() == true`와 `verdict() == Decidable`을
보고합니다. 자동 유도된 실행 기록은 Diakrisis 18.T₂에 의해 유한하게
공리화되기 때문입니다.

## 아키텍처 노트 — 커널 규칙 결합 {#architectural-note-kernel-rule-docking}

M4.E 이전에는 MSFS / Diakrisis 말뭉치의 `@verify(coherent)` 마커들이
`verum audit --coherent`를 통해 디스패치되었으나 모든 행에 대해
`Status::Pending`을 보고했습니다. 표준 라이브러리 전달자보다 감사 표면이
먼저 제공되었기 때문입니다. M4.E 이후에는 다음이 가능해졌습니다.

1. 전달자 프로토콜이 갖추어졌습니다.
2. 사용자 코드가 구체적인 인스턴스를 구성할 수 있습니다.
3. 커널 규칙이 도입되면 감사 워커가 결정 가능성을 올바르게 분류할 수 있습니다.

VVA-6의 전체 커널 규칙이 도입되면(프리프린트 의존성), 순수 함수
`verify_alpha_epsilon_correspondence`는 커널 재검사 판정(kernel-rechecked
judgement)이 됩니다. 규칙 도입 전에는 감사 워커가 디스패치 대상으로 삼는
표준 라이브러리 형태의 표면 역할을 하며, 규칙 도입 후에도 동일한 함수로
유지되되 모든 호출 지점에서 커널 재검사가 수행됩니다.

## `core/verify/level.vr` — 확장된 VerificationLevel {#core-verify-level-vr-extended-verificationlevel}

Verum 표준 라이브러리의 `VerificationLevel` 열거형은 M4.E에서 9개에서
12개 배리언트로 확장되었습니다.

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
    | CoherentStatic   // ν = ω·2+3  (NEW M4.E)
    | CoherentRuntime  // ν = ω·2+4  (NEW M4.E)
    | Coherent         // ν = ω·2+5  (NEW M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

`level.vr`의 모든 `match` 블록(`parse_level`, `to_annotation`,
`nu_omega_coeff`, `nu_finite_offset`, `emits_certificate`)이 다시
완전성 검사를 거쳤습니다. 새 술어 `requires_coherence_checker`는 세 가지
Coherent 배리언트에 대해서만 `true`를 반환합니다.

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

`emits_certificate` 역시 업데이트되어 이제 `Coherent`는 `true`를 보고하며
(`CoherenceCert`를 생성함), `CoherentStatic` / `CoherentRuntime`은 `false`를
보고합니다(SMT 판정 / 트레이스 유계만 해당).

## 관련 표면 {#related-surfaces}

* **[점진적 검증](./gradual-verification.md)** — 전체 9-전략 사다리
  레퍼런스(이제 Coherent 배리언트가 추가되어 12개로 확장됨).
* **[`verum audit --coherent`](./actic-dual)** — 연산 정합성 감사 워커
  (`CoherenceCert`의 소비자).
* **[AC/OC 이중 계층](./actic-dual)** — 양방향 증거를 뒷받침하는
  `core.action.*` Articulation / Enactment 전달자.
* **[MSFS 좌표](./msfs-coord)** — Coherent 검증 수준을 지닌 정리들에 대한
  `(Framework, ν, τ)` 투영.
