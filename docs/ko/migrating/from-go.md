---
sidebar_position: 3
title: Go에서 전환하기
description: Go 개발자를 위한 Verum 관용 표현 대응 가이드.
locale: "ko"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/ko/docs/migrating/from-go"
---

# Go에서 마이그레이션 {#migrating-from-go}

Go와 Verum은 작은 코어와 명시적인 의존성을 지향한다는 공통점이 있습니다.
Verum은 타입 시스템 축에서 한 걸음 더 나아갑니다(제네릭은 일급 시민이고, 합 타입은 언어 차원에서 지원되며, 오류는 값이면서도 더 안전하게 다룰 수 있습니다).

:::tip{title="Go 개발자가 가장 먼저 마주치는 5가지 컴파일러 오류"}
1. **문자열 리터럴과 `&Text` (`E400`):** `"hello"`는 `Text` 타입입니다. 함수가 `&Text`를 기대할 때는 `&"hello"`를 전달하십시오.
2. **암묵적인 제로 값이나 `nil` 없음:** 모든 레코드 필드는 명시적으로 초기화해야 하며, 값이 없을 수 있는 경우는 `Maybe<T>`(`Maybe.Some(v)` / `Maybe.None`)로 모델링하십시오.
3. **예약된 짧은 단어 (`E071`):** `view`, `checked`, `is`, `match` 같은 이름은 지역 변수 식별자로 사용할 수 없습니다.
4. **명시적인 오류 및 의존성 시그니처:** `Result<T, E>`에서 `?`로 오류를 전파하고, 숨겨진 전역 변수 대신 `using [Logger, Database]`를 통해 런타임 의존성을 선언하십시오.
5. **테스팅 및 검증:** `@test` 함수는 `tests/*.vr`(`verum test`)에 작성하고, 정제 조건과 계약 절을 증명하려면 `verum verify`를 실행하십시오.
:::

## 빠른 시작 {#quick-start}

이 예제를 실행하여 Verum의 합 타입, `Result<T, E>`, 완전한(exhaustive) `match`를 Go의 `(T, error)` 반환 방식과 비교해 보십시오:

```verum
/// Sum types, `Result`, and pattern matching replacing Go's `(T, error)` pairs and sentinel errors.
type ParseErr is Empty | OutOfRange(Int);

fn validate_port(port: Int) -> Result<Int, ParseErr> {
    if port == 0 {
        return Result.Err(ParseErr.Empty);
    }
    if port < 1 || port > 65535 {
        return Result.Err(ParseErr.OutOfRange(port));
    }
    Result.Ok(port)
}

fn main() {
    let ok = validate_port(8080);
    let bad = validate_port(70000);
    assert(bad is Result.Err(ParseErr.OutOfRange(70000)));
    match ok {
        Result.Ok(port) => {
            assert_eq(port, 8080);
            print(f"validated port={port}");
        }
        Result.Err(_) => panic("unexpected error"),
    }
}
```

## 빠른 참조 {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (이름 있는 타입) | `type MyInt is (Int);` (뉴타입) |
| `[]T`, 슬라이스 | `List<T>` — 동적 배열; `&[T]` 대여된 슬라이스 |
| `[N]T`, 배열 | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (버퍼링됨) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (버퍼링 없음) | 가장 가까운 형태는 `bounded<T>(1)` — 용량은 양수여야 합니다 |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (키워드 표현식) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | `nursery`를 통한 태스크 취소 |
| `defer` | `defer` (동일); 오류 전용 정리를 위한 `errdefer` 추가 지원 |
| `panic` / `recover` | `try` 내부의 `panic` / `recover` 블록 |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | `?` 연산자 |
| `errors.Is` / `errors.As` | 오류 합 타입에 대한 패턴 매칭 |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | `f"..."` 포맷 리터럴 |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | 디렉터리 구조로 결정되는 모듈 경로 |
| `unsafe.Pointer` | `&unsafe T` 또는 `*const Byte` |

---

## 구조체와 인터페이스 {#structs-interfaces}

```go
// Go
type User struct {
    ID    int
    Name  string
    Email string
}

type Stringer interface {
    String() string
}

func (u User) String() string {
    return fmt.Sprintf("User(%d, %s)", u.ID, u.Name)
}
```

```verum
// Verum
type User is { id: Int, name: Text, email: Text };

type Stringer is protocol { fn to_string(&self) -> Text; };

implement Stringer for User {
    fn to_string(&self) -> Text {
        f"User({self.id}, {self.name})"
    }
}
```

**명시적 `implement`** — Verum은 메서드 집합의 형태만으로 인터페이스를 자동 충족하지 않습니다. 이를 통해 오타를 잡아내고, 의도를 문서화하며, 도구의 처리 속도를 획기적으로 높입니다.

---

## 합 타입(Go에 없는 기능) {#sum-types-the-thing-go-lacks}

Go에서는 인터페이스나 `interface{}` 페이로드를 사용해 태그드 유니온을 흉내 냅니다. Verum에서는 합 타입이 일급 시민입니다:

```verum
type Shape is
    | Circle { radius: Float }
    | Rectangle { w: Float, h: Float };

fn area(s: Shape) -> Float {
    match s {
        Shape.Circle { radius }     => 3.14 * radius * radius,
        Shape.Rectangle { w, h }    => w * h,
    }
}
```

매칭은 **망라적(exhaustive)**입니다 — 컴파일러는 모든 경우를 다루지 않은 `match`를 거부합니다.

---

## 고루틴 → 태스크 {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn`은 값을 하나 담는 버퍼링된 Go 채널과 비슷한 `JoinHandle<T>`를 반환하며, 이를 `.await`하여 결과 값과 패닉 정보를 모두 받을 수 있습니다.

### 구조화된 동시성 {#structured-concurrency}

이것이 가장 큰 개선점입니다. Go의 `go f()`는 실행 후 잊어버리는(fire-and-forget) 방식인 반면, Verum의 `nursery`는 태스크의 수명을 스코프 안으로 제한합니다:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ 보장됨: 이 시점에 도달하면 생성된 모든 태스크가 완료되어 있습니다.
}
```

번거로운 "컨텍스트 배관(context plumbing)"이 필요 없습니다 — 취소 신호는 `nursery` 스코프를 통해 자동으로 전파됩니다.

---

## 채널 {#channels}

```go
ch := make(chan int, 10)
go func() { ch <- 42 }()
val := <-ch
```

```verum
let (tx, mut rx) = bounded<Int>(10);
spawn { tx.send(42).unwrap(); };
let val = rx.recv().unwrap();
```

Go와 달리 블로킹 방식과 중단(suspending) 방식은 서로 다른 메서드입니다 — 암묵적으로 비동기 동작이 일어나지 않습니다. `send` / `recv`는 Go 채널 연산이 고루틴을 블로킹하는 것처럼 스레드를 블로킹하며, 대신 실행기(executor)에 제어권을 양보하는 형태는 `send_async(v).await`와 `recv_fut().await`입니다:

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

생성자 목록은 다음과 같습니다:

- MPSC — 용량 제한이 있는 `bounded<T>(N)`, 무제한인 `channel<T>()`. 둘 다 `(Sender<T>, Receiver<T>)`를 반환하며, `bounded_channel`과 `unbounded_channel`이 별칭으로 제공됩니다.
- 팬아웃(Fan-out) — `broadcast_channel<T>(N)`은 `(BroadcastSender<T>, BroadcastReceiver<T>)`를 반환하며, `tx.subscribe()`로 추가 수신자를 얻을 수 있습니다.
- 일회성(Single-use) — `oneshot<T>()`는 `(OneshotSender<T>, OneshotReceiver<T>)`를 반환합니다.

### `select` {#select}

```go
select {
case v := <-ch1: handle(v)
case v := <-ch2: handle(v)
case <-time.After(5 * time.Second): timeout()
}
```

```verum
select {
    v = rx1.recv_fut().await => handle(v),
    v = rx2.recv_fut().await => handle(v),
    _ = sleep(5.secs()).await => timeout(),
}
```

---

## 값으로서의 오류 {#errors-are-values}

`err != nil` 검사는 필요 없습니다. `Result<T, E>`를 사용하십시오:

```go
// Go
file, err := os.Open(path)
if err != nil {
    return err
}
defer file.Close()
```

```verum
// Verum
let file = File.open(path)?;
// file은 스코프가 끝날 때 자동으로 드롭되며(이때 닫힙니다).
```

`?` 연산자가 오류 전파를 처리합니다. 오류 발생 여부와 관계없이 리소스를 정리하려면 `defer`를 사용하고, 오류가 발생했을 때만 정리하려면 `errdefer`를 사용하십시오.

---

## 오류 타입 {#error-types}

```go
// Go: 문자열 기반 또는 타입 스위치
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: 오류 합 타입에 대한 매칭
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## 제네릭 {#generics}

Go 제네릭(1.18 이상)은 Verum과 상당히 비슷합니다. 차이점은 다음과 같습니다:

- 바운드 문법: `T Comparable` → `T: Eq + Ord`.
- 부정 바운드(Negative bounds): `T: Send + !Sync` — Go에는 이에 해당하는 기능이 없습니다.
- 고차 타입(Higher-kinded): `<F<_>: Functor>` — Go에는 이에 해당하는 기능이 없습니다.
- 연관 타입(Associated types): Verum에서는 일급 기능입니다.

---

## 패키지 {#packages}

| Go | Verum |
|---|---|
| `package foo` | 암묵적 — 디렉터리 구조에 의해 결정 |
| `import "foo/bar"` | `mount foo.bar` |
| `init()` 함수 | `main()`에서 호출하는 명시적 초기화 함수(또는 지연 초기화 `OnceLock<T>`) |
| `go.mod` | `Verum.toml` (`verum.toml`도 허용) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / `verum build` 시 락파일 해석 |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Cog(Verum의 패키지)는 고아 규칙(orphan rule)을 따릅니다. 구현은 해당 프로토콜이나 구현 대상 타입 중 하나를 정의하는 cog 안에 있어야 합니다. 서로 다른 cog를 연결할 때는 뉴타입 래퍼를 사용하십시오. 기본 `strict` 일관성(coherence) 모드에서는 `@specialize` 없는 중첩 구현이 `error<E405>`로 거부되며, 중첩되지 않는 고아 구현은 현재 `[coherence]` 경고를 발생시킵니다.

---

## `nil` 없음 {#no-nil}

`nil`은 존재하지 않습니다. 선택적 값에는 `Maybe<T>`를 사용하십시오:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

구조적으로 `nil` 포인터 역참조가 원천 차단됩니다.

---

## 성능 {#performance}

- **CBGR(권한 기반 세대 참조) 참조(설계 예산 < 15 ns, 일반적으로 검사당 한 자릿수 나노초 초반)**는 대략 Go의 배열 경계 검사 비용과 비슷한 수준이며, 참조 카운트 증가보다 훨씬 저렴합니다. 이스케이프 분석은 `&checked T`로 승격할 수 있는 참조에 대해서는 이 검사 자체를 완전히 제거합니다.
- **LLVM 기반 네이티브 바이너리**는 공격적인 최적화를 수행하며, 네이티브 C 수준의 성능(parity)을 목표로 합니다.
- **GC 없음.** 메모리 관리는 RAII + CBGR로 이루어지므로 GC 일시 정지(pause)가 없습니다.
- **`Mutex<T>`는 OS 기반(futex)입니다**: `core.sync.mutex.Mutex<T>`는 경합 시 OS 스레드를 블로킹하며, 경합이 없을 때의 오버헤드가 낮고 바쁜 대기(busy-spinning)를 하지 않습니다. `.await` 지점을 가로질러 `Mutex<T>` 가드를 보유하지 말고, 논블로킹 태스크 조정에는 비동기 채널(`bounded<T>` / `channel<T>`)을 사용하십시오.

---

## 도구 {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | CBGR, `&mut` 배타성, `Send`/`Sync`를 통한 정적 데이터 경합 방지 (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (린터 모음) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (컴파일러 단계별 소요 시간 및 정적 CBGR 비용 모델) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (내장) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (함수 카운터를 계측함; 파일 내보내기는 아직 미구현) |
| `delve` (디버거) | `verum dap` (DAP 서버) |

---

## 테스팅 {#testing}

Verum의 테스팅 기본 요소는 명명 규칙이 아니라 어트리뷰트에 있습니다:

```go
// Go
package mypkg

import "testing"

func TestAddCommutes(t *testing.T) {
    if 1+2 != 2+1 { t.Errorf("not commutative") }
}

func BenchmarkParse(b *testing.B) {
    for i := 0; i < b.N; i++ { Parse("foo") }
}
```

```verum
// Verum
@test
fn add_commutes() {
    assert_eq(1 + 2, 2 + 1);
}

@bench
fn parse_short() {
    let mut n: Int = 0;
    while n < 10_000 {
        let _ = parse(&"foo");
        n = n + 1;
    }
}
```

속성 기반 테스트(Property test)는 일급 기능입니다 — `testing/quick` 보일러플레이트나 `gopter` 임포트가 필요 없습니다:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

주목할 만한 차이점은 다음과 같습니다:

- **`t *testing.T` 매개변수 없음** — 단언문(assertion)이 패닉을 일으키면 러너가 이를 포착합니다. `testing.T` 형태가 아니라 libtest 형태의 모델입니다.
- **테이블 기반 루프 대신 `@test_case(args…)`** — 각 행이 개별 테스트 항목(`name[0]`, `name[1]`, …)이 되므로 실패 시 정확한 케이스를 지목합니다.
- **테스트는 프로덕션 코드 옆에 `_test.go` 접미사로 두지 않고 `tests/` 아래에 둡니다.**
- **CI 출력**: `verum test --format junit | tap | sarif | json`이 기본 내장되어 있습니다. `gotestsum` 같은 별도 어댑터가 필요 없습니다.

전체 레퍼런스는 **[도구 → 테스팅](/ko/docs/tooling/testing)**에서 확인할 수 있으며, **[튜토리얼 → 테스팅 워크스루](/ko/docs/tutorials/testing-walkthrough)**는 Go 개발자가 기대할 만한 테스트 주도 개발 루프를 단계별로 안내합니다.

---

## 처음 마주하는 흔한 어려움 {#common-first-pain-points}

1. **"왜 덕 타이핑이 아니라 프로토콜을 사용하나요?"** — 명시적인 `implement` 블록은 의도를 분명히 드러내고 오타를 사전에 잡아냅니다.
2. **"`context.Context`는 어디 있나요?"** — Verum의 컨텍스트 시스템을 사용하십시오: 시그니처에는 `using [Logger, Database, Clock]`을 쓰고, 호출자 측에서 `provide`를 제공합니다. 별도 배관 작업이 필요 없습니다.
3. **"두 번째 반환값으로서의 `error`는 어디 있나요?"** — `Result<T, E>`가 단일 반환값이며, `?`가 오류 전달을 담당합니다.
4. **"왜 `Sender<T>`를 복제할 수 있나요?"** — Verum 채널은 MPSC(다중 생산자, 단일 소비자) 방식입니다. 송신자는 복제하고 수신자는 하나만 유지합니다. Go 채널은 기본적으로 MPMC입니다(설계 트레이드오프가 다릅니다).

---

## 관련 문서 {#see-also}

- **[언어 둘러보기](/ko/docs/getting-started/tour)**
- **[정제 타입](/ko/docs/language/refinement-types)** — 도메인 모델링을 대신 수행해 주는 타입.
- **[구조화된 동시성](/ko/docs/language/async-concurrency#nursery-structured-concurrency)** — Go가 실험적 제안으로 추가하려는 기능을 Verum은 이미 갖추고 있습니다.
