---
title: Validare l'input con i tipi di raffinamento
description: "Rendi la validazione parte del tipo — non un groviglio sparso di if/else."
locale: "it"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/it/docs/cookbook/validation"
---

# Validare l'input con i tipi di raffinamento {#validate-input-with-refinement-types}

La validazione dell'input è il punto tipico in cui i programmi accumulano
rumore `if some_check(x) { return Error; }`. I tipi di raffinamento e i newtype
validati catturano l'invariante direttamente nel tipo, una sola volta.

## Avvio rapido {#quick-start}

Combina un newtype validato (`Email`), un controllo di confine applicativo
`Validated` e uno scalare raffinato (`Age`) in un esempio eseguibile autonomo:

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

### Il problema abituale {#the-usual-problem}

```verum
// Sparso, facile da dimenticare
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... logica applicativa mescolata con la validazione
    ...
}
```

### La versione con raffinamento {#refinement-version}

Usa i tipi di raffinamento per i limiti decidibili (`Age`, `NonEmptyName`), e un
newtype nominale quando la validazione richiede pattern matching a runtime
(`Email`):

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // costruito solo tramite parse_email

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` non può più ricevere dati non validi. Al confine del sistema converti
l'input grezzo in valori raffinati e validati — è lì che vive la validazione,
una volta per tutte.

### Il confine di parsing {#the-parsing-boundary}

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
        Result.Ok(n)                      // il ramo dimostra 0 <= n && n <= 150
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

A questo punto `Email`, `Age` e `NonEmptyName` sono garantiti — il codice a
valle si fida di essi senza ricontrollarli.

### Comporre le validazioni — più errori alla volta {#composing-validations-multiple-errors-at-once}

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

### Validare i record al confine {#validating-records-at-the-boundary}

Verum non fornisce una macro `@derive(Validate)` né un deserializzatore
generico `parse_json<T>`. Analizza il payload serializzato in modo esplicito con
`core.encoding.json.parse_strict` e passa il `JsonValue` al tuo decodificatore
di confine:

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

Gli errori di sintassi (`JsonError`) restano separati dagli errori di schema e
di validazione di dominio (`List<ValidationError>`), e ogni campo in
`Registration` porta con sé il proprio invariante verificato.

### Raffinamenti che dipendono da altri campi {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Il raffinamento a livello di record viene verificato alla costruzione.
```

Costruisci un nuovo valore quando aggiorni campi accoppiati invece di mutare un
singolo campo sul posto, così che l'invariante valga in ogni stato osservabile.

### Quando la validazione è costosa {#when-validation-is-expensive}

Se `is_valid_checksum(&bytes)` è `O(n)`, non inserirlo in un predicato di
raffinamento — ciò imporrebbe una nuova verifica a ogni conversione. Avvolgi
invece il payload in un newtype nominale il cui costruttore sia l'unico modo
per produrlo:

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

Poiché `type Checksummed is (Text);` è un newtype distinto (a differenza di un
alias trasparente `type Checksummed is Text;`), il sistema di tipi garantisce
che i chiamanti passino attraverso `checksum` senza rieseguire il controllo.

### Vedi anche {#see-also}

- **[Pattern di raffinamento](/it/docs/cookbook/refinements)** — idiomi comuni
  per i raffinamenti.
- **[Analisi e validazione JSON](/it/docs/cookbook/json)** — parsing JSON
  rigoroso e decodifica esplicita di record.
- **[Espressioni regolari](/it/docs/cookbook/regex)** — compilazione e
  corrispondenza di pattern con `core.text.regex`.
- **[Linguaggio → Tipi di raffinamento](/it/docs/language/refinement-types)** —
  riferimento sintattico.
- **[Verifica → Riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)**
  — quando un predicato richiede riflessione.
