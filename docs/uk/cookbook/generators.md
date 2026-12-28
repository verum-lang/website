---
title: Генератори (синхронні та асинхронні)
description: 'fn* і async fn* — ліниві послідовності з yield, комбінаторами, поширенням помилок і зворотним тиском.'
locale: "uk"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/uk/docs/cookbook/generators"
---

# Генератори {#generators}

Генератор — це функція, яка породжує послідовність **ліниво**,
призупиняючись між значеннями замість обчислення всіх одразу.
Verum має два різновиди:

- `fn*` — синхронний генератор, породжує ітератор (`Iterator<Item = T>`).
- `async fn*` — асинхронний генератор, породжує асинхронний ітератор (`AsyncIterator<Item = T>`, споживається через `for await`). Низькорівневим аналогом на основі опитування у стандартній бібліотеці є `Stream<Item = T>` (`core.async.stream`), чий протокол `StreamExt` надає комбінатори потоків.

Інтерпретатор байткоду може відхилити перше відновлення генератора `fn*`, якщо він
має параметр-значення, ще до першого `yield`. Стандартна бібліотека також
надає ітератори та потоки на основі функцій зворотного виклику, які вміють віддавати значення (`yield`), повідомляти про очікувану
роботу та звільняти свій стан після завершення. [Конструктори генераторів
стандартної бібліотеки](/uk/docs/stdlib/async#generators).

Про коіндуктивний (орієнтований на спостереження) аналог дивіться
[language/copatterns](/uk/docs/language/copatterns). Генератори є
імперативними — ви керуєте ними через `yield`; функції `cofix` є
спостережуваними — споживачі керують ними, запитуючи `.head` / `.tail`.

## Синхронний генератор — `fn*` {#sync-generator-fn}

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

`fn* name() -> T` оголошує генератор. `yield value` видає
наступний елемент і призупиняє виконання; воно відновлюється при наступному виклику
`.next()` ітератора.

### Зі станом {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Внутрішньо компілятор перетворює генератор на **скінченний
автомат** — кожен `yield` стає точкою призупинення. Локальні
змінні генератора стають полями стану.

### Параметризований {#parameterised}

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

Генератори можуть приймати аргументи та взаємодіяти з іншими ітераторами.

## Споживання синхронних генераторів {#consuming-sync-generators}

Керуйте ним за допомогою `for` або витягуйте значення через `next()`, доки він не вичерпається:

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

Генератори є ітераторами, тож до них також застосовується ланцюжок адаптерів —
ось приклад генераторного виразу, матеріалізованого через `collect`:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Обмежуйте необмежену послідовність у джерелі — циклом `while` з умовою
виходу в тілі генератора або обмеженим діапазоном у `gen{…}` —
замість того щоб покладатися на подальший адаптер для її зупинки.

Доступний увесь протокол `Iterator` — `.map`, `.filter`,
`.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. Дивіться
[`stdlib/base`](/uk/docs/stdlib/base).

## Асинхронний генератор — `async fn*` {#async-generator-async-fn}

Для послідовностей із призупиненням (мережа, файли, потоки):

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` приймає шлях як `&Text`, а не `&Path`.
    // `BufReader<R: Read>` обгортає базовий `File`, отриманий через `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` повертає `IoResult<Maybe<Text>>` — EOF є
        // `Maybe.None`, а не нульовою кількістю байтів. Методу
        // `read_line_async` немає.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Споживання за допомогою `for await` {#consume-with-for-await}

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

`for await` — асинхронний аналог `for`. Кожна ітерація очікує
наступного елемента, тож споживач і виробник кооперативно чергуються.

### Потоки зручні для комбінаторів {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` розширює `Stream` комбінаторами та термінальними операціями:

| адаптер | адаптер | адаптер |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Приклад: завантаження списку URL через конвеєр `Stream` із `Http1Client`:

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

Використовуйте `.for_each_concurrent(Maybe.Some(16), |url| ...)`, коли потрібен
обмежений паралелізм активних футур замість послідовного `.then(...)`.

## Закриття генератора {#closing-a-generator}

Мовні генератори (`fn*`) звільняють захоплені ресурси під час знищення (drop) і
не визначають методу `.close()`. Типи генераторів стандартної бібліотеки в
`core.async.generator` (`Generator`, `AsyncGenerator`, `FnGenerator`,
`UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`, `SuccessorGenerator`)
надають явні методи `close()` і `has_next()` для детермінованого дочасного
очищення:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // звільнити стан і позначити вичерпаним
assert(!g.has_next());
```

Після виклику `close()` подальші виклики `.next()` повертають `Maybe.None`.

## Поширення помилок із генераторів {#error-propagation-from-generators}

`async fn*`, що видає `Result<T, E>`, трапляється часто. Допоміжна функція:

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

З `throws(E)` на `async fn*` генератор видає значення `T`;
у разі помилки її поширення достроково перериває цикл `for await`:

```verum
for await line in try_lines(path) {
    process(line);
}
// Якщо генератор викинув помилку, `for await` повертає цю помилку.
```

Еквівалентно генератору, який видає `Result<T, E>`, але
ергономічніше.

## Зворотний тиск (backpressure) {#backpressure}

Асинхронні генератори призупиняються в точках `.await`. Повільний споживач
автоматично пригальмовує швидкого виробника — **вбудований
зворотний тиск**. Жодного каналу не потрібно.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // джерело чекає на нас
    }
}
```

## Генераторний вираз — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Для одноразових лінивих послідовностей використовуйте форму генераторного виразу —
не потрібно оголошувати функцію:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Дивіться [language/comprehensions](/uk/docs/language/comprehensions) — `gen`
є однією з п'яти форм генераторних виразів (comprehensions).

## Підводні камені {#gotchas}

### `yield` поза тілом `fn*` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // ПОМИЛКА КОМПІЛЯЦІЇ: yield дозволений лише у fn* / async fn*
}
```

### `return value;` у генераторі {#return-value-in-a-generator}

Генератори не можуть повертати значення через `return` — дозволений лише порожній `return` для завершення
послідовності. Якщо потрібне фінальне значення, видайте його через `yield`, а потім виконайте `return`.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### Нескінченні генератори з `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` працюватиме вічно. Додайте `.take(n)`
перед `.collect()`, якщо вам потрібен скінченний префікс.

### Скасування лише в точках `.await` {#cancellation-only-at-await-points}

Асинхронні генератори реагують на скасування лише між `.await`. Довгий
синхронний блок усередині `async fn*` затримує скасування.
Вставляйте `yield_now().await`, щоб додати контрольні точки скасування.

## Компіляція і виконання — генератори є VBC {#compile-time-vs-runtime-generators-are-vbc}

Генератори компілюються у скінченний автомат у VBC (байткод Verum). Захоплені
локальні змінні генератора стають полями; `yield` стає парою «повернення-плюс-відновлення».
Результуючий код швидкий — накладні витрати приблизно такі самі, як у
рукописного запису ітератора.

## Див. також {#see-also}

- **[language/async-concurrency](/uk/docs/language/async-concurrency#generators-fn-and-async-fn)** —
  граматика.
- **[language/comprehensions](/uk/docs/language/comprehensions)** —
  вирази `gen{ ... }`.
- **[language/copatterns](/uk/docs/language/copatterns)** — `cofix` як
  двоїстий спостережуваний аналог.
- **[`stdlib/base`](/uk/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/uk/docs/stdlib/async)** — `Stream`.
