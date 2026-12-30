---
sidebar_position: 1
title: Compteur
description: "Le « hello world » de TEA — un compteur interactif incrémental."
locale: "fr"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "a970e3a6f63a2fc7"
slug: "/fr/docs/stdlib/term/examples/counter"
status: partial
status_detail: "Exemple détaillé utilisant core.term.app et core.term.widget ; core-tests/term/app/command est stable et 18 suites de widgets sur 19 réussissent sous l'interpréteur, tandis que l'exécution de la boucle d'événements sur TTY réel nécessite une validation distincte."
---

# Compteur {#counter}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count = self.count + 1; none() }
            Msg.Decrement => { self.count = self.count - 1; none() }
            Msg.Reset     => { self.count = 0;               none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let title = f" Counter: {self.count} ";
        let block = Block.new()
            .title(title)
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded);
        let hint = Paragraph.new()
            .text([Line.raw("↑ increment · ↓ decrement · r reset · q quit")])
            .alignment(Alignment.Center);

        f.render_widget(&block, area);
        f.render_widget(&hint, block.inner(area));
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up    | KeyCode.Char('+') => Maybe.Some(Msg.Increment),
                    KeyCode.Down  | KeyCode.Char('-') => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r')                 => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { count: 0 })
}
```

## Ce qu’il faut remarquer {#what-to-notice}

* **`run(model)`** prend en charge toute la séquence de démarrage —
  initialisation du terminal, boucle rendu/commandes/événements sur un budget
  de trame de 16 ms, appel de `on_quit()` et restauration du terminal à la
  sortie.
* **`update` est pure.** Mettre à jour un champ et renvoyer `none()` rend
  chaque transition testable de façon isolée.
* **`Esc` et `q` quittent tous deux l’application** car `handle_event` les
  associe à `Msg.Quit`, qui renvoie `quit()` (`Command.Quit`) et ferme
  proprement. `Ctrl+C` est également intercepté sans condition par le moteur
  d'exécution.
* **Résistant au redimensionnement.** `view` lit `f.size()` à chaque trame ;
  redimensionner le terminal recentre automatiquement la ligne d'aide.

## Ajouter la persistance {#adding-persistence}

Utilisez `core.io.file.{read_to_string, write}` pour charger le compteur
sauvegardé dans `init` (via `Command.Async` avec un `AppFuture<Msg>`) et le
réécrire dans `on_quit` :

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.{read_to_string, write};
mount core.term.app.{AppFuture, Command};

type LoadCounter is { path: Text };

implement AppFuture<Msg> for LoadCounter {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let count = match read_to_string(&self.path) {
            Result.Ok(text) => text.trim().parse_int().unwrap_or(0),
            Result.Err(_)   => 0,
        };
        Poll.Ready(Msg.Loaded(count))
    }
}

// Dans implement Model for Counter :
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

Ajoutez `Loaded(Int)` à `Msg` et affectez `self.count = n` dans `update`.
