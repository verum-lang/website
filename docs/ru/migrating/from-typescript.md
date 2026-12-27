---
sidebar_position: 2
title: Переход с TypeScript
description: Для веб-разработчиков — обзорное сопоставление концепций TypeScript с Verum.
locale: "ru"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/ru/docs/migrating/from-typescript"
---

# Переход с TypeScript {#migrating-from-typescript}

Verum разделяет стремление TypeScript к статическим типам, но идёт
дальше: типы проверяются SMT-решателем, а не только структурной
системой типов, и во время выполнения от них ничего не остаётся — после верификации они полностью
стираются.

:::tip{title="Первые 5 ошибок компилятора, с которыми сталкиваются TypeScript-разработчики"}
1. **Заимствованные параметры `&Text` (`E400`):** `"hello"` — это владеемый `Text`; передавайте `&"hello"`, когда сигнатура функции ожидает `&Text`.
2. **Нет `null` и `undefined`:** для необязательных значений используйте `Maybe.Some(v)` / `Maybe.None`, а функции, способные завершиться ошибкой, возвращают `Result.Ok(v)` / `Result.Err(e)` с оператором `?`.
3. **Зарезервированные короткие идентификаторы (`E071`):** слова вроде `view`, `checked`, `is` и `match` нельзя связывать как имена переменных.
4. **Явный импорт вспомогательных средств ОС / окружения:** `List`, `Map`, `Set`, `Text`, `Maybe` и `Result` входят в прелюдию, а аргументы командной строки находятся в `mount core.base.env;`.
5. **Запуск SMT-верификации:** `verum check` проверяет только типы; запускайте `verum verify` для доказательства типов-уточнений и контрактов.
:::

## Быстрый старт {#quick-start}

Запустите этот пример, чтобы увидеть, как номинативные суммы типов Verum и `Maybe<T>` заменяют размеченные объединения TypeScript и `T | null | undefined`:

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

## Краткий справочник {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (та же синтаксическая форма) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — полноценные суммы типов |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (то же) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (то же) |
| `Set<T>` | `Set<T>` (то же) |
| `Array<T>`, `T[]` | `List<T>`, `[T; N]` для массивов фиксированного размера |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | `null` отсутствует; используйте `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — верхний тип, требует сужения |
| `unknown` | `unknown` (тот же смысл) |
| `never` | `!` — тип never |
| `keyof T`, `T[K]` | рефлексия во время компиляции через `core.meta.contexts.TypeInfo` в `meta fn` |
| `as const` | `const NAME: T = ...;` в месте связывания |
| `readonly` | `&T` — ссылки неизменяемы по умолчанию; используйте `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")` (в функции, объявленной с `throws`) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (или `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (или `parse_json(s) -> Result<Data, DataError>` с владеемым `Text`) |
| `JSON.stringify(v)` | `json.stringify(&v)` (или `json.stringify_pretty(&v)` / `data.to_json()`) |
| шаблонный литерал `` `hi ${x}` `` | `f"hi {x}"` (литерал форматирования) |

---

## Типы — это не просто документация {#types-aren-t-just-documentation}

В TypeScript `x: number` — это подсказка, которую компилятор сверяет с
использованием. В Verum `x: Int { self > 0 }` — это **утверждение (пропозиция)**, истинность которого SMT-решатель
доказывает в каждой точке вызова. Стоимость во время выполнения
такая же (нулевая — всё стирается), но гарантии намного сильнее.

Пример:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // ошибка: не удаётся доказать x != 0
    if x != 0 {
        divide(10, x);                        // OK; поток управления сужает x
    }
}
```

---

## Отсутствие `null` / `undefined` {#no-null-undefined}

Используйте `Maybe<T>`:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

Опциональная цепочка `?.` работает так же:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Размеченные объединения ↔ суммы типов {#discriminated-unions-sum-types}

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

Варианты в Verum всегда можно исчерпывающе сопоставлять с образцом (без
необходимости проверять строку `.kind`), а компилятор отвергает
неисчерпывающие ветвления `match`.

---

## Классы ↔ type + implement {#classes-type-implement}

Классов нет. Используйте запись + блок `implement`:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` передаётся явно (`&self`, `&mut self`, `self`) — никакого скрытого `this`.

---

## Интерфейсы ↔ протоколы {#interfaces-protocols}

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

Интерфейсы могут расширять другие интерфейсы — `extends Base1 + Base2`.

---

## Обобщения и утилитарные типы {#generics-utility-types}

- `<T>` — работает так же.
- Ограничения: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Отрицательные ограничения**: `<T: Send + !Sync>` — в TS эквивалента нет.
- **Типы высших родов**: `<F<_>: Functor>` — TS отчасти имитирует это через
  условные типы; Verum поддерживает это напрямую.
- `keyof`, `typeof`, mapped types → используйте рефлексию во время компиляции через `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`, `TypeInfo.name_of<T>()` и др.) внутри `meta fn`. (Сокращённые формы `@type_fields` и `@type_name` в позиции выражения сейчас не реализованы и отклоняются на этапе компиляции.)

---

## Асинхронность {#async}

Почти идентично:

- `async function` → `async fn`.
- `await` → `.await` (постфиксный).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` или
  `join(p1, p2).await` (возвращает кортеж).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Новое**: структурированная конкурентность через `nursery { ... }` — никаких
предупреждений об «unhandled rejection», поскольку область видимости `nursery` гарантирует,
что каждая дочерняя задача будет либо ожидаться, либо отменена.

---

## Модули {#modules}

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

Экспортов по умолчанию нет — только именованные экспорты. `self` для текущего модуля;
`super` для родительского модуля; `cog` для корня текущего `cog`.

---

## Обработка ошибок {#error-handling}

Исключения не используются как основной механизм обработки ошибок:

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
// Verum: Result + ?
fn load(input: &Text) -> Result<Output, JsonError> {
    let x = json.parse(input)?;
    process(x)
}

// Или через try/recover при сочетании с throws:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Инструментарий {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (набор флагов в стиле libtest) |
| `fast-check` | `@property` (встроено — типы-уточнения питают генератор) |
| `jest --coverage` | `verum test --coverage` (инструментирует счётчики функций; экспорт на диск ещё не реализован) |
| `jest-junit` | `verum test --format junit` (встроено) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (также принимается `verum.toml`) |
| `package.json` | `Verum.toml` (тот же файл) |

---

## Тестирование {#testing}

Тесты располагаются в `tests/`, никогда рядом с исходным кодом. Раннер обходит
каталог, распределяет запуски по атрибутам (`@test`, `@property`,
`@test_case`) и сообщает о каждом как об отдельной записи:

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

Примечательные соответствия:

- **Блоки `describe`** → разбивайте на отдельные файлы `tests/*.vr`.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` и проверка, что `Result` равен `Result.Err`. (`assert_panics` выглядит более близким соответствием, но сейчас не работает — см. руководство по тестированию.)
- **`test.each(...)`** → `@test_case(...)` (по одному атрибуту на строку).
- **`fc.assert(fc.property(...))`** → `@property` на типизированной функции `fn`.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

Вывод для CI: `verum test --format junit > results.xml` — прямая замена
для `jest-junit`. Поддержка SARIF для GitHub Code Scanning встроена.

Полный справочник: **[Инструментарий → Тестирование](/ru/docs/tooling/testing)**.
Пошаговое руководство: **[Руководства → Пошаговое руководство по тестированию](/ru/docs/tutorials/testing-walkthrough)**.

---

## Частые первые трудности {#common-first-pain-points}

1. **«Зачем вообще компилировать?»** — Verum компилируется в нативные бинарные файлы ради
   предсказуемой производительности и обеспечения строгих статических гарантий.
2. **«Где `any`?»** — `unknown` является верхним типом; перед использованием значения нужно
   сузить через `match` или `is`. Типа `any` нет
   намеренно — он разрушил бы систему типов.
3. **«Где структурная типизация?»** — Verum использует номинативную типизацию ради
   безопасности. Две структурно идентичные записи — это разные типы.
   Напишите явный блок `implement From<A> for B { fn from(value: A) -> B { ... } }`
   для явного преобразования (что также предоставляет `Into<B>` через
   стандартную общую реализацию).
4. **«Где цепочки вызовов методов на строках?»** — `s.trim().to_uppercase().replace(&"A", &"B")`.
   Форма та же; некоторые методы принимают `&Text` там, где TS принимает обычную строку.
5. **«Почему `List<T>`, а не `T[]`?»** — `[T; N]` — это массив фиксированного размера;
   `List<T>` — динамический. Двойное различие («массивы против кортежей»)
   выражено резче, чем в TS.

---

## Смотрите также {#see-also}

- **[Обзор языка](/ru/docs/getting-started/tour)** — 10 минут.
- **[Философия → семантическая честность](/ru/docs/foundations/semantic-honesty)**
  — почему `List` и `Text`, а не `Vec` и `String`.
- **[Типы-уточнения](/ru/docs/language/refinement-types)** — возможность,
  о которой в глубине души мечтает TS.
