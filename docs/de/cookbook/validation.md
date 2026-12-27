---
title: Eingaben mit Verfeinerungstypen validieren
description: Validierung zum Teil des Typs machen — kein verstreutes Bündel von if/else-Abfragen.
locale: "de"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/de/docs/cookbook/validation"
---

# Eingaben mit Verfeinerungstypen validieren {#validate-input-with-refinement-types}

Eingabevalidierung ist die typische Stelle, an der Programme
`if some_check(x) { return Error; }`-Rauschen ansammeln. Verfeinerungstypen
und validierte Newtypes erfassen die Invariante direkt im Typ — einmalig.

## Schnellstart {#quick-start}

Kombinieren Sie ein validiertes Newtype (`Email`), eine applikative
`Validated`-Grenzprüfung und einen verfeinerten Skalar (`Age`) in einem
eigenständigen, lauffähigen Beispiel:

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

### Das übliche Problem {#the-usual-problem}

```verum
// Verstreut, leicht zu vergessen
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... Geschäftslogik vermischt mit Validierung
    ...
}
```

### Verfeinerungs-Variante {#refinement-version}

Verwenden Sie Verfeinerungstypen für entscheidbare Grenzen (`Age`,
`NonEmptyName`) und ein nominales Newtype, wenn die Validierung
Laufzeit-Musterabgleich erfordert (`Email`):

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // wird nur über parse_email konstruiert

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` kann keine ungültigen Daten mehr empfangen. An der Systemgrenze
konvertieren Sie Roheingaben in verfeinerte und validierte Werte — genau
dort lebt die Validierung, einmalig.

### Die Parsing-Grenze {#the-parsing-boundary}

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
        Result.Ok(n)                      // Zweigbedingung beweist 0 <= n && n <= 150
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

Ab diesem Punkt sind `Email`, `Age` und `NonEmptyName` gesichert —
nachgelagerter Code vertraut ihnen ohne erneute Prüfung.

### Validierungen zusammensetzen — mehrere Fehler auf einmal {#composing-validations-multiple-errors-at-once}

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

### Records an der Grenze validieren {#validating-records-at-the-boundary}

Verum bietet weder ein `@derive(Validate)`-Makro noch einen generischen
Deserialisierer `parse_json<T>`. Parsen Sie die Eingabe explizit mit
`core.encoding.json.parse_strict` und übergeben Sie das `JsonValue` an
Ihren Grenz-Dekodierer:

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

Syntaxfehler (`JsonError`) bleiben von Schema- und
Domänenvalidierungsfehlern (`List<ValidationError>`) getrennt, und jedes
Feld in `Registration` trägt seine verifizierte Invariante.

### Verfeinerungen, die von anderen Feldern abhängen {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Die Verfeinerung auf Record-Ebene wird bei der Konstruktion verifiziert.
```

Konstruieren Sie bei der Aktualisierung gekoppelter Felder einen neuen
Wert, statt ein einzelnes Feld direkt zu mutieren, damit die Invariante
über jeden beobachtbaren Zustand hinweg gilt.

### Wenn Validierung teuer ist {#when-validation-is-expensive}

Wenn `is_valid_checksum(&bytes)` eine Laufzeit von `O(n)` hat, legen Sie
es nicht in ein Verfeinerungsprädikat — das erzwingt eine erneute
Verifikation bei jeder Konvertierung. Kapseln Sie stattdessen die Nutzlast
in einem nominalen Newtype, dessen Konstruktor der einzige Weg ist, es zu
erzeugen:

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

Da `type Checksummed is (Text);` ein eigenständiger Newtype ist (anders
als ein transparenter Alias `type Checksummed is Text;`), erzwingt das
Typsystem, dass Aufrufer `checksum` durchlaufen, ohne die Prüfung erneut
auszuführen.

### Siehe auch {#see-also}

- **[Verfeinerungsmuster](/de/docs/cookbook/refinements)** — häufige
  Verfeinerungsidiome.
- **[JSON parsen und validieren](/de/docs/cookbook/json)** — striktes
  JSON-Parsen und explizites Dekodieren von Records.
- **[Abgleich regulärer Ausdrücke](/de/docs/cookbook/regex)** — Kompilieren
  und Abgleichen von Mustern mit `core.text.regex`.
- **[Sprache → Verfeinerungstypen](/de/docs/language/refinement-types)** —
  Syntaxreferenz.
- **[Verifikation → Verfeinerungsreflexion](/de/docs/verification/refinement-reflection)**
  — wann ein Prädikat Reflexion benötigt.
