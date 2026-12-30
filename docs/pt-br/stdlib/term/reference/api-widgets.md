---
sidebar_position: 1
title: Referência da API — widgets
description: "Referência completa de assinaturas para cada widget em core.term.widget."
locale: "pt-br"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/pt-br/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "18 dos 19 widgets integrados passam no interpretador em core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}; widget/canvas permanece não verificado e a paridade AOT nativa é rastreada separadamente."
---

# Referência da API — widgets {#api-reference-widgets}

Todas as 19 structs de widgets e seus tipos de estado residem em `core.term.widget` e
são reexportados tanto de `core.term.widget.*` quanto do módulo raiz
`core.term.*`. Quatro tipos usam aliases mais curtos nessas reexportações
mantendo seus nomes completos em seus submódulos folha: `TextSpan` (`Span`),
`TableRow` (`Row`), `TermGauge` (`Gauge`) e `TermSplit` (`Split`).
Os tipos de configuração complementares referenciados abaixo (`BorderChars`,
`ScrollbarOrientation`, `CanvasMode`, `Marker`, `Shape`, `SparkDirection`,
`BarSet`, `Pos`) são exportados de `core.term.widget` em vez de `core.term`.
`core.term.app` exporta o framework de aplicação
(`Model`, `Command`, `Subscription`, prompts, acessibilidade) em vez de
widgets. Esta página é uma referência densa; para explicações guiadas, veja o
[catálogo de widgets](../widgets/overview.md).

## Início rápido {#quick-start}

Calcule o retângulo interno de um `Block` e renderize um `Paragraph` emoldurado em um `Buffer` fora da tela:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Style};
mount core.term.widget.{Alignment, Block, Borders, Line, Paragraph, Widget};

fn main() {
    let block = Block.new()
        .title("Status")
        .title_alignment(Alignment.Center)
        .borders(Borders.ALL);
    let inner = block.inner(Rect.new(0, 0, 20, 5));
    assert_eq(inner.width(), 18);
    assert_eq(inner.height(), 3);
    let para = Paragraph.new()
        .text([Line.raw("Ready")])
        .block(block)
        .style(Style.new());
    let mut buf = Buffer.new(20, 5);
    para.render(Rect.new(0, 0, 20, 5), &mut buf);
    assert_eq(buf.width(), 20);
    print(f"term widgets ok: inner={inner.width()}x{inner.height()}");
}
```

## Protocolos {#protocols}

```verum
public type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
};

public type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
};

public type Styled is protocol {
    fn style(self, style: Style) -> Self;
};
```

## `Block` {#block}

`Block` implementa `Widget` e `Styled`. Os métodos construtores consomem `self` por
valor e retornam `Block`; `inner` toma `&self` por empréstimo.

```verum
public type BorderType is
    | None
    | Plain
    | Rounded
    | Double
    | Thick
    | Custom { public chars: BorderChars };

public type Alignment is Left | Center | Right;
```

| Método | Efeito |
| --- | --- |
| `Block.new() -> Block` | Cria um bloco com `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left` e `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Define o título da borda superior |
| `.title_alignment(self, align: Alignment) -> Block` | Alinha o título (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Seleciona os lados da borda (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL` ou `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Seleciona os glifos da linha de borda (`None`, `Plain`, `Rounded`, `Double`, `Thick` ou `Custom`) |
| `.border_style(self, style: Style) -> Block` | Define o estilo aplicado aos glifos da borda e ao título |
| `.style(self, style: Style) -> Block` | Define o estilo de preenchimento de fundo/conteúdo (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Recua o conteúdo interno por uma `Margin` |
| `.inner(&self, area: Rect) -> Rect` | Calcula a área interna restante após bordas e preenchimento |

## `Paragraph` {#paragraph}

`Paragraph` implementa `Widget` e `Styled`. `TextSpan` é reexportado como
`Span` a partir de `core.term.widget` e `core.term`.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Método | Efeito |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Cria um parágrafo vazio (`Wrap.NoWrap`, `Alignment.Left`, rolagem `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Define as linhas exibidas |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Seleciona o modo de quebra de linha (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Define o alinhamento horizontal da linha |
| `.block(self, block: Block) -> Paragraph` | Envolve o parágrafo em um `Block` |
| `.style(self, style: Style) -> Paragraph` | Define o estilo base (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Define `(horizontal_offset, vertical_offset)` em células/linhas |

Construa uma linha a partir de trechos estilizados com `Line.from(spans)`, `Line.raw(text)` ou
`Line.styled(text, style)`, ou encadeie dois valores `TextSpan` com
`first.then(second)`. Use os seguintes métodos para inspecionar trechos e linhas:

| Método | Resultado |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Constrói um trecho sem estilo |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Constrói um trecho estilizado |
| `span.content(&self) -> &Text` | Referência compartilhada para o `Text` do trecho |
| `span.style(&self) -> Style` | Cópia do `Style` do trecho |
| `span.width(&self) -> Int` | Largura de exibição em colunas do terminal |
| `line.spans(&self) -> &[TextSpan]` | Fatia somente leitura dos trechos em ordem de exibição |
| `line.width(&self) -> Int` | Largura total de exibição entre todos os trechos |

## `SelectableList` {#selectablelist}

`SelectableList` implementa `Styled` e `StatefulWidget` com
`type State = ListState`. Tanto `new` quanto `highlight_symbol` recebem valores com posse
(`List<Line>` e `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Método | Efeito |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Cria uma lista a partir de itens `Line` com posse (símbolo padrão `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Envolve a lista em um `Block` |
| `.style(self, style: Style) -> SelectableList` | Define o estilo base (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Define o estilo da linha selecionada |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Define o prefixo desenhado antes da linha selecionada |
| `ListState.new() -> ListState` | Cria estado sem seleção no deslocamento `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Cria estado com o item `idx` selecionado |
| `state.next(&mut self, total: Int)` | Avança a seleção em um, retornando de `total - 1` para `0` |
| `state.previous(&mut self, total: Int)` | Move a seleção para cima em um, retornando de `0` para `total - 1` |
| `state.unselect(&mut self)` | Limpa `selected` para `Maybe.None` |

## `Table` {#table}

As larguras das colunas são um argumento do construtor — não há construtor `.widths(...)`.
`TableRow` é reexportado como `Row` a partir de `core.term.widget` e `core.term`;
`TableRow.new` recebe valores `Text` das células, e `TableCell` representa uma
célula estilizada individualmente. `Table` implementa `StatefulWidget` com
`type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Método | Efeito |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Cria uma tabela com lista de linhas e restrições de coluna |
| `.header(self, row: TableRow) -> Table` | Define linha de cabeçalho opcional |
| `.footer(self, row: TableRow) -> Table` | Define linha de rodapé opcional |
| `.block(self, block: Block) -> Table` | Envolve a tabela em um `Block` |
| `.style(self, style: Style) -> Table` | Define o estilo base da tabela |
| `.highlight_style(self, style: Style) -> Table` | Define o estilo aplicado à linha selecionada |
| `.highlight_symbol(self, sym: Text) -> Table` | Define o prefixo da linha selecionada |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Controla a reserva da coluna de destaque |
| `.column_spacing(self, spacing: Int) -> Table` | Define o espaçamento entre colunas (padrão `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Constrói uma linha sem estilo a partir de strings de texto |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Constrói uma linha estilizada uniformemente |
| `row.height(self, h: Int) -> TableRow` | Define a altura da linha em linhas (padrão `1`) |
| `row.style(self, s: Style) -> TableRow` | Define o estilo da linha |
| `row.bottom_margin(self, m: Int) -> TableRow` | Define o espaço abaixo da linha (padrão `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Cria uma célula simples |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Cria uma célula estilizada |
| `TableCell.from_line(line: Line) -> TableCell` | Cria uma célula a partir de uma `Line` existente |
| `TableState.new() -> TableState` | Cria estado de tabela sem seleção |
| `TableState.with_selected(idx: Int) -> TableState` | Cria estado de tabela com a linha `idx` selecionada |
| `state.select(&mut self, index: Maybe<Int>)` | Define ou limpa a linha selecionada |
| `state.next(&mut self, total: Int)` | Move para baixo, limitando em `total - 1` |
| `state.previous(&mut self)` | Move para cima, limitando em `0` |
| `state.first(&mut self)` | Salta para a linha `0` |
| `state.last(&mut self, total: Int)` | Salta para a linha `(total - 1).max(0)` |

## `TextInput` {#textinput}

`TextInput` implementa `Styled` e `StatefulWidget` com
`type State = TextInputState`. Tanto `TextInputState.new()` quanto
`TextInputState.with_value(value)` são construtores associados.

| Método | Efeito |
| --- | --- |
| `TextInput.new() -> TextInput` | Cria um campo de entrada de texto de linha única |
| `.block(self, block: Block) -> TextInput` | Envolve o campo de entrada em um `Block` |
| `.style(self, style: Style) -> TextInput` | Define o estilo base (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Define o texto exibido quando o valor está vazio |
| `.placeholder_style(self, style: Style) -> TextInput` | Define o estilo do texto de preenchimento |
| `.cursor_style(self, style: Style) -> TextInput` | Define o estilo da célula do cursor |
| `.selection_style(self, style: Style) -> TextInput` | Define o estilo de destaque da seleção |
| `.mask(self, ch: Char) -> TextInput` | Mascara cada grafema com `ch` (por exemplo, para senhas) |
| `TextInputState.new() -> TextInputState` | Cria estado de editor vazio (limite padrão de desfazer `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Cria estado inicializado com `value`, cursor no final |
| `state.history_cap(self, cap: Int) -> TextInputState` | Define o máximo de instantâneos de desfazer mantidos (limitado a `>= 1`) |
| `state.has_selection(&self) -> Bool` | Retorna `true` quando a âncora difere do cursor |
| `state.selection_range(&self) -> (Int, Int)` | Retorna deslocamentos de bytes ordenados `(start, end)` |
| `state.selected_text(&self) -> Text` | Retorna a substring selecionada (vazia se não houver) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Seleciona todo o texto ou recolhe a seleção para o cursor |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Recua ou avança no histórico de edições |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Insere no cursor (substituindo qualquer seleção ativa) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Exclui um grafema antes ou depois do cursor (ou seleção) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Exclui palavra antes ou depois do cursor |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Apaga do cursor até o fim ou início da linha |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Remove a seleção ou limpa todo o buffer |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Move o cursor; estende a seleção quando `extend_selection` é `true` |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Auxiliares de área de transferência no nível do widget |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Despacha atalhos padrão Emacs/readline; retorna `true` se tratado |

Atalhos de teclado padrão (via `handle_key`):

| Tecla | Ação |
|---|---|
| Ctrl+A / Home | Início da linha |
| Ctrl+E / End | Fim da linha |
| Ctrl+B / ← | Grafema à esquerda |
| Ctrl+F / → | Grafema à direita |
| Alt+B / Ctrl+← | Palavra à esquerda |
| Alt+F / Ctrl+→ | Palavra à direita |
| Ctrl+K | Apagar até o fim |
| Ctrl+U | Apagar até o início |
| Ctrl+W / Ctrl+Backspace | Excluir palavra anterior |
| Alt+D / Ctrl+Delete | Excluir palavra seguinte |
| Ctrl+H / Backspace | Excluir caractere anterior |
| Ctrl+D / Delete | Excluir caractere seguinte |
| Ctrl+Z | Desfazer |
| Ctrl+Y | Refazer |
| Shift+seta | Estender seleção |

## `TextArea` {#textarea}

`TextArea` implementa `Styled` e `StatefulWidget` com
`type State = TextAreaState`. `TextAreaState.new()` e
`TextAreaState.from_text(text)` são construtores associados.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Métodos: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Método | Efeito |
| --- | --- |
| `TextArea.new() -> TextArea` | Cria um editor multilinha (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Envolve o editor em um `Block` |
| `.style(self, st: Style) -> TextArea` | Define o estilo base (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Define o estilo da célula do cursor |
| `.selection_style(self, s: Style) -> TextArea` | Define o estilo de destaque da seleção |
| `.line_numbers(self, on: Bool) -> TextArea` | Alterna a margem de números de linha |
| `.line_number_style(self, s: Style) -> TextArea` | Define o estilo da margem |
| `.wrap(self, w: WrapMode) -> TextArea` | Define o modo de quebra de exibição |
| `.tab_width(self, n: Int) -> TextArea` | Define espaços renderizados por tabulação (limitado a `>= 1`) |
| `TextAreaState.new() -> TextAreaState` | Cria estado vazio de linha única |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Divide `text` em `'\n'` e posiciona o cursor no final |
| `state.to_text(&self) -> Text` | Junta linhas com `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Consulta estado da seleção e posições ordenadas `(start, end)` |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Seleciona o documento inteiro ou recolhe a seleção |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Avança ou recua no histórico de edições (limitado a `64` instantâneos) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Insere texto ou quebra linhas no cursor |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Exclui grafema, une linhas ou remove seleção |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Move o cursor com extensão opcional da seleção |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Auxiliares de área de transferência em uma ou várias linhas |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Trata navegação, edição, Enter, Tab, Ctrl+A/E/Z/Y e Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` implementa `Styled` e `StatefulWidget` com
`type State = DropdownState`. `DropdownState.new()` e
`DropdownState.with_selected(idx)` são construtores associados.

| Método | Efeito |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Cria um widget de seleção com lista de itens e formatador de rótulo |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Define o texto exibido quando nenhum item está selecionado (padrão `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Define `Block` opcional ao redor do cabeçalho fechado |
| `.open_block(self, b: Block) -> Dropdown<T>` | Define `Block` ao redor da lista suspensa aberta |
| `.style(self, st: Style) -> Dropdown<T>` | Define o estilo base (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Define o estilo do item destacado no popup |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Define o estilo do indicador de seta aberto/fechado |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Define o estilo do texto de preenchimento |
| `.search_style(self, s: Style) -> Dropdown<T>` | Define o estilo do prompt de busca incremental |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Define linhas visíveis no popup (padrão `8`, limitado a `>= 1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Alterna filtragem por substring insensível a maiúsculas e minúsculas |
| `DropdownState.new() -> DropdownState` | Cria estado de dropdown fechado e sem seleção |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Cria estado fechado com o item `idx` pré-selecionado |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Abre ou fecha o popup (fechar limpa o texto de busca) |
| `state.selected_index(&self) -> Maybe<Int>` | Retorna o índice do item selecionado em `items` |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Trata Enter/Space/Escape/setas/PageUp/PageDown/Home/End e entrada de busca |

## `TermSplit` {#termsplit}

`TermSplit` é reexportado como `Split` a partir de `core.term.widget` e `core.term`.
Em vez de implementar `Widget` diretamente, ele calcula os retângulos dos painéis com
`layout` e desenha o divisor com `render_divider`. O dimensionamento dos painéis reside em
`SplitState` (`SplitState.ratio` ou `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Método | Efeito |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Painéis esquerdo/direito separados por um divisor vertical (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Painéis superior/inferior separados por um divisor horizontal |
| `.divider_style(self, s: Style) -> TermSplit` | Define o estilo do divisor em repouso |
| `.dragging_style(self, s: Style) -> TermSplit` | Define o estilo do divisor durante o arraste |
| `.show_divider(self, on: Bool) -> TermSplit` | Mostra ou oculta o divisor |
| `.divider_width(self, w: Int) -> TermSplit` | Define a espessura do divisor em células (padrão `1`, limitado a `>= 0`) |
| `.min_first(self, n: Int) -> TermSplit` | Define o tamanho mínimo do primeiro painel |
| `.min_second(self, n: Int) -> TermSplit` | Define o tamanho mínimo do segundo painel |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Calcula os retângulos `(first_pane, divider, second_pane)` |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Desenha o divisor dentro do retângulo do divisor |
| `SplitState.ratio(r: Float) -> SplitState` | Inicializa a proporção do primeiro painel limitada a `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Inicializa a contagem fixa de células do primeiro painel (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Ajusta a posição do divisor em `delta` células dentro dos limites |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Alterna o modo de dimensionamento e o valor |
| `state.focus_next(&mut self)` | Alterna `focused_pane` entre `0` e `1` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Trata redimensionamento com `Ctrl+Arrow` ao longo do eixo de divisão |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Acompanha arraste com o botão esquerdo no divisor |

## Outros widgets {#other-widgets}

Os demais widgets são documentados com exemplos no
[catálogo de widgets](../widgets/overview.md). Cada um implementa `Widget` ou
`StatefulWidget`; seus construtores e principais métodos de configuração são:

| Widget | Protocolo | Construtores e observações |
| --- | --- | --- |
| `TermGauge` (reexportado como `Gauge`) | `Widget` | `TermGauge.new()` — encadeie `.ratio(Float)` ou `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` ou `Tabs.from_lines(titles: List<Line>)` — encadeie `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` ou `Scrollbar.horizontal()` (não há `Scrollbar.new`); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — encadeie `.mode(CanvasMode)` (modo de despacho usado por `render`), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (observação: `.marker(Marker)` é armazenado, mas atualmente ignorado por `render`) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` ou `Sparkline.empty()` — encadeie `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` ou `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` ou `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` ou `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` ou `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` ou atalhos `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (não há `Notification.new`) |
