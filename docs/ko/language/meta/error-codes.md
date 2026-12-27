---
sidebar_position: 9
title: "메타 진단"
description: '메타 시스템 오류 코드(M0xx–M6xx), 표현식 위치 메타 함수 오류(E0410, E0441–E0446), 속성 경고(W0400–W0403), 스테이지 경고(W1000–W1002) 및 메타 린터 권고 사항의 전체 레퍼런스입니다.'
locale: "ko"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/ko/docs/language/meta/error-codes"
---

# 메타 하위 시스템 진단 {#meta-subsystem-diagnostics}

메타프로그래밍 하위 시스템은 표준 컴파일러 진단 파이프라인(`verum build`, `verum check` 및 LSP)을 통해 구조화된 진단을 방출합니다.

이 페이지에서는 다음 각 구성 요소가 방출하는 모든 코드를 문서화합니다:

1. **메타 함수 및 속성 검증** (`crates/verum_error/src/registry.rs`, `verum_fast_parser::attr_validation`, `verum_types::infer`) — `E0410`, `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002`.
2. **메타 평가기, 샌드박스, 인용 및 위생** (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **메타 린터** (`crates/verum_compiler/src/meta/linter/`) — `meta fn` 본문에 대한 보안 및 안전성 검사.

## 빠른 시작 {#quick-start}

컴파일러 레지스트리가 정확한 인자 수(arity)를 검증하는 구현된 표현식 위치 메타 함수(`@file()`, `@stringify(...)`)를 호출합니다:

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## 표현식 위치 메타 함수 오류 (`E0410`, `E0441`–`E0446`) {#expression-position-meta-function-errors-e0410-e0441-e0446}

타입 추론 전에 단일 `verum_ast::meta_fn::REGISTRY` 권위를 기준으로 검증됩니다:

| 코드 | 조건 |
|------|------|
| `E0410` | 알 수 없는 메타 함수: `@name(...)`가 등록된 컴파일러 메타 함수, `@builtin_*` 또는 스코프 내의 `meta` 선언 중 어느 것도 가리키지 않습니다. |
| `E0441` | `@name(...)`가 스코프 내에 선언된 `meta` 매크로를 가리키지만, 표현식 수준 매크로 확장이 아직 낮추어지지(lowered) 않았습니다. |
| `E0442` | `@name(...)`가 `Status::Unimplemented`로 등록되어 있습니다(언어에 의해 예약되었으나 로워링이 존재하지 않음). |
| `E0443` | 메타 함수가 잘못된 수의 인수로 호출되었습니다(`Arity` 위반). |
| `E0444` | 메타 함수 인수가 `ArgKind`(`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`)를 위반했거나, 큐비컬(cubical) 타입 마커가 값 위치에 사용되었습니다. |
| `E0445` | 프로그램 자체의 `@error("...")` 호출에 의해 발생한 컴파일 타임 오류입니다. |
| `E0446` | 인자 수가 0이 아닌 메타 함수가 괄호 없이 이름만 단독으로 사용되었습니다(값으로 전달할 수 없으므로 람다로 감싸야 함). |
| `E0000` / `W0000` | `compile_error` / `compile_warning` 내장 함수(`using [CompileDiag]`)를 통해 `meta fn` 내부에서 발생한 진단입니다. 표현식 위치에서는 `@error("...")`(`E0445`) 또는 `@warning("...")`를 사용하십시오. |

## 선언 속성, 파생 및 스테이지 경고 {#declaration-attribute-derive-and-stage-warnings}

| 코드 | 범주 | 의미 |
|------|------|------|
| `W0400` | 속성 | 알 수 없는 속성입니다(기본 검증 모드에서는 무동작 경고로 수락됨). |
| `W0401` | 속성 | 유효한 속성이 지원되지 않는 대상에 배치되었습니다(참고: 함수에 붙은 `@repr`는 무조건적인 컴파일 오류임). |
| `W0402` | 속성 | 하나의 항목에 충돌하는 속성이 있거나(예: `@cold` + `@hot`), 엄격 모드(`allow_unknown = false`)에서 알 수 없는 속성이 거부되었습니다. |
| `W0403` | 속성 | 하나의 항목에 반복 불가능한 속성이 중복되었습니다(예: 두 개의 `@verify` 또는 두 개의 `@inline` 속성). |
| `W0507` | 파생 | `@derive(...)`가 구문적으로는 수락되었으나 이 타입에 대해 요청된 프로토콜 구현을 생성하지 않습니다. |
| `W1000` | 스테이징 | `quote` 표현식에서의 스테이지 불일치입니다. |
| `W1001` | 스테이징 | 사용되지 않은 메타 스테이지입니다. |
| `W1002` | 스테이징 | 스테이지 다운그레이드 경고입니다. |

## 메타 평가기 오류 코드 (`M0xx`–`M6xx`) {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError`(`crates/verum_compiler/src/meta/error.rs`)는 컴파일 타임 평가 오류를 번호가 매겨진 7개의 계열로 분류합니다. 일부 코드는 도구 호환성을 위해 괄호 안에 표시된 동등한 표준 `E`-코드 접미사도 함께 제공합니다.

### `M0xx` — 핵심 메타 오류 {#m0xx-core-meta-errors}

| 코드 | 배리언트 | 의미 |
|------|----------|------|
| `M001` | `MetaFunctionNotFound` (`E100`) | 스코프에서 메타 함수를 찾을 수 없음 |
| `M002` | `MetaArityMismatch` | 메타 함수의 인수 개수가 잘못됨 |
| `M003` | `TypeMismatch` (`E101`) | 메타 표현식에서 타입 불일치 |
| `M004` | `MetaEvaluationFailed` | 일반적인 컴파일 타임 평가 실패 |
| `M005` | `CircularDependency` | 메타 함수 간의 순환 호출 의존성 |
| `M006` | `InvalidMetaStage` | `meta(N)` 또는 `quote(M)`의 잘못된 스테이지 수준 |
| `M007` | `MetaStageMismatch` | 스테이지 일관성 위반(`current` 대 `target`) |
| `M008` | `MetaFunctionNotPure` | 메타 함수에 컴파일 타임에 허용되지 않는 부수 효과가 있음 |

### `M1xx` — 메타 내장 함수 오류 {#m1xx-meta-builtin-errors}

| 코드 | 배리언트 | 의미 |
|------|----------|------|
| `M101` | `UnknownBuiltin` | 알 수 없는 메타 내장 함수 이름 |
| `M102` | `ArityMismatch` | 메타 내장 함수의 인수 개수가 잘못됨 |
| `M103` | `TypeMismatchBuiltin` (`E101`) | 인수 타입이 내장 함수 시그니처와 일치하지 않음 |
| `M104` | `BuiltinEvalError` | 메타 내장 함수 실행 실패 |
| `M105` | `BuiltinNotAvailable` | 현재 스테이지에서 내장 함수를 사용할 수 없음 |
| `M106` | `AssertionFailed` | 컴파일 타임 실행 중 단언(assertion) 실패 |

### `M2xx` — 메타 컨텍스트 오류 {#m2xx-meta-context-errors}

| 코드 | 배리언트 | 의미 |
|------|----------|------|
| `M201` | `MissingContext` (`E100/E101`) | 내장 함수가 `using [...]`에 선언되지 않은 컨텍스트를 요구함 |
| `M202` | `UnknownContext` (`E100`) | `using` 절에 알 수 없는 컨텍스트 이름이 있음 |
| `M203` | `ContextCapabilityDenied` | 활성 컨텍스트의 기능(capability)에 의해 연산이 거부됨 |
| `M204` | `ContextScopeViolation` | 유효한 스코프 외부에서 메타 컨텍스트가 사용됨 |
| `M205` | `DuplicateContext` | 동일한 컨텍스트가 `using [...]`에 두 번 이상 나열됨 |

### `M3xx` — 샌드박스 및 리소스 제한 오류 {#m3xx-sandbox-and-resource-limit-errors}

| 코드 | 배리언트 | 의미 |
|------|----------|------|
| `M301` | `ForbiddenOperation` (`E103`) | 메타 샌드박스에서 금지된 연산(시계, RNG, 프로세스 생성, FFI, 가변 전역 변수) |
| `M302` | `MemoryLimitExceeded` | 메모리 예산 초과(샌드박스 기본값: `100 MB`) |
| `M303` | `RecursionLimitExceeded` | 재귀 깊이 초과(샌드박스 기본값: `1_000`) |
| `M304` | `IterationLimitExceeded` | 루프 반복 예산 초과(샌드박스 기본값: `1_000_000`) |
| `M305` | `TimeoutExceeded` | 실행 시간 예산 초과(샌드박스 기본값: `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | 메타 컨텍스트에서 파일 또는 네트워크 I/O 시도 |
| `M307` | `UnsafeNotAllowed` (`E103`) | 메타 컨텍스트에서 `unsafe` 구문 시도 |
| `M308` | `PathTraversalBlocked` | `BuildAssets`에서 절대 경로, `..` 순회 또는 탈출하는 심볼릭 링크가 차단됨 |

`M301` 또는 `M306`이 발생하면 허용된 컴파일 타임 대안으로 전환하십시오. 프로젝트 범위 읽기 전용 파일에는 `BuildAssets.load_text` / `BuildAssets.load`, 결정적 빌드 메타데이터에는 `ProjectInfo.package_version()` / `ProjectInfo.target_triple()`, 고유 식별자에는 `Hygiene.gensym(...)`을 사용합니다.

### `M4xx` — 인용 및 위생 오류 {#m4xx-quote-and-hygiene-errors}

| 코드 | 배리언트 | 의미 |
|------|----------|------|
| `M400` | `InvalidQuoteSyntax` | `quote { ... }` 블록 내부의 잘못된 구문 |
| `M401` | `UnquoteOutsideQuote` | 감싸는 `quote` 블록 외부에서 `$` 스플라이스 사용 |
| `M402` | `HygieneViolation` | 위생 검사에서 우발적인 이름 캡처 감지 |
| `M403` | `GensymCollision` | 내부 생성 심볼 충돌 |
| `M404` | `ScopeResolutionFailed` | 생성된 코드에서 바인딩을 해석할 수 없음 |
| `M405` | `QuoteStageError` | 잘못된 대상 스테이지(`target >= current`인 `quote(target)`) |
| `M406` | `LiftTypeMismatch` | 컴파일 타임 토큰 표현이 없는 타입에서 `lift(...)` 호출 |
| `M407` | `InvalidTokenTree` | 인용 내부의 잘못된 토큰 트리 |
| `M408` | `CaptureNotDeclared` | 명시적 바인딩 또는 매개변수 스플라이스 없이 식별자가 캡처됨 |
| `M409` | `RepetitionMismatch` | `$[for ...]` 확장에서 시퀀스 길이가 일치하지 않음 |

### `M5xx` — 타입 수준 계산 오류 {#m5xx-type-level-computation-errors}

| 코드 | 배리언트 | 의미 |
|------|----------|------|
| `M501` | `TypeReductionFailed` | 타입 수준 계산 축약 실패 |
| `M502` | `NormalizationDiverged` | 타입 정규화가 반복 상한을 초과함 |
| `M503` | `SMTVerificationFailed` | SMT 솔버가 타입 제약을 검증하지 못함 |
| `M504` | `ProofConstructionFailed` | 목표에 대한 증명 항 구성 실패 |
| `M505` | `RefinementViolation` | 컴파일 타임에 정제 술어 위반 |
| `M506` | `MetaWhereUnsatisfied` | `where meta` 제약 조건이 충족되지 않음 |

### `M6xx` — 상수 평가 오류 {#m6xx-const-evaluation-errors}

| 코드 | 배리언트 | 의미 |
|------|----------|------|
| `M601` | `NonConstExpression` | 표현식을 컴파일 타임에 평가할 수 없음 |
| `M602` | `ConstOverflow` | 상수 평가 중 정수 오버플로 |
| `M603` | `DivisionByZero` | 상수 평가 중 0으로 나누기 |
| `M604` | `ConstTypeMismatch` | 상수 표현식에서 타입 불일치 |
| `M605` | `IndexOutOfBounds` | 상수 평가 중 배열 또는 슬라이스 인덱스 범위 초과 |
| `M606` | `PatternNotExhaustive` | 상수 `match`에서 패턴이 완전하지 않음(non-exhaustive) |
| `M607` | `NoMatchingArm` | 상수 `match`에 일치하는 분기가 없음 |

## 메타 함수에서 진단 방출하기 (`CompileDiag`) {#emitting-diagnostics-from-meta-functions-compilediag}

메타 작성자는 `core.meta.contexts.CompileDiag`를 통해 호출자 대상 진단을 보고합니다:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

`abort` 메서드는 없습니다. 컴파일이 단일 패스로 모든 결과를 보고하도록 진단을 방출하고 `TokenStream.empty()`를 반환하십시오. `CompileDiag.has_errors()`, `.error_count()` 및 `.warning_count()`는 누적된 개수를 검사합니다.

수정 제안이 포함된 다중 스팬 진단에는 `DiagnosticBuilder`를 사용합니다:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## 메타 린터 권고 사항 (`MetaLinter`) {#meta-linter-advisories-metalinter}

`MetaLinter`(`crates/verum_compiler/src/meta/linter/patterns.rs`)는 18가지 보안 및 안전성 패턴에 대해 `meta fn` 본문을 검사합니다:

- **보안 오류(항상 `error`):** SQL 인젝션, 명령 인젝션, 경로 순회, 동적 코드 실행, 안전하지 않은 메모리 접근, 숨겨진 I/O, 전역 변이 및 민감한 데이터 노출.
- **안전성 및 성능 경고(기본값 `warning`):** 외부 입력과의 문자열 연결, 안전하지 않은 포맷 보간, 타입 혼동, 검사되지 않은 캐스트, 잠재적 컴파일 타임 패닉(`panic` / `unwrap`), 제한 없는 재귀, 제한 없는 루프, 런타임 API 접근, 비결정적 연산, 과도한 리소스 사용 및 임계값을 초과하는 순환 복잡도.
- **어노테이션 강제:** `@safe`로 표시된 함수가 안전하지 않은 패턴을 유발하면 린트 오류로 실패합니다. 어노테이션이 없고 안전하지 않은 패턴이 있는 함수는 경고를 받고 자동으로 `@unsafe`로 표시됩니다.

## 진단 읽기 {#reading-a-diagnostic}

모든 진단은 심각도, 코드, 메시지, 기본 스팬 및 선택적 보조 스팬, 참고(note) 및 도움말(help) 줄을 보고합니다:

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build`와 `verum check`는 진단을 stderr에 사람이 읽을 수 있는 형태로 렌더링합니다(두 명령 모두 현재 `--format json` 플래그를 허용하지 않습니다). 기계 판독 가능한 JSON 진단은 LSP를 통하거나 `verum lint --format json`, `verum test --format json`, `verum bench --format json`, `verum audit --format json`, `verum verify --lsp-mode`처럼 JSON 출력을 지원하는 명령에서 사용할 수 있습니다.

## 참고 항목 {#see-also}

- **[컴파일 모델](./compilation-model)** — 샌드박스 규칙 및 리소스 예산.
- **[인용과 위생](./quote-and-hygiene)** — 스코프 집합 위생 및 `M400`–`M409`.
- **[스테이징](./staging)** — 스테이지 연산 및 `M006` / `M007` / `M405` / `M406`.
- **[레퍼런스 → 메타 함수](/ko/docs/reference/meta-functions)** — `E0410` 및 `E0441`–`E0446`.
- **[stdlib → meta](/ko/docs/stdlib/meta)** — `CompileDiag` API 레퍼런스.
