---
sidebar_position: 14
title: "Superficie a doppio pubblico"
description: "Ogni artefatto ATS-V viene renderizzato simultaneamente per due tipi di pubblico: ergonomia concisa per gli sviluppatori e superficie esaustiva leggibile dalle macchine per i revisori."
slug: "/it/docs/architecture-types/dual-audience"
locale: "it"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Superficie a doppio pubblico {#dual-audience-surface}

ATS-V si rivolge a due tipi di pubblico con esigenze sostanzialmente
diverse:

- **Sviluppatori** — desiderano una sintassi concisa ed ergonomica,
  un riscontro su singola riga, un'iterazione rapida. Leggono e
  scrivono codice centinaia di volte al giorno.
- **Revisori (Auditor)** — desiderano un JSON esaustivo e leggibile
  dalle macchine, asserzioni enumerabili con identificatori stabili,
  report di qualità archivistica. Esaminano lo stesso codice in
  occasione di approvazioni formali a settimane o mesi di distanza.

Un'unica superficie di annotazione che soddisfacesse entrambe le
esigenze risulterebbe troppo verbosa per l'uso quotidiano o troppo
scarna per l'approvazione formale. ATS-V risolve questa asimmetria
renderizzando *ogni artefatto per entrambi i pubblici a partire dalla
stessa sorgente*. Questa pagina documenta tale disciplina.

## 1. Due viste della stessa Shape {#1-two-views-of-the-same-shape}

Un cog dichiara la propria `Shape` una sola volta. La toolchain
renderizza la Shape e la relativa superficie di capability inferita
in due viste:

### 1.1 Vista sviluppatore — il sorgente {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

L'annotazione è ciò che lo sviluppatore legge durante la modifica.
Ogni campo ha un nome esplicito, i valori predefiniti sono impliciti
per i campi opzionali omessi e la modalità strict verifica la
presenza delle dichiarazioni di chiusura CVE e CVE-AH.

### 1.2 Vista revisore — il JSON {#1-2-auditor-view-the-json}

Una proiezione JSON normalizzata illustrativa della stessa `Shape`
compilata (il contratto JSON effettivo per l'interrogazione delle
capability su singolo file è emesso da `verum arch query --at FILE --json`
ed è documentato nel
[contratto di query ATS-V-2](./ats-v2-direction.md#what-ships-today)):

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

Il JSON è ciò che il revisore consuma. Ogni campo è esplicito,
ogni valore predefinito è materializzato e ogni variante porta con
sé i metadati associati (rango, glifo, tag stabile).

## 2. Due viste della stessa diagnostica {#2-two-views-of-the-same-diagnostic}

I seguenti rendering illustrativi mostrano le informazioni che una
diagnostica sulle capability deve preservare. L'attuale query
leggibile dalle macchine sulle capability è documentata nel
[contratto di query](./ats-v2-direction.md#what-ships-today).

### 2.1 Vista sviluppatore — il messaggio {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

Compatto, puntato sullo span, con indicazioni per la correzione e
un collegamento stabile alla documentazione. Lo sviluppatore lo
risolve in pochi secondi.

### 2.2 Vista revisore — il JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Ogni campo è enumerabile. I revisori possono filtrare per codice,
per cog o per fase, calcolare i delta tra revisioni e archiviare il
JSON come registrazione permanente.

## 3. Due viste dello stesso gate di audit {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` produce entrambe le viste simultaneamente
(usare `--format json` per stampare direttamente su stdout il payload
JSON del bundle).

### 3.1 Vista sviluppatore — il riepilogo {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Una singola riga di riepilogo insieme alle righe di esito
superato/fallito per singolo gate da includere nella descrizione
della PR.

### 3.2 Vista revisore — il bundle {#3-2-auditor-view-the-bundle}

`verum audit --bundle` scrive `bundle.json` e invoca i runner dei
gate sottostanti in `target/audit-reports/`:

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # la ricevuta di esecuzione aggregata
```

I flag di audit indipendenti (come `--arch-coverage`,
`--framework-axioms`, `--kernel-rules`, `--kernel-recheck` e
`--kernel-soundness`, che emette file di schema Coq e Lean sotto
`kernel-soundness/`) scrivono report aggiuntivi nella stessa
directory quando vengono invocati direttamente.

Il bundle contiene le ricevute di esecuzione correnti, identificate
per esecuzione e per gate. I file per singolo gate sono diagnostiche
separate; il bundle non li legge come evidenze di prova perché sono
privi di un binding esatto input/esecuzione. Il suo campo
`l4_load_bearing` è `false`. Consultare il
[protocollo di audit](./audit-protocol.md) per il confine di fiducia.

## 4. La disciplina — un'unica sorgente, due rendering {#4-the-discipline-one-source-two-renderings}

Tre principi fanno funzionare la superficie a doppio pubblico:

1. **Un'unica fonte di verità.** Entrambe le viste sono calcolate a
   partire dalla *stessa* `Shape` compilata e dai riepiloghi di
   inferenza risolti per riga. Non esistono un "formato sviluppatore"
   e un "formato revisore" paralleli soggetti a possibile deriva.
2. **Codici stabili.** Ogni diagnostica, ogni `Lifecycle`, ogni
   capability e ogni anti-pattern porta un codice RFC o un tag di
   variante stabile (`ATS-V-AP-001` .. `ATS-V-AP-046`). I codici
   sopravvivono alle riscritture della prosa; gli strumenti vi fanno
   affidamento come identificatori permanenti.
3. **JSON con versione di schema.** Ogni report leggibile dalle
   macchine include un campo `schema_version` (oppure un contratto
   append-only come in `verum arch query --at <FILE> --json`). Le modifiche allo
   schema vengono versionate esplicitamente anziché rompere
   silenziosamente i consumatori a valle.

Il risultato: gli sviluppatori leggono testo conciso, i revisori
leggono JSON strutturato, ed entrambe le viste descrivono lo *stesso*
artefatto sottostante.

## 5. I renderer {#5-the-renderers}

Il compilatore e la CLI espongono entrambe le superfici di pubblico
sugli stessi tipi del kernel (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation` e
`verum_compiler::arch_query::ArchQueryReport`):

- **Superficie plain / sviluppatore** — diagnostiche del compilatore
  emesse da `phase_ats_v`, rappresentazioni canoniche `Display` per le
  capability (che effettuano il round-trip direttamente in
  `@arch_module(...)`) e output `--format plain` da `verum arch check` /
  `catalog` / `explain` e `verum audit` (`verum arch query --at FILE`
  stampa testo semplice per impostazione predefinita e usa `--json`, non
  `--format`, per l'output JSON).
- **Superficie JSON / revisore** — `--format json` in `verum audit` e
  `verum arch check` / `catalog` / `explain`, oltre a
  `verum arch query --at FILE --json`.

Entrambe sono proiezioni pure sulla `Shape` compilata, sulle righe
inferite e sulle struct di violazione. Non esiste alcuno stato di
rendering mutabile condiviso: una regolazione di formattazione
nell'output plain non può alterare lo schema JSON, e viceversa.

## 6. Modelli di integrazione CI {#6-ci-integration-patterns}

Due modelli CI consigliati che sfruttano la doppia superficie:

### 6.1 La descrizione della PR riceve la vista sviluppatore {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

La descrizione della PR riceve la riga di riepilogo insieme ai verdetti
per singolo gate. I revisori colgono il verdetto a colpo d'occhio.

### 6.2 La cronaca di audit riceve la vista revisore {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

Il JSON strutturato viene archiviato per ogni commit. La cronaca di
audit forma una registrazione cronologica dei verdetti del progetto; i
revisori confrontano le revisioni per osservare l'evoluzione delle
asserzioni del progetto.

## 7. Perché non un unico formato? {#7-why-not-a-single-format}

Un istinto progettuale naturale è chiedersi: *"perché non un unico
formato con flag di verbosità opzionali?"* Due ragioni:

- **Consumatori diversi.** Un flag `--verbose` sull'output per gli
  sviluppatori produrrebbe comunque testo; i revisori vogliono JSON. Un
  flag `--format json` sull'output per i revisori non soddisferebbe gli
  sviluppatori; il JSON è troppo verboso per la diagnostica in linea.
- **Garanzie di stabilità diverse.** Il formato testuale è ottimizzato
  per la leggibilità umana e può essere riformattato tra una release e
  l'altra (tipografia, colori, stile dei puntatori di span). Il formato
  JSON è *vincolato allo schema* — i campi sono versionati o append-only
  e non possono essere rimossi o rinominati senza un incremento della
  versione di schema.

I due formati sono intenzionalmente distinti *nelle loro garanzie di
stabilità*. La vista sviluppatore evolve liberamente; la vista revisore
evolve soltanto con un versionamento esplicito dello schema.

## 7.5. Il confine della zona CVE {#7-5-the-cve-zone-boundary}

La superficie a doppio pubblico meccanizza il **contorno articolabile
trasmissibile** di ogni artefatto. Ogni artefatto di conoscenza ha una
parte che sopravvive al trasferimento tra esecutori senza perdita di
identità (la **zona CVE**) e una parte che emerge soltanto nel lavoro di
un singolo maestro e non è trasmissibile tramite istruzione (**fuori
dalla zona CVE**); si veda
[CVE — zona CVE vs fuori dalla zona CVE](./cve/overview.md#cve-zone)
per la distinzione canonica.

| | Zona CVE | Fuori dalla zona CVE |
|---|----------|----------------------|
| **Substrato** | `AnalyticDecompositional` (predefinito); più il contorno articolabile di `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | La superficie non articolabile di tali substrati — gusto estetico, stile idiosincratico, decisioni uniche in situazioni senza precedenti |
| **Che cosa verifica ATS-V** | Disciplina delle capability, ciclo di vita, chiusura CVE, scopo dichiarato, substrato dichiarato, ancoraggio dichiarato | Nulla — questi aspetti sono legittimi ma esclusi per costruzione dall'audit di ATS-V |
| **Trasmissibilità** | Un secondo esecutore può riprodurre l'artefatto a partire dalla `Shape` dichiarata e dalla procedura documentata | La riproduzione richiede un lavoro di padronanza individuale; non è derivabile dal solo artefatto |
| **Postura della pratica matura** | Distingue ciò che è trasmissibile (zona CVE) da ciò che è legato alla padronanza (fuori dalla zona CVE) e non confonde i registri | — |

Un cog artigianale il cui ciclo di vita dichiarato sia `[T]` Theorem
deve avere la propria zona CVE completamente chiusa (il protocollo, i
marcatori misurabili, la superficie di certificazione). Gli aspetti che
ricadono fuori dalla zona CVE (il tempismo idiosincratico del maestro,
la calibrazione estetica unica) sono **legittimi** ma non soggetti
all'audit di ATS-V. La superficie a doppio pubblico renderizza soltanto
la zona CVE — la vista revisore non è carente quando omette la
padronanza non articolabile; è correttamente delimitata.

Confondere i due registri — dichiarare `[T]` mentre l'identità
dell'artefatto risiede in realtà fuori dalla zona CVE — attiva
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(se il substrato è omesso) oppure
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(se l'artefatto è silenziosamente `[I]` nonostante la dichiarazione `[T]`).

## 8. Riferimenti incrociati {#8-cross-references}

- [Protocollo di audit](./audit-protocol.md) — il runner dei gate che
  produce entrambe le viste.
- [Contratto di query ATS-V-2](./ats-v2-direction.md#what-ships-today) —
  il contratto `verum arch query --at <FILE> --json` leggibile dalle macchine.
- [Panoramica sugli anti-pattern](./anti-patterns/overview.md) — il
  catalogo dei 46 pattern le cui diagnostiche sono renderizzate in
  doppia vista.
- [Auto-applicazione](./self-application.md) — l'auto-attestazione di
  ATS-V, anch'essa renderizzata in doppia vista.
- [Panoramica CVE — divulgazione del substrato cognitivo](./cve/overview.md#substrate-disclosure)
  — la primitiva di specifica che delimita la zona CVE.
