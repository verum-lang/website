---
sidebar_position: 33
title: "스크립트 (script)"
description: "임베디드 스크립팅 — 호스트 Verum 프로그램이 런타임에 인프로세스로 동일한 VBC 인터프리터 위에서 타입 지정 값 마샬링, 호스트 콜백, 일회 컴파일 세션 및 공유 월드를 통해 Verum 스크립트를 컴파일하고 실행합니다."
status: partial
status_detail: "core-tests/script/engine의 인터프리터 적합성 테스트는 Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval 및 ErrorKind 분류를 다루며, 캡처된 호스트 콜백과 제네릭 호스트 콜백, 호스트 신원 및 Engine 핸들 수명에 대한 회귀 테스트도 함께 갖추고 있습니다. 완전한 샌드박싱과 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/ko/docs/stdlib/script"
---

# `core.script` — 자기 자신을 스크립팅 언어로 사용하는 Verum {#core-script-verum-as-its-own-scripting-language}

**계층:** Ring 4 (`language-services`) · **마운트:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script`를 사용하면 호스트 Verum 프로그램이 런타임에 인프로세스로, 별도의 보조 VM 런타임 없이 호스트 자체가 실행 중인 동일한 VBC(Verum 바이트코드) 인터프리터 위에서 Verum 스크립트를 동적으로 컴파일하고 실행할 수 있습니다. 스칼라(`Nil`, `Bool`, `Int`, `Float`), `Text`, `List`, 그리고 `Map`은 호스트/스크립트 경계를 넘어 임의의 중첩 깊이까지 재귀적으로 마샬링됩니다.

Verum 호스트 프로세스 내부에 사용자 제공 플러그인, 규칙 엔진 또는 게임/워크플로 스크립트를 임베딩할 때는 `core.script`를 선택하십시오. 셸에서 직접 실행하는 독립 실행형 커맨드라인 `.vr` 스크립트에 대해서는 [스크립트 모드](/ko/docs/getting-started/script-mode) 및 [`core.shell.script`](/ko/docs/stdlib/shell#script)를 참고하십시오.

## 스크립팅 API 선택하기 {#choosing-a-scripting-api}

| 필요한 기능 | 사용할 항목 | 주요 표면 |
| --- | --- | --- |
| 호스트 전역 변수 및 콜백을 포함한 단발성 동적 평가 | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| 메모리, 연료(fuel) 및 벽시계(wall-clock) 시간 상한이 적용된 리소스 제한 평가 | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| 한 번 컴파일(단일 또는 다중 모듈)하고 하나의 공유 힙에서 반복 호출 | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| 전체 스크립트 실행 전반에 걸쳐 공유 전역 변수와 힙을 유지하는 상태 유지 REPL 또는 노트북 | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| 셸에서 직접 실행하는 독립 실행형 CLI `.vr` 스크립트(호스트 임베딩 없음) | [스크립트 모드](/ko/docs/getting-started/script-mode), [`core.shell.script`](/ko/docs/stdlib/shell#script) | 셔뱅(shebang)/프런트매터 실행기, `args`, `arg`, `bootstrap`, `script_main` |

## 빠른 시작 {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## 공개 API 표면 (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script`는 `core.script.engine`에서 여섯 가지 주요 타입을 재내보냅니다:

| 타입 | 역할 |
| --- | --- |
| `Engine` | `affine` 컴파일 및 실행 호스트 표면(`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; `Drop` 시 해제) |
| `Session` | 하나의 힙을 공유하는 하나 이상의 링크된 스크립트에 대한 `affine` 일회 컴파일 핸들(`call(fn_name)`; `Drop` 시 해제) |
| `World` | 공유 테이블과 힙이 전체 스크립트 평가 전반에 걸쳐 유지되는 `affine` 영구 평가 환경(`new`, `eval(source)`; `Drop` 시 해제) |
| `ScriptValue` | 마샬링된 경계 값: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | 평가 결과: `Ok(ScriptValue)` 또는 `Err(Text)` |
| `ErrorKind` | `Engine.last_error_kind()`가 반환하는 실패 범주: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` 대 `Session` 대 `World` {#engine-vs-session-vs-world}

| 핸들 | 컴파일 모델 | 상태 및 힙 수명 | 호스트 전역 변수 / 콜백 | 적합한 용도 |
|---|---|---|---|---|
| `Engine` | 매 `eval` / `call` / `call_args`마다 컴파일 | 호출마다 새 힙 사용; `Engine.sandboxed(...)`로 제한 설정 | `set_*` 전역 변수 및 `register` 콜백 지원 | 단발성 규칙 평가, 신뢰할 수 없는 스니펫 및 `Session` 핸들 생성 |
| `Session` | `Engine.load` / `link` / `link2`로 한 번 컴파일한 뒤 `call(fn_name)`으로 여러 번 호출 | 세션 내 모든 `call` 호출 간 공유 힙 | 생성 시점의 엔진 전역 변수 및 콜백 상속 | 핫 루프 플러그인, 다중 모듈 스크립트 및 반복 콜백 호출 |
| `World` | 기존 월드를 대상으로 각 `eval(source)`을 동적 컴파일 | 전체 스크립트 평가 전반에 걸쳐 유지되는 영구 힙 및 공유 테이블 | 자체 포함된 영구 평가 상태 | 대화형 REPL, 상태 유지 노트북 및 증분 스크립트 워크스페이스 |

### `Engine`, `Session` 및 `World` 메서드 {#engine-session-and-world-methods}

| 리시버 | 메서드 | 시그니처 | 동작 |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | 기본(허용적) 제한으로 엔진을 생성합니다 |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | 리소스 제한이 적용된 엔진을 생성합니다(`0`은 개별 제한을 무제한으로 둠) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | `script_global_int`로 읽을 수 있는 `Int` 호스트 전역 변수를 설정합니다 |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | `script_global_text`로 읽을 수 있는 `Text` 호스트 전역 변수를 설정합니다 |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | `script_global_bool`로 읽을 수 있는 `Bool` 호스트 전역 변수를 설정합니다 |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | `script_global_float`로 읽을 수 있는 `Float` 호스트 전역 변수를 설정합니다 |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | `script_global_list`로 읽을 수 있는 `List` 전역 변수를 마샬링합니다 |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | `script_global_map`으로 읽을 수 있는 `Map` 전역 변수를 마샬링합니다 |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | `script_host_call_int`로 호출할 수 있는 호스트 콜백을 등록합니다 |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | `source`의 `main`을 컴파일하고 실행합니다 |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | `source`를 컴파일하고 지정된 진입점 `fn_name`을 호출합니다 |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | `source`를 컴파일하고 위치 기반 스칼라 인자와 함께 `fn_name`을 호출합니다 |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | 단일 스크립트를 한 번 컴파일하여 재사용 가능한 `Session`을 생성합니다 |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | 두 스크립트를 하나의 공유 힙 `Session`으로 링크합니다 |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | 스크립트 리스트를 하나의 공유 힙 `Session`으로 링크합니다 |
| `Engine` | `stdout` | `fn(&self) -> Text` | 엔진의 가장 최근 `eval` 또는 `call`에서 캡처된 표준 출력 |
| `Engine` | `last_error` | `fn(&self) -> Text` | 가장 최근에 실패한 `link` / `link2`의 컴파일/링크 진단 정보 |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | 엔진의 가장 최근 실패에 대한 구조화된 범주 |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | 재컴파일 없이 `fn_name`을 호출하며 호출 간에 상태를 공유합니다 |
| `World` | `new` | `fn() -> World` | 비어 있는 영구 평가 월드를 생성합니다 |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | 월드의 영구 힙과 공유 테이블을 대상으로 `main`을 컴파일하고 실행합니다 |

## 활용 예제 {#worked-examples}

### 샌드박스 실행 및 구조화된 오류 검사 {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // 메모리를 4 MiB, 명령어 연료를 50_000개, 벽시계 시간을 250 ms로 제한합니다.
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### 타입 지정 호스트 전역 변수 전달 및 `stdout()` 캡처 {#passing-typed-host-globals-and-capturing-stdout}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### 호스트 콜백 등록 (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)`은 `fn(Int) -> Int`를 받습니다. 등록된 클로저는 캡처된 환경과 어휘적 제네릭 인자(중첩 클로저 포함)를 유지합니다. 등록은 호출 가능 객체를 단순 함수 식별자로 평탄화하지 않고 호출 가능 값 자체를 보존합니다.

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

콜백은 자신이 유래한 호스트 인터프리터와 모듈에 묶입니다. 외부 호스트, 만료된 호스트 또는 호스트 재설정은 해당 권한을 무효화하며, 콜백 실패는 스크립트 평가로 역전파됩니다. 엔진 연산은 배타적 실행 임대(lease)와 함께 검사된 인터프리터 소유 핸들을 사용하므로, 오래된 핸들과 활성 엔진에 대한 재진입 접근은 거부됩니다.

### 이름 있는 함수 호출 (`call` 및 `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // 호스트 전역 변수 + call()을 통해 데이터를 전달합니다.
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // call_args()를 통해 위치 기반 스칼라 인자를 전달합니다.
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### 일회 컴파일 및 다중 스크립트 세션 (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call`, `call_args`는 호출할 때마다 소스를 컴파일합니다. `Session.call` 호출 전반에 걸쳐 함수들이 하나의 힙을 공유하도록 한 번만 컴파일하려면 `load`, `link2`, 또는 `link`를 사용하십시오. 링크에 실패하면 `engine.last_error()`와 `engine.last_error_kind()`로 컴파일/링크 진단 정보를 확인하십시오.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // 한 번만 컴파일된 단일 스크립트:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // 하나의 공유 세션으로 링크된 두 스크립트:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // 임의의 플러그인 스크립트 리스트:
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### 영구적 다중 평가 환경 (`World.new` 및 `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World`는 별개의 `World.eval` 호출 전반에 걸쳐 공유 키/값 테이블과 힙을 보존합니다. 한 스크립트가 `script_set_int` / `script_set_text`(또는 `script_set_bool`, `script_set_float`, `script_set_list`, `script_set_map`)로 값을 기록하면 후속 스크립트가 `script_global_*`를 통해 해당 값을 다시 읽어옵니다:

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## 스크립트 측 호스트 인트린직 (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

`Engine` 또는 `World` 내부에서 실행되는 스크립트는 `core.intrinsics.runtime.scripting`에 선언된 스크립트 측 인트린직을 통해 호스트나 공유 월드와 통신합니다:

| 인트린직 | 시그니처 | 동작 |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | 호스트/공유 전역 변수의 동적 종류 태그(`0` Nil/부재, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` 기타) |
| `script_global_int` | `fn(name: Text) -> Int` | `Int` 전역 변수를 읽습니다(없거나 종류가 다르면 `0`) |
| `script_global_text` | `fn(name: Text) -> Text` | `Text` 전역 변수를 읽습니다(없으면 `""`) |
| `script_global_bool` | `fn(name: Text) -> Bool` | `Bool` 전역 변수를 읽습니다(없거나 종류가 다르면 `false`) |
| `script_global_float` | `fn(name: Text) -> Float` | `Float` 전역 변수를 읽습니다(없거나 종류가 다르면 `0.0`) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | 스크립트 힙 위에 호스트/월드 `List<T>`를 재구성합니다 |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | 스크립트 힙 위에 호스트/월드 `Map<K, V>`를 재구성합니다 |
| `script_set_int` | `fn(name: Text, value: Int)` | 공유 전역 테이블에 `Int`를 씁니다 |
| `script_set_text` | `fn(name: Text, value: Text)` | 공유 전역 테이블에 `Text`를 씁니다 |
| `script_set_bool` | `fn(name: Text, value: Bool)` | 공유 전역 테이블에 `Bool`을 씁니다 |
| `script_set_float` | `fn(name: Text, value: Float)` | 공유 전역 테이블에 `Float`를 씁니다 |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | 공유 전역 테이블에 `List<T>`를 공유합니다 |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | 공유 전역 테이블에 `Map<K, V>`를 공유합니다 |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | 호스트에 등록된 `fn(Int) -> Int` 콜백을 호출합니다(미등록 시 `0`) |

## 컴파일러 훅, 네이티브 동작 및 값 경계 {#compiler-hook-native-behavior-and-value-boundaries}

### 컴파일러 훅 요구 사항 {#compiler-hook-requirement}

`Engine`은 호스트에 설치된 컴파일러 훅(Verum CLI, REPL 및 `verum_compiler`를 링크하는 모든 호스트에 존재함)을 통해 소스 문자열을 컴파일하고 VBC 인터프리터에서 실행합니다. 해당 훅이 없으면 소스 평가는 `ErrorKind.Unavailable`로 실패합니다.

저수준 `core.intrinsics.runtime.scripting` 표면을 직접 사용하는 스트립된(stripped) 네이티브 실행 파일에서는 `script_engine_eval`이 `script_outcome_is_ok`가 `false`인 결과를 반환하고 `script_engine_last_error_kind`가 `4`(`ErrorKind.Unavailable`)를 반환합니다. 실패한 결과는 엔진이 해제된 후에도 읽을 수 있는 상태로 유지됩니다. 각 결과는 `script_outcome_free`로, 각 엔진은 `script_engine_free`로 해제하십시오. 만료된 핸들이나 잘못된 종류의 핸들을 전달하면 런타임 오류가 발생합니다.

### 아핀 핸들 및 검증 범위 {#affine-handles-and-validation-scope}

`Engine`, `Session` 및 `World`는 각각 자신의 네이티브 핸들을 고유하게 소유하고 `Drop` 시 결정론적으로 해제하도록 `affine`으로 선언되어 있습니다. 검사된 핸들 레지스트리는 현재 `Engine`을 다루며, `Session`, `World` 및 원시 결과 핸들은 규율 있는 수명 처리가 필요한 원시 포인터 경로를 유지하고 있습니다.

### 값 마샬링 및 기능 제한 {#value-marshaling-and-capability-limits}

- 호스트 콜백은 자신이 유래한 호스트 인터프리터 상태에 대해 실행되는 반면, 스크립트 평가는 자체 인터프리터 상태에서 실행됩니다. 경계를 넘는 값은 관련 없는 인터프리터 간에 원시 포인터를 공유하는 대신 마샬링됩니다.
- `Engine.call_args`는 자체 완결형 스칼라 인자를 지원합니다. `Text`, `List`, `Map` 값은 `set_text`, `set_list`, `set_map`으로 전달하고(스크립트 측에서는 `script_global_*`로 읽으십시오).
- 기능(capability) 강제는 진입점에 따라 다릅니다: 엔진의 결과 실행 경로는 자체 기능 정책(`ScriptCaps`)을 설치하는 반면, 컴파일된 세션과 중첩된 월드는 해당 권한을 일괄적으로 상속하지 않습니다. 인터프리터를 재사용하는 것만으로는 신뢰할 수 없는 코드에 대한 샌드박스 격리가 보장되지 않습니다 — [스크립트 강제 제한](/ko/docs/getting-started/script-mode#enforcement-limits)을 참고하십시오.
- [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)의 인터프리터 회귀 테스트는 `Engine` 래퍼, 캡처된 콜백 및 중첩 제네릭 콜백, 호스트 신원 검사, 콜백 실패 및 오래된 핸들을 다룹니다. 이들은 완전한 모듈 적합성, 신뢰할 수 없는 스크립트 격리 또는 네이티브 동등성을 입증하지 않습니다.

## 함께 보기 {#see-also}

- [스크립트 모드](/ko/docs/getting-started/script-mode) — 셔뱅(shebang), `// /// script` 프런트매터 및 내용 주소 지정 캐싱을 갖춘 독립 실행형 `.vr` 스크립트.
- [`core.shell.script`](/ko/docs/stdlib/shell#script) — 커맨드라인 셸 스크립트용 `args`, `arg`, `exit`, `die`, `bootstrap` 및 `script_main`.
- [`core.cog`](/ko/docs/stdlib/cog) — `.vbca` 아카이브 검사 및 cog 매니페스트.
