---
sidebar_position: 25
title: "core.action — DC 측 Diakrisis 실행"
description: "AC/OC 쌍대성의 의존성 중심(DC) 절반입니다. 정식화(articulation), 실행(enactment), ε-기본 연산, 모나드, 루딕스(ludics), 게이지 정규화를 다룹니다."
status: regression-only
slug: "/ko/docs/stdlib/action"
locale: "ko"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — DC 측 Diakrisis 실행 {#core-action-the-dc-side-diakrisis-enactments}

`core.action` 모듈은 Verum의 AC/OC 쌍대성에서 **의존성 중심(DC, Dependency-Centric)** 절반을 담당합니다. `core.math`가 *객체* — 정식화(articulation), 정리, 수학적 구조 — 를 제공하는 반면, `core.action`은 *행위* — 각 정식화에 대해 *어느 ε-기본 연산이 활성화되었는지*에 대한 연산적 기록 — 를 제공합니다.

두 절반은 Diakrisis 정리 108.T(AC/OC 모리타 쌍대성)로 연결됩니다. 모든 정식화 `α`는 정규 실행 `ε(α)`를 가지며, 모든 실행은 고유한 정식화를 수반합니다. α ⊣ ε 수반(adjunction)은 Verum에서 `epsilon` / `alpha_of` 연산자 쌍을 통해 구현되며, 단위 항등식은 커널에 의해 강제되고 공단위 항등식은 게이지 정규화까지 증인(witness)으로 검증됩니다.

개념적 배경은 [검증 → actic-dual](../verification/actic-dual.md)을 참고하십시오. 이 페이지에서는 실제 표준 라이브러리 표면을 문서화합니다.

## 1. 여덟 가지 ε-기본 연산 {#1-the-eight-ε-primitives}

DC 측은 여덟 가지 ε-기본 연산을 인식합니다 — 일곱 가지 정규 Diakrisis Actic 기본 연산과 온톨로지 분류를 위한 `EpsilonClassify`로 구성됩니다.

```verum
public type Primitive is
    EpsilonMath        // 수학적 명제 정식화
  | EpsilonCompute     // 계산 수행
  | EpsilonObserve     // 관측 기록
  | EpsilonProve       // 증명 구성
  | EpsilonDecide      // (알고리즘적) 결정 수행
  | EpsilonTranslate   // 표현 간 사상
  | EpsilonConstruct   // 증인 구축
  | EpsilonClassify;   // 대상을 분류 체계에 배치
```

모든 배리언트는 `Epsilon` 접두사를 가지며 총 여덟 개가 존재합니다. 따라서 `EpsilonClassify` 역시 기존 일곱 가지 기본 연산과 함께 철저한(exhaustive) `match`에서 반드시 처리되어야 합니다.

시스템의 모든 행위는 *정확히 하나의* 기본 연산으로 리프트됩니다. 감사 게이트 `verum audit --epsilon`은 기본 연산별로 묶인 모든 `@enact(epsilon = ...)` 마커를 열거하며, 이는 `--framework-axioms`에 대응하는 DC 측 도구입니다.

## 2. 네 가지 핵심 타입 {#2-the-four-core-types}

위의 `Primitive`와 함께 `core.action`은 세 가지 핵심 데이터 타입 — `Enactment`(`core.action.enactments`), `Articulation`(`core.action.articulation`), `EffectKind`(`core.action.effects`) — 을 정의합니다.

```verum
// 실행(enactment)은 활성화 순위(activation rank)와
// 자신이 실행하는 정식화를 가진 이름 붙은 기본 연산 시퀀스입니다.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // 예: "lurie_htt"
    citation:  Text,                // 예: "HTT 6.2.2.7"
    lineage:   Text,
};

// 각각이 나타내는 모나드 패밀리의 이름을 딴 여덟 가지 이펙트.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment`는 `Articulation`(무엇을 주장하는가)을 정렬된 `steps: List<Primitive>`(어떻게 실행되는가) 및 `activation_rank: Int`와 짝짓습니다. 공단위 항등식에 대한 게이지 정규화는 `core.action.gauge.canonicalise`가 별도로 제공합니다.

## 3. 모나드 프로토콜 — 범주론적 기반 구조 {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects`는 클라이슬리(Kleisli) 이펙트 카탈로그에서 사용하는 세 가지 모나드 프로토콜을 제공합니다.

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

구체적인 모나드 데이터 타입과 독립형 연산자는 `core/action/monads/`에 위치합니다.

| 파일 | 타입 | 역할 |
|------|------|------|
| `monads/pure.vr` | `Pure<A>` | 항등 모나드 `Identity(A)` (가환) |
| `monads/reader.vr` | `Reader<R, A>` | 실행 전반에 읽기 전용 환경 `R`을 전달 (가환) |
| `monads/writer.vr` | `Writer<W, A>` | 실행 체인을 따라 모노이드 출력 `W`를 누적 (`W`가 가환일 때 가환) |
| `monads/state.vr` | `State<S, A>` | 한 계산에서 다음 계산으로 타입 `S`의 상태를 전달하고 타입 `A`의 값을 생성 (비가환) |
| `monads/probability.vr` | `Probability<A>` | 가중치가 부여된 유한 이산 분포 (독립 텐서 하에서 가환) |
| `monads/quantum.vr` | `Quantum<A>` | 진폭 가중치 양자 이펙트 모나드 |
| `monads/nondeterm.vr` | `Nondeterm<A>` | 유한 대안들을 순서대로 열거 (가환) |
| `monads/exception.vr` | `Exception<E, A>` | 단락(short-circuiting) 실패 모나드 `Throw(E) \| Done(A)` (비가환) |
| `monads/io.vr` | `Io<A>` | 지연된 런타임 I/O 이펙트 (비가환) |

`state_run`은 계산된 값을 반환한 뒤 최종 상태를 반환합니다. 아래 예제에서 `state_modify`는 입력값을 증가시키고 `state_bind`는 갱신된 상태를 `state_get`으로 전달합니다. `value_and_state(18)`을 호출하면 `(20, 20)`을 반환합니다.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get`은 `Clone` 구현을 통해 전달된 값을 복제합니다. 복제본은 해당 값 안에 이미 저장된 공유 참조를 포함할 수 있습니다. 상태의 인라인 필드에 대한 참조를 반환하면 호출 수명을 초과하므로 거부됩니다. 동일한 지역 계산을 `state_run`에 두 번 전달하면 두 번째 호출에서 쓰기 가능성 오류가 보고될 수 있습니다. 복사 가능한 계산의 경우 첫 번째 호출 전에 두 번째 사본을 바인딩하십시오.

`nondeterm_map(m, f)`는 각 후보마다 `f`를 한 번씩 호출하고 순서를 유지합니다. `nondeterm_bind(m, f)`는 각 호출이 반환한 대안들을 동일한 순서로 이어 붙입니다. 빈 대안은 값을 추가하지 않습니다. 두 함수 모두 이름 있는 함수나 클로저로부터 호출 가능 타입을 추론합니다. 입력이나 캡처에서 반환된 참조는 이를 저장하는 결과보다 오래 살아야 합니다.

`nondeterm_strength`와 `prob_strength`는 공유 입력을 차용하고 각 대안마다 해당 입력의 `Clone` 구현을 호출합니다. 대안들은 순서를 유지하며 각 확률은 자신의 가중치를 보존합니다. 복제본이 원본에 대한 참조를 포함하는 경우 결과를 사용하는 동안 원본을 살아 있게 유지하십시오. `prob_bind`는 각 외부 가중치에 해당 내부 결과의 가중치를 곱합니다. `writer_bind`는 이전 출력과 콜백 출력을 그 순서대로 결합합니다.

## 4. 루딕스 — 상호작용 기반 증명 구조 {#4-ludics-interactive-proof-structure}

`core.action`은 *게임*을 일급 객체로 드러내는 **루딕스(ludics)** 계층(지라르의 상호작용 기반 증명 이론)을 제공합니다.

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// 두 locus와 생산성 검사가 순회하는 공재귀(corecursion) 지점들.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

`core.action.ludics_lazy`에 정의된 두 가지 유계 깊이 판정(verdict)은 다음과 같습니다.

| 판정 | 배리언트 및 의미 |
|---|---|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — `bounded_cut_elim`의 결과 (기본 깊이 `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — `orthogonal`의 결과. |

루딕스 계층은 α/ε 양방향 게임을 인식하기 위해 `coherent` 검증 전략([gradual-verification](../verification/gradual-verification.md))에서 사용됩니다.

## 5. 게이지 정규화 — 공단위 증인 {#5-gauge-canonicalisation-the-counit-witness}

정규화는 연속된 `EpsilonObserve` 단계의 각 구간을 하나의 관측으로 치환하고 다른 기본 연산들의 순서는 보존합니다. 빈 실행은 원래 정식화에 대한 순위 0 항등원이 됩니다. 비어 있지 않은 실행은 자신의 순위와 정식화를 유지합니다.

`gauge_equivalent`는 두 정규 형식의 활성화 순위와 순서가 있는 기본 연산 시퀀스를 비교합니다. `activation_rank()`로 순위를, `step_count()`로 길이를, `step(index)`로 개별 기본 연산을 읽습니다. 인덱스는 0부터 시작합니다. 시퀀스 범위를 벗어난 인덱스는 `Maybe.None`을 반환합니다.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

감사 게이트 `verum audit --round-trip`은 모든 정리의 α ⊣ ε 왕복을 순회하며 게이지 정규 동치류 소속을 보고합니다.

## 6. AuditVerdict, ConsistencyReport 및 CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify`는 DC 측 *감사* 계층을 노출합니다.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// 두 타입 모두 단일 epsilon으로 범위가 지정되며, 수집이 아니라 개수를 셉니다.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // 첫 번째 일관된 실행
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

두 타입 모두 기본 연산들 전체를 집계하지 않습니다. 보고서는 자신의 `epsilon` 필드에 이름이 지정된 단일 ε에 관한 것이며, 개수는 기본 연산별이나 프레임워크별 집계 리스트가 아닌 `Int` 값입니다. `gauge_violations` 리스트는 존재하지 않으며, 불일치가 발생하면 `divergent_count`가 증가하고 유지되는 실행은 나머지 실행들의 판단 기준이 된 첫 번째 일관 실행인 `representative`입니다.

## 7. 상호 참조 {#7-cross-references}

- [검증 → actic-dual](../verification/actic-dual.md) — 쌍대성 정리.
- [검증 → gradual-verification](../verification/gradual-verification.md) — `core.action`을 소비하는 `coherent_static` / `coherent_runtime` / `coherent` 전략.
- [도구 → CLI](../tooling/cli.md#audit-subcommands) — `--epsilon` 및 `--coherent` 감사 게이트.
- [검증 → coherence](../verification/coherence.md) — 연산적 일관성 계층.
- [표준 라이브러리 → math](./math.md) — AC 측 대응 모듈(실행이 대상으로 삼는 *객체*).
