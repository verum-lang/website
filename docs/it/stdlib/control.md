---
sidebar_position: 4
title: control
description: "Continuazioni delimitate — algebra dei termini shift / reset."
status: partial
status_detail: "I test di conformità dell'interprete in core-tests/control/continuation coprono costruzione di CcTerm, analisi delle variabili libere, sostituzione che evita la cattura, riduzione a piccoli passi, normalizzazione con budget e alfa-equivalenza. Il sollevamento generale di shift attraverso il contesto di valutazione e la parità AOT nativa sono tracciati separatamente."
locale: "it"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/it/docs/stdlib/control"
---

# `core.control` — Continuazioni delimitate {#core-control-delimited-continuations}

Algebra dei termini e riduttore a piccoli passi per **continuazioni delimitate**
tramite `shift` e `reset`.

Il modulo espone il calcolo delle continuazioni come struttura dati insieme
all'analisi delle variabili libere, alla sostituzione che evita la cattura,
alla riduzione a piccoli passi, alla normalizzazione con budget e
all'α-equivalenza. Le primitive di concorrenza proprie di Verum — `async fn`,
le funzioni generatore (`fn*`) e la scala degli errori `Result` — non usano
continuazioni di prima classe; vengono compilate direttamente. Ciò che questo
modulo ti offre è un modo per **modellare**, **dimostrare proprietà di** o
**tradurre** codice proveniente da linguaggi che utilizzano shift/reset:
handler di effetti in OCaml, `call/cc` delimitato di Scheme, prompt delimitati
di Racket, computation expression di F\# e sistemi a effetti algebrici.

Usa questo modulo quando desideri:

- Studiare operazionalmente un calcolo a continuazioni delimitate.
- Tradurre in codice Verum un programma basato su handler di effetti senza
  shift/reset a runtime.
- Verificare proprietà di programmi con flusso di controllo di ordine superiore.

## Scegliere un meccanismo di flusso di controllo {#choosing-a-control-flow-mechanism}

| Esigenza | Usa | Perché |
|---|---|---|
| Errori recuperabili e ritorno anticipato | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Compilato direttamente senza alcuna allocazione di continuazioni |
| Concorrenza cooperativa e cancellazione strutturata | `async fn` + `Nursery` ([`core.async`](./async.md)) | Lowering a macchina a stati integrato con l'executor |
| Flussi pull lazy e coroutine | Funzioni generatore (`fn*`) + `Iterator` | Lowering diretto a macchina a stati senza cattura su heap |
| Modellare, dimostrare o tradurre calcoli `shift` / `reset` | `core.control.continuation` | AST `CcTerm` in puro Verum, sostituzione che evita la cattura e riduttore a piccoli passi con budget |

## Struttura del modulo {#module-shape}

| File | Contenuto |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, costruttori intelligenti, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation` è il riflesso a livello sorgente del nucleo di
analisi `verum_types::continuation_calculus` del compilatore, e include sia
l'algebra dei termini sia un riduttore eseguibile a piccoli passi in puro Verum.

## Avvio rapido {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Riduce un β-redex dentro reset: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Cattura di shift one-shot: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Termini {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // valore atomico
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — un payload di valore atomico. Il campo `Text` è un'etichetta in
  forma libera; il calcolo è polimorfo rispetto al dominio dei valori.
- `Var`, `Lam`, `App` — il nucleo ordinario del lambda-calcolo.
- `Reset` — un **delimitatore**. Valutare `reset M` valuta completamente `M`, e
  qualsiasi `shift` all'interno di `M` cattura fino a questo confine.
- `Shift` — **cattura della continuazione**. All'interno di `reset`,
  `shift k. M` cattura la computazione circostante come `k` (un valore
  continuazione) e valuta `M` con `k` legato.

`CcTerm` implementa `PartialEq`, `Eq`, `Display` e `Debug`.
`PartialEq` / `Eq` verificano l'uguaglianza sintattica (`λx. x` e `λy. y`
risultano diversi); usa `cc_alpha_eq` per l'α-equivalenza.

### Forma dei campi {#field-shape}

I figli di `Lam`, `App`, `Reset` e `Shift` sono mantenuti in `Heap<T>` perché
`CcTerm` è ricorsivo. L'indirezione su heap fornisce una rappresentazione di
dimensione fissa per un albero sintattico illimitato.

## Costruttori intelligenti {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // costante atomica
public fn cc_var(name: Text) -> CcTerm;                      // variabile libera
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-astrazione
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // applicazione
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Usa i costruttori intelligenti anziché i letterali grezzi delle varianti: tutti i campi delle varianti di `CcTerm` sono privati a livello di modulo in `core.control.continuation`, e i costruttori intelligenti gestiscono automaticamente il wrapping con `Heap<T>`.

## Predicati {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Un termine è un **valore** se non può ridursi ulteriormente da solo. In questo
calcolo, solo `Const` e `Lam` sono valori. Variabili, applicazioni, `reset` e
`shift` non sono valori.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

Restituisce `true` se `name` compare libero in `t` — ovvero non legato da un
`Lam` o `Shift` che lo racchiude con lo stesso nome. Usato internamente dalla
sostituzione che evita la cattura per decidere quando è necessaria la
α-ridenominazione.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Sostituzione che evita la cattura {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Sostituisce `to` a ogni occorrenza **libera** della variabile chiamata `from` in
`t`. Rispetta lo scoping dei legami: salta i sottotermini oscurati sotto un
`Lam` o `Shift` che rilega `from`, e α-rinomina qualsiasi legame che
catturerebbe una variabile libera di `to`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Regole di riduzione {#reduction-rules}

La semantica operazionale a tre regole di shift/reset:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (quando V è un valore)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (cattura shift)
```

La **β-riduzione** è l'ordinaria applicazione di funzione.

**reset-value** afferma: una volta che la sottocomputazione delimitata raggiunge
un valore, il delimitatore viene rimosso.

**shift-capture** è la regola distintiva. `E` è il contesto di valutazione —
tutto ciò che si trova strettamente al di fuori di `shift` ma all'interno di
`reset`. La continuazione catturata è `λx. reset E[x]`: una funzione che, quando
viene chiamata con `x`, reinserisce `x` nel buco in `E` e reimposta il reset
sulla computazione risultante così che ogni ulteriore `shift` dentro `E[x]` si
leghi a *questo* `reset`, non a uno esterno. In `cc_step`, la regola del prompt
immediato scatta come `reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### Cosa rende potenti `shift`/`reset` {#what-makes-shift-reset-powerful}

Una continuazione catturata è un **valore di prima classe**:

- Può essere **chiamata zero volte** (interrompendo la continuazione).
- Può essere **chiamata una volta** (il caso abituale — comportamento in stile `yield`).
- Può essere **chiamata molte volte** (ricerca non deterministica,
  backtracking, coroutine).

Quasi ogni costrutto di controllo di ordine superiore si riconduce a uno di
questi pattern.

## Codifica di operatori di controllo {#encoding-control-operators}

I tre pattern seguenti illustrano le codifiche standard di shift/reset nell'algebra dei termini. Si noti che il riduttore a piccoli passi di `cc_step` attiva attualmente la cattura di shift solo direttamente sotto un `Reset` (`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) con β-riduzione call-by-name su `App(Lam, arg)`, anziché sollevare `shift` attraverso un contesto di valutazione circostante arbitrario `E[...]`.

### `yield` (cattura one-shot) {#yield-one-shot-capture}

Un termine che usa `shift` direttamente sotto `reset` invoca `k` una sola volta per riprendere con un valore prodotto:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

Sotto `cc_normalise(producer, 100)`, `k` viene legato a `λx. reset x` e il termine si riduce in modo pulito a `cc_const("yield-value")`.

### Gestione delle eccezioni (cattura zero-shot) {#exception-handling-zero-shot-capture}

Uno `shift` che interrompe l'esecuzione ignora la continuazione catturata `k`:

```verum
// reset (shift k. "error!")   (il corpo ignora k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Poiché `k` non viene usato, la continuazione catturata viene scartata e `cc_normalise(with_exception, 100)` si riduce direttamente a `cc_const("error!")`.

### Scelta non deterministica (cattura multi-shot) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

La continuazione `k` viene invocata due volte dentro il corpo di `shift`, riducendo entrambi i rami (`k "left"` e `k "right"`) negli argomenti di `pair`.

## Perché Verum distribuisce questo strumento come libreria e non come funzionalità del linguaggio {#why-verum-ships-this-as-a-library-not-a-language-feature}

Il design di Verum sceglie un insieme **piccolo e specializzato** di meccanismi
di controllo:

- `async fn` per la sospensione (compila in una macchina a stati, nessuna
  continuazione).
- `fn*` / `async fn*` per i generatori (protocollo iteratore, nessuna
  continuazione).
- `Result<T, E>` + `?` per gli errori recuperabili (tipi somma, nessun
  unwinding).
- `panic` + `recover` per l'unwinding (per singolo task; nessuna cattura di
  continuazione).

Questo stack è a **costo zero**, **interoperabile con C** e **verificabile**.
Le continuazioni delimitate di prima classe aggiungerebbero un costo a
runtime — una copia dello stack delle chiamate alla cattura — e un onere di
verifica. Esponendo il calcolo come pura algebra dei termini e riduttore, Verum
consente di ragionare sui programmi basati su continuazioni mantenendo
prevedibile il runtime del linguaggio.

## Motore di riduzione {#reduction-engine}

Le tre regole di riduzione vengono fornite come riduttore a piccoli passi
accanto all'analisi delle variabili libere, alla sostituzione e
all'α-equivalenza:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` implementa inoltre `PartialEq`, `Eq`, `Display` e `Debug`.

- `cc_step` attiva β al vertice di `App`, le regole di valore e `Shift`
  immediato all'interno di `Reset`, e riduce sotto congruenze (sotto la testa e
  l'argomento di `App`, e sotto il corpo di `Reset`). Uno `Shift` al di fuori di
  qualsiasi `Reset` è bloccato — in accordo con la semantica operazionale del
  controllo delimitato.
- La continuazione catturata nella regola di shift immediato viene reificata
  come `λx. reset x` con un `x` fresco (scelto in modo da non oscurare una
  variabile libera dentro `body`).
- `cc_normalise(t, gas)` esegue la riduzione fino a un punto fisso con un
  budget rigido di passi, restituendo `(final, steps_used)`. `steps_used < gas`
  garantisce che sia stata raggiunta una forma normale (raggiungere una forma
  normale esattamente al passo `gas` restituisce `steps_used == gas`).
- `cc_alpha_eq` confronta i termini a meno di una ridenominazione coerente dei
  legami `Lam` / `Shift`, tramite attraversamento parallelo con tracciamento
  dello scope come [`cbpv_alpha_eq`](/it/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Stato {#status}

| File | Stato | Suite di conformità |
|---|---|---|
| `mod.vr` | **partial** | — (riesportazioni ombrello) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## Vedi anche {#see-also}

- **[Asincronia e concorrenza](/it/docs/language/async-concurrency)** —
  il modello di sospensione scelto da Verum.
- **[`stdlib/eval`](/it/docs/stdlib/eval)** — algebra dei termini Call-by-Push-Value
  e riduttore a piccoli passi.
- **[`stdlib/logic`](/it/docs/stdlib/logic)** — logica a livello di tipo,
  ortogonale a questa algebra di controllo.
- Articolo: *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
