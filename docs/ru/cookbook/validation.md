---
title: "Валидация ввода с помощью типов-уточнений"
description: "Сделайте валидацию частью типа — а не разрозненной кучей if/else."
locale: "ru"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/ru/docs/cookbook/validation"
---

# Валидация ввода с помощью типов-уточнений {#validate-input-with-refinement-types}

Валидация входных данных — типичное место, где программы обрастают шумом вида
`if some_check(x) { return Error; }`. Типы-уточнения и проверенные ньютайпы
фиксируют инвариант в самом типе, один раз.

## Быстрый старт {#quick-start}

Объедините проверенный ньютайп (`Email`), аппликативную граничную проверку
`Validated` и уточнённый скаляр (`Age`) в автономном исполняемом примере:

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

Используйте типы-уточнения для разрешимых границ (`Age`, `NonEmptyName`) и
номинальный ньютайп там, где валидация требует сопоставления с шаблоном во
время выполнения (`Email`):

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // создаётся только через parse_email

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` больше не может получить некорректные данные. На границе системы вы
преобразуете сырой ввод в уточнённые и проверенные значения — именно там и
живёт валидация, один раз.

### Граница разбора {#the-parsing-boundary}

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
        Result.Ok(n)                      // факт ветки доказывает 0 <= n && n <= 150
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

Начиная с этого момента `Email`, `Age` и `NonEmptyName` гарантированы —
нижестоящий код доверяет им без повторных проверок.

### Композиция валидаций — несколько ошибок сразу {#composing-validations-multiple-errors-at-once}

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

### Валидация записей на границе системы {#validating-records-at-the-boundary}

В Verum нет макроса `@derive(Validate)` и обобщённого десериализатора
`parse_json<T>`. Разбирайте входные данные явно с помощью
`core.encoding.json.parse_strict` и передавайте `JsonValue` в ваш граничный
декодер:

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

Синтаксические ошибки (`JsonError`) остаются отделёнными от ошибок схемы и
доменной валидации (`List<ValidationError>`), а каждое поле `Registration` несёт
свой проверенный инвариант.

### Уточнения, зависящие от других полей {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Уточнение уровня записи проверяется при конструировании.
```

При обновлении связанных полей конструируйте новое значение, а не мутируйте одно
поле на месте, чтобы инвариант сохранялся в каждом наблюдаемом состоянии.

### Когда валидация дорога {#when-validation-is-expensive}

Если `is_valid_checksum(&bytes)` работает за `O(n)`, не помещайте её в предикат
уточнения — это вынудит повторно проверять условие при каждом преобразовании.
Вместо этого оберните данные в номинальный ньютайп, конструктор которого является
единственным способом его создать:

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

Поскольку `type Checksummed is (Text);` — это отдельный ньютайп (в отличие от
прозрачного псевдонима `type Checksummed is Text;`), система типов гарантирует,
что вызывающий код проходит через `checksum`, не запуская проверку повторно.

### Смотрите также {#see-also}

- **[Паттерны уточнений](/ru/docs/cookbook/refinements)** — распространённые
  идиомы уточнений.
- **[Разбор и валидация JSON](/ru/docs/cookbook/json)** — строгий разбор JSON и
  явное декодирование записей.
- **[Сопоставление с регулярными выражениями](/ru/docs/cookbook/regex)** —
  компиляция и сопоставление шаблонов с помощью `core.text.regex`.
- **[Язык → типы-уточнения](/ru/docs/language/refinement-types)** — справочник
  синтаксиса.
- **[Верификация → отражение уточнений](/ru/docs/verification/refinement-reflection)**
  — когда предикату требуется отражение.
