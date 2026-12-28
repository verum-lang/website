---
sidebar_position: 1
title: З Rust
description: Поконцептуальне зіставлення для розробників на Rust, які переходять на Verum.
locale: "uk"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/uk/docs/migrating/from-rust"
---

# Міграція з Rust {#migrating-from-rust}

Розробникам на Rust мова Verum видасться знайомою. Загальна карта відповідностей
нижче допоможе швидко почати писати код; тонкощі позначено за допомогою
**Відмінностей**.

:::tip{title="Перші 5 помилок компілятора, на які натрапляють розробники Rust"}
1. **Рядковий літерал замість `&Text` (`E400`):** `"hello"` має власний тип `Text`; передавайте `&"hello"` туди, де функція очікує `&Text`.
2. **Макроси Rust зі знаком `!`:** синтаксису макросів із `!` немає — пишіть `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"` та `@derive(...)`.
3. **Зарезервовані/неприв’язувані короткі слова (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` не можна використовувати як імена змінних.
4. **Шляхи використовують `.`, а не `::`:** пишіть `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (ніколи не використовуйте `::` у вихідному коді Verum).
5. **Контракти не спрацьовують під `verum check`:** `verum check` виконує лише перевірку типів; запускайте `verum verify`, щоб викликати SMT-розв’язувач для `requires`/`ensures`/уточнень.
:::

## Швидкий старт {#quick-start}

Запустіть цей стислий приклад, щоб відчути прямі відповідники Verum для `struct`, `impl`, `Vec`, `String` та `Option` із Rust:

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

## Швидкий довідник {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (те саме) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (атомарний підрахунок посилань; окремого неатомарного `Rc` немає) |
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
| `println!("{x}")` | `print(f"{x}")` — функція + форматний літерал |
| `format!("x = {}", x)` | `f"x = {x}"` — літерал, без макросу |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — оператор, без макросу |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (те саме) |
| оператор `?` | оператор `?` (те саме) |
| `async fn f() -> T` | `async fn f() -> T` (те саме) |
| `.await` | `.await` (те саме) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (підмодуль; крапковий запис `module a.b;` оголошує модульний шлях поточного файлу) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` — прийнятний синонім), `public(cog)`, `public(super)` |
| (немає еквівалента) | `public(in path)` — обмежити названим піддеревом |
| (немає еквівалента) | `protected` — обмежено модулем визначення у перевіряльнику доступу |
| `unsafe { ... }` | `unsafe { ... }` (те саме) |
| `&T` | `&T` (але з перевіркою CBGR) |
| `&'a T` | `&T` — CBGR перевіряє розіменування; `'a` розбирається синтаксично, але відкидається |
| (немає еквівалента) | `&checked T` — доведено безпечне посилання з нульовими накладними витратами |
| (немає еквівалента) | `&unsafe T` — неперевірене посилання з нульовими накладними витратами |
| `*const T`, `*mut T` | `*const T`, `*mut T` (те саме) |

Синтаксис модифікаторів видимості не означає ідентичних правил доступу з Rust.
`public(super)` (`pub(super)`) надає доступ лише безпосередньому батьківському модулю. `internal`
відрізняється від `public(cog)` і залишається обмеженим модулем визначення;
`protected` не надає доступу типам-реалізаціям або підмодулям через перевірку доступу.
Шляхи імпорту вихідного коду та завантаження проєкту також відрізняються тим,
як вони зберігають обмежені оголошення. Див.
[Модулі → видимість](/uk/docs/language/modules#visibility), перш ніж покладатися на
ці модифікатори як на межу імпорту.

---

## Володіння та запозичення {#ownership-borrowing}

Та сама базова модель. Відмінності:

**Жодних анотацій часу життя в сигнатурах.** Перевірка поколінь CBGR (посилання з поколіннями та повноваженнями) під час виконання
перебирає на себе те, що аналіз часів життя у Rust відстежував статично.
Синтаксис усе ще приймається — `fn f<'a>(x: &'a T)` розбирається — але
анотація часу життя відкидається і нічого не обмежує, тому вона не є
аварійним виходом для випадку, який CBGR не може виразити. Використовуйте `&checked T`, коли
хочете, щоб компілятор відхиляв код, який потребував би перевірки під час виконання.

**Три рівні посилань.** `&T` перевіряється через CBGR (проєктний бюджет < 15 нс,
зазвичай одиниці наносекунд на розіменування — одне локальне для кеш-лінії порівняння покоління+епохи).
Аналіз втечі (escape analysis) підвищує більшість `&T` до `&checked T` (нульова вартість) під час
компіляції. Використовуйте `&checked T` **явно**, коли хочете, щоб
компілятор відхилив код, який інакше змусив би до перевірки під час виконання.
`&unsafe T` призначено для FFI та примітивів.

**Жодної «боротьби з перевіряльником запозичень».** Більшість того, що розробнику на Rust
доводилося реструктурувати заради часів життя, Verum приймає безпосередньо — за невелику
вартість під час виконання, яку аналіз втечі (escape analysis) часто усуває.

---

## Переліки → сумарні типи {#enums-sum-types}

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

Конструювання має вигляд `Shape.Circle { radius: 1.0 }` (через крапку) —
конструктори варіантів розташовані у просторі імен типу.

---

## Трейти → протоколи {#traits-protocols}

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

`trait` → `type ... is protocol`. Асоційовані типи записуються як `type Item;`
(так само). Методи за замовчуванням надаються в тілі протоколу.

**Розширення протоколів**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Когерентність**: те саме «правило сиріт» (orphan rule), що й у Rust — принаймні один із
пари «протокол або тип» має належати когу, який надає реалізацію.
Перекривні реалізації без `@specialize` є жорсткими помилками
(`error<E405>`) за типової суворої когерентності (`strict`), тоді як
неперекривні реалізації-сироти наразі видають попередження `[coherence]`
замість провалу компіляції. Ставтеся до цього попередження як до помилки,
яку слід виправити (використовуйте обгортку-новий тип, коли поєднуєте
зовнішні типи та протоколи).

---

## Обробка помилок {#error-handling}

- `Result<T, E>` — ідентичний API (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — ідентичний API.
- Сумарні типи помилок у стилі `thiserror`: реалізуйте `Display` (і `Debug`)
  явно на своєму сумарному типі (на звичайному шляху компіляції вбудовані
  виведення розгортають `Clone`, `Hash`, `PartialEq`, `Eq`, а також `Ord`/`Default`
  для записів; `@derive(Debug, Display, Error)` наразі видає `W0507`).
- `anyhow::Error`: використовуйте `core.base.result.Error` (також експортований як
  `core.base.Error` — легковаговий універсальний тип із полем `message: Text`)
  плюс власні типізовані помилки там, де це важливо.

**`throws(E)`**: для функцій, які можуть кидати конкретний тип помилки —
як у Swift 6. Усередині використовується `throw E`, а для поширення — `?`.

**`try { } recover { } finally { }`**: структурована обробка помилок.
Схожа на блок `match`, але на рівні інструкцій, із гарантованим
очищенням.

---

## Ітератори {#iterators}

Та сама ментальна модель. Кожна колекція має `.iter()`, `.iter_mut()`,
`.into_iter()`. Усі комбінатори (`map`, `filter`, `fold` тощо)
доступні. Див. [stdlib → base → Iterator](/uk/docs/stdlib/base#iterator-and-adapters).

---

## Макроси {#macros}

Жодних `!`. Усе через `@`:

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
print(f"hi {x}");              // виклик функції + форматний літерал
let s = f"hi {x}";             // Text через форматний літерал
let xs = [1, 2, 3];            // літерал списку, взагалі без макросу
@derive(Clone)
type Foo is { ... };            // атрибут
```

**Написання власного процедурного макросу**: `meta fn` + `quote { ... }`.
Див. [метапрограмування](/uk/docs/language/meta/overview).

---

## Асинхронність {#async}

- `async fn`, `.await`, `Future<Output = T>` — те саме.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — без макросу, вираз із ключовим словом.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (або `channel<T>()` для необмеженого каналу).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → вбудований `nursery { ... }` — повністю
  структурована конкурентність.
- Жодного пакування в `Pin<Box<Future>>` для async-trait — протоколи підтримують
  асинхронні методи нативно.

---

## Без std / вбудовані системи {#no-std-embedded}

`Verum.toml` (також приймає `verum.toml`):

```toml
[language]
profile = "systems"          # дозволяє unsafe + сирі вказівники

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # або використовуйте @cfg(runtime = "embedded") у коді
```

Замість `#![no_std]` оголосіть профіль `systems` і закрийте
код, що потребує алокатора, атрибутом `@cfg(runtime = "embedded")`. Стандартна
бібліотека Verum уніфікована під `core`; коли активна вбудована конфігурація
середовища виконання, залежні від ОС рівні середовища виконання виключаються,
а вбудований код орієнтується на стек або сховище з власним алокатором.

---

## Небезпечний код (Unsafe) {#unsafe}

Блоки `unsafe { ... }`, `unsafe fn`, блоки `extern "C"` — та сама
форма. Додатково: `&unsafe T` як явний рівень посилання (вам
не потрібно обгортати його в блок `unsafe`, щоб утримувати таке посилання; `unsafe` потрібен
для розіменування).

---

## Верифікація — нова частина {#verification-the-new-part}

Саме заради цього існує Verum. У Rust немає еквівалента.

**Типи-уточнення**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Система типів відхиляє виклики, які не можуть довести `b != 0`. Рушій формальної
верифікації доводить це там, де може; аналіз потоку звужує типи крізь
потік керування; скрізь, де компілятор не може це довести, ви отримуєте
детальну діагностику з контрприкладом.

**Контракти**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // перевіряється статично
{ ... }
```

Поступово переходьте за етапами:
1. Почніть із `@verify(runtime)` — типи-уточнення як твердження під час виконання.
2. Додайте типи-уточнення туди, де інваріант має значення.
3. Підвищте до `@verify(formal)` — рушій формальної верифікації доводить зобов’язання.
4. Переходьте на `@verify(thorough)` для обов’язкових перевірок інваріантів, фреймів і завершуваності, `@verify(reliable)` для незалежної перехресної валідації двома рушіями або `@verify(certified)` для експортованих сертифікатів доведення, перевірених ядром.

Див. [поступова верифікація](/uk/docs/verification/gradual-verification).

---

## Інструментарій {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (набір прапорців, сумісний із libtest; див. нижче) |
| `cargo bench` | `verum bench` (вибірка за часовим бюджетом, базові лінії) |
| макрос `proptest!` | атрибут `@property fn(args)` — вбудовано, без крейту |
| `cargo-llvm-cov` | `verum test --coverage` (інструментує лічильники функцій; експорт на диск/`llvm-cov` ще не реалізовано) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (також приймає `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (також приймає `verum.lock`) |
| `rustup` | не потрібен — `verum` є єдиним автономним двійковим файлом |

---

## Тестування {#testing}

Інтерфейс тестування Verum вбудовано у двійковий файл `verum` — не потрібно
встановлювати окремі крейти `proptest`, `criterion` або `insta`
(`verum test --coverage` також додає базову інструментацію лічильників функцій,
хоча експорт на диск/`llvm-cov` ще не реалізовано). Ментальне відображення
загалом подібне до `libtest`, із нативним тестуванням властивостей:

```rust
// Rust — окремі крейти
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
// Verum — вбудовано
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

Помітні відмінності:

- **Немає `#[cfg(test)]`** — тести живуть у `tests/`, ніколи вбудовано поруч із кодом.
  Пофайлова структура замінює шаблонний код `mod tests`.
- **Немає блоку `proptest!`** — `@property` є звичайним атрибутом на
  звичайній функції `fn`. Типи-уточнення живлять генератор, усуваючи
  більшу частину шаблонного коду `Strategy`.
- **Вбудована база регресій** — невдалі початкові числа (seeds) зберігаються до
  `target/test/pbt-regressions.json` і відтворюються першими; зафіксуйте її в коміті для
  постійного покриття в CI. Окремий файл на кшталт `proptest-regressions/` не потрібен.
- **Вбудовані базові лінії** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` постачаються разом із двійковим файлом.
  Формати виведення охоплюють `table`, `json`, `csv` та `markdown`.
- **Формати виведення**: `--format pretty | terse | json | junit | tap | sarif`.
  Адаптери на кшталт `cargo2junit` чи `tap-junit` не потрібні.

Повний довідник наведено в **[Інструментарій → Тестування](/uk/docs/tooling/testing)**;
покроковий посібник **[Посібники → Практикум із тестування](/uk/docs/tutorials/testing-walkthrough)**
відтворює цикл розробки через тестування, якого очікує розробник на Rust.

---

## Типові початкові труднощі {#common-first-pain-points}

1. **«Чому немає часів життя?»** — CBGR (посилання з поколіннями та повноваженнями) обробляє більшість випадків під час виконання. Використовуйте
   `&checked T`, коли хочете, щоб компілятор гарантував нульові накладні витрати.
2. **«Чому конструктор використовує крапку?»** — Варіанти та асоційовані
   функції містяться у просторі імен типу (`Shape.Circle { ... }`,
   `List.new()`). Узгоджено для записів, сумарних типів і протоколів.
3. **«Де `cargo add`?»** — `verum deps add <dep>`. Дієслова
   для залежностей живуть під `deps` (`add` / `remove` / `update` /
   `list`), а дієслова для реєстру — під `package` (`publish` /
   `search` / `install`).
4. **«Як зробити `Box<dyn Trait>`?»** — `Heap<dyn Protocol>`.
5. **«Де `mem::replace` / `mem::take`?»** — `core.base.memory.replace`
   (також `core.intrinsics.memory.replace`) замінює значення на місці та
   повертає попереднє; `core.base.memory.take` замінює значення з `Default`
   на `T.default()` і повертає попереднє. `Maybe<T>` також надає
   `take(&mut self) -> Maybe<T>`. (Зауважте, що `List.take(n)` не має до цього стосунку — він
   повертає перші `n` елементів.)
6. **«Чому `f"{x}"`, а не `format!("{x}")`?»** — форматні рядки є
   літералами, а не макросами. Компілятор перевіряє їх сам.

---

## Дивіться також {#see-also}

- **[Огляд мови](/uk/docs/getting-started/tour)** — 10-хвилинний експрес-курс.
- **[Інженерні принципи](/uk/docs/foundations/principles)** — чому Verum обрав
  інші архітектурні рішення.
- **[Спектр верифікації](/uk/docs/verification/gradual-verification)**
  — можливість, якої немає в Rust.
