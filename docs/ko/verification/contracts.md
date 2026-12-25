---
sidebar_position: 4
title: "계약"
description: "Verum 문서: 계약."
locale: "ko"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/ko/docs/verification/contracts"
---

# 계약 {#contracts}

계약은 함수와 루프에 사전 조건, 사후 조건, 불변식을 부착합니다. 계약은
"이 조건이 성립할 것 같다"와 "컴파일러가 이 조건이 성립함을 증명했다" 사이를
잇는 다리입니다.

:::note{title="`verum check`는 SMT 의무 패스를 실행하지 않습니다"}
`verum check`는 타입 검사를 수행하고, 정적으로 처리할 수 없는 항목에 대해서는
런타임 단언으로 폴백합니다. 솔버를 호출하지 않으므로 어떤 종류의 계약 실패도
보고할 수 없습니다. `verum verify`는 `requires`/`ensures`/정제 타입 의무를
SMT를 통해 해소하고 실패를 보고할 수 있는 전용 진입점입니다. 계약 위반을
확인하려는데 `verum check`가 아무것도 보고하지 않는다면 이는 정상적인 동작이므로
`verum verify`를 사용하십시오.
:::

## 절 문법 한눈에 보기 {#clause-syntax-at-a-glance}

Verum은 두 가지 동등한 형태의 계약 절을 허용합니다.

**단독 형식(Bare form)** — 각 절 키워드가 시그니처의 독립된 줄에 단독으로
위치합니다. 각 사전 조건은 고유한 `requires`를, 각 사후 조건은 고유한
`ensures`를 사용합니다. 이는 표준 라이브러리와
`vcs/specs/L1-core/proof/contracts/` 아래의 VCS 적합성 명세 전반에서
사용되는 형식입니다.

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

**`where` 형식** — 단일 `ensures`를 가진 한 줄 시그니처에 허용됩니다.

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

오늘날 컴파일러가 강제하는 두 가지 주의사항은 다음과 같습니다.

1. `where requires`는 파싱되지 않습니다 — 독립된 시그니처 줄에 단독
   `requires` 키워드를 사용하십시오.
2. 각 사전 조건 / 사후 조건은 고유한 키워드를 가져야 합니다. 한 줄에
   쉼표로 연결하는 방식(예: `requires a, b, c` 또는 `ensures x, y`)은
   파싱에 실패합니다. 절마다 키워드를 반복하십시오.

## `requires` — 사전 조건 {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

다중 사전 조건: `requires` 키워드를 반복합니다(한 줄에 쉼표로 연결하지 않음).

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

모든 호출자는 모든 `requires` 절의 논리곱을 만족해야 합니다 — 이것이 이 절에서
말하는 주장이지만, 현재 테스트된 상태로는 그대로 동작하지 않습니다.
`fn divide(a: Int, b: Int) -> Int requires b != 0 { a / b }`를 리터럴 `0`
인수로 호출하여 `verum verify`로 직접 검사했을 때, `divide`와 호출자 모두
실패가 아닌 `Proved`를 보고했습니다. **여기에 있던 실행 기록은 수정되는 대신
제거되었습니다** — 그 출력 형태(원시 반례가 포함된 함수별 보고서이지,
소스 위치가 고정된 `error[...]` 블록이 아님)는 실제 `verum verify` 출력과
전혀 맞지 않았고, 주장 자체도 재현되지 않으므로 "수정된" 기록을 보여주면
통과하는 검사를 실패하는 것처럼 잘못 표현하게 됩니다. 호출자 측의 사전 조건
충족이 실제로 강제되는지 여부는 문서화 누락이 아니라 미해결 질문입니다.

사전 조건은 정제 타입과 자연스럽게 합성됩니다. 위 코드는 다음과 동등합니다.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

사전 조건이 단일 매개변수에 관한 것일 때는 정제 타입 형식을, 여러 매개변수에
걸쳐 있거나 외부 상태를 참조할 때는 `requires` 절을 사용하는 것이 좋습니다.

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — 사후 조건 {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

각 `ensures` 키워드는 하나의 불리언 표현식을 받으며, 키워드를 반복하여
여러 절을 논리곱으로 결합합니다. `result`는 반환 값을 가리킵니다.

## 루프 `invariant` 및 `decreases` {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** 는 루프 진입 시와 매 반복 이후에 성립합니다.
- **`decreases`** 는 매 반복마다 엄격하게 감소하는 정초 측도(well-founded measure)로,
  종료성을 증명합니다.

명시적인 `decreases`가 없으면 컴파일러는 루프 형태(`i += 1`을 동반한
`while i < n`)로부터 측도를 추론하려고 시도합니다. 추론이 실패할 때는
직접 제공해야 합니다.

## `throw`와 오류 프레임 {#throw-and-the-error-frame}

`throws(E)`가 선언된 함수는 오류 경우에 대해서도 계약을 보장합니다.

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int64 = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## 계약에서의 `forall` / `exists` {#forall-exists-in-contracts}

유계 양화사(bounded quantifier)는 일급 시민입니다.

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

비유계 양화사(`forall i: Int. ...`)도 허용되지만 증명 성능을 저하시킬 수
있으며, 솔버에 트리거(trigger)를 지정해야 하는 경우가 많습니다.

## `old()` — 이전 상태 참조 {#old-referring-to-prior-state}

상태를 변경하는 메서드의 사후 조건에서 `old(self.field)`는 호출 진입 시점의
필드 값을 가리킵니다.

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## 계약 상속 {#contract-inheritance}

프로토콜은 계약을 선언할 수 있으며, 구현체는 이를 만족해야 합니다.

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

모든 `implement Stack<T> for X`는 계약을 만족해야 하며, 컴파일러는 구현당
메서드마다 하나의 의무를 생성합니다.

## 문서로서의 계약 {#contracts-as-documentation}

검증을 통과한 계약은 문서의 역할도 겸합니다. 문서 생성 도구(`verum doc`)는
계약을 추출하여 생성된 레퍼런스에 포함합니다.

```verum
/// 두 계좌가 서로 다르고 `from`의 잔액이 충분하다고 가정하고,
/// `from`에서 `to`로 `amount`를 이체합니다.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## 분리 논리(선택된 경우) {#separation-logic-selected-cases}

분리 단언(separation assertion)은 힙 셀의 정확한 소유권과 서로소 합성을
표현합니다. 명시적 SMT API는 `verum_smt::separation_logic::SepLogicEncoder`입니다.
이 인코더는 단언 간의 함의를 검사할 뿐, 그 자체로 함수 본문의 메모리 접근을
증명하거나 리플레이 가능한 커널 인증서를 제공하지는 않습니다. 소스 호출은
선언된 의미를 그대로 유지하며, 함수 이름이 공간적 의미론을 선택하지 않습니다.

지원되는 핵심 범위는 빈 힙, 단일 원소 소유권, 분리 논리곱, 그리고 범위 지정
스칼라 논리를 다룹니다. 일반적인 배열 분할과 재귀적 레이아웃은 이 인코더로
처리되지 않습니다. 정확한 의미론, 지원되지 않는 사례, 소스 통합 경계는
[분리 논리](./separation-logic.md)를 참고하십시오.

## 참고 {#see-also}

- **[점진적 검증](/ko/docs/verification/gradual-verification)** — 각 계약이 검사되는 시점.
- **[정제 반영](/ko/docs/verification/refinement-reflection)** — 반영된 술어로 계약 어휘 확장.
- **[증명](/ko/docs/verification/proofs)** — 계약에 수동 해소가 필요한 경우.
