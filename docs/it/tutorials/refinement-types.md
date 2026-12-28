---
sidebar_position: 8
title: Tipi di raffinamento
description: Costruisci un ring buffer limitato verificato e osserva il risolutore SMT scaricare ogni invariante.
locale: "it"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "5b3b737100e6341d"
slug: "/it/docs/tutorials/refinement-types"
---

# Tutorial: Tipi di raffinamento {#tutorial-refinement-types}

I tipi di raffinamento associano un **predicato** a un tipo. Ogni valore
di quel tipo deve soddisfare il predicato — dimostrato a tempo di
compilazione dal risolutore SMT, a costo zero a runtime.

In questo tutorial costruiremo un **ring buffer verificato** di `Int` —
una struttura dati classica i cui invarianti (indici limitati e non
negativi, capacità preservata) rappresentano esattamente il terreno in
cui i tipi di raffinamento eccellono. Imparerai a:

- Scrivere raffinamenti.
- Osservare il risolutore SMT accettare obiettivi semplici e rifiutare
  quelli impossibili.
- Scrivere clausole `requires` ed `ensures`.
- Usare `invariant` / `decreases` su un ciclo.
- Promuovere una funzione lungo la scala della verifica.

**Tempo: 45 minuti.**

**Prerequisiti:** [Hello, World](/it/docs/getting-started/hello-world),
un po' di familiarità con `@verify`.

## Configurazione del progetto {#project-setup}

```bash
verum new ring-buffer --profile application
cd ring-buffer
```

Inserisci le definizioni seguenti in `src/main.vr`, quindi esegui `verum verify` per verificare i contratti e `verum run --interp src/main.vr` per eseguire il driver.

## Passo 1 — Il tuo primo raffinamento {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // nessuna divisione per zero possibile
}
```

`Int { self > 0 }` significa "un `Int` per cui vale il predicato
`self > 0`". Quando passi un valore, il risolutore SMT deve dimostrare
il predicato; passare `0` o `-5` produce un errore di compilazione.

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 è dimostrabile
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // ERRORE DI COMPILAZIONE
    // let zero: PositiveInt = 0;            // ERRORE DI COMPILAZIONE
}
```

## Passo 2 — Progettare il ring buffer {#step-2-design-the-ring-buffer}

Un ring buffer:

- Ha una **capacità** fissa (impostata alla creazione).
- Memorizza fino a `capacity` elementi in una `List<Int>`.
- Ha indici `head` e `tail` che ripartono dall'inizio (wrap around).
- Ha `len` — il numero corrente di slot occupati.

Ecco il tipo principale:

```verum
public type RingBuffer is {
    data:     List<Int>,           // preallocata, sempre data.len() == capacity
    capacity: Int { self > 0 },    // diverso da zero
    head:     Int { 0 <= self && self < self },   // TODO — correggi sotto
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

I `TODO` evidenziano che i raffinamenti devono poter fare riferimento
ad **altri campi** — `head` deve essere `< capacity`, `len` deve essere
`<= capacity`. Verum gestisce questo caso con un **raffinamento
sull'intero record**.

## Passo 3 — Raffinamenti sull'intero record {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // l'identità contabile:
      (self.head + self.len) % self.capacity == self.tail;
```

Ogni valore di `RingBuffer` soddisfa ogni predicato. Il risolutore SMT
lo verificherà alla costruzione e a ogni mutazione.

## Passo 4 — Costruttore {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.from_elem(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

Il risolutore SMT deve dimostrare **tutti e cinque** gli invarianti per
il valore che stiamo restituendo:

1. `self.data.len() == self.capacity` → `List.from_elem(0, capacity)` alloca una lista di lunghezza `capacity`.
2. `0 <= 0 && 0 < self.capacity` → poiché `self.capacity > 0`.
3. Lo stesso vale per `tail`.
4. `0 <= 0 && 0 <= self.capacity` → banale.
5. `(0 + 0) % self.capacity == 0` → banale.

Tutti e cinque gli obiettivi rientrano nell'aritmetica intera lineare e vengono scaricati automaticamente.

## Passo 5 — `push` con `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — il chiamante deve dimostrare la precondizione.
  Chiamare `push` su un buffer pieno è un **errore di compilazione** (a
  meno che il chiamante non dimostri prima che non è pieno).
- **`ensures`** — il chiamato deve dimostrare la postcondizione.
  `old(self.len)` si riferisce al valore **prima** della chiamata.
- Il risolutore SMT verifica che l'invariante di ogni campo valga ancora
  dopo la mutazione:
  - `data.len() == capacity` — invariato.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` è ancora
    `< self.capacity`.
  - `len` — era `< capacity`, ora `+1`, quindi ancora `<= capacity`.
  - Identità contabile — aritmetica modulare invariata.

## Passo 6 — Chiamare `push` in sicurezza {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // ERRORE: impossibile dimostrare `self.len < self.capacity`
}
```

Per chiamare `push`, dobbiamo dimostrare la precondizione. Possiamo
farlo con un controllo:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — prova nell'ambito
    }
}
```

Oppure restituendo un booleano:

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## Passo 7 — `pop` e postcondizioni condizionali {#step-7-pop-and-conditional-postconditions}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures result.is_some() implies self.len == old(self.len) - 1
        ensures result.is_none() implies self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

Le clausole `ensures` utilizzano l'operatore di implicazione delle specifiche
`implies`: «se il risultato è `Some`, allora `len` è diminuito di 1; se è `None`,
`len` è invariato». Il risolutore SMT verifica ciascun ramo.

## Passo 8 — Aggiungere un invariante di ciclo {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    /// Somma logica dei primi `count` elementi in ordine circolare (wrap-around).
    pure fn sum_prefix(&self, count: Int { 0 <= self && self <= self.len }) -> Int
        decreases count
    {
        if count == 0 {
            0
        } else {
            self.sum_prefix(count - 1)
                + self.data[(self.head + count - 1) % self.capacity]
        }
    }

    public fn sum(&self) -> Int
        ensures result == self.sum_prefix(self.len)
    {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.sum_prefix(i)
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — un predicato che il risolutore deve dimostrare
  **prima del ciclo**, **preservato da ogni iterazione** e
  **all'uscita**.
- **`decreases`** — un testimone di terminazione. `self.len - i` è
  sempre non negativo e decresce strettamente; il risolutore lo usa per
  dimostrare che il ciclo termina.

Invarianti e `decreases` insieme chiudono il cerchio sulla correttezza
totale: la funzione è dimostrata **terminare** e produrre il risultato
specificato.

## Passo 9 — Promuovere a `@verify(formal)` {#step-9-promote-to-verify-formal}

Per impostazione predefinita, `verum check` esegue il type checking e ripiega su
controlli a runtime per gli obblighi che non possono essere scaricati
staticamente. Per forzare il passaggio di tutti gli obblighi attraverso il risolutore SMT,
annota ogni metodo (o il tipo `RingBuffer` stesso — `@verify(formal)` si applica
a funzioni, metodi e tipi anziché ai blocchi `implement`) ed esegui `verum verify`:

```verum
implement RingBuffer {
    @verify(formal)
    public fn new(capacity: Int { self > 0 }) -> Self {
        // ... corpo dal Passo 4
    }

    @verify(formal)
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        // ... corpo dal Passo 5
    }

    // Annota `pop` e `sum` con `@verify(formal)` allo stesso modo.
}
```

```bash
$ verum verify

Verification Report:
============================================================
  ✓ method RingBuffer.new: Proved in 12.400ms
  ✓ method RingBuffer.push: Proved in 38.100ms
  ✓ method RingBuffer.pop: Proved in 24.700ms
  ✓ method RingBuffer.sum: Proved in 51.200ms

Summary: 4 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

`verum verify` segnala ogni elemento verificato e riepiloga l'esecuzione.

## Passo 10 — Osservare un rifiuto {#step-10-see-a-rejection}

Rimuovi la clausola `requires` da `push`:

```verum
public fn push(&mut self, value: Int)
    // rimosso: requires self.len < self.capacity
    ensures  self.len == old(self.len) + 1
{
    ...
}
```

Eseguire `verum verify` stampa un report per funzione con un controesempio
concreto quando un obbligo fallisce. Per una funzione violante minimale come
`fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`, il report ha questa
forma:

```bash
$ verum verify

Verification Report:
============================================================
  ✗ abs_maybe: Failed in 10.000ms
      Counterexample:
        result = 0
        x = 0

      Violates: postcondition violation

Summary: 0 proved, 0 tactic-checked, 0 assumed, 0 admitted, 1 failed, 0 timeout, 0 skipped, 0 without obligations
```

Per `push` priva della sua precondizione, il report stampa la stessa struttura
con i binding `self.len` e `self.capacity` che mostrano un buffer pieno
(`self.len == self.capacity`) che viola l'invariante sull'intero record
`self.len <= self.capacity` dopo l'incremento di `self.len`. Il controesempio
elenca l'assegnazione violante più debole individuata dal risolutore affinché
tu possa vedere immediatamente quale precondizione manca.

## Passo 11 — Letterali con tag per input raffinati {#step-11-tagged-literals-for-refined-input}

Valida il testo non fidato al confine prima di costruire un valore raffinato:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    // `Text.parse_int()` restituisce `Result<Int, ParseError>`; `.ok()?`
    // lo converte in `Maybe<Int>`.
    let n = input.parse_int().ok()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Le costanti a tempo di compilazione vengono verificate direttamente rispetto al raffinamento:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // banalmente nell'intervallo
```

## Cosa hai costruito {#what-you-built}

Un ring buffer limitato in cui:

- La **capacità** è diversa da zero (raffinamento).
- Gli **indici** restano nell'intervallo (raffinamento sull'intero record).
- La **lunghezza** è limitata (raffinamento sull'intero record).
- **`push`** ha una precondizione (`requires`) e due postcondizioni.
- **`pop`** ha postcondizioni condizionali tramite `implies`.
- **`sum`** ha un invariante di ciclo e un testimone di terminazione.
- Ogni obbligo viene scaricato dal risolutore SMT tramite `verum verify`.
- Tutto a costo zero a runtime — i predicati vengono eliminati nella build.

## Dove andare dopo {#where-to-go-next}

- **[language/refinement-types](/it/docs/language/refinement-types)** —
  riferimento normativo.
- **[language/quantifiers](/it/docs/language/quantifiers)** — `forall` /
  `exists` nei raffinamenti.
- **[language/dependent-types](/it/docs/language/dependent-types)** —
  quando ti serve un valore *all'interno* di un tipo.
- **[verification/refinement-reflection](/it/docs/verification/refinement-reflection)** —
  predicati di supporto puri per proprietà non native per SMT.
- **[cookbook/refinements](/it/docs/cookbook/refinements)** — catalogo
  di tipi raffinati utili.
- **[tutorials/verified-data-structure](/it/docs/tutorials/verified-data-structure)** —
  una struttura dati verificata più ampia (lista ordinata).
- **[verification/smt-routing](/it/docs/verification/smt-routing)** —
  come il compilatore sceglie un adattatore o un portafoglio.
