---
title: "Validar entradas con tipos de refinamiento"
description: "Haz que la validación forme parte del tipo, no un conjunto disperso de if/else."
locale: "es"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/es/docs/cookbook/validation"
---

# Validar entradas con tipos de refinamiento {#validate-input-with-refinement-types}

La validación de entradas es el lugar típico donde los programas acumulan
ruido de `if some_check(x) { return Error; }`. Los tipos de refinamiento y
los *newtypes* validados capturan el invariante en el propio tipo, una sola vez.

## Inicio rápido {#quick-start}

Combina un *newtype* validado (`Email`), una comprobación aplicativa `Validated`
en la frontera y un escalar refinado (`Age`) en un ejemplo ejecutable autónomo:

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

### El problema habitual {#the-usual-problem}

```verum
// Disperso, fácil de olvidar
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... lógica de negocio mezclada con validación
    ...
}
```

### Versión con refinamientos {#refinement-version}

Usa tipos de refinamiento para cotas decidibles (`Age`, `NonEmptyName`), y
un *newtype* nominal cuando la validación requiera coincidencia de patrones
en tiempo de ejecución (`Email`):

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // construido solo mediante parse_email

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` ya no puede recibir datos inválidos. En la frontera del sistema
conviertes la entrada cruda en valores refinados y validados: ahí es donde
vive la validación, una sola vez.

### La frontera de análisis {#the-parsing-boundary}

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
        Result.Ok(n)                      // el hecho de la rama demuestra 0 <= n && n <= 150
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

Llegados a este punto `Email`, `Age` y `NonEmptyName` quedan establecidos:
el código posterior confía en ellos sin volver a comprobarlos.

### Componer validaciones: múltiples errores a la vez {#composing-validations-multiple-errors-at-once}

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

### Validar registros en la frontera {#validating-records-at-the-boundary}

Verum no proporciona una macro `@derive(Validate)` ni un deserializador
genérico `parse_json<T>`. Analiza la carga útil de red explícitamente con
`core.encoding.json.parse_strict` y pasa el `JsonValue` a tu decodificador
de frontera:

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

Los errores de sintaxis (`JsonError`) permanecen separados de los errores
de esquema y validación de dominio (`List<ValidationError>`), y cada campo
de `Registration` conserva su invariante verificado.

### Refinamientos que dependen de otros campos {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// El refinamiento a nivel de registro se verifica al construirse.
```

Construye un valor nuevo al actualizar campos acoplados en lugar de mutar
un campo en el sitio, de modo que el invariante se cumpla en todos los
estados observables.

### Cuando la validación es costosa {#when-validation-is-expensive}

Si `is_valid_checksum(&bytes)` es `O(n)`, no la pongas en un predicado de
refinamiento: eso obliga a reverificar en cada conversión. En su lugar,
envuelve la carga útil en un *newtype* nominal cuyo constructor sea la única
forma de producirla:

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

Dado que `type Checksummed is (Text);` es un *newtype* distinto (a diferencia
de un alias transparente `type Checksummed is Text;`), el sistema de tipos
garantiza que quienes llaman pasen por `checksum` sin volver a ejecutar la
comprobación.

### Véase también {#see-also}

- **[Patrones de refinamiento](/es/docs/cookbook/refinements)** — modismos
  habituales de refinamiento.
- **[Analizar y validar JSON](/es/docs/cookbook/json)** — análisis JSON
  estricto y decodificación explícita de registros.
- **[Coincidencia con expresiones regulares](/es/docs/cookbook/regex)** —
  compilación y coincidencia de patrones con `core.text.regex`.
- **[Lenguaje → tipos de refinamiento](/es/docs/language/refinement-types)** —
  referencia de sintaxis.
- **[Verificación → reflexión de refinamientos](/es/docs/verification/refinement-reflection)**
  — cuándo un predicado necesita reflexión.
