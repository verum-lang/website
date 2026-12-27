---
sidebar_position: 2
title: З TypeScript
description: Для веброзробників — високорівневе зіставлення концепцій TS із Verum.
locale: "uk"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/uk/docs/migrating/from-typescript"
---

# Міграція з TypeScript {#migrating-from-typescript}

Verum поділяє прагнення TypeScript до статичної типізації, але йде
далі: типи перевіряються SMT-розв’язувачем, а не лише структурною
системою типів, і під час виконання від них не лишається нічого — вони повністю
стираються після верифікації.

:::tip{title="Перші 5 помилок компілятора, на які натрапляють розробники TypeScript"}
1. **Запозичені параметри `&Text` (`E400`):** `"hello"` має власний тип `Text`; передавайте `&"hello"`, коли сигнатура функції очікує `&Text`.
2. **Немає `null` або `undefined`:** необов’язкові значення використовують `Maybe.Some(v)` / `Maybe.None`, а операції, що можуть зазнати невдачі, повертають `Result.Ok(v)` / `Result.Err(e)` із `?`.
3. **Зарезервовані короткі ідентифікатори (`E071`):** слова на кшталт `view`, `checked`, `is` та `match` не можна зв’язувати в позиції змінної.
4. **Явний імпорт для допоміжних засобів ОС / середовища:** `List`, `Map`, `Set`, `Text`, `Maybe` і `Result` входять до прелюдії, тоді як аргументи CLI містяться в `mount core.base.env;`.
5. **Запуск SMT-верифікації:** `verum check` перевіряє лише типи; запускайте `verum verify`, щоб довести типи-уточнення та контракти.
:::

## Швидкий старт {#quick-start}

Запустіть цей приклад, щоб побачити, як номінальні сумарні типи Verum та `Maybe<T>` замінюють розмічені об’єднання TypeScript і `T | null | undefined`:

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

## Швидкий довідник {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (та сама синтаксична форма) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — повноцінні сумарні типи |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (те саме) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (те саме) |
| `Set<T>` | `Set<T>` (те саме) |
| `Array<T>`, `T[]` | `List<T>`, `[T; N]` для фіксованих масивів |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | `null` немає; використовуйте `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — верхній тип, його потрібно звужувати |
| `unknown` | `unknown` (той самий намір) |
| `never` | `!` — тип never |
| `keyof T`, `T[K]` | компіляційна рефлексія через `core.meta.contexts.TypeInfo` у `meta fn` |
| `as const` | `const NAME: T = ...;` у місці зв’язування |
| `readonly` | `&T` — посилання незмінні за замовчуванням; використовуйте `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")` (у функції з оголошенням `throws`) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (або `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (або `parse_json(s) -> Result<Data, DataError>` із володінням `Text`) |
| `JSON.stringify(v)` | `json.stringify(&v)` (або `json.stringify_pretty(&v)` / `data.to_json()`) |
| шаблонний літерал `` `hi ${x}` `` | `f"hi {x}"` (форматний літерал) |

---

## Типи — це не просто документація {#types-aren-t-just-documentation}

У TypeScript `x: number` — це підказка, яку компілятор перевіряє відповідно до
використання. У Verum `x: Int { self > 0 }` — це **твердження**, істинність якого
SMT-розв’язувач доводить у кожній точці виклику. Вартість під час виконання та
сама (нульова — усе стирається), але гарантії значно сильніші.

Приклад:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // помилка: неможливо довести x != 0
    if x != 0 {
        divide(10, x);                        // OK; потік керування звужує x
    }
}
```

---

## Без `null` / `undefined` {#no-null-undefined}

Використовуйте `Maybe<T>`:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

Опціональний ланцюжок `?.` працює так само:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Розмічені об’єднання ↔ сумарні типи {#discriminated-unions-sum-types}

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

Варіанти у Verum завжди допускають вичерпне зіставлення зі зразком (без
потреби перевіряти рядок `.kind`), і компілятор відхиляє
невичерпні зіставлення.

---

## Класи ↔ type + implement {#classes-type-implement}

Класів немає. Використовуйте запис + блок `implement`:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` є явним (`&self`, `&mut self`, `self`) — жодного прихованого `this`.

---

## Інтерфейси ↔ протоколи {#interfaces-protocols}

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

Інтерфейси можуть розширювати інші інтерфейси — `extends Base1 + Base2`.

---

## Узагальнення та службові типи {#generics-utility-types}

- `<T>` — працює так само.
- Обмеження: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Негативні обмеження**: `<T: Send + !Sync>` — немає еквівалента в TS.
- **Вищі роди (higher-kinded)**: `<F<_>: Functor>` — TS може робити щось подібне за допомогою
  умовних типів; Verum підтримує це безпосередньо.
- `keyof`, `typeof`, відображені типи (mapped types) → використовуйте компіляційну
  рефлексію через `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`,
  `TypeInfo.name_of<T>()` тощо) усередині `meta fn`. (Скорочення `@type_fields`
  та `@type_name` у позиції виразу наразі не реалізовані й відхиляються на
  етапі компіляції.)

---

## Асинхронність {#async}

Майже ідентично:

- `async function` → `async fn`.
- `await` → `.await` (постфіксний).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` або
  `join(p1, p2).await` (повертає кортеж).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Нове**: структурована конкурентність через `nursery { ... }` — жодних
попереджень про «необроблене відхилення» (unhandled rejection), бо область видимості `nursery` гарантує, що
кожна дочірня задача очікується або скасовується.

---

## Модулі {#modules}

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

Немає експортів за замовчуванням — лише іменовані експорти. `self` для поточного модуля;
`super` для батьківського модуля; `cog` для кореня поточного когу.

---

## Обробка помилок {#error-handling}

Винятки не є основним механізмом обробки помилок:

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

// Або з try/recover при поєднанні з `throws`:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Інструментарій {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (набір прапорців у стилі libtest) |
| `fast-check` | `@property` (вбудовано — типи-уточнення живлять генератор) |
| `jest --coverage` | `verum test --coverage` (інструментує лічильники функцій; експорт на диск ще не реалізовано) |
| `jest-junit` | `verum test --format junit` (вбудовано) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (також приймає `verum.toml`) |
| `package.json` | `Verum.toml` (той самий файл) |

---

## Тестування {#testing}

Тести розташовуються в `tests/`, ніколи поруч із вихідним кодом. Виконавець тестів обходить
каталог, запускає тести за атрибутами (`@test`, `@property`,
`@test_case`) і звітує про кожен як про окремий запис:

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

Помітні зіставлення:

- **блоки `describe`** → розбивайте на окремі файли `tests/*.vr`.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` і перевірка, що `Result` є `Result.Err`. (`assert_panics` виглядає як ближчий аналог, але наразі не працює — див. посібник із тестування.)
- **`test.each(...)`** → `@test_case(...)` (по одному атрибуту на рядок).
- **`fc.assert(fc.property(...))`** → `@property` на типізованій функції `fn`.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

Виведення для CI: `verum test --format junit > results.xml` — пряма заміна
для `jest-junit`. Формат SARIF вбудований для GitHub Code Scanning.

Повний довідник: **[Інструментарій → Тестування](/uk/docs/tooling/testing)**.
Покроковий посібник: **[Посібники → Практикум із тестування](/uk/docs/tutorials/testing-walkthrough)**.

---

## Типові початкові труднощі {#common-first-pain-points}

1. **«Навіщо взагалі компілювати?»** — Verum компілюється в нативні двійкові файли задля
   передбачуваної продуктивності та сильних статичних гарантій.
2. **«Де `any`?»** — верхнім типом є `unknown`; значення потрібно
   звужувати через `match` або `is` перед використанням. Типу `any` немає
   навмисно — він зруйнував би систему типів.
3. **«Де структурна типізація?»** — Verum використовує номінальну типізацію задля
   безпеки. Два структурно ідентичні записи є різними типами.
   Напишіть явний блок `implement From<A> for B { fn from(value: A) -> B { ... } }`
   для явного перетворення (який також надає `Into<B>` через стандартну
   універсальну реалізацію).
4. **«Де ланцюжки методів на рядках?»** — `s.trim().to_uppercase().replace(&"A", &"B")`.
   Та сама форма; деякі методи приймають `&Text` там, де TS приймає звичайний рядок.
5. **«Чому `List<T>`, а не `T[]`?»** — `[T; N]` — це масив фіксованого розміру;
   `List<T>` — динамічний. Подвійне розрізнення («масиви проти кортежів»)
   тут чіткіше, ніж у TS.

---

## Дивіться також {#see-also}

- **[Огляд мови](/uk/docs/getting-started/tour)** — 10 хвилин.
- **[Філософія → семантична чесність](/uk/docs/foundations/semantic-honesty)**
  — чому `List` і `Text`, а не `Vec` і `String`.
- **[Типи-уточнення](/uk/docs/language/refinement-types)** — можливість, про яку
  TS потайки мріяв.
