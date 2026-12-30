---
sidebar_position: 1
title: base
description: "Verum 프렐류드 — Maybe, Result, Iterator, 연산자 프로토콜, panic, env, cell."
status: partial
status_detail: "core.base 하위 모듈 전반에서 인터프리터 적합성 스위트가 통과하며(INVENTORY.md에서 base/env 및 base/coercion은 complete로, 핵심 타입은 partial로 표시됨), 네이티브 AOT 동등성과 남은 iterator/data/display 경계 사례는 하위 모듈별로 계속 추적되고 있습니다."
locale: "ko"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/ko/docs/stdlib/base"
---

# `core.base` — 기초 타입과 프로토콜 {#core-base-foundational-types-and-protocols}

`core.base`는 기초 어휘, 연산자 및 기능 프로토콜, 순회 모델, 내부 가변성 셀, 스마트 포인터, 패닉/단언문 헬퍼, 환경 접근, 동적 JSON 데이터, 직렬화 계약, 로깅, 버전 관리, 패턴 매칭, 재시도 콤비네이터, 그리고 문자열 거리 알고리즘을 제공합니다.

### 핵심 프리미티브 선택하기 {#choosing-a-core-primitive}

| 요구 사항 | 타입 / 하위 모듈 | 이유 |
|---|---|---|
| 선택적 값 | `Maybe<T>` (`core.prelude`) | 널 포인터 없이 값의 존재(`Some(v)`) 또는 부재(`None`)를 명시적으로 표현 |
| 복구 가능한 오류 | `Result<T, E>` (`core.prelude`) | `?` 및 `try { ... } recover`를 통한 타입 지정 오류 전파 |
| 단일 소유 힙 박스 또는 공유 핸들 | `Heap<T>`, `Shared<T>`, `Weak<T>` (`core.prelude`) | 결정론적 힙 소유권 또는 참조 카운팅 기반 공유 |
| 단일 스레드 내부 가변성 | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>` (`core.prelude`) | 제어된 변경 또는 지연 단회 초기화 |
| 동적 JSON 값 트리 | `Data`, `parse_json`, `to_json` (`core.base.data`) | 스키마 없는 JSON 파싱, 생성 및 경로 순회 |
| 재시도, 로깅, semver, 글로브, 퍼지 매칭 | `core.base.{retry, log, semver, glob, string_distance}` | 필요할 때 명시적으로 마운트하는 Ring 2 유틸리티 |

## 빠른 시작 {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe, Result, Ordering, List, assert는 core.prelude에 포함됩니다.
    // core.base.semver 같은 상위 링 하위 모듈은 명시적으로 마운트합니다.
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### 다중 링(multi-ring) 레이아웃과 `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base`는 `core/rings.toml`의 네 개 의존성 링(ring)에 걸쳐 구성됩니다:

| 링 | 계층 | `core.base` 구성원 |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde` (의존성 없는 직렬화 프로토콜) |
| **1** | `platform` | `base.env` (프로세스 인자, 환경 변수, OS 질의) |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="core.prelude가 자동으로 임포트하는 항목"}
`core.prelude`(`core/mod.vr`에 인라인으로 정의됨)는 언어 포함 법칙(Language Inclusion Law)에 따라 **엄격히 선별**되며, `core.base.*` 디렉터리 전체를 글로브 임포트하는 것이 **아닙니다**. 문법, 타입 검사기, `@derive(...)`가 요구하는 항목만 자동으로 스코프에 가져옵니다: `maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, 핵심 `iterator` 프로토콜/범위/생성자(모든 어댑터 구조체 이름은 제외), `panic`, `memory`, `cell`, `primitives`, `coercion`, 그리고 각각의 Ring 0 정의 모듈에서 가져오는 `Text`, `List`, `Map`, `Set`입니다. Ring 0 외부의 하위 모듈(`base.serde`, `base.env`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`)은 사용 지점에서 명시적으로 마운트해야 합니다.
:::

### `Result` 및 `Maybe` 콤비네이터 치트 시트 {#result-maybe-cheat-sheet}

| 연산 | `Maybe<T>` | `Result<T, E>` | 용도 |
|---|---|---|---|
| 내부 값 변환 | `m.map(f)` | `r.map(f)` | `Some`/`Ok`에는 `f`를 적용하고 `None`/`Err`는 그대로 유지 |
| 오류 값 변환 | — | `r.map_err(f)` | 오류 타입 `E`를 `E2`로 변환 |
| 실패 가능한 단계 연쇄 | `m.and_then(f)` | `r.and_then(f)` | 또 다른 `Maybe`/`Result`를 반환하는 flat-map |
| 대체값으로 복구 | `m.or_else(f)` | `r.or_else(f)` | `None`/`Err`일 때 대체 `Maybe`/`Result` 계산 |
| 기본값으로 추출 | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | 패닉 없이 `T` 생성 |
| `Maybe` ↔ `Result` 브리지 | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | 부재 값과 타입 지정 오류 간 변환 |
| 조기 반환 전파 | `m?` | `r?` | `None` 또는 `Err(e)`를 둘러싼 함수로 전파 |
| 스코프 복구 | `match m { ... }` | `try { ... } recover \|e\| { ... }` | 블록 전반에서 구조화된 오류 처리 |

### 하위 모듈 색인 {#submodule-index}

| 파일 | 링 | 포함된 내용 |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering` (`Less`, `Equal`, `Greater`) |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | 연산자, 비교, 포매팅, 수치, 원자적 및 기능 프로토콜 (`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …) |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`, 지연 어댑터, 범위, 트랜스듀서(`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`, 원시 포인터 및 할당 헬퍼 |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | `Int`, `Float`, `Bool`, `Char`, `Byte` 및 크기 지정 정수/부동소수점 원시 타입의 고유 상수와 메서드 |
| `coercion.vr` | 0 | 단일화기(unifier) 강제 변환 마커 프로토콜 (`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`) |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | 프로세스 인자, 환경 변수 (`var`, `set_var`, `VarError`), 종료 상태, 플랫폼 질의, 표준 위치 |
| `data.vr` | 2 | `Data` 동적 JSON 유사 값 트리, `DataBuilder`, `DataError`, `parse_json`, `to_json` |
| `log.vr` | 2 | `LogLevel`, `Logger` 컨텍스트 프로토콜, `LogRecord`, `LogRecordBuilder`, `NullLogger`, `trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | 시맨틱 버저닝 2.0.0 `SemVer` 파서 및 우선순위 비교기 |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`, 프리릴리스 인식 범위 매칭 |
| `glob.vr` | 2 | 셸 스타일 글로브 패턴 매칭 (`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`) |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | 공재귀 생산성 및 쌍모방 분석 (`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`) |
| *(identifiers)* | 2 | 고유 식별자 생성기(`Uuid`, `Ulid`, `NanoId`, `Snowflake`)는 [`core.id`](/ko/docs/stdlib/id)에 위치합니다. |

## 모듈 상태 {#module-status}

각 `core.base.*` 모듈은 검증된 범위와 아직 부분적인 범위를 나타내는 명시적인 적합성(conformance) 상태를 갖습니다. 이 상태는 `verum test --interp`(Tier 0 VBC(Verum 바이트코드) 인터프리터)와 `verum test --aot`(Tier 1 LLVM AOT) 양쪽 모두에서 `core-tests/base/<module>/`로 검증된 모듈의 공개 API 표면에 대한 진리표입니다. 동일한 소스 파일은 반드시 두 실행 경로 모두에서 통과해야 하며, 인터프리터/AOT 간 불일치 자체가 테스트 실패로 간주됩니다(탐색 규약은 [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)를 참고하십시오).

| 상태 | 의미 |
|---|---|
| **complete** | **stable**이 요구하는 모든 사항에 더해, 적합성 인벤토리가 최고 등급으로 정한 커버리지 기준을 충족합니다. 즉, 속성 테스트(property test)로 고정된 대수적 법칙, 검증된 표준 라이브러리 간 통합, 그리고 반영되거나 라우팅된 모듈 감사 결과를 포함합니다. **stable** 모듈은 이러한 조건이 충족될 때 **complete**로 승격되며, 두 상태는 동의어가 아닙니다. |
| **stable** | 모든 공개 메서드가 `--interp` 및 `--aot` 환경에서 적합성 테스트를 거칩니다. 대수적 법칙은 전수 테스트 또는 대규모 도메인 속성 테스트로 검증됩니다. 표준 라이브러리 간 통합이 검증되어 프로덕션에서 안전하게 의존할 수 있습니다. |
| **partial** | 공개 API의 일부가 적합성 테스트를 통과하고 안정화되어 있습니다. 나머지 부분은 커버리지를 막는 구체적인 결함을 고정하기 위해 `regression_test.vr`의 `@ignore` 처리된 테스트로 관리됩니다. 무시되지 않은 API 표면은 안전하며, 그 외의 사항은 모듈별 "미해결 결함"에 문서화됩니다. |
| **regression-only** | 상위 표준 라이브러리 또는 언어 수준의 결함(함수 ID 재매핑, 아카이브 기반 기본 메서드 디스패치, 반환된 `&Text`에 대한 CBGR(권한 기반 세대 참조) 세대 추적 등)으로 인해 게이트가 걸린 모듈입니다. 공개 API 테스트는 통과하지 않으며 버그 형태를 고정하는 `@ignore` 회귀 테스트만 존재합니다. 승격될 때까지 프로덕션 사용을 피하십시오. |
| **undocumented** | 이 레퍼런스의 문서는 공식 기준이나, 모듈이 아직 `core-tests/` 적합성 스위트를 통과하지 않았습니다. 이 페이지는 소스를 기준으로 최선을 다해 작성한 스냅샷이므로 런타임 동작과 차이가 있을 수 있습니다. |
| **unverified** | 이 모듈에 대해 적합성 스위트가 실행되지 않았으므로 이 행의 어떤 내용도 실측 결과가 아닙니다. **undocumented**와 달리 이 모듈은 `core-tests/`에 연결되어 있으나, 활성 검사에서 결과를 요구하기 시작한 이후로 기록된 실행 결과가 없습니다. |

| 모듈 | 상태 | 적합성 스위트 |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — 단위, 속성 및 통합 스위트가 `--interp`에서 통과합니다. `Maybe<T>`는 `Deref`를 구현하며, 한정자 없는 `None`은 먼저 등록된 부모 타입이 아니라 기대 타입을 기준으로 해석됩니다. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — 단위, 속성, 통합, try 블록 및 try 프로토콜 스위트가 `--interp`에서 통과합니다. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — 디스패처는 `Int.cmp`, `Float.cmp`(NaN은 Equal로 비교), `Bool.cmp`(false &lt; true) 및 `Text.cmp`를 인라인 처리합니다. `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)`처럼 참조를 통한 비교도 값 비교와 동일한 경로를 거칩니다. `f"{x}"`는 사용자 정의 `implement Display for T`가 존재할 때 해당 구현으로 라우팅됩니다. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop` 표면을 다룹니다. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — 단위, 속성, 통합 및 프로토콜 비의존 스위트가 `--interp`에서 통과하며, `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into`, 그리고 `Add`부터 `Shr`까지를 다룹니다. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — 기본, 속성, 통합, 프로토콜 비의존 및 회귀 스위트가 `--interp`에서 통과하며, 단위 스위트에는 문서화된 지연 케이스 일부가 남아 있습니다. **트랜스듀서는 종단 간 동작합니다:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect`, `.compose2`는 `.transduce(…)`로 구동되며, `.take`, `.drop`, `.drop_while`, `.dedupe`는 `.transduce_stateful(…)`로 구동됩니다. `Range.reduce_with`는 직접 동작합니다. **제한 사항:** 크로스 모듈 `Iterator` 리시버(`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`)에서의 `reduce_with` 호출은 `.map`, `.take`, `.rev`, `.filter` 같은 중간 어댑터가 필요합니다. |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell`, `LazyCell`이 `--interp`에서 통과합니다. `RefCell` 가드(`*rc.borrow()`)와 `LazyCell`(`*cell`)을 역참조하면 내부 값을 직접 얻습니다. `Ref` / `RefMut` 가드를 통해 내부 값의 메서드를 호출할 때는 명시적인 `*` 역참조가 필요합니다. |
| `memory.vr`          | **partial** | 인터프리터와 네이티브 백엔드가 `Heap<T>` 생성, 페이로드 대여 및 변경, 원시 소유권 이전, 소멸을 검증합니다. [Heap 수명 주기 테스트](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [메모리 적합성 스위트](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, `panic`, `abort`, `exit`, `unreachable`, `todo`, `assert*` 패밀리, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult`, `PanicHook`을 다룹니다. |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, 프로세스 인자(`args`, `arg`, `args_count`), 환경 변수(`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), 종료 상태 헬퍼, 표준 디렉터리 접근자(`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`)를 다룹니다. |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, 7개 배리언트 `Data` ADT(`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json` 및 경로 순회를 다룹니다. `.new().set(...).build()` 체이닝 반환값의 메서드 해석은 아직 부분적이므로, 필요 시 빌드된 `Data` 값을 타입이 지정된 로컬 변수에 바인딩하십시오. |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, `SerdeError` 팩토리, `SerdeResult<T>`, 그리고 `Serialize` / `Deserialize` / `Serializer` / `Deserializer` 프로토콜을 다룹니다. 와이어 포맷 왕복 테스트는 `core-tests/encoding/`에서 수행됩니다. |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, 동등성 및 포매팅이 통과합니다. `f"{...}"`를 통한 배리언트 페이로드 포매팅과 `Display`/`Debug` 포매터 디스패치는 아직 부분적입니다. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, `LogLevel`(`Trace`..`Error`), `level_*()` 생성자, `LogRecord`, `LogRecordBuilder`, `NullLogger`를 다룹니다. 체이닝된 `LogRecordBuilder.new()...build()` 반환값의 필드에 직접 접근하는 것은 아직 부분적이므로, 빌드된 레코드를 먼저 타입이 지정된 로컬 변수에 바인딩하십시오. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, `CorecursiveCall`, `ProductivityResult`, `Observation`, `ObservationTrace`를 다룹니다. `t.steps[i].payload`처럼 중첩 필드에 직접 접근하려면 먼저 `t.steps[i]`를 타입이 지정된 로컬 변수에 바인딩해야 합니다. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, `wrapping_*` 및 `saturating_*` 패밀리, 수치 상수(`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`)가 통과합니다. `(n as Byte).count_ones()`처럼 캐스트 리시버에서 호출된 메서드는 캐스트된 타입의 의미를 유지합니다. **제한 사항:** 엔디언 변환 AOT 동등성은 여전히 [바이트 변환 제한 사항](/ko/docs/stdlib/intrinsics#byte-conversion-limitations)의 영향을 받으며, 크기 지정 정수에서의 `saturating_add` 너비 전파와 `let` 바인딩 캐스트 폴딩은 아직 부분적입니다. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, `*`, `**`, `?`, 문자 클래스(`[abc]`, `[a-z]`, `[!abc]`), 이스케이프 및 대소문자 구분 모드에 걸쳐 `compile`, `compile_with`, `GlobPattern.matches_path`를 다룹니다. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — 단위, 속성 및 통합 스위트가 `--interp`에서 통과하며, `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike`, `BytewiseFfi` 마커 프로토콜과 수치/래퍼 강제 변환 격자(lattice)를 다룹니다. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — 단위, 속성, 통합, 프렐류드 및 회귀 스위트가 `--interp`에서 통과하며, 프렐류드 재내보내기(`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), 타입 별칭(`Byte`, `Bytes`, `TextResult`), 버전 상수, `Eq`/`Ord`/`Clone` 접근성을 다룹니다. 알려진 제한 사항: 닫힌 범위 `(1..=10).sum()`과 `take(&mut x)` 초기화 의미론은 아직 부분적입니다. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, 전체 및 상한 제한 Levenshtein 거리, Jaro 및 Jaro-Winkler 유사도, `closest_text` / `closest_n`을 다룹니다. `List<(Text, Int)>[i].0`처럼 튜플 요소에 직접 접근하려면 먼저 타입이 지정된 로컬 변수로 구조 분해해야 합니다. |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [버전 우선순위](#semver-semantic-versioning-2-0-0) 및 버전 구성 요소에 대한 읽기 전용 접근. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — 배포 및 확장 표현식을 위한 [버전 요구 사항](#version-requirements). `SemVerConstraint.Comparator`는 생략된 구성 요소를 기록합니다. |
| `retry.vr`           | **partial** | [재시도 적합성 테스트](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). 재시도 헬퍼는 첫 번째 성공 또는 연산을 중단시킨 시도의 오류를 반환합니다. 오류 타입은 `Clone` 구현 없이도 사용할 수 있습니다. |

상태 표는 런타임 적합성 커버리지를 반영하며, 각 모듈의 소스 메타데이터(`lifecycle: Lifecycle.Definition`)는 표준 라이브러리 내 선언 수명 주기를 기록합니다. 현재 백엔드 커버리지는 위 표를 참고하십시오.

## 백오프를 적용한 재시도 (`core.base.retry`) {#retry-behavior}

Ring 2 (`data`). `mount core.base.retry.{...};`로 명시적으로 마운트하십시오.

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // 0부터 시작하는 시도 인덱스
}
```

| 배리언트 | 지연 시간 계산식 (밀리초) |
|---|---|
| `None` / `Immediate` | `0` (시도 간 대기 없음) |
| `Linear { delay_ms }` | 고정 `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | `0.5` 지터 계수가 적용된 `2.0^attempt` 지수 백오프, 최대 `max_ms` |

### `RetryOptions<E>`와 콤비네이터 {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

`max_attempts` 인자는 첫 번째 호출을 포함하며 최소 1 이상이어야 합니다(진입 시 단언됨). `retry_with_strategy`는 추가 시도가 가능할 때 현재 오류에 대한 참조와 함께 `should_retry`를 호출합니다. 결과가 거짓이면 대기 없이 해당 오류를 즉시 반환합니다. 참이면 `delay_for_attempt(attempt)` 밀리초(시도 인덱스 `0`부터 시작) 동안 대기한 뒤 연산을 다시 호출합니다. 마지막으로 실패한 시도에서는 해당 시도의 오류를 직접 반환하며, `E`는 `Clone`을 구현할 필요가 없습니다.

컴파일러가 특수화(specialization) 과정에서 콜백의 호출 규약을 잃어버릴 경우 재시도 연산의 네이티브 컴파일이 실패할 수 있습니다.

## 관측 추적 {#observation-traces}

`ObservationTrace.prefix(n)`은 최대 처음 `n`개의 관측을 담은 소유된 추적(owned trace)을 반환합니다. 선택된 각 관측은 고유한 레이블과 페이로드 텍스트를 가집니다. 접두사가 사용되는 동안에도 원본 추적은 다시 읽거나 스코프를 벗어날 수 있습니다. 길이가 0인 접두사에는 관측이 포함되지 않습니다.

## 메서드 디스패치 표면 {#method-dispatch-surface}

인터프리터의 메서드 디스패치 흐름은 여러 메커니즘을 결합하며, 각각은 사용자 코드가 의존하는 동작 부류를 담당합니다. 특정 호출 지점에서 어떤 메커니즘이 작동하는지 알면 런타임의 "method not found" 진단 원인을 좁히는 데 도움이 됩니다.

| 계층 | 디스패치 대상 | 예시 |
|---|---|---|
| **선언된 수치 본문** | 소스 본문을 가진 정확히 해석된 수치 메서드는 원시 너비 디스패치보다 먼저 자신의 선언 계약을 유지합니다. | `USize`와 `UInt64`는 동일한 메서드 이름에 대해 서로 다른 반환 타입을 선언할 수 있습니다. |
| **Tier-0 인라인** | 선택된 수치 소스 본문이 우선하지 않을 때 인터프리터가 처리하는 내장 원시 메서드(`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...). | `42.cmp(&43) == Less` |
| **리시버 타입 한정 조회** | 함수 테이블에서 `<TypeName>.<method>`를 조회합니다. 리시버 힙 헤더의 TypeId를 사용하여 타입 이름을 복원합니다. | `MyError.message(&err)` |
| **내장 TypeId → 정규 이름 폴백** | 리시버가 하드코딩된 내장 TypeId(Range/List/Map/Set/Maybe/Result/...)를 가지고 있으나 `self.types`에 `TypeDescriptor`가 없는 경우, 디스패처는 TypeId를 정규 이름(`TypeId(517)`의 경우 `Range` 등)으로 매핑하고 조회를 재시도합니다. | `range`가 범위 `TypeId`를 가지는 `range.collect()` |
| **리시버 타입 재정의(한정 불일치)** | 코드 생성기가 `T.method`를 방출했으나 런타임 리시버가 실제로 다른 타입인 경우(별칭/추론 편차), 디스패처는 `<actual>.<bare>`로 재시도합니다. | `Result` 리시버에 대해 `Text.is_err`로 코드 생성된 `r.is_err()` |
| **프로토콜 기본 메서드 폴백** | 리시버의 `TypeDescriptor.protocols`를 순회하며 각 구현에 대해 프로토콜의 기본 본문(`<ProtocolName>.<method>`)을 시도합니다. | `message`를 재정의하지 않고 `implement ErrorProtocol`을 구현한 사용자 `MyError`에서의 `err.message()` |
| **Deref 프로토콜 자동 역참조** | 힙 리시버에서 메서드 디스패치가 실패하면 `deref()`를 호출해 내부 값을 언래핑하면서 Deref 체인(최대 깊이 4)을 따라간 뒤 한정 이름으로 디스패치를 재시도합니다. | `RefMut<List<T>>`에서의 `refmut.push(item)` |
| **대상 타입 인식 `.into()` 재작성** | 코드 생성 시점에 함수 테이블에 `T.from`이 존재하면 `let x: T = expr.into()`를 `T.from(expr)`로 재작성합니다. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **고유 단순 접미사 일치** | 단순 메서드 이름이 함수 테이블 전체에서 유일할 때(단 하나의 함수만 `.<name>`으로 끝날 때) 사용하는 최후 수단이며, 모호하면 건너뜁니다. | 유일한 `*.next`로 해석되는 비한정 `it.next()` |

수치 타입의 저장 너비가 메서드 선언을 결정하지는 않습니다. 예를 들어 `USize.to_be_bytes`는 `List<Byte>`를 선언하는 반면, `UInt64.to_be_bytes`는 `[Byte; 8]`을 선언합니다. 소스 본문이 없는 전방 선언은 기존의 내장 폴백을 유지합니다. 이러한 선언 규칙은 선택된 각 호출의 반환 계약을 보존합니다. 소스 및 디코딩된 바이트코드 LLVM/JIT 제어는 가변 크기 리스트와 패킹된 고정 배열을 모두 지원하며, 일반 AOT 지원은 여전히 [바이트 변환 제한 사항](/ko/docs/stdlib/intrinsics#byte-conversion-limitations)의 영향을 받습니다.

위 표는 디스패치 메커니즘을 요약한 것이며, 그 순서는 리시버와 컴파일러가 선택한 호출에 따라서도 달라집니다. 프로토콜 기본값과 Deref 포워딩이 미해결 호출을 처리합니다. "method not found" 진단은 필요한 모듈이 로드되지 않았거나, 프로토콜 구현이 누락되었거나, 호출 이름이 아카이브된 선언과 일치하지 않음을 나타낼 수 있습니다.

---

## `Maybe<T>` — 선택적 값 {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

`Option`에 해당하는 Verum 타입입니다. 값이 없을 수 있는 모든 곳에서 사용됩니다.

### 생성 {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // or "42".try_to_int()
```

### 검사 {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // requires T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### 언래핑 {#unwrapping}

```verum
m.unwrap()                 // panics if None
m.expect("must exist")     // panics with message
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // requires T: Default
```

`Maybe<&T>`가 참조를 담고 있다면 `expect`는 그 참조를 반환합니다. 해당 참조의 수명은 저장된 값에서 비롯되며, `expect`는 메시지 매개변수를 `@noescape msg: &Text`로 표시하므로 호출자가 반환된 참조를 사용하기 전에 로컬 `Text` 오류 메시지가 스코프를 벗어나도 무방합니다.

### 변환 {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | 모나딕 바인드(`flat_map`도 별칭으로 제공됩니다) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. 두 계층 중 하나라도 비어 있으면 `None`을 산출합니다. |

### 결합 {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // exclusive: Some/None or None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Result 상호운용 {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### 변경 {#mutating}

```verum
m.take()                       // -> Maybe<T>, leaves *self = None
m.replace(value)               // -> Maybe<T>, sets *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

저장된 참조는 `take()`를 거친 후에도 원래 피참조자(referent)를 유지합니다. 슬롯에 아핀(affine) 리소스를 다시 넣으면 `Maybe`가 드롭될 때 해당 리소스의 소멸자가 한 번 실행됩니다.

### 순회 {#iteration}

```verum
for x in m.iter() { ... }       // 0 or 1 element
for x in m.iter_mut() { ... }
```

### 모듈 수준 헬퍼 {#module-level-helpers}

`collect_maybe`는 `ConsumingIterator<Item = Maybe<T>>`를 소비합니다. 첫 번째로 값이 없는 항목을 만나면 `None`을 반환합니다. 빈 커서는 빈 리스트를 담은 `Some`을 산출합니다. `flatten_maybe_iter`는 동일한 종류의 커서를 끝까지 소비하며, 값이 없는 항목은 건너뛰고 존재하는 값의 순서를 유지합니다. 두 헬퍼에 리스트를 넘기려면 `items.into_iter()`를 전달하십시오.

`flatten_maybe(&items)`는 `List<Maybe<T>>`를 대여하여 존재하는 각 원소를 출력 리스트로 복제합니다. 이를 위해서는 `T: Clone`이 필요합니다.

### `?` 연산자 {#operator}

로컬 `try` 바깥에서 `?`는 가장 가까운 `Maybe` 반환 함수 또는 클로저에서 `None`을 전파합니다:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // returns None early
    Maybe.Some(text.slice(0, space))
}
```

### 주의 사항 — 우발적 값 삼킴 {#pitfall-accidental-swallowing}

`m.unwrap_or(default)`는 값이 없었다는 정보를 버립니다. 값의 부재가 버그를 의미할 수 있는 경우에는 패닉에 진단 가치가 담기도록(정확한 메시지와 함께) `expect`를 사용하는 편이 좋습니다.

---

## `Result<T, E>` — 실패 가능한 값 {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

표준 오류 타입입니다. 관례적으로 `E`는 전용 오류 합 타입(`type ParseError is …`)이며, 간단한 코드에서는 `Text`를 사용하기도 합니다.

### 생성 {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### 검사 {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### 변환 {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### 언래핑 {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; Err이면 패닉 발생 |
| `r.unwrap_err()` | T: Debug; Ok이면 패닉 발생 |
| `r.expect("must succeed")` | `@noescape msg: &Text`; 반환된 대여를 `msg`에 묶지 않습니다 |
| `r.expect_err("must fail")` | `@noescape msg: &Text`; 반환된 대여를 `msg`에 묶지 않습니다 |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### 변형 {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap on Ok (alias: r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap on Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

`flatten()`을 호출하려면 중첩된 `Result`의 두 계층이 동일한 오류 타입을 사용해야 합니다. 어느 계층에서든 발생한 오류는 변경되지 않은 채 그대로 통과합니다.

### 대여 및 점검 {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // pass-through with side effect on Ok
r.inspect_err(|e| log(e))  // pass-through with side effect on Err
```

### 순회 {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 elements on Err, 1 on Ok
for v in r.iter_mut() { ... }
```

### `Error` (경량 범용 오류) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

`Debug + Display + Describable + Eq + Clone`을 구현합니다. 타입이 지정된 오류 계층을 도입하기 전에 유용합니다. 실패 모드가 안정화되면 전용 오류 합 타입(`type MyError is | NotFound | Timeout(Duration)`)으로 교체하십시오.

### `?` 연산자 {#operator-1}

`Result<_, E>`를 반환하는 함수나 클로저에서 `?`는 `Ok`를 언래핑하거나, 로컬 `try` 바깥에서는 오류를 조기에 반환합니다. 오류 타입 `F`를 가진 피연산자는 변환이 필요할 때 `E: From<F>`가 필요하며, 반환되는 오류는 `E.from(error)`입니다. 레코드 필드나 기타 표현식 타입 힌트는 감싸는 호출 가능 객체의 반환 타입을 바꾸지 않습니다.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### 주의 사항 — 라이브러리에서의 `unwrap` {#pitfall-unwrap-in-libraries}

테스트와 프로토타입에서는 `unwrap`을 써도 무방합니다. 라이브러리 코드에서는 `?`를 사용하여 호출자가 결정하도록 위임하는 편이 좋습니다. 왜 패닉만이 유일하게 합리적인 대응인지 명확히 설명할 수 있을 때는 `expect("invariant: …")`를 사용할 수 있습니다.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

`cmp`의 결과이며 전순서(total ordering) 원시 타입입니다.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // lexicographic chain
o.then_with(|| compute())   // lazy chain
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // parse from -1/0/1
```

사전순 비교 관용구:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>`와 `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

`?` 연산자 뒤에 있는 프로토콜입니다. 직접 작성할 일은 드물지만, 사용자 정의 조기 반환 타입의 기반이 됩니다:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch`는 성공 출력과 실패 잔여값(residual)을 분리합니다. 조기 반환이 동작하려면 가장 가까운 감싸는 함수나 클로저의 반환 타입이 일치하는 `FromResidual` 변환을 제공해야 합니다. 피연산자에 대해 `Try`만 구현하는 것으로는 해당 변환이 제공되지 않습니다.

표준 라이브러리는 이러한 실패 변환을 [`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr) 및 [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr)에 선언합니다:

| 피연산자 | 호출 가능 객체 반환 타입 | 전파된 실패 | 필수 바운드 |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; 오류는 버려집니다 | — |

같은 호출 가능 객체 내의 `try`는 로컬 복구 경계를 제공합니다. 중첩 클로저는 자신의 반환 타입과 핸들러를 유지하며, 감싸는 호출 가능 객체의 복구 스코프를 상속하지 않습니다. [중첩 호출 가능 객체와 복구](/ko/docs/language/error-handling#nested-callables-and-recovery)를 참고하십시오.

`Never`(별칭 `!`)는 최하위(bottom) 타입으로, 어떤 타입으로도 강제 변환될 수 있습니다. `panic`, `exit`, 무한 루프 등이 이 타입을 반환합니다.

---

## 연산자 프로토콜 {#operator-protocols}

이 프로토콜들을 구현하면 사용자 정의 타입이 해당 문법과 함께 동작합니다. `protocols.vr`에 정의되어 있습니다:

| 프로토콜 | 문법 | 메서드 |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (마커) | `PartialEq` 확장 |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (정렬 가능) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | 해싱 | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | 암시적 복사 | `Clone` 확장; 마커 전용 |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | 스코프 종료 | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | 산술 | 유사함 |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | 비트 연산 | 유사함 |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | 제자리 복합 대입 |
| `Length` | `len(x)`, `is_empty(x)` | 컨테이너 길이 프로토콜 + UFCS 헬퍼 |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | 자동 역참조 | `deref(&self) -> &Self.Target` |
| `DerefMut` | 가변 자동 역참조 | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | 실패 가능 변형 | `Error` 연관 타입 포함 |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | 해시 키 대여 | `borrow(&self) -> &B` |

`target = source.clone()` 같은 대입은 이전 값을 폐기해도 되는지 검사합니다. 그 이전 값의 소유권을 유지하려면 `core.base.memory.replace(&mut target, replacement)`를 호출해 반환값을 사용하십시오. 직접 `@intrinsic("replace", slot, replacement)`를 호출할 때도 동일하게 검증된 슬롯 쓰기 출처(provenance), 배타적 가변 슬롯, 교체값 타입 검사, 호출 대여(call-loan), 아핀 소비 및 이전 페이로드 기원 검사가 적용됩니다. 기존 `Text` 버퍼의 경우 `target.clone_from(&source)`는 용량이 충분할 때 기존 할당을 재사용합니다.

`TypeId`를 복제하면 전체 64비트 식별자가 보존됩니다. 또한 이는 `List<TypeId>`의 원소 `Clone` 바운드도 충족합니다.
항수가 2, 3, 4인 튜플(`(A, B)`, `(A, B, C)`, `(A, B, C, D)`)은 모든 구성 요소 타입이 구현할 때 `PartialEq`, `Eq`, `Clone`을 구현합니다.

### 수치 프로토콜 {#numeric-protocols}

| 프로토콜 | 부모 | 의미 |
|---|---|---|
| `Zero` | — | 덧셈 항등원: `zero()` 및 `is_zero()` |
| `One` | — | 곱셈 항등원: `one()` 및 `is_one()` |
| `Numeric` | `Copy + Sized` | 원시 정수 및 부동소수점 산술 |
| `SignedNumeric` | `Numeric` | 부호 있는 산술 |
| `Integer` | `Numeric` | 128비트 정수를 포함한 정수 산술 |
| `SignedInteger` | `Integer` | 부호 있는 정수 산술 |
| `Atomic` | `Copy + Sized` | 원자적 연산이 허용하는 표현 |

`Integer`는 `Atomic`을 함의하지 않습니다. 제네릭 원자적 산술 및 비트 연산에는 두 바운드 `T: Atomic + Integer`가 모두 필요합니다. 대상 플랫폼 지원 여부는 별도이며, 선택된 실행 대상에 대해서는 `target_has_atomic<T>()`를 사용하십시오.

### 기능 프로토콜 {#capability-protocols}

| 프로토콜 | 의미 |
|---|---|
| `Sized` | 명시적 고정 레이아웃 기능 |
| `Send` | 스레드 간 이동에 안전함 |
| `Sync` | 스레드 간 `&Self` 공유에 안전함 |
| `Unpin` | 구조적으로 고정(pin)되지 않음 |
| `Any` | `type_id(&self) -> TypeId`를 통한 런타임 타입 식별 |

`Send`와 `Sync`는 자동 파생되며, 제네릭 바운드에서 `!Send` / `!Sync`로 제외할 수 있습니다(`fn f<T: Send + !Sync>(x: T)`).

`Sized` 구현은 원시 타입들과 함께 선언됩니다. 레코드는 필드의 크기가 알려져 있다는 이유만으로 이 프로토콜을 자동으로 획득하지 않습니다.

### 오류 프로토콜 {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### 표준 라이브러리가 제공하는 구현 {#implementations-the-stdlib-provides}

| 프로토콜 | 대상 |
|---|---|
| `Numeric` | 모든 원시 정수 + 모든 `Float*` |
| `Integer` | 모든 원시 정수 |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | 8, 16, 32, 64비트 원시 정수, 그 별칭들, 그리고 `Bool`; 128비트 정수는 제외 |
| `Hasher` | `DefaultHasher`(FxHash 기반, `wrapping_mul` 코어) |

사용자 정의 `Hasher`는 상태를 갱신하기 위해 `write_byte`를, 해시를 읽기 위해 `finish`를 구현합니다. 기본 `write`는 바이트 슬라이스를 순서대로 처리합니다. 기본 `write_int`는 8바이트 전체를 리틀 엔디언 순서로 입력합니다. 벌크 구현은 연속된 `write_byte` 호출의 결과를 보존하면서 `write`를 특수화할 수 있습니다.

### Display + Debug + Eq 3종 세트 — 오류 타입 계약 {#the-display-debug-eq-triple-error-type-contract}

이름이 `Error`로 끝나는 모든 공개 표준 라이브러리 타입(그리고 값이 모듈 경계를 넘나드는 모든 상태 머신 / 상태 / 결과 타입)은 `Display`, `Debug`, `Eq` **세 가지를 모두** 구현합니다. 이 계약은 async, base, collections, compress, database/{common,sqlite,mysql,postgres}, encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta, net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket}, runtime, security, sys/{common,linux,darwin,windows,signal}, text, time 전반에 걸친 표준 라이브러리 오류 타입에 적용됩니다.

세 가지가 모두 필요한 이유:

  * **`Display`** — `print(...)`, `panic(...)`, 오류 렌더러, 로그 줄, 네트워크 프로토콜 오류 본문으로 전달되는 사용자용 메시지입니다. 내부 심볼 이름 없이 소문자/문장형 메시지를 사용합니다. 예: `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — `core.base.log.{trace,debug,info,warn,error}`, `f"{:?}"`, 스냅샷 직렬화기, gdb 친화적 덤프로 전달되는 구조화 로그 페이로드입니다. 리터럴 소스 생성자로 왕복 복원되는 심볼 형태의 표현입니다. 예: `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — 패턴 테스트 규율: 테스트에서의 `assert_eq(err, ExpectedKind)`, 재시도 로직에서의 `if err == NetworkError.Timeout { … }`, 중복 제거 워크플로에서의 `Set<MyError>`.

오류 타입 형태별 레시피(네 가지 표준 패턴):

```verum
// 패턴 1 — 모두 유닛 배리언트인 경우. 태그 정수 헬퍼는 단일 배리언트 타입의
// 쌍 형태 match에서 발생하는 경로-타입 혼동을 피합니다.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// 패턴 2 — 유닛 + 페이로드 배리언트 혼합. 페이로드 분기에서 필드를 재명명하는
// 직접 match-pair와 교차 배리언트 폴스루를 사용합니다.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// 패턴 3 — 단일 배리언트 유닛 타입. 자명한 Eq이며, 타입 검사기가 단순 배리언트
// 이름에 대한 경로-타입 조회로 해석하는 `(SoleVariant, SoleVariant) => true` 형태를
// 의도적으로 피합니다.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// 패턴 4 — 여러 필드를 가진 레코드 형태 오류. 모든 필드를 비교하는 구조적 동등성입니다.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

`Eq`를 추가하지 **말아야** 하는 경우:

  * 오류가 프로토콜 객체(`Heap<dyn Error>`, `List<Heap<dyn Error>>`)를 감싸는 경우. `Error` 프로토콜은 의도적으로 `Eq`를 확장하지 않습니다. `.message()` 텍스트로 두 프로토콜 객체를 비교하면 구조적 동등성을 가장한 오라클 누출이 되기 때문입니다. 인라인 근거 주석을 달고 `Eq` 구현을 보류하십시오.

  * 오류가 `Span`(또는 `Eq` 구현이 불안정하거나 위치에 의존하는 다른 타입) 페이로드를 포함하여 구조적 스팬 비교가 재파싱 시 거짓 음성을 드러낼 수 있는 경우. 의미 있는 필드만 비교하고 생략 사유를 문서화하십시오.

---

## `Iterator`와 어댑터 {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... 60+ default methods
}
```

### 소비 메서드 (종단 연산) {#consuming-methods-terminal}

기본 `collect<C>()`는 커서를 소비하고 선택된 `C.from_iter` 구현을 호출합니다. 덱(deque)은 커서가 항목을 산출한 순서를 보존합니다. 예를 들어 12, 40, 21을 `Deque<Int>`로 수집하면 해당 값들이 그 순서대로 들어갑니다. 참조 컬렉션은 원래 피참조자들이 살아 있는 동안 커서보다 오래 살 수 있습니다. 항목을 보관하는 팩토리는 소비된 커서의 필드에 대한 참조를 반환할 수 없습니다. 커서를 무시하는 팩토리는 자체 빈 컬렉션을 반환할 수 있습니다.

`last()`는 커서를 소비합니다. 빈 커서는 `Maybe.None`을 반환합니다. `[8, 13]` 같은 리스트의 경우 `list.iter().last()`는 마지막 원소인 13에 대한 참조를 반환합니다. 해당 참조가 사용되는 동안 리스트가 살아 있어야 합니다. 사용자 정의 커서 역시 호출자로부터 전달받은 참조를 반환할 수 있습니다. 소비된 커서가 소유한 저장소 내부를 가리키는 참조는 호출을 벗어나 살아남을 수 없습니다. 제네릭 함수는 모듈 경계를 넘어 이 연산을 포워딩할 수 있으며, 호출자는 마지막 원소를 제공한 저장소를 살아 있게 유지해야 합니다.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

기본 `fold(initial, step)`은 빈 커서에 대해 `initial`을 반환합니다. 각 항목마다 현재 누산기와 항목을 인자로 `step`을 호출하고, 반환된 값을 다음 호출로 넘깁니다. 따라서 `fold`는 초기 누산기, 항목 또는 콜백이 캡처한 값에서 나온 참조를 반환할 수 있습니다. 그 참조를 제공하는 저장소는 결과가 사용되는 동안 살아 있어야 합니다.

호출자가 제공한 참조를 산출하는 `OneItem` 타입 커서의 경우, 다음 `fold`는 마지막 항목을 선택합니다.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

기본 `reduce(step)`은 `next()`를 한 번 호출합니다. 커서가 비어 있으면 결과는 `Maybe.None`입니다. 그렇지 않으면 첫 번째 항목과 `step`을 커서의 `fold`에 전달하고 결과의 `Maybe.Some`을 반환합니다. 자체 `fold`를 구현한 커서는 나머지 항목들이 결합되는 방식을 제어합니다.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

기본 `try_fold(initial, step)`은 빈 커서에 대해 `Result.Ok(initial)`을 반환합니다. 성공한 단계는 다음 누산기를 제공합니다. 첫 번째 `Result.Err`가 발생하면 다음 항목을 요청하지 않고 즉시 그 오류를 반환합니다. 피참조자가 반환된 결과보다 오래 산다면 오류는 항목의 참조를 담을 수 있습니다.

기본 `partition(predicate)`은 `Default.default()`로 두 개의 누산기를 생성합니다. 첫 번째 누산기는 조건자를 만족하는 항목을 받고, 두 번째는 나머지 항목을 받습니다. 수락된 각 항목은 `extend_one`으로 추가됩니다.

기본 `unzip()`은 `Default.default()`로 두 개의 누산기를 시작합니다. 각 쌍마다 첫 번째 값으로 왼쪽 누산기의 `extend_one`을, 두 번째 값으로 오른쪽 누산기의 `extend_one`을 호출합니다. 두 누산기 모두 커서 순서대로 항목을 받습니다.

자유 함수 `unzip(cursor)`는 두 개의 리스트를 반환합니다. 커서를 직접 폴링하여 각 구성 요소를 입력 순서대로 해당 리스트로 이동시킵니다. `cursor.unzip()` 호출은 해당 커서에 대해 선택된 구현을 사용합니다. `(Int, &Int)` 같은 쌍을 소유하며 순회하는 리스트 커서의 경우, 첫 번째 리스트에는 정수가 들어가고 두 번째 리스트에는 원래 참조들이 들어갑니다. 해당 참조들이 사용되는 동안 피참조자가 살아 있어야 합니다.

기본 `try_collect()`는 각 `Result.Ok` 항목마다 `extend_one`을 호출하며, 커서가 소진되면 `Result.Ok`에 누산기를 담아 반환합니다. 첫 번째 오류에서 수집이 중단되며 그 값은 `Result.Err`로 반환됩니다.

기본 `sum()`은 `Self.Item.zero()`로 시작해 각 항목을 순서대로 더합니다. 기본 `product()`는 `Self.Item.one()`로 시작해 각 항목을 순서대로 곱합니다. 빈 커서는 각각에 해당하는 항등원을 반환합니다. 두 메서드 모두 `fold`를 재정의한 커서를 포함해 `next()`를 직접 호출합니다.

기본 `sum_by(map)`과 `product_by(map)`은 커서 순서대로 각 항목에 대한 공유 참조를 넘기며 `map`을 한 번씩 호출합니다. 결과 타입의 덧셈 또는 곱셈 항등원으로 시작합니다. 4, 3, 2, 1을 산출하는 커서에 아래 매퍼를 적용하면 합은 14, 곱은 120이 됩니다. 빈 정수 커서는 각각 0과 1을 반환합니다.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

대상이 살아 있는 동안 매퍼는 항목에 이미 저장된 참조를 전달할 수 있습니다. 임시 항목 자체의 필드에 대한 참조는 호출을 벗어날 수 없습니다. 공유 참조를 보유한 사용자 정의 누산기 레코드는 `sum_by` 도중 인터프리터에서 타입 소멸 오류(typed destruction error)를 일으킬 수 있습니다.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> any C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (short-circuits on false)
.any(|x| pred(x))        // -> Bool (short-circuits on true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

`try_find`에 전달된 조건자는 입력 순서대로 각 항목을 한 번씩 대여합니다. 참 결과는 `Result.Ok(Maybe.Some(item))`을 반환합니다. 커서가 소진되면 결과는 `Result.Ok(Maybe.None)`입니다. 첫 번째 오류가 탐색을 중단합니다. 대상이 살아 있는 동안 오류는 항목에 이미 저장된 참조를 담을 수 있습니다. 호출자가 오류를 즉시 읽더라도 임시 항목의 인라인 필드를 대여하는 오류는 컴파일러가 거부합니다.

단일 결과 극값(extrema) 메서드들은 우승한 값이나 키를 가진 첫 번째 항목을 반환합니다. 빈 커서는 `Maybe.None`을 반환합니다. 단일 원소 커서는 비교자나 키 함수를 호출하지 않고 그 항목을 반환합니다. 이후 각 항목에 대해 `min_by`와 `max_by`는 후보를 첫 번째 인자로, 현재 승자를 두 번째 인자로 전달합니다. 키 기반 메서드는 비교를 위해 두 항목 각각의 키를 계산합니다.

예를 들어 키가 순서대로 2, 1, 4, 1, 4인 다섯 개의 레코드가 있다고 가정해 봅시다. 일반 순서로 이 키들을 사용하면 `min()`은 두 번째 레코드를, `max()`는 세 번째 레코드를 반환합니다. 키를 큰 값에서 작은 값 순으로 정렬하는 비교자는 이 결과를 반전시킵니다. 다섯 레코드에 대해 비교자는 네 번 실행됩니다.

커서는 외부 데이터에 대한 참조를 담은 레코드를 산출할 수 있습니다. 피참조자가 결과보다 오래 살면 극값 메서드는 그 레코드를 반환할 수 있습니다. 소비된 커서 자체의 필드를 대여하는 항목을 반환하는 것은 타입 검사기가 거부합니다.

`List<Int>.iter()`는 `&Int`를 산출하므로 이 커서의 키 함수는 `&&Int`를 받습니다. 정수를 비교하려면 두 번 역참조하십시오. 아래 리스트에서 `low`는 1이고 `high`는 3입니다.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

동일한 커서의 비교자는 두 개의 `&&Int` 인자를 받습니다. 예를 들어 `l.iter().min_by(|a, b| (*(*a)).cmp(*b))`는 기저 정수를 비교하여 `l` 내부를 가리키는 참조를 반환합니다. 리스트는 그 참조보다 오래 살아야 합니다.

양방향 이터레이터(double-ended iterator)에서 `items.rev().fold(initial, combine)`은 `items.rfold(initial, combine)`을 호출합니다. 반대 방향으로 `items.rev().rfold(initial, combine)`은 `items.fold(initial, combine)`을 호출합니다. 역방향 이터레이터는 초기값과 콜백을 선택된 메서드에 전달합니다. 기본 fold를 사용하는 숫자 1, 2, 3에 대한 이터레이터에서, 초기값 0과 콜백 `|acc, digit| acc * 10 + digit`으로 역방향 이터레이터를 fold하면 321이 생성됩니다.

기본 `is_sorted()`, `is_sorted_by(compare)`, `is_sorted_by_key(key)`는 정렬 순서에 어긋나는 첫 번째 쌍에서 멈춥니다. 빈 이터레이터는 정렬된 것으로 간주됩니다. 비교자는 앞선 항목을 먼저 받습니다. 키 함수는 인접한 각 쌍의 두 항목 모두에 대해 실행되므로 입력 `1, 3, 2`에 대해서는 `1, 3, 3, 2`를 보게 됩니다. 기본 `is_partitioned(predicate)`는 조건자를 만족하지 않는 항목 뒤에 나오는 첫 번째 일치 항목에서 멈춥니다.

기본 `min_max_by_key(f)`는 캐시된 키를 `Ord.cmp` 메서드로 비교합니다. 키가 같으면 입력 순서상 앞선 첫 번째 항목을 유지합니다. 비어 있지 않은 커서의 경우 첫 번째 항목에서 `f`를 두 번 호출하고 이후 각 항목마다 한 번씩 호출합니다. 빈 커서는 `f`를 호출하지 않습니다. 캐시된 키 안의 모든 참조는 커서가 전진하는 동안 계속 유효해야 합니다. `score: &Int`와 `serial: Int` 필드를 가진 레코드에서 `reading.score`를 포함한 키는 원래 참조를 유지합니다. 항목이 드롭된 후에도 키를 보관할 수 있으므로 `&reading.serial`을 포함한 키는 탐색에서 거부됩니다.

기본 `min_max()`는 한 번의 순회로 두 극값을 모두 찾습니다. 정수 7, 2, 6, 9, 1, 4에 대해서는 `Maybe.Some((1, 9))`를 반환합니다. 7만 포함된 커서는 `Maybe.Some((7, 7))`을 반환하며, 빈 커서는 `Maybe.None`을 반환합니다.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### 어댑터 메서드 (지연 평가 — 새 이터레이터 반환) {#adapter-methods-lazy-return-new-iterators}

사이클을 생성하면 커서의 `clone()`을 호출하여 원본 커서와 복사본을 함께 저장합니다. 커서는 외부 데이터에 대한 참조를 복사할 수 있습니다. 만약 `clone`이 원본 커서의 인라인 필드 주소를 취하면 컴파일러가 생성을 거부합니다. 제네릭 재시작 단계는 활성 커서를 교체할 때 엄격한 타입 검사를 통과하지 못합니다.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — outer items implement IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — yields (Int, Item)
.peekable()                   // PeekableIter — adds .peek()
.dedup()                      // DedupIter — removes consecutive equals
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — pass-through with side effect
.fuse()                       // FuseIter — None stays None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — non-overlapping groups of up to n
.windows(n)                   // WindowsIter — sliding window
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — yields (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — stops on None
.by_ref()                     // ByRef — iterate without consuming
```

`take_while`은 조건자를 통과하지 못한 첫 번째 항목을 드롭하고 그 지점에서 종료합니다. 소스가 `Maybe.None`을 반환해도 종료됩니다. `skip_while`은 조건자를 통과하지 못한 첫 번째 항목과 그 뒤의 모든 항목을 산출합니다. 건너뛰는 도중 일시적으로 끝을 만나더라도 조건자는 활성 상태로 남습니다.

`successors(first, f)`는 `first`에서 시작하는 원소들을 산출합니다. 각 단계마다 현재 원소에 대한 공유 참조로 `f`를 한 번 호출하여 후속 원소를 저장하고 현재 원소를 값으로 산출합니다. 빈 시드는 어떤 원소도 생성하지 않습니다. 소진된 커서에 대한 이후 폴링은 콜백을 호출하지 않습니다. 부분적으로 소비된 커서를 드롭하면 대기 중인 원소가 드롭됩니다. 대상이 살아 있는 동안 후속 원소는 선행 원소에 이미 저장된 참조를 전달받을 수 있습니다.

`dedup()`은 연속해서 같은 값이 반복되는 각 구간의 첫 번째 항목을 산출합니다. 비교를 위해 복제본을 저장하며 건너뛴 각 항목을 드롭합니다. 한 번 항목이 산출되면 남은 모든 항목이 저장된 항목과 같을 수 있으므로 크기 하한(lower size bound)은 0이 됩니다.

`pairwise()`는 생성 시점에 소스를 한 번 폴링합니다. 각 쌍은 저장된 이전 항목과 소스의 다음 항목으로 이루어집니다. 커서는 다음 쌍을 위해 그 다음 항목의 복제본을 저장합니다. 빈 소스와 단일 항목 소스는 쌍을 생성하지 않습니다.

`map_while(f)`는 소스나 콜백에서 첫 번째 빈 결과가 나오면 종료합니다. 이후 폴링은 빈 상태를 유지하며 소스나 콜백을 다시 호출하지 않습니다.

`chain`이 정방향으로 이동하다가 첫 번째 커서의 끝에 도달하면, 그 커서를 드롭하고 두 번째 커서로 이어집니다. 뒤에서부터 읽을 때는 두 번째 커서를 먼저 폴링합니다. `fuse`는 양쪽 끝 중 어느 쪽에서든 첫 번째 빈 폴링이 발생하면 내부 커서를 드롭합니다. 이후 폴링은 빈 상태를 유지합니다.

`peekable().peek()`은 다음 항목을 대여하며 `peek_mut()`은 호출자가 이를 변경할 수 있게 합니다. 반복해서 `peek`해도 동일한 항목을 재사용합니다. 다음 `next()` 호출은 캐시된 항목을 현재 값 그대로 가져갑니다. 빈 폴링 역시 캐시됩니다. `next()`가 그 빈 결과를 전달한 후에는 이후 폴링이 기저 커서를 다시 재개합니다. 어댑터를 드롭하면 캐시에 남아 있는 항목도 드롭됩니다.

`chunks(n)`은 연속된 항목들을 최대 `n`개 원소의 리스트로 옮깁니다. 마지막 부분 그룹은 한 번만 산출합니다. 소스가 처음 `Maybe.None`을 반환한 뒤에는 커서가 소진된 상태를 유지합니다. 크기는 양수여야 합니다.

원소 타입이 `Clone`을 구현하는 커서에서 `n`개 항목의 겹치는 그룹을 읽으려면 `windows(n)`을 사용하십시오. 가득 찬 각 윈도는 원소들을 새 리스트로 복제합니다. 첫 번째 윈도 이후에는 새 소스 항목마다 윈도가 한 위치씩 전진합니다. 윈도보다 짧은 소스는 `Maybe.None`을 산출합니다.

`zip_longest(other)`는 두 커서를 독립적으로 폴링합니다. 한쪽이 끝나면 이후 각 쌍에서 그 자리는 `Maybe.None`이 됩니다. 두 쪽 모두 끝나면 지핑된 커서가 종료됩니다.

`step_by(n)`은 첫 번째 항목을 산출하고 그 사이에 건너뛴 항목들을 드롭합니다. `inspect(f)`는 호출자가 읽는 순서대로 산출된 각 항목을 콜백에 한 번씩 빌려줍니다. 콜백이 반환된 후 호출자는 동일한 항목을 받습니다.

`cloned()`는 양쪽 끝에서 산출된 각 참조마다 항목의 `Clone.clone`을 한 번씩 호출합니다. 빈 폴링에서는 복제를 건너뜁니다. `cycle()`은 시작 커서의 복제본을 저장합니다. 현재 커서가 끝나면 그 커서를 드롭하고 새 복제본을 한 번 폴링합니다. 그 폴링이 비어 있으면 호출은 `Maybe.None`을 반환합니다.

`enumerate().next_back()`은 빈 커서를 포함하여 뒤쪽을 폴링하기 전에 내부 커서의 정확한 길이를 읽습니다. 역방향 읽기도 정방향 읽기와 동일한 0 기반 인덱스를 유지합니다.

`scan(state, f)`는 내부 커서가 항목을 산출할 때 `f`를 호출합니다. 콜백은 저장된 상태를 변경하고 `Maybe.None`을 반환할 수 있습니다. 이후 폴링은 갱신된 상태에서 계속됩니다.

`filter(predicate)`는 산출할 항목을 찾을 때까지 항목을 검사합니다. 조건자는 방문하는 각 항목에 대한 공유 참조를 받습니다. 양방향 커서에서 `next_back()`은 역순으로 항목을 검사합니다.

내부 커서가 양방향이고 정확한 크기를 가질 때, `take(n).next_back()`은 처음 `n`개 항목 중 마지막으로 남은 항목을 산출합니다. 반환하기 전에 그 접두사 너머의 모든 항목을 드롭합니다. `skip(n)`이 건너뛰는 도중 `Maybe.None`을 만나면 그 폴링도 `n`에 포함됩니다. 이후 호출은 남은 건너뛰기 횟수로 계속 진행합니다.

`flat_map(f)`는 `f`가 반환한 각 커서를 순서대로 읽습니다. 콜백은 도달한 외부 항목마다 한 번씩 실행됩니다. 현재 내부 커서가 처음 `Maybe.None`을 반환한 뒤에 다음 외부 항목을 읽습니다. 외부 커서가 fuse되어 있으면 결과 커서도 마찬가지로 fuse됩니다.

`flatten()`은 각 외부 항목에 `into_iter()`를 호출해 내부 항목들을 순서대로 산출합니다. 내부 커서에서 나온 첫 번째 `Maybe.None`은 그 내부 커서를 끝냅니다. 외부 커서가 fuse되어 있으면, 내부 커서들이 `Maybe.None` 이후에 재개할 수 있더라도 평탄화된 커서는 fuse된 상태가 됩니다.

`intersperse(separator)`가 반환하는 커서는 연속된 각 항목 쌍 사이에 저장된 구분자를 한 번씩 복제합니다. `intersperse_with(make_separator)`는 같은 위치에서 제공된 팩토리를 호출합니다. 빈 입력과 단일 항목 입력에는 구분자를 사용하지 않습니다. 두 어댑터 모두 구분자를 산출하기 전에 다음 항목을 먼저 읽고 다음 호출을 위해 그 항목을 보관합니다.

`interleave`는 첫 번째 커서에서 읽은 다음 두 번째 커서에서 읽으며, 두 커서가 모두 항목을 산출하는 동안 번갈아 진행합니다. 한 커서가 소진되면 다른 커서가 나머지 항목을 제공합니다. 동일한 항목 타입을 가진 두 개의 fuse된 커서는 하나의 fuse된 커서를 만듭니다. 예를 들어 `1, 2, 3`과 `7`을 인터리빙하면 `1, 7, 2, 3`이 산출됩니다.

### 관용적 체이닝 {#idiomatic-chains}

```verum
// 0..100 중 홀수의 제곱합
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// 1000보다 큰 첫 번째 소수
let p = count_from(1001).find(|n| is_prime(n));

// 정렬된 리스트에서 중복을 제거하고 쉼표로 연결
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// 길이별로 그룹화한 Map<Int, List<Text>> 생성
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### 트랜스듀서 (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) {#transducers-transducer-statefultransducer-reducer-reduceresult}

트랜스듀서는 기반 소스나 누산기와 독립적으로 시퀀스 변환을 합성하며, 랭크-2 다형 스텝 함수(`fn<R>(...)`)를 사용해 단일 패스로 실행합니다. 네 가지 타입과 `Continue`, `Reduced` 생성자는 모두 `core.base`에서 재내보냅니다.

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// 메서드: unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* 랭크-2 다형 스텝 변환 */ };
public type StatefulTransducer<A, B, S> is { /* 초기 상태 + 상태 유지 랭크-2 변환 */ };
```

#### 무상태 및 상태 유지 트랜스듀서 팩토리 (`Transducer` 모듈) {#stateless-and-stateful-transducer-factories-transducer-module}

| 팩토리 | 결과 타입 | 동작 |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | 사용자 정의 랭크-2 스텝 변환을 감쌉니다. |
| `Transducer.identity()` | `Transducer<A, A>` | 모든 원소를 변경 없이 통과시킵니다. |
| `Transducer.map(f)` | `Transducer<A, B>` | 각 원소에 `f: fn(A) -> B`를 적용합니다. |
| `Transducer.filter(pred)` | `Transducer<A, A>` | `pred(&item)`이 `true`인 원소만 유지합니다. |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | `f: fn(A) -> Maybe<B>`로 매핑하고 `Maybe.None`을 버립니다. |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | `pred(&item)`이 참인 동안 원소를 통과시킨 뒤 `ReduceResult.Reduced`를 알립니다. |
| `Transducer.inspect(f)` | `Transducer<A, A>` | 스트림을 변경하지 않고 `f(&item)`을 호출합니다. |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | `first: Transducer<A, B>` 다음에 `second: Transducer<B, C>`를 합성합니다. |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | `List<Transducer<A, A>>`를 왼쪽에서 오른쪽으로 폴드합니다. |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | 최대 `n`개의 원소를 산출한 뒤 조기 중단합니다. |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | 처음 `n`개의 원소를 건너뜁니다. |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | `pred`를 만족하는 선행 원소들을 건너뜁니다. |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | 연속된 중복을 제거합니다(`A: Eq + Clone`). |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | 각 원소를 0 기반 인덱스와 쌍으로 묶습니다. |

사용자 정의 상태 유지 트랜스듀서는 `StatefulTransducer.new(initial, transform)`으로 생성하고 `into_parts()`로 언팩할 수 있습니다. `Iterator`를 통해 트랜스듀서를 구동합니다:

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R` (`ReduceResult.Reduced`에서 단락 평가를 수행합니다. 크로스 모듈 `Iterator` 리시버는 현재 `reduce_with`를 호출하기 전에 중간 어댑터가 필요합니다)

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### 주의 사항 — 소비된 이터레이터 재사용 {#pitfall-re-using-a-consumed-iterator}

이터레이터는 `Clone`을 구현하지 않는 한 일회용입니다. 이터레이터의 일부만 소비하고 나중에 계속 순회하려면 `.by_ref()`를 사용하십시오.

### 이터레이터 생성자와 역순 어댑터 {#iterator-constructors-and-reverse-adapter}

`core.base`는 `core.base.iterator`의 독립 실행형 이터레이터 생성자와 타입들을
재내보내기합니다: `range`, `range_inclusive`, `empty`, `once`,
`once_with` (`OnceWith`), `repeat`, `repeat_n`, `repeat_with`
(`RepeatWith`), `count_from`, `from_fn`, `unfold`, `successors` 및
양방향 역순 어댑터 `Rev`.

---

## Cell (내부 가변성) {#cells-interior-mutability}

### `Cell<T>` — 복사 기반, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // requires T: Clone
c.replace(100);      // returns old value
c.take();            // returns value, leaves Default (T: Default)
c.update(|v| v + 1); // apply function in-place
```

### `RefCell<T>` — 런타임 대여 검사, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // panics if any borrow active
    w.push(1);
}
{
    let r = rc.borrow();           // panics if mutable borrow active
    print(f"{r.len()}");
}

// 패닉하지 않는 변형:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — 일회 쓰기 {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — 지연 계산 {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // computes on first call, caches
```

### 프로토콜 구현 {#protocol-implementations}

| 타입 | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (내부 가변성) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (내부 가변성) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | 예 | `T: Clone+Debug` | `T: Clone+Display` |

`Cell`과 `RefCell`은 의도적으로 **`Hash`를 생략**합니다. 내부 가변성으로 인해 `Map<Cell<T>, V>`에 삽입한 뒤 조회하기 사이에 담긴 값(그리고 그 해시값)이 변할 수 있어 맵 불변식이 깨지기 때문입니다. `OnceCell<T>`는 일회 쓰기 전용이므로, 일단 `set()`이 성공하면 `Eq`와 `Hash` 모두 영구히 동일한 값을 보게 되어 Hash–Eq 불변식이 유지되며 `Map<OnceCell<T>, V>`도 건전하게 동작합니다.

`Cell` / `OnceCell`의 `Display`는 내부 값의 `Display`에 투명하게 위임하며, 래퍼는 사용자용 렌더링에서 보이지 않습니다. `RefCell`의 `Display`는 활성 가변 대여가 없을 때는 동일하게 동작하고, 그렇지 않으면 센티널 `<borrowed>`로 폴백합니다(가변 대여와 동시에 `fmt`를 위해 공유 대여를 내어주는 것은 동적 대여 검사를 위반하므로, 포매터 내부에서 패닉을 일으키는 것보다 센티널을 출력하는 편이 낫기 때문입니다).

스레드 안전한 동등 타입은 [`core.sync`](/ko/docs/stdlib/sync)(`AtomicInt`, `Mutex`, `RwLock`, `OnceLock`)를 참고하십시오.

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| 타입 | 의미 |
|---|---|
| `Heap<T>` | 고유 힙 할당; CBGR로 추적됨 |
| `Shared<T>` | 원자적 참조 카운팅; `T: Send + Sync`이면 `Send + Sync` |
| `Weak<T>` | `Shared<T>`에 대한 비소유 참조(순환 참조 방지) |
| `Cow<T>` | 쓰기 시 복제(clone-on-write) — `.to_mut()`를 호출하기 전까지 `&T` 대여 유지 |
| `Pin<T>` | 값을 감싸고 이에 대한 공유 접근을 제공 |
| `ManuallyDrop<T>` | 자동 드롭을 방지하도록 `T`를 감쌈 |
| `MaybeUninit<T>` | 초기화되지 않았을 수 있는 메모리를 감쌈; 안전한 초기화 |

### `Heap<T>` {#heap}

`Heap<T>`는 하나의 할당을 소유합니다. 소유자를 값으로 전달하면 소유권이 이전됩니다. 페이로드를 대여하기 위해 `as_ref()`와 `as_mut()`는 소유자에 저장된 세대(generation) 및 에포크(epoch)를 할당 헤더와 비교합니다. 일치하지 않으면 패닉이 발생합니다.

**생성**

```verum
Heap.new(value: T) -> Heap<T>                          // panics on OOM
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // bit-pattern 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // non-panicking
```

`Heap.new_default()`와 `Heap<T>`의 `Default` 구현은 `T.default()`가 반환하는 값을 할당합니다. 레코드는 자신의 `Default` 구현을 통해 초기 필드 값을 제공할 수 있습니다.

**역참조 (CBGR 검사 적용)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // implicit deref via Deref protocol — same CBGR check
```

**페이로드 추출 또는 이전**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()`는 값을 밖으로 이동시키고 할당을 해제합니다. `into_raw()`는 할당을 살아 있는 상태로 유지하며 이에 대한 책임을 호출자에게 넘깁니다. 소유권을 되찾으려면 `into_raw()`가 반환한 포인터로 `unsafe` 블록 안에서 `Heap.from_raw(p)`를 한 번 호출하십시오. `leak()`은 소유자를 소비하고 가변 참조를 반환합니다. 소유자가 스코프를 벗어난 뒤에도 할당은 살아 남습니다.

**CBGR 내부 검사**

소유자와 그 할당 헤더를 검사하려면 다음 메서드를 사용하십시오.

```verum
h.generation()         -> UInt32     // cached value from construction
h.epoch()              -> UInt16     // cached value from construction
h.is_valid()           -> Bool       // both gen + epoch agree with header
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // re-read header atomically (Acquire)
h.current_epoch()      -> UInt16     // re-read epoch from header
h.header_epoch()       -> UInt32     // alias of current_epoch (UInt32 shape)
h.capabilities()       -> UInt16     // header capability bits
h.header_size()        -> Int        // CBGR header byte size (32)
```

`generation()`과 `epoch()`은 소유자에 저장된 값을 읽습니다. `header_generation()`과 `current_epoch()`은 획득(Acquire) 순서로 할당 헤더에서 해당 값을 읽습니다.

**프로토콜 구현**

| 프로토콜 | 바운드 | 동작 |
|---|---|---|
| `Deref` / `DerefMut` | 항상 | `*h`는 `as_ref` / `as_mut`를 호출합니다(CBGR 검사 적용) |
| `Drop` | 항상 | 활성 해저드 도메인이 없을 때는 페이로드 드롭 및 `cbgr_dealloc`으로 빠른 경로(fast-path) 처리하고, 그렇지 않으면 `core.mem.hazard.retire_cbgr_with_drop`에 위임하여 세대를 즉시 무효화한 뒤 어떤 `HazardGuard` / `ThinRefGuard<T>`라도 블록을 고정하고 있는 동안 페이로드 드롭과 할당 해제를 지연시킵니다. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — 독립적인 할당 |
| `Debug` | `T: Debug` | `Heap(<inner>)` 형태로 감싸서 출력 |
| `Display` | `T: Display` | 투명함 — `T.fmt`에 위임하며 래퍼는 보이지 않음 |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>`와 `Weak<T>` {#shared-and-weak}

```verum
// `new` is the only associated function here; the rest are METHODS.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

약한 핸들의 값 복사본과 명시적인 `clone()`은 각각 하나의 약한 관찰자(observer)를 추가합니다. 핸들을 레코드에 저장하면 그 레코드도 자체 관찰자를 가집니다. 마지막 강한 소유자가 드롭된 후에도 기존 관찰자들은 여전히 복사될 수 있으며, 이들의 `upgrade()` 호출은 `Maybe.None`을 반환합니다.

`Weak<T>`는 정체성(identity) 기반의 **`Eq`**와 **`Hash`**를 제공합니다. 두 `Weak<T>`는 동일한 `Shared<T>` 할당에서 생성되었을 때만(`pointer + generation + epoch`가 일치할 때만) 같다고 비교됩니다. 이는 약한 핸들에 대해 건전한 유일한 동등성 정의입니다. 내부 값을 비교하려면 업그레이드 후 역참조가 필요한데, 다른 스레드가 비교 도중 마지막 `Shared`를 드롭하면 업그레이드가 실패해 추이성(transitivity)이 깨질 수 있기 때문입니다. 정체성 동등성 덕분에 `Map<Weak<T>, V>`(순환 방지 캐시, 약한 키 기반 관찰자 레지스트리)가 동작합니다. `Weak<T>`의 `Debug`는 사후 분석 덤프에서 원시 포인터를 노출하지 않도록 `Weak { gen: N, epoch: M, alive }` 또는 `… dropped }` 형태로 렌더링합니다.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // clones if Borrowed
```

### `Pin<T>` {#pin}

`Pin<T>`(`public type affine Pin<T> is { storage: Heap<T> }`)는 래퍼가 이동하더라도 주소가 변하지 않는 `Heap<T>` 할당 안에 페이로드를 소유합니다. `get_ref()` / `as_ref()`를 통한 공유 접근은 모든 `T`에 대해 페이로드를 제자리에 유지합니다.

`pin.set(value)`에는 `T: Unpin`이 필요합니다. 이는 교체값을 저장하고 이전 값을 반환합니다. 호출자는 그 값의 소유권을 넘겨받으며 `T`가 선형(linear) 타입일 때 반드시 소비해야 합니다. `pin.into_inner()`를 호출하면 페이로드를 추출합니다(역시 `T: Unpin` 필요).

### 원시 포인터 및 메모리 헬퍼 {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // mem leaks
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // 제자리에서 두 값 교환
copy(dst, src, count)                          // 겹침 안전 복사
copy_nonoverlapping(dst, src, count)           // 겹치지 않는 복사
memcmp(a, b, count)                            // 원시 바이트 비교
slice_from_raw_parts(ptr, len)                 // unsafe &[T]
slice_from_raw_parts_mut(ptr, len)             // unsafe &mut [T]
try_alloc(layout)  try_alloc_zeroed(layout)    // 실패 가능한 할당
try_realloc(ptr, old_layout, new_size)
```

### 프로토콜 구현 — Display는 투명하고 Debug는 감싼다 {#protocol-implementations-display-is-transparent-debug-is-wrapped}

`core.base.memory`의 스마트 포인터 타입들은 **Display**와 **Debug** 사이에 의도적인 비대칭성을 따릅니다:

| 타입 | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — 보이지 않는 래퍼 | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — 보이지 않는 래퍼 | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — 보이지 않음 | `Borrowed(<inner>)` / `Owned(<inner>)` |

**근거**:

  * `Display`는 **사용자용 렌더링**(`print(x)`, `f"…{x}…"`, 네트워크 프로토콜 오류 본문, 로그 줄)을 위한 것입니다. 박스 스타일 포인터는 이 계층에서 개념적으로 보이지 않아야 합니다. `print(Heap.new(42))`는 `Heap(42)`가 아니라 `42`를 출력해야 합니다.

  * `Debug`는 **구조화 로그 페이로드**(`core.base.log.{trace,debug,info,warn,error}`, `f"…{x:?}…"`, gdb 스타일 덤프, 스냅샷 직렬화기)를 위한 것입니다. 여기서는 래퍼 자체가 정보입니다. 장애 분석 중에 `Heap("hello")`와 원시 `"hello"`를 구분할 수 있어야 "힙에 소유된 값"인지 스택 값인지 판별할 수 있습니다.

이러한 분리는 위의 [Display + Debug + Eq 3종 세트 계약](#the-display-debug-eq-triple-error-type-contract)과 일치합니다. 모든 공개 표준 라이브러리 포인터 타입은(내부 타입의 바운드에 따라) `Display + Debug + Eq + Hash + Clone + Default + Ord`를 제공합니다.

전체 메모리 원시 요소는 [`mem`](/ko/docs/stdlib/mem)을 참고하십시오.

---

## `panic`과 단언문(assertion) {#panic-and-assertions}

### 패닉 발생 {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // immediate; no unwinding
exit(code) -> !
```

### 단언문 {#assertions}

핵심 단언문 — 항상 활성화되며 실패 시 패닉을 일으킵니다:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

확장 단언문(참조 품질 수준의 테스트를 위해 추가됨 — **[도구 → 테스트](/ko/docs/tooling/testing)** 참고):

```verum
// 허용 오차를 둔 Float 비교 — 모든 Float 타입 값에는 assert_eq 대신
// 이것을 사용하십시오. 산술 연산 후에 직접적인 IEEE-754 동등성이 원하는 결과인 경우는 거의 없습니다.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// 닫힌 범위 검사: v < lo 이거나 v > hi 이면 실패합니다.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// &List<T>에 대한 오름차순 정렬 검사. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// 포함 여부 검사. O(n) 선형 탐색.
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// 클로저가 패닉을 일으키기를 기대합니다. 패닉이 발생하면 성공하고,
// 클로저가 정상 반환되면 단언문이 실패합니다. catch_unwind로 구현됩니다.
assert_panics<T>(f: fn() -> T, msg: Text)
```

디버그 전용 변형 — 릴리스 빌드에서는 제거됩니다:

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### 마커 {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### 패닉 포착 {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

콜백이 작업을 `await`할 때는 `catch_unwind_async`를 사용하십시오. 정상 반환은 `Result.Ok(value)`를 산출합니다. 해당 콜백을 통해 되감기(unwind)되는 패닉은 동기 연산과 동일한 메시지와 소스 위치를 산출합니다.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### 컴파일 타임 헬퍼 {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

스택 되감기(unwinding)가 활성화되어 있을 때 콜백이 패닉을 일으키면 `catch_unwind`는 `Result.Err(PanicInfo)`를 반환합니다. `panic_at`으로 발생한 패닉의 경우 `info.location()`은 기록된 파일, 줄, 열을 `Maybe.Some`에 담아 반환합니다. `panic(message)`의 경우에는 `Maybe.None`을 반환합니다. `resume_unwind`는 원래 메시지와 위치를 보존합니다.

안전하지 않은(unsafe) 함수 [`core.sys.init.set_panic_handler`](./sys.md#initialization)는 패닉이 시작될 때 한 번 실행되는 콜백을 설치합니다. 이 콜백은 `&SysInitPanicInfo`를 통해 메시지, 파일, 줄, 열 정보를 전달받습니다. 컴파일러는 해당 호출과 캡처된 모든 값의 정리가 중단(suspend) 없이 완료됨을 증명할 수 있어야 합니다. 기본 핸들러는 패닉 세부 정보를 표준 오류에 기록합니다.

### `dbg` — 출력 후 값 통과 {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — 프로세스 환경 {#env-process-environment}

### CLI 인자 {#cli-arguments}

`args()`는 프로그램 이름과 그 뒤를 잇는 인자들을 `List<Text>`로 반환합니다. 인터프리터에서 인덱스 0은 입력 경로입니다. 네이티브 실행 파일에서는 운영체제가 제공한 프로그램 이름입니다. 프로그램에 전달된 빈 인자와 리터럴 `--` 값도 각각 하나의 위치를 차지합니다.

`args_count()`는 항목 개수를 반환합니다. `arg(i)`는 하나의 항목을 `Maybe<Text>`로 읽으며 리스트 범위를 벗어난 인덱스에 대해서는 `Maybe.None`을 반환합니다. `args_os()`는 동일한 항목들을 텍스트로 순회하는 `Args` 이터레이터를 반환합니다. OS 경계에서 잘못된 형태의 UTF-8은 표준 대체 문자로 디코딩됩니다.

### 환경 변수 {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // iterator over (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError`는 `NotPresent | NotUnicode(List<Byte>)`입니다.

`vars()`는 프로세스 환경의 스냅샷을 생성합니다. 각 쌍에는 이름과 그 값이 포함되며, 빈 값이나 값 내부에 포함된 `=` 문자도 그대로 유지됩니다. 호출 이후에 이루어진 변경 사항은 새 이터레이터에 반영됩니다.

### 표준 위치 {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME or USERPROFILE
user() -> Maybe<Text>           // USER or USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL or COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP or /tmp
```

### 플랫폼 정보 {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" or "windows"
```

### 종료 {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### 경로 유틸리티 {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // splits PATH-style string
```

---

## `Data` — 동적 타입 값 {#data-dynamic-typed-value}

스키마를 미리 알 수 없을 때(예: 임의의 JSON 설정을 읽을 때) `Data`가 JSON과 유사한 동적 값으로 사용됩니다:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### 생성 및 파싱 {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### 타입 조건자 및 접근자 {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### 객체 및 배열 접근 {#object-and-array-access}

객체는 `Text` 키를, 배열은 `Int` 인덱스를 사용합니다. 대괄호 연산은 저장된 `Data` 값을 선택하므로 `root["items"][0]` 같은 표현식으로 중첩된 값에 접근할 수 있습니다. 존재하지 않는 키, 범위를 벗어난 인덱스 또는 잘못된 컨테이너 종류는 패닉을 일으킵니다.

macOS에서는 배열과 두 번째 필드를 포함하는 `Data` 객체를 생성하는 도중 첫 번째 조회가 일어나기 전에 네이티브 코드가 중단(abort)될 수 있습니다. 인터프리터는 동일한 객체를 생성하고 인덱싱할 수 있습니다.

| 연산 | 결과 |
|---|---|
| `value.get(key)`, `value.at(index)` | 슬롯이 존재하면 `Maybe.Some`에 담긴 공유 참조. |
| `value.get_mut(key)`, `value.at_mut(index)` | `Maybe.Some`에 담긴 가변 참조. 이를 통해 값을 쓰면 컨테이너가 갱신됩니다. |
| `value.keys()`, `value.values()` | 객체의 키 또는 값 목록(선택적). |

선택적 조회는 누락된 키, 음수 또는 범위 밖 인덱스, 또는 다른 종류의 컨테이너에 대해 `Maybe.None`을 반환합니다. `Data.Null`을 담은 슬롯은 여전히 `Maybe.Some`을 산출합니다.

### 병합 및 텍스트 출력 {#merging-and-text-output}

`value.merge(&other)`와 `value.deep_merge(&other)`는 값을 결합합니다. `value.to_json()`은 JSON을 렌더링하고 `value.to_json_pretty()`는 들여쓰기를 추가합니다. 객체 키와 텍스트 값은 따옴표로 감싸지고 이스케이프 처리됩니다. `value.to_string()`은 텍스트 값의 원본 문자를 반환하며 다른 배리언트에는 압축된 JSON 형식을 사용합니다.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

타입이 지정된 스키마의 경우 `@derive(Serialize, Deserialize)`가 붙은 전용 레코드 타입을 우선 사용하십시오 — 아래 [`serde.vr`](#serialisation-serialize-deserialize)를 참고하십시오.

---

## 직렬화 — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

포맷은 이중 프로토콜인 `Serializer` / `Deserializer`의 구현이 제공합니다(JSON, TOML, YAML 등 포맷별로 하나씩). 대부분의 사용자 타입은 `@derive(Serialize, Deserialize)`만 붙이고 [`core.encoding`](/ko/docs/stdlib/encoding) 또는 [`core.configuration`](/ko/docs/stdlib/configuration)의 포맷 드라이버가 직렬화를 구동하도록 맡기면 됩니다.

헬퍼 빌더:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | 포맷 드라이버가 레코드를 시작할 때 활성 직렬화기를 대여합니다. |
| `RecordSerializer.serialize_field(name, &value)` | 필드 이름을 쓴 다음, 값이 동일한 포맷으로 자신을 직렬화하도록 요청합니다. |
| `RecordSerializer.end()` | 작성기(writer)를 소비하고 해당 포맷의 `serialize_none()` 출력을 반환합니다. |

이름 오류가 발생하면 포맷이 값을 받기 전에 필드 쓰기를 중단합니다. 값 오류는 이름이 쓰인 뒤 호출자에게 반환됩니다. 스칼라 카운터만 저장하는 포맷은 필드 쓰기 성공 후 또는 필드 오류 처리 후에 동일한 작성기로 `end()`를 호출해 마무리할 수 있습니다. 포맷이 필드 값에 대한 참조를 보관한다면, 그 값은 포맷이 이를 사용하는 동안 살아 있어야 합니다.

`SerdeError`는 공통 오류 타입이며, `unexpected_type(expected, found)`, `missing_field(name)`, `unknown_field(name)` 등의 생성자를 포함합니다.

---

## `error` — 백트레이스 및 체인 {#error-backtraces-and-chains}

`StackFrame`은 함수 이름, 파일 이름, 줄 및 열을 제공합니다. `Backtrace`의 프레임은 `frames()`를 통해 가장 안쪽에서 바깥쪽 순서로 읽습니다.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| 메서드 | 결과 |
|---|---|
| `Backtrace.capture()` | 인터프리터에서 현재 VBC(Verum 바이트코드) 호출 스택을 캡처합니다. 네이티브 코드는 빈 추적을 반환합니다. |
| `Backtrace.from_frames(frames)` | 전달받은 프레임들을 순서대로 유지합니다. |
| `bt.frames()` | 프레임 리스트를 대여합니다. |
| `bt.is_empty()`, `bt.len()` | 리스트가 비어 있는지 여부와 포함된 프레임 수를 보고합니다. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### 체인 렌더링 {#chain-rendering}

`format_error_chain(&error)`는 첫 번째 설명을 반환한 뒤 각 원인(source)마다 `caused by: `로 시작하는 한 줄을 이어서 반환합니다. `ErrorChain.new(&error)`는 `Iterator`와 `IntoIterator`를 모두 구현하며 동일한 설명들을 순서대로 산출하므로, `for cause in ErrorChain.new(&error)` 루프에서 직접 소비하거나 `next()`로 수동 구동할 수 있습니다. 이터레이터가 한 번 `Maybe.None`을 반환하면 이후 호출도 계속 `Maybe.None`을 반환합니다.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — 구조화 로깅 프로토콜 {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaque */ };
```

### 레벨 생성자 (자유 함수) {#level-constructors-free-functions}

`LogLevel.Trace` 대신 자유 함수 스타일의 `mount` 임포트를 선호하는 곳에서 사용합니다:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` 자체는 `Eq`, `Ord`, `Clone`, `Copy`, `Hash`, `Display`, `Debug`, `Default`(기본값은 `Info`)를 구현하며, `severity()` → `0..4`와 `name()` → `"TRACE".."ERROR"`가 주요 접근자입니다.

### `LogRecord` 생성 {#logrecord-construction}

*체이닝 가능한 빌더 메서드 (각 메서드는 새 레코드를 반환합니다):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | 3-인자 표준 생성자 |
| `LogRecord.simple(level, message)` | 단축 생성자, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — 명령형 빌더 {#logrecordbuilder-imperative-builder}

제어 흐름 경로에 걸쳐 레코드를 조립하는 위치(예: 최종 확정 전에 조건부로 필드를 붙이는 경우)에 사용합니다:

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

기본값: `Info` / 빈 메시지 / 필드 없음 / 소스 위치 없음.

### 제공자(provider)를 통한 로깅 {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn`, `error`는 자신의 레벨과 메시지를 현재 스코프의 로거로 전달합니다. 이러한 연산을 사용하는 함수에는 `using [Logger]`를 선언하고 `provide`로 백엔드를 공급하십시오.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger`는 메시지를 버립니다. 애플리케이션 백엔드를 제공하려면 해당 타입에 `Logger.log`와 `Logger.is_enabled`를 구현하십시오. 중첩된 `provide Logger`는 해당 블록 동안 안쪽 백엔드를 선택하고 블록이 끝나면 바깥쪽 백엔드를 복원합니다. [컨텍스트 제공자](./context.md)

---

## `coinductive` — 생산성 및 쌍모방(bisimulation) 분석 {#coinductive-productivity-bisimulation-analysis}

재귀 호출과 그 가드 깊이(guard depth)를 기록하려면 `corec_call`을 사용하십시오. `check_productivity`는 가드되지 않은 호출의 이름을 보고합니다. 관측된 동작을 다루려면 `trace`를 사용해 레이블이 지정된 관측들로부터 추적을 생성하십시오.

`bisimilar_up_to(left, right, depth)`는 레이블과 페이로드를 순서대로 비교합니다. `Distinct.divergence_at`은 한쪽에만 존재하는 관측을 포함하여 처음으로 다른 관측의 0 기반 인덱스입니다. `Bisimilar.observed_depth`는 요청된 상한 내에서 일치한 관측의 개수를 셉니다. 상한이 0이면 두 추적 중 어느 것도 검사하지 않습니다.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## 강제 변환 마커 프로토콜 (`core.base.coercion`) {#coercion-marker-protocols-core-base-coercion}

Ring 0 (`primitive`, `core.prelude`에서 재내보내기). `core.base.coercion`은 타입 검사기의 하드코딩된 타입 이름 목록을 `implement` 블록을 통해 옵트인하는 빈 마커 프로토콜로 대체합니다.

| 프로토콜 | 단일화기 강제 변환 규칙 | 대표적인 구현 타입 |
|---|---|---|
| `IntCoercible` | 산술, 비교, 인덱싱 컨텍스트에서 양방향 `Self ↔ Int` 강제 변환(런타임 변환은 여전히 `Cast` / `From<Int>`에 의존). | FFI 핸들, `FileDesc`, `Duration`, 비트플래그 |
| `TensorLike` | 수학 표현식에서 양방향 `Float ↔ Tensor<Float>` 강제 변환. | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **선언적 마커 전용** — 단일화기가 읽지 않으며, 독자에게 `[i: Int]` 인덱싱 지원을 문서화합니다. | `List<T>`, 슬라이스, `Range` |
| `RangeLike` | `(Maybe<USize>, Maybe<USize>)` 슬라이스 범위 형태가 기대되는 곳에 구간 값을 허용합니다. | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | OS/ABI 경계를 넘나드는 양방향 `[Byte]` ↔ 패킹된 FFI 레코드 강제 변환. | `Sockaddr`, `SockaddrIn`, 플랫폼 `sockaddr` 레코드 |
| `SizedNumeric` | 크기 지정 수치 타입과 스칼라 래퍼 간의 교차 강제 변환; **`Numeric`과 구분됨**(산술 메서드 불필요). | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | 순서가 있는 단일 매개변수 컨테이너 `C<T>`가 기대되는 곳에 고정 크기 배열 리터럴 `[T; N]`을 허용합니다. | `List<T>` (순서 없는 집합/맵에는 구현하지 **마십시오**) |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## 원시 타입 메서드 (`primitives.vr`) {#primitive-methods-primitives-vr}

내장 수치, 불리언 및 문자 타입(`core/base/primitives.vr`)에 정의된 고유 메서드입니다. 주요 항목만 발췌했으며 전체 크기 지정 정수(`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`) 매트릭스는 소스를 참고하십시오.

부호 있는 정수 및 부호 없는 정수 리시버의 경우, `x.min(y)`와 `x.max(y)`는 리시버의 정수 순서를 사용하여 더 작거나 더 큰 피연산자를 선택합니다. `lo <= hi`일 때 `x.clamp(lo, hi)`는 구간 아래에서는 `lo`를, 위에서는 `hi`를, 구간 안에서는 `x`를 반환합니다. 세 메서드 모두 `Int128`과 `UInt128`을 포함하여 전체 정수 너비를 보존합니다.

수치 메서드 `value.format_width(width, fill)`은 기본 10진수 텍스트를 렌더링하고 왼쪽에 채움 문자를 넣습니다. 부호도 너비에 포함됩니다. 예를 들어 채움 문자가 `.`이고 너비가 4일 때 `-7`은 `..-7`로 렌더링됩니다. 숫자의 길이 이하인 너비를 지정하면 모든 자릿수가 보존됩니다.

수치 메서드 `to_ne_bytes`와 `from_ne_bytes`는 컴파일 대상의 바이트 순서를 사용합니다. 각 값은 자신의 전체 저장 너비를 차지합니다. 예를 들어 `Int`는 8개 원소의 `List<Byte>`를 생성하고 `UInt128`은 16개 원소의 `List<Byte>`를 생성합니다. 이 리스트들은 독립적으로 소유되며 가변입니다. `Int32`, `UInt32` 및 부동소수점 타입은 고정 바이트 배열을 사용합니다. `ISize`와 `USize`는 대상 포인터의 바이트 단위 너비와 일치하는 길이의 `List<Byte>`를 사용합니다. `from_ne_bytes`에 전달되는 리스트는 반드시 리시버 타입이 요구하는 정확한 바이트 수를 포함해야 합니다.

### `Int` (64비트 부호 있는 정수) {#int-64-bit-signed}

```text
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmetic:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
checked:      checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturating:   saturating_add, saturating_sub, saturating_mul, saturating_pow
overflowing:  overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euclidean:    div_euclid, rem_euclid
conversion:   to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

모든 `Int`에 대해 크기가 표현 가능해야 한다면 `n.unsigned_abs()`를 사용하십시오. 그 `UInt64` 결과는 `Int.MIN`의 크기를 정확하게 `9223372036854775808_u64`로 표현합니다. 10진수 텍스트를 파싱하려면 `text.parse_int()`(`core.text`) 또는 `FromStr`을 사용하십시오.

### `Float` (64비트 IEEE 754) {#float-64-bit-ieee-754}

```text
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
constructors: Float.infinity(), Float.neg_infinity(), Float.nan()
classify:     is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmetic:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trig:         sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
bytes/bits:   to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion:   to_int, to_text, to_precision(n), format_width
```

10진수 텍스트를 `Float`로 파싱하려면 `text.parse_float()`(`core.text`) 또는 `FromStr`을 사용하십시오.

`Float32`는 IEEE 754 binary32 정밀도를 사용합니다. `Float`에서의 캐스트, `_f32` 리터럴, 그리고 `Float32` 바인딩에 대입된 리터럴은 모두 해당 정밀도로 반올림됩니다. 예를 들어 `16777217.0 as Float32`는 다시 확장하면 `16777216.0`이 됩니다. `Float32.to_bits()`는 `UInt32`를 반환합니다. `1.0_f32`의 인코딩은 `0x3f800000`이며, `1e-40`은 binary32에서 비정규(subnormal) 수입니다.

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 or 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool`은 `Display`, `Debug`, `ToString`을 구현합니다(`"true"` / `"false"` 생성). 텍스트에서 불리언을 파싱하려면 `text.parse_bool()`(`core.text`)을 호출하십시오.

### `Char` {#char}

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

추가 유니코드 분류(`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`, ASCII 헬퍼 및 `CharPattern`)는 [`core.text`](/ko/docs/stdlib/text#char)에 위치합니다.

### `Byte` (`UInt8`의 별칭) {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

`Byte`는 `UInt8`의 타입 별칭이므로, 모든 `UInt8` 상수(`MIN = 0`, `MAX = 255`, `BITS = 8`)와 수치/비트 메서드(`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix` 등)도 함께 사용할 수 있습니다. `Int`에서 변환할 때는 명시적 캐스트(`n as Byte`)나 검사된 `TryFrom`을 사용하십시오.

---

## 버전 관리, 패턴 매칭 및 문자열 거리 {#ids-and-versioning}

:::info{title="고유 식별자는 core.id에 위치합니다"}
UUID(RFC 9562 v4/v7), ULID, NanoID 및 Snowflake ID 생성기는 Ring 2 [`core.id`](/ko/docs/stdlib/id)에 속합니다(`mount core.id.{uuid, ulid, nanoid, snowflake};`).
:::

### `semver` — 시맨틱 버저닝 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer`는 공개 필드(`major: UInt64`, `minor: UInt64`, `patch: UInt64`, `pre_release: List<Text>`, `build_meta: List<Text>`)와 함께 접근자 메서드 `major()`, `minor()`, `patch()`(`UInt64` 반환) 및 `prerelease_identifiers()`(`&List<Text>` 반환, 릴리스 버전의 경우 비어 있음)를 노출합니다. `SemVer.parse`는 전체 버전 문자열을 읽습니다. `SemVer`는 `Display`(빌드 메타데이터 포함), `Debug`(`SemVer(...)`), `Eq`, `Ord`, `Clone` 및 `Hash`를 구현합니다.

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp`는 major, minor, patch 순으로 버전을 정렬합니다. 같은 번호에서는 프리릴리스(prerelease)가 정식 릴리스보다 앞섭니다. 프리릴리스 식별자는 순서대로 비교하며, 숫자 식별자가 영숫자 식별자보다 앞섭니다. 공통 접두사가 같으면 더 짧은 리스트가 먼저 옵니다. 빌드 메타데이터는 우선순위에 영향을 주지 않습니다.

`compare_prerelease`는 식별자를 검증하지 않고 파싱된 `&List<Text>`와 프리릴리스 부분만 비교해 `Ordering`을 반환합니다. 숫자 프리릴리스 식별자는 `UInt64`를 초과할 수 있습니다.

### 버전 요구 사항 {#version-requirements}

[배포된 의존성](/ko/docs/reference/verum-toml#version-requirements)에는 `core.base.semver_constraint.parse_cargo`를 사용하십시오. `parse_extended`와 그 별칭 `parse`는 `||` 대안과 비교 연산자 사이의 공백 또는 탭도 허용합니다. 각 대안에는 최대 32개의 비교를 사용할 수 있습니다. 하이픈 범위와 괄호는 지원되지 않습니다.

두 파서 모두 `Result<SemVerConstraint, SemVerConstraintError>`를 반환합니다. 숫자 버전 구성 요소는 `UInt64` 범위 내에 있어야 합니다. 이러한 구성 요소와 숫자 프리릴리스 식별자에서 선행 0은 유효하지 않습니다. 프리릴리스 및 빌드 접미사에는 완전한 `major.minor.patch` 버전이 필요합니다.

`matches_default`는 일치하는 대안 중 하나가 동일한 major, minor, patch를 가진 프리릴리스를 명시적으로 언급한 경우에만 프리릴리스를 수락합니다. `matches_allow_prerelease`는 이 조건을 제거하지만 비교 조건은 여전히 검사합니다. 빌드 메타데이터는 매칭에 영향을 주지 않습니다.

### `glob` — 셸 스타일 패턴 매칭 {#glob-shell-style-pattern-matching}

Ring 2 (`data`). `mount core.base.glob;`로 마운트하십시오.

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // *는 /를 넘지 않음

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| 함수 / 타입 | 시그니처 / 배리언트 |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>` (대소문자 구분) |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool` (단발성 컴파일 + 매칭; 잘못된 패턴 시 `false` 반환) |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape` (`Display`, `Debug`, `Eq`) |

| 형태 | 일치 대상 |
| ---- | ------- |
| `*` | 구분자가 아닌 문자의 시퀀스 |
| `**` | 임의 개수의 경로 세그먼트 |
| `?` | 구분자가 아닌 단일 문자 |
| `[abc]` / `[a-z]` / `[!abc]` | 문자 클래스 / 범위 / 부정 (`^`도 허용) |
| `\c` | 리터럴 `c` |

`**`는 표준 `.gitignore` / 워크스페이스 매니페스트 관례인 `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)`를 따릅니다. 매칭은 재귀적 백트래킹 없이 단일 불리언 행 위에서 최악의 경우 `O(|pattern| * |path|)` 시간으로 반복 실행됩니다.

### `string_distance` — Levenshtein & Jaro-Winkler (`core.base.string_distance`) {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Ring 2 (`data`). 오타 제안, 퍼지 검색 및 레코드 연계를 위한 바이트 수준 편집 거리 및 유사도 헬퍼입니다. `mount core.base.string_distance;`로 마운트하십시오.

| 함수 | 시그니처 | 비고 |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | 정확한 편집 거리(삽입/삭제/치환); 롤링 행(rolling row)을 통해 `O(m * n)` 시간, `O(min(m, n))` 공간. |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | 행의 모든 셀이 `max`를 초과하면 조기에 `Maybe.None`으로 중단합니다. |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | `[0.0, 1.0]` 범위의 Jaro 유사도. |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | 기본 유사도가 `0.7` 이상일 때 최대 4바이트 공통 접두사 가중치(`0.1 * prefix * (1 - jaro)`)를 적용한 Jaro 유사도. |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | `max_distance` 이내의 `(best_index, distance)`를 반환합니다. |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | `levenshtein`의 편의용 `Text` 래퍼. |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | `jaro`의 편의용 `Text` 래퍼. |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | `jaro_winkler`의 편의용 `Text` 래퍼. |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | `max_distance` 이내에서 가장 가까운 후보의 복제본을 반환합니다. |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | 거리 오름차순으로 정렬된 상위 `n`개의 `(candidate, distance)` 쌍(동률 시 입력 순서 우선). |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## 루트 결과 별칭과 버전 상수 {#root-result-aliases-and-version-constants}

`core.base`는 편의 결과 별칭 `TextResult<T>` (`Result<T, Text>`) 및
`StdResult<T>` (`Result<T, Error>`)와 함께 표준 라이브러리 버전 상수
`VERSION` (`&Text`), `VERSION_MAJOR` / `MAJOR_VERSION`,
`VERSION_MINOR` / `MINOR_VERSION`, `VERSION_PATCH` / `PATCH_VERSION`도
내보냅니다.

---

## 함께 보기 {#see-also}

- **[collections](/ko/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/ko/docs/stdlib/text)** — `Text`(UTF-8 문자열), `Char`, 포매터, 정규표현식, 태그된 리터럴.
- **[mem](/ko/docs/stdlib/mem)** — CBGR 할당자 및 `Heap` / `Shared` 하부 구현.
- **[sync](/ko/docs/stdlib/sync)** — `Cell`의 스레드 안전 동등 타입, 원자적 연산, `Mutex`, `RwLock`.
- **[언어 → 패턴](/ko/docs/language/patterns)** — `Maybe` / `Result`와 함께 쓰이는 패턴 문법.
- **[언어 → 오류 처리](/ko/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
