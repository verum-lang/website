---
sidebar_position: 32
title: verify
description: "점진적 검증 수준, 증명 시도 정책 디스패치, 인증서 봉투 검사, AC/OC 정합성 인증서 및 커널 건전성 인벤토리입니다."
status: partial
status_detail: "인터프리터 적합성 테스트가 core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} 및 core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*} 전반에서 통과하며, 12개 VerificationLevel 배리언트 전체, ProofAttempt 정책 디스패치, CertificateSummary 검증, AC/OC 정합성 인증서, 추상 커널 건전성 스키마, 그리고 부트스트랩 kernel_v0의 항, 도출, 타이핑 규칙 및 해소 보조정리 헬퍼를 다룹니다. 커널 해소 공리 모듈과 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/ko/docs/stdlib/verify"
---

# `core.verify` — 검증 정책, 인증서 및 건전성 인벤토리 {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify`는 컴파일러가 소유한 Verum 검증 파이프라인에 대응하는 Ring 4(`core/rings.toml`의 `language-services`) 표준 라이브러리 동반 모듈입니다. 이 모듈은 두 개의 표면으로 깔끔하게 나뉩니다:

1. **사용자 대상 정책 및 인증서 표면** — `core.verify.*` 우산 루트에서 재내보냅니다:
   - `core.verify.level`: 12단계 점진적 검증 사다리, 서수 투영 및 기능 술어.
   - `core.verify.attempt`: 컴파일러의 검사 생략(check-elision) 테이블과 일치하는 `ProofAttempt` 및 `VerificationOutcome` 정책 디스패치.
   - `core.verify.certificate`: 읽기 전용 `CertificateSummary` 봉투 검사 및 스키마 검증.
   - `core.verify.coherence`: 연산적 α-cert ⟺ ε-cert 정합성 인증서(`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert`).
2. **메타 이론적 및 건전성 증명 표면** — 사용자 대상 네임스페이스를 깔끔하게 유지하기 위해 한정 경로(qualified path)로 명시적으로 마운트합니다:
   - `core.verify.kernel_soundness`: 38개 규칙 추상 커널 스키마 인벤토리.
   - `core.verify.kernel_v0`: 부트스트랩 CoC(Calculus of Constructions) 모델 및 10개 규칙 감사 명부.
   - `core.verify.kernel_self_soundness`: 서술적 반사 탑(predicative reflection-tower) 해소(discharge) 공리.
   - `core.verify.codegen_soundness`: 6개 컴파일러 패스 시뮬레이션 해소 공리.
   - `core.verify.separation_soundness`: 분리 논리(separation-logic) 표면 정렬 해소 공리.

## 검증 모듈 선택하기 {#choosing-a-verification-module}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| 12단계 점진적 검증 수준(`Runtime`..`Synthesize`) 파싱, 비교 및 렌더링 | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (`core.verify`에서 재내보냄) |
| 목표 수준에 대해 `ProofAttempt`의 검사 생략 정책 평가 | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (`core.verify`에서 재내보냄) |
| 발행된 증명 인증서 봉투 검사 및 스키마 검증 | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (`core.verify`에서 재내보냄) |
| 연산적 α-cert ⟺ ε-cert 정합성 증인 검증 | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (`core.verify`에서 재내보냄) |
| 커널 규칙 명부, CoC 부트스트랩 항 또는 해소 공리 감사 | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | 한정 경로 `core.verify.*` 하위 모듈 |
| 형식 정리, 증명 항 또는 논리 콤비네이터 직접 작성 | [`core.proof`](./proof) 또는 [`core.logic`](./logic) | 형제 형식 기법 모듈 |

## 수준을 어트리뷰트 및 CLI 모드에 매핑하기 {#level-attribute-mapping}

| `@verify(...)` 어노테이션 | `core.verify.level.VerificationLevel` | `verum verify --mode` | 보장 수준 |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | 런타임 단언문 검사만 수행 |
| `@verify(static)` | `Static` | `proof` | 무거운 SMT 없이 빠른 구문 / 데이터 흐름 해소 |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (기본값) | 정제 조건과 계약의 표준 SMT 검증 |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | 연장된 타임아웃, 포트폴리오 경합, 종료성 및 불변식 |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | 교차 검증된 의무 + 커널 재검증 증명 인증서 |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | AC/OC 연산 정합성 (α-cert ⟺ ε-cert 기호적/런타임/양방향) |
| `@verify(synthesize)` | `Synthesize` | `proof` | 증인 합성 (양상적으로 직교하는 상한) |

:::note{title="런타임 솔버가 아닌 정책 및 증명 표면"}
SMT 풀이, 증명 추출, 커널 재실행(replay) 및 인증서 서명은 컴파일러가 소유합니다. `core.verify`의 함수들은 라이브러리 코드에 전달된 순수 정책 및 메타데이터 값에 대해 동작합니다. `evaluate_attempt`, `validate_schema` 또는 `verify_alpha_epsilon_correspondence`를 호출하더라도 SMT 솔버를 호출하거나 커널 검증 증명 추적을 위조하지는 않습니다.
:::

## 빠른 시작 {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## 모듈 맵 {#module-map}

| 하위 모듈 | `core.verify`에서 재내보내기? | 역할 |
|---|---|---|
| `core.verify.level` | 예 | 12-배리언트 `VerificationLevel`, 서수 투영, 파싱 및 기능 술어 |
| `core.verify.attempt` | 예 | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` 및 결과 술어 |
| `core.verify.certificate` | 예 | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, 메타데이터 조회 |
| `core.verify.coherence` | 예 | α-cert ⟺ ε-cert 정합성 프로토콜, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | 아니오 (한정 마운트) | 38개 규칙 `KernelRule` 인벤토리, `LemmaStatus` 분류 및 전수 질의 |
| `core.verify.kernel_v0` | 아니오 (한정 마운트) | 부트스트랩 5-생성자 CoC 모델(`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) 및 `soundness_roster()` |
| `core.verify.kernel_self_soundness` | 아니오 (한정 마운트) | 서술적 반사 탑 `@kernel_discharge` 공리 |
| `core.verify.codegen_soundness` | 아니오 (한정 마운트) | 6개 코드 생성 패스 시뮬레이션 `@kernel_discharge` 공리 |
| `core.verify.separation_soundness` | 아니오 (한정 마운트) | 분리 논리 `.vr` ↔ 커널 표면 정렬 `@kernel_discharge` 공리 |

---

## 검증 수준 {#verification-levels}

`core.verify.level`은 가산 서수 사다리 $\nu = \omega \cdot c + k$를 따라 엄격하게 정렬된 12개의 해소 전략을 정의합니다. `Off` 수준은 존재하지 않으며 `Runtime`($\nu = 0$)가 하한선으로서 동적 검사를 유지합니다. `Refinement`와 `Termination`은 별도의 수준이 아닙니다 — 정제(refinement) 검사는 `Static`에서 시작하고, 종료/불변성 의무는 `Thorough`에서 진입합니다.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — 동적 검사
    | Static           // ν = 1     — 데이터 흐름 / CBGR / 상수 폴딩
    | Fast             // ν = 2     — 유계 단일 솔버 SMT
    | Formal           // ν = ω     — 전체 SMT 포트폴리오
    | Proof            // ν = ω+1   — 전술 증명 + 커널 재검사
    | Thorough         // ν = ω·2   — 형식 증명 + 불변성 의무
    | Reliable         // ν = ω·2+1 — thorough + 교차 솔버 합의
    | Certified        // ν = ω·2+2 — reliable + 인증서 내보내기
    | CoherentStatic   // ν = ω·2+3 — α-cert + 기호적 ε-claim
    | CoherentRuntime  // ν = ω·2+4 — α-cert + 런타임 ε-모니터
    | Coherent         // ν = ω·2+5 — α/ε 양방향 검사
    | Synthesize;      // ν ≤ ω·3+1 — 합성 공간 전반의 역탐색
```

`VerificationLevel`은 `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`(정식 애너테이션 문자열을 렌더링함) 및 `Debug`(배리언트 이름을 렌더링함)를 구현합니다.

### 서수 사다리 및 기능 매트릭스 {#ordinal-ladder-and-capability-matrix}

| 배리언트 | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### 수준 질의 함수 {#level-query-functions}

프로젝트 검증 수준은 전역 상태에서 읽는 대신 `Verum.toml`이나 `@verify(<strategy>)` 속성을 통해 구성합니다. `core.verify.level`은 전달된 `VerificationLevel`에 대한 순수 함수를 노출합니다:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level`은 대소문자를 구분하며 인식되지 않는 문자열에 대해 `Maybe.None`을 반환합니다.
- `is_stricter_than(a, b)`는 `(nu_omega_coeff, nu_finite_offset)` 서수 쌍을 사전순으로 비교합니다.
- `allows_runtime_fallback`은 `Runtime`과 `Static`에 대해서만 `true`를 반환하며, `Fast`와 그보다 강한 모든 수준은 성공적인 증명을 요구합니다.

---

## 증명 시도 디스패치 (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt`는 `verum_verification::level`을 미러링하므로 도구와 사용자 라이브러리가 컴파일러와 정확히 동일한 검사 생략 및 실패 정책을 적용할 수 있습니다.

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### 정책 결정 표 {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| `Fast`부터 `Synthesize`까지 (정합성 전략 포함) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check`는 `EmitRuntimeCheck`와 `FallbackWithWarning(_)`에 대해 `true`를, `ElideCheck`와 `HardFail(_)`에 대해 `false`를 반환합니다.
- `is_hard_failure`는 `HardFail(_)`에 대해서만 `true`를 반환합니다.
- `is_warning`은 `FallbackWithWarning(_)`에 대해서만 `true`를 반환합니다.
- `ProofAttempt`와 `VerificationOutcome`은 모두 `PartialEq`, `Eq`, `Clone` 및 `Debug`를 구현합니다.

---

## 인증서 봉투 요약 (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate`는 커널의 SMT 인증서 봉투(`verum_kernel::SmtCertificate`)에 대한 최소한의 읽기 중심 뷰를 노출합니다. 사용자 코드가 추적을 위조할 수 없도록 증명 추적 바이트를 포함한 완전한 재실행 가능 인증서 생성은 커널로 제한됩니다.

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema`는 `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`일 때만 `true`를 반환합니다(버전 `0`은 버전 지정 이전의 레거시 봉투를 위해 허용됩니다).
- `get_metadata`는 `cert.metadata`를 삽입 순서대로 스캔하며, 동일한 키가 여러 번 나타나면 첫 번째로 일치하는 값이 선택됩니다.
- `metadata_count`는 `cert.metadata.len()`을 반환합니다.
- `has_metadata`는 `cert`를 소비하지 않고 참조로 키 포함 여부를 검사합니다.
- `CertificateSummary`는 `PartialEq`, `Eq`, `Clone` 및 `Debug`를 구현합니다.
- VBC 아카이브 내부의 증명 객체에 대한 내용 주소 지정(content-addressed) 번들 저장소는 [`core.proof.pcc`](/ko/docs/stdlib/proof#proof-carrying-code-pcc-vr)를 참고하십시오.

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## 연산 정합성 (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence`는 `@verify(coherent)` 전략 하에서 명료화 인증서(articulation certificate, $\alpha$-cert, `core.action.articulation.Articulation` 경유)와 실행 인증서(enactment certificate, $\varepsilon$-cert, `core.action.enactments.Enactment` 경유) 간의 대응 관계를 검사하는 **AC/OC 연산 정합성**용 표준 라이브러리 증거 표면을 정의합니다.

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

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
```

### 함수 및 참조 인스턴스 {#functions-and-reference-instance}

| 심볼 | 시그니처 / 역할 |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `CoherenceVerdict.Decidable`일 때만 `true` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — `"Decidable"`, `"SemiDecidable"`, 또는 `"Undecidable"` 반환 |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — 인증서의 결정 가능성 판정을 읽음 |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `cert.is_round_trip_id()`와 `coherence_verdict_is_decidable(cert.verdict())`가 모두 참일 때만 `true` |
| `IdentityCoherenceCert` | $\alpha$-cert와 $\varepsilon$-cert가 일치하는 자명한 정합성 정리용 구체 `@derive(Clone)` `CoherenceCert` 구현(`round_trip_witness`는 `Maybe.Some(RoundTripWitness.Identity)`를, `verdict`는 `CoherenceVerdict.Decidable`을 반환) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict`는 `PartialEq`, `Eq`, `Display`(`"decidable"`, `"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) 및 `Debug`를 구현합니다.

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## 메타 이론적 및 건전성 증명 표면 {#meta-theoretic-and-soundness-attestation-surface}

아래 다섯 개의 모듈은 `core.verify`에서 일괄 내보내기(splat-export)되지 **않습니다**. 감사 워커, 메타 이론 검사 또는 커널 해소 경계를 인용하는 증명 코퍼스를 작성할 때는 한정 경로로 마운트하십시오.

### 커널 규칙 건전성 인벤토리 (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness`는 `crates/verum_kernel/`과 공유하는 38개의 규칙 식별자(`KERNEL_RULE_COUNT = 38`)를 7개의 `RuleCategory` 프래그먼트(`CatStructural`, `CatCubical`, `CatRefinement`, `CatQuotient`, `CatInductive`, `CatSmtAxiom`, `CatDiakrisis`) 전반에 걸쳐 미러링합니다.

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### 정직한 규칙별 분류 {#honest-per-rule-classification}

인벤토리는 추상 스키마 분류, 누락된 모델 판단, 실행 가능한 거부, 그리고 외부 프레임워크 인용을 의도적으로 구분합니다:

| 분류 | 개수 | 규칙 | 의미 |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | **추상 규칙 스키마**에서 증명된 것으로 분류됨; 실행 가능한 검사기의 결정을 모델에 연결하려면 여전히 대응 증명이 필요함 |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | 추상 내보내기로는 판단(모달 깊이 부등식, 선언 레지스트리, 엄격한 양수성, 분기 타이핑, 권위 있는 공리 조회)을 표현할 수 없는 실행 가능한 커널 검사 |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | 실행 가능한 커널에 의해 명시적으로 **거부됨**(수용된 가정과 구분됨) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | `core.verify.kernel_v0.lemmas.*`를 통해 라우팅되는 미검증 상위 `mathlib4` 또는 `zfc` 참조를 유지함 |
| `Admitted` | 0 | (없음) | 인벤토리에 명시적 수용(admission) 없음 |

#### 공개 API {#public-api}

| 모듈 / 재내보내기 | 심볼 |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(레코드/배리언트 필드는 비공개)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(레코드/배리언트 필드는 비공개)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### 부트스트랩 CoC 모델 (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0`는 최소한의 5-생성자 드 브루인(de Bruijn) Calculus of Constructions 항 언어와 10-규칙 도출 모델을 정의합니다. `kernel_v0`, `kernel_v0/lemmas`, `kernel_self_soundness`, `codegen_soundness` 및 `separation_soundness` 아래의 엄브렐러 `mod.vr` 파일들은 하위 모듈을 공개적으로 재내보내지 않으므로, 리프(leaf) 하위 모듈을 직접 마운트하십시오(예: `core.verify.kernel_v0.soundness.soundness_roster`). `kernel_v0.soundness`의 `RuleSoundnessRecord` 및 `LemmaStatus` 필드는 감사 검사를 위해 공개되어 있으며, 저수준 항/컨텍스트/도출 필드는 계속 모듈 비공개로 유지됩니다(제공된 생성자와 접근자를 사용하십시오):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`, `Lam`, `App`와 생성자 `variable`, `universe`, `type_universe`, `product`, `abstraction`, `application`, 그리고 `same_term`, `substitute`, `is_strictly_positive`, `occurs_in`.
- **`Context` 및 `Judgment`** (`core.verify.kernel_v0.{context, judgment}`): 드 브루인 타입 스택(`empty`, `depth`, `extend_context`, `lookup`, `lookup_shifted`), `ForwardAxiomWitness` 및 타이핑 판단 `Judgment`.
- **`Derivation` 및 `DefinitionalEquality`**: 10-케이스 `Derivation`(`Var`, `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`, `EtaConv`, `Sub`), `DefinitionalEquality`(`Refl`, `Beta`, `Eta`, `Trans`, 생성자 `reflexivity`, `beta_step`, `eta_step`, `then_step` 포함), `term_of`, `type_of`, 그리고 `core.verify.kernel_v0.rules.*` 아래의 규칙 생성자.
- **감사 명부 (`core.verify.kernel_v0.soundness.soundness_roster()`)**: `LemmaStatus.{Proved, Admitted, DischargedByFramework}`를 가지는 10개의 `RuleSoundnessRecord` 항목을 반환합니다 — 4개의 규칙(`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`)은 `Proved`로 표시되고, 6개의 규칙(`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`)은 `core.verify.kernel_v0.lemmas.*` 아래의 리프 파일에 있는 5개 `@framework` 보조정리 선언(`subst_preserves_typing`, `cartesian_closure_for_pi`, `church_rosser_confluence`, `function_extensionality`, `cumulative_universe_inclusion`)을 가리킵니다.

:::warning{title="부트스트랩 모델 대 프로덕션 네이티브 커널"}
`core.verify.kernel_v0`는 Verum 측 부트스트랩 모델이며 `crates/verum_kernel/`의 **프로덕션 네이티브 검사기와 별개**입니다. `core.verify.kernel_v0.lemmas/`의 5개 선언은 독립적인 기계 검증 Verum 증명이 아니라 외부 문헌(`mathlib4` / `zfc`)을 인용하는 `@framework` 공리입니다. `kernel_v0`를 실행 가능한 검사기의 독립적인 건전성 증명으로 간주하지 마십시오.
:::

### 건전성 증명 모듈 (`@kernel_discharge` 공리) {#soundness-attestation-modules-kerneldischarge-axioms}

아래 세 개의 특화된 하위 모듈은 증명 코퍼스와 감사 하위 명령이 메타 이론적 및 컴파일러 경계를 명시적으로 참조할 수 있도록 `@framework(...)` 인용과 짝을 이루는 `@kernel_discharge(...)` 공리를 선언합니다:

| 모듈 | 선언된 `@kernel_discharge` 공리 | 범위 및 신뢰 참고 사항 |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | `ZFC + 2-inacc` 하의 메타 이론적 반사 탑 경계를 기록합니다(내부적 자기 일관성을 주장하는 대신 괴델의 불완전성을 명시적으로 인정함) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | `verum audit --codegen-attestation`이 추적하는 6개 컴파일러 패스를 미러링합니다. 현재는 기계화된 Verum 시뮬레이션 증명이 아니라 출판된 시뮬레이션 다이어그램 인용과 함께 수용(admitted)되어 있습니다 |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | `core.logic.separation`(`HeapPredicate`, `HoareTriple`, `Capability`)과 `crates/verum_kernel/` 간의 구조적 정렬을 증명합니다 |

---

## 적합성 상태 {#conformance-status}

| 하위 모듈 | 상태 | 적합성 스위트 및 비고 |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | 검증된 정책 및 인증서 하위 모듈의 우산 재내보내기 |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12개 수준, 파싱, 서수 투영, 기능 술어 |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — 정책 디스패치(`evaluate_attempt`), 결과 술어 및 `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, 메타데이터 조회, `has_metadata` 및 `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — α/ε 정합성 프로토콜 및 `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — 추상 판단 스키마, 우주 모델 수준, 규칙 범주, 정리 코퍼스 인벤토리 및 `LemmaStatus` 분류(`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — `CoreTerm` 구문/치환, 드 브루인 `Context`, `Derivation`/`DefinitionalEquality`, 실행 가능한 타이핑 규칙(`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), 해소 보조정리 헬퍼(`beta`, `cartesian`, `eta`, `sub`, `subst`) 및 10개 규칙 `soundness_roster()` |
| `core.verify.kernel_self_soundness` | **undocumented** | 반사 탑 `@kernel_discharge` 공리 |
| `core.verify.codegen_soundness` | **undocumented** | 코드 생성 패스 시뮬레이션 `@kernel_discharge` 공리 |
| `core.verify.separation_soundness` | **undocumented** | 분리 논리 정렬 `@kernel_discharge` 공리 |

## 컴파일러 측 구현 {#compiler-side-implementation}

이 선언들을 뒷받침하는 컴파일러 검증 파이프라인은 다음 크레이트에 위치합니다:

- `crates/verum_smt/` — 솔버 비의존 형식 검증 디스패치
- `crates/verum_kernel/` — 신뢰할 수 있는 증명 검사기 및 인증서 검증
- `crates/verum_verification/` — 검증 조건 생성 및 수준 투영
- `crates/verum_compiler/src/phases/verification_phase.rs` — 컴파일러 파이프라인 통합

## 함께 보기 {#see-also}

- **[검증 → 점진적 검증](/ko/docs/verification/gradual-verification)** — `@verify(...)` 수준이 컴파일을 구동하는 방식.
- **[검증 → 정합성](/ko/docs/verification/coherence)** — 연산적 α/ε 정합성 의미론.
- **[검증 → 신뢰 커널](/ko/docs/verification/trusted-kernel)** — 네이티브 증명 검사기의 아키텍처.
- **[검증 → 커널 v0](/ko/docs/verification/kernel-v0)** — 부트스트랩 CoC 명세.
- **[검증 → 코드 생성 증명](/ko/docs/verification/codegen-attestation)** — 컴파일러 패스 시뮬레이션 증명.
- **[검증 → 반사 탑](/ko/docs/verification/reflection-tower)** — 서술적 반사 경계.
- **[표준 라이브러리 → proof](/ko/docs/stdlib/proof)** — 증명 번들, 정제 반사, 계약, 전술 및 커널 브리지.
- **[표준 라이브러리 → logic](/ko/docs/stdlib/logic)** — 크립키(Kripke) 모달, 선형 및 분리 논리 대수.
