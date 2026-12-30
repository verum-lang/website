---
sidebar_position: 1
title: "Dokumentacja API — widżety"
description: "Pełna dokumentacja sygnatur każdego widżetu w core.term.widget."
locale: "pl"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/pl/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "18 z 19 wbudowanych widżetów przechodzi w interpreterze w core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}; widget/canvas pozostaje niezweryfikowany, a parytet natywnego AOT jest śledzony osobno."
---

# Dokumentacja API — widżety {#api-reference-widgets}

Wszystkie 19 struktur widżetów oraz ich typy stanu znajdują się w `core.term.widget`
i są reeksportowane zarówno z `core.term.widget.*`, jak i z modułu głównego
`core.term.*`. Cztery typy używają w tych reeksportach krótszych aliasów,
zachowując pełne nazwy w swoich podmodułach liściowych: `TextSpan` (`Span`),
`TableRow` (`Row`), `TermGauge` (`Gauge`) oraz `TermSplit` (`Split`).
Towarzyszące typy konfiguracyjne przywoływane poniżej (`BorderChars`,
`ScrollbarOrientation`, `CanvasMode`, `Marker`, `Shape`, `SparkDirection`,
`BarSet`, `Pos`) są eksportowane z `core.term.widget`, a nie z `core.term`.
`core.term.app` eksportuje szkielet aplikacji
(`Model`, `Command`, `Subscription`, monity, dostępność) zamiast widżetów.
Niniejsza strona stanowi zwięzłą dokumentację referencyjną; przewodnik po
zastosowaniach znajduje się w [katalogu widżetów](../widgets/overview.md).

## Szybki start {#quick-start}

Oblicz wewnętrzny prostokąt widżetu `Block` i wyrenderuj obramowany `Paragraph` do pozaekranowego bufora `Buffer`:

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

## Protokoły {#protocols}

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

`Block` implementuje protokoły `Widget` oraz `Styled`. Metody budujące
konsumują `self` przez wartość i zwracają `Block`; `inner` zapożycza `&self`.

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

| Metoda | Działanie |
| --- | --- |
| `Block.new() -> Block` | Tworzy blok z `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left` i `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Ustawia tytuł na górnej krawędzi obramowania |
| `.title_alignment(self, align: Alignment) -> Block` | Wyrównuje tytuł (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Wybiera strony obramowania (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL` lub `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Wybiera glify linii obramowania (`None`, `Plain`, `Rounded`, `Double`, `Thick` lub `Custom`) |
| `.border_style(self, style: Style) -> Block` | Ustawia styl stosowany do glifów obramowania i tytułu |
| `.style(self, style: Style) -> Block` | Ustawia styl wypełnienia tła/zawartości (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Wcina zawartość wewnętrzną o zadany `Margin` |
| `.inner(&self, area: Rect) -> Rect` | Oblicza obszar wewnętrzny pozostający po odjęciu obramowania i odstępów |

## `Paragraph` {#paragraph}

`Paragraph` implementuje `Widget` oraz `Styled`. `TextSpan` jest reeksportowany
jako `Span` z `core.term.widget` i `core.term`.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Metoda | Działanie |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Tworzy pusty akapit (`Wrap.NoWrap`, `Alignment.Left`, przewinięcie `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Ustawia wyświetlane wiersze |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Wybiera tryb zawijania (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Ustawia poziome wyrównanie wierszy |
| `.block(self, block: Block) -> Paragraph` | Otacza akapit widżetem `Block` |
| `.style(self, style: Style) -> Paragraph` | Ustawia styl bazowy (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Ustawia `(horizontal_offset, vertical_offset)` w komórkach/wierszach |

Zbuduj wiersz ze stylowanych fragmentów za pomocą `Line.from(spans)`, `Line.raw(text)` lub
`Line.styled(text, style)`, albo połącz dwie wartości `TextSpan` metodą
`first.then(second)`. Użyj poniższych metod do inspekcji fragmentów i wierszy:

| Metoda | Wynik |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Tworzy niestylowany fragment |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Tworzy stylowany fragment |
| `span.content(&self) -> &Text` | Współdzielona referencja do `Text` fragmentu |
| `span.style(&self) -> Style` | Kopia `Style` fragmentu |
| `span.width(&self) -> Int` | Szerokość wyświetlania w kolumnach terminala |
| `line.spans(&self) -> &[TextSpan]` | Wycinek fragmentów tylko do odczytu w kolejności wyświetlania |
| `line.width(&self) -> Int` | Łączna szerokość wyświetlania wszystkich fragmentów |

## `SelectableList` {#selectablelist}

`SelectableList` implementuje `Styled` oraz `StatefulWidget` z typem
`type State = ListState`. Zarówno `new`, jak i `highlight_symbol` przyjmują
wartości na własność (`List<Line>` i `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Metoda | Działanie |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Tworzy listę z posiadanych elementów `Line` (domyślny symbol `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Otacza listę widżetem `Block` |
| `.style(self, style: Style) -> SelectableList` | Ustawia styl bazowy (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Ustawia styl zaznaczonego wiersza |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Ustawia prefiks rysowany przed zaznaczonym wierszem |
| `ListState.new() -> ListState` | Tworzy niezaznaczony stan z przesunięciem `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Tworzy stan z wybranym elementem `idx` |
| `state.next(&mut self, total: Int)` | Przesuwa zaznaczenie o jeden krok naprzód, zawijając z `total - 1` na `0` |
| `state.previous(&mut self, total: Int)` | Przesuwa zaznaczenie o jeden krok wstecz, zawijając z `0` na `total - 1` |
| `state.unselect(&mut self)` | Ustawia `selected` na `Maybe.None` |

## `Table` {#table}

Szerokości kolumn są argumentem konstruktora — nie ma metody budującej `.widths(...)`.
`TableRow` jest reeksportowany jako `Row` z `core.term.widget` i `core.term`;
`TableRow.new` przyjmuje wartości `Text` komórek, a `TableCell` reprezentuje
indywidualnie stylowaną komórkę. `Table` implementuje `StatefulWidget` z typem
`type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Metoda | Działanie |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Tworzy tabelę z listą wierszy i ograniczeniami szerokości kolumn |
| `.header(self, row: TableRow) -> Table` | Ustawia opcjonalny wiersz nagłówka |
| `.footer(self, row: TableRow) -> Table` | Ustawia opcjonalny wiersz stopki |
| `.block(self, block: Block) -> Table` | Otacza tabelę widżetem `Block` |
| `.style(self, style: Style) -> Table` | Ustawia bazowy styl tabeli |
| `.highlight_style(self, style: Style) -> Table` | Ustawia styl stosowany do zaznaczonego wiersza |
| `.highlight_symbol(self, sym: Text) -> Table` | Ustawia prefiks dla zaznaczonego wiersza |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Kontroluje rezerwację miejsca na kolumnę podświetlenia |
| `.column_spacing(self, spacing: Int) -> Table` | Ustawia odstęp między kolumnami (domyślnie `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Buduje niestylowany wiersz z napisów tekstowych |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Buduje jednolicie stylowany wiersz |
| `row.height(self, h: Int) -> TableRow` | Ustawia wysokość wiersza w liniach (domyślnie `1`) |
| `row.style(self, s: Style) -> TableRow` | Ustawia styl wiersza |
| `row.bottom_margin(self, m: Int) -> TableRow` | Ustawia odstęp poniżej wiersza (domyślnie `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Tworzy zwykłą komórkę |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Tworzy stylowaną komórkę |
| `TableCell.from_line(line: Line) -> TableCell` | Tworzy komórkę z istniejącego obiektu `Line` |
| `TableState.new() -> TableState` | Tworzy niezaznaczony stan tabeli |
| `TableState.with_selected(idx: Int) -> TableState` | Tworzy stan tabeli z wybranym wierszem `idx` |
| `state.select(&mut self, index: Maybe<Int>)` | Ustawia lub czyści zaznaczony wiersz |
| `state.next(&mut self, total: Int)` | Przechodzi w dół, zatrzymując się na `total - 1` |
| `state.previous(&mut self)` | Przechodzi w górę, zatrzymując się na `0` |
| `state.first(&mut self)` | Skacze do wiersza `0` |
| `state.last(&mut self, total: Int)` | Skacze do wiersza `(total - 1).max(0)` |

## `TextInput` {#textinput}

`TextInput` implementuje `Styled` oraz `StatefulWidget` z typem
`type State = TextInputState`. Zarówno `TextInputState.new()`, jak i
`TextInputState.with_value(value)` są konstruktorami stowarzyszonymi.

| Metoda | Działanie |
| --- | --- |
| `TextInput.new() -> TextInput` | Tworzy jednowierszowe pole tekstowe |
| `.block(self, block: Block) -> TextInput` | Otacza pole tekstowe widżetem `Block` |
| `.style(self, style: Style) -> TextInput` | Ustawia styl bazowy (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Ustawia tekst wyświetlany, gdy wartość jest pusta |
| `.placeholder_style(self, style: Style) -> TextInput` | Ustawia styl tekstu zastępczego |
| `.cursor_style(self, style: Style) -> TextInput` | Ustawia styl komórki kursora |
| `.selection_style(self, style: Style) -> TextInput` | Ustawia styl podświetlenia zaznaczenia |
| `.mask(self, ch: Char) -> TextInput` | Maskuje każdy grafem znakiem `ch` (np. dla haseł) |
| `TextInputState.new() -> TextInputState` | Tworzy pusty stan edytora (domyślny limit cofania `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Tworzy stan zainicjowany wartością `value`, z kursorem na końcu |
| `state.history_cap(self, cap: Int) -> TextInputState` | Ustawia maksymalną liczbę przechowywanych migawek cofania (ograniczoną do `>= 1`) |
| `state.has_selection(&self) -> Bool` | Zwraca `true`, gdy punkt zakotwiczenia różni się od pozycji kursora |
| `state.selection_range(&self) -> (Int, Int)` | Zwraca uporządkowane przesunięcia bajtowe `(start, end)` |
| `state.selected_text(&self) -> Text` | Zwraca zaznaczony podciąg (pusty w przypadku braku zaznaczenia) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Zaznacza cały tekst lub zwija zaznaczenie do pozycji kursora |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Cofa lub ponawia krok w historii edycji |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Wstawia w miejscu kursora (zastępując aktywne zaznaczenie) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Usuwa jeden grafem przed lub za kursorem (albo zaznaczenie) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Usuwa słowo przed lub za kursorem |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Wycina tekst od kursora do końca lub początku wiersza |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Usuwa zaznaczenie lub czyści cały bufor |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Przesuwa kursor; rozszerza zaznaczenie, gdy `extend_selection` ma wartość `true` |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Metody pomocnicze schowka na poziomie widżetu |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Obsługuje standardowe skróty Emacs/readline; zwraca `true`, jeśli zdarzenie zostało obsłużone |

Domyślne skróty klawiszowe (poprzez `handle_key`):

| Klawisz | Akcja |
|---|---|
| Ctrl+A / Home | Początek wiersza |
| Ctrl+E / End | Koniec wiersza |
| Ctrl+B / ← | Grafem w lewo |
| Ctrl+F / → | Grafem w prawo |
| Alt+B / Ctrl+← | Słowo w lewo |
| Alt+F / Ctrl+→ | Słowo w prawo |
| Ctrl+K | Wytnij do końca wiersza |
| Ctrl+U | Wytnij do początku wiersza |
| Ctrl+W / Ctrl+Backspace | Usuń słowo wstecz |
| Alt+D / Ctrl+Delete | Usuń słowo naprzód |
| Ctrl+H / Backspace | Usuń wstecz |
| Ctrl+D / Delete | Usuń naprzód |
| Ctrl+Z | Cofnij |
| Ctrl+Y | Ponów |
| Shift+strzałka | Rozszerz zaznaczenie |

## `TextArea` {#textarea}

`TextArea` implementuje `Styled` oraz `StatefulWidget` z typem
`type State = TextAreaState`. `TextAreaState.new()` i
`TextAreaState.from_text(text)` są konstruktorami stowarzyszonymi.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Metody: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Metoda | Działanie |
| --- | --- |
| `TextArea.new() -> TextArea` | Tworzy wielowierszowy edytor (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Otacza edytor widżetem `Block` |
| `.style(self, st: Style) -> TextArea` | Ustawia styl bazowy (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Ustawia styl komórki kursora |
| `.selection_style(self, s: Style) -> TextArea` | Ustawia styl podświetlenia zaznaczenia |
| `.line_numbers(self, on: Bool) -> TextArea` | Włącza lub wyłącza margines numerów wierszy |
| `.line_number_style(self, s: Style) -> TextArea` | Ustawia styl marginesu numerów wierszy |
| `.wrap(self, w: WrapMode) -> TextArea` | Ustawia tryb zawijania wyświetlania |
| `.tab_width(self, n: Int) -> TextArea` | Ustawia liczbę spacji na znak tabulacji (ograniczoną do `>= 1`) |
| `TextAreaState.new() -> TextAreaState` | Tworzy pusty stan jednowierszowy |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Dzieli `text` po znaku `'\n'` i umieszcza kursor na końcu |
| `state.to_text(&self) -> Text` | Łączy wiersze znakiem `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Sprawdza stan zaznaczenia i zwraca uporządkowane pozycje `(start, end)` |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Zaznacza cały dokument lub zwija zaznaczenie |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Przechodzi po historii edycji (ograniczonej do `64` migawek) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Wstawia tekst lub rozdziela wiersz w pozycji kursora |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Usuwa grafem, łączy wiersze lub usuwa zaznaczenie |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Przesuwa kursor z opcjonalnym rozszerzeniem zaznaczenia |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Metody pomocnicze schowka dla jednego lub wielu wierszy |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Obsługuje nawigację, edycję, Enter, Tab, Ctrl+A/E/Z/Y oraz Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` implementuje `Styled` oraz `StatefulWidget` z typem
`type State = DropdownState`. `DropdownState.new()` i
`DropdownState.with_selected(idx)` są konstruktorami stowarzyszonymi.

| Metoda | Działanie |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Tworzy widżet listy rozwijanej z listą elementów i funkcją formatującą etykiety |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Ustawia tekst wyświetlany, gdy żaden element nie jest wybrany (domyślnie `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Ustawia opcjonalny `Block` wokół zwiniętego nagłówka |
| `.open_block(self, b: Block) -> Dropdown<T>` | Ustawia `Block` wokół otwartej listy wyskakującej |
| `.style(self, st: Style) -> Dropdown<T>` | Ustawia styl bazowy (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Ustawia styl podświetlonego elementu na liście |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Ustawia styl wskaźnika rozwinięcia/zwinięcia |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Ustawia styl tekstu zastępczego |
| `.search_style(self, s: Style) -> Dropdown<T>` | Ustawia styl pola przyrostowego wyszukiwania |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Ustawia liczbę widocznych wierszy na rozwiniętej liście (domyślnie `8`, ograniczoną do `>= 1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Włącza lub wyłącza filtrowanie podciągów bez rozróżniania wielkości liter |
| `DropdownState.new() -> DropdownState` | Tworzy zamknięty, niezaznaczony stan listy rozwijanej |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Tworzy zamknięty stan z wstępnie wybranym elementem `idx` |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Otwiera lub zamyka listę wyskakującą (zamknięcie czyści tekst wyszukiwania) |
| `state.selected_index(&self) -> Maybe<Int>` | Zwraca indeks wybranego elementu w `items` |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Obsługuje Enter/Space/Escape/strzałki/PageUp/PageDown/Home/End oraz wpisywanie frazy wyszukiwania |

## `TermSplit` {#termsplit}

`TermSplit` jest reeksportowany jako `Split` z `core.term.widget` i `core.term`.
Zamiast implementować `Widget` bezpośrednio, oblicza prostokąty paneli za pomocą
`layout` oraz rysuje separator za pomocą `render_divider`. Rozmiar paneli znajduje się w
`SplitState` (`SplitState.ratio` lub `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Metoda | Działanie |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Lewy/prawy panel oddzielony pionowym separatorem (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Górny/dolny panel oddzielony poziomym separatorem |
| `.divider_style(self, s: Style) -> TermSplit` | Ustawia styl spoczynkowy separatora |
| `.dragging_style(self, s: Style) -> TermSplit` | Ustawia styl separatora podczas przeciągania |
| `.show_divider(self, on: Bool) -> TermSplit` | Pokazuje lub ukrywa separator |
| `.divider_width(self, w: Int) -> TermSplit` | Ustawia grubość separatora w komórkach (domyślnie `1`, ograniczoną do `>= 0`) |
| `.min_first(self, n: Int) -> TermSplit` | Ustawia minimalny rozmiar pierwszego panelu |
| `.min_second(self, n: Int) -> TermSplit` | Ustawia minimalny rozmiar drugiego panelu |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Oblicza prostokąty `(first_pane, divider, second_pane)` |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Rysuje separator wewnątrz prostokąta separatora |
| `SplitState.ratio(r: Float) -> SplitState` | Inicjuje proporcję pierwszego panelu ograniczoną do `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Inicjuje stałą liczbę komórek pierwszego panelu (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Przesuwa pozycję separatora o `delta` komórek w ramach zadanych ograniczeń |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Przełącza tryb wymiarowania i jego wartość |
| `state.focus_next(&mut self)` | Przełącza `focused_pane` między `0` a `1` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Obsługuje zmianę rozmiaru za pomocą `Ctrl+strzałka` wzdłuż osi podziału |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Śledzi przeciąganie separatora lewym przyciskiem myszy |

## Pozostałe widżety {#other-widgets}

Pozostałe widżety zostały udokumentowane wraz z przykładami w
[katalogu widżetów](../widgets/overview.md). Każdy z nich implementuje `Widget` lub
`StatefulWidget`; ich konstruktory oraz najważniejsze metody konfiguracyjne to:

| Widżet | Protokół | Konstruktory i uwagi |
| --- | --- | --- |
| `TermGauge` (reeksportowany jako `Gauge`) | `Widget` | `TermGauge.new()` — łańcuchowanie `.ratio(Float)` lub `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` lub `Tabs.from_lines(titles: List<Line>)` — łańcuchowanie `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` lub `Scrollbar.horizontal()` (brak `Scrollbar.new`); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — łańcuchowanie `.mode(CanvasMode)` (tryb wywołania używany przez `render`), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (uwaga: `.marker(Marker)` jest zapisywane, ale obecnie ignorowane przez `render`) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` lub `Sparkline.empty()` — łańcuchowanie `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` lub `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` lub `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` lub `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` lub `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` lub warianty skrócone `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (brak `Notification.new`) |
