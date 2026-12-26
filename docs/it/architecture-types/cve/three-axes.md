---
sidebar_position: 2
title: "CVE — tre assi (C / V / E)"
description: "Costruttivo / Verificabile / Eseguibile: le tre dimensioni indipendenti le cui combinazioni producono la tassonomia a sette simboli CVE."
slug: "/it/docs/architecture-types/cve/three-axes"
locale: "it"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — tre assi (C / V / E) {#cve-three-axes-c-v-e}

## Auto-applicazione CVE del documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definizione (definisce i tre assi; non è un teorema
da dimostrare). La dimostrazione di indipendenza nel §4 è `[T]` Teorema
(esiste un testimone per ogni cella della tavola di verità).

Il quadro Costruttivo / Verificabile / Eseguibile regge o cade
sull'**indipendenza** dei suoi tre assi. Se uno qualsiasi degli assi
fosse derivabile da un altro, il quadro collasserebbe in una griglia
bidimensionale; i sette stati canonici collasserebbero di conseguenza a
quattro. L'indipendenza non è quindi estetica — è la proprietà
strutturale che rende portante il quadro.

Questa pagina documenta con precisione ciascun asse, fornisce esempi su
tutta la gamma presente/parziale/assente e dimostra l'indipendenza
esibendo artefatti per ogni combinazione significativa.

## 1. Asse 1 — Costruttivo (C) {#1-axis-1-constructive-c}

Un'asserzione è **costruttiva** quando esiste una procedura che produce
un testimone — un valore, un termine di prova, un oggetto computazionale
— che il linguaggio può manipolare come entità di prima classe.

### 1.1 Estensione della costruttività {#1-1-range-of-constructiveness}

| Modalità | Significato | Superficie Verum |
|----------|-------------|------------------|
| **Presente** | Costruttore realizzato; testimone computabile. | `fn id<T>(x: T) -> T { x }` — l'identità polimorfa è un costruttore. |
| **Parziale** | Costruttore formulato; il tipo del testimone esiste ma non è esibito alcun abitante. | `type Halts is (Program);` (nessun costruttore) |
| **Assente** | Nessun costruttore, nemmeno parziale; l'asserzione è puramente descrittiva. | «Questo problema è difficile.» |

### 1.2 Perché la costruttività è importante {#1-2-why-constructiveness-matters}

Un teorema dimostrato per riduzione all'assurdo classica senza esibire un
testimone è *vero* ma *non costruttivo*. In un contesto di verifica, la
distinzione ha conseguenze reali:

- Una prova costruttiva di `∃ x. P(x)` consente al programma di *usare*
  il testimone — estrarlo, distribuirlo, eseguirlo.
- Una prova non costruttiva comunica al programma che il testimone
  esiste, ma non offre alcun modo per ottenerlo.

Il modello di `verum extract` + estrazione dei programmi di Verum si
basa sulla costruttività (`verum extract` attualmente emette scaffold di
sorgente per singolo target — `.vr`, `.ml`, `.lean`, `.v` — a partire dagli
attributi `@extract` / `@extract_witness` / `@extract_contract` anziché
eseguire un'estrazione completa di termini di prova elaborati). Un Teorema
`[T]` con contenuto di prova esclusivamente classico rimane metateoretico
anziché ridursi a codice eseguibile.

### 1.3 Costruttività vs rilevanza della prova {#1-3-constructiveness-vs-proof-relevance}

La costruttività *non* coincide con la disciplina delle
proposizioni-come-tipi della rilevanza della prova. Una prova
proposizionalmente rilevante può comunque essere classica (usando LEM
internamente); una prova costruttiva può essere proposizionalmente
irrilevante (costruita in `Prop` anziché in `Set`/`Type`).

Verum mantiene entrambe le distinzioni in modo indipendente:

- La costruttività risiede sull'asse C.
- La rilevanza della prova risiede nella disciplina dei livelli di
  universo (`Type vs Prop`).

I due assi interagiscono al momento dell'estrazione: le prove
costruttive + rilevanti si estraggono in modo pulito; le prove non
costruttive + irrilevanti non si estraggono affatto. Si faccia
riferimento a
[verifica → estrazione dei programmi](../../verification/program-extraction.md)
per la matrice completa di estrazione.

## 2. Asse 2 — Verificabile (V) {#2-axis-2-verifiable-v}

Un'asserzione è **verificabile** quando esiste una procedura effettiva —
un type checker, un kernel, un replay di certificati di prova, una
procedura di decisione — che, dato un testimone candidato, decide se
soddisfi l'asserzione.

### 2.1 Estensione della verificabilità {#2-1-range-of-verifiability}

| Modalità | Significato | Superficie Verum |
|----------|-------------|------------------|
| **Presente** | Controllo algoritmico, in tempo limitato. | `Int { self > 0 }` — il motore di verifica automatizzato decide le istanze. |
| **Condizionale** | Effettiva solo sotto assunzioni dichiarate. | «Terminazione su input terminanti» — controllo condizionale. |
| **Esterna** | Controllo delegato a una base esterna fidata. | Postulato `[P]` che cita un teorema pubblicato. |
| **Assente** | Nessun controllo, nemmeno parziale. | Un'asserzione affermata senza procedura. |

### 2.2 La verificabilità è il substrato dell'audit {#2-2-verifiability-is-the-audit-substrate}

La verificabilità conta perché l'*audit* di un'asserzione dipende dalla
riesecuzione del verificatore. Un'asserzione costruttiva ma non
verificabile è *utile* (il testimone esiste) ma *non sottoponibile ad
audit* — nessuna terza parte può confermarla senza ri-derivare il
testimone.

Questo è il motivo per cui lo stato Teorema `[T]` di Verum richiede sia C
sia V: il teorema deve essere costruttivamente dimostrabile *e* la prova
deve essere ri-verificabile da una procedura — tipicamente il kernel
fidato che riesegue in replay un certificato di prova.

### 2.3 La gerarchia dei verificatori {#2-3-the-verifier-hierarchy}

La scala `VerifyStrategy` di Verum in `core.architecture.types` (nove
strategie strettamente ordinate; si veda
[verifica → verifica graduale](../../verification/gradual-verification.md)
per la scala grammaticale completa di `@verify(...)`) è precisamente una
gerarchia di V:

- `runtime` — la verificabilità è «l'asserzione viene eseguita a
  runtime»; la V più debole.
- `static` — controlli a livello di flusso di dati; solo a livello di
  tipo.
- `fast` — scarico automatizzato limitato.
- `formal` — scarico automatizzato completo; la V tipica per il codice
  distribuito.
- `proof` — prova tattica verificata dal kernel.
- `thorough` / `reliable` / `certified` / `synthesize` — V
  progressivamente più forti (con `certified` che aggiunge la
  materializzazione del certificato e la ri-verifica del kernel).

La *V più forte* di un'asserzione è la strategia più forte che la ammette.
Verum segnala la strategia più forte registrata per ciascun artefatto —
un'asserzione che ammette `formal` viene registrata come tale, non
silenziosamente declassata a `runtime`.

## 3. Asse 3 — Eseguibile (E) {#3-axis-3-executable-e}

Un'asserzione è **eseguibile** quando il costruttore si riduce a codice
macchina eseguibile — bytecode, nativo, kernel GPU — senza perdere la
proprietà affermata dall'asserzione.

### 3.0 I tre sensi di eseguibilità {#three-senses}

Il termine «eseguibile» nell'uso comune assume diversi sensi
operativamente distinti. Confonderli è una fonte tipica di giudizi poco
chiari che mascherano lo stato reale di un artefatto. L'asse CVE-E
poggia su **uno** di questi sensi e deve distinguerlo dai suoi vicini.
L'enum `ExecutabilitySense` di Verum
(`core.architecture.types.ExecutabilitySense`)
li espone tutti e tre; il pin di correttezza
`executability_sense_canonical_unique`
(`core/architecture/types.vr`)
impone che esattamente uno di essi (`StructuralReadiness`) ancori CVE-E.

| Senso | Significato operativo | Canonico per CVE-E? |
|-------|-----------------------|---------------------|
| **`StructuralReadiness`** | L'artefatto ammette una rappresentazione funzionante distribuibile in qualsiasi ambiente della classe dichiarata. La prontezza come **proprietà dell'artefatto**, non il fatto dell'esecuzione presente. | Sì — QUESTO È il contenuto dell'asse E. |
| **`CurrentExecution`** | L'artefatto è, in questo momento, in esecuzione in produzione: il programma esegue in produzione, la legge si applica in tribunale, il modello serve richieste. | Più forte; caratterizza la piena maturità L0 (Teorema `[T]` nel senso di [sette simboli](./seven-symbols.md)), ma NON è l'asse E. |
| **`PostFactumChronicle`** | Storia accumulata delle esecuzioni passate: log di esecuzione, traccia storica dell'artefatto. | Materiale per la cronaca di antifragilità (si vedano [panoramica §1.2 erosioni](./overview.md#three-erosions) e [cronaca delle revisioni architetturali](./architectural-revisions.md)), NON l'asse E. |

**Confusioni tipiche.** *«L'artefatto è eseguibile perché una volta è
stato eseguito»* (il terzo senso usurpa il primo); *«l'artefatto è
eseguibile perché in questo momento è in esecuzione»* (il secondo usurpa
il primo, sebbene il funzionamento attuale possa non implicare prontezza
strutturale per una nuova distribuzione); *«l'artefatto è eseguibile
perché in linea di principio potrebbe essere eseguito»* — senza conferma
della prontezza strutturale — è retorica priva di contenuto.

L'audit CVE dell'asse E verifica sempre il **primo** senso: in base alla
descrizione dell'artefatto è possibile costruire o distribuire una
rappresentazione funzionante in un ambiente idoneo senza ricorrere a
risorse esterne non verificabili. Questo significa «rappresentazione
funzionante» nella formulazione canonica.

La canonicità è portante: un Teorema `[T]` richiede **prontezza
strutturale**, non «attualmente in esecuzione» né «eseguito in passato».
Citare un'esecuzione passata come prova di E è il tipico punto d'ingresso
per la collisione di registro
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) — un
audit che legge «eseguibile» mentre l'artefatto non è ridistribuibile.

L'helper Verum `executability_sense_is_canonical_e` (che rispecchia il
metodo del kernel `verum_kernel::arch::ExecutabilitySense::is_canonical_e`) conferma che tra
i suoi tre costruttori solo `StructuralReadiness` è canonico per E:

| Costruttore              | `is_canonical_e()` |
|--------------------------|:-----------------:|
| `StructuralReadiness`    | `true`            |
| `CurrentExecution`       | `false`           |
| `PostFactumChronicle`    | `false`           |

```verum
// Lato Verum — dichiara esplicitamente il senso quando rileva
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 Estensione dell'eseguibilità {#3-1-range-of-executability}

| Modalità | Significato | Superficie Verum |
|----------|-------------|------------------|
| **Presente** | Il costruttore si estrae in un artefatto eseguibile che gira a velocità nativa (la soglia di parità). | Una funzione `@verify(formal)` con `@extract(verum)`. |
| **Banale** | L'eseguibilità non è in questione; l'asserzione è una definizione o un confine. | Dichiarazione `type X is …;`. |
| **Assente** | Il costruttore esiste nella metateoria ma non si riduce a codice eseguibile. | Molti teoremi della matematica classica le cui prove usano AC. |

### 3.2 L'eseguibilità porta la verifica in produzione {#3-2-executability-lands-verification}

L'eseguibilità è ciò che fa *atterrare la verifica in produzione*. Un
certificato di prova che non si riduce a codice eseguibile vive per
sempre nel corpus delle prove ma non influisce mai sul programma in
esecuzione. Verum predilige fortemente le prove positive su C, V ed E
perché sono quelle che vengono distribuite.

Questo è anche il motivo per cui la
[pipeline di estrazione dei programmi](../../verification/program-extraction.md)
di Verum è un sottosistema di prima classe anziché una funzionalità
accessoria: l'estrazione è progettata per rendere operativo l'asse E
(con `verum extract` che attualmente emette scaffold di sorgente per singolo
target `.vr`, `.ml`, `.lean` e `.v` a partire dagli attributi `@extract`,
mentre il lowering completo dei termini di prova elaborati resta separato).

### 3.3 Eseguibilità vs efficienza {#3-3-executability-vs-efficiency}

L'eseguibilità è binaria (il programma viene eseguito? sì/no).
L'efficienza è ortogonale — un programma lento è comunque E-positivo.
Verum traccia le prestazioni come preoccupazione separata attraverso i
gate [verifica → prestazioni](../../verification/performance.md).

## 4. Dimostrare l'indipendenza {#4-demonstrating-the-independence}

L'indipendenza dei tre assi è dimostrabile esibendo artefatti in ogni
combinazione interessante.

| C | V | E | Glifo | Esempio reale |
|---|---|---|-------|---------------|
| presente | presente | presente | `[T]` Teorema | Una funzione `@verify(certified)` con estrazione. |
| presente | banale | presente | `[D]` Definizione | `type DatabaseUrl is Text { … };`. |
| cond. | cond. | cond. | `[C]` Condizionale | Un risultato del kernel che vale solo su host POSIX. |
| presente | esterna | presente | `[P]` Postulato | Limite inferiore di Joux 2009, citato ma non internalizzato. |
| parziale | assente | assente | `[H]` Ipotesi | Un'idea progettuale non dimostrata con attributo `@plan(...)`. |
| assente | assente | assente | `[I]` Interpretazione | Stub di sola prosa in attesa di realizzazione. |
| presente | presente | assente | (raro) | Prova su carta e matita esposta nel corpus senza estrazione. |
| assente | presente | presente | (raro) | Un controllo computabile privo di testimone — es. un'asserzione a runtime. |
| presente | assente | presente | (raro) | Codice che gira ma privo di specifica — tipico «TODO: dimostrare più avanti». |

Le righe «raro» sono reali ma poco comuni. I sette glifi canonici
coprono le combinazioni produttive *comuni*; le combinazioni rare
esistono in pratica ma tipicamente migrano verso uno dei sette glifi
canonici entro il ciclo di vita del progetto.

Il semplice test di indipendenza: *esibire due artefatti che concordano
su due assi e divergono sul terzo.* Tutti e tre gli assi lo ammettono,
pertanto tutti e tre sono indipendenti.

## 5. Riferimenti incrociati {#5-cross-references}

Ciascun riferimento incrociato reca un **marcatore di relazione** in
corsivo:
*frame* (l'enunciato canonico che questa pagina specializza),
*specialisation* (un caso più specifico del contenuto di questa pagina),
*refinement* (aggiunge dettagli senza modificare l'ambito),
*instantiation* (applicazione concreta del contenuto di questa pagina),
*operationalisation* (meccanizza il contenuto di questa pagina), oppure
*pin* (test di invariante trasversale).

- *frame:* [Panoramica CVE](./overview.md) — la legge architetturale
  universale CVE, inclusa la
  [dichiarazione del substrato cognitivo](./overview.md#substrate-disclosure)
  e il [confine dell'ancoraggio formale](./overview.md#anchoring-disclosure).
- *specialisation:* [Sette configurazioni](./seven-configurations.md) —
  tavola di verità su C/V/E che produce sette celle produttive.
- *specialisation:* [Sette simboli canonici](./seven-symbols.md) —
  tassonomia dei glifi dagli assi C/V/E.
- *refinement:* [Sette livelli](./seven-layers.md) — l'applicazione
  stratificata dei medesimi tre assi.
- *refinement:* [Igiene dell'articolazione](./articulation-hygiene.md) —
  auto-applicazione CVE-L6 + anti-pattern della fascia CVE-AH.
- *frame:* [Cronaca delle revisioni architetturali](./architectural-revisions.md) —
  cronaca L4 che governa l'evoluzione degli assi stessi.
- *operationalisation:* [Primitiva Lifecycle](../primitives/lifecycle.md) —
  la primitiva ATS-V che trasporta i sette glifi.
- *operationalisation:* [Protocollo di audit](../audit-protocol.md) —
  terminazione attraverso lo scopo dichiarato `Purpose`
  (si veda [panoramica §4.3](./overview.md#purpose-disclosure)).
