---
title: Generatori (sincroni e asincroni)
description: 'fn* e async fn* — sequenze pigre con yield, combinatori, propagazione degli errori e contropressione.'
locale: "it"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/it/docs/cookbook/generators"
---

# Generatori {#generators}

Un generatore è una funzione che produce una sequenza in modo **pigro** (lazy),
sospendendosi tra un valore e l'altro invece di calcolarli tutti in anticipo.
Verum dispone di due varianti:

- `fn*` — generatore sincrono, produce un iteratore (`Iterator<Item = T>`).
- `async fn*` — generatore asincrono, produce un iteratore asincrono (`AsyncIterator<Item = T>`, da consumare con `for await`). Il corrispettivo di livello inferiore basato su poll nella libreria standard è `Stream<Item = T>` (`core.async.stream`), il cui protocollo `StreamExt` fornisce i combinatori di stream.

L'interprete bytecode può rifiutare la prima ripresa di un generatore `fn*`
quando ha un parametro per valore, prima del suo primo `yield`. La libreria
standard fornisce inoltre iteratori e stream basati su callback in grado di
produrre valori con yield, segnalare lavoro pendente e rilasciare il proprio
stato al completamento. [Costruttori di generatori della libreria
standard](/it/docs/stdlib/async#generators).

Per il corrispettivo coinduttivo (orientato all'osservazione), vedi
[language/copatterns](/it/docs/language/copatterns). I generatori sono
imperativi — li guidi con `yield`; le funzioni `cofix` sono
osservazionali — sono i consumatori a guidarle richiedendo `.head` / `.tail`.

## Generatore sincrono — `fn*` {#sync-generator-fn}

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

`fn* name() -> T` dichiara un generatore. `yield value` produce l'elemento
successivo e sospende l'esecuzione; questa riprende alla chiamata successiva
a `.next()` dell'iteratore.

### Con stato {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Internamente, il compilatore trasforma il generatore in una **macchina a
stati** — ogni `yield` è un punto di sospensione. Le variabili locali del
generatore diventano campi dello stato.

### Parametrizzato {#parameterised}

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

I generatori possono accettare argomenti e interagire con altri iteratori.

## Consumare generatori sincroni {#consuming-sync-generators}

Guidane uno con `for`, oppure estrai i valori con `next()` finché non si esaurisce:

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

I generatori sono iteratori, quindi si applica anche la catena di adattatori —
qui su un'espressione generatore, materializzata con `collect`:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Limita una sequenza illimitata alla sorgente — un `while` con una condizione di
uscita nel corpo del generatore, oppure un intervallo limitato in un `gen{…}` —
anziché affidarti a un adattatore a valle per fermarla.

Si applica l'intero protocollo `Iterator` — `.map`, `.filter`,
`.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. Vedi
[`stdlib/base`](/it/docs/stdlib/base).

## Generatore asincrono — `async fn*` {#async-generator-async-fn}

Per sequenze che coinvolgono sospensioni (rete, file, stream):

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` accetta il percorso come `&Text`, non `&Path`.
    // `BufReader<R: Read>` avvolge il `File` sottostante tramite `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` restituisce `IoResult<Maybe<Text>>` — EOF è
        // `Maybe.None`, non un conteggio di byte pari a zero. Non esiste
        // `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Consumare con `for await` {#consume-with-for-await}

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

`for await` è l'analogo asincrono di `for`. Ogni iterazione attende
con `await` l'elemento successivo, così consumatore e produttore si alternano
in modo cooperativo.

### Gli stream sono adatti ai combinatori {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` estende `Stream` con combinatori e sink:

| adattatore | adattatore | adattatore |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Esempio: recupero di una lista di URL attraverso una pipeline `Stream` con `Http1Client`:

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

Usa `.for_each_concurrent(Maybe.Some(16), |url| ...)` quando ti serve un
parallelismo limitato tra future in volo anziché chiamate sequenziali `.then(...)`.

## Chiudere un generatore {#closing-a-generator}

I generatori del linguaggio (`fn*`) rilasciano le risorse catturate quando
vengono eliminati (dropped) e non definiscono un metodo `.close()`. I tipi
generatore della libreria standard in `core.async.generator` (`Generator`,
`AsyncGenerator`, `FnGenerator`, `UnfoldGenerator`, `RangeGenerator`,
`RepeatGenerator`, `SuccessorGenerator`) forniscono metodi espliciti `close()`
e `has_next()` per una pulizia anticipata deterministica:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // rilascia lo stato e segna come esaurito
assert(!g.has_next());
```

Dopo `close()`, le chiamate successive a `.next()` restituiscono `Maybe.None`.

## Propagazione degli errori dai generatori {#error-propagation-from-generators}

Un `async fn*` che produce `Result<T, E>` tramite yield è comune. Un helper:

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

Con `throws(E)` su un `async fn*`, il generatore produce valori `T`;
in caso di errore, la propagazione interrompe in corto circuito il ciclo `for await`:

```verum
for await line in try_lines(path) {
    process(line);
}
// Se il generatore ha lanciato un errore, `for await` restituisce l'errore.
```

Equivalente a un generatore che produce `Result<T, E>`, ma più ergonomico.

## Contropressione {#backpressure}

I generatori asincroni si sospendono ai punti `.await`. Un consumatore che
estrae lentamente rallenta un produttore veloce — **contropressione
integrata**. Non serve alcun canale.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // la sorgente ci aspetta
    }
}
```

## Espressione generatore — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Per sequenze pigre immediate (one-shot), usa la forma espressione generatore —
non serve definire una funzione:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Vedi [language/comprehensions](/it/docs/language/comprehensions) — `gen`
è una delle cinque forme di comprehension.

## Insidie {#gotchas}

### `yield` fuori da un corpo `fn*` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // ERRORE DI COMPILAZIONE: yield è valido solo in fn* / async fn*
}
```

### `return value;` in un generatore {#return-value-in-a-generator}

I generatori non possono restituire (`return`) un valore — è consentito solo un
`return` vuoto per terminare la sequenza. Se hai bisogno di un valore finale,
emettilo con `yield` e poi esegui `return`.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### Generatori infiniti su `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` gira all'infinito. Aggiungi un `.take(n)`
prima di `.collect()` se desideri un prefisso finito.

### Cancellazione solo ai punti `.await` {#cancellation-only-at-await-points}

I generatori asincroni rispettano la cancellazione solo tra gli `.await`. Un
lungo blocco sincrono dentro un `async fn*` ritarda la cancellazione.
Inserisci `yield_now().await` per aggiungere punti di controllo per la
cancellazione.

## Tempo di compilazione vs esecuzione — i generatori sono VBC {#compile-time-vs-runtime-generators-are-vbc}

I generatori vengono compilati in una macchina a stati in VBC (bytecode Verum).
Le variabili locali catturate del generatore diventano campi; `yield` diventa
un return con ripresa. Il codice risultante è veloce — l'overhead è
all'incirca lo stesso di un record iteratore scritto a mano.

## Vedi anche {#see-also}

- **[language/async-concurrency](/it/docs/language/async-concurrency#generators-fn-and-async-fn)** —
  la grammatica.
- **[language/comprehensions](/it/docs/language/comprehensions)** —
  espressioni `gen{ ... }`.
- **[language/copatterns](/it/docs/language/copatterns)** — `cofix` come
  duale osservazionale.
- **[`stdlib/base`](/it/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/it/docs/stdlib/async)** — `Stream`.
