---
sidebar_position: 25
title: 태그 리터럴
description: "도메인 타입 리터럴 — sql#, json#, rx#, url#, d#, sh# 등."
locale: "ko"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/ko/docs/language/tagged-literals"
---

# 태그 리터럴 {#tagged-literals}

Verum의 태그 리터럴(tagged literal)은 문자열 내용에 도메인 태그를 붙여 컴파일러가 일반 `Text` 대신 도메인 타입(`SqlQuery`, `Regex`, `Uri`, `Json`, `ShellCommand`, …)을 할당하도록 합니다. 문법은 모든 식별자를 태그로 허용하며, 컴파일러는 약 40개의 내장 태그를 기본으로 인식합니다.

표기법은 항상 동일합니다:

```verum
tag#"content"          // single-line — escapes processed
tag#"""content"""      // raw, multi-line — no escapes
```

:::warning{title="파이프라인별 현재 검증 및 로어링 범위"}
태그 리터럴 처리는 기본 CLI 파이프라인과 독립형 매크로 확장 파이프라인 간에 차이가 있습니다:

- **기본 CLI `CompilationPipeline` (`verum check`, `verum run`, `verum build`)**:
  - **파싱 시점 구조 검사(`verum_fast_parser`)**는 `json#`(유효한 선행 JSON 토큰 및 짝이 맞는 `{}` / `[]` / 따옴표)과 `sh#`(짝이 맞는 따옴표 및 `${...}` 외부의 후행 백슬래시 없음)에 대해서만 실행됩니다. 그 외의 모든 태그(`url#`, `ip#`, `d#`, `ver#`, `rx#`, `sql#`, …)는 내용 검증 없이 허용됩니다.
  - **타입 검사(`verum_types`)**는 인식된 각 태그에 명목 타입(`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`, `SqlQuery`, `ShellCommand`, …)을 할당하므로 타입 불일치는 거부됩니다:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    `json#`과 `sh#` 이외의 태그에 담긴 잘못된 형식의 본문은 `verum check`에서 거부되지 않습니다:

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **코드 생성(`verum_vbc`)**: **`sh#"..."`**는 Tier 0과 Tier 1 AOT 전반에서 `core.shell.escape.Escaper.posix`를 통한 `${expr}` 자동 POSIX 이스케이핑 및 명시적 `$unsafe{expr}` 스플라이스(splice)와 함께 `core.shell.command.ShellCommand.new(...)`로 직접 로어링(lowering)됩니다. 다른 태그 리터럴은 현재 런타임에 일반 문자열 상수로 로어링됩니다.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  내장 태그(`d#`, `dur#`, `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`, `uuid#`/`guid#`, `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + 방언 태그, `sh#`)에 대한 전체 컴파일 타임 내용 파서는 `LiteralRegistry`(`crates/verum_compiler/src/literal_registry.rs`)에 있으며, `MacroExpansionPhase`가 `LiteralKind::Tagged` 노드를 처리할 때 실행됩니다. `LiteralRegistry` API와 패스 아키텍처는 **[리터럴 핸들러](/ko/docs/language/meta/literal-handlers)**를 참조하십시오.

`sh#"..."` 외의 영역에서 런타임에 검증과 도메인 메서드가 필요한 경우에는 각 표준 라이브러리 타입의 생성자(예: `Regex.new`, `Url.parse` 또는 `Uuid.parse`)를 통해 런타임 도메인 객체를 생성하십시오.
:::

## 태그 리터럴을 사용하는 이유 {#why-tagged-literals}

일반 `Text`는 자신이 담고 있는 바이트의 도메인에 대해 컴파일러에 아무런 정보도 알려 주지 않습니다. 태그 리터럴은 **도메인 태그**, **명목 결과 타입**, 그리고 (`LiteralRegistry`를 통한) **컴파일 타임 파서**를 함께 부여합니다:

| 작성한 코드                            | 명목 타입 (`verum_types`) | `LiteralRegistry` 파서                      |
|----------------------------------------|---------------------------|---------------------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                    | JSON 파서 (+ 파싱 시점 구조 검사)           |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                | SQL 방언 파서                               |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                   | 정규 표현식 검증기                          |
| `url#"https://example.com/path"`       | `Uri`                     | URI 파서 (RFC 3986)                         |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                | ISO-8601 파서                               |
| `ip#"2001:db8::1"`                     | `IpAddr`                  | *(타입 전용; 내장 파서 없음)*               |
| `ver#"1.2.3-rc.4"`                     | `Version`                 | *(타입 전용; 내장 파서 없음)*               |

고유한 명목 타입을 할당하면 타입 검사 중 도메인 리터럴을 타입 없는 `Text`와 분리할 수 있으며, `LiteralRegistry`는 `MacroExpansionPhase`에서 사용되는 컴파일 타임 파서를 제공합니다.

## 전체 태그 레지스트리 {#the-full-tag-registry}

파서는 모든 `tag#"..."` / `tag#"""..."""` 소스 리터럴(`LiteralKind::Contract`를 사용하는 `contract#` 제외)을 `LiteralKind::Composite`으로 로어링하며, `verum_types`는 아래에 표시된 명목 타입을 할당합니다(`crates/verum_types/src/infer/env.rs`). 인식되지 않은 태그는 사용자 지정 `@tagged_literal` 선언으로 처리되지 않는 한 `Text`로 폴백됩니다.

### 데이터 교환 {#data-interchange}

```verum
json#"..."     → Json            // basic structural check at parse time
json5#"..."    → Text            // not matched in Composite typing; falls back to Text
yaml#"..."     → Yaml            // alias: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#`는 파싱 시점에 기본 JSON 구조(유효한 선행 JSON 토큰과 짝이 맞는 중괄호, 대괄호, 따옴표)를 검사하고, `LiteralRegistry`에서 전체 JSON을 파싱합니다:

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#`는 렉서의 태그 문법에는 인식되지만 파서의 `Composite` 타이핑 테이블이 별도의 명목 타입을 할당하지 않으므로 `Text`로 폴백됩니다. 명목 타이핑과 파싱 시점 구조 검사가 필요하면 `json#`를 사용하십시오.

### 질의 언어 {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // alias: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types`는 현재 `sql#` 리터럴에 매개변수화되지 않은 명목 타입 `SqlQuery`를 할당합니다. `LiteralRegistry`에서 SQL 파서(`sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#`)는 방언 문법을 검증하고, `${expr}` 매개변수 슬롯 수를 세며, 64비트 문장 지문(fingerprint)을 계산합니다.

### 패턴 매칭 {#pattern-matching}

```verum
rx#"..."       → Regex           // aliases: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // alias: jsonpath#
```

`LiteralRegistry`에는 `rx#` 및 `regex#`용 컴파일 타임 정규 표현식 검증기가 포함되어 있습니다(`MacroExpansionPhase`에서 실행). 기본 CLI 파이프라인에서 `rx#"..."`는 패턴을 검증하거나 런타임 `Regex` 값으로 컴파일하지 않고 `Regex` 타입만 할당합니다. `Regex.new(...)`로 실행 가능한 패턴을 생성하는 방법은 [쿡북 → 정규 표현식](/ko/docs/cookbook/regex) 및 [`text/regex`](/ko/docs/stdlib/text)를 참조하십시오.

:::danger{title="core/의 명목 태그 타입 vs 구체 선언"}

`verum_types`가 할당하는 여러 태그 타입은 `core/`에 대응하는 구체 `type` 선언이 없는 기호 명목 이름입니다:

- **`core/`에 선언됨**: `Regex`, `GlobPattern`, `JsonPath`, `JsonValue`, `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`, `Duration`, `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer`, 및 `ShellCommand`(`core.net.http.Version`은 유의적 버전 타입이 아니라 HTTP 프로토콜 버전 열거형임에 유의하십시오).
- **명목 전용(구체 `core/` 타입 선언 없음)**: `CsvData`, `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`, `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`, `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`, `Base64`, `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`, `GeoCoord`, `ChemicalFormula`, 및 `MusicNotation`.

또한 타입 검사기는 두 개의 별도 태그 테이블을 유지합니다. `LiteralKind::Composite`(`crates/verum_types/src/infer/env.rs`)로 파싱된 소스 리터럴은 `Uri`, `Json`, `Yaml`, `Xml`, `HtmlTemplate`, `CssStyles`, `Hostname`, `ChemicalFormula`, `MusicNotation`, `GeoCoord`를 사용하는 반면, `LiteralKind::Tagged`(`crates/verum_types/src/infer/modules.rs`)용 `infer_tagged_literal_type`은 해당 태그들을 `Url`, `JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`, `CssStylesheet`, `Host`, `Chemical`, `Musical`, `GeoPoint`로 매핑합니다(그리고 `json5#`를 `JsonValue`로, `ratio#`를 `Ratio`로도 매핑합니다). 소스의 `url#"..."`는 `Composite` 경로를 타므로 `core.net.url.Url`이 아니라 `Uri`로 타입이 지정됩니다.

현재 런타임에 일반 문자열 상수로 로어링되는 다른 태그들과 달리, **`sh#"..."`는 Tier 0과 Tier 1 AOT 모두에서 `core.shell.command.ShellCommand`**(`ShellCommand.new(...)`)로 직접 로어링됩니다. 이때 `${expr}`에는 `Escaper.posix`를 통한 자동 POSIX 이스케이핑이 적용되며, 명시적인 `$unsafe{expr}` 비이스케이프 스플라이스도 지원합니다([스크립트 모드 → `sh#` 리터럴](/ko/docs/getting-started/script-mode#top-level-statements) 참조). 실행 가능한 코드의 다른 도메인에서는 각 표준 라이브러리 타입의 자체 생성자(`Regex.new`, `Url.parse`, `Uuid.parse` 등)를 통해 값을 생성하십시오.
:::

### 식별자 {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` in infer_tagged_literal_type)
uri#"..."      → Uri             // generic URI (`Url` in infer_tagged_literal_type)
email#"..."    → Email           // alias: mail#
path#"..."     → PathBuf         // file-system path
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // alias: guid#
urn#"..."      → Urn
```

### 시간 {#temporal}

```verum
d#"2026-04-17"                → DateTime   // aliases: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // alias: duration#
tz#"Europe/Warsaw"            → Timezone   // alias: timezone#
```

모든 `d#`, `date#`, `datetime#`, `dt#` 리터럴은 명목 타입 `DateTime`을 할당합니다. `Time`에는 `time#`, `Duration`에는 `dur#`/`duration#`, `Timezone`에는 `tz#`/`timezone#`을 사용하십시오.

### 네트워킹 {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 or v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` in infer_tagged_literal_type
```

### 버전 관리, 인코딩 {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // aliases: semver#, version#
b64#"SGVsbG8="                → Base64     // alias: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // alias: percent#
```

### 구조화 데이터 {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // alias: matrix#
vec#"1, 2, 3"                 → Vector     // alias: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` in infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### 코드 / 스크립트 {#code-script}

```verum
sh#"..."                      → ShellCommand  // aliases: shell#, bash#; POSIX-escaped `${expr}` + `$unsafe{expr}`
css#"..."                     → CssStyles     // alias: style# (`CssStylesheet` in infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // formal specification literal (`LiteralKind::Contract`)
```

### 과학 표기 {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // aliases: chemical#, formula#
music#"C major"               → MusicNotation    // aliases: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` in infer_tagged_literal_type
```

## 보간: 태그 리터럴 내부의 `${expr}` {#interpolation-expr-inside-tagged-literals}

태그 리터럴은 `${expr}`을 통한 표현식 보간을 지원하며, 단일 `$`는 리터럴 문자로 취급됩니다.

`sh#"..."`에서 VBC 코드 생성기는 Tier 0과 Tier 1 AOT 전반에서 `${expr}` 스플라이스를 직접 로어링하여 보간된 각 값을 `core.shell.escape.Escaper.posix`로 이스케이프합니다(반면 `$unsafe{expr}`은 이스케이프되지 않은 텍스트를 명시적으로 스플라이스합니다):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

`sql#`와 `json#`에서는 `${expr}`이 도메인 파서를 위한 매개변수 또는 값 스플라이스 위치를 표시합니다:

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

`sql#` 매개변수 슬롯 추출은 `LiteralRegistry`(`MacroExpansionPhase`)에서 실행되는 반면, 기본 CLI 파이프라인에서는 현재 `sh#`만 전체 `${expr}` 런타임 로어링을 수행한다는 점에 유의하십시오.

## 단일 따옴표 vs. 삼중 따옴표 {#single-vs-triple-quotes}

| 형태                 | 이스케이프 지원? | 여러 줄? | 닫는 따옴표 규칙                                                                                   |
|----------------------|------------------|----------|----------------------------------------------------------------------------------------------------|
| `tag#"..."`          | 예               | 아니오   | `"`가 리터럴을 닫음; 내부 따옴표는 `\"`로 이스케이프                                               |
| `tag#"""..."""`      | 아니오           | 예       | 내부의 `"`와 `""`는 리터럴; 연속된 `N >= 3`개의 `"`는 끝에 `N - 3`개의 리터럴 따옴표를 남기고 닫힘 |

삼중 따옴표 내용은 **원시(raw)** 문자열이므로 `\n`이나 `\t`가 처리되지 않습니다. 본문 내부의 단일 `"`와 이중 `""`에는 이스케이프가 필요 없으며, 세 개 이상 연속된 `"`가 리터럴을 닫고 내용 끝에 `N - 3`개의 따옴표를 유지합니다:

```verum
let quoted = rx#""""bar"""";    // pattern is "bar" (4 closing quotes -> 1 literal " + """)
```

보간(`${expr}`)은 단일 따옴표와 삼중 따옴표 형태 모두에서 동작합니다.

## 사용자 지정 태그 {#custom-tags}

사용자 정의 태그 리터럴 핸들러는 명시적 반환 타입을 가진 단일 매개변수 `meta fn`에 `@tagged_literal("tag")`를 붙여 선언합니다:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // parse KDL at compile time and emit tokens constructing a KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

패스 1(`MetaRegistryPhase`)에서 적용되는 규칙:

1. 핸들러는 **반드시** `meta fn`에 `@tagged_literal("tag")`를 가져야 합니다.
2. 매개변수를 **정확히 하나**(리터럴 내용) 받아야 하며 명시적 반환 타입을 선언해야 합니다.
3. 검증 오류는 `CompileDiag.emit_error(...)`(또는 표현식 위치의 `@error(...)`)를 통해 보고됩니다.

전체 등록 및 디스패치 상태(`ParsedLiteral::Custom` vs 내장 `LiteralRegistry` 파서)는 **[리터럴 핸들러](/ko/docs/language/meta/literal-handlers)**를 참조하십시오.

## 타입 시스템에서의 태그 리터럴 {#tagged-literals-in-the-type-system}

태그 리터럴의 명목 타입은 정제 타입 및 `const` 선언과 함께 조합됩니다:

```verum
// Refined value:
let even: Int { self % 2 == 0 } = 42;

// Tagged literal with its nominal type:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## `@verify`와의 상호작용 {#interaction-with-verify}

정규 표현식과 매칭하는 코드를 검증할 때는 `Regex.new(...)`로 컴파일된 `Regex`를 생성하고 `.is_match(text)`를 호출하십시오(`Text.matches`는 정규 표현식 술어가 아니라 부분 문자열 반복자입니다):

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

## 문법 {#grammar}

[문법 참조](/ko/docs/reference/grammar-ebnf)에서 발췌:

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## 참고 {#see-also}

- **[구문](/ko/docs/language/syntax#tagged-literals)** — 어휘 표면.
- **[리터럴 핸들러](/ko/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal`, 및 `@interpolation_handler`.
- **[메타프로그래밍](/ko/docs/language/meta/overview)** — 컴파일 타임 프로그래밍 및 다중 패스 등록.
- **[`text/regex`](/ko/docs/stdlib/text)** — `Regex` API.
- **[보안](/ko/docs/guides/security)** — 안전한 보간 및 인젝션 방어.
