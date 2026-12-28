---
sidebar_position: 8
title: "Встроенные функции"
description: "Нормативный реестр встроенных функций компилятора Verum, примитивных типов и безмакросных конструкций языка."
locale: "ru"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/ru/docs/reference/builtins"
---

# Встроенные функции {#built-in-functions}

В Verum **нет макросов с суффиксом `!`**. Повседневные операции, такие как `print`,
`assert`, `panic` и `join`, вызываются с обычным синтаксисом вызова функций;
интерполяция строк использует литералы `f"..."`, проверка по образцу — оператор
`is`, а метапрограммирование времени компиляции — префикс `@` (`@cfg`, `@const`,
`@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Ссылка на грамматику (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## Ввод-вывод {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

Форматирует `value` и записывает его в стандартный вывод с последующим
переводом строки. Используйте форматный литерал `f"..."` при выводе нескольких
значений или отформатированных полей:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` — встроенная функция компилятора с **вычислительным свойством** `IO`
времени компиляции (поэтому её вызов внутри `pure fn` отклоняется на этапе
компиляции). Она **не** требует конструкции `using [...]` для контекста
времени выполнения — пользовательские контексты времени выполнения (`Logger`,
`Database`, `Clock`, …) по-прежнему передаются явно через `using [...]` и
`provide`.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

Записывает `value` в стандартный поток ошибок. Как и `print`, обладает
вычислительным свойством `IO` и не требует конструкции контекста `using [...]`.

```verum
eprint(f"Error: could not open {path}");
```

Для более низкоуровневых дескрипторов потоков (`stdout()`, `stderr()`,
`stdin()`, `read_line()`) подключите `core.io.stdio`.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Форматирует `value` с помощью его реализации `Debug`, выводит в стандартный поток
ошибок с последующим переводом строки и возвращает `value` без изменений,
чтобы вызов можно было встроить непосредственно в выражение. Экспортируется из
`core.base.panic` и включена в `core.prelude`.

```verum
let total = dbg(a + b) * 2;
```

---

## Утверждения {#assertions}

Утверждения проверяют инварианты во время выполнения и вызывают `panic` при
нарушении. При `@verify(static)` или `@verify(formal)` верификатор также
проверяет их статически, так что доказуемый контрпример обнаруживается на этапе
компиляции.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Вызывает панику, если `condition` не равно `true`.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Оба утверждения вычисляют `left`, а затем `right` ровно по одному разу,
используя то же сравнение на равенство, что и `left == right`. `assert_eq`
вызывает панику, когда значения различаются; `assert_ne` вызывает панику, когда
они равны. Передайте третий аргумент типа `Text`, чтобы переопределить
сообщение об ошибке по умолчанию.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Идентично `assert` в отладочных сборках и **полностью удаляется в релизных
сборках** (`verum build --release`) — само условие не вычисляется, когда
отладочные утверждения отключены. Используйте для дорогостоящих проверок
инвариантов на горячих путях выполнения.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

Модуль `core.base.panic` (реэкспортируемый в `core.prelude`) также
предоставляет `debug_assert_eq`, `debug_assert_ne`, `assert_some`,
`assert_none`, `assert_ok`, `assert_err`, `assert_approx_eq`,
`assert_between`, `assert_is_sorted`, `assert_contains`, `assert_panics`,
`catch_unwind`, `catch_unwind_async`, `resume_unwind` и
`unsafe fn unreachable_unchecked`.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Вычисляет `condition` на этапе компиляции (сворачивая литералы, арифметику,
сравнения, `offset_of(T, field)` и свойства типов, такие как `T.size`,
`T.alignment` и `T.stride`). При успехе не порождает кода времени выполнения, а
если условие равно `false` или не может быть свёрнуто на этапе компиляции,
прерывает компиляцию с ошибкой.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Управление потоком выполнения {#control-flow}

Встроенные функции управления потоком возвращают **тип-ничто (never type)** (`!`)
и обладают вычислительным свойством `Divergent`. Компилятор считает любой код,
следующий за их вызовом, недостижимым.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Завершает текущую задачу или процесс с сообщением об ошибке (при необходимости
отформатированным через `f"..."`). В хостовой среде выполнения со включённой
раскруткой стека паника распространяется до охватывающего блока `nursery` или
границы `catch_unwind`; в bare-metal конфигурациях
(`@cfg(runtime = "embedded")` или `@cfg(runtime = "no_runtime")`) `panic`
вызывает встроенный обработчик паники или прерывает выполнение (`abort`).

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Помечает ветвь, которая по инвариантам программы не может выполняться, вызывая
панику, если выполнение всё же доходит до неё во время работы программы.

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

Вызывает панику с сообщением `"not implemented"` (или с переданным сообщением).
Используется для заглушек протоколов или интерфейсов, которые намеренно
оставлены нереализованными.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Вызывает панику с сообщением по умолчанию `"not yet implemented"` (или с
переданным сообщением). Используется как заглушка для незавершённых ветвей в
ходе разработки; `verum lint` предупреждает об оставшихся вызовах `todo()`.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Асинхронные примитивы {#async-primitives}

Асинхронные комбинаторы требуют асинхронного контекста выполнения; см.
[Асинхронность и конкурентность](/ru/docs/language/async-concurrency).
Грамматика определяет шесть встроенных асинхронных имён (`join`, `try_join`,
`join_all`, `select_any`, `ready`, `pin`), обеспечиваемых компилятором и
модулями `core.async` / `core.base.memory`.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// Встроенная в компилятор форма поддерживает 2+ футур; core.async также экспортирует join3, join4, join_all (join5 находится в core.async.select).
```

`join(...)` — это **вариативная** встроенная функция, обрабатываемая компилятором:
она принимает две или более футур, опрашивает их конкурентно и возвращает кортеж
их результатов соответствующей арности после завершения каждой футуры (в отличие
от вспомогательных функций фиксированной арности `join3` и `join4`,
реэкспортируемых модулем `core.async`, и `join5` в `core.async.select`).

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

Аналогично `join`, но завершается досрочно при первом `Result.Err`. Модуль
`core.async.select` также предоставляет `try_join3` и `try_join_all`.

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

Выполняет динамический список однородных футур конкурентно и возвращает их
результаты в порядке входных элементов в виде `List<T>`.

### `select_any` / `select_all` {#selectany-selectall}

В грамматике `select_any` резервирует имя вызова для динамической гонки; в
`core.async` динамическая гонка по списку футур предоставляется функцией
`select_all` (наряду с `select_either` и `race` для двух футур, а также
встроенным выражением `select { ... }` для разнородных ветвей):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` возвращает `{ value, index, remaining }`, где
`remaining` содержит незавершённые футуры. Пустой список даёт
`Result.Err(SelectError.EmptyInput)`.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Оборачивает синхронное значение в `Future<Output = T>`, которая разрешается
немедленно при первом опросе (экспортируется из `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// Тип из прелюдии в core.base.memory:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Фиксирует значение по стабильному адресу, чтобы самореферентные футуры и
генераторы можно было безопасно опрашивать. `Pin<T>` находится в
`core.base.memory` (включён в `core.prelude`); закрепить значение можно через
`Pin.new(value)`.

---

## Примитивные типы и прелюдия {#primitive-types-and-prelude}

### Примитивные типы грамматики {#grammar-primitive-types}

Грамматика (`grammar/verum.ebnf`) и парсер напрямую определяют следующие
встроенные типы:

| Тип | Значение |
|---|---|
| `Int` | 64-битное знаковое целое по умолчанию (`Int64`). |
| `Float` | 64-битное число с плавающей точкой IEEE 754 по умолчанию (`Float64`). |
| `Bool` | Логический тип (`true` / `false`). |
| `Char` | Скалярное значение Unicode (`'a'`, `'λ'`). |
| `Text` | Семантический тип владения текстом в UTF-8. |
| `()` | Единичный тип (единственное значение `()`). |
| `!` | Тип-ничто / нижний тип (расходящиеся выражения; подтип всех типов). |
| `unknown` | Верхний тип (надтип всех типов; требует сужения через `is` или `match`). |
| `Interval` | Кубический интервальный тип с концами `i0` и `i1`. |
| `Prop` | Универсум неразличимых по доказательствам утверждений (`Prop : Type(1)`). |

### Числовые типы фиксированной ширины (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

Помимо `Int` и `Float`, модуль `core.base.primitives` (включённый в
`core.prelude`) предоставляет целочисленные типы и типы с плавающей точкой
явной ширины:

- **Знаковые целые**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Беззнаковые целые**: `UInt8` (с псевдонимом `Byte`), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **Числа с плавающей точкой IEEE 754**: `Float32`, `Float64`

### Курируемая прелюдия (`core.prelude` в `core/mod.vr`) {#curated-prelude-core-prelude-in-core-mod-vr}

Каждый модуль Verum автоматически подключает `core.prelude`, содержащий только
те имена, на которые опирается сам язык:

- **Базовые носители**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`),
  `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Семантические коллекции и текст**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Память и ячейки**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`,
  `drop`
- **Базовые протоколы и итерация**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`,
  `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`,
  `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`,
  `range_inclusive`
- **Вспомогательные средства паники и утверждений**: `panic`, `abort`, `exit`,
  `assert`, `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Всё остальное — файловый ввод-вывод, примитивы синхронизации, математика,
сеть, время и стандартные контексты — подключается явно с помощью `mount`.

---

## Интринсики времени и системы {#time-system-intrinsics}

Объявлены в `core.intrinsics.runtime.time` (и реэкспортируются через
`core.intrinsics`). Подключайте их явно там, где они необходимы:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Они понижаются напрямую в примитивы часов ОС без зависимостей от libc на
Linux (VDSO `clock_gettime`), macOS (`libSystem` `mach_absolute_time` /
`gettimeofday`) и Windows (`kernel32` `QueryPerformanceCounter` /
`GetSystemTimeAsFileTime`).

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Наносекунды непрозрачных монотонно возрастающих часов. Используйте только для
вычисления разницы прошедшего времени — не подвержены корректировкам системных
часов (скачкам NTP, переходу на летнее время):

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Наносекунды с начала эпохи Unix (`1970-01-01T00:00:00Z` UTC). Используйте для
меток времени и журналов; не используйте для измерения интервалов, так как
системное время может переводиться назад.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Целое число секунд с начала эпохи Unix. Те же ограничения, что и для
`realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

Количество логических процессоров, сообщаемое ОС. Полезно при подборе
размера пулов рабочих потоков.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Блокирует текущий поток ОС минимум на запрошенную длительность. Внутри
функций `async` предпочитайте отменяемые таймеры из `core.async.timer`
(`sleep_ms(...).await` / `sleep(...).await`), чтобы не блокировать поток
исполнителя.

---

## Форматные строки (`f"..."`) {#format-strings-f}

Verum предоставляет первоклассные форматные литералы `f"..."` (и сырые
многострочные `f"""..."""`), интерполяции `{expr}` внутри которых разбираются и
проверяются по типам напрямую. Полный синтаксис литералов см. в разделе
[Тегированные литералы](/ru/docs/language/tagged-literals).

Спецификации форматирования указываются после двоеточия внутри `{...}`:

```verum
f"{value:04}"                 // дополнить нулями до ширины 4
f"{price:.2}"                 // 2 знака после запятой
f"{p:>10}"                    // выравнивание по правому краю, ширина 10
f"{msg:^.20}"                 // по центру, обрезать до 20 символов
f"{bytes:#x}"                 // шестнадцатеричный формат с префиксом 0x
f"{value:?}"                  // отладочное представление
```

Мини-язык спецификации форматирования:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Безмакросные конструкции языка {#macro-less-language-constructs}

Несколько конструкций, которые в других языках реализованы как макросы, в
Verum являются нативными формами грамматики или функциями времени компиляции
с префиксом `@`:

| Задача | Синтаксис Verum | Вид |
|---|---|---|
| Форматированная строка | `f"x = {x}, y = {y}"` | Форматный строковый литерал |
| Предикат по образцу | `value is Some(x)` | Выражение сравнения `is` |
| Асинхронное мультиплексирование | `select { a = f1.await => ..., b = f2.await => ... }` | Выражение `select` |
| Структурированная конкурентность | `nursery { spawn task_a(); spawn task_b(); }` | Выражение `nursery` |
| Литералы массивов и коллекций | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Литералы и конструкторы |
| Мета-функции времени компиляции | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | Мета-функции с префиксом `@` (`verum_ast::meta_fn::REGISTRY`) |
| Свойства размещения и идентичности времени компиляции | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Свойства типов |

Вызовы `@name(...)` в позиции выражения валидируются по реестру
`verum_ast::meta_fn::REGISTRY` (плюс открытое пространство имён `@builtin_*`).
Зарезервированные имена рефлексии со статусом `Status::Unimplemented` (такие
как `@type_name`, `@type_fields`, `@type_of` и `@size_of`) отклоняются с
ошибкой `E0442`, вместо того чтобы молча возвращать `nil`; используйте взамен
свойства типов (`T.name`, `T.size`, `T.alignment`, `T.id`).

---

## См. также {#see-also}

- **[Мета-функции](/ru/docs/reference/meta-functions)** — аналоги времени
  компиляции с префиксом `@` (`@const`, `@cfg`, `@stringify`, `@concat`,
  `@file`, `@line`) и полная таблица статусов `meta_fn::REGISTRY`.
- **[Асинхронность и конкурентность](/ru/docs/language/async-concurrency)** —
  `select`, `nursery`, `spawn` и `core.async`.
- **[Тегированные литералы](/ru/docs/language/tagged-literals)** — `f"..."` и
  тегированные литералы (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Грамматика (EBNF)](/ru/docs/reference/grammar-ebnf)** — полная спецификация синтаксиса.
