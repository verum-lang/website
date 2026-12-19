---
title: Валідація вхідних даних за допомогою типів-уточнень
description: Зробіть валідацію частиною типу — а не розкиданою купою if/else.
locale: "uk"
canonicalId: "cookbook/validation"
canonicalSha256: "152fa1f89c40f775"
slug: "/uk/docs/cookbook/validation"
---

# Валідація вхідних даних за допомогою типів-уточнень {#validate-input-with-refinement-types}

Валідація вхідних даних — типове місце, де програми обростають шумом
`if some_check(x) { return Error; }`. Типи-уточнення фіксують
перевірку в самому типі, один раз.

### Звичайна проблема {#the-usual-problem}

```verum
// Розкидано, легко забути
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... бізнес-логіка змішана з валідацією
    ...
}
```

### Варіант із типами-уточненнями {#refinement-version}

```verum
type Email is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type Age   is Int  { 0 <= self && self <= 150 };

fn register(email: Email, age: Age) -> User { ... }
```

`register` більше не може отримати некоректні дані. Але десь на
межі системи ви перетворюєте сирі вхідні дані на уточнені значення — саме
там валідація живе, один раз.

### Межа розбору {#the-parsing-boundary}

```verum
fn parse_email(raw: &Text) -> Result<Email, ValidationError> {
    if raw.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") {
        Result.Ok(raw.to_string())        // перевірка типів підвищує до Email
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

У цій точці `Email` і `Age` доведені — подальший код довіряє
їм без повторної перевірки.

### Компонування валідацій — кілька помилок одразу {#composing-validations-multiple-errors-at-once}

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

### `@derive(Validate)` для записів {#derive-validate-for-records}

```verum
@derive(Deserialize, Validate)
type Registration is {
    @validate(email) email: Text,
    @validate(min = 0, max = 150) age: Int,
    @validate(min_length = 1) name: Text,
    @validate(url) homepage: Maybe<Text>,
};
```

Десеріалізація + валідація відбуваються за один прохід, коли ви викликаєте
`parse_json<Registration>(&raw)`.

### Уточнення, що залежать від інших полів {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Уточнення на рівні запису верифікується при створенні.
```

### Коли валідація дорога {#when-validation-is-expensive}

Якщо `is_valid_checksum(&bytes)` має складність O(n), не кладіть її в предикат
уточнення — це змусить виконувати повторну верифікацію під час кожного перетворення. Натомість:

```verum
type Checksummed is Text;          // просто маркер
fn checksum(raw: &Text) -> Result<Checksummed, ChecksumError> {
    if is_valid_checksum(raw.as_bytes()) { Result.Ok(raw.to_string()) }
    else { Result.Err(ChecksumError.Invalid) }
}
```

Система типів відстежує, що ми виконали валідацію, без повторного запуску
перевірки.

### Дивіться також {#see-also}

- **[Патерни уточнень](/uk/docs/cookbook/refinements)** — поширені
  ідіоми уточнень.
- **[Мова → типи-уточнення](/uk/docs/language/refinement-types)** —
  довідник синтаксису.
- **[Верифікація → рефлексія уточнень](/uk/docs/verification/refinement-reflection)**
  — коли предикату потрібна рефлексія.
