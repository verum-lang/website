---
sidebar_position: 8
title: "리터럴 핸들러"
description: '컴파일 타임 태그 리터럴(`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`), 태그 보간(`${expr}`), `@tagged_literal` 및 `@interpolation_handler`를 설명합니다.'
locale: "ko"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/ko/docs/language/meta/literal-handlers"
---

# 리터럴 핸들러 {#literal-handlers}

Verum은 SQL 쿼리, 정규 표현식, 날짜, URI, JSON 문서 또는 셸 명령을 검사되지 않은 `Text` 문자열로 남겨 두지 않고 컴파일 타임에 도메인별 리터럴을 검증합니다.

문법(`grammar/verum.ebnf`)은 다음을 지원합니다:

- **태그 리터럴(Tagged literals)** — `tag#"content"`(이스케이프가 포함된 일반 문자열) 및 `tag#"""content"""`(원시 여러 줄 문자열).
- **태그 보간 리터럴(Tagged interpolated literals)** — `tag#"prefix ${expr} suffix"` 및 `tag#"""... ${expr} ..."""`는 컴파일 타임 도메인 파싱과 안전한 `${expr}` 보간을 결합합니다.
- **포맷 문자열 및 안전 보간 핸들러** — 내장 `f"..."` / `fmt"..."` 및 `@interpolation_handler("name")`으로 선언된 사용자 정의 핸들러.

## 리터럴 핸들러가 필요한 이유 {#why-literal-handlers}

```verum
// 태그 리터럴 미사용 — 일반 Text이므로 오류가 런타임까지 지연됩니다:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// 태그 리터럴 사용 — 컴파일 타임에 파싱 및 검증됩니다:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

태그 리터럴 내부의 구문 오류는 해당 리터럴의 소스 스팬과 함께 컴파일 타임에 보고됩니다.

## 태그 리터럴 {#tagged-literals}

구문(`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### 여러 줄 형식 {#multi-line-form}

삼중 따옴표 `"""..."""`는 원시 여러 줄 문자열(백슬래시 이스케이프 처리를 수행하지 않으며, 리터럴 삼중 따옴표를 쓰려면 `""""`를 사용)이면서도 태그 보간 리터럴에서 `${expr}` 보간을 허용합니다:

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### 컴파일러에 포함된 내장 태그 리터럴 {#built-in-tagged-literals-shipped-with-the-compiler}

컴파일러는 `LiteralRegistry`(`crates/verum_compiler/src/literal_registry.rs`)에 다음 내장 태그 리터럴 파서를 사전 등록합니다:

| 태그 | 파싱된 표현 | 설명 |
|------|-------------|------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix 타임스탬프) | ISO 8601 날짜 / 날짜-시간 (예: `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (나노초) | 기간 리터럴 (예: `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | 컴파일 타임에 검증된 정규 표현식 |
| `interval#` | `Interval` | 포함/배타 경계가 있는 숫자 구간 (예: `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | 행 우선 순서의 부동소수점 행렬 (예: `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | RFC 3986 검증을 거친 URI / URL |
| `email#` | `Email` | 검증된 이메일 주소 |
| `uuid#`, `guid#` | `Uuid` | 검증 및 정규화된 UUID |
| `json#` | `Json` | 컴파일 타임에 검증된 JSON 값 |
| `xml#` | `Xml` | 컴파일 타임에 검증된 XML 문서 |
| `yaml#`, `yml#` | `Yaml` | 컴파일 타임에 검증된 YAML 문서 |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | 방언 태그, `${expr}` 매개변수 슬롯 및 64비트 구문 지문이 포함된 컴파일 타임 검증 SQL |
| `sh#` | `ShellCmd` | `core.shell.exec.sh()`로 낮추어지며 `${expr}`는 `core.shell.escape.Escaper.posix`를 통해 자동 이스케이프되는 셸 명령 템플릿(`$unsafe{...}`는 `unsafe` 내부에서 이스케이프를 우회함) |

또한 `contract#"..."`는 형식 검증 계약 어노테이션을 위해 문법에서 인식됩니다.

### 사용자 정의 `@tagged_literal` 핸들러 등록 {#registering-a-custom-taggedliteral-handler}

사용자 정의 태그 리터럴 핸들러는 `meta fn`에 `@tagged_literal("tag")`를 부착하여 패스 1(`MetaRegistryPhase`)에서 등록됩니다. 레지스트리 단계에서는 핸들러가 다음 조건을 충족하는지 검증합니다:

1. `meta fn`으로 선언되어 있어야 합니다.
2. **정확히 하나의 매개변수**(리터럴 텍스트)를 받아야 합니다.
3. 명시적인 반환 타입을 선언해야 합니다.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="사용자 정의 `@tagged_literal` 핸들러의 현재 디스패치"}

위에 나열된 내장 태그는 `LiteralRegistry`에서 완전한 컴파일 타임 파서를 실행합니다. 사용자 정의 `@tagged_literal("tag")` 핸들러는 패스 1 동안 `LiteralRegistry`에서 검증 및 등록되지만, 임의의 사용자 Verum 핸들러 함수의 컴파일 타임 호출은 현재 사용자 본문을 인라인으로 실행하는 대신 `ParsedLiteral::Custom`을 생성합니다.

:::

## 보간 핸들러 {#interpolation-handlers}

내장 문자열 보간은 `f"Hello {name}"`(또는 `fmt"..."`)를 사용하며, 선택적 포맷 지정자(`{val:.2}`)와 함께 `Display`를 통해 각 `{expr}`를 포맷합니다.

도메인별 안전 보간(예: 매개변수화된 쿼리 또는 자동 이스케이프된 마크업)을 위해 패스 1(`MetaRegistryPhase`)은 두 개의 매개변수를 받는 `meta fn`에서 `@interpolation_handler("name")`을 지원합니다:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

현재 일반 코드에서 SQL 및 셸 템플릿을 작성할 때는 컴파일러에서 직접 컴파일 타임 파싱, 매개변수화 및 POSIX 이스케이프를 수행하는 내장 태그 보간 형식 `sql#"SELECT * FROM users WHERE id = ${id}"` 및 `sh#"ls -la ${dir}"`를 사용하는 것이 좋습니다.

## 린터 안전성 어노테이션 (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

메타 린터(`crates/verum_compiler/src/meta/linter/`)는 보간 핸들러를 포함한 `meta fn` 핸들러에서 인젝션 및 안전성 위험(SQL 인젝션, 명령 인젝션, 경로 순회, 외부 입력의 이스케이프되지 않은 문자열 연결 또는 포맷팅)을 분석합니다:

- `@safe`는 핸들러가 모든 메타 린터 안전성 검사를 통과함을 선언합니다. 안전하지 않은 패턴이 발견되면 린터는 하드 오류를 발생시킵니다.
- `@unsafe`는 의도적으로 이스케이프되지 않은 입력을 방출하는 핸들러를 표시하며, 호출 지점에서 경고를 발생시킵니다.
- 어노테이션이 없고 안전하지 않은 패턴이 감지된 핸들러는 경고가 발생하며 자동으로 `@unsafe`로 표시됩니다.

## 복합 리터럴 및 컨텍스트 적응형 리터럴 {#composite-and-context-adaptive-literals}

문법(`grammar/verum.ebnf` §1.5.4)은 복합 리터럴(`ident#"..."`, `ident#(...)`, `ident#[...]`, `ident#{...}`) 및 베어 컨텍스트 적응형 리터럴(`#RRGGBB` / `#RRGGBBAA` 16진수 색상 리터럴, `@ident`, `$ident`)에 대한 구문 생성 규칙도 정의합니다. `@suffixed_literal`이나 `@context_adaptive_literal` 같은 사용자 정의 등록 속성은 컴파일러의 속성 레지스트리에 포함되지 않으므로, 도메인 단위에는 위의 내장 태그 리터럴이나 일반 타입 지정 생성자(`Duration.from_millis(500)`, `Money.from_cents(...)`)를 사용하십시오.

## 참고 항목 {#see-also}

- **[태그 리터럴(언어 페이지)](/ko/docs/language/tagged-literals)** — Verum의 리터럴 구문에 대한 사용자 가이드.
- **[매크로 종류](./macro-kinds)** — 리터럴 핸들러가 네 가지 매크로 형식에서 차지하는 위치.
- **[토큰 스트림 API](./token-api)** — `TokenStream`, `Literal`, `MetaSpan` 및 `CompileDiag`.
- **[컴파일 모델](./compilation-model)** — 패스 1 등록 및 샌드박스 규칙.
- **[진단](./error-codes)** — 메타 오류 코드 및 린터 권고 사항.
