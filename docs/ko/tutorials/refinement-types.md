---
sidebar_position: 8
title: "정제 타입"
description: "검증된 바운드 링 버퍼를 구현하며 SMT 솔버가 모든 불변식을 검증하는 과정을 살펴봅니다."
locale: "ko"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "5b3b737100e6341d"
slug: "/ko/docs/tutorials/refinement-types"
---

# 튜토리얼: 정제 타입 {#tutorial-refinement-types}

정제 타입은 타입에 **술어(predicate)**를 부여합니다. 해당 타입의 모든 값은
반드시 그 술어를 만족해야 하며, 이는 런타임 비용 없이 컴파일 시점에
SMT 솔버에 의해 증명됩니다.

이 튜토리얼에서는 `Int`를 담는 **검증된 링 버퍼**를 구현해 보겠습니다.
링 버퍼의 불변식(범위 제한, 음이 아닌 인덱스, 용량 보존)은 정제 타입이
가장 빛을 발하는 전형적인 자료구조입니다. 여기서 배울 내용은 다음과 같습니다:

- 정제 타입 작성하기.
- SMT 솔버가 성립 가능한 목표를 통과시키고 불가능한 목표를 거부하는 과정 확인하기.
- `requires`와 `ensures` 절 작성하기.
- 루프에서 `invariant` / `decreases` 사용하기.
- 함수를 검증 단계 위로 승격시키기.

**소요 시간: 45분.**

**선수 지식:** [Hello, World](/ko/docs/getting-started/hello-world),
`@verify`에 대한 약간의 이해.

## 프로젝트 설정 {#project-setup}

```bash
verum new ring-buffer --profile application
cd ring-buffer
```

아래 정의를 `src/main.vr`에 작성한 뒤, `verum verify`로 계약을 검사하고 `verum run --interp src/main.vr`로 드라이버를 실행하세요.

## 1단계 — 첫 번째 정제 타입 {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // 0으로 나누기 불가능
}
```

`Int { self > 0 }`은 "술어 `self > 0`을 만족하는 `Int`"를 뜻합니다.
값을 전달할 때 SMT 솔버는 반드시 그 술어를 증명해야 하며, `0`이나 `-5`를
전달하면 컴파일 오류가 발생합니다.

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 증명 가능
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // 컴파일 오류
    // let zero: PositiveInt = 0;            // 컴파일 오류
}
```

## 2단계 — 링 버퍼 설계하기 {#step-2-design-the-ring-buffer}

링 버퍼는 다음 속성을 가집니다:

- 고정된 **용량(capacity)**을 가집니다(생성 시 설정).
- `List<Int>`에 최대 `capacity`개의 원소를 저장합니다.
- 순환하는 `head`와 `tail` 인덱스를 가집니다.
- 현재 채워진 슬롯의 개수를 나타내는 `len`을 가집니다.

핵심 타입은 다음과 같습니다:

```verum
public type RingBuffer is {
    data:     List<Int>,           // 사전 할당됨, 항상 data.len() == capacity
    capacity: Int { self > 0 },    // 0이 아님
    head:     Int { 0 <= self && self < self },   // TODO — 아래에서 수정
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

`TODO` 주석이 가리키듯, 정제 조건이 **다른 필드**를 참조해야 합니다.
`head`는 `< capacity`여야 하고, `len`은 `<= capacity`여야 합니다.
Verum은 이를 **레코드 전체 정제(whole-record refinement)**로 해결합니다.

## 3단계 — 레코드 전체 정제 {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // 장부 관리 항등식:
      (self.head + self.len) % self.capacity == self.tail;
```

모든 `RingBuffer` 값은 이 다섯 가지 술어를 전부 만족합니다. SMT 솔버는
생성 시점과 모든 변경 시점마다 이를 검증합니다.

## 4단계 — 생성자 {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.from_elem(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

SMT 솔버는 반환하는 값에 대해 **다섯 가지 불변식 모두**를 증명해야 합니다:

1. `self.data.len() == self.capacity` → `List.from_elem(0, capacity)`가 길이 `capacity`의 리스트를 할당합니다.
2. `0 <= 0 && 0 < self.capacity` → `self.capacity > 0`이므로 참입니다.
3. `tail`도 동일합니다.
4. `0 <= 0 && 0 <= self.capacity` → 자명합니다.
5. `(0 + 0) % self.capacity == 0` → 자명합니다.

다섯 가지 목표 모두 선형 정수 산술이며 자동으로 해소됩니다.

## 5단계 — `requires` / `ensures`가 포함된 `push` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — 호출자가 선행 조건을 증명해야 합니다. 가득 찬 버퍼에서
  `push`를 호출하면 **컴파일 오류**가 발생합니다(호출자가 먼저 가득 차지
  않았음을 증명하지 않는 한).
- **`ensures`** — 피호출자가 후행 조건을 증명해야 합니다.
  `old(self.len)`은 호출 **전**의 값을 가리킵니다.
- SMT 솔버는 변경 이후에도 각 필드의 불변식이 여전히 성립함을 검증합니다:
  - `data.len() == capacity` — 변하지 않았습니다.
  - `head`, `tail` — `(self.tail + 1) % self.capacity`는 여전히
    `< self.capacity`입니다.
  - `len` — `< capacity`였고 이제 `+1`이 되었으므로 여전히 `<= capacity`입니다.
  - 장부 관리 항등식 — 모듈러 산술에 의해 불변입니다.

## 6단계 — `push`를 안전하게 호출하기 {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // 오류: `self.len < self.capacity`를 증명할 수 없음
}
```

`push`를 호출하려면 선행 조건을 증명해야 합니다. 조건 검사로 이를
제공할 수 있습니다:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — 스코프 내 증명 존재
    }
}
```

또는 불리언을 반환하는 방식으로도 가능합니다:

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## 7단계 — `pop`과 조건부 후행 조건 {#step-7-pop-and-conditional-postconditions}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures result.is_some() implies self.len == old(self.len) - 1
        ensures result.is_none() implies self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

이 `ensures` 절들은 명세 함의 연산자 `implies`를 사용합니다. "결과가 `Some`이면 `len`이 1 줄어들고, `None`이면 `len`이 변하지 않는다"는 뜻이며, SMT 솔버가 각 분기를 검사합니다.

## 8단계 — 루프 불변식 추가하기 {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    /// 순환 버퍼 순서대로 처음 `count`개 원소의 논리적 합계입니다.
    pure fn sum_prefix(&self, count: Int { 0 <= self && self <= self.len }) -> Int
        decreases count
    {
        if count == 0 {
            0
        } else {
            self.sum_prefix(count - 1)
                + self.data[(self.head + count - 1) % self.capacity]
        }
    }

    public fn sum(&self) -> Int
        ensures result == self.sum_prefix(self.len)
    {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.sum_prefix(i)
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — 솔버가 **루프 진입 전**에 증명해야 하고, **매 반복마다
  보존**되며, **종료 시점**에도 성립해야 하는 술어입니다.
- **`decreases`** — 종료성(termination) 증거입니다. `self.len - i`는 항상
  음이 아니며 엄격하게 감소하므로, 솔버가 이를 이용해 루프가 종료함을
  증명합니다.

불변식과 `decreases`를 함께 사용하면 전체 정당성(total correctness)이
완성됩니다. 즉, 함수가 반드시 **종료**하며 명시된 결과를 생성함이 증명됩니다.

## 9단계 — `@verify(formal)`로 승격하기 {#step-9-promote-to-verify-formal}

기본적으로 `verum check`는 타입 검사를 수행하고 정적으로 해소할 수 없는 의무는 런타임 검사로 폴백합니다. 모든 의무를 SMT 솔버로 처리하도록 강제하려면 각 메서드(또는 `RingBuffer` 타입 자체 — `@verify(formal)`은 `implement` 블록이 아니라 함수, 메서드, 타입에 부착됩니다)에 `@verify(formal)` 어노테이션을 달고 `verum verify`를 실행하십시오:

```verum
implement RingBuffer {
    @verify(formal)
    public fn new(capacity: Int { self > 0 }) -> Self {
        // ... 4단계의 본문
    }

    @verify(formal)
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        // ... 5단계의 본문
    }

    // `pop`과 `sum`에도 동일한 방식으로 `@verify(formal)` 어노테이션을 답니다.
}
```

```bash
$ verum verify

Verification Report:
============================================================
  ✓ method RingBuffer.new: Proved in 12.400ms
  ✓ method RingBuffer.push: Proved in 38.100ms
  ✓ method RingBuffer.pop: Proved in 24.700ms
  ✓ method RingBuffer.sum: Proved in 51.200ms

Summary: 4 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

`verum verify`는 검증된 각 항목을 보고하고 실행 결과를 요약합니다.

## 10단계 — 거부(rejection) 확인하기 {#step-10-see-a-rejection}

`push`에서 `requires`를 제거해 보겠습니다:

```verum
public fn push(&mut self, value: Int)
    // 제거됨: requires self.len < self.capacity
    ensures  self.len == old(self.len) + 1
{
    ...
}
```

의무 검증이 실패하면 `verum verify`를 실행할 때 구체적인 반례(counterexample)가 포함된 함수별 보고서가 출력됩니다. `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`와 같은 최소 위반 함수의 경우 보고서 형식은 다음과 같습니다:

```bash
$ verum verify

Verification Report:
============================================================
  ✗ abs_maybe: Failed in 10.000ms
      Counterexample:
        result = 0
        x = 0

      Violates: postcondition violation

Summary: 0 proved, 0 tactic-checked, 0 assumed, 0 admitted, 1 failed, 0 timeout, 0 skipped, 0 without obligations
```

선행 조건이 없는 `push`의 경우, 보고서는 `self.len`을 증가시킨 후 레코드 전체 불변식 `self.len <= self.capacity`를 위반하는 가득 찬 버퍼(`self.len == self.capacity`)를 나타내는 `self.len` 및 `self.capacity` 바인딩과 함께 동일한 구조를 출력합니다. 반례는 솔버가 찾은 가장 약한 위반 할당을 나열하므로 어떤 선행 조건이 누락되었는지 즉시 파악할 수 있습니다.

## 11단계 — 정제된 입력을 위한 태그 리터럴 {#step-11-tagged-literals-for-refined-input}

정제된 값을 생성하기 전에 경계에서 신뢰할 수 없는 텍스트를 검증하십시오:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    // `Text.parse_int()`는 `Result<Int, ParseError>`를 반환하며, `.ok()?`로
    // 이를 `Maybe<Int>`로 변환합니다.
    let n = input.parse_int().ok()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// 컴파일 시점 상수는 정제 조건에 대해 직접 검사됩니다:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // 범위 안에 있음이 자명함
```

## 완성한 것 {#what-you-built}

다음 속성을 모두 갖춘 바운드 링 버퍼를 완성했습니다:

- **용량(Capacity)**이 0이 아닙니다(정제 타입).
- **인덱스(Indices)**가 항상 범위 내에 머뭅니다(레코드 전체 정제).
- **길이(Length)**가 용량 이하로 제한됩니다(레코드 전체 정제).
- **`push`**에 선행 조건(`requires`)과 두 개의 후행 조건이 있습니다.
- **`pop`**에 `implies`를 사용한 조건부 후행 조건이 있습니다.
- **`sum`**에 루프 불변식과 종료성 증거가 있습니다.
- 모든 검증 의무가 `verum verify`를 통해 SMT 솔버로 해소됩니다.
- 런타임 비용은 전혀 없습니다 — 술어들은 빌드 시 소거됩니다.

## 다음으로 읽을거리 {#where-to-go-next}

- **[language/refinement-types](/ko/docs/language/refinement-types)** —
  규범적 레퍼런스.
- **[language/quantifiers](/ko/docs/language/quantifiers)** — 정제 조건에서의
  `forall` / `exists`.
- **[language/dependent-types](/ko/docs/language/dependent-types)** —
  타입 *내부*에 값이 필요할 때.
- **[verification/refinement-reflection](/ko/docs/verification/refinement-reflection)** —
  SMT 네이티브가 아닌 속성을 위한 순수 보조 술어.
- **[cookbook/refinements](/ko/docs/cookbook/refinements)** — 유용한
  정제 타입 카탈로그.
- **[tutorials/verified-data-structure](/ko/docs/tutorials/verified-data-structure)** —
  더 큰 검증된 자료구조(정렬된 리스트).
- **[verification/smt-routing](/ko/docs/verification/smt-routing)** —
  컴파일러가 어댑터나 포트폴리오를 선택하는 방식.
