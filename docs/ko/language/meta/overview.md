---
sidebar_position: 1
title: "메타프로그래밍"
description: "Verum 메타프로그래밍 시스템 — 어트리뷰트, 파생(derive), 매크로, 인용(quote), 리터럴 핸들러, 컴파일 타임 리플렉션을 하나로 통합하여 컴파일 타임과 런타임에 동일한 언어를 사용합니다."
locale: "ko"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/ko/docs/language/meta/overview"
---

# 메타프로그래밍 {#metaprogramming}

Verum의 메타프로그래밍은 별도의 방언이 아닙니다. **컴파일 타임에 사용하는 언어는 런타임에 사용하는 언어와 동일하며**, 같은 타입 시스템, 모듈 해석, 컨텍스트, 도구를 그대로 사용하되 더 이른 단계에서 실행될 뿐입니다. `macro_rules!`와 절차적 매크로(procedural macro)의 구분도 없으며, 문법 어디에도 `!` 접미사가 없습니다.

이 페이지는 해당 하위 시스템의 전체 지도입니다. `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`, `sql#"..."`, `f"..."`, `meta fn`, `quote { ... }` 등 Verum의 모든 컴파일 타임 표면 형식은 여기에 설명된 메커니즘을 통해 처리됩니다.

컴파일 타임 평가는 표현식 형식의 일부 하위 집합만 지원하며, 문법이 허용된다고 해서 평가기 지원이 보장되는 것은 아닙니다. 괄호는 계산을 보존합니다. 지원되지 않는 평가는 암묵적 인용(quotation) 대신 진단을 생성하므로, 평가된 값이 아니라 구문(syntax) 자체가 결과여야 할 때는 `quote { ... }`를 사용해야 합니다. 인스턴스화되지 않은 제네릭 매개변수를 가진 메타 선언은 값 매개변수가 없다는 이유만으로 실행되지 않습니다.

## 빠른 시작 {#quick-start}

컴파일 타임에 `@const` 함수를 평가하여 `const` 항목을 채우고 `@file()`로 컴파일 타임 소스 메타데이터를 확인합니다:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## 컴파일 타임 Verum이 제공하는 기능 {#what-compile-time-verum-gives-you}

표현력이 높아지는 순서대로 네 가지 기능을 제공합니다:

1. **컴파일 타임 평가** — `@const`, 상수 폴딩(constant folding), 순수 컴파일 타임 계산. 컴파일 중에 값을 계산하여 출력에 직접 반영합니다.
2. **코드 생성** — 파생(`@derive`), 사용자 정의 파생 매크로(`@derive_macro`), 어트리뷰트 변환, 함수형 `meta fn`, 선언적 `meta` 규칙.
3. **컴파일 타임 리플렉션** — 타입이 지정된 메타 컨텍스트를 통해 타입, 필드, 배리언트, 프로토콜, 어트리뷰트, 프로젝트 메타데이터, 모듈 의존성을 검사합니다.
4. **리터럴 확장** — 태그드 리터럴(`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)과 안전한 보간(interpolation) 핸들러(`@interpolation_handler`).

이 네 가지 모두 결정적이고 샌드박스화된 컴파일 타임 환경에서 실행되며, 런타임 컨텍스트에 사용하는 것과 동일한 `using [...]` 절을 통해 명시적 기능(capability) 요구 사항을 선언합니다.

## 한눈에 보는 개념 모델 {#mental-model-in-one-picture}

```text
소스 (.vr)
    │
    │  패스 1: 모든 파일 파싱, 항목 및 메타 핸들러 등록
    ▼
메타 레지스트리  ────────┐
    │                    │
    │  패스 2:           │  핸들러 실행 환경:
    │  매크로 확장       │  • 전체 타입 메타데이터
    │                    │  • 토큰 스트림 / AST 입력
    │  ◄────────────────┘  • 위생(hygiene) 컨텍스트
    ▼
확장된 AST
    │
    │  패스 3: 타입 검사, CBGR(권한 기반 세대 참조), 컨텍스트, 검증
    ▼
VBC(Verum 바이트코드) → 인터프리터 / AOT
```

이 다중 패스 아키텍처는 닭이 먼저냐 달걀이 먼저냐의 문제를 해결합니다. 매크로는 검사할 선언이 필요하고, 타입 검사는 매크로가 먼저 확장되어야 합니다. 확장 전에 모든 모듈의 선언을 먼저 등록함으로써 두 패스 모두 일관된 프로그램을 볼 수 있습니다. [컴파일 모델](./compilation-model)을 참고하십시오.

## 표면 형식 한눈에 보기 {#the-surface-forms-at-a-glance}

### 어트리뷰트 — 컴파일 타임 주석 {#attributes-compile-time-annotations}

선언 위치에 오는 모든 `@` 접두사 구문은 컴파일러의 어트리뷰트 레지스트리에 대해 유효성이 검증되는 어트리뷰트입니다:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — `implement P for T`를 합성합니다. 일반 소스 경로에서 확장되는 파생에 대해서는 [파생(Derives)](./derives)를 참고하십시오.
- `@verify(strategy)` — 해당 항목의 검증 전략을 선택합니다.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` — 타입의 메모리 레이아웃을 제어합니다.
- `@cfg(predicate)` — 항목, 메서드, 필드, 배리언트, 블록에 대한 조건부 컴파일을 수행합니다.
- `@differentiable(wrt = "...")` — 자동 미분(automatic differentiation)을 지정합니다.
- `@specialize` — 프로토콜 구현 특수화(specialisation)를 지정합니다.

전체 목록은 [어트리뷰트](/ko/docs/language/attributes) 및 [어트리뷰트 레지스트리](/ko/docs/reference/attribute-registry)를 참고하십시오.

### `meta fn` — 컴파일 타임 함수 {#meta-fn-the-compile-time-function}

`meta fn`은 순수 컴파일 타임 함수입니다. 매개변수, 제네릭 바운드, 정제(refinement), `using [...]` 메타 컨텍스트에 일반 Verum 문법을 사용하며, 일반적으로 `TokenStream`을 반환합니다:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

`meta fn`은 [메타 샌드박스](./compilation-model#the-meta-sandbox) 내부의 스테이지 1(컴파일 타임)에서 실행됩니다.

### `quote { ... }` — 구조화된 코드 생성 {#quote-structured-code-construction}

`quote { ... }`는 Verum 문법으로부터 직접 `TokenStream`을 생성하며, 스플라이스(splice) 연산자를 통해 컴파일 타임 값을 끌어옵니다:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}`은 값을 인용된 구문 안으로 스플라이스합니다. 이름, 리터럴, 스트림으로부터 프로그래밍 방식으로 생성하는 방법은 [토큰 스트림 생성하기](./quote-and-hygiene#building-token-streams)를 참고하십시오.
- `$var`는 식별자에 대한 `${var}`의 축약형입니다.
- `$[for x in xs { ... }]`는 시퀀스에 대해 토큰 템플릿을 반복합니다.
- `$(stage N){ expr }`은 스테이지 `N`에서 `expr`을 평가하고 그 결과를 스플라이스합니다.
- `$$var`는 중첩된 인용 내부에서 스테이지 경계를 넘나듭니다([스테이징](./staging) 참고).
- `lift(value)`는 현재 스테이지의 컴파일 타임 값을 토큰으로 리프팅(lift)합니다.

전체 레퍼런스: [인용(Quote)과 위생(Hygiene)](./quote-and-hygiene).

### 토큰 스트림과 리플렉션 {#token-streams-and-reflection}

메타 함수가 토큰이나 타입 메타데이터를 직접 검사해야 할 때는 `core.meta.token`의 `TokenStream` / `TokenTree` / `Token`, `AstAccess`를 통한 불투명 AST 핸들(`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), 그리고 `core.meta.reflection`의 리플렉션 레코드(`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`)를 사용합니다. [토큰 스트림 API](./token-api)를 참고하십시오.

### 리터럴 핸들러 {#literal-handlers}

태그드 리터럴(`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`, `sh#"..."`)은
`verum_types`에서 명목 도메인 타입을 할당받으며, `LiteralRegistry`의
컴파일 타임 파서(`verum_compiler::api::compile_with_config`의
`MacroExpansionPhase` 중에 호출됨)와 쌍을 이룹니다. 기본 CLI
`CompilationPipeline`(`verum check`, `verum run`, `verum build`)에서는
`LiteralRegistry` 콘텐츠 검증이 실행되지 않으며, `json#`과 `sh#`는 기본적인
파싱 시점 구조 검사를 받고 `sh#`는 `ShellCommand.new(...)`로 직접
로우어링됩니다. 사용자 정의 핸들러는 `@tagged_literal("tag")`와
`@interpolation_handler("name")`으로 선언합니다.
[태그드 리터럴](/ko/docs/language/tagged-literals) 및
[리터럴 핸들러](./literal-handlers)를 참고하십시오.

### 네 가지 매크로 종류 {#the-four-macro-kinds}

Verum은 컴파일 타임 구문 생성을 네 가지 표면 형식으로 구성합니다([매크로 종류](./macro-kinds) 참고):

- **파생(Derive)** — 타입 선언에 붙는 `@derive(P)`; `implement` 블록을 생성합니다.
- **어트리뷰트(Attribute)** — 항목에 붙는 `@name(args)`; 선언을 검사하거나 변환합니다.
- **함수형(Function-like)** — 표현식 또는 문장 위치의 `@name(args)` / `@name[...]` / `@name{...}`로, `@` 접두사를 사용합니다(`!`는 절대 사용하지 않음).
- **선언적(Declarative)** — `meta name(x: expr) { pattern => expr }` 규칙 기반 재작성(`grammar/verum.ebnf`의 `meta_def`).

## 14개의 컴파일 타임 컨텍스트 {#the-fourteen-compile-time-contexts}

모든 메타 함수는 `using [...]`로 컴파일 타임 기능을 선언합니다. `core.meta.contexts`에는 14개의 메타 컨텍스트가 정의되어 있습니다:

| 컨텍스트 | 주요 역할 |
|---------|-----------|
| `TypeInfo` | 타입 리플렉션 — 이름, 필드, 배리언트, 제네릭, 프로토콜, 레이아웃 |
| `AstAccess` | 토큰 스트림을 AST 핸들로 파싱, AST 순회(visiting), 포맷팅, 스팬(span) |
| `CompileDiag` | 오류, 경고, 참고, 도움말 및 구조화된 진단 빌더 |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | 프로젝트 범위 파일 읽기(`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | 빌드 설정, 컴파일러 버전, 활성 샌드박스 리소스 제한 |
| `MacroState` | 호출 간 캐싱(`cache_get`, `cache_set`, `memo`) 및 의존성 추적 |
| `SourceMap` | 생성된 코드의 출처 추적 및 스팬 매핑 |
| `StageInfo` | 현재 스테이지, 인용 대상 스테이지, 생성 체인, 스테이지별 제한 |
| `ProjectInfo` | Cog 매니페스트 메타데이터, 의존성, 활성화된 기능, 타깃 트리플 |
| `CodeSearch` | 함수, 타입, 사용처, 모듈에 대한 코드베이스 쿼리 |
| `Schema` | 생성된 `TokenStream`의 구조적 유효성 검증 |
| `DepGraph` | 모듈 의존성 그래프, 순환 감지, 위상 정렬 순서 |
| `MetaBench` | 컴파일 타임 실행 시간 측정, 메모리 사용량 및 카운터 |

표준 컨텍스트 그룹(마찬가지로 `core.meta.contexts`에 위치)은 자주 쓰이는 하위 집합을 묶어 제공합니다:
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
그리고 `MetaFull`이 있습니다. 전체 API 세부 정보는 **[stdlib → meta](/ko/docs/stdlib/meta)**에서 확인할 수 있습니다.

## 한 문장으로 보는 위생(Hygiene) {#hygiene-in-one-sentence}

`quote { ... }` 내부에 도입된 식별자는 호출자(caller)의 바인딩을 실수로 캡처할 수 없으며, 인용문 안으로 스플라이스된 식별자는 원래의 스코프 마크(scope mark)를 유지합니다. [인용(Quote)과 위생(Hygiene)](./quote-and-hygiene)를 참고하십시오.

## 한 문단으로 보는 스테이징(Staging) {#staging-in-one-paragraph}

일반 `meta fn`은 스테이지 1에서 실행되며, 그 내부의 `quote { ... }` 또는 `quote(0) { ... }`는 스테이지 0 런타임 코드를 생성합니다. 다른 컴파일 타임 함수를 생성하는 컴파일 타임 함수가 필요할 때는 `meta(2) fn`과 `quote(1) { ... }`를 작성합니다(대상 스테이지는 항상 현재 스테이지보다 엄격히 작아야 합니다). 스테이지 간 값 전달에는 `lift(value)` 또는 `$(stage N){ expr }`를 사용합니다. [스테이징](./staging)을 참고하십시오.

## 한 문단으로 보는 메타 샌드박스 {#the-meta-sandbox-in-one-paragraph}

모든 `meta fn`은 네트워크 I/O, 시계, 난수, 프로세스 생성, `unsafe` 코드, 가변 전역 변수를 금지하는 결정적 샌드박스에서 실행됩니다. 허용되는 유일한 파일 시스템 접근은 `BuildAssets`를 통한 프로젝트 범위의 읽기 전용 로딩뿐입니다. 이를 통해 컴파일을 입력에 대한 순수 함수로 유지하여 재현 가능한 빌드와 증분 캐싱을 가능하게 합니다. [컴파일 모델 → 샌드박스](./compilation-model#the-meta-sandbox)를 참고하십시오.

## 언제 무엇을 선택해야 하는가 {#when-to-reach-for-what}

| 해결하려는 문제 | 도구 |
|-----------------|------|
| `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord` 또는 `Default` 추가 | `@derive(...)` |
| 사용자 정의 파생 핸들러 정의 | `meta fn`에 `@derive_macro("Name")` 사용 |
| 컴파일 타임 평가를 상수로 인라인화 | `@const(expr)` 또는 `meta fn` |
| 도메인 타입 지정 SQL, 정규식, JSON, URI, 셸 리터럴 작성 | 내장 태그드 리터럴(`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| 도메인 특화 태그드 리터럴 추가 | `meta fn`에 `@tagged_literal("tag")` 사용 |
| 보간된 값을 자동으로 이스케이프 | `meta fn`에 `@interpolation_handler("name")` 사용 |
| 구문을 패턴 매칭하여 더 단순한 구문으로 변환 | 선언적 `meta name(params) { pattern => expr }` |
| 프로젝트 스키마 파일로부터 코드 생성 | `using [BuildAssets, Schema, CompileDiag]`를 사용하는 `meta fn` |
| 스테이지 2 생성기에서 스테이지 1 `meta fn` 생성 | `quote(1) { ... }`를 반환하는 `meta(2) fn` |

## 완전한 작은 예제 {#a-complete-small-example}

`TypeInfo`, `Hygiene`, `CompileDiag`를 사용하여 레코드 타입에 대해 `to_url_query()`와 `from_url_query()`를 합성하는 사용자 정의 파생 핸들러입니다:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError`, `UrlErrorKind`(`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`)는 `core.net.url`에 있습니다(`parse_query_map`은 `k=v&...` 쌍을
`Map<Text, Text>`로 분할하는 애플리케이션 내부 헬퍼입니다). `$[for item in list { ... }]`는
(`list.iter()`가 아닌) 순수 리스트 식별자만 받으며 원시 인용 토큰 트리를 확장한다는 점에
유의하십시오 — `quote` 이전에 스테이지 1 식별자(`Token.ident`, `lift`)를 계산하고
결과 토큰 스트림을 반복 구문 안으로 스플라이스하십시오.

:::note{title="사용자 정의 파생(derive)의 현재 확장 상태"}

`@derive_macro("Name")`는 패스 1 동안 컴파일러의 `MetaRegistry`에 핸들러를 등록합니다. 일반 소스 컴파일 경로에서는 내장 파생(`Clone`, `PartialEq`, `Eq`, `Hash` 및 프로젝트 빌드의 `Ord`와 `Default`)이 직접 확장되며, 적용되지 않은 파생 이름은 `W0507`을 발생시킵니다. [파생 프로토콜 구현](./derives)을 참고하십시오.

:::

## 관측 가능성 {#observability}

- `CompileDiag` 진단은 표준 컴파일러 파이프라인(`verum build`, `verum check`, LSP, CI)을 통해 전달됩니다.
- 컴파일 타임 실행 시간 및 메모리 메트릭은 `MetaBench` 컨텍스트를 통해 프로그래밍 방식으로 확인할 수 있습니다.
- 전용 CLI 매크로 확장 덤프 플래그(`expand-macros`, `--show-expansions`)는 현재 `verum build` 또는 `verum check`에 구현되어 있지 않습니다.

## 더 읽을거리 {#further-reading}

메타프로그래밍 가이드의 나머지 문서들입니다:

- **[컴파일 모델](./compilation-model)** — 다중 패스 파이프라인, 샌드박스, 결정성 보장 및 리소스 제한.
- **[매크로 종류](./macro-kinds)** — 파생, 어트리뷰트, 함수형, 선언적 형식.
- **[인용(Quote)과 위생(Hygiene)](./quote-and-hygiene)** — `quote { ... }`, 스플라이스 연산자, `QuoteBuilder`, 스코프 집합 위생.
- **[스테이징](./staging)** — 다단계 `meta(N)` 및 `quote(M)`, `lift`, `$(stage N){ ... }`, `$$` 이스케이프.
- **[토큰 스트림 API](./token-api)** — `TokenStream`, `Token`, `Literal`, `MetaSpan`, `CompileDiag`, `core.meta.reflection`.
- **[파생(Derives)](./derives)** — 기본 제공 파생 및 정확한 생성 코드 시맨틱.
- **[리터럴 핸들러](./literal-handlers)** — 내장 태그드 리터럴, `@tagged_literal`, `@interpolation_handler`.
- **[진단(Diagnostics)](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002` 및 `MetaLinter` 권고 사항.

관련 섹션의 문서들:

- **[어트리뷰트](/ko/docs/language/attributes)** — 선언 어트리뷰트 사용 가이드.
- **[레퍼런스 → 메타 함수](/ko/docs/reference/meta-functions)** — 표현식 위치 `@name(...)` 함수의 전체 레지스트리.
- **[레퍼런스 → 어트리뷰트 레지스트리](/ko/docs/reference/attribute-registry)** — 대상과 시맨틱이 포함된 모든 등록된 선언 어트리뷰트.
- **[stdlib → meta](/ko/docs/stdlib/meta)** — 모든 메타 컨텍스트의 API 표면.
- **[쿡북 → 파생 작성하기](/ko/docs/cookbook/write-a-derive)** — 작업 중심의 단계별 안내서.
- **[증명(Proof) DSL](/ko/docs/language/proof-dsl)** — 전술(tactic) 및 증명 통합.
