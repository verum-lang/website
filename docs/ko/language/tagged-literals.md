---
sidebar_position: 25
title: 태그 리터럴
description: "컴파일 타임에 검증되는 리터럴 — `sql#`, `json#`, `rx#`, `url#`, `d#` 등."
locale: "ko"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/ko/docs/language/tagged-literals"
---

# 태그 리터럴 {#tagged-literals}

Verum의 태그 리터럴은 바이트 문자열과 컴파일 타임에 검증되는 강타입 값 사이의 다리 역할을 합니다. 문법상 모든 식별자를 태그로 사용할 수 있으며, 컴파일러가 기본으로 약 40개의 태그를 인식하여 `Text`가 아닌 실제 타입(`SqlQuery`, `Regex`, `Uri`, …)을 생성합니다.

표기법은 항상 동일합니다:

```verum
tag#"content"          // single-line — escapes processed
tag#"""content"""      // raw, multi-line — no escapes
```

컴파일러는 파싱 시점에 각 태그 리터럴에 고유한 **타입**을 부여합니다. 이 부분은 실제로 동작하며, `Int`가 필요한 곳에 `Uri`를 사용한 오류를 잡아내는 데 중요한 역할을 합니다.

:::warning{title="내용은 검증되지 않습니다"}
명백히 잘못된 내용도 **모든** 태그에서 허용됩니다. 전체 검증 프로브는 세 개의 파일로 구성되어 있으며, 직접 다시 실행해 볼 수 있도록 이 주장과 함께 제공됩니다:

```verum
// bad.vr — every literal below is nonsense for its tag
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr`은 진단 메시지 없이 **0**으로 종료됩니다. 모든 리터럴을 올바른 형식으로 바꾸어도 마찬가지로 0으로 종료되지만, 파일을 무시하는 검사기 역시 두 경우 모두 0을 반환하므로 이것만으로는 아무것도 증명하지 못합니다. 따라서 프로브에는 반드시 실패해야 하는 세 번째 파일이 포함됩니다:

```verum
// mustfail.vr — the control
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

이 대조군은 두 가지 역할을 합니다. 첫째, 검사기가 실제로 이 파일을 읽고 있음을 보여 주며, 둘째, 태그가 리터럴에 `Text`가 아닌 `Uri`라는 타입을 **실제로** 부여함을 보여 줍니다. 타입은 할당되지만 내용만 검사되지 않고 지나갑니다. 따라서 현재로서는 잘못된 형식의 리터럴이 컴파일 오류가 되지 않으므로, 값을 소비하는 지점에서 실패를 처리하도록 계획해야 합니다.
:::

## 태그 리터럴을 사용하는 이유 {#why-tagged-literals}

일반 `Text`는 자신이 담고 있는 바이트의 형태에 대해 컴파일러에 아무런 정보도 알려 주지 않습니다. 태그 리터럴은 **문법**과 **결과 타입**을 함께 부여합니다:

| 작성한 코드                            | 얻는 타입          | 검증기                         |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | JSON5-relaxed 파서             |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | SQL 문법                       |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | 정규 표현식 컴파일러           |
| `url#"https://example.com/path"`       | `Uri`              | URL 파서 (RFC 3986)            |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | ISO-8601 파서                  |
| `ip#"2001:db8::1"`                     | `IpAddr`           | IPv4/IPv6 파서                 |
| `ver#"1.2.3-rc.4"`                     | `Version`          | 유의적 버전 관리 파서          |

중요한 속성은 잘못된 형식의 값이 Verum 프로그램에 **존재할 수 없다**는 것입니다. 검증기는 어떤 코드도 생성되기 전에 실행됩니다.

## 전체 태그 레지스트리 {#the-full-tag-registry}

문법은 태그를 범주별로 분류합니다. 아래에 나열된 모든 범주는 컴파일러가 허용하며, 사용자 지정 태그는 사용자 정의 매크로로 폴백됩니다.

### 데이터 교환 {#data-interchange}

`Int`가 필요한 위치에 각 리터럴을 전달하고 컴파일러가 표시하는 타입을 읽어 확인한 결과 타입은 다음과 같습니다:

```verum
json#"..."     → Json
json5#"..."    → Text            // NOT a distinct type — see below
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#`는 특이하게도 일반 `Text`를 생성하므로 표기상의 별칭일 뿐 다른 태그들이 가진 타입 규율을 전혀 갖추지 못합니다. 타입 검사기의 도움을 받으려면 `json#`를 작성하십시오.

`json#`는 JSON5에 가까운 **완화된(relaxed)** 문법을 구현합니다:

```verum
let cfg = json#"""
    {
        name: "verum",       // unquoted keys
        features: [
            "refinement",
            "dependent",     // trailing comma ok
        ],
        /* block comments ok */
        quoted_ok: 'single quotes too',
    }
""";
```

위의 완화된 문법 예제는 이 태그의 *본래 목적*을 보여 주며, 이 페이지 상단의 경고에서 언급했듯이 현재는 해당 문법에 대해 내용을 실제로 검사하지 않으므로 JSON이 전혀 아닌 본문도 그대로 컴파일됩니다.

### 질의 언어 {#query-languages}

```verum
sql#"..."      → SqlQuery        // SQL-92 with common extensions
gql#"..."      → GraphQLDoc      // alias: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

SQL 리터럴은 *구조적 질의 타이핑(structured query typing)*에 참여합니다. 컴파일러는 질의의 바인드 변수로부터 매개변수 타입과 결과 행 형태를 추론합니다.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### 패턴 매칭 {#pattern-matching}

```verum
rx#"..."       → Regex           // alias: re#, regex#
glob#"..."     → GlobPattern     // shell-style globbing
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

정규 표현식 리터럴은 컴파일 타임에 검증됩니다. 이들은 정규 표현식으로 컴파일되지 **않습니다** — 오늘날 `rx#"..."`가 실제로 수행하는 동작을 측정한 [cookbook/regex](/ko/docs/cookbook/regex)의 danger 상자를 참고하십시오. 공개 API는 [`text/regex`](/ko/docs/stdlib/text)입니다.

:::danger{title="이 페이지의 18개 형태 중 10개는 존재하지 않는 타입을 가리킵니다"}

주석이 내부 이름을 선언으로 오인하지 않도록 주석을 제거한 상태에서 `core/`에 선언된 모든 타입을 전수 조사했습니다:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nothing
```

부재하는 타입: `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` → `DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` → `MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` → `Urn`, `xpath` → `XPathExpr`.

존재하며 타입으로 사용 가능한 것: `Regex`, `GlobPattern`, `JsonPath`, `JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration` 및 `ShellCommand`. 현재 런타임에 일반 문자열을 저장하여 메서드 호출이 `Text`를 대상으로 디스패치되는 다른 태그들과 달리, **`sh#"..."`는 `core.shell.command.ShellCommand` (`ShellCommand.new(...)`)로 직접 로어링(lowering)됩니다**. 이때 `${expr}`에는 `Escaper.posix`를 통한 자동 POSIX 이스케이핑이 적용되고, Tier 0과 Tier 1 AOT 모두에서 명시적인 `$unsafe{expr}` 비이스케이프 삽입을 지원합니다([스크립트 모드 → `sh#` 리터럴](/ko/docs/getting-started/script-mode#top-level-statements) 참고). 다른 태그들의 경우, regex 페이지에서 현재의 일반 문자열 동작을 문서화하고 있습니다.

컴파일러의 두 부분도 `url#`에 대해 의견이 일치하지 않습니다. 한 테이블은 `Url`이라 하고 다른 테이블은 `Uri`라고 하며, `Uri`는 어디에도 선언되어 있지 않습니다 — 검사기는 존재하지 않는 타입인 "`Uri` 타입에 대한" 누락 메서드를 보고하게 됩니다.

`sh#"..."`를 제외하면, 아래의 태그 레지스트리는 의도된 표면 사양으로 취급하고 코드를 실행할 때는 각 타입의 고유 생성자를 통해 타입 지정 값을 생성하십시오.
:::


### 식별자 {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // generic URI (superset of URL)
email#"..."    → EmailAddress    // RFC 5321 local+domain
path#"..."     → Path            // file-system path, platform-aware
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### 시간 {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

별칭: `date#`, `time#`, `datetime#`. 컴파일러는 내용을 검사하여 `d#"..."`의 종류를 자동으로 판별하므로 명시적인 종류 지정이 필요하지 않습니다.

### 네트워킹 {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 or v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### 버전 관리 및 인코딩 {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // alias: semver#
b64#"SGVsbG8="                → Bytes         // base64-validated
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // percent-encoded → Text
```

### 구조화 데이터 {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // row-major matrix
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### 코드 / 스크립트 {#code-script}

```verum
sh#"..."                      → ShellCommand  // POSIX-escaped `${expr}` + `$unsafe{expr}` splice
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // formal spec
```

### 과학 표기 {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## 보간: 태그 리터럴 내부의 `${expr}` {#interpolation-expr-inside-tagged-literals}

태그 리터럴은 **캡처 안전(capture-safe)** 치환을 사용하는 표현식 보간을 지원합니다. 이스케이프는 항상 `${expr}`이며, 단일 `$`는 리터럴 문자로 취급됩니다.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

생성된 SQL은 **매개변수화(parameterised)**되며 문자열 연결은 일어나지 않습니다. `${table}`은 SQL 검증기에 의해 식별자 위치로 해석되고, `${id}`는 매개변수로 추론됩니다. 이처럼 태그 리터럴은 프로그래머가 아니라 검증기가 삽입(splice)이 안전한 위치를 결정함으로써 인젝션 공격을 원천 차단합니다.

JSON의 경우:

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

JSON 검증기는 JSON 값이 올 수 있는 위치에만 `${...}` 삽입을 허용하며, 키 위치에 원시 바이트를 삽입하면 오류가 발생합니다:

```verum
// Error: ${user.field_name} at a JSON key position
let bad = json#"{\"${user.field_name}\": 1}";
```

## 단일 따옴표 vs. 삼중 따옴표 {#single-vs-triple-quotes}

| 형태                 | 이스케이프 지원? | 여러 줄? | `"""` 중복 규칙       |
|----------------------|------------------|----------|-----------------------|
| `tag#"..."`          | 예               | 아니오   | 해당 없음             |
| `tag#"""..."""`      | 아니오           | 예       | `""""...""""`         |

삼중 따옴표 내용은 **원시(raw)** 문자열이므로 `\n`이나 `\t`가 처리되지 않습니다. 유일한 이스케이프는 사중 따옴표 규칙으로, 내용 안의 `"""`를 `""""`로 적는 것입니다.

```verum
let literal = rx#""""bar"""";   // regex that matches the string bar"""
```

보간(`${expr}`)은 단일 따옴표와 삼중 따옴표 형태 모두에서 동작합니다.

## 사용자 지정 태그 {#custom-tags}

태그 레지스트리는 컴파일러 내장 검증기에 대해서는 닫혀 있지만 사용자 코드에 대해서는 열려 있습니다. 알 수 없는 태그와 이름이 일치하는 사용자 정의 매크로(`meta fn foo`)는 파싱 시점에 해당 리터럴을 가로챕니다:

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // parse KDL at compile time, emit a KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

사용자 지정 태그 규칙:

1. 매크로는 **반드시** `meta fn`으로 선언되고 `TokenStream`을 반환해야 합니다.
2. 매크로 이름이 태그가 됩니다.
3. 본문은 리터럴의 내용을 `tt`(토큰 트리 — 원시 UTF-8 바이트 래핑)로 전달받습니다.
4. 검증 오류는 `@error(...)`를 통해 보고되며, 컴파일은 매크로의 진단 메시지와 함께 중단됩니다.

## 타입 시스템에서의 태그 리터럴 {#tagged-literals-in-the-type-system}

태그 리터럴의 결과 타입은 전체 타입 시스템과 상호작용합니다:

```verum
// Refined tagged literal:
let even: Int { self % 2 == 0 } = 42;

// A regex with refined length (compile-time):
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Tagged literals as const context:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

결과에 대한 정제는 검증 후에 검사됩니다.

## `@verify`와의 상호작용 {#interaction-with-verify}

태그 리터럴은 SMT로 검증되는 코드에서 특히 유용합니다:

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

정규 표현식은 검증 시점에 한 번 컴파일됩니다. SMT 엔진은 임의의 문자열이 아니라 패턴 집합에 대해 추론합니다.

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

- **[구문](/ko/docs/language/syntax#tagged-literals)** — 어휘 레지스트리.
- **[메타프로그래밍](/ko/docs/language/meta/overview)** — 사용자 지정 태그 정의.
- **[`text/regex`](/ko/docs/stdlib/text)** — `Regex` API.
- **[보안](/ko/docs/guides/security)** — 인젝션 방어 수단으로서의 태그 리터럴.
