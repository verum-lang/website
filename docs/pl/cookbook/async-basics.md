---
title: "Podstawy async / await"
description: "Gorliwe wywołania asynchroniczne, jawne future, uruchamiane zadania i poprawna obsługa zakończenia."
locale: "pl"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/pl/docs/cookbook/async-basics"
---

# Podstawy async / await {#async-await-basics}

Obecna implementacja ma różne ścieżki zakończenia dla wywołań `async fn`,
jawnych wartości implementujących `Future` oraz zadań tworzonych za pomocą
`spawn`. Poniższe ograniczenia mają znaczenie przy ich łączeniu. Składnię
opisano w
[Asynchroniczności i współbieżności](/pl/docs/language/async-concurrency).

## Funkcja `async fn` {#an-async-fn}

**Ograniczenie obecnej implementacji:** wywołanie `async fn` wykonuje jej
ciało gorliwie i zwraca wynik. Obniżanie nie tworzy zawieszonego obiektu
future, który czekałby na `.await`, aby wystartować. Modyfikator `async`
dopuszcza punkty oczekiwania wewnątrz funkcji; nie opóźnia natomiast
skutków ubocznych wywołania.

Blok `spawn` umieszcza operację w zadaniu potomnym. Oczekiwanie na uchwyt
zadania utworzony przez słowo kluczowe pobiera wynik tego zadania:

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

Oczekiwany wynik:

```text
before call
double ran
after call
double ran
async-basics: ok
```

Pierwsze wywołanie `double` wykonuje się przed wypisaniem `after call`.
Drugie działa wewnątrz bloku uruchomionego przez `spawn`. `.await` na
bezpośrednim wywołaniu asynchronicznym jest punktem oddania sterowania
wokół gorliwie obliczonej wartości; `.await` na uchwycie ze słowa
kluczowego czeka na zadanie potomne. Zobacz
[semantykę wywołań asynchronicznych](/pl/docs/language/async-concurrency#async-functions)
oraz
[obsługę `await` dla słowa kluczowego](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs).

## Napędzanie jawnego obiektu future {#driving-an-explicit-future}

Jawny obiekt future implementuje `core.async.future.Future`. Jego metoda
`poll` zwraca `Poll.Pending`, gdy praca jeszcze trwa, oraz
`Poll.Ready(output)`, gdy się zakończy. `.await` daje typ powiązany
`Output`; ten wynik może sam w sobie być typu `Result`.

Różni się to od przypisania wyniku gorliwego wywołania asynchronicznego do
zmiennej. Dodanie adnotacji protokołu `Future` nie odracza gorliwego
wywołania `async fn`.

`block_on` (`core.async.executor.block_on`) to API egzekutora dla jawnego
obiektu future. Nie przekazuj już obliczonego wyniku asynchronicznego w
oczekiwaniu, że egzekutor uruchomi jego wcześniejsze skutki uboczne. Przed
wyborem tej ścieżki zapoznaj się z
[ograniczeniami egzekutora](/pl/docs/stdlib/async#localexecutor);
`block_on` i jawne API egzekutora nie mają takiego samego zweryfikowanego
pokrycia jak powyższy przykład ze słowem kluczowym.

## Wyniki zadań i błędy dołączania {#task-results-and-join-errors}

Obecna implementacja udostępnia dwie różne ścieżki zakończenia:

| Wartość poddana `await` | Wartość zakończenia |
|---|---|
| Uchwyt wywnioskowany ze słowa kluczowego `spawn` | Wynik `T` ciała zadania na bieżącej ścieżce słowa kluczowego. Jeśli ciało zwraca `Result<T, E>`, to właśnie ten wynik otrzymasz. |
| Biblioteczny `core.async.task.JoinHandle<T>` przez swoją zadeklarowaną implementację `Future` | `Result<T, JoinError>`. Jeśli `T` jest już `Result<Value, WorkError>`, zakończenie ma dwie warstwy `Result`. |

Biblioteczne `core.async.task.spawn(future)` planuje przekazaną wartość
`Future + Send` w aktywnym `AsyncRuntime` (`current_runtime()`) i zwraca
`JoinHandle<F.Output>`. Wywołanie `core.async.task.spawn` poza aktywnym
`AsyncRuntime` jawnie wywołuje panikę. Dla odmiany powyższy wykonywalny
przykład używa słowa kluczowego `spawn { ... }`, które działa na
kompilatorowej ścieżce zadań ze słowa kluczowego i zwraca `T`
bezpośrednio.

W kontrakcie bibliotecznego `JoinHandle<T>` wartość
`Result.Ok(Result.Ok(value))` oznacza powodzenie aplikacji,
`Result.Ok(Result.Err(error))` oznacza odmowę aplikacji, a
`Result.Err(JoinError.Cancelled)` lub `Result.Err(JoinError.Panicked)`
oznacza błąd dołączania. Oba warianty `JoinError` nie niosą ładunku.
Metodą anulowania jest `cancel()`.

**Znane ograniczenie:** reprezentacja zadania ze słowa kluczowego oraz
biblioteczny rekord `JoinHandle<T>` nie są wymienne. Jawne adnotacje,
pola rekordów i zaimportowane generyczne opakowania mogą wybrać inną
ścieżkę sprawdzania lub `await`. Nie dodawaj adnotacji uchwytu
bibliotecznego do zadania ze słowa kluczowego w celu uzyskania anulowania
albo dodatkowej warstwy błędu. W szczególności nie ustalono, aby
niepowodzenie zadania ze słowa kluczowego przychodziło jako `JoinError`
tylko dlatego, że ten wariant jest zadeklarowany w bibliotece. Różnicę
widać w
[regułach `await` weryfikatora typów](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs),
[obniżaniu `await`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)
oraz
[bibliotecznej implementacji zadań](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).

Uchwyty ze słowa kluczowego można zbierać w liście o wywnioskowanym
typie, na przykład zainicjalizowanej przez
`let mut pending = List.new()`. Zachowaj wywnioskowany typ uchwytu,
zamiast opatrywać kolekcję adnotacją niepowiązanego rekordu
bibliotecznego.

Zbierając wyniki zadań, skonsumuj każdy uchwyt dokładnie raz. Jeśli
operacja musi zakończyć wszystkie zadania potomne przed zatwierdzeniem
danych, zachowaj błędy podczas dołączania pozostałych zadań potomnych, a
dopiero potem zdecyduj, czy zatwierdzić. Powrót przy pierwszym błędzie
aplikacji nie gwarantuje, że zadania siostrzane się zakończyły. Przykłady
pokazujące wyłącznie ścieżkę powodzenia nie dowodzą poprawnego sprzątania
po panice czy anulowaniu; zweryfikuj te ścieżki w trybie wykonania, w
którym wdrażasz program.

## Limity czasu i anulowanie {#timeouts-and-cancellation}

Argumenty są obliczane, zanim funkcja je otrzyma. Przekazanie gorliwego
wywołania asynchronicznego do `timeout`, `join` lub innego kombinatora
future nie czyni tego wywołania leniwym. Użyj jawnego future albo
udokumentowanej w API odroczonej postaci operacji, gdy granica musi
otaczać samą operację. Nawet odroczone wywołanie blokujące wymaga
mechanizmu przerywania lub kooperacyjnego odpytywania, aby limit czasu
mógł zatrzymać jego pracę.

`.await` nie jest uniwersalnym punktem sprawdzania anulowania. Anulowanie
i sprzątanie zależą od operacji, egzekutora oraz backendu. Nie umieszczaj
operacji blokujących wewnątrz sekcji krytycznej i unikaj trzymania blokady
podczas oczekiwania na niepowiązane I/O. Zobacz
[API anulowania](/pl/docs/stdlib/async#cancellation) oraz
[ograniczenia czasu życia strażników](/pl/docs/language/async-concurrency#mutex-rwlock).

## Porzucone wyniki {#discarded-results}

Porzucenie wyniku gorliwego wywołania asynchronicznego nadal wykonuje jego
ciało. Porzucenie jawnego future nie napędza jego implementacji `poll`,
a porzucenie uchwytu zadania nie gwarantuje, że jego zadanie potomne się
zakończyło. Obsłuż wynik aplikacji i zachowaj odpowiedni obiekt future
lub uchwyt zadania, dopóki nie zostaną spełnione wymagania ukończenia
operacji.

## Zobacz też {#see-also}

- [Asynchroniczność i współbieżność](/pl/docs/language/async-concurrency) — składnia i granice wykonania.
- [`core.async`](/pl/docs/stdlib/async) — sygnatury API i ograniczenia backendów.
- [Nursery](/pl/docs/cookbook/nursery) — zakresy zadań.
- [Kanały](/pl/docs/cookbook/channels) — komunikacja między zadaniami.
- [Generatory](/pl/docs/cookbook/generators) — `fn*` oraz `async fn*`.
