---
sidebar_position: 6
title: "Foundation — profilo metateorico"
description: "La primitiva Foundation: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff e CustomFoundation — ogni cog dichiara il profilo fondazionale su cui poggia il proprio corpus di prove."
slug: "/it/docs/architecture-types/primitives/foundation"
locale: "it"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — profilo metateorico {#foundation-meta-theoretic-profile}

Una **fondazione** (foundation) in ATS-V è il profilo metateorico su cui
poggia il corpus di prove di un cog. Il meccanismo di verifica di Verum
ammette più fondazioni e non ogni coppia è automaticamente compatibile —
comporre due cog le cui fondazioni si contraddicono senza un ponte
funtoriale esplicito attiva
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

La primitiva Foundation risponde alla domanda *«in quale universo
matematico vive il corpus di prove di questo cog?»*. Le citazioni
inter-fondazione e i profili fondazionali sono verificabili tramite
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts` e `verum audit --arch-corpus`.

## 1. La variante Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

Sei profili canonici più una via di estensione personalizzata (rispecchiati
lato kernel da `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`):

| Foundation | Tag (`foundation_tag`) | Lettura | Uso tipico |
|------------|------------------------|---------|-------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Teoria degli insiemi di Zermelo-Fraenkel + 2 cardinali fortemente inaccessibili | Il valore predefinito. Le regole del kernel di Verum sono solide sotto questo profilo. |
| **`Hott`** | `"hott"` | Homotopy Type Theory (Fondamenti Univalenti) | Tipi induttivi superiori, equivalenze come uguaglianza. |
| **`Cubical`** | `"cubical"` | Cubical Type Theory | Interpretazione computazionale dei tipi di cammino di HoTT. |
| **`Cic`** | `"cic"` | Calcolo delle Costruzioni Induttive | Teoria dei tipi induttivi dipendenti in stile Coq/Rocq. |
| **`Mltt`** | `"mltt"` | Teoria dei Tipi di Martin-Löf | Il nucleo intuizionistico della teoria dei tipi dipendenti. |
| **`Eff`** | `"eff"` | Topos Effettivo | Topos di realizzabilità di Hyland (semantica costruttiva di realizzabilità). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Specifico del progetto | Fondazione definita dall'utente che cita un corpus di framework registrato. |

## 2. Il valore predefinito — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Quando `@arch_module(...)` non specifica una fondazione, il compilatore
adotta il valore predefinito `Foundation.ZfcTwoInacc`. Questa è la
fondazione sotto la quale:

- Le regole del kernel di Verum sono dimostrate solide.
- La gerarchia di universi del kernel fidato è interpretabile.
- I diagnostici di riflessione finita della torre di riflessione si scaricano.

### Convenzione d'uso dei tag {#tag-usage-convention}

Il tipo variante `Foundation` dispone di sette costruttori, mentre
`ZfcTwoInacc` è il tag standard in tutto `core/` — inclusi
`core/math/hott.vr` e `core/math/cubical.vr`. Tali moduli *espongono*
primitive HoTT e cubiche, ma il loro codice sorgente `.vr` è esso stesso
implementato nella metateoria ZFC standard di Verum.

Le varianti canoniche non-ZFC (`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)
sono riservate ai cog la cui semantica `.vr` richiede gli assiomi di quella
fondazione per la solidità. In `verum_kernel::arch_anti_pattern`,
dichiarare una fondazione che contraddice gli assiomi citati corrisponde a
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(attualmente esercitato nei test e probe del kernel; `foundation_forgeries` non
è ancora popolato da `phase_ats_v` o da `verum audit --arch-corpus`).

## 3. Tabella di compatibilità delle fondazioni {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)` (che rispecchia
`verum_kernel::arch::Foundation::directly_subsumed_by`) riconosce
soltanto l'identità più due inclusioni canoniche asimmetriche senza un
ponte esplicito:

| `src` | `target` | Giustificazione |
|-------|----------|---------------|
| `F` | `F` (qualsiasi `F` canonico) | Identità (riflessività) |
| `Mltt` | `Cic` | CIC sussume la Teoria dei Tipi di Martin-Löf (MLTT + famiglie induttive) |
| `Hott` | `Cubical` | La Cubical Type Theory sussume la Book HoTT |

`foundation_directly_subsumed_by` è deliberatamente **asimmetrica**:
`foundation_directly_subsumed_by(Cic, Mltt)` è `false` e
`foundation_directly_subsumed_by(Cubical, Hott)` è `false` (fissato da
`foundation_canonical_inclusions_hold()` in `core.architecture.types`).

Quando si compongono due cog `A` e `B`, `check_foundation_drift`
(`AP-005`), `compose(A, B)` e `CorpusInvariant.FoundationConsistency`
accettano la coppia sse `A.foundation == B.foundation` oppure vale una
sussunzione diretta in una delle due direzioni (`Mltt ↔ Cic`, `Hott ↔ Cubical`).
Tutte le coppie inter-paradigma — come `ZfcTwoInacc ↔ Hott`,
`ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt`, o qualsiasi coppia che
coinvolga `CustomFoundation` — richiedono un ponte funtoriale esplicito.

## 4. Collegare fondazioni — `@framework(bridge_corpus, ...)` e `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Quando due cog in fondazioni incompatibili devono essere composti, ATS-V
documenta la giunzione inter-fondazione attraverso due superfici di attributi:

1. **Marcatore di citazione sull'assioma o teorema ponte** tramite
   `@framework(bridge_corpus, "...")`:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Dichiarazione di ponte a livello di corpus** tramite
   `@arch_corpus(foundation_bridges: [...])` (analizzata da
   `verum_kernel::arch_parse::parse_arch_corpus`, che attualmente non ha
   chiamanti nel compilatore o nella CLI al di fuori dei test unitari del kernel):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Nota sul collegamento attuale del verificatore:

- `@framework(bridge_corpus, "...")` emerge in
  `verum audit --framework-axioms` e
  `verum audit --foundation-profiles` come parte del confine fidato
  leggibile dalla macchina del progetto, rendendo esplicito il teorema
  di interpretazione per gli auditor.
- Né `check_foundation_drift` (`AP-005`) né
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  sopprimono oggi le coppie di fondazioni incompatibili sulla base di
  `foundation_bridges` o `@framework(bridge_corpus, ...)`;
  la soppressione automatica consapevole dei ponti non è ancora collegata nel
  compilatore o nella CLI.

## 5. Perché le fondazioni contano — conseguenze per la solidità {#5-why-foundations-matter-soundness-consequences}

Due ragioni per cui ATS-V traccia esplicitamente le fondazioni anziché
ammettere composizioni arbitrarie tra fondazioni:

### 5.1 Fondazioni diverse hanno assiomi incompatibili {#5-1-different-foundations-have-incompatible-axioms}

L'assioma di univalenza di Voevodsky vale in `Hott` e `Cubical`, ma è
incompatibile con UIP (unicità delle prove di identità) nei contesti classici
`MlttUip` / `Cic`. Comporre un cog dipendente dall'univalenza con un cog
dipendente da UIP senza isolamento o un ponte esplicito deriva una
contraddizione.

La primitiva Foundation impedisce la composizione silenziosa tra paradigmi,
intercettando gli archi diretti tramite
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) e le
catene multi-hop (`depth ≥ 2`) tramite
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019).

### 5.2 Fondazioni diverse hanno gerarchie di universi diverse {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` modella gli universi mediante due cardinali fortemente
inaccessibili (`κ₁ < κ₂`), mentre `Cic`, `Mltt` e `Hott` adottano
discipline distinte di cumulatività e polimorfismo di universo. Mescolare
assunzioni sugli universi tra fondazioni senza un'interpretazione esplicita
produce ragionamenti non solidi a livello di universo.

## 6. Audit di fondazioni e citazioni di framework {#6-auditing-foundations-and-framework-citations}

Quattro flag di `verum audit` ispezionano la superficie fondazionale di un
progetto:

- **`verum audit --framework-axioms`** — enumera ogni marcatore
  `@framework(name, "citation")` associato a dichiarazioni `axiom`, `theorem`,
  `lemma` e `corollary`, raggruppato per nome di framework:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — classifica ogni citazione
  `@framework(...)` nella sua fondazione logica sottostante
  (`FoundationProfile` in `verum_kernel::foundation_profile`), stampa i
  conteggi per fondazione e i nomi di framework non risolti, segnala le
  coppie incompatibili (come UIP ⊥ univalenza) e scrive
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — controlla i nomi di framework
  distinti citati rispetto alla matrice di incompatibilità nota ed esce
  con codice diverso da zero in caso di conflitti.
- **`verum audit --arch-corpus`** — segnala il tag `@arch_module(foundation: ...)`
  dichiarato di ciascun cog annotato insieme alle violazioni `AP-005` /
  `AP-019` tra cog in `target/audit-reports/arch-corpus.json`.

## 7. Fondazioni personalizzate {#7-custom-foundations}

I progetti che richiedono una fondazione al di fuori dei sei profili
canonici costruiscono `Foundation.CustomFoundation(name, framework_corpus)`
lato Verum (rispecchiando `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Le fondazioni personalizzate:

- Trasportano sia un `name` leggibile dall'uomo sia una citazione
  `framework_corpus` e producono il tag `"custom"` tramite `foundation_tag`.
- Sono **opache** per `foundation_directly_subsumed_by` — ogni composizione
  con un'altra fondazione richiede un ponte esplicito.
- Attivano [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  se abbinate a `Lifecycle.Theorem(...)` senza un campo esplicito
  `declarations.anchoring` (poiché le fondazioni personalizzate si trovano
  al di fuori dei sei profili di dominio CHL).

**Limitazione del parser:** `verum_kernel::arch_parse::parse_foundation`
accetta le sei varianti canoniche nude (`ZfcTwoInacc`, `Hott`, `Cubical`,
`Cic`, `Mltt`, `Eff`) in `@arch_module(foundation: ...)`. I cog che operano
sotto una fondazione personalizzata citano il loro corpus esterno tramite
`@framework(<corpus>, "<citation>")` insieme al valore programmatico
`Foundation.CustomFoundation(...)`.

## 8. Anti-pattern delle fondazioni {#8-foundation-anti-patterns}

Quattro anti-pattern impongono la disciplina delle fondazioni attraverso
dichiarazioni, corpi e grafi tra cog:

| Anti-pattern | Ambito | Attivazione |
|--------------|-------|---------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Composizione diretta | Composizione di due cog le cui fondazioni non sono né uguali né direttamente sussunte (`Mltt → Cic`, `Hott → Cubical`) senza un ponte |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Multi-hop (`depth ≥ 2`) | Una catena transitiva `composes_with` raggiunge una fondazione incompatibile senza un ponte |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Dichiarazione ↔ citazione | Il valore dichiarato `Shape.foundation` contraddice gli assiomi di framework citati (predicato del kernel esercitato da test/probe; `foundation_forgeries` non ancora collegato in compilatore/CLI) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Dichiarazione ↔ corpo | Il corpo cita costrutti di una fondazione estranea non direttamente sussunta da `Shape.foundation` |

Inoltre, [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
richiede che qualsiasi cog `Theorem` `[T]` al di fuori delle sei fondazioni
di dominio CHL dichiari esplicitamente `declarations.anchoring`.

## 9. Esempio pratico — progetto multifondazione {#9-worked-example-multi-foundation-project}

Un progetto che combina un cog di produzione basato su ZFC, un cog di
ricerca basato su HoTT e un ponte esplicito a livello di corpus:

```verum
// Cog di produzione — fondato su ZFC
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Cog di ricerca — fondato su HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Cog ponte — citazione esplicita del framework
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` enumera la fondazione dichiarata di ciascun cog
(segnalando i peer inter-fondazione privi di ponte tramite `AP-005` / `AP-019`),
mentre `verum audit --framework-axioms` e
`verum audit --foundation-profiles` evidenziano la citazione portante
`@framework(bridge_corpus, ...)`. (`@arch_corpus(foundation_bridges: ...)`
è analizzato da `verum_kernel::arch_parse::parse_arch_corpus` nei test del
kernel e non è ancora collegato per sopprimere `AP-005` nella CLI.)

## 10. Riferimenti incrociati {#10-cross-references}

- [Primitiva Lifecycle](./lifecycle.md) — la tassonomia CVE a 7 simboli
  che si compone insieme a Foundation.
- [Primitiva Stratum](./stratum.md) — lo strato di ammissibilità logica
  abbinato a Foundation.
- [Shape](./shape.md) — il contenitore aggregato.
- [Anti-pattern AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Anti-pattern AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Anti-pattern AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Anti-pattern AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Verifica → assiomi del framework](../../verification/framework-axioms.md)
  — il meccanismo di citazione e inventario `@framework(...)`.
- [Verifica → torre di riflessione](../../verification/reflection-tower.md)
  — la gerarchia metateorica a cui partecipa Foundation.
