---
title: Valider les entrées avec les types de raffinement
description: "Intégrer la validation au type lui-même — plutôt qu'un amas dispersé de if/else."
locale: "fr"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/fr/docs/cookbook/validation"
---

# Valider les entrées avec les types de raffinement {#validate-input-with-refinement-types}

La validation des entrées est l'endroit typique où les programmes accumulent
du bruit `if some_check(x) { return Error; }`. Les types de raffinement et les
nouveaux types validés capturent l'invariant dans le type lui-même, une seule
fois.

## Démarrage rapide {#quick-start}

Combinez un nouveau type validé (`Email`), une vérification de frontière
applicative `Validated` et un scalaire raffiné (`Age`) dans un exemple
autonome et exécutable :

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

Utilisez des types de raffinement pour les bornes décidables (`Age`,
`NonEmptyName`) et un nouveau type nominal lorsque la validation exige une
correspondance de motif à l'exécution (`Email`) :

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // construit uniquement via parse_email

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` ne peut plus recevoir de données invalides. À la frontière du
système, vous convertissez les entrées brutes en valeurs raffinées et validées
— c'est là que vit la validation, une seule fois.

### La frontière d'analyse {#the-parsing-boundary}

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
        Result.Ok(n)                      // le fait de branche prouve 0 <= n && n <= 150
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

À ce stade, `Email`, `Age` et `NonEmptyName` sont établis — le code en aval
leur fait confiance sans revérifier.

### Composer les validations — plusieurs erreurs à la fois {#composing-validations-multiple-errors-at-once}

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

### Valider les enregistrements à la frontière {#validating-records-at-the-boundary}

Verum ne fournit pas de macro `@derive(Validate)` ni de désérialiseur générique
`parse_json<T>`. Analysez explicitement la charge utile reçue avec
`core.encoding.json.parse_strict` et transmettez la `JsonValue` à votre
décodeur de frontière :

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

Les erreurs de syntaxe (`JsonError`) restent distinctes des erreurs de schéma
et de validation métier (`List<ValidationError>`), et chaque champ de
`Registration` porte son invariant vérifié.

### Raffinements dépendant d'autres champs {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Le raffinement au niveau de l'enregistrement est vérifié à la construction.
```

Construisez une nouvelle valeur lors de la mise à jour de champs couplés plutôt
que de muter un champ sur place, afin que l'invariant reste vérifié dans tout
état observable.

### Quand la validation est coûteuse {#when-validation-is-expensive}

Si `is_valid_checksum(&bytes)` est en `O(n)`, ne le placez pas dans un prédicat
de raffinement — cela force une revérification à chaque conversion. À la place,
enveloppez la charge utile dans un nouveau type nominal dont le constructeur
constitue l'unique moyen de la produire :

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

Comme `type Checksummed is (Text);` est un nouveau type distinct (contrairement
à un alias transparent `type Checksummed is Text;`), le système de types impose
aux appelants de passer par `checksum` sans réexécuter la vérification.

### Voir aussi {#see-also}

- **[Modèles de raffinement](/fr/docs/cookbook/refinements)** — idiomes courants
  de raffinement.
- **[Analyser et valider du JSON](/fr/docs/cookbook/json)** — analyse JSON
  stricte et décodage explicite d'enregistrements.
- **[Correspondance par expressions régulières](/fr/docs/cookbook/regex)** —
  compilation et recherche de motifs avec `core.text.regex`.
- **[Langage → types de raffinement](/fr/docs/language/refinement-types)** —
  référence syntaxique.
- **[Vérification → réflexion des raffinements](/fr/docs/verification/refinement-reflection)**
  — lorsqu'un prédicat nécessite une réflexion.
