---
title: "Współbieżność strukturalna z nursery"
description: "Grupowanie zadań potomnych, łączenie ich na końcu bloku oraz obsługa typowanych błędów."
locale: "pl"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/pl/docs/cookbook/nursery"
---

# Współbieżność strukturalna z `nursery` {#structured-concurrency-with-nursery}

**Żłobek** (`nursery`) grupuje zadania potomne. Interpreter łączy je przy
każdym wyjściu z ciała bloku, gdy jego zmienne lokalne wciąż żyją. Zadanie
potomne może zgłosić typowany błąd do otaczającego bloku `recover`.

Gramatyka `nursery` w języku Verum:

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## Odzyskiwanie po błędzie zadania potomnego {#recover-a-child-failure}

Zadanie robocze i wywołujący współdzielą deklarację `NurseryError`.
Wywołujący sprawdza faktyczny komunikat i zwraca `37`.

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

## Opcje szeregowania {#scheduling-options}

Liczbowy limit czasu (timeout) określa budżet w milisekundach. Interpreter
sprawdza monotoniczny termin graniczny, gdy zadanie potomne ustępuje
procesora lub oczekuje na pracę. Jeśli czas wygaśnie, `nursery` przerywa
oczekującą pracę i czeka na jej zakończenie. Zadanie potomne obsługujące
przerwanie lub blokujące swój wątek może wydłużyć to oczekiwanie.
Interpreter rejestruje parametry `max_tasks` i `on_error`. Ich zachowanie
szeregujące opisano w referencji języka: [Opcje nursery](/pl/docs/language/async-concurrency#options)

## Ograniczona równoległość {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// Użycie:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) zapewnia nieblokujący limit
współbieżności; `Mutex.lock()` (`core.sync.mutex`) jest synchroniczne i
pozyskiwane dopiero po zakończeniu `.await`. Przy normalnym wyjściu
`nursery` łączy zadania potomne.

## Uruchamianie w tle z nadzorem {#fire-and-forget-with-supervision}

Dla długotrwałych zadań w tle wymagających semantyki restartu użyj
`Supervisor` zamiast `nursery`:

`Supervisor` jest **protokołem** bez implementacji w drzewie; konkretnym
typem jest `SupervisorHandle`. Funkcja uruchamiająca zadanie potomne jest
argumentem metody `supervise`, a nie polem jego specyfikacji — `ChildSpec`
przenosi wyłącznie politykę: `name`, `restart`, `shutdown_timeout_ms`,
`max_restarts`, `restart_window_secs`, `priority`.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 5 restartów na 60 s
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Nadzorcy rozszerzają semantykę `nursery` o polityki restartów — zobacz
[`stdlib/runtime`](/pl/docs/stdlib/runtime).

## Procedury obsługi {#handlers}

Użyj `recover |error| { ... }`, aby obsłużyć niepowodzenie zadania
potomnego. Ciało i wyrażenie odzyskiwania muszą zwracać ten sam typ.
Rzucony błąd `NurseryError` zachowuje swój wariant i ładunek. Otaczająca
funkcja otrzymuje błąd, gdy `nursery` nie ma procedury odzyskiwania.

Wczesny powrót oczekuje na zadania potomne przed zwolnieniem wartości
lokalnych. Zewnętrzne anulowanie przez `on_cancel` wymaga wsparcia
planisty (schedulera).

## Pułapki {#pitfalls}

### Nie sięgaj poza `nursery` po zasoby, którymi zarządza {#don-t-reach-outside-the-nursery-for-resources-it-manages}

`nursery` może anulować zadanie w połowie pracy; sięganie „na zewnątrz”
może ujawnić częściowo zbudowany stan:

```verum
// Źle: `result` może zawierać niespójny stan częściowy po anulowaniu
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (odrzucone składniowo: `result` jest współdzielone mutowalnie bez Mutex)

// Dobrze: ogranicz `result` do ciała nursery i zakładaj blokadę dopiero po `.await`
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### Używaj `Supervisor` do restartów {#use-a-supervisor-for-restart}

Zadania `nursery` nie są restartowane po awarii. Dla długotrwałych usług
wymagających zachowania typu „jeśli proces roboczy padnie, uruchom nowy”
użyj `SupervisorHandle`.

### `spawn` bez `nursery` nadal jest dozwolone {#a-spawn-without-a-nursery-is-still-legal}

Samotne `spawn` bez otaczającego `nursery` zwraca `JoinHandle`, na który
wywołujący musi zaczekać przez `.await`. Jest to poprawne przy doraźnym
łączeniu dwóch zadań (`let h = spawn work(); ...; h.await;`) — ale
uniemożliwia zagwarantowanie, że zadanie nie przeżyje swojego wywołującego.

### Zagnieżdżanie `nursery` {#nesting-nurseries}

Wewnętrzny blok `nursery` łączy własne zadania potomne. Gdy zadanie
potomne tworzy własny blok `nursery`, zakres zewnętrzny czeka na to
zadanie potomne jako pojedyncze zadanie.

## Zobacz także {#see-also}

- **[async → nursery](/pl/docs/stdlib/async)** — pełne API.
- **[runtime → nadzór](/pl/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/pl/docs/language/async-concurrency)** —
  gramatyka i referencja normatywna.
- **[Odporność](/pl/docs/cookbook/resilience)** — ponawianie prób, wyłączniki
  obwodu (circuit breakers), grodzie (bulkheads) na bazie `nursery`.
- **[Kanały](/pl/docs/cookbook/channels)** — do komunikacji między
  zadaniami wewnątrz `nursery`.
- **[Samouczek potoku asynchronicznego](/pl/docs/tutorials/async-pipeline)** —
  przykład o kształcie produkcyjnym.
