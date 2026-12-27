---
title: Validate input with refinement types
description: Make validation part of the type — not a scattered bundle of if/else.
---

# Validate input with refinement types

Input validation is the typical place where programs accrete
`if some_check(x) { return Error; }` noise. Refinement types and
validated newtypes capture the invariant in the type itself, once.

## Quick Start {#quick-start}

Combine a validated newtype (`Email`), an applicative `Validated` boundary
check, and a refined scalar (`Age`) in a self-contained runnable example:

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

### The usual problem

```verum
// Scattered, easy to forget
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... business logic mixed with validation
    ...
}
```

### Refinement version

Use refinement types for decidable bounds (`Age`, `NonEmptyName`), and
a nominal newtype when validation requires runtime pattern matching
(`Email`):

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // constructed only via parse_email

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` can no longer receive invalid data. At the system boundary
you convert raw input into refined and validated values — that's where
validation lives, once.

### The parsing boundary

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
        Result.Ok(n)                      // branch fact proves 0 <= n && n <= 150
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

At this point `Email`, `Age`, and `NonEmptyName` are established —
downstream code trusts them without re-checking.

### Composing validations — multiple errors at once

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

### Validating records at the boundary

Verum does not provide a `@derive(Validate)` macro or a generic
`parse_json<T>` deserializer. Parse the wire payload explicitly with
`core.encoding.json.parse_strict` and feed the `JsonValue` into your
boundary decoder:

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

Syntax errors (`JsonError`) stay separate from schema and domain
validation errors (`List<ValidationError>`), and every field in
`Registration` carries its verified invariant.

### Refinements that depend on other fields

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// The record-level refinement is verified at construction.
```

Construct a fresh value when updating coupled fields rather than
mutating one field in place, so the invariant holds across every
observable state.

### When validation is expensive

If `is_valid_checksum(&bytes)` is `O(n)`, don't put it in a refinement
predicate — that forces re-verification at every conversion. Instead,
wrap the payload in a nominal newtype whose constructor is the only way
to produce it:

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

Because `type Checksummed is (Text);` is a distinct newtype (unlike a
transparent alias `type Checksummed is Text;`), the type system enforces
that callers pass through `checksum` without re-running the check.

### See also

- **[Refinement patterns](/docs/cookbook/refinements)** — common
  refinement idioms.
- **[Parse and validate JSON](/docs/cookbook/json)** — strict JSON
  parsing and explicit record decoding.
- **[Regular-expression matching](/docs/cookbook/regex)** — compiling
  and matching patterns with `core.text.regex`.
- **[Language → refinement types](/docs/language/refinement-types)** —
  syntax reference.
- **[Verification → refinement reflection](/docs/verification/refinement-reflection)**
  — when a predicate needs reflection.
