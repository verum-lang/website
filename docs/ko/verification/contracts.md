---
sidebar_position: 4
title: "계약"
description: "Verum 문서: 계약."
locale: "ko"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/ko/docs/verification/contracts"
---

# 계약 {#contracts}

계약은 함수와 루프에 사전 조건, 사후 조건, 불변식을 부착합니다. 계약은
"이 조건이 성립할 것 같다"와 "컴파일러가 이 조건이 성립함을 증명했다" 사이를
잇는 다리입니다.

:::note{title="verum check는 SMT 의무 패스를 실행하지 않습니다"}
`verum check`는 타입 검사를 수행하고, 정적으로 처리할 수 없는 항목에 대해서는
런타임 단언으로 폴백합니다. 솔버를 호출하지 않으므로 어떤 종류의 계약 실패도
보고할 수 없습니다. `verum verify`는 `requires`/`ensures`/정제 타입 의무를
SMT를 통해 해소하고 실패를 보고할 수 있는 전용 진입점입니다. 계약 위반을
확인하려는데 `verum check`가 아무것도 보고하지 않는다면 이는 정상적인 동작이므로
`verum verify`를 사용하십시오.
:::

## 계약 형식 선택하기 {#choosing-a-contract-form}

| 형식 | 부착 대상 | 가장 적합한 용도 |
|---|---|---|
| 정제 타입 (`Int { self != 0 }`) | 타입 정의 또는 매개변수 | 값이 전달되거나 저장되는 모든 곳을 따라다니는 불변식 |
| `requires` | 함수 시그니처 | 여러 인수를 서로 관련짓는 사전 조건 (예: `lo <= hi`, `idx < xs.len()`) |
| `ensures` | 함수 시그니처 | `result`에 대한 사후 조건 및 입력과의 관계 |
| `old(expr)` | `ensures` 내부 | 변경된 호출 후 상태를 호출 전 상태와 관련지을 때 (예: `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | `while` / `for` 루프 및 재귀 | 귀납적 루프 속성 및 정초(well-founded) 종료 척도 |

## 빠른 시작 — 통과 vs 반례 {#quick-start}

사전 조건과 사후 조건이 있는 함수를 작성한 뒤 `verum verify`를 실행하여
SMT 솔버가 의무를 증명(또는 반증)하도록 합니다:

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

`verum verify`를 실행하면 `hi >= 0`을 만족하는 모든 입력에 대해 사후 조건을 해소합니다:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

만약 `else if` 분기를 망가뜨리면(`if x < 0 { 0 } else { x }`), 솔버는 런타임에
조용히 버그로 남는 대신 구체적인 반례를 생성합니다:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### 실행 가능한 계약 검사 {#runnable-contract-check}

실행 전 검증기가 검사하는 `requires`와 `ensures` 절로 보호되는 함수를 실행해 보십시오:

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## 절 문법 한눈에 보기 {#clause-syntax-at-a-glance}

Verum은 두 가지 동등한 형태의 계약 절을 허용합니다.

**단독 형식(Bare form)** — 각 절 키워드는 하나 이상의 쉼표로 구분된 술어를 도입합니다
(`grammar/verum.ebnf`의 `requires_clause` / `ensures_clause`). 키워드를 독립된 줄에
반복하는 것이 표준 라이브러리와 `vcs/specs/L1-core/proof/contracts/` 아래의
VCS 적합성 명세 전반에서 사용되는 관례입니다.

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

단일 `requires` 또는 `ensures` 절에서 쉼표로 구분된 목록(예: `requires pre1, pre2`
또는 `ensures post1, post2`)도 동일한 규칙으로 파싱되며 똑같이 논리곱으로 결합됩니다.

**`where` 형식** — 사후 조건에 허용됩니다(`where ensures expr`):

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

`where requires`는 파싱되지 않으므로 사전 조건은 항상 시그니처에 단독 `requires`
키워드로 작성해야 합니다.

## `requires` — 사전 조건 {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

다중 사전 조건은 `requires` 키워드를 반복하거나, 하나의 `requires` 절에서
술어를 쉼표로 구분하여 작성할 수 있습니다:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

의미상 `requires` 절은 피호출자 본문을 검증할 때 가설로 가정되며,
호출자에게 기대되는 사전 조건을 명시합니다.

:::note{title="현재 호출자 측 강제 적용 경계"}
`verum verify`는 피호출자 본문을 검사할 때 `requires` 절을 가정하지만,
임의의 호출 지점 전반에서 호출자 측의 `requires` 절 해소는 아직 일관되게
강제되지 않습니다. 즉시 호출 지점 거부가 필요한 경우 매개변수에 정제 타입을
직접 부착하거나(예: `b: Int { self != 0 }`) 호출을 명시적으로 가드하십시오.
:::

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

각 `ensures` 절은 하나 이상의 쉼표로 구분된 불리언 표현식을 허용하며,
`ensures`를 반복하면 모든 사후 조건을 논리곱으로 결합합니다. `result`는
반환 값을 가리킵니다.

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
    let n: Int = s.parse_int()?;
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
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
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
