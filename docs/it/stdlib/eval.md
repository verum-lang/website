---
sidebar_position: 3
title: eval
description: "Algebra dei termini Call-by-push-value — fondamenti per proprietà computazionali e strategie di valutazione."
status: partial
status_detail: "I test di conformità dell'interprete in core-tests/eval/cbpv coprono l'algebra CbpvTerm, la classificazione dei kind, il predicato di valore canonico, la sostituzione con evitamento della cattura, la riduzione small-step, la normalizzazione con budget e l'alfa-equivalenza. La parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/it/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Algebra dei termini e riduttore small-step per **Call-by-Push-Value** (CBPV) —
il framework unificante di Levy che si colloca tra call-by-value e
call-by-name. Questo modulo è il corrispettivo rivolto all'utente del nucleo di analisi
CBPV in [`verum_types::cbpv`](/it/docs/architecture/crate-map),
e fornisce l'algebra sintattica, la classificazione delle categorie sintattiche,
la sostituzione con evitamento della cattura, la riduzione small-step, la
normalizzazione con budget e l'α-equivalenza in puro Verum.

Usa questo modulo per:

- Studiare il CBPV come calcolo.
- Tradurre tra programmi CBV e CBN.
- Costruire IR che richiedono un trattamento rigoroso di computazioni
  sospese (thunk) / forzate.
- Verificare le proprietà delle traduzioni tra strategie di valutazione.

## Perché CBPV? {#why-cbpv}

Il CBPV separa la sintassi in **valori** e **computazioni**:

- Un **valore** è puro, copiabile ed eliminabile — variabili, lambda e
  thunk.
- Una **computazione** è un'azione potenzialmente dotata di effetti. **Deve** essere
  sequenziata per produrre un valore; non può essere duplicata arbitrariamente.

Questa divisione offre una sede pulita alla strategia di valutazione. Sia call-by-value sia
call-by-name sono codificabili in CBPV:

- CBV = valuta prima gli argomenti tramite `SeqTo`, poi passa i valori.
- CBN = sospendi gli argomenti come valori `thunk (return V)` e applicale `force`
  in ogni punto di utilizzo.

Il CBPV è la rappresentazione intermedia d'elezione quando si ragiona congiuntamente su
pigrizia (laziness) e valutazione stretta, motivo per cui il compilatore Verum
lo impiega per analizzare funzioni `pure`, abbassare codice meta a stadi e verificare
la separazione `Async` / `IO`.

## Scelta di un modello di valutazione {#choosing-an-evaluation-model}

| Modello | Rappresentazione in `core.eval.cbpv` | Uso tipico |
|---|---|---|
| **Call-by-value (CBV)** | Sequenzia gli argomenti tramite `SeqTo`, poi passa termini `CbpvKind.Value` | Semantica di valutazione eager e abbassamento stretto dell'IR |
| **Call-by-name (CBN)** | Sospende gli argomenti con `Thunk(Return(V))` e applica `Force` in ogni punto di utilizzo | Semantica di valutazione pigra e dimostrazioni di traduzione non stretta |
| **Call-by-push-value (CBPV)** | Separazione esplicita tra `CbpvKind.Value` e `CbpvKind.Computation` | Analisi unificata di combinazioni stretto/pigro, purezza ed esecuzione a stadi |
| **Continuazioni delimitate** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Modellazione di gestori di effetti e calcoli del flusso di controllo di ordine superiore |

## Struttura del modulo {#module-shape}

| File | Contenuto |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, costruttori smart, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Avvio rapido {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) si riduce in un solo passo a return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Sequenziamento con binding: (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Kind {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Ogni termine CBPV possiede una categoria sintattica univoca (`CbpvKind.Value` oppure
`CbpvKind.Computation`). `CbpvKind` implementa `PartialEq`, `Eq`,
`Display` e `Debug`.

## Termini {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

Nella codifica unificata di `core.eval.cbpv`, entrambe le categorie sintattiche condividono
un singolo ADT classificato da `cbpv_kind_of`:

- `Var` — riferimento a variabile (**valore**).
- `Lam` — **valore** lambda il cui corpo è una computazione.
- `Thunk` — computazione sospesa, impacchettata come **valore**.
- `Return` — solleva un valore in una **computazione** banale.
- `SeqTo` — **computazione** di sequenziamento: esegue il produttore, associa il
  valore restituito a `binder` e prosegue con `body`.
- `Force` — **computazione** che esegue una computazione racchiusa in un thunk.
- `App` — **computazione** che applica un termine funzione a un argomento valore.

`CbpvTerm` implementa `PartialEq`, `Eq`, `Display` e `Debug`.
`PartialEq` / `Eq` verificano l'uguaglianza sintattica; usa `cbpv_alpha_eq` per
l'α-equivalenza.

## Costruttori smart {#smart-constructors}

Preferisci questi costruttori alle varianti grezze — racchiudono automaticamente i figli in
`Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Predicati {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Restituisce la categoria sintattica di `t`. Non fallisce mai — ogni termine ben
formato possiede un kind univoco (`Var`, `Lam`, `Thunk` → `CbpvKind.Value`;
`Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Restituisce `true` se `t` è un **valore canonico** — nello specifico `Lam` o
`Thunk` (non un `Var` non istanziato e non un nodo di computazione come
`Return`, `SeqTo`, `Force` o `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Regole di riduzione {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Queste tre regole sono complete per il CBPV puro. `cbpv_step` le applica
al livello radice e sotto congruenze (sotto `Force`, sotto il produttore
di `SeqTo`, sotto gli operandi di `App` e sotto `Return`).

## Sostituzione e interfaccia di riduzione {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

`CbpvStep` implementa `PartialEq`, `Eq`, `Display` e `Debug`.

- `cbpv_occurs_free` verifica se `name` occorre libera in `t` (non legata
  da un `Lam.param` o `SeqTo.binder` che la racchiude).
- `cbpv_substitute` è **capture-avoiding** (evita la cattura): quando scende sotto un
  legante che catturerebbe una variabile libera del termine sostituito, il
  legante viene α-rinominato a un nome fresco.
- `cbpv_step` restituisce comunque il termine in entrambi i rami (`Stepped` /
  `Normal`) così l'iterazione non richiede clonazione — l'ADT contiene figli
  `Heap<CbpvTerm>` e la proprietà viene fatta passare lungo il ciclo.
- `cbpv_normalise(t, gas)` guida il riduttore small-step fino a un punto
  fisso con un budget rigido di passi. Restituisce `(final_term, steps_used)`;
  `steps_used < gas` significa che è stata raggiunta una forma normale, `steps_used == gas`
  significa che il budget si è esaurito su una riduzione non terminante (ad es.
  `ω = thunk (force x)`).
- `cbpv_alpha_eq` confronta due termini a meno di una ridenominazione coerente delle
  variabili legate utilizzando uno stack parallelo di scope.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Esempio svolto — codifica CBV vs. CBN {#worked-example-cbv-vs-cbn-encoding}

Considera l'applicazione di una funzione `f` a una computazione argomento `arg`.

### Codifica CBV (valuta prima `arg` tramite `SeqTo`) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

Il produttore dell'argomento viene eseguito **per primo**, associa il valore restituito a `y`
e poi passa `y` dentro `fn_val`.

### Codifica CBN (sospendi `arg` come `Thunk`) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

Sotto CBN, l'argomento è sospeso come thunk; ogni `cbpv_force` su
`x` nel corpo della funzione esegue nuovamente la computazione sospesa.

Il CBPV rende entrambe le forme sintatticamente esplicite così che le analisi possano ispezionare
e trasformare uniformemente la valutazione stretta e quella pigra.

## Utilizzo da parte del compilatore Verum {#use-by-the-verum-compiler}

Il compilatore mappa i costrutti di livello utente nel CBPV in `verum_types::cbpv`
per l'analisi dell'ordine di valutazione:

- corpo di `pure fn` → una computazione CBPV pura.
- corpo di `async fn` → una computazione CBPV con proprietà `IO`/`Async`.
- espressioni `@const` → computazioni CBPV valutate a tempo di compilazione.
- yield del generatore `fn*` → `SeqTo` CBPV con un legante riprendibile.

L'abbassamento interno del compilatore non è esposto come API utente — questo
modulo fornisce l'algebra dei termini e il riduttore corrispondenti nello spazio utente.

## Limitazioni {#limitations}

Il modulo è intenzionalmente focalizzato:

- Nessun controllore statico di giudizi di kind/tipo — `cbpv_kind_of` classifica
  i singoli nodi, mentre la verifica completa di kind e tipi risiede in
  `verum_types::cbpv`.
- Nessun livello a effetti algebrici — Verum traccia gli effetti collaterali mediante
  **proprietà computazionali** inferite dal codice, non con operatori di effetto CBPV
  e non con un sistema a effetti algebrici.

## Relazione con `core.control` {#relationship-to-core-control}

Entrambi i moduli espongono algebre dei termini e riduttori small-step per
studi sul flusso di controllo e sulla valutazione:

| Modulo | Calcolo |
|---|---|
| `core.control` | Continuazioni delimitate (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

Sono **ortogonali** — ciascuno si adatta a un diverso tipo di studio semantico.
Il CBPV è la sede canonica per la semantica monadica e l'analisi dell'ordine di
valutazione; shift/reset è la sede canonica per il controllo delimitato espressivo
(coroutine, backtracking, handler).

## Stato {#status}

| File | Stato | Suite di conformità |
|---|---|---|
| `mod.vr` | **partial** | — (riesportazioni ombrello) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## Vedi anche {#see-also}

- **[`stdlib/control`](/it/docs/stdlib/control)** — continuazioni
  delimitate.
- **[Funzioni → modificatori](/it/docs/language/functions#function-modifiers)**
  — `pure` usa il frammento puro del CBPV.
- **[Architettura → pipeline di compilazione](/it/docs/architecture/compilation-pipeline)**
  — dove si colloca il CBPV nell'abbassamento.
- Articolo: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy,
  2003).
