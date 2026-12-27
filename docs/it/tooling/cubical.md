---
sidebar_position: 22
title: Catalogo cubico / HoTT
description: "Documentazione di Verum: Catalogo cubico / HoTT."
locale: "it"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/it/docs/tooling/cubical"
---

# `verum cubical` — Teoria dei tipi cubica + catalogo delle primitive HoTT {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum è neutrale rispetto ai fondamenti: logica classica, teoria dei tipi
cubica e HoTT coesistono tutte tramite opzioni per singolo corpus. Questa
pagina copre l'**inventario tipizzato delle primitive** per il livello
cubico / HoTT — gli elementi costitutivi che il kernel verifica e che le
prove citano quando necessitano di induzione sui cammini, trasporto, glue
o univalenza.

## Avvio rapido {#quick-start}

Costruisci un testimone di riflessività `refl(x)` di tipo
`HottPath<T>(x, x)` da `core.math.hott` in un modulo eseguibile:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## Modello mentale {#mental-model}

La teoria dei tipi cubica sostituisce l'uguaglianza proposizionale con
**cammini tipizzati**. Un cammino tra `x` e `y` in `A` è un oggetto
tipizzato di tipo `Path A x y`. Le funzioni agiscono sui cammini in modo
funtoriale (`ap`), i cammini possono essere invertiti (`sym`) e composti
(`trans`), e un eliminatore universale (`J` / induzione sui cammini)
consente di ridurre motivi arbitrari sui cammini al caso riflessivo.

Al di sopra dei cammini, il livello cubico aggiunge:

- **Trasporto** (`transp` / `coe` / `subst`) — sposta termini lungo una
  linea di tipi. Primitiva computazionale fondamentale.
- **Composizione** (`hcomp` / `comp`) — riempie il cubo; la struttura di
  fibranza di Kan che rende i cammini computazionalmente ben comportati.
- **Incollamento** (`Glue` / `unglue`) — incolla tipi parziali lungo una
  faccia. È la primitiva che rende **costruttiva l'univalenza**.
- **Univalenza** (`ua : Equiv A B → Path U A B`) — i tipi equivalenti
  sono uguali (in `U`). Derivabile costruttivamente da `Glue`.

Verum distribuisce queste primitive come un unico catalogo tipizzato;
IDE / documentazione / CI consumano tutti gli stessi dati.

## Riferimento dei sottocomandi {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Elenca ogni voce del catalogo con un riepilogo semantico su una riga.
`--category` filtra per gruppo concettuale; i valori validi sono
`identity`, `path_ops`, `induction`, `transport`, `composition`,
`glue`, `universe`.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

Documentazione strutturata completa per una singola primitiva: firma,
semantica, esempio canonico, regole di calcolo a cui partecipa e un
ancoraggio documentale stabile.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Alias: `transport` → `transp`, `ua` → `univalence`, `J` /
`path_induction` → `j_rule`, `coercion` → `coe`, ecc. I nomi sconosciuti
producono un'uscita diversa da zero.

### `rules` {#rules}

L'inventario completo delle regole di calcolo — ogni regola di riduzione
documentata dal catalogo. Il catalogo documenta **32 regole canoniche**
che coprono identità (`path-refl`, `path-J`, `path-J-refl-elim`), operazioni
sui cammini (`sym-sym-id`, `sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`),
trasporto (`transp-const`, `transp-fill`, `coe-uncurry`, `subst-refl`),
composizione (`hcomp-id-when-empty-system`, `comp-collapses-to-hcomp`),
incollamento (`glue-on-true-face`, `glue-on-false-face`, `glue-equiv`,
`unglue-glue`), equivalenza (`equiv-id`, `equiv-trans`, `equiv-sym`) e
univalenza (`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`).

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

Analizza e valida una formula di faccia CCHM — le condizioni al contorno
che guidano `hcomp` / `comp` / `Glue`.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

Il parser accetta la grammatica Unicode canonica (`∧` / `∨` / `⊤` / `⊥`)
e le alternative ASCII (`/\` / `\/` / `top` / `bot` / `and` / `or`).
Precedenza: `∧` lega più strettamente di `∨`; le parentesi hanno la
precedenza. Costanti: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

L'output JSON fornisce l'AST analizzato + la resa canonica + le variabili
libere — utile per integrazioni IDE che devono ispezionare
programmaticamente la struttura al contorno del cubo.

## Le 17 primitive canoniche {#the-17-canonical-primitives}

### Identità (3) {#identity-3}

- **`path`** — uguaglianza tipizzata. `Path A x y` è il tipo dei cammini
  da `x` a `y` in `A`.
- **`path_over`** — cammino eterogeneo sopra un cammino di base. Usato
  nella funtorialità dipendente.
- **`refl`** — riflessività. `refl A x : Path A x x`.

### Operazioni sui cammini (4) {#path-operations-4}

- **`sym`** — simmetria del cammino. Involutiva: `sym (sym p) ≡ p`.
- **`trans`** — concatenazione di cammini. Associativa; l'identità
  sinistra e destra è `refl`.
- **`ap`** — azione funtoriale sui cammini.
- **`apd`** — azione funtoriale dipendente.

### Induzione (1) {#induction-1}

- **`j_rule`** (alias: `j`, `path_induction`) — la regola J. Induzione
  sui cammini; riduce l'eliminatore su `refl` al caso base.

### Trasporto (3) {#transport-3}

- **`transp`** (alias: `transport`) — trasporto lungo una linea di tipi.
  Primitiva HoTT.
- **`coe`** (alias: `coercion`) — coercizione lungo un cammino. Definibile
  come `transp`.
- **`subst`** — sostituzione lungo un cammino.

### Composizione (2) {#composition-2}

- **`hcomp`** — composizione omogenea. Primitiva CCHM che guida la
  fibranza di Kan.
- **`comp`** — composizione eterogenea. Generalizzazione di `hcomp` su
  una linea variabile di tipi.

### Incollamento (Glue) (2) {#glue-2}

- **`glue`** — incolla tipi parziali lungo una faccia. La primitiva che
  abilita l'univalenza.
- **`unglue`** — distruttore per termini `glue`.

### Universo (2) {#universe-2}

- **`equiv`** — tipo delle equivalenze tipizzate.
- **`univalence`** (alias: `ua`) — `Equiv A B → Path U A B`. Derivabile
  costruttivamente da `Glue`. `ua-unique` impone l'unicità fino al
  cammino canonico.

## Confini dell'implementazione {#implementation-boundaries}

La CLI espone il catalogo delle primitive, le regole di calcolo dotate di
nome e un parser di formule di faccia con sintassi Unicode e ASCII,
precedenza, parentesi e tracciamento delle variabili libere. Il parsing e
la resa di una faccia non certificano una prova cubica.

I consumatori della libreria possono utilizzare `FaceFormula::lower_scoped`
da `verum_verification::cubical` per verificare un ambito dimensionale
esplicito e abbassare nell'algebra canonica delle facce del kernel. Le
dimensioni sconosciute vengono rifiutate prima della semplificazione. La
normalizzazione preserva la distinzione tra le due facce terminali e
l'intero intervallo.

Il kernel denominato supporta il trasporto ordinario sui cammini e la
formazione di cammini dipendenti. `CoreTerm::HComp` generale,
`CoreTerm::Glue` arbitrario e l'eliminazione induttiva superiore vengono
rifiutati da `verum_kernel::infer` finché non saranno implementati i
relativi giudizi completi di contorno e coerenza, mentre
`verum_kernel::total_glue` fornisce regole `Glue` derivate di isomorfismo
stretto (`TotalGlue`, `PartialGlue`, `GlueCover`) su facce totali e
coperture parziali finite. Le regole matematiche del catalogo descrivono
le operazioni cubiche complete; non sono prove che ogni operazione sia
implementata in generale. Vedi
[confini delle prove cubiche](/it/docs/verification/cubical-hott#computational-univalence).

## Utilizzo in CI {#ci-usage}

Fissa la forma del catalogo in modo che qualsiasi commit futuro che
aggiunga / rimuova una primitiva senza aggiornare i consumatori a valle
fallisca:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Riferimenti incrociati {#cross-references}

- **[Catalogo delle tattiche](/it/docs/tooling/tactic-catalogue)** — la
  superficie dei combinatori che guida i corpi delle prove; le primitive
  cubiche sono le operazioni a livello di kernel manipolate dalle tattiche.
- **[Verifica → cubical-hott](/it/docs/verification/cubical-hott)** —
  l'integrazione lato verifica: come le primitive cubiche partecipano a
  `@verify(formal)`.
- **[Generatore automatico di articoli](/it/docs/tooling/auto-paper)** —
  il `doc_anchor` di ogni primitiva viene consumato per collegamenti
  ipertestuali stabili tra formati negli articoli renderizzati.
