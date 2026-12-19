---
title: Valider les entrées avec les types de raffinement
description: "Intégrer la validation au type lui-même — plutôt qu'un amas dispersé de if/else."
locale: "fr"
canonicalId: "cookbook/validation"
canonicalSha256: "152fa1f89c40f775"
slug: "/fr/docs/cookbook/validation"
---

# Valider les entrées avec les types de raffinement {#validate-input-with-refinement-types}

La validation des entrées est l'endroit typique où les programmes accumulent
du bruit `if some_check(x) { return Error; }`. Les types de raffinement capturent
la vérification dans le type lui-même, une seule fois.

### Le problème habituel {#the-usual-problem}

```verum
// Dispersé, facile à oublier
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... logique métier mêlée à la validation
    ...
}
```

### Version avec raffinement {#refinement-version}

```verum
type Email is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type Age   is Int  { 0 <= self && self <= 150 };

fn register(email: Email, age: Age) -> User { ... }
```

`register` ne peut plus recevoir de données invalides. Mais quelque part à la
frontière du système, vous convertissez les entrées brutes en valeurs raffinées — c'est
là que vit la validation, une seule fois.

### La frontière d'analyse {#the-parsing-boundary}

```verum
fn parse_email(raw: &Text) -> Result<Email, ValidationError> {
    if raw.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") {
        Result.Ok(raw.to_string())        // la vérification de type promeut vers Email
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

À ce stade, `Email` et `Age` sont prouvés — le code en aval leur fait
confiance sans revérifier.

### Composer les validations — plusieurs erreurs à la fois {#composing-validations-multiple-errors-at-once}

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

### `@derive(Validate)` pour les enregistrements {#derive-validate-for-records}

```verum
@derive(Deserialize, Validate)
type Registration is {
    @validate(email) email: Text,
    @validate(min = 0, max = 150) age: Int,
    @validate(min_length = 1) name: Text,
    @validate(url) homepage: Maybe<Text>,
};
```

La désérialisation et la validation s'effectuent en une seule passe lorsque vous appelez
`parse_json<Registration>(&raw)`.

### Raffinements dépendant d'autres champs {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Le raffinement au niveau de l'enregistrement est vérifié à la construction.
```

### Quand la validation est coûteuse {#when-validation-is-expensive}

Si `is_valid_checksum(&bytes)` est en O(n), ne le placez pas dans un prédicat de
raffinement — cela force une revérification à chaque conversion. À la place :

```verum
type Checksummed is Text;          // simple marqueur
fn checksum(raw: &Text) -> Result<Checksummed, ChecksumError> {
    if is_valid_checksum(raw.as_bytes()) { Result.Ok(raw.to_string()) }
    else { Result.Err(ChecksumError.Invalid) }
}
```

Le système de types garde la trace de la validation effectuée, sans réexécuter la
vérification.

### Voir aussi {#see-also}

- **[Modèles de raffinement](/fr/docs/cookbook/refinements)** — idiomes courants
  de raffinement.
- **[Langage → types de raffinement](/fr/docs/language/refinement-types)** —
  référence syntaxique.
- **[Vérification → réflexion des raffinements](/fr/docs/verification/refinement-reflection)**
  — lorsqu'un prédicat nécessite une réflexion.
