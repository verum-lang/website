---
sidebar_position: 3
title: Referência da API — layout
description: Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout e Responsivo.
locale: "pt-br"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/pt-br/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} passam no interpretador (partial) ao lado da cobertura parcial em core-tests/term/layout/constraint; a paridade AOT nativa é acompanhada separadamente."
---

# Referência da API — layout {#api-reference-layout}

Todos os tipos residem em `core.term.layout`. Consulte [a página de conceito de
layout](../concepts/layout-system.md) para uso guiado.

## Início rápido {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.Rect;
mount core.term.layout.shortcuts.header_body_footer;
mount core.term.layout.responsive.{current_breakpoint, matches_breakpoint, DESKTOP};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 120, 30);
    assert(matches_breakpoint(screen.width(), &DESKTOP));
    assert_eq(current_breakpoint(screen.width()).name, "desktop");

    let (header, body, footer) = header_body_footer(screen, 3, 1);
    assert_eq(header.height(), 3);
    assert_eq(body.height(), 26);
    assert_eq(footer.height(), 1);

    let cols: List<GridTrack> = [GridTrack.Fixed(30), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cells = GridLayout.new(cols, rows).compute(&body);
    assert_eq(cells[0][0].width(), 30);
    assert_eq(cells[0][1].width(), 90);
    print("term api-layout quick start ok\n");
}
```

## `Rect` {#rect}

Um retângulo cobre um intervalo semiaberto de células do terminal. Construa-o com
`Rect.new(x, y, width, height)`. A origem possui sinal e é gravável. O
construtor limita dimensões negativas a zero. Leia as dimensões com
`width()` e `height()`. `core.term.layout.rect` também fornece `Position`
(`{ public x: Int, public y: Int }`) com `Position.new(x, y)`,
`Position.origin()` e `distance(&other)` para distância de Manhattan.

```verum
mount core.term.layout.Rect;

fn main() {
    let viewport = Rect.new(-2, 3, 10, 5);
    let (left, right) = viewport.split_horizontal(4);
    assert_eq(left.width(), 4);
    assert_eq(right.x, 2);
    assert_eq(right.height(), 5);
    assert(!viewport.contains(8, 3));
}
```

| Operação | Resultado |
| --- | --- |
| `left()`, `top()` | Coordenadas da primeira célula |
| `right()`, `bottom()` | Coordenadas finais exclusivas |
| `area()`, `is_empty()` | Contagem de células e se alguma dimensão é zero |
| `contains(x, y)`, `clamp_position(x, y)` | Testa pertinência ou limita uma posição aos limites. Um eixo vazio limita-se à sua origem. |
| `inner(margin)`, `centered(width, height)` | Recua os limites ou centraliza um retângulo cujas dimensões cabem dentro deles |
| `intersection(&other)`, `union(&other)` | Sobreposição ou retângulo delimitador |
| `split_horizontal(at)`, `split_vertical(at)` | Dois retângulos divididos em um deslocamento limitado a partir da borda esquerda ou superior |

## `Margin` {#margin}

Os campos com sinal são `top`, `right`, `bottom` e `left`. Use `Margin.ZERO`,
`Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)` ou
`Margin.symmetric(horizontal, vertical)`. Os métodos `total_horizontal()`
e `total_vertical()` somam os lados correspondentes.

## `LayoutConstraint` {#layoutconstraint}

Use `LayoutConstraint` e `TermLayout` para layout de terminal.
`core.term.layout` também reexporta os apelidos abreviados `Constraint` e
`Layout`, embora `Constraint` e `Layout` sem qualificação também existam em outros módulos
da stdlib (`core.database.sqlite.native.vtabs.protocol.Constraint`, `core.mem.Layout` e
`core.math.tensor.Layout`). Escolha o eixo de divisão através do construtor
(`TermLayout.horizontal()` ou `TermLayout.vertical()`).

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

public type Direction is Horizontal | Vertical;

public type Flex is Start | Center | End | SpaceBetween | SpaceAround;

public type TermLayout is {
    direction: Direction,
    constraints: List<LayoutConstraint>,
    margin: Margin,
    flex: Flex,
    spacing: Int,
};
```

| Método | Efeito |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Cria um layout horizontal dividindo a largura em colunas |
| `TermLayout.vertical() -> TermLayout` | Cria um layout vertical dividindo a altura em linhas |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Define as restrições de dimensionamento por painel |
| `.margin(m: Margin) -> TermLayout` | Define o recuo de margem externa antes da divisão |
| `.flex(f: Flex) -> TermLayout` | Define o modo de distribuição do espaço livre |
| `.spacing(n: Int) -> TermLayout` | Define o espaçamento em células entre painéis adjacentes |
| `.split(&self, area: Rect) -> List<Rect>` | Resolve restrições em cinco passagens de prioridade e retorna um `Rect` por restrição |

## Layout flexível {#flex-layout}

```verum
public type FlexLayout is {
    direction: FlexDirection,
    wrap: FlexWrap,
    justify_content: JustifyContent,
    align_items: AlignItems,
    align_content: AlignContent,
    gap: Int,
};

public type FlexDirection is Row | RowReverse | Column | ColumnReverse;
public type FlexWrap is NoWrap | Wrap | WrapReverse;

public type JustifyContent is
    | FlexStart | FlexEnd | Center
    | SpaceBetween | SpaceAround | SpaceEvenly;

public type AlignItems is Stretch | FlexStart | FlexEnd | Center | Baseline;
public type AlignContent is FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround;

public type FlexBasis is Auto | Fixed(Int) | Percentage(Int);

public type FlexItem is {
    basis: FlexBasis,
    grow: Float,
    shrink: Float,
    min_size: Maybe<Int>,
    max_size: Maybe<Int>,
    align_self: Maybe<AlignItems>,
};
```

| Método | Efeito |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Cria um contêiner flexível em direção de linha com alinhamento padrão e sem quebra |
| `FlexLayout.column() -> FlexLayout` | Cria um contêiner flexível em direção de coluna |
| `.wrap(w: FlexWrap) -> FlexLayout` | Controla linhas flexíveis únicas versus com quebra |
| `.justify(j: JustifyContent) -> FlexLayout` | Distribui o espaço restante ao longo do eixo principal |
| `.align_items(a: AlignItems) -> FlexLayout` | Define o alinhamento padrão no eixo transversal para os itens |
| `.align_content(ac: AlignContent) -> FlexLayout` | Distribui linhas quebradas ao longo do eixo transversal |
| `.gap(n: Int) -> FlexLayout` | Define o espaçamento em células entre itens adjacentes |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Calcula retângulos posicionados para todos os itens |
| `FlexItem.new() -> FlexItem` | Cria um item padrão (base `Auto`, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Define o peso de crescimento flexível (flex-grow) |
| `.shrink(f: Float) -> FlexItem` | Define o peso de encolhimento flexível (flex-shrink) |
| `.fixed(n: Int) -> FlexItem` | Define `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Define `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Define o tamanho mínimo no eixo principal |
| `.max(n: Int) -> FlexItem` | Define o tamanho máximo no eixo principal |
| `.align(a: AlignItems) -> FlexItem` | Substitui o alinhamento no eixo transversal para este item |

## Layout em grade {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is {
    columns: List<GridTrack>,
    rows: List<GridTrack>,
    column_gap: Int,
    row_gap: Int,
};
```

| Método | Efeito |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Cria uma grade a partir de trilhas explícitas de colunas e linhas |
| `.column_gap(gap: Int) -> GridLayout` | Define o espaçamento em células entre colunas (limitado a `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Define o espaçamento em células entre linhas (limitado a `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Define tanto o espaçamento de colunas quanto o de linhas (limitado a `>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Resolve trilhas e retorna uma grade 2D indexada como `[row][column]` |

## Atalhos {#shortcuts}

Todos os auxiliares de conveniência residem em `core.term.layout.shortcuts` e são
reexportados de `core.term.layout`. `equal_columns` aplica um espaçamento de 1 célula
entre colunas; `equal_rows` usa espaçamento zero.

```verum
mount core.term.layout.shortcuts.*;

public fn header_body_footer(area: Rect, header_h: Int, footer_h: Int) -> (Rect, Rect, Rect);
public fn sidebar_main(area: Rect, sidebar_width: Int) -> (Rect, Rect);
public fn centered(area: Rect, width: Int, height: Int) -> Rect;
public fn equal_columns(area: Rect, n: Int) -> List<Rect>;
public fn equal_rows(area: Rect, n: Int) -> List<Rect>;
public fn percentage_split(area: Rect, percentages: &List<Int>) -> List<Rect>;
public fn percentage_rows(area: Rect, percentages: &List<Int>) -> List<Rect>;
```

## Responsivo {#responsive}

`Breakpoint` é um registro que carrega `public min_width: Int` e `public name: Text` (implementando `PartialEq`, `Eq`, `Clone` e `Debug`), e os quatro
níveis padrão são constantes de módulo para que aplicações possam definir pontos de quebra
personalizados ao lado deles. `core.term.layout` reexporta `Breakpoint`, `MOBILE`,
`TABLET`, `DESKTOP`, `WIDE`, `current_breakpoint` e `responsive`;
`matches_breakpoint` e `responsive4` são importados de
`core.term.layout.responsive`.

```verum
public type Breakpoint is { public min_width: Int, public name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
public fn responsive<T>(width: Int, mobile: T, tablet: T, desktop: T) -> T;
public fn responsive4<T>(width: Int, mobile: T, tablet: T, desktop: T, wide: T) -> T;
```

Limiares: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — o limite mais
largo é de 160 colunas, e `current_breakpoint` compara contra `min_width`
do maior para o menor.
