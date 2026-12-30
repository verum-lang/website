---
sidebar_position: 1
title: Arquitetura
description: A arquitetura em sete camadas do framework TUI do Verum e por que ela é organizada dessa forma.
locale: "pt-br"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/pt-br/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "Guia conceitual de arquitetura para core.term; 30 das 33 suítes nas Camadas 0–6 passam no interpretador (raw/capabilities e app/accessibility complete, app/command stable, 18 de 19 widgets partial), enquanto render/{diff, graphics} e widget/canvas permanecem não verificadas."
---

# Arquitetura {#architecture}

`core.term` é decomposto em sete camadas. Cada camada tem uma única
responsabilidade e depende apenas das camadas abaixo dela, permitindo que você
utilize exatamente o nível de abstração de que o seu programa precisa.

```mermaid
flowchart TB
    subgraph L6["Camada 6 — Framework de aplicação"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Camada 5 — Widgets"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Camada 4 — Layout"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Camada 3 — Renderização"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Camada 2 — Estilo"]
      Color --> Style --> Theme
    end
    subgraph L1["Camada 1 — Eventos"]
      Parser["FSM do InputParser"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Camada 0 — E/S bruta"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Início rápido {#quick-start}

Componha as Camadas 2, 3 e 4 (`Style`, `Buffer` e `Rect`) diretamente sem iniciar o loop de eventos da Camada 6:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## Princípios de design {#design-principles}

1. **Reificação em vez de mágica.** Efeitos colaterais são valores (`Command`, `Subscription`) interpretados pelo runtime — `update` permanece puro.
2. **Use a própria linguagem.** O framework se apoia diretamente nos protocolos `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext` e `AsyncIterator` de `core.async`, juntamente com os temporizadores de `core.time.Instant` — sem incorporar um runtime separado nem primitivas de `core.sync`.
3. **Componível, não monolítico.** Widgets são tipos simples com um método `render`; layouts são funções puras que mapeiam um `Rect` e restrições ou trilhas filhas para `List<Rect>` (ou `List<List<Rect>>` no caso de `GridLayout`).
4. **Protocolos em vez de herança.** `Widget`, `StatefulWidget`, `Styled` e `Shape` são protocolos pequenos; a composição substitui hierarquias profundas de classes.
5. **Unicode de nível industrial, sempre.** Grupos de grafemas são a unidade de navegação do cursor e de largura de exibição em todo lugar, não bytes UTF-8.

## Camada 0 — E/S bruta {#layer-0-raw-i-o}

Módulo: `core.term.raw`

| Arquivo | Responsabilidade |
|---|---|
| `termios.vr` | `PosixTerminal` — salvamento/restauração de estado de terminal POSIX via `core.sys.darwin.libsystem` no macOS e syscalls diretas de `ioctl` (`TCGETS`/`TCSETSF`) no Linux |
| `wincon.vr` | `WindowsTerminal` — Windows Console API / Virtual Terminal Processing via `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — utilitários de CSI / OSC / DCS e construtores de sequências de escape |
| `screen.vr` | Entrada/saída da tela alternativa, consultas de tamanho do terminal (`get_terminal_size`) e consulta de posição do cursor (`query_cursor_position`) |
| `cursor.vr` | Movimento do cursor, salvamento/restauração, visibilidade, formato (`CursorShape`) e consulta de posição DSR |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, além de consulta de cor de fundo via OSC 11 (`query_background_color`) |
| `clipboard.vr` | Leitura/escrita via OSC 52 (`clipboard_set`, `clipboard_get`) |

Nem `core.term.raw` nem `core.term.event.source` declaram libc diretamente:
no Linux, o controle de modo do terminal, leituras, escritas e sondagens passam
por chamadas diretas de `core.sys.linux.syscall` (`ioctl`, `read`, `write`, `ppoll`);
no macOS, passam pela fronteira documentada `core.sys.darwin.libsystem`; no
Windows, usam `core.sys.windows.kernel32`. Consulte a
[fronteira estrita de destino](/pt-br/docs/architecture/no-libc-architecture)
para conhecer as regras de plataforma que regem programas AOT gerados.

`RawTerminal` estende `Read + Write`: os backends armazenam em buffer as
sequências de escape de saída e expõem leituras de bytes brutos e utilitários de
resposta temporizada (`blocking_read`, `poll_read`, `query_cursor_position`,
`query_background_color`), enquanto a decodificação de fluxos de bytes em
eventos de entrada estruturados é responsabilidade da Camada 1.

## Camada 1 — Eventos {#layer-1-events}

Módulo: `core.term.event`

Um analisador de entrada baseado em máquina de estados finitos (`InputParser`)
traduz fluxos de bytes em eventos estruturados (`Event.Key`, `Event.Mouse`,
`Event.Resize`, `Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Existem
duas interfaces de consumo:

* `EventStream` — síncrono, bloqueante (`read`) ou por sondagem temporizada (`poll`, `poll_result`).
* `AsyncEventStream` — implementa `AsyncIterator` (para `for await`) e `Stream`, além de fornecer `next_event()` para um ramo de `select` em Linux, macOS e Windows.

Eventos de mouse são decodificados no formato SGR Extended (Modo 1006,
`CSI < ... M/m`) por meio de `parse_sgr_mouse`. `RawTerminal.set_mouse_capture(true)`
habilita o rastreamento normal, o rastreamento de qualquer evento e a
codificação SGR Extended (`?1000h`, `?1003h`, `?1006h`) para que os terminais
relatem a entrada do mouse no formato SGR.

## Camada 2 — Estilo e cor {#layer-2-style-color}

Módulo: `core.term.style`

`Color` é um tipo soma que cobre `Reset`, as 16 cores ANSI base nomeadas
(`Black` até `White`, além de `DarkGrey` e `Grey`), `Ansi256(Int)`,
`TrueColor(Rgb)` e `FromHsl(Hsl)`. O `ColorProfile` do terminal de destino é
detectado na inicialização; `adapt_color()` converte uma `Color` para a melhor
aproximação do terminal usando distância perceptual CIELAB (`Lab`, via
`Rgb.to_lab()`) em vez da distância euclidiana RGB ingênua, preservando o brilho
aparente e o matiz em terminais de 16 cores.

Temas são entidades de primeira classe: um `Theme` atribui papéis semânticos de
estilo (`surface`, `surface_dim`, `primary`, `secondary`, `error`, `warning`,
`success`, `info`, `text`, `text_muted`, `selection`, `cursor` e papéis de borda)
em vez de cores brutas, permitindo que uma aplicação alterne entre claro e escuro
em tempo de execução substituindo o tema em vez de alterar cada widget.

## Camada 3 — Renderização {#layer-3-rendering}

Módulo: `core.term.render`

O motor de renderização utiliza buffer duplo. A cada frame:

1. A aplicação renderiza os widgets em `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` emite as sequências de escape
   mínimas para levar o terminal de `prev` para `next`.
3. Os buffers são trocados; o `next` anterior torna-se `prev`.

O algoritmo de diff possui três caminhos rápidos:

* **Salto de linha (row-level skip)** — uma linha igual em ambos os buffers não emite nenhum byte.
* **Avanço natural** — células consecutivas na mesma linha não exigem movimento explícito do cursor.
* **Colapso CUF/CUB** — qualquer salto horizontal do cursor se torna um único `ESC [ n C` / `ESC [ n D`.

O frame inteiro é envolvido em saída sincronizada Modo 2026 (`begin_sync` /
`end_sync`) para que o terminal exiba ou o novo frame completo ou o anterior
completo — nunca um estado intermediário rasgado.

## Camada 4 — Layout {#layer-4-layout}

Módulo: `core.term.layout`

Três motores de layout, cada um adequado a um problema diferente:

* **`TermLayout` (`Layout`)** — solucionador de restrições em 5 passadas que divide um retângulo por `LayoutConstraint` (`Constraint`): `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. O mais rápido.
* **`FlexLayout`** — CSS Flexbox Level 1, incluindo quebra em múltiplas linhas (`FlexWrap`), `grow`, `shrink` e modos de alinhamento `JustifyContent` / `AlignItems` / `AlignContent`.
* **`GridLayout`** — CSS Grid Level 1 com variantes `GridTrack` `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)` e `Auto` (dimensionado como `Fr(1.0)`), além de espaçamentos entre colunas e linhas.

`TermLayout.split` e `FlexLayout.compute` retornam `List<Rect>`, enquanto
`GridLayout.compute` retorna uma lista bidimensional `List<List<Rect>>` indexada
como `cells[row][col]` — os widgets consomem áreas `Rect` simples
independentemente de qual motor as calculou.

## Camada 5 — Widgets {#layer-5-widgets}

Módulo: `core.term.widget`

Dezoito dos dezenove widgets integrados implementam `Widget` (sem estado —
`render(&self, area: Rect, buf: &mut Buffer)`) ou `StatefulWidget` (com um tipo
associado `type State` e
`render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), enquanto
`TermSplit` (`core.term.widget.split`) expõe `layout(...)` e
`render_divider(...)` diretamente. Consulte o [índice de widgets](../widgets/overview.md)
para ver a lista completa.

## Camada 6 — Framework de aplicação {#layer-6-app-framework}

Módulo: `core.term.app`

A Arquitetura Elm: `Model` (`type Msg`, `update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)`, além dos padrões opcionais `init`,
`handle_event`, `subscriptions` e `on_quit`), conduzido por `run` ou
`run_async`. O runtime interpreta `Command` e `Subscription` como valores —
`update` permanece puro enquanto os nós ativos de `AppPlan` avançam de forma
cooperativa no loop de UI via `noop_context()`. `core.term.app` também fornece prompts
interativos (`confirm`, `select`, `input`, `multi_select`, `password`) e zonas
semânticas OSC 133 (`SemanticZone`, `write_semantic_zone`).

Consulte [O padrão Elm em Verum](./elm-pattern.md) para uma abordagem completa.
