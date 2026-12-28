---
sidebar_position: 8
title: "SMT 통합"
description: "verum_smt가 검증 의무를 SMT-LIB로 변환하고, 솔버 어댑터 간에 이론을 라우팅하며, 포트폴리오를 실행하고, 결과를 캐싱하며, 솔버-커널 신뢰 경계를 강제하는 방식을 설명합니다."
locale: "ko"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/ko/docs/architecture/smt-integration"
---

# SMT 통합 {#smt-integration}

`verum_smt`는 타입 검사기와 SMT 하위 시스템 사이의 다리입니다.
**3a단계**(계약 검증)와 **4단계**(시맨틱 분석)의 정제/의존 검증기 하위
단계에서 실행됩니다 — 하위 시스템 내부 단계는
**[검증 파이프라인](/ko/docs/architecture/verification-pipeline)**을
참고하세요(아래의 5.1–5.7은 공개 컴파일 단계가 아닌 SMT 하위 시스템 자체의
번호 매김입니다).

:::note{title="솔버 선택에 대하여"}
Verum의 검증 계층은 언어 수준에서 **백엔드 비종속적(backend-agnostic)**입니다.
컴파일러는 `SmtBackend` 어댑터 트레이트를 통해 기능 라우터(capability router)
뒤에 있는 솔버 어댑터로 검증 의무를 디스패치합니다. 중요한 핵심은 특정 외부
솔버가 아니라 컴파일러 나머지 부분과 맺는 어댑터 계약입니다.
:::

## 빠른 시작 {#quick-start}

Verum의 SMT 변환기를 거쳐 실행 코드와 함께 자동으로 증명되는 산술 정리를 실행해 보세요:

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## 아키텍처 {#architecture}

```mermaid
flowchart TD
    IN[["검증 의무 (타입이 지정된 IR)"]]
    ES["expr_to_smtlib<br/><i>타입이 지정된 IR → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>리플렉션된 정의 주입</i>"]
    CR["capability_router<br/><i>이론 분류 → 어댑터 선택</i>"]
    A1[["어댑터 A"]]
    A2[["어댑터 B"]]
    PF["portfolio_executor"]
    CACHE[["캐시 + 텔레메트리"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

`CACHE` 상류의 모든 상자는 `verum_smt`에 위치합니다. 컴파일러의 나머지
부분과의 경계는 `SmtBackend` 어댑터 트레이트(`backend_trait.rs` +
`solver.rs`)이며, `PortfolioSolver`는 `solver_adapters.rs`에, 기능
메타데이터는 `solver_capability.rs`에 위치합니다. 구체적인 어댑터들은 피처
플래그 뒤에 위치하므로 검증기를 건드리지 않고도 동일한 컴파일 파이프라인을
다른 솔버 집합에 링크할 수 있습니다.

## 변환 {#translation}

`expr_to_smtlib.rs`는 정제/계약 표현식을 순회하며 SMT-LIB을 생성합니다.

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

데이터 타입, 제네릭, 정제 타입은 추상 어댑터 API를 통해 솔버의 네이티브
데이터 타입/정렬(sort) 시스템으로 인코딩됩니다 — 검증기는 자체 코드에
어댑터 전용 문법을 절대 내장하지 않습니다.

## 정제 리플렉션 {#refinement-reflection}

리플렉션(reflected) 함수는 선언과 정의 공리(defining axiom)가 됩니다.

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

이는 리플렉션된 정의가 의무 언어에서 일급(first-class)임을 의미합니다 —
정제 술어가 이를 호출할 수 있으며, SMT 어댑터는 검증기가 보는 것과 동일한
재귀 구조를 보게 됩니다.

## 기능 기반 라우팅 {#capability-routing}

`capability_router.rs`는 각 검증 의무를 그것이 건드리는 이론(선형/비선형
산술, 비트벡터, 배열, 문자열, 유한 모델, 재귀 데이터 타입, 한정 기호 교차
등)에 따라 분류합니다. 분류는 기계적으로 이루어집니다. 라우터가 SMT-LIB
트리를 순회하며 각 노드에 이론 기여도를 태깅하고, 태그들의 합집합을 구해
의무의 시그니처를 만든 뒤, 어떤 어댑터가 무엇을 증명할 수 있는지 알고 있는
기능 테이블에서 해당 시그니처를 조회합니다.

라우터의 출력은 단일 선택이 아니라 의무별 순위가 매겨진 어댑터 목록입니다 —
실행기(아래)는 최상위 어댑터만 단독으로 실행할지, 두 어댑터를 경주(race)시킬지,
포트폴리오를 실행할지를 결정합니다.

## 백엔드 스위처 {#backend-switcher}

`backend_switcher.rs`는 라우터의 순위 위에 네 가지 실행기 전략을 구현합니다.

- **Manual** — 순위를 무시하고 고정된 어댑터를 사용합니다.
- **Auto** — 순위 최상위 어댑터를 사용합니다. 비용이 낮은 의무의 기본값입니다.
- **Fallback** — 최상위 어댑터를 시도하고, 타임아웃 또는 `unknown` 시 순위를
  따라 다음 어댑터로 폴백합니다.
- **Portfolio** — 여러 어댑터를 병렬로 경주시킵니다.

## 포트폴리오 {#portfolio}

`portfolio_executor.rs`:

1. 동일한 의무에 대해 사용 가능한 모든 어댑터를 실행(spawn)합니다.
2. 첫 번째 확정적 결과 또는 타임아웃을 기다립니다.
3. 교차 검증합니다.
   - 모든 어댑터가 `unsat`을 반환 → 수락.
   - 모두 `sat`(반례)을 반환 → 거부, 사용자에게 반례 하나를 표시.
   - 어댑터 간 불일치(하나는 `unsat`, 다른 하나는 `sat`) →
     **불일치**를 치명적 오류로 플래그하며, 절대 조용히 해결하지 않음.
   - 타임아웃은 정책에 따라 처리(아래 *설정 옵션* 참고).

`@verify(thorough)` 및 `@verify(certified)`에 사용됩니다. 불일치는 검증
판정이 아니라 SMT 계층 버그로 취급되며, 해당 의무는 다음 단계로 진행되지
않습니다.

## 캐싱 {#caching}

모든 의무는 SMT-LIB으로 정규화된 지문(SHA-256)을 가집니다. 증명 결과는
프로젝트별로 `.verum/verify-cache` 아래에 캐싱됩니다. 무효화 규칙은 다음과
같습니다.

- **캐시 적중**: 저장된 결과를 현재 의무 지문과 다시 검증하고, 일치하면
  의무 검사를 단락(short-circuit)시켜 결과를 재사용합니다.
- **어댑터 업그레이드**: 지문에 어댑터 버전이 포함되므로, 어댑터 업그레이드는
  부분 항목만 무효화하고 버전이 올라가지 않은 어댑터의 의무는 유지합니다.
- **컴파일러 업그레이드**: `config_hash`가 지문에 참여하므로, 컴파일러
  버전이 올라가면 부수 효과로 캐시가 정리됩니다.

## 텔레메트리 및 라우팅 통계 {#telemetry-routing-statistics}

모든 어댑터 `check()` 호출은 라우팅 선택, 결과(SAT / UNSAT / unknown),
소요 시간, 이론 부류를 `Session`의 공유 `Arc<RoutingStats>`에 기록합니다.
CLI는 이 데이터를 다음과 같이 노출합니다.

```bash
verum build --smt-stats      # .verum/state/smt-stats.json에 통계 저장
verum smt-stats              # 사람이 읽을 수 있는 보고서 출력
verum smt-stats --json       # 기계가 읽을 수 있는 JSON 출력
verum smt-stats --reset      # 출력 후 초기화
```

`context.with_routing_stats(arc)`를 통해 라우팅 통계 수집기가 설치되면
세션의 `Context`(`verum_smt/context.rs`)가 매 `check()` 호출 시 자동으로
기록합니다. 계약 검증 단계와 정제 검증기 모두 세션의 수집기를 자동으로
연결합니다.

## 증명 탐색 {#proof-search}

`proof_search.rs`는 다음 택틱(tactic) 기본 요소들을 구현합니다.

- `auto` — 기본 구성으로 어댑터 호출.
- `omega` — 선형 정수 단편(Presburger).
- `ring` — 환(ring) 공리 재작성.
- `simp [rules]` — 단순화 재작성.
- `induction` — 구조적 귀납법.
- `cases` — 경우 나누기.

택틱은 `tactics.rs` 콤비네이터 언어를 통해 합성되며, 사용자는
**[검증 → 증명](/ko/docs/verification/proofs)**에 문서화된 `@verify` 속성과
증명 DSL 표면을 통해 이를 스크립팅합니다.

## 증명 추출 및 리플레이 경계 {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction`은 `unsat` 응답으로부터 솔버 증명 객체와
unsat 코어를 요청하고, 이를 구조화된 진단 증명 로그로 파싱하며, 검사 및
캐싱을 위해 해당 구조를 내보내는 기능을 지원합니다.

:::caution{title="SMT 인증서 리플레이 경계"}
신뢰 커널 내부로 규칙별 SMT 증명 항을 완전히 재구성하는 기능은 구현되어
있지 **않습니다**. `verum_kernel`의 `replay_smt_cert` 및
`replay_smt_cert_with_obligation`은 `SmtCertificate` 봉투(스키마 버전,
인식된 백엔드 태그, 비어 있지 않은 트레이스, 규칙 태그, 호출자가 제공한
의무 해시)를 검증한 다음, **불투명한 솔버 트레이스를
`KernelError::UnsupportedSmtCertificate`로 명시적으로 거부합니다**.

독립적으로 리플레이된 커널 도출(derivation) 없는 진단적 또는 구조적 검사는
`VerificationVerdict::StructuralOnly`를 산출할 뿐, 정리 해소(theorem discharge)가
되지 않습니다. 따라서 **SMT로 해소되는 의무에 대해서는 SMT 솔버가 여전히
신뢰 경계 내부에 남아 있습니다**. 신뢰 컴퓨팅 기반(TCB)에서 솔버를 제거하는
것은 `verum_proof`(`verum-native/1`) 아래에서 닫힌 네이티브 증명 항으로 직접
검사되는 증명에 대해서만 적용됩니다. **[커널 신뢰 경계](/ko/docs/architecture/trusted-kernel)**를
참고하세요.
:::

## 큐비컬 택틱 {#cubical-tactic}

`cubical_tactic.rs`는 일반 SMT가 해소할 수 없는 큐비컬 / HoTT 의무를
처리합니다.

- 경로 축약(Path reduction).
- HIT 일관성(HIT coherence).
- 수송 정규화(Transport normalisation).
- Glue / unglue 단순화.
- 범주론적 재작성(결합 법칙, 항등원 법칙 등).

이 택틱은 의무를 더 작은 단편으로 분해하여 결정 가능한 부분은 SMT 계층으로
디스패치하고, 나머지에 대해서는 큐비컬 재작성 시스템을 적용합니다.

## 성능 특성 {#performance-characteristics}

해소 지연 시간은 주로 각 의무가 건드리는 이론과 설정된 타임아웃 및
포트폴리오 예산에 따라 달라집니다.

| 이론 단편 | 일반적 솔버 프로파일 |
|---|---|
| 선형 정수 산술(`LIA`) 및 고정 폭 비트벡터(`BV`) | 기본 단일 어댑터 경로에서 빠르게 처리되는 결정 가능한 단편입니다. |
| 배열 + 한정 기호 | 트리거 인스턴스화와 리플렉션된 정의 깊이에 민감하며, 쿼리당 타임아웃에 의해 제한됩니다. |
| 문자열 및 비선형 산술(`NIA`) | 탐색 비용이 훨씬 높으며, 특화된 어댑터나 포트폴리오 경주로 라우팅됩니다. |
| 큐비컬 / 경로 재작성 | 결정 가능한 하위 의무를 SMT에 넘기기 전에 `cubical_tactic.rs`가 분해합니다. |

`verum build --smt-stats`, `verum smt-stats`, 또는 `verum.toml`의
`[verify].enable_telemetry` / `[verify].persist_stats`를 사용해 프로젝트의
실제 의무 구성과 솔버 타이밍을 측정하고, `.verum/verify-cache`를 통해
변경되지 않은 의무 판정을 빌드 간에 재사용하세요.

## 설정 옵션 {#configuration-knobs}

검증기는 각자의 조정 가능한 설정값을 명세 기본값과 일치하는 `Default`를
구현한 타입이 지정된 구성 구조체로 노출합니다. 아래 설명된 필드들은 어댑터
내부의 솔버 파라미터가 아니라, Verum 프로젝트 작성자가 합리적으로 구성할 수
있는 동작을 설명하는 **언어 수준** 옵션들입니다. 어댑터 전용 튜닝은 해당
어댑터 자체의 구성 표면에 속합니다.

### `RefinementConfig` — 정제 타입 검증 {#refinementconfig-refinement-type-verification}

`RefinementChecker::check_with_smt` 및 `verify_refinement_with_assumptions`가
정제 서브타이핑 쿼리(`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`)에 사용합니다.

| 필드 | 기본값 | 효과 |
|------------------|---------:|--------|
| `enable_smt` | `true` | SMT 경로를 게이트합니다. `false`이면 구문 전용 포섭(syntactic-only subsumption)으로 폴백합니다. |
| `timeout_ms` | `100` | 쿼리당 예산. |
| `enable_cache` | `true` | SHA-256 지문으로 검증 조건(VC)을 캐싱합니다. |
| `max_cache_size` | `10 000` | 캐시 맵 크기의 상한. 초과 시 가장 오래된 항목이 축출(evict)됩니다. |

타임아웃은 검증기에서 솔버별 파라미터 키를 작성하는 방식이 아니라, 어댑터
트레이트의 타입이 지정된 타임아웃 설정자(setter)를 통해 SMT 계층에 전달됩니다.

### `QEConfig` — 한정 기호 제거 {#qeconfig-quantifier-elimination}

`QuantifierEliminator`가 불변식 합성, 최약 전제조건(weakest-precondition)
계산, 정제 투영에 사용합니다.

| 필드 | 기본값 | 효과 |
|------------------------|--------:|--------|
| `timeout_ms` | `5 000` | 쿼리당 예산. |
| `use_qe_lite` | `true` | 빠른 경로 선형 산술 QE. |
| `use_qe_sat` | `true` | 불리언 비중이 큰 논리식을 위한 SAT 전처리 QE. |
| `use_model_projection` | `true` | 비선형 사례를 위한 모델 기반 투영. |
| `use_skolemization` | `true` | 스콜렘화(Skolemisation) 폴백. |
| `simplify_level` | `2` | 단계적 단순화 체인(`0` 건너뜀, `1` 단순화, `2` 단순화 + 전파, `3+` 컨텍스트 단순화 추가). |

### `InterpolationConfig` — 크레이그 보간 {#interpolationconfig-craig-interpolation}

`InterpolationEngine`이 조합적 검증(compositional verification)과 귀납적
불변식 합성에 사용합니다.

| 필드 | 기본값 | 효과 |
|--------------------------|--------------|--------|
| `algorithm` | `MBI` | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength` | `Balanced` | `Weakest`(Pudlák) / `Strongest`(McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | 결과에 대해 보간식(interpolant) 단순화기를 실행합니다. |
| `timeout_ms` | `5 000` | 쿼리당 예산. |
| `quantifier_elimination` | `true` | `false`이면 투영이 QE를 건너뜁니다 — McMillan의 `A ⇒ I` 쪽은 건전성을 유지하지만 `I ∧ B ⇒ ⊥` 쪽은 정밀도가 저하됩니다. |
| `max_projection_vars` | `100` | 제거 집합이 이 값을 초과하면 MBI 투영을 거부합니다 — 일부 이론에서는 변수 수에 대해 지수적입니다. |

### `StaticVerificationConfig` — 경계 / 안전성 검증 {#staticverificationconfig-bounds-safety-verification}

`StaticVerifier`가 런타임 검사의 컴파일 타임 제거에 사용합니다.

| 필드 | 기본값 | 효과 |
|------------------------|---------:|--------|
| `timeout_ms` | `30 000` | 검증기 전체 벽시계 시간(wall-clock) 제한. |
| `constraint_timeout_ms`| `100` | 제약당 예산. |
| `enable_proofs` | `true` | 증명 생성을 요청합니다. |
| `enable_unsat_cores` | `true` | 최소 unsat 코어를 추출합니다. |
| `minimize_cores` | `true` | 최소 코어를 찾기 위해 반복합니다. |
| `enable_caching` | `true` | 증명 캐시 조회. |
| `max_cache_size` | `10 000` | 증명 캐시 항목 수의 상한. |
| `auto_tactics` | `true` | 어댑터의 자동 택틱 선택을 사용합니다. |
| `memory_limit_mb` | `4096` | 프로세스 전체 메모리 상한. |

### `SubsumptionConfig` — 정제 서브타이핑 {#subsumptionconfig-refinement-subtyping}

`SubsumptionChecker`가 내부적으로 사용합니다.

| 필드 | 기본값 | 효과 |
|------------------|---------:|--------|
| `cache_size` | `10 000` | 포섭 결과 캐시의 LRU 상한. |
| 포섭 질의 타임아웃 | `100` ms | `SubsumptionConfig`의 쿼리당 예산. `[verify].solver_timeout_ms` 또는 `RefinementConfig.timeout_ms`가 변경될 때마다 동적으로 갱신됩니다. |

### `BisimulationConfig` — 여귀납적 쌍모방 {#bisimulationconfig-coinductive-bisimulation}

`BisimulationChecker`가 유한 관측 검사에 사용합니다. 펼침(unfolding) 제한이나
미해결 재귀 클로저는 `Unknown`을 반환합니다. 타입 스키마는 최대 고정점이나
생산성 증명을 확립하지 못합니다. 명시적 타입 모델에 대해서는
[모델 수준 여귀납](../verification/solver-tuning.md#coinduction-over-a-typed-model)을
참고하세요.

| 필드 | 기본값 | 효과 |
|-----------------------------|--------------|--------|
| `max_depth` | `100` | 재귀 소멸자(destructor) 펼침의 엄격한 상한. |
| `timeout_ms` | `30 000` | 쿼리당 예산. |
| `generate_counterexamples` | `true` | `false`이면 포매팅 작업을 아끼기 위해 반례 슬롯을 비워 둡니다. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid` 중 하나. |

### `SepLogicConfig` — 분리 논리 {#seplogicconfig-separation-logic}

`SepLogicEncoder`가 힙 형태 검증에 사용합니다.

| 필드 | 기본값 | 효과 |
|---------------------------|--------:|--------|
| `entailment_timeout_ms` | `5 000` | 수반(entailment)당 예산. |
| `max_unfolding_depth` | `10` | 재귀 술어 펼침의 상한. |
| `enable_frame_inference` | `true` | `infer_frame`을 게이트합니다. `false`이면 타입이 지정된 실패를 반환해 수반 유효성만 필요한 호출자가 잔여(residual) 계산을 건너뛸 수 있습니다. |

### `UnsatCoreConfig` — 최소 unsat 코어 추출 {#unsatcoreconfig-minimal-unsat-core-extraction}

`UnsatCoreExtractor`가 사용합니다.

| 필드 | 기본값 | 효과 |
|--------------------|----------:|--------|
| `minimize` | `true` | 최소 코어를 찾기 위해 반복합니다. |
| `quick_extraction` | `false` | 최소성을 희생하고 속도를 얻습니다. |
| `max_iterations` | `100` | 최소화 반복 횟수 상한. |
| `timeout_ms` | `10 000` | 추출당 예산. |
| `proof_based` | `false` | 가정 추적(assumption-tracking) 대신 어댑터의 증명 API를 사용합니다. |

### `ParallelConfig` — 포트폴리오 및 분할 정복 {#parallelconfig-portfolio-cube-and-conquer}

`ParallelSolver`가 다중 전략 / 다중 스레드 해소에 사용합니다.

| 필드 | 기본값 | 효과 |
|-----------------------------|-------------|--------|
| `num_workers` | `cpus()` | 스레드 수. |
| `strategies` | `default_strategies()` | 워커별 전략 목록. |
| `timeout_ms` | `30 000` | 전역 타임아웃. |
| `enable_sharing` | `true` | 모든 워커 간 교환을 제어하는 마스터 게이트. |
| `enable_lemma_exchange` | `true` | 기능별 게이트. `enable_sharing`도 `true`일 때만 유효합니다. |
| `race_mode` | `true` | 첫 번째 확정적 결과를 낸 워커가 나머지 워커를 종료합니다. |
| `lemma_exchange_interval_ms`| `500` | 워커들이 학습된 절(learned clauses)을 교환하는 주기. |
| `max_lemmas_per_exchange` | `10` | 교환 라운드당 페이로드 크기 상한. |
| `enable_cube_and_conquer` | `false` | 탐색 공간 분할. |
| `cubes_per_worker` | `4` | 분할 목표 수. |

### `OptimizerConfig` — MaxSAT / 파레토 최적화 {#optimizerconfig-maxsat-pareto-optimisation}

`SmtOptimizer`가 연성 제약(soft-constraint) 최적화에 사용합니다.

| 필드 | 기본값 | 효과 |
|------------------|--------------------|--------|
| `incremental` | `true` | `push` / `pop` 스코프 조작을 게이트합니다. `false`이면 `push` / `pop`은 아무 동작도 하지 않습니다(스택 균형이 유지되도록 쌍으로 처리됨). |
| `max_solutions` | `Some(100)` | 파레토 프론트 열거의 상한 — 무제한이 아닌 유계 설정입니다. |
| `timeout_ms` | `30 000` | 쿼리당 예산. |
| `enable_cores` | `true` | 연성 제약 디버깅을 위해 unsat 코어를 추출합니다. |
| `method` | `Lexicographic` | `Lexicographic` / `Pareto` / `Independent` / `Box` 중 하나. |

### `CacheConfig` — 검증 결과 캐시 {#cacheconfig-verification-result-cache}

`VerificationCache`가 빌드 간 SMT 결과 재사용에 사용합니다.

| 필드 | 기본값 | 효과 |
|-------------------------|---------------|--------|
| `max_size` | `2 000` | LRU 항목 상한. |
| `max_size_bytes` | `500 MB` | 메모리 상한. |
| `ttl` | `30 days` | 결과 만료 기간. |
| `statistics_driven` | `true` | `false`이면 모든 결과를 캐싱하고, `true`이면 사소한 쿼리가 캐시를 오염시키지 않도록 쿼리당 작업 통계(decisions / conflicts / elapsed)로 삽입을 게이트합니다. |
| `min_decisions_to_cache`| `1 000` | 통계 기반 게이트의 임계값. |
| `min_conflicts_to_cache`| `100` | 통계 기반 게이트의 임계값. |
| `min_solve_time_ms` | `100` | 통계 기반 게이트의 임계값. |

## 연결 계층 {#wiring-layers}

호출자가 독립적으로 옵트아웃(opt out)할 수 있기 때문에 동일한 개념적 설정을
여러 계층에 연결해야 할 수 있습니다. 검증기는 조정 가능한 설정을 전달할 때
다음 계층 구조를 따릅니다.

```text
호출자 의도 (CLI 플래그 / verum.toml / @verify 속성)
    ↓
세션 수준 옵션 (CompilerOptions)
    ↓
단계 구성 (예: VerificationPhaseConfig)
    ↓
하위 시스템 구성 (예: RefinementConfig)
    ↓
어댑터 트레이트 설정자 (타입이 지정됨; 원시 솔버 파라미터 키 사용 금지)
```

옵션이 문서화되어 있더라도 이 체인의 한 계층이 빠져 있으면 해당 필드는
**비활성(inert)** 상태가 됩니다 — 구성 가능한 것처럼 보이지만 하위 계층이
변경을 무시합니다. 검증기의 CI는 모든 구성 필드를 미발화/발화(no-fire / fire)
분기 쌍으로 고정하여, 불완전한 연결이 조용히 무시되는 옵션이 아니라 명확한
테스트 실패로 이어지도록 합니다.

## 함께 보기 {#see-also}

- **[검증 → SMT 라우팅](/ko/docs/verification/smt-routing)** —
  사용자 대면 라우팅 정책.
- **[검증 → 정제 리플렉션](/ko/docs/verification/refinement-reflection)**
  — 어떤 함수가 리플렉션되며 무엇으로 변환되는지.
- **[검증 → 증명](/ko/docs/verification/proofs)** —
  택틱 DSL.
- **[레퍼런스 → verum.toml](/ko/docs/reference/verum-toml)** —
  매니페스트 필드가 이 구성들에 매핑되는 방식.
