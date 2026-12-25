---
sidebar_position: 12
title: "Aggiunzioni architetturali"
description: "Quattro aggiunzioni canoniche riconosciute dall'analizzatore nei refactoring architetturali: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/it/docs/architecture-types/adjunctions"
locale: "it"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Aggiunzioni architetturali {#architectural-adjunctions}

Un'**aggiunzione** in senso architetturale è una coppia di funtori di
refactoring `(F, G)` con `F: Old → New` ⊣ `G: New → Old` — una
trasformazione diretta abbinata alla sua controparte inversa e a un
testimone esplicito di quali proposizioni vengono preservate e quali
guadagnate. L'analizzatore di aggiunzioni ATS-V riconosce quattro coppie
canoniche dalle forme prima/dopo dei moduli (oltre alle aggiunzioni
personalizzate dichiarate dall'utente) e verifica le asserzioni di
preservazione e guadagno rispetto a entrambe le forme.

L'analizzatore è implementato lato kernel in
`crates/verum_kernel/src/arch_adjunction.rs` con un rispecchiamento dei
dati lato Verum in `core/architecture/adjunction.vr`, ed è esercitato dal
gate di audit `verum audit --adjunctions`.

## 1. Le quattro aggiunzioni canoniche {#1-the-four-canonical-adjunctions}

| Aggiunto sinistro (`Forward`) | Aggiunto destro (`Backward`) | Riconoscitore di delta di forma (nella direzione `Forward`) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` con `foundation` e `stratum` invariati |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

Quando `direction` è `RefactoringDirection.Backward`, il classificatore
scambia `(before_shape, after_shape)` prima di eseguire i riconoscitori,
così che entrambi i rami di una coppia aggiunta vengano mappati sulla
stessa variante `CanonicalAdjunction`. I riconoscitori vengono testati in
ordine di precedenza: `StrengthenWeaken`, `DecomposeCompose`,
`InlineExtract`, `SpecialiseGeneralise` e infine `CustomAdjunction(name)`
quando nessuno dei quattro delta canonici corrisponde.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Copertura di preservazione e guadagno {#2-preservation-and-gain-coverage}

Ogni `Refactoring` abbina i valori `ModuleShape` prima/dopo a un
`AdjunctionWitness` (da `core.architecture.mtac`):

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

Per ogni refactoring, `analyze_refactoring` esegue quattro verifiche:

1. **Classificazione** — esamina il delta di forma prima/dopo per
   selezionare una `CanonicalAdjunction` (o un tag personalizzato).
2. **Verifica della coppia aggiunta** — controlla l'uguaglianza strutturale
   speculare di `(forward_name, backward_name)` tramite `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   Il fallimento produce `AdjunctionVerdict.BrokenAdjointPair`.
3. **Copertura di preservazione (`PreservedCoverage`)** — verifica ogni
   `ArchProposition` in `witness.preserved` rispetto a `before_shape` e
   `after_shape`:
   - `FoundationStable` richiede `before.foundation == after.foundation`.
   - `PublicApiUnchanged` richiede `before.exposes == after.exposes`.
   - `HasCapability` e le proposizioni personalizzate richiedono che la
     proposizione valga in entrambe le forme (`held_before && held_after`).
   Se una qualsiasi proposizione dichiarata preservata fallisce, il
   verdetto è `AdjunctionVerdict.PreservationFailure`.
4. **Copertura di guadagno (`GainedCoverage`)** — verifica ogni
   `ArchProposition` in `witness.gained`, richiedendo
   `!held_before && held_after`. Se un qualsiasi guadagno dichiarato era
   già vero prima o non vale dopo, il verdetto è
   `AdjunctionVerdict.GainClaimFailure`.

Quando tutte le verifiche passano, il verdetto è
`AdjunctionVerdict.Accepted` con una lista `diagnostics` vuota.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

L'aggiunzione Inline / Extract traccia la riduzione del grado di
composizione:

- **Inline** (`Forward`) — assorbe cog di supporto nel chiamante in modo
  che `after.composes_with` si riduca
  (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — estrae logica in cog di supporto in modo che
  `composes_with` ricresca fino alla lista dei partner estratti.

**Testimone tipico**: `forward_name: "inline"`, `backward_name: "extract"`,
con `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Esempio svolto**:

```verum
// PRIMA — il chiamante si compone con my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// DOPO — helper integrato (inline) in my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Poiché `composes_with` si è ridotto da un partner a zero mentre
`foundation` ed `exposes` sono rimasti identici, l'analizzatore
classifica il passaggio come `InlineExtract` (`inline_extract`) e
restituisce `Accepted`:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

L'aggiunzione Specialise / Generalise traccia il restringimento
dell'interfaccia mantenendo stabili fondamento e strato:

- **Specialise** (`Forward`) — mantiene o restringe `exposes`
  (`after.exposes.len() <= before.exposes.len()`) mentre `foundation` e
  `stratum` restano invariati (e i conteggi di `preserves` /
  `composes_with` non attivano un riconoscitore a precedenza maggiore).
- **Generalise** (`Backward`) — riallarga `exposes` verso la superficie
  di capability più generale sotto gli stessi `foundation` e `stratum`.

Poiché `SpecialiseGeneralise` si trova dopo `StrengthenWeaken`,
`DecomposeCompose` e `InlineExtract` nell'ordine di precedenza del
classificatore, una modifica che cambia anche `preserves` o
`composes_with` viene classificata sotto il delta strutturale più
specifico.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

L'aggiunzione Decompose / Compose traccia la suddivisione e la fusione di
moduli:

- **Decompose** (`Forward`) — suddivide un cog in sotto-cog in modo che
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — fonde nuovamente i sotto-cog, invertendo
  l'aumento del grado di composizione.

Quando si esegue il ramo `Backward` (Compose), il classificatore scambia
`(before_shape, after_shape)` prima di verificare il delta di forma, così
che sia la suddivisione sia la sua fusione inversa vengano classificate
come `DecomposeCompose` (`decompose_compose`).

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

L'aggiunzione Strengthen / Weaken traccia gli invarianti di confine
dichiarati in `ModuleShape.preserves`:

- **Strengthen** (`Forward`) — aggiunge una o più voci
  `BoundaryInvariant` a `preserves`
  (`after.preserves.len() > before.preserves.len()`, ad esempio
  aggiungendo `BoundaryInvariant.AllOrNothing` o
  `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — rimuove invarianti dichiarati da `preserves`.

`StrengthenWeaken` ha la precedenza più alta in `classify_refactoring`.
Come le altre tre coppie canoniche, viene valutata attraverso lo stesso
`AdjunctionVerdict` a quattro rami (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`): indebolire una forma
dichiarando al contempo una proposizione non preservata in
`witness.preserved` produce `PreservationFailure`.

## 7. L'output del gate di audit {#7-the-audit-gate-output}

`verum audit --adjunctions` esegue una batteria di verifica a sei voci
che copre ciascuno dei quattro riconoscitori canonici (`inline_extract`,
`specialise_generalise`, `decompose_compose`, `strengthen_weaken`), un
controllo negativo (`preservation_failure_pin`, in cui `foundation` deriva
da `ZfcTwoInacc` a `Hott` sotto `FoundationStable` e DEVE produrre
`preservation_failure`) e un pin di composizione a catena in due passi
(`chain_composition`). Scrive `target/audit-reports/adjunctions.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

Il comando riesce (`load_bearing: true`) se e solo se ogni pin nella
batteria corrisponde alla propria classificazione canonica o verdetto
atteso, incluso il controllo negativo `preservation_failure_pin`. Se un
qualsiasi pin fallisce, il comando termina con codice diverso da zero.

## 8. Catene di aggiunzioni {#8-adjunction-chains}

Le aggiunzioni si compongono sequenzialmente: se `F ⊣ G` e `F' ⊣ G'`,
allora `(F ∘ F') ⊣ (G' ∘ G)`. Una sequenza multi-passo è rappresentata da
`RefactoringChain` e analizzata da `analyze_chain`:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted` è `true` se e solo se `step_analyses` è **non vuota** e
il verdetto di ogni passo è `AdjunctionVerdict.Accepted`. Le catene vuote
vengono rifiutate (`empty_chain_rejected_pin`) affinché l'assenza di passi
non possa passare come catena valida.

## 9. Perché è importante {#9-why-this-matters}

Rendere i refactoring trasformazioni tipizzate esplicite trasforma le
modifiche architetturali in artefatti verificabili:

1. **Le asserzioni di preservazione sono testate rispetto alle forme.**
   Un refactoring che dichiara `FoundationStable` o `PublicApiUnchanged`
   mentre altera `foundation` o la superficie `exposes` del modulo
   fallisce con `PreservationFailure`.
2. **Le asserzioni di guadagno non possono essere vacue.** Un refactoring
   che dichiara di guadagnare una capability (`HasCapability`) passa solo
   se la capability era assente prima ed è presente dopo; altrimenti
   fallisce con `GainClaimFailure`.
3. **Le modifiche unidirezionali vengono segnalate.** I refactoring
   dichiarati senza una controparte aggiunta corrispondente emergono come
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Riferimenti incrociati {#10-cross-references}

- [Ragionamento controfattuale](./counterfactual.md) — valutazione non
  distruttiva di proposizioni architetturali attraverso forme alternative.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition` e le
  primitive modali-temporali condivise con l'analizzatore di aggiunzioni.
- [Protocollo di audit](./audit-protocol.md) — l'esecutore del gate
  `--adjunctions`.
- [Panoramica sugli anti-pattern](./anti-patterns/overview.md) — il
  catalogo a 46 pattern incluso `AP-029 MissedAdjoint`.
