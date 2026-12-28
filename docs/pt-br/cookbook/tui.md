---
title: Uma TUI simples com o ciclo Elm
description: Model / update / view — um contador interativo com core.term.
locale: "pt-br"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/pt-br/docs/cookbook/tui"
---

# Uma TUI mínima {#a-minimal-tui}

O módulo `core.term` do Verum segue a arquitetura Elm: um **Model**
mantém o estado, **`update(&mut self, msg)`** atualiza o estado e retorna um
`Command`, e **`view(&self, frame)`** renderiza o modelo em um `Frame`.

### O programa completo {#the-whole-program}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is
    | Increment
    | Decrement
    | Reset
    | Quit;

implement Counter {
    fn new() -> Counter { Counter { count: 0 } }
}

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Reset     => { self.count = 0;  none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        let block = Block.new()
            .title(" counter ")
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded)
            .border_style(Style.new().fg(Color.Cyan));

        let body = Paragraph.new()
            .block(block)
            .text([Line.raw(f"Count: {self.count}")])
            .alignment(Alignment.Center)
            .style(Style.new().fg(color).bold());

        f.render_widget(&body, area);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up        => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down      => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape    => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter.new())
}
```

Execute:

```bash
$ verum run --release
```

Você verá:

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Pressione **Seta para cima** / **Seta para baixo** (ou `+` / `-`) para alterar o contador, **R**
para reiniciar, **Q** / **Esc** (ou **Ctrl+C**) para sair. Use `run_async(model).await`
ao conduzir uma TUI a partir de um ponto de entrada `async`.

### As três partes {#the-three-pieces}

**1. Model + `Msg`**. O registro `Counter` e o tipo soma `Msg` enumeram toda
transição de estado. `Model` declara `type Msg;`.

**2. `update`**. Transição de estado: muta `self` e retorna um `Command<Msg>`
descrevendo qualquer efeito colateral. `none()` retorna `Command.Noop`; `quit()` retorna
`Command.Quit` para encerrar de forma limpa.

**3. `view`**. Função pura de renderização: estado → `Frame` desenhado. Widgets
sem estado renderizam por meio de `f.render_widget(&widget, area)`, e áreas são
particionadas com `core.term.layout`.

Entradas do terminal (teclado, mouse, redimensionamento, colagem, foco) chegam por
`handle_event(&self, event: Event) -> Maybe<Self.Msg>`. Fontes baseadas em tempo e
em streams usam `subscriptions(&self) -> Subscription<Self.Msg>` com
`core.term.app.subscription.{interval, every, once, from_stream, batch}`
(reexportadas de `core.term.app` como `interval`, `every`, `once`,
`sub_from_stream` e `sub_batch`).

### Empilhando widgets em camadas {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // cabeçalho
            LayoutConstraint.Fill(1),       // corpo
            LayoutConstraint.Length(1),     // status
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Lista rolável {#scrollable-list}

`SelectableList` implementa `StatefulWidget` (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)
e recebe um `List<Line>` por posse. Como o buffer interno de `Frame` é privado,
envolva widgets com estado em um adaptador `Widget` cujo `render` receba
`buf: &mut Buffer`, e então chame `f.render_widget(&adapter, area)`:

```verum
mount core.term.*;
mount core.term.app.none;
mount core.term.widget.protocol.{StatefulWidget, Widget};

type ListView is { items: List<Text>, selected: Int };

implement Widget for ListView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut lines: List<Line> = List.new();
        for item in &self.items {
            lines.push(Line.raw(item.clone()));
        }
        let mut state = ListState.with_selected(self.selected);
        SelectableList.new(lines)
            .block(Block.new().title("Files").borders(Borders.ALL))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(">> ")
            .render(area, buf, &mut state);
    }
}
```

Acompanhe o índice selecionado no seu modelo (ou controle `ListState.previous(total)` /
`ListState.next(total)` ao renderizar diretamente em um `Buffer`) e passe o
adaptador para `f.render_widget(&list_view, f.size())` dentro de `Model.view`.

### Comandos assíncronos {#async-commands}

Dispare trabalho adiado a partir de `update` retornando `Command.Async` com um tipo
que implemente `AppFuture<Msg>` (consultado cooperativamente pelo laço do runtime via
`poll_msg`), ou `Command.Perform(fn)` para um thunk síncrono:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.read_to_string;
mount core.term.app.{AppFuture, Command};

type ReadFileJob is { path: Text };

implement AppFuture<Msg> for ReadFileJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let msg = match read_to_string(&self.path) {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(f"{e}"),
        };
        Poll.Ready(msg)
    }
}

fn load_file(path: Text) -> Command<Msg> {
    Command.Async(Heap.new(ReadFileJob { path: path }) as Heap<dyn AppFuture<Msg>>)
}
```

Quando `poll_msg` resolve para `Poll.Ready(msg)`, o runtime encaminha `msg` de volta
para `Model.update`.

### Entrada de texto {#text-input}

`TextInputState` fornece edição em linha única no estilo Emacs por meio de
`handle_key(ke: KeyEvent) -> Bool`, além de `select_all()`, `copy()` e
`clear()`. Encaminhe eventos de teclado a partir de `handle_event`:

```verum
type AppState is { input: TextInputState };

fn handle_event(&self, event: Event) -> Maybe<Msg> {
    match event {
        Event.Key(ke) => Maybe.Some(Msg.InputKey(ke)),
        _ => Maybe.None,
    }
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputKey(ke) => {
            if ke.is_enter() {
                self.input.select_all();
                let submitted = self.input.copy();
                self.input.clear();
                let _ = submitted;
            } else {
                let _ = self.input.handle_key(ke);
            }
            none()
        }
        _ => none(),
    }
}
```

Assim como `SelectableList`, `TextInput` implementa `StatefulWidget` e renderiza
com `TextInput.new().placeholder("type a name").render(area, buf, &mut state)`
sobre um `&mut Buffer`.

### Temas de cores {#colour-themes}

`Theme` fornece `Theme.dark()`, `Theme.light()` e
`Theme.auto_detect(bg_color: Maybe<Rgb>)`. Consulte estilos semânticos por nome de papel
por meio de `theme.role(&name)` (`surface`, `surface_dim`, `on_surface`,
`primary`, `on_primary`, `secondary`, `on_secondary`, `error`, `warning`,
`success`, `info`, `border`, `border_focused`, `divider`, `text`, `text_dim`,
`text_muted`, `text_highlight`, `selection`, `cursor`; nomes desconhecidos resultam em
`Style.new()`).

```verum
let theme = Theme.dark();          // ou Theme.light()
// ou siga uma cor de fundo do terminal informada via OSC 11
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Personalize widgets individuais ajustando ou sobrescrevendo o Style de um papel
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

Os campos de papel de `Theme` são privados em `core.term.style.theme`; personalize
estilos por widget derivando de `theme.role(&name)` com construtores de `Style`
e `.patch(...)`.

### Veja também {#see-also}

- **[term](/pt-br/docs/stdlib/term)** — framework de TUI em 7 camadas com todos os
  widgets.
- **[Linguagem → async e concorrência](/pt-br/docs/language/async-concurrency)**
  — futures, streams e escalonamento cooperativo sobre os quais `Command.Async` e
  `Subscription` se apoiam.
