---
title: Генераторы (синхронные и асинхронные)
description: "fn* и async fn* — ленивые последовательности с yield, комбинаторы, распространение ошибок, обратное давление (backpressure)."
locale: "ru"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/ru/docs/cookbook/generators"
---

# Генераторы {#generators}

Генератор — это функция, которая порождает последовательность **лениво**,
приостанавливая выполнение между значениями вместо вычисления их всех сразу.
В Verum есть два вида генераторов:

- `fn*` — синхронный генератор, порождает итератор (`Iterator<Item = T>`).
- `async fn*` — асинхронный генератор, порождает асинхронный итератор (`AsyncIterator<Item = T>`, потребляется с помощью `for await`). Низкоуровневым аналогом на основе опроса в стандартной библиотеке является `Stream<Item = T>` (`core.async.stream`), чей протокол `StreamExt` предоставляет комбинаторы потоков.

Интерпретатор байткода может отклонить первое возобновление генератора `fn*`, если у него
есть параметр-значение, ещё до первого `yield`. Стандартная библиотека также
предоставляет основанные на колбэках итераторы и потоки, которые умеют выдавать значения,
сообщать о незавершённой работе и освобождать своё состояние по завершении. [Конструкторы генераторов стандартной библиотеки](/ru/docs/stdlib/async#generators).

О коиндуктивном (основанном на наблюдениях) аналоге смотрите в разделе
[language/copatterns](/ru/docs/language/copatterns). Генераторы
императивны — вы управляете ими с помощью `yield`; функции `cofix`
наблюдательны — потребители управляют ими, запрашивая `.head` / `.tail`.

## Синхронный генератор — `fn*` {#sync-generator-fn}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        let next = a + b;
        a = b;
        b = next;
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T` объявляет генератор. `yield value` выдаёт
следующий элемент и приостанавливает выполнение; работа возобновляется при следующем вызове
метода `.next()` у итератора.

### С состоянием {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Внутри компилятор преобразует генератор в **конечный автомат** —
каждый `yield` становится точкой приостановки. Локальные
переменные генератора превращаются в поля состояния.

### Параметризованный {#parameterised}

```verum
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

Генераторы могут принимать аргументы и взаимодействовать с другими итераторами.

## Потребление синхронных генераторов {#consuming-sync-generators}

Управляйте генератором через `for` или извлекайте значения с помощью `next()`, пока он не исчерпается:

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

Генераторы являются итераторами, поэтому к ним также применима цепочка адаптеров —
здесь для выражения-генератора, материализованного с помощью `collect`:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Ограничивайте бесконечную последовательность в источнике — с помощью `while` с условием
выхода в теле генератора или ограниченного диапазона в `gen{…}` —
вместо того чтобы полагаться на остановку со стороны нижестоящего адаптера.

Работает весь протокол `Iterator` — `.map`, `.filter`,
`.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. Смотрите
[`stdlib/base`](/ru/docs/stdlib/base).

## Асинхронный генератор — `async fn*` {#async-generator-async-fn}

Для последовательностей, включающих приостановку (сеть, файлы, потоки):

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` принимает путь как `&Text`, а не `&Path`.
    // `BufReader<R: Read>` оборачивает базовый `File`, полученный через `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` возвращает `IoResult<Maybe<Text>>` — EOF обозначается
        // как `Maybe.None`, а не нулевым числом байтов. Метода
        // `read_line_async` не существует.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Потребление с помощью `for await` {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await` — асинхронный аналог `for`. На каждой итерации ожидается
следующий элемент, поэтому потребитель и производитель передают управление кооперативно.

### Потоки удобны для комбинаторов {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` расширяет `Stream` комбинаторами и терминальными операциями:

| адаптер | адаптер | адаптер |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Пример: загрузка списка URL через конвейер `Stream` с `Http1Client`:

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

Используйте `.for_each_concurrent(Maybe.Some(16), |url| ...)`, когда требуется
ограниченный параллелизм выполняющихся футур вместо последовательного `.then(...)`.

## Закрытие генератора {#closing-a-generator}

Языковые генераторы (`fn*`) освобождают захваченные ресурсы при уничтожении (drop)
и не определяют метод `.close()`. Генераторы стандартной библиотеки из
`core.async.generator` (`Generator`, `AsyncGenerator`, `FnGenerator`,
`UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`, `SuccessorGenerator`)
предоставляют явные методы `close()` и `has_next()` для детерминированной
досрочной очистки:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // освободить состояние и пометить исчерпанным
assert(!g.has_next());
```

После вызова `close()` последующие вызовы `.next()` возвращают `Maybe.None`.

## Распространение ошибок из генераторов {#error-propagation-from-generators}

Часто встречается `async fn*`, порождающий `Result<T, E>`. Вспомогательный вариант:

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
        }
    }
}
```

С `throws(E)` в `async fn*` генератор выдаёт значения типа `T`;
при ошибке её распространение досрочно прерывает цикл `for await`:

```verum
for await line in try_lines(path) {
    process(line);
}
// Если генератор выбросил ошибку, `for await` возвращает эту ошибку.
```

Эквивалентно генератору, выдающему `Result<T, E>`, но эргономичнее.

## Обратное давление (backpressure) {#backpressure}

Асинхронные генераторы приостанавливаются в точках `.await`. Медленный потребитель,
забирающий элементы неспешно, притормаживает быстрого производителя — **встроенное
обратное давление**. Никаких каналов не требуется.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // source ждёт нас
    }
}
```

## Выражение-генератор — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Для одноразовых ленивых последовательностей используйте форму выражения-генератора —
определять отдельную функцию не нужно:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Смотрите [language/comprehensions](/ru/docs/language/comprehensions) — `gen`
является одной из пяти форм списковых включений (comprehension).

## Подводные камни {#gotchas}

### `yield` вне тела `fn*` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // ОШИБКА КОМПИЛЯЦИИ: yield допустим только в fn* / async fn*
}
```

### `return value;` в генераторе {#return-value-in-a-generator}

Генераторы не могут возвращать значение через `return` — допустим только пустой `return` для завершения
последовательности. Если нужно финальное значение, выдайте его через `yield`, а затем выполните `return`.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### Бесконечные генераторы с `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` выполняется бесконечно. Добавьте `.take(n)`
перед `.collect()`, если вам нужен конечный префикс.

### Отмена только в точках `.await` {#cancellation-only-at-await-points}

Асинхронные генераторы учитывают отмену только между вызовами `.await`. Длинный
синхронный блок внутри `async fn*` задерживает отмену.
Вставьте `yield_now().await`, чтобы добавить контрольные точки отмены.

## Компиляция и выполнение — генераторы работают на VBC {#compile-time-vs-runtime-generators-are-vbc}

Генераторы компилируются в конечный автомат в VBC (байткоде Verum). Захваченные
генератором локальные переменные становятся полями; `yield` превращается в пару «возврат и возобновление».
Результирующий код быстр — накладные расходы примерно такие же, как у
написанной вручную записи-итератора.

## Смотрите также {#see-also}

- **[language/async-concurrency](/ru/docs/language/async-concurrency#generators-fn-and-async-fn)** —
  грамматика.
- **[language/comprehensions](/ru/docs/language/comprehensions)** —
  выражения `gen{ ... }`.
- **[language/copatterns](/ru/docs/language/copatterns)** — `cofix` как
  наблюдательная двойственность.
- **[`stdlib/base`](/ru/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/ru/docs/stdlib/async)** — `Stream`.
