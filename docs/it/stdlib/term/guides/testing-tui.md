---
sidebar_position: 5
title: Testare le app TUI
description: "Test unitari per update, test di snapshot per view e test di integrazione con un terminale virtuale."
locale: "it"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/it/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "Guida al testing dei modelli core.term e degli snapshot di Buffer; core-tests/term/app/command è stable e core-tests/term/app/accessibility è complete, mentre le suite Layer 3 di rendering e quelle complete per il ciclo dell'app rimangono non verificate in INVENTORY.md."
---

# Testare le applicazioni TUI {#testing-tui-applications}

Poiché l'architettura Elm reifica le azioni runtime con effetti collaterali come valori `Command` e
`view` è una funzione pura, le app TUI in Verum si prestano in modo particolare
ai test. Tre livelli di test coprono l'intero stack:

## Avvio rapido {#quick-start}

Esegui una transizione deterministica del modello direttamente in `main()` senza avviare un backend del terminale:

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. Test unitari di `update` {#1-unit-test-update}

I due modelli qui sotto sono TUOI, non della libreria — un modello TUI è
qualsiasi record su cui è implementato il tuo `update`. Sia `CounterModel`
sia `DataModel` sono definiti esplicitamente qui affinché ogni blocco di
test in questa pagina sia autonomo:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // bene — abbiamo richiesto un task
        _ => panic("expected Async"),
    }
}
```

Poiché `update` è pura, puoi guidare interi percorsi utente con una lista
di `Msg` e verificare lo stato finale del modello — senza alcun mock.

## 2. Test di snapshot di `view` {#2-snapshot-test-view}

Renderizza in un buffer di dimensione fissa e confrontane la proiezione testuale:

`Frame` non ha un costruttore pubblico — un test non può costruirne uno — quindi un
test di snapshot scende di un livello, fino al `Buffer` in cui un widget
renderizza. `Widget.render(area, buf)` è il punto di giunzione:

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
}
```

`Buffer` mette a disposizione anche `from_rect`, `get`, `set_string`, `set_style`,
`fill`, `merge` e `reset`.

:::caution{title="Nessun helper per gli snapshot"}
`snapshot_assert` e `core.test.snapshot` non esistono — non c'è una
directory `core/test/`. Confronta con letterali come sopra, oppure scrivi tu
stesso il file; nulla nella libreria gestisce automaticamente scrittura e confronto.
:::

## 3. Test di integrazione con un terminale virtuale {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Nessun harness per terminale virtuale"}
`core.term` fornisce sette sottomoduli (`raw`, `event`, `style`, `render`,
`layout`, `widget` e `app`). Non include un modulo `core.term.testing`,
un harness per terminale virtuale o un esecutore asincrono con orologio simulato.
:::

Per testare in memoria round-trip multi-passaggio evento → `Msg` → rendering, costruisci
direttamente valori `Event` con `KeyEvent.press` (oppure decodifica sequenze di byte grezzi
tramite `InputParser` da `core.term.event`), passali a `handle_event`
e `update`, e renderizza il modello risultante in un `Buffer`:

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### Asincronia deterministica {#deterministic-async}

Poiché `core.term.app` non fornisce un esecutore manuale o con orologio simulato,
testa i comportamenti asincroni e temporizzati verificando i valori `Command`
restituiti da `update` (`Command.Async`, `Command.Tick`, `Command.Batch`,
`Command.Sequence`) e testando direttamente il `AppFuture<Msg>` sottostante o le
funzioni di supporto.

## Cosa testare e cosa saltare {#what-to-test-what-to-skip}

Testa:

* Ogni transizione `Msg` → stato in `update` (caso normale + casi limite).
* `view` per ogni forma significativa del modello (vuoto, in caricamento, errore, popolato).
* Instradamento dei comandi: assicurati che `task(...)` (`Command.Async`) e gli altri
  costruttori di comandi di `core.term.app.command` siano restituiti dai `Msg` corretti.
* Dispatcher dei tasti: mappa gli input `Event` / `KeyEvent` ai `Msg` tramite `handle_event`.

Non testare:

* Il ciclo degli eventi del runtime in sé (fidati del framework).
* L'esatto output in byte delle sequenze di escape (l'algoritmo di diff potrebbe cambiare).
* Comportamenti dipendenti dal tempo con orologi reali. Verifica il `Command`
  restituito dal tuo `update` (`Command.Async`, `Command.Tick`) e lascia
  l'attesa al runtime. Quel controllo è puro e intercetta una transizione
  errata senza introdurre attese.

## Snapshot in CI {#ci-snapshots}

Salva gli snapshot dei buffer in git. Quando il rendering cambia intenzionalmente,
rigenera manualmente il buffer salvato — oggi non esiste un flag per aggiornare gli
snapshot — e il diff nella PR rende la modifica revisionabile riga per riga.
