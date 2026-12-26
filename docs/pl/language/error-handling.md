---
sidebar_position: 16
title: Obsługa błędów
description: "Dokumentacja Verum: Obsługa błędów."
locale: "pl"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/pl/docs/language/error-handling"
---

# Obsługa błędów {#error-handling}

Verum zapewnia pięciopoziomową obronę przed błędami:

1. **Zapobieganie za pomocą typów** — typy uściślające sprawiają, że całe klasy błędów są niemożliwe do reprezentowania.
2. **Weryfikacja statyczna** — SMT dowodzi spełnienia zobowiązań przed uruchomieniem programu.
3. **Jawna obsługa** — `Result<T, E>` oraz `Maybe<T>` są zwykłymi wartościami.
4. **Odporność na awarie** — nadzór, restarty, wyłączniki obwodu.
5. **Izolacja paniki** — `panic` jako ostateczność, działająca w izolacji.

## `Result<T, E>` {#result}

Kanoniczny typ błędu:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Propagacja za pomocą `?` {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // w przypadku Err następuje wczesny powrót
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

Operator `?` rozpakowuje `Result.Ok` lub `Maybe.Some`. Poza blokiem `try` w
tym samym obiekcie wywoływalnym niepowodzenie powoduje wczesny powrót z najbliższej
otaczającej funkcji lub domknięcia. Jej typ zwracany wybiera konwersję
`FromResidual`. Pole rekordu, argument funkcji lub zmienna lokalna z adnotacją typu
mogą dostarczyć oczekiwany typ dla wyrażenia; nie zmienia to jednak tej granicy
powrotu.

Ograniczenie wywołania zwrotnego takie jak `F: fn(Int) -> Result<Int, E>` dostarcza
typ błędu domknięcia `E` z wybranego wywołania. Zagnieżdżone wywołanie zwrotne
propaguje `?` przez własny typ wyniku.

Nazwana funkcja generyczna może również dostarczać operację odzyskiwania. Mając
`value: Result<T, ParseError>`, przekazanie `recover<X>(ParseError) -> Result<X, FrameError>`
do `value.or_else(recover)` wybiera `X = T` i daje `Result<T, FrameError>`.
Każdy parametr typu nazwanej funkcji musi zostać określony przez wywołanie.

Gdy operand i typ zwracany używają różnych typów błędów,
`Result<_, F>` propaguje się do `Result<_, E>` poprzez `E.from(error)`
przy ograniczeniu `E: From<F>`. Propagacja `Maybe.None` do `Result`
wymaga `E: Default` i zwraca `Result.Err(E.default())`. Z kolei
propagacja `Result.Err` do `Maybe` zwraca `Maybe.None` i odrzuca
błąd. Użyj `ok_or` lub `ok_or_else` przed `?`, gdy brakująca wartość
wymaga konkretnego błędu.

Zobacz [tabelę konwersji biblioteki standardowej](/pl/docs/stdlib/base#controlflow-and-try),
aby poznać kontrakty `Try` oraz `FromResidual`.

### Zbieranie i dzielenie wyników {#collecting-and-partitioning-results}

`collect_results` zwraca poprawne wartości w kolejności i zatrzymuje się, gdy
tylko napotka błąd. `partition_results` konsumuje całe wejście i zachowuje
pierwotną kolejność w obu swoich listach wyjściowych.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Niestandardowe leniwe źródła implementują `core.base.iterator.ConsumingIterator`.
Zadeklaruj jego `Item` jako `Result<T, E>`. Każde wywołanie
`into_next(self) -> Maybe<(Self.Item, Self)>` konsumuje bieżący kursor.
Zwróć `Maybe.Some((item, next_cursor))` dla elementu oraz `Maybe.None` na
końcu. Pozwala to kolektorowi zachować każdy element podczas przesuwania lub
porzucania reszty kursora. Zwrócona referencja musi wskazywać obiekt, który
przeżywa skonsumowany kursor. Opcjonalna metoda `remaining_lower_bound`
dostarcza wskazówkę dotyczącą pojemności i domyślnie zwraca zero.

## `throws` {#throws}

Niektóre funkcje deklarują typowaną granicę błędu:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // może rzucić ParseError
    resolve(text_addr)?                    // może rzucić DnsError
}
```

- `throws(E)` deklaruje zamierzone typy rzucanych błędów. Instrukcja `throw` poza
  blokiem `try/recover` przy brakującej lub niezgodnej deklaracji `throws` generuje
  obecnie ostrzeżenie. Ta adnotacja nie dowodzi, że każde niepowodzenie
  jest obsłużone.
- `throw ErrorValue` konstruuje i propaguje błąd.
- Wiele typów błędów zapisuje się jako `throws(A | B | C)` — kompilator
  syntetyzuje typ sumaryczny.

## `try` / `recover` / `finally` {#try-recover-finally}

Strukturalna obsługa błędów:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — blok, który może rzucić wyjątek.
- `recover` — dopasowanie wzorca do błędu.
- `finally` — wykonuje się zawsze (sukces, niepowodzenie lub wczesny powrót).

Wariant w stylu domknięcia:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Każdy handler odzyskiwania jest właścicielem swoich wiązań wzorca. Są one
dostępne w strażniku (guard) oraz ciele tego handlera i niedostępne w sąsiednich
handlerach ani po bloku `recover`. Strażnik musi mieć typ `Bool`, niezależnie
od tego, czy typ otaczającego wyrażenia jest wywnioskowany, czy opatrzony adnotacją.
Handler może przesłonić zewnętrzne wiązanie bez jego nadpisywania po wyjściu z handlera.

Gdy wyjątek opuszcza zakres, czyszczenie wycofuje aktywnych właścicieli zanim
otaczający handler otrzyma wyjątek. Jeśli synchroniczny destruktor `Drop.drop`
podniesie jawne `throw` podczas zwykłego wyjścia z zakresu — niezależnie od tego,
czy chodzi o wartość skalarną, czy jednokrotnie posiadany rekord, w tym niszczenie
`Heap<T>` i sąsiednich elementów krotki — rzucona wartość jest zachowywana przez
`try ... recover` zarówno na obrazach źródłowych, jak i przesyłanych obrazach VBC,
oddzielnie od pakietów `PanicInfo` czasu wykonania zgłaszanych przez `panic(...)`.
Nazwane zmienne lokalne posiadane na własność przekazane do `throw` oraz wiązania
posiadane na własność przechwycone przez `recover` są bezpiecznie niszczone dokładnie
raz. Jeśli metoda `Drop` rzuci wyjątek w czasie, gdy wcześniejszy wyjątek już się
odwija, środowisko uruchomieniowe zgłasza wtórne niepowodzenie na standardowe wyjście
błędów, kontynuuje czyszczenie i dostarcza pierwotny wyjątek do `recover`.


### Zagnieżdżone obiekty wywoływalne i odzyskiwanie {#nested-callables-and-recovery}

Wewnątrz bloku `try` operator `?` kieruje niepowodzenie do handlera odzyskiwania w
tym samym obiekcie wywoływalnym. Zagnieżdżona funkcja lub domknięcie ma własny
zakres odzyskiwania: zadeklarowanie domknięcia wewnątrz zewnętrznego `try` nie
sprawia, że zewnętrzny `recover` obsługuje własne `?` domknięcia. Bez lokalnego
`try` domknięcie zwracające `Result` zwraca swój błąd do wywołującego, również
wtedy, gdy zostanie wywołane po zakończeniu otaczającego `try`.

Blok `try` wewnątrz domknięcia obsługuje niepowodzenia lokalnie. Otaczający
obiekt wywoływalny zachowuje własny handler dla kolejnych wyrażeń. Jeśli
wywołujący zastosuje `?` do zwróconego przez domknięcie typu `Result` wewnątrz
własnego `try`, ta odrębna propagacja używa handlera odzyskiwania wywołującego.

## Zapobieganie błędom za pomocą typów uściślających {#preventing-errors-with-refinements}

Typy uściślające sprawiają, że całe kategorie błędów stają się nieosiągalne:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Nie ma tu wariantu `Err(DivByZero)`, ponieważ `b` nie może wynosić zero — wywołanie
`divide` z argumentem `b`, który mógłby być zerem, jest błędem typów.

## Nadzór {#supervision}

W długo działających systemach współbieżnych `SupervisorHandle` (implementujący
protokół `Supervisor` w `core.runtime.supervisor`) nadzoruje i restartuje
zadania potomne, które uległy awarii, zgodnie ze strategią `SupervisionStrategy`:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` przyjmuje fabrykę obiektów future (`fn() -> F`), dzięki czemu
nadzorca może utworzyć nowy obiekt future przy każdym restarcie, w parze z
`ChildSpec` skonfigurowanym za pomocą `SupervisorRestartStrategy`
(`Permanent`, `Transient` lub `Temporary`). Wywołaj `sup.shutdown().await`,
aby czysto zatrzymać nadzorcę oraz wszystkie nadzorowane zadania potomne.

Strategie nadzoru (`SupervisionStrategy`):
- `OneForOne` — zrestartuj wyłącznie zadanie potomne, które uległo awarii, pozostawiając jego rodzeństwo uruchomione.
- `OneForAll` — zrestartuj zadanie potomne, które uległo awarii, oraz całe jego rodzeństwo.
- `RestForOne` — zrestartuj zadanie potomne, które uległo awarii, oraz wszystkie zadania potomne uruchomione po nim.

## Wyłączniki obwodu {#circuit-breakers}

Dla niestabilnych zależności podrzędnych:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// Wyłącznik nie opakowuje domknięć bezpośrednio — sprawdź gotowość przed wywołaniem.
// Odpowiada na pytanie, czy wywołanie jest dozwolone, i przyjmuje informację o jego przebiegu.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` tworzy ten sam obiekt z powyższymi wartościami.
Po `failure_threshold` kolejnych niepowodzeniach wyłącznik się otwiera;
`is_call_allowed` zwraca `false`, dopóki nie upłynie `reset_timeout_ms`,
a następnie dopuszcza `half_open_max_calls` prób przed ponownym zamknięciem.

Rozdzielenie decyzji i raportowania jest zamierzone: wyłącznik nigdy nie przejmuje
własności obiektu future, więc działa tak samo dla wywołania asynchronicznego,
blokującego lub partii liczonej samodzielnie.

## Ponowne próby {#retries}

Przekaż politykę przez referencję mutowalną i dostarcz funkcję tworzącą jeden obiekt future na próbę. Ten obiekt future zwraca wartość lub błąd danej próby.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` i `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` wywołuje panikę, jeśli `cond` jest fałszywe (lub jest usuwane
  w kompilacjach wydaniowych przy `@cfg(release)` + dowodzie `@verify(static)`).
- `panic(msg)` odwija bieżące zadanie. W kontekście nadzorowanym to
  nadzorca decyduje, jak zareagować. Poza nadzorcą `panic`
  przerywa działanie procesu.

`unreachable()` i `todo()` to wywołania paniki o konwencjonalnej semantyce.

## Nie używaj paniki do sterowania przepływem {#don-t-use-panic-for-control-flow}

Panika służy do sytuacji typu „to nigdy nie powinno się zdarzyć”. Używaj `Result` / `Maybe`,
gdy „to może się nie udać”.

## Błędy a `Drop` {#errors-and-drop}

Przy projektowaniu API traktuj `Drop.drop` jako niezawodne czyszczenie. Chociaż
jawne `throw` zgłoszone podczas zwykłego synchronicznego niszczenia propaguje się
do otaczającego handlera `recover` (a wtórne niepowodzenie destruktora podczas
odwijania jest zgłaszane na standardowe wyjście błędów z zachowaniem pierwotnego
wyjątku jako głównego), operacje czyszczenia mogące zasadnie zakończyć się
błędem powinny udostępniać zawodną metodę `close()` zwracającą `Result`, aby
wywołujący mogli jawnie obsłużyć błędy.

## Praktyczny przykład — łączenie pięciu warstw {#worked-example-composing-the-five-layers}

Odporny klient niestabilnej usługi zdalnej angażuje każdą warstwę we
właściwej kolejności:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Retry to WOLNA funkcja przyjmująca konfigurację, a nie metoda obiektu
        // `retry`: `execute_with_retry_config(f, config)` w
        // `core.async.spawn_with`. Zwraca wynik po `max_retries`, więc
        // WYCZERPANIE PRÓB TO `Err` — nie ma predykatu `retry.exhausted()`
        // do sprawdzenia, a ponawianie odbywa się wewnątrz.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Warstwa po warstwie:

1. **Zapobieganie** — `events: NonEmpty<Event>` eliminuje przypadek brzegowy
   pustej partii już na granicy wywołania.
2. **Weryfikacja** — budżet ponownych prób jest przenoszony w `RetryConfig`, dzięki czemu
   kompilator wie, że ta gałąź jest osiągalna dopiero po wyczerpaniu budżetu
   prób.
3. **Obsługa** — `Result` jest prowadzony jawnie przez cały przepływ, bez skrótów `?`,
   które mogłyby ukryć sygnał otwarcia wyłącznika.
4. **Tolerowanie** — `CircuitBreaker` i `RetryConfig` składają się ze sobą;
   nadzorca powyżej tej funkcji zrestartowałby ją w razie paniki.
5. **Izolacja** — nigdzie nie ma `panic`; wywołujący zawsze otrzymuje typowany
   `Error`.

Zobacz **[Książka kucharska → odporność](/pl/docs/cookbook/resilience)**, aby poznać
konfigurację drzewa nadzoru wokół tej funkcji.

## Zobacz także {#see-also}

- **[Funkcje](/pl/docs/language/functions)** — `throws`, `ensures`,
  `requires`.
- **[Biblioteka standardowa → base](/pl/docs/stdlib/base)** — `Result`, `Maybe`, typy
  błędów.
- **[Weryfikacja → kontrakty](/pl/docs/verification/contracts)** — jak
  kontrakty zamieniają błędy w zobowiązania czasu kompilacji.
- **[Książka kucharska → odporność](/pl/docs/cookbook/resilience)** — ponowne próby +
  wyłącznik obwodu + nadzór w pełnym potoku.
- **[Asynchroniczność i współbieżność](/pl/docs/language/async-concurrency)** —
  jak współbieżność strukturalna i anulowanie oddziałują z przepływem błędów.
