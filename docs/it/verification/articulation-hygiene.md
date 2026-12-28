---
sidebar_position: 18
title: "Igiene dell'articolazione"
description: "Documentazione di Verum: igiene dell'articolazione."
locale: "it"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/it/docs/verification/articulation-hygiene"
---

# Igiene dell'articolazione {#articulation-hygiene}

> Ogni superficie «self-X» in Verum si fattorizza come `(Φ, Φ^κ, t)` dove
> Φ è un endofuntore esplicito, Φ^κ la sua iterazione κ-esima e t un oggetto
> terminale o fisso. Il testimone di profondità blocca lo schema di
> paradosso di Yanofsky a tempo di compilazione senza richiedere trucchi per singolo paradosso.

L'Igiene dell'articolazione è il corrispettivo nella sintassi superficiale del controllo
di profondità [`K-Refine`](trusted-kernel.md) del kernel. Laddove `K-Refine` impone
una stratificazione stretta della profondità di M-iterazione a livello dei CoreTerm,
l'Igiene dell'articolazione eleva la stessa disciplina fino alla sintassi
superficiale di Verum: ogni tipo ricorsivo, osservazione corecursiva, cella
di cammino HIT, funzione ricorsiva o corpo di protocollo contenente `self` è
tenuto ad ammettere una fattorizzazione `(Φ, κ, t)`, dove Φ è un
endofuntore esplicito e κ un testimone di profondità.

Questa pagina è normativa per [VVA](../architecture/verification-pipeline.md)
§13.

---

## Avvio rapido {#quick-start}

Usa tipi wrapper nominali distinti per preservare i confini concettuali invece di collassare strati indipendenti in interi grezzi:

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. Principio (NO-19) {#1-principle-no-19}

Il principio di igiene è un'unica legge di riscrittura:

> **NO-19.** Ogni forma superficiale di Verum che nomina sé stessa in modo riflessivo
> (`Self`, `This`, `Same`, `Own`, il nome stesso del tipo in un
> argomento di costruttore, i marcatori `@recursive` / `@corecursive`,
> le varianti cella di cammino degli HIT, la sintassi quote dentro `meta`) deve essere
> riducibile a una tripla `(Φ, Φ^κ, t)` dove:
>
> - **Φ** è un endofuntore *esplicito* sulla categoria portante;
> - **Φ^κ** è la sua iterazione κ-esima con κ ordinale definito (1, ω,
>   ω^op, …);
> - **t** è un oggetto terminale o fisso *nominato* raggiunto
>   dall'iterazione.

La tripla è un *testimone di profondità*: l'esistenza di `(Φ, κ, t)` significa che
l'auto-riferimento passa attraverso un numero definito di passi di M-iterazione,
e il kernel può rifiutare qualsiasi uso riflessivo che forzerebbe
`dp(self) ≥ dp(carrier) + 1`. Questa è esattamente la disuguaglianza che
[Yanofsky 2003](https://arxiv.org/abs/math/0305282) mostra essere necessaria
per lo schema universale dei paradossi; bloccarla in superficie chiude
Russell, Curry, Cantor, Burali-Forti, Tarski, Lawvere, Girard,
le diagonali alla Gödel, Löb, Grelling–Nelson — tutti insieme.

Verum si colloca qui tra due estremi:

- **Coq / Lean / Agda**: vietano l'impredicatività con un controllo di
  positività stretta sui costruttori induttivi, poi tamponano i problemi
  rimanenti caso per caso (il selettore impredicative-Prop su `Set` di Coq,
  la dimostrazione di correttezza dell'assioma quoziente in Lean, `--without-K`
  di Agda). Ciascun sistema interiorizza un insieme *diverso* di
  blocchi contro i paradossi.
- **Haskell / OCaml**: non bloccano affatto i paradossi (il Sistema F ammette
  la tipizzazione di Russell se `forall a. a` è abitato; la correttezza deriva dal
  runtime).

La posizione di Verum: una sola regola (`K-Refine` + Igiene dell'articolazione come
sua elevazione superficiale) chiude simultaneamente ogni schema di paradosso, e
il costo implementativo è limitato dalla dimensione della tabella di
fattorizzazione §13.2 — otto righe.

---

## 2. La tabella di igiene (§13.2) {#2-the-hygiene-table-13-2}

| Forma superficiale | Fattorizzazione `(Φ, κ, t)` |
|---|---|
| `Self` (nel corpo di un protocollo) | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| `&mut self` mutabile | `(Id_via_write, 1, current)` |
| Induttivo `Rec(...)` in `type T is Base \| Rec(T)` | `(T_succ, ω, least_fp)` |
| Coinduttivo `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| HIT `S1` con `Loop() = Base..Base` | `(loop_action, ω, base)` |
| Quote `quote { expr }` (meta) | `(Meta_lift, 1, expr_ast)` |

**Lettura delle triple.** Ogni tripla va letta così: la forma superficiale
denota la κ-esima iterata di Φ applicata a t.

- `(Id, 1, receiver_object)` — la fattorizzazione banale: `self`
  nel corpo di un protocollo è il ricevitore, dopo una applicazione del
  funtore identità.
- `(T_succ, ω, least_fp)` — il tipo induttivo è il minimo
  punto fisso del *funtore successore* `T_succ(X) = Base + Rec(X)`,
  raggiunto dopo ω iterazioni da `Base`.
- `(T_prod_A, ω^op, greatest_fp)` — il tipo coinduttivo è il
  *massimo* punto fisso (ω^op = costruzione del limite inverso) di
  `T_prod_A(X) = A × X`.
- `(loop_action, ω, base)` — una variante cella di cammino HIT `Loop() =
  Base..Base` denota l'azione di un cappio `Loop : base = base` dopo
  ω iterazioni.
- `(Meta_lift, 1, expr_ast)` — citare un'espressione nel
  meta-sistema equivale a un'applicazione di `Meta_lift`, il funtore di promozione dalla sintassi all'AST.

Le fattorizzazioni contano in due ambiti: **come documentazione** consentono
al lettore di comprendere la struttura categoriale di ciascun costrutto;
**come disciplina del compilatore** forniscono al kernel un κ definito da
sostituire nel calcolo di `dp` di `K-Refine`.

---

## 3. Applicazione da parte del compilatore {#3-compiler-enforcement}

L'igiene è articolata su due livelli — un *reporter* che espone il
profilo di un corpus e un *passo del kernel* vincolante che trasforma
gli auto-riferimenti non fattorizzabili in errori a tempo di compilazione.

### 3.1 Il reporter di audit {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # adatto alla CI
```

Il reporter percorre ogni file `.vr` sotto la directory del manifest del
progetto corrente (non è accettato alcun argomento posizionale di percorso),
esaminando le dichiarazioni di tipo e funzione e classificando ciascuna forma
superficiale auto-referenziale secondo la tabella §13.2. Non è vincolante —
il suo scopo è esporre il profilo di igiene del corpus affinché gli autori
possano esaminarlo.

Superfici riconosciute:

| Superficie rilevata | Classe di igiene | Fattorizzazione |
|---|---|---|
| `type T is Base \| Rec(T)` (auto-riferimento `Path`) | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)` (auto-riferimento `Generic`) | `inductive` | come sopra |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base` (variante cella di cammino) | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)` (corpo newtype) | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

L'attraversatore di ricorsione è deliberatamente conservativo: discende
attraverso `TypeKind::{Path, Generic, Tuple, Array, Slice, Function,
Reference, DependentApp, PathType}` così che la ricorsione attraverso qualsiasi
posizione di tipo annidata venga rilevata, ma non segue gli alias
di tipo. La conservatività in questa direzione (falsi negativi) è
accettabile; la direzione opposta (segnalazioni eccessive) bloccherebbe
codice valido.

**Esempio di output:**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

L'output JSON rispecchia gli stessi dati con `schema_version: 1` per un
consumo deterministico in CI.

### 3.2 Il gate di igiene rigorosa {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

Il gate rigoroso promuove la verifica di igiene da segnalazione consultiva a
fallimento vincolante in CI. Percorre ogni file `.vr` sotto la directory del
manifest del progetto ed esamina i corpi delle funzioni:

1. I metodi con un parametro ricevitore `self` (dove `self` e le proiezioni
   associate come `Self.Item` o `&mut self` sono legittimamente vincolati
   dalla dichiarazione che li racchiude) sono consentiti.
2. Le funzioni libere vengono ispezionate ricorsivamente lungo i rispettivi
   alberi delle espressioni per individuare occorrenze grezze e non
   fattorizzate di `self`.
3. Qualsiasi `self` grezzo nel corpo di una funzione libera viene segnalato
   con il codice `E_HYGIENE_UNFACTORED_SELF`, facendo terminare
   `verum audit --hygiene-strict` con codice di uscita diverso da zero.

Quando l'igiene rigorosa è abilitata in CI, i riferimenti a `self` non
fattorizzati fanno fallire meccanicamente la build; `--hygiene` fornisce il
profilo consultivo complementare su superfici induttive, coinduttive, HIT,
newtype, ricorsive e corecursive.

---

## 4. Esempi svolti {#4-worked-examples}

### 4.1 `Nat` — l'induttivo canonico {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

Classificazione del reporter: `inductive`, fattorizzazione `(T_succ, ω,
least_fp)`. Il funtore successore `T_succ(X) = 1 + X` ha il suo minimo
punto fisso a ω iterazioni da `Zero` — la nota
costruzione di ℕ come algebra iniziale della monade maybe.

In termini di `K-Refine`: `dp(Nat) = 1` (un passo di M-iterazione oltre
l'universo dei suoi costruttori), quindi qualsiasi predicato su `Nat` deve
soddisfare `dp(P) < 2` — ossia `P` vive a un universo ≤ 1. Un predicato
come `Nat.eq` vive all'universo 0 e soddisfa la disuguaglianza;
il predicato diagonale `λ n. ¬(P_n n)` (in stile Russell) spingerebbe
`dp(P)` oltre la soglia e viene rifiutato.

### 4.2 `Stream<A>` — il coinduttivo canonico {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

Classificazione del reporter: `coinductive`, fattorizzazione `(T_prod,
ω^op, greatest_fp)`. Il funtore `T_prod_A(X) = A × X` ha il suo
massimo punto fisso come limite inverso — il duale categoriale del
caso induttivo. La produttività (ogni passo di osservazione termina)
è il lato corecursivo di `K-Refine`.

### 4.3 `S1` — un cerchio (HIT) {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

Classificazione del reporter: `higher-inductive`, fattorizzazione
`(path_action, ω, base)`. La variante cella di cammino `Loop() =
Base..Base` denota l'azione di un cappio nella portante — il
contenuto omotopico che distingue un HIT da un
ordinario tipo induttivo. La fattorizzazione κ = ω indica che
sono ammissibili un numero arbitrario di iterazioni dell'azione di cappio
(`Loop ∘ Loop ∘ Loop = Loop` in omotopia).

### 4.4 Funzioni `@recursive` e `@corecursive` {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` si fattorizza come `(unfold_f, ω, fix_f)` — svolgimento
esplicito della funzione fino al suo punto fisso. `@corecursive`
si fattorizza dualmente come `(corec_g, ω^op, fix_g)`. L'attributo è il
marcatore superficiale classificato dal reporter; il passo del kernel
controlla inoltre terminazione / produttività dentro il corpo.

---

## 5. Relazione con altri sistemi {#5-relation-to-other-systems}

| Sistema | Come blocca lo schema di paradosso di Yanofsky |
|---|---|
| Coq | Controllo di positività stretta su `Inductive`; selettore `Prop` impredicativo; revisione di correttezza per singolo assioma (`Acc` per la ricorsione ben fondata). |
| Lean 4 | Positività stretta; correttezza dell'assioma quoziente integrata nel kernel; nessun `Type` impredicativo. |
| Agda | Flag `--without-K`; verificatore di positività; nessuna impredicatività; sized types opzionali. |
| Idris 2 | Quantitative Type Theory; verificatore di totalità che rifiuta la corecursione non produttiva. |
| F* | Sottotipi di raffinamento con scarico SMT; nessun supporto integrato agli HIT. |
| Verum (questo) | Singola regola del kernel `K-Refine` (`dp(P) < dp(A) + 1`) + Igiene dell'articolazione come sua elevazione superficiale. La tabella §13.2 è l'enumerazione *completa* delle forme superficiali auto-referenziali; ogni forma mappa a una tripla che il kernel può sostituire nel controllo di profondità. |

Il compromesso adottato da Verum è *uniformità rispetto all'ampiezza*: una sola regola
copre tutte le forme di paradosso, al prezzo di richiedere che ogni costrutto
auto-referenziale disponga di una voce in §13.2. Nuovi costrutti auto-referenziali
necessitano di un'estensione della tabella di igiene prima di poter essere
validi nella sintassi superficiale.

---

## 6. Dove cercare nella base di codice {#6-where-to-look-in-the-codebase}

| Superficie | Sorgente |
|---------|--------|
| Reporter — `verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_with_format`) |
| Gate rigoroso — `verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_strict_with_format`), regolato tramite `crates/verum_cli/src/commands/audit_gate.rs` |
| Diagnostica `E_HYGIENE_UNFACTORED_SELF` | `crates/verum_cli/src/commands/audit.rs` |
| Suite di regressione delle forme superficiali | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| Primitive lato kernel | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. Superficie implementativa — le primitive lato kernel {#7-implementation-surface-the-kernel-side-primitives}

La disciplina dell'igiene dell'articolazione risiede in tre moduli del
kernel (catalogati in [mappa dei moduli del kernel](./kernel-module-map.md)):

| Modulo | Ruolo |
|--------|------|
| `verum_kernel::factorisation` | Tipi di dati `FactorisationSystem` + `Factorisation`, predicato decidibile `is_orthogonal`, costruttore algoritmico `factorise`, `build_epi_mono_factorisation` (HTT 5.2.8.4), `build_n_truncation_factorisation` (HTT 5.2.8.16), `build_localisation_factorisation` (HTT 5.2.7.5), `factorisation_uniqueness`, `closure_under_composition` |
| `verum_kernel::depth` | `m_depth(term)` per la profondità finita di M-iterazione (Diakrisis T-2f*); `m_depth_omega(term) -> OrdinalDepth` per la profondità modale a valori ordinali (stratificazione transfinita del Teorema 136.T); punto d'ingresso della regola del kernel `check_refine_omega` che vincola la formazione dei tipi di raffinamento a `md^ω(P) < md^ω(A) + 1` |
| `verum_kernel::truncation` | n-troncamento `τ_{≤n}` (Lurie HTT 5.5.6) usato nella fattorizzazione della cella di cammino HIT `(loop_action, ω, base)` |

La tripla `(Φ, κ, t)` del §1 corrisponde direttamente a:
- `Φ` ↔ un generatore della classe `FactorisationSystem.left_class_name` / `Factorisation.left_factor`,
- `κ` ↔ un valore `OrdinalDepth` in forma normale di Cantor,
- `t` ↔ un record `truncation::Truncation` (che porta `level: Ordinal`).

I passaggi `verum audit --hygiene` e `--hygiene-strict` della CLI sono
attraversatori AST sulle dichiarazioni di progetto che rifiutano i
riferimenti grezzi non fattorizzati a `self` con `E_HYGIENE_UNFACTORED_SELF`
(separatamente dalle primitive nel kernel `verum_kernel::{factorisation, depth, truncation}`).

## 8. Letture ulteriori {#8-further-reading}

- [Mappa dei moduli del kernel](./kernel-module-map.md) — inventario completo
  dei moduli del kernel usati da questa disciplina.
- [Kernel fidato](./trusted-kernel.md) — la regola `K-Refine` e la sua
  metateoria.
- [Introduzione a Cubical / HoTT](./cubical-hott.md) — celle di cammino HIT, la
  sorgente della fattorizzazione `(loop_action, ω, base)`.
- [Assiomi di framework](./framework-axioms.md) — come le superfici vincolate
  da assiomi interagiscono con il controllo di igiene.
- [Torre di riflessione](./reflection-tower.md) — lo strato di meta-correttezza
  fondato su MSFS sotto cui vive la disciplina di igiene.
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
