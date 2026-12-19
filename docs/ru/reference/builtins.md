---
sidebar_position: 8
title: Встроенные функции
description: Полный реестр функций, предоставляемых компилятором — `print`, `assert`, `panic`, `join` и другие.
locale: "ru"
canonicalId: "reference/builtins"
canonicalSha256: "847a9c509f72cf90"
slug: "/ru/docs/reference/builtins"
---

# Встроенные функции {#built-in-functions}

Небольшой набор функций **предоставляется компилятором**, а не
стандартной библиотекой. Они записываются как обычные вызовы функций —
в Verum нет макросов с суффиксом `!`, как в Rust, — но их реализация
вшита в компилятор.

Эта страница представляет собой авторитетный реестр, сгруппированный по категориям.

Справка по грамматике:

```ebnf
builtin_call = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io            = 'print' | 'eprint' ;
builtin_assertion     = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow  = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async         = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
```

## Ввод-вывод {#i-o}

### `print` {#print}

```verum
fn print(args: ...Display);
```

Записывает свои аргументы в стандартный поток вывода, разделяя их пробелами и завершая
переводом строки. Принимает любое количество значений, реализующих `Display`.

```verum
print("hello");                     // hello
print("x =", x, "y =", y);          // x = 3 y = 4
print(f"value: {x}");               // value: 3   (форматная строка)
```

`print` — это **встроенная функция**: вызывающим её функциям **не** требуется
предложение `using [...]`. Стандартный вывод относится к небольшому набору
встроенных эффектов (`print`, `eprint`, `println`, `assert`, `panic`,
`unreachable`, `todo`, `unimplemented`), которые обходят механизм
пользовательских контекстов. Пользовательские контексты (`Logger`, `Database`, `Clock`, ...)
по-прежнему требуют явного объявления `using [...]`.

### `eprint` {#eprint}

```verum
fn eprint(args: ...Display);
```

Идентична `print`, но выводит в стандартный поток ошибок.

```verum
eprint(f"Error: could not open {path}");
```

## Утверждения {#assertions}

Утверждения — это проверки времени выполнения, которые при сбое вызывают `panic`. При
`@verify(static)` или `@verify(formal)` движок SMT также проверяет
их во время компиляции — невыполняющееся утверждение с доказуемым
контрпримером приводит к ошибке компиляции.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, message: Text);
```

Вызывает панику, если `condition` не равно `true`.

```verum
assert(x > 0);
assert(list.len() > 0, "list must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T);
fn assert_ne<T: Eq + Debug>(left: T, right: T);
```

Оба утверждения вычисляют левый операнд, затем правый операнд — по одному разу каждый.
Они используют ту же операцию равенства, что и `left == right`. `assert_eq` завершается сбоем,
когда операнды различаются. `assert_ne` завершается сбоем, когда они оказываются равны.
Передайте строковый литерал третьим аргументом, чтобы указать нарушенное ожидание.
При двух аргументах сообщение об ошибке имеет вид `assertion failed: left != right`
или `assertion failed: left == right` соответственно.

```verum
assert_eq(result, expected);
assert_ne(connection_id, 0);
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, message: Text);
```

То же, что и `assert`, но **исключается в релизных сборках** (`verum build
--release`). Используйте для дорогостоящих инвариантов на горячих путях.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

## Управление потоком {#control-flow}

Эти функции возвращают **тип never** (`!`). Компилятор трактует
вызывающий их код как расходящийся (diverging) — последующий код в этой области видимости недостижим.

### `panic` {#panic}

```verum
fn panic(message: Text) -> !;
fn panic(args: ...Display) -> !;
```

Завершает текущую задачу или процесс с сообщением об ошибке. В потоке
выполняет раскрутку стека (если раскрутка включена) и передаёт ошибку в
ясли (`nursery`); в режиме `#[no_std]` немедленно прерывает исполнение (`abort`).

```verum
panic(f"unexpected state {state}");
panic("not implemented for tagged variant");
```

### `unreachable` {#unreachable}

```verum
fn unreachable() -> !;
fn unreachable(message: Text) -> !;
```

Вызывает панику с сообщением `"unreachable code reached"`. Используйте в ветвях `match`,
которые исчерпывают входные данные, но компилятор не может доказать их исчерпаемость,
или в точках, выполнение которых гарантированно невозможно согласно инвариантам.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented() -> !;
fn unimplemented(reason: Text) -> !;
```

Вызывает панику с сообщением `"not yet implemented"`. Семантически эквивалентна
`todo()`; используйте `unimplemented`, когда планируете оставить тело
нереализованным (например, заглушку интерфейса, которую должен заполнить пользователь).

### `todo` {#todo}

```verum
fn todo() -> !;
fn todo(note: Text) -> !;
```

Вызывает панику с сообщением `"todo"`. Используйте во время разработки, чтобы оставлять заглушки.
Инструмент `verum lint` сообщает о вызовах `todo()` как о предупреждениях.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

## Асинхронные примитивы {#async-primitives}

Все встроенные асинхронные функции требуют контекста асинхронной среды выполнения; см.
[Асинхронность и конкурентность](/ru/docs/language/async-concurrency).

### `join` {#join}

```verum
async fn join<A, B>(a: Future<A>, b: Future<B>) -> (A, B);
async fn join<A, B, C>(a: Future<A>, b: Future<B>, c: Future<C>) -> (A, B, C);
// …до 8 аргументов
```

Запускает все футуры конкурентно. Возвращает их результаты в виде кортежа после того,
как все они завершатся. Если любая из футур паникует, остальные отменяются, а
паника пробрасывается дальше.

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(fetch_header(), fetch_body(), fetch_footer()).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E>(
    a: Future<Result<A, E>>,
    b: Future<Result<B, E>>,
) -> Result<(A, B), E>;
// …до 8 аргументов
```

Подобна `join`, но завершается досрочно при первом `Err`. Все элементы кортежа
должны иметь один и тот же тип ошибки.

```verum
let (rows, meta) = try_join(db.rows(), db.meta()).await?;
```

### `join_all` {#joinall}

```verum
async fn join_all<T>(futures: List<Future<T>>) -> List<T>;
```

Выполняет переменное количество футур с одинаковым типом результата. Возвращает все
результаты в виде `List<T>`. Любая паника распространяется дальше.

### `select_any` {#selectany}

```verum
async fn select_any<T>(futures: List<Future<T>>) -> (T, Int, List<Future<T>>);
```

Завершается, когда завершается **первая** футура. Возвращает её результат,
индекс победившей футуры и оставшиеся (незавершённые) футуры.

```verum
let (winner, idx, rest) = select_any([fast, medium, slow]).await;
print(f"task {idx} won with {winner}");
// `rest` всё ещё живы — отбросьте их или дождитесь повторно.
```

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> Future<T>;
```

Оборачивает синхронное значение в `Future<T>`, которая готова немедленно.
Полезна для заглушек и потоков управления, ожидающих футуру.

```verum
let fut: Future<Int> = ready(42);
let x = fut.await;      // 42
```

### `pin` {#pin}

```verum
fn pin<T>(value: T) -> Pin<T>;
```

Фиксирует значение в текущем адресе памяти, чтобы самоссылающиеся
футуры можно было безопасно опрашивать. Большинство пользователей сталкиваются с `pin` только через
раскрытие `async` — ручное использование требуется редко.

## Системные и временные интринсики {#time-system-intrinsics}

Из `core.intrinsics.runtime.time` — автоматически монтируются в каждый пакет (`cog`).
Это прямые обёртки над часами ОС; стоимость составляет один системный вызов или один
вызов `mach_absolute_time` / `QueryPerformanceCounter` на
соответствующей платформе.

### `monotonic_nanos` {#monotonicnanos}

```verum
fn monotonic_nanos() -> UInt64
```

Наносекунды от непрозрачной монотонно возрастающей точки отсчёта
(загрузка ядра в Linux; `mach_absolute_time` в macOS). Возвращаемое
значение не привязано к эпохе Unix — используйте его только для вычисления *разностей*.

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

Не зависит от корректировок системного времени (скачков NTP, перехода на летнее время, ручной установки). Единственно
правильный выбор для бенчмарков, таймаутов и ограничения частоты запросов.

### `realtime_nanos` {#realtimenanos}

```verum
fn realtime_nanos() -> UInt64
```

Наносекунды с эпохи Unix (1970-01-01T00:00:00Z UTC). Используйте для
меток времени и журналов; **не** для измерения интервалов — часы могут
идти назад.

### `realtime_secs` {#realtimesecs}

```verum
fn realtime_secs() -> Int64
```

Целые секунды с эпохи Unix. Действуют те же оговорки, что и для
`realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
fn num_cpus() -> Int
```

Количество логических CPU с точки зрения ядра ОС. Используйте при расчёте размера пулов потоков
или степени распараллеливания очередей задач. Совпадает со значением, которое асинхронный планировщик выбирает
автоматически при `async_worker_threads = 0`.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
fn sleep_ms(ms: Int);
fn sleep_ns(ns: Int);
```

Блокирует текущий поток (или задачу, если вызвана из `async`-функции)
по крайней мере на указанную длительность. Точность зависит от ОС — в Linux
`sleep_ns` сводится к `nanosleep`; в macOS — к `mach_wait_until`.

В асинхронном коде используйте с осторожностью — предпочитайте отменяемые паузы, предоставляемые
асинхронной средой выполнения (`time.sleep(...).await`).

## Форматные строки (`f"..."`) {#format-strings-f}

Не функция, но тесно связана с `print`. `f"..."` — это литерал,
вставки `{expr}` которого проверяются системой типов. Грамматику см. в
[Тегированные литералы](/ru/docs/language/tagged-literals).

Спецификации формата используют двоеточие в качестве разделителя:

```verum
f"{value:04}"                 // дополнить нулями до ширины 4
f"{price:.2}"                 // 2 знака после запятой
f"{p:>10}"                    // выравнивание по правому краю, ширина 10
f"{msg:^.20}"                 // по центру, обрезать до 20 символов
f"{bytes:#x}"                 // шестнадцатеричный формат с префиксом 0x
f"{value:?}"                  // отладочное представление
```

Мини-язык спецификаций формата:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

## Что *не* является встроенной функцией {#what-is-not-a-built-in}

Некоторые конструкции выглядят как встроенные функции, но относятся к стандартной библиотеке или грамматике:

- `select { … }` — выражение, а не вызов. См.
  [Асинхронность и конкурентность](/ru/docs/language/async-concurrency).
- `nursery { … }` — выражение с параметрами и обработчиками.
- `format` — такой функции нет; используйте `f"..."`.
- `matches!` — в Verum используется оператор `is`: `value is Some(x)`.
- `vec!` / `list!` / `hashmap!` — используйте синтаксис литералов
  (`[1, 2]`, `{k: v, ...}`) или конструкторы (`Set.from(...)`,
  `Map.from(...)`).

## См. также {#see-also}

- **[Метафункции](/ru/docs/reference/meta-functions)** — аналоги времени компиляции
  с префиксом `@` (`@const`, `@cfg`, `@stringify`).
- **[Асинхронность и конкурентность](/ru/docs/language/async-concurrency)** — `select`,
  `nursery`, `spawn`.
- **[Тегированные литералы](/ru/docs/language/tagged-literals)** — `f"..."`.
