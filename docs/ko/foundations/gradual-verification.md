---
sidebar_position: 3
title: 점진적 검증
description: "런타임 단언문부터 교차 검증된 증명 인증서 및 일관성 검사까지 이어지는 13가지 전략 사다리를 설명합니다."
locale: "ko"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/ko/docs/foundations/gradual-verification"
---

# 점진적 검증 {#gradual-verification}

Verum에서 검증은 단일 모드가 아니라 **스펙트럼**입니다. 하나의 프로그램 안에서도 대개 13가지 전략이 함께 쓰입니다. 프로토타입에는 `runtime`을, 비즈니스 로직에는 `formal`을, 틀리면 로켓이 추락하는 단 한 페이지의 코드에는 `certified`를 적용합니다.

이 문서는 이 사다리의 구조, 의미론, 비용, 그리고 언제 다음 단계로 올라가야 하는지를 설명합니다.

## 빠른 시작 {#quick-start}

정제 타입, 검사되는 함수 사후 조건, SMT로 해소되는 정리를 하나의 실행 가능한 모듈에서 함께 사용해 보십시오:

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## 원칙: 백엔드가 아닌 의도 {#principle-intent-not-backend}

`@verify(...)`는 솔버 이름이 아니라 **전략(strategy)**을 받습니다. 컴파일러는 목표(goal)의 형태에 따라 역량 라우터를 통해 단일 어댑터, 포트폴리오, 합성(synthesis), 또는 순수 전술 탐색으로 작업을 전달합니다. 향후 버전에서 더 나은 백엔드가 추가되더라도 어노테이션을 바꿀 필요가 없습니다.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

`@verify(formal)` 어노테이션은 "동작하는 수단은 무엇이든 사용하라"는 뜻입니다. 라우터는 선형 정수 산술, 한정자 없는 배열, 비트벡터 등 의무의 이론을 살펴보고 그에 맞는 어댑터를 선택합니다.

디스패치 규칙은 [verification/smt-routing](/ko/docs/verification/smt-routing)을 참고하시기 바랍니다.

## 13가지 전략 {#the-thirteen-strategies}

문법 자체의 열거형(`grammar/verum.ebnf`)은 다음과 같습니다:

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**의도**: "런타임에 검사하라."

- `assert`, `requires`, `ensures` 및 정제 술어가 **런타임 패닉**으로 변환됩니다.
- SMT도, 정적 증명도 없습니다.
- 비용: 호출당 나노초에서 마이크로초 수준이며, `debug_assert`를 사용하고 릴리스 빌드인 경우 검사가 생략됩니다.
- 용도: 프로토타입, 탐색적 코드, 불변식이 아직 완전히 파악되지 않은 핫 코드.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures checked at runtime
}
```

### `static` {#static}

**의도**: "타입 시스템이 검사할 수 있는 것을 검사하라."

- 데이터플로: 사용되지 않는 가변 상태, 초기화되지 않은 읽기, 누락된 매치 분기.
- CBGR(권한 기반 세대 참조): 참조 계층([language/cbgr](/ko/docs/language/cbgr) 참고).
- 술어가 SMT 네이티브이고 결정 가능한 경우의 정제 타입 검사.
- 비자명한 의무에는 솔버를 실행하지 않으며, 해당 부분은 런타임 검사로 처리됩니다.
- 비용: 컴파일 시간만 소요되며, `@verify(static)`, `[verify].default_strategy = "static"` 또는 빌드 프로파일의 `verification = "static"`을 통해 선택할 수 있습니다.
- 용도: 컴파일러의 정적 검사만으로 충분한 모든 곳.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // no division-by-zero check needed
}
```

### `formal` {#formal}

**의도**: "SMT 엔진으로 모든 의무를 증명하라."

- SMT로 해결(discharge) 가능한 모든 목표를 솔버에 전달합니다.
- 솔버는 설정된 제한 시간으로 실행됩니다(`verum.toml`의 `[verify].solver_timeout_ms` 기본값은 10,000 ms이며, CLI에서 `verum verify --timeout`의 기본값은 120 s입니다).
- 충족 불가능한 목표는 반례와 함께 컴파일 오류로 보고됩니다.
- 비용: 의무당 10 ms – 10 s.
- 용도: 비즈니스 로직, 도메인 불변식, 일반 서비스의 핵심 함수.
- 이 전략이 **권장되는 시작 단계**입니다. 컴파일 시간을 크게 끌어내리지 않으면서도 검증 이점의 대부분을 확보할 수 있습니다.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**의도**: "여기에 내 전술 증명이 있으니 다시 검사하라."

과거에는 `formal`의 별칭이었으나 현재는 **독립된** 전략입니다:

- 사용자가 `proof { … }` 전술 블록을 제공하면 신뢰 커널이 이를 재검사합니다.
- 사용자 작성 시간은 무제한이지만 기계적으로 검사된 결과를 얻으며, 귀납법을 비롯해 SMT만으로는 도달할 수 없는 모든 것을 수용합니다(ν = ω + 1 — 순수 SMT를 능가하는 첫 번째 단계).
- 용도: (코드 계약과 구분되는) 정리, 귀납법이나 보조정리 분해가 포함된 모든 대상.

### `fast` {#fast}

**의도**: "빠르게 증명할 수 있는 만큼만 증명하고, 나머지는 런타임으로 내려라."

- 짧은 제한 시간(기본 `[verify].solver_timeout_ms`의 `0.3×`)을 적용한 SMT.
- 제한 시간을 초과한 의무는 조용히 런타임 검사로 강등됩니다.
- 컴파일러는 검증 소요 시간과 비용 내역을 기록합니다(`verum verify --profile --show-cost` 참고).
- 비용: 컴파일 속도는 `formal`보다 3배 빠르며, 증명된 의무는 추가 런타임 비용이 0이고 강등된 의무에만 작은 비용이 듭니다.
- 용도: 반복 개발 루프, 브랜치의 CI, 빌드 시간이 가장 큰 부담인 중요도가 낮은 코드.

트레이드오프: 더 엄격한 전략이었다면 거부했을 코드가 병합될 수 있습니다. 릴리스 전에는 main 브랜치에서 `@verify(formal)`을 실행하시기 바랍니다.

### `complexity_typed` {#complexitytyped}

**의도**: "유계 산술(bounded-arithmetic) 이론 내부에서 다항 시간 의무를 해결하라."

- 유계 산술 검증: 의무는 프라그마 수준에서 선택된 `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` 계층을 통해 라우팅됩니다.
- 사다리에서 엄격히 `fast`와 `formal` 사이에 위치합니다(ν = 3).
- CI 예산 ≤ 30 s이며, UNKNOWN은 `fast`와 마찬가지로 보수적 수락으로 강등됩니다.
- 용도: *자원 한계 자체*가 계약의 일부인 복잡도 민감 코드(다항 시간 보장, 실행 가능성 증명).

### `thorough` {#thorough}

**의도**: "가능한 모든 수단을 병렬로 투입하라."

- 사용 가능한 솔버 어댑터와 전술 탐색 전략을 병렬로 경합(race)시킵니다.
- 가장 먼저 성공적으로 닫은(close) 쪽이 승리합니다.
- 실패한 전략은 다른 전술, 보조정리 집합, 휴리스틱으로 재시도됩니다.
- 완전한 명세 규율을 요구합니다: `decreases`, `invariant`, `frame` 절이 필수입니다(ν = ω · 2).
- 비용: 컴파일 시간은 `formal`보다 2배 느리지만 추가 런타임 비용은 0입니다.
- 용도: `formal`로 닫지 못한 어려운 목표, 검증 비중이 높은 모듈, 릴리스 전 강화 패스.

### `reliable` {#reliable}

**의도**: "두 개의 독립적인 솔버가 일치해야 한다."

과거에는 `thorough`의 별칭이었으나 현재는 **독립된** 전략입니다:

- `thorough`를 실행한 뒤 **독립된 검증 엔진들**이 일치하여 UNSAT을 반환할 것을 요구하며, 불일치가 발생하면 UNKNOWN으로 강등됩니다(ν = ω · 2 + 1).
- 비용: `thorough`의 약 2배.
- 용도: 신뢰도가 인용될 결과 — 리뷰 게이트, 솔버 버그에 대한 이중 방어, `certified` 이전의 교차 검사.

### `certified` {#certified}

**의도**: 정확한 명제에 대해 독립적으로 검사 가능한 증거를 요구합니다.

전략 이름만으로는 그러한 증거가 제공되지 않습니다. 리포트의 실제 증거 종류와 검사기 결과를 확인해야 합니다. 솔버 간 합의, 구조적 인증서 봉투(envelope), 또는 소스 출처 기록은 네이티브 증명 항이 아닙니다. `verum check --export-proofs`로 내보내는 범용 외부 인증서 아카이브는 존재하지 않습니다.

[네이티브 증명 리플레이 프로파일](/ko/docs/tooling/native-proof-replay)은 허용되는 판단(judgment)에 대한 구체적인 검사 경로를 제공합니다. 해당 정확 소스 프로파일은 의존 논리 정리와 유한 함수 본문 계약을 구분합니다. 리플레이가 성공하려면 실제 명제와 인증서가 선택된 기초론과 한계 조건 아래 두 네이티브 알고리즘을 모두 통과해야 합니다. 지원되지 않는 명제와 자원 고갈은 명시적 비성공으로 처리됩니다.

[외부 프로젝트 증명 내보내기](/ko/docs/verification/proof-export)는 타입이 지정된 전체 소스 명제와 증명을 변환을 통해 온전히 전달할 수 있을 때까지 계속 사용할 수 없습니다. 검증 라벨이 규제 인증이나 증명된 소스와 실행 동작 간의 일치를 입증하는 것은 아닙니다.

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**의도**: "주장(α)뿐만 아니라 런타임 동작(ε)과의 일관성(coherence)까지 검증하라."

coherence 계열은 두 아티팩트, 즉 정적 α-인증서와 ε-측면(`@enact(epsilon = ...)`에 첨부된 런타임 동작 주장)을 서로 대조하여 검사합니다:

- **`coherent_static`** — α-측면은 `certified` 방식으로 검증하고, ε-측면은 *기호적* ε-주장을 통해 해결합니다. 런타임 모니터는 없습니다. 다항 시간이며 CI 예산은 ≤ 60 s입니다(ν = ω·2 + 3).
- **`coherent_runtime`** — α-측면은 `certified`로 검증하고, ε-측면은 런타임 ε-모니터 계층을 통해 런타임에 검사합니다(`verum audit --coherent`는 완전한 coherent-rule 커널 검증이 완료되는 동안 현재 대기 상태를 보고합니다). 트레이스 유계이며 CI 예산은 ≤ 5 min입니다(ν = ω·2 + 4).
- **`coherent`** — 엄격한 형태: α-구문(articulation)과 ε-좌표 **모두**를 컴파일 타임에 해결하고 커널이 두 인증서를 모두 재검사합니다. 단일 지수 시간 최악 복잡도이며 CI 예산은 ≤ 30 min입니다(ν = ω·2 + 5).

이는 `verum_kernel::eps_mu` 일관성 메커니즘으로 뒷받침됩니다([Actic dual](../verification/actic-dual.md) 및 [검증 섹션의 점진적 검증](../verification/gradual-verification.md) 참고).
용도: 정적으로 증명된 주장이 실행 가능한 의미론과 단순히 공존하는 수준을 넘어 실제로 일치함을 입증해야 하는 증명 코퍼스와 커널.

### `synthesize` {#synthesize}

**의도**: "내 구현을 검사하지 말고 명세로부터 구현을 생성하라."

- 명세를 프로그램 합성(synthesis) 문제로 취급합니다.
- 주어진 `requires` / `ensures` / 타입 시그니처를 만족함이 증명되는 함수 본문을 생성합니다.
- 손으로 작성하기 번거로운 단순 대수 코드, 룩업 테이블, 상태 머신에 유용합니다.
- 비용: 탐색 깊이 제한 — 실용적인 경우 `formal`의 5배.
- 용도: 보일러플레이트 생성, "원하는 바는 알지만 구현 방법은 쓰기 싫은" 문제.

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // body synthesised by the compiler
}
```

합성 엔진은 유계이므로 존재 양화사나 재귀가 포함된 복잡한 합성 목표는 현재 실패합니다. 함수가 진정으로 기계적인 경우가 아니라면 코드를 직접 작성하고 `formal`을 사용하는 편이 낫습니다.

## `@verify` 어노테이션이 없을 때의 기본값 {#default-without-a-verify-annotation}

어노테이션이 없는 함수는 활성 프로젝트 프로파일과 매니페스트 기본값을 따릅니다. `application` 및 `systems` 프로파일은 `dev`와 `release` 모두에서 기본값이 **`runtime`**인 반면, `research` 프로파일은 기본값이 **`formal`**(`dev` / `test`) 및 **`certified`**(`release`)입니다. 이와 별도로 `verum.toml`의 `[verify].default_strategy` 기본값은 **`"formal"`**입니다(`solver_timeout_ms = 10000` 포함).

프로젝트 전체의 검증 기본값을 명시적으로 설정하려면 다음과 같이 구성합니다:

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## 현실적인 혼합 구성 {#a-realistic-mixture}

```verum
// Hot path, aggressively proven
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Domain logic; SMT at full power
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Ordinary code — follows the active profile default
public fn format_duration(d: Duration) -> Text { ... }

// Prototype code; refine later
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

모든 어노테이션이 명시적입니다. 리뷰 시점에 전략 라벨을 훑어보며 "왜 이건 아직도 `runtime`인가?" 또는 "이건 `certified`가 필요하지 않은가?"라고 질문할 수 있습니다.

## 사다리 위로 올라가기 {#moving-up-the-ladder}

승격은 **기계적**입니다:

1. `runtime`으로 시작합니다. 단언문을 작성하고 테스트합니다.
2. `verum verify --profile --show-cost`(또는 `verum verify --ladder`)를 확인합니다 — 함수별 소요 시간, 비용 내역, 전략 판정을 보고합니다.
3. 핵심(hot) 불변식에 정제 타입이나 `ensures` 절을 붙입니다.
4. `@verify(formal)`로 올리면 컴파일러가 SMT 의무를 생성합니다.
5. 핵심 구간은 `@verify(thorough)` 또는 `@verify(certified)`로 격상합니다.

각 단계에서 **코드는 바뀌지 않습니다** — 보장 수준만 바뀝니다.

## 비용 요약 {#costs-summary}

| 전략 | 기준선 대비 컴파일 시간 | 런타임 비용 |
|---|---|---|
| `runtime` | 동일 | 호출당 패닉 검사 |
| `static` | 동일 (기준선) | 0 |
| `fast` | 함수당 +5-15% | 일부 패닉 검사 |
| `complexity_typed` | 유계 (≤ 30 s CI 예산) | 0 (UNKNOWN은 `fast`처럼 강등) |
| `formal` | 함수당 +20-50% | 0 |
| `proof` | 사용자 전술 작성 시간; 커널 재검사는 빠름 | 0 |
| `thorough` | 함수당 +50-150% | 0 |
| `reliable` | `thorough`의 ≈2배 (두 솔버) | 0 |
| `certified` | 함수당 +200-500% | 0 |
| `coherent_static` | 다항 시간 (≤ 60 s CI 예산) | 0 |
| `coherent_runtime` | ≤ 5 min CI 예산 | 추적 경로상의 ε-모니터 |
| `coherent` | 최악의 경우 단일 지수 시간 | 0 |
| `synthesize` | 함수당 +500%+ | 0 |

완전히 미검증된 기준선 대비 수치입니다. 실제 수치는 목표의 복잡도에 따라 달라지며, 잘 조율된 프로젝트에서는 10배에 가깝고 드문 병리적 사례에서는 100배에 이를 수 있습니다.

## '점진적'이 의미하지 *않는* 것 {#what-gradual-does-not-mean}

점진적 검증은 "더 많이 지불해야 더 많은 것을 얻는다"는 뜻이 아닙니다. SMT 해결은 **런타임에 무료**입니다 — 증명된 의무는 완전히 소거됩니다.

지불하는 비용은 컴파일 시간과 불변식을 작성하는 인지 비용뿐입니다. *결과물*인 바이너리는 오히려 더 많이 증명될수록 **더 작아지는** 경우가 많습니다. 중복된 런타임 검사가 제거되기 때문입니다.

또한 점진적이라는 말이 신뢰의 **연속성**을 뜻하지도 않습니다. `runtime` 함수는 `formal` 호출자에게 부분적으로 신뢰받지 않습니다. 호출자의 `formal` 어노테이션은 "자신의 의무를 증명하라"는 뜻이며, 그중 일부가 `runtime` 피호출자에서 온 것이라면 솔버는 이를 공리로 간주합니다 — 이 사실은 증명 출력과 정교화된(elaborated) `.vproof` 인증서(`verum check-proof`로 재검사)에 명확히 표시됩니다.

## 호출 경계를 넘나드는 `@verify` 전략 간 상호작용 {#interaction-with-verify-strategies-across-call-boundaries}

`@verify(formal)` 함수가 `@verify(runtime)` 함수를 호출할 때:

- 피호출자의 `ensures`는 호출자 컨텍스트에서 **컴파일 타임 가정**이 됩니다.
- 피호출자의 `requires`는 여전히 호출 지점에서 (호출자의 전략에 의해) 해결되어야 합니다.

이 지점은 전략들이 엄격하게 가산적이지 않은 유일한 경우이지만, 올바른 기본 동작입니다. 이 덕분에 "형식 코어, 런타임 셸" 아키텍처가 동작할 수 있습니다. 셸 함수는 `runtime`을 사용해 아무것도 증명하지 않지만, 그 시그니처가 코어의 증명에 입력으로 공급됩니다.

## 도구 {#tooling}

- **`verum check`** — 활성 설정 아래에서 타입 검사와 정적 검사를 실행합니다.
- **`verum check -Z verify.default_strategy=formal`** (또는 **`verum build --verify formal`**) — CLI에서 기본 검증 전략을 임시로 재정의합니다.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — 함수별 검증 시간, 비용 내역, 13단계 전략 사다리 판정을 보고합니다(JSON 저장 시 `--export <PATH>` 전달).
- **[네이티브 증명 리플레이](/ko/docs/tooling/native-proof-replay)** — 명시적 프로파일 아래 정확한 네이티브 판단이나 지원되는 소스 선언을 검사합니다.

전체 명령 체계는 [tooling/cli](/ko/docs/tooling/cli)를 참고하시기 바랍니다.

## 함께 보기 {#see-also}

- **[엔지니어링 원칙](/ko/docs/foundations/principles)** — 원칙 4.
- **[verification/gradual-verification](/ko/docs/verification/gradual-verification)** — 전략들이 합성되는 메커니즘.
- **[verification/smt-routing](/ko/docs/verification/smt-routing)** — 라우터가 백엔드를 선택하는 방법.
- **[verification/proofs](/ko/docs/verification/proofs)** — 함수를 사다리 위로 승격시키는 실습 예제.
- **[language/proof-dsl](/ko/docs/language/proof-dsl)** — `formal` / `certified` 전략을 뒷받침하는 정리 수준의 증명.
