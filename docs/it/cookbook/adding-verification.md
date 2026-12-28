---
title: "Aggiungere @verify(formal) a una funzione esistente"
description: "Portare una funzione ordinaria lungo la scala di verifica."
locale: "it"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/it/docs/cookbook/adding-verification"
---

# Aggiungere `@verify(formal)` {#adding-verify-formal}

Il codice esistente riceve già `@verify(static)` — analisi del flusso di
dati, CBGR e raffinamenti di base. Ecco come promuovere una funzione fino
alla verifica SMT.

## Avvio rapido {#quick-start}

Promuovi una funzione helper `clamp` a `@verify(formal)` con un raffinamento di
parametro (`hi: Int { self >= lo }`) e clausole di postcondizione (`where ensures ...`):

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Livelli di verifica e clausole di ciclo {#verification-levels-summary}

| Annotazione / clausola | Cosa verifica | Costo tipico | Quando sceglierla |
|---|---|---|---|
| `@verify(runtime)` | Emette solo asserzioni a runtime (nessuna chiamata SMT) | 0 ms in compilazione | Prototipazione iniziale e confini dinamici |
| `@verify(static)` | Flusso di dati, CBGR e controlli strutturali dei tipi | &lt; 1 ms | Funzioni ordinarie (percorso rapido predefinito) |
| `@verify(fast)` | SMT instradato per capability con timeout breve (i casi `unknown` non bloccano) | ~1–10 ms | Modifica iterativa rapida con feedback |
| `@verify(formal)` | Dimostrazione SMT completa di `requires`, `ensures` e raffinamenti | ~5–100 ms | Invarianti di produzione e logica di business |
| `@verify(thorough)` / `reliable` / `certified` | Gara di portfolio, accordo tra più solver e certificati controllati dal kernel | 50 ms – secondi | Parser critici per la sicurezza, crittografia e allocatori |
| `invariant <pred>` / `decreases <expr>` | Invariante induttivo di ciclo + misura stretta di terminazione | Dimostrato insieme a `@verify(formal)`+ | Ogni ciclo all'interno di una funzione verificata formalmente |

### Punto di partenza {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Passo 1 — dichiara l'invariante tra parametri {#step-1-state-the-cross-parameter-invariant}

Affinché `clamp` abbia senso è necessario che `hi >= lo`. Codificalo:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

I chiamanti che non riescono a dimostrare `hi >= lo` ottengono ora un errore
di compilazione.

### Passo 2 — aggiungi la postcondizione {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Passo 3 — attiva SMT {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Compilazione e verifica:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

Fatto — il router delle capability ha instradato la verifica verso il livello
SMT e la postcondizione risulta dimostrata su ogni ramo.

### Promuovere un ciclo — aggiungi gli invarianti {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Tre ingredienti:

- **`invariant`** vale all'ingresso del ciclo e dopo ogni iterazione.
- **`decreases`** decresce strettamente a ogni iterazione — dimostra la terminazione.
- L'invariante + la condizione di uscita del ciclo `!(i < n)` implica la postcondizione.

### Promuovere a verifica thorough e tra più solver {#graduating-to-thorough-and-cross-solver-verification}

Per l'1% critico del tuo codice, sali di livello oltre `@verify(formal)`:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** abbina la verifica SMT completa a un controllo
  più approfondito degli invarianti di ciclo e di tipo.
- **`@verify(reliable)`** verifica l'obbligo su più adapter di solver e
  richiede che concordino; in caso di disaccordo la verifica fallisce con
  diagnostica.

### Quando SMT fallisce {#when-smt-fails}

Modalità di errore comuni e soluzioni:

**"Timeout after 10000ms (limit 10000ms)"** (il timeout predefinito è `10_000` ms): quantificatore non limitato, forte non
linearità o un predicato che il solver non riesce a scomporre.

- Aggiungi un'asserzione intermedia: `assert(helper_lemma());` — suddivide
  la dimostrazione.
- Sposta un predicato complesso in una funzione riflessa con nome che il
  solver possa riutilizzare.
- Passa a `@verify(thorough)` (verifica formale + controllo completo degli
  invarianti) o a `@verify(reliable)` (accordo tra più solver), oppure
  fornisci espliciti hint `lemma` e dimostrazioni con tattiche tramite
  `@verify(proof)`.
- Limita i quantificatori: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: il solver ha trovato un input che viola il
contratto.

- Leggi attentamente il controesempio — a volte è sbagliato il contratto,
  non il codice.
- Oppure il codice è errato per un caso che non avevi considerato.

**"Cannot prove termination"**: `decreases` mancante o errato.

- Va bene qualsiasi misura ben fondata: `n - i`, `xs.len()` oppure misure
  lessicografiche separate da virgole (`decreases xs.len(), ys.len()`).
- Per ricorsioni insolite, fornisci `decreases measure_fn(&inputs)`.

### Consiglio di workflow {#workflow-tip}

Inizia in modo rigoroso e allenta solo se serve:

```
@verify(runtime)      →   prototipo; solo asserzioni a runtime
@verify(static)       →   predefinito; analisi conservativa del flusso di dati
@verify(fast)         →   SMT limitato
@verify(formal)       →   portfolio SMT completo
@verify(proof)        →   dimostrazione con tattiche dell'utente
@verify(thorough)     →   formale + invarianti completi
@verify(reliable)     →   accordo tra più solver
@verify(certified)    →   certificato di prova riverificato dal kernel
```

E continua a spostare gli elementi verso il basso nella lista man mano che
il codice matura.

### Vedi anche {#see-also}

- **[Verifica graduale](/it/docs/verification/gradual-verification)**
- **[Routing SMT](/it/docs/verification/smt-routing)** — come vengono scelti gli adapter di solver.
- **[Tutorial sulle strutture dati verificate](/it/docs/tutorials/verified-data-structure)**
  — guida completa con invarianti di ciclo.
