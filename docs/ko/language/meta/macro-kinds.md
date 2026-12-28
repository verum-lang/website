---
sidebar_position: 3
title: "네 가지 매크로 종류"
description: "Verum의 파생, 속성, 함수형, 선언적 매크로 — 구문, 입력, 문법 프래그먼트 및 컴파일러 지원을 설명합니다."
locale: "ko"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/ko/docs/language/meta/macro-kinds"
---

# 네 가지 매크로 종류 {#the-four-macro-kinds}

Verum은 네 가지 컴파일 타임 매크로 형식 전반에 걸쳐 통일된 `@`-접두사 표면을 사용합니다. 언어 어디에도 `!` 매크로 접미사는 없으며, 모든 컴파일 타임 핸들러는 `meta`를 사용하여 선언됩니다.

| 종류 | 구문 | 등록 / 선언 | 일반적인 출력 |
|------|------|-------------|---------------|
| **파생(Derive)** | 타입에 `@derive(Protocol)` | 내장 또는 `meta fn`에 `@derive_macro("Name")` | 하나 이상의 `implement` 블록 |
| **속성(Attribute)** | 항목에 `@name(args)` | 선언 속성 또는 `meta fn` 핸들러 | 어노테이션이 달린 / 변환된 항목 |
| **함수형(Function-like)** | `@name(...)`, `@name[...]`, `@name{...}` | 컴파일러 메타 함수 또는 `meta fn` | 표현식, 문장 또는 항목 |
| **선언적(Declarative)** | `@name(...)` | `meta name(params) { pattern => expr }` | 패턴으로 재작성된 표현식 |

## 빠른 시작 {#quick-start}

선언적 `@derive(...)` 속성 매크로와 내장 표현식 메타 함수(`@file()`)를 실행 가능한 모듈에서 함께 사용합니다:

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## 현재 종단 간 지원 vs 진단 항목 {#macro-support-matrix}

| 형식 | 현재 컴파일러 상태 | 비고 |
|---|---|---|
| 내장 `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` | 일반 소스 및 프로젝트 빌드에서 종단 간 지원 | `Ord`와 `Default`는 프로젝트 빌드에서 추가로 확장됩니다 |
| `@derive(...)`를 통해 호출되는 사용자 정의 `@derive_macro("Name")` | `MetaRegistryPhase`에 등록됨; 일반 소스 경로에서는 `W0507` 경고 발생 | 이식 가능한 소스 컴파일이 필요한 경우 명시적 `implement` 블록을 사용하십시오 |
| 내장 선언 속성 (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | 파서, 검증, 타입 검사 및 코드 생성 전반에서 종단 간 지원 | 컴파일러의 속성 레지스트리를 기준으로 검사됩니다 |
| 내장 표현식 메타 함수 (`@cfg(...)`, `@file()`, `@line()`, …) | 구현된 목록 항목에 대해 종단 간 지원 | 메타 함수 레지스트리의 미구현 항목은 호출 지점에서 깔끔하게 거부됩니다 |
| 사용자 정의 속성 / 함수형 / 선언적 `meta` 매크로 | 메타 평가기에서 파싱 및 스테이징됨 | 현재 컴파일 타임 컨텍스트 매트릭스는 [메타프로그래밍 개요](./overview)를 확인하십시오 |

## 파생 매크로 {#derive-macros}

내장 파생은 타입 선언을 검사하고 타입 검사를 거친 일반 `implement` 블록을 방출합니다:

- **일반 소스 경로:** `Clone`(`Copy` 필드의 `@clone(copy)` 포함), `PartialEq`, `Eq`, `Hash`, `TypedRow` 및 `MysqlTypedRow`.
- **프로젝트 빌드:** 추가로 비어 있지 않은 레코드에 대한 `Ord`(표준 라이브러리 포괄 구현으로 제공되는 `PartialOrd` 포함) 및 `Default`.

전체 규칙은 [파생 프로토콜 구현](./derives)을 참조하십시오.

패스 1(`MetaRegistryPhase`)에서는 `meta fn`에 `@derive_macro("Name")`을 붙여 사용자 정의 파생 핸들러를 등록합니다:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

일반 소스 컴파일 경로에서 `@derive(...)`로 지원되지 않거나 사용자 정의인 파생을 요청하면 `W0507` 경고가 발생합니다.

## 속성 매크로 {#attribute-macros}

속성은 선언(`type`, `fn`, `implement`, `module`, `field`, `variant`)에 부착되며 위에서 아래로 쌓입니다. 내장 속성(`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@extract` 등)은 `attr_validation.rs`에서 검증되고 컴파일러 패스에 의해 디스패치됩니다.

항목의 토큰 스트림에서 동작하는 `meta fn`은 `AstAccess`를 통해 토큰을 수신하고 `quote { ... }`를 통해 변환된 구문을 방출합니다:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### 중첩 및 조합 {#stacking-and-composition}

여러 선언 속성은 선언된 순서대로 쌓입니다:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

대상 호환성(`W0401`, 함수에 붙은 `@repr`는 하드 오류), 충돌하는 쌍(`W0402`), 반복 불가능한 중복(`W0403`)은 전체 속성 스택에 걸쳐 검사됩니다.

## 함수형 매크로 {#function-like-macros}

함수형 호출은 괄호, 대괄호 또는 중괄호와 함께 `@` 접두사를 사용합니다(`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

표현식 위치에서 컴파일러는 모든 `@name(...)` 호출을 `verum_ast::meta_fn::REGISTRY`를 기준으로 검증합니다:

- 내장 표현식 위치 메타 함수(`@const`, `@cfg`, `@stringify`, `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc` 등)는 [레퍼런스 → 메타 함수](/ko/docs/reference/meta-functions)에 나열되어 있습니다.
- 알 수 없는 `@name(...)`은 **`E0410`** 오류로 컴파일에 실패합니다(하드 오류이며, 결코 조용히 `Unit`으로 타입 지정되지 않음).
- 표현식 위치에서 사용자가 선언한 `meta` 매크로를 호출하면 **`E0441`**(매크로 이름 명시)로 실패합니다. 표현식 수준 매크로 확장은 구현되어 있지 않습니다.

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// 호출 구문 (항상 @ 접두사 사용, !는 절대 사용하지 않음):
let rows = @sql_query("SELECT id, name FROM users");
```

구분 기호에 대한 참고 사항: 파서에서 표현식 위치의 중괄호로 구분된 `@name{ ... }`는(균형 잡힌 토큰 트리를 허용하는 `quote { ... }`와 달리) 내부를 임의의 외부 구문이 아니라 Verum 표현식으로 파싱합니다. SQL, JSON 또는 셸 명령과 같은 내장 도메인 언어에는 [태그 리터럴](./literal-handlers)(`sql#"..."`, `json#"..."`, `sh#"..."`)을 사용하는 것이 좋습니다.

## 선언적 매크로 (`meta` 규칙) {#declarative-macros-meta-rules}

Verum의 선언적 매크로 형식은 `meta` 키워드를 사용합니다(별도의 `macro` 키워드는 없음). 권위 있는 문법(`grammar/verum.ebnf` `meta_def`, `crates/verum_fast_parser/src/decl.rs::parse_meta`에 구현됨)은 다음과 같습니다:

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### 형태 및 사용법 {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// @ 접두사로 호출:
let origin = @vec3(0.0, 0.0, 0.0);
```

그리고 Verum의 내장 `print(...)`를 사용하는 로깅 규칙은 다음과 같습니다:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// 다음과 같이 호출:
@log_value("count", count);
```

:::note{title="meta 규칙의 확장 상태"}

파서는 `meta name(params) { pattern => expr }` 선언을 수락하며, 같은 모듈의 `meta` 선언과 일치하는 호출에 대해서는 알 수 없는 이름 경고(`E0410`)를 억제합니다. 타입 검사 시점에 사용자가 선언한 `meta` 매크로를 호출하면 **`E0441`**(표현식 수준 매크로 확장이 구현되지 않음)이 보고되므로, 평가가 필요한 경우 일반 `fn`을 사용하십시오.

:::

### 지원되는 `meta_fragment` 지정자 {#supported-metafragment-specifiers}

`grammar/verum.ebnf`는 `meta` 매개변수에 대해 아홉 개의 프래그먼트 지정자를 정의합니다(참고: `parse_meta_fragment`는 현재 `TokenKind::Ident`만 매칭하므로, 렉서가 키워드 토큰으로 방출하는 `type`과 `pattern`은 현재 파서에서 거부되고 나머지 일곱 개는 정상적으로 파싱됩니다):

| 지정자 | 일치 대상 | 파서 상태 |
|--------|-----------|-----------|
| `expr` | 표현식 | 허용됨 |
| `stmt` | 문장 | 허용됨 |
| `type` | 타입 표현식 | 문법 전용 (키워드로 렉싱됨) |
| `pattern` | 매치 또는 바인딩 패턴 | 문법 전용 (키워드로 렉싱됨) |
| `ident` | 식별자 | 허용됨 |
| `path` | 점으로 구분된 모듈 또는 타입 경로 (예: `core.io.print`) | 허용됨 |
| `tt` | 균형 잡힌 임의의 토큰 트리 | 허용됨 |
| `item` | 최상위 항목 선언 | 허용됨 |
| `block` | `{ ... }` 블록 | 허용됨 |

Rust 프래그먼트 이름(`ty`, `pat`, `literal`, `meta`)은 유효한 Verum 프래그먼트 지정자가 **아닙니다**.

## 올바른 형식 선택하기 {#choosing-the-right-form}

상황에 맞는 가장 좁은 범위의 메커니즘을 선택하십시오:

1. **일반 `fn` 또는 제네릭 함수** — 런타임 추상화나 인라이닝만으로 충분한 경우(컴파일 타임 복잡도 0).
2. **`@derive(...)`** — 프로토콜 구현이 타입의 필드로부터 기계적으로 도출되는 경우(`Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`, `Default`).
3. **태그 리터럴 (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** — 내장된 도메인 구문의 컴파일 타임 검증이 필요한 경우.
4. **선언적 `meta` 규칙** — 아홉 가지 `meta_fragment` 범주에 대한 순수 구문 재작성.
5. **`quote { ... }`를 사용하는 `meta fn`** — 리플렉션(`TypeInfo`), 진단(`CompileDiag`) 및 프로젝트 자산(`BuildAssets`)을 결합한 범용 컴파일 타임 코드 생성.

## 메타 함수 내부의 오류 처리 {#error-handling-inside-meta-functions}

`Hygiene.call_site()`, `Hygiene.def_site()` 또는 `MetaSpan.call_site()`에서 얻은 `MetaSpan` 스팬을 사용하여 `CompileDiag`를 통해 진단을 방출합니다:

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag`에는 `abort`가 없으므로, 컴파일러가 한 번의 빌드에서 여러 진단을 보고할 수 있도록 오류를 방출하고 `TokenStream.empty()`를 반환하십시오.

## 메타 컨텍스트 시스템과의 통합 {#integration-with-the-meta-context-system}

모든 `meta fn`은 `core.meta.contexts`에 있는 14개의 컨텍스트 중에서 필요한 컴파일 타임 기능을 `using [...]`으로 선언합니다:

| 작업 | 권장 컨텍스트 |
|------|---------------|
| 단순 파생 | `[TypeInfo, AstAccess]` 또는 `MetaCore` |
| 진단 및 새 이름을 포함한 파생 | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| 프로젝트 인식 생성 | `[AstAccess, ProjectInfo, CompileDiag]` |
| 리터럴 핸들러 | `[AstAccess, CompileDiag]` |
| 스키마 기반 코드 생성 | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| 다중 스테이지 생성기 | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

필요한 컨텍스트를 선언하지 않고 메타 내장 함수를 사용하면 **`M201`**(`MissingContext`)이 발생합니다. 전체 컨텍스트 API는 **[stdlib → meta](/ko/docs/stdlib/meta)**를 참조하십시오.

## 참고 항목 {#see-also}

- **[컴파일 모델](./compilation-model)** — 다중 패스 등록 및 샌드박스 규칙.
- **[인용과 위생](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder` 및 위생.
- **[토큰 스트림 API](./token-api)** — `TokenStream`, `Token`, `MetaSpan` 및 `core.meta.reflection`.
- **[파생](./derives)** — 기본 제공 파생 카탈로그.
- **[진단](./error-codes)** — `M0xx`–`M6xx` 및 `E0410`/`E0441`–`E0446`.
