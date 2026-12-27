---
sidebar_position: 3
title: "멘탈 모델과 로제타 스톤"
description: "Rust, TypeScript, Go 또는 C++ 개발자를 위한 안내 — 나란히 비교하는 문법 매핑과 Verum의 다섯 가지 핵심 패러다임 전환."
locale: "ko"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/ko/docs/getting-started/mental-model"
---

# 멘탈 모델과 로제타 스톤 {#mental-model-rosetta-stone}

이미 Rust, TypeScript, Go 또는 C++를 작성하고 있다면 Verum의 제어 흐름과 데이터 모델링 대부분을 이미 알고 있는 셈입니다. 가장 빠르게 생산성을 높이는 방법은 표면 문법을 한 번에 대응시켜 보고, Verum이 의도적으로 다른 설계 트레이드오프를 택한 다섯 가지 지점을 이해하는 것입니다.

## 빠른 시작 {#quick-start}

실행 가능한 하나의 프로그램에서 Verum의 통합 `type ... is` 문법(뉴타입, 레코드, 합 타입),
시맨틱 컬렉션(`List`, `Text`), `is` 패턴 테스트, 그리고 `f"..."` 문자열 보간을 확인해 보세요:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## 나란히 비교하는 문법 로제타 스톤 {#side-by-side-syntax-rosetta-stone}

Verum은 레코드, 합 타입, 뉴타입, 정제 및 프로토콜에 **단일 통합 형태인 `type ... is`**를 사용하며, 핵심 컬렉션에는 **시맨틱 이름(`List`, `Map`, `Text`)**을 사용하고, **`!` 접미사 매크로가 없으며**, **`@` 접두사 컴파일 타임 구문**을 사용합니다.

| 개념 | Rust | TypeScript | Go | Verum |
|---|---|---|---|---|
| 레코드 / 구조체 | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| 합 타입 / 태그드 유니온 | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | 태그드 구조체 / 인터페이스 | `type Opt<T> is None \| Some(T);` |
| 프로토콜 / 트레이트 / 인터페이스 | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| 구현 블록 | `impl Show for Point { ... }` | `class Point implements Show { ... }` | 암묵적 리시버 `func (p Point) Show() string` | `implement Show for Point { ... }` |
| 제네릭과 바운드 | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| 리스트, 맵, 텍스트 | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| 힙 할당 | `Box::new(x)` | 자동 GC | 자동 GC / `&T{}` | `Heap.new(x)` |
| 문자열 보간 | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| 선택적 값과 실패 가능한 값 | `Option<T>`, `Result<T, E>` | `T \| null`, 예외 | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| 임포트와 패키지 루트 | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| 가시성 | `pub fn`, `pub(crate)` | `export function` | 대문자 시작 `Exported` | `public fn`, `public(cog)` |
| 컴파일 타임 속성 | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | 데코레이터 / 빌드 플러그인 | 구조체 태그 / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| 출력과 단언 | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="C++에서 오셨다면"}
`struct`와 `std::variant`는 `type ... is`에, `std::vector` / `std::unordered_map` / `std::string`은 `List<T>` / `Map<K, V>` / `Text`에, `std::unique_ptr<T>`는 `Heap<T>`에, 그리고 C++20 `concept`는 `protocol`에 대응시키세요. 스코프 종료 시 정리는 명시적인 `defer`와 `errdefer` 문을 사용합니다. 안전한 참조는 기본적으로 세대 검사가 적용된 `&T`를 사용하며, 원시 포인터(`*const T`, `*mut T`)는 `systems` 프로파일의 `unsafe` 블록 내부에서 계속 사용할 수 있습니다.
:::

## 다섯 가지 패러다임 전환 {#the-five-paradigm-shifts}

### 1. 기본 복사 방식과 선택적 `affine` 및 `linear` {#1-copy-by-default-opt-in-affine-and-linear}

Verum의 일반 값은 **비제한적(unrestricted)**입니다. 레코드나 숫자를 여기저기 전달하더라도 첫날부터 빌림 검사기(borrow checker)와 씨름할 필요가 없습니다. 파일 디스크립터, 락 가드, 소켓, 데이터베이스 트랜잭션처럼 실제로 단 한 번만 사용해야 하는 자원을 모델링할 때는 `type` 선언 자체에서 부분구조(substructural) 규칙을 선택적으로 적용하세요.

```verum
type Point is { x: Float, y: Float };          // 비제한적: 자유롭게 복사/사용 가능
type affine FileHandle is { fd: Int };         // 최대 한 번: 이동 전용, drop 가능
type linear Transaction is { tx_id: Int };     // 정확히 한 번: 반드시 소비되어야 함
```

- **`affine`**은 (Rust의 이동 전용 타입처럼) 의도치 않은 복제를 방지하면서도 값이 버려지는(drop) 것은 허용합니다.
- **`linear`**는 한 걸음 더 나아가, `commit(tx)`이나 `rollback(tx)`처럼 값을 소비하는 함수로 전달하지 않고 값을 버리는 모든 제어 경로를 컴파일러가 거부합니다.
- 선형성(linearity)은 이를 포함하는 레코드 타입과 합 타입으로 자동 전파되며, 빌림(`&handle`)은 소유자를 소비하지 않습니다.

[선형 및 아핀 타입](/ko/docs/language/linearity)과 [메모리 모델](/ko/docs/language/memory-model)을 참조하세요.

### 2. 3계층 참조 모델 (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

Verum의 메모리 안전성은 모든 시그니처에 수명(lifetime) 표기를 강제하는 대신 **CBGR(권한 기반 세대 참조)** 위에 구축됩니다. 각 참조가 어느 정도의 검사를 동반할지 직접 선택할 수 있습니다.

| 계층 | 문법 | 목표 오버헤드 | 안전성 보장 방식 |
|---|---|---|---|
| Tier 0 (기본값) | `&T`, `&mut T` | `< 15 ns` | 역참조 시 세대 검사 수행. 수명 표기가 필요 없음. |
| Tier 1 | `&checked T` | `0 ns` | 이스케이프 분석이 피참조체가 참조보다 오래 생존함을 정적으로 증명. |
| Tier 2 | `&unsafe T` | `0 ns` | `unsafe` 코드 내부에서 수동 안전성 증명 필요(`systems` 프로파일). |

먼저 일반적인 `&T`를 작성하세요. 프로파일링 결과 성능이 중요한 내부 루프가 확인되면, 수명 매개변수를 중심으로 데이터 구조를 재작성하지 않고도 검증된 참조를 `&checked T`로 승격하고, `&unsafe T`는 저수준 FFI나 할당자 경계를 위해 남겨 두세요.

[참조와 CBGR(권한 기반 세대 참조)](/ko/docs/language/references) 및 [CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)를 참조하세요.

### 3. 컨텍스트(`using [...]`)와 계산 속성 {#3-contexts-using-vs-computational-properties}

Verum은 **런타임 의존성 주입**과 **컴파일 타임 부수 효과 추적**을 두 개의 구분된 메커니즘으로 분리합니다.

| 메커니즘 | 문법 | 추적 대상 | 단계 |
|---|---|---|---|
| **컨텍스트 시스템** | `context`, `provide`, `using [...]` | 교체 가능한 런타임 의존성(`Database`, `Logger`, `Clock`, `FileSystem`, 사용자 정의 서비스) | 런타임 (명시적 DI) |
| **계산 속성** | 자동 추론(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | 함수 본문과 호출 대상에서 관찰되는 부수 효과 | 컴파일 타임 (`0 ns` 런타임 비용) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

호출자는 `provide`를 통해 구체적인 구현을 공급합니다(예: 프로덕션에서는 실제 구조화 로거를, 단위 테스트에서는 인메모리 스파이를 제공). `print`, `assert`, `panic` 같은 컴파일러 내장 함수는 `using [...]` 절을 요구하지 않습니다.

:::info{title="Verum에 대수적 이펙트가 없는 이유"}
Verum은 의도적으로 대수적 이펙트나 재개 가능한 구분 연속(resumable delimited continuations)을 **가지지 않으며**, 계산 속성을 절대로 "이펙트(effects)"라고 부르지 않습니다. 명시적 런타임 DI(`using [...]`)와 추론된 계산 속성을 분리함으로써 네이티브 AOT 코드 생성을 위한 호출 스택 예측 가능성을 유지하고, 숨겨진 비지역 제어 이동을 제거하며, 팀에 직관적인 멘탈 모델을 제공합니다. `using [...]`는 *어떤 서비스가 제공되어야 하는지*를 나열하고, 계산 속성은 *함수가 무엇을 수행하는지*를 설명합니다.
:::

[컨텍스트 시스템](/ko/docs/language/context-system)을 참조하세요.

### 4. 점진적 검증 (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

Verum의 검증은 타입별·함수별로 선택 적용할 수 있습니다. 코드를 배포하기 위해 처음부터 정형 증명이 필요하지는 않습니다.

1. **빠른 타입 검사(`verum check`)** — 일반 레코드, 합 타입, 프로토콜로 빠르게 반복 개발합니다.
2. **정제 및 계약 추가(`verum verify`)** — `{ self > 0 }` 정제나 `requires` / `ensures` 절로 도메인 불변식을 제약하고, 정확성이 중요한 지점에서 Verum의 SMT 파이프라인을 통해 이를 해소합니다.
3. **실행 계층 선택(`verum run --tier`)** — VBC(Verum 바이트코드) 인터프리터(Tier 0)에서 즉시 실행하거나 LLVM AOT를 통해 네이티브 기계어 코드(Tier 1)로 컴파일합니다.

```bash
verum check app.vr                     # 빠른 타입 검사
verum verify app.vr                    # SMT를 통해 정제 및 계약 해소
verum run --tier interpret app.vr      # Tier 0: VBC 인터프리터 (단축 옵션: --interp)
verum run --tier aot app.vr            # Tier 1: LLVM 네이티브 바이너리 (단축 옵션: --aot)
```

`application` 프로파일에서 런타임 검사로 시작한 뒤, 핵심 모듈을 `@verify(static)`이나 `@verify(formal)`로 승격하고, 증명 인증서가 필요한 경계에 한해서만 `@verify(certified)`로 격상하세요.

[점진적 검증](/ko/docs/verification/gradual-verification) 및 [런타임 계층](/ko/docs/architecture/runtime-tiers)을 참조하세요.

### 5. 바인딩할 수 없는 54개 키워드 주의사항 {#5-the-54-unbindable-keywords-gotcha}

Verum 언어 명세는 문법 어휘 대부분을 문맥 의존적(contextual)으로 유지하며 오직 **3개의 핵심 키워드**(`let`, `fn`, `is`)만 예약합니다. 하지만 실제로 현재 파서는 변수 바인딩 위치에서 **54**개의 키워드 토큰을 거부합니다.

`view`, `checked`, `match`, `in`, `as`, `async`, `move`, `with`, `type`, `try`, `defer`, `static`, `const`, `unsafe`, `public`, `private`, `mount`, `extern`, `unknown`, `typeof`, `affine`, `linear`, `tensor`, `throws`, `finally`와 같은 일상적인 영단어나 제어 흐름 키워드(`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`)를 변수 이름으로 바인딩하면 `error<E071>`이 발생합니다.

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // 정상
let is_checked = validate(x); // 정상
```

또한 `mut`, `ref`, `self`, `Self`, `true`, `false` 역시 변수 이름으로 사용할 수 없습니다. `E071`이 발생하면 바인딩 이름을 더 구체적인 명사로 바꾸거나 끝에 밑줄(`view_`)을 붙이세요.

전체 문법 분류는 [키워드 참조](/ko/docs/reference/keywords)를, 오류 설명은 [진단 메시지](/ko/docs/reference/diagnostics)를 참조하세요.

## 다음으로 이동할 곳 {#where-to-go-next}

- **[처음 한 시간](/ko/docs/getting-started/first-hour)** — Studio를 열고, 프로그램과 스크립트를 실행하며, 유계 계약을 처음부터 끝까지 검증해 봅니다.
- **[Hello, World](/ko/docs/getting-started/hello-world)** — `verum new`로 프로젝트를 스캐폴딩하고, 정제 타입을 증명하며, 테스트를 실행합니다.
- **[언어 둘러보기](/ko/docs/getting-started/tour)** — 타입, 프로토콜, 컨텍스트, 동시성, 검증 및 메타프로그래밍을 살펴봅니다.
- **언어 마이그레이션 가이드:**
  - [Rust에서 마이그레이션](/ko/docs/migrating/from-rust)
  - [TypeScript에서 마이그레이션](/ko/docs/migrating/from-typescript)
  - [Go에서 마이그레이션](/ko/docs/migrating/from-go)
- **[표준 라이브러리 개요](/ko/docs/stdlib/overview)** — 컬렉션, I/O, 네트워킹, 동시성 및 검증 모듈을 살펴봅니다.
