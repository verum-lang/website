---
sidebar_position: 2
title: Z TypeScriptu
description: "Dla programistów webowych — wysokopoziomowe mapowanie pojęć z TS na Verum."
locale: "pl"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/pl/docs/migrating/from-typescript"
---

# Migracja z TypeScriptu {#migrating-from-typescript}

Verum podziela instynkt TypeScriptu do sięgania po typy statyczne, ale idzie
dalej: typy są sprawdzane przez solver SMT, a nie tylko przez strukturalny
system typów, i w czasie wykonania nie pozostaje po nich żaden narzut — są w pełni
wymazywane po weryfikacji.

:::tip{title="Pierwsze 5 błędów kompilatora, na które trafiają programiści TypeScriptu"}
1. **Pożyczone parametry `&Text` (`E400`):** `"hello"` jest posiadanym `Text`; przekaż `&"hello"`, gdy sygnatura funkcji oczekuje `&Text`.
2. **Brak `null` i `undefined`:** wartości opcjonalne używają `Maybe.Some(v)` / `Maybe.None`, a wywołania mogące zawieść zwracają `Result.Ok(v)` / `Result.Err(e)` z operatorem `?`.
3. **Zarezerwowane krótkie identyfikatory (`E071`):** słowa takie jak `view`, `checked`, `is` oraz `match` nie mogą być wiązane w pozycji zmiennej.
4. **Jawne importy dla pomocników OS / środowiska:** `List`, `Map`, `Set`, `Text`, `Maybe` oraz `Result` znajdują się w preludium, natomiast argumenty CLI są w `mount core.base.env;`.
5. **Uruchamianie weryfikacji SMT:** `verum check` sprawdza wyłącznie typy; uruchom `verum verify`, aby dowodzić typów uściślających i kontraktów.
:::

## Szybki start {#quick-start}

Uruchom ten przykład, aby zobaczyć, jak nominalne typy sumaryczne i `Maybe<T>` w Verum zastępują unie z dyskryminatorem oraz `T | null | undefined` z TypeScriptu:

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

## Szybkie zestawienie {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (ta sama postać składniowa) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — prawdziwe typy sumaryczne |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (tak samo) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (tak samo) |
| `Set<T>` | `Set<T>` (tak samo) |
| `Array<T>`, `T[]` | `List<T>`, `[T; N]` dla tablic o stałym rozmiarze |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | nie ma `null`; użyj `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — typ górny, musi zostać zawężony |
| `unknown` | `unknown` (ten sam zamysł) |
| `never` | `!` — typ pusty (never) |
| `keyof T`, `T[K]` | refleksja w czasie kompilacji przez `core.meta.contexts.TypeInfo` w `meta fn` |
| `as const` | `const NAME: T = ...;` w miejscu wiązania |
| `readonly` | `&T` — referencje są domyślnie niemutowalne; użyj `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")` (w funkcji zadeklarowanej z `throws`) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (lub `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (lub `parse_json(s) -> Result<Data, DataError>` z posiadanym `Text`) |
| `JSON.stringify(v)` | `json.stringify(&v)` (lub `json.stringify_pretty(&v)` / `data.to_json()`) |
| literał szablonowy `` `hi ${x}` `` | `f"hi {x}"` (literał formatujący) |

---

## Typy to nie tylko dokumentacja {#types-aren-t-just-documentation}

W TypeScripcie `x: number` jest wskazówką, którą kompilator sprawdza względem
użycia. W Verum `x: Int { self > 0 }` jest **zdaniem logicznym**, którego
solver SMT dowodzi w każdym miejscu wywołania. Koszt w czasie wykonania jest taki
sam (zerowy — wszystko ulega wymazaniu), ale gwarancje są znacznie silniejsze.

Przykład:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // błąd: nie można udowodnić x != 0
    if x != 0 {
        divide(10, x);                        // OK; przepływ zawęża typ x
    }
}
```

---

## Brak `null` / `undefined` {#no-null-undefined}

Używaj `Maybe<T>`:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

Łączenie opcjonalne `?.` działa w ten sam sposób:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Unie z dyskryminatorem ↔ typy sumaryczne {#discriminated-unions-sum-types}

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

Warianty w Verum zawsze można dopasować wyczerpująco (nie ma potrzeby
sprawdzania pola `.kind`), a kompilator odrzuca niewyczerpujące dopasowania.

---

## Klasy ↔ `type` + `implement` {#classes-type-implement}

Nie ma klas. Użyj rekordu + bloku `implement`:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` jest jawne (`&self`, `&mut self`, `self`) — brak ukrytego `this`.

---

## Interfejsy ↔ protokoły {#interfaces-protocols}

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

Interfejsy mogą rozszerzać inne interfejsy — `extends Base1 + Base2`.

---

## Typy generyczne i typy narzędziowe {#generics-utility-types}

- `<T>` — działa tak samo.
- Ograniczenia: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Ograniczenia negatywne**: `<T: Send + !Sync>` — brak odpowiednika w TS.
- **Wyższego rzędu (higher-kinded)**: `<F<_>: Functor>` — TS potrafi to częściowo
  obejść typami warunkowymi; Verum wspiera je bezpośrednio.
- `keyof`, `typeof`, typy mapowane → użyj refleksji w czasie kompilacji przez
  `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`,
  `TypeInfo.name_of<T>()`, itd.) wewnątrz `meta fn`. (Skróty w pozycji wyrażenia
  `@type_fields` oraz `@type_name` nie są obecnie zaimplementowane i są odrzucane
  w czasie kompilacji.)

---

## Asynchroniczność {#async}

Niemal identycznie:

- `async function` → `async fn`.
- `await` → `.await` (postfiksowe).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` lub
  `join(p1, p2).await` (zwraca krotkę).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Nowość**: współbieżność strukturalna przez `nursery { ... }` — brak
ostrzeżeń o nieobsłużonym odrzuceniu („unhandled rejection”), ponieważ zakres
`nursery` gwarantuje, że każde zadanie potomne zostanie doczekane albo anulowane.

---

## Moduły {#modules}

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

Brak eksportów domyślnych — wyłącznie eksporty nazwane. `self` dla bieżącego modułu;
`super` dla modułu nadrzędnego; `cog` dla korzenia bieżącego coga.

---

## Obsługa błędów {#error-handling}

Brak wyjątków jako podstawowego mechanizmu obsługi błędów:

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

// Lub z try/recover przy mieszaniu z `throws`:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Narzędzia {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (zestaw flag w stylu libtest) |
| `fast-check` | `@property` (wbudowane — typy uściślające zasilają generator) |
| `jest --coverage` | `verum test --coverage` (instrumentuje liczniki funkcji; eksport na dysk nie jest jeszcze zaimplementowany) |
| `jest-junit` | `verum test --format junit` (wbudowane) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (akceptuje także `verum.toml`) |
| `package.json` | `Verum.toml` (ten sam plik) |

---

## Testowanie {#testing}

Testy znajdują się w katalogu `tests/`, nigdy obok kodu źródłowego. Środowisko
uruchomieniowe przegląda katalog, wybiera testy po atrybutach (`@test`, `@property`,
`@test_case`) i raportuje każdy z nich jako osobny wpis:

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

Istotne mapowania:

- **Bloki `describe`** → podział na osobne pliki `tests/*.vr`.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(\|\| f())` i sprawdzenie, czy `Result` to `Result.Err`. (`assert_panics` wygląda jak bliższy odpowiednik, lecz obecnie nie działa — zobacz przewodnik po testowaniu.)
- **`test.each(...)`** → `@test_case(...)` (po jednym atrybucie na wiersz).
- **`fc.assert(fc.property(...))`** → `@property` na funkcji z typami.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

Wyjście dla CI: `verum test --format junit > results.xml` jest gotowym
zamiennikiem dla `jest-junit`. SARIF jest wbudowany dla GitHub Code Scanning.

Pełna dokumentacja: **[Narzędzia → Testowanie](/pl/docs/tooling/testing)**.
Przewodnik krok po kroku: **[Samouczki → Przewodnik po testowaniu](/pl/docs/tutorials/testing-walkthrough)**.

---

## Najczęstsze początkowe trudności {#common-first-pain-points}

1. **„Po co w ogóle kompilacja?”** — Verum kompiluje się do natywnych binariów,
   aby zapewnić przewidywalną wydajność oraz umożliwić silne gwarancje statyczne.
2. **„Gdzie jest `any`?”** — `unknown` jest typem górnym; wartości muszą
   zostać zawężone przez `match` lub `is` przed użyciem. Typ `any` został pominięty
   celowo — podważyłby system typów.
3. **„Gdzie jest typowanie strukturalne?”** — Verum stosuje typowanie nominalne dla
   bezpieczeństwa. Dwa identyczne strukturalnie rekordy są różnymi typami.
   Napisz jawny blok `implement From<A> for B { fn from(value: A) -> B { ... } }`,
   aby konwertować jawnie (co zapewnia również `Into<B>` przez standardową
   implementację blankietową).
4. **„Gdzie jest łańcuchowanie metod na napisach?”** — `s.trim().to_uppercase().replace(&"A", &"B")`.
   Taka sama postać; część metod przyjmuje `&Text`, podczas gdy TS przyjmuje zwykły napis.
5. **„Dlaczego `List<T>`, a nie `T[]`?”** — `[T; N]` to tablica o stałym rozmiarze;
   `List<T>` jest tablicą dynamiczną. Podwójne rozróżnienie („tablice a krotki”)
   jest ostrzejsze niż w TS.

---

## Zobacz także {#see-also}

- **[Przegląd języka](/pl/docs/getting-started/tour)** — 10 minut.
- **[Filozofia → uczciwość semantyczna](/pl/docs/foundations/semantic-honesty)**
  — dlaczego `List` i `Text`, a nie `Vec` i `String`.
- **[Typy uściślające](/pl/docs/language/refinement-types)** — funkcja,
  której TS po cichu sobie życzył.
