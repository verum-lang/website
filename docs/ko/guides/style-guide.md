---
sidebar_position: 2
title: 스타일 가이드
description: 명명 규칙, 포매팅, 임포트, 관용구 — 표준 라이브러리가 따르는 컨벤션입니다.
locale: "ko"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/ko/docs/guides/style-guide"
---

# 스타일 가이드 {#style-guide}

`core/`와 컴파일러 자체가 사용하는 컨벤션입니다. `verum fmt`가 적용하며,
`verum lint`가(재정의 설정과 함께) 강제합니다.

## 빠른 시작 {#quick-start}

이 가이드의 모든 명명 및 포매팅 규칙(`SCREAMING_SNAKE_CASE` 상수,
`UpperCamelCase` 타입과 배리언트, `snake_case` 함수, 정규화된 배리언트 매칭)을
따르는 참조 스니펫입니다:

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## 한눈에 보는 치트 시트 {#style-cheat-sheet}

| 요소 | 컨벤션 | 예시 |
|---|---|---|
| 타입, 레코드, 합 타입 배리언트, 프로토콜 | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| 함수, 메서드, 지역 변수, 필드, 모듈 | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| 상수 및 정적 변수 | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| 가시성 | `public`, `public(cog)`, `public(super)`, 기본값은 private | `public fn open(...)` |
| 포매팅 (`verum.toml` `[fmt]`) | 공백 4칸, `max_width = 100`, 후행 쉼표, 정렬된 `mount` | `verum fmt --check` |
| 테스트 | `tests/*.vr` 아래 최상위 `@test` / `@property` | `verum test` |

## 명명 규칙 {#naming}

### 타입 {#types}

`UpperCamelCase`를 사용합니다. 타입 생성자(배리언트)도 같은 표기법을 따릅니다.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### 프로토콜 {#protocols}

`UpperCamelCase`를 사용하며, 보통 동사나 형용사로 짓습니다.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### 함수, 메서드, 변수 {#functions-methods-variables}

`snake_case`를 사용합니다.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### 상수 및 정적 변수 {#constants-statics}

`UPPER_SNAKE_CASE`를 사용합니다.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### 모듈 {#modules}

`lower_snake_case`를 사용하며, 개념을 나타낼 때는 단수형을, 여러 인스턴스를
모아둔 모듈일 때는 복수형을 사용합니다.

```
core.net.tcp           // 개념
core.collections       // 타입 모음
core.math.linalg       // 하위 영역
```

### 제네릭 매개변수 {#generic-parameters}

대문자 한 글자로 쓰되, 가능한 한 의미를 담습니다. 단일 타입 매개변수에는
`T`, 키/값에는 `K`/`V`, 오류에는 `E`, 함수에는 `F`, 상태에는 `S`,
이터레이터에는 `I`를 사용합니다.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### 수명 {#lifetimes}

Verum에서는 시그니처에 수명 애너테이션이 필요하지 않습니다 — CBGR(권한 기반
세대 참조)과 이스케이프 분석이 참조 안전성을 관리합니다. 수명 토큰(`'a`, `'b`)은
가독성이나 다른 언어로부터의 마이그레이션을 위해 파서에서 허용되지만,
버려지며 빌림 제약 조건을 강제하지 않습니다. 관용적인 Verum 코드에서는
생략하세요.

## 포매팅 {#formatting}

`verum fmt`가 기준입니다. `verum fmt`가 강제하는 주요 규칙은 다음과 같습니다:

- **공백 4칸 들여쓰기.** 탭을 사용하지 않습니다.
- **줄 너비 100자.** URL과 긴 리터럴은 예외입니다.
- **후행 쉼표(trailing comma)**를 여러 줄 리스트 / 튜플 / 레코드에 사용합니다.
- **한 줄에 하나의 문장.** 예외: 최대 80자까지의 한 줄 제어 흐름
  (`if x { foo() } else { bar() }`).
- **타입 명시는 바인딩 쪽에 둡니다**: `let x = 42 : Int;`가 아니라
  `let x: Int = 42;`로 씁니다.

### 중괄호 {#braces}

여는 중괄호는 선언과 같은 줄에 둡니다:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

다음과 같이 쓰지 않습니다:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### 필드 초기화식 {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

레코드 갱신을 위한 `..other`는 마지막에 두며 후행 쉼표를 붙이지 않습니다:

```verum
let v2 = User { name: "Bob", ..user };
```

## 임포트 {#imports}

### 순서 {#ordering}

1. 표준 라이브러리 (`mount core.*`).
2. 외부 cog.
3. 현재 cog (`mount self.*`, `mount super.*`, `mount cog.*`, 또는 하위 모듈 상대 경로 `mount .submod.*`).

그룹 사이에는 빈 줄을 하나 둡니다. 그룹 내에서는 알파벳순으로 정렬합니다.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// 예시용 외부 cog
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### 글롭 임포트 {#glob-imports}

프렐류드 성격의 모듈(`mount core.*`)에서는 허용됩니다. 그 외의 곳에서는
피하고, 무엇을 가져오는지 명시적으로 적습니다.

## 가시성 {#visibility}

- 기본값은 비공개(private)입니다. 내보내는 API에는 `public`(`pub`도
  동의어로 허용됨)을 사용합니다.
- cog 범위 접근을 표현하려면 `public(cog)`(또는 `pub(cog)`)을 사용합니다.
  `internal`은 별개의 수식자이며 접근 검사기에서 정의된 모듈 내부로만
  제한됩니다.
- 제한된 접근에 의존하기 전에 [임포트 가시성 제한 사항](/ko/docs/language/modules#visibility)을
  확인하세요: 소스 임포트는 이러한 항목을 거부할 수 있으며, 일부 프로젝트
  로딩 경로는 해당 제한을 보존하지 못합니다.
- 공개 항목에는 `///` 문서 주석을 작성합니다.

## 문서화 {#documentation}

- `///` 문서 주석은 뒤따르는 항목에 붙습니다.
- `//!` 내부 문서 주석은 감싸는 모듈에 붙습니다.
- 예제가 풍부한 문서 주석을 선호합니다. 표준 라이브러리가 이 방식을 적극 활용합니다.

```verum
/// 값을 두 배로 만들며, `Int.MAX`에서 포화(saturating)됩니다.
///
/// # Examples
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## 오류 {#errors}

- 사소하지 않은 함수에서는 텍스트 오류보다 타입이 지정된 오류 합 타입을 선호합니다:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- `core.base.Error`(텍스트 기반 포괄 오류)는 간단한 스크립트나 가장 안쪽
  래퍼(wrapper)에만 남겨둡니다.
- 오류 체인이 명확하게 렌더링되도록 오류 타입에 `Display`(및 필요한 경우
  `Debug`)를 명시적으로 구현하고, 구조적 동등성과 복제에는 `@derive(Clone, Eq)`를
  사용합니다(일반 소스 경로에서는 `W0507`을 방출하는 `@derive(Debug, Display, Error)`를
  피하십시오).

## 정제 컨벤션 {#refinement-conventions}

- 정제 조건은 짧고 결정 가능하게 유지합니다. 긴 조건은 이름 있는 술어를 가진
  순수 헬퍼로 뺍니다.

  ```verum
  // 좋은 예
  type Positive is Int { self > 0 };

  // 리팩터링한 예
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- 장식용으로 정제 조건을 붙이지 않습니다. 호출자나 피호출자 어느 쪽도
  이득을 얻지 못한다면 정제 조건을 제거합니다.

## 참조 {#references}

- 기본값으로 `&T`를 사용합니다. 이스케이프 분석이 승격하도록 둡니다.
- 검사가 제거되었음을 컴파일 타임에 보장받고 싶을 때는(핵심 핫 경로)
  `&checked T`를 사용합니다.
- `&unsafe T`는 의무를 설명하는 `// SAFETY: ...` 주석과 함께만 사용합니다.

## 컨텍스트 절 {#context-clauses}

- 주입되는 의존성을 논리적 순서대로 나열합니다: 데이터 자원 먼저,
  로깅이나 알림 컨텍스트 다음, 계측/메트릭 마지막.
  (컨텍스트는 `using [...]`를 통해 런타임 의존성 주입을 선언하며,
  `Pure`, `IO`, `Async`, `Mutates`와 같이 컴파일러가 추론하는 계산 속성은
  별도로 추적되며 `using`에 절대 나타나지 않습니다.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- 실제로 사용하는 것만 정확히 선언합니다 — "혹시 몰라서" 컨텍스트를
  추가하지 마세요. 정적 분석기가 사용되지 않는 컨텍스트를 표시합니다.

## 비동기 {#async}

- 비동기 퓨처의 이름은 상태가 아니라 작업에 따라 짓습니다: `user_future`가
  아니라 `fetch_user`.
- `Poll`에 대한 깊은 중첩 `match`보다 짧은 `.await` 체인을 선호합니다.
- 호출자가 반환하기 전에 완료되어야 하는 동시성 작업에는 단독 `spawn`보다
  `nursery { }`를 선호합니다.

## 테스트 {#tests}

- 테스트는 `src/`와 분리하여 `tests/` 아래에 둡니다 — `verum test`는
  `tests/` 아래의 `.vr` 파일을 재귀적으로 탐색합니다.
- 단위 및 통합 테스트에는 `@test`, 매개변수화 테스트에는 `@test_case(...)`,
  속성 기반 테스트에는 `@property`를 사용합니다.
- 테스트 이름은 `fn test_<무엇을>_<어떤상황에서>()` 또는
  `fn <무엇이>_should_<결과>()` 형식으로 짓습니다.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## 커밋 메시지 (cog 전역 컨벤션) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - 새 기능
fix(area): ...        - 버그 수정
perf(area): ...       - 성능 개선
refactor(area): ...   - 기능 변경 없는 리팩터링
docs(area): ...       - 문서 전용 변경
test(area): ...       - 테스트 전용 변경
build(area): ...      - 빌드 시스템 변경
```

## 포매터 설정 {#formatter-configuration}

`verum.toml`(또는 `.verum.toml`)에서 `verum fmt`를 설정합니다:

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

CI에서는 `verum fmt --check`를, 에디터 저장 시 자동 포매팅 연동에는
`verum fmt --stdin`을 사용합니다. `fmt: off` 같은 인라인 주석 마커는
`verum fmt`가 인식하지 않으며, 실행 단위로 파싱 오류 처리를 재정의하려면
`--on-parse-error fallback|skip|error`를 사용합니다.

## 함께 보기 {#see-also}

- **[모범 사례](/ko/docs/guides/best-practices)** — 더 큰 그림의
  패턴.
- **[FAQ](/ko/docs/guides/faq)** — 자주 묻는 질문에 대한 빠른 답변.
