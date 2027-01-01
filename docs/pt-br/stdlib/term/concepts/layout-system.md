---
sidebar_position: 5
title: Layout
description: Rect, LayoutConstraint, FlexLayout, GridLayout — três motores de layout complementares.
locale: "pt-br"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/pt-br/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "Guia conceitual de core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} passam no interpretador (partial) ao lado da cobertura parcial em core-tests/term/layout/constraint, enquanto a paridade AOT nativa é acompanhada separadamente."
---

# Layout {#layout}

`core.term.layout` inclui três motores de layout. Eles não são concorrentes;
cada um é a ferramenta certa para um formato diferente de problema. Todos os
três produzem áreas `Rect` (`List<Rect>` de `TermLayout` e `FlexLayout`,
`List<List<Rect>>` de `GridLayout`), de modo que você pode aninhá-los e
combiná-los livremente dentro de uma mesma visualização.

## Início rápido {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // Layout 1D em linha com barra lateral fixa + painel principal expansível.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // Grade 2D dentro do painel principal.
    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fixed(4), GridTrack.Auto];
    let cells = GridLayout.new(cols, rows).gap(2).compute(&panes[1]);
    assert_eq(cells.len(), 2);
    assert_eq(cells[0][0].width(), 27);
    assert_eq(cells[1][0].height(), 16);
    print("term layout quick start ok\n");
}
```

## `Rect` {#rect}

Os motores de layout produzem retângulos em células de terminal e os widgets
renderizam dentro deles. A origem fica no canto superior esquerdo. Aumentar `x`
move para a direita e aumentar `y` move para baixo. As bordas direita e inferior
são exclusivas.

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — divisor linear {#constraint-linear-splitter}

O motor mais simples: divide um `Rect` ao longo de um eixo por uma lista de
regras de dimensionamento. `core.term.layout` define `LayoutConstraint` e
`TermLayout` e também os reexporta pelos aliases curtos `Constraint` e `Layout`.

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());
```

O solucionador resolve restrições em cinco passadas gulosas em ordem de
prioridade: `Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`.

- `Length(n)` reserva exatamente `n` células (limitado ao espaço restante).
- `Min(n)` garante pelo menos `n` células e `Max(n)` limita a no máximo `n` células.
- `Percentage(p)` consome `p / 100` do espaço disponível (limitado a `0..100` e ao espaço restante).
- `Ratio(num, den)` consome `num / den` do espaço restante após as passadas anteriores.
- `Fill(w)` é a variante gulosa: todas as restrições `Fill` compartilham o espaço restante ponderado por `w`, com qualquer resto de arredondamento atribuído à última entrada `Fill`.

Use `TermLayout` quando você tiver uma divisão unidimensional (barra de
ferramentas / área principal / linha de status) e não precisar de quebra de
linha.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C[Rect contêiner] --> Items
    Items -->|flex-grow/shrink| G[Crescimento]
    Items -->|flex-basis| B[Base]
    Items -->|justify-content| J[Justificado]
    Items -->|align-items| A[Alinhamento cruzado]
    A --> Out["List&lt;Rect&gt;"]
```

CSS Flexbox completo:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Construtores de `FlexItem` por item: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

O algoritmo de crescimento/encolhimento segue a especificação CSS — itens que
atingem um limite `min_size` ou `max_size` são congelados e, em seguida, o
espaço livre restante é redistribuído entre os itens não congelados até que
todos estejam congelados ou não haja mais espaço para distribuir.

```verum
let layout = FlexLayout.row()
    .justify(JustifyContent.SpaceBetween)
    .align_items(AlignItems.Center)
    .gap(1);

let items = [
    FlexItem.new().fixed(10),
    FlexItem.new().grow(1.0),
    FlexItem.new().fixed(15),
];

let rects = layout.compute(frame.size(), &items);
```

Use `FlexLayout` para barras de ferramentas, linhas esticadas horizontalmente,
grades de cartões com quebra de linha e qualquer layout 1D que exija controle de
crescimento por item.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Trilhas bidimensionais com dimensionamento no estilo CSS:

```verum
public type GridTrack is
    | Fixed(Int)            // contagem exata de células
    | Fr(Float)             // fração do espaço restante
    | MinMax(Int, Int)      // contagem mínima e máxima de células
    | Auto;                 // tratado como Fr(1.0) no layout

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Use `GridLayout` (com `.gap(n)`, `.column_gap(n)` ou `.row_gap(n)`) para painéis,
formulários com colunas de rótulo/valor e qualquer lugar em que você queira
linhas *e* colunas consistentes simultaneamente.

## Atalhos {#shortcuts}

Os layouts mais comuns vêm prontos em `core.term.layout.shortcuts`:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // caixa de 60×20 ao centro
```

`percentage_split(area, &pcts)` e `percentage_rows(area, &pcts)` também são
fornecidos para divisões baseadas em porcentagem.

## Responsividade {#responsive}

`core.term.layout.responsive` define `Breakpoint` como um registro com quatro
limiares padrão de largura: `MOBILE` (`0..79` cols), `TABLET` (`80..119` cols),
`DESKTOP` (`120..159` cols) e `WIDE` (`160+` cols).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Use `matches_breakpoint` ou `responsive` em `view()` para escolher um layout
diferente por largura de terminal:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Responda a redimensionamentos de terminal por meio de
`Event.Resize(ResizeEvent)` ou use `Subscription.Interval`
(`core.term.app.subscription.interval`) para atualizações periódicas.

## Escolhendo um motor {#choosing-a-layout-engine}

| Problema | Motor |
|---|---|
| "Barra de ferramentas + principal + barra de status" | `TermLayout` (`LayoutConstraint`) |
| "Duas colunas, lado direito cresce" | `FlexLayout` |
| "Quebrar cartões para N por linha" | `FlexLayout` com `FlexWrap.Wrap` |
| "Painel esquerdo fixo em 30 cols, direito preenche" | Atalho `sidebar_main` |
| "Painel com linha de cabeçalho + grade de cartões" | `TermLayout` + `GridLayout` |
| "Formulário com coluna de rótulo e coluna de entrada" | `GridLayout` |
| "Divisão redimensionável em dois painéis" | Widget [`Split`](../widgets/overview.md) (`TermSplit`) |
