---
sidebar_position: 24
title: 반복자
description: "Iterator 프로토콜, 지연 어댑터, 종료자, 그리고 클로저 매개변수에 필요한 역참조(*) 개수를 결정하는 참조 규칙을 설명합니다."
locale: "ko"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/ko/docs/language/iterators"
---

# 반복자 {#iterators}

반복자(iterator)는 `next` 메서드에 응답하는 모든 타입을 말합니다.

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

이 문서에서 다루는 나머지 모든 기능(어댑터, 종료자, `for` 루프, 컴프리헨션)은 바로 이 한 가지 메서드를 기반으로 구축됩니다. 이 메서드를 구현한 타입은 프로토콜의 기본 메서드를 통해 전체 인터페이스를 자동으로 얻게 됩니다.

## 빠른 시작 {#quick-start}

`&List<Int>`에 대한 대여 `for` 루프와 함께, 상태를 유지하며 `Maybe`를 반환하는 스텝퍼(stepper)를 `while let`으로 구동합니다:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## 반복자 얻기 {#getting-one}

컬렉션에서 `iter()`를 호출하면 **빌림(borrow)**을 수행하는 반복자가 생성됩니다.

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // &Int를 산출 — xs는 변경되지 않음
```

이 점은 겉보기보다 훨씬 중요합니다. 클로저가 타입 검사를 통과하지 못하는 경우 아래의 [참조와 역참조(`*`) 개수](#references-and-how-many-stars) 절을 반드시 읽어 보시기 바랍니다.

## 지연 어댑터와 즉시 메서드 {#lazy-adapters-vs-eager-methods}

Verum은 두 가지 방식을 모두 제공하며, 그 차이는 타입에 그대로 드러납니다.

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — 아직 계산되지 않음
let b = xs.map(|x| x + 1);          // List<Int>   — 즉시 계산 및 할당됨
```

`xs.iter().map(f)`는 원본 반복자와 클로저를 보관하는 작은 레코드를 만듭니다. 어떤 원소도 아직 처리되지 않았습니다. 반면 `xs.map(f)`는 즉시 리스트를 순회하여 새 리스트를 반환합니다.

연산을 체이닝할 때는 지연(lazy) 형태를 사용하십시오. 전체 체인을 단일 패스로 융합(fuse)하여 중간 할당 없이 실행합니다.

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // 단일 패스, 중간 List 할당 없음
```

융합할 체인이 없고 컨테이너 자체를 바로 얻고 싶다면 즉시(eager) 형태를 사용하십시오. `xs.map(f)`는 그 의도를 명확히 드러내며 어댑터 생성을 건너뜁니다.

체인은 **종료자(terminator)**가 값을 요청하기 전까지는 아무 작업도 수행하지 않습니다. `count`, `sum`, `fold`, `collect`, `any`, `for` 등이 체인을 구동합니다. 종료자가 없으면 체인은 그저 변수에 담겨 있는 값일 뿐입니다.

## 참조와 역참조(`*`) 개수 {#references-and-how-many-stars}

`iter()`는 `&T`를 산출하므로 `List<Int>`의 경우 `Self.Item`은 `&Int`입니다. 여기서 두 가지 규칙이 도출되며, 이 두 규칙만으로 코드에 작성하게 되는 모든 `*`의 개수를 설명할 수 있습니다.

**산술 연산은 참조를 투과하여 값을 읽습니다.** `Self.Item`을 인자로 받는 클로저는 `&Int`를 받지만, 산술 연산자는 그 안의 값을 바로 읽습니다.

```verum
xs.iter().map(|x| x + 1)      // x는 &Int; x + 1은 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**술어(predicate)는 원소에 대한 참조를 받으므로** 한 단계 더 깊은 참조가 됩니다. `filter`, `any`, `all`, `find`, `position`은 `fn(&Self.Item) -> Bool`로 선언되어 있습니다. `xs.iter()`에 바로 호출하면 `Self.Item`이 `&Int`이므로 매개변수 타입은 `&&Int`가 되어 비교 시 두 개의 `*`가 필요합니다(반면 `.map(|x| x + 1)` 뒤에서는 `Self.Item`이 소유된 `Int`이므로 `.filter(|x| *x > 12)`처럼 `*` 하나만 필요합니다).

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | `*n`도 아니고 `n`도 아님 |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

기억할 규칙은 다음과 같습니다. **변환 클로저는 원소(`Item`)를 받고, 술어 클로저는 원소에 대한 참조(`&Item`)를 받습니다.** 비교 식에서 오류가 나면 `*`를 하나 더 붙이고, 그래도 오류가 난다면 변환 클로저 쪽이므로 `*`를 하나 줄여야 합니다.

값이 필요한 곳에는 언제든 명시적으로 `*`를 쓸 수 있으며, 표현식이 복잡할 때는 명시하는 편이 읽기 좋습니다.

```verum
xs.iter().map(|x| *x * *x)    // |x| x * x와 동일하지만 가독성이 더 좋음
```

**출력 역시 참조를 투과합니다.** `match`에서 꺼낸 원소는 `&Int`로 바인딩되며, f-문자열과 명시적 `*` 모두 그 뒤의 주소가 아니라 값을 읽습니다.

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

레코드 원소도 마찬가지입니다. 바인딩된 `&Point`에서 `p.x`를 읽을 때 `*`가 필요하지 않습니다.

## 어댑터 {#adapters}

각 어댑터는 새로운 지연 반복자를 반환합니다. 아래의 모든 어댑터는 서로 조합할 수 있으며 어떤 종료자와도 함께 사용할 수 있습니다.

| 어댑터 | 산출 결과 |
|---|---|
| `map(f)` | 각 원소에 `f`를 적용한 결과 |
| `filter(p)` | `p`가 참인 원소 — `p`는 `&Item`을 받음 |
| `filter_map(f)` | `f`가 `Maybe.Some`을 반환한 원소 |
| `flat_map(f)` / `flatten()` | 각 원소를 반복자로 매핑한 뒤 평탄화한 결과 |
| `take(n)` | 앞의 `n`개 원소 |
| `skip(n)` | 앞의 `n`개 이후의 모든 원소 |
| `take_while(p)` | `p`가 처음으로 거짓이 되기 전까지의 원소 |
| `skip_while(p)` | `p`가 처음으로 거짓이 된 시점부터의 원소 |
| `step_by(n)` | 매 `n`번째 원소 |
| `enumerate()` | `(index, item)` 쌍 |
| `zip(other)` | 두 반복자의 쌍(더 짧은 쪽에서 중단) |
| `chain(other)` | 현재 반복자 순회 후 다른 반복자를 이어서 순회 |
| `rev()` | 역순 순회 — `DoubleEndedIterator` 필요 |
| `peekable()` | 소비하지 않고 다음 원소를 미리 보는 `peek()` / `peek_mut()` 추가 |
| `inspect(f)` | 각 원소에 `f`를 호출한 뒤 원소를 그대로 전달 |
| `dedup()` | 연속된 중복 원소를 하나로 합친 결과 |
| `copied()` / `cloned()` | `&T` 반복자에서 소유된 값 생성 |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // 두 길이 중 최솟값
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## 종료자 {#terminators}

각 종료자는 반복자를 소비하여 하나의 값을 생성합니다.

| 종료자 | 반환값 |
|---|---|
| `count()` | 원소 개수 (`Int`) |
| `sum()` / `product()` | 합계 / 곱 (`Self.Item`, 타입 인자 없음; `sum_by(f)` / `product_by(f)`도 제공) |
| `fold(init, f)` | 원소들을 왼쪽부터 `f`로 접은(fold) 결과 |
| `reduce(f)` | `fold`와 같으나 첫 번째 원소를 초기값으로 사용 — `Maybe<Self.Item>` |
| `collect()` | `FromIterator<Self.Item>`을 구현한 컨테이너 |
| `any(p)` / `all(p)` | `Bool`, 단락 평가(short-circuit) |
| `find(p)` / `position(p)` | 첫 번째 일치 원소 / 그 인덱스 — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | 두 개의 컨테이너 — `p`가 참인 원소들과 나머지 |
| `for_each(f)` | 반환값 없음; 각 원소에 `f` 호출 |

`collect`는 어떤 컨테이너를 생성해야 하는지 알아야 합니다. 바인딩에 타입을 명시하거나(`let doubled: List<Int> = ...collect();`), `print(...)` 같은 표현식 문맥에서는 호출 지점에 컨테이너 타입을 지정하십시오.

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition`도 같은 규칙을 따릅니다. 결과로 생성할 두 컨테이너의 타입은 바인딩 어노테이션으로 지정합니다.

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## for 루프 {#for-loops}

`for` 루프는 각 원소를 선언된 `Item` 타입으로 바인딩합니다. 컬렉션의 경우 `IntoIterator.IntoIter`가 해당 원소를 생성하는 반복자를 지정합니다. 제네릭 코드에서는 호출자가 선택된 구현에 필요한 바운드를 충족해야 합니다. 예를 들어 `BTreeMapIter<K, V>`를 순회하려면 `K: Ord`가 필요하며 `(&K, &V)`를 산출합니다.

공유 슬라이스 `&[T]`에 대한 루프는 원본 저장소를 가리키는 `&T`를 산출합니다. `&mut [T]`에 대한 루프는 `&mut T`를 통해 각 슬롯에 대한 쓰기 접근을 제공합니다. 루프를 조기에 빠져나와도 모든 원소는 소유자 안에 그대로 보존됩니다. 슬롯 자체가 참조를 담고 있다면 공유 루프는 그 슬롯을 `&&T`로 빌립니다.

정수 리스트의 경우 반복자는 원소에 대한 산술 연산을 지원합니다.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## 직접 구현하기 {#writing-your-own}

`next`만 구현하면 나머지 인터페이스도 함께 사용할 수 있습니다.

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

뒤에서부터 순회할 수도 있는 타입은 `Iterator`를 확장(`extends Iterator`)하고 `next_back`을 추가한 `DoubleEndedIterator`를 구현합니다. `rev()`가 요구하는 프로토콜이 바로 이것입니다.

## 현재 제약 사항 {#current-limitation}

어댑터 **뒤에** `rev()`를 적용하면 현재 어댑터의 변환이 유지되지 않습니다.

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map이 유실됨
```

어댑터가 없는 반복자에 적용하거나(`map` **앞에** `rev()`를 적용하면) 예상대로 동작합니다.

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

사용자 정의 `DoubleEndedIterator`에서 `next_back`이 내부 반복자의 `next_back()` 결과에 바로 메서드를 체이닝하는 경우에도 같은 현상이 발생합니다. 중간 결과를 타입이 명시된 지역 변수에 바인딩하면 안정적으로 우회할 수 있습니다.

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## 참고 항목 {#see-also}

- **[컴프리헨션](/ko/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}`, `gen{...}`.
- **[제너레이터 함수](/ko/docs/language/functions#generator-functions)** — `yield`를 사용하는 `fn*` 및 `async fn*`.
- **[`core.collections`](/ko/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set` 및 컬렉션 반복자 메서드.
