---
sidebar_position: 3
title: text
description: "Text, Char, stringhe di formattazione, regex, letterali etichettati, case-fold, TextBuilder, rappresentazioni testuali numeriche."
status: partial
status_detail: "Le API per testo e caratteri dispongono di copertura parziale nell'interprete e in modalità nativa. I controlli sui moduli coperti includono testo di base, caratteri, case folding, builder, formattazione, espressioni regolari, letterali etichettati, byte, copy-on-write e archiviazione. La formattazione numerica e i casi di regressione condivisi tra processi mantengono alcune limitazioni."
status_defects:
  - area: "text"
    summary: "Restano due blocchi ed entrambi compaiono solo quando più test condividono un processo: l'ordinamento tramite un confronto che restituisce Less e un fold che costruisce una stringa formattata. Nessuno dei due si riproduce in un programma isolato."
  - area: "char"
    summary: "Restano due sonde per un confronto ASCII insensibile alle maiuscole e per una classificazione di categoria generale."
  - area: "numeric"
    summary: "decimal è il modulo più debole dell'albero — la negazione su un ricevitore intero non effettua il dispatch e i fallimenti a valle derivano da questo. bigint è completo."
locale: "it"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/it/docs/stdlib/text"
---

# `core.text` — Testo UTF-8, Char, formattazione, regex {#core-text-utf-8-text-char-formatting-regex}

> **Legenda degli stati.** Vedere [sistema di badge di stato della stdlib](/it/docs/stdlib/overview#stdlib-status-badge-system).
>
> Il ricevitore `Text` è il tipo più utilizzato nella libreria standard dopo `Int`,
> quindi qualsiasi difetto in `Text` si propaga ampiamente. La suite di conformità in
> `core-tests/text/` fissa ogni comportamento dell'API pubblica con `@test`, ogni
> legge algebrica con `@property`/scansioni esaustive, ogni integrazione
> cross-stdlib con `@test` e ogni difetto attivo con un test di regressione
> marcato `@ignore`. Quando un difetto viene risolto, la rimozione di `@ignore`
> dovrebbe far passare immediatamente il test.

`Text` è il tipo stringa UTF-8 di Verum: mutabile in-place tramite `&mut`, con
archiviazione small-string per i valori brevi. I suoi campi sorgente sono
`{ptr: &unsafe Byte, len: Int, cap: Int}`. Il runtime traccia inoltre la proprietà
dello spazio di archiviazione; la sola capacità non identifica l'allocatore né
consente di liberare il buffer. Questi campi non definiscono un ABI esterno portabile.

- **Collocazione negli anelli (`core/rings.toml`):** `text.text`, `text.char` e `text.binary64` (parsing IEEE 754 decimale-a-binary64) risiedono nel **Ring 0 (`primitive`)**, e `Text` viene riesportato automaticamente da `core.prelude`. Il modulo ombrello `core.text` insieme a `format`, `regex`, `builder`, `case_fold`, `tagged_literals` e `numeric` risiedono nel **Ring 2 (`data`)**.
- **Percorso di mount:** `Text` è disponibile senza mount; importa helper aggiuntivi da `core.text.{...}`, `core.text.prelude.*` o da sottomoduli specifici (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`).

### Scegliere un'API per il testo {#choosing-a-text-api}

| Esigenza | API / Sottomodulo | Perché |
|---|---|---|
| Stringhe UTF-8 generiche | `Text` (`core.prelude`) | Mutazione in-place tramite `&mut`, archiviazione small-string, slicing UTF-8 completo e iteratori |
| Assemblaggio incrementale nei cicli | `TextBuilder` (`core.text.builder`) | Buffer preallocato che evita riallocazioni quadratiche durante l'accodamento |
| Corrispondenza ed estrazione di pattern | `Regex` (`core.text.regex`) | Motore di espressioni regolari in puro Verum, indipendente dal livello |
| Interpolazione e formattazione personalizzata | `f"..."` / `core.text.format` | Letterali di formattazione a tempo di compilazione più `Formatter`, conversione di base e helper `Display`/`Debug` |
| Confronto ASCII senza distinzione tra maiuscole e minuscole | `core.text.case_fold` | Case folding e confronto ASCII `NOCASE` compatibili con SQLite |
| Stringhe numeriche a precisione arbitraria | `core.text.numeric.{bigint, decimal, rational}` | Interi esatti (`BigInt`), decimali (`Decimal`, `BigDecimal`) e razionali |

## Avvio rapido {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### Conversioni in sintesi {#text-conversions}

| Da → A | Espressione idiomatica | Note |
|---|---|---|
| `Text` → `&Text` | `&s` (oppure `&"literal"`) | Prestito zero-copy; richiesto dai parametri `&Text` |
| `Text` → `&[Byte]` | `s.as_bytes()` | Slice di byte UTF-8 senza allocazione |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | Valida l'UTF-8 |
| Concatenazione ripetuta → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Evita riallocazioni quadratiche nei cicli |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | Parsing controllato che restituisce `Result` |
| Interi / decimali a precisione arbitraria | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) e `Decimal` |

| File | Contenuto | Stato |
|---|---|---|
| [`text.vr`](#text) | API UTF-8 di `Text`, iteratori (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | Classificazione di `Char`, codifica UTF-16, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — sette operazioni sul motore in puro Verum (`regex_engine.vr`), indipendente dal livello | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | validatori a runtime `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (SQLite `NOCASE` solo ASCII) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — costruzione incrementale di stringhe | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational`: stable; `Decimal`, `BigDecimal`: partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Vocabolario degli stati — condiviso con l'inventario di conformità (`core-tests/INVENTORY.md`); ogni riga dei moduli sopra e in [Conformità e limitazioni note](#conformance-defects) rimanda direttamente alla propria cartella della suite di conformità:

| Stato | Significato |
|---|---|
| **complete** | Tutto ciò che richiede **stable**, più la soglia di copertura stabilita dall'inventario di conformità per il punteggio massimo: leggi algebriche fissate da test basati su proprietà, integrazione cross-stdlib verificata e risultati dell'audit del modulo integrati o instradati. Un modulo **stable** viene promosso a **complete** quando questi requisiti sono soddisfatti: i due termini non sono sinonimi. |
| **stable** | Ogni metodo pubblico è sottoposto a test di conformità. Le leggi algebriche sono fissate da test basati su proprietà esaustivi o su domini ampi. L'integrazione cross-stdlib è verificata. Interprete e AOT concordano su ogni test. Sicuro per l'uso in produzione. |
| **partial** | Un sottoinsieme dell'API pubblica è testato per la conformità e stabile. Il resto è esercitato in `regression_test.vr` tramite test marcati `@ignore` che fissano i difetti specifici che bloccano la copertura. La superficie API non ignorata è sicura; tutto il resto è documentato per singolo modulo sotto «Conformità e limitazioni note». |
| **regression-only** | Il modulo è bloccato da difetti a monte della stdlib o del linguaggio. I test dell'API pubblica non passano ancora — esistono solo regressioni `@ignore` per fissare le forme dei bug. Evitare in produzione fino alla promozione. |
| **undocumented** | La documentazione in questo riferimento è autorevole, ma il modulo non è ancora stato instradato attraverso la suite di conformità `core-tests/`. La pagina corrente è uno snapshot best-effort del sorgente; può divergere dal comportamento a runtime. |
| **unverified** | La suite di conformità non è stata eseguita su questo modulo, quindi nulla in questa riga costituisce una misurazione. Distinto da **undocumented**: il modulo È instradato in `core-tests/`, ma non è stato registrato alcun risultato dal controllo di attività che ha iniziato a richiederne uno. |

`Text` implementa: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (e `FromStr` per ogni tipo primitivo tramite `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Costruzione {#construction}

```verum
let s: Text = "hello";                 // letterale statico (cap = 0)
let s2 = Text.new();                   // vuoto
let s3 = Text.with_capacity(64);       // pre-allocato; len() == 0
let s4 = Text.try_with_capacity(1024); // controparte fallibile
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // alias per from_utf8 (alias di compatibilità)
let s6 = Text.from_utf8_lossy(bytes);  // sostituisce UTF-8 malformato con U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD su surrogati spaiati
let s9 = Text.from_char('A');          // Text di un solo carattere
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // letterale di formattazione
```

### Lunghezza e capacità {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` conta i byte UTF-8 inizializzati, inclusi i byte NUL incorporati.
`char_count()` conta i valori scalari Unicode. `as_bytes()` prende in prestito i
byte inizializzati. La capacità residua e il terminatore NUL finale sono esterni a quella vista.

#### Tracciamento della capacità {#capacity-tracking}

`capacity()` è il numero di byte che lo spazio di archiviazione corrente può contenere. Un valore di testo
fisso riporta la propria lunghezza in byte. `Text.with_capacity(n)` produce un testo vuoto
con spazio per almeno `n` byte quando `n` è positivo. Richieste non positive
producono un testo vuoto con capacità zero.

Accodare oltre la capacità riservata fa crescere lo stesso valore di testo. Ad esempio,
inserire i byte per `a` e `b` in `Text.with_capacity(1)` lascia il
valore uguale a `"ab"` con una lunghezza in byte pari a due.

`Text.try_with_capacity(n)` segnala i fallimenti di allocazione tramite `AllocError`.
Quando l'aggiunta del terminatore causerebbe un overflow, restituisce
`AllocError.CapacityOverflow { requested: n }` prima di allocare.
`Text.with_capacity(n)` va in panic in caso di fallimento dell'allocazione.

Una copia posseduta preserva i byte inizializzati. La capacità residua appartiene al
singolo buffer. Usare `reserve` sulla copia quando necessita di spazio per ulteriori byte.

La copia nativa presuppone un record `Text` vivo e valido e un buffer di supporto valido;
non convalida puntatori unsafe arbitrari. Le variabili locali e i parametri posseduti
utilizzano la pulizia tipizzata con la proprietà dell'archiviazione fornita dall'operazione allocante.
Le assegnazioni a variabili locali possedute e a campi di record rilasciano lo spazio precedente; i byte dei letterali in pool
restano condivisi. La completa restituzione della memoria attraverso tutti i contenitori e le uscite eccezionali
non è ancora verificata. Vedere
[copia di valori posseduti](../language/references.md#copying-owned-values).

### Indicizzazione (basata su byte e su caratteri) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // byte grezzo
s.char_at(byte_idx)  -> Maybe<Char>            // char a partire da byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-esimo scalare Unicode
s.byte_index_of_char(n) -> Maybe<Int>          // offset in byte dell'n-esimo char
s.is_char_boundary(idx) -> Bool                // punto di suddivisione in byte sicuro
```

`Text` **non** è indicizzato per carattere — `s[i]` sarebbe ambiguo su UTF-8
ed è deliberatamente non fornito.

### Iterazione {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (suddivisione su '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — vedere sotto
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — vedere sotto
s.to_chars()     -> List<Char>     // scorciatoia collect-to-list, MATERIALIZZATA
```

La lista contiene un elemento per ciascun valore scalare Unicode, nell'ordine sorgente. Ad esempio, `"Aλ🙂".to_chars()` produce `['A', 'λ', '🙂']`. Un testo vuoto produce una lista vuota.

:::danger{title="matches e match_indices restituiscono VUOTO al Livello 0"}
Verificato, e si tratta di una risposta errata anziché di un crash:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // eseguito zero volte
```

Guidare l'iteratore manualmente mostra che già la prima chiamata `next()` risponde
`Maybe.None`, mentre i due passaggi eseguiti dal suo corpo — `slice` poi
`find` — hanno entrambi successo quando scritti nel sito di chiamata nello stesso
programma. Così un chiamante che conta le occorrenze ottiene zero e prosegue.

Usare `find` in un ciclo, avanzando oltre ogni occorrenza, finché il problema non sarà risolto.
:::

`lines`, `matches` e `match_indices` producono `Text` POSSEDUTI, non `&Text` —
`Lines.next` restituisce `Maybe<Text>`. Ogni riga è una nuova allocazione, quindi
suddividere un file di grandi dimensioni in righe costa nuovamente l'intero file. Il
ricevitore è `&self` e resta preso in prestito per la durata di vita dell'iteratore; sono
gli ELEMENTI a essere posseduti.

I quattro tipi di iteratore principali (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
implementano `Iterator`, `IntoIterator` e `FusedIterator`; `TextMatches`
e `TextMatchIndices` implementano `Iterator` e `IntoIterator`.

### Slicing {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // intervallo di byte
s.substring(start_byte, end_byte) -> Text      // intervallo di byte (delega a slice)
s.split_at(mid: Int) -> (Text, Text)           // suddivisione per byte
```

`slice(start_byte, end_byte)` convalida sia l'intervallo di byte (`0 <= start <= end <= s.len()`) sia i confini dei caratteri UTF-8 su entrambe le estremità, andando in panic se uno degli indici è fuori dai limiti o cade all'interno di un code point multi-byte:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Predicati {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // ogni char è is_numeric
s.is_alphabetic() -> Bool              // ogni char è is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // ogni char è is_whitespace; "" → false
s.is_blank() -> Bool                   // vuoto o solo spazi bianchi
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Ricerca {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // primo indice in byte (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // ultimo indice in byte
s.find_char(ch: Char) -> Maybe<Int>            // primo byte del char
s.index_of(needle: &Text) -> Maybe<Int>        // alias per find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // conteggio senza sovrapposizioni
s.count_matches(pattern: &Text) -> Int         // alias di count
```

### Suddivisione {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // parti A PARTIRE DA DESTRA
s.rsplitn(n: Int, sep: &Text) -> List<Text> // a partire da destra; il resto non
                                            //   suddiviso è l'ULTIMO elemento
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // mantiene il separatore
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // alias di split_whitespace
s.lines() -> Lines
```

> **Contratto sull'ordine di `rsplit`.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]` e
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — l'ordine standard del settore
> a partire da destra, fissato dai controlli `regression_z_rsplit*` in
> `core-tests/text/text/regression_test.vr`.

### Trimming e rimozione di prefissi/suffissi {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // singolo Char senza allocare un Text da 1 carattere
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(resto) se corrisponde, altrimenti None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // resto se corrisponde, altrimenti self
s.remove_suffix(suffix: &Text) -> Text
```

### Conversione di maiuscole e minuscole {#case-conversion}

```verum
s.to_uppercase() -> Text                       // Unicode completo
s.to_lowercase() -> Text
s.to_upper() -> Text                           // alias
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // più veloce; solo ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // primo carattere maiuscolo
s.to_title_case() -> Text                      // ogni parola in maiuscolo
s.swapcase() -> Text                           // maiuscolo↔minuscolo
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // in-place, &mut self
s.make_ascii_lowercase()
```

> **Conversione di maiuscole/minuscole in-place.** `make_ascii_*` è implementato come
> ricostruzione e assegnazione (`*self = self.to_ascii_*()`), comportamento corretto
> per ogni forma di `Text` (valore SSO inline, letterale statico, record sullo heap).
> La copertura distingue ciascuna rappresentazione tramite
> `regression_z_make_ascii_*` (una guardia per classe di rappresentazione).

### Sostituzione {#replacement}

`Text.replace` cerca da sinistra a destra e avanza oltre ogni corrispondenza.
Ad esempio, `"ababa".replace(&"aba", &"X")` restituisce `"Xba"`. Un pattern
vuoto preserva l'input. Se l'allocatore rifiuta la dimensione del
testo sostitutivo, la chiamata solleva un panic di allocazione.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // tutte le corrispondenze
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Mutazione (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Accoda cifre decimali con segno al buffer corrente. |
| `s.push_byte(b: Byte)` | presuppone un contesto UTF-8 valido |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### Riempimento (padding) e centratura {#padding-centering}

`pad_left`, `pad_right` e `pad_center` misurano la larghezza in valori scalari
Unicode. Ciascuna posizione di riempimento contiene un `Char` completo. Applicare un padding a `é7`
a sinistra fino a una larghezza di quattro con `界` produce `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // allineamento a destra, riempimento a sinistra
s.pad_right(width: Int, fill: Char) -> Text    // allineamento a sinistra, riempimento a destra
s.pad_start(width: Int, fill: Char) -> Text    // alias per pad_left
s.pad_end(width: Int, fill: Char) -> Text      // alias per pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // riempimento numerico con zeri
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size spazi
```

### Concatenazione / Join / Ripetizione / Inversione {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // per scalare Unicode
```

### Parsing e conversione {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // va in panic se non valido
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // consuma
s.encode_utf16() -> List<Int>
```

`parse_float()` accetta un decimale completo con segno, punto decimale ed
esponente opzionali. Arrotonda al valore binary64 più vicino, scegliendo il
significando pari in caso di punto medio esatto. Ad esempio, `"0.75"` è rappresentato
esattamente e `"5e-324"` arrotonda al più piccolo subnormale positivo. I valori
oltre la soglia di overflow arrotondano all'infinito con segno.

`to_float()` legge un prefisso decimale dopo gli spazi bianchi iniziali. Ad esempio,
`"  +.75tail".to_float()` restituisce `0.75`. Lo stesso input produce un
`ParseError` con `parse_float()`.

`FromStr` è implementato per `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool` e `Text` stesso (`Int64`/`ISize`, `USize` e `Float64` ereditano `FromStr`
tramite i rispettivi alias di coerenza dei protocolli `Int`, `UInt64` e
`Float`).

### Costruzione (incrementale) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // tramite AddAssign

// Concatenazione intensiva: preferire TextBuilder (vedere sotto)
```

### Insidie comuni {#pitfalls}

- **indice in byte ≠ indice in caratteri** — `s.find(&"…") -> Maybe<Int>` restituisce un
  offset in byte. Estrarre una slice tramite un offset in caratteri richiede `byte_index_of_char`
  o `char_indices()`.
- **L'archiviazione dei letterali è condivisa** — `truncate` crea uno spazio di archiviazione posseduto prima
  di accorciare un valore basato su letterale. Preserva i confini dei caratteri UTF-8
  e rifiuta lunghezze negative. `clear` utilizza la stessa operazione di troncamento.
- **Inserimento / estrazione su un `Text` mutabile** — i metodi di inserimento e
  rimozione di caratteri che coinvolgono la dereferenziazione `&mut Char` presentano limitazioni note
  su alcuni percorsi di dispatch; preferire `TextBuilder` o la costruzione basata su slice
  quando si costruiscono stringhe in modo incrementale.

### Tipi di errore {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // implementa Display, Debug, Eq
public type Utf16Error is { index: Int };              // implementa Display, Debug, Eq
public type ParseError is { public message: Text };    // implementa Display, Debug, Eq
```

---

## `Char` {#char}

`Char` è un valore scalare Unicode (fino a `U+10FFFF`, esclusi i
surrogati).

### Classificazione ASCII {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Classificazione Unicode {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Conversione {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // Unicode completo
c.make_ascii_uppercase()                                        // &mut self, in-place
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### Codifica UTF-8 / UTF-16 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3 o 4
c.len_utf16() -> Int                 // 1 o 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // restituisce i byte scritti
c.encode_utf16(buf: &mut [Int])  -> Int     // restituisce le unità di codice scritte
```

### Categorie Unicode {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` restituisce una delle 30 categorie definite da Unicode 17.0.
Ad esempio, `'ǅ'` è una lettera in maiuscoletto iniziale (titlecase) (`GeneralCategory.Lt`), e `'Ⅻ'` è un
numero lettera (`GeneralCategory.Nl`). La categoria `Cs` descrive i punti di codice
surrogati, che sono al di fuori dell'intervallo dei valori `Char` validi.
[Dati General_Category di Unicode](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Lettera
    | Mn | Mc | Me                                // Segno diacritico (Mark)
    | Nd | Nl | No                                // Numero
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Punteggiatura
    | Sm | Sc | Sk | So                           // Simbolo
    | Zs | Zl | Zp                                // Separatore
    | Cc | Cf | Cs | Co | Cn;                     // Altro
```

Predicati di gruppo (`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. Implementa `Debug`.

### `CharPattern` — protocollo predicato dei caratteri {#charpattern-character-predicate-protocol}

`CharPattern` è implementato da `Char` (corrisponde a se stesso), `fn(Char) -> Bool`
(predicato arbitrario), `AnyChar` (costruito da `char_any_of(&[c1, c2, ...])`)
e `CharRange` (costruito da `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // alias
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Testare singoli caratteri con CharPattern:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches accetta &Text; usa trim_matches_char per un singolo Char:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## Stringhe di formattazione — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // formato Debug
let hex = f"{byte:02X}";                 // esadecimale maiuscolo a 2 caratteri
let pct = f"{ratio:.2%}";                // percentuale a 2 decimali
let pad = f"{name:>20}";                 // allineamento a destra larghezza 20
let lz  = f"{n:05}";                     // riempimento con zeri larghezza 5
```

### Grammatica degli specificatori di formato {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Campo | Valori |
|---|---|
| `fill` | qualsiasi carattere (predefinito: spazio) |
| `align` | `<` sinistra, `>` destra, `^` centro |
| `sign` | `+` sempre, `-` solo negativi (predefinito), spazio per spazio iniziale |
| `#` | forma alternativa (`0x` per esadecimale, `0b` per binario, ...) |
| `0` | riempimento numerico con zeri |
| `width` | intero; oppure `*` per leggere dall'argomento successivo |
| `precision` | intero; controlla le cifre dei float / troncamento delle stringhe |
| `type` | `?` Debug, `x`/`X` esadecimale, `o` ottale, `b` binario, `e`/`E` scientifico, `%` percentuale |

### Esempi {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // tronca a 5 caratteri
```

---

## Formattazione {#formatting-write}

:::note{title="Protocollo sink di byte Write"}
`core.text.format` non definisce un protocollo `Write` separato — [`core.io.protocols.Write`](/it/docs/stdlib/io) è l'unico protocollo sink di byte in tutta la libreria standard. `core.text.format` fornisce `WriteError` / `WriteErrorKind`, riesporta i tipi canonici di formattazione da `core.base.protocols` e definisce protocolli specializzati di formattazione numerica e helper di stampa.
:::

### `WriteError` e `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` e `WriteError.buffer_full()` sono costruttori pubblici.
`WriteErrorKind` e `WriteError` implementano entrambi `PartialEq`, `Eq`, `Display` e `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // predefinito Left
public type Sign is Minus | Plus | Space;                 // predefinito Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| Operazione | Risultato |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Allineamento a sinistra, riempimento con spazi, segno meno per numeri negativi e output intero decimale. |
| `spec.with_width(w)` | Imposta la larghezza minima del campo. |
| `spec.with_precision(p)` | Imposta la precisione. |
| `spec.with_align(a)` | Seleziona l'allineamento a sinistra, a destra o al centro. |
| `spec.with_fill(c)` | Seleziona il carattere di riempimento. |
| `spec.zero_padded()` | Seleziona l'allineamento a destra e il riempimento con zeri. |
| `spec.with_type(t)` | Seleziona la base intera con `'b'`, `'o'`, `'x'` o `'X'`. |
| `spec.alternate_form()` | Include il prefisso della base, anche per lo zero. |

Ogni builder restituisce la specifica aggiornata. Ad esempio, un formattatore che usa
`FormatSpec.new().with_type('x').alternate_form()` scrive `0x0` per zero e
`-0x8000000000000000` per `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Il ricevitore in ogni implementazione `Display` / `Debug` (`TextFormatter` è un alias per `Formatter`, definito in `core.base.protocols` e riesportato da `core.text.format`). `Formatter` fornisce metodi inerenti di scrittura (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), accessor alle specifiche (`width`, `precision`, `align`, `fill`, `alternate`) e builder strutturati di debug (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`).

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Protocolli di formattazione specializzati {#specialized-formatting-protocols}

`core.text.format` definisce sei protocolli di formattazione specializzati per rappresentazioni numeriche alternative:

| Protocollo | Specifica di formato | Metodo | Impl integrata |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

Funzioni di formattazione di comodità in `core.text.format`:

```verum
int_to_text(n: Int) -> Text                      // decimale; gestisce Int.MIN in sicurezza
int_to_text_radix(n: Int, radix: Int) -> Text    // base 2..=36, cifre minuscole
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // precisione predefinita 6
format_upper_exp(value: &Float) -> Text          // precisione predefinita 6
```

### Helper di debug {#debug-helpers}

Un builder prende in prestito la propria destinazione fino al termine della formattazione. Usare `field` per
una struct o una tupla, `entry` per una lista o una mappa e `finish()` per scrivere la
rappresentazione. L'ordine dei membri corrisponde all'ordine in cui sono stati aggiunti i valori.

| Builder | Membri | Esempio di output |
|---|---|---|
| `DebugStruct` | Campi con etichetta | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Campi posizionali | `Pair(12, 7)` |
| `DebugList` | Valori | `[start, a, bc]` |
| `DebugMap` | Coppie chiave/valore | `{left: 1, right: 2}` |

Ad esempio, una funzione può accettare un builder di tupla mutabile e formattare entrambe
le coordinate tramite le rispettive implementazioni `Debug`.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Creare il builder con `let mut fields = out.debug_tuple("Pair")`, quindi passare
`&mut fields` e le due coordinate a `pair_fields`.

`DebugList.entries` accetta un `Iterator` il cui elemento implementa `Debug`.
I builder per mappe formattano ciascuna chiave prima del relativo valore. Quando un membro restituisce un
`FormatError`, il builder conserva quell'errore, salta i membri successivi
e lo restituisce da `finish()`. La destinazione mantiene il proprio testo precedente.
In caso di successo, il formattatore di destinazione applica la propria specifica di formato attiva
a ciascun componente che scrive.

### Funzioni di stampa (richiedono `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // puro
format_debug_text(s: &Text) -> Text                   // puro; Text con virgolette ed escape
format_display<T: Display>(value: &T) -> Text         // puro
dbg<T: Debug>(value: T) -> T                          // stampa su stderr, lascia passare
```

`FmtResult` è `Result<(), FormatError>` — il tipo di ritorno canonico di
`Display.fmt` e `Debug.fmt_debug`.

### Costanti del modulo e `core.text.prelude` {#module-constants-and-core-text-prelude}

Definite in `core/text/mod.vr`:

```verum
public const SSO_CAPACITY: Int = 23;                // capacità inline in byte per small-string
public const MAX_UTF8_BYTES: Int = 4;               // numero massimo di byte UTF-8 per Char
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

Per i file che eseguono intensa formattazione e output su stdout/stderr, `mount core.text.prelude.*;` porta nello scope `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter` e `FormatSpec` con un solo mount.

---

## Regex {#regex}

`Regex.new(pattern)` compila un pattern una sola volta. Restituisce `Result<Regex, RegexError>`. Un errore di parsing segnala l'offset in byte in cui il parsing si è interrotto. Conservare il valore `Regex` per cercare in più testi o applicare più operazioni allo stesso testo.

| Metodo | Risultato | Significato |
|--------|-----------|-------------|
| `is_match(text)` | `Bool` | Se esiste una corrispondenza |
| `find(text)` | `Maybe<Text>` | Prima corrispondenza |
| `find_all(text)` | `List<Text>` | Tutte le corrispondenze non sovrapposte |
| `replace(text, replacement)` | `Text` | Sostituisce la prima corrispondenza |
| `replace_all(text, replacement)` | `Text` | Sostituisce ogni corrispondenza |
| `split(text)` | `List<Text>` | Segmenti di testo tra le corrispondenze |
| `captures(text)` | `Maybe<List<Text>>` | Corrispondenza intera seguita dalle catture numerate |
| `as_str()` | `Text` | Pattern originale |

### Motore {#engine}

Tutte e sette le operazioni di matching prendono in prestito lo stesso programma compilato. Il [matcher è scritto in Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Il matcher supporta i seguenti costrutti.

| Funzionalità | Note |
|--------------|------|
| letterali, `\.` `\$` `\\` `\n` `\t` `\r` | letterali con escape |
| `[a-z]`, `[^…]` | intervalli + escape dentro classe |
| `\d \w \s` / `\D \W \S` | semantica ASCII |
| `.` | qualsiasi byte tranne `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | greedy, su QUALSIASI atomo incl. i gruppi |
| `(…)` | catture posizionali; i quantificatori di gruppo usano la cattura dell'ultima ripetizione |
| `a\|b` (a livello superiore e raggruppato) | alternanza leftmost-first |
| `^` `$` | ancore |

Il matcher utilizza il backtracking. Ripetizioni ambigue possono richiedere un tempo esponenziale nella lunghezza dell'input.

### Sintassi di sostituzione {#replacement-syntax}

Entrambi i metodi di sostituzione interpretano `$0` come l'intera corrispondenza, `$1`, `$2` e i numeri successivi come gruppi di cattura e `$$` come un singolo dollaro letterale. Consumano tutte le cifre decimali consecutive in un numero di gruppo. Un gruppo mancante o che non ha partecipato contribuisce con una stringa vuota. Un dollaro seguito da testo ordinario, come `$x`, rimane letterale.

### Gruppi di cattura {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

Un gruppo che non ha partecipato contribuisce con una stringa vuota.

---

## Letterali etichettati (tagged literals) {#tagged-literals}

Validatori a compile-time e a runtime per letterali stringa etichettati.
Etichette riconosciute (ciascuna compila in un controllo a runtime `validate_<tag>(literal_text)`; panic su `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (escape predefinito)
url#"https://example.com/search?q=${q}"        // → Url (codifica URL)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Validatori a runtime {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // deve iniziare con { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // deve iniziare con SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (insensibile alle maiuscole);
public fn validate_uri(s: Text)  -> Bool   // deve contenere ://;
```

Questi validatori sono controlli di **forma strutturale**, non parser completi —
rifiutano input palesemente malformati ma non garantiscono la
validità sintattica. Per una validazione completa, instradare il valore attraverso un
parser dedicato (`json.parse(&t)`, `sql.parse(&t)`, ...).

Le etichette sconosciute diventano definibili dall'utente tramite `@meta_macro` — vedere
[metaprogrammazione](/it/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Costruzione incrementale di testo senza allocazioni ripetute. Supportato da un
singolo buffer `Text` crescente; costo ammortizzato O(1) per byte.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // accoda '\n'

let s = b.build();                       // clona il buffer (builder riutilizzabile)
let s2 = b.into_text();                  // consuma il builder
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // accoda text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // clona
b.into_text() -> Text                      // consuma
b.clone()     -> TextBuilder
```

Implementa `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Confronto case-folded (insensibile alle maiuscole) {#case-folded-comparison}

Case folding su sottoinsieme ASCII — corrisponde alla semantica di collation
`NOCASE` documentata di SQLite. I byte non-ASCII passano invariati; per il
case folding Unicode completo (`CaseFolding.txt`, stato = C+S+T) adottare il
pacchetto `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Folding
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// Confronto — non alloca; insensibile alle maiuscole byte per byte
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Funzione | Comportamento |
|----------|---------------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; identità altrimenti |
| `fold_byte_ascii(b)` | Variante byte — chiamante pre-verificato ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Minuscolo ASCII sull'intera stringa; non-ASCII invariati |
| `compare_ascii_nocase(a, b)` | `Ordering` — lessicografico sui byte sottoposti a fold |
| `equal_ascii_nocase(a, b)` | Uguaglianza booleana, uscita anticipata |

Usato da `core.database.sqlite.native.l2_record.collation.NOCASE`,
che è la collation esposta nativamente dal port SQLite.

---

## Rappresentazioni testuali numeriche {#numeric-text-representations}

Cinque sottomoduli sotto `core.text.numeric` (vedi [`core.text.numeric`](./decimal.md) per il riferimento completo):

| Modulo | Tipo | Scopo |
|---|---|---|
| `decimal` | `Decimal` *(campi privati `coefficient`, `scale`)* | Precisione fissa (scala 0..=18, coefficiente `Int` con segno a 64 bit). Codec PG `NUMERIC`. Carichi di lavoro finanziari. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Intero con segno a precisione arbitraria (blocchi in base `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal` *(campi privati `coefficient`, `scale`)* | Fratello di `Decimal` con coefficiente `BigInt`. Scala fino a 1024. |
| `rational` | `Rational` *(campi privati `numerator`, `denominator`)* | Aritmetica razionale esatta in forma canonica ridotta (MCD euclideo). |
| `modular` | (funzioni libere) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

Copertura dei protocolli standard in `core.text.numeric`:

- `Decimal` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord`.
- `RoundingMode` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` ed `Eq`.
- `BigInt`, `BigDecimal` e `Rational` implementano ciascuno `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord`.
- Tutti e cinque i tipi di errore (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) implementano `Clone`, `Display`, `Debug`, `PartialEq` ed `Eq`.

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode` è `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` è uno tra:
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

Costanti: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
La moltiplicazione è schoolbook O(N×M); la divisione usa l'Algoritmo D di Knuth.

### `BigDecimal` {#bigdecimal}

Stessa superficie di `Decimal` ma con coefficiente `BigInt`. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Aritmetica razionale esatta. Sempre canonica (ridotta tramite MCD). L'API include
`add` / `sub` / `mul` / `div` / `reciprocal` oltre a `parse_rational`.

### `modular` {#modular}

Funzioni libere di teoria dei numeri su `BigInt`:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) con a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Note di implementazione {#implementation-notes}

- **Archiviazione**: l'interprete può codificare fino a sei byte UTF-8 direttamente in
  un valore. Valori più grandi utilizzano un descrittore e uno spazio di archiviazione per i byte. L'archiviazione nativa
  ha una rappresentazione separata; nessuno dei due layout costituisce un ABI portabile a livello di sorgente.
- **Decodifica UTF-8.** In caso di fallimento, `from_utf8` restituisce un `Utf8Error` il cui
  `valid_up_to()` fornisce la lunghezza in byte del prefisso valido.
  `from_utf8_lossy` emette un U+FFFD per ciascuna sottoparte massimale di una sequenza
  malformata. Ad esempio, `E2 82 41` decodifica in `�A`, e `FF FF` decodifica in
  `��`. Il metodo pubblico `push_byte` si aspetta che il chiamante preservi UTF-8
  valido. Usare una collezione di byte per input arbitrari.
  [Unicode Standard, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` vs `Text`**: `&Text` è la forma presa in prestito (economica da passare);
  `Text` è posseduto. Protocolli come `AsRef<Text>` consentono alla maggior parte delle API di accettare entrambi.
- **Costo di concatenazione**: `s + &t` alloca un nuovo `Text`. Per costruzioni
  intensive, usare `TextBuilder`.

## Esempio — contatore di frequenza delle parole {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## Conformità e limitazioni note {#conformance-defects}

La suite `core-tests/text/` fissa il contratto attraverso ogni sottomodulo:

| Sottomodulo | Stato | Suite di conformità e note correnti |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — la disambiguazione dei nomi con ambito di mount per `core.text.ParseError` vs `core.cli.error.ParseError` resta limitata nel codice utente AOT. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — la classificazione Unicode di base e la codifica superano i test sotto l'interprete; restano tracciate regressioni su casi limite minori. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — il case folding solo ASCII (semantica SQLite `NOCASE`; i byte non ASCII passano invariati) supera i test sotto l'interprete. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — la costruzione incrementale di testo supera i test sotto l'interprete. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — utilizza binding locali di dereferenziazione espliciti per gli helper di formattazione `&Primitive` (vedere sotto). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — compilazione regex in puro Verum, ricerca, cattura, suddivisione e sostituzione superano i test sotto l'interprete. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — i validatori strutturali per letterali etichettati JSON, SQL e URI superano i test sotto l'interprete. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — la negazione aritmetica e le operazioni dipendenti restano parziali. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — l'aritmetica intera a precisione arbitraria supera i test sotto l'interprete. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — i costruttori e le guardie di segno superano i test; addizione e moltiplicazione restano parziali. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — l'aritmetica razionale ridotta esatta supera i test sotto l'interprete. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — MCD, elevamento a potenza/inverso/radice quadrata modulare, primalità e CRT superano i test sotto l'interprete. |

### Principali limitazioni del compilatore e del runtime {#highest-leverage-open-defects}

Due limitazioni a livello di compilatore influiscono sugli utenti a valle di `core.text`:

| Area | Limitazione corrente |
|---|---|
| Risoluzione dei nomi con ambito di mount in AOT | Nelle build AOT native, `ParseError` non qualificato nel codice utente può collidere tra `core.text.ParseError` e `core.cli.error.ParseError`; qualificare esplicitamente il percorso quando entrambi i moduli sono montati. |
| Auto-dereferenziazione dei riferimenti sui primitivi | Chiamare un metodo con ricevitore per valore direttamente su un parametro `&Primitive` (`value.to_hex()`) può passare i bit del riferimento anziché lo scalare dereferenziato; `core.text.format` evita questo problema tramite binding locali di dereferenziazione espliciti. |

#### Contratto di formattazione {#formatting-contract}

Le funzioni libere della libreria standard della forma `public fn f(value: &Primitive)` che
chiamano un metodo value-self su `value` materializzano la dereferenziazione tramite un
binding locale:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // materializza in un nuovo registro Int
    v.to_hex()
}
```

Chiamare `value.to_hex()` direttamente passa il registro del riferimento CBGR anziché
il valore `Int` dereferenziato, e `(*value).to_hex()` viene ripiegato nuovamente nella
stessa forma di dispatch nell'interprete. Materializzare `let v: Int = *value;`
garantisce che il valore scalare venga passato correttamente (lo stesso schema usato da
`format_lower_exp` e `format_upper_exp` tramite `float_to_exp(*value, 6, false)`).

#### Contratto di dispatch dei metodi sui tipi primitivi {#architectural-rule-pinned-by-the-b-close}

I tipi primitivi che condividono un tipo di runtime NaN-boxed sottostante (`Char → Int`,
`Byte → Int`, `Float32 → Float`) richiedono gestori di dispatch dei metodi espliciti per
i metodi con argomenti `&mut` il cui lowering `@intrinsic("...")` non si attiva nei
normali siti di chiamata di metodo dell'utente (come `ch.encode_utf8(...)`), poiché
il dispatch dinamico dei metodi usa come chiave il tipo a runtime del ricevitore.

## Vedi anche {#see-also}

- [`base`](/it/docs/stdlib/base) — protocolli `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/it/docs/stdlib/io) — `Read` / `Write` per I/O testuale in streaming.
- [`collections`](/it/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Linguaggio → tipi di raffinamento](/it/docs/language/refinement-types) — es. `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
