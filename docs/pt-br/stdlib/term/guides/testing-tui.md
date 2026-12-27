---
sidebar_position: 5
title: Testando aplicações TUI
description: "Testes unitários para update, testes de snapshot para view e testes de integração com um terminal virtual."
locale: "pt-br"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/pt-br/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "Guia para testar modelos de core.term e snapshots de Buffer; core-tests/term/app/command está stable e core-tests/term/app/accessibility está complete, enquanto as suítes de renderização da Camada 3 e de loop completo de app permanecem não verificadas em INVENTORY.md."
---

# Testando aplicações TUI {#testing-tui-applications}

Como a arquitetura Elm reifica ações de runtime com efeitos colaterais como valores `Command` e
`view` é uma função pura, aplicações TUI em Verum são excepcionalmente propícias a
testes. Três camadas de testes cobrem toda a pilha:

## Início rápido {#quick-start}

Execute uma transição de modelo determinística diretamente em `main()` sem iniciar um backend de terminal:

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

## 1. Testes unitários de `update` {#1-unit-test-update}

Os dois modelos abaixo são SEUS, não da biblioteca — um modelo TUI é
qualquer registro no qual seu `update` esteja implementado. Tanto `CounterModel`
quanto `DataModel` são detalhados aqui para que cada bloco de teste nesta página
seja independente:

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
        Command.Async(_) => {}       // bom — solicitamos uma tarefa
        _ => panic("expected Async"),
    }
}
```

Como `update` é puro, você pode conduzir jornadas de usuário inteiras com uma lista
de `Msg`s e verificar o estado final do modelo — sem necessidade de mocking.

## 2. Testes de snapshot de `view` {#2-snapshot-test-view}

Renderize em um buffer de tamanho fixo e compare sua projeção em string:

`Frame` não possui construtor público — um teste não pode construir um — então um
teste de snapshot desce um nível, até o `Buffer` no qual um widget
renderiza. `Widget.render(area, buf)` é a junta de teste:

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

`Buffer` também disponibiliza `from_rect`, `get`, `set_string`, `set_style`,
`fill`, `merge` e `reset`.

:::caution{title="Sem auxiliar de snapshot"}
`snapshot_assert` e `core.test.snapshot` não existem — não há
diretório `core/test/`. Compare contra literais como acima, ou escreva o
arquivo você mesmo; nada na biblioteca faz o ciclo de gravar e comparar diferenças.
:::

## 3. Testes de integração com um terminal virtual {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Sem estrutura de terminal virtual"}
`core.term` fornece sete submódulos (`raw`, `event`, `style`, `render`,
`layout`, `widget` e `app`). Ele não distribui um módulo `core.term.testing`,
uma estrutura de terminal virtual ou um executor assíncrono com relógio simulado.
:::

Para testar fluxos completos evento → `Msg` → renderização em memória, construa
valores `Event` diretamente com `KeyEvent.press` (ou decodifique sequências de bytes brutas
através de `InputParser` de `core.term.event`), passe-os para `handle_event`
e `update`, e renderize o modelo resultante em um `Buffer`:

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

### Assincronismo determinístico {#deterministic-async}

Como `core.term.app` não fornece um executor manual ou de relógio simulado,
teste o comportamento assíncrono e temporizado verificando os valores `Command`
que `update` retorna (`Command.Async`, `Command.Tick`, `Command.Batch`,
`Command.Sequence`) e testando diretamente o `AppFuture<Msg>` subjacente ou funções
auxiliares.

## O que testar, o que ignorar {#what-to-test-what-to-skip}

Teste:

* Cada transição `Msg` → estado em `update` (caminho feliz + casos de borda).
* `view` para cada forma significativa do modelo (vazio, carregando, erro, preenchido).
* Roteamento de comandos: garanta que `task(...)` (`Command.Async`) e outros construtores de comandos
  de `core.term.app.command` sejam retornados pelas Msgs corretas.
* Despachantes de teclado: mapeie entradas `Event` / `KeyEvent` para Msgs via `handle_event`.

Não teste:

* O próprio loop de eventos do runtime (confie no framework).
* A saída exata em bytes de sequências de escape (o algoritmo de diff pode mudar).
* Comportamento dependente de tempo com relógios reais. Faça asserções sobre o `Command`
  que seu `update` retorna (`Command.Async`, `Command.Tick`) e deixe a
  espera para o runtime. Essa verificação é pura e detecta uma transição
  errada sem precisar dormir (sleep).

## Snapshots em CI {#ci-snapshots}

Versione os snapshots de buffer no git. Quando a renderização mudar intencionalmente,
regenere o buffer armazenado manualmente — não há flag de atualização de snapshot
atualmente — e o diff no PR torna a mudança revisável
linha por linha.
