---
sidebar_position: 2
title: Application TODO
description: "Saisie, liste, navigation au clavier, persistance asynchrone — une application TODO complète."
locale: "fr"
canonicalId: "stdlib/term/examples/todo-app"
canonicalSha256: "7ef86b8617f5c1b7"
slug: "/fr/docs/stdlib/term/examples/todo-app"
---

# Application TODO {#todo-app}

Une application TODO compacte avec :

* `TextInput` pour ajouter des éléments
* `SelectableList` avec navigation au clavier
* Persistance sur disque via `Command.Async`
* `Dialog` de confirmation lors du tout-effacer

```verum
mount core.term.app.*;
mount core.term.widget.*;
mount core.term.widget.textarea.*;

// --------------------------------------------------------------------------
// Domaine
// --------------------------------------------------------------------------
type Item is { text: Text, done: Bool };

type Mode is Browsing | Adding | Confirming;

type Model is {
    items:   List<Item>,
    input:   TextInputState,
    list:    ListState,
    confirm: DialogState,
    mode:    Mode,
};

type Msg is
    | StartAdd
    | FinishAdd
    | CancelAdd
    | InputKey(KeyEvent)
    | Toggle
    | Delete
    | Up
    | Down
    | AskClearAll
    | ConfirmClearAll
    | CancelClearAll
    | Saved(Bool)
    | Quit;

// --------------------------------------------------------------------------
// Mise à jour
// --------------------------------------------------------------------------
implement Model for Model {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(async { Msg.Saved(load_from_disk().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            StartAdd => { self.mode = Mode.Adding; self.input.clear(); none() }

            CancelAdd => { self.mode = Mode.Browsing; none() }

            InputKey(ke) => {
                let _ = self.input.handle_key(ke);
                none()
            }

            FinishAdd => {
                if self.input.value.len() > 0 {
                    self.items.push(Item { text: self.input.value.clone(), done: false });
                }
                self.mode = Mode.Browsing;
                self.input.clear();
                self.persist()
            }

            Toggle => {
                match self.list.selected {
                    Some(i) => { self.items[i].done = !self.items[i].done; self.persist() }
                    None => none(),
                }
            }

            Delete => {
                match self.list.selected {
                    Some(i) => { self.items.remove(i); self.persist() }
                    None => none(),
                }
            }

            Up   => { self.list.previous(self.items.len()); none() }
            Down => { self.list.next(self.items.len());     none() }

            AskClearAll     => { self.mode = Mode.Confirming; none() }
            CancelClearAll  => { self.mode = Mode.Browsing;   none() }
            ConfirmClearAll => {
                self.items.clear();
                self.mode = Mode.Browsing;
                self.persist()
            }

            Saved(_) => none(),
            Quit     => quit(),
        }
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        let Event.Key(ke) = event else { return None; };
        match self.mode {
            Browsing => match ke.code() {
                KeyCode.Char('a')                 => Some(Msg.StartAdd),
                KeyCode.Char(' ') | KeyCode.Enter => Some(Msg.Toggle),
                KeyCode.Char('d') | KeyCode.Delete => Some(Msg.Delete),
                KeyCode.Char('c')                 => Some(Msg.AskClearAll),
                KeyCode.Up                        => Some(Msg.Up),
                KeyCode.Down                      => Some(Msg.Down),
                KeyCode.Char('q') | KeyCode.Escape   => Some(Msg.Quit),
                _ => None,
            },
            Adding => match ke.code() {
                KeyCode.Escape                       => Some(Msg.CancelAdd),
                KeyCode.Enter                     => Some(Msg.FinishAdd),
                _                                 => Some(Msg.InputKey(ke)),
            },
            Confirming => match ke.code() {
                KeyCode.Char('y') | KeyCode.Enter => Some(Msg.ConfirmClearAll),
                _                                 => Some(Msg.CancelClearAll),
            },
        }
    }

    fn view(&self, f: &mut Frame) {
        let chunks = TermLayout.vertical()
            .constraints([LayoutConstraint.Length(3), LayoutConstraint.Min(1), LayoutConstraint.Length(1)])
            .split(f.size());

        // En-tête
        Block.new()
            .title(" TODO — a:add  space:toggle  d:delete  c:clear  q:quit ")
            .borders(Borders.ALL)
            .render(chunks[0], f.buffer);

        // Corps : liste ou champ de saisie
        match self.mode {
            Adding => {
                TextInput.new()
                    .block(Block.new().title("Add item").borders(Borders.ALL))
                    .placeholder("type and press Enter…")
                    .render(chunks[1], f.buffer, &mut self.input.clone());
            }
            _ => {
                let lines: List<Line> = self.items.iter().map(|it| {
                    let mark = if it.done { "☑" } else { "☐" };
                    Line.raw(f"{mark} {it.text}")
                }).collect();
                SelectableList.new(&lines)
                    .highlight_style(Style.new().reversed())
                    .highlight_symbol(&"▸ ")
                    .render(chunks[1], f.buffer, &mut self.list.clone());
            }
        }

        // Ligne d'état
        let status = f"{self.items.len()} items";
        f.buffer.set_string(chunks[2].x, chunks[2].y, &status, Style.new().dim());

        // Fenêtre modale de confirmation
        if self.mode is Mode.Confirming {
            let area = centered(f.size(), 40, 6);
            Dialog.new("Clear all items? [y/N]").render(area, f.buffer);
        }
    }
}

// --------------------------------------------------------------------------
// Effets de bord
// --------------------------------------------------------------------------
implement Model {
    fn persist(&self) -> Command<Msg> {
        let snapshot = self.items.clone();
        task(async {
            let ok = save_to_disk(&snapshot).await;
            Msg.Saved(ok)
        })
    }
}

async fn load_from_disk() -> Bool { /* … */ true }
async fn save_to_disk(items: &List<Item>) -> Bool { /* … */ true }

// --------------------------------------------------------------------------
// main
// --------------------------------------------------------------------------
fn main() -> IoResult<()> {
    run(Model {
        items: List.new(),
        input: TextInputState.new(),
        list:  ListState.new(),
        confirm: DialogState.new(),
        mode:  Mode.Browsing,
    })
}
```

## Pourquoi c'est une bonne référence {#why-this-is-a-good-reference}

* **Trois modes, une machine à états.** `Browsing` / `Adding` / `Confirming`
  pilotent à la fois le routage des événements et le rendu de la vue — un motif courant.
* **La saisie réutilise `TextInput.handle_key`.** Aucun raccourci clavier personnalisé n'est nécessaire.
* **La persistance est réifiée.** `self.persist()` retourne une `task(...)`
  afin que l'appelant puisse décider de l'enchaîner, de la regrouper ou de l'ignorer.
* **L'asynchrone ne fuit pas dans `update`.** La sauvegarde est une future ; son résultat
  (`Msg.Saved`) n'est qu'un message parmi d'autres.
