---
sidebar_position: 7
title: Glossario
description: "Documentazione Verum: Glossario."
locale: "it"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/it/docs/reference/glossary"
---

# Glossario {#glossary}

Termini che ricorrono in tutta la documentazione di Verum, con i relativi
significati precisi.

## Avvio rapido {#quick-start}

Osserva quattro termini fondamentali di Verum insieme in un unico frammento
eseguibile: un tipo di raffinamento (`Score`), un tipo somma (`Outcome`), il
test di pattern (`is`) e un valutatore puro:

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**Tipo affine** (*Affine type*) — Un tipo i cui valori possono essere usati al
massimo una volta; il compilatore vieta la duplicazione ma consente di
scartarli. Dichiarato con `type affine T is ...`.

**AOT** — Compilazione Ahead-of-Time. Il backend LLVM di Verum che produce
binari nativi. Livello 1 del modello di esecuzione a due livelli.

**Aliasing** — Riferimenti multipli allo stesso valore. Regole di Verum: un
numero qualsiasi di riferimenti immutabili (`&T`), oppure esattamente un
riferimento mutabile (`&mut T`).

**Attributo** — Un'annotazione a tempo di compilazione scritta con il prefisso
`@`, come `@derive(Clone)` o `@verify(formal)`.

## C {#c}

**Capability** — (1) Nel sistema di contesti, una dipendenza runtime dichiarata o
un permesso (come `Database` o `Database with [Read]`) fornito tramite `provide`
e richiesto tramite `using [...]`. (2) In CBGR, uno di otto bit che indicano le
operazioni consentite su un riferimento (`READ`, `WRITE`, `EXECUTE`, `DELEGATE`,
`REVOKE`, `BORROWED`, `MUTABLE`, `NO_ESCAPE`), soggetto ad attenuazione monotonica.

**CBGR** — Riferimenti generazionali basati su capability (*Capability-Based
Generational References*). Il meccanismo predefinito di sicurezza della memoria
di Verum, con obiettivo di overhead di controllo a runtime `< 15 ns` per
dereferenziazione.

**Cog** — Un pacchetto Verum. Archivio distribuibile contenente VBC, metadati
e certificati di prova opzionali.

**Proprietà computazionale** (*Computational property*) — Una classificazione
degli effetti collaterali a tempo di compilazione inferita dal type checker
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`) con overhead a
runtime pari a zero. Distinta dai contesti runtime (`using [...]`); Verum non
dispone di effetti algebrici.

**Contesto** — Un'interfaccia di dipendenza runtime dichiarata, richiesta tramite
`using [...]` e fornita tramite `provide`. Sostituisce variabili globali e
thread-local.

**Contratto** — Una specifica di funzione o di ciclo: `requires`, `ensures`
(o `where ensures`), `invariant` di ciclo e `decreases`.

**Cubicale** — Teoria dei tipi cubicale. Il fondamento di Verum per i tipi
percorso e i tipi induttivi superiori con univalenza computazionale.

## D {#d}

**Tipo dipendente** (*Dependent type*) — Un tipo che dipende da un valore.
Tipi Π (tipi di funzione il cui ritorno dipende da un argomento), tipi Σ
(coppie il cui secondo elemento dipende dal primo), tipi percorso.

**Derive** — Generazione automatica di implementazioni di protocollo tramite
`@derive(P)`.

## E {#e}

**Epoca** (*Epoch*) — Una versione aggiuntiva verificata rispetto ai metadati di
allocazione negli snapshot dei riferimenti CBGR. Le epoche avanzano mediante
operazioni esplicite, non tramite un clock periodico. L'esaurimento delle
generazioni di allocazione viene gestito separatamente. Vedi
[Gestione della memoria](/it/docs/stdlib/mem).

**Analisi di escape** — Inferenza a tempo di compilazione per stabilire se un
riferimento può sopravvivere allo scope che lo ha prodotto. Usata per
promuovere `&T` a `&checked T`.

**Modalità di esecuzione** — Interprete (interpretazione diretta del VBC,
avvio istantaneo) o AOT (VBC abbassato tramite LLVM per CPU, o MLIR per codice
`@device(gpu)`). Verum non dispone di un livello JIT.
Vedi **[Livelli di esecuzione](/it/docs/architecture/runtime-tiers)**.

**Livello di esecuzione** (*Execution tier*) — Uno dei due livelli di
compilazione ed esecuzione di Verum: **Livello 0** (interprete diretto del
bytecode VBC) e **Livello 1** (compilazione nativa AOT tramite LLVM).
Indipendente dal livello di riferimento. Vedi
**[Livelli di esecuzione](/it/docs/architecture/runtime-tiers)**.

## F {#f}

**FatRef** — Riferimento da 32 byte per tipi unsized (slice, `dyn`).

**FFI** — Foreign Function Interface. Blocchi `ffi Name { ... }` con contratti e
dichiarazioni `@extern(...)` che supportano le convenzioni di chiamata `"C"`,
`"stdcall"`, `"fastcall"`, `"sysv64"`, `"system"`, `"interrupt"` e `"naked"`.
Vedi **[Linguaggio → FFI](/it/docs/language/ffi)**.

## G {#g}

**Generazione** — Un contatore a 32 bit nell'intestazione CBGR di
un'allocazione, incrementato alla deallocazione. Un riferimento con una
generazione obsoleta viene rifiutato.

**Generico** — Un tipo o una funzione parametrizzati da tipi, valori costanti,
lifetime, kind o contesti.

## H {#h}

**HIT** — Tipo induttivo superiore (*Higher-Inductive Type*). Un tipo somma con
costruttori di percorso — ossia costruttori che producono uguaglianze, non solo
valori.

**HoTT** — Teoria dei tipi omotopica (*Homotopy Type Theory*). La famiglia di
teorie dei tipi in cui i tipi percorso e l'univalenza sono di prima classe.
Verum ne implementa un frammento cubicale.

## I {#i}

**Compilazione incrementale** — Ricompilazione delle sole funzioni il cui
sorgente o le cui dipendenze sono cambiati. Modalità predefinita di Verum.

**Invariante** — Una proprietà che vale a ogni iterazione di un ciclo,
dichiarata con la clausola `invariant`.

**`is`** — Parola chiave riservata. Usata in `type T is ...` e come operatore
di test di pattern / tipo.

## L {#l}

**Tipo lineare** — Un tipo i cui valori devono essere usati esattamente una
volta. Più restrittivo del tipo affine.

**LSP** — Language Server Protocol. `verum lsp` implementa LSP 3.17.

## M {#m}

**Meta-funzione** — `meta fn` — una funzione eseguita a tempo di compilazione.

**Modulo** — Un file `.vr` o una directory contenente `mod.vr`. Importato con
`mount`.

## N {#n}

**Nursery** — Uno scope di concorrenza strutturata. Possiede un insieme di
task; non ritorna finché non sono stati tutti uniti (join) o annullati.

## O {#o}

**Obbligo** (*Obligation*) — Un requisito di prova generato dal verificatore,
come «dimostra che `xs[i]` è entro i limiti» o «dimostra che la postcondizione
è soddisfatta».

**Regola dell'orfano** (*Orphan rule*) — Coerenza delle implementazioni di
protocollo tra cog diversi: un'implementazione `implement P for T` è valida
solo se `P` o `T` proviene dal cog che la definisce.

## P {#p}

**Tipo percorso** (*Path type*) — `Path<A>(a, b)` — una prova che `a` e `b`
sono uguali nel tipo `A`, trattata come dato trasportabile.

**Portfolio (verifica)** — Esecuzione in parallelo di più adattatori di
risolutori sullo stesso obbligo e validazione incrociata.

**Protocollo** — Il nome adottato da Verum per ciò che altri linguaggi chiamano
trait o interface. Dichiarato come `type P is protocol { ... };`.

## R {#r}

**Livello di riferimento** (*Reference tier*) — Uno dei tre livelli di sicurezza
dei riferimenti CBGR di Verum: **Livello 0** (`&T` / `&mut T`, riferimento CBGR
gestito predefinito con obiettivo di validazione `< 15 ns`), **Livello 1**
(`&checked T` / `&checked mut T`, riferimento sicuro rispetto all'analisi di
escape dimostrato dal compilatore con controllo a runtime `0 ns`) e
**Livello 2** (`&unsafe T` / `&unsafe mut T`, riferimento non controllato con
overhead `0 ns` che richiede una prova manuale di sicurezza). Indipendente dal
livello di esecuzione.

**Tipo di raffinamento** — Un tipo accompagnato da un predicato che ogni valore
deve soddisfare: `Int { self > 0 }`.

**Riflessione dei raffinamenti** — Estensione del vocabolario dei raffinamenti
rendendo disponibili come definizioni SMT predicati puri definiti dall'utente.

## S {#s}

**Onestà semantica** (*Semantic honesty*) — La regola di Verum secondo cui i
nomi dei tipi descrivono il significato, non l'implementazione: `List` (non
`Vec`), `Text` (non `String`).

**SMT** — Satisfiability Modulo Theories. La classe di risolutori a cui il
backend di verifica di Verum invia gli obblighi. A livello di linguaggio, Verum
non si vincola a uno specifico risolutore SMT; l'implementazione invia gli
obblighi agli adattatori di risolutori dietro il router delle capability.

**SSA** — Forma Static Single Assignment. Utilizzata dall'analisi CBGR.

**Concorrenza strutturata** — Concorrenza organizzata in scope lessicali
(nursery) che possiedono i lifetime dei propri task.

## T {#t}

**Task** — Un'unità di esecuzione asincrona. Avviata con `spawn`; unita tramite
un `JoinHandle`.

**Teorema** — Un enunciato dimostrato dichiarato con la parola chiave `theorem`.

**Interoperabilità tra teorie** (*Theory interop*) — `core.theory_interop`, il
modulo della libreria standard orientato alla ricerca che organizza teorie
rappresentate formalmente come oggetti in un ∞-topos, traduce tra di esse
mediante estensioni di Kan e ne verifica la coerenza mediante condizioni di
discesa.

**ThinRef** — Riferimento da 16 byte per tipi sized.

**Livello** (*Tier*) — Vedi «Livello di esecuzione» e «Livello di riferimento».

**Trasporto** (*Transport*) — Spostamento di un valore lungo un percorso a
livello di tipo. Operazione fondamentale nella teoria dei tipi cubicale.

## U {#u}

**Univalenza** — L'assioma «l'equivalenza di tipi è uguaglianza di tipi». Verum
la implementa computazionalmente nel proprio frammento cubicale.

## V {#v}

**V-LLSI** — Verum Low-Level System Interface. Livello kernel senza FFI.

**VBC** — Verum ByteCode. La rappresentazione intermedia unificata del
compilatore. Ogni livello viene eseguito su VBC.

**VCS** — Verum Conformance Suite. La suite completa di test di conformità del
linguaggio in `vcs/`.
