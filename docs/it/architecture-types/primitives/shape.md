---
sidebar_position: 9
title: "Shape — vettore aggregato"
description: "Il record Shape: l'aggregato di tutte le primitive architetturali dichiarate da un cog. Lettura e scrittura delle Shape tramite @arch_module."
slug: "/it/docs/architecture-types/primitives/shape"
locale: "it"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — vettore aggregato {#shape-aggregate-carrier}

Una **Shape** in ATS-V è il vettore aggregato — il record a 13 campi che
raccoglie *ogni* primitiva architetturale dichiarata da un cog, impacchettata
come singolo valore tipizzato. La Shape è ciò che legge il type checker
architetturale, ciò che consumano i gate di audit e ciò su cui ragiona
l'algebra di composizione del progetto.

Se leggete un solo approfondimento di ATS-V per completare gli altri,
questo è quello giusto: riunisce tutte le primitive in un unico quadro.

## 1. Il record Shape {#1-the-shape-record}

Il vettore nella libreria standard è `core.architecture.types.ModuleShape`.
Il compilatore utilizza `verum_kernel::arch::Shape`. Entrambi conservano
la presenza dei campi di capability separatamente dagli elenchi di
capability memorizzati e trasportano tutti i 13 campi in sincronia:

| Campo | Tipo | Che cosa trasporta |
|-------|------|--------------------|
| `exposes` | `List<Capability>` | Capability offerte ad altri componenti |
| `requires` | `List<Capability>` | Capability richieste vincolate rispetto all'inferenza d'uso nel corpo |
| `capability_fields` | `CapabilityFieldPresence` | Se `requires` ed `exposes` siano stati dichiarati esplicitamente, inclusi gli elenchi vuoti |
| `preserves` | `List<BoundaryInvariant>` | Invarianti di confine che il cog dichiara di rispettare |
| `consumes` | `List<Text>` | Voci di consumo limitato di risorse (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Collocazione di esecuzione |
| `foundation` | `Foundation` | Profilo meta-teorico |
| `stratum` | `MsfsStratum` | Strato di ammissibilità logica |
| `cve_closure` | `CveClosure` | Tripla di scarico C / V / E |
| `lifecycle` | `Lifecycle` | Stato di maturazione a 7 simboli CVE |
| `composes_with` | `List<Text>` | Nomi dei cog pari uscenti per la composizione |
| `strict` | `Bool` | Se si applicano le regole di parsing e gli anti-pattern in modalità strict |
| `declarations` | `Maybe<ShapeDeclarations>` | Dichiarazioni CVE opzionali (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

L'ottava primitiva ATS-V — *Boundary* (`core.architecture.types.Boundary`) —
abbina `preserves` su `ModuleShape` ai tipi di messaggio del cog
(`messages_in`, `messages_out`), a `capability_handoff`, a `wire_encoding`
e a `physical_layer`.

## 2. La tripla CveClosure {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` riassume come record le citazioni di scarico
sugli assi CVE del cog:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Tre campi, ciascuno tipizzato con `Maybe`:

- **`constructive`** — `Maybe.Some(path)` che nomina la funzione o il
  costruttore che produce il testimone costruttivo; `Maybe.None` se
  assente.
- **`verifiable_strategy`** — `Maybe.Some(strategy)` che seleziona uno dei
  nove gradini ordinati di `VerifyStrategy` (`Runtime`, `Static`, `Fast`,
  `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, `Synthesize`)
  dalla
  [scala di verifica](../../verification/gradual-verification.md);
  `Maybe.None` altrimenti.
- **`executable`** — `Maybe.Some(entry_or_command)` che nomina il punto
  di ingresso eseguibile o il comando di build/audit; `Maybe.None`
  altrimenti.

All'interno di `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
accetta sia la forma a record `cve_closure: CveClosure { ... }` sia i tre
campi piatti `cve_closure_C`, `cve_closure_V_strategy` e `cve_closure_E`.
Gli helper `cve_closure_degree(cve) -> Int` (0..=3) e
`cve_closure_is_fully_closed(cve) -> Bool` ispezionano direttamente la
tripla. L'assenza di qualsiasi asse in modalità `strict: true` o su un cog
`Lifecycle.Theorem(...)` attiva
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010).

## 3. Il flag strict {#3-the-strict-flag}

`ModuleShape.strict: Bool` controlla l'applicazione rigorosa delle regole
architetturali. Valore predefinito: `false`.

In modalità `strict: true`:

- **Chiusura CVE a tempo di parsing**: `parse_arch_module` richiede tutti
  e tre i campi di chiusura CVE (`cve_closure_C`, `cve_closure_V_strategy`,
  `cve_closure_E`, oppure un `cve_closure: CveClosure { ... }` completo);
  ometterne uno qualsiasi solleva `ArchParseError.MissingRequired`.
- **Stato transitorio vietato**: `Lifecycle.Interpretation` viene respinto
  tramite
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).
- **Dichiarazioni CVE obbligatorie**: omettere `declarations.purpose` attiva
  [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037); per
  `Lifecycle.Theorem(...)`, omettere `declarations.substrate` attiva
  [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).
- **Promozione della severità**: quattro verifiche che emettono `Warning`
  in modalità soft — `AP-001 CapabilityEscalation`,
  `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension` e `AP-040 SelfReferenceWithoutOperator` —
  salgono a `Error`.

`strict: true` è l'impostazione consigliata per i cog maturi in produzione;
le codebase possono attivarla in modo incrementale un cog alla volta.

## 4. L'attributo `@arch_module(...)` — superficie completa {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

In modalità soft, ogni campo è opzionale e ricade sul valore di
`shape_default_for_unannotated()` (del kernel `verum_kernel::arch::Shape::default_for_unannotated()`):

| Campo | Valore predefinito |
|-------|--------------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Vincolo omesso (`capability_fields.exposes == false`); elenco memorizzato `[]` |
| `requires` | Vincolo omesso (`capability_fields.requires == false`); elenco memorizzato `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (nessun pari di composizione uscente dichiarato) |
| `cve_closure` | tutti `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` fissa i 13 nomi
canonici di campo dell'attributo di base (`exposes`, `requires`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`), e `parse_arch_module` accetta inoltre i campi
record `cve_closure` e `declarations`. Ripetere un nome di campo o
associare due attributi `@arch_module` a uno stesso confine di modulo
fallisce in `parse_arch_module` con `ArchParseError.DuplicateDeclaration`
(un errore del parser lato kernel).

Il parser registra se ciascun campo di capability fosse presente. Un
`requires: []` esplicito vincola le capability richieste all'insieme
vuoto; omettere il campo non formula tale pretesa. `exposes` dispone di un
proprio flag di presenza. Il vettore Verum `ModuleShape` conserva entrambi
i flag in `capability_fields`; un elenco inferito non diventa intento
dichiarato dall'autore.

Un cog privo di `@arch_module(...)` supera le verifiche architetturali in
modo vacuo, e `verum audit --arch-coverage` lo segnala come lacuna di
copertura delle annotazioni.

## 5. Come viene verificata la Shape {#5-how-the-shape-is-checked}

La fase ATS-V (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`, che
invoca `verum_kernel::arch_phase::run_arch_phase_one_with`) verifica la
Shape rispetto al corpo del cog e al registro dei pari in cinque stadi:

1. **Parsing degli attributi.** `parse_arch_module` valida ogni nome di
   campo (`UnknownField` con suggerimento ortografico), forma del valore
   (`InvalidValue`), ortografia delle varianti (`UnknownVariant`),
   unicità (`DuplicateDeclaration`) e presenza CVE in modalità strict
   (`MissingRequired`).
2. **Corpo rispetto alla Shape.** L'inferenza transitiva delle capability
   basata su righe confronta le capability inferite nel corpo con un
   vincolo `requires` dichiarato esplicitamente
   (`AP-001 CapabilityEscalation`). Un `requires` omesso rimane non
   vincolato; `exposes` descrive una superficie offerta e non amplia mai i
   permessi del corpo. Le chiamate non risolte restano visibili anziché
   essere indovinate. AT-5 valida il formato di `consumes`
   (`<resource>/<positive_int> <unit>` con `unit ∈ {bytes, ops, ms, ns}`,
   altrimenti `AP-025 DeclarationDrift`), e i collettori di onestà delle
   prove verificano `AP-041`..`AP-046`.
3. **Verifiche tra pari cross-cog e transitive.** I pari risolti di
   `composes_with` e il registro delle Shape di sessione alimentano
   `AP-004` (mescolanza di livelli), `AP-005` / `AP-019` (compatibilità
   diretta e transitiva delle fondazioni), `AP-009` / `AP-024` (ordinamento
   diretto e transitivo del ciclo di vita), `AP-026` (costrutti nel corpo
   di fondazione estranea in `phase_ats_v`) e `AP-033` (citazioni
   ritrattate). Il rilevamento dei cicli (`AP-003`) viene eseguito in
   `verum audit --arch-corpus` sugli archi `mount` risolti (non ancora
   collegato in `phase_ats_v`).
4. **Chiusura CVE e igiene dell'articolazione.** `AP-010` verifica la
   completezza della chiusura CVE (incondizionatamente per
   `Lifecycle.Theorem` e per tutti i cog con `strict: true`); in
   `phase_ats_v`, `AP-034` (che attualmente scatta su ogni
   `Lifecycle.Hypothesis` perché `@plan` non è collegato), `AP-035`
   (`strict: true`), `AP-037` (`Purpose`) e `AP-038`
   (`CognitiveSubstrate`) vengono eseguiti direttamente, mentre `AP-036`
   (`observer_role_register_mismatches`), `AP-039` (fondazioni non-CHL) e
   `AP-040` (`self_module_path`) risiedono in
   `verum_kernel::arch_anti_pattern` e non sono ancora popolati da
   `phase_ats_v`.
5. **Stratum e onestà delle prove.** `AP-011` respinge
   `MsfsStratum.LAbs`, mentre `AP-041`..`AP-046` respingono contratti
   vacui, `admit` silenziosi, testimoni booleani nudi (`Bool`), testimoni
   di non-vacuità mancanti, assiomi non certificati e controlli negativi
   mancanti.

Ogni violazione reca un codice RFC stabile `ATS-V-AP-NNN`, un messaggio
leggibile e una correzione suggerita.

## 6. Leggere le Shape di un progetto {#6-reading-a-project-s-shapes}

Quattro superfici CLI ispezionano le Shape su singoli file e su interi
corpora:

- **`verum arch query --at FILE [--json]`** — stampa le righe di
  capability inferite, il vincolo `requires` dichiarato, `exposes`, le
  escalation, i `dead_rights` e le chiamate locali non risolte.
- **`verum arch check FILE [--strict] [--format json]`** — esegue la fase
  ATS-V su un file `.vr`.
- **`verum audit --arch-coverage`** — riporta la densità di adozione di
  `@arch_module(...)` tra i file `.vr` in
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — esplora ogni cog
  annotato, esegue l'analisi cross-cog e scrive
  `target/audit-reports/arch-corpus.json`:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Accesso programmatico {#7-programmatic-access}

Entrambi i lati espongono accessor allineati (fissati da
[`cross-side-pin`](../cross-side-pin.md)):

**Lato kernel (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — costruisce la Shape di base non
  annotata.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])` quando `requires: []` è stato dichiarato esplicitamente;
  `None` quando omesso.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  vincolo `exposes` dichiarato (non concede mai usi nel corpo).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — proiezioni sul ciclo di vita.

**Lato Verum (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Gli strumenti che consumano i report di audit dovrebbero utilizzare questi
accessor invece di ricalcolare stringhe di tag o ranghi.

## 8. Cancellazione della Shape e ispezione del manifest AOT {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` viene verificata staticamente a tempo di compilazione — non
esiste **alcuna rappresentazione a runtime per singola chiamata** e il
sovraccarico di dispatch a runtime sulle chiamate di funzione è nullo.

Per l'audit della supply chain senza file sorgente, il generatore di
codice AOT (`verum_codegen`) incorpora un manifest JSON in sola lettura
`VERUM_SHAPE_MANIFEST_v1` (`schema_version`, `tool_version`, moduli
fissati e superficie di capability inferita) in una sezione dedicata dei
binari AOT compilati. È possibile ispezionare direttamente qualsiasi
binario AOT compilato con:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Ciò consente ai revisori di verificare che cosa un artefatto compilato
abbia dichiarato e quali capability ne siano state inferite senza aver
bisogno dei sorgenti `.vr` originali, mantenendo al contempo pari a zero
il sovraccarico di esecuzione per singola chiamata.

## 9. Riferimenti incrociati {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — le sette primitive tipizzate aggregate da
  Shape.
- [Primitive CVE](./cve.md) — `ShapeDeclarations` e `CveClosure`.
- [Primitive Corpus](./corpus.md) — invarianti trasversali tra cog sulle
  Shape.
- [Panoramica CVE](../cve/overview.md) — il quadro sottostante alla tripla
  CveClosure.
- [Panoramica degli anti-pattern](../anti-patterns/overview.md) — i 46
  pattern (`AP-001`..`AP-046`) che consumano le Shape.
- [Protocollo di audit](../audit-protocol.md) — il runner dei gate.
- [Tre assi ortogonali](../orthogonality.md) — capability rispetto a
  proprietà rispetto a contesto.
