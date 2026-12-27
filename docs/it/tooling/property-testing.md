---
sidebar_position: 9
title: Test basato su proprietà
description: "Documentazione di Verum: Test basato su proprietà."
locale: "it"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/it/docs/tooling/property-testing"
---

# Test basato su proprietà {#property-based-testing}

Verum include un supporto di prima classe per il test basato su
proprietà (property-based testing). Contrassegnando una funzione con
`@property` e fornendole parametri tipizzati, l'harness le passa input
casuali — 256 per impostazione predefinita (`[test].proptest_cases = 256`) — eseguendo uno shrinking
integrato in caso di fallimento. Nessuna crate esterna. Nessun
boilerplate `Arbitrary`. I tipi di raffinamento fungono direttamente da
specifiche dei generatori: `Int{ it > 0 && it <= 100 }` viene prodotto
entro i limiti gratuitamente.

:::tip{title="Tutti gli snippet di questa pagina superano verum check"}
Gli esempi in questa pagina utilizzano attributi, generatori e asserzioni
supportati da `verum check` e `verum test` (`@property`,
`@property(runs = N, seed = 0x…)`, generatori predefiniti, limiti
`Int{…}` guidati dal raffinamento e asserzioni da `core.base.panic`).
È possibile copiare uno qualsiasi di essi in `tests/*.vr` per eseguirlo
direttamente.
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## Avvio rapido {#quick-start}

Verifica una proprietà di involuzione (`reverse(reverse(xs)) == xs`)
direttamente in `fn main()` prima di promuoverla a un test `@property`
casuale eseguito con `verum test`:

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## Un esempio funzionante {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Eseguendoli:

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

La tempistica `ok (N.NNms)` rappresenta il tempo complessivo (wall-clock)
su tutte le N iterazioni (non per singola iterazione), in linea con ciò
che si vede per un normale `@test`.

## Come viene eseguita una proprietà {#how-a-property-is-run}

L'harness esamina i tipi AST dei parametri della funzione, sceglie un
generatore per ciascun parametro e pilota l'interprete VBC in-process:

```
@property discovered   →   read param types from AST
                       →   pick Generator per parameter
                       →   loop N times (default 256):
                             ├─  fresh SplitMix64 seed per iteration
                             ├─  sample each parameter independently
                             ├─  encode → VBC Value, call function
                             └─  catch Panic / AssertionFailed
                       →   on failure:
                             ├─  shrink (greedy, bounds-respecting)
                             ├─  print replay seed + minimal args
                             └─  record seed in target/test/pbt-regressions.json
```

I test di proprietà passano sempre attraverso l'interprete di Livello 0,
anche con `--aot`. L'iniezione degli argomenti per singola iterazione
richiede la costruzione in-process di `Value`, cosa che i binari nativi
non possono offrire senza riavviare l'intero processo a ogni iterazione
— un overhead che annullerebbe i numeri di qualità da benchmark di cui
il PBT ha bisogno.

## Tipi supportati (registro dei generatori) {#supported-types-generator-registry}

| Tipo | Generatore | Bias sui casi limite |
|------|------------|----------------------|
| `Bool` | moneta equa | — |
| `Int`, `Int64`, `ISize` | sbilanciato verso grandezze piccole, crescita esponenziale | `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` nel 15 % dei casi |
| `Int8`, `Int16`, `Int32` (e `I8`, `I16`, `I32`) | uniforme sull'intero intervallo esatto della larghezza con segno | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32` (e `U8`, `U16`, `U32`) | uniforme sull'intero intervallo esatto della larghezza senza segno | — |
| `UInt64`, `U64`, `USize`, `Nat` | intervallo non negativo a 64 bit con segno `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }` (o `> 0`, `< N`, ecc.) | uniforme entro i limiti | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` nel 15 % dei casi |
| `Text` | lunghezza ∈ `[0..32]`, 80 % ASCII stampabile, 20 % caratteri esotici (NUL, DEL, marchi combinatori, CJK, emoji, Piano Supplementare) | la stringa vuota è un target di shrink economico |
| `Ordering` | uniforme su `Less`, `Equal`, `Greater` | fa shrink verso `Equal` |
| `Unit` / `()` | valore unitario `()` | — |
| `Maybe<T>` | `None` o `Some(gen(T))` | fa shrink di `Some(v)` verso `None` e dei valori interni |
| `Result<T, E>` | `Ok(gen(T))` o `Err(gen(E))` | fa shrink del payload interno |
| `List<T>` | lunghezza ∈ `[0..8]` con elementi da `gen(T)` | rimuove elementi, dimezza la lunghezza, fa shrink degli elementi |
| `(T1, T2, …)` | tupla elemento per elemento dal generatore di ciascuna componente | fa shrink di ogni posizione indipendentemente |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | wrapper trasparente su `gen(T)` | eredita il comportamento di shrink interno |

I tipi esterni a questo registro (come i record definiti dall'utente o i
tipi somma personalizzati) registrano un avviso e ripiegano sul valore
unitario `()` anziché sintetizzare campi strutturali.

## Generatori guidati dal raffinamento {#refinement-driven-generators}

I tipi di raffinamento di Verum descrivono i domini validi a livello di
tipo. L'harness PBT legge tali predicati e genera esclusivamente entro i
limiti — senza bisogno di alcuna strategia aggiuntiva:

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // Ogni chiamata riceve 1 ≤ x ≤ 100. Senza eccezioni.
    assert(x * x >= 1);
}
```

Sotto il cofano, `extract_bounds` visita l'AST del predicato e raccoglie
qualsiasi confronto intero semplice rispetto al binder implicito `it`.
Le forme riconosciute:

| Forma | Interpretazione |
|-------|-----------------|
| `it == N` | uguaglianza esatta — il generatore emette sempre `N` |
| `it < N`, `it <= N` | limite superiore |
| `it > N`, `it >= N` | limite inferiore |
| `N < it`, `N <= it`, `N > it`, `N >= it` | lo stesso, invertito |
| `P1 && P2 && …` | intersezione dei precedenti |

Qualsiasi cosa più esotica (binding non-`it`, chiamate, tipi sigma)
ripiega sul generatore illimitato per quel tipo base. Questa è una
scelta progettuale: la superficie di raffinamento di Verum è un
sovrainsieme di ciò che l'harness PBT può discretizzare utilmente, e il
ripiego mantiene il comportamento prevedibile.

## Shrinking integrato (stile Hedgehog) {#integrated-shrinking-hedgehog-style}

Quando una proprietà fallisce, l'harness esegue uno shrinking greedy per
trovare un controesempio minimale. Ogni valore generato porta con sé la
propria ricetta di shrink, **inclusi** i limiti sotto cui è stato
generato — quindi gli shrink non escono mai dal dominio di raffinamento:

- `Int { value, lo, hi }` fa shrink verso 0 tramite dimezzamento +
  valori vicini, ma salta qualsiasi candidato esterno a `[lo, hi]`.
- `Text { value, max_len }` fa shrink rimuovendo caratteri e dimezzando
  la lunghezza, rispettando `max_len`.
- `Float(x)` fa shrink verso 0, poi `trunc(x)`, poi `x/2`.
- `Bool(true)` fa shrink verso `false`; `false` è minimale.
- `Ordering` fa shrink di `Less` e `Greater` verso `Equal`.
- `Maybe<T>`, `Result<T, E>`, `List<T>` e le tuple fanno shrink
  strutturalmente (preferendo `None` o liste più corte) e fanno shrink
  ricorsivamente dei valori interni.

Lo shrinker percorre ogni posizione di input indipendentemente, prova
ciascun candidato e accetta il primo che continua a fallire. Quando una
posizione non può più essere ridotta passa alla successiva, fino a un
budget fisso di 500 tentativi di shrink per proprietà fallita.

Un esempio patologico — un'identità intenzionalmente errata:

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // sempre falso per x != ∞
}
```

La prima esecuzione produce:

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

L'harness ha ridotto un enorme intero arbitrario a `0` — il valore
minimale che continua a violare la proprietà — in un solo passo di
shrink.

## Replay deterministico e DB delle regressioni {#deterministic-replay-the-regression-db}

Ogni seed fallito finisce in `target/test/pbt-regressions.json`:

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

A ogni esecuzione successiva di `verum test`, questi seed vengono
**rieseguiti per primi** con `pinned_seed = true, runs = 1`. Tre
conseguenze:

1. **I fallimenti da uno su un milione diventano permanenti.** La prima
   volta che il runner incappa in un seed difettoso, questo viene
   salvato per sempre — o finché il bug non viene corretto.
2. **Le correzioni si potano automaticamente.** Quando un seed rieseguito
   passa, il bug che catturava è scomparso. La voce viene rimossa dal DB
   sul posto.
3. **Il DB è sicuro per il commit.** Il file è piccolo, leggibile
   dall'uomo e stabile tra le release (`schema: verum-pbt-regressions/v1`).

È consigliabile fare commit del DB. Su un clone nuovo, la CI riesegue
ogni seed storico fallito prima di randomizzare — la suite di test
*ricorda* i bug passati.

## L'attributo `@property` {#the-property-attribute}

L'attributo accetta argomenti nominali:

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| Chiave | Tipo | Predefinito | Significato |
|--------|------|-------------|-------------|
| `runs` | `Int` | `256` | Conteggio positivo delle iterazioni. Sovrascrittura per singola proprietà applicata a quella proprietà (usa `[test].proptest_cases` come valore predefinito). |
| `seed` | `Int` | casuale | Fissa l'esecuzione a un singolo seed. Con questa impostazione, l'harness esegue esattamente un'iterazione, rendendo la proprietà di fatto un `@test` con input fisso. Usato per bloccare le regressioni in CI. |

Applicare `@ignore` su una proprietà per saltarla proprio come un
normale `@test`:

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## Ricette {#recipes}

### Andata e ritorno encoder-decoder {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### Commutatività, associatività, identità {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### Rispetto a un modello di riferimento {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // stdlib — affidabile
    assert_eq(mine, ref_);
}
```

Lo stile *«testare il mio codice rispetto a un modello»* individua bug
che i test unitari non colgono — il modello copre la specifica, il
generatore copre lo spazio degli input e la divergenza è il bug.

### Dati limitati {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

Il generatore guidato dal raffinamento garantisce che venga esercitato
solo l'intervallo di dimensioni valido — senza bisogno di un helper
dedicato `gen_len_in_range(0, 8192)`.

## Razionale progettuale {#design-rationale}

L'implementazione PBT di Verum attinge a decenni di stato dell'arte:

| Framework | Ciò che abbiamo ripreso |
|-----------|-------------------------|
| **QuickCheck** (Haskell, 2000) | L'idea centrale: proprietà + input casuali + shrinking. |
| **Hypothesis** (Python) | Database delle regressioni, semantica replay-first, bias sui casi limite, auto-potatura alla correzione. |
| **Hedgehog** (Haskell/F#) | Shrinking integrato — gli shrink fanno parte del valore generato, non di una typeclass `Shrink` separata. Elimina la classe di bug da «shrinker disallineato dal generatore». |
| **PropTest** (Rust) | Convenzioni per DB delle regressioni su file, rilevamento delle regressioni con soglia di rumore. |
| **FastCheck** (JS) | Replay tramite stringa breve — il nostro flag di replay `-Z test.property_seed=0x…`. |

Ogni riga rappresenta qualcosa che un utente Verum eredita
*gratuitamente*: il sottosistema dei generatori, il DB delle regressioni
e l'ergonomia del replay dei fallimenti non sono librerie aggiunte a
posteriori — sono integrati in `verum test`.

## Insidie comuni {#gotchas}

- **Il limite di 100M operazioni dell'interprete è disabilitato dentro il runner PBT.**
  Un benchmark o una proprietà che esegue un ciclo interno stretto
  raggiungerebbe altrimenti il limite di sicurezza del Livello 0. Il
  runner CLI lo rimuove sia per `verum bench` sia per l'esecuzione di
  `@property`.
- **`@property` usa sempre l'interprete.** `--aot` da CLI non cambia
  questo comportamento: i binari nativi non possono accettare
  l'iniezione di argomenti per singola iterazione senza riavviare il
  processo. Mescolare `@property` e `@test` nello stesso file va bene —
  `@test` obbedisce normalmente a `--tier`.
- **Solo limiti visibili nell'AST.** `Int{ it > 0 && it <= N }` con una
  costante con nome `N` funziona se la costante viene espansa inline
  durante il parsing; altrimenti l'harness ripiega sulla generazione
  illimitata. Preferire letterali inline per i raffinamenti usati da
  `@property`.
- **Gli shrink sono greedy, non ottimali.** Per alberi di input molto
  grandi la ricerca greedy può terminare in un minimo locale che è
  ancora distante due shrink dal caso realmente minimale. Il budget di
  shrink è fissato a 500 tentativi per proprietà fallita, e `verum test`
  non accetta un flag CLI per sovrascriverlo.

## Correlati {#related}

- **[Strumenti → Test](/it/docs/tooling/testing)** — guida generale ai test.
- **[Linguaggio → Tipi di raffinamento](/it/docs/language/refinement-types)** — i tipi letti dal generatore.
- **[Riferimento → Registro degli attributi](/it/docs/reference/attribute-registry)** — semantica completa degli attributi incluso `@property`.
- **[Riferimento → Comandi CLI](/it/docs/reference/cli-commands)** — tutti i flag di `verum test`.
