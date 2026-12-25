---
sidebar_position: 16
title: Importazione da sistemi esterni
description: "Documentazione di Verum: Importazione da sistemi esterni."
locale: "it"
canonicalId: "tooling/foreign-import"
canonicalSha256: "3e308847fcb1c900"
slug: "/it/docs/tooling/foreign-import"
---

# `verum foreign-import` — Lettura di teoremi Coq / Lean4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` è l'**inverso dell'esportazione cross-formato**.
Legge un file sorgente Coq / Lean4 / Mizar / Isabelle ed emette uno
scheletro `.vr` Verum con una dichiarazione con corpo `@axiom` per ogni
teorema importato, attribuita al sorgente originale tramite
`@framework(<system>, "<source>:<line>")`.

L'utente o LLM-tactic compila poi il corpo della prova con tattiche
Verum, oppure mantiene `@axiom` trattando il sistema esterno come
confine di fiducia. In entrambi i casi, la **catena di citazioni viene preservata**:
`verum audit --framework-axioms` evidenzia ogni teorema attribuito a un
sistema esterno nel corpus.

## Modello mentale {#mental-model}

Un corpus Verum e un corpus esterno descrivono gli stessi teoremi da
angolazioni fondazionali differenti. L'importazione rende il corpus esterno
**raggiungibile dal sorgente Verum**: un file Lean4 `Mathlib.Algebra.Group.Basic`
diventa un file `.vr` con uno scheletro di teorema Verum per ciascun teorema
Lean, pronto per essere (a) dimostrato con una tattica Verum, oppure (b)
ammesso tramite `@axiom` mantenendo Lean come confine di fiducia.

## Sottocomando {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Flag di sistema `--from` {#from-system-tag}

Nomi canonici e alias:

| Canonico | Alias | Estensione sorgente |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

### `--format` {#format}

| Formato | Output |
|---|---|
| `skeleton` (predefinito) | Un sorgente `.vr` completo copiabile nel proprio progetto. |
| `json` | Payload strutturato per gli strumenti — ogni teorema importato elencato con `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Conteggio leggibile dall'utente + elenco dei nomi. |

### `--out` {#out}

Senza `--out` l'output viene inviato a stdout. Con `--out <PATH>` viene
scritto su disco.

## Esempi {#examples}

### Importazione di un file Coq {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

Si traducono quindi gli enunciati Coq originali (conservati come
commenti) in proposizioni Verum e si sostituisce `proof by axiom`
con un corpo di tattiche Verum.

### Importazione di un file Lean4 / Mathlib {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr ora contiene una dichiarazione Verum
# con corpo `@axiom` per ciascun teorema di Mathlib, attribuita ai
# numeri di riga originali.
```

### Output JSON per gli strumenti {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Output riepilogativo {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Contratto di estrazione per sistema {#per-system-extraction-contract}

Gli importatori estraggono gli **enunciati** (firma + proposizione);
i corpi delle prove vengono ammessi come `@axiom`. L'estrazione a livello di enunciato
popola un corpus Verum con l'inventario dei teoremi esterni; la traduzione completa
dei termini di prova non è ancora implementata.

### Coq {#coq}

Riconosce le parole chiave di primo livello `Theorem` / `Lemma` / `Corollary` /
`Axiom` / `Definition`. L'enunciato va dai `:` dopo il nome
fino al `.` finale (il terminatore di enunciato di Coq). I commenti `(* ... *)`
vengono rimossi prima dell'estrazione.

### Lean 4 {#lean-4}

Riconosce `theorem` / `lemma` / `axiom` / `def`. L'enunciato va
dai `:` dopo il nome fino a `:=` (il separatore di prova). Si arresta a
fine riga se non è presente `:=` (assiomi). I commenti su riga `-- ...`
vengono rimossi prima dell'estrazione.

### Mizar {#mizar}

Riconosce `theorem` / `definition`. L'enunciato prosegue fino al `;`
successivo (il terminatore di enunciato di Mizar). I commenti su riga `:: ...`
vengono rimossi prima dell'estrazione.

### Isabelle/HOL {#isabelle-hol}

Riconosce `theorem` / `lemma` / `axiomatization`. L'enunciato
si estende fino alla parola chiave successiva `proof` / `by` / `apply` (dove inizia
il corpo della prova). I commenti di blocco `(* ... *)` vengono rimossi prima
dell'estrazione.

## Contratto di validazione — `verum foreign-import` {#validation-contract}

| Regola | Errore |
|---|---|
| `--from` non presente nell'elenco canonico / alias | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` diverso da `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Il file sorgente non esiste | Errore di I/O segnalato su stderr, codice di uscita diverso da zero. |

## Involucro di riproducibilità {#reproducibility-envelope}

L'attribuzione `@framework(<system>, "<source>:<line>")` sopravvive
nella pipeline di audit di Verum: `verum audit --framework-axioms` elenca
ogni teorema importato raggruppato per sistema sorgente, in modo che i revisori vedano
esattamente quali teoremi Verum delega a quale fondazione
esterna. In combinazione con il generatore auto-paper, gli artefatti
pubblicati citano il sorgente del sistema esterno come confine di fiducia
di prima classe.

## Riproducibilità bidirezionale {#bidirectional-reproducibility}

Insieme a `verum export`, questo comando chiude il ciclo neutrale
rispetto alla fondazione:

```text
   sorgente esterno               corpus Verum                   target esterno
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  corpo di prova lato Verum
                                      │  (o mantenuto come @axiom)
```

Un teorema dimostrato in Verum può essere esportato in Lean; un teorema dimostrato
in Lean può essere importato in Verum e (ri)dimostrato dal kernel di Verum.
Una discordanza in qualsiasi passaggio indica un bug da qualche parte nella catena — il
**controllo di coerenza cross-sistema** usa l'identità di andata e ritorno per
individuare bug nel kernel dell'uno o dell'altro sistema.

## Uso in CI {#ci-usage}

```bash
# Importazione giornaliera di Mathlib: scarica l'ultima versione di Mathlib,
# rigenera gli scheletri di assiomi Verum ed esegue `verum audit --framework-axioms`
# per visualizzare la differenza rispetto all'importazione di ieri.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Riferimenti incrociati {#cross-references}

- **[Verifica → esportazione delle prove](/it/docs/verification/proof-export)**
  — la direzione inversa (Verum → sistema esterno).
- **[Verifica → assiomi di framework](/it/docs/verification/framework-axioms)**
  — cosa significa l'attribuzione `@framework(...)` e come la consumano
  le superfici di audit.
- **[Generatore auto-paper](/it/docs/tooling/auto-paper)** — ogni
  teorema importato compare nel documento generato con l'attribuzione
  del proprio sistema sorgente.
- **[Verifica → corpora di prove](/it/docs/verification/proof-corpora)**
  — convenzioni a livello di corpus (struttura dei file, attribuzione, igiene).
