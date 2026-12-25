---
title: "Aggiungere `@verify(formal)` a una funzione esistente"
description: "Portare una funzione ordinaria lungo la scala di verifica."
locale: "it"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "642fb694b3cd98a3"
slug: "/it/docs/cookbook/adding-verification"
---

# Aggiungere `@verify(formal)` {#adding-verify-formal}

Il codice esistente riceve già `@verify(static)` — analisi del flusso di
dati, CBGR e raffinamenti di base. Ecco come promuovere una funzione fino
alla verifica SMT.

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

Compilazione:

```
[verify] clamp   ✓ (formal, 6 ms)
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

### Promuovere a portfolio {#graduating-to-portfolio}

Per l'1% critico del tuo codice:

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

Esegue in parallelo più adapter di solver e conferma che concordino. Costo di
compilazione ~2× su quella singola funzione. Disaccordo → fallimento in CI
con diagnostica dettagliata.

### Quando SMT fallisce {#when-smt-fails}

Modalità di errore comuni e soluzioni:

**"Timed out after 5000 ms"**: quantificatore non limitato, forte non
linearità o un predicato che il solver non riesce a scomporre.

- Aggiungi un'asserzione intermedia: `assert(helper_lemma());` — suddivide
  la dimostrazione.
- Sposta un predicato complesso in una funzione reflected con nome che il
  solver possa riutilizzare.
- Passa a `@verify(thorough)` — mette in competizione in parallelo gli
  adapter di solver disponibili e la ricerca di prove basata su tattiche;
  adapter diversi gestiscono aritmetica non lineare e stringhe con punti di
  forza differenti, quindi la gara spesso sblocca goal difficili.
- Limita i quantificatori: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: il solver ha trovato un input che viola il
contratto.

- Leggi attentamente il controesempio — a volte è sbagliato il contratto,
  non il codice.
- Oppure il codice è errato per un caso che non avevi considerato.

**"Cannot prove termination"**: `decreases` mancante o errato.

- Va bene qualsiasi misura ben fondata: `n - i`, `xs.len()`, ordine
  lessicografico a coppie `(xs.len(), ys.len())`.
- Per ricorsioni insolite, fornisci `decreases measure_fn(&inputs)`.

### Consiglio di workflow {#workflow-tip}

Inizia in modo rigoroso e allenta solo se serve:

```
@verify(runtime)      →   prototipo; solo assert
@verify(static)       →   predefinito; gratuito
@verify(formal)       →   annota gli invarianti; dimostra il livello SMT
@verify(thorough)     →   critico per la sicurezza; più adapter
@verify(certified)    →   livello kernel; richiesto termine di prova
```

E continua a spostare gli elementi verso il basso nella lista man mano che
il codice matura.

### Vedi anche {#see-also}

- **[Verifica graduale](/it/docs/verification/gradual-verification)**
- **[Routing SMT](/it/docs/verification/smt-routing)** — come vengono scelti gli adapter di solver.
- **[Tutorial sulle strutture dati verificate](/it/docs/tutorials/verified-data-structure)**
  — guida completa con invarianti di ciclo.
