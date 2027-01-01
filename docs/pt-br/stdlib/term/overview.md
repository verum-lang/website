---
sidebar_position: 1
title: Visão geral
description: O framework TUI de Verum — sete camadas, do terminal bruto ao runtime da aplicação.
locale: "pt-br"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/pt-br/docs/stdlib/term/overview"
status: partial
status_detail: "Os testes de conformidade no interpretador passam em core-tests/term: raw/capabilities e app/accessibility são complete, app/command é stable, e raw/{clipboard, escape, mod}, todos os submódulos style/*, todos os submódulos event/* (keys, mouse, parser, source, stream, types), todos os submódulos layout/*, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} e as suítes de widgets (incluindo cobertura parcial de widget/canvas) possuem cobertura partial; render/{diff, graphics} permanecem não verificadas."
---

# `core.term` — Framework de Terminal / TUI {#core-term-terminal-tui-framework}

O framework TUI de Verum é uma pilha de sete camadas. Cada camada é autônoma:
use o modo bruto para um shell, o motor de renderização para saída programada ou o
framework completo de aplicação para um aplicativo interativo.

```mermaid
flowchart TB
    L6["Camada 6 — Framework de aplicação<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Camada 5 — Biblioteca de widgets<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Camada 4 — Motor de layout<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Camada 3 — Motor de renderização<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Camada 2 — Estilo e cor<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Camada 1 — Sistema de eventos<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Camada 0 — E/S bruta de terminal<br/>termios / WinCon · sequências de escape · capacidades"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## O que o torna pronto para produção {#what-makes-it-production-grade}

| Área | `core.term` em Verum |
|---|---|
| **Assincronismo** | `Command.Async(Heap<dyn AppFuture<Msg>>)` e `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) avançam cooperativamente dentro do loop da aplicação junto à entrada do terminal. |
| **Cancelamento** | Em `Command.Quit` ou `Ctrl+C`, planos ativos de comandos e assinaturas param de ser consultados, `model.on_quit()` é executado, `Terminal.restore()` restaura o cursor, a tela alternativa e o modo bruto, e os planos pendentes são descartados quando o loop retorna. |
| **Unicode** | Cursor e largura por agrupamento de grafemas (aproximação UAX #11 / UAX #29 / UTS #51) — lida com caracteres largos CJK, marcas combinantes, sequências ZWJ, substituições de apresentação VS15/VS16 e bandeiras de indicador regional. |
| **Layout** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Nível 1 (`FlexLayout`) e CSS Grid Nível 1 (`GridLayout`), além de atalhos e pontos de quebra de largura. |
| **Estilo** | Redução adaptativa de cores perceptual via CIELAB; TrueColor → 256 → 16 sem desvio perceptível. |
| **Gráficos** | Kitty, Sixel, iTerm2 e alternativa em Braille — detectados automaticamente a partir de `TermCapabilities`. |
| **Renderização por diff** | Buffer duplo, atalho rápido em nível de linha, minimização de movimento do cursor, saída sincronizada (Modo 2026). |
| **Mouse / colagem / foco** | Mouse estendido SGR, eventos de foco (Modo 1004), decodificação de colagem OSC 52 e `RawTerminal.set_bracketed_paste(Bool)` (alternância do Modo 2004; o enquadramento CSI `200~`/`201~` ainda não é analisado por `InputParser`). |
| **Área de transferência** | Leitura e escrita via OSC 52, integradas em `core.term.raw.clipboard`. |
| **Acessibilidade** | Zonas semânticas OSC 133 (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Escolhendo uma camada de terminal {#choosing-a-terminal-layer}

| Necessidade | Camada e módulo | API principal |
| --- | --- | --- |
| Aplicação TUI interativa completa com loop de estado no estilo Elm e comandos assíncronos | Camada 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Componentes de UI reutilizáveis (bordas, parágrafos, tabelas, listas, árvores, abas) | Camada 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| Divisão responsiva de áreas por caixas, Flexbox e Grid | Camada 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Buffers de células headless / fora da tela e renderização por diff | Camada 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Redução perceptual de cores, temas e proteções de hiperlinks OSC-8 | Camada 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Análise de eventos de teclado, mouse SGR, foco e colagem | Camada 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Controle bruto de TTY, construtores de escape ANSI/OSC, área de transferência, sondas de capacidades | Camada 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Início rápido {#quick-start}

### Renderização pura de widgets fora da tela (executável sem TTY) {#pure-term-render}

Renderize um widget `Block` com bordas em um `Buffer` em memória sem nenhuma E/S de terminal:

```verum
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.widget.{Widget, Block, Borders};

fn main() {
    let area = Rect.new(0, 0, 24, 5);
    let mut buf = Buffer.new(area.width(), area.height());
    let block = Block.new().title("Verum TUI").borders(Borders.ALL);
    block.render(area, &mut buf);

    assert_eq(buf.width(), 24);
    assert_eq(buf.height(), 5);
}
```

### Aplicação interativa em arquitetura Elm {#interactive-term-app}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## Mapa de leitura {#reading-map}

* **Conceitos** — [arquitetura](./concepts/architecture.md), [padrão Elm](./concepts/elm-pattern.md), [loop de eventos](./concepts/event-loop.md), [renderização](./concepts/rendering.md), [layout](./concepts/layout-system.md).
* **Widgets** — [índice de cada widget integrado](./widgets/overview.md) com exemplos mínimos.
* **Guias** — [comandos assíncronos e assinaturas](./guides/async-commands.md), [estilização e temas](./guides/styling-theming.md), [receitas de layout](./guides/layout-guide.md).
* **Exemplos** — [contador](./examples/counter.md), [aplicação TODO](./examples/todo-app.md), [painel](./examples/dashboard.md).
* **Referência** — a superfície completa da API organizada por camada na [seção de referência](./reference/api-widgets.md).
* **Comparações** — [como `core.term` se compara a Ratatui, Textual, Ink e Bubble Tea](./comparisons.md).
