---
title: Walidacja danych wejściowych za pomocą typów uściślających
description: "Uczyń walidację częścią typu — zamiast rozproszonego zbioru instrukcji if/else."
locale: "pl"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/pl/docs/cookbook/validation"
---

# Walidacja danych wejściowych za pomocą typów uściślających {#validate-input-with-refinement-types}

Walidacja danych wejściowych to typowe miejsce, w którym programy
obrastają szumem w rodzaju `if some_check(x) { return Error; }`. Typy
uściślające i zwalidowane nowe typy (newtypes) zapisują niezmiennik
bezpośrednio w samym typie — raz i na stałe.

## Szybki start {#quick-start}

Połącz zwalidowany nowy typ (`Email`), aplikatywną kontrolę graniczną
`Validated` oraz skalar z uściśleniem (`Age`) w samodzielnym, uruchamialnym
przykładzie:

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

### Zwykły problem {#the-usual-problem}

```verum
// Rozproszone, łatwo o nich zapomnieć
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... logika biznesowa wymieszana z walidacją
    ...
}
```

### Wersja z uściśleniami {#refinement-version}

Użyj typów uściślających dla rozstrzygalnych granic (`Age`, `NonEmptyName`),
a nominalnego typu newtype, gdy walidacja wymaga dopasowywania wzorca w
czasie wykonania (`Email`):

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // konstruowany wyłącznie przez parse_email

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

Funkcja `register` nie może już otrzymać nieprawidłowych danych. Na granicy
systemu konwertujesz surowe dane wejściowe na wartości uściślone i
zwalidowane — tam właśnie żyje walidacja, dokładnie w jednym miejscu.

### Granica parsowania {#the-parsing-boundary}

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
        Result.Ok(n)                      // gałąź dowodzi, że 0 <= n && n <= 150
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

W tym punkcie `Email`, `Age` i `NonEmptyName` są już ustanowione — dalszy
kod ufa im bez ponownego sprawdzania.

### Składanie walidacji — wiele błędów naraz {#composing-validations-multiple-errors-at-once}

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

### Walidacja rekordów na granicy systemu {#validating-records-at-the-boundary}

Verum nie dostarcza makra `@derive(Validate)` ani generycznego
deserializatora `parse_json<T>`. Sparsuj ładunek sieciowy jawnie za pomocą
`core.encoding.json.parse_strict` i przekaż wynikowy `JsonValue` do
swojego dekodera granicznego:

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

Błędy składniowe (`JsonError`) pozostają oddzielone od błędów walidacji
schematu i domeny (`List<ValidationError>`), a każde pole w `Registration`
niesie swój zweryfikowany niezmiennik.

### Uściślenia zależne od innych pól {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Uściślenie na poziomie rekordu jest weryfikowane przy konstrukcji.
```

Podczas aktualizacji powiązanych pól konstruuj nową wartość zamiast
mutować jedno pole w miejscu, aby niezmiennik był zachowany w każdym
obserwowalnym stanie.

### Gdy walidacja jest kosztowna {#when-validation-is-expensive}

Jeśli `is_valid_checksum(&bytes)` ma złożoność `O(n)`, nie umieszczaj jej
w predykacie typu uściślającego — wymusiłoby to ponowną weryfikację przy
każdej konwersji. Zamiast tego opakuj dane w nominalny typ newtype, którego
konstruktor jest jedynym sposobem na wytworzenie takiej wartości:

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

Ponieważ `type Checksummed is (Text);` jest odrębnym nowym typem (w
przeciwieństwie do przezroczystego aliasu `type Checksummed is Text;`),
system typów wymusza, aby wywołujący przechodzili przez `checksum` bez
ponownego uruchamiania sprawdzenia.

### Zobacz także {#see-also}

- **[Wzorce uściśleń](/pl/docs/cookbook/refinements)** — popularne idiomy
  użycia typów uściślających.
- **[Parsowanie i walidacja JSON](/pl/docs/cookbook/json)** — ścisłe
  parsowanie JSON oraz jawne dekodowanie rekordów.
- **[Dopasowywanie wyrażeń regularnych](/pl/docs/cookbook/regex)** —
  kompilacja i dopasowywanie wzorców za pomocą `core.text.regex`.
- **[Język → typy uściślające](/pl/docs/language/refinement-types)** —
  dokumentacja składni.
- **[Weryfikacja → refleksja uściśleń](/pl/docs/verification/refinement-reflection)**
  — kiedy predykat wymaga refleksji.
