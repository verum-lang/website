---
sidebar_position: 5
title: "Prove"
description: "Documentazione Verum: Prove."
locale: "it"
canonicalId: "verification/proofs"
canonicalSha256: "f51d4da76e665320"
slug: "/it/docs/verification/proofs"
---

# Prove {#proofs}

Quando l'SMT non riesce a chiudere un'obbligazione — perché la teoria è
indecidibile, la struttura dei quantificatori è complessa oppure
l'invariante richiede induzione — si scrive un **termine di prova**
(*proof term*).

Il DSL per le prove di Verum si ispira alle tattiche di Coq e alle
prove in modalità termine di Lean, ma è integrato direttamente nel
linguaggio.

## Teorema, lemma, assioma {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — una prova con nome riutilizzata nella verifica successiva.
- **`lemma`** — un ausiliario locale (come `theorem`, ma con visibilità inferiore).
- **`axiom`** — un'asserzione non verificata. Da usare con parsimonia.
- **`corollary`** — zucchero sintattico per «segue da X».

## Tattiche {#tactics}

La produzione `tactic_name` della grammatica elenca questi nomi:

### Procedure decisionali {#decision-procedures}

| Tattica | Ruolo |
|---------|-------|
| `auto`    | tenta SMT + procedure decisionali comuni |
| `smt`     | invia direttamente al router delle capability |
| `simp`    | riscrittura per semplificazione |
| `ring`    | riscrittura con assiomi di anello (per l'aritmetica) |
| `field`   | riscrittura con assiomi di campo |
| `omega`   | aritmetica lineare intera / razionale |
| `blast`   | chiusura di congruenza aggressiva + riscrittura |
| `trivial` | chiude per riflessività / risultato immediato |

### Struttura della prova {#proof-structure}

| Tattica | Ruolo |
|---------|-------|
| `assumption`    | chiude il goal usando un'ipotesi presente nello scope |
| `contradiction` | deriva il falso dall'insieme delle ipotesi |
| `induction x`   | induzione strutturale su `x` |
| `cases x`       | analisi per casi su `x` |
| `rewrite [= lemma]` | riscrive utilizzando un lemma |
| `unfold name`   | espande una definizione |
| `apply lemma`   | applica un lemma con nome |
| `exact term`    | chiude con il termine specificato |
| `intro` / `intros` | introduce ipotesi |

### Specifiche per Cubical / HoTT {#cubical-hott-specific}

| Tattica | Ruolo |
|---------|-------|
| `cubical`         | instrada al normalizzatore cubico |
| `category_simp`   | riscritture categoriali |
| `category_law`    | applica una legge categoriale per nome |
| `descent_check`   | verifica una proprietà in stile descent |

### Combinatori {#combinators}

```
try { T } [else { T' }]      // tenta T, ripiega su T' in caso di fallimento
repeat [(n)] { T }           // applica T fino a n volte (o fino al punto fisso)
first { T1; T2; ... }        // tenta le alternative in ordine, si ferma al primo successo
all_goals { T }              // applica T a ogni goal rimanente
focus(n) { T }               // applica T solo al goal numero n
```

### Parole chiave per prove strutturate {#structured-proof-keywords}

```
have   h : T by ...          // introduce un'assunzione locale con relativa prova
show   goal                  // dichiara ciò che si sta dimostrando
suffices T by ...            // riduce la prova alla dimostrazione di T
obtain (a, b) by ex          // destruttura un esistenziale
qed                          // chiude il goal corrente (terminale)
```

Le tattiche definite dall'utente estendono questo insieme tramite
`@tactic meta fn` (vedi **Estensibilità delle tattiche** più sotto).

## `calc` — ragionamento equazionale {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## Verifica meccanizzata {#machine-checking}

Ogni termine di prova — sia scritto a mano, sia prodotto da una
tattica, sia generato da un certificato SMT — raggiunge
**`verum_kernel`**, il verificatore fidato in stile LCF. Il kernel
ricontrolla il termine di prova rispetto al suo tipo dichiarato usando
una regola di tipaggio per ciascun costruttore `CoreTerm` — Var /
Universe / Pi / Lam / App / Sigma / Pair / Fst / Snd / PathTy / Refl /
PathOver / HComp / Transport / Glue / Refine / Quotient / QuotIntro /
QuotElim / Inductive / Elim / Axiom più gli operatori Diakrisis ε/α +
modali + coesivi (∫ ⊣ ♭ ⊣ ♯). La tassonomia completa delle regole
enumera 38 regole del kernel con nome (`KernelRule` in
`proof_tree.rs::full_list()`); vedi
[kernel fidato](/it/docs/architecture/trusted-kernel) per l'elenco
completo e i confini esatti di applicazione (attualmente `HComp` e `Glue`
restituiscono `UnsupportedCubical`, e `replay_smt_cert` convalida
l'involucro del certificato e l'hash dell'obbligazione prima di
restituire `KernelError::UnsupportedSmtCertificate` finché non sarà
disponibile una ricostruzione verificata regola per regola). Il replay
portabile delle prove chiuse (`verum-native/1` e l'opzionale
`verum-native-funext/1`) passa attraverso i doppi verificatori di
sostituzione + NbE di `verum_proof`, mentre i teoremi esatti di primo
livello (incluse le ipotesi di legge dipendenti di rango 2 solo meta
`fn<i: meta X>() -> E(...)` istanziate tramite `law(j)`) vengono
elaborati attraverso `verum_source_proof`.

Ecco perché le tattiche si trovano *al di fuori* della Trusted Computing
Base (TCB) di Verum: una tattica difettosa o fallisce nel costruire un
termine di prova oppure ne costruisce uno mal tipato che il kernel
rifiuta; non può far passare un teorema falso oltre questo controllo.

`@verify(certified)` esegue inoltre una convalida incrociata tramite una
tecnica di verifica ortogonale (attraverso `solve_cross_validate` in
`verum_smt::backend_switcher`) e, in caso di successo, emette un file
`.verum-cert` contenente il termine di prova insieme all'elenco delle
dipendenze da assiomi di framework. Vedi
**[Architettura → kernel fidato](/it/docs/architecture/trusted-kernel)**
per il set completo di regole e
**[Assiomi di framework](/it/docs/verification/framework-axioms)** per
sapere come i risultati postulati emergono nell'involucro del
certificato.

## Bytecode con prove incorporate {#proof-carrying-bytecode}

Il formato VBC (bytecode Verum) incorpora opzionalmente i certificati di
prova accanto al bytecode (tramite `verum_smt::proof_carrying_code`). Un
consumatore del modulo può:

- verificare le prove in modo indipendente (senza rieseguire il compilatore);
- fidarsi del certificato e saltare la verifica;
- rifiutare il modulo se il certificato non è valido.

Questo consente di distribuire librerie verificate i cui consumatori
possono sottoporre le prove ad audit offline.

## Costruire una prova dal basso verso l'alto {#building-a-proof-bottom-up}

1. Inizia con `by auto` per vedere fin dove arriva l'SMT.
2. Se fallisce, esamina il controesempio.
3. Introduci lemmi (`have h: T by ...`) che scompongano il problema.
4. Applica l'induzione dove necessario.
5. Raggiungi `qed`.

Flusso tipico dell'utente esperto: il 60% delle obbligazioni si risolve
con `by auto`, il 30% con `by induction X; auto` e il 10% richiede un
lavoro vero e proprio.

## Schemi comuni {#common-patterns}

### Induzione strutturale sulle liste {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### Analisi per casi sui tipi somma {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case None    => qed
        case Some(n) => qed
    }
}
```

### Contraddizione {#contradiction}

```verum
lemma no_negative_length(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... deriva l'assurdo da come è definita len()
        qed
    }
}
```

## Estensibilità delle tattiche {#tactic-extensibility}

Gli utenti possono definire tattiche personalizzate tramite `meta fn`
(vedi **[Metaprogrammazione](/it/docs/language/meta/overview)**):

```verum
@tactic
meta fn my_tactic(goal: quote) -> quote { ... }

theorem foo() -> ... {
    by my_tactic;
}
```

## Vedi anche {#see-also}

- **[Verifica graduale](/it/docs/verification/gradual-verification)**
  — quando ricorrere alle prove; il dispatch di strategia a due livelli.
- **[Cubical e HoTT](/it/docs/verification/cubical-hott)** — tecniche di
  prova per i tipi di cammino (*path types*).
- **[Assiomi di framework](/it/docs/verification/framework-axioms)** —
  postulazione di risultati esterni (Lurie HTT, Connes, Petz, …) con
  citazioni esplicite, consumati tramite `apply` nei corpi delle prove.
- **[Architettura → integrazione SMT](/it/docs/architecture/smt-integration)**
  — come le tattiche invocano il solver.
- **[Architettura → kernel fidato](/it/docs/architecture/trusted-kernel)**
  — il ciclo di controllo LCF che riverifica ogni termine di prova
  emesso dalle tattiche; ognuna delle 22 tattiche della grammatica è
  al di fuori della TCB perché il controllo del kernel è l'unico gate.
