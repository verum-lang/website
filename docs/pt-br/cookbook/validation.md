---
title: Validar entradas com tipos de refinamento
description: Faça da validação parte do tipo — não um conjunto espalhado de if/else.
locale: "pt-br"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/pt-br/docs/cookbook/validation"
---

# Validar entradas com tipos de refinamento {#validate-input-with-refinement-types}

A validação de entradas é o lugar típico onde programas acumulam ruído do tipo
`if some_check(x) { return Error; }`. Tipos de refinamento e
newtypes validados capturam o invariante no próprio tipo, uma única vez.

## Início rápido {#quick-start}

Combine um newtype validado (`Email`), uma verificação de fronteira aplicativa
`Validated` e um escalar refinado (`Age`) em um exemplo executável
autocontido:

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

### O problema habitual {#the-usual-problem}

```verum
// Espalhado, fácil de esquecer
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... lógica de negócio misturada com validação
    ...
}
```

### Versão com refinamento {#refinement-version}

Use tipos de refinamento para limites decidíveis (`Age`, `NonEmptyName`), e
um newtype nominal quando a validação exigir casamento de padrões em tempo de execução
(`Email`):

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // construído apenas via parse_email

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` não pode mais receber dados inválidos. Na fronteira do sistema
você converte entradas brutas em valores refinados e validados — é ali que
a validação vive, uma única vez.

### A fronteira de análise {#the-parsing-boundary}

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
        Result.Ok(n)                      // fato do ramo prova 0 <= n && n <= 150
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

A partir desse ponto `Email`, `Age` e `NonEmptyName` estão estabelecidos —
o código a jusante confia neles sem verificar novamente.

### Compondo validações — múltiplos erros de uma só vez {#composing-validations-multiple-errors-at-once}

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

### Validando registros na fronteira {#validating-records-at-the-boundary}

O Verum não fornece uma macro `@derive(Validate)` nem um desserializador
genérico `parse_json<T>`. Analise o payload de rede explicitamente com
`core.encoding.json.parse_strict` e passe o `JsonValue` ao seu
decodificador de fronteira:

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

Erros de sintaxe (`JsonError`) permanecem separados dos erros de esquema e de
validação de domínio (`List<ValidationError>`), e cada campo em
`Registration` carrega seu invariante verificado.

### Refinamentos que dependem de outros campos {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// O refinamento em nível de registro é verificado na construção.
```

Construa um novo valor ao atualizar campos acoplados em vez de
mutar um campo no local, de modo que o invariante valha em todo
estado observável.

### Quando a validação é custosa {#when-validation-is-expensive}

Se `is_valid_checksum(&bytes)` for `O(n)`, não a coloque em um predicado de
refinamento — isso força a reverificação a cada conversão. Em vez disso,
envolva o payload em um newtype nominal cujo construtor seja a única forma
de produzi-lo:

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

Como `type Checksummed is (Text);` é um newtype distinto (ao contrário de um
alias transparente `type Checksummed is Text;`), o sistema de tipos impõe
que os chamadores passem por `checksum` sem reexecutar a verificação.

### Veja também {#see-also}

- **[Padrões de refinamento](/pt-br/docs/cookbook/refinements)** — idiomas comuns
  de refinamento.
- **[Analisar e validar JSON](/pt-br/docs/cookbook/json)** — análise estrita de JSON
  e decodificação explícita de registros.
- **[Casamento por expressões regulares](/pt-br/docs/cookbook/regex)** — compilação
  e casamento de padrões com `core.text.regex`.
- **[Linguagem → tipos de refinamento](/pt-br/docs/language/refinement-types)** —
  referência de sintaxe.
- **[Verificação → reflexão de refinamentos](/pt-br/docs/verification/refinement-reflection)**
  — quando um predicado precisa de reflexão.
