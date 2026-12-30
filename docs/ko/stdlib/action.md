---
sidebar_position: 25
title: "core.action — DC 측 Diakrisis 실행"
description: "AC/OC 쌍대성의 의존성 중심(DC) 절반 — ε-기본 연산, 정식화(articulation), 실행(enactment), 게이지 정규화, 클라이슬리 모나드, 유계 루딕스(ludics) 및 일관성 모니터링."
status: partial
status_detail: "core.action의 전체 9개 하위 모듈(primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy 및 7개의 모나드 스위트: candidates, exception, nondeterm, probability, pure, quantum, writer) 전반에서 인터프리터 적합성 테스트가 통과하며, gauge와 verify는 네이티브 LLVM 검증 근거도 갖추고 있습니다. monads/io 및 monads/reader_state는 함수 포인터 이펙트 경계로 인해 차단되어 있습니다."
slug: "/ko/docs/stdlib/action"
locale: "ko"
canonicalId: "stdlib/action"
canonicalSha256: "bd9f2b03483f3c60"
---

# `core.action` — DC 측 Diakrisis 실행 {#core-action-the-dc-side-diakrisis-enactments}

`core.action`은 Verum의 AC/OC 쌍대성에서 **의존성 중심(DC, Dependency-Centric)**
절반을 담당합니다. [`core.math`](./math.md)가 *객체* — 정식화(articulation), 정리
및 수학적 구조 — 를 정의하는 반면, `core.action`은 *행위* — 어떤 ε-기본 연산이
실행되었는지에 대한 연산적 기록, 실행들이 게이지(gauge)까지 어떻게 합성되고
정규화되는지, 클라이슬리(Kleisli) 모나드 패밀리가 동시성 일관성을 어떻게
분류하는지, 그리고 유계 루딕스(bounded ludics) 상호 작용이 직교성을 어떻게
결정하는지 — 를 정의합니다.

- **Ring 계층:** `core/rings.toml` 기준 Ring 3(`runtime`).
- **마운트 경로:** `core.action` (하위 모듈 `primitives`, `articulation`, `enactments`, `gauge`, `verify`, `effects`, `ludics`, `ludics_lazy` 및 `monads`).
- **`core.action` 대 대안 선택 기준:** 연산적 실행 기록, 게이지 동치성, ε-기본 연산 감사, 클라이슬리 모나드 법칙 모델 및 루딕스 컷 제거(cut-elimination)에는 `core.action`을 사용하십시오. 애플리케이션 의존성 주입에는 [`core.context`](./context.md)를, 일반적인 컨테이너와 오류 처리에는 [`core.base`](./base.md)의 `List`, `Maybe` 및 `Result`를 사용하십시오.

AC/OC 쌍대성의 두 절반은 Diakrisis 정리 108.T(AC/OC 모리타 쌍대성)로
연결됩니다. 모든 `Articulation` α는 정규 구문적 자기 실행(self-enactment)
`epsilon(α)`를 가지며, 모든 `Enactment`는 `alpha_of(e)`로 복구되는 고유한
`Articulation`을 수반합니다. `α ⊣ ε` 단위 항등식은 직접 성립하며, 공단위
항등식은 `core.action.gauge`를 통한 게이지 정규화까지 증인으로 검증됩니다.

개념적 배경은 [검증 → actic-dual](../verification/actic-dual.md)을 참고하십시오.

## `core.action` 하위 모듈 선택하기 {#choosing-an-action-submodule}

| 목표 | 시작 모듈 | 주요 타입 및 진입점 |
|---|---|---|
| ε-기본 연산 기록, 실행(enactment) 합성 및 게이지 일관성 검증 | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| 이펙트(effect) 가환성 및 클라이슬리 모나드 법칙 분류 | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, 구체 `Pure`/`Reader`/`Writer`/`State`/`Io` 모델 |
| 유계 지라르(Girard) 스타일 루딕스 직교성 및 컷 제거 검사 | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| 일상적인 앱 DI 또는 오류 처리 (Diakrisis 기록 제외) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## 모듈 개요 {#module-overview}

| 하위 모듈 | 역할 |
| --- | --- |
| `core.action.primitives` | 여덟 가지 ε-기본 연산(`Primitive`), 정규 텍스트 태그 및 여섯 가지 분류 술어 |
| `core.action.articulation` | `Articulation` 레코드, 원시 Actic 생성자, 구조적 동등성 및 포맷팅 |
| `core.action.enactments` | `Enactment` 합성(`compose`, `enact_then`, `enact_par`), 활성화 양상, 자기생성(autopoiesis) 및 `α ⊣ ε` 수반 연산자 |
| `core.action.gauge` | 게이지 정규화(`canonicalise`), 동치성 검사(`gauge_equivalent`) 및 멱등성 술어 |
| `core.action.verify` | 감사 판정(`AuditVerdict`), 일괄 `gauge_consistency` 및 스트리밍 `CoherenceMonitor` |
| `core.action.effects` | 클라이슬리 모나드 프로토콜(`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` 및 가환성 정리 |
| `core.action.ludics` | 지라르(Girard) 스타일 루딕스 프로토콜(`Locus`, `Design`, `Dessein`), 유계 컷 제거 게이트 및 직교성 정리 |
| `core.action.ludics_lazy` | 공귀납적 `LazyDesign`, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` 및 3값 `OrthogonalityVerdict` |
| `core.action.monads` | 1차 논리 법칙 모델을 갖춘 구체 강한 모나드(`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) |

## 빠른 시작 {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. α ⊣ ε 수반 왕복 증인 확인
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. 기본 연산 실행을 합성하고 연속 관측을 정규화
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. 실행 스트림 전반에서 게이지 일관성 추적
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. 기본 연산과 정식화 {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

DC 측은 여덟 가지 ε-기본 연산 — 일곱 가지 정규 Diakrisis Actic 기본 연산과
온톨로지 분류 작업(포섭, 인스턴스 검사 및 분류 체계 순회)을 위한
`EpsilonClassify` — 을 인식합니다. 모든 배리언트는 `Epsilon` 접두사를 가지며
철저한(exhaustive) `match`에서 처리되어야 합니다:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive`는 `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`(`primitive_as_text`의
정규 ε-태그를 렌더링) 및 `Debug`(배리언트 이름을 렌더링)를 구현합니다.

| 배리언트 | `primitive_as_text` | `true`를 반환하는 분류 술어 | 역할 |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | 수학적 주장 정식화 |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | 계산 수행 |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | 관측 기록 |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | 증명 구성 |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | 알고리즘적 결정 수행 |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | 표현 간 매핑 |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | 명시적 증인 구축 |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | 온톨로지 또는 분류 체계 내 분류 |

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | 정규 유니코드 ε-태그 (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `EpsilonObserve`에 대해서만 `true` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `EpsilonConstruct`, `EpsilonMath` 및 `EpsilonCompute`에 대해 `true` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `EpsilonProve`에 대해서만 `true` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `EpsilonDecide`에 대해서만 `true` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `EpsilonTranslate`에 대해서만 `true` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `EpsilonClassify`에 대해서만 `true` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | 정규 ε-태그 비교를 통한 동등성 |

CLI 감사 게이트 `verum audit --epsilon`은 기본 연산별로 그룹화된 모든
`@enact(epsilon = ...)` 마커를 열거하며, 이는 `--framework-axioms`에
대응하는 DC 측 게이트입니다.

### `core.action.articulation` {#core-action-articulation}

`Articulation`은 프레임워크 공리 또는 Actic 기본 연산의 런타임 구문적
투영으로, 프레임워크 이름, 인용 및 계보를 짝지어 줍니다. `Clone`, `PartialEq`,
`Eq`, `Hash`, `Display`(`"<framework>:<lineage>"` 렌더링) 및 `Debug`를
구현합니다.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | 정식화를 직접 생성 |
| `raw_actic_articulation` | `fn() -> Articulation` | 순수 실행에 사용되는 중립 Actic 정식화 (`framework: "actic.raw"`, `lineage: "actic.raw"`) |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | `lineage`가 `primitive_as_text(p)`인 원시 Actic 정식화 |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | `framework`, `citation` 및 `lineage` 전반의 필드별 구조적 동등성 |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | `"<framework>:<lineage>"` 렌더링 |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `a.framework == "actic.raw"`일 때만 `true` |

## 2. 실행과 α ⊣ ε 수반 {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments`는 `Enactment`, 그 합성과 활성화 연산자,
자기생성적(autopoietic) 폐포 및 `α ⊣ ε` 수반 증인을 정의합니다. `Enactment`는
`Clone`, `PartialEq`, `Eq`, `Display` 및 `Debug`를 구현합니다.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### `Enactment`의 메서드 {#methods-on-enactment}

| 메서드 | 시그니처 | 동작 |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | `steps`에 기록된 기본 연산 수 |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | 0부터 시작하는 기본 연산 접근자; 범위를 벗어나면 `Maybe.None` 반환 |
| `activation_rank` | `fn(&self) -> Int` | 현재 활성화 순위 |

### 생성자, 합성, 활성화 및 수반 {#constructors-composition-activation-and-adjunction}

| 항목 | 시그니처 | 의미론 |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | `primitive_articulation(e)`를 수반하는 순위 `0`의 단일 단계 실행 |
| `identity_enact` | `fn() -> Enactment` | 빈 실행 (`name: "id_ε"`, 순위 `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | 순차 합성 (`"a ∘ b"`): `steps`를 이어 붙이고 `activation_rank`의 최댓값을 취하며 아래 흡수 규칙에 따라 `articulation`을 결정 |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | `compose`의 Diakrisis 철자 별칭 |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | 병렬 합성 (`"a ∥ b"`): `name`에는 병렬 의미 의도를 보존하면서 현재는 단계, 순위 및 정식화를 `compose`에 위임 |
| `activation` | `fn(e: Enactment) -> Enactment` | `activation_rank`를 `1` 증가 |
| `activate` | `fn(e: Enactment) -> Enactment` | `activation`의 별칭 |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | `activation_rank`에 `k`를 더함; `k <= 0`이면 변경 없이 `e.clone()` 반환 |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | `activation_iterate`의 별칭 |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | 자기생성적 폐포에 필요한 최소 `activation_rank` |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `e.activation_rank >= AUTOPOIETIC_THRESHOLD`일 때만 `true` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | `is_autopoietic(e)`가 성립하면 `e`의 게이지 정규형을 반환하고, 그렇지 않으면 `e`를 그대로 반환 |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | 빈 `steps`, 순위 `0`, `articulation: alpha`를 갖는 구문적 자기 실행 `ε(α)` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | `e.articulation`을 반환하는 왼쪽 수반 |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | 단위/공단위 증인: `articulation_eq(alpha, alpha_of(e))`일 때만 `true` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | `articulation_eq(alpha, alpha_of(epsilon(alpha)))`를 검사 |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | `e`가 `activation_rank`와 `articulation`에서 `epsilon(alpha_of(e))`와 일치하는지 검사 |

**`compose` 및 `enact_par`에서의 정식화 흡수 규칙:** 두 피연산자 중 하나가
원시 Actic 정식화(`is_raw_actic`)를 가지면 정식화된 피연산자가 우선합니다.
두 피연산자가 동일한 비원시 정식화를 가지면 그 정식화가 보존됩니다. 두
피연산자가 서로 다른 비원시 정식화를 가지면 합성된 실행은 교차 정식화 불일치를
표시하기 위해 `raw_actic_articulation()`으로 재설정됩니다.

## 3. 클라이슬리 모나드 카탈로그 (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="클라이슬리 모나드 대 계산 속성"}
Verum에는 대수적 효과(algebraic effects)가 **없습니다**. 컴파일러는
**계산 속성(computational properties)**(`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`)을 통해 컴파일 타임 부수 효과를 추적합니다. `core.action.effects`는
`@verify(coherent)` 추론을 위해 텐서 가환성과 ε-좌표에 따라 모나드 패밀리를
분류하는 Diakrisis 정리 17.T1 및 따름정리 17.C2의 범주론적 클라이슬리
모나드 카탈로그입니다.
:::

### 모나드 프로토콜 {#monad-protocols}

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

### 런타임 분류기 타입 및 함수 {#runtime-classifier-types-and-functions}

`EffectKind`는 여덟 가지 표준 모나드 패밀리를 열거하며 `Clone`, `Copy`,
`PartialEq`, `Eq`, `Display` 및 `Debug`를 구현합니다. `EffectEpsilon`은
구조적 Diakrisis ε-좌표 버킷(`EpsZero`, `EpsOmega` 또는 `EpsOmegaPlusOne`)을
분류합니다.

| `EffectKind` 배리언트 | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | 다섯 가지 가환 패밀리에 대해 `true`; `StateEffect`, `ExceptionEffect` 및 `IoEffect`에 대해 `false` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | 구조적 ε-좌표 버킷 |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | 유니코드 문자열 표현 (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | 감사 및 JSON-RPC 출력용 정규 제목 케이스(title-cased) 이름 |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `k1`과 `k2`가 모두 가환일 때만 `true` |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | 모든 원소가 `is_commutative_effect`를 만족할 때만 `true` (빈 리스트는 `true` 반환) |

### 증명된 분류 정리 {#proved-classification-theorems}

패밀리별 모든 분류 주장과 쌍별 동시성 일관성 따름정리는 `@framework(diakrisis, ...)`
태그와 함께 `is_commutative_effect` 및 `effect_epsilon`에 대해 구조적으로
증명됩니다(`proof by auto`):

- `effect_pure_is_commutative` (`PureEffect`: 가환, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: 가환, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: 가환, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: 가환, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: 가환, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: 비가환, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: 비가환, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: 비가환, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (임의의 가환 쌍에 대한 대칭적 `parallel_pair_coherent`)

## 4. 구체 강한 모나드 (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads`는 카탈로그의 모든 모나드 패밀리와 `Quantum<A>`에 대해
구체 데이터 타입, 독립형 클라이슬리 조합기, 그리고 증명된 모나드 법칙
정리(`proof by auto`)를 갖춘 결정 가능한 1차 논리 법칙 모델을 제공합니다.

### 구체 모나드 레퍼런스 {#concrete-monad-reference}

| 하위 모듈 | 타입 및 표현 | 가환성 / ν | 독립형 조합기 | 1차 논리 법칙 모델 및 증명된 정리 |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | 예 / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | 예 / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | `W`가 가환일 때 / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | 아니오 / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | 예 / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | 정수 베이시스 포인트 대수 (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | 측정 전만 / `ω` 또는 `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | 아니오 / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | 예(다중집합) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | 기수(cardinality) 모델 (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | 아니오 / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### 예제: `State<S, A>`로 상태 전달하기 {#example-threading-state-with-state}

`state_run`은 계산된 값 뒤에 최종 상태를 반환합니다. 이 예제에서 `state_modify`는
입력을 증가시키고 `state_bind`는 갱신된 상태를 `state_get`으로 전달합니다.
`value_and_state(18)`을 호출하면 `(20, 20)`을 반환합니다.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### 차용, 복제 및 순서 의미론 {#borrowing-cloning-and-ordering-semantics}

- `state_get`은 `Clone` 구현을 통해 들어오는 값을 복제합니다. 복제본은 해당 값에 이미 저장된 공유 참조를 포함할 수 있습니다. 상태의 인라인 필드에 대한 참조를 반환하면 호출 수명을 벗어나므로 거부됩니다. 동일한 지역 계산을 `state_run`에 두 번 전달하면 두 번째 호출에서 쓰기 가능성 오류가 보고될 수 있으므로, 복사 가능한 계산의 경우 첫 번째 호출 전에 두 번째 사본을 바인딩하십시오.
- `nondeterm_map(m, f)`는 후보마다 `f`를 한 번씩 호출하고 순서를 보존합니다. `nondeterm_bind(m, f)`는 각 호출이 반환한 대안들을 동일한 순서로 이어 붙이며, 빈 대안은 값을 기여하지 않습니다. 두 함수 모두 이름 있는 함수나 클로저로부터 호출 가능 타입을 추론합니다. 입력이나 캡처에서 반환된 참조는 이를 저장하는 결과보다 오래 살아야 합니다.
- `nondeterm_strength`와 `prob_strength`는 공유 입력(`&A`)을 차용하고 각 대안에 대해 `Clone` 구현을 호출하며, 후보 순서와 확률 가중치를 유지합니다. 복제본이 원본을 차용하는 경우 결과를 사용하는 동안 원본을 살아 있게 유지하십시오.
- `prob_bind`는 중복 값을 병합하지 않고 각 외부 가중치에 해당 내부 결과의 가중치를 곱합니다. `prob_bernoulli(p)`는 `p`를 `[0.0, 1.0]`으로 클램핑합니다.
- `writer_bind(m, f, combine)`은 이전 출력을 `combine`의 첫 번째 인자로, 콜백 출력을 두 번째 인자로 전달합니다.

## 5. 루딕스와 유계 지연 컷 제거 {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action`은 `coherent` 검증 전략([점진적 검증](../verification/gradual-verification.md))이
소비하는 2부 구성의 **루딕스(ludics)** 계층(지라르의 상호 작용 기반 증명
의미론)을 제공합니다.

### 프로토콜 표면 (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| 항목 | 시그니처 / 종류 | 의미론 |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | 설계에 대해 양의 예산과 로커스(locus) 극성을 검사 |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | 두 설계의 컷 제거 게이트의 논리곱 |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | 두 설계 모두에 `cut_elim_admits_normal_form_at`을 적용 |
| `cut_elim_normal_form_exists` | 증명된 `theorem` | `steps_used <= depth_budget`인 양의 예산은 축약을 허용 |
| `cut_elim_commutes_with_composition` | 증명된 `theorem` | 양의 예산은 허용 가능성을 유지하면서 가법적으로 합성됨 |
| `orthogonal_iff_cut_succeeds` | 증명된 `theorem` | 양의 좌우 예산은 `ludics_pair_orthogonal`을 함의 |
| `ludics_perf_equivalence` | 증명된 `theorem` | 극성 쌍대성은 대합(involutive)임 |
| `ludics_lazy_evaluation_required` | 증명된 `theorem` | 지연 공고정점(cofix) 모드는 즉시 평가를 배제함 |

### 유계 지연 컷 제거 (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

루딕스 설계는 무한히 분기할 수 있으므로, `core.action.ludics_lazy`는
`core.base.coinductive`의 관측 트레이스와 생산성 증인을 통해 전략을
지연 방식으로 표현합니다.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict`는 `Clone`, `PartialEq`, `Eq`, `Display`(`"normalised after <N> steps"`,
`"depth-exceeded"`, `"not-bisimilar"`) 및 `Debug`를 구현합니다. `OrthogonalityVerdict`는
`Clone`, `Copy`, `PartialEq`, `Eq`, `Display`(`"orthogonal"`, `"non-orthogonal"`,
`"depth-bound-reached"`) 및 `Debug`를 구현합니다.

| 항목 | 시그니처 | 의미론 |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | 지연 루딕스 설계 생성 |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | `core.base.coinductive.check_productivity`를 통해 `corec_calls`의 가드(guardedness) 검사 |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | 기본 유계 축약 깊이 |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | 생산성 게이트 기반 컷 제거: 어느 한 설계라도 비생산적이면 즉시 `DepthExceeded`를 반환하고, 그렇지 않으면 `bisimilar_up_to(trace1, trace2, depth_bound)`를 실행 |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | `Normalised`를 `Orthogonal`로, `NotBisimilar`를 `NonOrthogonal`로, `DepthExceeded`를 `DepthBoundReached`로 매핑 |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `Orthogonal`과 `NonOrthogonal`에 대해 `true`, `DepthBoundReached`에 대해 `false` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `DepthBoundReached`에 대해서만 `true` |

`core.action.ludics_lazy`의 증명된 정리(`proof by auto`):
`bounded_cut_elim_sound`, `depth_bound_reached_distinct_from_non_orthogonal` 및
`productivity_gate_necessary`.

## 6. 게이지 정규화 (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

정규화는 연속된 `EpsilonObserve` 단계의 각 구간을 단일 관측으로 축소하고
다른 모든 기본 연산의 순서를 보존합니다. 빈 실행은 원래 정식화에 대한
순위 0 항등원(`name: "id_ε"`)이 되며, 비어 있지 않은 실행은 `name: "ε_canonical"`과
함께 활성화 순위와 정식화를 유지합니다.

`gauge_equivalent`는 두 정규형의 활성화 순위와 순서가 지정된 기본 연산
시퀀스를 비교합니다. `activation_rank()`로 순위를, `step_count()`로 길이를,
`step(index)`로 개별 기본 연산을 읽습니다(0부터 시작하며 범위를 벗어나면
`Maybe.None` 반환).

| 함수 | 시그니처 | 의미론 |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | `e`를 게이지 정규형으로 축약 |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `canonicalise(a)`와 `canonicalise(b)`가 순위와 기본 연산 시퀀스를 공유할 때만 `true` |
| `canonical_size` | `fn(e: Enactment) -> Int` | `canonicalise(e)`의 단계 수 |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `e`가 순위와 단계 시퀀스에서 이미 정규형과 같을 때만 `true` |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | `canonicalise(canonicalise(e))`가 `canonicalise(e)`와 일치하는지에 대한 런타임 검사 |

감사 게이트 `verum audit --round-trip`은 모든 정리의 `α ⊣ ε` 왕복을
순회하며 게이지 정규 동치류 소속 여부를 보고합니다.

## 7. 감사 판정 및 일관성 모니터링 (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify`는 단일 실행 ε-검사, 일괄 게이지 일관성 보고서 및
스트리밍 `CoherenceMonitor`를 제공합니다.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| 함수 | 시그니처 | 의미론 |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | `"consistent"`, `"too-weak"`, `"too-strong"` 또는 `"gauge-mismatch"` 렌더링 |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | `observed`를 정규화하고 `declared`에 대해 검증 (아래 규칙 참조) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | `observed`의 모든 항목을 `gauge_equivalent`를 통해 정규화된 첫 번째 항목과 비교 |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | `is_autopoietic(e)`에 위임 |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | `representative: Maybe.None` 및 0 카운트를 가진 빈 모니터 생성 |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | 첫 번째 관측은 `representative`를 시드하고 `true`를 반환; 이후 관측은 `consistent`(`true`) 또는 `divergent`(`false`)를 증가 |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | 모니터의 스냅샷을 `ConsistencyReport`로 반환 |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `m.divergent == 0`일 때만 `true` (비어 있을 때는 공허하게 `true`) |

**`verify_epsilon`이 강제하는 규칙:**

- `Primitive.EpsilonObserve`: 정규화된 실행의 어떤 단계라도 비관측적이면 `AuditVerdict.TooWeak`를 반환하고, 그렇지 않으면 `Consistent`를 반환합니다.
- `Primitive.EpsilonProve`: `is_proof_producing`을 만족하는 단계가 없으면 `AuditVerdict.TooStrong`을 반환하고, 그렇지 않으면 `Consistent`를 반환합니다.
- `Primitive.EpsilonConstruct`: 정규화된 실행이 비어 있지 않으면서 `is_constructive`를 만족하는 단계를 포함하지 않으면 `AuditVerdict.TooStrong`을 반환하고, 그렇지 않으면 `Consistent`를 반환합니다.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate` 및 `EpsilonClassify`: `AuditVerdict.Consistent`를 반환합니다.

`ConsistencyReport`와 `CoherenceMonitor` 모두 여러 기본 연산을 통합해
집계하지 않습니다. 각각은 단일 `epsilon`에 한정되며, 일관된 실행과 분기된
실행의 수를 `Int` 필드로 계산하고 정규화된 첫 번째 실행만을 `representative`로
유지합니다.

:::tip{title="verdict_as_text 동명이인 충돌 피하기"}
`core.theory_interop.coord`도 `TranslationVerdict`용으로 `verdict_as_text`라는
공개 함수를 정의합니다. 같은 파일에서 두 모듈을 모두 임포트할 때는 호출을
정규화(`core.action.verify.verdict_as_text`)하거나 필요한 배리언트만 임포트하십시오.
:::

## 현재 제한 사항 {#current-limitations}

- **구조적 병렬 합성:** `enact_par`는 현재 단계와 활성화 순위를 `compose`와 동일하게 병합하며, 고유한 인터리빙 또는 프로세스 대수 게이지 정규화는 아직 구현되어 있지 않습니다.
- **구체 모나드 캐리어:** `Quantum<A>`는 현재 복소 힐베르트 공간 진폭 벡터, 게이트 또는 물리적 측정 프리미티브 대신 불투명한 `state_tag: Text`와 값 캐리어 `A`를 감쌉니다. `Probability<A>`는 유한 이산 지지집합(discrete support)만 모델링합니다(연속 분포는 없으며 참조 측도 밀도는 `core.math.giry`를 참고하십시오).
- **1차 논리 모나드 법칙 모델:** `core.action.monads.*`의 증명된 모나드 법칙 정리는 고차 외연적 함수 동등성 대신 결정 가능한 1차 논리 캐리어 모델(`PureInt`, `ReaderAffine`, `WriterInt`, `StateRes`, 베이시스 포인트 질량, `QuantumState`, `ExcModel`, 후보 개수, `IoTraceModel`) 위에서 방출됩니다.
- **유계 루딕스:** `core.action.ludics_lazy`의 컷 제거와 직교성은 `depth_bound`로 제한된 유한 깊이 관측 트레이스에서 동작합니다. 어느 한 설계라도 생산성 게이트(`!lazy_design_is_productive(...)`)를 통과하지 못하면 `DepthExceeded` / `DepthBoundReached`가 반환되며, `depth_bound`까지 일치하는 생산적 트레이스는 `Normalised { steps_taken: depth_bound }` (`Orthogonal`)를 반환합니다.

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` 및 `writer`는 인터프리터에서 통과; `io` 및 `reader_state`는 미검증 상태로 남음) |

## 참고 항목 {#see-also}

- [검증 → actic-dual](../verification/actic-dual.md) — AC/OC 쌍대성 정리.
- [검증 → 점진적 검증](../verification/gradual-verification.md) — `coherent_static`, `coherent_runtime` 및 `coherent` 검증 전략.
- [검증 → 일관성](../verification/coherence.md) — 연산적 일관성 보장.
- [도구 → CLI](../tooling/cli.md#audit-subcommands) — `--epsilon`, `--round-trip` 및 `--coherent` 감사 게이트.
- [표준 라이브러리 → math](./math.md) — 실행이 대상으로 하는 객체를 제공하는 OC 측 짝 모듈.
- [표준 라이브러리 → theory interop](./theory-interop.md) — `oc_dc_bridge` 왕복 브리지 및 MSFS 좌표.
