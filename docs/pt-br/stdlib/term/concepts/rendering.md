---
sidebar_position: 4
title: Renderização
description: Células, buffers, diff, saída sincronizada — como um frame se torna bytes de terminal.
locale: "pt-br"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/pt-br/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "Guia conceitual de core.term.render; core-tests/term/render/viewport e a renderização headless de widgets em Buffer passam no interpretador (partial), enquanto core-tests/term/render/{diff, graphics} permanecem não verificadas."
---

# Renderização {#rendering}

Um `Frame` é uma visualização apenas de escrita sobre um `Buffer`. Um `Buffer` é
uma `List<RenderCell>` linear indexada por `y * width + x` (`core.term.render`
reexporta `RenderCell` como `Cell`). Cada célula armazena um grupo de grafemas
estendido (texto UTF-8) mais seu `Style`.

```verum
public type RenderCell is {
    grapheme: Text,    // grupo estendido UAX #29, ex.: "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // segunda célula de um grafema largo
};
```

## Início rápido {#quick-start}

Aloque um `Buffer` headless, escreva texto estilizado nas coordenadas das células e verifique os limites:

```verum
mount core.term.render.{Buffer};
mount core.term.style.{Style};

fn main() {
    let mut buf = Buffer.new(20, 4);
    buf.set_string(2, 1, &"Verum TUI", Style.new());
    assert_eq(buf.width(), 20);
    assert_eq(buf.height(), 4);
    assert(buf.in_bounds(2, 1));
    print(f"term render ok: {buf.width()}x{buf.height()}");
}
```

## Buffer duplo {#double-buffering}

O `Terminal` possui dois buffers:

```mermaid
flowchart LR
    V[model.view] -->|escrita| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T[Bytes de terminal]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)` preenche `next`.
* `flush_diff` percorre `prev` e `next` célula a célula e emite as sequências de
  escape mínimas para realizar a transição `prev → next` no terminal real.
* Os buffers são trocados; o antigo `next` passa a ser o novo `prev`.

Para um modelo que desenha diretamente, chame `terminal.begin_frame()?` para
limpar o buffer de desenho e capturar redimensionamentos do terminal. Passe
`terminal.frame_mut()` para a visualização e então chame `terminal.present()?`
para escrever as alterações e aplicar a posição solicitada do cursor.
`terminal.draw(callback)` executa esses mesmos três passos.

Após `terminal.init()?`, chame `terminal.restore()` para restaurar o cursor,
sair da tela alternativa e restaurar as configurações originais de entrada. A
restauração tenta executar cada etapa adquirida e retorna o primeiro erro de E/S.
Você pode tentar novamente após um erro. Repetir uma restauração bem-sucedida
não produz saída no terminal.

## Algoritmo de diff {#diff-algorithm}

`flush_diff` possui três caminhos rápidos:

| Caminho rápido | Gatilho | Bytes emitidos |
|---|---|---|
| **Salto de linha** | Linha inteira igual em `prev` e `next` | 0 |
| **Avanço natural** | Próxima célula está em `(cursor_x + 1, cursor_y)` | 0 (apenas a célula) |
| **CUF/CUB único** | Movimento horizontal dentro da mesma linha | `ESC [ n C` ou `ESC [ n D` |
| Fallback | Qualquer outro movimento | `CUP (y;x)` absoluto |

Transições de estilo são coalescidas: células sucessivas com o mesmo estilo
compartilham uma única sequência SGR. Quando um modificador é *limpo* (por
exemplo, ir de negrito para não negrito), o algoritmo emite `CSI 0 m` para
redefinir e então restabelece o estilo de destino — a maioria dos terminais não
possui um SGR de um único byte para "remover negrito".

## Saída sincronizada (Modo 2026) {#synchronized-output-mode-2026}

O frame inteiro é envolvido:

```
ESC [ ? 2026 h   (iniciar atualização sincronizada)
 … todo o diff …
ESC [ ? 2026 l   (fim)
```

Terminais compatíveis armazenam em buffer toda a sequência e ou aplicam tudo
atomicamente ou permanecem no frame antigo — sem tearing. Terminais
incompatíveis ignoram a sequência de modo privado DECSET/DECRST
(`?2026h` / `?2026l`) e renderizam como se ela não existisse.

## Larguras de células (Unicode) {#cell-widths-unicode}

`RenderCell.width()` (acessível como `Cell.width()`) é calculado por
`grapheme_width()`, que aproxima UAX #11 + UTS #51:

* **0 colunas** — marcas combinantes (Mn/Me, muitos sistemas de escrita), ZWJ,
  seletores de variação, formatação BiDi, hífen suave.
* **2 colunas** — East Asian Wide / Fullwidth, ideogramas unificados CJK, sílabas
  Hangul, Extended_Pictographic.
* **sobrescrita de apresentação de emoji** — uma base pictográfica + `U+FE0F`
  (VS16) é forçada para 2 colunas; uma base pictográfica + `U+FE0E` (VS15) volta
  para 1.
* **bandeiras** — dois Regional Indicator Symbols adjacentes no grafema são
  renderizados juntos em 2 colunas.

Grafemas largos ocupam duas células adjacentes; a segunda é marcada como `skip`
para que o renderizador de diff não emita um meio glifo perdido.

## Modos de viewport {#viewport-modes}

```verum
// Reexportado por `core.term.render` como `Viewport` (alias de `RenderViewport`)
public type Viewport is
    | Fullscreen                       // assume o terminal inteiro
    | Inline { public height: Int }    // últimas `height` linhas, scrollback acima
    | Fixed { public area: Rect };     // retângulo explícito, para embutir
```

`core.term.render.viewport` define `Viewport` (`RenderViewport`) para modelar
a geometria de renderização em tela cheia, inline e de região fixa. Atualmente,
`Terminal.new()` sempre inicializa `Fullscreen` e `Terminal.enter()` entra na
tela alternativa incondicionalmente; sessões inline e de região fixa devem ser
gerenciadas diretamente sobre `RawTerminal` e `Buffer` / `flush_diff`.

## Protocolos gráficos {#graphics-protocols}

Módulo: `core.term.render.graphics`

```verum
public type GraphicsRenderer is protocol {
    fn render_image(&mut self, @noescape data: &[Byte], format: ImageFormat, area: Rect) -> IoResult<()>;
    fn clear_images(&mut self, area: Rect) -> IoResult<()>;
};

public fn create_graphics_renderer(
    caps: &TermCapabilities,
    w: &mut (dyn EscapeWriter),
) -> Heap<dyn GraphicsRenderer>;
```

`create_graphics_renderer` seleciona automaticamente:

1. **Protocolo gráfico Kitty** (APC em base64, preferido)
2. **Sixel** aceita pixels RGB24. Outros formatos retornam `IoErrorKind.Unsupported` antes que o renderizador escreva uma sequência de controle.
3. **Imagens inline do iTerm2** (OSC 1337)
4. **Fallback em Braille** (U+2800..U+28FF, funciona em qualquer lugar)

## Controles de desempenho {#performance-knobs}

* **Alocações.** `Buffer.new(w, h)` aloca uma única `List<RenderCell>` de tamanho
  `w * h`; redimensionamentos são raros. Evite construir `Buffer`s descartáveis
  a cada frame — modifique o buffer do frame no local.
* **Ordem de aplicação de estilo.** `buf.set_style(rect, style)` altera cada
  célula; prefira passar o estilo de destino diretamente para `Buffer.set_string`
  e `RenderCell.set_char` para evitar a segunda passada.
* **Sensibilidade ao salto de linha.** Se sua aplicação redesenha tudo de forma
  idêntica a cada frame, o caminho rápido por linha garante que zero bytes sejam
  emitidos e o loop bloqueie em `poll` durante todo o orçamento de frame.
