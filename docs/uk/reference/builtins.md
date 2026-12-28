---
sidebar_position: 8
title: "Вбудовані функції"
description: "Авторитетний реєстр вбудованих функцій, наданих компілятором Verum, примітивних типів і мовних конструкцій без макросів."
locale: "uk"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/uk/docs/reference/builtins"
---

# Вбудовані функції {#built-in-functions}

У Verum **немає макросів із суфіксом `!`**. Повсякденні операції, як-от `print`,
`assert`, `panic` та `join`, викликаються за звичайним синтаксисом виклику
функцій, інтерполяція рядків використовує літерали `f"..."`, перевірка шаблонів
використовує оператор `is`, а метапрограмування часу компіляції — префікс `@`
(`@cfg`, `@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Посилання на граматику (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## Введення/виведення {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

Форматує `value` і записує його до стандартного виводу з наступним переведенням
рядка. Використовуйте форматний літерал `f"..."`, коли потрібно вивести кілька
значень або відформатованих полів:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` є вбудованою функцією компілятора з **обчислювальною властивістю** `IO`
часу компіляції (тому її виклик усередині `pure fn` відхиляється на етапі
компіляції). Вона **не** потребує клаузи контекстів часу виконання `using [...]` —
користувацькі контексти часу виконання (`Logger`, `Database`, `Clock`, …)
залишаються явними через `using [...]` та `provide`.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

Записує `value` до стандартного потоку помилок. Як і `print`, має обчислювальну
властивість `IO` і не потребує клаузи контекстів `using [...]`.

```verum
eprint(f"Error: could not open {path}");
```

Для низькорівневих дескрипторів потоків (`stdout()`, `stderr()`, `stdin()`, `read_line()`)
підключіть `core.io.stdio`.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Форматує `value` за допомогою його реалізації `Debug`, записує результат у
стандартний потік помилок із переведенням рядка та повертає `value` без змін,
щоб виклик можна було вставити безпосередньо у вираз. Експортується з
`core.base.panic` і входить до `core.prelude`.

```verum
let total = dbg(a + b) * 2;
```

---

## Твердження {#assertions}

Твердження перевіряють інваріанти під час виконання та викликають `panic` у разі
порушення. У режимі `@verify(static)` або `@verify(formal)` верифікатор також
перевіряє їх статично, тож доведений контрприклад виявляється на етапі
компіляції.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Викликає паніку, якщо `condition` не дорівнює `true`.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Обидва твердження обчислюють `left`, а потім `right` по одному разу,
використовуючи ту саму перевірку рівності, що й `left == right`. `assert_eq`
панікує, коли вони відрізняються; `assert_ne` панікує, коли вони рівні. Передайте
третій аргумент типу `Text`, щоб перевизначити типове повідомлення про збій.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Ідентичне до `assert` у налагоджувальних збірках і **повністю усувається в
релізних збірках** (`verum build --release`) — сама умова не обчислюється, коли
налагоджувальні твердження вимкнені. Використовуйте для дорогих перевірок
інваріантів на гарячих шляхах.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

Модуль `core.base.panic` (реекспортований у `core.prelude`) також надає
`debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`,
`assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`,
`assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`,
`catch_unwind_async`, `resume_unwind` і `unsafe fn unreachable_unchecked`.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Обчислює `condition` на етапі компіляції (згортаючи літерали, арифметику,
порівняння, `offset_of(T, field)` і властивості типів, такі як `T.size`,
`T.alignment` та `T.stride`). Не генерує коду часу виконання в разі успіху і
перериває компіляцію, якщо умова хибна або не може бути згорнута під час
компіляції.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Керування потоком {#control-flow}

Вбудовані функції керування потоком повертають **тип never** (`!`) і мають
обчислювальну властивість `Divergent`. Компілятор вважає будь-який код після
такого виклику недосяжним.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Завершує поточне завдання або процес із повідомленням про помилку (за потреби
відформатованим через `f"..."`). У хостовому середовищі виконання з увімкненим
розкручуванням стека паніки поширюються до охоплювального блоку `nursery` або
межі `catch_unwind`; у конфігураціях bare-metal
(`@cfg(runtime = "embedded")` або `@cfg(runtime = "no_runtime")`)
`panic` викликає вбудований обробник паніки або аварійно завершує роботу.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Позначає гілку, яка за інваріантами програми не може виконуватися, викликаючи
паніку при досягненні під час виконання.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

Панікує з повідомленням `"not implemented"` (або переданим повідомленням).
Використовуйте для заглушок протоколів чи інтерфейсів, які навмисно залишені
нереалізованими.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Панікує з типовим повідомленням `"not yet implemented"` (або переданим
повідомленням). Використовуйте як заповнювач для незавершеної гілки під час
розробки; `verum lint` позначає незавершені виклики `todo()`.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Асинхронні примітиви {#async-primitives}

Асинхронні комбінатори потребують асинхронного контексту виконання; див.
[Асинхронність і конкурентність](/uk/docs/language/async-concurrency). Граматика
визначає шість вбудованих асинхронних імен (`join`, `try_join`, `join_all`,
`select_any`, `ready`, `pin`), підтримуваних компілятором і модулями `core.async` / `core.base.memory`.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// Вбудований у компілятор виклик підтримує 2+ футури; core.async також експортує join3, join4, join_all (join5 міститься в core.async.select).
```

`join(...)` — це **варіативна** вбудована функція компілятора: вона приймає дві або
більше футур, опитує їх конкурентно та повертає кортеж їхніх результатів
відповідної арності після завершення кожної футури (на відміну від допоміжних
функцій фіксованої арності `join3` і `join4`, що реекспортуються з `core.async`,
та `join5` у `core.async.select`).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

Подібно до `join`, але достроково завершується при першому `Result.Err`.
`core.async.select` також надає `try_join3` і `try_join_all`.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

Виконує динамічний список однорідних футур конкурентно та повертає їхні
результати в порядку вхідного списку як `List<T>`.

### `select_any` / `select_all` {#selectany-selectall}

У граматиці `select_any` резервує ім'я виклику динамічних перегонів; у
`core.async` динамічне очікування першої завершеної футури зі списку надає
`select_all` (поряд із `select_either` і `race` для двох футур та вбудованим
виразом `select { ... }` для різнорідних гілок):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` повертає `{ value, index, remaining }`, де `remaining`
містить незавершені футури. Порожній список повертає
`Result.Err(SelectError.EmptyInput)`.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Обгортає синхронне значення у `Future<Output = T>`, що завершується негайно
під час першого опитування (експортується з `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// Тип прелюду в core.base.memory:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Фіксує значення за стабільною адресою, щоб самореференційні футури та генератори
могли безпечно опитуватися. `Pin<T>` міститься в `core.base.memory` (включено до
`core.prelude`); створюйте зафіксоване значення за допомогою `Pin.new(value)`.

---

## Примітивні типи та прелюд {#primitive-types-and-prelude}

### Примітивні типи граматики {#grammar-primitive-types}

Граматика (`grammar/verum.ebnf`) і парсер безпосередньо визначають такі
вбудовані типи:

| Тип | Значення |
|---|---|
| `Int` | Типове 64-бітне знакове ціле (`Int64`). |
| `Float` | Типове 64-бітне число з рухомою комою IEEE 754 (`Float64`). |
| `Bool` | Булеве значення (`true` / `false`). |
| `Char` | Скалярне значення Unicode (`'a'`, `'λ'`). |
| `Text` | Власний семантичний текстовий тип у UTF-8. |
| `()` | Одиничний тип (єдине значення `()`). |
| `!` | Тип never / нижній тип (розбіжні вирази; підтип усіх типів). |
| `unknown` | Верхній тип (надтип усіх типів; потребує звуження через `is` або `match`). |
| `Interval` | Кубічний інтервальний тип із кінцевими точками `i0` та `i1`. |
| `Prop` | Всесвіт доведень-незалежних тверджень (`Prop : Type(1)`). |

### Числові типи фіксованої ширини (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

Окрім `Int` і `Float`, модуль `core.base.primitives` (включений до
`core.prelude`) надає цілочислові та дійсні типи з явною розрядністю:

- **Знакові цілі**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Беззнакові цілі**: `UInt8` (псевдонім `Byte`), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **Числа з рухомою комою IEEE 754**: `Float32`, `Float64`

### Кураторський прелюд (`core.prelude` у `core/mod.vr`) {#curated-prelude-core-prelude-in-core-mod-vr}

Кожен модуль Verum автоматично підключає `core.prelude`, що містить лише ті
імена, на які спирається сама мова:

- **Базові типи-носії**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`),
  `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Семантичні колекції та текст**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Пам'ять та комірки**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`,
  `drop`
- **Базові протоколи та ітерація**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`,
  `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`,
  `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`,
  `range_inclusive`
- **Допоміжні засоби паніки та тверджень**: `panic`, `abort`, `exit`, `assert`,
  `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Усе інше — файлове введення/виведення, примітиви синхронізації, математика,
мережа, час і стандартні контексти — підключається явно через `mount`.

---

## Інтринсики часу та системи {#time-system-intrinsics}

Оголошені в `core.intrinsics.runtime.time` (і реекспортовані в
`core.intrinsics`). Підключайте їх явно там, де вони потрібні:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Вони транслюються безпосередньо в примітиви годинників ОС без залежностей від
libc на Linux (VDSO `clock_gettime`), macOS (`libSystem` `mach_absolute_time` /
`gettimeofday`) і Windows (`kernel32` `QueryPerformanceCounter` /
`GetSystemTimeAsFileTime`).

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Наносекунди з непрозорого монотонно зростального годинника. Використовуйте лише
для вимірювання різниць проміжків часу — нечутливий до коригувань системного часу
(кроки NTP, перехід на літній час):

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Наносекунди від епохи Unix (`1970-01-01T00:00:00Z` UTC). Використовуйте для
часових міток і журналів; не використовуйте для вимірювання інтервалів, оскільки
системний годинник може стрибати назад.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Цілі секунди від епохи Unix. Ті самі застереження, що й для `realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

Кількість логічних процесорів, повідомлена ОС. Корисно для визначення розміру
пулів обробників.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Блокує поточний потік ОС щонайменше на вказану тривалість. Усередині функцій
`async` віддавайте перевагу скасовним таймерам із `core.async.timer`
(`sleep_ms(...).await` / `sleep(...).await`), щоб потік виконавця не блокувався.

---

## Форматні рядки (`f"..."`) {#format-strings-f}

Verum надає повноцінні форматні літерали `f"..."` (і сирі багаторядкові
`f"""..."""`), інтерполяції `{expr}` у яких розбираються та перевіряються за
типами безпосередньо. Повний синтаксис літералів див. у
[Тегованих літералах](/uk/docs/language/tagged-literals).

Специфікації форматування записуються після двокрапки всередині `{...}`:

```verum
f"{value:04}"                 // доповнити нулями до ширини 4
f"{price:.2}"                 // 2 знаки після коми
f"{p:>10}"                    // вирівнювання праворуч, ширина 10
f"{msg:^.20}"                 // по центру, обрізати до 20 символів
f"{bytes:#x}"                 // шістнадцятковий формат із префіксом 0x
f"{value:?}"                  // налагоджувальне представлення
```

Мінімова специфікації форматування:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Мовні конструкції без макросів {#macro-less-language-constructs}

Кілька конструкцій, які в інших мовах є макросами, у Verum є нативними формами
граматики або функціями часу компіляції з префіксом `@`:

| Потреба | Синтаксис Verum | Вид |
|---|---|---|
| Форматований рядок | `f"x = {x}, y = {y}"` | Форматний рядковий літерал |
| Предикат шаблону | `value is Some(x)` | Вираз порівняння `is` |
| Асинхронне мультиплексування | `select { a = f1.await => ..., b = f2.await => ... }` | Вираз `select` |
| Структурована конкурентність | `nursery { spawn task_a(); spawn task_b(); }` | Вираз `nursery` |
| Літерали масивів і колекцій | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Літерали та конструктори |
| Метафункції часу компіляції | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | Метафункції з префіксом `@` (`verum_ast::meta_fn::REGISTRY`) |
| Властивості розміщення та ідентичності часу компіляції | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Властивості типів |

Виклики `@name(...)` у позиції виразу перевіряються за реєстром
`verum_ast::meta_fn::REGISTRY` (плюс відкритий простір імен `@builtin_*`).
Зарезервовані імена рефлексії зі статусом `Status::Unimplemented` (як-от
`@type_name`, `@type_fields`, `@type_of` і `@size_of`) відхиляються з помилкою
`E0442`, а не мовчки повертають `nil`; натомість використовуйте властивості
типів (`T.name`, `T.size`, `T.alignment`, `T.id`).

---

## Дивіться також {#see-also}

- **[Метафункції](/uk/docs/reference/meta-functions)** — відповідники часу
  компіляції з префіксом `@` (`@const`, `@cfg`, `@stringify`, `@concat`,
  `@file`, `@line`) і повна таблиця статусів `meta_fn::REGISTRY`.
- **[Асинхронність і конкурентність](/uk/docs/language/async-concurrency)** — `select`,
  `nursery`, `spawn` і `core.async`.
- **[Теговані літерали](/uk/docs/language/tagged-literals)** — `f"..."` та
  теговані літерали (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Граматика (EBNF)](/uk/docs/reference/grammar-ebnf)** — повна специфікація синтаксису.
