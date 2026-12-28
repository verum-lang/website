---
sidebar_position: 31
title: "솔버 튜닝"
description: "Verum 정형 검증 엔진 튜닝의 완전한 레퍼런스 — 솔버 비의존 예산, 전략, 프로파일, 모듈별 재정의, 하위 시스템 매개변수 및 워크플로 레시피를 다룹니다."
locale: "ko"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/ko/docs/verification/solver-tuning"
---

# 솔버 튜닝 {#solver-tuning}

이 페이지는 Verum의 솔버 비의존 검증 엔진을 위한 **운영자 매뉴얼**입니다. 예산, 전략, 프로파일, 모듈별 재정의와 함께 양화사 제거, 보간, 정적 검증, 분리 논리, 비충족 코어(unsat core), 병렬 포트폴리오 및 결과 캐싱을 위한 하위 시스템 튜닝 설정을 다룹니다.

함수별 예산만 높이고 싶다면 `@verify(thorough)`를 사용하고 더 이상 읽지 않으셔도 됩니다. 반대로 CI에서 메모리를 제한하거나, 양화사 제거 또는 보간을 튜닝하거나, 멈춘 증명을 디버깅해야 한다면 이 페이지를 북마크해 두시기 바랍니다.

기저 솔버 구현은 컴파일러 내부 세부 사항이며, 공개 매니페스트와 CLI 플래그는 벤더별 백엔드 테이블이 아닌 전략 수준 및 하위 시스템 수준의 제어를 노출합니다.

## 빠른 레시피 — 증상별 조정 항목 {#symptom-to-knob}

| 증상 | 먼저 조정할 항목 | 설정 위치 |
|---|---|---|
| 단일 복잡한 함수에서 시간 초과 발생 | `@verify(thorough)` (2× 타임아웃 + 포트폴리오 경쟁) | 함수 어트리뷰트 |
| 생성된 솔버 쿼리 또는 절별 소요 시간 검사 | `verum verify --dump-smt <DIR>` / `--profile-obligation` | CLI 플래그 |
| CI 빌드의 검증 시간이 너무 오래 걸림 | `--timeout <SECS>` 또는 `[verify] total_budget` | CLI / `verum.toml` |
| 양화사 루프 / `forall`에서 `Unknown` 반환 | 양화사 제거 / MBQI / E-matching 제한 조정 | `[verify.solver.qe]` |
| 교차 검증이 필요한 감사 등급 증명 | `@verify(certified)` 또는 `verum verify --mode certified` | 어트리뷰트 / CLI |
| 프로토타이핑 중 빠른 반복 실행 | `@verify(runtime)` 또는 `verum verify --mode runtime` | 어트리뷰트 / CLI |

---

## 빠른 시작 {#quick-start}

SMT 솔버가 기본 솔버 예산 내에서 수 밀리초 만에 해소할 수 있도록 증명 목표를 결정 가능한 선형 정수 산술(`QF_LIA`)로 유지하십시오:

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## 이 페이지 읽는 법 {#how-to-read-this-page}

각 하위 절은 검증 스택의 **구성 구조체 하나**를 다룹니다. 각 구조체에 대해 다음 항목을 확인할 수 있습니다.

- **소유자(Owner)** — 해당 구조체를 소유하는 하위 시스템입니다.
- **설정 위치(Where it's set)** — 매니페스트 섹션, CLI 플래그 또는 `@verify` 어트리뷰트입니다.
- **기본값(Default)** — `Default::default()`에서 반환되는 값입니다.
- **효과(Effect)** — 값을 변경했을 때 실제로 일어나는 동작입니다.
- **연결 스코프(Wiring scope)** — 필드가 도달하는 솔버 어댑터 매개변수 스코프(전역, Config 또는 Solver)입니다. 이것이 중요한 이유는 [스코프 규율](#parameter-scope-discipline)을 참고하십시오.

나열된 모든 필드는 해당하는 솔버 호출을 제어합니다.

:::info{title="매니페스트 구성"}
`[verify.solver]`와 그 하위 테이블은 `deny_unknown_fields`로 역직렬화됩니다. 즉, 오타가 있는 키나 테이블은 파싱에 실패하고 잘못된 이름을 보고합니다. 부분 테이블을 작성하는 것은 허용됩니다 — 모든 필드에 기본값이 있으므로 하나의 키만 설정해도 형제 필드와 다른 테이블은 그대로 유지됩니다.

하위 테이블 이름은 검증 하위 시스템을 따릅니다: `[verify.solver.qe]`, `[verify.solver.interpolation]`, `[verify.solver.static]`, `[verify.solver.bisimulation]`, `[verify.solver.sep_logic]`, `[verify.solver.unsat_core]`, `[verify.solver.optimizer]`, `[verify.solver.parallel]`, `[verify.solver.cache]`.

최상위 검증 예산(`solver_timeout_ms`, `default_strategy`, `total_budget`, `slow_threshold`), 이름 지정된 `[verify.profiles.<name>]` 프로파일 및 `[verify.modules."<path>"]` 재정의는 `[verify]` 바로 아래에 위치합니다. 이 페이지의 두 내부 구조체(`RefinementConfig`와 `SubsumptionConfig`)는 전용 매니페스트 테이블을 노출하는 대신 `[verify]`로부터 예산을 상속받습니다.
:::

---

## 튜닝의 세 가지 계층 {#three-layers-of-tuning}

솔버를 튜닝할 때 값은 세 개의 중첩된 계층을 통해 전달됩니다:

```
verum.toml [verify.*]            ← 영구 프로젝트 정책
   ↓
CLI flag (--solver, --timeout)   ← 호출별 재정의
   ↓
@verify(strategy) attribute      ← 함수별 재정의
```

**가장 구체적인** 계층이 우선합니다. 계획된 우선순위는 다음과 같습니다(높음 → 낮음; 참고: `[verify.modules."<path>"]`와 `fail_on_divergence`는 현재 향후 제공 예정 매니페스트 키로 파싱되며 아직 검증 디스패치에 연결되어 있지 않습니다):

1. CLI 플래그 (`verum verify --timeout 60`, 정수 초 단위)
2. 활성 매니페스트 프로파일 (`--verify-profile <name>` 사용 시 `[verify.profiles.<name>]`)
3. 모듈별 매니페스트 재정의 (`[verify.modules."<path>"]`)
4. 최상위 `[verify]` / `[verify.solver]`
5. 함수에 지정된 `@verify(strategy)` 어트리뷰트
6. 내장 기본값

계층 4(매니페스트) 내에서는 아래 구조체들이 공식 스키마 역할을 합니다.

---

## 검증 예산, 프로파일 및 모듈 재정의 {#verification-budgets-profiles-and-module-overrides}

대부분의 프로젝트는 최상위 `[verify]` 설정, `verum verify --verify-profile <name>`으로 선택하는 이름 지정 프로파일, 그리고 모듈별 재정의만 있으면 충분합니다:

```toml
[verify]
default_strategy      = "formal"     # @verify 기본값 (`verum verify` CLI는 기본적으로 `--mode proof` 사용)
solver_timeout_ms     = 10_000       # base budget; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # 향후 제공 예정 매니페스트 키

[verify.modules."crypto.signing"]    # 향후 제공 예정 모듈별 재정의 키
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — 정제 타입 서브타이핑 {#refinementconfig-refinement-type-subtyping}

**소유자**: `verum_types::refinement::RefinementChecker`.

**설정 위치**: 최상위 `[verify]` (`solver_timeout_ms`) 및 모듈별 재정의(`[verify.modules."<path>"]`).

**사용 시점**: 타입 검사기가 정제 서브타이핑 `T{φ1} <: T{φ2}`를 증명할 때마다 사용됩니다 — 즉, 함수 인자, 반환 타입, `let` 바인딩을 포함해 정제 타입이 등장하는 모든 곳에서 적용됩니다.

| 필드 | 기본값 | 효과 |
|-------|--------:|--------|
| `enable_smt` | `true` | `false`인 경우 구문적 포섭(syntactic-only subsumption)으로 폴백합니다 — 빠르지만 보수적이어서 정형 풀이가 필요한 유효한 프로그램도 거부합니다. |
| `timeout_ms` | `100` | 쿼리당 검증 예산입니다. 명세에서는 정제 검사에 10–500 ms를 요구하며, 이 범위를 벗어나는 값은 타입 검사 시 경고를 발생시킵니다. |
| `enable_cache` | `true` | SHA-256 지문으로 검증 조건(VC)을 메모이제이션합니다. 비활성화하면 전체 검증 시간이 약 30% 증가합니다. |
| `max_cache_size` | `10 000` | LRU 상한입니다. 각 항목은 약 512 B이므로 10,000개 항목은 약 5 MB입니다. |

**레시피 — 빠른 IDE 피드백**:

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # bigger cache = more reuse
```

**레시피 — 엄격한 CI**:

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # generous; CI cares about correctness, not latency
```

---

## QEConfig — 양화사 제거 {#qeconfig-quantifier-elimination}

**소유자**: `verum_smt::quantifier_elim::QuantifierEliminator`.

**사용처**: 불변식 합성, 최약 선행 조건(weakest-precondition) 계산, 정제 사영(refinement projection).

| 필드 | 기본값 | 효과 |
|-------|--------:|--------|
| `timeout_ms` | `5 000` | QE 호출당 솔버 예산입니다. |
| `max_iterations` | `10` | 반복적 양화사 제거를 위해 예약된 필드입니다(현재 미사용). |
| `use_qe_lite` | `true` | 솔버의 `qe-light` 전술을 먼저 시도합니다 — 선형 산술에 빠릅니다. |
| `use_qe_sat` | `true` | QE 이전에 불리언 비중이 높은 논리식을 SAT 전처리합니다. |
| `use_model_projection` | `true` | 비선형 사례를 위한 모델 기반 사영입니다. |
| `use_skolemization` | `true` | QE-lite와 사영이 모두 실패할 때의 스콜렘 함수 폴백입니다. |
| `simplify_level` | `2` | 아래 체인 표를 참고하십시오. |

`simplify_level`은 단계적으로 강화되는 솔버 전술 체인에 매핑됩니다:

| 수준 | 체인 |
|-------|-------|
| `0` | `skip` (항등 연산 — 재작성 없음) |
| `1` | `simplify` |
| `2` (기본값) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

수준이 높을수록 더 작고 읽기 쉬운 불변식을 생성하지만 더 많은 시간을 소비합니다. `0`은 자체 단순화기를 갖춘 후속 재작성기에 QE 결과를 직접 전달하고자 할 때 유용합니다.

---

## InterpolationConfig — Craig 보간 {#interpolationconfig-craig-interpolation}

**소유자**: `verum_smt::interpolation::InterpolationEngine`.

**사용처**: 조합적 검증(어려운 목표를 A ⇒ I, I ∧ B ⇒ ⊥로 분할), 귀납적 불변식 합성(보간식을 후보 불변식으로 사용).

| 필드 | 기본값 | 효과 |
|-------|---------|--------|
| `algorithm` | `MBI` | 선택지: `McMillan` (증명 기반, 최강), `Pudlak` (쌍대, 최약), `Dual` (결합), `Symmetric` (McMillan/Pudlak 편향 회피), `MBI` (모델 기반, 솔버 네이티브), `PingPong` / `Pogo` (특수 목적). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | 반환 전에 결과에 `simplify`를 실행합니다. |
| `timeout_ms` | `Some(5 000)` | 보간당 솔버 예산입니다. `None` = 무제한(오프라인 실행 전용). |
| `proof_based` | `false` | 증명 기반 폴백을 위해 예약되었습니다. |
| `model_based` | `true` | MBI 폴백 힌트를 위해 예약되었습니다. |
| `quantifier_elimination` | `true` | `false`이면 MBI의 `project_onto_shared`가 QE를 건너뛰고 원래 논리식을 반환합니다. McMillan 정확성(`A ⇒ I`)은 보존되지만 `I ∧ B ⇒ ⊥` 쪽은 약화됩니다. |
| `max_projection_vars` | `100` | 제거 집합이 이보다 크면 MBI 사영을 거부합니다 — 일부 이론에서는 지수적 폭발이 발생합니다. |

**레시피 — 대용량 힙**:

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # ~30% encoder reduction
max_projection_vars  = 50         # bail earlier on blowup
```

---

## StaticVerificationConfig — 경계 / 안전성 {#staticverificationconfig-bounds-safety}

**소유자**: `verum_smt::static_verification::StaticVerifier`.

**사용처**: 런타임 검사의 컴파일 타임 제거(`CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination`을 통해 내부적으로 제어됨).

| 필드 | 기본값 | 효과 |
|-------|--------:|--------|
| `timeout_ms` | `30 000` | 전체 검증기 패스에 대한 전역 실제 경과 시간(wall-clock) 제한입니다. |
| `constraint_timeout_ms` | `100` | 제약 조건당 솔버 예산입니다 — 우아한 성능 저하(graceful degradation)를 트리거하여 제약 조건이 제거되지 않고 런타임 CFG에 남도록 합니다. |
| `enable_proofs` | `true` | 솔버 증명 생성을 요청합니다. |
| `enable_unsat_cores` | `true` | 진단을 위해 최소 비충족 코어(unsat core)를 추출합니다. |
| `minimize_cores` | `true` | *최소* 코어를 찾기 위해 반복합니다(더 비싼 연산). |
| `enable_caching` | `true` | 실행 간 증명 캐시 조회를 활성화합니다. |
| `max_cache_size` | `10 000` | 증명 캐시의 LRU 상한입니다. |
| `enable_parallel` | `false` | 예약됨 — 현재 솔버 어댑터 컨텍스트는 Send/Sync가 아닙니다. |
| `num_workers` | `cpus().max(4)` | 예약됨. 하한이 4이므로 2코어 머신에서도 4로 기록됩니다. |
| `auto_tactics` | `true` | 솔버를 구성할 때 솔버의 전술 자동 선택을 사용합니다. |
| `memory_limit_mb` | `Some(4096)` | 프로세스 전체 메모리 상한입니다 — 이것이 솔버별 설정이 아니라 전역 설정인 이유는 [매개변수 스코프 규율](#parameter-scope-discipline)을 참고하십시오. |

---

## 고정점 엔진 — Horn 절과 재귀 관계 {#fixedpoint-engine-horn-clauses-and-recursive-relations}

Rust 통합 API `verum_smt::fixedpoint::FixedPointEngine`은 컴파일러의 내부 고정점 솔버 위에서 제약된 Horn 절(CHC)과 재귀 관계를 풉니다. 관계를 등록하면 선언이 엔진으로 전달되고 공유 핸들이 반환됩니다. 선언은 비트벡터 너비와 이름 있는 정렬(sort)을 포함하여 정확한 인자 타입을 유지합니다. 사실(fact)은 리터럴 값을 보존하며, Horn 절은 선언된 변수를 전칭 양화(universally bind)하고 제약 조건을 유지합니다. `RecursivePredicate.vars`, `DatalogRule.vars`, `CHC.vars`는 이러한 바인더를 명시적으로 선언하며, 선언되지 않은 심볼릭 상수는 거부됩니다. 모든 재귀 전제와 가드는 함의에 참여합니다. 재귀 정의는 규칙이 설치되기 전에 완전히 검증됩니다. 관계만 등록하는 것으로는 어떤 사실도 추가되지 않습니다. 따라서 시드가 없는 재귀 순환은 최소 고정점에서 아무것도 도출하지 않습니다.

도출 가능성 쿼리에서 `Sat`는 질의된 원자식이 등록된 규칙으로부터 도출됨을 의미하고, `Unsat`는 그렇지 않음을 의미합니다. `Unknown`은 미결 상태이므로 증명 의무를 해제할 수 없습니다. 엔진 및 리소스 제한은 `set_params`에 전달되는 솔버 비의존 엔진 매개변수를 통해 설정하십시오. 솔버의 응답은 커널이 검증한 증명 인증서가 아닙니다.

`validate_solution`은 제안된 완전한 해석을 모든 원본 규칙, 배경 단언(assertion) 및 제공된 전역 속성에 대해 검사합니다. 각 관계는 등록된 인자 순서대로 명시적이고 서로 다른 심볼릭 매개변수를 가집니다. 본문은 해당 매개변수에 대한 양화사 없는(quantifier-free) 이론 논리식이어야 하며, 재귀 술어 참조, 자유 심볼, 숨겨진 함수 정의는 거부됩니다. 누락되거나 알 수 없는 해석과 불일치하는 인자 타입은 오류로 처리됩니다. 거짓인 배경 단언은 모든 증명을 공허하게(vacuous) 만드는 가정이 아니라 하나의 증명 의무로서 검사됩니다.

검증에는 새로운 솔버가 사용되며, 부정된 모든 의무가 비충족(unsatisfiable)일 때만 수락됩니다. `validate_solution_with_config`는 이 검사를 위해 `ContextConfig`를 받으며, unknown 결과는 그 이유를 오류로 보존합니다. 수락은 최소 고정점이나 소스 프로그램의 정확성이 아니라 귀납적 과대근사(inductive overapproximation)를 성립시킵니다. 원시 쿼리 응답은 별도로 노출되며 빈 해답으로 변환되지 않습니다. `x >= 0`과 같은 술어 본문은 무조건적인 전역 불변식이 아니라 해당 관계 상태들의 속성입니다.

`RecursiveProgramVerifier.verify_recursive_program`은 명시적인 `RecursiveProgram`—관계 선언, Horn 규칙 및 전칭 양화된 `VerificationCondition` 값—을 검사합니다. 각 조건은 입력, 출력 및 중간 변수를 바인딩하고, 도달 가능한 관계 가설과 경로 제약을 지정하며, 필요한 단언을 진술합니다. 모든 관계는 규칙보다 먼저 등록되므로 상호 재귀가 허용됩니다. 누락된 정의 또는 안전성 조건, 알 수 없는 관계, 바인딩되지 않은 변수 및 불일치하는 타입은 오류이며, 의도적으로 비어 있는 관계에는 명시적인 거짓 가드 규칙이 필요합니다.

검증기는 각 단언의 부정을 새로운 위반(violation) 관계로 로어링(lowering)합니다. 모든 위반이 도달 불가능할 때만 `Verified`를 반환하고, 그렇지 않으면 실패한 조건의 인덱스와 원시 백엔드 응답(있는 경우)과 함께 `Refuted`를 반환합니다. 리소스 고갈을 포함한 unknown 결과는 오류입니다. 각 호출은 새로운 엔진을 사용하므로 이전 모델과 실패한 등록이 이후 검사에 영향을 미치지 않습니다. `verify_recursive_program_with_params`는 고정점 엔진과 리소스 매개변수를 받으며, 기본 호출은 SPACER CHC 알고리즘과 표준 검증 타임아웃을 사용합니다.

이는 제공된 모델의 부분 정확성(partial correctness)입니다. 호출자는 규칙이 실제 프로그램을 포괄하는지, 조건이 의도한 계약을 표현하는지를 입증해야 합니다. 종료성(termination)은 명시적 자기 호출 모델과 순위 함수에 대한 별도의 검사이며, 어느 결과도 소스 대응성을 입증하거나 커널 검증 인증서를 제공하지 않습니다.

이는 Verum 소스 어노테이션이 아닌 Rust 솔버 통합 API입니다.

---

## SubsumptionConfig — 정제 서브타이핑 내부 구조 {#subsumptionconfig-refinement-subtyping-internals}

**소유자**: `verum_smt::subsumption::SubsumptionChecker`.

| 필드 | 기본값 | 효과 |
|-------|--------:|--------|
| `cache_size` | `10 000` | 결과 캐시의 LRU 상한입니다. |
| 쿼리당 타임아웃 | `100` ms | `SubsumptionConfig`의 쿼리당 검증 예산입니다. `RefinementConfig.timeout_ms` 또는 `[verify].solver_timeout_ms`가 변경될 때마다 **동적으로 업데이트**되므로 새 예산이 즉시 적용됩니다. |

이것은 내부 구조체이므로 일반적으로 직접 구성하지 않습니다 — `[verify].solver_timeout_ms`와 `RefinementConfig.timeout_ms`가 여기로 전파됩니다.

---

## 가드된 전이에 대한 순위 함수 {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify`는 명시적 심볼릭 매개변수, 도메인 술어, 가드된 후속 인자(successor arguments) 및 `ContextConfig`를 받습니다. 도메인이 음이 아닌 정수 순위와 후보의 추가 제약 조건을 모두 함의함을 증명합니다. 모든 전이에 대해 도메인과 경로 가드는 동시 후속 인자가 도메인 내에 유지되고 순위를 엄격하게 감소시킴을 함의해야 합니다. 추가 제약 조건은 반례를 숨기기 위해 가정되는 것이 아니라 증명됩니다.

각 부정된 의무의 `Unsat`만이 성공으로 간주됩니다. `false`는 후보 순위를 반증할 뿐 비종료(nontermination)를 증명하지는 않습니다. 솔버 `Unknown`과 잘못된 형식의 모델은 오류를 반환합니다. 매개변수는 서로 다른 심볼릭 상수여야 하며 모든 후속 인자는 해당하는 정확한 정렬을 가져야 합니다. 리소스 설정은 각 의무에 적용됩니다.

`RecursiveProgramVerifier::verify_termination`은 함수의 명시적 매개변수와 가드된 자기 호출에 대해 동일한 검사기를 사용합니다. 이들은 Rust 모델 API이므로 임의의 소스 본문, 누락된 재귀 에지, 상호 재귀, 정수 오버플로 의미론 또는 커널 리플레이를 인증하지 않습니다. 소스 어댑터가 모든 관련 전이를 제공하고 중간 실행을 설명해야 합니다.


### 구조화된 루프 본문 검사 {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition`은 명시적인 진입 술어, 불변식, 본문, 종료 조건 및 사후 조건을 검사합니다. 초기화는 진입 술어와 선언된 스칼라 타입으로부터 따라 나와야 합니다. 보존성(preservation)은 실제 후속 상태에서 불변식을 검사하고, 종료 충분성(exit sufficiency)은 사후 조건을 검사합니다. `verify_termination_in_domain`은 동일한 본문 로어링과 공유 순위 검증기를 사용하여 비음수성, 도메인 폐쇄성 및 엄격한 감소를 증명합니다. 호출자는 제공된 도메인으로의 진입도 별도로 입증해야 합니다.

지원되는 본문은 `Int` 및 `Bool` 표현식, 순차 대입, 일반 스코프 지역 바인딩, 블록 및 조건 분기로 구성됩니다. 모든 대입은 직전 상태를 읽습니다. 분기는 타입화된 조건 표현식을 통해 병합되어 경로 조합을 열거하지 않고도 양쪽 경로를 보존하며, 블록 꼬리 표현식과 섀도잉된 바인딩은 어휘적 의미를 유지합니다. 실행되는 덧셈, 뺄셈, 곱셈 및 부정(negation)은 모든 중간 단계에서 부호 있는 64비트 범위 내에 머물러야 합니다. 분기 및 불리언 단락 평가 조건이 이러한 안전성 의무를 가드합니다. 명세 항은 유계 소스 상태에 대한 수학적 정수 산술을 사용합니다.

알 수 없는 이름, 호환되지 않는 타입 및 지원되지 않는 효과는 오류를 반환합니다. 호출, 참조 또는 집계 타입 변이, 중첩 루프, 조기 제어 이동, 패턴 가드, 나눗셈, 나머지 및 비트 연산은 추가 의미론이 필요하므로 거부됩니다. 레거시 `verify_loop_invariant` API는 타입 외의 진입 가정을 제공하지 않으며, `verify_termination`은 도메인 제한이나 종료 조건을 제공하지 않습니다. 어느 쪽도 후보 불변식이나 순위로부터 누락된 가정을 추론하지 않습니다. 이 Rust API들은 지원되는 AST 단편(fragment)을 검증할 뿐, 임의의 컴파일러 출력을 인증하거나 커널 인증서를 생성하지 않습니다.


### 스칼라 프레임 조건 {#scalar-frame-conditions}

`verify_frame_condition_with_precondition`은 동일한 검사된 소스 전이를 사용하여 `modifies` 목록 외부의 모든 상태 변수가 반환 시 원래 값을 유지함을 증명합니다. 중첩 블록, 분기, 스코프 지역 변수 및 중간 산술 안전성을 포함해 전체 본문을 검사합니다. `verify_frame_condition` 편의 API는 진입 시 선언된 타입만 가정합니다. `modifies` 목록에 알 수 없는 이름이 있으면 오류이며, 모든 변수가 변경되도록 허용해도 본문 검증을 우회하지 않습니다. 증명된 의무만이 성공하며, 반례와 미결 솔버 결과는 오류입니다.

이는 지원되는 스칼라 단편에 대한 사후 상태 프레임입니다. 임시 쓰기 후 복원하는 동작도 이를 만족시킬 수 있습니다. 이는 쓰기 풋프린트, 힙 에일리어싱 또는 동시성 간섭에 대한 보장이 아니며, 호출과 메모리 효과는 이러한 API가 수락하기 전에 별도의 검사된 의미론이 필요합니다.

---

## BisimulationConfig — 공귀납적 동치 {#bisimulationconfig-coinductive-equivalence}

**소유자**: `verum_smt::coinductive::BisimulationChecker`.

**스코프**: Rust 표현식 수준 관측 검사기입니다. 소스 타입 스키마만으로는 최대 고정점이나 생산성(productivity)을 입증할 수 없습니다.

| 필드 | 기본값 | 효과 |
|-------|--------:|--------|
| `max_depth` | `100` | 재귀 소멸자(destructor) 전개에 대한 하드 상한입니다. 상한 도달 시 `Unknown`을 반환합니다. |
| `timeout_ms` | `30 000` | 쿼리당 솔버 예산입니다. |
| `generate_counterexamples` | `true` | `false`인 경우 포맷팅 작업을 절약하기 위해 반례 슬롯을 `None`으로 둡니다 — 불리언 답만 필요할 때 유용합니다. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding`은 유한 관측만 검사하며 상한 도달 시 미결 상태입니다. `CoinductiveHypothesis`는 미해결 재귀 관측을 해소할 수 없습니다. `GreatestFixpoint`는 해결된 모델이 필요하며 표현식 전용 API에서는 unknown 결과를 반환합니다. `Hybrid`는 이러한 제한을 그대로 유지합니다. |

### 타입화된 모델에 대한 공귀납 {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel`은 쌍으로 이루어진 심볼릭 상태에 대한 후보 관계 `R`을 검사합니다. 왼쪽과 오른쪽 상태 표현은 서로 다른 정렬을 가질 수 있으며, 각 초기 상태와 후속 상태는 자기 쪽의 정렬을 유지해야 합니다. 모든 관측 쌍은 일치하는 정렬을 가져야 합니다.

모델은 초기 상태, 관측 쌍 및 후속 쌍을 제공합니다. `verify(ContextConfig)`는 다음 의무를 해소합니다:

1. 초기 쌍은 `R`에 속합니다.
2. `R`에 속한 모든 쌍은 **모든** 관측 쌍에 대해 동일한 관측값을 가집니다.
3. `R`에 속한 모든 쌍의 모든 후속 쌍은 `R`에 속합니다.

마지막 두 의무는 함께 `R ⊆ F(R)`을 진술하며, 여기서 `F`는 관측 동치와 관계 인자 내 모든 후속 쌍의 소속 여부를 논리곱으로 결합합니다. 이 인자는 오직 긍정적(positively)으로만 나타나므로 `F`는 단조적입니다. 그러면 공귀납에 의해 초기 쌍이 `F`의 최대 고정점에 속함이 도출됩니다. 표현식은 두 심볼릭 상태 모두에 의존할 수 있습니다: 이는 독립적인 구현에 대한 가정이 아니라 두 상태의 결합 동작에 대한 모델입니다.

각 의무는 그 부정이 충족 가능한지 질의하여 검사됩니다. 오직 `Unsat`만이 의무를 해소합니다. `CandidateRefuted`는 실패한 의무를 식별하고 사용 가능한 경우 솔버 반례를 포함합니다. 후보 실패가 초기 상태들이 비동치임을 증명하지는 않습니다. `Unknown`은 미결 상태로 남으며, 구성된 리소스 정책이 각 솔버 쿼리에 적용됩니다.

이는 제공된 모델에 대한 정리를 입증합니다. 관측과 후속 상태를 실제 소스 실행에 연결하고, 생산성을 증명하며, Verum 증명 커널에서 증거를 리플레이하는 것은 별도의 의무입니다. 표현식 전용 검사기는 그러한 대응 관계를 자동으로 구성하지 않습니다.

---

## SepLogicConfig — 분리 논리 {#seplogicconfig-separation-logic}

**소유자**: `verum_smt::separation_logic::SepLogicEncoder`.

**사용처**: 힙 형태(heap-shape) 검증(연결 리스트, 트리, 그래프 술어).

| 필드 | 기본값 | 효과 |
|-------|--------:|--------|
| `entailment_timeout_ms` | `5 000` | 수반(entailment) 판정당 솔버 예산입니다. |
| `max_unfolding_depth` | `10` | 재귀 술어 전개(`ListSeg`, `TreePred`)의 상한입니다. |
| `enable_frame_inference` | `true` | `infer_frame`을 제어합니다. `false`이면 타입화된 실패를 반환하므로 수반 유효성만 필요한 호출자는 잔여 계산을 건너뛸 수 있습니다(대용량 힙에서 인코더 부담 약 30% 감소). |
| `enable_symbolic_execution` | `true` | 예약됨 — 아직 인코더에서 기본으로 활성화되지 않은 기능입니다. |
| `enable_caching` | `true` | 예약됨 — 인코딩 캐시 인프라는 존재하지만 아직 읽지 않습니다. |

---

## UnsatCoreConfig — 최소 코어 추출 {#unsatcoreconfig-minimal-core-extraction}

**소유자**: `verum_smt::unsat_core::UnsatCoreExtractor`.

**사용처**: 정제 타입 오류 보고(어느 절들이 서로 모순되는가?), 증명 탐색 디버깅.

| 필드 | 기본값 | 효과 |
|-------|--------:|--------|
| `minimize` | `true` | *최소* 코어를 찾기 위해 반복합니다. |
| `quick_extraction` | `false` | 최소성을 희생하고 속도를 얻습니다 — 솔버가 처음 찾은 비충족 코어를 즉시 반환합니다. |
| `max_iterations` | `100` | 최소화 반복 횟수 상한입니다. |
| `timeout_ms` | `Some(10 000)` | 추출당 솔버 예산입니다 — `unsat_core: true`를 설정하는 동일한 `Params`에 함께 병합됩니다. |
| `proof_based` | `false` | 가정 추적 대신 솔버의 증명 API를 사용합니다 — 더 느리지만 더 정밀합니다. |

---

## ParallelConfig — 포트폴리오 + 분할 정복(Cube-and-Conquer) {#parallelconfig-portfolio-cube-and-conquer}

**소유자**: `verum_smt::parallel::ParallelSolver`.

**사용처**: `@verify(thorough)` 및 `@verify(certified)` 모드 — 여러 솔버 워커가 동일한 목표를 해소하기 위해 경쟁합니다.

| 필드 | 기본값 | 효과 |
|-------|--------:|--------|
| `num_workers` | `cpus()` | 워커 스레드 수입니다. |
| `strategies` | `default_strategies()` | 워커별 전략 목록(논리, 전술, 시드)입니다. |
| `timeout_ms` | `Some(30 000)` | 전역 타임아웃입니다. |
| `enable_sharing` | `true` | **상위 게이트** — 워커 간 *어떠한* 교환이든 이루어지려면 `true`여야 합니다. |
| `enable_lemma_exchange` | `true` | 기능별 게이트입니다. `enable_sharing`도 `true`일 때만 유효합니다. |
| `race_mode` | `true` | 가장 먼저 완료된 워커가 나머지 워커를 종료합니다. |
| `lemma_exchange_interval_ms` | `500` | 워커들이 학습된 절(learned clause)을 교환하는 주기입니다. |
| `max_lemmas_per_exchange` | `10` | 라운드당 페이로드 크기 상한입니다. |
| `enable_cube_and_conquer` | `false` | 탐색 공간 분할을 활성화합니다. |
| `cubes_per_worker` | `4` | 분할 목표치입니다. |

**레시피 — 결정론적 검증**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # no cross-talk
race_mode       = false   # all workers finish; stable result
num_workers     = 1       # single-thread for full reproducibility
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**소유자**: `verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer` (이론 모듈로 최적화 하위 시스템).

**사용처**: 이론 모듈로 최적화(최선 노력 정제, 가중 소프트 제약 조건 풀이).

| 필드 | 기본값 | 효과 |
|-------|---------|--------|
| `incremental` | `true` | `push` / `pop` 스코프 조작을 제어합니다. `false`이면 push/pop은 무동작(no-op)이 됩니다(스택 균형을 유지하도록 쌍을 이룸). |
| `max_solutions` | `Some(100)` | 파레토 프런트 열거 상한입니다. 무제한이 아니므로 100개보다 넓은 프런트는 잘립니다. |
| `timeout_ms` | `Some(30 000)` | 쿼리당 솔버 예산입니다. |
| `enable_cores` | `true` | 소프트 제약 조건 디버깅을 위해 비충족 코어를 추출합니다. |
| `method` | `Lexicographic` | `Lexicographic` (우선순위) / `Pareto` (프런티어) / `Independent` / `Box` (경계 상자). |

---

## CacheConfig — 검증 결과 캐시 {#cacheconfig-verification-result-cache}

**소유자**: `verum_smt::verification_cache::VerificationCache`.

**사용처**: 빌드 간 SMT 결과 재사용(`.verum/verify-cache`).

| 필드 | 기본값 | 효과 |
|-------|--------:|--------|
| `max_size` | `2 000` | 항목 수 상한입니다. |
| `max_size_bytes` | `524_288_000` (`500 MB`) | 메모리 상한(`u64` 바이트)입니다. |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }` (`30 days`) | 결과 만료 기간(`std::time::Duration` TOML 테이블)입니다. |
| `statistics_driven` | `true` | `false`이면 모든 결과를 캐싱합니다. `true`이면 솔버 통계를 기준으로 삽입을 게이팅합니다. |
| `min_decisions_to_cache` | `1 000` | SMT 결정 횟수가 이 값 이상일 때 캐싱합니다. |
| `min_conflicts_to_cache` | `100` | 충돌 횟수가 이 값 이상일 때 캐싱합니다. |
| `min_solve_time_ms` | `100` | 경과 시간이 이 값 이상일 때 캐싱합니다. |
| `distributed_cache` | `None` | 선택적(opt-in) `DistributedCacheConfig` 테이블(`{ s3_url, cache_dir, trust, verify_signatures }`)입니다. 단순 URL 문자열을 지정하려면 최상위 `[verify].distributed_cache`를 사용하십시오. |

통계 기반 캐싱은 `VerificationCache::insert_with_stats`를 경유하는 호출자에 대해서만 작동합니다. 기본 `get_or_verify` 경로는 무조건적인 `insert`를 사용하므로, 위의 통계 임계값은 호출자가 명시적으로 통계를 제공할 때만 적용됩니다.

---

## 매개변수 스코프 규율 {#parameter-scope-discipline}

SMT 계층에는 동일한 매개변수 키라 하더라도 **서로 호환되지 않는** 세 가지 구별된 매개변수 스코프가 있습니다:

| 스코프 | 메커니즘 | 지속성 |
|-------|-----------|-------------|
| 전역(Global) | 프로세스 전역 런타임 매개변수 | 프로세스 전체에 적용되며 가장 최근 호출이 우선합니다. |
| 컨텍스트(Context) | 검증 컨텍스트 구성 옵션 | 새 컨텍스트가 초기화될 때 적용됩니다. |
| 쿼리(Query) | 쿼리별 솔버 매개변수 | 단일 검사 호출로 스코프가 제한됩니다. |

검증 제어 항목별 검증된 스코프 배치:

| 제어 항목 | 전역 | 컨텍스트 | 쿼리 |
|---------|:------:|:-------:|:-----:|
| 메모리 상한 (`memory_limit_mb`) | 지원됨 | 무시됨 | 쿼리 오라우팅 발생 |
| 재현성 시드 | 지원됨 | 부분 지원 | 지원됨 |
| 자동 전술 선택 (`auto_tactics`) | 지원됨 | 지원됨 | 지원 안 됨 |
| 증명 생성 (`enable_proofs`) | 지원됨 | 지원됨 | 지원 안 됨 |
| 타임아웃 (`timeout_ms`) | 부분 지원 | 지원됨 | 지원됨 |
| 비충족 코어 추출 (`enable_unsat_cores`) | 지원 안 됨 | 지원됨 | 지원됨 — 타임아웃과 동일한 매개변수 배치에 병합되어야 함 |
| 양화사 전략 | 해당 없음 | 해당 없음 | 지원됨 (쿼리별 옵션) |

:::warning{title="직관을 믿지 마십시오"}
어느 스코프에서나 설정 가능해 보이는 매개변수라도 실제로는 그렇지 않은 경우가 많습니다. 어댑터의 조용한 무시(silent-ignore) 동작 때문에 잘못된 스코프를 선택하면 "구성이 동작하는 것처럼 보이다가" 부하 상황에서만 드러나는 실패 모드가 발생합니다(`memory_max_size`가 대표적인 예입니다: `Config`에 설정하면 빌드는 성공하지만 어댑터가 제한을 무시하고, `Solver`에 설정하면 어댑터가 쉬운 쿼리까지 잘못 라우팅합니다).

검증기에 새 매개변수를 추가하는 경우, 커밋하기 전에 각 스코프에서 **경험적으로 검증**하십시오. 검증기의 적합성 스위트에는 이런 방식으로 연결된 모든 매개변수에 대한 회귀 테스트가 포함되어 있습니다.
:::

### 솔버 매개변수 호출은 파괴적입니다 {#solver-parameter-calls-are-destructive}

어댑터 경계에서 주의해야 할 미묘한 함정: 실행 중인 솔버 인스턴스에 매개변수 집합을 적용하면 현재 매개변수 상태가 *교체*됩니다. 검증기는 모든 솔버별 튜닝 가능 항목을 쿼리당 단일 일괄 적용으로 병합하므로, 인접한 두 호출이 서로의 설정을 우연히 지울 수 없습니다. 적합성 스위트에는 이 병합 동작을 고정하는 회귀 테스트가 있습니다.

---

## 일반적인 워크플로 {#common-workflows}

### 지연 시간에 민감한 작업(IDE / 입력 중 검사) {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # cheaper

[verify.solver.cache]
max_size          = 100_000  # bigger reuse window
ttl               = { secs = 604_800, nanos = 0 }  # 7일(std::time::Duration 테이블; 또는 [verify].cache_ttl = "7d" 설정)
```

### CI / 프로덕션 빌드 {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # remove heuristic non-determinism
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # determinism
race_mode         = false
num_workers       = 1
```

### 심층 증명 디버깅 {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # slow but precise
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # no scope reuse — clean state per query
```

### 초보수적 설정(릴리스 / 인증 아티팩트) {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## 텔레메트리 및 검사 {#telemetry-inspection}

`verum build --smt-stats`로 빌드하거나 `verum verify`를 실행한 후 각 설정이 실제로 어떤 효과를 냈는지 검사하십시오:

```bash
verum smt-stats              # human-readable
verum smt-stats --json       # machine-readable
verum smt-stats --reset
```

출력에는 전체 목표 수, 평균 및 총 풀이 시간, 판정 결과, 전략 디스패치 횟수, 교차 검증 상태, 그리고 이론별 목표 수, 해결 비율 및 평균 밀리초가 포함됩니다. 매니페스트를 커밋하기 전에 튜닝 변경 사항이 예상한 효과를 냈는지 검증하는 데 활용하십시오.

---

## 참고 자료 {#see-also}

- **[아키텍처 → SMT 통합](/ko/docs/architecture/smt-integration)** —
  구성이 세션에서 솔버로 전달되는 방식.
- **[레퍼런스 → verum.toml](/ko/docs/reference/verum-toml)** —
  전체 `[verify]` 스키마.
- **[검증 → SMT 라우팅](./smt-routing.md)** —
  이론별 백엔드 선택 로직.
- **[검증 → 성능](./performance.md)** —
  전략 간 비용 / 완전성 트레이드오프.
- **[검증 → CLI 워크플로](./cli-workflow.md)** —
  호출별 재정의 및 예산 관리.
