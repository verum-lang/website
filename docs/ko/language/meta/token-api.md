---
sidebar_position: 6
title: "토큰 스트림 API"
description: "Verum 표준 라이브러리에 포함된 TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag, 그리고 core.meta.reflection 타입."
locale: "ko"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/ko/docs/language/meta/token-api"
---

# 토큰 스트림 API {#the-token-stream-api}

`quote { ... }`는 구문을 구성하는 선언적인 방법입니다. 메타 함수가 전달된 토큰을 검사하거나, 스팬을 조작하거나, 타입 메타데이터를 조회하거나, 구조화된 진단을 방출해야 할 때는 `core.meta` 아래의 표준 라이브러리 모듈을 사용합니다:

| 모듈 | 주요 선언 |
|------|-----------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | 14개의 메타 컨텍스트(`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), 불투명 AST 핸들(`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), 그리고 `ToTokens` |

## 빠른 시작 {#quick-start}

```verum
mount core.meta.token.{TokenStream, Delimiter};

fn build_and_inspect_tokens() {
    let head = TokenStream.ident("point");
    let parsed = TokenStream.from_str("x + y").unwrap();
    let grouped = parsed.wrap(Delimiter.Parenthesis);
    let combined = head + grouped;
    assert(!combined.is_empty());
    assert_eq(combined.len(), 2);
    assert(combined.flatten().len() >= 4);
}
```

## 데이터 모델 {#the-data-model}

메타프로그래밍은 두 수준에서 구문을 검사합니다:

1. **토큰 트리 (`core.meta.token`)** — `TokenTree` 항목(`Leaf(Token)` 또는 `Grouped(TokenGroup)`)의 균형 잡힌 시퀀스입니다. `quote { ... }`, `QuoteBuilder`, `TokenStream.from_str(...)`에 의해 생성됩니다.
2. **리플렉션과 불투명 AST 핸들 (`core.meta.reflection` 및 `AstAccess`)** — `TypeInfo`가 반환하는 구조화된 리플렉션 레코드(`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`)와, `AstAccess`를 통해 파싱되고 순회되는 불투명 컴파일러 AST 핸들(`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`)입니다.

:::info{title="별도의 Ident, Punct, *Ast 구조체 계열 없음"}

식별자와 문장 부호는 독립된 구조체 타입이 아니라 `Token`의 `TokenKind` 배리언트(`TokenKind.Ident(Text)` 및 `TokenKind.Punct(Char, Spacing)`)입니다. 마찬가지로 `core.meta`에는 공개된 `FnAst`, `TypeAst`, `BlockAst`, `Quotable` 구조체가 없습니다. 토큰에는 `Token` / `TokenStream`을, 토큰 변환에는 `ToTokens`를, 파싱된 AST 노드에는 `AstAccess` 핸들(`MetaExpr`, `Item`, `MetaBlock`, …)을, 구조화된 메타데이터에는 `core.meta.reflection`(`FunctionInfo`, `FieldInfo`, `VariantInfo`)을 사용하십시오.

:::

## `TokenStream` {#tokenstream}

`TokenStream`은 전체를 포괄하는 `MetaSpan`을 갖는 `TokenTree` 값들의 순서 있는 시퀀스입니다(`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### 핵심 연산 {#core-operations}

| 메서드 | 반환 타입 | 용도 |
|--------|-----------|------|
| `TokenStream.empty()` | `TokenStream` | 빈 스트림 생성 |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | 단일 리프 또는 토큰 트리 |
| `TokenStream.from_trees(trees)` | `TokenStream` | 순서 있는 `List<TokenTree>`의 소유권 인수 |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | 편의용 단일 토큰 스트림 생성자 |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | `Text` 소스 문자열을 토큰으로 렉싱 |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | 스트림 크기 및 포괄 스팬 |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | 스트림을 소비하고 결합(`Add`를 통해 `+`도 지원) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | 첫 번째 또는 마지막 최상위 트리 대여 |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | 최상위 트리를 소스 순서대로 대여 |
| `stream.into_trees()` | `List<TokenTree>` | 스트림을 최상위 트리 리스트로 소비 |
| `stream.clone()` | `TokenStream` | 스팬을 포함하여 스트림과 중첩 그룹을 깊은 복사 |
| `stream.to_trees()` | `List<TokenTree>` | 모든 트리, 구분 기호, 리프, 스팬 복사 |
| `stream.flatten()` | `List<Token>` | 중첩 그룹 전반의 모든 리프 토큰을 소스 순서대로 복사 |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | 최상위 트리 경계에서 슬라이스 또는 분할 |
| `stream.wrap(delimiter)` | `TokenStream` | 스트림을 `TokenGroup`으로 감싸기 |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | 최상위 트리를 소스 순서대로 변환 |
| `stream.with_span(span)` | `TokenStream` | 스트림과 그 트리에 `span` 적용 |

### 토큰 스트림 결합하기 {#combining-token-streams}

`TokenStream`은 `Add`(`a + b`)를 구현하며 `quote { ... }` 안으로 직접 스플라이스할 수 있습니다:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### 텍스트를 토큰으로 렉싱하기 {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>`는 렉서만 실행합니다. 상위 수준 문법을 검사하지 않고 첫 번째 잘못된 어휘 시퀀스에서 중단하므로, 문법 유효성을 검증하려면 결과 스트림을 `AstAccess.parse_expr` 또는 `AstAccess.parse_item`에 전달하십시오:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.BuildAssets;

meta fn load_tokens() -> TokenStream using [BuildAssets] {
    match BuildAssets.load_text("codegen/fragment.vr") {
        Result.Ok(raw) => match TokenStream.from_str(raw) {
            Result.Ok(ts) => ts,
            Result.Err(_) => TokenStream.empty(),
        },
        Result.Err(_) => TokenStream.empty(),
    }
}
```

## `Token`, `TokenKind`, 및 `Spacing` {#token-tokenkind-and-spacing}

`TokenTree`의 리프는 `Token { kind: TokenKind, span: MetaSpan }`입니다:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // 다른 문장 부호가 바로 뒤따름 (예: `->`의 `-`)
    | Alone;  // 뒤따르는 토큰과 분리됨
```

### `Token`의 생성자와 접근자 {#constructors-and-accessors-on-token}

| 메서드 | 반환 타입 | 용도 |
|--------|-----------|------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | 식별자 토큰 생성 |
| `Token.keyword(kw)` | `Token` | 키워드 토큰 생성 |
| `Token.literal(lit)` | `Token` | 리터럴 토큰 생성 |
| `Token.punct(ch, spacing)` | `Token` | 문장 부호 토큰 생성 |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | 식별자 이름 여부 확인 및 추출 |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | 키워드 여부 확인 및 추출 |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | 리터럴 여부 확인 및 페이로드 대여 |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | 문장 부호 여부 확인 및 추출 |
| `token.with_span(span)` | `Token` | 토큰의 `MetaSpan` 교체 |

새로운 위생적 식별자 이름을 생성하려면 `Hygiene.gensym("prefix")` 또는 `Hygiene.stage_unique_ident("prefix")`(둘 다 `Text` 반환)를 호출한 뒤 `Token.ident(...)` 또는 `TokenStream.ident(...)`로 감싸십시오.

## `Literal` {#literal}

`token.as_literal()`로 토큰의 리터럴 페이로드를 대여합니다. `Literal.int`, `Literal.float`, `Literal.string`, `Literal.char`, `Literal.bool` 생성자는 표준 리터럴을 생성하며, `Literal.raw_string`과 `Literal.format_string`은 문자열 종류 메타데이터를 보존합니다.

| 접근자 | 결과 |
|--------|------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (리터럴로부터 대여) |

각 접근자는 다른 리터럴 종류에 대해서는 `Maybe.None`을 반환합니다. 문자 및 불리언 리터럴은 `Literal.Char(c)`와 `Literal.Bool(b)`에 대해 직접 패턴 매칭하십시오. 둘러싼 `Token`이 소스 `MetaSpan`을 보유합니다.

## `TokenGroup`과 `Delimiter` {#tokengroup-and-delimiter}

`TokenGroup`은 구분 기호로 둘러싸인 균형 잡힌 하위 스트림을 나타냅니다:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // 눈에 보이는 구분 기호 없는 그룹화

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible`은 진단이나 포맷된 출력에 눈에 보이는 괄호를 도입하지 않으면서 확장 중 연산자 우선순위를 보존합니다. 그룹을 검사하거나 언래핑(unwrap)하려면 `group.delimiter()`, `group.tokens()`, `group.tokens_mut()`, `group.into_tokens()`를 사용하십시오.

## `AstAccess`와 불투명 AST 핸들 {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess`는 `TokenStream` 값을 불투명 컴파일러 핸들(`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`)로 파싱하고, 오류 복구 파싱(`parse_*_recovery`), AST 순회(`visit_expr`, `visit_type`, `visit_item`, `visit_all_exprs`), 그리고 예쁜 출력(`pretty_print`, `pretty_print_expr`, `pretty_print_type`)을 지원합니다.

이 핸들 타입 중 네 가지(`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`과 함께 `TokenStream`)가 `ToTokens`(`meta fn to_tokens(&self) -> TokenStream using AstAccess`)를 구현하며, 원래의 토큰 순서와 스팬을 보존합니다(`Statement`와 `MetaBlock`은 `ToTokens`를 구현하지 않습니다).

## 리플렉션 — `TypeInfo`와 `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

컴파일 타임에 제네릭 타입 매개변수 `T`를 검사할 때는 `TypeInfo`를 사용하십시오:

| 메서드 | 반환 타입 |
|--------|-----------|
| `TypeInfo.name_of<T>()` | 정규 점 표기 타입 이름 (`Text`) |
| `TypeInfo.simple_name_of<T>()` | 수식되지 않은 타입 이름 (`Text`) |
| `TypeInfo.module_of<T>()` | 정의 모듈 경로 (`Text`) |
| `TypeInfo.kind_of<T>()` | `TypeKind` (`Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`, `Tuple`, `Array`, …) |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` |
| `TypeInfo.generics_of<T>()` | `List<GenericParam>` |
| `TypeInfo.protocols_of<T>()` | `List<ProtocolInfo>` |
| `TypeInfo.implements<T, P>()` | `Bool` |
| `TypeInfo.attributes_of<T>()` | `List<Attribute>` |
| `TypeInfo.functions_of<T>()` | `List<FunctionInfo>` |
| `TypeInfo.is_copy<T>()` / `.is_send<T>()` / `.is_sync<T>()` / `.is_sized<T>()` | `Bool` |
| `TypeInfo.memory_layout_of<T>()` / `.field_offset<T>(name)` | `List<FieldOffset>` / `Maybe<FieldOffset>` |
| `T.size` / `T.alignment` / `T.stride` | `Int` (타입 속성) |

`FieldInfo`와 `VariantInfo`는 `name`, `index`, `attributes`, `doc`, `span`을 가지며, 추가로 `has_attribute(name)` 및 `get_attribute(name) -> Maybe<&Attribute>`(소스 순서대로 첫 번째 일치 어트리뷰트 반환)를 제공합니다. 빈 필드 이름이나 ASCII 10진수 이름은 튜플 필드를 식별합니다.

`ProtocolInfo.all_methods()`는 필수(required) 메서드에 이어 제공된(provided) 메서드를 순서대로 대여합니다. `FunctionInfo.self_param()`은 수신자(receiver)가 있을 때 이를 대여하고 `non_self_params()`는 나머지 매개변수를 대여합니다. `VariantInfo.pattern()`, `FunctionInfo.signature()`, `LifetimeParam.declaration()`은 소유된 `Text`를 반환합니다.

### 방출 전에 제약 조건 검사하기 {#checking-constraints-before-emitting}

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()}: not Copy",
        Hygiene.call_site(),
    );
    return TokenStream.empty();
}
```

## `MetaSpan` {#metaspan}

토큰, 어트리뷰트, 리플렉션 레코드는 `core.meta.span`의 `MetaSpan`(`core.tracing.data.Span`과는 별개)을 가집니다. 소스 정보를 사용할 수 있을 때 `MetaSpan`을 `SourceLocation`(파일, 줄, 열, 오프셋)으로 해석하려면 `location()`을 호출하십시오.

| 메서드 | 반환 타입 | 용도 |
|--------|-----------|------|
| `MetaSpan.call_site()` | `MetaSpan` | 매크로 호출 지점 |
| `MetaSpan.def_site()` | `MetaSpan` | 매크로 정의 지점 |
| `MetaSpan.mixed_site()` | `MetaSpan` | 정의 지점 위생을 갖는 호출 지점 위치 |
| `MetaSpan.synthetic()` | `MetaSpan` | 소스 위치가 없는 합성 스팬 |
| `span.location()` | `Maybe<SourceLocation>` | 파일, 줄, 열, 오프셋 (합성 스팬이 아닌 경우) |
| `span.start()` / `span.end()` | `Int` | 바이트 오프셋 |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | 바이트 너비 |
| `span.join(other)` | `MetaSpan` | 가장 작은 포괄 스팬 |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | 더 좁은 반열린(half-open) 하위 스팬 |
| `span.source_text()` | `Maybe<Text>` | 스팬이 포괄하는 소스 텍스트 |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | 범위 서술어(predicate) |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | 출처 플래그 |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | 스팬 위생 재태그 지정 |

일반 런타임 코드에서 호출될 때 네 가지 지점 생성자는 서로 다른 위생 정체성을 가진 합성 스팬을 반환합니다(`call_site()`, `def_site()`, `mixed_site()`는 서로 구별되며, `synthetic()`은 호출 지점 위생 정체성을 공유합니다). 위치가 없는 런타임 스팬의 경우 `a.join(b)`는 `a`의 위생을 가진 스팬을 반환하고, `a.subspan(0, 0)`은 `Maybe.Some(...)`을 반환하는 반면 다른 모든 구간은 `Maybe.None`을 반환합니다.

합성 스팬에는 파일이나 소스 바이트가 없으므로 항상 `location()`과 `source_text()`에 대해 패턴 매칭하십시오:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### 진단 스팬 순회하기 (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()`는 레이블이 `Maybe.None`인 기본 스팬을 먼저 생성하고, 이어서 삽입 순서대로 레이블이 지정된 스팬을 생성하는 소유된 스냅샷을 반환합니다. 원본 `MultiSpan`을 변경해도 기존 이터레이터에는 영향을 미치지 않으며, 소유권을 이전할 때는 `into_iter()`를 사용하십시오.

## 진단 — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag`는 메타 함수를 위한 진단 인터페이스입니다:

```verum
CompileDiag.emit_error(message: Text, span: MetaSpan);
CompileDiag.emit_warning(message: Text, span: MetaSpan);
CompileDiag.emit_note(message: Text, span: MetaSpan);
CompileDiag.emit_help(message: Text, span: MetaSpan);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

`abort`는 제공되지 않습니다. 단일 컴파일 패스에서 여러 진단이 누적될 수 있도록 오류를 방출한 뒤 `TokenStream.empty()`를 반환하십시오.

### 구조화된 진단 (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

치명적이지 않은 진단에는 `.warning(...)`을 사용하고, 기계적으로 적용 가능한 코드 액션에는 `.suggest(message, span, replacement)`를 사용하십시오.

## 실습 예제 — 토큰 스트림 리터럴 추출 및 검증 {#worked-example-extracting-and-validating-a-token-stream-literal}

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}

type ParsedSql is { canonical: Text, bind_params: List<BindParam> };

implement ParsedSql {
    fn to_canonical_sql(&self) -> Text { self.canonical.clone() }
}

public meta fn check_sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "expected a single string literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };

    let parsed = match SqlParser.parse(&text) {
        Result.Ok(ast) => ast,
        Result.Err(err) => {
            CompileDiag.diagnostic()
                .error(err.message.clone())
                .primary_span(err.span, err.hint.clone())
                .help("check the query against the configured SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // 바인드 매개변수 문법을 검증합니다 (모든 오류는 한 패스에서 수집됨).
    // 스코프 해석은 이후 패스 3 타입 검사에서 수행됩니다.
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                f"SQL bind parameter :{param.name} is not a valid Verum identifier",
                param.span,
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())})
    }
}
```

## 참고 항목 {#see-also}

- **[컴파일 모델](./compilation-model)** — 메타 함수가 실행되는 시점.
- **[매크로 종류](./macro-kinds)** — 네 가지 매크로 형식.
- **[인용(Quote)과 위생(Hygiene)](./quote-and-hygiene)** — `quote { ... }`와 `QuoteBuilder`.
- **[`stdlib → meta`](/ko/docs/stdlib/meta)** — 14개 메타 컨텍스트 전체에 대한 완전한 API 레퍼런스.
- **[진단(Diagnostics)](./error-codes)** — 메타 오류 코드 및 린터 권고 사항.
