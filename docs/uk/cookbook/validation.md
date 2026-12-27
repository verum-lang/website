---
title: Валідація вхідних даних за допомогою типів-уточнень
description: Зробіть валідацію частиною типу — а не розкиданою купою if/else.
locale: "uk"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/uk/docs/cookbook/validation"
---

# Валідація вхідних даних за допомогою типів-уточнень {#validate-input-with-refinement-types}

Валідація вхідних даних — типове місце, де програми обростають шумом
`if some_check(x) { return Error; }`. Типи-уточнення та валідовані нові
типи (newtypes) фіксують інваріант у самому типі, один раз.

## Швидкий старт {#quick-start}

Поєднайте валідований новий тип (`Email`), аплікативну перевірку межі
`Validated` та уточнений скаляр (`Age`) в автономному виконуваному прикладі:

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

Використовуйте типи-уточнення для розв'язних меж (`Age`, `NonEmptyName`),
і номінальний новий тип (newtype), коли валідація потребує зіставлення за
патерном під час виконання (`Email`):

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // конструюється лише через parse_email

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` більше не може отримати некоректні дані. На межі системи ви
перетворюєте сирі вхідні дані на уточнені та валідовані значення — саме
там валідація живе, один раз.

### Межа розбору {#the-parsing-boundary}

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
        Result.Ok(n)                      // факт гілки доводить 0 <= n && n <= 150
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

У цій точці `Email`, `Age` та `NonEmptyName` встановлені — подальший код
довіряє їм без повторної перевірки.

### Компонування валідацій — кілька помилок одразу {#composing-validations-multiple-errors-at-once}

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

### Валідація записів на межі системи {#validating-records-at-the-boundary}

Verum не надає макросу `@derive(Validate)` або узагальненого
десеріалізатора `parse_json<T>`. Розбирайте вхідні дані явно за допомогою
`core.encoding.json.parse_strict` і передавайте отриманий `JsonValue` у
свій декодер на межі системи:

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

Синтаксичні помилки (`JsonError`) залишаються відокремленими від помилок
схеми та доменної валідації (`List<ValidationError>`), а кожне поле в
`Registration` несе свій верифікований інваріант.

### Уточнення, що залежать від інших полів {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Уточнення на рівні запису верифікується при створенні.
```

При оновленні пов'язаних полів створюйте нове значення замість того, щоб
змінювати одне поле на місці, аби інваріант виконувався в кожному
спостережуваному стані.

### Коли валідація дорога {#when-validation-is-expensive}

Якщо `is_valid_checksum(&bytes)` має складність `O(n)`, не кладіть її в
предикат уточнення — це змусить виконувати повторну верифікацію під час
кожного перетворення. Натомість загорніть вміст у номінальний новий тип
(newtype), конструктор якого є єдиним способом створити таке значення:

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

Оскільки `type Checksummed is (Text);` є окремим новим типом (на відміну
від прозорого псевдоніма `type Checksummed is Text;`), система типів
гарантує, що викликачі проходять через `checksum`, без повторного запуску
перевірки.

### Дивіться також {#see-also}

- **[Патерни уточнень](/uk/docs/cookbook/refinements)** — поширені
  ідіоми уточнень.
- **[Розбір і валідація JSON](/uk/docs/cookbook/json)** — суворий розбір
  JSON і явне декодування записів.
- **[Зіставлення за регулярними виразами](/uk/docs/cookbook/regex)** —
  компіляція та зіставлення патернів із `core.text.regex`.
- **[Мова → типи-уточнення](/uk/docs/language/refinement-types)** —
  довідник синтаксису.
- **[Верифікація → рефлексія уточнень](/uk/docs/verification/refinement-reflection)**
  — коли предикату потрібна рефлексія.
