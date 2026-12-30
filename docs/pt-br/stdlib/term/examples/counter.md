---
sidebar_position: 1
title: Contador
description: "O 'olá, mundo' da TEA — um contador incremental interativo."
locale: "pt-br"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "a970e3a6f63a2fc7"
slug: "/pt-br/docs/stdlib/term/examples/counter"
status: partial
status_detail: "Exemplo guiado usando core.term.app e core.term.widget; core-tests/term/app/command é stable e 18 das 19 suítes de widgets passam no interpretador, enquanto a execução do loop de eventos em TTY ao vivo exige validação separada."
---

# Contador {#counter}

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

## O que observar {#what-to-notice}

* **`run(model)`** é toda a sequência de inicialização — inicialização do
  terminal, o loop de renderização/comando/eventos com orçamento de frame de
  16 ms, `on_quit()` e a restauração do terminal na saída estão todos incluídos.
* **`update` é puro.** Atualizar um campo e retornar `none()` mantém cada
  transição testável isoladamente.
* **`Esc` e `q` encerram a aplicação** porque `handle_event` mapeia ambos para
  `Msg.Quit`, que retorna `quit()` (`Command.Quit`) e faz o encerramento limpo.
  `Ctrl+C` também é interceptado incondicionalmente pelo runtime.
* **Seguro contra redimensionamento.** `view` lê `f.size()` a cada frame;
  redimensionar o terminal centraliza novamente a linha de dica de forma
  automática.

## Adicionando persistência {#adding-persistence}

Use `core.io.file.{read_to_string, write}` para carregar a contagem salva em
`init` (via `Command.Async` com um `AppFuture<Msg>`) e gravá-la de volta em
`on_quit`:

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

// Dentro de implement Model for Counter:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

Adicione `Loaded(Int)` a `Msg` e atribua `self.count = n` em `update`.
