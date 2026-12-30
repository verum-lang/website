---
sidebar_position: 4
title: Renderowanie
description: Komórki, bufory, diff, wyjście zsynchronizowane — jak klatka staje się bajtami terminala.
locale: "pl"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/pl/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "Przewodnik koncepcyjny po core.term.render; core-tests/term/render/viewport oraz bezekranowe (headless) renderowanie widżetów do Buffer przechodzą w interpreterze (partial), podczas gdy core-tests/term/render/{diff, graphics} pozostają niezweryfikowane."
---

# Renderowanie {#rendering}

`Frame` jest widokiem tylko do zapisu na `Buffer`. `Buffer` to płaska
lista `List<RenderCell>` indeksowana przez `y * width + x` (`core.term.render`
eksportuje ponownie `RenderCell` jako `Cell`). Każda komórka przechowuje rozszerzony
klaster grafemów (tekst UTF-8) wraz z jego stylem `Style`.

```verum
public type RenderCell is {
    grapheme: Text,    // UAX #29 extended cluster, e.g. "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // second cell of a wide cluster
};
```

## Szybki start {#quick-start}

Zaalokuj bezekranowy `Buffer`, zapisz ostylowany tekst na współrzędnych komórek i zweryfikuj granice:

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

## Podwójne buforowanie {#double-buffering}

`Terminal` jest właścicielem dwóch buforów:

```mermaid
flowchart LR
    V[model.view] -->|zapis| Next["next: Buffer"]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T["Bajty terminala"]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev["prev: Buffer"]
```

* `model.view(frame)` wypełnia bufor `next`.
* `flush_diff` przechodzi po `prev` i `next` komórka po komórce i emituje minimalne
  sekwencje sterujące potrzebne do przejścia ze stanu `prev → next` na rzeczywistym terminalu.
* Bufory zamieniają się miejscami; stary `next` staje się nowym `prev`.

W przypadku modelu rysującego bezpośrednio wywołaj `terminal.begin_frame()?`, aby wyczyścić
bufor rysowania i odebrać zmiany rozmiaru terminala. Przekaż `terminal.frame_mut()` do
widoku, a następnie wywołaj `terminal.present()?`, aby zapisać zmiany i ustawić
żądaną pozycję kursora. `terminal.draw(callback)` wykonuje te same trzy
kroki.

Po `terminal.init()?` wywołaj `terminal.restore()`, aby przywrócić kursor,
opuścić ekran alternatywny i przywrócić pierwotne ustawienia wejścia. Przywracanie
próbuje wykonać każdy przejęty krok i zwraca pierwszy błąd I/O. Po błędzie możesz ponowić próbę.
Powtórzenie udanego przywrócenia nie wysyła już nic na terminal.

## Algorytm diff {#diff-algorithm}

`flush_diff` ma trzy szybkie ścieżki:

| Szybka ścieżka | Warunek wyzwolenia | Emitowane bajty |
|---|---|---|
| **Pomijanie wiersza** | Cały wiersz identyczny w `prev` i `next` | 0 |
| **Naturalne przesunięcie** | Następna komórka to `(cursor_x + 1, cursor_y)` | 0 (tylko sama komórka) |
| **Pojedyncze CUF/CUB** | Ruch odbywa się poziomo w tym samym wierszu | `ESC [ n C` lub `ESC [ n D` |
| Ścieżka zapasowa | Każdy inny ruch | bezwzględne `CUP (y;x)` |

Przejścia stylów są scalane: kolejne komórki o tym samym stylu współdzielą
jedną sekwencję SGR. Gdy modyfikator jest *czyszczony* (np. przejście z pogrubienia do
braku pogrubienia), algorytm emituje `CSI 0 m` w celu zresetowania, a następnie ponownie ustawia
styl docelowy — większość terminali nie ma jednobajtowej sekwencji SGR „wyłącz pogrubienie”.

## Wyjście zsynchronizowane (Tryb 2026) {#synchronized-output-mode-2026}

Cała klatka jest opakowana następująco:

```
ESC [ ? 2026 h   (begin synchronized update)
 … all the diff …
ESC [ ? 2026 l   (end)
```

Zgodne terminale buforują całą sekwencję i zatwierdzają ją atomowo
albo pozostają przy poprzedniej klatce — bez rozrywania obrazu. Niezgodne terminale ignorują
sekwencję trybu prywatnego DECSET/DECRST (`?2026h` / `?2026l`) i renderują tak, jakby tych sekwencji nie było.

## Szerokości komórek (Unicode) {#cell-widths-unicode}

`RenderCell.width()` (dostępne jako `Cell.width()`) jest obliczane przez
`grapheme_width()`, które przybliża standardy UAX #11 + UTS #51:

* **0 kolumn** — znaki łączące (Mn/Me, wiele pism), ZWJ, selektory
  wariantów, znaki formatujące BiDi, miękki dywiz.
* **2 kolumny** — East Asian Wide / Fullwidth, CJK Unified Ideographs,
  sylaby Hangul, Extended_Pictographic.
* **nadpisanie prezentacji emoji** — podstawa piktograficzna + `U+FE0F` (VS16)
  jest wymuszana na 2 kolumny; piktograf + `U+FE0E` (VS15) wraca do 1 kolumny.
* **flagi** — dwa sąsiadujące w klastrze symbole Regional Indicator renderują się
  łącznie na 2 kolumnach.

Szerokie klastry zajmują dwie sąsiednie komórki; druga jest oznaczana jako `skip`, aby
renderer diff nie wyemitował zabłąkanego półglifu.

## Tryby widoku (Viewport) {#viewport-modes}

```verum
// Ponownie eksportowany przez `core.term.render` jako `Viewport` (alias dla `RenderViewport`)
public type Viewport is
    | Fullscreen                       // take over the whole terminal
    | Inline { public height: Int }    // last `height` rows, scrollback above
    | Fixed { public area: Rect };     // explicit rect, for embedding
```

Moduł `core.term.render.viewport` definiuje typ `Viewport` (`RenderViewport`) do modelowania
geometrii renderowania pełnoekranowego, wbudowanego (inline) oraz o stałym obszarze. Obecnie
`Terminal.new()` zawsze inicjalizuje tryb `Fullscreen`, a `Terminal.enter()` bezwarunkowo przechodzi
na ekran alternatywny; sesjami inline i o stałym obszarze trzeba zarządzać
bezpośrednio poprzez `RawTerminal` oraz `Buffer` / `flush_diff`.

## Protokoły graficzne {#graphics-protocols}

Moduł: `core.term.render.graphics`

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

`create_graphics_renderer` wybiera automatycznie:

1. **Protokół graficzny Kitty** (base64 APC, preferowany)
2. **Sixel** akceptuje piksele RGB24. Inne formaty zwracają `IoErrorKind.Unsupported`, zanim renderer zapisze sekwencję sterującą.
3. **Obrazy wbudowane iTerm2** (OSC 1337)
4. **Tryb zastępczy Braille'a** (U+2800..U+28FF, działa wszędzie)

## Pokrętła wydajnościowe {#performance-knobs}

* **Alokacje.** `Buffer.new(w, h)` alokuje jedną listę `List<RenderCell>` o
  rozmiarze `w * h`; zmiana rozmiaru zdarza się rzadko. Unikaj tworzenia tymczasowych buforów `Buffer` w każdej
  klatce — mutuj bufor klatki w miejscu.
* **Kolejność nakładania stylów.** `buf.set_style(rect, style)` aktualizuje każdą komórkę;
  preferuj przekazywanie docelowego stylu bezpośrednio do `Buffer.set_string` i
  `RenderCell.set_char`, aby pominąć drugi przebieg.
* **Wrażliwość pomijania wierszy.** Jeśli aplikacja przerysowuje wszystko identycznie
  w każdej klatce, szybka ścieżka na poziomie wiersza gwarantuje emisję zera bajtów, a
  pętla blokuje się w `poll` przez cały budżet klatki.
