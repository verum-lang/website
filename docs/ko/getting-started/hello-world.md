---
sidebar_position: 4
title: "Hello, World"
description: "첫 번째 Verum 프로그램 — 표준 출력, 정제 타입, 그리고 실제 동작하는 SMT 검증을 살펴봅니다."
locale: "ko"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/ko/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

5분 분량의 실습입니다. 이 과정을 마치면 다음을 경험하게 됩니다.

- 프로젝트 생성하기
- Verum 프로그램 실행하기
- 정제 타입과 SMT 솔버가 실제로 동작하는 모습 확인하기
- 전형적인 Verum 파일의 구조 이해하기

**사전 요구 사항:** [설치](/ko/docs/getting-started/installation) —
`verum --version`이 정상적으로 동작해야 합니다.

## 프로젝트 생성하기 {#create-a-project}

`verum new`는 사용할 언어 프로파일을 묻습니다. Verum은 기본 검증 및 안전성 설정을 다르게 선택하는 세 가지 프로파일(`application`, `systems`, `research`)을 제공합니다. `--profile`을 전달해 처음부터 지정할 수 있습니다.

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

스캐폴딩은 다음 항목을 생성합니다.

- **`verum.toml`** — 패키지 매니페스트(`Verum.toml`도 허용됨). cog 이름, 버전, 의존성, 검증 기본값, 빌드 프로파일, 런타임 설정을 담습니다.
- **`src/main.vr`** — 바이너리의 진입점(라이브러리의 경우 `src/lib.vr`).
- **`tests/`**, **`benches/`**, **`examples/`** — 빌드 시스템이 자동으로 인식하는 표준 하위 디렉터리.

프로젝트에 맞는 프로파일을 선택하세요.

| 프로파일 | 기본값 |
|---|---|
| `application` | `unsafe` 블록 금지, 정제 + 런타임 검사, 기본 안전 보장(권장) |
| `systems` | `unsafe` 블록 및 `&unsafe T` 허용, 수동 메모리 제어, FFI 활성화 |
| `research` | 의존 타입 + 정형 증명 + SMT 검증 |

전체 매니페스트 스키마는 [프로젝트 구조](/ko/docs/getting-started/project-structure)를 참조하세요.

## 기본 프로그램 {#the-default-program}

`application` 프로파일로 생성된 `src/main.vr`의 내용은 다음과 같습니다.

```verum
// hello — Verum 애플리케이션
// 프로파일: application (기본 안전, @unsafe 없음)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // 시맨틱 타입: List (Vec 아님), Text (String 아님), Maybe (Option 아님)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

두 가지를 주목할 필요가 있습니다.

1. **`print`는 매크로가 아니라 함수입니다.** `!`도 없고 `println!`도 없습니다.
   표준 출력은 명시적인 컨텍스트가 필요하지 않은 소수의 내장 연산 중 하나입니다. 전체 목록은 [reference/builtins](/ko/docs/reference/builtins)를 참조하세요.
2. **컨텍스트 의존성은 명시적입니다.** 함수가 데이터베이스, 로거, 시계 또는 내장 연산 이외의 무언가를 필요로 할 때는 `fn handle(...) using [Database, Logger, Clock]`처럼 선언합니다. 전역 변수도 없고 `@Autowired`도 없습니다. 전체 전파 규칙은 [컨텍스트 시스템](/ko/docs/language/context-system) 장에서 다룹니다.

## 빌드 및 실행 {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp`(`--tier interpret`의 축약형)는 VBC(Verum 바이트코드)로 컴파일한 뒤 네이티브 실행 파일을 링크하지 않고 바로 실행합니다. `verum new`가 다음 단계로 `verum build`와 `verum run`을 안내하더라도, 빠른 피드백만 원할 때는 `--interp`로 시작하면 초기 LLVM AOT 컴파일을 건너뛸 수 있습니다. CLI는 실행 시간도 보고하며, 이는 머신과 프로그램에 따라 달라집니다.

명시적인 모드를 지정하지 않으면 프로젝트 실행은 매니페스트의 `[codegen].tier` 설정을 따르며, 기본값은 `"aot"`입니다. 네이티브 바이너리를 컴파일하고 실행하려면 `verum run --aot`을 사용하고, 나중에 실행할 바이너리를 빌드만 하려면 다음과 같이 실행합니다.

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

릴리스 프로파일은 기본적으로 최적화를 활성화하고 디버그 단언(assertion)을 비활성화합니다. 실행 파일에서 심볼을 제거하려면 스트립을 명시적으로 요청하세요.

```bash
verum build --release --strip
```

바이너리 크기와 실행 시간은 프로그램, 타깃 및 빌드 구성에 따라 다릅니다. 배포하려는 워크로드를 직접 측정하세요.

## 포맷 문자열 다루기 {#play-with-a-format-string}

포맷 문자열은 `f"..."`를 사용합니다.

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

출력:

```
Hello, Verum v1!
```

`f"..."` 내부의 보간(splicing)은 각 표현식에 대해 타입 검사를 수행합니다. `{name}`과 `{version}`은 모두 추론되며 각각의 `Display` 구현을 통해 변환됩니다. `{value:04}` 스타일의 포맷 지정자를 포함한 전체 포맷 리터럴 문법은 [language/tagged-literals](/ko/docs/language/tagged-literals)를 참조하세요.

## 정제 타입 추가하기 {#adding-a-refinement-type}

정제 타입은 타입에 술어(predicate)를 결합합니다. 모든 값은 컴파일 타임에 검사되는 이 조건을 만족해야 합니다.

`src/main.vr`을 다음과 같이 수정하세요.

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting`은 정제 술어로 제약된 `Text`이며, `name`은 `self.len() <= 50`으로 상한이 정해져 있습니다. 입력 매개변수에 상한을 두었기 때문에 반환 계약을 증명할 수 있습니다. 제약 없는 임의의 `Text`였다면 `"Hello, " + name + "!"`의 길이가 100바이트를 넘을 수 있어 어떤 솔버도 `Greeting`을 증명할 수 없었을 것입니다. `name.len() <= 50`이면 모든 반환값의 길이가 8에서 58 사이가 되므로 `!self.is_empty() && self.len() < 100`이 항상 성립합니다.

정제 조건이 솔버의 결정 가능(decidable) 단편 안에 속하는 경우 SMT 백엔드가 의무를 정적으로 해소하며 **런타임 검사가 전혀 생성되지 않습니다**. `application` 프로파일에서는 솔버가 정적으로 해소하지 못한 모든 검사가 런타임 단언으로 폴백됩니다.

## 불가능한 정제에 대한 컴파일러 거부 확인하기 {#seeing-the-compiler-reject-an-impossible-refinement}

`verum verify`를 사용하면 SMT 백엔드를 통해 정제 의무를 해소할 수 있습니다. 컴파일러가 명백히 반증할 수 있는 정제를 시도해 봅시다.

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // 컴파일 오류: 0은 {self > 0}을 만족하지 않음
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

`application` 프로파일에서 `verum build`는 정적 검사가 처리하지 못한 정제에 대해 런타임 검사로 폴백합니다. 별도의 `verum verify` 진입점은 전용 SMT 파이프라인을 실행하며, 술어의 이론 조합에 따라 어댑터나 포트폴리오를 선택하는 `verum_smt::SmtBackendSwitcher`를 통해 라우팅됩니다. 솔버가 증명한 정제는 런타임에서 제거되고, 해소하지 못한 정제는 `application` 프로파일 아래에서 런타임 단언으로 이어집니다.

유계되지 않은 입력에 대한 정제(예: 임의의 `Text` 매개변수로 구성된 f-문자열의 길이 상한 지정)의 경우, SMT 처리 가능 여부는 해당 술어가 선택된 솔버의 결정 가능 단편에 맞는지에 달려 있습니다. 전체 결정 매트릭스는 [verification/gradual-verification](/ko/docs/verification/gradual-verification)을 참조하세요.

## 테스트 추가하기 {#adding-a-test}

`verum new`는 이미 두 개의 기본 테스트(`test_example`, `test_semantic_types`)가 포함된 `tests/main_test.vr`을 생성해 두었습니다. 이 테스트들도 지금 추가하는 테스트와 함께 실행되므로 두 개 대신 네 개의 테스트가 실행되더라도 놀라지 마세요. `tests/greet_test.vr`을 생성합니다. 테스트 파일은 자신이 속한 cog에 대해 `mount`가 필요 없습니다. 테스트가 동일한 cog의 일부이므로 `greet`가 스코프에 포함되어 있습니다.

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

테스트를 실행하세요.

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test`는 각 테스트를 네이티브 바이너리로 빌드하여 실행합니다(헤더의 `tier=aot`). 따라서 첫 번째 실행에서는 테스트마다 AOT 컴파일 비용이 듭니다. 이 컴파일 시간과 실행 환경에 따라 달라지므로 여기서는 소요 시간을 생략했습니다.

:::note{title="두 번째 테스트에서 `let result: Text`를 사용하는 이유"}

`greet`는 `Text`의 정제 타입인 `Greeting`을 반환합니다. 이 값에 대해 `.contains`를 호출하면 AOT 메서드 디스패치를 거치게 되는데, 현재 이 경로에서는 기반 타입 정보를 잃고 중단됩니다. `verum test`는 기본적으로 `tier=aot`으로 실행되므로, 인터프리터에서는 통과하더라도 해당 테스트는 실패하게 됩니다. 기반 타입으로 바인딩하면 이를 회피할 수 있습니다. 같은 값에 대한 `.len()`과 `.is_empty()`는 영향을 받지 않으므로 첫 번째 테스트에는 타입 표기가 필요하지 않습니다.

:::

`@test`는 함수를 테스트로 표시합니다. 테스트는 기본적으로 병렬 실행됩니다. 테스트 필터링 및 옵션은 [tooling/cli](/ko/docs/tooling/cli)를 참조하세요.

## 지금까지 한 작업 {#what-you-just-did}

지금까지 다음 작업을 완료했습니다.

- `verum new`로 프로젝트를 생성했습니다.
- 컴파일러 내장 함수 `print`(`using [...]` 절이 필요 없음)를 호출하고, `FileSystem`, `Logger` 또는 사용자 정의 `IO` 컨텍스트와 같은 런타임 의존성이 필요할 때 `using [...]`로 명시적으로 선언하는 방식을 확인했습니다.
- 반환 불변식을 증명할 수 있도록 유계 입력을 갖는 정제 타입 검사 함수를 작성했습니다.
- `verum verify`가 충족 불가능한 정제를 컴파일 타임 오류로 거부하는 것을 확인했습니다.
- 테스트를 작성하고 실행했습니다.

이것이 일상적인 Verum 개발의 전체 모습입니다. 모든 프로그램은 다음과 같은 구조를 따릅니다.

1. `print` 같은 내장 연산은 간결하게 유지하면서, 외부 런타임 의존성은 `using [...]` 컨텍스트로 명시적으로 선언합니다(컴파일 타임에 추론되는 `IO`나 `Pure` 같은 계산 속성과는 별개입니다).
2. 타입에는 불변식(정제)을, 함수에는 계약(`requires` / `ensures`)을 부여합니다.
3. 정적 검사기가 증명할 수 있는 것은 컴파일러가 검증하고, 나머지는 SMT가 해소합니다.
4. 증명이 아직 작성되지 않은 곳에서만 런타임 단언으로 폴백합니다.

## 다음 단계 {#next}

- **[멘탈 모델과 로제타 스톤](/ko/docs/getting-started/mental-model)** —
  Rust, TypeScript, Go, C++와의 1:1 문법 비교표 및 다섯 가지 핵심 패러다임 전환.
- **[언어 둘러보기](/ko/docs/getting-started/tour)** — 10분 만에 살펴보는 언어의 나머지 기능.
- **[프로젝트 구조](/ko/docs/getting-started/project-structure)** —
  `verum.toml`, 모듈, cog 패키지, 작업 공간 레이아웃.
- **[타입 지정 CLI 도구 튜토리얼](/ko/docs/tutorials/cli-tool)** — 작지만 실용적인 프로그램을 처음부터 구축하기(30분).
- **[엔지니어링 원칙](/ko/docs/foundations/principles)** — 모든 Verum 설계 결정을 이끄는 열 가지 엔지니어링 원칙.
