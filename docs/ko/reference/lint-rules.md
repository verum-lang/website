---
sidebar_position: 12
title: "린트 규칙"
description: "Verum 문서: 린트 규칙."
locale: "ko"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/ko/docs/reference/lint-rules"
---

# 린트 규칙 카탈로그 {#lint-rules-catalogue}

여기에 정리된 린트 규칙은 **안전성(safety)**, **검증(verification)**, **성능(performance)**, **스타일(style)**의 네 가지 범주로 나뉘며, 프리셋을 선택할 때 각각 뚜렷한 의미를 가집니다.

- `strict` 프리셋은 모든 **안전성** 및 **검증** 경고를 *오류(error)*로 승격합니다. 어떤 문제도 빠져나가지 않게 엄격한 기준을 적용하려는 CI 게이트에서 이 프리셋을 사용합니다.
- `relaxed` 프리셋은 경고를 *정보(info)*로, 정보를 *힌트(hint)*로 낮춥니다. 빌드를 깨뜨리지 않는 IDE 친화적 제안 모드입니다.
- `recommended` 프리셋(기본값)은 각 규칙을 내장된 기본 심각도로 유지합니다. 두 모드 사이의 균형 잡힌 기본 설정입니다.

모든 규칙은 안정적인 kebab-case 이름을 가집니다. 이 이름은 `[lint.severity]`, `@allow / @deny / @warn` 어트리뷰트, 그리고 `--severity` 필터에 전달하는 이름과 동일하며, 린터가 같은 규칙을 두 가지 다른 방식으로 표기하도록 요구하지 않습니다.

터미널을 벗어나지 않고 바이너리 자체에서 규칙을 조회하거나 출력하려면 다음 명령을 사용하십시오.

```bash
verum lint --list-rules                # 범주와 함께 알파벳순으로 전체 출력
verum lint --explain unused-import     # 단일 규칙의 전체 문서 + 예제 출력
```

설정에 관한 내용은 **[참조 → 린트 설정](/ko/docs/reference/lint-configuration)**을 참고하십시오.
CLI 사용법에 관한 내용은 **[참조 → CLI 명령어 → `verum lint`](/ko/docs/reference/cli-commands#verum-lint)**를 참고하십시오.

:::tip{title="규칙 문서 템플릿"}
아래의 모든 규칙 항목은 동일한 형식을 따릅니다.

- `` ### `<rule-name>` — *<수준>* [— <범주>] `` 제목.
- 해당 규칙이 포착하는 버그 유형을 설명하는 한 줄 요약.
- 규칙이 **발생하는(fires-on)** 예제 — 규칙을 트리거하는 가장 작은 코드 조각.
- 수정된 형태를 보여 주는 **발생하지 않는(silent-on)** 예제.
- `[lint.<section>]` 아래의 설정 옵션(해당 규칙에 옵션이 있는 경우).
- 관련 규칙에 대한 상호 참조.

사용자 지정 규칙을 작성할 때도 동일한 템플릿을 따르십시오. 생성되는 문서 페이지가 카탈로그의 나머지 부분과 일관되게 표시됩니다.
:::

## 검증 {#verification}

Verum 고유의 범주입니다. 이 규칙들은 다른 언어에는 이러한 계층이 존재하지 않아 다른 린터로는 표현할 수 없는 정제 타입, 형식 검증, 증명 정확성의 공백을 다룹니다.

### `unchecked-refinement` — *경고* {#unchecked-refinement-warn}

정제 타입 매개변수나 반환값을 가진 함수에 `@verify` 어노테이션이 없습니다. 정제 타입은 검증 의무를 나타내며, 이를 증명하지 않는 함수는 그 작업을 런타임에 떠넘기는 셈이 됩니다.

```verum
// 발생
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// 린트 억제됨 — 이제 의무가 형식적으로 검사됩니다.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *힌트* — AST 기반 {#redundant-refinement-hint-ast-driven}

항상 `true`로 평가되는 정제 술어는 정제되지 않은 기본 타입에 아무것도 더하지 않으므로, `{ … }`를 제거하여 단순화하십시오.

```verum
// 발생 (술어가 항상 true임)
type Always is Int{ true };

// 억제됨 — 경계가 의미를 가짐
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *오류* — AST 기반 {#empty-refinement-bound-error-ast-driven}

**값이 존재할 수 없는(no inhabitants)** 정제 경계입니다. 이 타입은 어떤 값도 가질 수 없으며, 거의 대부분 복사-붙여넣기 실수로 발생합니다. 진단은 비어 있는 범위를 출력합니다.

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ 정제 술어에 해당하는 값이 없습니다:
//         경계 `101..=49`가 비어 있습니다
```

### `unrefined-public-int` — *경고* {#unrefined-public-int-warn}

공개(public) 함수가 정제 없이 원시 `Int` / `Text` 매개변수를 받거나 반환합니다. 타입 시스템이 사용 제약을 표현할 수 없으므로 모든 호출자가 아무 값이나 전달할 수 있게 되며, 버그는 런타임에야 발견됩니다. 기본적으로 비활성화되어 있으며 다음 설정으로 활성화합니다.

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// 발생 (원시 Int 매개변수)
public fn add(a: Int, b: Int) -> Int { a + b }

// 억제됨 — 사용 제약이 타입 수준에서 명시됨
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *경고* {#verify-implied-by-refinement-warn}

함수가 시그니처의 어느 위치에서든 정제 타입을 사용하지만 `@verify(...)`가 없습니다. 이 경우 타입 수준의 의무가 런타임에만 검사되어 정제 타입의 정적 검증 가치가 무력화됩니다. 다음 설정으로 활성화합니다.

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// 발생
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// 억제됨 — @verify가 있음 (어떤 전략이든 무방)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *힌트* {#public-must-have-verify-hint}

모든 공개 함수는 `runtime`, `static`, `formal` 등의 검증 전략을 선언해야 합니다. 모든 프로젝트가 모든 공개 함수의 형식 검증을 원하는 것은 아니므로 기본 심각도는 `hint`입니다. 다음 설정으로 활성화합니다.

```toml
[lint.verification_policy]
public_must_have_verify = true
```

보안이 중요한 코드베이스에서는 이 설정을 통해 "@verify 누락"을 빌드 오류로 전환할 수 있습니다.

## 안전성 {#safety}

### `parse-error` — *오류* {#parse-error-error}

메타 규칙입니다. 파서 실패를 구조화된 진단으로 노출하여 해당 파일에 대해 린트 파이프라인의 AST 단계가 건너뛰어졌음을 사용자에게 알립니다. 위의 텍스트 스캔 규칙은 계속 실행되지만, AST 기반 패스(정제 / 기능(capability) / 컨텍스트 / 선형성 / 파일 간 분석)는 파싱된 `Module`이 필요하므로 실행되지 않습니다.

파서 오류당 하나의 이슈가 보고됩니다(파서가 복구할 수 있는 경우 작은 목록을 보고할 수 있습니다). 진단은 파서 자체의 위치(span)와 메시지를 담고 있으며, `suggestion` 필드가 있는 경우 파서의 복구 힌트입니다.

```text
// 발생 — 괄호 짝이 맞지 않음
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// 억제됨 — 올바른 구문
fn main() { let x = 1; }
```

이 규칙은 항상 켜져 있습니다. AST 검사 범위를 잃는 것은 사용자의 선택 사항이 아니라 언제나 손상된 파일을 의미하므로 `[lint.severity]`나 `@allow`로 억제할 수 없습니다. 구문 오류를 수정하여 이 진단을 해소하십시오.

### `missing-context-decl` — *오류* {#missing-context-decl-error}

함수가 스코프에 일치하는 `using [Logger]` 선언 없이 컨텍스트(예: `Logger.info(...)`)를 사용합니다. 런타임에는 컨텍스트 누락 패닉으로 실패하게 되며, 이 규칙은 이를 린트 단계에서 포착합니다.

```verum
// 발생 — Database가 선언되지 않음
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// 억제됨
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *오류* {#mutable-capture-in-spawn-error}

`mut` 변수가 `spawn` 클로저에 의해 캡처됩니다. 이는 부모와 생성된 태스크가 동일한 메모리에 동시에 쓸 수 있는 데이터 경합 위험을 초래합니다.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // 발생
```

### `missing-error-context` — *경고* {#missing-error-context-warn}

컨텍스트 없는 오류 전파입니다. `?`가 *무엇을 시도하고 있었는지* 밝히지 않은 채 내부 오류를 그대로 다시 던집니다. 결과 메시지로 조치를 취할 수 있도록 `.context("…")`를 추가하십시오.

```verum
let bytes = fs.read("config.json")?;            // 발생
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *경고* {#unused-result-warn}

`Result<T, E>`(또는 `@must_use` 타입)를 반환하는 함수의 결과가 검사 없이 버려집니다. 오류가 조용히 사라지게 됩니다.

```verum
// 발생 — 오류가 폐기됨
write_to_disk(&buf);

// 억제됨 — 명시적 처리
let _ = write_to_disk(&buf);          // 의도적인 폐기
write_to_disk(&buf)?;                 // 전파
```

### `missing-cleanup` — *경고* {#missing-cleanup-warn}

수동 리소스 해제 메서드(\`close()\` 또는 \`free()\`)를 정의하지만 자동 소멸자 구현이 없는 타입입니다. 호출자가 명시적인 \`close()\` 호출을 기억하도록 의존하면 조기 반환이나 오류 경로에서 리소스가 누수됩니다.

\`core.base.protocols\`에 정의된 Verum의 표준 라이브러리 소멸자 프로토콜은 \`Drop\`(\`fn drop(&mut self)\`)이며, 소유된 값이 스코프를 벗어날 때 런타임에 의해 자동으로 호출됩니다:

```verum
// 발생 — 소멸자 프로토콜 없이 수동 close() 사용
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// core.base.protocols.Drop을 사용한 관용적 RAII 정리
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="현재 텍스트 스캔 검사"}
\`missing-cleanup\` 텍스트 스캔 패스는 현재 \`implement Drop for <Type>\` 대신 \`implement Cleanup for <Type>\` 헤더를 검사합니다. 리소스 타입이 \`Drop\`을 구현했는데도 여전히 \`missing-cleanup\`을 트리거하는 경우 선언에 \`@allow("missing-cleanup", reason = "implements Drop")\`을 붙여 억제하십시오.
:::

### `missing-timeout` — *경고* {#missing-timeout-warn}

타임아웃이 없는 블로킹 호출(`recv`, `await`, `join`)입니다. 응답하지 않는 상대(peer)가 호출자를 영원히 멈추게 할 수 있으므로 기한(deadline)을 지정하십시오.

```verum
let v = rx.recv();                              // 발생 — 영원히 블록됨
let v = timeout(5.secs(), rx.recv_fut()).await; // 억제됨
```

`recv_with_timeout`은 존재하지 않습니다. `Receiver`는 동기식 `recv` / `try_recv`와 대기 가능한 `recv_fut()`를 제공하며, 기한은 `core.async.timer`에 있는 범용 `timeout(duration, future)` 콤비네이터를 통해 지정합니다. (`send_timeout`은 존재하며 비대칭적인 반쪽입니다. 해당 문서 주석 자체에 실제로는 작성되지 않은 `recv_timeout`이 언급되어 있습니다.)

### `unsafe-ref-in-public` — *경고* {#unsafe-ref-in-public-warn}

공개 함수가 API에 `&unsafe T`를 노출합니다. unsafe 계층은 오버헤드가 0이지만 모든 호출 지점에서 수동 안전성 증명을 요구합니다. 공개 인터페이스에서 이를 제외하면 모든 소비자가 아닌 구현자의 코드에 증명이 위치하도록 강제할 수 있습니다.

```verum
// 발생
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// 억제됨 — checked 인터페이스 뒤에 unsafe 내부 구현을 감쌈
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // 티어는 캐스트 메서드가 아니라 참조(REFERENCE)의 일부입니다:
    // `&unsafe x`를 사용하며, 어디에도 선언되어 있지 않고 문법에도 없는
    // `x.as_unsafe()`는 절대 사용하지 않습니다.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *경고* {#unsafe-without-capability-warn}

함수가 `unsafe { ... }` 블록을 선언했지만 `@cap(...)` 어트리뷰트를 갖지 않습니다. Verum의 기능(capability) 시스템은 모든 안전성 완화를 타입 수준에서 명시적으로 드러내며, 이 규칙은 해당 관례를 정적 검사로 전환합니다. (참고: `@cap(...)`은 현재 컴파일러의 어트리뷰트 검증기에 등록되어 있지 않아 `W0400`을 발생시킵니다. [어트리뷰트 레지스트리](/ko/docs/reference/attribute-registry)를 참고하십시오.)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // 발생

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // 억제됨
```

### `ffi-without-capability` — *경고* {#ffi-without-capability-warn}

FFI 선언에도 동일한 개념이 적용됩니다. `@ffi(...)` 또는 `@extern(...)` 어노테이션이 붙은 항목은 외부 경계 기능(capability)을 추적 가능하게 유지하기 위해 `@cap(...)`도 함께 선언해야 합니다.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // 발생

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // 억제됨
```

### `forbidden-context` — *오류* {#forbidden-context-error}

함수가 프로젝트의 `[lint.context_policy.modules]`에서 해당 모듈 경로에 대해 금지한 컨텍스트(`using [X]`)를 사용합니다. 기본값은 비활성화이며 규칙을 선언하여 선택적으로 활성화합니다.

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

가장 구체적인 일치가 우선합니다(`"core.math.*"`가 `"core.*"`보다 우선함). 진단은 모듈 경로, 위반한 컨텍스트, 일치한 glob 패턴 및 사유를 명시합니다.

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## 성능 {#performance}

### `large-copy` — *경고* {#large-copy-warn}

256바이트 이상(기본값)인 레코드를 참조가 아닌 값으로 전달하여 호출당 많은 바이트를 복사합니다.

```verum
fn render(scene: Scene) { … }         // 발생 (Scene이 큼)
fn render(scene: &Scene) { … }        // 억제됨
```

### `cbgr-hotspot` — *정보* {#cbgr-hotspot-info}

CBGR(권한 기반 세대 참조)이 관리하는 참조 역참조가 많은 빡빡한(tight) 루프입니다. 각 역참조는 `< 15 ns` 목표 오버헤드가 발생하며, `&checked`(컴파일러가 안전성을 증명함)로 승격하면 0 ns로 줄어듭니다.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // 발생 — &data는 관리되는 참조임
}
// 승격 후:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *경고* {#unbounded-channel-warn}

용량 제한이 없는 `unbounded_channel()`은 불균형한 생산 부하에서 OOM(메모리 부족)이 발생할 때까지 무한히 커질 수 있습니다. 상한을 명시적으로 지정하십시오.

```verum
let (tx, rx) = unbounded_channel();              // 발생
let (tx, rx) = bounded(1024);       // 억제됨
```

### `redundant-clone` — *경고* {#redundant-clone-warn}

이 지점 이후에 사용되지 않는 값에 대한 `.clone()` 호출입니다. 이동(move)을 사용하면 비용이 0입니다. 대여(borrow)를 리팩터링으로 제거할 때 흔히 발생합니다.

```verum
// 발생 — `name`은 마지막 사용 지점에서 소비되므로 복제가 필요 없음
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// 억제됨 — 이동 버전이 코드도 더 짧고 속도도 빠름
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix`는 뒤에 붙은 `.clone()`을 자동으로 제거하며, 봇의 `fix.edits` 페이로드는 LSP 코드 액션을 위한 정확한 바이트 범위를 전달합니다.

### `cbgr-budget-exceeded` — *경고* {#cbgr-budget-exceeded-warn}

`[lint.cbgr_budgets]` 아래에 선언된 모듈별 CBGR 역참조 비용 예산을 강제합니다. `max_check_ns` 예산이 유효 역참조당 비용보다 낮은 모듈 내부의 관리형 CBGR 참조(`&` / `&mut`)는 이 규칙을 발생시킵니다. 핫 참조는 `&checked`(컴파일러 증명, 0 ns) 또는 `&unsafe`(수동 안전성 증명, 0 ns)로 승격하십시오.

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # 선택적 프로파일 JSON

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = 관리형 참조 금지
```

해석 시 가장 구체적인 모듈 패턴을 선택하며 일치하는 패턴이 없으면 `default_check_ns`로 폴백합니다. `measurements`가 아래 스키마와 일치하는 읽기 가능한 JSON 프로파일을 가리킬 경우, 모듈에 기록된 `deref_ns_p99`를 `max_check_ns`와 비교합니다(`max_check_ns < deref_ns_p99`일 때 규칙 발생):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

`measurements`가 생략되었거나, 없거나, 파싱할 수 없는 경우 정적 역참조당 15 ns 추정치를 사용하여 강제 적용됩니다(설정된 파일 파싱에 실패하면 stderr 경고가 출력됨). 즉, 예산이 15 ns 미만인 모듈은 모든 관리형 `&` / `&mut` 참조에 대해 정적으로 플래그가 지정됩니다.

## 스타일 {#style}

### `unused-import` — *경고* {#unused-import-warn}

파일에서 가져온 항목이 전혀 사용되지 않는 `mount` 문입니다. 파일이 파싱되면 AST 기반으로 동작하고, 그렇지 않으면 텍스트 스캔으로 폴백합니다.

### `deprecated-syntax` — *오류* {#deprecated-syntax-error}

유효한 Verum으로 컴파일되지 않거나 과거에 유효했다가 제거된 Rust 스타일 구문 또는 더 이상 사용되지 않는 구문입니다. 진단은 올바른 대체 구문을 출력합니다.

| Rust 스타일 구문 | Verum |
|---------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` 경로 구분자 | `.` |

`Box::new(x)`의 경우 제안된 변경을 수동으로 적용하십시오. `Vec<T>` 같은 다른 항목에는 `verum lint --fix`가 적용할 수 있는 편집(edit)이 제공됩니다.

### `empty-match-arm` — *경고* {#empty-match-arm-warn}

본문이 비어 있거나 `()`만 있는 `match` 분기입니다. 분기를 제거하거나(`_` 포괄 분기가 처리하도록 함) 본문을 추가하십시오.

### `todo-in-code` — *경고* {#todo-in-code-warn}

프로덕션 코드(즉, `tests/` / `benches/` 외부)에 포함된 `TODO` / `FIXME` / `HACK` 주석입니다. `[lint.severity]` 또는 `[lint.per_file_overrides]`를 통해 경로별로 심각도를 설정하거나 억제하십시오.

### `single-variant-match` — *힌트* {#single-variant-match-hint}

`_`가 아닌 분기가 하나만 있는 `match`입니다. `if let`이 더 짧고 명확합니다.

```verum
// 발생
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// 권장
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *힌트* {#missing-type-annotation-hint}

명시적 타입 어노테이션이 없는 복잡한 표현식(체이닝된 메서드 호출, 제네릭 호출 등)입니다. 어노테이션을 달면 추론된 타입이 코드를 읽는 사람에게 명확히 드러납니다.

### `shadow-binding` — *정보* {#shadow-binding-info}

`let` 바인딩이 외부 스코프의 바인딩을 가립니다(shadow). `@allow("shadow-binding")`으로 지역적으로 억제하거나 `[lint.severity]` 아래에서 심각도를 조정하십시오.

```verum
let x = 1;
{
    let x = 2;     // 발생
}
```

### `naming-convention` — *경고* {#naming-convention-warn}

식별자가 프로젝트의 `[lint.naming]` 규칙과 일치하지 않습니다. 구문 요소별(`fn`, `type`, `const`, `variant`, `field`, `module`, `generic`)로 설정할 수 있습니다. 인식되는 값은 다음과 같습니다.

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # FFI / 관례 예외
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // 발생 (fn은 snake_case여야 함)
type bad_type is Int;    // 발생 (type은 PascalCase여야 함)
```

### `max-line-length` — *힌트* {#max-line-length-hint}

소스 줄이 `[lint.style].max_line_length` 글자 수를 초과합니다. 바이트가 아니라 UTF-8 *문자* 수를 셉니다. 기본값은 100이며, 0으로 설정하면 비활성화됩니다.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *힌트* {#max-fn-lines-hint}

함수 본문이 `[lint.style].max_fn_lines`를 초과합니다. 길이는 `fn` 키워드부터 닫는 중괄호까지 해당 항목의 소스 범위(span)로 계산됩니다. 기본값은 80입니다.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *힌트* {#max-fn-params-hint}

함수가 `[lint.style].max_fn_params`보다 많은 매개변수를 선언합니다. 기본값은 5입니다.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *힌트* {#max-match-arms-hint}

`match` 표현식에 `[lint.style].max_match_arms`보다 많은 분기가 있습니다. AST를 순회하므로 중첩된 `match`는 독립적으로 검사됩니다. 기본값은 12입니다.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *힌트* {#public-must-have-doc-hint}

공개 함수 또는 타입에 `///` 문서 주석이 없습니다. 탐지는 항목 바로 위의 소스 줄을 위로 스캔하며 빈 줄과 `@` 어트리뷰트를 건너뛰고, `///`를 만나면(억제됨) 또는 그 외 다른 내용을 만나면(발생) 판정합니다.

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // 발생

/// 0을 반환합니다.
public fn yes_doc() -> Int { 0 }   // 억제됨
```

### `architecture-violation` — *오류* {#architecture-violation-error}

`mount`가 계층 경계를 넘거나(`allow_imports`에 없음) 명시적 금지 목록에 일치합니다. 기본값은 비활성화이며 계층 및/또는 금지 목록을 선언하여 선택적으로 활성화합니다.

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

계층 해석: 가장 구체적인 최상위 세그먼트 접두사 일치가 적용됩니다.
금지 목록 해석: `"core.crypto"` 같은 키는 `core.crypto`와 그 아래의 모든 중첩 경로(`core.crypto.sign`, …)에 적용되며, glob 패턴(`"core.*"`)도 사용할 수 있습니다.

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *경고* {#custom-ast-rule-warn}

정규식 `pattern` 대신 `[lint.custom.ast_match]` 블록을 사용하는 모든 사용자 작성 `[[lint.custom]]` 항목을 포괄하는 메타 규칙입니다. 각 사용자 규칙은 자체 `name`으로 진단을 발생시키며 표준 심각도 흐름(`[lint.severity]`, 파일별 재정의, 소스 내 `@allow(...)`, `--severity` 필터)에 참여합니다.

AST 매처는 네 가지 형태를 제공하며, Rust 패스를 직접 작성하지 않고도 대부분의 팀이 표현하고자 하는 패턴을 빠짐없이 다룹니다.

| `kind` | 선택자 | 발생 대상 |
|--------|-----------|----------|
| `method_call` | `method = "<name>"` | `recv.method(args)` 호출 |
| `call` | `path = "<a.b.c>"` | 점으로 구분된 경로의 자유 함수 호출(`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | `@attr` 어노테이션이 달린 항목 |
| `unsafe_block` | (없음) | 모든 `unsafe { … }` 블록 |

실제 예제:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

AST 패턴 규칙은 정규식 규칙보다 엄밀히 더 정밀합니다. `verum_ast.Visitor`를 통해 파싱된 모듈을 순회하므로 문자열 리터럴이나 주석 안의 텍스트에는 반응하지 않습니다. 전체 스키마는 [`[[lint.custom]]` · AST 패턴 규칙](/ko/docs/reference/lint-configuration#ast-pattern-rules)에 문서화되어 있습니다.

## 파일 간 규칙 {#cross-file-rules}

이 규칙들은 한 번에 한 파일씩이 아니라 전체 코퍼스(assembled corpus)에 대해 동작합니다. 모든 파일별 패스가 실행된 후 사후 집계(post-aggregation) 단계에 실행되므로 전체 mount 그래프, 공개 심볼 전체 집합, 모든 파일의 소스를 모두 볼 수 있습니다. 순환 탐지, 미사용 코드 검색, 공개 API 일관성 등 프로젝트 전체 관점이 필요한 규칙에 유용합니다.

### `circular-import` — *오류* {#circular-import-error}

mount 그래프에 대해 깊이 우선 탐색(DFS)을 수행하여, 진입 노드에서 각 순환을 한 번씩 보고하고 메시지에 전체 연쇄 경로(`a → b → c → a`)를 표시합니다. 코퍼스 내부에서만 닫히는 순환에 대해서만 발생하며, 표준 라이브러리 재내보내기(re-export)를 거쳐 순환이 세탁되는 더 까다로운 경우는 `mount-cycle-via-stdlib`가 포착합니다.

```verum
// 발생 — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a가 b에 의존함
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // 그리고 b가 a에 의존함 — 순환
public fn from_b() { a.from_a(); }
```

표준 해결 방법: 공유 타입을 양쪽 모두가 마운트할 수 있는 제3의 말단(leaf) 모듈로 추출하십시오.

### `orphan-module` — *힌트* {#orphan-module-hint}

`src/` 아래에 있지만 다른 어떤 파일에서도 마운트하지 않는 `.vr` 파일입니다. 진입점 관례(`main.vr` / `lib.vr` / `mod.vr`)와 점으로 구분된 이름의 접두사가 이미 마운트된 파일은 건너뜁니다. `mount foo`는 암묵적으로 `foo.bar`를 포함합니다.

### `dead-module` — *힌트* {#dead-module-hint}

mount 그래프를 따라 어떤 진입점에서도 도달할 수 없는 파일입니다. `orphan-module`과 차이가 있습니다. `orphan-module`은 *"아무도 그것을 마운트하지 않는다"*이고, `dead-module`은 *"진입점에서 시작하는 어떤 마운트 연쇄도 거기에 도달하지 않는다"*입니다. 즉, 마운트 연쇄 자체가 죽어 있을 때는 마운트되어 있더라도 도달 불가능할 수 있습니다.

### `unused-public` — *힌트* — 선택 활성화 {#unused-public-hint-opt-in}

다른 어떤 파일에도 독립된 식별자로 이름이 나타나지 않는 공개 심볼입니다. 휴리스틱 방식이므로 수식된 이름 변경(qualified renames)과 리플렉션 기반 사용은 범위 밖입니다. 소비자가 워크스페이스 외부에 있는 라이브러리 프로젝트에서 불필요한 경고가 뜨는 것을 피하기 위해 기본값은 비활성화되어 있습니다. 다음 설정으로 선택적으로 활성화합니다.

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *힌트* {#unused-private-hint}

자기 파일 내부에 호출자가 없는 비공개 심볼입니다. `unused-public`을 보완하여 가시성 경계의 양쪽에서 모두 미사용 코드를 다룹니다. 런타임 진입점은 외부에서 참조되므로 `main` / `init` / `_start`는 건너뜁니다.

```verum
// 발생 — helper는 비공개이며 한 번도 호출되지 않음
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// 억제됨 — main이 helper를 호출함
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

향후 사용을 위해 심볼을 의도적으로 유지하는 경우 선언에 `@allow("unused-private")`를 사용하십시오. 파일 전체에서 규칙을 끄지 않고도 해당 항목 하나에 대해서만 조용히 넘어갑니다.

### `inconsistent-public-doc` — *힌트* — 선택 활성화 {#inconsistent-public-doc-hint-opt-in}

모듈이 K개의 공개 심볼을 내보내고 그중 M개에 `///` 문서 주석이 있을 때, 0 < M < K인 경우, 즉 일관성이 깨진 경우에만 발생합니다. 전부 있거나 전부 없는 경우는 그대로 둡니다(일부 모듈은 문서가 필요하지 않을 수도 있으며, 이는 사용자의 선택입니다). 다음 설정으로 선택적으로 활성화합니다.

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *경고* {#mount-cycle-via-stdlib-warn}

사용자 코퍼스 파일이 마운트한 표준 라이브러리 경로(`core.X` 또는 레거시 `stdlib.X`)의 접두사 다음 첫 번째 세그먼트가 최상위 사용자 네임스페이스와 겹치는 경우입니다. 린터 관점에서 표준 라이브러리는 블랙박스이기 때문에 `circular-import`가 놓치는 왕복 순환을 포착합니다. 오탐은 드물지만 가능하므로, 해당 경로가 다른 이름의 정당한 전달(forward)인 경우 `@allow("mount-cycle-via-stdlib")`로 억제하십시오.

### `pub-exports-unsafe` — *경고* {#pub-exports-unsafe-warn}

공개 심볼의 시그니처에 `&unsafe` 또는 `unsafe fn`이 언급되어 있습니다. 프로젝트의 공개 API 경계에서 의도치 않게 unsafe 표면이 새어 나가는 것을 포착합니다. 시그니처 스캔은 선언 소스에서 텍스트 수준으로 수행되며, 이러한 토큰은 안전한 코드에는 거의 등장하지 않으므로 오탐률이 낮습니다.

### `bool-eq-in-conjunction` — *경고* {#bool-eq-in-conjunction-warn}

논리곱(conjunction) 내부의 불리언 동등성 검사(예: `flag == true && ...` 또는 `a == false && ...`)를 플래그로 표시하는 AST 기반 검증 패스(`lint_engine.rs`의 `BoolEqInConjunctionPass`)입니다. 이러한 경우 직접적인 불리언 술어나 부정을 사용하는 편이 더 명확하며 불필요한 SMT 인코딩을 피할 수 있습니다.

## 심각도 / 범주 상호 참조 {#severity-category-cross-reference}

| 규칙 | 범주 | 기본값 | 구현 방식 |
|------|------|---------|----------------|
| `missing-context-decl` | 안전성 | 오류 | 텍스트 스캔 |
| `deprecated-syntax` | 스타일 | 오류 | 텍스트 스캔 + 자동 수정 |
| `mutable-capture-in-spawn` | 안전성 | 오류 | 텍스트 스캔 |
| `empty-refinement-bound` | 검증 | 오류 | **AST** (lint_engine.rs) |
| `unchecked-refinement` | 검증 | 경고 | 텍스트 스캔 |
| `bool-eq-in-conjunction` | 검증 | 경고 | **AST** (lint_engine.rs) |
| `unused-import` | 스타일 | 경고 | 텍스트 스캔 |
| `missing-error-context` | 안전성 | 경고 | 텍스트 스캔 |
| `large-copy` | 성능 | 경고 | 텍스트 스캔 |
| `unused-result` | 안전성 | 경고 | 텍스트 스캔 |
| `missing-cleanup` | 안전성 | 경고 | 텍스트 스캔 |
| `unbounded-channel` | 성능 | 경고 | 텍스트 스캔 |
| `missing-timeout` | 안전성 | 경고 | 텍스트 스캔 |
| `redundant-clone` | 성능 | 경고 | 텍스트 스캔 |
| `empty-match-arm` | 스타일 | 경고 | 텍스트 스캔 |
| `todo-in-code` | 스타일 | 경고 | 텍스트 스캔 |
| `unsafe-ref-in-public` | 안전성 | 경고 | 텍스트 스캔 |
| `cbgr-hotspot` | 성능 | 정보 | 텍스트 스캔 |
| `single-variant-match` | 스타일 | 힌트 | 텍스트 스캔 |
| `missing-type-annotation` | 스타일 | 힌트 | 텍스트 스캔 |
| `redundant-refinement` | 검증 | 힌트 | **AST** (lint_engine.rs) |
| `unrefined-public-int` | 검증 | 경고 | **AST**  |
| `verify-implied-by-refinement` | 검증 | 경고 | **AST**  |
| `public-must-have-verify` | 검증 | 힌트 | **AST**  |
| `unsafe-without-capability` | 안전성 | 경고 | **AST**  |
| `ffi-without-capability` | 안전성 | 경고 | **AST**  |
| `forbidden-context` | 안전성 | 오류 | **AST**  |
| `architecture-violation` | 스타일 | 오류 | **AST**  |
| `cbgr-budget-exceeded` | 성능 | 경고 | **AST**  |
| `naming-convention` | 스타일 | 경고 | **AST**  |
| `max-line-length` | 스타일 | 힌트 | **AST**  |
| `max-fn-lines` | 스타일 | 힌트 | **AST**  |
| `max-fn-params` | 스타일 | 힌트 | **AST**  |
| `max-match-arms` | 스타일 | 힌트 | **AST**  |
| `public-must-have-doc` | 스타일 | 힌트 | **AST**  |
| `circular-import` | 스타일 | 오류 | **AST** (코퍼스) |
| `orphan-module` | 스타일 | 힌트 | **AST** (코퍼스) |
| `unused-public` | 스타일 | 힌트 | **AST** (코퍼스, 선택 활성화) |
| `unused-private` | 스타일 | 힌트 | **AST** (코퍼스) |
| `dead-module` | 스타일 | 힌트 | **AST** (코퍼스) |
| `inconsistent-public-doc` | 스타일 | 힌트 | **AST** (코퍼스, 선택 활성화) |
| `mount-cycle-via-stdlib` | 스타일 | 경고 | **AST** (코퍼스) |
| `pub-exports-unsafe` | 안전성 | 경고 | 텍스트 스캔 |
| `parse-error` | 안전성 | 오류 | 파서 메타 규칙 |
| `custom-ast-rule` | 스타일 | 경고 | **AST** (사용자 작성) |
| `shadow-binding` | 스타일 | 정보 | 텍스트 스캔 |

AST 기반 규칙(`verum_ast.Visitor` 위에 구축됨)은 해당 관심사에 대해 오탐이 전혀 없습니다. `redundant-refinement`는 텍스트 스캔 규칙과 달리 문자열 리터럴이나 주석 안에 있는 `{ true }`에 속지 않습니다. 두 엔진은 서로를 보완합니다. AST 규칙은 *구조*를 읽고, 텍스트 스캔 규칙은 *문자열*을 읽으며, 각각 한 형태의 근거에 적합한 도구입니다.

## 컴파일러 내부 린트 계열 {#compiler-internal-lint-families}

위의 독립 실행형 `verum lint` 규칙들은 **kebab-case** 식별자를 사용하며 `verum lint --list-rules`로 열거됩니다. 이와 별개로 컴파일러 내부 린트 집합(`verum_compiler::lint`에 정의됨)은 컴파일(`verum build`) 중에 실행되어 인트린식(intrinsic), 단계적 메타(staged-meta) 및 표준 라이브러리 하위 시스템의 불일치를 포착합니다. 이들은 **snake_case** 식별자와 세 개의 범위에서 가져온 `Wxxxx` / `Exxxx` 코드를 사용합니다:

* `09xx` — 인트린식 호출 진단(`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — 단계적 메타(staged-meta) 평가 진단(`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — 표준 라이브러리 API 위험 요소(`W0505` / `E0500`).

`verum build`에서 `-D <name>`, `-W <name>`, `-A <name>`, `-F <name>`은 `verum_compiler::lint::LintConfig`가 허용하는 빌드 린트(모든 `intrinsic_*` / `missing_intrinsic` 규칙, `missing_docs`, `missing_param_docs`, `doc_integrity`, `warnings`)를 설정합니다. 이러한 컴파일러 내부 계열은 `verum lint` 카탈로그와 별개이며 `verum lint --list-rules`에는 나타나지 않습니다.

### `intrinsic_*` — 인트린식 호출 진단 {#intrinsic-intrinsic-call-diagnostics}

`@intrinsic("name")` 어노테이션이 붙은 함수가 레지스트리 형태와 일치하지 않는 방식으로 참조될 때 발생합니다.

| 규칙                         | 기본값 | 경고 / 오류 코드 | 발생 조건                                                             |
|------------------------------|---------|-------------------|----------------------------------------------------------------------|
| `missing_intrinsic`          | 경고    | `W0901` / `E0901` | 레지스트리 항목이 없는 `@intrinsic("name")`에 대한 참조. |
| `intrinsic_arg_count`        | 오류   | `W0900` / `E0902` | 등록된 인트린식 호출 지점에서 인자 개수가 잘못됨.       |
| `intrinsic_arg_type`         | 오류   | `W0900` / `E0903` | 인자 타입이 잘못됨 — 인트린식 타입 검사가 호출 형태를 거부함.   |
| `intrinsic_protocol_bound`   | 오류   | `W0900` / `E0904` | 인자 타입이 인트린식의 프로토콜 제약을 충족하지 못함(예: `+`에 대한 `Add`). |
| `intrinsic_platform`         | 오류   | `W0900` / `E0905` | 현재 대상 플랫폼에서 해당 인트린식을 사용할 수 없음.           |
| `intrinsic_const_eval`       | 오류   | `W0900` / `E0906` | `@const`로 평가된 인트린식 호출이 발산했거나 타입이 지정된 오류를 생성함. |
| `intrinsic_deprecated`       | 경고    | `W0902` / `E0900` | 등록되었으나 더 이상 사용되지 않는 인트린식에 대한 참조; 대체 대상을 제안함. |
| `intrinsic_unstable`         | 경고    | `W0903` / `E0900` | 불안정(unstable) 인트린식에 대한 참조; allow로 승격하면 경고가 꺼짐. |

### 단계적 메타 진단 {#staged-meta-diagnostics}

스테이지 규율(stage discipline)이 위반될 때 단계적 메타 평가기(`meta fn` / `meta(N)` / `@const` / `@derive` / `@cfg` 시점 평가 패스)에서 발생합니다.

| 규칙                    | 기본값 | 경고 / 오류 코드 | 발생 조건                                                                                     |
|-------------------------|---------|-------------------|----------------------------------------------------------------------------------------------|
| `stage_mismatch`        | 오류   | `W1000` / `E1001` | `meta` / `meta(N)` 함수의 `quote { ... }`가 잘못된 스테이지용 코드를 생성함(Stage N은 Stage N−1을 생성해야 함). |
| `cross_stage_call`      | 오류   | `W1000` / `E1002` | 상위 스테이지 `meta` 함수가 하위 스테이지 함수를 호출하는 코드를 생성하지 않고 직접 호출함. |
| `stage_overflow`        | 오류   | `W1000` / `E1003` | 함수가 `Verum.toml`에 설정된 `max_stage_level`을 초과하는 스테이지를 선언함.            |
| `cyclic_stage`          | 오류   | `W1000` / `E1004` | `meta` 함수 간의 스테이지 호출 그래프에 순환이 포함되어 있음(컴파일 타임에 종료되지 않음). |
| `invalid_stage_escape`  | 오류   | `W1000` / `E1005` | 스테이지 탈출 `$(stage N){ expr }`(또는 `lift(expr)`)이 유효하지 않거나 바인딩되지 않은 스테이지를 지정함. |
| `unused_stage`          | 경고    | `W1001` / `E1000` | `meta(N)` 함수가 정의되었으나 컴파일 중에 한 번도 호출되지 않음.                        |
| `stage_downgrade`       | 경고    | `W1002` / `E1000` | `meta(N)` 함수가 Stage N−2 이하의 코드만 생성하여 더 낮은 스테이지로 하향 조정할 수 있음. |

### 표준 라이브러리 API 위험 요소 {#stdlib-api-hazards}

| 규칙              | 기본값 | 경고 / 오류 코드 | 발생 조건                                                                                        |
|-------------------|---------|-------------------|-------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | 경고    | `W0505` / `E0500` | `Map.get_or(key, default)` 또는 `Maybe` 반환값에 대한 패턴 매칭이 권장 관용구인 곳에서 `Map.get(key)`가 사용됨. |

## 규칙 심각도 제어 방법 {#how-to-control-rule-severity}

가장 세밀한 수준부터 가장 포괄적인 수준까지 세 가지 방법이 있습니다.

```toml
# 1. 규칙별, 이름 지정 (가장 정밀함)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. 프리셋 지정
[lint]
extends = "strict"           # 안전성/검증 경고를 오류로 승격

# 3. 범주별 — 위의 프리셋 표를 통해 암묵적으로 적용됨.
```

또한 소스 자체 내부에서의 호출 지점 제어도 지원합니다. kebab-case 규칙 이름은 반드시 문자열 리터럴로 따옴표 처리해야 합니다(따옴표가 없으면 `unused-import`가 뺄셈으로 파싱됩니다). 겹치는 경우 가장 구체적인 소스 스팬이 우선하며, `@allow`는 설정 심각도 조회가 실행되기 전에 일치하는 진단을 억제합니다:

```verum
@allow("unused-import", reason = "derive 매크로가 이를 볼 수 있도록 필요함")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* 이 타입만 다시 더 엄격한 검사 대상으로 설정 */ };
```

`@allow` / `@deny` / `@warn`에 전달하는 규칙 이름은 `verum lint --list-rules`에 표시되는 kebab-case 식별자와 동일합니다.

## 참고 항목 {#see-also}

- **[참조 → 린트 설정](/ko/docs/reference/lint-configuration)** — 전체 스키마.
- **[참조 → CLI 명령어 → `verum lint`](/ko/docs/reference/cli-commands#verum-lint)** — 플래그.
- **[참조 → 어트리뷰트 레지스트리](/ko/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.