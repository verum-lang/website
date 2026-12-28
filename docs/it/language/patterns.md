---
sidebar_position: 9
title: Pattern
description: "Documentazione di Verum: Pattern."
locale: "it"
canonicalId: "language/patterns"
canonicalSha256: "a78a727750eca339"
slug: "/it/docs/language/patterns"
---

# Pattern {#patterns}

I pattern compaiono nei rami di `match`, nei binding `let`, nei parametri delle funzioni,
in `if let`, `while let` e `for`.

## Pattern semplici {#simple-patterns}

| Pattern | Corrispondenza |
|---------|----------------|
| `42`, `"str"`, `true`, `'c'` | letterale esatto |
| `x`, `name` | associa il valore |
| `_` | qualsiasi cosa, nessun binding |
| `..` | resto (in tuple / array / record) |
| `mut x` | associa e contrassegna come mutabile |
| `ref x` | prende in prestito in modo immutabile il valore abbinato |
| `ref mut x` | prende in prestito in modo mutabile il valore abbinato |

## Prendere in prestito il payload delle varianti {#borrowing-variant-payloads}

Scegli l'input del `match` in base alla necessità di ispezionare o modificare il
valore originale. Il matching su `&value` prende in prestito i suoi payload in modo immutabile; il matching su
`&mut value` li prende in prestito in modo mutabile. Un metodo chiamato su un binding mutabile del payload
aggiorna il payload originale, anche quando la variante è un campo di un record.

Un riferimento al payload può anche essere il risultato di `match`. Continua a prendere in prestito
la propria sorgente dopo la fine dello scope del pattern: la variante originale non può essere
sostituita finché quel riferimento resta attivo. Ogni ramo che raggiunge la
continuazione contribuisce alla sua possibile sorgente; un ramo che esce dalla
funzione non contribuisce alcun risultato lì. Restituire un riferimento a uno spazio locale
non estende il tempo di vita di tale spazio.

Alcuni prestiti vengono trattenuti in modo conservativo fino al termine del blocco che li racchiude.
Usa un blocco che restituisca un risultato di proprietà (*owned*) quando il codice successivo deve mutare
il valore originale dopo l'ispezione.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

Un pattern `ref mut` esplicito prende in prestito un singolo campo del payload. Questo funziona
sia con varianti a tupla sia con varianti a campi nominati. Assegna attraverso il riferimento
con `*binding = value`:

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` rende assegnabile il binding locale; non richiede un prestito
mutabile del campo originale. Usa `ref mut` o un input di match mutabile quando la
modifica deve raggiungere il valore originale. Un prestito immutabile non consente la
mutazione. Gli esempi sopra vengono eseguiti tramite l'interprete.

## Tuple e array {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## Record {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// Disponibile anche: forma abbreviata dei campi
let User { id, email, .. } = user;
```

## Varianti {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## Intervalli {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` è esclusivo; `..=` è inclusivo.

## Pattern OR {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## Pattern AND {#and-patterns}

`&` richiede che ogni pattern costituente corrisponda. Un binding non rimuove la
restrizione di un altro costituente:

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## Guardie {#guards}

Una guardia è una condizione booleana valutata dopo che il relativo pattern ha avuto corrispondenza:

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

Un ramo condizionale non fornisce una copertura incondizionata. Il checker ordinario sui
sorgenti non dimostra automaticamente espressioni di guardia arbitrarie: persino
condizioni matematicamente complementari richiedono un ramo di copertura incondizionato,
a meno che la loro copertura non sia stabilita indipendentemente da un percorso di prova supportato.

## Verifica di copertura {#coverage-checking}

Il compilatore verifica la copertura per booleani, tipi somma, `Int` e `Float` sia nelle
espressioni annotate sia in quelle inferite. Gli intervalli `Int` vengono verificati sull'intero
dominio con segno a 64 bit, con estremi inclusivi ed esclusivi esatti. Ad esempio,
questa partizione non necessita di wildcard:

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

I raffinamenti interi possono restringere il dominio che deve essere coperto. Il checker sui
sorgenti riconosce confronti tra il soggetto dichiarato e letterali interi,
combinati con `&&`, `||` e `!`, inclusi i raffinamenti annidati:

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

I predicati non supportati non stabiliscono un dominio più ristretto né giustificano un
controesempio. Ad esempio, un vincolo modulo necessita di una copertura incondizionata
quando il verificatore di copertura non riesce a determinare i suoi valori ammissibili. Verificare
alcuni valori di un intervallo non stabilisce mai la copertura dell'intero intervallo.

I pattern letterali `Float` utilizzano l'uguaglianza IEEE. Includi un fallback: `NaN` non è
uguale ad alcun letterale in virgola mobile. I pattern OR combinano la copertura; i pattern AND
la intersecano.

Un caso mancante accertato produce `E0601`. Quando i rami condizionali impediscono di
stabilire la copertura, la diagnostica segnala che **la copertura non è stabilita** (*coverage is not established*);
non presenta un candidato non dimostrato come controesempio. Verum Studio e LSP
preservano questa distinzione.

L'analisi di copertura non è completa per tutti i pattern composti. Alcuni pattern annidati di
record, array, test di tipo e vista producono `W0601` quando la copertura non può
essere stabilita. Questo avviso non certifica la totalità. Se nessun ramo corrisponde a
runtime, l'interprete segnala un match non esaustivo; non esegue
incondizionatamente l'ultimo ramo.

## Test di tipo {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` è un pattern che corrisponde a valori il cui tipo a runtime è `T`
e restringe il binding. Esiste anche come espressione per predicati
booleani:

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## Pattern di riferimento {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // dereferenzia poi destruttura
    &(ref a, _)  => ...,     // mantieni `a` come riferimento
}
```

## Pattern attivi {#active-patterns}

I pattern attivi sono matcher nominati e definiti dall'utente. Esistono in due varianti:

### Totali (ritorno booleano) {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### Parziali (ritorno `Maybe` — estraggono un valore) {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(s: Text) -> Maybe<Int> = parse_int(s);

match input {
    ParseInt()(n) => f"got {n}",
    _             => "not a number",
}
```

## Resto {#rest}

`..` salta campi o elementi:

```verum
let Point { x, .. } = p;              // ignora gli altri campi
let [first, .., last] = xs;           // primo e ultimo, ignora la parte centrale
match tuple { (a, _, _, d) => ..., }  // basato sulla posizione (per le tuple)
```

## Esaustività {#exhaustiveness}

Le espressioni `match` vengono verificate per la copertura su `Bool`, tipi somma
(`Variant`), `Int` e `Float` (inclusi i riferimenti e i raffinamenti interi
riconosciuti). I casi mancanti producono `E0601`; i pattern annidati complessi in cui la
copertura completa della matrice non può essere stabilita emettono `W0601` (vedi
[Verifica di copertura](#coverage-checking)).

### Come viene decisa l'esaustività {#how-exhaustiveness-is-decided}

Ogni ramo diventa una riga in una matrice di copertura; ciascuna colonna corrisponde a
una componente dello scrutinee. L'algoritmo pone due domande:

1. **Ogni valore è raggiungibile?** — per ogni costruttore del
   tipo dello scrutinee, verifica che qualche riga lo copra. I costruttori mancanti
   producono `E0601`.
2. **Ogni ramo è utile?** — una riga successiva è *utile* solo se
   corrisponde a qualcosa a cui nessuna delle righe precedenti corrisponde. Le righe ridondanti
   producono `W0602 unreachable pattern`.

Copertura per ciascun tipo di pattern:

| Tipo di pattern | Trattamento |
|-----------------|-------------|
| Wildcard / identificatore | Copre tutto (termina l'analisi) |
| Letterale | Copre esattamente un valore |
| Variante / record / tupla | Ricorsivo: scomposizione a prodotto o somma |
| Intervallo | Aritmetica degli intervalli — rilevamento di lacune e sovrapposizioni |
| Or | Unione delle alternative |
| And | Intersezione conservativa (più restrittiva di ciascuno) |
| Guardia | **Conservativo** — trattato come *può fallire* |
| Attivo (`Bool`) | Conservativo, come una guardia |
| Attivo (`Maybe<T>`) | Corrispondenza su costruttore, come `Some/None` |
| Attivo (che restituisce una variante) | Esaustività completa sulle varianti restituite |
| TypeTest (`x is T`) | Copertura sulle varianti del tipo testato |
| Stream | Casi nil / singolo / due o più |

### Le guardie non dimostrano mai l'esaustività (per impostazione predefinita) {#guards-never-prove-exhaustiveness-by-default}

Poiché una guardia può risultare falsa, un `match` i cui rami sono tutti
protetti da guardia **non** è esaustivo:

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` non coperto — entrambe le guardie sono false per x == 0
}
```

Aggiungi un ramo senza guardia (`0 => zero()` o `_ => other()`) per chiudere il
`match`.

### Verifica delle guardie con SMT {#guard-verification-with-smt}

Attiva la verifica formale SMT delle guardie booleane e aritmetiche con
`@verify(formal)` quando la verifica SMT delle guardie è abilitata:

```verum
@verify(formal)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT dimostra che le tre guardie partizionano Int
    }
}
```

Il solutore dimostra (o confuta) che la disgiunzione delle guardie copre il
tipo dello scrutinee. I casi indimostrabili degradano a `W0603 match with all
guarded patterns (may fail)` invece di passare silenziosamente.

### Pattern attivi che restituiscono varianti {#variant-returning-active-patterns}

Un pattern attivo personalizzato che restituisce un *tipo somma* consente al compilatore di
dimostrare l'esaustività anche se il `match` appare definito dall'utente:

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // dimostrato esaustivo — nessun wildcard necessario
}
```

### Rilevamento della sovrapposizione di intervalli {#range-overlap-detection}

Gli intervalli sovrapposti attivano `W0606` e il compilatore suggerisce una
partizione:

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### Codici di errore e avviso {#error-and-warning-codes}

| Codice | Gravità | Significato |
|--------|---------|-------------|
| E0601  | errore  | pattern match non esaustivo |
| W0602  | avviso  | pattern irraggiungibile |
| W0603  | avviso  | tutti i rami hanno una guardia — il match potrebbe fallire |
| E0604  | errore  | pattern non valido per il tipo dello scrutinee |
| W0605  | avviso  | `is T` su un tipo concreto (ridondante) |
| W0606  | avviso  | pattern a intervalli sovrapposti |
| W0607  | avviso  | intervallo interamente coperto da rami precedenti |

### Opzioni di configurazione {#configuration-knobs}

Il verificatore di esaustività espone quattro superfici di configurazione,
ciascuna delle quali controlla direttamente il comportamento dell'analisi
attraverso i propri campi. Il `ExhaustivenessConfig` principale e la variante
per pattern dipendenti condividono la stessa semantica di emissione — attivare
o disattivare `warn_all_guarded` o `max_witnesses` produce lo stesso
comportamento osservabile attraverso entrambi i verificatori.

#### `ExhaustivenessConfig` (percorso principale) {#exhaustivenessconfig-main-path}

| Campo               | Predefinito | Cosa controlla                                       |
|---------------------|-------------|------------------------------------------------------|
| `max_witnesses`     | `3`         | Tronca l'enumerazione dei casi scoperti dopo che il controllo standard / sensibile ai raffinamenti ha riempito la lista. `0` significa «illimitato»; qualsiasi valore positivo limita l'enumerazione per contenere la dimensione diagnostica su scrutinee a cardinalità esplosiva. |
| `check_redundancy`  | `true`      | Attiva/disattiva la passata di ridondanza sulla matrice. |
| `warn_all_guarded`  | `true`      | Quando ogni pattern in un `match` non vuoto porta una guardia, emette l'avviso W0603 `AllGuarded` nella lista `warnings` del risultato. |
| `use_refinement`    | `true`      | Instrada i tipi raffinati (`Int{x: x > 0}` ecc.) attraverso l'analisi sensibile ai raffinamenti che elimina i casi impossibili. |
| `use_smt_guards`    | `false`     | Interruttore generale sul percorso di verifica delle guardie basato su SMT. Il percorso richiede inoltre che `guard_verifier` sia `Some` (i chiamanti iniettano da `verum_smt::exhaustiveness_backend::SmtGuardVerifier`). |
| Timeout query sulle guardie | `100` ms | Inoltrato in `SmtGuardConfig.timeout_ms` quando viene eseguita la verifica formale delle guardie. |
| `guard_verifier`    | `None`      | `&dyn GuardVerifier` iniettato opzionalmente (trait Rust interno al compilatore in `verum_types`; le implementazioni concrete dell'adattatore risiedono in `verum_smt`). |

#### `CacheConfig` {#cacheconfig}

| Campo                     | Predefinito | Cosa controlla                                 |
|---------------------------|-------------|------------------------------------------------|
| `max_entries`             | `10_000`    | Soglia di rimozione in stile LRU.              |
| `max_age`                 | `5 min`     | Scadenza per singola voce prima del ricalcolo. |
| `enable_structural_cache` | `true`      | Interruttore generale. Quando è `false`, `get` restituisce sempre miss e `put` è un'operazione nulla — utile per verificare la correttezza o eseguire il debug degli invarianti della cache. |
| `track_type_definitions`  | `true`      | Inserisce l'hash delle definizioni di tipo nella chiave di cache così da invalidare le voci dipendenti quando un tipo viene ridefinito. |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| Campo                     | Predefinito | Cosa controlla                                       |
|---------------------------|-------------|------------------------------------------------------|
| `max_witnesses`           | `3`         | Limita il numero di casi scoperti enumerati.         |
| `check_redundancy`        | `true`      | Attiva/disattiva la passata di ridondanza sulla matrice. |
| `warn_all_guarded`        | `true`      | Emette la diagnostica W0603 `AllGuarded` quando ogni pattern porta una guardia. Esposto tramite `warn_all_guarded_enabled()`. |
| `use_smt_for_guards`      | `false`     | Esposto tramite `use_smt_for_guards_enabled()`. Gli orchestratori a valle che avvolgono il verificatore con un `SmtGuardVerifier` (da `verum_smt`) lo consultano per decidere se sottoporre i pattern con guardia a SMT prima di dichiarare esaustivo il `match`. |
| `track_index_refinements` | `true`      | Traccia i raffinamenti degli indici per ciascun pattern per scrutinee dipendenti e indicizzati. |

#### `SmtGuardConfig` (interfaccia `verum_types`, implementazione `verum_smt`) {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| Campo               | Predefinito | Cosa controlla                                       |
|---------------------|-------------|------------------------------------------------------|
| `timeout_ms`        | `100`       | Timeout per singola query inoltrato all'adattatore del solutore attivo. |
| `max_guards`        | `10`        | Salta l'analisi SMT quando il numero di guardie supera questo limite — ripiega sul verdetto puramente sintattico con `skipped: true`. |
| `extract_witnesses` | `true`      | Indica se i controesempi SAT vengono esposti come voci `SmtWitness`. |
| `max_witnesses`     | `1`         | Limita il numero di testimoni controesempio delle guardie SMT estratti per ogni match. |
| `detect_redundancy` | `true`      | Indica se la passata di ridondanza viene eseguita insieme alla copertura. |

## Generazione dei testimoni {#witness-generation}

Quando la verifica di copertura accerta casi mancanti, `E0601` segnala direttamente i
pattern testimoni concreti scoperti (`non-exhaustive patterns: \`...\` not
covered`, limitati da `max_witnesses`). Quando guardie condizionali o pattern complessi
non supportati impediscono di stabilire un controesempio concreto, la diagnostica
segnala esplicitamente che la copertura del match non è stabilita anziché fabbricare
un testimone.

L'IDE espone queste diagnostiche in tempo reale tramite l'LSP.

## Prestazioni {#performance}

L'algoritmo di utilità è tipicamente O(n²) e memoizzato tra le espressioni
`match` tramite una cache LRU. Budget di riferimento: sotto i 10 ms per i
match tipici, sotto i 100 ms per quelli profondamente annidati con decine di
pattern OR.

## Pattern irrefutabili {#irrefutable-patterns}

In `let` e nei parametri delle funzioni, il pattern deve corrispondere a ogni valore
del tipo (irrefutabile). `Point { x, y }` è irrefutabile (i record
hanno una sola forma); `Shape.Circle { .. }` non lo è (è una variante
tra diverse).

## Vedi anche {#see-also}

- **[Funzioni](/it/docs/language/functions)** — come l'esaustività
  interagisce con `ensures` e totalità.
- **[Tipi di raffinamento](/it/docs/language/refinement-types)** — restringimento di
  un binding tramite il relativo pattern di guardia.
- **[Tipi dipendenti](/it/docs/language/dependent-types)** — pattern matching
  indicizzato per lunghezza e forma.
- **[Ricettario → pattern di raffinamento](/it/docs/cookbook/refinements)**.
