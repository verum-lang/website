---
sidebar_position: 8
title: "리터럴 핸들러"
description: '태그 리터럴(sql#"...", rx#"...", json#"...", sh#"..."), LiteralRegistry 파서, 태그 보간(${expr}), @tagged_literal, @interpolation_handler를 설명합니다.'
locale: "ko"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/ko/docs/language/meta/literal-handlers"
---

# 리터럴 핸들러 {#literal-handlers}

Verum의 리터럴 핸들러 아키텍처는 SQL 쿼리, 정규 표현식, 날짜, URI, JSON 문서, 셸 명령과 같은 도메인별 리터럴을 명목적 도메인 타입(nominal domain types)과 `LiteralRegistry`의 컴파일 타임 파서를 통해 타입이 지정되지 않은 `Text` 문자열과 분리합니다.

문법(`grammar/verum.ebnf`)은 다음을 지원합니다:

- **태그 리터럴(Tagged literals)** — `tag#"content"`(이스케이프가 포함된 일반 문자열) 및 `tag#"""content"""`(원시 여러 줄 문자열).
- **태그 보간 리터럴(Tagged interpolated literals)** — `tag#"prefix ${expr} suffix"` 및 `tag#"""... ${expr} ..."""`는 도메인 태그와 `${expr}` 보간을 결합합니다.
- **포맷 문자열 및 안전 보간 핸들러** — 내장 `f"..."` / `fmt"..."` 및 `@interpolation_handler("name")`으로 선언된 사용자 정의 핸들러.

:::warning{title="파이프라인 적용 범위: MacroExpansionPhase 대 기본 CLI"}

`LiteralRegistry::parse_literal`을 통한 완전한 컴파일 타임 파싱은 `LiteralKind::Tagged` 노드를 처리할 때 `MacroExpansionPhase`(`verum_compiler::api::compile_with_config`)에서 실행됩니다.

기본 CLI `CompilationPipeline`(`verum check`, `verum run`, `verum build`)은 현재 `LiteralRegistry::parse_literal`을 호출하지 **않습니다**. 대신 `json#`과 `sh#`에 대해 기본 파싱 시점 구조 검사를 수행하고(`verum_fast_parser`), `verum_types`에서 명목적 태그 타입을 할당하며, `sh#`을 POSIX 이스케이프(`Escaper.posix`)가 적용된 `core.shell.command.ShellCommand.new(...)`로 직접 낮추지만 다른 태그의 내용은 검증하지 않습니다. 기본 CLI의 전체 타입 표와 로어링 동작은 **[태그 리터럴](/ko/docs/language/tagged-literals)**을 참고하십시오.

:::

## 빠른 시작 {#quick-start}

컴파일러가 직접 검사하는 내장 포맷 리터럴(`f"..."`)과 타입이 지정된 정수 리터럴(`0xFF_u8`)을 사용합니다:

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## 리터럴 핸들러가 필요한 이유 {#why-literal-handlers}

```verum
// 일반 Text — 도메인 타입 없음:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// 태그 리터럴 — 명목적 도메인 타입, LiteralRegistry 파서 포함:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

`MacroExpansionPhase`가 `LiteralRegistry::parse_literal`을 호출할 때 지원되는 태그 리터럴 내부의 구문 오류는 해당 리터럴의 소스 스팬과 함께 컴파일 타임에 보고됩니다.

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

삼중 따옴표 `"""..."""`는 원시 여러 줄 문자열(백슬래시 이스케이프 처리를 수행하지 않으며, 포함된 `"`와 `""`는 리터럴로 취급되고 `N >= 3`개의 연속된 따옴표가 나오면 뒤에 `N - 3`개의 리터럴 따옴표를 남기고 리터럴을 닫습니다)이면서도 태그 보간 리터럴에서 `${expr}` 보간을 허용합니다:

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

### `LiteralRegistry`의 내장 태그 리터럴 {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry`(`crates/verum_compiler/src/literal_registry.rs`)는 `MacroExpansionPhase`(`verum_compiler::api::compile_with_config`)를 위해 다음 내장 태그 리터럴 파서를 사전 등록합니다:

| 태그 | `ParsedLiteral` 변형 | 설명 |
|------|-------------------------|------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix 타임스탬프) | ISO 8601 날짜 / 날짜-시간 (예: `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (나노초) | 기간 리터럴 (예: `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | 정규 표현식 검증기 |
| `interval#` | `Interval` | 포함/배타 경계가 있는 숫자 구간 (예: `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | 행 우선 순서의 부동소수점 행렬 (예: `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | RFC 3986 URI / URL 파서 |
| `email#` | `Email` | 이메일 주소 파서 |
| `uuid#`, `guid#` | `Uuid` | 정규화된 UUID 파서 |
| `json#` | `Json` | JSON 파서 (기본 CLI에서도 파싱 시점에 구조적으로 검사됨) |
| `xml#` | `Xml` | XML 문서 파서 |
| `yaml#`, `yml#` | `Yaml` | YAML 문서 파서 |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | 방언 태그, `${expr}` 매개변수 슬롯 및 64비트 구문 지문이 포함된 SQL 파서 |

두 개의 추가 태그는 `LiteralRegistry::register_builtin_handlers()` 외부에서 처리됩니다:

- **`sh#`**: (`ParsedLiteral::ShellCmd` 분기를 가지고 있음에도) `LiteralRegistry`의 핸들러 테이블에 사전 등록되어 있지 않으며, VBC 코드 생성(`verum_vbc`)에서 `core.shell.command.ShellCommand.new(...)`로 직접 낮추어지고 `${expr}`은 `core.shell.escape.Escaper.posix`를 통해 자동 이스케이프됩니다(`$unsafe{...}`는 이스케이프를 우회함).
- **`contract#"..."`**: 형식 검증 계약 어노테이션을 위해 문법에서 인식됩니다.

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

:::note{title="내장 및 사용자 정의 @tagged_literal 핸들러의 현재 디스패치"}

`MacroExpansionPhase`(`verum_compiler::api::compile_with_config`)에서 위에 나열된 내장 태그는 `LiteralKind::Tagged` 노드에 대해 `LiteralRegistry`에서 컴파일 타임 파서를 실행하며, 사용자 정의 `@tagged_literal("tag")` 핸들러는 패스 1 동안 검증 및 등록되지만 현재는 사용자 Verum 본문을 인라인으로 실행하는 대신 `ParsedLiteral::Custom`을 생성합니다.

기본 CLI `CompilationPipeline`(`verum check`, `verum run`, `verum build`)에서는 `LiteralRegistry::parse_literal`이 호출되지 않습니다. 태그 리터럴은 `verum_types`에서 명목적 타입을 부여받고, `json#`과 `sh#`에 대해 기본 파싱 시점 구조 검사가 실행되며, `sh#`은 `ShellCommand.new(...)`로 직접 낮추어집니다. **[태그 리터럴](/ko/docs/language/tagged-literals)**을 참고하십시오.

:::

## 보간 핸들러 {#interpolation-handlers}

내장 문자열 보간은 `f"Hello {name}"`(또는 `fmt"..."`)를 사용하며, 선택적 포맷 지정자(`{val:.2}`)와 함께 `Display`를 통해 각 `{expr}`를 포맷합니다.

도메인별 안전 보간(예: 매개변수화된 쿼리 또는 자동 이스케이프된 마크업)을 위해 패스 1(`MetaRegistryPhase`)은 두 개의 매개변수를 받는 `meta fn`에서 `@interpolation_handler("name")`을 지원합니다:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

기본 CLI 파이프라인의 실행 가능 코드에서는 `sh#"ls -la ${dir}"`가 Tier 0과 Tier 1 AOT 모두에서 `${expr}`에 대한 자동 POSIX 이스케이프와 함께 `ShellCommand.new(...)`로 직접 낮추어집니다. `sql#"SELECT * FROM users WHERE id = ${id}"`의 매개변수 슬롯 파싱은 `MacroExpansionPhase` 아래의 `LiteralRegistry`에서 실행됩니다(`MacroExpansionPhase` 외부에서 런타임에 쿼리를 실행할 때는 `core.database`의 매개변수화된 쿼리 API를 사용하십시오).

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
