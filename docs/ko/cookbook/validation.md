---
title: 정제 타입으로 입력 검증하기
description: 흩어진 if/else 묶음 대신 검증을 타입의 일부로 만듭니다.
locale: "ko"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/ko/docs/cookbook/validation"
---

# 정제 타입으로 입력 검증하기 {#validate-input-with-refinement-types}

입력 검증은 프로그램에 `if some_check(x) { return Error; }` 같은 잡음이
쌓이기 가장 쉬운 곳입니다. 정제 타입과 검증된 뉴타입(newtype)은 불변식을
타입 자체에 단 한 번만 포착합니다.

## 빠른 시작 {#quick-start}

검증된 뉴타입(`Email`), 적용형 `Validated` 경계 검사, 그리고 정제된 스칼라(`Age`)를 하나의 독립 실행 가능한 예제에서 결합합니다:

```verum
mount core.base.result.{Validated};

type Age is Int { 0 <= self && self <= 150 };
type Email is (Text);

fn parse_email(raw: Text) -> Result<Email, Text> {
    if raw.contains(&"@") && raw.len() >= 3 {
        Result.Ok(Email(raw))
    } else {
        Result.Err("invalid email")
    }
}

fn check_age_bounds(n: Int) -> Validated<Text, Int> {
    if 0 <= n && n <= 150 {
        Validated.Valid(n)
    } else {
        Validated.Invalid(List.from(["age must be in 0..=150"]))
    }
}

fn years_to_century(age: Age) -> Int {
    100 - age
}

fn main() {
    let email = parse_email("ada@verum-lang.org").unwrap();
    assert_eq(email.0, "ada@verum-lang.org");
    assert(parse_email("invalid").is_err());

    let valid_age: Age = 32;
    assert_eq(years_to_century(valid_age), 68);
    assert(check_age_bounds(32).is_valid());
    assert(check_age_bounds(200).is_invalid());
    print(f"validation ok: {email.0}, remaining={years_to_century(valid_age)}");
}
```

### 흔한 문제 {#the-usual-problem}

```verum
// 흩어져 있어 잊어버리기 쉬움
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... 검증과 뒤섞인 비즈니스 로직
    ...
}
```

### 정제 타입 버전 {#refinement-version}

결정 가능한 경계(`Age`, `NonEmptyName`)에는 정제 타입을 사용하고, 검증에
런타임 패턴 매칭이 필요한 경우(`Email`)에는 명목적 뉴타입(nominal newtype)을
사용합니다.

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // parse_email을 통해서만 생성됨

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

이제 `register`는 유효하지 않은 데이터를 아예 받을 수 없습니다. 시스템
경계에서 원시 입력을 정제되고 검증된 값으로 변환하기만 하면, 검증은 그 한
곳에만 존재하게 됩니다.

### 파싱 경계 {#the-parsing-boundary}

```verum
mount core.text.regex.{Regex};

fn parse_email(raw: &Text) -> Result<Email, ValidationError> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Result.Ok(Email(raw.clone()))
    } else {
        Result.Err(ValidationError.InvalidEmail(raw.clone()))
    }
}

fn parse_age(raw: &Text) -> Result<Age, ValidationError> {
    let n: Int = raw.parse_int()
        .map_err(|_| ValidationError.NotANumber(raw.clone()))?;
    if n < 0 || n > 150 {
        Result.Err(ValidationError.AgeOutOfRange(n))
    } else {
        Result.Ok(n)                      // 분기 사실이 0 <= n && n <= 150을 증명함
    }
}

fn parse_name(raw: &Text) -> Result<NonEmptyName, ValidationError> {
    if raw.len() > 0 {
        Result.Ok(raw.clone())
    } else {
        Result.Err(ValidationError.EmptyField("name"))
    }
}
```

이 시점에서 `Email`, `Age`, `NonEmptyName`은 이미 확립되었으므로 하위 코드는
다시 검사하지 않고도 이 값들을 신뢰할 수 있습니다.

### 검증 조합 — 한 번에 여러 오류 수집하기 {#composing-validations-multiple-errors-at-once}

```verum
mount core.encoding.json.{JsonValue};

type ValidationError is
    | InvalidEmail(Text)
    | NotANumber(Text)
    | AgeOutOfRange(Int)
    | EmptyField(Text)
    | MissingField(Text)
    | ExpectedObject;

type Registration is {
    email: Email,
    age:   Age,
    name:  NonEmptyName,
};

fn parse_form(raw: &JsonValue) -> Result<Registration, List<ValidationError>> {
    let fields = match raw.as_object() {
        Maybe.Some(obj) => obj,
        Maybe.None      => return Result.Err([ValidationError.ExpectedObject]),
    };

    let mut errors: List<ValidationError> = List.new();

    let email = match fields.get("email").and_then(|v| v.as_string()) {
        Maybe.Some(e) => parse_email(&e).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("email")); Result.Err(()) }
    };
    let age = match fields.get("age").and_then(|v| v.as_string()) {
        Maybe.Some(a) => parse_age(&a).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("age")); Result.Err(()) }
    };
    let name = match fields.get("name").and_then(|v| v.as_string()) {
        Maybe.Some(n) => parse_name(&n).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("name")); Result.Err(()) }
    };

    if !errors.is_empty() { return Result.Err(errors); }
    Result.Ok(Registration {
        email: email.unwrap(),
        age:   age.unwrap(),
        name:  name.unwrap(),
    })
}
```

### 경계에서 레코드 검증하기 {#validating-records-at-the-boundary}

Verum은 `@derive(Validate)` 매크로나 제네릭 `parse_json<T>` 역직렬화기를
제공하지 않습니다. `core.encoding.json.parse_strict`로 전송 페이로드를
명시적으로 파싱하고 그 `JsonValue`를 경계 디코더에 전달하십시오.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type DecodeError is
    | Syntax(JsonError)
    | Invalid(List<ValidationError>);

fn decode_registration(raw: &Text) -> Result<Registration, DecodeError> {
    let doc = parse_strict(raw, 64 * 1024).map_err(DecodeError.Syntax)?;
    parse_form(&doc).map_err(DecodeError.Invalid)
}
```

구문 오류(`JsonError`)는 스키마 및 도메인 검증 오류(`List<ValidationError>`)와
분리되어 유지되며, `Registration`의 모든 필드는 검증된 불변식을 지닙니다.

### 다른 필드에 의존하는 정제 {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// 레코드 수준 정제는 생성 시점에 검증됩니다.
```

서로 맞물린 필드를 갱신할 때는 한 필드를 제자리에서 변이(mutate)하는 대신
새 값을 생성하여, 관찰 가능한 모든 상태에서 불변식이 유지되도록 하십시오.

### 검증 비용이 큰 경우 {#when-validation-is-expensive}

`is_valid_checksum(&bytes)`가 `O(n)`이라면 정제 술어에 넣지 마십시오 —
그렇지 않으면 변환이 일어날 때마다 재검증이 강제됩니다. 대신 해당 페이로드를
생성자만이 만들어 낼 수 있는 명목적 뉴타입으로 감싸십시오.

```verum
type Checksummed is (Text);

implement Checksummed {
    public fn as_text(&self) -> &Text { &self.0 }
}

fn checksum(raw: &Text) -> Result<Checksummed, ChecksumError> {
    if is_valid_checksum(raw.as_bytes()) {
        Result.Ok(Checksummed(raw.clone()))
    } else {
        Result.Err(ChecksumError.Invalid)
    }
}
```

`type Checksummed is (Text);`는 투명한 별칭(`type Checksummed is Text;`)과
달리 구별되는 뉴타입이므로, 타입 시스템은 검사를 다시 실행하지 않고도
호출자가 반드시 `checksum`을 거치도록 강제합니다.

### 관련 문서 {#see-also}

- **[정제 패턴](/ko/docs/cookbook/refinements)** — 자주 쓰이는 정제 관용구.
- **[JSON 파싱 및 검증](/ko/docs/cookbook/json)** — 엄격한 JSON 파싱과
  명시적 레코드 디코딩.
- **[정규 표현식 매칭](/ko/docs/cookbook/regex)** — `core.text.regex`로
  패턴 컴파일 및 매칭하기.
- **[언어 → 정제 타입](/ko/docs/language/refinement-types)** — 문법 레퍼런스.
- **[검증 → 정제 리플렉션](/ko/docs/verification/refinement-reflection)** —
  술어에 리플렉션이 필요한 경우.
