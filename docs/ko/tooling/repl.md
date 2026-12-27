---
sidebar_position: 6
title: REPL
description: "전체 타입 검사기, 표준 라이브러리, 스크립트 프렐류드 및 VBC(Verum 바이트코드) 인터프리터로 구동되는 대화형 Verum 터미널 세션."
locale: "ko"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/ko/docs/tooling/repl"
---

# REPL {#repl}

`verum repl`은 전체 Verum 컴파일 파이프라인, 내장 표준 라이브러리,
온디맨드 스크립트 프렐류드(prelude), 그리고 VBC(Verum 바이트코드)
인터프리터로 구동되는 대화형 터미널 세션을 제공합니다. 프로젝트 탐색,
에디터 진단, 기록된 결과가 포함된 그래픽 워크스페이스가 필요하면
[Studio](/ko/docs/tooling/studio)를 사용하세요.

## 빠른 시작 {#quick-start}

이 독립 실행 함수를 파일로 실행하거나 `fib`를 `verum repl`에 직접 붙여넣어
대화형 표현식을 평가하세요:

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## 실행 {#launching}

```bash
verum repl
```

프롬프트에 표현식, 바인딩 또는 선언을 직접 입력합니다.

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

순수 표현식은 자동으로 평가되어 값을 표시합니다. 명시적 출력 호출(`print(...)`,
`println(...)`)과 제어 흐름 문장은 중복 출력 없이 실행됩니다.

## 표현식, 바인딩 및 재정의 {#expressions-bindings-and-redefinition}

- **지속적인 런타임 바인딩**: `let` 바인딩(`let x = ...`, `let mut count = 0`)은
  타입 어노테이션 없이도 모든 런타임 값(`List`, `Map`, `Text`, 레코드,
  클로저 및 `?`로 언래핑된 값)에 대해 프롬프트 간에 유지됩니다.
  `let x = ...`를 다시 입력하면 이전 바인딩을 깔끔하게 섀도잉(shadowing)합니다.
- **재정의 가능한 선언**: 최상위 `fn`, `type`, `protocol`, `const`,
  `static`, `implement`, `context`, `mount` 항목이 프롬프트 간에
  유지됩니다. 이름 있는 `fn`, `type`, `protocol`, `const`, `static`을
  다시 정의하면 중복 심볼 오류를 발생시키는 대신 기존 정의를 깔끔하게
  교체합니다.
- **실패한 입력은 세션을 손상시키지 않습니다**: 구문, 타입 또는 런타임
  오류가 발생하면 실패한 셀만 롤백하고 이전의 유효한 모든 바인딩과 선언은
  보존합니다.
- **온디맨드 스크립트 프렐류드**: 스크립팅 도우미(`args`, `env`, `read_file`,
  `write_file`, `json`, `toml`, `Regex`, `sh#"..."`, `glob`, `Duration`,
  `Instant`, `Http1Client`)는 수동 `mount` 문 없이도 자동으로 사용할 수
  있습니다.

## 대화형 편집 및 여러 줄 입력 {#interactive-editing-and-multi-line-input}

대화형 Unix 터미널에서 `verum repl`은 내장 줄 편집 기능을 제공합니다.

- **커서 및 줄 편집**: 좌/우 화살표, Home(`Ctrl-A`), End(`Ctrl-E`),
  Backspace, Delete, 끝까지 지우기(`Ctrl-K`), 시작까지 지우기(`Ctrl-U`),
  단어 삭제(`Ctrl-W`), 화면 지우기(`Ctrl-L`), 줄 취소(`Ctrl-C`).
- **영구 이력**: 위/아래 화살표로 `~/.verum/repl_history`에 세션 간
  저장된 명령 이력을 탐색할 수 있습니다.
- **탭 자동 완성**: `:commands`, Verum 키워드, 스크립트 프렐류드 이름,
  활성 세션 바인딩 및 선언을 자동 완성합니다.
- **비-TTY 폴백**: 표준 입력이 파일이나 셸 명령에서 파이프되는 경우
  REPL은 이스케이프 시퀀스 없이 일반 줄 읽기로 자동 전환됩니다.

소괄호 `()`, 대괄호 `[]`, 또는 중괄호 `{}`가 열려 있는 동안(문자열
리터럴과 주석 내부의 구분 기호는 무시) 프롬프트는 `...`로 바뀝니다.
대기 중인 여러 줄 버퍼를 버리려면 `:clear` 또는 `Ctrl-C`를 사용하세요.

## 명령(`:`) {#commands}

| 명령 | 동작 |
| --- | --- |
| `:help`, `:h` | 명령 도움말과 예제를 표시합니다. |
| `:quit`, `:q`, `:exit` | REPL 세션을 종료하고 이력을 저장합니다. |
| `:type`, `:t <expr>` | 타입 검사기를 사용해 `<expr>`의 Verum 타입을 추론하고 표시합니다. |
| `:load`, `:l <file>` | `.vr` 파일에서 선언을 파싱, 검증하여 세션으로 불러옵니다. |
| `:time <expr>` | `<expr>`을 평가하고 컴파일 및 실행 소요 시간을 보고합니다. |
| `:bindings`, `:b` | 활성 세션의 `mount`, 선언 및 `let` 바인딩을 나열합니다. |
| `:history` | 최근 세션 명령 이력을 출력합니다. |
| `:source` | 조합된 세션 소스를 출력합니다. |
| `:status` | 파이프라인 및 세션 요약을 표시합니다. |
| `:clear`, `:c` | 대기 중인 여러 줄 버퍼를 버립니다. |
| `:reset`, `:r` | 모든 세션 바인딩, 선언 및 대기 중인 입력을 지웁니다. |

REPL 평가 성공은 런타임 실행 근거이지 형식 증명이 아닙니다. 함수 계약을
형식적으로 검증하려면 [CLI 검증](../verification/gradual-verification.md)을
사용하세요.

## CLI 옵션 및 언어 기능 재정의 {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| 플래그 | 효과 |
| --- | --- |
| `--preload FILE` | 첫 프롬프트를 표시하기 전에 `FILE`의 선언을 파싱, 검증하여 불러옵니다. |
| `--skip-verify` | 더 빠른 대화형 반복을 위해 정적 증명 해소를 건너뛰고 자동 검증 모드 대신 런타임 검증 모드로 세션을 시작합니다. |
| `--tier interpret\|aot\|check` | `[codegen].tier`를 재정의합니다. |
| `--cbgr managed\|checked\|mixed\|unsafe` | `[runtime].cbgr_mode`를 재정의합니다. |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | `[runtime].async_scheduler`를 재정의합니다. |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | GPU 코드 생성 및 백엔드 선택을 전환합니다. |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | 타입 시스템 기능 게이트(`[types]`)를 전환합니다. |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | 안전성 제약 조건(`[safety]`)을 재정의합니다. |
| `--no-compile-time`, `--no-derive` | 컴파일 타임 평가 또는 `@derive(...)` 확장(`[meta]`)을 비활성화합니다. |
| `--dap` / `--no-dap`, `--dap-port PORT` | DAP 통합 플래그(`[debug]`)를 구성합니다. |
| `-Z KEY=VAL` / `--set KEY=VAL` | 상위 수준 플래그 위에 적용되는 반복 가능한 매니페스트 스타일 재정의입니다(예: `-Z types.universe_polymorphism=true` 또는 `-Z runtime.cbgr_mode=checked`). |

`verum repl`은 Application 프로필 기준 기능 집합을 합성한 뒤 상위 수준 플래그와
`-Z` 재정의를 순서대로 적용합니다(충돌 시 `-Z`가 우선합니다).

## 파일 미리 불러오기 {#preloading-files}

첫 프롬프트 전에 `--preload`로 선언을 불러오거나, 세션 내부에서
`:load`로 동적으로 불러올 수 있습니다.

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## REPL 외부에서 스크립트 실행하기 {#running-scripts-outside-the-repl}

대화형 세션에 진입하지 않고 한 줄 명령, 표준 입력 파이프라인 또는
파일 스크립트를 실행하려면 `verum -e '<expr>'`, `verum -`,
`verum script.vr`, 또는 `verum watch script.vr`을 사용하세요.
[스크립트 모드](../getting-started/script-mode.md)와
[처음 한 시간](../getting-started/first-hour.md)을 참고하세요.

## 함께 보기 {#see-also}

- [Studio](./studio.md)
- [CLI 레퍼런스](../reference/cli-commands.md)
- [스크립트 모드](../getting-started/script-mode.md)
