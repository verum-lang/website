---
sidebar_position: 6
title: Comparação
description: Como o core.term se compara ao Ratatui, Textual, Ink e Bubble Tea.
status: partial
status_detail: "Visão geral comparativa da arquitetura de core.term; 30 das 33 suítes em core-tests/term passam no interpretador (raw/capabilities e app/accessibility complete, app/command stable, 18 de 19 widgets partial), enquanto render/{diff, graphics} e widget/canvas permanecem não verificadas."
locale: "pt-br"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/pt-br/docs/stdlib/term/comparisons"
---

# Comparação com outros frameworks TUI {#comparison-with-other-tui-frameworks}

A pilha TUI do Verum inspira-se em frameworks de terminal consolidados enquanto se integra diretamente ao runtime assíncrono do Verum, ao modelo de memória CBGR e ao sistema de protocolos.

## Início rápido {#quick-start}

Exercite uma transição mínima de `update` em TEA junto com um snapshot de `Buffer` headless sem anexar um TTY ativo:

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## Visão geral {#at-a-glance}

| Aspecto | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Arquitetura | TEA — Elm | Imediata | Reativa / CSS | React + hooks | TEA — Elm |
| Renderização | Buffer duplo + diff + salto de linhas + saída sincronizada | Buffer duplo + diff | Diff + regiões sujas | Diff de VDOM | Buffer duplo + diff |
| Layout | Constraint + **Flex** + **Grid** | Apenas Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss manual |
| Widgets | 19 integrados | ~20 | ~40 | ~15 via Ink UI | Conjunto Bubbles (~15) |
| Assincronia | `task(future)` nativo | `tokio` conectado manualmente | `async def`, nativo | async/await | `tea.Cmd` = `func() Msg` |
| Assinaturas | `Subscription` de primeira classe | Manual | Observadores CSS, reativo | `useEffect` | `tea.Sub` (substituído por `Cmd`) |
| Cancelamento | Estruturado, automático | Manual | Automático | Manual | Manual |
| Unicode | Orientado a grafemas; emojis ZWJ, bandeiras | Via `unicode-width` | Completo | Completo | `runewidth` |
| Mouse | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Gráficos | Kitty + Sixel + iTerm2 + fallback em Braille | Via terceiros | Limitado | Não | Não |
| Área de transferência | OSC 52 integrado | Via terceiros | Via `pyperclip` | `clipboardy` | `clipboard-go` |
| Acessibilidade | Zonas OSC 133 | Não | Parcial | Não | Não |
| Perfil de cores | Detecção automática + redução por CIELAB | Detecção automática (RGB) | Variáveis CSS | Apenas Truecolor | Detecção automática |
| Testes | `update` puro, snapshot de `Buffer` | Terminal simulado | Snapshots com `pytest` | `ink-testing-library` | Teste de modelo |

## Onde o Verum se destaca {#what-verum-does-better}

- **Gráficos prontos para uso.** Kitty + Sixel + iTerm2 + fallback em Braille é selecionado automaticamente a partir de `TermCapabilities`.
- **Assincronia estruturada.** `task(fut)` aceita valores `AppFuture<Msg>` executados cooperativamente em passos dentro do loop da UI junto aos planos de `Subscription`; planos pendentes param de ser consultados e são descartados de forma limpa na saída.
- **Adaptação perceptual de cores.** A distância CIELAB oferece um fallback fiel em shells de 16 cores onde a distância RGB ingênua falha.
- **Flex + Grid completos.** Ao lado das restrições `TermLayout`, o Verum fornece CSS Flexbox Level 1 (`FlexLayout`) e CSS Grid Level 1 (`GridLayout`) com unidades `Fr` e `MinMax`.
- **Tipagem forte de ponta a ponta.** `Command<Msg>` e `Subscription<Msg>` são parametrizados pelo tipo `Msg` da sua aplicação em vez de cargas úteis não tipadas.

## Onde o Textual oferece mais {#what-textual-does-better-today}

- **CSS declarativo.** O TCSS do Textual é uma linguagem dedicada de estilização de terminal. Os construtores `Theme` + `Style` do Verum alcançam a mesma estilização explicitamente em código — consulte o [guia de temas](./guides/styling-theming.md).
- **Catálogo maior de widgets integrados.** O Textual oferece mais de 40 widgets. O Verum oferece 19 widgets integrados; componentes compostos adicionais (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) podem ser compostos a partir das primitivas `Widget` / `StatefulWidget` existentes.
- **Implantação na web.** Aplicações Textual podem executar em um navegador via `textual serve`. A implantação em navegador para TUIs Verum via WASM + xterm.js não está implementada.

## Onde o estilo Ink / React se destaca {#what-ink-react-style-does-better}

- **Reutilização de componentes.** Hooks do React tornam leve o compartilhamento de estado por widget entre componentes. O `StatefulWidget` do Verum com um tipo associado `State` é explícito e estaticamente tipado, porém mais verboso.

## Notas de migração {#migration-notes}

- **Do Ratatui.** A camada de renderização (`Buffer`, `Frame`, `Widget`) mapeia-se de perto (`Cell`, `set_string`, `set_style`, `get_mut`), enquanto a Camada 6 usa TEA (`Model` / `update` / `view`) em vez de um laço imediato de eventos.
- **Do Bubble Tea.** A arquitetura Elm mapeia-se diretamente: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **Do Textual.** Atributos reativos tornam-se transições explícitas de `Msg` em `update`. Regras CSS tornam-se `Theme` + `Style` no momento da renderização. Observadores de temporizador tornam-se assinaturas em função livre como `interval(period, || Msg.Tick)` de `core.term.app`.

### Modelo TEA mínimo em Verum {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
