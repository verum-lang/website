---
sidebar_position: 1
title: "컨텍스트 (context)"
description: "스코프, 프로바이더, 레이어, 10가지 표준 컨텍스트, 비동기 전파 — using / provide의 런타임 측면을 다룹니다."
status: partial
status_detail: "인터프리터 적합성은 core.context.{scope,error,provider,random,standard,mod}를 포괄하며(선택된 provider 및 mod 사례는 이중 티어로 검증됨), 레이어 합성은 컴파일러에서 로어링되어 언어 적합성 스위트에서 테스트됩니다."
locale: "ko"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/ko/docs/stdlib/context"
---

# `core.context` — 의존성 주입 프리미티브 {#core-context-dependency-injection-primitives}

언어 수준의 컨텍스트 시스템의 런타임 측면입니다. 사용자는 `using [...]`과 `provide ... = ... in { ... }`을 통해 상호작용하며, 여기에 있는 타입들은 컴파일러가 해당 구문을 로어링(lowering)하는 대상이자 프로바이더, 레이어 및 스코프를 구축하기 위한 타입 지정 API입니다.

우산(umbrella) 모듈(`core.context`, Ring 3)은 스코프, 프로바이더, 컨텍스트 오류 및 표준 컨텍스트 타입을 다시 내보냅니다. 레이어 합성은 컴파일러가 처리합니다.

### 링 계층화: Ring 0.5 대 Ring 3 {#ring-layering-ring-0-5-vs-ring-3}

표준 라이브러리는 의존성이 없는 `Random` 계약을 나머지 표준 컨텍스트와 분리하여, 하위 링 모듈이 상위 링에 대한 의존성을 만들지 않고도 무작위성을 요구할 수 있도록 합니다:

| 모듈 | 링 | 의존성 | 내용 |
|---|---|---|---|
| `core.context.random` | **Ring 0.5 (`contract`)** | 기초 타입만 포함 (`Int`, `Float`, `Bool`, `List<Byte>`) | `Random` 컨텍스트 계약. `core.math` 같은 Ring 2 모듈이 `using [Random]`을 선언할 수 있게 합니다. |
| `core.context` / `core.context.standard` | **Ring 3 (`runtime`)** | `core.time`, `core.io`, `core.tracing`, `core.sys` | `Scope`, `ContextScope`, `ContextError`, `Provider<T>`, `LazyProvider<T>`, `ScopedProvider<T>`, 9가지 플랫폼 인식 표준 컨텍스트, 그리고 `core.context.random`에서 가져온 `Random`의 재내보내기. |

사용자용 가이드는 **[언어 → 컨텍스트 시스템](/ko/docs/language/context-system)**을 참조하시기 바랍니다. 컴파일 타임 메타 컨텍스트는 **[stdlib → meta](/ko/docs/stdlib/meta)**를 참조하시기 바랍니다.

## 모듈 상태 {#module-status}

컨텍스트 지원은 부분적(partial)입니다. 스코프가 지정된 콜백은 동기적으로 실행됩니다. 컴파일러는 콜백 본문 내의 모든 호출과 정리(cleanup) 작업이 일시 중단(suspending) 없이 완료됨을 입증할 수 없는 경우 해당 콜백을 거부할 수 있습니다. 여기에는 일부 오류 보고 경로도 포함됩니다.

컴파일러가 쓰기(write) 이후 저장된 참조의 수명(lifetime)을 입증할 수 없는 경우 프로바이더 역시 거부될 수 있습니다. `get_ref()`를 통한 읽기는 현재 캐시된 값의 수명 내로 유지하시기 바랍니다.

## 빠른 시작 {#quick-start}

```verum
mount core.context.scope.{Scope, ContextScope};
mount core.context.error.ContextError;
mount core.context.provider.Provider;
mount core.context.standard.ContextLogLevel;

fn main() {
    assert(Scope.Request.can_depend_on(Scope.Singleton));
    assert(!Scope.Singleton.can_depend_on(Scope.Request));

    let root = ContextScope.root();
    assert_eq(root.current_depth(), 0);
    let nested = root.enter();
    assert_eq(nested.current_depth(), 1);

    let mut provider = Provider.of(42);
    assert_eq(provider.get(), 42);
    assert_eq(ContextLogLevel.from_severity(ContextLogLevel.Warn.severity()), Maybe.Some(ContextLogLevel.Warn));

    let err = ContextError.NotFound { context_name: "Database" };
    assert(err is ContextError.NotFound { .. });
    print("context quick start ok\n");
}
```

## 두 가지 수준의 DI {#two-levels-of-di}

| 수준 | 해석 시점 | 오버헤드 | 사용 사례 |
|---|---|---|---|
| **정적** (`@injectable` / `inject`) | 컴파일 타임 | 0 ns | 싱글턴, 잘 알려진 백엔드 |
| **동적** (`context Name` / `provide` / `using`) | 태스크 로컬 슬롯 | ~2–30 ns | 요청 스코프, 지연 바인딩, 테스트 모킹 가능 |

### 정적 DI 대 동적 DI 선택하기 {#choosing-di-mode}

- 테스트에서 페이크/목(fake/mock)으로 교체하거나, 상태가 요청/태스크 단위로 스코프가 지정되거나, 라이브러리 코드가 구체적 구현과 분리되어 있어야 할 때는 **동적 `context` + `using [...]` + `provide`**를 사용하십시오.
- 요청별 대체보다 컴파일 타임 해석과 0 ns 오버헤드가 더 중요한 프로세스 전역 싱글턴(연결 풀, 설정 스냅샷, 메트릭 레지스트리)에는 **정적 `@injectable` + `inject`**를 사용하십시오.
- `using [...]` 하부의 스레드 로컬 / 태스크 슬롯 메커니즘은 [`core.runtime.ctx_bridge`](./runtime.md)를 참조하십시오.

### 정적 — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — 컴파일 타임에 해석됨
}
```

### 동적 — `provide` / `using` {#dynamic-provide-using}

```verum
context protocol AppLogger {
    fn info(&self, msg: Text);
}

context protocol AppDatabase {
    fn query(&self, sql: Text) -> Result<Text, Text>;
}

type ConsoleLogger is {};
implement AppLogger for ConsoleLogger {
    fn info(&self, msg: Text) { print(f"[info] {msg}"); }
}

type MemoryDb is {};
implement AppDatabase for MemoryDb {
    fn query(&self, sql: Text) -> Result<Text, Text> { Result.Ok(sql) }
}

type Request is { path: Text };

fn handle(req: Request) -> Result<Text, Text> using [AppLogger, AppDatabase] {
    AppLogger.info(f"handling {req.path}");
    AppDatabase.query("SELECT 1")
}

fn main() {
    provide AppLogger = ConsoleLogger {},
            AppDatabase = MemoryDb {} {
        let res = handle(Request { path: "/health" });
        assert(res is Result.Ok(_));
    }
}
```

---

## 스코프 (`scope.vr`) {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // 프로그램당 하나의 인스턴스
    | Request       // 태스크 트리당 하나의 인스턴스
    | Transient;    // 주입 지점마다 새 인스턴스
```

### 스코프 계층 규칙 {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>가장 긴 수명 · 프로그램당 하나</i>"]
    R["<b>Request</b><br/><i>태스크 트리당 하나</i>"]
    T["<b>Transient</b><br/><i>주입 지점마다 새로 생성</i>"]
    S --> R --> T
```

스코프는 자신과 같거나 더 긴 수명을 가진 스코프에만 의존할 수 있습니다.

| 의존하는 스코프 | 의존 가능한 대상 |
|-----------------|---------------|
| `Singleton` | `Singleton`만 가능 |
| `Request` | `Singleton`, `Request` |
| `Transient` | 모두 가능 |

이를 위반하면 컴파일 타임 오류가 발생합니다. 위의 `ScopeViolation`은 컴파일러 진단 코드와는 별개인 런타임 `ContextError` 배리언트입니다.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// `provide ... in { ... }` 어휘적 중첩을 위한 런타임 깊이 추적 레코드입니다.
// `root()`는 깊이 0이며, `enter()`는 depth+1인 새 스코프를 반환합니다
// (수신자를 변경하지 않습니다).
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // depth 0, parent 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // 부모 깊이 (LIFO 정리용)
}
```

---

## 오류 타입 (`error.vr`) {#error-type-error-vr}

다섯 가지 배리언트는 공개 필드를 가집니다. 오류 설명을 얻으려면 `message()`를 호출하시기 바랍니다. `ContextError`는 `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError`는 **런타임** 오류 타입입니다(컨텍스트를 해석하거나 제공할 수 없을 때 반환/전파됩니다).

| 배리언트 | 발생 시점 |
|---|---|
| `NotFound` | 현재 환경에 컨텍스트가 존재하지 않을 때 |
| `NotProvided` | `using [X]`가 선언되었으나 이 호출까지 `provide X`가 도달하지 않았을 때 |
| `TypeMismatch` | 제공된 값의 타입이 선언된 컨텍스트 타입과 일치하지 않을 때 |
| `CircularDependency` | 프로바이더 간의 의존성 그래프에 순환이 있을 때 |
| `ScopeViolation` | 더 긴 수명의 스코프가 더 짧은 수명의 스코프에 의존할 때 |

이들은 정적 `@injectable` / `using` 분석에 대해 타입 검사기가(`crates/verum_types`에서) 발생시키는 **컴파일 타임** 진단 코드인 **E611**(직접) 및 **E609**(전이적) *부정 컨텍스트(negative-context)* `!Ctx` 위반, **E608**(제외된 컨텍스트가 사용됨), 그리고 **E808**(한 스코프 내에서 동일한 컨텍스트에 대한 중복 `provide`)과 구분됩니다. 이러한 코드의 권위는 `crates/verum_error/src/registry.rs`에 있습니다. 런타임 `ContextError` 배리언트와 이러한 컴파일 타임 코드 사이에는 1:1 매핑이 없으며, 서로 다른 계층에 존재합니다.

---

## 프로바이더 (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — 캐싱을 지원하는 지연 팩토리 {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // 팩토리로부터 생성
    fn of(value: T) -> Self;              // 미리 계산된 값으로부터 생성
    fn get(@noescape &mut self) -> T;     // 해석 (지연 실행, 결과 캐싱)
    fn get_ref(&mut self) -> &T;          // 복제 없이 해석 + 대여
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // 펑터 / 모나드 합성 (조급한 실행: self를 해석한 뒤 f 적용).
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — 호환성 별칭 {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>`는 `core.context.provider`와 우산 모듈 `core.context` 양쪽에서 재내보내는 `Provider<T>`의 공개 타입 별칭입니다. `Provider<T>`와 완전히 동일한 팩토리, 캐싱 및 재설정(reset) API를 제공합니다.

`reset()`은 프로바이더를 미해석 상태로 표시합니다. `Provider.new(factory)`의 경우 캐시된 값을 해제하고 다음 읽기 시 팩토리를 다시 호출합니다. `Provider.of(value)`의 경우 제공된 값을 유지하며 다음 읽기 시 다시 해석된 상태로 표시합니다. `get()`은 소유된 복제본(owned clone)을 반환합니다. `get_ref()`를 통해 대여된 값은 프로바이더가 재설정(reset)되기 전에 사용을 마쳐야 합니다.

`map` / `flat_map`은 **조급한(eager) 방식**으로 동작합니다. 즉 `self`를 해석(팩토리 실행)하고 즉시 `f`를 적용하여 이미 해석된 `Provider<U>`를 반환합니다. 파생된 프로바이더에 처음 접근할 때까지 `f`를 지연시키는 지연 배리언트는 환경을 포획하는 클로저(environment-capturing closures)가 필요하므로 사용할 수 없습니다.

### `ScopedProvider<T>` — 스코프 내에서 제공하고 정리하기 {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // body 실행 동안 값을 설치
    // 실패 가능한 본문: Result가 반환되기 전에 슬롯이 팝(pop)되므로
    // Ok와 Err 양쪽 모두에서 정리가 수행됩니다(`?`-전파에 안전).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

바인딩을 생성하려면 `ScopedProvider.new`를 사용합니다. 중첩된 실행은 동일한 슬롯에서 바깥쪽 값을 일시적으로 가립니다(shadow). 콜백이 반환되거나, 오류를 생성하거나, 스택 풀기(unwind)를 수행하면 부모 값이 다시 보이게 됩니다. 슬롯 브리지는 머신 워드(machine word)를 전달합니다. 정수 페이로드를 사용하고 각 값을 제공할 때 사용한 타입으로 조회하시기 바랍니다. 이 인터페이스를 통한 일반적인 객체 소유권 이전은 지원되지 않습니다.

### 런타임 접근자 {#runtime-accessors}

이는 컴파일러가 `using [Logger]` 내부의 `Logger.info(...)` 같은 호출에 대해 방출하는 코드입니다.

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // O(1) 슬롯 읽기, ~2 ns
has_context(slot_id: Int) -> Bool
```

언어의 컨텍스트 브리지는 런타임 슬롯을 사용합니다. `core.runtime.env.CapabilityContext`를 명시적으로 구성하는 애플리케이션은 자체 바인딩 테이블을 가집니다.

---

## `Layer` — 선언적 연결 (`layer.vr`) {#layer-declarative-wiring-layer-vr}

레이어는 모듈식 애플리케이션 조립을 위해 여러 `provide` 바인딩을 하나로 묶습니다. 컴파일러는 레이어 간 의존성을 해석하고 최적의 초기화 순서를 생성합니다.

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="레이어 이름은 애플리케이션의 것이고, 컨텍스트는 라이브러리의 것입니다"}
`core/context/standard.vr`은 아홉 개의 컨텍스트(`Logger`, `Database`, `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`)를 선언하며, `layer`는 실제 문법(`grammar/verum.ebnf`, `layer_def`)입니다. 예제에서 그 안에 바인딩하는 대상은 사용자가 직접 정의하는 것입니다. `QueryExecutor`, `Migrations`, `PrometheusMetrics`, `ConsoleLogger`는 `core/`에 존재하지 않으며, 레이어가 바로 사용자 고유의 타입 이름을 붙이는 곳입니다.

```verum
// core가 아닌 애플리케이션에서 선언한 타입입니다.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

`+`로 합성합니다(왼쪽에서 오른쪽 순서이며, 컴파일러가 의존성 순서를 해석하고 컴파일 타임에 순환을 탐지합니다).

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // 의존성 순서대로 모든 `provide`를 확장
    run_server();
}
```

:::note{title="문서 전용 모듈"}
`core/context/layer.vr`은 **Verum 타입을 제공하지 않습니다** — `layer { … }`와 `layer A = B + C;`는 `crates/verum_compiler`에서 로어링되는 *컴파일러* 구문(문법 `layer_def` / `layer_expr`)입니다. 표준 라이브러리에는 런타임 `Layer.new().with_singleton(...).run(...)` 빌더 타입이 없으며, 값 수준의 `Layer` 빌더는 현재 제공되지 않습니다([`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer) 참조).
:::

---

## 10가지 표준 컨텍스트 {#the-10-standard-contexts}

열 가지 모두 순수 주입 가능 컨텍스트(`self` 매개변수 없이 `public context Name { ... }` 형태로 선언되며, 이중 성격의 `context protocol` 선언과는 구별됨)로 선언되어 있습니다. 각 컨텍스트는 동일한 패턴을 따릅니다. `using [Name]`으로 선언하고 `provide Name = impl`로 제공합니다.

아홉 개는 `core/context/standard.vr`에 선언되어 있으며, `Random`은 `core/context/random.vr`에 있습니다.

### `Logger` — 구조적 로깅 (9개 메서드) {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel`은 컨텍스트 시스템의 로그 심각도(`Trace | Debug | Info | Warn | Error | Fatal`이며 `PartialEq`, `Eq`, `Ord`, `Clone`, `Copy`, `Debug` 및 `Display`를 구현)이며, `core.base.log.LogLevel`(`Fatal`이 없음)과는 구분됩니다. 이 중복은 의도적인 것으로, 대상과 배리언트 집합이 서로 다릅니다.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // severity()의 역함수
}
```

`from_severity`는 `0..=5` 범위에서 `severity()`와 왕복 변환이 성립하며(`from_severity(l.severity()) == Some(l)`), 범위를 벗어난 서수(ordinal)에 대해서는 `Maybe.None`을 반환합니다 — 레벨을 서수로 직렬화할 때(예: Prometheus 레이블) 유용합니다.

`ContextLogRecord`는 `Logger.log_record`를 위한 구조화된 메타데이터를 담고 있으며 `Debug`와 `Display`를 구현합니다:

| 필드 | 타입 | 설명 |
|---|---|---|
| `level` | `public level: ContextLogLevel` | 심각도 수준(`Trace`..`Fatal`). |
| `message` | `public message: Text` | 사람이 읽을 수 있는 로그 메시지. |
| `target` | `public target: Text` | 하위 시스템 또는 모듈 대상 레이블. |
| `timestamp` | `public timestamp: SystemTime` | 레코드의 벽시계 타임스탬프. |
| `fields` | `public fields: List<(Text, Text)>` | 로그 항목에 첨부된 정렬된 키-값 쌍. |

### `Database` — 관계형 접근 (6개 메서드) {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryRow`와 `QueryResult`는 표 형식의 쿼리 결과를 담습니다(둘 다 `Debug`와 `Display`를 구현합니다):

| 타입 | 멤버 | 시그니처 / 타입 | 설명 |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | 결과 순서의 컬럼 이름. |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | 셀 값(`Maybe.None`은 SQL `NULL`을 나타냄). |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | `column`과 일치하는 첫 번째 컬럼의 값을 대여하거나, 없거나 `NULL`인 경우 `Maybe.None`을 반환합니다. |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | `index` 위치의 값을 대여하거나, 범위를 벗어나거나 `NULL`인 경우 `Maybe.None`을 반환합니다. |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | `Database.query`가 반환한 구체화된(materialised) 행들. |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | 구문에 의해 변경된 행의 수. |

### `Auth` — 인증 및 권한 부여 (4개 메서드) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser`는 인증된 주체(principal)를 설명합니다(`Debug`와 `Display`를 구현합니다):

| 멤버 | 시그니처 / 타입 | 설명 |
|---|---|---|
| `id` | `public id: Text` | 안정적인 주체 식별자. |
| `name` | `public name: Text` | 인증된 사용자의 표시 이름. |
| `roles` | `public roles: List<Text>` | 할당된 인가 역할 목록. |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | `roles`에 `role`이 포함되어 있으면 `true`를 반환합니다. |

### `Config` — 애플리케이션 구성 (5개 메서드) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — 키-값 캐싱 (5개 메서드) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — 카운터, 게이지, 히스토그램 (5개 메서드) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — 분산 추적 (5개 메서드) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — 테스트 가능한 시간 (3개 메서드) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

모킹 가능합니다. 테스트에서는 `provide Clock = FakeClock.at(epoch())`를 사용하시기 바랍니다.

### `Random` — 테스트 가능한 무작위성 (5개 메서드, Ring 0.5) {#random-testable-randomness-5-methods-ring-0-5}

하위 링 수치 라이브러리가 `core.time`이나 `core.io`를 끌어들이지 않고도 `Random`에 의존할 수 있도록 `core.context.random`(Ring 0.5)에 정의되어 있으며, `core.context.standard`와 `core.context`에서 다시 내보냅니다.

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — 테스트 가능한 파일 연산 (8개 메서드) {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## 비동기 전파 규칙 {#async-propagation-rules}

태스크가 생성(spawn)되거나 일시 중단(suspend)될 때 컨텍스트 스택에는 어떤 일이 일어납니까?

| 이벤트 | 동작 |
|---|---|
| `spawn task` | 자식이 부모의 컨텍스트 스택을 복제합니다 |
| `.await` | 일시 중단 전반에 걸쳐 컨텍스트 스택이 보존됩니다 |
| 제너레이터 `yield` / 재개 | yield 시점에 스택이 스냅샷되고, 재개 시 복원됩니다 |
| 채널 `send` / `recv` | **전파되지 않음** — 채널은 데이터 파이프입니다 |
| `nursery { spawn ... }` | 각 자식이 nursery의 스택을 상속받습니다 |
| `provide X = v in { ... }` | 블록 동안 `v`가 설치되고, 종료 시 바인딩 해제됩니다 |

`runtime.ctx_bridge`에서 `env_ctx_get`, `env_ctx_set`, `env_ctx_end`를 통해 구현됩니다.

---

## 부정 및 변환된 컨텍스트 {#negative-and-transformed-contexts}

`using [...]`의 고급 형식입니다.

```verum
// 부정 — 이 스코프에서 IO를 명시적으로 금지합니다
fn pure_compute() using [!IO] { ... }

// 변환 — 권한을 감쇄(attenuate)합니다
fn audit() using [Database.readonly()] { ... }

// 조건부 — cfg 플래그가 설정된 경우에만 요청합니다
fn optionally_log() using [Logger if cfg.debug] { ... }

// 별칭 — 동일한 타입의 여러 컨텍스트를 사용합니다
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

부정 컨텍스트는 컴파일 타임에 강제됩니다. `using [!IO]`를 선언한 함수는 `using` 절에 `IO`가 포함된 어떤 함수도 전이적으로(transitively) 호출할 수 없습니다. 위반 시 **E611**(직접) 또는 **E609**(전이적) 오류가 발생합니다.

---

## CapabilityContext 내부 구조 {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext`는 번호가 매겨진 슬롯용 테이블 하나와 `TypeId`를 키로 하는 두 번째 테이블을 소유합니다. 각 엔트리는 타입 지정 `CapabilityLoan`을 대여합니다. 보유자와 원래 값은 모든 읽기 작업 동안 살아 있어야 합니다.

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### 포크 의미론 {#fork-semantics}

`parent.fork()`는 두 테이블을 모두 복사합니다. 자식에 대해 `provide(&loan)`을 호출하면 새 바인딩이 포함된 자식을 반환합니다. `get<T>()`는 타입 지정 동적 엔트리를 읽고, `get_slot<T>(slot)`은 `set_slot`으로 설치된 엔트리를 읽습니다. 요청된 타입이 일치하지 않으면 `Maybe.None`을 반환합니다. 부모는 자신의 바인딩을 그대로 유지합니다. [실습 예제](/ko/docs/stdlib/runtime#execution-environment-runtime-env)는 부모와 자식을 통해 서로 다른 두 할당량(quota)을 읽는 방법을 보여줍니다.

---

## 상호 참조 {#cross-references}

- **[언어 → 컨텍스트 시스템](/ko/docs/language/context-system)** — 사용자 수준 표면
- **[언어 → 컨텍스트 시스템 → 메타 컨텍스트](/ko/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — 컴파일 타임 미러
- **[Stdlib → meta](/ko/docs/stdlib/meta)** — 14가지 메타 권한 컨텍스트
- **[Stdlib → runtime](/ko/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`
- **[아키텍처 → 실행 환경](/ko/docs/architecture/execution-environment)** — 네 가지 기둥이 조합되는 방식
