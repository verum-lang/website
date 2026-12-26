---
sidebar_position: 2
title: 처음 한 시간
description: "Studio 작업 공간을 열고, 프로그램과 스크립트를 실행하며, 유계 함수 계약을 검증해 봅니다."
locale: "ko"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/ko/docs/getting-started/first-hour"
---

# Verum과 함께하는 처음 한 시간 {#your-first-hour-with-verum}

Verum Studio를 사용해 소스를 편집하고 검사한 뒤, 동일한 Verum 도구 체인으로 프로그램을 실행하고 함수 계약을 검증해 보겠습니다. 아래의 각 예제는 하나의 완전한 파일입니다.

## 작업 공간 열기 {#open-a-workspace}

[Verum을 설치](/ko/docs/getting-started/installation)하고 빈 디렉터리를 만든 뒤 해당 디렉터리를 엽니다.

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

명령이 출력한 URL을 엽니다. 세션 자격 증명은 비공개로 유지하세요. 설치된 버전에 Studio 명령이 포함되어 있지 않다면 [독립 실행형 Studio 빌드 안내](/ko/docs/tooling/studio#start-a-workspace)를 따르세요.

Studio는 파일 탐색기, 편집기 및 결과 패널을 제공합니다. 작업 아이콘 위에 마우스를 올리면 레이블과 단축키를 볼 수 있습니다. 설정(Settings)을 열어 인터페이스 언어나 키 바인딩을 변경할 수 있습니다. Studio는 로컬에서 실행되며 사용자 계정의 권한으로 프로그램을 실행하므로 신뢰할 수 있는 코드가 있는 작업 공간에서 사용하세요.

## 완전한 프로그램 실행하기 {#run-a-complete-program}

다음 내용을 작업 공간에 `main.vr`로 저장하고, 탐색기(Explorer)를 새로고침한 뒤 파일을 여세요.

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

**Check source**(**Check** 버튼)를 선택한 다음 **Run source**(**Run**)를 선택합니다. 프로그램은 `49`를 출력합니다. 편집기에 포커스가 있는 상태에서 Command/Ctrl + Shift + Enter는 **Check source**를 실행하고, Command/Ctrl + Enter는 **Run source**를 실행합니다. 두 작업 모두 제출된 편집기 버퍼를 사용하므로, 저장하지 않은 편집 내용도 그에 맞는 자체 결과를 얻을 수 있습니다. Command/Ctrl + S를 누르면 소스가 디스크에 저장됩니다.

동일한 작업을 터미널 명령으로 수행할 때는 저장된 파일을 사용합니다.

```bash
verum check main.vr
verum run --interp main.vr
```

인수를 `8`로 바꾸고 다시 실행하면 출력이 `64`가 됩니다. 이전 결과를 기준으로 현재 코드를 판단하기 전에 결과(Results) 패널에서 선택된 실행의 소스 식별 정보와 상태를 확인하세요. 실행이 성공했다는 것은 해당 입력에서 일어난 동작을 확인할 뿐, 모든 정수에 대해 함수를 증명하는 것은 아닙니다.

## 스크립트로 실험하기 {#experiment-with-a-script}

다음 내용을 `experiment.vr`로 저장하고 Studio에서 여세요.

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

**Run source**(**Run**)를 선택하면 `42`가 출력됩니다. 셔뱅(`#!`)은 스크립트 파싱을 선택하여 `fn main()` 없이 최상위 문장을 작성할 수 있게 해줍니다. 저장된 동일한 스크립트를 터미널에서 직접 실행할 수도 있습니다.

```bash
verum experiment.vr
```

스크립트는 애플리케이션과 동일한 Verum 언어 및 표준 라이브러리를 공유합니다. 인수, 권한 및 실행 백엔드에 대한 자세한 내용은 [스크립트 모드](/ko/docs/getting-started/script-mode)를 참조하세요.

## 유계 계약 검증하기 {#verify-a-bounded-contract}

다음 완전한 프로그램을 `increment.vr`로 저장하세요.

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

사전 조건(`requires`)은 허용되는 입력을 `0`에서 `99` 사이로 제한하며, 이 범위에서는 1을 더해도 `Int` 오버플로가 발생하지 않습니다. 사후 조건(`ensures`)은 반환값이 입력보다 커야 함을 요구합니다. 터미널에서 이 함수의 검증을 요청하세요.

```bash
verum verify increment.vr --function increment --timeout 15
```

요약 줄은 각 결과 버킷을 별도로 보고합니다 — 이 파일의 경우: `Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`(여기서 `1 without obligations`는 `main`입니다). `proved`가 `1`이고 `failed`, `timeout`, `skipped`가 모두 `0`인지 확인하세요. 이는 검증기의 모델 아래에서 선택한 함수와 명시된 계약에 대한 정형 검증 엔진의 결과입니다. 애플리케이션 전체, 컴파일러 또는 모든 런타임 동작에 대한 증명은 아닙니다. 시간 초과(timeout)나 건너뛴 의무(skipped obligation)는 성공적인 증명이 아닙니다.

`value + 1`을 `value - 1`로 바꾸고 동일한 검증 명령을 실행해 보세요. 사후 조건이 실패하며, 보고서는 반례를 제공하고 명령은 실패 상태로 종료됩니다. 계속하기 전에 원래 구현으로 되돌리세요.

Studio의 **Check a declaration** 작업(Alt + Shift + Enter)은 **Logical theorem** 선언과 **Finite function contract** 선언(불리언 및 필드 없는 배리언트 함수)을 검사합니다. `increment`와 같은 정수 산술 함수 계약에는 위의 CLI `verum verify` 명령을 사용하세요. 모듈 검사와 실행 성공이 정형 검증을 대체하지는 않습니다.

## 계속 학습하기 {#continue-learning}

- [언어 둘러보기](/ko/docs/getting-started/tour) — 타입, 함수 및 제어 흐름.
- [Studio](/ko/docs/tooling/studio) — 프로젝트 탐색, 진단, 검토된 에이전트 편집 및 소스 기반 결과.
- [REPL](/ko/docs/tooling/repl) — 간단한 실험을 위한 터미널 세션.
- [점진적 검증](/ko/docs/verification/gradual-verification) — 계약과 검증 수준.
