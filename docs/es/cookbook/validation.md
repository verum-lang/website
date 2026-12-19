---
title: "Validar entradas con tipos de refinamiento"
description: "Haz que la validación forme parte del tipo, no un conjunto disperso de if/else."
locale: "es"
canonicalId: "cookbook/validation"
canonicalSha256: "152fa1f89c40f775"
slug: "/es/docs/cookbook/validation"
---

# Validar entradas con tipos de refinamiento {#validate-input-with-refinement-types}

La validación de entradas es el lugar típico donde los programas acumulan
ruido de `if some_check(x) { return Error; }`. Los tipos de refinamiento
capturan la comprobación en el propio tipo, una sola vez.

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

```verum
type Email is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type Age   is Int  { 0 <= self && self <= 150 };

fn register(email: Email, age: Age) -> User { ... }
```

`register` ya no puede recibir datos inválidos. Pero en algún punto de la
frontera del sistema conviertes la entrada cruda en valores refinados: ahí es
donde vive la validación, una sola vez.

### La frontera de análisis {#the-parsing-boundary}

```verum
fn parse_email(raw: &Text) -> Result<Email, ValidationError> {
    if raw.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") {
        Result.Ok(raw.to_string())        // la comprobación de tipos promueve a Email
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

Llegados a este punto `Email` y `Age` están demostrados: el código posterior
confía en ellos sin volver a comprobarlos.

### Componer validaciones: múltiples errores a la vez {#composing-validations-multiple-errors-at-once}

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

### `@derive(Validate)` para registros {#derive-validate-for-records}

```verum
@derive(Deserialize, Validate)
type Registration is {
    @validate(email) email: Text,
    @validate(min = 0, max = 150) age: Int,
    @validate(min_length = 1) name: Text,
    @validate(url) homepage: Maybe<Text>,
};
```

La deserialización y la validación ocurren en una sola pasada cuando llamas a
`parse_json<Registration>(&raw)`.

### Refinamientos que dependen de otros campos {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// El refinamiento a nivel de registro se verifica al construirse.
```

### Cuando la validación es costosa {#when-validation-is-expensive}

Si `is_valid_checksum(&bytes)` es O(n), no la pongas en un predicado de
refinamiento: eso obliga a reverificar en cada conversión. En su lugar:

```verum
type Checksummed is Text;          // solo un marcador
fn checksum(raw: &Text) -> Result<Checksummed, ChecksumError> {
    if is_valid_checksum(raw.as_bytes()) { Result.Ok(raw.to_string()) }
    else { Result.Err(ChecksumError.Invalid) }
}
```

El sistema de tipos rastrea que ya hemos validado, sin volver a ejecutar la
comprobación.

### Véase también {#see-also}

- **[Patrones de refinamiento](/es/docs/cookbook/refinements)** — modismos
  habituales de refinamiento.
- **[Lenguaje → tipos de refinamiento](/es/docs/language/refinement-types)** —
  referencia de sintaxis.
- **[Verificación → reflexión de refinamientos](/es/docs/verification/refinement-reflection)**
  — cuándo un predicado necesita reflexión.
