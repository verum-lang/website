---
sidebar_position: 2
title: Aplikacja TODO
description: Pole wprowadzania tekstu, lista, nawigacja klawiaturą, asynchroniczne zapisywanie — kompletna aplikacja TODO.
locale: "pl"
canonicalId: "stdlib/term/examples/todo-app"
canonicalSha256: "7a311199194838ce"
slug: "/pl/docs/stdlib/term/examples/todo-app"
status: partial
status_detail: "Szczegółowy przykład łączący widżety core.term z poleceniami asynchronicznymi; core-tests/term/app/command ma status stable, a 18 z 19 zestawów widżetów (w tym list, input, block, paragraph) przechodzi w interpreterze, podczas gdy wykonywanie pętli zdarzeń na żywym TTY wymaga osobnej walidacji."
---

# Aplikacja TODO {#todo-app}

Zwięzła aplikacja TODO zawierająca:

* `TextInputState` do dodawania pozycji z edycją w stylu Emacsa
* `SelectableList` z nawigacją klawiaturą
* `Command.Async` (`AppFuture<Msg>`) do trwałego zapisu na dysku
* `Dialog` ze stanem `DialogState` do potwierdzania wyczyszczenia wszystkich pozycji

## Szybki start {#quick-start}

Przetestuj `ListState`, `DialogState` oraz renderowanie `SelectableList` w trybie headless do `Buffer` bez otwierania TTY:

```verum
mount core.collections.list.List;
mount core.term.layout.rect.Rect;
mount core.term.render.buffer.Buffer;
mount core.term.style.style.Style;
mount core.term.widget.dialog.DialogState;
mount core.term.widget.list.{ListState, SelectableList};
mount core.term.widget.paragraph.Line;
mount core.term.widget.protocol.StatefulWidget;

fn main() {
    let mut list_state = ListState.with_selected(1);
    let items: List<Line> = [
        Line.raw("[x] Write docs"),
        Line.raw("[ ] Ship release"),
    ];
    let mut buf = Buffer.new(32, 6);
    SelectableList.new(items)
        .highlight_style(Style.new().reversed())
        .highlight_symbol("> ")
        .render(Rect.new(0, 0, 32, 6), &mut buf, &mut list_state);

    let confirm = DialogState.with_focus(0);
    assert_eq(confirm.focused(), 0);
    assert_eq(buf.height(), 6);
    print("todo headless ok\n");
}
```

## Pełny program interaktywny {#full-interactive-program}

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.IoResult;
mount core.io.file.{read_to_string, write};
mount core.term.*;
mount core.term.app.{AppFuture, none, quit};
mount core.term.layout.{LayoutConstraint, TermLayout};
mount core.term.widget.protocol.{StatefulWidget, Widget};

// --------------------------------------------------------------------------
// Domain
// --------------------------------------------------------------------------
type Item is { text: Text, done: Bool };

type Mode is Browsing | Adding | Confirming;

type TodoApp is {
    items:    List<Item>,
    selected: Int,
    input:    TextInputState,
    confirm:  DialogState,
    mode:     Mode,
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
    | Loaded(List<Item>)
    | Saved(Bool)
    | Quit;

// --------------------------------------------------------------------------
// Stateful widget adapters (receive `&mut Buffer` via `Widget.render`)
// --------------------------------------------------------------------------
type ListView is { items: List<Text>, selected: Int };

implement Widget for ListView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut lines: List<Line> = List.new();
        for text in &self.items { lines.push(Line.raw(text.clone())); }
        let mut state = ListState.with_selected(self.selected);
        SelectableList.new(lines)
            .highlight_style(Style.new().reversed())
            .highlight_symbol("▸ ")
            .render(area, buf, &mut state);
    }
}

type ConfirmModal is { message: Text, focused: Int };

implement Widget for ConfirmModal {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut state = DialogState.with_focus(self.focused);
        Dialog.new(self.message.clone()).render(area, buf, &mut state);
    }
}

// --------------------------------------------------------------------------
// Persistence command (`AppFuture<Msg>`)
// --------------------------------------------------------------------------
type SaveJob is { path: Text, payload: Text };

implement AppFuture<Msg> for SaveJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let ok = write(&self.path, &self.payload).is_ok();
        Poll.Ready(Msg.Saved(ok))
    }
}

type LoadJob is { path: Text };

implement AppFuture<Msg> for LoadJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let mut items: List<Item> = List.new();
        if let Result.Ok(raw) = read_to_string(&self.path) {
            for line in raw.split("\n") {
                if line.len() > 2 {
                    let done = line.starts_with("x ");
                    items.push(Item { text: line.slice(2, line.len()), done: done });
                }
            }
        }
        Poll.Ready(Msg.Loaded(items))
    }
}

// --------------------------------------------------------------------------
// Model
// --------------------------------------------------------------------------
implement Model for TodoApp {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        Command.Async(Heap.new(LoadJob { path: "todo.txt" }) as Heap<dyn AppFuture<Msg>>)
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.StartAdd  => { self.mode = Mode.Adding; self.input.clear(); none() }
            Msg.CancelAdd => { self.mode = Mode.Browsing; none() }

            Msg.InputKey(ke) => {
                let _ = self.input.handle_key(ke);
                none()
            }

            Msg.FinishAdd => {
                self.input.select_all();
                let text = self.input.copy();
                if text.len() > 0 {
                    self.items.push(Item { text: text, done: false });
                    self.selected = self.items.len() - 1;
                }
                self.mode = Mode.Browsing;
                self.input.clear();
                self.persist()
            }

            Msg.Toggle => {
                if self.selected >= 0 && self.selected < self.items.len() {
                    self.items[self.selected].done = !self.items[self.selected].done;
                    self.persist()
                } else {
                    none()
                }
            }

            Msg.Delete => {
                if self.selected >= 0 && self.selected < self.items.len() {
                    self.items.remove(self.selected);
                    if self.selected >= self.items.len() && self.selected > 0 {
                        self.selected = self.items.len() - 1;
                    }
                    self.persist()
                } else {
                    none()
                }
            }

            Msg.Up => {
                if self.items.len() > 0 {
                    self.selected = if self.selected > 0 { self.selected - 1 } else { self.items.len() - 1 };
                }
                none()
            }

            Msg.Down => {
                if self.items.len() > 0 {
                    self.selected = if self.selected + 1 < self.items.len() { self.selected + 1 } else { 0 };
                }
                none()
            }

            Msg.AskClearAll     => { self.mode = Mode.Confirming; none() }
            Msg.CancelClearAll  => { self.mode = Mode.Browsing;   none() }
            Msg.ConfirmClearAll => {
                self.items.clear();
                self.selected = 0;
                self.mode = Mode.Browsing;
                self.persist()
            }

            Msg.Loaded(items) => { self.items = items; self.selected = 0; none() }
            Msg.Saved(_)      => none(),
            Msg.Quit          => quit(),
        }
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match self.mode {
                    Mode.Browsing => match k.code() {
                        KeyCode.Char('a')                  => Maybe.Some(Msg.StartAdd),
                        KeyCode.Char(' ') | KeyCode.Enter  => Maybe.Some(Msg.Toggle),
                        KeyCode.Char('d') | KeyCode.Delete => Maybe.Some(Msg.Delete),
                        KeyCode.Char('c')                  => Maybe.Some(Msg.AskClearAll),
                        KeyCode.Up                         => Maybe.Some(Msg.Up),
                        KeyCode.Down                       => Maybe.Some(Msg.Down),
                        KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                        _ => Maybe.None,
                    },
                    Mode.Adding => match k.code() {
                        KeyCode.Escape => Maybe.Some(Msg.CancelAdd),
                        KeyCode.Enter  => Maybe.Some(Msg.FinishAdd),
                        _              => Maybe.Some(Msg.InputKey(k)),
                    },
                    Mode.Confirming => match k.code() {
                        KeyCode.Char('y') | KeyCode.Enter => Maybe.Some(Msg.ConfirmClearAll),
                        _                                 => Maybe.Some(Msg.CancelClearAll),
                    },
                }
            }
            _ => Maybe.None,
        }
    }

    fn view(&self, f: &mut Frame) {
        let chunks = TermLayout.vertical()
            .constraints([
                LayoutConstraint.Length(3),
                LayoutConstraint.Min(1),
                LayoutConstraint.Length(1),
            ])
            .split(f.size());

        // Header
        let header = Block.new()
            .title(" TODO — a:add  space:toggle  d:delete  c:clear  q:quit ")
            .borders(Borders.ALL);
        f.render_widget(&header, chunks[0]);

        // Body: input prompt or selectable list
        match self.mode {
            Mode.Adding => {
                let prompt = Paragraph.new()
                    .block(Block.new().title(" Add item ").borders(Borders.ALL))
                    .text([Line.raw("Type an item and press Enter (Esc to cancel)")]);
                f.render_widget(&prompt, chunks[1]);
            }
            _ => {
                let mut rows: List<Text> = List.new();
                for it in &self.items {
                    let mark = if it.done { "[x]" } else { "[ ]" };
                    rows.push(f"{mark} {it.text}");
                }
                let list_view = ListView { items: rows, selected: self.selected };
                f.render_widget(&list_view, chunks[1]);
            }
        }

        // Status line
        let status = Paragraph.new()
            .text([Line.raw(f"{self.items.len()} items")])
            .style(Style.new().dim());
        f.render_widget(&status, chunks[2]);

        // Confirm modal (`Dialog` centers itself inside the provided area)
        if self.mode is Mode.Confirming {
            let modal = ConfirmModal {
                message: "Clear all items? [y/N]",
                focused: self.confirm.focused(),
            };
            f.render_widget(&modal, f.size());
        }
    }
}

// --------------------------------------------------------------------------
// Side effects
// --------------------------------------------------------------------------
implement TodoApp {
    fn persist(@noescape &self) -> Command<Msg> {
        let mut payload = "";
        for it in &self.items {
            let tag = if it.done { "x " } else { "- " };
            payload = payload + &f"{tag}{it.text}\n";
        }
        Command.Async(Heap.new(SaveJob { path: "todo.txt", payload: payload }) as Heap<dyn AppFuture<Msg>>)
    }
}

// --------------------------------------------------------------------------
// main
// --------------------------------------------------------------------------
fn main() -> IoResult<()> {
    run(TodoApp {
        items:    List.new(),
        selected: 0,
        input:    TextInputState.new(),
        confirm:  DialogState.new(),
        mode:     Mode.Browsing,
    })
}
```

## Dlaczego to dobry przykład referencyjny {#why-this-is-a-good-reference}

* **Trzy tryby, jedna maszyna stanów.** `Browsing` / `Adding` / `Confirming`
  sterują zarówno trasowaniem zdarzeń, jak i renderowaniem widoku — to częsty wzorzec.
* **Pole wprowadzania wykorzystuje `TextInputState.handle_key`.** Standardowe jednowierszowe
  skróty edycji działają od razu, bez własnych mapowań klawiszy.
* **Widżety stanowe komponują się czysto przez adaptery `Widget`.** `ListView`
  i `ConfirmModal` otrzymują `&mut Buffer` z `Frame.render_widget` i przekazują
  `ListState` oraz `DialogState` do `SelectableList` i `Dialog`.
* **Trwałość jest zreifikowana.** `self.persist()` zwraca `Command.Async`
  opakowujące `AppFuture<Msg>` (`SaveJob`), dzięki czemu zapis pozostaje poza `update`,
  a jego wynik wraca jako `Msg.Saved`.
