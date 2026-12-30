---
sidebar_position: 3
title: Pętla zdarzeń
description: "Jak zdarzenia przepływają z termios do update i jak wracają polecenia asynchroniczne."
locale: "pl"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/pl/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "Przewodnik koncepcyjny po pętli zdarzeń core.term; core-tests/term/app/command ma status stable, core-tests/term/app/accessibility ma status complete, a core-tests/term/event/{keys, types} oraz app/prompt przechodzą w interpreterze (partial), podczas gdy pełne działanie pętli na żywym TTY wymaga osobnej walidacji."
---

# Pętla zdarzeń {#the-event-loop}

Zrozumienie pętli środowiska uruchomieniowego jest kluczem do wnioskowania o wydajności,
kolejności zdarzeń i współbieżności w aplikacji TUI. Ta strona przeprowadza przez jeden pełny krok (tick)
pętli od początku do końca.

## Szybki start {#quick-start}

Utwórz zdarzenia wejściowe `Event.Key` oraz `Event.Resize` i sprawdź ich funkcje pomocnicze do klasyfikacji:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## Pojedyncze tyknięcie {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Użytkownik
    participant K as Jądro (tty)
    participant S as EventStream
    participant L as Pętla główna
    participant Q as Kolejka AppPlan
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: wykonaj krok aktywnych planów (maks. 64 kroki / plan, noop_context)
    Q-->>L: gotowy Msg
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: zakolejkuj AppPlan
    U->>K: naciśnięcie klawisza
    K->>S: strumień bajtów
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: zakolejkuj AppPlan
    L->>L: następny krok
```

Każdy krok wykonuje **renderowanie → wykonanie kroku aktywnych planów → odpytywanie**. Bez obciążenia
`run_loop` blokuje się w `events.poll_result(frame_budget)` maksymalnie przez czas jednej klatki
(16 ms), po czym odblokowuje się po nadejściu zdarzenia albo upłynięciu limitu czasu — zapewniając stabilny
rytm ~60 FPS nawet w stanie bezczynności, dzięki czemu timery `Subscription.Interval` i `Once`
odpalają zgodnie z harmonogramem.

## Budżet klatki {#frame-budget}

Budżet klatki jest ustalony na stałe na 16 ms (~60 FPS) wewnątrz `run` i `run_async`.
Aplikacje wymagające innego limitu czasu odpytywania sterują bezpośrednio obiektami `Terminal` i
`EventStream.poll_result`.

## Priorytet komunikatów {#message-priority}

W ramach jednego kroku aktywne plany poleceń i subskrypcji wykonują swój krok **przed**
odpytywaniem zdarzeń. Komunikaty wytwarzane przez `Command.Async`, timery lub strumienie
aktualizują więc stan modelu przed przetworzeniem kolejnego naciśnięcia klawisza. Każdy plan
ma limit 64 kroków na tyknięcie, aby aktywny producent nie zagłodził wejścia z terminala.

## Polecenia asynchroniczne — pełny obieg {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["Kolejka AppPlan"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M[Model.update]
    M -->|Command| P
```

* `Command.Async` opakowuje `Heap<dyn AppFuture<Msg>>` (utworzony przez
  `task(fut)` z `core.term.app.command`), odpytywany kooperacyjnie w każdym kroku
  wewnątrz `run_loop` z użyciem `noop_context()`.
* Gdy `poll_msg` zwróci `Poll.Ready(msg)`, komunikat trafia bezpośrednio do
  `model.update(msg)`, a każde wynikowe polecenie wchodzi do kolejki aktywnych planów.
* Po otrzymaniu `Command.Quit` lub `Ctrl+C` pętla `run_loop` przerywa wykonywanie,
  wywołuje `model.on_quit()` i przywraca terminal metodą `terminal.restore()`.

## Subskrypcje — pełny obieg {#subscriptions-round-trip}

`model.subscriptions()` jest rejestrowane przy starcie jako aktywny `AppPlan`:

| Wariant | Zachowanie środowiska uruchomieniowego |
|---|---|
| `Interval(d, f)` | W każdym kroku sprawdza monotoniczny zegar `Instant.now()` i emituje `f()` za każdym razem, gdy upłynie `d` |
| `Every(d, f)` | Tak samo jak `Interval`, przekazując bieżący `Instant` do `f(now)` |
| `Once(d, f)` | Wywołuje `f()` jednorazowo po upływie `d` i kończy działanie |
| `StreamSub(s)` | Odpytuje `Heap<dyn AppStream<Msg>>` przez `poll_msg_next`, emitując elementy aż do `Maybe.None` |
| `Batch([s…])` | Rozwija podrzędne subskrypcje jako współbieżne węzły robocze wewnątrz planu |

Gdy `Command.Quit` lub `Ctrl+C` kończy pętlę, aktywne plany przestają być odpytywane,
uruchamiane są `model.on_quit()` oraz `terminal.restore()`, a pozostałe plany są
porzucane przy powrocie z pętli.

## Gwarancje kolejności {#ordering-guarantees}

* Polecenia zwrócone z pojedynczego wywołania `update` są kolejkowane w kolejności
  zapisu wewnątrz `Batch`/`Sequence`.
* `Sequence(a, b)` gwarantuje, że `a` zakończy się przed startem `b`.
* `Batch(a, b)` uruchamia polecenia potomne współbieżnie bez ścisłej kolejności zakończenia.
* W ramach jednego kroku gotowe węzły są opróżniane w kolejności FIFO aż do limitu 64 kroków na plan.

## Globalne skróty klawiszowe {#global-hotkeys}

Niezależnie od `handle_event`, środowisko uruchomieniowe przechwytuje:

* `Ctrl+C` → łagodne zakończenie (opuszcza pętlę, wywołuje `model.on_quit()` i
  przywraca terminal).
* Wstrzymywanie/wznawianie przez `Ctrl+Z` ze współpracą z `SIGTSTP`/`SIGCONT` nie jest
  zaimplementowane.

Sprawdzenie `Ctrl+C` uruchamia się *przed* `handle_event` i jest bezwarunkowe, więc
`handle_event` nie może go stłumić.

## Przeciwciśnienie (backpressure) {#backpressure}

Ponieważ każdy aktywny plan wykonuje do 64 kroków na tyknięcie, szybkie strumienie mogą
nasycić swój budżet na krok. Opakuj wysokoczęstotliwościowych producentów za pomocą
`throttle`/`debounce` z `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` przyjmuje posiadaną wartość `Heap<dyn AppStream<Msg>>`. Przekaż strumień,
który ma już ten typ obiektu cechy. Na przykład zastosowanie `Heap.new` do
zdławionego strumienia z `stream_once(7)` tworzy stertę zawierającą jego
konkretny typ; przekazanie tej wartości bezpośrednio do `sub_from_stream` zgłasza `E400`.
