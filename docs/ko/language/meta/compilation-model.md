---
sidebar_position: 2
title: "컴파일 모델"
description: "Verum 컴파일러가 메타프로그래밍을 스케줄링하는 방식 — 다중 패스 아키텍처, 메타 샌드박스, 결정성 보장 및 리소스 제한을 설명합니다."
locale: "ko"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/ko/docs/language/meta/compilation-model"
---

# 메타프로그래밍 컴파일 모델 {#the-metaprogramming-compilation-model}

메타프로그래밍은 텍스트 전처리기로 덧대어진 것이 아니라 Verum의 컴파일 파이프라인에 내장되어 있습니다. 이 페이지에서는 컴파일 타임 코드가 **언제** 실행되는지, 샌드박스가 **무엇을** 허용하고 금지하는지, 그리고 **어떤** 리소스 제한이 모든 평가를 보호하는지 설명합니다.

## 빠른 시작 {#quick-start}

컴파일 타임 평가 중에 정렬된 레이아웃 상수를 계산하고 동일한 `@const` 함수를 런타임에 재사용합니다:

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## 닭과 달걀 문제 {#the-chicken-and-egg-problem}

단순한 단일 패스 파이프라인에서는 이름 해석이 실행되기 전에 생성된 모든 항목이 존재하기를 원하고, 매크로 확장은 확장하기 전에 선언된 타입과 파일 간 항목이 보이기를 원합니다.

Verum은 확장이나 시맨틱 검사를 실행하기 전에 모든 모듈에 걸쳐 선언을 등록하는 **다중 패스 컴파일 모델**로 이러한 충돌을 방지합니다.

### 패스 1 — 파싱 + 등록 {#pass-1-parse-register}

cog의 소스 파일이 AST로 파싱되고, 메타 레지스트리 단계(`crates/verum_compiler/src/phases/meta_registry_phase.rs`)가 매크로 확장이 실행되기 전에 최상위 선언을 스캔합니다:

- `meta fn` 선언, `@derive_macro("Name")` 핸들러, `@tagged_literal("tag")` 핸들러, `@interpolation_handler("name")` 핸들러 및 `@differentiable` 선언을 `MetaRegistry`와 `LiteralRegistry`에 등록합니다.
- 메타 샌드박스가 외부 함수에 대한 컴파일 타임 호출을 차단할 수 있도록 `extern` FFI 선언을 기록합니다.
- 메타 함수 간의 순환 의존성을 검사합니다(`M005`).

패스 1이 끝나면 컴파일러는 파일이나 선언 순서와 무관하게 등록된 모든 핸들러에 대한 파일 간 뷰를 갖게 됩니다.

### 패스 2 — 매크로 확장 {#pass-2-expand-macros}

패스 1 레지스트리를 사용하여 `MacroExpansionPhase`(`crates/verum_compiler/src/phases/macro_expansion.rs`, `verum_compiler::api::compile_with_config`에 연결됨)가 컴파일 타임 구문을 확장합니다:

1. 내장 파생은 일반 `implement` 블록을 생성합니다(`verum_compiler::api::compile_with_config`는 패스 1 이전에 `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, `MysqlTypedRow`에 대해 `expand_source_derives`를 실행하며, `MacroExpansionPhase`는 이 여섯 가지와 함께 `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`, `ShellRender`, `Command`를 다루는 `DeriveRegistry::new()`를 사용하고, `Ord`는 `pipeline/derive_inject.rs`의 프로젝트 파스 경로에서 주입됩니다).
2. 태그 리터럴(`LiteralKind::Tagged`)은 `LiteralRegistry`를 통해 파싱 및 검증됩니다.
3. `MetaLinter`는 안전하지 않은 패턴(`@safe`/`@unsafe`)에 대해 메타 함수를 분석합니다.
4. 인용 스플라이스(quote splice)는 위생(hygiene) 시스템 아래에서 확장되며, 이후 우발적인 캡처를 잡기 위한 스플라이스 후 위생 검사가 이어집니다.

:::note{title="기본 CLI 파이프라인 vs MacroExpansionPhase"}

기본 CLI `CompilationPipeline` (`verum check`, `verum run`, `verum build`)은 태그 리터럴에 대해 `LiteralRegistry::parse_literal`을 호출하지 않습니다. `verum_fast_parser`가 `json#`과 `sh#`의 기본 구조를 검사하고, `verum_types`가 명목 태그 타입을 할당하며, `verum_vbc`가 `sh#`를 `ShellCommand.new(...)`로 직접 로어링합니다. 정확한 파이프라인 경계는 **[태그 리터럴](/ko/docs/language/tagged-literals)** 및 **[리터럴 핸들러](./literal-handlers)**를 참조하십시오.

:::

### 패스 3 — 시맨틱 분석 {#pass-3-semantic-analysis}

확장 후에는 확장된 AST에 대해 타입 추론, 정제 검사, CBGR(권한 기반 세대 참조) 분석, 컨텍스트 검사 및 검증이 실행됩니다. 오류 메시지와 LSP 진단은 원래 위치를 가리키는 소스 스팬과 함께 확장된 코드에서 동작합니다.

### 실제 파일 간 해석 {#cross-file-resolution-in-practice}

```verum
// 파일: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// 파일: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

패스 1은 패스 2가 속성을 확장하기 전에 모든 모듈에 걸쳐 선언을 등록하므로, `UserRecord`의 파생은 수동 파일 순서 지정이나 전방 선언 없이도 `User`를 볼 수 있습니다.

## 메타 샌드박스 {#the-meta-sandbox}

`meta fn`은 컴파일러 내부에서 실행되므로, 제한 없는 I/O, 시계, 무작위성 또는 하위 프로세스는 재현 가능한 빌드와 증분 캐싱을 깨뜨립니다. Verum은 파싱, 정적 린팅 및 평가 전반에 걸쳐 컴파일 타임 실행에 대한 **샌드박스**를 적용합니다.

### 샌드박스가 허용하는 항목 {#what-the-sandbox-allows}

| 범주 | 허용되는 연산 |
|------|---------------|
| 순수 계산 | 모든 산술, 논리, 제어 흐름, 패턴 매칭 |
| 컬렉션 | `List`, `Map`, `Set`, `Text` |
| 인용(Quoting) | `quote { ... }`, `QuoteBuilder`, `TokenStream` 조작 |
| 리플렉션 | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| 진단 | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| 위생 | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| 빌드 자산 | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (프로젝트 범위 읽기 전용) |
| 캐싱 | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| 병렬 메타 작업 | CPU 집약적 컴파일 타임 작업을 위한 `meta async fn` |

### 샌드박스가 금지하는 항목 {#what-the-sandbox-forbids}

| 범주 | 금지되는 연산 | 오류 코드 |
|------|---------------|-----------|
| 네트워크 I/O | 소켓, HTTP 클라이언트, 모든 네트워크 호출 | `M306` |
| 범위 밖 파일 I/O | 모든 파일시스템 쓰기 또는 `BuildAssets` / 프로젝트 루트 외부의 읽기(`..` 또는 절대 경로) | `M306`, `M308` |
| 시계 및 무작위성 | 시스템 시계, 단조 타이머, RNG | `M301` |
| 프로세스 생성 및 FFI | 하위 프로세스 실행 및 `extern` FFI 호출 | `M301` |
| `unsafe` 블록 | 메타 코드 내부의 원시 포인터 / `unsafe` 구문 | `M307` |
| 가변 전역 변수 | 호출 간에 공유되는 가변 전역 상태 | `M301` |

금지된 연산은 정적으로 또는 평가 진입 시 샌드박스 진단(`M301`–`M308`)과 함께 거부됩니다.

### 결정성 보장 {#determinism-guarantees}

1. **입력에 의해 결정되는 출력.** 동일한 소스 토큰과 `BuildAssets` 입력이 주어지면 메타 함수는 매 빌드마다 동일한 출력을 생성합니다.
2. **캐시 가능성.** `MacroState.cache_get` / `cache_set` 및 컴파일러의 증분 캐시는 입력 지문(fingerprint)을 키로 결과를 저장합니다.
3. **재현 가능한 빌드.** 다른 머신에서 동일한 cog를 컴파일해도 동일한 VBC(Verum 바이트코드) 출력과 증명 메타데이터가 생성됩니다.
4. **안전한 cog 배포.** 소비자는 작성자의 빌드 호스트를 신뢰하지 않고도 증명이 포함된(proof-carrying) cog를 검증할 수 있습니다.

### `BuildAssets` — 프로젝트 범위 읽기 전용 파일 {#buildassets-project-scoped-read-only-files}

버전 파일, 스키마 또는 정적 템플릿을 로드하려면 `BuildAssets` 컨텍스트를 사용합니다:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

`BuildAssets`가 적용하는 규칙:

- 경로는 프로젝트 루트 또는 구성된 자산 디렉터리를 기준으로 해석되며, 절대 경로 및 `..` 순회는 차단됩니다(`M308`).
- 프로젝트 루트 외부로 이어지는 심볼릭 링크는 읽기 전에 거부됩니다.
- 쓰기 API는 존재하지 않으며, 메타 함수는 파일시스템을 변경할 수 없습니다.
- 자산 읽기는 의존성 추적(`MacroState.depend_on_file`)과 통합됩니다.

## 메타 비동기 함수 {#meta-async-functions}

`meta async fn`은 CPU 집약적 병렬 컴파일 타임 작업(예: 독립적인 타입이나 스키마를 동시에 처리)을 지원합니다:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

`meta async fn` 내부에서도 샌드박스 규칙은 엄격하게 적용됩니다. 런타임 I/O 컨텍스트(`Http`, `FileSystem`, `Database`)는 컴파일 타임 스코프에 절대 포함되지 않습니다.

## 메타 린터 {#the-meta-linter}

하드 샌드박스 검사 외에도 `MetaLinter`(`crates/verum_compiler/src/meta/linter/`)는 보안 및 안전성 위험에 대해 `meta fn` 본문을 정적으로 분석합니다:

- **보안 패턴(오류):** SQL 인젝션, 명령 인젝션, 경로 순회, 동적 코드 실행, 안전하지 않은 메모리 접근, 숨겨진 I/O, 전역 변이 및 민감한 데이터 노출.
- **안전성 및 성능 경고:** 외부 입력과 함께 사용되는 이스케이프되지 않은 문자열 연결 또는 포맷팅, 검사되지 않은 캐스트, 잠재적 컴파일 타임 패닉(`panic` / `unwrap`), 제한 없는 재귀 또는 루프, 런타임 API 접근, 비결정적 연산 및 높은 순환 복잡도.
- **안전성 어노테이션:** `@safe` 어노테이션이 붙은 `meta fn`은 안전하지 않은 패턴이 감지되면 린팅에 실패합니다. 어노테이션이 없고 안전하지 않은 패턴이 감지된 함수는 경고가 발생하며 자동으로 `@unsafe`로 표시됩니다.

전체 진단 카탈로그는 [진단](./error-codes)을 참조하십시오.

## 컴파일 타임 리소스 제한 {#compilation-time-resource-limits}

모든 메타 호출은 `ResourceLimiter`(`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`)가 적용하는 명시적 리소스 제한 아래에서 실행됩니다:

| 리소스 | 샌드박스 기본값 | 제한적 프로필 | 허용적 프로필 | 오류 코드 |
|--------|-----------------|---------------|---------------|-----------|
| 루프 반복 횟수 | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| 재귀 깊이 | `1_000` (`core.meta`의 `DEFAULT_RECURSION_LIMIT = 256`) | `100` | `10_000` | `M303` |
| 메모리 할당 | `100 MB` (`core.meta`의 `DEFAULT_MEMORY_LIMIT = 64 MB`) | `10 MB` | `1 GB` | `M302` |
| 실행 시간 초과 | `30_000 ms` (30초) | `5_000 ms` (5초) | `300_000 ms` (5분) | `M305` |

`meta fn`은 컴파일 타임에 `MetaRuntime`(`MetaRuntime.recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`)을 통해, 또는 스테이지별로 `StageInfo`(`stage_recursion_limit()`, `stage_iteration_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`)를 통해 활성 제한을 검사할 수 있습니다.

매크로가 리소스 예산에 근접할 때는 더 높은 제한에 의존하기보다 `MacroState.memo` / `MacroState.cache_set`으로 반복되는 하위 계산을 캐시하십시오.

## 관측 가능성 {#observability}

`CompileDiag`를 통해 방출된 컴파일 타임 진단은 `verum build`, `verum check` 및 LSP에 직접 표시되며, `MetaBench`는 메타 코드 내부에서 컴파일 타임 타이머와 메모리 카운터를 노출합니다. 확장된 소스를 덤프하기 위한 전용 CLI 플래그(예: `--show-expansions`)는 현재 `verum build` 또는 `verum check`에 구현되어 있지 않습니다.

## 참고 항목 {#see-also}

- **[매크로 종류](./macro-kinds)** — 파생, 속성, 함수형 및 선언적 형식.
- **[인용과 위생](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder` 및 스코프 집합(sets-of-scopes) 위생.
- **[스테이징](./staging)** — N-스테이지 인용, `lift` 및 스테이지 간 참조.
- **[토큰 스트림 API](./token-api)** — `TokenStream`, `Token`, `Literal` 및 `MetaSpan`.
- **[진단](./error-codes)** — 메타 하위 시스템에서 방출하는 모든 `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446` 및 `W04xx` 코드.
