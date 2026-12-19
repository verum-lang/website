---
sidebar_position: 1
title: Compteur
description: "Le « hello world » de TEA — un compteur incrémental en 40 lignes."
locale: "fr"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "255fc6619c1bae96"
slug: "/fr/docs/stdlib/term/examples/counter"
---

# Compteur {#counter}

```verum
mount core.term.app.*;
mount core.term.widget.*;

type Model is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Model {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Increment => { self.count = self.count + 1; none() }
            Decrement => { self.count = self.count - 1; none() }
            Reset     => { self.count = 0;               none() }
            Quit      => quit(),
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

        block.render(area, f.buffer);
        hint.render(block.inner(area), f.buffer);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Up    | KeyCode.Char('+') => Some(Msg.Increment),
                KeyCode.Down  | KeyCode.Char('-') => Some(Msg.Decrement),
                KeyCode.Char('r')                 => Some(Msg.Reset),
                KeyCode.Char('q') | KeyCode.Escape   => Some(Msg.Quit),
                _ => None,
            },
            _ => None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Model { count: 0 })
}
```

## Points à noter {#what-to-notice}

* **`run(model)`** constitue toute la séquence de démarrage — l'initialisation du terminal, la boucle d'événements,
  le moteur d'exécution asynchrone et la restauration à la sortie sont tous inclus.
* **`update` est pure.** Incrémenter un champ et retourner `none()`
  permet de tester chaque transition isolément.
* **`Esc`/`q` quittent tous deux** car `handle_event` retourne `Quit`, qui correspond
  à `quit()` et procède à un arrêt propre.
* **Sûr au redimensionnement.** `view` lit `f.size()` à chaque trame ; redimensionner le terminal
  ne provoque rien d'autre que le recentrage de la ligne d'indication.

## Ajouter de la persistance {#adding-persistence}

```verum
fn init(&self) -> Command<Msg> {
    perform(|| match fs.read_text("counter.txt") {
        Ok(t) => Msg.Loaded(t.parse<Int>().unwrap_or(0)),
        Err(_) => Msg.Loaded(0),
    })
}

fn on_quit(&mut self) {
    let _ = fs.write_text("counter.txt", &f"{self.count}");
}
```

Ajoutez `Loaded(Int)` à `Msg` et gérez-le dans `update`.
