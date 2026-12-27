---
sidebar_position: 2
title: Desde TypeScript
description: Para desarrolladores web — un mapeo de alto nivel de los conceptos de TS a Verum.
locale: "es"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/es/docs/migrating/from-typescript"
---

# Migración desde TypeScript {#migrating-from-typescript}

Verum comparte el instinto de TypeScript de recurrir a tipos estáticos, pero va
más allá: los tipos son comprobados por un solucionador SMT, no solo por un sistema de tipos
estructural, y no persisten como nada en tiempo de ejecución — se borran por completo
tras la verificación.

:::tip{title="Los 5 primeros errores de compilación que encuentran los desarrolladores de TypeScript"}
1. **Parámetros prestados `&Text` (`E400`):** `"hello"` es `Text` propietario; pasa `&"hello"` cuando la firma de una función espere `&Text`.
2. **Sin `null` ni `undefined`:** los valores opcionales usan `Maybe.Some(v)` / `Maybe.None`, y las llamadas falibles devuelven `Result.Ok(v)` / `Result.Err(e)` con `?`.
3. **Identificadores cortos reservados (`E071`):** palabras como `view`, `checked`, `is` y `match` no pueden vincularse en posición de variable.
4. **Importaciones explícitas para utilidades de SO / entorno:** `List`, `Map`, `Set`, `Text`, `Maybe` y `Result` están en el preludio, mientras que los argumentos de CLI viven en `mount core.base.env;`.
5. **Ejecutar la verificación SMT:** `verum check` comprueba solo tipos; ejecuta `verum verify` para demostrar tipos de refinamiento y contratos.
:::

## Inicio rápido {#quick-start}

Ejecuta este ejemplo para ver cómo los tipos suma nominales de Verum y `Maybe<T>` reemplazan las uniones discriminadas de TypeScript y `T | null | undefined`:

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

## Referencia rápida {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (misma forma sintáctica) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — tipos suma reales |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (igual) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (igual) |
| `Set<T>` | `Set<T>` (igual) |
| `Array<T>`, `T[]` | `List<T>`, `[T; N]` para arreglos fijos |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | no existe `null`; usa `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — tipo superior, debe acotarse |
| `unknown` | `unknown` (misma intención) |
| `never` | `!` — el tipo never |
| `keyof T`, `T[K]` | reflexión en tiempo de compilación mediante `core.meta.contexts.TypeInfo` en una `meta fn` |
| `as const` | `const NAME: T = ...;` en el sitio de enlace |
| `readonly` | `&T` — las referencias son inmutables por defecto; usa `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")` (en una `fn` declarada con `throws`) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (o `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (o `parse_json(s) -> Result<Data, DataError>` con `Text` en propiedad) |
| `JSON.stringify(v)` | `json.stringify(&v)` (o `json.stringify_pretty(&v)` / `data.to_json()`) |
| plantilla literal `` `hi ${x}` `` | `f"hi {x}"` (literal de formato) |

---

## Los tipos no son solo documentación {#types-aren-t-just-documentation}

En TypeScript, `x: number` es una pista que el compilador comprueba frente al
uso. En Verum, `x: Int { self > 0 }` es una **proposición** que el solucionador
SMT demuestra que se cumple en cada punto de llamada. El coste en tiempo de ejecución es el
mismo (cero — todo se borra), pero las garantías son mucho más fuertes.

Ejemplo:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // error: no se puede demostrar x != 0
    if x != 0 {
        divide(10, x);                        // correcto; el análisis de flujo acota x
    }
}
```

---

## Sin `null` ni `undefined` {#no-null-undefined}

Usa `Maybe<T>`:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

El encadenamiento opcional `?.` funciona de la misma manera:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Uniones discriminadas ↔ tipos suma {#discriminated-unions-sum-types}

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

Las variantes de Verum siempre admiten coincidencia de patrones exhaustiva (sin
necesidad de inspeccionar cadenas `.kind`) y el compilador rechaza
coincidencias no exhaustivas.

---

## Clases ↔ type + implement {#classes-type-implement}

No hay clases. Usa un registro + un bloque `implement`:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` es explícito (`&self`, `&mut self`, `self`) — sin `this` oculto.

---

## Interfaces ↔ protocolos {#interfaces-protocols}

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

Las interfaces pueden extender otras interfaces — `extends Base1 + Base2`.

---

## Genéricos y tipos utilitarios {#generics-utility-types}

- `<T>` — funciona de la misma manera.
- Restricciones: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Restricciones negativas**: `<T: Send + !Sync>` — sin equivalente en TS.
- **De orden superior**: `<F<_>: Functor>` — TS puede hacerlo en cierto modo con
  tipos condicionales; Verum lo admite directamente.
- `keyof`, `typeof`, tipos mapeados → usa reflexión en tiempo de compilación mediante
  `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`,
  `TypeInfo.name_of<T>()`, etc.) dentro de una `meta fn`. (Las abreviaturas en posición
  de expresión `@type_fields` y `@type_name` no están implementadas actualmente
  y se rechazan en tiempo de compilación.)

---

## Asincronía {#async}

Casi idéntico:

- `async function` → `async fn`.
- `await` → `.await` (postfijo).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` o
  `join(p1, p2).await` (devuelve una tupla).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Nuevo**: concurrencia estructurada mediante `nursery { ... }` — sin
advertencias de «unhandled rejection» porque el ámbito `nursery` garantiza que
cada hijo sea esperado o cancelado.

---

## Módulos {#modules}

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

Sin exportaciones por defecto — solo exportaciones con nombre. `self` para el módulo actual;
`super` para el módulo padre; `cog` para la raíz del cog actual.

---

## Manejo de errores {#error-handling}

Sin excepciones como mecanismo principal de errores:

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

// O con try/recover al combinar con `throws`:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Herramientas {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (conjunto de banderas estilo libtest) |
| `fast-check` | `@property` (integrado — los tipos de refinamiento alimentan al generador) |
| `jest --coverage` | `verum test --coverage` (instrumenta contadores de funciones; la exportación a disco aún no está implementada) |
| `jest-junit` | `verum test --format junit` (integrado) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (también acepta `verum.toml`) |
| `package.json` | `Verum.toml` (el mismo archivo) |

---

## Pruebas {#testing}

Las pruebas viven bajo `tests/`, nunca junto al código fuente. El ejecutor recorre
el directorio, despacha por atributo (`@test`, `@property`,
`@test_case`) y reporta cada una como una entrada discreta:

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

Equivalencias destacables:

- **Bloques `describe`** → dividir en archivos `tests/*.vr` separados.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` y comprobar que el `Result` sea `Result.Err`. (`assert_panics` suena como la equivalencia más cercana y actualmente no funciona — consulta la guía de pruebas.)
- **`test.each(...)`** → `@test_case(...)` (un atributo por fila).
- **`fc.assert(fc.property(...))`** → `@property` sobre una `fn` tipada.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

Salida para CI: `verum test --format junit > results.xml` es el reemplazo directo
de `jest-junit`. SARIF viene integrado para GitHub Code Scanning.

Referencia completa: **[Herramientas → Pruebas](/es/docs/tooling/testing)**.
Recorrido: **[Tutoriales → Recorrido de pruebas](/es/docs/tutorials/testing-walkthrough)**.

---

## Primeros escollos habituales {#common-first-pain-points}

1. **«¿Por qué compilar siquiera?»** — Verum compila a binarios nativos para ofrecer
   un rendimiento predecible y habilitar garantías estáticas sólidas.
2. **«¿Dónde está `any`?»** — `unknown` es el tipo superior; los valores deben
   acotarse mediante `match` o `is` antes de usarlos. No existe `any`
   intencionadamente — derrotaría al sistema de tipos.
3. **«¿Dónde está el tipado estructural?»** — Verum usa tipado nominal por
   seguridad. Dos registros estructuralmente idénticos son tipos diferentes.
   Escribe un bloque explícito `implement From<A> for B { fn from(value: A) -> B { ... } }`
   para convertir explícitamente (lo que también proporciona `Into<B>` mediante la
   implementación general estándar).
4. **«¿Dónde está el encadenamiento de métodos en cadenas?»** — `s.trim().to_uppercase().replace(&"A", &"B")`.
   Misma forma; algunos métodos toman `&Text` donde TS toma una cadena simple.
5. **«¿Por qué `List<T>` y no `T[]`?»** — `[T; N]` es un arreglo de tamaño fijo;
   `List<T>` es el dinámico. La distinción dual («arreglos frente a tuplas»)
   es más marcada que en TS.

---

## Véase también {#see-also}

- **[Recorrido del lenguaje](/es/docs/getting-started/tour)** — 10 minutos.
- **[Filosofía → honestidad semántica](/es/docs/foundations/semantic-honesty)**
  — por qué `List` y `Text`, no `Vec` y `String`.
- **[Tipos de refinamiento](/es/docs/language/refinement-types)** — la
  funcionalidad que TS ha estado deseando en silencio.
