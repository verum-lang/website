---
sidebar_position: 1
title: Rust에서 전환하기
description: Verum으로 전환하는 Rust 개발자를 위한 개념별 대응 가이드.
locale: "ko"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/ko/docs/migrating/from-rust"
---

# Rust에서 마이그레이션 {#migrating-from-rust}

Rust 개발자에게 Verum은 금방 친숙하게 느껴질 것입니다. 아래의 전체적인 대응표를 보면 빠르게 코드를 작성할 수 있으며, 미묘한 차이점은 **차이점**으로 표시해 두었습니다.

:::tip{title="Rust 개발자가 가장 먼저 마주치는 5가지 컴파일러 오류"}
1. **문자열 리터럴과 `&Text` (`E400`):** `"hello"`는 소유권을 가진 `Text` 타입입니다. 함수가 `&Text`를 기대하는 곳에는 `&"hello"`를 전달하십시오.
2. **`!`가 붙은 Rust 매크로:** `!` 매크로 문법은 없습니다 — `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"`, `@derive(...)`로 작성하십시오.
3. **예약어/바인딩 불가 짧은 단어 (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move`는 변수 이름으로 사용할 수 없습니다.
4. **경로는 `::`가 아니라 `.`을 사용:** `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;`로 작성하십시오(Verum 소스에서는 `::`를 절대 사용하지 않습니다).
5. **`verum check`에서 계약이 실패하지 않는 문제:** `verum check`는 타입 검사만 수행합니다. `requires`/`ensures`/정제 조건에 대해 SMT 솔버를 호출하려면 `verum verify`를 실행하십시오.
:::

## 빠른 시작 {#quick-start}

이 간결한 예제를 실행하여 Rust의 `struct`, `impl`, `Vec`, `String`, `Option`에 직접 대응하는 Verum 문법을 익혀 보십시오:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## 빠른 참조 {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (동일) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (원자적 참조 카운팅; 별도의 비원자적 `Rc` 없음) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — 함수 + 포맷 리터럴 |
| `format!("x = {}", x)` | `f"x = {x}"` — 매크로가 아닌 리터럴 |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — 매크로가 아닌 연산자 |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (동일) |
| `?` 연산자 | `?` 연산자 (동일) |
| `async fn f() -> T` | `async fn f() -> T` (동일) |
| `.await` | `.await` (동일) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (하위 모듈; 점으로 구분된 `module a.b;`는 현재 파일의 모듈 경로를 선언함) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub`도 동의어로 허용), `public(cog)`, `public(super)` |
| (해당 기능 없음) | `public(in path)` — 지정한 하위 트리로 접근 제한 |
| (해당 기능 없음) | `protected` — 접근 검사기에 의해 정의된 모듈 내부로 제한 |
| `unsafe { ... }` | `unsafe { ... }` (동일) |
| `&T` | `&T` (단, CBGR로 검사됨) |
| `&'a T` | `&T` — CBGR이 역참조를 검사; `'a`는 파싱되지만 무시됨 |
| (해당 기능 없음) | `&checked T` — 안전성이 입증된 제로 비용 참조 |
| (해당 기능 없음) | `&unsafe T` — 미검사 제로 비용 참조 |
| `*const T`, `*mut T` | `*const T`, `*mut T` (동일) |

가시성 철자가 같다고 해서 Rust의 접근 규칙과 완전히 동일한 것은 아닙니다. `public(super)` (`pub(super)`)는 바로 위 부모 모듈에만 접근을 허용합니다. `internal`은 `public(cog)`와 구별되며 정의된 모듈 내부로만 제한됩니다. `protected`는 접근 검사를 통해 구현 타입이나 하위 모듈에 접근 권한을 부여하지 않습니다. 소스 임포트 경로와 프로젝트 로딩 경로에서도 제한된 선언을 보존하는 방식이 다릅니다. 이러한 제한자를 임포트 경계로 활용하기 전에 [모듈 → 가시성](/ko/docs/language/modules#visibility)을 확인하십시오.

---

## 소유권과 대여 {#ownership-borrowing}

핵심 모델은 같습니다. 차이점은 다음과 같습니다:

**시그니처에 수명(lifetime) 주석이 필요 없습니다.** CBGR(권한 기반 세대 참조)의 런타임 세대 검사가 Rust의 수명 분석이 정적으로 추적하던 역할을 흡수합니다. `fn f<'a>(x: &'a T)`처럼 수명 주석 문법 자체는 파싱되지만, 실제로는 버려지며 아무런 제약도 걸지 않으므로 CBGR이 표현할 수 없는 경우를 우회하는 탈출구로 쓸 수 없습니다. 런타임 검사가 필요한 코드를 컴파일러가 거부하도록 하려면 `&checked T`를 사용하십시오.

**세 가지 참조 티어.** `&T`는 CBGR로 검사됩니다(설계 예산 < 15 ns, 일반적으로 역참조당 한 자릿수 초반의 나노초 — 단일 캐시라인 내의 세대+에포크 비교). 이스케이프 분석은 컴파일 타임에 대부분의 `&T`를 `&checked T`(제로 비용)로 승격합니다. 런타임 검사를 강제하는 코드를 컴파일러가 거부하게 하려면 `&checked T`를 **명시적으로** 사용하십시오. `&unsafe T`는 FFI와 저수준 기본 연산을 위한 것입니다.

**"대여 검사기(borrow checker)와 싸울" 필요가 없습니다.** Rust 개발자가 수명을 맞추기 위해 구조를 뜯어고쳐야 했던 대부분의 코드를 Verum은 그대로 허용하며, 이때 발생하는 작은 런타임 비용도 이스케이프 분석이 대부분 제거해 줍니다.

---

## 열거형 → 합 타입 {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

생성은 `Shape.Circle { radius: 1.0 }`처럼(점 표기법으로) 작성합니다 — 배리언트 생성자는 해당 타입의 네임스페이스 아래에 속합니다.

---

## 트레이트 → 프로토콜 {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. 연관 타입은 `type Item;`으로 동일합니다. 기본 메서드는 프로토콜 본문 안에서 제공합니다.

**프로토콜 확장**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**일관성(Coherence)**: Rust와 같은 "고아 규칙(orphan rule)"이 적용됩니다 — 프로토콜이나 타입 중 적어도 하나는 해당 구현을 제공하는 cog에 속해야 합니다. 기본 `strict` 일관성 아래에서 `@specialize`가 없는 중첩 구현은 하드 오류(`error<E405>`)인 반면, 중첩되지 않은 고아 구현은 현재 컴파일에 실패하는 대신 `[coherence]` 경고를 발생시킵니다. 이 경고는 해결해야 할 오류로 취급하십시오(외부 타입과 프로토콜을 연결할 때는 뉴타입 래퍼를 사용하십시오).

---

## 오류 처리 {#error-handling}

- `Result<T, E>` — API가 동일합니다(`map`, `map_err`, `and_then`, `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — API가 동일합니다.
- `thiserror` 스타일의 오류 합 타입: 합 타입에 `Display`(및 `Debug`)를 명시적으로 구현하십시오(일반 컴파일 경로에서 내장 derive는 `Clone`, `Hash`, `PartialEq`, `Eq`와 레코드의 `Ord`/`Default`를 확장하며, `@derive(Debug, Display, Error)`는 현재 `W0507`을 발생시킵니다).
- `anyhow::Error`: `core.base.result.Error`(`core.base.Error`로도 내보내짐 — `message: Text`를 담는 경량 범용 오류 타입)와 필요한 곳에 직접 정의한 타입 지정 오류를 함께 사용하십시오.

**`throws(E)`**: 특정 오류 타입을 던질 수 있는 함수를 위한 기능으로 Swift 6와 비슷합니다. 내부에서는 `throw E`를, 전파에는 `?`를 사용합니다.

**`try { } recover { } finally { }`**: 구조화된 오류 처리 구문입니다. 문장 수준의 `match` 블록과 비슷하며 정리가 보장됩니다.

---

## 이터레이터 {#iterators}

사고 모델이 같습니다. 모든 컬렉션에 `.iter()`, `.iter_mut()`, `.into_iter()`가 있고, 모든 콤비네이터(`map`, `filter`, `fold` 등)도 제공됩니다. 자세한 내용은 [표준 라이브러리 → base → Iterator](/ko/docs/stdlib/base#iterator-and-adapters)를 참고하십시오.

---

## 매크로 {#macros}

`!`가 없습니다. 모든 것이 `@`입니다:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // 함수 호출 + 포맷 리터럴
let s = f"hi {x}";             // 포맷 리터럴을 통한 Text
let xs = [1, 2, 3];            // 매크로가 전혀 필요 없는 리스트 리터럴
@derive(Clone)
type Foo is { ... };            // 어트리뷰트
```

**절차적 매크로 직접 작성하기**: `meta fn` + `quote { ... }`. [메타프로그래밍](/ko/docs/language/meta/overview)을 참고하십시오.

---

## 비동기 {#async}

- `async fn`, `.await`, `Future<Output = T>` — 동일합니다.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — 매크로가 아닌 키워드 표현식입니다.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)`(또는 무제한 채널의 경우 `channel<T>()`).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → 내장 `nursery { ... }` — 완전한 구조화된 동시성.
- async-trait를 위한 `Pin<Box<Future>>` 박싱 불필요 — 프로토콜이 `async` 메서드를 네이티브로 지원합니다.

---

## No-std / 임베디드 {#no-std-embedded}

`Verum.toml` (`verum.toml`도 허용):

```toml
[language]
profile = "systems"          # unsafe와 원시 포인터 허용

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # 또는 코드에서 @cfg(runtime = "embedded") 사용
```

`#![no_std]` 대신 `systems` 프로파일을 선언하고, 할당기가 필요한 코드는 `@cfg(runtime = "embedded")`로 게이팅하십시오. Verum의 표준 라이브러리는 `core` 아래로 통합되어 있으며, 임베디드 런타임 구성이 활성화되면 OS 의존적인 런타임 계층이 생략되고 임베디드 코드는 스택 또는 사용자 지정 할당기 저장소를 대상으로 합니다.

---

## Unsafe {#unsafe}

`unsafe { ... }` 블록, `unsafe fn`, `extern "C"` 블록 — 형태가 같습니다. 추가로 명시적 참조 티어인 `&unsafe T`가 있습니다(이 참조를 보유하기 위해 `unsafe` 블록으로 감쌀 필요는 없으며, 역참조할 때 `unsafe`가 필요합니다).

---

## 검증 — 새로운 영역 {#verification-the-new-part}

이것이 Verum의 존재 이유입니다. Rust에는 이에 해당하는 기능이 없습니다.

**정제 타입**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

타입 시스템은 `b != 0`을 증명하지 못하는 호출자를 거부합니다. 정형 검증 엔진이 가능한 범위에서 이를 증명하며, 흐름 분석은 제어 흐름을 따라 타입을 좁혀 나갑니다. 컴파일러가 증명할 수 없는 곳에서는 반례(counter-example)가 포함된 상세한 진단 메시지를 제공합니다.

**계약(Contracts)**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // 정적으로 검증됨
{ ... }
```

단계적으로 검증 수준을 높일 수 있습니다:
1. `@verify(runtime)`으로 시작합니다 — 정제 조건을 런타임 단언문으로 검사합니다.
2. 불변식이 중요한 곳에 정제 타입을 추가합니다.
3. `@verify(formal)`로 올립니다 — 정형 검증 엔진이 검증 의무를 증명합니다.
4. 필수 불변식/프레임/종료 검사에는 `@verify(thorough)`로, 독립적인 이중 엔진 교차 검증에는 `@verify(reliable)`로, 커널이 검증한 내보내기 가능한 증명 인증서에는 `@verify(certified)`로 격상하십시오.

자세한 내용은 [점진적 검증](/ko/docs/verification/gradual-verification)을 참고하십시오.

---

## 도구 {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (libtest 호환 플래그 집합; 아래 참고) |
| `cargo bench` | `verum bench` (시간 예산 샘플링, 베이스라인) |
| `proptest!` 매크로 | `@property fn(args)` 어트리뷰트 — 별도 크레이트 없이 내장 |
| `cargo-llvm-cov` | `verum test --coverage` (함수 카운터를 계측함; 디스크/`llvm-cov` 내보내기는 아직 구현되지 않음) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (`verum.toml`도 허용) |
| `Cargo.lock` | `Verum.lock` (`verum.lock`도 허용) |
| `rustup` | 불필요 — `verum`은 단일 독립 실행 바이너리입니다 |

---

## 테스팅 {#testing}

Verum의 테스팅 기능은 `verum` 바이너리에 내장되어 있어 `proptest`, `criterion`, `insta` 같은 별도 크레이트를 설치할 필요가 없습니다(`verum test --coverage`도 기본 함수 카운터 계측을 추가하지만, 디스크/`llvm-cov` 내보내기는 아직 구현되지 않았습니다). 개념적 대응은 대체로 libtest와 비슷하며, 속성 기반 테스트가 네이티브로 포함됩니다:

```rust
// Rust — 별도 크레이트 사용
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — 기본 내장
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

주목할 만한 차이점은 다음과 같습니다:

- **`#[cfg(test)]` 없음** — 테스트는 인라인으로 두지 않고 항상 `tests/` 아래에 위치합니다. 파일 단위 구조가 `mod tests` 보일러플레이트를 대체합니다.
- **`proptest!` 블록 없음** — `@property`는 일반 함수에 붙는 일반 어트리뷰트입니다. 정제 타입이 생성기에 직접 정보를 제공하므로 대부분의 `Strategy` 보일러플레이트가 사라집니다.
- **내장 회귀 DB** — 실패한 시드는 `target/test/pbt-regressions.json`에 저장되어 다음 실행 시 가장 먼저 재실행됩니다. 이를 커밋해 두면 CI에서 영구적으로 회귀를 방지할 수 있습니다. `proptest-regressions/` 같은 별도 파일이 필요 없습니다.
- **내장 베이스라인** — `verum bench --save-baseline main`, `--baseline main`, `--noise-threshold 5.0`이 바이너리에 기본 포함됩니다. 출력 형식은 `table`, `json`, `csv`, `markdown`을 지원합니다.
- **출력 형식**: `--format pretty | terse | json | junit | tap | sarif`. `cargo2junit`이나 `tap-junit` 같은 어댑터가 필요 없습니다.

전체 레퍼런스는 **[도구 → 테스팅](/ko/docs/tooling/testing)**에서 확인할 수 있으며, **[튜토리얼 → 테스팅 워크스루](/ko/docs/tutorials/testing-walkthrough)**는 Rust 개발자가 기대할 만한 테스트 주도 개발 루프를 단계별로 안내합니다.

---

## 처음 마주하는 흔한 어려움 {#common-first-pain-points}

1. **"왜 수명(lifetime)이 없나요?"** — 대부분의 경우 CBGR이 런타임에 처리합니다. 컴파일러가 제로 오버헤드를 보장하도록 하려면 `&checked T`를 사용하십시오.
2. **"왜 생성자에 점(`.`)을 쓰나요?"** — 배리언트와 연관 함수가 타입의 네임스페이스 아래에 속하기 때문입니다(`Shape.Circle { ... }`, `List.new()`). 레코드, 합 타입, 프로토콜 전반에서 일관되게 적용됩니다.
3. **"`cargo add`는 어디 있나요?"** — `verum deps add <dep>`입니다. 의존성 동사들은 `deps`(`add` / `remove` / `update` / `list`) 아래에 있고, 레지스트리 동사들은 `package`(`publish` / `search` / `install`) 아래에 있습니다.
4. **"`Box<dyn Trait>`은 어떻게 작성하나요?"** — `Heap<dyn Protocol>`입니다.
5. **"`mem::replace` / `mem::take`는 어디 있나요?"** — `core.base.memory.replace`(`core.intrinsics.memory.replace`로도 제공)는 제자리에서 값을 교체하고 이전 값을 반환하며, `core.base.memory.take`는 `Default` 값을 `T.default()`로 교체하고 이전 값을 반환합니다. `Maybe<T>`도 `take(&mut self) -> Maybe<T>`를 제공합니다. (참고로 `List.take(n)`은 이와 무관하며 처음 `n`개의 요소를 반환합니다.)
6. **"왜 `format!("{x}")`가 아니라 `f"{x}"`인가요?"** — 포맷 문자열은 매크로가 아니라 리터럴이기 때문입니다. 컴파일러가 이를 직접 검증합니다.

---

## 관련 문서 {#see-also}

- **[언어 둘러보기](/ko/docs/getting-started/tour)** — 10분 속성 코스.
- **[엔지니어링 원칙](/ko/docs/foundations/principles)** — Verum이 다른 설계 선택을 한 이유.
- **[검증 스펙트럼](/ko/docs/verification/gradual-verification)** — Rust에는 없는 Verum만의 기능.
