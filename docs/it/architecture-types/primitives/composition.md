---
sidebar_position: 4
title: "Composition — algebra di composizione dei cog"
description: "La primitiva Composition: come si compongono i cog, le leggi di conservazione e la disciplina di composes_with."
slug: "/it/docs/architecture-types/primitives/composition"
locale: "it"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — algebra di composizione dei cog {#composition-cog-composition-algebra}

Una **composition** in ATS-V è la relazione tipizzata tra due cog in
cui uno si compone con l'altro (lo monta o lo cita). Sulla superficie
dichiarativa di `ModuleShape`, Composition appare come un singolo campo lista:

```verum
composes_with: List<Text>,    // nomi dei cog peer con cui questo cog si compone
```

Dietro questo campo risiede un'**algebra di composizione** tipizzata `A ⊗ B`
implementata in `verum_kernel::arch_composition` e rispecchiata in
`core.architecture.composition`: quali cog possano comporsi legalmente, come
le capability e i metadati si combinino attraverso il confine e quali
invarianti debba soddisfare il grafo risultante.

## 1. Il campo composes_with {#1-the-composeswith-field}

Ogni cog dichiara i cog peer con cui si compone tramite
`@arch_module(composes_with: [...])`:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Due regimi governano `composes_with`:

- **`composes_with: ["a", "b", "c"]`** — lista esplicita di peer. La fase ATS-V
  e i verificatori cross-cog risolvono `"a"`, `"b"` e `"c"` nel
  registro delle shape della sessione per controllare la compatibilità di
  fondazione diretta e transitiva (`AP-005` / `AP-019`), l'ordinamento del
  ciclo di vita (`AP-009` / `AP-024`), la compatibilità dei livelli (`AP-004`)
  e le citazioni ritirate (`AP-033`). L'aciclicità (`AP-003` /
  `CorpusInvariant.NoCircularDependencies`) risiede in
  `verum_kernel::arch_anti_pattern` e `verum_kernel::arch_corpus`
  (non ancora collegata in `phase_ats_v` da `composes_with`).
- **`composes_with: []` (o omesso)** — nessun peer di composizione in uscita
  dichiarato (`shape_default_for_unannotated()` inizializza
  `composes_with` a `[]`). A livello di audit del corpus,
  `verum audit --arch-corpus` costruisce il proprio `composes_graph` per `AP-003`
  dagli archi `mount` risolti tra i file `.vr` (anziché dalle
  dichiarazioni `composes_with`, e senza invocare `verify_corpus`).

## 2. Il grafo di composizione {#2-the-composition-graph}

Nell'intero progetto, le dichiarazioni `composes_with` guidano le verifiche sui peer mentre
`verum audit --arch-corpus` costruisce il grafo dei cicli `AP-003` dagli
archi `mount` risolti tra i file `.vr`. Insieme modellano il
grafo diretto delle dipendenze: un arco dal cog `A` al cog `B` registra che
`A` dipende da `B` o si compone con esso.

Il grafo costituisce lo *scheletro architetturale* del progetto. Contano
tre proprietà:

1. **Aciclicità.** Il grafo deve essere un DAG. Un cog che partecipa a un
   ciclo attiva
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003), e
   la verifica a livello di corpus
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   rileva i cicli multi-hop nell'intero grafo.
2. **Disciplina del passaggio di capability.** Nella composizione a coppie `A ⊗ B`,
   ogni capability in `B.requires` deve essere soddisfatta da `A.exposes`
   (`B.requires ⊆ A.exposes`); qualsiasi capability mancante attiva
   [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
   Consulta la [primitiva Capability](./capability.md#3-capability-conservation-across-composition).
3. **Chiusura rispetto all'ordinamento del ciclo di vita.** Se `A` cita `B` e il
   `Lifecycle` di `A` ha rango `R`, allora il `Lifecycle` di `B` deve avere rango `≥ R`
   (diretta: `AP-009`; transitiva: `AP-024`). Consulta la
   [primitiva Lifecycle](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Questi controlli formano la disciplina strutturale dell'*algebra di composizione*.

## 3. Le quattro mosse canoniche di composizione {#3-the-four-canonical-composition-moves}

L'[analizzatore di aggiunzioni](../adjunctions.md) (`core.architecture.adjunction`,
che rispecchia `verum_kernel::arch_adjunction`) classifica i refactoring
architetturali in quattro coppie aggiunte canoniche `F ⊣ G` (più
`CustomAdjunction(Text)`):

| Coppia aggiunta (`CanonicalAdjunction`) | Avanti (`F`) / Indietro (`G`) | Riconoscitore di delta della shape |
|-----------------------------------------|--------------------------------|-------------------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Il grado di composizione diminuisce / aumenta |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | Fondazione e strato restano stabili durante specializzazione / generalizzazione |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` cresce / si riduce quando un cog si divide o si fonde lungo una giuntura |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` cresce / si riduce |

Ciascuna mossa porta un manifesto di copertura preservazione/guadagno verificato da
`analyze_refactoring` e documentato in [aggiunzioni](../adjunctions.md).

## 4. Flusso di capability cross-cog {#4-cross-cog-capability-flow}

Quando `compose(A, B)` (`A ⊗ B`) valuta due shape in
`verum_kernel::arch_composition`, applica il passaggio di capability e
calcola deterministicamente i campi della `ModuleShape` composta:

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

Nello specifico, `compose(A, B)` applica le seguenti regole di fusione:

- **`exposes`**: unione di `A.exposes` e `B.exposes`, meno le capability
  di `A.exposes` consumate da `B.requires` (che diventano passaggi
  interni e non vengono più esposte esternamente).
- **`requires`**: `A.requires` unito a qualsiasi `B.requires` non soddisfatta da
  `A.exposes` (quando la regola 1 ha successo, ogni `B.requires` è soddisfatta da
  `A.exposes`, quindi `requires` coincide con `A.requires`).
- **`preserves`**, **`consumes`**, **`composes_with`**: unione insiemistica di
  entrambi i lati (le voci `preserves` unite restano dichiarazioni e non
  dimostrano di per sé la preservazione comportamentale).
- **`foundation`**: la fondazione più specifica secondo
  `directly_subsumed_by` (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: intersezione dei livelli (`compose_tiers`); un livello concreto
  restringe un insieme `MultiTier`, e due insiemi `MultiTier` si intersecano.
- **`stratum`**: estremo inferiore (meet) su `LFnd < LCls < LClsTop` (`LAbs` viene rifiutato).
- **`lifecycle`**: il ciclo di vita di rango inferiore (`min(A.rank, B.rank)` —
  la composizione è matura solo quanto il suo membro più debole).
- **`cve_closure`**: meet lungo gli assi (ciascun asse è chiuso solo se entrambi
  i lati lo chiudono; `verifiable_strategy` assume la strategia di rango inferiore).
- **`strict`**: AND logico (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }` perché la composizione deriva i valori anziché
  redigere una nuova dichiarazione.

Qualsiasi capability in `B.requires` assente da `A.exposes` rifiuta `A ⊗ B`
con [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
A livello di corpo del cog e multi-hop,
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) e
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
proteggono dall'uso non dichiarato nel corpo e dall'escalation di privilegi multi-hop.

## 5. La legge di associatività {#5-the-associativity-law}

La composizione architetturale è progettata per essere **associativa** per triple
compatibili a coppie:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Parentesizzare in modo diverso una tripla compatibile deve concordare sui
campi risultanti della shape (`foundation`, `stratum`, `tier`, `strict`,
`lifecycle`). Ciò conta in particolare quando macro o pipeline di build
multi-cog assemblano composizioni meccanicamente.

Sul lato Verum, `core.architecture.composition` dichiara il ponte di
kernel-discharge `kernel_arch_composition_associative`; sul lato kernel,
i test unitari e basati su proprietà su `verum_kernel::arch_composition`
esercitano direttamente l'algebra dei metadati (i test sulle proprietà validano il
comportamento dei metadati dell'algebra anziché dimostrare il raffinamento comportamentale
delle implementazioni composte). Un fallimento non costituisce un codice `AP-NNN` separato
nel catalogo canonico a 46 pattern (`AP-001`..`AP-046`) — fa fallire direttamente
la suite di test di composizione del kernel.

## 6. L'elemento neutro {#6-the-identity-element}

La shape unitaria banale è `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`):

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

Comporre due shape predefinite ha successo banalmente (`compose(u, u)` restituisce
`CompositionResult.Composed(...)`), e comporre un cog privo di annotazioni
con qualsiasi shape ZFC/LFnd compatibile non aggiunge nuovi requisiti
o esposizioni di capability.

## 7. Composizione di pacchetti cog vs composizione dell'albero dei sorgenti {#7-cog-package-composition-vs-source-tree-composition}

Il campo `composes_with` è basato sul *nome del cog*, non sul percorso
del file. Le stesse regole composizionali si applicano sia che il cog composto
risieda in:

- Lo stesso albero dei sorgenti (cog locale).
- Una dipendenza del workspace (cog fratello).
- Un pacchetto cog scaricato dal registry (cog remoto).

Il verificatore architetturale percorre il grafo dei nomi dei cog indipendentemente dalla
disposizione fisica dei file, mantenendo le dichiarazioni di composizione invarianti rispetto
a spostamenti di file o repository.

## 8. La disciplina della composizione transitiva {#8-the-transitive-composition-discipline}

Una domanda sottile: *se `A` si compone con `B`, e `B` si compone con
`C`, in che modo `C` influisce su `A`?*

Si applicano due meccanismi distinti:

- **Superficie delle capability**: in `A ⊗ B`, le capability provenienti da `A.exposes`
  consumate da `B.requires` diventano passaggi interni ed escono dalla
  lista `exposes` composta; le capability che `B` non riespone restano
  incapsulate dietro il `Boundary` di `B` (`messages_in` / `messages_out`).
- **Disciplina transitiva dei peer**: il walker transitivo dei peer
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, limitato a
  profondità `32`) percorre comunque `A → B → C` lungo gli archi `composes_with` per
  rilevare regressioni multi-hop del ciclo di vita
  ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  e declassamenti multi-hop della fondazione
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)).

L'incapsulamento nasconde le capability interne ai chiamanti a monte, ma non
nasconde mai fondazioni più deboli o cicli di vita non dimostrati al
walker transitivo di audit.

## 9. composes_with e ciclo di vita CVE {#9-composeswith-and-cve-lifecycle}

Dichiarare un peer in `composes_with` funge da citazione nel senso
del [CVE](../cve/overview.md). Ne conseguono tre effetti diretti e
transitivi:

1. **Ordinamento del ciclo di vita** — il rango `Lifecycle` di ogni peer diretto `B`
   deve essere `≥` del rango di `A` (altrimenti `AP-009 LifecycleRegression`), e ogni
   peer raggiungibile transitivamente a profondità `≥ 2` deve analogamente soddisfare
   `rank ≥ A.rank` (altrimenti `AP-024 TransitiveLifecycleRegression`).
   Citare un cog `[✗]` `Retracted` da qualsiasi ciclo di vita attivo attiva
   `AP-033 RetractedCitationUse`.
2. **Compatibilità della fondazione** — la `Foundation` di `B` deve essere uguale a
   o direttamente sussunta con quella di `A` (altrimenti `AP-005 FoundationDrift`
   direttamente, o `AP-019 FoundationDowngrade` transitivamente).
3. **Ammissibilità dello strato** — nessun lato può dichiarare
   `MsfsStratum.LAbs` (`AP-011 AbsoluteBoundaryAttempt`).

L'algebra di composizione non è quindi un monoide libero — è
vincolata dalle regole di ammissibilità per ciascun asse.

## 10. Il motore operativo — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

La trattazione precedente copre la superficie *dichiarativa* — il
campo `composes_with`, le regole di ammissibilità e le leggi di
conservazione. ATS-V espone inoltre la superficie *operativa* come cog lato Verum
`core.architecture.composition`, che rispecchia il modulo lato kernel
`verum_kernel::arch_composition`.

La superficie operativa espone:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

Il motore del kernel `verum_kernel::arch_composition::compose` viene invocato
lungo catene multi-modulo da `verify_composition_chain` in
`verum_kernel::arch_phase` (rispecchiato da
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Per ciascun passo `(A, B)` in una catena, `compose(A, B)` valuta quattro
regole di metadati a coppie:

1. Flusso di capability (`B.requires ⊆ A.exposes`, altrimenti `AP-018 MissingHandoff`).
2. Compatibilità della fondazione (`directly_subsumed_by`, altrimenti `AP-005 FoundationDrift`).
3. Compatibilità di livello (`tier_compatible_with`, altrimenti `AP-004 TierMixing`).
4. Ammissibilità dello strato (nessun lato è `LAbs`, altrimenti `AP-011 AbsoluteBoundaryAttempt`).

L'aciclicità (`AP-003 DependencyCycle` e
`CorpusInvariant.NoCircularDependencies`) è applicata a livello di grafo e di
corpus dove è disponibile l'intero grafo `composes_with`. In caso di
successo, `compose` restituisce `CompositionResult.Composed(merged_shape)`;
in caso di fallimento, restituisce `CompositionResult.Rejected(violations)` con
codici stabili dal catalogo canonico a 46 pattern (`AP-001`..`AP-046`).

`compose` controlla i metadati architetturali forniti; non
ispeziona i corpi delle implementazioni, non dimostra il raffinamento comportamentale e non stabilisce
la corrispondenza della proprietà a runtime.

## 11. Riferimenti incrociati {#11-cross-references}

- [Primitiva Capability](./capability.md) — ciò che fluisce attraverso la
  composizione.
- [Primitiva Lifecycle](./lifecycle.md) — la disciplina di rango che la
  composizione deve rispettare.
- [Primitiva Foundation](./foundation.md) — il profilo metateorico che la
  composizione deve rispettare.
- [Primitiva Stratum](./stratum.md) — lo strato di ammissibilità logica che la
  composizione deve rispettare.
- [Primitiva Boundary](./boundary.md) — la disciplina del traffico di confine,
  dove avviene il transito della composizione.
- [Shape](./shape.md) — il contenitore aggregato.
- [Corpus](./corpus.md) — invarianti cross-cog e il walker transitivo
  dei peer.
- [Aggiunzioni](../adjunctions.md) — le quattro coppie aggiunte canoniche
  sul grafo di refactoring.
- [Superficie di operazionalizzazione](../operationalisation.md) — catalogo
  completo degli helper pure-data e dei vincoli di solidità.
- [Test di pin incrociati](../cross-side-pin.md) — disciplina di
  allineamento.
- [Anti-pattern AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Anti-pattern AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Anti-pattern AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Anti-pattern AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
