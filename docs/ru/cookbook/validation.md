---
title: "Валидация ввода с помощью типов-уточнений"
description: "Сделайте валидацию частью типа — а не разрозненной кучей if/else."
locale: "ru"
canonicalId: "cookbook/validation"
canonicalSha256: "152fa1f89c40f775"
slug: "/ru/docs/cookbook/validation"
---

# Валидация ввода с помощью типов-уточнений {#validate-input-with-refinement-types}

Валидация входных данных — типичное место, где программы обрастают шумом вида `if some_check(x) { return Error; }`. Типы-уточнения фиксируют проверку в самом типе, один раз.

### Обычная проблема {#the-usual-problem}

```verum
// Разбросано по коду, легко забыть
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... бизнес-логика смешана с валидацией
    ...
}
```

### Вариант с уточнениями {#refinement-version}

```verum
type Email is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type Age   is Int  { 0 <= self && self <= 150 };

fn register(email: Email, age: Age) -> User { ... }
```

`register` больше не может получить некорректные данные. Но где-то на границе системы вы преобразуете сырой ввод в уточнённые значения — именно там и живёт валидация, один раз.

### Граница разбора {#the-parsing-boundary}

```verum
fn parse_email(raw: &Text) -> Result<Email, ValidationError> {
    if raw.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") {
        Result.Ok(raw.to_string())        // проверка типов повышает до Email
    } else {
        Result.Err(ValidationError.InvalidEmail(raw.to_string()))
    }
}

fn parse_age(raw: &Text) -> Result<Age, ValidationError> {
    let n: Int = raw.parse_int()
        .map_err(|_| ValidationError.NotANumber(raw.to_string()))?;
    if n < 0 || n > 150 {
        Result.Err(ValidationError.AgeOutOfRange(n))
    } else {
        Result.Ok(n)
    }
}
```

Начиная с этого момента `Email` и `Age` доказаны — нижестоящий код доверяет им без повторных проверок.

### Композиция валидаций — несколько ошибок сразу {#composing-validations-multiple-errors-at-once}

```verum
type ValidationError is
    | InvalidEmail(Text)
    | NotANumber(Text)
    | AgeOutOfRange(Int)
    | MissingField(Text);

fn parse_form(raw: &Data) -> Result<Registration, List<ValidationError>> {
    let mut errors = [];
    let email = match raw.get(&"email").and_then(Data.as_text) {
        Maybe.Some(e) => parse_email(e).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("email".to_string())); Result.Err(()) }
    };
    let age = match raw.get(&"age").and_then(Data.as_text) {
        Maybe.Some(a) => parse_age(a).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("age".to_string())); Result.Err(()) }
    };

    if !errors.is_empty() { return Result.Err(errors); }
    Result.Ok(Registration {
        email: email.unwrap(),
        age:   age.unwrap(),
    })
}
```

### `@derive(Validate)` для записей {#derive-validate-for-records}

```verum
@derive(Deserialize, Validate)
type Registration is {
    @validate(email) email: Text,
    @validate(min = 0, max = 150) age: Int,
    @validate(min_length = 1) name: Text,
    @validate(url) homepage: Maybe<Text>,
};
```

Десериализация и валидация происходят за один проход при вызове `parse_json<Registration>(&raw)`.

### Уточнения, зависящие от других полей {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Уточнение уровня записи проверяется при конструировании.
```

### Когда валидация дорога {#when-validation-is-expensive}

Если `is_valid_checksum(&bytes)` работает за O(n), не помещайте её в предикат уточнения — это вынудит повторно проверять условие при каждом преобразовании. Вместо этого:

```verum
type Checksummed is Text;          // просто маркер
fn checksum(raw: &Text) -> Result<Checksummed, ChecksumError> {
    if is_valid_checksum(raw.as_bytes()) { Result.Ok(raw.to_string()) }
    else { Result.Err(ChecksumError.Invalid) }
}
```

Система типов отслеживает факт проведённой валидации без повторного запуска самой проверки.

### Смотрите также {#see-also}

- **[Паттерны уточнений](/ru/docs/cookbook/refinements)** — распространённые идиомы уточнений.
- **[Язык → типы-уточнения](/ru/docs/language/refinement-types)** — справочник синтаксиса.
- **[Верификация → отражение уточнений](/ru/docs/verification/refinement-reflection)** — когда предикату требуется отражение.
