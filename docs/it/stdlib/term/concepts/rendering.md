---
sidebar_position: 4
title: Rendering
description: Celle, buffer, diff, output sincronizzato — come un frame diventa byte del terminale.
locale: "it"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/it/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "Guida concettuale a core.term.render; core-tests/term/render/viewport e il rendering headless dei widget su Buffer passano sotto l'interprete (partial), mentre core-tests/term/render/{diff, graphics} rimangono non verificati."
---

# Rendering {#rendering}

Un `Frame` è una vista di sola scrittura su un `Buffer`. Un `Buffer` è una
`List<RenderCell>` piatta indicizzata da `y * width + x` (`core.term.render`
riesporta `RenderCell` come `Cell`). Ogni cella memorizza un cluster di grafemi
esteso (testo UTF-8) insieme al suo `Style`.

```verum
public type RenderCell is {
    grapheme: Text,    // cluster esteso UAX #29, ad es. "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // seconda cella di un cluster largo
};
```

## Avvio rapido {#quick-start}

Alloca un `Buffer` headless, scrivi testo formattato alle coordinate delle celle e verifica i limiti:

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

## Doppio buffering {#double-buffering}

Il `Terminal` possiede due buffer:

```mermaid
flowchart LR
    V[model.view] -->|scrittura| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T["Byte del terminale"]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)` riempie `next`.
* `flush_diff` scorre `prev` e `next` cella per cella ed emette le sequenze di
  escape minime per effettuare la transizione `prev → next` sul terminale reale.
* I buffer vengono scambiati; il vecchio `next` diventa il nuovo `prev`.

Per un modello che disegna direttamente, chiama `terminal.begin_frame()?` per ripulire
il buffer di disegno e rilevare eventuali ridimensionamenti del terminale. Passa
`terminal.frame_mut()` alla vista, poi chiama `terminal.present()?` per scrivere le
modifiche e applicare la posizione richiesta del cursore. `terminal.draw(callback)` esegue
gli stessi tre passaggi.

Dopo `terminal.init()?`, chiama `terminal.restore()` per ripristinare il cursore,
uscire dallo schermo alternativo e ripristinare le impostazioni di input originali.
Il ripristino tenta ogni passaggio acquisito e restituisce il primo errore di I/O. Puoi
riprovare dopo un errore. Ripetere un ripristino già riuscito non produce alcun output sul terminale.

## Algoritmo di diff {#diff-algorithm}

`flush_diff` dispone di tre percorsi rapidi:

| Percorso rapido | Condizione | Byte emessi |
|---|---|---|
| **Salto riga** | Intera riga identica in `prev` e `next` | 0 |
| **Avanzamento naturale** | La cella successiva è `(cursor_x + 1, cursor_y)` | 0 (solo la cella) |
| **Singolo CUF/CUB** | Il movimento è orizzontale sulla stessa riga | `ESC [ n C` o `ESC [ n D` |
| Fallback | Qualsiasi altro spostamento | `CUP (y;x)` assoluto |

Le transizioni di stile vengono aggregate: celle successive con lo stesso stile condividono
una sola sequenza SGR. Quando un modificatore viene *rimosso* (ad esempio passando da grassetto a
non grassetto), l'algoritmo emette `CSI 0 m` per reimpostare e poi ristabilisce
lo stile di destinazione — la maggior parte dei terminali non dispone di un SGR a singolo byte per «togliere il grassetto».

## Output sincronizzato (Mode 2026) {#synchronized-output-mode-2026}

L'intero frame viene racchiuso così:

```
ESC [ ? 2026 h   (inizio aggiornamento sincronizzato)
 … tutto il diff …
ESC [ ? 2026 l   (fine)
```

I terminali conformi bufferizzano l'intera sequenza ed effettuano il commit in modo atomico
oppure restano sul vecchio frame — nessuno strappo visivo. I terminali non compatibili ignorano
la sequenza di modalità privata DECSET/DECRST (`?2026h` / `?2026l`) e renderizzano come se non ci fosse.

## Larghezza delle celle (Unicode) {#cell-widths-unicode}

`RenderCell.width()` (accessibile come `Cell.width()`) viene calcolato da
`grapheme_width()`, che approssima UAX #11 + UTS #51:

* **0 colonne** — segni combinanti (Mn/Me, molti sistemi di scrittura), ZWJ, selettori di
  variazione, caratteri di formattazione BiDi, trattino morbido.
* **2 colonne** — East Asian Wide / Fullwidth, ideogrammi unificati CJK,
  sillabe Hangul, Extended_Pictographic.
* **override di presentazione emoji** — una base pittografica + `U+FE0F` (VS16)
  viene forzata a 2 colonne; una pittografica + `U+FE0E` (VS15) torna a 1.
* **bandiere** — due Regional Indicator Symbols adiacenti nel cluster occupano
  insieme 2 colonne.

I cluster larghi occupano due celle adiacenti; la seconda è contrassegnata con `skip` in modo
che il renderer diff non emetta un mezzo glifo spurio.

## Modalità viewport {#viewport-modes}

```verum
// Riesportato da `core.term.render` come `Viewport` (alias di `RenderViewport`)
public type Viewport is
    | Fullscreen                       // occupa l'intero terminale
    | Inline { public height: Int }    // ultime `height` righe, scrollback sopra
    | Fixed { public area: Rect };     // rettangolo esplicito, per l'incorporamento
```

`core.term.render.viewport` definisce `Viewport` (`RenderViewport`) per modellare
la geometria di rendering a schermo intero, inline e a regione fissa. Attualmente,
`Terminal.new()` inizializza sempre `Fullscreen` e `Terminal.enter()` entra
nello schermo alternativo incondizionatamente; le sessioni inline e a regione fissa devono
essere gestite direttamente su `RawTerminal` e `Buffer` / `flush_diff`.

## Protocolli grafici {#graphics-protocols}

Modulo: `core.term.render.graphics`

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

`create_graphics_renderer` seleziona automaticamente:

1. **Protocollo grafico Kitty** (APC base64, preferito)
2. **Sixel** accetta pixel RGB24. Gli altri formati restituiscono `IoErrorKind.Unsupported` prima che il renderer scriva una sequenza di controllo.
3. **Immagini inline iTerm2** (OSC 1337)
4. **Fallback Braille** (U+2800..U+28FF, funziona ovunque)

## Parametri di prestazione {#performance-knobs}

* **Allocazioni.** `Buffer.new(w, h)` alloca una sola `List<RenderCell>` di
  dimensione `w * h`; il ridimensionamento è raro. Evita di creare `Buffer` usa e getta a ogni
  frame — modifica sul posto il buffer del frame.
* **Ordine di applicazione dello stile.** `buf.set_style(rect, style)` aggiorna ogni cella;
  preferisci passare direttamente lo stile di destinazione a `Buffer.set_string` e
  `RenderCell.set_char` per saltare il secondo passaggio.
* **Sensibilità al salto riga.** Se la tua app ridisegna tutto in modo identico
  a ogni frame, il percorso rapido a livello di riga garantisce che non venga emesso alcun byte e che
  il ciclo resti bloccato in `poll` per l'intero budget del frame.
