---
sidebar_position: 7
title: "CVE — cronaca delle revisioni architetturali"
description: "La cronaca di autoapplicazione §20.4 — come la specifica dell'architettura CVE evolve sotto critica, come vengono registrati i difetti e come le revisioni atterrano a L4 o L2 in base all'ambito."
slug: "/it/docs/architecture-types/cve/architectural-revisions"
locale: "it"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE — cronaca delle revisioni architetturali {#cve-architectural-revisions-chronicle}

## Autoapplicazione CVE del documento {#document-cve-declarations}

Questa pagina è autoapplicativa a livello L4 per costruzione:
documenta la procedura tramite la quale la legge architetturale
CVE-L4 evolve, e la procedura stessa opera proprio su questo
documento.

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // ogni record di difetto porta lo schema §3
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`: `[T]` Teorema (lo stesso §1 della cronaca dimostra la
chiusura CVE dell'artefatto cronaca — vedi §1 sotto). La
dichiarazione `self_reference` non è `Maybe.None` perché questo
documento **è** il punto fisso dell'operatore sotto se stesso.

Una legge architetturale CVE-L4 priva di un meccanismo esplicito
di revisione diventa dogma alla stessa velocità con cui evolve il
sistema di conoscenza che la ospita. Per prevenire l'ossificazione,
l'architettura CVE prevede una **procedura esplicita di revisione**
a CVE-L4, simmetrica alla cronaca di audit a CVE-L5 (secondo
[sette strati](./seven-layers.md)) ma operante sulla legge
architetturale stessa.
I difetti vengono registrati contro l'architettura, classificati
per tipo e risolti allo strato appropriato:

- **Revisione L4** — modificare la legge architetturale stessa
  (riscrivere una sezione, aggiungere una primitiva chiarificatrice,
  riformulare gli assi).
- **Raffinamento L2** — raffinare lo strato metodologico di
  applicazione senza toccare la legge architetturale (aggiungere un
  controllo anti-pattern, una scarica del kernel, un pin trasversale,
  raffinare i criteri specifici di dominio per un asse).

Questa pagina documenta la struttura della cronaca, il record
`ArchitecturalDefect` sul lato Verum che la rende operativa,
l'autoapplicazione alla prima revisione (sette difetti
dell'architettura precedente, tutti risolti a L4 — vedi §4 sotto) e
la seconda revisione (operazionalizzazione dell'igiene
dell'articolazione §16 come proprietà dichiarata tipizzata, che
chiude l'[invariante aperto 4](#open-invariant-4) — vedi §7 sotto).

## 1. La cronaca come artefatto chiuso rispetto a CVE {#1-the-chronicle-as-a-cve-closed-artefact}

La cronaca delle revisioni architetturali è essa stessa soggetta a
chiusura CVE:

- **K (Costruttivo)** — il formato del record è interamente
  specificato (vedi §3 sotto) e rispecchiato nel record
  `ArchitecturalDefect` sul lato Verum.
- **V (Verificabile)** — ogni revisione registrata viene validata
  rispetto a tre criteri portanti dell'auto-audit della legge
  architetturale:
  1. **Produttività.** L'applicazione del principio produce
     artefatti che superano l'audit CVE? Se i corpora costruiti
     secondo CVE producono sistematicamente artefatti maturi `[T]`,
     il principio dimostra produttività. Se i sistemi che dichiarano
     fedeltà a CVE si riempiono di violatori `[I]`, il principio
     non viene effettivamente applicato oppure è specificato male.
  2. **Antifragilità sotto critica.** Una serie di audit
     indipendenti e tentativi di confutazione, registrati in questa
     cronaca, deve lasciare l'architettura invariata o raffinata
     senza distruggere il nucleo portante. Se ogni critica distrugge
     una parte sostanziale, il principio è instabile.
  3. **Minimalità della stratificazione.** Sette strati e tre assi
     devono fornire una separazione pulita degli artefatti senza
     perdite tra strati. Se i difetti non riescono sistematicamente
     a localizzarsi su un singolo strato, il principio contiene
     categorie ridondanti o mancanti.
- **E (Eseguibile)** — la procedura di risoluzione è eseguibile
  tramite il dispatch meta-metodologico L3: i difetti classificati
  come revisione L4 modificano la legge architetturale; i difetti
  classificati come raffinamento L2 modificano lo strato
  metodologico senza toccare L4. Sul lato Verum, il registro
  [`AntiPatternCode`](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  (`core.architecture.anti_patterns.AntiPatternCode`)
  e il [record `ArchitecturalDefect`](#defect-record)
  (`core.architecture.types.ArchitecturalDefect`) rendono la
  procedura trattabile automaticamente.

Ciò chiude la ricorsione della legge architetturale: la sua
evoluzione è governata da se stessa, senza appello a un'autorità
esterna.

La verifica della legge architetturale appartiene a uno strato
diverso rispetto alla verifica dei teoremi a livello oggetto. Le
asserzioni a livello oggetto (teoremi, programmi, statuti) sono
soggette a chiusura CVE⁺ completa. Le leggi architetturali — le
leggi **rispetto alle quali** si misura la chiusura degli altri
artefatti — sono soggette a **verifica operativa**, non a verifica
formale: i criteri 1–3 sopra elencati. Non si tratta di un'esenzione
o di una scappatoia; è una corretta **autolocalizzazione**
dell'architettura sul proprio strato (L4). All'interno di L4 si
applicano criteri di maturità differenti: produttività operativa,
invarianza rispetto agli strumenti, capacità di generare sistemi
maturi. L'architettura CVE soddisfa questi criteri.

Una tale verifica operativa è tipica delle leggi architetturali
(ad esempio, ISO/IEC/IEEE 15288 è verificato tramite la pratica
industriale, non tramite un teorema). Una futura formalizzazione
di CVE come teorema L0 in una meta-categoria sufficientemente ricca è
possibile (un enunciato di teoria delle categorie sui morfismi tra
categorie di artefatti della conoscenza). Tale formalizzazione
eleverebbe CVE da L4 a L0 in un sistema più ricco senza revocare
il suo ruolo L4 nel sistema originario. È lo schema tipico: le
meta-asserzioni di un sistema diventano oggetti in un sistema più
ricco.

## 2. Classificazione dei tipi di difetto {#defect-kinds}

Ogni difetto registrato porta uno dei quattro tipi canonici
(`core.architecture.types.DefectKind` /
`verum_kernel::arch::DefectKind`):

| Tipo | Variante | Semantica |
|---|---|---|
| **Falso rigetto** | `DefectKind.FalseRejection` | Il principio rigetta sistematicamente artefatti che la pratica ha dimostrato maturi e durevoli. Prova che i predicati del principio sono troppo restrittivi. |
| **Falsa accettazione** | `DefectKind.FalseAcceptance` | Il principio ammette sistematicamente allo stato maturo artefatti che si sono poi rivelati instabili. Prova che i predicati del principio sono troppo permissivi. |
| **Perdita tra strati** | `DefectKind.InterLayerLeak` | Un difetto non localizzabile su un singolo strato della stratificazione a sette strati — prova che la stratificazione attuale è troppo grossolana, troppo fine o partizionata in modo errato. |
| **Altro** | `DefectKind.OtherDefect(reason)` | Difetti al di fuori dei tre tipi canonici; reca una descrizione a forma libera per il triage. |

Il tipo determina il percorso di risoluzione. I difetti di falso
rigetto e falsa accettazione si risolvono tipicamente a L4 (il
predicato è errato); i difetti di perdita tra strati si risolvono
tipicamente a L2 (è errata la lettura dei confini tra strati da
parte dello strato metodologico), ma possono risalire a L4 se la
stratificazione stessa necessita di una revisione.

## 3. Il record `ArchitecturalDefect` {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // identificatore breve
    arch_version: Text,          // versione dell'architettura contro cui è segnalato
    submitted_on: Text,          // data assoluta (formato ISO)
    submitter: Text,             // identificatore del segnalatore
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // puntatore a un artefatto concreto
                                 // che dimostra il difetto
    application_context: Text,   // dominio e compito in cui il
                                 // difetto si è manifestato
    observed_result: Text,       // ciò che è accaduto
    expected_result: Text,       // ciò che sarebbe stato corretto
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Il corrispondente sul lato Rust è `verum_kernel::arch::ArchitecturalDefect`,
vincolato da `pin_architectural_defect_format` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 4. La prima voce della cronaca — autoapplicazione {#first-entry}

La procedura di revisione propria dell'architettura è stata
applicata per la prima volta all'architettura stessa. Sette difetti
sono stati registrati contro la revisione precedente (v0.3) e
risolti tramite questa cronaca, producendo la v0.4. Il primo
difetto è presentato nella forma completa del record per illustrare
la disciplina; i restanti sei sono presentati in forma abbreviata
(i campi completi del record secondo §3 sopra sono ricavabili
dalla narrazione abbreviata in ciascun caso).

### Difetto 1 — Sfocatura semantica sull'asse E {#defect-1-semantic-blur-on-the-e-axis}

**Record (CVE-L4).**

| Campo | Valore |
|---|---|
| **Nome breve** | Sfocatura semantica sull'asse E |
| **Versione architettura** | v0.3 |
| **Tipo** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **Artefatto testimone** | §2.3 della revisione precedente; l'espressione nuda «rappresentazione funzionante» senza disambiguarne i sensi |
| **Contesto applicativo** | Audit CVE di programmi con una storia di esecuzione ma senza attuale prontezza strutturale per il ridispiegamento |
| **Risultato osservato** | L'artefatto otteneva lo stato «E-chiuso» in virtù dell'esecuzione passata, pur non essendo dispiegabile nella sua forma attuale — l'asse E formale non rifletteva lo stato operativo reale |
| **Risultato atteso** | L'asse E richiede **prontezza strutturale al dispiegamento**, distinta dal fatto dell'esecuzione presente e dalla cronaca dell'uso passato |
| **Risoluzione proposta** | `Resolution.L4Revision` — introdurre la disambiguazione esplicita dei tre sensi, fissare `StructuralReadiness` come lettura canonica di E |
| **Risoluzione approdata** | Nuova sezione che disambigua `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle`; propagazione nell'enunciato del principio, nella regola di decisione, nel formato del record di audit, nel risultato principale; nuovo tipo `ExecutabilitySense` su entrambi i lati; il pin di correttezza `executability_sense_canonical_unique` impone la singola lettura canonica; garantisce che i tre sensi non possano essere confusi silenziosamente in fase di audit |

**Operazionalizzazione (CVE-L0).**

- enum [`ExecutabilitySense`](./three-axes.md#three-senses) con
  tre varianti in `core/architecture/types.vr`;
- pin di correttezza `executability_sense_canonical_unique` in
  `core/architecture/types.vr`;
- campo `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` in
  `core/architecture/types.vr`;
- il formato del record di audit riporta esplicitamente `e_sense`.

### Difetto 2 — Assenza del criterio di terminazione dell'audit {#defect-2-audit-termination-missing}

**Record (CVE-L4).**

**Tipo.** `DefectKind.OtherDefect("no halting criterion for the audit procedure")` — un elemento operativo mancante.

**Testimone.** La regola di decisione del §3.3 della revisione
precedente fissava le azioni da intraprendere su un artefatto
difettoso (integrare, declassare, eliminare), ma nessun criterio
per chiudere la procedura di audit stessa.

**Osservato.** L'audit CVE derivava in un affinamento perenne privo
di un punto di arresto — l'anti-pattern *audit sconfinato* (*boundless audit*).

**Risoluzione.** `Resolution.L4Revision` — introdurre un esplicito
[criterio di terminazione dell'audit tramite scopo dichiarato](./overview.md#purpose-disclosure):
l'audit si chiude quando la configurazione dell'artefatto soddisfa
le soglie dichiarate nel suo `Purpose`. Il formato del record di
audit ha acquisito i campi `Purpose` e `audit_complete?`; la regola
di decisione chiarisce che nessuna delle tre azioni si applica
quando lo scopo è soddisfatto (la [quarta risoluzione](./seven-configurations.md#deciding-rule):
preservazione senza modifiche).

**Operazionalizzazione (CVE-L0).**

- nuovi tipi `Purpose`, `CveThresholdK`, `CveThresholdV` e
  `CveThresholdE` in `core/architecture/types.vr` e
  `crates/verum_kernel/src/arch.rs`;
- campo `ShapeDeclarations.purpose: Maybe<Purpose>` in
  `core/architecture/types.vr`;
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
  scatta a gravità `Error` su qualsiasi cog `strict: true` privo
  di un `Purpose` dichiarato — predicato `check_boundless_audit`
  in `crates/verum_kernel/src/arch_anti_pattern.rs` (attualmente
  verifica `d.purpose.is_some()`; `k_min`/`v_min`/`e_min` vengono
  analizzati e memorizzati su `ShapeDeclarations` per i consumatori
  di audit a valle).

### Difetto 3 — Universalismo cognitivo-metodologico implicito {#defect-3-implicit-cognitive-methodological-universalism}

**Record (CVE-L4).**

**Tipo.** `DefectKind.FalseRejection` — il principio rigettava
sistematicamente artefatti maturi in zone al di là
dell'articolabilità analitica (l'esperienza viva di un maestro, lo
stile idiosincratico, le pratiche olistico-relazionali).

**Testimone.** Il §1 della revisione precedente non dichiarava il
proprio substrato; si presentava come apparato universale-neutrale
senza zona delimitata.

**Osservato.** Artefatti in zone di padronanza non articolabili
venivano classificati formalmente come violatori `[I]`, anche se
maturi nel proprio substrato (una modalità di giudizio sulla
maturità diversa da quella analitico-decomposizionale di CVE).

**Risoluzione.** `Resolution.L4Revision` — dichiarare esplicitamente
il [substrato analitico-decomposizionale](./overview.md#substrate-disclosure);
affermare la pari dignità dei substrati alternativi; delimitare la
zona CVE al *contorno articolabile* di ogni artefatto; rendere
esplicito il confine [zona CVE rispetto a fuori zona CVE](./overview.md#cve-zone).

**Operazionalizzazione (CVE-L0).**

- nuovo tipo `CognitiveSubstrate` con quattro varianti
  (`AnalyticDecompositional`, `HolisticRelational`,
  `ActionCentric`, `TraditionTransmitting`) in
  `core/architecture/types.vr` e
  `crates/verum_kernel/src/arch.rs`;
- campo `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>`
  in `core/architecture/types.vr`;
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  scatta a gravità `Error` su un cog `[T]` in modalità strict privo
  di un substrato dichiarato — predicato `check_implicit_substrate`
  in `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Difetto 4 — Estrapolazione eccessiva di Curry-Howard-Lawvere {#defect-4-curry-howard-lawvere-over-extrapolation}

**Record (CVE-L4).**

**Tipo.** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`.

**Testimone.** Il §4 della revisione precedente era intitolato «Base
formale» (non «ancoraggio»); implicava che CHL fosse l'ancoraggio
universale di CVE anziché il più sviluppato tra diversi ancoraggi
paralleli.

**Osservato.** Domini privi di formalizzazione CHL (teoria del
controllo, protocolli distribuiti, progettazione istituzionale)
ereditavano silenziosamente una semantica CHL che non soddisfacevano;
i loro ancoraggi specifici di dominio restavano non riconosciuti.

**Risoluzione.** `Resolution.L4Revision` — rinominare il §4 in
«Ancoraggio formale»; aggiungere il §4.5 con gli ancoraggi paralleli
di dominio (teoria degli automi, teoria del controllo, protocolli
distribuiti, sistemi funzionali, progettazione istituzionale);
distinguere *CVE metodologica* (prima dell'ancoraggio formale) da
*CVE formale-ancorata* (dopo).

**Operazionalizzazione (CVE-L0).**

- nuovo tipo `FormalAnchoring` con sette varianti in
  `core/architecture/types.vr` e
  `crates/verum_kernel/src/arch.rs`;
- campo `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` in
  `core/architecture/types.vr`;
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  scatta su qualsiasi cog `[T]` sotto una fondazione non-CHL
  (`CustomFoundation`) privo di un ancoraggio dichiarato (`Error`
  in modalità strict, `Warning` altrimenti) — predicato
  `check_anchoring_overextension` in
  `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Difetto 5 — Lignaggio culturalmente particolare {#defect-5-culturally-particular-lineage}

**Record (CVE-L4).**

**Tipo.** `DefectKind.FalseRejection` — mancata citazione di
tradizioni parallele mature di lavoro rigoroso sulla conoscenza.

**Testimone.** Il §19 della revisione precedente elencava cinque
linee fondazionali occidentali senza dichiararne la localizzazione
culturale.

**Osservato.** Tradizioni parallele (Nyāya indiano classico,
kalām/uṣūl al-fiqh islamico medievale, codificazione cinese del
diritto, analisi concettuale buddhista tramite Mādhyamika /
Dignāga–Dharmakīrti, sillogistica ellenistica) venivano omesse
silenziosamente dal lignaggio come se fossero assenti o inferiori.

**Risoluzione.** `Resolution.L4Revision` — fissare la scelta come
constatazione della *prontezza formale attuale* (la linea
matematico-ingegneristica occidentale in cui CHL si è cristallizzato),
non come una preferenza; registrare le
[tradizioni parallele](./overview.md#lineage-boundary) come
direzione di ricerca aperta; **non** rivendicare l'unicità
occidentale; accogliere gli ancoraggi paralleli man mano che la loro
formalizzazione matura.

**Operazionalizzazione (CVE-L0).**

- la [sezione sul confine del lignaggio](./overview.md#lineage-boundary)
  documenta la scelta e le direzioni aperte;
- la variante `FormalAnchoring.CustomAnchoring(name)`
  (`core/architecture/types.vr`, rispecchiata da
  `verum_kernel::arch::FormalAnchoring::CustomAnchoring`)
  supporta ancoraggi registrati dall'utente provenienti da qualsiasi
  tradizione.

### Difetto 6 — Dogma della stratificazione {#defect-6-stratification-dogma}

**Record (CVE-L4).**

**Tipo.** `DefectKind.OtherDefect("operational choice presented as necessity")`.

**Testimone.** Il §6 della revisione precedente definiva i sette
strati «l'insieme minimale», suggerendo che questa fosse l'unica
stratificazione corretta.

**Osservato.** Stratificazioni più grossolane o più fini venivano
rigettate senza esame; la revisione del numero di strati non era
considerata ammissibile.

**Risoluzione.** `Resolution.L4Revision` — riformulare i sette
strati come un **insieme di lavoro** (*working set*) con esplicita
possibilità di revisione tramite questa stessa cronaca quando
osservazioni sistematiche mostrino perdite tra strati o duplicazione
di strumenti. Rendere esplicito che la scelta è operativa, non
dogmatica.

**Operazionalizzazione (CVE-L0).**

- l'[introduzione ai sette strati](./seven-layers.md) inquadra la
  stratificazione come un insieme di lavoro;
- la cronaca è il meccanismo canonico per rivedere il numero di
  strati quando giustificato.

### Difetto 7 — Sovrainvestimento predittivo nella specifica di pratiche future {#defect-7-predictive-over-investment-in-future-practices-specification}

**Record (CVE-L4).**

**Tipo.** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`.

**Testimone.** Il §21 della revisione precedente usava il modo
indicativo («l'AGI X richiederà la chiusura CVE Y») che legava la
validità di CVE alla realizzazione di scenari specifici.

**Osservato.** La discussione sulle pratiche future si leggeva come
una predizione; se uno scenario non si fosse materializzato,
l'applicabilità di CVE appariva minata.

**Risoluzione.** `Resolution.L4Revision` — riscrivere il §21 al **modo
condizionale**: «se il dominio X sorge, la sua chiusura CVE richiede
Y». La specifica rimane un enunciato metodologico L3 su ciò che
*sarebbe richiesto* per una disciplina non ancora esistente, non una
predizione che la disciplina esisterà.

**Operazionalizzazione (CVE-L0).** Nessuna a livello di sistema di
tipi — la disciplina del modo condizionale è una convenzione di
scrittura per la specifica, non un predicato verificabile sul codice
utente. Tracciata come [invariante aperto 6](#finding-r6) nel §7
sotto.

### Verdetto riepilogativo della prima revisione {#summary-verdict-of-the-first-revision}

Tutti e sette i difetti si sono risolti a **L4 (revisione
architetturale)** — riguardavano la legge architetturale stessa, non
la metodologia della sua applicazione in un particolare dominio. Il
**nucleo portante** — la tripla chiusura K/V/E, la stratificazione a
sette strati, il protocollo di audit, la tassonomia degli stati — è
stato preservato invariato. La revisione ha **ampliato
l'autoconsapevolezza esplicita** del documento:

- il proprio substrato cognitivo (analitico-decomposizionale);
- il confine dell'ancoraggio formale (CHL eponimo, ancoraggi
  paralleli riconosciuti);
- la localizzazione culturale del lignaggio (matematico-ingegneristica
  occidentale come constatazione, non preferenza);
- l'operatività della stratificazione (sette strati come insieme di
  lavoro);
- il criterio di terminazione dell'audit (scopo dichiarato);
- lo stato al modo condizionale delle specifiche anticipatorie.

Il nucleo non è stato riassemblato. Questa è la **prima
dimostrazione pubblica** della cronaca delle revisioni
architetturali in funzione sul materiale proprio dell'architettura —
la transizione dall'autoapplicazione L4 come descrizione
all'autoapplicazione L4 come azione osservabile.

L'operazionalizzazione sul lato Verum delle correzioni di questi
sette difetti risiede in due strati:

- **Strato del sistema di tipi** — tipi in `core/architecture/types.vr`
  (rispecchiati in `crates/verum_kernel/src/arch.rs`):
  `ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`,
  `CveThresholdK`, `CveThresholdV`, `CveThresholdE`, `Purpose`,
  `ArchitecturalDefect`, `DefectKind`, `Resolution`.
- **Strato anti-pattern** — voci `AP-037`, `AP-038`, `AP-039`
  dell'elenco canonico di 46 pattern per la divulgazione di scopo,
  substrato e ancoraggio (`AP-033`..`AP-036` coprono l'igiene di
  citazione, ipotesi, interpretazione e impersonazione
  dell'osservatore, e `AP-040` chiude l'invariante aperto 4 nel §7
  sotto).

## 5. Come viene registrato un nuovo difetto {#5-how-a-new-defect-gets-registered}

La procedura rispecchia il §20.4 della specifica:

1. **Osservare.** Un revisore o un ricercatore esterno dimostra un
   caso in cui il principio dell'architettura (a) rigetta
   sistematicamente un artefatto che la pratica ha dimostrato maturo,
   (b) ammette allo stato maturo un artefatto che si è poi rivelato
   instabile, oppure (c) genera una perdita tra strati irrisolta
   dall'attuale stratificazione.
2. **Documentare.** Compilare il record `ArchitecturalDefect` con
   l'artefatto testimone, il contesto applicativo e i risultati
   osservato e atteso.
3. **Eseguire il triage.** La revisione meta-metodologica L3
   classifica il difetto: risiede nella legge architetturale stessa
   (richiesta revisione L4) oppure nella metodologia della sua
   applicazione (sufficiente raffinamento L2)? Il campo
   `proposed_resolution` cattura il verdetto.
4. **Risolvere.** Le revisioni L4 atterrano in una nuova versione
   pubblica del documento dell'architettura. I raffinamenti L2
   atterrano nello strato metodologico (la documentazione
   `architecture-types/*.md` su questo sito, i predicati `check_*` di
   `verum_kernel`, ecc.) senza toccare il testo della specifica.
5. **Vincolare.** Ogni risoluzione è vincolata da un test pin
   trasversale (kernel ↔ Verum) che impedisce una deriva silenziosa
   tra il testo dell'architettura e l'implementazione operativa.

## 6. Autoapplicazione — la cronaca della cronaca {#6-self-application-the-chronicle-s-chronicle}

La cronaca delle revisioni architetturali è essa stessa un
artefatto architetturale soggetto a evoluzione. Il test trasversale
[`pin_architectural_defect_format`](../cross-side-pin.md)
verifica che il formato canonico rimanga stabile tra le versioni; il
formato stesso è revisionabile a L4, ma solo attraverso una voce
documentata nella cronaca.

Ciò chiude la ricorsione: il meccanismo di evoluzione
dell'architettura evolve attraverso se stesso, con una procedura
documentata, senza alcuna autorità esterna. La proprietà emergente
è l'**antifragilità sotto critica** — ogni audit pubblicato, ogni
analisi di attacco avversariale, ogni revisione esterna confluisce
nella cronaca e rafforza l'architettura anziché sostituirla.

## 7. Invarianti aperti e limitazioni riconosciute {#7-open-invariants}

La procedura di revisione architetturale opera su un insieme
tracciato di **invarianti aperti** — limitazioni esplicite e
risultanze risolte registrate accanto alla formulazione attuale,
ciascuna con la propria disposizione concreta.

### Invariante aperto 1 — Formulazione dell'asse V del Postulato `[P]` {#open-invariant-1}

Il §3.5 della specifica descrive `[P]` come «C accettato, V assente,
E accettato», mentre la lettura operativa (rispecchiata in
`Lifecycle.Postulate(citation)` / `verum_kernel::arch::Lifecycle::Postulate`
e resa in [sette simboli](./seven-symbols.md#3-4-p-postulate-accepted-via-citation))
tratta l'asse V come **delegato a una base fidata esterna**, non
assente. Le due letture concordano operativamente — la citazione È il
V esterno — mentre la formulazione differisce tra «assente
internamente» ed «esterno». **Risoluzione:** la documentazione usa
in modo coerente «V esterno»; la semantica operativa è priva di
ambiguità.

### Invariante aperto 2 — Asse E della Definizione «banalmente eseguibile» {#open-invariant-2}

Il §3.5 della specifica descrive `[D]` come «E presente»;
`seven-symbols.md` lo rende come «eseguibile in senso banale — le
definizioni si riducono a se stesse». Le due formulazioni sono
equivalenti: il testimone E di una definizione è il tipo stesso.
**Risoluzione:** coerente tra specifica e implementazione; nessun
difetto.

### Invariante aperto 3 — Formulazione di pretesa universale rispetto a zona delimitata dal substrato {#open-invariant-3}

Il §22 della specifica dichiara CVE «la legge architetturale
universale dell'ingegneria della conoscenza»; il §1.5 della specifica
delimita la zona CVE al substrato analitico-decomposizionale.
**Risoluzione:** «universale» nel §22 della specifica si legge come
«applicabile a ogni artefatto che ammetta articolazione esplicita»;
la padronanza non articolabile si colloca al di fuori della zona CVE
per costruzione. Il confine è operazionalizzato da
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
e divulgato tramite la [divulgazione del substrato](./overview.md#substrate-disclosure).
Nessun difetto; la delimitazione è esplicita.

### Invariante aperto 4 — Disciplina di autoreferenzialità dell'igiene dell'articolazione (risolto) {#open-invariant-4}

**Contesto:** Il §16 della specifica formalizza «mai auto-X, sempre
operatore + punto fisso» come regola di igiene dell'articolazione.
Originariamente, `AP-006 RegisterMixing` e
`AP-036 ObserverImpersonation` coprivano le collisioni di registro,
senza un controllo dedicato che scattasse su una `Shape`
autoreferenziale che omette un testimone dell'operatore.

**Risoluzione:** L'invariante aperto 4 è chiuso da tipi di prima
classe e da un anti-pattern dedicato su entrambi i lati:

1. **`FixpointClass`** — classificatore della proprietà universale
   di un teorema di punto fisso, il record
   $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
   con tre enum componenti (`FixpointCategory`,
   `EndomorphismClass`, `FixpointTheorem`) e quattro smart
   constructor (`fixpoint_class_banach`,
   `fixpoint_class_tarski`, `fixpoint_class_adamek`,
   `fixpoint_class_custom_fixpoint`). Vedi
   [igiene dell'articolazione §8.1](./articulation-hygiene.md#fixpoint-class-universal).
2. **`SelfReferenceWitness`** — record `{ operator, fixed_point,
   fixpoint_class }` che impacchetta la coppia operatore + punto
   fisso come proprietà dichiarata di prima classe.
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`**
   — impacchetta il testimone accanto a `purpose`, `substrate`,
   `anchoring` ed `e_sense`.
4. **`AP-040 SelfReferenceWithoutOperator`** — predicato del kernel
   (`check_self_reference_without_operator`) che scatta (`Error` in
   modalità strict, `Warning` altrimenti) quando viene fornito
   `ctx.self_module_path` e la `Shape` del cog esibisce un pattern
   auto-X (`self_path` in `composes_with`, tag di risorsa
   `Read`/`Write` o tag `CustomCapability` in `exposes`/`requires`)
   mentre `declarations.self_reference` è `Maybe.None`. (Quando
   `ctx.self_module_path` è vuoto, il predicato restituisce `None`;
   il collegamento di `self_module_path` in `phase_ats_v`,
   `verum arch check` e `verum audit --arch-corpus` è tracciato
   separatamente rispetto al predicato del kernel e alla probe.)
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —
   ponte di scarica del kernel in `core/architecture/anti_patterns.vr`.

La chiusura promuove il §16 da protocollo di revisione informale a
proprietà architetturale L4 tipizzata nel catalogo del kernel e nella
suite di probe. Vedi:

- [voce `AP-040`](../anti-patterns/articulation.md#ap-040) per il
  predicato, l'ambito di rilevamento e la ricetta di rimedio.
- [Igiene dell'articolazione §8](./articulation-hygiene.md#self-reference-spec)
  per la disciplina operatore+punto fisso e gli esempi svolti.
- Lato kernel: `verum_kernel::arch::{FixpointClass,
  SelfReferenceWitness}` e
  `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`.
- Pin trasversali: `pin_fixpoint_class_four_canonical` e
  `pin_self_reference_witness_format` in
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

### Invariante aperto 5 — Rigenerabilità L5 priva di predicato esplicito {#open-invariant-5}

Il §6.6 della specifica elenca la «rigenerabilità» (corpus
ripristinabile da primitive + regole di inferenza) come proprietà
portante di L5. `verum audit --bundle` emette diagnostiche di
esecuzione (`l4_load_bearing: false`) e non valuta un predicato per
la **rigenerabilità dell'intero corpus**. **Risoluzione:** differita.
Convertire la rigenerabilità in un predicato eseguibile richiede di
specificare in modo non ambiguo l'insieme delle primitive e le regole
di inferenza; rimane tracciata come `ArchitecturalDefect` con
`kind: DefectKind.OtherDefect("regenerability predicate not yet operational")`
e `proposed_resolution: Resolution.L2Refinement`.

### Invariante aperto 6 — Convenzione degli scenari al modo condizionale {#finding-r6}

Il §21 della specifica usa il modo condizionale secondo il Difetto 7
sopra («se il dominio X sorge, la sua chiusura CVE richiede Y»). Il
compilatore non impone il modo grammaticale nella documentazione in
prosa; un autore che scriva predizioni all'indicativo viola la
convenzione di scrittura della specifica senza attivare un
anti-pattern. **Risoluzione:** intenzionale. La disciplina del modo
condizionale del §21 è una convenzione editoriale per le specifiche,
non un predicato architetturale verificabile sul codice utente.

Questi sei elementi costituiscono la **superficie degli invarianti
aperti** dell'architettura. I sistemi di conoscenza maturi mantengono
una cronaca esplicita di attacchi, difetti e risposte —
uniformemente un'istanza di un unico principio: **fissare la storia
delle critiche contro l'artefatto e le risposte a esse**.

## 8. Riferimenti incrociati {#8-cross-references}

Marcatori di relazione secondo la convenzione introdotta in
[tre assi §5](./three-axes.md#5-cross-references):

- *frame:* [Panoramica CVE](./overview.md) — legge architetturale CVE
  universale (questa pagina ne cronaca l'evoluzione).
- *refinement:* [Igiene dell'articolazione](./articulation-hygiene.md)
  — disciplina L6 dei divieti di registro che la banda CVE-AH
  operazionalizza.
- *operationalisation:* [Catalogo degli anti-pattern — banda igiene dell'articolazione CVE](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — otto anti-pattern concreti che implementano le primitive
  portanti dell'architettura (igiene delle citazioni, maturazione
  delle ipotesi, interpretazione in corpus maturo, impersonazione
  dell'osservatore, audit sconfinato, substrato implicito,
  sovraestensione dell'ancoraggio, autoreferenzialità senza
  operatore+punto fisso).
- *operationalisation:* [Modellazione delle minacce avversariali — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — chiusure dei vettori di attacco contro le primitive CVE-AH.
- *pin:* [Disciplina dei pin trasversali](../cross-side-pin.md) —
  invariante che mantiene allineati specifica, superficie Verum e
  implementazione del kernel.
