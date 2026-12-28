---
title: Generatory (synchroniczne i asynchroniczne)
description: "fn* i async fn* — leniwe sekwencje z yield, kombinatory, propagacja błędów, przeciwciśnienie (backpressure)."
locale: "pl"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/pl/docs/cookbook/generators"
---

# Generatory {#generators}

Generator to funkcja, która wytwarza sekwencję **leniwie**, zawieszając wykonanie między kolejnymi wartościami zamiast obliczać je wszystkie z góry. Verum oferuje dwa warianty:

- `fn*` — generator synchroniczny, zwraca iterator (`Iterator<Item = T>`).
- `async fn*` — generator asynchroniczny, zwraca iterator asynchroniczny (`AsyncIterator<Item = T>`, konsumowany przez `for await`). Niskopoziomowym odpowiednikiem opartym na odpytywaniu (poll) w bibliotece standardowej jest `Stream<Item = T>` (`core.async.stream`), którego protokół `StreamExt` dostarcza kombinatorów strumieni.

Interpreter kodu bajtowego może odrzucić pierwsze wznowienie generatora `fn*`, gdy ten przyjmuje parametr wartościowy, przed wykonaniem jego pierwszego `yield`. Biblioteka standardowa udostępnia też iteratory i strumienie oparte na wywołaniach zwrotnych, które potrafią zwracać wartości, sygnalizować oczekującą pracę oraz zwalniać swój stan po zakończeniu. [Konstruktory generatorów biblioteki standardowej](/pl/docs/stdlib/async#generators).

Koindukcyjny (zorientowany na obserwację) odpowiednik opisano w [language/copatterns](/pl/docs/language/copatterns). Generatory są imperatywne — sterujesz nimi przez `yield`; funkcje `cofix` są obserwacyjne — konsumenci napędzają je, odpytując o `.head` / `.tail`.

## Generator synchroniczny — `fn*` {#sync-generator-fn}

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

`fn* name() -> T` deklaruje generator. Wyrażenie `yield value` zwraca kolejny element i zawiesza wykonanie; wznowienie następuje przy kolejnym wywołaniu `.next()` iteratora.

### Ze stanem {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Wewnętrznie kompilator przekształca generator w **maszynę stanów** — każde `yield` to punkt zawieszenia. Zmienne lokalne generatora stają się polami stanu.

### Sparametryzowany {#parameterised}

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

Generatory mogą przyjmować argumenty i współpracować z innymi iteratorami.

## Konsumowanie generatorów synchronicznych {#consuming-sync-generators}

Napędzaj generator pętlą `for` albo pobieraj kolejne wartości przez `next()`, aż się wyczerpie:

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

Generatory są iteratorami, więc można na nich również stosować łańcuchy adapterów — tutaj na wyrażeniu generatorowym zmaterializowanym przez `collect`:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Ograniczaj nieskończone sekwencje już u źródła — pętlą `while` z warunkiem wyjścia w ciele generatora lub ograniczonym zakresem w `gen{…}` — zamiast polegać na późniejszym adapterze w łańcuchu.

Obowiązuje cały protokół `Iterator` — `.map`, `.filter`, `.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. Zobacz [`stdlib/base`](/pl/docs/stdlib/base).

## Generator asynchroniczny — `async fn*` {#async-generator-async-fn}

Dla sekwencji wymagających zawieszenia (sieć, pliki, strumienie):

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` przyjmuje ścieżkę jako `&Text`, a nie `&Path`.
    // `BufReader<R: Read>` otacza bazowy `File` przez `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` zwraca `IoResult<Maybe<Text>>` — EOF to
        // `Maybe.None`, a nie zerowa liczba bajtów. Nie ma `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Konsumpcja przez `for await` {#consume-with-for-await}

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

`for await` jest asynchronicznym odpowiednikiem `for`. Każda iteracja oczekuje (`await`) na kolejny element, dzięki czemu konsument i producent przekazują sobie sterowanie kooperatywnie.

### Strumienie dobrze współpracują z kombinatorami {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` rozszerza `Stream` o kombinatory i ujścia (sinks):

| adapter | adapter | adapter |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Przykład: pobieranie listy adresów URL przez potok `Stream` z użyciem `Http1Client`:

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

Użyj `.for_each_concurrent(Maybe.Some(16), |url| ...)`, gdy potrzebujesz ograniczonej współbieżności aktywnych zadań future zamiast sekwencyjnego `.then(...)`.

## Zamykanie generatora {#closing-a-generator}

Generatory językowe (`fn*`) zwalniają przechwycone zasoby w momencie zniszczenia (drop) i nie definiują metody `.close()`. Typy generatorów z biblioteki standardowej w `core.async.generator` (`Generator`, `AsyncGenerator`, `FnGenerator`, `UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`, `SuccessorGenerator`) udostępniają jawne metody `close()` oraz `has_next()` do deterministycznego wczesnego zwalniania zasobów:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // zwalnia stan i oznacza wyczerpanie
assert(!g.has_next());
```

Po wywołaniu `close()` kolejne wywołania `.next()` zwracają `Maybe.None`.

## Propagacja błędów z generatorów {#error-propagation-from-generators}

Często spotykanym wzorcem jest `async fn*` zwracający `Result<T, E>`. Funkcja pomocnicza:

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

Przy użyciu `throws(E)` w `async fn*` generator zwraca wartości `T`; w razie błędu propagacja przerywa pętlę `for await`:

```verum
for await line in try_lines(path) {
    process(line);
}
// Jeśli generator zgłosił błąd, `for await` zwraca ten błąd.
```

Jest to równoważne generatorowi zwracającemu `Result<T, E>`, lecz bardziej ergonomiczne.

## Przeciwciśnienie (backpressure) {#backpressure}

Generatory asynchroniczne zawieszają się w punktach `.await`. Konsument pobierający dane wolno spowalnia szybkiego producenta — **wbudowane przeciwciśnienie**. Nie potrzeba do tego osobnych kanałów.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // źródło czeka na nas
    }
}
```

## Wyrażenie generatorowe — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Dla jednorazowych leniwych sekwencji użyj wyrażenia generatorowego — nie trzeba definiować osobnej funkcji:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Zobacz [language/comprehensions](/pl/docs/language/comprehensions) — `gen` jest jedną z pięciu form wyrażeń listowych (comprehensions).

## Pułapki {#gotchas}

### `yield` poza ciałem `fn*` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // BŁĄD KOMPILACJI: yield jest dozwolone tylko w fn* / async fn*
}
```

### `return value;` w generatorze {#return-value-in-a-generator}

Generatory nie mogą zwracać wartości przez `return` — dopuszczalne jest tylko puste `return` kończące sekwencję. Jeśli potrzebujesz wartości końcowej, wyprodukuj ją przez `yield`, a następnie użyj `return`.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### Nieskończone generatory i `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` będzie działać w nieskończoność. Dodaj `.take(n)` przed `.collect()`, jeśli potrzebujesz skończonego prefiksu.

### Anulowanie wyłącznie w punktach `.await` {#cancellation-only-at-await-points}

Generatory asynchroniczne obsługują anulowanie wyłącznie pomiędzy punktami `.await`. Długi synchroniczny blok wewnątrz `async fn*` opóźnia anulowanie. Wstaw `yield_now().await`, aby dodać punkty kontrolne anulowania.

## Czas kompilacji a czas wykonania — generatory w VBC {#compile-time-vs-runtime-generators-are-vbc}

Generatory kompilują się do maszyny stanów w VBC (kod bajtowy Verum). Przechwycone zmienne lokalne generatora stają się polami struktury stanu, a `yield` staje się sekwencją zwrotu i wznowienia. Wygenerowany kod jest szybki — narzut jest w przybliżeniu taki sam jak w ręcznie napisanym rekordzie iteratora.

## Zobacz też {#see-also}

- **[language/async-concurrency](/pl/docs/language/async-concurrency#generators-fn-and-async-fn)** — gramatyka.
- **[language/comprehensions](/pl/docs/language/comprehensions)** — wyrażenia `gen{ ... }`.
- **[language/copatterns](/pl/docs/language/copatterns)** — `cofix` jako obserwacyjny dualizm.
- **[`stdlib/base`](/pl/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/pl/docs/stdlib/async)** — `Stream`.
