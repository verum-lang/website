---
sidebar_position: 1
title: Переход с Rust
description: Сопоставление концепций для Rust-разработчиков, переходящих на Verum.
locale: "ru"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/ru/docs/migrating/from-rust"
---

# Переход с Rust {#migrating-from-rust}

Verum покажется знакомым разработчикам на Rust. Обзорное сопоставление
ниже поможет быстро начать писать код; тонкости отмечены как
**Различия**.

:::tip{title="Первые 5 ошибок компилятора, с которыми сталкиваются Rust-разработчики"}
1. **Строковый литерал для `&Text` (`E400`):** `"hello"` имеет владеемый тип `Text`; передавайте `&"hello"`, где функция ожидает `&Text`.
2. **Макросы Rust с `!`:** синтаксиса макросов с `!` нет — пишите `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"` и `@derive(...)`.
3. **Зарезервированные короткие слова (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` нельзя использовать как имена переменных.
4. **В путях используется `.`, а не `::`:** пишите `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (никогда `::` в исходном коде Verum).
5. **Контракты не проверяются при `verum check`:** `verum check` выполняет только проверку типов; запускайте `verum verify`, чтобы вызвать SMT-решатель для `requires`/`ensures`/уточнений.
:::

## Быстрый старт {#quick-start}

Запустите этот компактный пример, чтобы почувствовать прямые аналоги `struct`, `impl`, `Vec`, `String` и `Option` из Rust в Verum:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Краткий справочник {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (то же) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (атомарный подсчёт ссылок; отдельного неатомарного `Rc` нет) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — функция + литерал форматирования |
| `format!("x = {}", x)` | `f"x = {x}"` — литерал, без макроса |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — оператор, без макроса |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (то же) |
| оператор `?` | оператор `?` (то же) |
| `async fn f() -> T` | `async fn f() -> T` (то же) |
| `.await` | `.await` (то же) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (подмодуль; запись с точкой `module a.b;` объявляет путь модуля текущего файла) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` — допустимый синоним), `public(cog)`, `public(super)` |
| (нет эквивалента) | `public(in path)` — ограничение именованным поддеревом |
| (нет эквивалента) | `protected` — ограничено определяющим модулем проверщиком доступа |
| `unsafe { ... }` | `unsafe { ... }` (то же) |
| `&T` | `&T` (но проверяется CBGR) |
| `&'a T` | `&T` — CBGR проверяет разыменование; `'a` парсится, но отбрасывается |
| (нет эквивалента) | `&checked T` — ссылка с доказанной безопасностью и нулевыми накладными расходами |
| (нет эквивалента) | `&unsafe T` — непроверяемая ссылка с нулевыми накладными расходами |
| `*const T`, `*mut T` | `*const T`, `*mut T` (то же) |

Написания модификаторов видимости не означают идентичных с Rust правил доступа.
`public(super)` (`pub(super)`) предоставляет доступ только непосредственному
родительскому модулю. `internal` отличается от `public(cog)` и остаётся
ограниченным определяющим модулем; `protected` при проверке доступа не даёт
доступа реализующим типам или подмодулям. Пути импорта исходного кода и загрузки
проекта также различаются тем, как они сохраняют ограниченные объявления.
Обратитесь к разделу [Модули → видимость](/ru/docs/language/modules#visibility),
прежде чем полагаться на эти модификаторы как на границу импорта.

---

## Владение и заимствование {#ownership-borrowing}

Та же базовая модель. Различия:

**Без аннотаций времён жизни в сигнатурах.** Проверка поколений во время выполнения в CBGR (ссылки с поколениями и возможностями)
берёт на себя то, что в Rust статически отслеживал анализ времён жизни.
Синтаксис по-прежнему принимается — `fn f<'a>(x: &'a T)` разбирается парсером — но
аннотация времени жизни отбрасывается и ничего не ограничивает, поэтому она не служит
лазейкой для случаев, которые CBGR не способен выразить. Используйте `&checked T`, когда
хотите, чтобы компилятор отвергал код, требующий проверки во время выполнения.

**Три уровня ссылок.** `&T` проверяется CBGR (проектный бюджет < 15 нс,
обычно единицы наносекунд на разыменование — одно локальное для кэш-линии
сравнение поколения и эпохи).
Анализ ускользания повышает большинство `&T` до `&checked T` (нулевая стоимость) на этапе
компиляции. Используйте `&checked T` **явно**, когда хотите, чтобы
компилятор отвергал код, который иначе потребовал бы проверки во время выполнения.
`&unsafe T` предназначен для FFI и примитивов.

**Без «борьбы с borrow checker».** Большинство конструкций, которые Rust-разработчику
приходилось перестраивать ради времён жизни, Verum принимает напрямую — ценой небольших
накладных расходов во время выполнения, которые анализ ускользания часто устраняет.

---

## Перечисления → суммы типов {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Конструирование выполняется как `Shape.Circle { radius: 1.0 }` (через точку) —
конструкторы вариантов находятся в пространстве имён типа.

---

## Типажи (traits) → протоколы {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. Ассоциированные типы задаются как `type Item;`
(так же). Методы по умолчанию определяются в теле протокола.

**Расширение протокола**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Когерентность**: то же «правило сирот» (orphan rule), что и в Rust — хотя бы один из
протокола или типа должен принадлежать тому `cog`, который предоставляет реализацию.
Перекрывающиеся реализации без `@specialize` являются жёсткой ошибкой
(`error<E405>`) при когерентности `strict` по умолчанию, тогда как
неперекрывающиеся реализации-сироты в настоящее время выдают предупреждение
`[coherence]` вместо сбоя компиляции. Относитесь к этому предупреждению как к
ошибке, которую следует исправить (используйте обёртку-новый тип при связывании
чужих типов и протоколов).

---

## Обработка ошибок {#error-handling}

- `Result<T, E>` — идентичный API (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — идентичный API.
- Типы-суммы ошибок в стиле `thiserror`: реализуйте `Display` (и `Debug`)
  явно для вашего типа-суммы (на обычном пути компиляции встроенные
  директивы `@derive` раскрывают `Clone`, `Hash`, `PartialEq`, `Eq`, а также
  `Ord`/`Default` для записей; `@derive(Debug, Display, Error)` в настоящее
  время выдаёт `W0507`).
- `anyhow::Error`: используйте `core.base.result.Error` (также экспортируется как
  `core.base.Error` — легковесный универсальный тип с полем `message: Text`),
  а также собственные типизированные ошибки там, где это важно.

**`throws(E)`**: для функций, которые могут выбрасывать конкретный тип ошибки —
как в Swift 6. Внутри используется `throw E`, а `?` — для пробрасывания.

**`try { } recover { } finally { }`**: структурированная обработка ошибок.
Похоже на блок `match`, но на уровне инструкций и с гарантированной
очисткой.

---

## Итераторы {#iterators}

Та же ментальная модель. У каждой коллекции есть `.iter()`, `.iter_mut()`,
`.into_iter()`. Все комбинаторы (`map`, `filter`, `fold` и др.)
присутствуют. См. [stdlib → base → Iterator](/ru/docs/stdlib/base#iterator-and-adapters).

---

## Макросы {#macros}

Никаких `!`. Всё через `@`:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // вызов функции + литерал форматирования
let s = f"hi {x}";             // Text через литерал форматирования
let xs = [1, 2, 3];            // литерал списка, вообще без макроса
@derive(Clone)
type Foo is { ... };            // атрибут
```

**Написание собственных процедурных макросов**: `meta fn` + `quote { ... }`.
См. [метапрограммирование](/ru/docs/language/meta/overview).

---

## Асинхронность {#async}

- `async fn`, `.await`, `Future<Output = T>` — то же самое.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — без макроса, ключевое выражение.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (или `channel<T>()` для неограниченного канала).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → встроенный `nursery { ... }` — полностью
  структурированная конкурентность.
- Никакой упаковки в `Pin<Box<Future>>` ради async-trait — протоколы поддерживают
  асинхронные методы нативно.

---

## No-std / встраиваемые системы {#no-std-embedded}

`Verum.toml` (также принимается `verum.toml`):

```toml
[language]
profile = "systems"          # разрешает unsafe и сырые указатели

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # или используйте @cfg(runtime = "embedded") в коде
```

Вместо `#![no_std]` укажите профиль `systems` и отделите код,
требующий аллокатор, с помощью `@cfg(runtime = "embedded")`. Стандартная
библиотека Verum объединена под `core`; когда активна конфигурация встраиваемой
среды выполнения, зависящие от ОС слои среды выполнения опускаются, а
встраиваемый код ориентируется на стек или хранилище пользовательского аллокатора.

---

## Unsafe {#unsafe}

Блоки `unsafe { ... }`, `unsafe fn`, блоки `extern "C"` — та же
форма. Дополнительно: `&unsafe T` как явный уровень ссылок (вам
не нужно оборачивать код в блок `unsafe`, чтобы просто хранить такую ссылку; `unsafe`
нужен только для разыменования).

---

## Верификация — новая возможность {#verification-the-new-part}

В этом заключается смысл существования Verum. В Rust эквивалента нет.

**Типы-уточнения**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Система типов отклоняет вызывающий код, который не может доказать `b != 0`. Движок
формальной верификации доказывает это там, где возможно; анализ потока сужает типы вдоль
потока управления; везде, где компилятор не может доказать условие, вы получаете
подробную диагностику с контрпримером.

**Контракты**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // проверяется статически
{ ... }
```

Повышайте уровень строгости поэтапно:
1. Начните с `@verify(runtime)` — уточнения работают как утверждения во время выполнения.
2. Добавьте типы-уточнения там, где важен инвариант.
3. Перейдите на `@verify(formal)` — движок формальной верификации доказывает обязательства.
4. Переходите к `@verify(thorough)` для обязательных проверок инвариантов, рамок и завершения, к `@verify(reliable)` для независимой перекрёстной проверки двумя движками или к `@verify(certified)` для проверяемых ядром экспортируемых сертификатов доказательства.

См. [постепенная верификация](/ru/docs/verification/gradual-verification).

---

## Инструментарий {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (набор флагов, совместимый с libtest; см. ниже) |
| `cargo bench` | `verum bench` (сэмплирование по бюджету времени, базовые линии) |
| макрос `proptest!` | атрибут `@property fn(args)` — встроенный, без отдельного крейта |
| `cargo-llvm-cov` | `verum test --coverage` (инструментирует счётчики функций; экспорт на диск/`llvm-cov` ещё не реализован) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (также принимается `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (также принимается `Verum.lock`) |
| `rustup` | не нужен — `verum` является единым самодостаточным бинарным файлом |

---

## Тестирование {#testing}

Поверхность тестирования Verum встроена в бинарный файл `verum` — не нужно
устанавливать отдельные крейты `proptest`, `criterion` или `insta`
(`verum test --coverage` также добавляет базовую инструментацию счётчиков
функций, хотя экспорт на диск/`llvm-cov` ещё не реализован). Ментальная
модель в целом соответствует libtest, но со встроенным тестированием на основе
свойств:

```rust
// Rust — отдельные крейты
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — встроено
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Заметные различия:

- **Нет `#[cfg(test)]`** — тесты живут в каталоге `tests/`, никогда не внутри модулей.
  Пофайловая структура заменяет шаблонный код `mod tests`.
- **Нет блока `proptest!`** — `@property` является обычным атрибутом на
  обычной функции. Типы-уточнения питают генератор, устраняя
  большую часть шаблонного кода `Strategy`.
- **Встроенная база регрессий** — падающие сиды сохраняются в
  `target/test/pbt-regressions.json` и воспроизводятся первыми; закоммитьте этот файл для
  постоянного покрытия в CI. Отдельного файла вроде `proptest-regressions/` нет.
- **Встроенные базовые линии (baselines)** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` поставляются вместе с бинарным файлом.
  Форматы вывода включают `table`, `json`, `csv` и `markdown`.
- **Форматы вывода**: `--format pretty | terse | json | junit | tap | sarif`.
  Не нужны адаптеры вроде `cargo2junit` или `tap-junit`.

Полный справочник находится в разделе **[Инструментарий → Тестирование](/ru/docs/tooling/testing)**;
а пошаговое руководство **[Руководства → Пошаговое руководство по тестированию](/ru/docs/tutorials/testing-walkthrough)**
повторяет цикл разработки через тестирование, который ожидает увидеть Rust-разработчик.

---

## Частые первые трудности {#common-first-pain-points}

1. **«Почему нет времён жизни?»** — CBGR обрабатывает большинство случаев во время выполнения. Используйте
   `&checked T`, когда хотите, чтобы компилятор гарантировал нулевые накладные расходы.
2. **«Почему конструктор пишется через точку?»** — Варианты и ассоциированные
   функции находятся в пространстве имён типа (`Shape.Circle { ... }`,
   `List.new()`). Это единообразно для записей, типов-сумм и протоколов.
3. **«Где `cargo add`?»** — `verum deps add <dep>`. Команды
   работы с зависимостями находятся под `deps` (`add` / `remove` / `update` /
   `list`), а команды реестра — под `package` (`publish` /
   `search` / `install`).
4. **«Как написать `Box<dyn Trait>`?»** — `Heap<dyn Protocol>`.
5. **«Где `mem::replace` / `mem::take`?»** — `core.base.memory.replace`
   (также `core.intrinsics.memory.replace`) заменяет значение на месте и
   возвращает предыдущее; `core.base.memory.take` заменяет значение с
   реализацией `Default` на `T.default()` и возвращает предыдущее. У `Maybe<T>`
   также есть `take(&mut self) -> Maybe<T>`. (Обратите внимание, что
   `List.take(n)` к этому не относится — он возвращает первые `n` элементов.)
6. **«Почему `f"{x}"`, а не `format!("{x}")`?»** — строки форматирования являются
   литералами, а не макросами. Их проверяет компилятор.

---

## Смотрите также {#see-also}

- **[Обзор языка](/ru/docs/getting-started/tour)** — 10-минутный экспресс-курс.
- **[Инженерные принципы](/ru/docs/foundations/principles)** — почему в Verum приняты
  иные проектные решения.
- **[Спектр верификации](/ru/docs/verification/gradual-verification)**
  — возможность, которой нет в Rust.
