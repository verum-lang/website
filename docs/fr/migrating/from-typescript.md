---
sidebar_position: 2
title: Depuis TypeScript
description: Pour les développeurs web — vue d'ensemble de la correspondance des concepts TS vers Verum.
locale: "fr"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/fr/docs/migrating/from-typescript"
---

# Migrer depuis TypeScript {#migrating-from-typescript}

Verum partage avec TypeScript le réflexe des types statiques, mais va
plus loin : les types sont vérifiés par un solveur SMT, pas seulement par un système
de types structurel, et ils disparaissent totalement à l'exécution — ils sont entièrement
effacés après la vérification.

:::tip{title="Les 5 premières erreurs de compilation que rencontrent les développeurs TypeScript"}
1. **Paramètres empruntés `&Text` (`E400`) :** `"hello"` est un `Text` possédé ; passez `&"hello"` lorsqu'une signature de fonction attend `&Text`.
2. **Pas de `null` ni `undefined` :** les valeurs optionnelles utilisent `Maybe.Some(v)` / `Maybe.None`, et les appels faillibles retournent `Result.Ok(v)` / `Result.Err(e)` avec `?`.
3. **Identifiants courts réservés (`E071`) :** des mots comme `view`, `checked`, `is` et `match` ne peuvent pas être liés en position de variable.
4. **Importations explicites pour les utilitaires OS / env :** `List`, `Map`, `Set`, `Text`, `Maybe` et `Result` sont dans le prélude, tandis que les arguments CLI se trouvent dans `mount core.base.env;`.
5. **Exécuter la vérification SMT :** `verum check` vérifie uniquement les types ; exécutez `verum verify` pour prouver les types de raffinement et les contrats.
:::

## Démarrage rapide {#quick-start}

Exécutez cet exemple pour voir comment les types somme nominaux et `Maybe<T>` de Verum remplacent les unions discriminées et `T | null | undefined` de TypeScript :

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

## Référence rapide {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (même forme syntaxique) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — véritables types somme |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (identique) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (identique) |
| `Set<T>` | `Set<T>` (identique) |
| `Array<T>`, `T[]` | `List<T>`, `[T; N]` pour les tableaux fixes |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | il n'y a pas de `null` ; utilisez `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — type sommet, doit être affiné |
| `unknown` | `unknown` (même intention) |
| `never` | `!` — le type never |
| `keyof T`, `T[K]` | réflexion à la compilation via `core.meta.contexts.TypeInfo` dans une `meta fn` |
| `as const` | `const NAME: T = ...;` au site de liaison |
| `readonly` | `&T` — les références sont immuables par défaut ; utilisez `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")` (dans une fn déclarée `throws`) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (ou `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (ou `parse_json(s) -> Result<Data, DataError>` avec un `Text` possédé) |
| `JSON.stringify(v)` | `json.stringify(&v)` (ou `json.stringify_pretty(&v)` / `data.to_json()`) |
| littéral gabarit `` `hi ${x}` `` | `f"hi {x}"` (littéral de formatage) |

---

## Les types ne sont pas qu'une simple documentation {#types-aren-t-just-documentation}

En TypeScript, `x: number` est une indication que le compilateur vérifie au regard de
l'usage. En Verum, `x: Int { self > 0 }` est une **proposition** dont le solveur SMT
prouve la validité à chaque site d'appel. Le coût à l'exécution est le
même (nul — tout est effacé), mais les garanties sont bien plus fortes.

Exemple :

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // erreur : impossible de prouver x != 0
    if x != 0 {
        divide(10, x);                        // OK ; le flot affine x
    }
}
```

---

## Pas de `null` / `undefined` {#no-null-undefined}

Utilisez `Maybe<T>` :

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

Le chaînage optionnel `?.` fonctionne de la même façon :

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Unions discriminées ↔ types somme {#discriminated-unions-sum-types}

TypeScript :

```ts
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };
```

Verum :

```verum
type Shape is
    | Circle { radius: Float }
    | Square { side:   Float };

match shape {
    Shape.Circle { radius } => 3.14 * radius * radius,
    Shape.Square { side }   => side * side,
}
```

Les variantes Verum se prêtent toujours à un filtrage exhaustif par motif (nul besoin
d'inspecter une chaîne `.kind`) et le compilateur rejette les filtrages
non exhaustifs.

---

## Classes ↔ type + implement {#classes-type-implement}

Il n'y a pas de classes. Utilisez un enregistrement + un bloc `implement` :

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` est explicite (`&self`, `&mut self`, `self`) — aucun `this` caché.

---

## Interfaces ↔ protocoles {#interfaces-protocols}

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

Les interfaces peuvent étendre d'autres interfaces — `extends Base1 + Base2`.

---

## Génériques et types utilitaires {#generics-utility-types}

- `<T>` — fonctionne de la même manière.
- Contraintes : `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Contraintes négatives** : `<T: Send + !Sync>` — aucun équivalent en TS.
- **Types de rang supérieur (higher-kinded)** : `<F<_>: Functor>` — TS y parvient plus ou moins avec
  les types conditionnels ; Verum le prend en charge directement.
- `keyof`, `typeof`, types mappés → utilisez la réflexion à la compilation via
  `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`,
  `TypeInfo.name_of<T>()`, etc.) à l'intérieur d'une `meta fn`. (Les
  raccourcis en position d'expression `@type_fields` et `@type_name` ne sont
  actuellement pas implémentés et sont rejetés à la compilation.)

---

## Asynchrone {#async}

Presque identique :

- `async function` → `async fn`.
- `await` → `.await` (postfixe).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` ou
  `join(p1, p2).await` (renvoie un tuple).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Nouveau** : concurrence structurée via `nursery { ... }` — plus
d'avertissements « unhandled rejection » car la portée de la nursery garantit
que chaque tâche enfant est attendue ou annulée.

---

## Modules {#modules}

TypeScript ESM :

```ts example
import { foo, bar } from "./util";
export default class Foo { }
export const bar = 42;
```

Verum :

```verum
mount self.util.{foo, bar};

public type Foo is { ... };
public const BAR: Int = 42;
```

Pas d'exports par défaut — uniquement des exports nommés. `self` pour le module courant ;
`super` pour le module parent ; `cog` pour la racine du cog courant.

---

## Gestion des erreurs {#error-handling}

Pas d'exceptions comme mécanisme principal d'erreur :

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
// Verum : Result + `?`
fn load(input: &Text) -> Result<Output, JsonError> {
    let x = json.parse(input)?;
    process(x)
}

// Ou avec try/recover en combinant avec `throws` :
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Outillage {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (jeu d'options façon libtest) |
| `fast-check` | `@property` (intégré — les types de raffinement alimentent le générateur) |
| `jest --coverage` | `verum test --coverage` (instrumente les compteurs de fonctions ; l'exportation sur disque n'est pas encore implémentée) |
| `jest-junit` | `verum test --format junit` (intégré) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (accepte aussi `verum.toml`) |
| `package.json` | `Verum.toml` (même fichier) |

---

## Tests {#testing}

Les tests vivent sous `tests/`, jamais aux côtés des sources. L'exécuteur parcourt
le répertoire, répartit par attribut (`@test`, `@property`,
`@test_case`) et rapporte chacun comme une entrée distincte :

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

Correspondances notables :

- **Blocs `describe`** → séparez-les en fichiers `tests/*.vr` distincts.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` et vérifiez que le `Result` vaut `Result.Err`. (`assert_panics` semble plus proche mais ne fonctionne pas actuellement — consultez le guide des tests.)
- **`test.each(...)`** → `@test_case(...)` (un attribut par ligne).
- **`fc.assert(fc.property(...))`** → `@property` sur une fn typée.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

Sortie CI : `verum test --format junit > results.xml` remplace directement
`jest-junit`. SARIF est intégré pour GitHub Code Scanning.

Référence complète : **[Outillage → Tests](/fr/docs/tooling/testing)**.
Guide pratique : **[Tutoriels → Prise en main des tests](/fr/docs/tutorials/testing-walkthrough)**.

---

## Premiers points de friction courants {#common-first-pain-points}

1. **« Pourquoi compiler tout court ? »** — Verum compile vers des binaires natifs pour
   des performances prévisibles et pour permettre de solides garanties statiques.
2. **« Où est `any` ? »** — `unknown` est le type sommet ; les valeurs doivent être
   affinées via `match` ou `is` avant utilisation. Il n'y a pas de `any`
   volontairement — cela saperait le système de types.
3. **« Où est le typage structurel ? »** — Verum utilise le typage nominal pour
   la sûreté. Deux enregistrements structurellement identiques sont des types différents.
   Écrivez un bloc explicite `implement From<A> for B { fn from(value: A) -> B { ... } }`
   pour convertir explicitement (ce qui fournit également `Into<B>` via
   l'implémentation générique standard).
4. **« Où est le chaînage de méthodes sur les chaînes ? »** — `s.trim().to_uppercase().replace(&"A", &"B")`.
   Même forme ; certaines méthodes prennent un `&Text` là où TS prend une simple chaîne.
5. **« Pourquoi `List<T>` et pas `T[]` ? »** — `[T; N]` est un tableau de taille fixe ;
   `List<T>` est le tableau dynamique. La double distinction (« tableaux vs tuples »)
   est plus nette qu'en TS.

---

## Voir aussi {#see-also}

- **[Tour d'horizon du langage](/fr/docs/getting-started/tour)** — 10 minutes.
- **[Philosophie → honnêteté sémantique](/fr/docs/foundations/semantic-honesty)**
  — pourquoi `List` et `Text`, et non `Vec` et `String`.
- **[Types de raffinement](/fr/docs/language/refinement-types)** — la
  fonctionnalité dont TS rêve secrètement.
