---
sidebar_position: 2
title: Da TypeScript
description: Per sviluppatori web — una mappatura ad alto livello dei concetti TS verso Verum.
locale: "it"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/it/docs/migrating/from-typescript"
---

# Migrare da TypeScript {#migrating-from-typescript}

Verum condivide l'istinto di TypeScript di affidarsi ai tipi statici, ma si
spinge oltre: i tipi sono verificati da un risolutore SMT, non solo da un
sistema di tipi strutturale, e a runtime non lasciano alcuna traccia —
vengono completamente cancellati dopo la verifica.

:::tip{title="I primi 5 errori del compilatore che incontrano gli sviluppatori TypeScript"}
1. **Parametri presi in prestito `&Text` (`E400`):** `"hello"` è un `Text` posseduto; passa `&"hello"` quando la firma di una funzione si aspetta `&Text`.
2. **Niente `null` né `undefined`:** i valori opzionali usano `Maybe.Some(v)` / `Maybe.None`, mentre le chiamate fallibili restituiscono `Result.Ok(v)` / `Result.Err(e)` con `?`.
3. **Identificatori brevi riservati (`E071`):** parole come `view`, `checked`, `is` e `match` non possono essere legate in posizione di variabile.
4. **Importazioni esplicite per gli helper OS / env:** `List`, `Map`, `Set`, `Text`, `Maybe` e `Result` sono nel preludio, mentre gli argomenti da riga di comando si trovano in `mount core.base.env;`.
5. **Eseguire la verifica SMT:** `verum check` controlla solo i tipi; esegui `verum verify` per dimostrare tipi di raffinamento e contratti.
:::

## Avvio rapido {#quick-start}

Esegui questo esempio per vedere come i tipi somma nominali di Verum e `Maybe<T>` sostituiscono le unioni discriminate di TypeScript e `T | null | undefined`:

```verum
/// Nominal discriminated unions (`type ... is A | B`) and `Maybe<T>` replacing `T | null | undefined`.
type AuthState is Anonymous | SignedIn { user: Text, role: Text };

fn describe_session(state: &AuthState) -> Text {
    match state {
        AuthState.Anonymous => "guest",
        AuthState.SignedIn { user, role } => f"{user} ({role})",
    }
}

fn lookup_header(headers: &Map<Text, Text>, key: &Text) -> Maybe<Text> {
    match headers.get(key) {
        Maybe.Some(v) => Maybe.Some(v.clone()),
        Maybe.None => Maybe.None,
    }
}

fn main() {
    let s = AuthState.SignedIn { user: "ada", role: "admin" };
    let mut headers: Map<Text, Text> = Map.new();
    headers.insert("x-env", "prod");
    let key = "x-env";
    assert_eq(describe_session(&s), "ada (admin)");
    assert_eq(lookup_header(&headers, &key), Maybe.Some("prod"));
    print(f"session={describe_session(&s)}");
}
```

## Riferimento rapido {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (stessa forma sintattica) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — veri tipi somma |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (uguale) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (uguale) |
| `Set<T>` | `Set<T>` (uguale) |
| `Array<T>`, `T[]` | `List<T>`, `[T; N]` per array a dimensione fissa |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | non esiste `null`; usa `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — tipo top, deve essere ristretto (narrowing) |
| `unknown` | `unknown` (stesso intento) |
| `never` | `!` — il tipo never |
| `keyof T`, `T[K]` | reflection a tempo di compilazione tramite `core.meta.contexts.TypeInfo` in una `meta fn` |
| `as const` | `const NAME: T = ...;` nel sito di binding |
| `readonly` | `&T` — i riferimenti sono immutabili per impostazione predefinita; usa `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")` (in una fn dichiarata `throws`) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (oppure `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (oppure `parse_json(s) -> Result<Data, DataError>` con `Text` posseduto) |
| `JSON.stringify(v)` | `json.stringify(&v)` (oppure `json.stringify_pretty(&v)` / `data.to_json()`) |
| template literal `` `hi ${x}` `` | `f"hi {x}"` (letterale di formato) |

---

## I tipi non sono solo documentazione {#types-aren-t-just-documentation}

In TypeScript, `x: number` è un suggerimento che il compilatore controlla
rispetto all'uso. In Verum, `x: Int { self > 0 }` è una **proposizione** che
il risolutore SMT dimostra valida in ogni punto di chiamata. Il costo a
runtime è lo stesso (zero — tutto viene cancellato), ma le garanzie sono
molto più forti.

Esempio:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // errore: impossibile dimostrare x != 0
    if x != 0 {
        divide(10, x);                        // OK; il flusso restringe x
    }
}
```

---

## Niente `null` / `undefined` {#no-null-undefined}

Usa `Maybe<T>`:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

L'optional chaining `?.` funziona allo stesso modo:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Unioni discriminate ↔ tipi somma {#discriminated-unions-sum-types}

TypeScript:

```ts
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };
```

Verum:

```verum
type Shape is
    | Circle { radius: Float }
    | Square { side:   Float };

match shape {
    Shape.Circle { radius } => 3.14 * radius * radius,
    Shape.Square { side }   => side * side,
}
```

Le varianti di Verum supportano sempre il pattern matching esaustivo
(nessuna ispezione di stringhe `.kind` necessaria) e il compilatore rifiuta
i `match` non esaustivi.

---

## Classi ↔ type + implement {#classes-type-implement}

Non esistono le classi. Usa un record + blocco `implement`:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` è esplicito (`&self`, `&mut self`, `self`) — nessun `this` nascosto.

---

## Interfacce ↔ protocolli {#interfaces-protocols}

```verum
type Serializable is protocol {
    fn serialize(&self) -> Text;
};

implement Serializable for User {
    fn serialize(&self) -> Text {
        f"""{{"id": {self.id}, "name": "{self.name}"}}"""
    }
}
```

Le interfacce possono estendere altre interfacce — `extends Base1 + Base2`.

---

## Generici e tipi di utilità {#generics-utility-types}

- `<T>` — funziona allo stesso modo.
- Vincoli: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Vincoli negativi**: `<T: Send + !Sync>` — nessun equivalente in TS.
- **Higher-kinded**: `<F<_>: Functor>` — TS può simularlo in parte con
  i tipi condizionali; Verum lo supporta direttamente.
- `keyof`, `typeof`, mapped type → usa la reflection a tempo di compilazione
  tramite `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`,
  `TypeInfo.name_of<T>()`, ecc.) all'interno di una `meta fn`. (Le forme
  abbreviate in posizione di espressione `@type_fields` e `@type_name` non
  sono attualmente implementate e vengono rifiutate a tempo di compilazione.)

---

## Async {#async}

Quasi identico:

- `async function` → `async fn`.
- `await` → `.await` (postfisso).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` oppure
  `join(p1, p2).await` (restituisce una tupla).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Novità**: concorrenza strutturata tramite `nursery { ... }` — nessun
avviso di "unhandled rejection" perché l'ambito della `nursery` garantisce
che ogni figlio venga atteso (`.await`) o cancellato.

---

## Moduli {#modules}

TypeScript ESM:

```ts example
import { foo, bar } from "./util";
export default class Foo { }
export const bar = 42;
```

Verum:

```verum
mount self.util.{foo, bar};

public type Foo is { ... };
public const BAR: Int = 42;
```

Nessun export predefinito (`default export`) — solo export nominali. `self`
per il modulo corrente; `super` per il modulo genitore; `cog` per la
radice del cog corrente.

---

## Gestione degli errori {#error-handling}

Nessuna eccezione come meccanismo primario per gli errori:

```ts
// TypeScript
try {
    const x = JSON.parse(input);
    return process(x);
} catch (e) {
    return handleError(e);
}
```

```verum
// Verum: Result + `?`
fn load(input: &Text) -> Result<Output, JsonError> {
    let x = json.parse(input)?;
    process(x)
}

// Oppure con try/recover quando si combina con `throws`:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Strumenti {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (set di flag in stile libtest) |
| `fast-check` | `@property` (integrato — i tipi di raffinamento alimentano il generatore) |
| `jest --coverage` | `verum test --coverage` (strumenta i contatori delle funzioni; esportazione su disco non ancora implementata) |
| `jest-junit` | `verum test --format junit` (integrato) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (accetta anche `verum.toml`) |
| `package.json` | `Verum.toml` (stesso file) |

---

## Testing {#testing}

I test risiedono sotto `tests/`, mai accanto ai sorgenti. Il runner esplora
la directory, smista per attributo (`@test`, `@property`, `@test_case`) e
riporta ciascuno come una voce distinta:

```typescript
// jest
import { add } from './math';
import fc from 'fast-check';

test('add is commutative', () => {
    fc.assert(fc.property(fc.integer(), fc.integer(), (a, b) =>
        add(a, b) === add(b, a)
    ));
});

test.each([
    [0, 0, 0],
    [1, 2, 3],
])('%i + %i = %i', (a, b, expected) => {
    expect(add(a, b)).toBe(expected);
});
```

```verum
// Verum
@property
fn add_is_commutative(a: Int, b: Int) {
    assert_eq(add(a, b), add(b, a));
}

@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(add(a, b), expected);
}
```

Mappature notevoli:

- **Blocchi `describe`** → suddividi in file `tests/*.vr` separati.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` e verifica che il `Result` sia `Result.Err`. (`assert_panics` sembra la corrispondenza più vicina ma al momento non funziona — consulta la guida al testing.)
- **`test.each(...)`** → `@test_case(...)` (un attributo per riga).
- **`fc.assert(fc.property(...))`** → `@property` su una fn tipizzata.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

Output per la CI: `verum test --format junit > results.xml` è il sostituto
diretto di `jest-junit`. SARIF è integrato per GitHub Code Scanning.

Riferimento completo: **[Strumenti → Testing](/it/docs/tooling/testing)**.
Guida pratica: **[Tutorial → Guida pratica al testing](/it/docs/tutorials/testing-walkthrough)**.

---

## Primi punti critici comuni {#common-first-pain-points}

1. **"Perché compilare del tutto?"** — Verum compila in binari nativi
   per avere prestazioni prevedibili e abilitare garanzie statiche forti.
2. **"Dov'è `any`?"** — `unknown` è il tipo top; i valori devono essere
   ristretti tramite `match` o `is` prima dell'uso. L'assenza di `any` è
   intenzionale — vanificherebbe il sistema di tipi.
3. **"Dov'è il typing strutturale?"** — Verum usa la tipizzazione nominale
   per sicurezza. Due record strutturalmente identici sono tipi diversi.
   Scrivi un blocco esplicito
   `implement From<A> for B { fn from(value: A) -> B { ... } }` per
   convertire esplicitamente (che fornisce anche `Into<B>` tramite
   l'implementazione blanket standard).
4. **"Dov'è il concatenamento di metodi sulle stringhe?"** — `s.trim().to_uppercase().replace(&"A", &"B")`.
   Stessa forma; alcuni metodi accettano un `&Text` dove TS accetta una
   stringa semplice.
5. **"Perché `List<T>` e non `T[]`?"** — `[T; N]` è un array a dimensione
   fissa; `List<T>` è quello dinamico. La doppia distinzione ("array contro
   tuple") è più netta rispetto a TS.

---

## Vedi anche {#see-also}

- **[Tour del linguaggio](/it/docs/getting-started/tour)** — 10 minuti.
- **[Filosofia → onestà semantica](/it/docs/foundations/semantic-honesty)**
  — perché `List` e `Text`, non `Vec` e `String`.
- **[Tipi di raffinamento](/it/docs/language/refinement-types)** — la
  funzionalità che TS desidera segretamente da tempo.
