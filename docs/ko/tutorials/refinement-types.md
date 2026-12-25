---
sidebar_position: 8
title: "정제 타입"
description: "검증된 바운드 링 버퍼를 구현하며 SMT 솔버가 모든 불변식을 검증하는 과정을 살펴봅니다."
locale: "ko"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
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
            data:     List.with_capacity(capacity).fill(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

SMT 솔버는 반환하는 값에 대해 **다섯 가지 불변식 모두**를 증명해야 합니다:

1. `self.data.len() == self.capacity` → 방금 그 크기로 생성했습니다.
2. `0 <= 0 && 0 < self.capacity` → `self.capacity > 0`이므로 참입니다.
3. `tail`도 동일합니다.
4. `0 <= 0 && 0 <= self.capacity` → 자명합니다.
5. `(0 + 0) % self.capacity == 0` → 자명합니다.

모두 `omega`로 증명 가능하며, 컴파일러가 이를 수락합니다.

## 5단계 — `requires` / `ensures`가 포함된 `push` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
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

또는 직접 불변식을 유지하는 방식으로도 가능합니다:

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

## 7단계 — `pop`과 `let else` 정제 흐름 {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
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

이 `ensures` 절들은 *조건부*입니다. "결과가 `Some`이면 `len`이 1 줄어들고,
`None`이면 `len`이 변하지 않는다"는 뜻이며, SMT 솔버가 각 분기를 검사합니다.

## 8단계 — 루프 불변식 추가하기 {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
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

기본적으로 어노테이션이 없는 함수는 `@verify(static)` 하에서 실행됩니다.
컴파일러는 쉬운 조건만 검사하고 어려운 목표는 런타임 패닉으로 낮춥니다.
모든 검증 의무를 SMT 솔버가 처리하도록 강제하려면 다음과 같이 지정합니다:

```verum
@verify(formal)
implement RingBuffer {
    // ... 위의 모든 메서드
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30개의 증명 의무가 모두 SMT 계층에서 해소되었으며, 목표당 중앙값은 42ms입니다.

## 10단계 — 거부(rejection) 확인하기 {#step-10-see-a-rejection}

`push`에서 `requires`를 제거해 보겠습니다:

```verum
public fn push(&mut self, value: Int)
    // 제거됨: requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check`는 SMT 의무 패스를 실행하지 않습니다. 그 패스는 별도의
진입점인 `verum verify`가 담당합니다(`verum check`는 정적으로 처리할 수
없는 항목에 대해 런타임 어설션으로 폴백합니다). 출력은 소스 위치에
고정된 진단이 아니라 함수별 보고서 형태입니다. 가장 가까운 최소
동등 예제인 `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`에서
재구성 없이 직접 캡처한 출력은 다음과 같습니다:

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

`push`의 경우에는 `result`/`x` 자리에 `self.len`/`self.capacity`가
들어간 동일한 형식의 출력을 보게 됩니다. 소스 줄 번호나 캐럿(`^`)은
없으며, 반례(counterexample)는 `Counterexample:` 아래에 바인딩의
평면 목록으로 제시됩니다. 또한 이는 솔버가 찾은 *가장 약한* 위반
입력일 뿐, 반드시 "버퍼가 가득 찬" 특정 상황을 골라 주는 것은 아닙니다.
출력 형식과 무관하게 핵심 요지는 동일합니다. 타입의 레코드 전체 불변식이
`len <= capacity`를 요구하므로, 선행 조건이 없으면 가득 찬 버퍼에
`push`를 호출해 불변식을 깨뜨릴 수 있습니다.

## 11단계 — 정제된 입력을 위한 태그 리터럴 {#step-11-tagged-literals-for-refined-input}

정제 타입은 태그 리터럴과도 잘 어우러집니다:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// 또는 컴파일 시점 검증 형식을 통해:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // 범위 안에 있음이 자명함
```

## 완성한 것 {#what-you-built}

다음 속성을 모두 갖춘 바운드 링 버퍼를 완성했습니다:

- **용량(Capacity)**이 0이 아닙니다(정제 타입).
- **인덱스(Indices)**가 항상 범위 내에 머뭅니다(레코드 전체 정제).
- **길이(Length)**가 용량 이하로 제한됩니다(레코드 전체 정제).
- **`push`**에 선행 조건(`requires`)과 두 개의 후행 조건이 있습니다.
- **`pop`**에 조건부 후행 조건이 있습니다.
- **`sum`**에 루프 불변식과 종료성 증거가 있습니다.
- 모든 검증 의무가 컴파일 시점에 SMT 솔버로 해소됩니다.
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
