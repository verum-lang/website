---
sidebar_position: 2
title: Von TypeScript
description: "Für Webentwickler — eine kompakte Gegenüberstellung von TS-Konzepten und Verum."
locale: "de"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/de/docs/migrating/from-typescript"
---

# Migration von TypeScript {#migrating-from-typescript}

Verum teilt TypeScripts Instinkt, zu statischen Typen zu greifen, geht
aber weiter: Typen werden von einem SMT-Solver geprüft, nicht nur von
einem strukturellen Typsystem, und sie existieren zur Laufzeit als
nichts — sie werden nach der Verifikation vollständig gelöscht.

:::tip{title="Die ersten 5 Compilerfehler, auf die TypeScript-Entwickler stoßen"}
1. **Entliehene `&Text`-Parameter (`E400`):** `"hello"` ist ein besessener `Text`; übergeben Sie `&"hello"`, wenn eine Funktionssignatur `&Text` erwartet.
2. **Kein `null` oder `undefined`:** Optionale Werte verwenden `Maybe.Some(v)` / `Maybe.None`, und fehlbare Aufrufe liefern `Result.Ok(v)` / `Result.Err(e)` mit `?`.
3. **Reservierte kurze Bezeichner (`E071`):** Wörter wie `view`, `checked`, `is` und `match` sind in Variablenposition nicht bindbar.
4. **Explizite Importe für OS- / Env-Helfer:** `List`, `Map`, `Set`, `Text`, `Maybe` und `Result` befinden sich im Prelude, während CLI-Argumente in `mount core.base.env;` liegen.
5. **SMT-Verifikation ausführen:** `verum check` prüft nur Typen; führen Sie `verum verify` aus, um Verfeinerungstypen und Verträge zu beweisen.
:::

## Schnellstart {#quick-start}

Führen Sie dieses Beispiel aus, um zu sehen, wie Verums nominale Summentypen und `Maybe<T>` TypeScripts diskriminierte Unions und `T | null | undefined` ersetzen:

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

## Kurzreferenz {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (gleiche syntaktische Form) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — echte Summentypen |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (identisch) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (identisch) |
| `Set<T>` | `Set<T>` (identisch) |
| `Array<T>`, `T[]` | `List<T>`, `[T; N]` für Arrays fester Größe |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | es gibt kein `null`; verwenden Sie `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — Top-Typ, muss eingegrenzt (narrowed) werden |
| `unknown` | `unknown` (gleiche Absicht) |
| `never` | `!` — der Never-Typ |
| `keyof T`, `T[K]` | Kompilierzeit-Reflection über `core.meta.contexts.TypeInfo` in einer `meta fn` |
| `as const` | `const NAME: T = ...;` an der Bindungsstelle |
| `readonly` | `&T` — Referenzen sind standardmäßig unveränderlich; verwenden Sie `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")` (in einer mit `throws` deklarierten Funktion) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (oder `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (oder `parse_json(s) -> Result<Data, DataError>` mit besessenem `Text`) |
| `JSON.stringify(v)` | `json.stringify(&v)` (oder `json.stringify_pretty(&v)` / `data.to_json()`) |
| Template-Literal `` `hi ${x}` `` | `f"hi {x}"` (Formatliteral) |

---

## Typen sind nicht nur Dokumentation {#types-aren-t-just-documentation}

In TypeScript ist `x: number` ein Hinweis, den der Compiler gegen die
Verwendung prüft. In Verum ist `x: Int { self > 0 }` eine **Aussage
(Proposition)**, deren Gültigkeit der SMT-Solver an jeder Aufrufstelle
beweist. Die Laufzeitkosten sind gleich (null — alles wird gelöscht),
aber die Garantien sind wesentlich stärker.

Beispiel:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // Fehler: kann x != 0 nicht beweisen
    if x != 0 {
        divide(10, x);                        // OK; Flussanalyse grenzt x ein
    }
}
```

---

## Kein `null` / `undefined` {#no-null-undefined}

Verwenden Sie `Maybe<T>`:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

Optional Chaining mit `?.` funktioniert auf die gleiche Weise:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Diskriminierte Unions ↔ Summentypen {#discriminated-unions-sum-types}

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

Verum-Varianten lassen sich immer erschöpfend per Pattern Matching
abgleichen (keine `.kind`-String-Prüfung nötig), und der Compiler weist
nicht-erschöpfende `match`-Ausdrücke zurück.

---

## Klassen ↔ type + implement {#classes-type-implement}

Es gibt keine Klassen. Verwenden Sie einen Record + `implement`-Block:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` ist explizit (`&self`, `&mut self`, `self`) — kein verstecktes `this`.

---

## Interfaces ↔ Protokolle {#interfaces-protocols}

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

Interfaces können andere Interfaces erweitern — `extends Base1 + Base2`.

---

## Generics & Utility-Typen {#generics-utility-types}

- `<T>` — funktioniert auf dieselbe Weise.
- Bounds: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Negative Bounds**: `<T: Send + !Sync>` — kein TS-Äquivalent.
- **Höherstufige Typen (Higher-kinded)**: `<F<_>: Functor>` — TS kann
  dies gewissermaßen über Conditional Types nachbilden; Verum unterstützt
  es direkt.
- `keyof`, `typeof`, Mapped Types → verwenden Sie Kompilierzeit-Reflection
  über `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`,
  `TypeInfo.name_of<T>()` usw.) innerhalb einer `meta fn`. (Kurzformen
  wie `@type_fields` und `@type_name` in Ausdrucksposition sind derzeit
  nicht implementiert und werden zur Kompilierzeit abgewiesen.)

---

## Async {#async}

Nahezu identisch:

- `async function` → `async fn`.
- `await` → `.await` (Postfix).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` oder
  `join(p1, p2).await` (gibt ein Tupel zurück).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Neu**: Strukturierte Nebenläufigkeit über `nursery { ... }` — keine
„unhandled rejection“-Warnungen, weil der `nursery`-Gültigkeitsbereich
garantiert, dass jeder Child-Task abgewartet oder abgebrochen wird.

---

## Module {#modules}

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

Keine Default-Exports — nur benannte Exports. `self` für das aktuelle
Modul; `super` für das übergeordnete Modul; `cog` für das aktuelle
Cog-Wurzelverzeichnis.

---

## Fehlerbehandlung {#error-handling}

Keine Exceptions als primärer Fehlermechanismus:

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

// Oder mit try/recover, wenn mit `throws` gemischt wird:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Tooling {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (Flag-Satz im Stil von libtest) |
| `fast-check` | `@property` (integriert — Verfeinerungstypen speisen den Generator) |
| `jest --coverage` | `verum test --coverage` (instrumentiert Funktionszähler; Export auf Festplatte noch nicht implementiert) |
| `jest-junit` | `verum test --format junit` (integriert) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (akzeptiert auch `verum.toml`) |
| `package.json` | `Verum.toml` (dieselbe Datei) |

---

## Tests {#testing}

Tests liegen unter `tests/`, niemals neben dem Quellcode. Der Runner
durchläuft das Verzeichnis, steuert die Ausführung über Attribute
(`@test`, `@property`, `@test_case`) und meldet jeden Test als eigenen
Eintrag:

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

Wichtige Zuordnungen:

- **`describe`-Blöcke** → in separate `tests/*.vr`-Dateien aufteilen.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` und prüfen, dass das `Result` ein `Result.Err` ist. (`assert_panics` liest sich zwar als die nähere Entsprechung, funktioniert derzeit aber nicht — siehe Testleitfaden.)
- **`test.each(...)`** → `@test_case(...)` (ein Attribut pro Zeile).
- **`fc.assert(fc.property(...))`** → `@property` an einer typisierten Funktion.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

CI-Ausgabe: `verum test --format junit > results.xml` ist der direkte
Ersatz für `jest-junit`. SARIF ist für GitHub Code Scanning integriert.

Vollständige Referenz: **[Tooling → Tests](/de/docs/tooling/testing)**.
Schritt-für-Schritt-Anleitung: **[Tutorials → Test-Walkthrough](/de/docs/tutorials/testing-walkthrough)**.

---

## Häufige erste Stolpersteine {#common-first-pain-points}

1. **„Warum überhaupt kompilieren?“** — Verum kompiliert zu nativen
   Binärdateien für vorhersagbare Performance und um starke statische
   Garantien zu ermöglichen.
2. **„Wo ist `any`?“** — `unknown` ist der Top-Typ; Werte müssen vor der
   Verwendung über `match` oder `is` eingegrenzt (narrowed) werden. Es
   gibt absichtlich kein `any` — es würde das Typsystem aushebeln.
3. **„Wo ist strukturelle Typisierung?“** — Verum verwendet aus
   Sicherheitsgründen nominale Typisierung. Zwei strukturell identische
   Records sind unterschiedliche Typen. Schreiben Sie einen expliziten
   Block `implement From<A> for B { fn from(value: A) -> B { ... } }`,
   um explizit zu konvertieren (was über die pauschale Standardimplementierung
   auch `Into<B>` bereitstellt).
4. **„Wo ist Method Chaining auf Strings?“** — `s.trim().to_uppercase().replace(&"A", &"B")`.
   Gleiche Form; manche Methoden erwarten ein `&Text`, wo TS einen
   einfachen String nimmt.
5. **„Warum `List<T>` statt `T[]`?“** — `[T; N]` ist ein Array fester
   Größe; `List<T>` ist die dynamische Variante. Die zweifache
   Unterscheidung („Arrays vs. Tupel“) ist schärfer als in TS.

---

## Siehe auch {#see-also}

- **[Sprach-Tour](/de/docs/getting-started/tour)** — 10 Minuten.
- **[Philosophie → Semantische Ehrlichkeit](/de/docs/foundations/semantic-honesty)**
  — warum `List` und `Text`, nicht `Vec` und `String`.
- **[Verfeinerungstypen](/de/docs/language/refinement-types)** — das
  Feature, das sich TS insgeheim wünscht.
