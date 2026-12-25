---
sidebar_position: 6
title: Comparação
description: Como o core.term se compara ao Ratatui, Textual, Ink e Bubble Tea.
locale: "pt-br"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "496676282783c349"
slug: "/pt-br/docs/stdlib/term/comparisons"
---

# Comparação com outros frameworks TUI {#comparison-with-other-tui-frameworks}

A pilha TUI do Verum chega mais tarde a um ecossistema com opções maduras. Ela
incorpora livremente boas ideias de todas elas e diverge em alguns pontos de
design bem definidos.

## Visão geral {#at-a-glance}

| Aspecto | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| Arquitetura | TEA — Elm | Imediata | Reativa / CSS | React + hooks | TEA — Elm |
| Renderização | Buffer duplo + diff + salto de linhas + saída sincronizada | Buffer duplo + diff | Diff + regiões sujas | Diff de VDOM | Buffer duplo + diff |
| Layout | Constraint + **Flex** + **Grid** | Apenas Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss manual |
| Widgets | 20 integrados | ~20 | ~40 | ~15 via Ink UI | Conjunto Bubbles (~15) |
| Assincronia | `task(future)` nativo | `tokio` conectado manualmente | `async def`, nativo | async/await | `tea.Cmd` = `func() Msg` |
| Assinaturas | `Subscription` de primeira classe | Manual | Observadores CSS, reativo | `useEffect` | `tea.Sub` (substituído por `Cmd`) |
| Cancelamento | Estruturado, automático | Manual | Automático | Manual | Manual |
| Unicode | Orientado a grafemas; emojis ZWJ, bandeiras | Via `unicode-width` | Completo | Completo | `runewidth` |
| Mouse | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Gráficos | Kitty + Sixel + iTerm2 + fallback em Braille | Via terceiros | Limitado | Não | Não |
| Área de transferência | OSC 52 integrado | Via terceiros | Via `pyperclip` | `clipboardy` | `clipboard-go` |
| Acessibilidade | Zonas OSC 133 | Não | Parcial | Não | Não |
| Perfil de cores | Detecção automática + redução por CIELAB | Detecção automática (ingênua) | Variáveis CSS | Apenas Truecolor | Detecção automática |
| Testes | `update` puro, snapshot de `Buffer` | Terminal simulado | Snapshots com `pytest` | `ink-testing-library` | Teste de modelo |

## Onde o Verum se destaca {#what-verum-does-better}

* **Gráficos prontos para uso.** Kitty + Sixel + iTerm + fallback em Braille em
  uma única chamada de função (`create_graphics_renderer(caps, writer)`).
* **Assincronia estruturada.** `task(future)` é executado no mesmo runtime que
  sustenta `core.async`; o cancelamento é conectado automaticamente.
* **Adaptação perceptual de cores.** A distância em CIELAB produz o fallback
  correto em terminais de 16 cores; a distância RGB ingênua (Ratatui, Bubble
  Tea) não consegue.
* **Flex + Grid completos.** O Ratatui oferece apenas `Constraint`; o Verum traz
  CSS Flex Level 1 além de CSS Grid Level 1 com unidades `fr` e `minmax()`.
* **Tipagem forte de ponta a ponta.** `Command<Msg>` em Verum é parametrizado;
  o do Bubble Tea é `func() tea.Msg` com payloads `interface{}`.

## Onde o Textual oferece mais {#what-textual-does-better-today}

* **CSS declarativo.** O TCSS do Textual é uma linguagem dedicada de estilização
  para terminal. O construtor `Theme` + `Style` do Verum alcança o mesmo poder
  expressivo com código mais explícito para temas estáticos — consulte o
  [guia de temas](./guides/styling-theming.md).
* **Mais de 40 widgets.** A biblioteca de widgets do Textual é a maior do setor.
  O Verum entrega 20 widgets prontos para produção; a maioria dos que faltam
  (`DataTable`, `Switch`, `TabbedContent`, `Markdown`, `DirectoryTree`) pode ser
  montada a partir das primitivas existentes em menos de 200 linhas.
* **Implantação na Web.** Aplicações Textual podem rodar no navegador via
  `textual serve`. A implantação de TUIs Verum no navegador via WASM + xterm.js
  não está implementada.

## Onde o estilo Ink/React se destaca {#what-ink-react-style-does-better}

* **Reuso de componentes.** Os hooks do React tornam trivial compartilhar estado
  por widget entre componentes. O `StatefulWidget` do Verum com um tipo
  associado `State` é equivalente, porém com mais código repetitivo.

## Notas de migração {#migration-notes}

* **Do Ratatui.** A camada de renderização (`Buffer`, `Frame`, `Widget`) é quase
  1 para 1 — `Cell`, `set_string`, `set_style`, `get_mut` — portanto portar
  widgets é basicamente um exercício de sintaxe. A camada `app` é diferente
  (TEA versus modo imediato); mas se sua aplicação Ratatui usava `tokio` + uma
  máquina de estados, você já está na metade do caminho para TEA.
* **Do Bubble Tea.** A arquitetura Elm mapeia diretamente.
  `tea.Cmd` ↔ `Command`; `tea.Sub` ↔ `Subscription`; `tea.Model.Update`
  ↔ `Model.update`; `tea.Model.View` ↔ `Model.view`. A maior diferença:
  comandos em Verum são tipados por `Msg`, e não por `interface{}`.
* **Do Textual.** Atributos reativos tornam-se transições explícitas de `Msg`
  em `update`. Regras CSS tornam-se `Theme` + `Style` em tempo de renderização.
  Observadores com temporizador tornam-se `Subscription.interval`.
