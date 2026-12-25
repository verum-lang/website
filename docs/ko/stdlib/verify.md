---
sidebar_position: 32
title: verify
description: "사용자 코드를 위한 일급 검증 API — 컴파일러 내부 검증 기능을 인체공학적인 타입, 매크로, 쿼리 형태로 Verum 프로그램에 내장합니다."
status: regression-only
locale: "ko"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/ko/docs/stdlib/verify"
---

# `core.verify` — 검증 임베딩 API {#core-verify-verification-embedding-api}

`core.verify`는 Verum 프로그램에 검증을 내장하기 위한 사용자 대상
진입점입니다. 이는 컴파일러의 내부 검증 파이프라인(SMT 디스패치,
증명 추출, 커널 리플레이, 인증서 내보내기)을 보완하는 표준 라이브러리
구성 요소입니다.

## 설계 철학 {#design-philosophy}

검증 파이프라인의 소유권은 컴파일러에 있으며, 이 모듈은 그 위에
좁고 인체공학적인 API를 노출하여 사용자 코드가 다음을 수행할 수 있도록
합니다:

1. **값 수준에서 검증 호출** — `assert_verified!(x > 0)`는
   `@verify(proof)` 시맨틱스 아래 컴파일 타임에 검사를 수행합니다.
2. **타입에 검증 상태 증거(witness) 전달** — `Verified<T>` /
   `Proven<P>` 애너테이션은 "이 값은 P를 만족함이 증명되었음"을
   인코딩합니다.
3. **현재 검증 수준 및 전략 조회** — 증명 수준과 런타임 수준에서
   다르게 동작해야 하는 라이브러리 코드가 이에 따라 분기할 수 있습니다.
4. **값 위치에 검증 지시문 부착** — 사용자 코드에서 조합 가능한
   `@verify(strategy)` / `@trigger(pattern)` / 속성을 부착합니다.

## 구성 {#layout}

| 파일 | 포함된 내용 |
|---|---|
| `mod.vr` | 재내보내기(re-export) + 사용자 대상 인터페이스 |
| `level.vr` | `VerificationLevel` 열거형 + 수준 인식 술어 |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + 정책 디스패치 및 결과 술어 |
| `certificate.vr` | 증명 인증서(`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | 구현 일관성 검사(중복 검사, 고아 규칙) |
| `kernel_v0/` | 부트스트랩 규칙 선언 및 검사된 도출 생성자 |
| `kernel_soundness/` | 메타 정리 레지스트리 — 커널 규칙 자체의 건전성 증명 |
| `codegen_soundness/` | 메타 정리 레지스트리 — 코드 생성 패스의 건전성 증명 |
| `separation_soundness/` | 메타 정리 레지스트리 — 분리 논리 건전성 |
| `kernel_self_soundness/` | 메타 정리 레지스트리 — 커널의 자기 건전성 |
| `proof_term_examples/` | 표준 증명 항 코퍼스 |

## 검증 수준 {#verification-levels}

```verum
// 네 단계가 아니라 하나의 서수 사다리 위에 있는 12개 수준입니다. `Off`는 없습니다:
// `Runtime`(ν = 0)이 최하한이며, 여전히 동적으로 검사를 수행합니다.
public type VerificationLevel is
    | Runtime          // ν = 0     — 동적 검사
    | Static           // ν = 1     — 데이터플로우 / CBGR / 상수 폴딩
    | Fast             // ν = 2     — 유계 단일 솔버 SMT
    | Formal           // ν = ω     — 전체 SMT 포트폴리오
    | Proof            // ν = ω+1   — 전술(tactic) 증명 + 커널 재검사
    | Thorough         // ν = ω·2   — formal + 불변식 의무
    | Reliable         // ν = ω·2+1 — thorough + 교차 솔버 합의
    | Certified        // ν = ω·2+2 — reliable + 인증서 내보내기
    | CoherentStatic   // ν = ω·2+3 — α-인증서 + 기호적 ε-주장
    | CoherentRuntime  // ν = ω·2+4 — α-인증서 + 런타임 ε-모니터
    | Coherent         // ν = ω·2+5 — α/ε 양방향 검사
    | Synthesize;      // ν ≤ ω·3+1 — 𝔐 전체에 걸친 역탐색
```

`Refinement`와 `Termination`은 검증 수준이 아닙니다 — 정제 검사는
`Static` 이상에서 수행되며, 종료 의무는 `Thorough`에서 함께
적용됩니다.

수준은 매니페스트 계층(`[verification].level = "proof"`)에서
설정됩니다. 사용자 코드에서 이를 다시 읽어오는 `current_level()`은
없으며, 대신 `core.verify.level`은 라이브러리에 전달된 수준 값에
대한 일련의 술어를 제공합니다:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // 서수를
public fn nu_finite_offset(level: VerificationLevel) -> Int; // ω·c + k 형태로 표현
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)`은 `Runtime`과 `Static`에 대해
`true`를 반환합니다. `Fast`, `Formal`, `Proof` 및 기타 모든 증명 또는
일관성(coherent) 전략은 성공적인 증명을 요구합니다. `is_stricter_than`은
서수 순위를 비교하며, 특정 증명 결과가 무엇을 허용하는지 결정하려면
`evaluate_attempt`를 사용하십시오.

## 타입 수준 증거 {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>`는 "`> 0`임이 증명된 `Int`"를 인코딩합니다.
이 증거는 `@verify(proof)` 아래 SMT 백엔드로 디스패치하는 `try_verify`를
통해 생성됩니다. `Verified<...>` 인자를 소비하는 프로그램은 타입이
이미 속성을 보증하므로 중복된 런타임 검사를 건너뛸 수 있습니다.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>`는 `P`에 대한 증명이 존재함을 나타내는 팬텀(phantom)
증거입니다. 기반 증명 항은 인증서 캐시에 저장되며, `proof_term`은
추가 조합을 위해 이를 복구하고, `replay`는 SMT 솔버를 다시 거치지 않고
신뢰 커널에 대해 이를 재검사합니다.

## 검증 시도 API {#verification-attempt-api}

```verum
// 증명기(prover)가 찾아낸 결과:
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// 컴파일러가 이에 대해 수행할 조치. 제네릭이 아니며 증명의 보고서도
// 아닙니다 — 이는 결정(decision)입니다.
public type VerificationOutcome is
    | ElideCheck                    // 증명됨; 런타임 검사 생략
    | EmitRuntimeCheck              // 증명되지 않음; 검사 유지
    | FallbackWithWarning(Text)     // 증명되지 않음; 검사를 유지하되 경고 출력
    | HardFail(Text);               // 증명되지 않음, 그리고 해당 수준이 이를 금지함

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

이 타입과 함수들은 `core.verify` 및 `core.verify.attempt`를 통해
사용할 수 있습니다. `ProofAttempt`는 증명기의 결과를 기록하며,
`evaluate_attempt`는 그 결과와 전달된 수준을 하나의 결과 결정으로
매핑합니다.

| 수준 | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| `Fast` 및 일관성 모드를 포함한 기타 모든 전략 | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

실패한 증명은 전달된 사유를 유지합니다. 시도되지 않은(unattempted)
증명은 솔버 시도가 발생하지 않았음을 설명하는 진단을 받습니다. 이 정책
함수는 솔버를 호출하거나 증명을 검증하지 않으며, 호출자가 시도 결과를
제공합니다.

## 일관성 {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

이는 컴파일러의 일관성 강제 규칙을 미러링하며, 동일한 레지스트리를
참조해야 하는 도구(린트 규칙, IDE 통합)를 위해 노출됩니다.

## 인증서 캐시 {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

인증서는 증명 항의 해시를 기준으로 내용 주소 지정(content-addressed)되며
보관 및 교차 머신 리플레이를 위해 직렬화됩니다. `load_certificate +
Proven::replay`는 배포 시점에 SMT 솔버를 재실행하지 않고도 증명을
재검증하는 표준 방식입니다.

## 상태 {#status}

| 파일 | 상태 | 비고 |
|---|---|---|
| `mod.vr` | **미문서화** | 재내보내기(re-export) — 적합성 스위트 아직 없음 |
| `level.vr` | **회귀 테스트 전용** | 수준 인식 술어 — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **미문서화** | `attempt_verify` 안정화됨; 재시도 헬퍼 미정(TBD) — 적합성 스위트 아직 없음 |
| `certificate.vr` | **미문서화** | 전체 저장/로드 + 내용 주소 지정 — 적합성 스위트 아직 없음 |
| `coherence.vr` | **미검증** | 중복 + 고아 검사 — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **미검증** | 불투명 도출을 포함한 부트스트랩 규칙 모델 — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **미검증** | 메타 정리 레지스트리(모든 건전성 증명 등록됨) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **미문서화** | 메타 정리 레지스트리 — 적합성 스위트 아직 없음 |
| `separation_soundness/` | **미문서화** | 메타 정리 레지스트리 — 적합성 스위트 아직 없음 |
| `kernel_self_soundness/` | **미문서화** | 자기 건전성 증명 — 적합성 스위트 아직 없음 |
| `proof_term_examples/` | **미문서화** | 표준 코퍼스 — 적합성 스위트 아직 없음 |

## 컴파일러 측 참조 {#compiler-side-reference}

`core.verify`는 컴파일러의 검증 파이프라인 위에 인체공학적인 타입과
매크로를 노출합니다. 파이프라인 자체는 다음 위치에 구현되어 있습니다:

  * `crates/verum_smt/` — 솔버 비의존적 형식 검증 디스패치
  * `crates/verum_kernel/` — 증명 리플레이를 위한 최소 신뢰 커널
  * `crates/verum_verification/` — 검증 조건(VC) 생성, 커널 오케스트레이션
  * `crates/verum_compiler/src/phases/verification_phase.rs` — 파이프라인 통합

명세는 `docs/verification/`를 참조하십시오. `core.verify`는 해당
파이프라인을 런타임/라이브러리 수준에서 가시화한 투영(projection)입니다.
