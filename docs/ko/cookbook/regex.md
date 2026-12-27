---
title: 정규 표현식 매칭
description: "core.text.regex를 활용한 정규 표현식 — 매칭, 검색, 캡처, 치환, 분할 및 지원 문법."
locale: "ko"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/ko/docs/cookbook/regex"
---

# 정규 표현식 {#regex}

Verum의 정규 표현식은 `core.text.regex`에 위치합니다. `Regex.new(pattern)`으로 컴파일된 패턴을 생성하면 문법을 검증하고 재사용 가능한 `RxProg` 매칭 프로그램을 한 번 컴파일하여 `Result<Regex, RegexError>`를 반환합니다.

:::caution{title="실행 코드에서는 rx# 리터럴 대신 Regex.new를 사용하십시오"}

`rx#"..."` 태그 리터럴은 타입 검사 시 `Regex`로 검사되지만 런타임에는 `Regex.new`를 호출하는 대신 일반 `Text` 상수로 로어링(lowering)됩니다. 따라서 `rx#"..."` 리터럴에 `.find`를 호출하면 `Text.find`로 디스패치되며(패턴 문자열 안에서 대상을 찾음), `.is_match`는 런타임에 실패합니다.

실행 가능한 코드에서는 항상 `Regex.new`로 패턴을 생성하십시오:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

태그 리터럴의 어휘 문법은 [language/tagged-literals](/ko/docs/language/tagged-literals#pattern-matching)를 참고하시기 바랍니다.
:::

## 빠른 시작 {#quick-start}

`Regex.new`로 정규 표현식을 컴파일하고 입력 문자열에 대해 매칭 여부를 검사합니다:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## 기본 매칭 {#basic-match}

`is_match`는 입력 `Text`의 어느 위치에서든 패턴이 일치하는지 검사합니다. 전체 문자열 일치를 요구하려면 `^`와 `$`로 앵커링하십시오.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // line에 "error"가 포함되면 true
    let _b = at_start.is_match(line.clone());  // line이 "error"로 시작하면 true
    let _c = at_end.is_match(line.clone());    // line이 "error"로 끝나면 true
    Result.Ok(exact.is_match(line))            // line이 "error"와 완전히 같을 때만 true
}
```

## 검색 — 첫 번째 일치 {#find-first-match}

`find`는 첫 번째로 일치한 부분 문자열을 담은 `Maybe<Text>`를 반환하며, 일치가 없으면 `Maybe.None`을 반환합니다:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## 캡처 {#captures}

`captures`는 `text`에 대해 패턴을 실행하고 첫 번째 일치에 대한 `Maybe<List<Text>>`를 반환합니다:

- `caps[0]` — 전체 일치 문자열.
- `caps[i]` (`i >= 1`일 때) — *i*번째 위치 캡처 그룹(1부터 시작).
- 매칭에 참여하지 않은 선택적 그룹은 빈 `Text` 값(`""`)으로 나타납니다.

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // 예: "2026"
        let month = caps[2];  // 예: "04"
        let day = caps[3];    // 예: "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## 이름 있는 캡처 {#named-captures}

이름 있는 캡처 그룹(`(?<name>...)` 및 `(?P<name>...)`)은 패턴 파서에서 거부됩니다. 엔진은 위치 기반 캡처 그룹만 지원하며, 그룹 `0`은 전체 일치이고 `1..N`은 `captures`가 반환한 `List<Text>`에서 인덱스로 읽는 괄호 그룹입니다.

## 모든 일치 항목 순회 {#iterate-all-matches}

`find_all`은 전체 입력을 즉시(eager) 스캔하여 겹치지 않는 모든 일치를 `List<Text>`로 반환합니다:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex`는 `new`, `is_match`, `find`, `find_all`, `captures`, `replace`, `replace_all`, `split`, `as_str`의 아홉 가지 메서드를 제공합니다. `find_all`과 `split`은 모두 즉시 `List<Text>`를 할당하며, `captures`는 첫 번째 일치에 대해서만 그룹을 반환합니다. 모든 일치 항목의 캡처 그룹을 추출하려면 `find_all`을 실행한 뒤 일치한 각 부분 문자열에 `captures`를 호출하십시오.

## 치환 {#replace}

`replace`는 첫 번째 일치 항목을 치환하고 `replace_all`은 겹치지 않는 모든 일치 항목을 치환합니다. 두 메서드 모두 1부터 시작하는 위치 캡처 역참조(`$1`, `$2`, ...)를 지원하는 치환용 `Text`를 받습니다:

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### 사용자 정의 치환 로직 {#custom-replacement-logic}

`Regex`는 문자열 기반 치환(`replace` 및 `replace_all`)만 제공하며, 클로저 기반 치환 콜백은 제공하지 않습니다. 일치 항목별로 계산된 치환이 필요하면 `find_all`(또는 `captures`)이 반환한 일치를 순회하며 Verum 코드로 출력 문자열을 조립하십시오.

## 분할 {#split}

`split`은 매 일치 지점마다 입력을 분할하여 `List<Text>`를 반환합니다:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## 입력 문자열 검증 {#validating-input-strings}

`Text.matches`는 정규 표현식 술어를 평가하는 대신 리터럴 `Text` 출현을 순회하며, 컴파일 시점 정제 검사는 술어 내의 임의 런타임 함수 호출을 해소하지 않습니다. 구조화된 문자열은 프로그램 경계에서 `Regex.new`로 `Regex`를 생성하고 `is_match`를 테스트하여 검증하십시오:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## 지원되는 패턴 문법과 플래그 {#supported-pattern-syntax-and-flags}

`core.text.regex_engine`의 패턴 파서는 다음을 허용합니다:

- 리터럴 및 이스케이프된 리터럴(`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- 범위와 클래스 내 이스케이프가 포함된 문자 클래스 `[a-z]` 및 부정 클래스 `[^...]`.
- ASCII 단축 클래스 `\d`, `\w`, `\s` 및 부정 클래스 `\D`, `\W`, `\S`.
- `\n`을 제외한 모든 바이트와 일치하는 `.`.
- 임의의 원자(atom)에 대한 탐욕적 수량자 `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` (캡처 그룹 포함; 마지막 반복 캡처 시맨틱 및 영너비 반복 보호 적용).
- 최상위 수준 및 그룹 내부의 선택 `|` (왼쪽 우선, leftmost-first).
- 행 앵커 `^` 및 `$`.
- 위치 캡처 그룹 `(...)`.

형식이 잘못되었거나 지원되지 않는 구문은 파싱이 중단된 바이트 오프셋을 보고하는 `Result.Err(RegexError)`를 반환합니다.

:::caution{title="인라인 플래그는 지원되지 않습니다"}

인라인 플래그 지시자(`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`)는 `Regex.new`에서 거부됩니다:

| 패턴 | 결과 |
|---|---|
| `(?i)hello` | `Result.Err` (거부됨) |
| `(?m)^start` | `Result.Err` (거부됨) |
| `(?s).` | `Result.Err` (거부됨) |
| `(?x)a b` | `Result.Err` (거부됨) |
| `(?-u)\d+` | `Result.Err` (거부됨) |
| `hello` | `Result.Ok` (일치함) |

대소문자를 구분하지 않는 매칭을 위해서는 매칭 전에 입력의 대소문자를 정규화하거나 `[Hh]ello`처럼 문자 클래스에 대안을 나열하십시오.
:::

## 유니코드 지원 {#unicode-support}

순수 Verum 정규식 엔진은 **바이트 지향적**이며 단축 클래스(`\d`, `\w`, `\s`, `\D`, `\W`, `\S`)는 **ASCII 전용**입니다. 유니코드 속성 클래스(`\p{...}`, `\P{...}`)는 `Regex.new`에서 거부되며, `.`은 `\n` 이외의 단일 바이트와 일치합니다.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

비-ASCII 매칭의 경우 명시적 리터럴을 매칭하거나 정규식 엔진을 호출하기 전에 문자를 정규화/분류하십시오.

## 비캡처 그룹 {#non-capturing-groups}

비캡처 그룹 `(?:...)`은 패턴 파서에서 거부됩니다. 캡처된 값이 필요하지 않을 때도 선택이나 수량자를 묶으려면 일반 괄호 그룹 `(...)`을 사용하십시오:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## 전후방 탐색 {#lookaround}

전방 탐색 및 후방 탐색 단언(`(?=...)`, `(?!...)`, `(?<=...)`, `(?<!...)`)은 `Regex.new`에서 거부됩니다. 주변 컨텍스트를 일치의 일부로 표현하여 내부 캡처 그룹을 추출하거나 검사를 두 개의 매칭으로 나누십시오.

## 성능 참고 사항 {#performance-notes}

- **`Regex.new`에서 한 번만 컴파일됩니다.** `Regex.new`는 패턴을 내부 `RxProg` 프로그램으로 한 번 파싱하며, 모든 메서드는 재파싱 없이 `&self.program`을 빌려 사용합니다. `Regex` 값을 한 번 생성하여 반복 검색에 재사용하십시오.
- **백트래킹 복잡도.** 이 엔진은 백트래킹 매처이므로 중첩되거나 모호한 수량자가 포함된 패턴에서 최악의 경우 지수 시간이 걸릴 수 있습니다. 신뢰할 수 없는 입력에 대해 신뢰할 수 없는 패턴이나 중첩된 수량자를 실행하지 마십시오.
- **바이트 지향 ASCII 매칭.** 단축 클래스는 ASCII 바이트 범위를 매칭합니다.
- **고정 문자열에는 리터럴 `Text` 연산을 우선 사용하십시오.** 고정된 부분 문자열이나 접두사를 확인할 때는 정규 표현식을 생성하는 것보다 `Text.contains`, `Text.starts_with`, `Text.ends_with`를 사용하는 것이 좋습니다.

## 주의 사항 {#pitfalls}

### 메타문자 이스케이프 {#metacharacter-escaping}

일반 문자열 리터럴(`"..."`) 내부에서는 백슬래시가 문자열 이스케이프 규칙을 따르므로, 정규식 이스케이프에는 백슬래시를 두 번 써야 합니다(`"\\d+"`, `"\\s+"`, `"\\."`).

### 앵커링 {#anchoring}

- `Regex.new("\\d+")`는 문자열 **어디에서든** 숫자와 일치합니다.
- `Regex.new("^\\d+$")`는 전체 문자열이 숫자로만 이루어진 경우에만 일치합니다.
- `Regex.new("^\\d+")`는 숫자가 시작 부분에 나타날 때만 일치합니다.

### 구조화된 형식 {#structured-formats}

중첩된 HTML, JSON, SQL을 정규 표현식으로 파싱하지 마십시오. 재귀적 문법에는 전용 파서나 표준 라이브러리의 구조화된 디코더를 사용하십시오.

### 탐욕적 수량자 {#greedy-quantifiers}

수량자(`*`, `+`, `?`, `{m,n}`)는 탐욕적(greedy)이므로 `"<.+>"`는 `"<a><b>"`에서 첫 번째 `<`부터 마지막 `>`까지 모두 일치시킵니다. 대신 `"<[^>]+>"`처럼 문자 클래스를 제한하십시오.

## 함께 보기 {#see-also}

- **[language/tagged-literals](/ko/docs/language/tagged-literals)** — `rx#`를 포함한 태그 리터럴의 어휘 문법.
- **[`stdlib/text`](/ko/docs/stdlib/text)** — `Text` 연산 및 `Regex`.
- **[검증](/ko/docs/cookbook/validation)** — 경계 검증 패턴.
- **[정제 패턴](/ko/docs/cookbook/refinements)** — 검증된 도메인 값을 위한 정제 타입.
