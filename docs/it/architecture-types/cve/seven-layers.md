---
sidebar_position: 5
title: "CVE — sette livelli (L0 .. L6)"
description: "Le stesse tre domande CVE producono risposte diverse ai livelli oggetto, prova, metodo, fondamento, forma, comunicazione e quadro. La stratificazione a sette livelli organizza i gate di audit di Verum."
slug: "/it/docs/architecture-types/cve/seven-layers"
locale: "it"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — sette livelli (L0 .. L6) {#cve-seven-layers-l0-l6}

## Auto-applicazione CVE del documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definizione della stratificazione a sette livelli
(i livelli sono definiti qui; la revisione passa attraverso la
[cronaca delle revisioni architetturali](./architectural-revisions.md)).

Il quadro CVE pone tre domande: *costruttivo? verificabile?
eseguibile?* Porre queste domande allo *stesso artefatto* a diversi
livelli di astrazione produce risposte differenti — e i livelli devono
essere mantenuti distinti per evitare errori di categoria.

La stratificazione ha un significato operativo: un controllo di chiusura
CVE a un livello impiega un certo insieme di strumenti, a un altro
livello un insieme diverso. **Mescolare i livelli** è una fonte tipica
di difetti elusivi che si nascondono nella mancanza di chiarezza su *a
quale livello* viva un'asserzione. L'insieme a sette livelli è un
**insieme di lavoro** che fornisce una separazione netta tra i tipi di
artefatto indirizzati da ciascuno strumento operativo; stratificazioni
più grossolane mescolano classi di strumenti all'interno di un unico
livello, stratificazioni più fini generano duplicati tra livelli. La
scelta è operativa, non dogmatica; una revisione del numero di livelli
viene registrata attraverso la
[cronaca delle revisioni architetturali](./architectural-revisions.md)
quando osservazioni sistematiche mostrano che la stratificazione
attuale genera perdite tra livelli o duplicazione di strumenti.

Verum stratifica l'applicazione di CVE in **sette livelli**, da L0 a L6.
Ciascun gate di audit mira a un livello specifico; `verum audit --bundle`
orchestra i gate configurati e registra la diagnostica di esecuzione per
singolo gate senza confondere gli obblighi specifici di livello (si veda
il §9 seguente).

Questa pagina espone i sette livelli, che cosa ciascun livello chiede e
quale gate di audit opera a ciascun livello.

## 1. I sette livelli in sintesi {#1-the-seven-layers-at-a-glance}

| Livello | Soggetto della domanda CVE | Esempio di domanda |
|---|---|---|
| **L0** | L'oggetto stesso — codice, valore, enunciato di teorema | «`add(2, 3) = 5` è C-V-E?» |
| **L1** | La prova — il termine di prova o certificato | «La *prova* di `add(2, 3) = 5` è C-V-E?» |
| **L2** | Il metodo di prova — la tattica / strategia di verifica | «La *tattica* usata è C-V-E?» |
| **L3** | Il fondamento del metodo di prova — la metateoria | «ZFC + 2-inacc è C-V-E?» |
| **L4** | La forma architetturale che trasporta la prova | «La `Shape` del cog è C-V-E?» |
| **L5** | La comunicazione della prova a un lettore | «Il report di audit è C-V-E?» |
| **L6** | Il quadro stesso — CVE applicato a CVE | «CVE è C-V-E?» |

Ogni gate di audit appartiene a un livello. Combinare il verdetto di un
gate con gate di livelli differenti senza normalizzare è un errore di
categoria.

## 2. L0 — l'oggetto {#2-l0-the-object}

**Soggetto:** l'artefatto la cui correttezza è in gioco — il corpo di
una funzione, un valore, l'enunciato di un teorema, una costante di
configurazione.

**Domanda C:** l'artefatto possiede un costruttore — esiste una procedura
che lo produce?

**Domanda V:** l'artefatto possiede un controllo — esiste una procedura
che lo verifica?

**Domanda E:** l'artefatto si riduce a codice eseguibile?

**Gate di audit a questo livello:** `verum check` e `verum verify`
operano su L0. Il type checker conferma C; il motore di verifica formale
controlla V; il compilatore AOT conferma E.

**Esempio:** una funzione `@verify(formal)` in un cog di elaborazione
dei pagamenti. L0 chiede: *questa funzione è definita costruttivamente,
verificabile formalmente e compilabile in AOT?* Il compilatore risponde a
tutte e tre le domande.

## 3. L1 — la prova {#3-l1-the-proof}

**Soggetto:** non l'artefatto, ma la sua prova — il termine di prova, il
certificato di prova, il testimone di scarico del kernel.

**Domanda C:** la prova possiede un termine di prova costruttivo?

**Domanda V:** il termine di prova è ri-verificabile?

**Domanda E:** il termine di prova si riduce a un artefatto
computazionale (tipicamente no-op)?

**Gate di audit a questo livello:** `verum audit --kernel-recheck`
percorre ogni elemento ri-verificabile dal kernel nell'insieme dei moduli
del progetto e ne ri-verifica il termine di prova rispetto alla base
fidata.

**Perché questo livello è distinto da L0:** una funzione può essere
corretta (L0) senza che venga fornita una prova esplicita (L1). Una
funzione può avere una prova (L1 C-positivo) che il kernel non
ri-verifica (L1 V-assente).

## 4. L2 — il metodo di prova {#4-l2-the-proof-method}

**Soggetto:** *come* la prova è stata prodotta — la tattica, il backend
di verifica o la ricerca di sintesi.

**Domanda C:** la tattica è costruttiva?

**Domanda V:** l'output della tattica è ri-verificabile
indipendentemente dallo specifico motore di ricerca?

**Domanda E:** la tattica viene eseguita?

**Gate di audit a questo livello:** `verum audit --kernel-soundness`
controlla la deriva dell'elenco delle regole ed emette file di modello
astratto delle regole per **Coq** (`kernel_soundness.v`) e **Lean 4**
(`KernelSoundness.lean`) sotto `target/audit-reports/kernel-soundness/`
(l'opzione separata `--external-prover-replay` pilota i dimostratori
esterni); `verum smt-stats` legge la telemetria di instradamento della
sessione (`smt-stats.json`) salvata in modo persistente da `verum build` (i
sottocomandi `check` e `verify` non invocano attualmente
`smt_stats::persist_stats`) e riporta i conteggi dei goal, gli
esiti, la distribuzione anonimizzata delle strategie (`Single-engine
routing`, `Parallel (thorough)`, `Cross-validated`) e le ripartizioni
per teoria.

**Perché questo livello è distinto da L1:** un certificato di prova (L1)
può essere ri-verificabile (L1 V-positivo) indipendentemente dal fatto
che il backend di verifica originario (L2 E-positivo) sia ancora
disponibile. Se il backend di ricerca cambia, il verdetto L1 rimane
inalterato mentre il verdetto L2 cambia.

## 5. L3 — la metateoria {#5-l3-the-meta-theory}

**Soggetto:** la base metateorica sotto la quale il metodo di prova è
corretto — ZFC, ZFC + N inaccessibili, HoTT, ecc.

**Domanda C:** la metateoria stessa è costruttiva (ad esempio, CIC) o
classica (ad esempio, ZFC + LEM)?

**Domanda V:** la consistenza della metateoria è dimostrabile da un
sistema più forte?

**Domanda E:** la metateoria ammette l'estrazione di programmi?

**Gate di audit a questo livello:** `verum audit --reflection-tower`
ispeziona i quattro stadi di riflessione nominali (`Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible`,
`AbsoluteBoundaryEmpty`) ed emette diagnostica strutturale
(`proof_status: "structural_only"`, `load_bearing: false`, zero scarichi
di prova — le dimostrazioni di teoremi richiedono il replay vincolato
all'enunciato). `verum audit --framework-axioms` enumera ogni citazione
`@framework(...)` verso corpus esterni.

**Perché questo livello è distinto da L2:** una tattica (L2) può usare
LEM internamente; la correttezza di LEM è una domanda L3 (la metateoria
lo ammette?), non una domanda L2 (la tattica viene eseguita?).

## 6. L4 — la forma architetturale {#6-l4-the-architectural-shape}

**Soggetto:** la `Shape` `@arch_module(...)` del cog — le sue
dichiarazioni di capacità, ciclo di vita, fondamento, livello (tier),
strato e CVE.

**Domanda C:** la `Shape` è realizzata costruttivamente?

**Domanda V:** il type checker architetturale ammette la `Shape` rispetto
al corpo?

**Domanda E:** la `Shape` si cancella in modo pulito al momento della
compilazione senza artefatti a runtime?

**Gate di audit a questo livello:**

- `verum audit --arch-discharges` instrada le 20 primitive intrinseche del
  kernel ATS-V in `audit.rs` (corrispondenti all'elenco di 28 voci
  `ARCH_CLAIMS` e al catalogo a 46 pattern `AP-001`..`AP-046`).
- `verum audit --arch-corpus` e la fase `phase_ats_v` del compilatore
  verificano i cog annotati in tutto il progetto rispetto al sottoinsieme
  collegato del catalogo a 46 pattern (dichiarazioni per singolo cog,
  capacità inferite, cicli sugli archi di mount, controlli di
  fondazione/ciclo di vita tra pari e regole di onestà delle prove; i
  predicati del kernel non collegati restano esercitati tramite
  `arch_probe` e i test del kernel).
- `verum audit --counterfactual` esegue la batteria di correttezza
  controfattuale a cinque voci sulla baseline a 11 metriche.
- `verum audit --adjunctions` verifica i quattro riconoscitori canonici
  di aggiunzione per il refactoring.

**Perché L4 è distinto:** L4 è il punto in cui gli impegni architetturali
incontrano il corpo del cog. Superare i controlli strutturali L4 conferma
che le forme dichiarate e i predicati degli anti-pattern sono allineati —
non scarica gli obblighi di prova dei teoremi L0/L1, e
`verum audit --bundle` imposta esplicitamente `l4_load_bearing: false`
(si veda il §9 seguente).

## 7. L5 — la comunicazione {#7-l5-the-communication}

**Soggetto:** come il verdetto viene comunicato a un lettore — l'output
JSON dell'audit, il testo hover dell'LSP, il messaggio diagnostico.

**Domanda C:** il report è producibile costruttivamente?

**Domanda V:** il report è auto-coerente (valido rispetto allo schema,
campi con riferimenti incrociati)?

**Domanda E:** il report si esegue, nel senso di essere analizzabile
dagli strumenti a valle?

**Gate di audit a questo livello:** ciascun sottocomando di audit emette
un report JSON versionato sotto `target/audit-reports/`; i consumatori a
valle instradano in base ai campi espliciti `schema_version` e di
autorità di prova di ciascun report.

**Perché questo livello conta:** un progetto può superare i propri
controlli L4 e tuttavia produrre un JSON di audit incoerente (campi
mancanti, qualificatori di ambito omessi). L5 intercetta gli errori di
rendicontazione e di schema anziché gli errori a livello di oggetto.

## 8. L6 — il quadro stesso {#9-l6--the-frame-itself}

**Soggetto:** CVE applicato a CVE. *Il quadro CVE è C-V-E?*

**Domanda C:** il quadro può essere realizzato nel codice? (Sì — l'enum
`Lifecycle` di Verum, il dispatcher di audit, il runner dei gate.)

**Domanda V:** il quadro ammette la ri-verifica? (Sì — i test pin
trasversali verificano l'allineamento di varianti, glifi e helper tra
`core/architecture/*.vr` e `crates/verum_kernel/src/arch*.rs`.)

**Domanda E:** il quadro viene eseguito? (Sì — ogni gate di audit è un
sottocomando eseguibile.)

**Governance a questo livello:** i divieti di registro L6 fungono da
criteri di revisione dell'articolazione sulle asserzioni e sulle cronache
di audit, integrati a livello di sistema di tipi dalla fascia di igiene
dell'articolazione CVE (`AP-033`..`AP-040`). `verum audit --bundle`
esegue la diagnostica di esecuzione configurata
(`l4_load_bearing: false`) e non implementa una prova universale
automatizzata di auto-applicazione L6 (si veda
[Igiene dell'articolazione §3](./articulation-hygiene.md#3-the-l6-audit-gate)).

## 9. L'asserzione load-bearing di L4 {#9-the-l4-load-bearing-claim}

I sette livelli descrivono obblighi distinti; un'uscita con successo del
processo non li scarica. `verum audit --bundle` emette diagnostica di
esecuzione vincolata all'esecuzione corrente e imposta `l4_load_bearing`
a false. Non importa artefatti legacy come evidenza corrente né dimostra
un'asserzione universale su tutti i livelli del corpus. L'ammissione di
una prova richiede l'enunciato esatto, le assunzioni e il testimone
verificato per ciascun obbligo. Si veda
[replay nativo delle prove](../../tooling/native-proof-replay.md).

## 10. Perché introdurre una stratificazione? {#10-why-a-stratification-at-all}

Un'obiezione naturale: *«se ogni livello pone le stesse tre domande,
perché non appiattire?»* Le ragioni:

1. **Verdetti diversi a livelli diversi.** Una funzione può essere
   corretta a L0 (il corpo è corretto) pur essendo priva di un certificato
   di prova ri-verificato a L1. L'appiattimento farebbe perdere la
   distinzione.
2. **Gate diversi a livelli diversi.** L'input e l'output di ciascun gate
   sono specifici del livello. Un quadro appiattito non saprebbe come
   combinare `--kernel-recheck` (L1) con `--arch-discharges` (L4).
3. **Responsabilità diverse a livelli diversi.** L0 è responsabilità dello
   sviluppatore; L1 del verificatore; L3 della metateoria; L6 del
   progettista del quadro. L'appiattimento confonderebbe le
   responsabilità.

Come rilevato nell'introduzione e registrato nel
[Difetto 6 della cronaca delle revisioni architetturali](./architectural-revisions.md#first-entry),
la stratificazione a sette livelli è un **insieme di lavoro** operativo
piuttosto che un dogma: mantiene nettamente separate queste classi di
strumenti e responsabilità, e il numero dei livelli resta rivedibile
attraverso la cronaca qualora si osservassero perdite sistematiche tra
livelli o duplicazioni di strumenti.

## 11. Mappatura sulla stratificazione universale dell'architettura CVE {#11-mapping-to-the-universal-cve-architecture-stratification}

> **Dichiarazioni di sezione.** `FormalAnchoring`:
> `CurryHowardLawvere` — la stratificazione universale è formulata in
> termini categoriali CHL. `Substrate`: `AnalyticDecompositional`.
> `Lifecycle`: `[D]` Definizione (definisce la mappatura; non è un
> teorema).

I sette livelli di Verum descritti sopra sono un **raffinamento
operativo** della stratificazione universale a sette livelli
dell'architettura CVE. La stratificazione universale, applicabile a ogni
sistema di conoscenza (teorie matematiche, corpus scientifici, sistemi
giuridici, architetture neurali), distingue sette classi di oggetti per
livello di astrazione:

| Livello universale CVE | Classe di oggetti | Che cosa risiede qui |
|---|---|---|
| **CVE-L0 — Oggetto** | asserzioni concrete con contenuto tematico | teoremi, definizioni, programmi eseguibili con specifiche verificate, modelli fisici con previsioni dichiarate, leggi vigenti, modelli addestrati con pesi fissi |
| **CVE-L1 — Metalinguaggio** | asserzioni SUGLI oggetti L0 | metateoremi (Gödel, Tarski, Lawvere), classificazioni di sistemi formali, teoremi di impossibilità (no-go), teoremi sui limiti dell'apprendimento algoritmico |
| **CVE-L2 — Metodologico** | protocolli di produzione di L0/L1 | la [tassonomia di stato a sette simboli](./seven-symbols.md), igiene dell'articolazione, disciplina dello scopo dichiarato, protocolli di code review, standard di peer review |
| **CVE-L3 — Metametodologico** | disciplina di costruzione di L2 | procedura di revisione dell'architettura, cronaca delle revisioni, specifiche anticipatorie per discipline non ancora esistenti |
| **CVE-L4 — Architetturale** | l'ancoraggio formale di CVE stesso | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure), invarianza di Yoneda, ancoraggi paralleli di dominio (teoria degli automi, teoria del controllo, protocolli distribuiti, sistemi funzionali, progettazione istituzionale) |
| **CVE-L5 — Strutturale** | invarianti a livello di corpus | rigenerabilità, antifragilità, minimalità, accesso stratificato, la cronaca di audit come proprietà del corpus |
| **CVE-L6 — Antifilosofico** | divieti strutturali di registro | onto-dichiarazioni, appelli alla tradizione come giustificazioni, appelli fenomenologici, appelli all'autorità, gesti interpretativi (si veda [igiene dell'articolazione](./articulation-hygiene.md)) |

Le due stratificazioni sono **raffinamenti compatibili** della medesima
legge architetturale:

| Livello Verum | Livello universale CVE in cui opera | Relazione |
|---|---|---|
| Verum L0 (l'oggetto — codice, valore, enunciato di teorema) | CVE-L0 | raffinamento di asserzione concreta |
| Verum L1 (il termine / certificato di prova) | CVE-L0 | raffinamento di asserzione concreta (anche la prova è un oggetto) |
| Verum L2 (il metodo di prova — tattica / strategia di verifica) | CVE-L2 (metodologico) | la tattica di Verum È un protocollo metodologico |
| Verum L3 (la metateoria) | CVE-L4 (architetturale) | la metateoria fa parte dell'ancoraggio formale |
| Verum L4 (la forma architetturale) | CVE-L4 (architetturale) | corrispondenza nominale: la forma di Verum è la legge architetturale resa operativa |
| Verum L5 (il report di audit) | CVE-L5 (strutturale) | il report È un artefatto strutturale a livello di corpus |
| Verum L6 (il quadro stesso) | CVE-L6 (antifilosofico) | corrispondenza nominale: auto-applicazione di CVE a se stesso |

Entrambe le stratificazioni si allineano a L4 come livello della *forma
architetturale*; la diagnostica architetturale per singolo gate segnala
i controlli di forma L4 separatamente dal replay delle prove L0/L1, e
`verum audit --bundle` mantiene `l4_load_bearing: false` affinché i
riepiloghi diagnostici non vengano mai confusi con prove formali. Le
discrepanze altrove sono convenzioni di presentazione, non disaccordi
architetturali.

Per la maggior parte del lavoro di ingegneria in Verum la
stratificazione locale funge da vocabolario operativo; per il lavoro
inter-dominio sull'architettura CVE (ad esempio, l'applicazione di CVE a
un sistema di conoscenza non Verum) la mappatura universale è canonica.

## 12. Sotto-livelli L0..L7 propri di ATS-V — chiarimento {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V utilizza *sotto-livelli interni* L0..L7 (ad esempio, L0 primitive
architetturali, L1 annotazioni a livello di cog, L2 controlli cross-cog,
L3 pattern di catalogo, ...) per organizzare la propria implementazione.
Questi sotto-livelli risiedono *interamente all'interno di* CVE-L4 — sono
granularità a livello implementativo per il livello della forma
architetturale.

La collisione dei nomi viene disambiguata tramite prefisso:

- Quando si discute il quadro universale CVE, anteporre il prefisso
  `CVE-Ln`: CVE-L0, CVE-L4, CVE-L6.
- Quando si discute lo stack di verifica di Verum (la stratificazione
  principale di questa pagina), anteporre il prefisso `Verum-Ln`:
  Verum-L0, Verum-L4 (corrisponde per nome a CVE-L4).
- Quando si discute l'organizzazione interna di ATS-V (sotto-livelli
  all'interno di Verum-L4 = CVE-L4), anteporre il prefisso `ATS-V-Ln`:
  ATS-V-L0, ATS-V-L4.

La documentazione che mescola le convenzioni senza prefisso è candidata
al controllo di igiene dell'articolazione L6 —
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
nella fascia di igiene dell'articolazione CVE (`CveAh`).

## 13. Riferimenti incrociati {#13-cross-references}

Marcatori di relazione secondo la convenzione introdotta in
[tre assi §5](./three-axes.md#5-cross-references):

- *frame:* [Panoramica CVE](./overview.md) — legge architetturale
  universale CVE.
- *frame:* [Tre assi](./three-axes.md) — assi C/V/E organizzati da
  questa stratificazione.
- *refinement:* [Sette configurazioni](./seven-configurations.md) —
  tavola di verità che specializza gli stessi assi.
- *refinement:* [Sette simboli canonici](./seven-symbols.md) —
  tassonomia dei glifi che specializza gli stessi assi.
- *specialisation:* [Igiene dell'articolazione](./articulation-hygiene.md) —
  disciplina di divieto di registro CVE-L6 al livello più alto.
- *operationalisation:* [Protocollo di audit](../audit-protocol.md) —
  esecutore di gate che combina la diagnostica tra i livelli.
