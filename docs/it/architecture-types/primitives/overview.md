---
sidebar_position: 1
title: "Le otto primitive architetturali"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — le otto primitive native di Verum su cui è costruito ATS-V."
slug: "/it/docs/architecture-types/primitives"
locale: "it"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# Le primitive architetturali {#the-architectural-primitives}

L'Architectural Type System for Verum (ATS-V) non importa alcun concetto
estraneo. Ogni asserzione architetturale — capability, confine, ciclo di
vita, disciplina di composizione — è espressa nella *sintassi Verum
esistente*: varianti, record, attributi, protocolli. Le primitive elencate
di seguito costituiscono il vocabolario canonico.

Le prime otto (primitive per singolo cog) descrivono l'intento
architetturale di un singolo cog. La nona (CVE) definisce il modo in cui
un cog attesta il proprio scarico Costruttivo / Verificabile / Eseguibile.
La decima (Corpus) riguarda le proprietà trasversali tra cog che nessun
singolo cog può attestare da solo.

Questa pagina è una panoramica introduttiva. Ogni primitiva dispone di un
proprio documento di approfondimento collegato nella tabella; chi si
avvicina per la prima volta ad ATS-V dovrebbe leggere questa pagina in
ordine e poi seguire gli approfondimenti nell'ordine in cui compaiono nel
proprio lavoro.

## 1. Le primitive in sintesi {#1-the-primitives-at-a-glance}

### Primitive per singolo cog {#per-cog-primitives}

| # | Primitiva | Superficie Verum | Domanda a cui risponde | Approfondimento |
|---|-----------|------------------|------------------------|-----------------|
| 1 | **Capability** | `type Capability is …` (variante) | Che cosa può *fare* questo cog? | [dettagli](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (record) | Che cosa attraversa il confine del cog e come? | [dettagli](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Con quali cog pari si compone questo cog? | [dettagli](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (variante) | A quale stadio CVE si trova questo artefatto? | [dettagli](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (variante) | Quale profilo meta-teorico sostiene il corpus delle prove? | [dettagli](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (variante) | Dove viene eseguito questo codice? | [dettagli](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (variante) | Quale strato di ammissibilità logica occupa? | [dettagli](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (`Shape` del kernel) | Il vettore aggregato — una `ModuleShape` *è* l'impronta architetturale. | [dettagli](./shape.md) |

### Primitiva di attestazione dello scarico {#discharge-attestation-primitive}

| # | Primitiva | Superficie Verum | Domanda a cui risponde | Approfondimento |
|---|-----------|------------------|------------------------|-----------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Come attesta il cog il proprio scarico Costruttivo / Verificabile / Eseguibile? | [dettagli](./cve.md) |

### Primitiva trasversale tra cog {#cross-cog-primitive}

| # | Primitiva | Superficie Verum | Domanda a cui risponde | Approfondimento |
|---|-----------|------------------|------------------------|-----------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | Come appare nell'insieme *l'intero grafo dei cog*? | [dettagli](./corpus.md) |

## 2. L'aggregato — `Shape` {#2-the-aggregate-shape}

Ogni cog dichiara il proprio intento architetturale tramite l'attributo
`@arch_module(...)`. Il compilatore legge l'attributo nel vettore del
kernel `verum_kernel::arch::Shape`, rispecchiato nella libreria standard
come `core.architecture.types.ModuleShape` — un record a 13 campi che
combina le primitive per singolo cog, i flag di presenza delle capability
dichiarate, la tripla di chiusura CVE, le dichiarazioni CVE opzionali e
un flag di modalità strict:

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` è il tipo architetturale del cog. Due cog con Shape
compatibili si compongono direttamente sotto `A ⊗ B`; i cog le cui
fondazioni o i cui livelli di esecuzione discordano richiedono un ponte
esplicito (si veda [composition](./composition.md)).

## 3. Come `@arch_module` viene mappato su `Shape` {#3-how-archmodule-reads-onto-shape}

L'annotazione accetta argomenti nominali in qualsiasi ordine — in modalità
soft ogni campo è opzionale e assume il valore predefinito di
`shape_default_for_unannotated()`. Un'annotazione minimale è:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…che produce una Shape con vincoli `exposes` / `requires` omessi
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc` (il
valore predefinito), `MsfsStratum.LFnd`, `strict: false` e
`declarations: Maybe.None`.

Una dichiarazione `Theorem` completa in modalità strict fornisce la
chiusura CVE e `ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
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
module my_app.fetcher;
```

Il compilatore valida ciascun campo individualmente durante il parsing e
poi verifica la Shape rispetto al corpo del cog e al registro dei pari.
Dichiarare in `requires` una capability che il corpo non esercita è
conservativo (viene segnalato come `dead_rights` da `verum arch query`
quando il grafo delle chiamate è chiuso, oppure segnalato con un avviso da
`AP-017 OrphanCapability` per le capability pertinenti); il caso opposto —
il corpo esercita una capability riconosciuta al di fuori di un elenco
`requires` dichiarato — è
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. Il principio della «nessuna nuova grammatica» {#4-the-discipline-of-no-new-grammar}

Ogni primitiva utilizza una tra tre forme grammaticali preesistenti di
Verum:

- **Tipi variante** (`type X is A | B(T) | …`) trasportano le
  enumerazioni: `Capability`, `Lifecycle`, `Foundation`, `Tier`,
  `MsfsStratum`, `BoundaryInvariant`, `WireEncoding`, ecc.
- **Tipi record** (`type X is { … }`) trasportano gli aggregati:
  `Boundary`, `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Attributi** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) trasportano le annotazioni associate
  alle dichiarazioni.

Non esiste alcuna parola chiave `architecture`. Non esiste alcuna parola
chiave `capability`. Non esiste alcuna forma di dichiarazione speciale
`module …` per i cog architetturali. Il principio è *rigoroso*: un'estensione
che richiedesse una nuova produzione grammaticale sarebbe la prova che
la primitiva non appartiene all'insieme canonico.

Ciò produce tre vantaggi concreti:

1. **Riutilizzo degli strumenti.** L'LSP, il formattatore, il parser, il
   type checker e l'espansore di macro lavorano sul codice ATS-V senza
   alcuna regola grammaticale speciale.
2. **Ergonomia di migrazione.** Una codebase può adottare ATS-V in modo
   incrementale — annotando un cog alla volta — senza transizioni
   traumatiche, senza biforcazioni di versione del parser e senza
   aggiornamenti del language server.
3. **Auto-applicazione.** Il cog `core.architecture.types` dello stesso
   ATS-V è annotato con `@arch_module(...)`. Il type checker che valida
   il codice applicativo valida anche le primitive stesse di ATS-V. Non
   esiste alcuna scappatoia privilegiata.

## 5. Leggere le primitive senza contesto pregresso {#5-reading-primitives-without-context}

Ogni pagina di approfondimento sulle primitive è autonoma. È possibile
leggere [capability](./capability.md) senza aver prima letto
[boundary](./boundary.md). Tutti i riferimenti incrociati all'interno
degli approfondimenti puntano ad altri documenti in questa categoria e ai
relativi tipi della libreria standard `core/` — mai a specifiche interne.

Chi entra nel sistema senza precedente esperienza di tipizzazione
architetturale otterrà il massimo beneficio leggendo nell'ordine:

1. **[Lifecycle](./lifecycle.md)** — la tassonomia a 7 simboli di CVE.
   Lifecycle è la primitiva più semplice ed è quella che emerge più
   spesso nelle revisioni del codice.
2. **[Capability](./capability.md)** — il tipo «permesso» di prima classe.
   Le capability sono l'unità dell'autorità architetturale e si
   conservano attraverso la composizione.
3. **[Shape](./shape.md)** — l'aggregato. Una volta acquisita familiarità
   con Lifecycle e Capability, il resto dei campi di `ModuleShape` risulta
   immediatamente leggibile.
4. **[Foundation](./foundation.md)** — il profilo meta-teorico.
   Particolarmente importante per i team che combinano più corpora di prove.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — collocazione di
   esecuzione e posizionamento di ammissibilità logica. La maggior parte
   dei cog utilizza i valori predefiniti (`MultiTier([Interp, Aot])` o
   `Aot`, `LFnd`); questi aspetti diventano rilevanti soprattutto per i
   ponti tra livelli diversi e per la stratificazione dei corpora di prove.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   la disciplina del traffico tra cog. La maggior parte dei cog usa valori
   predefiniti sensati; questi elementi diventano portanti nei progetti
   multi-cog.

## 6. La disciplina attraverso un esempio {#6-the-discipline-by-example}

Un breve esempio pratico mostra come le primitive si incastrino tra loro.
Consideriamo un cog di regolamento dei pagamenti il cui intento
architetturale è:

- Artefatto di classe *Theorem* (strutturalmente portante, con chiusura
  CVE completa e `Purpose` / `CognitiveSubstrate` dichiarati).
- Richiede letture dal database del libro mastro, scritture di
  regolamento, chiamate gRPC in uscita verso un rilevatore di frodi e
  letture di logger/configurazione, offrendo al contempo ai chiamanti a
  monte la persistenza del regolamento.
- Si compone con `payment.fraud` e `payment.audit`.
- Viene eseguito al Livello 1 AOT in una fondazione ZFC + 2-inaccessibili,
  strato `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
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

La fase ATS-V legge questa dichiarazione come otto obblighi interconnessi:

1. **Lifecycle** — dichiara `[T]` Theorem; la chiusura CVE completa è
   obbligatoria (`AP-010`) e, in modalità strict, sono richiesti `Purpose`
   (`AP-037`) e `CognitiveSubstrate` (`AP-038`).
2. **Foundation** — il corpus delle prove usa `ZfcTwoInacc`; citazioni
   esterne verso HoTT o Cubical richiedono un ponte funtoriale (`AP-005`,
   `AP-026`).
3. **Stratum** — si colloca in `LFnd`; dichiarare `LAbs` è respinto
   incondizionatamente (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — il corpo mira al Livello 1 AOT; livelli incompatibili tra
   pari attivano `AP-004 TierMixing` (il parser di `@bridge_tier(...)`
   esiste in `verum_kernel::arch_parse`, sebbene `check_tier_mixing`
   non consulti ancora `@bridge_tier` per sopprimere le discrepanze).
5. **Capability `requires`** — vincola ciò che il corpo può esercitare
   (letture del libro mastro, scritture di regolamento, gRPC in uscita,
   logger, configurazione). Qualsiasi capability riconosciuta nel corpo al
   di fuori di `requires` attiva `AP-001 CapabilityEscalation`.
6. **Capability `exposes`** — dichiara la superficie offerta ai pari che
   si compongono (`B.requires ⊆ A.exposes`, applicato da
   `AP-018 MissingHandoff` in `verum_kernel::arch_composition` e nei
   probe del kernel; non ancora collegato in `phase_ats_v`); non amplia
   i permessi del corpo stesso.
7. **Invarianti di confine** — dichiara la semantica tutto-o-niente, la
   gestione autenticata-prima e il rispetto della contropressione
   (`AP-012 InvariantViolation` e `AP-014 UnauthenticatedCrossing`
   risiedono in `verum_kernel::arch_anti_pattern` e vengono esercitati
   da `arch_probe` / test unitari anziché essere popolati oggi da
   scansioni del corpo in `phase_ats_v`).
8. **Composition** — dichiara archi uscenti verso i pari `payment.fraud`
   e `payment.audit` per l'ordinamento del ciclo di vita dei pari
   (`AP-009` / `AP-024`) e la compatibilità delle fondazioni dei pari
   (`AP-005` / `AP-019`); il rilevamento dei cicli (`AP-003`) viene
   eseguito in `verum audit --arch-corpus` sugli archi `mount` risolti
   (non ancora collegato a partire da `composes_with` in `phase_ats_v`).

Questi obblighi vivono nel sistema di tipi. La fase ATS-V emette
diagnostiche stabili `ATS-V-AP-NNN` per ciascuna violazione accanto ai
normali errori di tipo.

## 7. Dove ciascuna primitiva si collega al resto del sistema {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Primitiva | Si collega a … |
|-----------|----------------|
| **Capability** | il sistema delle proprietà (`PropertySet`), il sistema di contesti (`using [...]`), l'inferenza di capability basata su righe (`verum arch query`) e [Tre assi ortogonali](../orthogonality.md). |
| **Boundary** | la codifica su cavo (`core.encoding`), la contropressione (`core.runtime`) e l'autenticazione (`core.security`). |
| **Composition** | il sistema dei moduli (`mount`), `core.architecture.composition` e le dipendenze dei pacchetti cog (`verum package`). |
| **Lifecycle** | CVE (i [sette simboli](../cve/seven-symbols.md)), i report di audit e la maturazione dei corpora di prove. |
| **Foundation** | l'inventario degli assiomi di framework (`verum audit --framework-axioms`), la classificazione delle fondazioni (`verum audit --foundation-profiles`) e l'esportazione delle prove. |
| **Tier** | la pipeline bytecode VBC + LLVM AOT + GPU; `verum run --interp` rispetto a `--aot`. |
| **Stratum** | l'ammissibilità logica (`AP-011`) e la disciplina della [coordinata MSFS](../../verification/msfs-coord.md). |
| **Shape** | il vettore aggregato — consumato da `verum arch check`, `verum arch query`, `verum inspect` e da ogni gate di audit ATS-V. |

Ciascun collegamento è documentato all'interno del rispettivo approfondimento.

## 8. Cosa *non* è un'annotazione ATS-V {#8-what-ats-v-annotation-is-not}

Alcuni chiarimenti per prevenire letture errate frequenti.

- **`@arch_module(...)` non è un sistema di permessi a runtime.** È un
  *tipo* — una specifica architetturale statica verificata rispetto al
  corpo e al grafo dei pari. Il cablaggio delle dipendenze a runtime è
  compito del [sistema di contesti](../../language/context-system.md).
- **Una `ModuleShape` non ha alcuna rappresentazione a runtime per singola chiamata.**
  Il compilatore verifica `Shape` staticamente a tempo di compilazione con
  sovraccarico di dispatch a runtime pari a zero. Per l'audit della supply
  chain senza codice sorgente, i binari AOT incorporano un manifest JSON in
  sola lettura `VERUM_SHAPE_MANIFEST_v1` leggibile tramite
  `verum inspect <binary> [--json]`.
- **Sovra-dichiarare `requires` è conservativo, non un errore di escalation.**
  La *sotto-dichiarazione* (il corpo usa X al di fuori di un elenco
  `requires` dichiarato) attiva `AP-001`. Le voci inutilizzate
  sovra-dichiarate compaiono come `dead_rights` in `verum arch query` una
  volta chiuso il grafo delle chiamate (e le capability pertinenti
  inutilizzate emettono un avviso tramite `AP-017`).
- **`requires: []` non equivale a omettere `requires`.** Un elenco vuoto
  esplicito vincola il corpo a zero capability richieste
  (`capability_fields.requires == true`); omettere `requires` lascia il
  corpo non vincolato (`capability_fields.requires == false`). Per
  contro, `composes_with: []` dichiara semplicemente nessun pari di
  composizione uscente.

## 9. Riferimenti incrociati {#9-cross-references}

- [Capability — possibilità di prima classe](./capability.md)
- [Boundary — traffico tipizzato tra cog](./boundary.md)
- [Composition — l'algebra di composizione dei cog](./composition.md)
- [Lifecycle — tassonomia CVE a 7 simboli](./lifecycle.md)
- [Foundation — profilo meta-teorico](./foundation.md)
- [Tier — collocazione di esecuzione](./tier.md)
- [Stratum — strato di ammissibilità logica](./stratum.md)
- [Shape — vettore aggregato](./shape.md)
- [CVE — primitive Costruttive / Verificabili / Eseguibili](./cve.md)
- [Corpus — primitive trasversali tra cog](./corpus.md)
- [Tre assi ortogonali](../orthogonality.md) — capability rispetto a
  proprietà rispetto a contesto.
- [Panoramica degli anti-pattern](../anti-patterns/overview.md) — i
  quarantasei difetti canonici rilevati da ATS-V su cinque bande
  (`AP-001`..`AP-046`).
- [Protocollo di audit](../audit-protocol.md) — come eseguire i gate di
  audit che consumano le Shape.
