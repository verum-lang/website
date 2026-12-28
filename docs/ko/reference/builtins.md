---
sidebar_position: 8
title: "내장 함수"
description: "Verum의 컴파일러 제공 내장 함수, 원시 타입 및 매크로 없는 언어 구문에 대한 공식 레지스트리입니다."
locale: "ko"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/ko/docs/reference/builtins"
---

# 내장 함수 {#built-in-functions}

Verum에는 **`!` 접미사 매크로가 없습니다**. `print`, `assert`, `panic`, `join`과
같은 일상적인 연산은 일반 함수 호출 구문으로 호출하며, 문자열 보간은 `f"..."` 리터럴을,
패턴 검사는 `is` 연산자를, 컴파일 타임 메타프로그래밍은 `@` 접두사(`@cfg`, `@const`,
`@derive`, `@stringify`, `@concat`)를 사용합니다.

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

문법 레퍼런스(`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## I/O {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

`value`의 형식을 지정하고 줄바꿈과 함께 표준 출력에 기록합니다. 여러 값이나 서식이
지정된 필드를 출력할 때는 `f"..."` 포맷 리터럴을 사용합니다.

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print`는 컴파일 타임 `IO` **계산 속성**을 가진 컴파일러 내장 함수이므로 `pure fn`
내부에서 호출하면 컴파일 타임에 거부됩니다. `using [...]` 런타임 컨텍스트 절은
필요하지 **않습니다**. 사용자가 선언한 런타임 컨텍스트(`Logger`, `Database`, `Clock` 등)는
계속 `using [...]`과 `provide`를 통해 명시적으로 다룹니다.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

`value`를 표준 오류에 기록합니다. `print`와 마찬가지로 `IO` 계산 속성을 가지며
`using [...]` 컨텍스트 절이 필요하지 않습니다.

```verum
eprint(f"Error: could not open {path}");
```

더 저수준의 스트림 핸들(`stdout()`, `stderr()`, `stdin()`, `read_line()`)을 사용하려면
`core.io.stdio`를 마운트하십시오.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

`Debug` 구현을 사용해 `value`를 포맷팅하고 줄바꿈과 함께 표준 오류에 기록한 뒤,
표현식 내부에 바로 끼워 넣을 수 있도록 `value`를 변경하지 않고 그대로 반환합니다.
`core.base.panic`에서 내보내며 `core.prelude`에 포함되어 있습니다.

```verum
let total = dbg(a + b) * 2;
```

---

## 단언(Assertions) {#assertions}

단언은 런타임에 불변식(invariant)을 검사하고 실패 시 `panic`을 호출합니다.
`@verify(static)` 또는 `@verify(formal)` 하에서는 검증기가 단언을 정적으로도 검사하므로,
증명 가능한 반례는 컴파일 타임에 포착됩니다.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

`condition`이 `true`가 아니면 패닉을 발생시킵니다.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

두 단언 모두 `left`, `right` 순서로 각각 한 번씩 평가한 뒤 `left == right`와 동일한
동등 비교를 수행합니다. `assert_eq`는 두 값이 다를 때 패닉을 발생시키고, `assert_ne`는
두 값이 같을 때 패닉을 발생시킵니다. 세 번째 `Text` 인자를 전달하면 기본 실패 메시지를
재정의할 수 있습니다.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

디버그 빌드에서는 `assert`와 동일하게 동작하며, **릴리스 빌드(`verum build --release`)에서는
완전히 제거됩니다**. 디버그 단언이 비활성화되면 조건식 자체도 평가되지 않습니다.
핫 패스(hot path)에서 비용이 큰 불변식 검사를 수행할 때 사용하십시오.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

`core.base.panic` 모듈(`core.prelude`에서 다시 내보냄)은 `debug_assert_eq`,
`debug_assert_ne`, `assert_some`, `assert_none`, `assert_ok`, `assert_err`,
`assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`,
`assert_panics`, `catch_unwind`, `catch_unwind_async`, `resume_unwind` 및
`unsafe fn unreachable_unchecked`도 제공합니다.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

컴파일 타임에 `condition`을 평가합니다(리터럴, 산술 연산, 비교, `offset_of(T, field)`,
그리고 `T.size`, `T.alignment`, `T.stride` 같은 타입 속성을 폴딩합니다).
성공 시 런타임 코드를 생성하지 않으며, 조건이 `false`이거나 컴파일 타임에 폴딩할 수
없으면 컴파일에 실패합니다.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## 제어 흐름 {#control-flow}

제어 흐름 내장 함수는 **never 타입(`!`)**을 반환하며 `Divergent` 계산 속성을
가집니다. 컴파일러는 호출 이후에 오는 모든 코드를 도달 불가능(unreachable)한 것으로
처리합니다.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

오류 메시지(필요한 경우 `f"..."`로 서식 지정)와 함께 현재 태스크 또는 프로세스를
종료합니다. 스택 풀기(unwinding)가 활성화된 호스티드 런타임에서는 패닉이 둘러싼
`nursery` 또는 `catch_unwind` 경계까지 전파됩니다. 베어메탈(bare-metal) 구성
(`@cfg(runtime = "embedded")` 또는 `@cfg(runtime = "no_runtime")`)에서는 `panic`이
임베디드 패닉 핸들러를 호출하거나 중단(abort)합니다.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

프로그램 불변식상 실행될 수 없음을 보장하는 분기를 표시하며, 런타임에 도달하면 패닉을
발생시킵니다.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

`"not implemented"`(또는 전달된 메시지)와 함께 패닉을 발생시킵니다. 의도적으로
구현을 남겨 둔 프로토콜이나 인터페이스 스텁에 사용합니다.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

기본 메시지 `"not yet implemented"`(또는 전달된 메시지)와 함께 패닉을 발생시킵니다.
개발 중에 미완성 분기의 자리표시자로 사용하며, `verum lint`가 남아 있는 `todo()` 호출을
표시해 줍니다.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## 비동기 기본 연산 {#async-primitives}

비동기 콤비네이터에는 비동기 실행 컨텍스트가 필요합니다.
[비동기 및 동시성](/ko/docs/language/async-concurrency)을 참조하십시오. 문법은
여섯 개의 내장 비동기 이름(`join`, `try_join`, `join_all`, `select_any`, `ready`,
`pin`)을 정의하며, 이는 컴파일러와 `core.async` / `core.base.memory`에서 지원됩니다.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// 컴파일러 내장 함수는 2개 이상의 Future를 지원하며, core.async는 join3, join4, join_all도 내보냅니다(join5는 core.async.select에 있습니다).
```

`join(...)`은 컴파일러가 처리하는 **가변 인자(variadic)** 내장 함수로, 두 개 이상의
Future를 받아 동시에 폴링한 뒤 모든 Future가 완료되면 그에 맞는 항수(arity)를 가진
출력값 튜플로 귀결됩니다(`core.async`에서 다시 내보내는 고정 항수 도우미인 `join3`과
`join4`, 그리고 `core.async.select`의 `join5`와는 구별됩니다).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

`join`과 유사하지만, 첫 번째 `Result.Err`에서 즉시 단락(short-circuit)됩니다.
`core.async.select`는 `try_join3`와 `try_join_all`도 제공합니다.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

동일한 타입의 Future들로 이루어진 동적 리스트를 동시에 실행하고, 입력 순서대로
결과를 `List<T>`로 반환합니다.

### `select_any` / `select_all` {#selectany-selectall}

문법에서 `select_any`는 동적 경합(race) 호출 이름으로 예약되어 있습니다. `core.async`에서는
Future 리스트에 대한 동적 경합을 `select_all`이 제공합니다(두 Future를 위한 `select_either`와
`race`, 그리고 이질적인 분기를 위한 내장 `select { ... }` 표현식도 함께 제공됩니다).

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>`는 `{ value, index, remaining }`을 반환하며, 여기서 `remaining`은
아직 완료되지 않은 Future들을 보관합니다. 빈 리스트를 전달하면 `Result.Err(SelectError.EmptyInput)`이
반환됩니다.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

동기 값을 첫 번째 폴링에서 즉시 귀결되는 `Future<Output = T>`로 감쌉니다
(`core.async`에서 내보냄).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// core.base.memory의 프렐류드(prelude) 타입:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

자기 참조(self-referential) Future와 제너레이터를 안전하게 폴링할 수 있도록 값을
고정된 주소에 핀(pin)합니다. `Pin<T>`는 `core.base.memory`(`core.prelude`에 포함)에
정의되어 있으며, `Pin.new(value)`로 핀된 값을 생성합니다.

---


## 원시 타입 및 프렐류드 {#primitive-types-and-prelude}

### 문법 원시 타입 {#grammar-primitive-types}

문법(`grammar/verum.ebnf`)과 파서는 다음 내장 타입들을 직접 정의합니다.

| 타입 | 의미 |
|---|---|
| `Int` | 기본 64비트 부호 있는 정수(`Int64`). |
| `Float` | 기본 64비트 IEEE 754 부동소수점 수(`Float64`). |
| `Bool` | 불리언(`true` / `false`). |
| `Char` | 유니코드 스칼라 값(`'a'`, `'λ'`). |
| `Text` | 소유된 UTF-8 의미론적 텍스트 타입. |
| `()` | 유닛 타입(단일 값 `()`). |
| `!` | Never / 바닥(bottom) 타입(발산 표현식; 모든 타입의 서브타입). |
| `unknown` | 최상위(top) 타입(모든 타입의 슈퍼타입; `is` 또는 `match`를 통한 타입 좁히기 필요). |
| `Interval` | 끝점 `i0`과 `i1`을 갖는 입방체 구간(cubical interval) 타입. |
| `Prop` | 증명 무관(proof-irrelevant) 명제의 우주(`Prop : Type(1)`). |

### 고정 너비 수치 타입(`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

`Int`와 `Float` 외에도 `core.base.primitives`(`core.prelude`에 포함)는 명시적 너비를
가진 정수 및 부동소수점 타입을 제공합니다.

- **부호 있는 정수**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **부호 없는 정수**: `UInt8` (`Byte`로 별칭 지정), `UInt16`, `UInt32`, `UInt64`, `UInt128`, `USize`
- **IEEE 754 부동소수점**: `Float32`, `Float64`

### 엄선된 프렐류드(`core/mod.vr`의 `core.prelude`) {#curated-prelude-core-prelude-in-core-mod-vr}

모든 Verum 모듈은 `core.prelude`를 자동으로 마운트하며, 여기에는 언어 자체가 의존하는
이름들만 포함됩니다.

- **핵심 캐리어**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`),
  `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **의미론적 컬렉션 및 텍스트**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **메모리 및 셀**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`, `drop`
- **핵심 프로토콜 및 반복**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`,
  `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`,
  `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`,
  `range_inclusive`
- **패닉 및 단언 도우미**: `panic`, `abort`, `exit`, `assert`,
  `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

그 외의 모든 기능(파일시스템 I/O, 동기화 기본 연산, 수학, 네트워킹, 시간, 표준 컨텍스트)은
`mount`를 통해 명시적으로 마운트합니다.

---

## 시간 및 시스템 내장 연산 {#time-system-intrinsics}

`core.intrinsics.runtime.time`에 선언되어 있습니다(`core.intrinsics`에서 다시 내보냄).
필요한 곳에서 명시적으로 마운트하십시오.

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

이들은 Linux(VDSO `clock_gettime`), macOS(`libSystem` `mach_absolute_time` / `gettimeofday`),
Windows(`kernel32` `QueryPerformanceCounter` / `GetSystemTimeAsFileTime`)에서
libc 비의존(no-libc) 방식으로 OS 클록 기본 연산으로 직접 로어링(lowering)됩니다.

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

단조 증가하는 불투명(opaque) 클록으로부터 얻은 나노초입니다. 벽시계 조정(NTP 단계,
일광 절약 시간제)의 영향을 받지 않으므로 경과 시간 차이를 측정할 때만 사용하십시오.

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Unix 에포크(`1970-01-01T00:00:00Z` UTC) 이후의 나노초입니다. 타임스탬프와 로그에
사용하십시오. 벽시계는 뒤로 점프할 수 있으므로 시간 간격 측정에는 사용하지 마십시오.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Unix 에포크 이후의 정수 초입니다. 주의 사항은 `realtime_nanos`와 같습니다.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

OS가 보고하는 논리 CPU 수입니다. 워커 풀 크기를 정할 때 유용합니다.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

최소 요청된 기간 동안 현재 OS 스레드를 차단(block)합니다. `async` 함수 내부에서는
실행기 스레드가 차단되지 않도록 `core.async.timer`의 취소 가능한 타이머
(`sleep_ms(...).await` / `sleep(...).await`)를 우선 사용하십시오.

---

## 포맷 문자열(`f"..."`) {#format-strings-f}

Verum은 `{expr}` 보간이 직접 파싱되고 타입 검사되는 일급 포맷 리터럴 `f"..."`
(및 원시 멀티라인 `f"""..."""`)을 제공합니다. 전체 리터럴 구문은
[태그 리터럴](/ko/docs/language/tagged-literals)을 참조하십시오.

포맷 명세는 `{...}` 내부의 콜론 뒤에 작성합니다.

```verum
f"{value:04}"                 // 너비 4에 맞춰 0으로 채움
f"{price:.2}"                 // 소수점 이하 2자리
f"{p:>10}"                    // 오른쪽 정렬, 너비 10
f"{msg:^.20}"                 // 가운데 정렬, 20자로 자름
f"{bytes:#x}"                 // 0x 접두사가 붙은 16진수
f"{value:?}"                  // 디버그 형식
```

포맷 명세 미니 언어:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## 매크로 없는 언어 구문 {#macro-less-language-constructs}

다른 언어에서는 매크로로 구현되는 여러 구문들이 Verum에서는 네이티브 문법 형식이나
`@` 접두사 컴파일 타임 함수로 제공됩니다.

| 용도 | Verum 구문 | 종류 |
|---|---|---|
| 포맷된 문자열 | `f"x = {x}, y = {y}"` | 포맷 문자열 리터럴 |
| 패턴 술어 | `value is Some(x)` | `is` 비교 표현식 |
| 비동기 다중화 | `select { a = f1.await => ..., b = f2.await => ... }` | `select` 표현식 |
| 구조적 동시성 | `nursery { spawn task_a(); spawn task_b(); }` | `nursery` 표현식 |
| 배열 / 컬렉션 리터럴 | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | 리터럴 및 생성자 |
| 컴파일 타임 메타 함수 | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | `@` 접두사 메타 함수(`verum_ast::meta_fn::REGISTRY`) |
| 컴파일 타임 레이아웃 및 식별 속성 | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | 타입 속성 |

표현식 위치의 `@name(...)` 호출은 `verum_ast::meta_fn::REGISTRY`(및 열려 있는
`@builtin_*` 네임스페이스)를 기준으로 검증됩니다. `Status::Unimplemented`인 예약된
리플렉션 이름(`@type_name`, `@type_fields`, `@type_of`, `@size_of` 등)은 조용히 `nil`을
반환하는 대신 `E0442`로 거부되므로, 대신 타입 속성(`T.name`, `T.size`, `T.alignment`,
`T.id`)을 사용하십시오.

---

## 참고 항목 {#see-also}

- **[메타 함수](/ko/docs/reference/meta-functions)** — `@` 접두사 컴파일 타임 대응 기능
  (`@const`, `@cfg`, `@stringify`, `@concat`, `@file`, `@line`) 및 전체 `meta_fn::REGISTRY` 상태 표.
- **[비동기 및 동시성](/ko/docs/language/async-concurrency)** — `select`, `nursery`, `spawn`, 및 `core.async`.
- **[태그 리터럴](/ko/docs/language/tagged-literals)** — `f"..."` 및 태그된 리터럴(`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[문법 (EBNF)](/ko/docs/reference/grammar-ebnf)** — 전체 구문 명세.
