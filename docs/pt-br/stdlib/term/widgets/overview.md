---
sidebar_position: 1
title: Catálogo de widgets
description: Visão geral de cada widget integrado, com um exemplo mínimo para cada um.
locale: "pt-br"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/pt-br/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "Catálogo dos 19 widgets integrados em core.term.widget; 18 das 19 suítes de widgets passam no interpretador em core-tests/term/widget/*, enquanto widget/canvas permanece não verificado e a paridade AOT nativa é rastreada separadamente."
---

# Catálogo de widgets {#widget-catalogue}

`core.term.widget` fornece dezenove widgets componíveis. Dezoito implementam
`Widget` (sem estado) ou `StatefulWidget` (com um tipo `State` associado);
`TermSplit` calcula os retângulos dos painéis por meio de `layout` e desenha seu divisor por meio de
`render_divider`. Quatro tipos também possuem aliases de reexportação mais curtos em
`core.term.widget` e `core.term`: `TextSpan` (`Span`), `TableRow` (`Row`),
`TermGauge` (`Gauge`) e `TermSplit` (`Split`).

## Início rápido {#quick-start}

Combine uma moldura `Block` arredondada e um `Paragraph` estilizado e renderize-os em um `Buffer` headless:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};
mount core.term.widget.{Block, BorderType, Borders, Line, Paragraph, Widget};

fn main() {
    let panel = Block.new()
        .title(" Logs ")
        .borders(Borders.ALL)
        .border_type(BorderType.Rounded)
        .style(Style.new().fg(Color.Cyan));
    let para = Paragraph.new()
        .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
        .block(panel);
    let mut buf = Buffer.new(30, 6);
    para.render(Rect.new(0, 0, 30, 6), &mut buf);
    assert_eq(buf.height(), 6);
    print("term widget overview ok");
}
```

## Contêineres e molduras {#containers-framing}

### `Block` {#block}
Borda + título + preenchimento, o widget universal de moldura.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Para uma borda personalizada, passe `BorderType.Custom { chars }` para
`border_type`. Construa `chars` como um registro `BorderChars` com um glifo para cada
aresta (`top`, `bottom`, `left`, `right`) e cada canto (`top_left`,
`top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Dois painéis com um divisor interativo (horizontal ou vertical). O dimensionamento reside em
`SplitState` (`SplitState.ratio` ou `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Texto {#text}

### `Paragraph` {#paragraph}
Texto multilinha estilizado com `NoWrap`, `CharWrap` ou `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Listas e tabelas {#lists-tables}

Dentro de `Model.view(&self, frame: &mut Frame)`, renderize widgets com estado usando `frame.render_stateful_widget(widget, area, &mut state)` (ou renderize diretamente em um `&mut Buffer` avulso em testes unitários e pipelines personalizados, ou tome `frame.buffer_mut()` emprestado para auxiliares como `TermSplit.render_divider`).

### `SelectableList` {#selectablelist}
Lista rolável de seleção única. `new` e `highlight_symbol` recebem valores com posse
(`List<Line>` e `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Linhas estruturadas com larguras `LayoutConstraint` por coluna. As larguras são
um argumento do construtor — não há construtor `.widths(…)` — e o tipo de linha
é `TableRow` (reexportado como `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Itens aninhados com expandir/recolher, conectores e seleção baseada em caminho.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Entrada {#input}

### `TextInput` {#textinput}
Editor de linha única com seleção, desfazer/refazer, área de transferência, cursor por grafema e
atalhos Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Editor multilinha com armazenamento em array de linhas, números de linha e expansão de tabulações.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
Widget de seleção com busca incremental opcional.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
Menu vertical com submenus, atalhos, itens desabilitados e separadores.

```verum
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.new("Open").shortcut("Ctrl+O"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([
        MenuItem.new("JSON"),
        MenuItem.new("CSV"),
    ]),
])
```

### `Dialog` {#dialog}
Janela modal com botões.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Progresso e retorno {#progress-feedback}

### `Gauge` {#gauge}
Barra de progresso suave (8 níveis subcelulares ▏▎▍▌▋▊▉█). `TermGauge` é reexportado como
`Gauge` e aceita `.percent(Int)` ou `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Animação baseada em quadros (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`, além de
`SpinnerFrames.dots_pulse()` via `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
Notificação toast com severidade `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Indicador fino de rolagem (vertical ou horizontal).

```verum
// A orientação escolhe o construtor; não há `Scrollbar.new`, e
// `ScrollbarOrientation` tem duas variantes — Vertical e Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Gráficos {#charts}

### `Sparkline` {#sparkline}
Gráfico de barras compacto usando blocos Unicode de 8 níveis.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Barras agrupadas com rótulos e valores por barra, vertical ou horizontal.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Uma célula Braille contém 2×4 pontos, uma célula de meio-bloco contém 1×2 pixels e uma
célula de bloco contém um pixel. Ambas as extremidades de cada intervalo de coordenadas de mundo são
visíveis. O x mínimo é mapeado para o pixel mais à esquerda e o y mínimo é mapeado para
o pixel inferior. As linhas incluem ambas as extremidades.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

No interpretador VBC, liberar um canvas que possui uma forma pode relatar
`typed destruction lacks a concrete owned declaration` quando a forma é
descartada.

## Navegação {#navigation}

### `Tabs` {#tabs}
Barra de abas em linha única com divisores.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Para assinaturas completas de construtores, métodos de construção e métodos de estado de cada widget,
consulte a [Referência da API — widgets](../reference/api-widgets).
