---
title: Eingaben mit Verfeinerungstypen validieren
description: Validierung zum Teil des Typs machen — kein verstreutes Bündel von if/else-Abfragen.
locale: "de"
canonicalId: "cookbook/validation"
canonicalSha256: "152fa1f89c40f775"
slug: "/de/docs/cookbook/validation"
---

# Eingaben mit Verfeinerungstypen validieren {#validate-input-with-refinement-types}

Eingabevalidierung ist die typische Stelle, an der Programme
`if some_check(x) { return Error; }`-Rauschen ansammeln. Verfeinerungstypen
erfassen die Prüfung direkt im Typ — einmalig.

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

```verum
type Email is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type Age   is Int  { 0 <= self && self <= 150 };

fn register(email: Email, age: Age) -> User { ... }
```

`register` kann keine ungültigen Daten mehr empfangen. Irgendwo an der
Systemgrenze konvertieren Sie jedoch Roheingaben in verfeinerte Werte —
genau dort lebt die Validierung, einmalig.

### Die Parsing-Grenze {#the-parsing-boundary}

```verum
fn parse_email(raw: &Text) -> Result<Email, ValidationError> {
    if raw.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") {
        Result.Ok(raw.to_string())        // Typprüfung stuft zu Email hoch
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

Ab diesem Punkt sind `Email` und `Age` bewiesen — nachgelagerter Code
vertraut ihnen ohne erneute Prüfung.

### Validierungen zusammensetzen — mehrere Fehler auf einmal {#composing-validations-multiple-errors-at-once}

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

### `@derive(Validate)` für Records {#derive-validate-for-records}

```verum
@derive(Deserialize, Validate)
type Registration is {
    @validate(email) email: Text,
    @validate(min = 0, max = 150) age: Int,
    @validate(min_length = 1) name: Text,
    @validate(url) homepage: Maybe<Text>,
};
```

Deserialisierung + Validierung erfolgen in einem Durchgang, wenn Sie
`parse_json<Registration>(&raw)` aufrufen.

### Verfeinerungen, die von anderen Feldern abhängen {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Die Verfeinerung auf Record-Ebene wird bei der Konstruktion verifiziert.
```

### Wenn Validierung teuer ist {#when-validation-is-expensive}

Wenn `is_valid_checksum(&bytes)` eine Laufzeit von O(n) hat, legen Sie es
nicht in ein Verfeinerungsprädikat — das erzwingt eine erneute Verifikation
bei jeder Konvertierung. Stattdessen:

```verum
type Checksummed is Text;          // nur ein Marker
fn checksum(raw: &Text) -> Result<Checksummed, ChecksumError> {
    if is_valid_checksum(raw.as_bytes()) { Result.Ok(raw.to_string()) }
    else { Result.Err(ChecksumError.Invalid) }
}
```

Das Typsystem verfolgt, dass wir validiert haben, ohne die Prüfung erneut
auszuführen.

### Siehe auch {#see-also}

- **[Verfeinerungsmuster](/de/docs/cookbook/refinements)** — häufige
  Verfeinerungsidiome.
- **[Sprache → Verfeinerungstypen](/de/docs/language/refinement-types)** —
  Syntaxreferenz.
- **[Verifikation → Verfeinerungsreflektion](/de/docs/verification/refinement-reflection)**
  — wann ein Prädikat Reflektion benötigt.
