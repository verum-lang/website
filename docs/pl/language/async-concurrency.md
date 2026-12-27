---
sidebar_position: 15
title: Asynchroniczność i współbieżność
description: "Dokumentacja Verum: Asynchroniczność i współbieżność."
locale: "pl"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/pl/docs/language/async-concurrency"
---

# Asynchroniczność i współbieżność {#async-and-concurrency}

Verum udostępnia składnię `async` / `.await`, jawne obiekty future,
uruchamiane zadania oraz współbieżność strukturalną. Aby poprawnie je
komponować, należy odróżnić operację, która już została wykonana, od
wartości, która nadal wymaga odpytywania (pollingu).

## Funkcje `async` {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

Wywołanie funkcji `async fn` wykonuje jej ciało zachłannie (eagerly)
i zwraca zadeklarowany wynik. Jest to model wywołań języka zarówno w
interpreterze, jak i w obniżaniu natywnym (native lowering). Znacznik
`async` nie opakowuje tego wyniku w future, a dodanie `.await` do
bezpośredniego wywołania nie odracza wykonanej już pracy.

Blok `async { … }` podlega tej samej regule zachłanności: wykonuje się
natychmiast i ma typ wyniku swojego ciała. Pozwala na użycie `.await`
wewnątrz bloku bez czynienia z otaczającej funkcji kontekstu
asynchronicznego. Referencje zwracane przez blok zachowują zwykłe
ograniczenia pożyczania i czasu życia; `async` nie wydłuża czasu życia
wartości lokalnej. Użyj `spawn { … }`, gdy praca musi należeć do
osobnego zadania.

Jawne obiekty future i uruchamiane zadania mają osobne mechanizmy
kończenia. Ich szeregowanie, anulowanie i ograniczenia międzywarstwowe
opisano poniżej; reguła wywołania zachłannego nie przesądza o kompletności
tych mechanizmów.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // Wywołanie zachłanne dostarcza bezpośrednio Int.
    print(takes_int(answer()));
}
```

Ma to znaczenie przy przekazywaniu pracy do limitu czasu (timeout),
granicy anulowania lub procedury obsługi paniki: argumenty są obliczane
zanim funkcja odbierająca rozpocznie działanie. Funkcja opakowująca,
która otrzymuje już obliczony `Result`, nie może przerwać ani
przechwycić pracy, która go wytworzyła. Użyj formy operacji odroczonej
danego API (domknięcia lub jawnego future), gdy granica musi otaczać
samą operację. Odroczenie wywołania jest dopiero pierwszym warunkiem dla
limitu czasu: blokujące domknięcie nadal może zajmować swój wątek aż do
powrotu. Operacja oraz API limitu czasu muszą wspierać kooperacyjne
odpytywanie lub inny jawny mechanizm przerywania.

## `.await` {#await}

Występują trzy odrębne przypadki:

| Oczekiwane wyrażenie | Co napędza zakończenie |
|---|---|
| Jawna wartość implementująca `Future` | Jej metoda `poll` zwraca `Poll.Pending` lub `Poll.Ready(value)`; `.await` daje zadeklarowany `Output`. |
| Uchwyt wywnioskowany ze słowa kluczowego `spawn` | Zakończenie uruchomionego zadania, dające wynik jego ciała. |
| Bezpośrednie wywołanie `async fn` | Jego zachłannie obliczony wynik; samo wywołanie nie tworzy future. |

Jawny protokół jest zadeklarowany w `core.async.future`. Jego `Output`
jest typem stowarzyszonym, więc future może zwracać skalar, rekord lub
`Result<T, E>`. `Poll.Ready(Result.Err(error))` oznacza, że future
zakończyło się błędem; różni się to od `Poll.Pending`.

Własnościowe zarchiwizowane obiekty future, których `Output` rozwija się
przez aliasy typów generycznych lub przemianowanych — takie jak
`WriteFuture<TcpStream>` zwracający `IoResult<Int>` — rozwiązują swój
własnościowy układ wyjściowy bezpośrednio przy `.await`, natomiast obiekty
future przenoszące pożyczone referencje przez granice zawieszenia lub
zwrotu są odrzucane przez kontrolę pożyczeń (`E312`).

**Znane ograniczenie:** dowolne zagnieżdżone generyczne typy wyjściowe
future oraz niestandardowe kombinacje typów stowarzyszonych poza
zweryfikowanymi opakowaniami własnościowymi wymagają weryfikacji w trybie
wykonania używanym przez aplikację.

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` tworzy uchwyt zadania. Użyj bloku, gdy sama operacja musi wykonać
się wewnątrz zadania potomnego:

```verum
let handle = spawn { fetch(url).await };
```

Kończenie uchwytu i jawne `Future.poll` to mechanizmy odrębne od
zachłannego obniżania bezpośredniego wywołania `async fn`.

Biblioteczny typ `core.async.task.JoinHandle<T>` deklaruje `Future.Output`
jako `Result<T, JoinError>`. Reprezentacja zadania ze słowa kluczowego
oraz ten biblioteczny rekord nie dzielą jednej wspólnej ścieżki
sprawdzanego kończenia: wywnioskowany uchwyt ze słowa kluczowego może
zwrócić `T` bezpośrednio. Adnotacja typu bibliotecznego nie ustanawia
wsparcia dla anulowania ani nie wstawia warstwy błędu złączenia
(join-error). Zobacz
[granice wyników zadań](/pl/docs/cookbook/async-basics#task-results-and-join-errors),
aby poznać tę różnicę, zwłaszcza gdy `T` samo jest typu `Result`.

**Znane ograniczenie:** dwukrotne użycie `.await` na tym samym uchwycie
jest obecnie akceptowane. Nie polegaj na narzędziu sprawdzającym w kwestii
egzekwowania dyscypliny pojedynczego konsumenta uchwytu. Zużywaj uchwyty
przez wartość podczas zbierania wyników zadań.

### Przekazywanie kontekstu {#context-forwarding}

Domyślnie uruchomione zadanie **dziedziczy stos kontekstów rodzica** —
zadanie widzi te same konteksty `Database`, `Logger`, `Http` i inne,
które rodzic posiadał w chwili wywołania `spawn`.

Jawne przekazywanie wymienia, które konteksty przechodzą do dziecka;
pozostałe są odrzucane:

```verum
spawn using [Database, Logger] async { ... }
// ─ dziecko widzi tylko Database i Logger, bez Http / bez Clock / ...
```

Jest to jednocześnie mechanizm bezpieczeństwa (zapobiega wyciekom
uprawnień przez granice zadań) i narzędzie audytu (każde `spawn`
wymienia dokładnie to, czego dziecko może używać).

## `select` {#select}

`select` odpytuje jawne wartości `Future` lub uchwyty utworzone słowem
kluczowym `spawn`. Gotowa gałąź przekazuje swój wynik do ciała gałęzi.
Oczekująca gałąź nie blokuje odpytywania pozostałych gałęzi.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

Ten przykład wypisuje `7`: pierwsza gałąź oczekuje, gdy druga staje się
gotowa. Każdy operand musi używać `.await`. Bezpośredni zachłanny wynik
`async fn` nie może uczestniczyć, chyba że zwrócona wartość sama
implementuje `Future`.

Strażniki uruchamiają się raz, w kolejności źródeł, przy wejściu do
selekcji. Fałszywy strażnik zapobiega utworzeniu future tej gałęzi.
Zakończony wynik, który nie pasuje do swojego wzorca, trwale wyłącza tę
gałąź dla danej selekcji; nie jest ona ponownie odpytywana. Gałąź `else`
uruchamia się po jednym przebiegu, jeśli żadna włączona gałąź nie zwróci
pasującego gotowego wyniku. Bez `else` wyczerpanie wszystkich kwalifikujących
się gałęzi zgłasza błąd.

Z modyfikatorem `biased` każdy przebieg zaczyna się od pierwszej gałęzi.
W przeciwnym razie selekcja wybiera losową gałąź początkową i odwiedza
gałęzie cyklicznie. Losowa kolejność nie gwarantuje deterministycznej
sprawiedliwości ani górnego ograniczenia opóźnienia.

Nazwane obiekty future oraz future osiągane przez pola lub referencje są
pożyczane: mutacje dokonane przez `poll`, w tym zastąpienie odbiorcy,
pozostają widoczne dla ich właściciela. Tymczasowe obiekty future należą
do selekcji. Ich czyszczenie uruchamia się przed wybranym ciałem, a
odrzucony gotowy wynik jest czyszczony z użyciem zadeklarowanego typu
wyjściowego. Nieobsługiwane metadane własności są odrzucane; rekurencyjne
grafy deklaracji własnościowych nie są obsługiwane przez tę ścieżkę
czyszczenia.

**Limit wykonania:** sterownik oddaje sterowanie kooperacyjnie między
oczekującymi przebiegami. Nie parkuje na powiadomieniach o gotowości.
Blokująca metoda `poll` blokuje sterownik, a trwale oczekująca selekcja
odpytuje w sposób ciągły. Pełne obniżanie asynchronicznych maszyn
stanowych i integracja z reaktorem są wymagane do ogólnego, skalowalnego
wykonania asynchronicznego.

## `nursery` — współbieżność strukturalna {#nursery-structured-concurrency}

`nursery` ogranicza zasięg zadań uruchomionych w jego ciele. W
interpreterze każde wyjście czeka na dzieci przed zwolnieniem lokalnych
wartości ciała. Dotyczy to wczesnego `return`, wyjścia z pętli oraz
wyjątku. Zwykłe `spawn` wewnątrz dziecka również należy do tego zasięgu.
Zagnieżdżone `nursery` śledzi własne dzieci i dziedziczy wcześniejszy
termin końcowy (deadline).

Parametr `recover` ma typ `core.async.nursery.NurseryError`. Ten przykład
zwraca `37`. Dziecko dostarcza komunikat sprawdzany przez rodzica.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

### Opcje {#options}

| Opcja | Akceptowany typ źródłowy lub wartości | Zachowanie interpretera |
|---|---|---|
| `timeout` | `Duration` lub liczba całkowita milisekund | Liczba całkowita ustawia monotoniczny termin w milisekundach. Wygaśnięcie przerywa oczekujące dzieci w kooperacyjnych punktach zawieszenia i zgłasza `NurseryError.Timeout` po ich zakończeniu. |
| `max_tasks` | `Int` | Zapisuje skonfigurowany limit. Planista interpretera może uruchomić więcej zadań. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | Zapisuje politykę. Na końcu ciała interpreter czeka na dzieci, w tym na pozostałe zadania potomne po błędzie. Wartością domyślną jest `cancel_all`. |

### Zakończenie i odzyskiwanie {#completion-and-recovery}

Pomyślne `nursery` zwraca wartość swojego ciała. W przypadku awarii
dziecka rodzic otrzymuje `NurseryError`. Blok `recover` może zwrócić
wartość zastępczą tego samego typu co ciało. `nursery` bez bloku `recover`
propaguje awarię. Źródłowe `throw 37` opuszczające dziecko pojawia się
jako `NurseryError.Panic` z komunikatem `unhandled exception: 37`.

Limit czasu rejestruje, ile bezpośrednich dzieci oczekiwało, a ile
zakończyło się pomyślnie w momencie, gdy planista zaobserwował wygaśnięcie.
Zadanie blokujące swój wątek lub przechwytujące przerwanie może wydłużyć
oczekiwanie. Oryginalny wyjątek z ciała przetrwa czyszczenie. Składnia
`on_cancel` wymaga zewnętrznego wsparcia anulowania w planiście, które
nie jest dostępne w interpreterze.

## Generatory: `fn*` i `async fn*` {#generators-fn-and-async-fn}

Verum traktuje generatory jako pełnoprawne konstrukcje języka, ortogonalne
do asynchroniczności. **Generator synchroniczny** `fn*` tworzy iterator;
**generator asynchroniczny** `async fn*` tworzy iterator asynchroniczny.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### Konsumpcja {#consumption}

```verum
// Generator synchroniczny → zwykła pętla for:
for i in range(10) { print(i); }

// Generator asynchroniczny → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### Gramatyka {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` jest prawidłowe tylko wewnątrz ciała `fn*` lub `async fn*`.
- Generatory nie mogą używać `return expr` (jedynie nagiego `return` do zatrzymania).
- Wszystkie wyrażenia `yield` muszą produkować zgodne typy.

### Generatory a `cofix` {#generators-vs-cofix}

Generatory to *imperatywna* forma producenta; `cofix` to *obserwacyjna*
forma producenta. Zobacz [kowzorce](/pl/docs/language/copatterns), aby
dowiedzieć się, kiedy każde z nich jest lepszym wyborem.

## Anulowanie {#cancellation}

Anulowanie jest kooperacyjne. Zadanie zostaje oznaczone jako anulowane;
kolejne `.await` (lub punkt kontrolny anulowania) obserwuje flagę i ją
propaguje. Kontrakt współbieżności strukturalnej obejmuje czyszczenie
oraz procedury obsługi `on_cancel`. Natywne czyszczenie zasobów ma
ograniczenie opisane w sekcji [Mutex / RwLock](#mutex-rwlock); sama
składnia anulowania nie gwarantuje zwolnienia strażnika (guard).

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5` oraz `join_all` czekają na wszystkie
future; `try_join`, `try_join3` oraz `try_join_all` kończą się szybkim
błędem przy pierwszym `Err`.

## Kanały {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

Rodzaje kanałów według konstruktora, który je tworzy:
- `bounded<T>(n)` / `channel<T>()` — MPSC: wielu producentów, JEDEN
  konsument. Parą jest `(Sender<T>, Receiver<T>)`; `Sender` można klonować,
  natomiast `Receiver` celowo nie.
- `broadcast_channel<T>(n)` — wielu producentów, wielu konsumentów (każdy
  odbiorca widzi każdy komunikat). Parą jest
  `(BroadcastSender<T>, BroadcastReceiver<T>)`, a `tx.subscribe()` wydaje
  kolejnych odbiorców.
- `oneshot<T>()` — pojedyncze wysłanie, pojedynczy odbiór:
  `(OneshotSender<T>, OneshotReceiver<T>)`. Publikacja, porzucenie nadawcy,
  odpytanie odbiorcy i porzucenie odbiorcy synchronizują się pod jedną
  blokadą stanu, dzięki czemu wysłana wartość jest konsumowana co najwyżej
  raz bez fałszywych błędów `RecvError`, porzucenie któregokolwiek końca
  niezwłocznie czyści oczekujące obiekty waker i niezużyte wartości, a
  wszystkie wywołania zwrotne wakerów i operacje drop wykonują się poza
  strażnikiem muteksu.

Sam `Channel<T>` jest zwykłym ograniczonym buforem pierścieniowym pod
spodem — skonstruuj go za pomocą `Channel.new(capacity)`, gdy potrzebujesz
jednego obiektu zamiast pary nadawca/odbiorca.

Kanały są bezpieczne w sensie `Send`, gdy `T: Send`.

## Send / Sync {#send-sync}

- `Send` — wartości tego typu mogą być przenoszone między wątkami.
- `Sync` — `&T` może być współdzielone między wątkami (równoważne `&T: Send`).

Oba są wyprowadzane automatycznie. Użyj `!Send` / `!Sync`, aby jawnie
z nich zrezygnować.

## Operacje atomowe {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` udostępnia standardowe typy atomowe z jawnym
porządkowaniem pamięci (`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`).

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` jest operacją **synchroniczną i blokującą**.
Zwraca `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`; nie staje się
asynchroniczna przez dopisanie `.await` po wywołaniu. Unikaj blokowania
wątku kooperacyjnego egzekutora podczas oczekiwania na sporną blokadę.

Strażnik daje dostęp do chronionej wartości przez `Deref`. Dostęp i czas
życia zasobu to odrębne kontrakty: pomyślny odczyt przez strażnik nie
dowodzi, że jego porzucenie odblokuje muteks.

**Znane ograniczenie:** czas życia strażnika jest niekompletny w obu
backendach. Interpreter może raportować muteks jako odblokowany, gdy jego
strażnik nadal pozostaje w zasięgu. Natywne czyszczenie może pozostawić
blokadę zajętą po wyjściu z zasięgu. Weryfikuj własność zarówno podczas
używania strażnika, jak i zwalniania; ogólne natywne RAII oraz czyszczenie
przy anulowaniu nie są jeszcze ustalone. Zobacz
[referencje i czas życia zasobów](/pl/docs/language/references#resource-lifetime).

## Egzekutor z kradzieżą zadań {#work-stealing-executor}

Środowisko uruchomieniowe zawiera planistę typu work-stealing oraz
platformowe sterowniki I/O. Komponenty te nie czynią ciała zachłannej
funkcji zawieszalnym. Aby operacja mogła uczestniczyć w kooperacyjnym
odpytywaniu, jej API musi faktycznie zwracać future i raportować
gotowość poprzez ten obiekt future.

Interpreter i backend natywny wymagają osobnej walidacji dla wybranego
API. Zobacz [tryby wykonania](/pl/docs/architecture/runtime-tiers#axis-1-execution-mode).

## Konfiguracje środowiska uruchomieniowego {#runtime-configurations}

Konfiguracja planisty używa sekcji `[runtime]`:

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # automatyczna liczba wątków roboczych
```

Tryb wykonania wybiera się osobno przez `[codegen].tier` lub flagi CLI.
Proponowane profile uruchomieniowe opisano w
[profilach środowiska uruchomieniowego](/pl/docs/architecture/runtime-tiers#axis-3-runtime-profiles);
`[runtime] kind = "full"` nie jest obsługiwanym selektorem profilu.

## Praktyczne wzorce {#worked-patterns}

### Rozgałęzienie i scalenie z ograniczoną współbieżnością {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

Zobacz **[Księga przepisów → nursery](/pl/docs/cookbook/nursery)** po więcej informacji.

### Producent / konsument z przeciwciśnieniem {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // zawiesza się, gdy pełny
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

Pełny potok w **[samouczku potoku asynchronicznego](/pl/docs/tutorials/async-pipeline)**.

### Wyścig z limitem czasu {#racing-with-timeout}

Uruchamiaj limit czasu wokół operacji odroczonej. Jeśli `fetch(url)` jest
zachłanną funkcją `async fn`, przekazanie `fetch(url)` do funkcji pomocniczej
limitu czasu oblicza pobieranie przed uruchomieniem tej funkcji pomocniczej.
Przekazanie domknięcia lub jawnego future jest użyteczne tylko wtedy, gdy
API tej funkcji pomocniczej je akceptuje i napędza. Domknięcie, które blokuje
bez oddawania sterowania, nie staje się przerywalne wyłącznie przez to, że
zostało przekazane jako wywołanie zwrotne.

Dla operacji wieloetapowej zdecyduj, czy termin końcowy obejmuje całą
operację, czy każdą pojedynczą próbę. Na przykład resetowanie limitu czasu
po każdym odebranym bajcie pozwala powolnemu partnerowi wydłużać całkowity
czas żądania w nieskończoność.

Zobacz [Księga przepisów → odporność](/pl/docs/cookbook/resilience) dla
słownictwa kompozycji i sprawdzaj kontrakt ewaluacji każdego API.

## Zobacz także {#see-also}

- **[Stdlib → async](/pl/docs/stdlib/async)** — obiekty future, egzekutory, timery.
- **[Stdlib → sync](/pl/docs/stdlib/sync)** — operacje atomowe, blokady, bariery.
- **[System kontekstów](/pl/docs/language/context-system)** — propagacja.
- **[Warstwy wykonania](/pl/docs/architecture/runtime-tiers)** — jak to działa.
- **[Architektura → środowisko wykonania (θ+)](/pl/docs/architecture/execution-environment)**
  — struktura kontekstu na zadanie.
- **[Księga przepisów → podstawy async](/pl/docs/cookbook/async-basics)**
- **[Księga przepisów → kanały](/pl/docs/cookbook/channels)**
- **[Księga przepisów → generatory](/pl/docs/cookbook/generators)**
- **[Księga przepisów → nursery](/pl/docs/cookbook/nursery)**
- **[Księga przepisów → planista](/pl/docs/cookbook/scheduler)**
- **[Samouczek potoku asynchronicznego](/pl/docs/tutorials/async-pipeline)**
