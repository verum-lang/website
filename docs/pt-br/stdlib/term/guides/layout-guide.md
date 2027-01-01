---
sidebar_position: 3
title: Receitas de layout
description: Padrões comuns de layout resolvidos com TermLayout, FlexLayout e GridLayout.
locale: "pt-br"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/pt-br/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "Guia de receitas para core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} passam no interpretador (partial), juntamente com cobertura parcial em core-tests/term/layout/constraint, enquanto a paridade AOT nativa é acompanhada separadamente."
---

# Receitas de layout {#layout-recipes}

Dez layouts aos quais você recorrerá repetidas vezes.

## Início rápido {#quick-start}

Divida um retângulo de terminal 80×24 em um cabeçalho, corpo e rodapé com `TermLayout` e, em seguida, subdivida o corpo usando `FlexLayout` e `GridLayout`:

```verum
mount core.collections.list.List;
mount core.term.layout.{
    LayoutConstraint, Rect, TermLayout,
    FlexLayout, FlexItem, GridLayout, GridTrack,
};

fn main() {
    let area = Rect.new(0, 0, 80, 24);
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),
            LayoutConstraint.Fill(1),
            LayoutConstraint.Length(1),
        ])
        .split(area);
    assert_eq(chunks[0].height(), 3);
    assert_eq(chunks[1].height(), 20);
    assert_eq(chunks[2].height(), 1);

    let items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(chunks[1], &items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 58);

    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cards = GridLayout.new(cols, rows).compute(&panes[1]);
    assert_eq(cards[0][0].width(), 29);
    print(f"term layout ok: {chunks[0].height()}+{chunks[1].height()}+{chunks[2].height()}\n");
}
```

## Cabeçalho / corpo / rodapé {#header-body-footer}

```verum
let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());

let (header, body, footer) = (chunks[0], chunks[1], chunks[2]);
```

Atalho: `header_body_footer(area, 3, 1)`.

## Barra lateral + principal {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Atalho: `sidebar_main(area, 25)`. Para uma barra lateral **redimensionável**, use o
widget [`Split`](../widgets/overview.md) (`TermSplit`).

## Colunas iguais {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Atalho: `equal_columns(area, 4)` (usa `Fill(1)` com espaçamento de 1 célula;
use `LayoutConstraint.Ratio(1, 4)` ou omita `.spacing(1)` se quiser espaçamento
zero).

## Caixa centralizada {#centered-box}

```verum
let pop = centered(area, 60, 20);       // janela 60×20 centralizada na área
```

Centralização horizontal manual equivalente com `FlexLayout` (combine com um
`FlexLayout.column()` vertical para restringir a altura também):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Barra de ferramentas com meio flexível {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // botões à esquerda
    FlexItem.new().grow(1.0),              // meio — expande
    FlexItem.new().fixed(15),              // status à direita
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Cartões com quebra de linha {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Os cartões quebram para linhas adicionais quando o eixo principal transborda.

## Formulário com coluna de rótulos {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Painel (cabeçalho + cartões 2×2) {#dashboard-header-2-2-cards}

```verum
let page = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Fill(1)])
    .split(area);

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
    )
    .gap(1)
    .compute(&page[1]);

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] são os quatro cartões
```

## Três colunas responsivas {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // Mais estreito que 120 colunas — empilha verticalmente
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120+ colunas — lado a lado
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Painéis divididos redimensionáveis {#resizable-split-panes}

```verum
// Dentro de Widget.render(&self, area: Rect, buf: &mut Buffer):
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// Traduza eventos em `Model.handle_event(&self, event: Event) -> Maybe<Msg>`:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// Modifique `self.split_state` em `Model.update(&mut self, msg: Msg) -> Command<Msg>`:
match msg {
    Msg.SplitMouse(me) => {
        self.split_state.handle_mouse(&split, area, me);
        none()
    }
    Msg.SplitKey(ke) => {
        self.split_state.handle_resize_key(&split, area, ke, 2);
        none()
    }
    _ => none(),
}
```

## Margens e preenchimento {#margins-and-padding}

`Rect.inner(margin)` encolhe nos quatro lados, e `Block.padding(margin)`
aplica preenchimento (padding) dentro da borda:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 2 colunas na horizontal, 1 linha na vertical
```

`Block.inner` subtrai uma célula por lado com borda e qualquer `Block.padding`
configurado; chamar `body.inner(...)` aplica margem adicional por cima.
