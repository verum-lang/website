---
sidebar_position: 16
title: Importazione da sistemi esterni
description: "Documentazione di Verum: Importazione da sistemi esterni."
locale: "it"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/it/docs/tooling/foreign-import"
---

# `verum foreign-import` — Lettura di teoremi Coq / Lean 4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` legge un file sorgente Coq, Lean 4, Mizar o Isabelle
ed emette uno scheletro di dichiarazione Verum `.vr` per ogni enunciato
estratto, attribuito al file e alla riga sorgente originali tramite
`@framework(<tag>, "<source>:<line>")`.

Gli scheletri di teoremi, lemmi e corollari vengono emessi con un corpo
segnaposto `proof by axiom;`. Poi si traduce ogni enunciato esterno
(conservato come commento) in una proposizione Verum e si sostituisce
`proof by axiom;` con una prova Verum — oppure si lascia la dichiarazione
ammessa trattando il sistema esterno come confine di fiducia. In entrambi i
casi, la **catena di citazioni viene preservata**:
`verum audit --framework-axioms` evidenzia ogni dichiarazione attribuita a
un sistema esterno nel corpus.

## Avvio rapido {#quick-start}

Definisci una struct di intestazione `@repr(C)` compatibile con l'ABI C con
campi senza segno a larghezza fissa (`UInt32`) e validane i valori di layout
direttamente in Verum:

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## Modello mentale {#mental-model}

Un corpus Verum e un corpus esterno descrivono gli stessi teoremi da
angolazioni fondazionali differenti. L'importazione rende un inventario di
teoremi esterni **raggiungibile dal sorgente Verum**: un file Lean 4
`Mathlib.Algebra.Group.Basic` diventa un file `.vr` con uno scheletro di
dichiarazione Verum per ciascun teorema Lean estratto, pronto per essere
(a) tradotto e dimostrato con una prova Verum, oppure (b) mantenuto come
ammissione attribuita a un sistema esterno con Lean come confine di
fiducia esplicito.

## Sottocomando {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Flag di sistema `--from` {#from-system-tag}

Nomi canonici, alias accettati e tag `@framework` emessi:

| Canonico | Alias | Estensione sorgente | Tag `@framework` emesso |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Solo questi quattro sistemi dispongono di un importatore di enunciati
(`verum foreign-import` non importa file sorgente Agda, Dedukti o
Metamath).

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
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="Modifica delle dichiarazioni axiom importate"}
Nella grammatica Verum (`axiom_decl`), una dichiarazione `axiom` termina
direttamente con `;` e **non** accetta una clausola `proof by` (solo le
dichiarazioni `theorem`, `lemma` e `corollary` accettano corpi di prova).
L'emettitore di scheletri attuale appende uniformemente `proof by axiom;` a
tutte le dichiarazioni emesse — inclusi gli scheletri `public axiom` — e
fa riferimento a `@axiom` nel commento di intestazione generato (Verum non
ha un attributo `@axiom`; `axiom` è una parola chiave di dichiarazione nuda).
Quando compili un file importato che contiene voci `public axiom`, rimuovi
la clausola finale `proof by axiom;` in modo che ciascun `axiom` termini
con `;`.
:::

Si traducono quindi gli enunciati Coq originali (conservati come
commenti) in proposizioni Verum e si sostituisce `proof by axiom;` su
teoremi e lemmi con un corpo di tattiche Verum.

### Importazione di un file Lean 4 / Mathlib {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr ora contiene uno scheletro di
# dichiarazione Verum per ciascun elemento estratto da Mathlib, attribuito tramite
# @framework(lean_mathlib4, "<source>:<line>").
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

Gli importatori estraggono gli **enunciati** (tipo di dichiarazione, nome,
percorso di scope, riga sorgente e testo verbatim dell'enunciato esterno); i
corpi delle prove non vengono tradotti e vengono emessi come segnaposto
`proof by axiom;` (con gli elementi `Definition` / `def` mappati su scheletri
opachi `axiom`). L'estrazione a livello di enunciato popola un corpus Verum
con l'inventario dei teoremi esterni; la traduzione completa dei termini di
prova non è implementata.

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

## Relazione con `verum export` {#relationship-to-verum-export}

`verum foreign-import` è un **flusso di lavoro unidirezionale di importazione
degli enunciati** da file esterni Coq, Lean 4, Mizar e Isabelle verso
scheletri Verum `.vr`:

```text
   sorgente esterno               corpus Verum                   verifica nativa Verum
   (Coq / Lean 4 /                (scheletro .vr con             (verum verify /
    Mizar / Isabelle)              attribuzione @framework)       replay nativo delle prove)
       │                              │                                │
       │  verum foreign-import        │  traduci enunciato e           │
       └────────────────────────────► │  sostituisci `proof by axiom;` ► │
```

Attualmente **non** forma un ciclo bidirezionale di andata e ritorno con
`verum export`. `verum export` abilita `typed-ir` e `owl2-fs` e **rifiuta** i
target di prova esterni (`coq`, `lean`, `dedukti`, `agda` e `metamath`)
prima di creare i file di output perché la traduzione esatta delle prove che
preserva gli enunciati verso tali target non è ancora implementata. Vedi
**[Verifica → esportazione delle prove](/it/docs/verification/proof-export)**
per i confini dell'esportazione e
**[Replay nativo delle prove](/it/docs/tooling/native-proof-replay)** per
riverificare nativamente in Verum le prove tradotte.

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
  — confini attuali dell'esportazione (`verum export` abilita `typed-ir` e
  `owl2-fs` e rifiuta i target di prova esterni `coq`, `lean`, `dedukti`,
  `agda` e `metamath` prima di scrivere).
- **[Verifica → assiomi di framework](/it/docs/verification/framework-axioms)**
  — cosa significa l'attribuzione `@framework(...)` e come la consumano
  le superfici di audit.
- **[Generatore auto-paper](/it/docs/tooling/auto-paper)** — ogni
  teorema importato compare nel documento generato con l'attribuzione
  del proprio sistema sorgente.
- **[Verifica → corpora di prove](/it/docs/verification/proof-corpora)**
  — convenzioni a livello di corpus (struttura dei file, attribuzione, igiene).
