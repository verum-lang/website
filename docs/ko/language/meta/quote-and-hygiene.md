---
sidebar_position: 4
title: "인용(Quote), 스플라이스 및 위생(Hygiene)"
description: "quote { ... } 템플릿 언어, 스플라이스 형식, QuoteBuilder, 그리고 스코프 집합(sets-of-scopes) 위생 모델."
locale: "ko"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/ko/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, 스플라이싱 및 위생(Hygiene) {#quote-splicing-and-hygiene}

Verum은 컴파일 타임에 코드를 생성하는 두 가지 방법을 제공합니다. 선언적인 `quote { ... }` 템플릿(`meta fn` 본문 내의 기본 형식)과 명령형 `QuoteBuilder` / `TokenStream` API([토큰 스트림 생성하기](#building-token-streams) 및 [토큰 스트림 API](./token-api)에서 다룸)입니다.

이 페이지에서는 인용(quoting), `grammar/verum.ebnf`의 모든 스플라이스 연산자, 그리고 의도치 않은 이름 캡처를 방지하는 **스코프 집합 위생 모델(sets-of-scopes hygiene model)**을 설명합니다.

## 빠른 시작 {#quick-start}

컴파일 타임 `@const` 계산과 함께 `@stringify(...)`로 컴파일 타임에 식별자의 토큰 철자를 캡처합니다:

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` — 토큰 스트림 표현식 {#quote-a-token-stream-expression}

`quote { tokens }`는 중괄호 안의 균형 잡힌 토큰 트리(balanced token tree)를 포함하는 `TokenStream`으로 평가됩니다. 인용된 토큰은 인용 시점에 균형 잡힌 토큰 트리로 문법 검사를 거치며, 확장된 후 스플라이스 지점에서 타입 검사를 받습니다:

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### 다중 토큰 인용 {#multi-token-quotes}

인용문은 대상 스플라이스 지점에서 유효한 모든 문법 단위를 생성할 수 있습니다:

- **표현식 인용**: `quote { x + 1 }`
- **문장 인용**: `quote { let y = f(); }`
- **항목 인용**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **블록 인용**: `quote { { let a = 1; a + 1 } }`

잘못된 인용 문법이나 일치하지 않는 스플라이스 형식은 `M400`(`InvalidQuoteSyntax`), `M401`(`UnquoteOutsideQuote`), `M407`(`InvalidTokenTree`), 또는 `M409`(`RepetitionMismatch`)를 발생시킵니다.

## 스플라이스 형식 {#splice-forms}

문법(`grammar/verum.ebnf`의 `quote_expr`)은 `quote { ... }` 내부에서 다섯 가지 스플라이스 구문을 정의합니다:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — 표현식 스플라이스 {#expr-expression-splice}

컴파일 타임에 `expr`을 평가하고 결과 토큰을 둘러싼 인용문 안으로 스플라이스합니다. `TokenStream`, `Token`, 리터럴, 또는 `ToTokens`를 구현한 값을 받습니다:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // 리터럴 42를 스플라이스합니다
}
```

컴파일러가 제공하는 네 가지 AST 핸들(`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`과 함께 `TokenStream`)이 `ToTokens`를 구현합니다(`Statement`와 `MetaBlock`은 `ToTokens`를 구현하지 않습니다). `to_tokens()`를 호출하면 토큰 순서와 소스 스팬이 보존됩니다(참고: 단독 `Type`은 유니버스를 가리키므로 타입 구문 핸들은 `core.meta.contexts.Type`으로 표기하십시오):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — 식별자 축약형 {#var-identifier-shorthand}

단일 변수 바인딩을 스플라이스할 때 사용하는 `${var}`의 축약형입니다:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

복합 표현식, 필드 접근, 메서드 호출을 스플라이스할 때는 항상 `${expr}`을 사용하십시오.

### `$[for pattern in iter { ... }]` — 반복 {#for-pattern-in-iter-repetition}

단독 식별자에 바인딩된 컴파일 타임 리스트에 대해 인용된 템플릿을 반복합니다(`iter`는 `fields.iter()` 같은 메서드 호출이 아니라 식별자여야 하며, `{ ... }` 본문은 스테이지 1 문장이 아니라 원시 인용 토큰 트리로 확장됩니다):

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

반복되는 스트림 사이에 명시적인 구분자(예: 인자 목록의 쉼표)가 필요할 때는 `List<TokenStream>`을 구성한 뒤 `core.meta.quote.join_with(streams, sep)`로 결합하십시오.

### 조건부 방출 {#conditional-emission}

`quote`는 별도의 `$[if ...]` 문법을 도입하지 않습니다. 일반 Verum `if` 표현식으로 조건부 조각을 계산하고 결과 `TokenStream`을 스플라이스하십시오:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`, `$(stage N){ expr }`, 및 `lift(expr)` — 다단계 스플라이스 {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }`는 명시적으로 더 낮은 스테이지 `M`(항상 둘러싼 스테이지보다 엄격히 작음 — 예: `meta(2) fn` 내부의 `quote(1) { ... }`, `meta(3) fn` 내부의 `quote(2) { ... }`)을 대상으로 합니다. 중첩된 인용 내부에서는 다음과 같이 동작합니다:

- `$var`는 바로 바깥쪽의 인용(스테이지 `N - 1`) 안으로 스플라이스합니다.
- `$$var`는 바깥쪽 인용 경계를 하나 넘어가며(스테이지 `N - 2`), `$$$var`는 두 개를 넘어가는 식으로 동작합니다.
- `$(stage N){ expr }`은 스테이지 `N`에서 명시적으로 `expr`을 평가합니다.
- `lift(expr)`은 현재 스테이지의 컴파일 타임 값을 토큰으로 리프팅합니다.

전체 예제와 스테이지 산술은 [다단계 인용](./staging)을 참고하십시오.

## 토큰 스트림 생성하기 {#building-token-streams}

`core.meta.quote.QuoteBuilder`는 프로그래밍 방식으로 토큰 스트림을 생성합니다. 이름에는 `ident`를 사용하고, `core.meta.token.Keyword`로 표현되는 소스 표기에는 `keyword`를 사용하십시오. 표기는 대소문자를 구분합니다: `"fn"`, `"Some"`, `"mount"`는 서로 다른 키워드 토큰을 생성합니다. 인식되지 않는 표기에 대해 `Keyword.from_name(&name)`은 `Maybe.None`을 반환하며, 인식되지 않는 표기를 `QuoteBuilder.keyword`에 직접 전달하면 패닉이 발생합니다.

`new_spanned(span)`과 `with_span(span)`은 새로 방출되는 리프(leaf)와 그룹 구분 기호(delimiter)에 `MetaSpan`을 설정합니다. `splice(stream)`은 전달된 트리와 원래 스팬을 보존합니다. `operator("->")`는 첫 번째 토큰에 `Spacing.Joint`, 두 번째 토큰에 `Spacing.Alone`이 지정된 두 개의 문장 부호 토큰을 방출합니다.

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)`는 그룹 경계를 보존하면서 인접한 스트림 사이에 구분자의 복사본을 삽입합니다. 빈 리스트에서는 `TokenStream.empty()`를 반환하고, 원소가 하나뿐인 리스트에서는 원래 토큰을 유지합니다.

컴파일 타임에 `QuoteBuilder.interpolate`는 `T: ToTokens`를 `to_tokens()`를 통해 변환하고 결과 스트림을 스플라이스합니다. `QuoteBuilder.join`은 동일한 바운드를 가진 `List<T>`를 받아 항목 사이에 구분자 문장 부호를 방출합니다. 두 메서드 모두 `AstAccess` 컨텍스트를 필요로 합니다.

## 위생(Hygiene) 모델 {#the-hygiene-model}

Verum은 **스코프 집합 위생(sets-of-scopes hygiene)**(`crates/verum_compiler/src/hygiene/`)을 구현합니다. 모든 식별자는 불투명한 스코프 마크 집합(`ScopeSet` / `SyntaxContext`)을 가집니다. 이름 해석(resolution)은 참조의 스코프 집합의 부분 집합인 스코프 집합을 가진 바인딩을 선택하며, 가장 구체적인 일치를 우선합니다.

### 마크를 통한 의도치 않은 캡처 방지 {#marks-prevent-accidental-capture}

각 인용 확장은 새로운 마크를 발급합니다. 인용문 내부에 도입된 바인딩은 해당 마크를 가지므로 호출자 코드의 바인딩과 충돌할 수 없습니다:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // 매크로의 `y`와 호출자의 `y`는 서로 다른 스코프 집합을 가집니다;
    // 호출자의 `y`는 그대로 100으로 유지됩니다.
}
```

### 스플라이스된 식별자의 호출자 마크 유지 {#spliced-identifiers-keep-caller-marks}

호출자가 식별자를 매크로에 전달하고 매크로가 `$name` 또는 `${name}`을 통해 스플라이스할 때, 해당 식별자는 원래 출처의 스코프 집합을 유지하므로 계속해서 호출자의 바인딩으로 해석됩니다:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### 위생 위반 {#hygiene-violations}

스플라이스 치환 후 컴파일러는 확장된 토큰의 위생 위반 여부(`M402` `HygieneViolation`, `M404` `ScopeResolutionFailed`, `M408` `CaptureNotDeclared`)를 다시 검사합니다. 매크로가 호출자의 바인딩을 참조해야 하는 경우 `quote` 내부에서 암묵적으로 이름을 적지 말고 매개변수로 명시적으로 받아 스플라이스해야 합니다.

### `Hygiene.gensym` {#hygiene-gensym}

인용문이 호출 간에 서로 구분되어야 하는 임시 변수나 레이블을 도입할 때는 `Hygiene` 컨텍스트에 새 이름을 요청하십시오:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)`는 사용자 코드나 다른 확장과 충돌하지 않음이 보장되는 고유한 `Text` 이름을 반환합니다. 다단계 코드의 경우 `Hygiene.stage_unique_ident(base)`가 스테이지 정보를 통합하여 스테이지 경계 전반에서 이름이 구분되도록 합니다.

### `Hygiene.call_site()`, `def_site()`, 및 `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

세 메서드 모두 `MetaSpan`을 반환합니다:

- **`Hygiene.call_site()`** — 매크로가 호출된 소스 위치 및 위생 컨텍스트입니다. 호출자 측 진단에 사용합니다.
- **`Hygiene.def_site()`** — 매크로가 정의된 위치 및 위생 컨텍스트입니다. 매크로 내부 도우미 및 내부 오류에 사용합니다.
- **`Hygiene.mixed_site()`** — 정의 지점(definition-site) 해석 시맨틱을 갖는 호출 지점(call-site) 위치입니다.

## 인용 디버깅 및 확장 추적 {#quote-debugging-and-expansion-traces}

`meta fn` 내부에서 컴파일 도중 생성된 토큰과 스팬을 검사하려면 `CompileDiag.emit_note(...)`로 진단 브레드크럼(breadcrumb)을 방출하십시오. (CLI `--show-expansions` 플래그는 현재 `verum build` 또는 `verum check`에 구현되어 있지 않습니다.)

### 프로그래밍 방식의 확장 추적 {#programmatic-expansion-trace}

`QuoteExpander`를 직접 구동하는 컴파일러 도구 및 테스트에서는 `ExpansionConfig.debug_bindings = true`(기본값 `false`, 비활성화 시 할당 없음)를 활성화하여 여섯 가지 위생 체크포인트의 순서대로 된 추적을 기록할 수 있습니다:

| 이벤트 종류 | 기록 시점 |
|-------------|-----------|
| `EnterQuote` | `enter_quote`가 인용 중첩 깊이를 증가시킬 때 |
| `ExitQuote` | `exit_quote`가 인용 중첩 깊이를 감소시킬 때 |
| `Binding(BindingKind)` | `process_binding`이 `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern`, 또는 `Label`을 등록할 때 |
| `Reference` | `process_reference`가 식별자 사용을 처리할 때 |
| `Splice` | `$name` 스플라이스가 바인딩 조회로 해석될 때 |
| `Lift` | `lift(expr)` 표현식이 처리될 때 |

각 `DebugBindingEvent`는 `kind`, `name`, `span`, `depth`를 담고 있으며 `debug_bindings_log()`(대여) 및 `take_debug_bindings_log()`(추출)를 통해 노출됩니다.

## 실습 예제 — 위생적인 getter/setter 생성기 {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## 참고 항목 {#see-also}

- **[컴파일 모델](./compilation-model)** — 인용 확장이 실행되는 시점.
- **[매크로 종류](./macro-kinds)** — 각 매크로 종류에 인용이 결합되는 방식.
- **[스테이징](./staging)** — 다단계 인용, `lift`, `$$` 이스케이프.
- **[토큰 스트림 API](./token-api)** — `TokenStream`, `Token`, `MetaSpan`, `CompileDiag`.
- **[진단(Diagnostics)](./error-codes)** — `M400`–`M409` 인용 및 위생 코드.
