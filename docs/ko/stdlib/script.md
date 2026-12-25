---
sidebar_position: 33
title: "스크립트 (script)"
description: "임베디드 스크립팅 — 호스트 Verum 프로그램이 런타임에 인프로세스로 동일한 VBC 인터프리터 위에서 Verum 스크립트를 컴파일하고 실행합니다."
status: partial
status_detail: "인터프리터 회귀 테스트는 캡처된 호스트 콜백, 제네릭 호스트 콜백, 호스트 신원 및 Engine 핸들 수명을 다룹니다. Session, Outcome 및 World는 레거시 원시 핸들 경로를 유지하고 있으며, 이는 완전한 샌드박싱이나 네이티브 동등성을 입증하지 않습니다."
locale: "ko"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/ko/docs/stdlib/script"
---

# `core.script` — 자기 자신을 스크립팅 언어로 사용하는 Verum {#core-script-verum-as-its-own-scripting-language}

호스트 Verum 프로그램은 런타임에 호스트 자체가 실행되는 것과 동일한 VBC(Verum 바이트코드) 인터프리터 위에서 인프로세스로 Verum **스크립트**를 컴파일하고 실행할 수 있습니다.

`Engine`은 호스트에 설치된 컴파일러 훅을 통해 소스를 컴파일하고 인터프리터에서 실행합니다. 해당 훅이 없으면 소스 평가는 `CompilerUnavailable`을 보고하며, 이미 컴파일된 모듈을 실행하는 것은 별도의 연산입니다. 네이티브 임베딩에는 별도의 컴파일러/런타임 통합이 필요합니다.

네이티브 코드에서는 저수준 `core.intrinsics.runtime.scripting` 엔진이 이 실패를 직접 보고합니다. `script_engine_eval`은 `script_outcome_is_ok`가 false인 결과(outcome)를 생성하고, 엔진의 `script_engine_last_error_kind`는 `4`(`ErrorKind.Unavailable`)를 반환합니다. 실패한 각 결과는 엔진이 해제된 후에도 읽을 수 있는 상태로 유지됩니다. 각 결과는 `script_outcome_free`로, 각 엔진은 `script_engine_free`로 해제하십시오. 만료된 핸들이나 잘못된 종류의 핸들을 전달하면 런타임 오류가 발생합니다.

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## 공개 API 표면 {#public-api-surface}

`core.script`는 `core.script.engine`에서 6개의 주요 타입을 재내보내기 합니다:

| 타입 | 역할 |
|---|---|
| `Engine` | 아핀(affine) 컴파일 및 실행 호스트 인터페이스 (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | 힙을 공유하는 하나 이상의 링크된 스크립트에 대한 아핀 일회성 컴파일 핸들 (`Session.call(fn_name)`). |
| `World` | 공유 테이블과 힙이 `World.eval(source)` 호출 간에 유지되는 아핀 영속 평가 환경 (`World.new`, `World.eval`). |
| `ScriptValue` | 마샬링된 호스트/스크립트 경계 값: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | 평가 결과: `Ok(ScriptValue)` 또는 `Err(Text)`. |
| `ErrorKind` | `Engine.last_error_kind()`가 반환하는 구조화된 실패 범주: `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)`로 리소스가 제한된 엔진을 생성할 수 있습니다(`0`을 전달하면 개별 제한이 무제한으로 유지됩니다). `eval` 또는 `call` 전에 `set_int`, `set_text`, `set_bool`, `set_float`, `set_list`, `set_map`으로 호스트 값을 스크립트에 전달하고, `engine.stdout()`으로 캡처된 스크립트 출력을 확인할 수 있습니다.

## 호스트 콜백 {#host-callbacks}

`Engine.register(name, callback)`은 `fn(Int) -> Int`를 받습니다. 콜백은 중첩 클로저를 포함하여 본문에 필요한 캡처된 환경과 어휘적 제네릭 인자를 유지합니다. 등록 시 호출 가능(callable) 값을 보존하며, 클로저를 단순 함수 식별자로 변환하지 않습니다.

콜백은 자신이 생성된 호스트 인터프리터 및 모듈에 바인딩됩니다. 다른 호스트, 만료된 호스트 또는 호스트 재설정은 해당 권한을 무효화합니다. 콜백 오류는 스크립트 평가를 통해 역전파됩니다. 엔진 연산은 인터프리터가 소유한 핸들과 배타적 실행 리스(lease)를 사용하므로, 오래된 핸들과 활성 엔진에 대한 재진입 접근은 거부됩니다.

## 세 가지 아핀 핸들 {#the-three-affine-handles}

`Engine`, `Session` 및 `World`는 `affine`으로 선언되어 있습니다. `Engine`은 컴파일 및 실행 인터페이스입니다. `load`, `link` 또는 `link2`를 통해 얻는 `Session`은 재컴파일 없이 `Session.call` 호출 간에 컴파일된 스크립트와 공유 상태를 유지합니다. `World`는 전체 스크립트 `World.eval` 호출 간에 영속적인 공유 평가 환경을 제공합니다.

이러한 선언만으로 런타임 핸들 안전성이 보장되지는 않습니다. 검사된 핸들 레지스트리는 `Engine`만 다루며, `Session`, `World` 및 결과(outcome) 인터페이스는 별도의 수명 검증이 필요한 원시 핸들 경로를 사용합니다.

## 값 경계 및 검증 범위 {#value-boundaries-and-validation-scope}

호스트 콜백은 자신이 생성된 호스트 상태를 기준으로 실행됩니다. 스크립트 평가는 자체 인터프리터 상태를 사용합니다. 실행 모델을 공유한다고 해서 모든 값이 변환 없이 힙을 넘나들 수 있는 것은 아닙니다.

`Engine.call_args`는 자기 완결적 스칼라 인자를 지원합니다. `Text`, `List` 및 `Map` 인자는 스크립트 측에서 재구성하거나 호스트 전역 설정자(`set_text`, `set_list`, `set_map`)를 통해 전달해야 합니다. 공유 `World`를 통해 보이는 값은 별도의 인터페이스를 사용하며 `call_args`에서의 복합 위치 인자 지원을 보장하지 않습니다.

기능(capability) 강제 역시 진입점에 따라 달라집니다. 엔진의 결과 실행 경로는 자체 기능 정책(`ScriptCaps`)을 설치하지만, 컴파일된 세션과 중첩된 월드는 해당 권한을 일관되게 상속받지 않습니다. 인터프리터를 재사용하는 것만으로는 샌드박스 격리가 확립되지 않습니다. [스크립트 강제 제한](/ko/docs/getting-started/script-mode#enforcement-limits)을 참조하십시오.

인터프리터 콜백 및 핸들 회귀 테스트는 [`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)에 있습니다. 이 테스트들은 `Engine` 래퍼, 캡처 및 중첩 제네릭 콜백, 잘못된 호스트 소유권, 콜백 실패 및 오래된 핸들을 다룹니다. 전체 모듈 적합성, 신뢰할 수 없는 스크립트의 격리 또는 네이티브 임베딩과의 동등성은 입증하지 않습니다.

## 독립 실행형 스크립트 및 셸 헬퍼 {#standalone-scripts-and-shell-helpers}

`core.script`는 실행 중인 Verum 호스트 프로그램 내부에 스크립트 실행을 임베드합니다. `#!/usr/bin/env verum` 셔뱅(shebang)이나 `// /// script` TOML 프론트매터로 실행되며, 콘텐츠 주소 지정 `ScriptCache` 캐싱(`~/.verum/script-cache/` 및 `~/.verum/script-aot-cache/`)을 사용해 Tier 0 인터프리터 또는 Tier 1 AOT로 실행되는 보일러플레이트 없는 독립 실행형 명령줄 `.vr` 스크립트에 대해서는 [스크립트 모드](/ko/docs/getting-started/script-mode)를 참조하십시오.

셸 스크립트 내부에서 프로세스 인자, 종료 헬퍼 및 프론트매터 권한 부트스트래핑(`args`, `arg`, `args_count`, `exit`, `exit_success`, `exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main`)을 사용하려면 [core.shell](/ko/docs/stdlib/shell)에 문서화된 `core.shell.script`를 사용하십시오.
