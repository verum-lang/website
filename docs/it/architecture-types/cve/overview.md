---
sidebar_position: 1
title: "CVE — Costruttivo / Verificabile / Eseguibile"
description: "Il quadro universale di correttezza che Verum applica a ogni proposizione: tipi, teoremi, forme architetturali e prove."
slug: "/it/docs/architecture-types/cve"
locale: "it"
canonicalId: "architecture-types/cve/overview"
canonicalSha256: "17b08082fb368598"
---

# CVE — Costruttivo / Verificabile / Eseguibile {#cve-constructive-verifiable-executable}

## Auto-applicazione CVE del documento {#document-cve-declarations}

Questa pagina è essa stessa un artefatto CVE-L0 soggetto alla disciplina
che documenta. In base al [§4.3 terminazione dell'audit](#purpose-disclosure),
la pagina dichiara esplicitamente il proprio scopo e le proprie soglie affinché
il proprio audit termini:

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical statement of the CVE architectural law",
        k_min: CveThresholdK.FullWitness,        // ogni concetto definito esplicitamente
        v_min: CveThresholdV.NamedCertification, // supera i gate di build e validazione del sito web
        e_min: CveThresholdE.StructurallyReady,  // la pagina è pronta per la lettura e il deploy sul sito web
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[P]` Postulato della legge architetturale CVE
(questa pagina **enuncia** la legge; la legge è **applicata** dalle
pagine a valle e resa operativa dalla
[fascia CVE-AH](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)).

CVE — **C**ostruttivo / **V**erificabile / **E**seguibile (dall'inglese
*Constructive / Verifiable / Executable*) — è il quadro universale di
correttezza che Verum applica a ogni proposizione che il sistema può esprimere.
Non è una funzionalità specifica di Verum; è una *metadisciplina* che il
linguaggio importa, applica ricorsivamente a se stesso e usa per rendere
il confine di fiducia di ogni artefatto in un'unica forma leggibile dalle
macchine.

L'intuizione di fondo è la seguente: per qualsiasi affermazione degna di
essere fatta vale la pena porsi tre domande.

1. **Esiste un costruttore?** — esiste una procedura che produce
   un'istanza di ciò che viene affermato (un testimone, un termine di
   prova, un valore)?
2. **Esiste un controllo?** — esiste una procedura effettiva che,
   dato un candidato, decide se sia effettivamente un'istanza?
3. **È eseguibile?** — il costruttore si riduce a codice macchina
   eseguibile, oppure resta un artefatto su carta e matita?

Le tre domande formano assi ortogonali. Combinazioni diverse producono
stati qualitativamente differenti, catturati dai
[sette simboli canonici CVE](./seven-symbols.md).

## 1. Perché un quadro universale? {#1-why-a-universal-frame}

I team di ingegneria usano abitualmente una terminologia informale — «questa
è una bozza», «lo verificheremo più avanti», «funziona ma non è dimostrato»,
«è uno stub» — senza una mappatura precisa dalla prosa a uno stato
verificabile automaticamente. Il costo di questa vaghezza si accumula:

- Una funzione «bozza» può essere richiamata dal codice di produzione senza
  che nessuno noti la catena di dipendenza.
- Un teorema «stub» può costituire il fondamento di un'asserzione di audit
  senza che nessuno si accorga che l'audit si riduce a un riferimento circolare.
- Un tipo «deprecato» può essere referenziato da un confine «verificato»
  senza produrre una diagnostica evidente: il verificatore vede il tipo,
  non vede la deprecazione e convalida l'asserzione.

CVE elimina questa vaghezza assegnando a ogni artefatto un unico stato
canonico tratto da un vocabolario finito ed esaustivo. Non esiste il
«quasi verificato» o il «quasi un teorema». Ogni artefatto si trova in
esattamente una configurazione CVE, espressa da esattamente un glifo CVE,
e tale glifo fa parte dell'interfaccia esternamente osservabile dell'artefatto.

### 1.1 L'ingegneria della conoscenza come oggetto {#knowledge-engineering}

CVE riguarda una classe di artefatti più ampia di qualsiasi singola
disciplina: teorie e teoremi matematici, modelli fisici e previsioni,
sistemi software e specifiche, reti neurali e il loro addestramento,
atti giuridici e la loro applicazione, standard e protocolli, corsi e
curricula, strutture organizzative e **qualsiasi altro artefatto in cui
la conoscenza viene espressa per l'uso**. La classe è aperta: man mano
che emergono nuove discipline — diritto programmabile, scienza verificabile
meccanicamente, ecosistemi di agenti autonomi, infrastrutture di durabilità
civilizzazionale — ciascuna richiede la medesima disciplina architetturale.
CVE è la legge architetturale universale applicabile a tutte.

### 1.2 Le tre erosioni a cui un sistema di conoscenza deve sopravvivere {#three-erosions}

Ogni sistema di conoscenza a livello CVE-L5 (livello di corpus) il cui
scopo dichiarato includa una durata superiore a una generazione subisce
tre classi di erosione. Il quadro CVE a livello CVE-L4 difende
simultaneamente da tutte e tre quando viene applicato da CVE-L0 a CVE-L6:

1. **Erosione lessicale.** I termini slittano di significato. Ciò che si
   legge con precisione al momento della stesura diventa ambiguo,
   polivalente o inapplicabile decenni dopo. Questo colpisce i teoremi
   matematici (cambiamenti nelle convenzioni metamatematiche), gli atti
   giuridici (evoluzione della dottrina giuridica), le interfacce software
   (incompatibilità di versione), i modelli scientifici (cambiamenti di
   paradigma).

2. **Erosione strumentale.** Sistemi di verifica, modelli computazionali,
   strumenti di misura e linguaggi di programmazione si susseguono nel
   tempo. Una prova in un sistema, quando la toolchain cambia, richiede
   una nuova derivazione. Un programma compilato per un formato richiede
   un porting; una misura effettuata con uno strumento richiede una
   ricalibrazione sulla generazione successiva. Un sistema di conoscenza
   vincolato a implementazioni specifiche diverge dal proprio ambiente di
   esecuzione.

3. **Erosione di registro.** Senza un criterio esplicito, il confine tra
   asserzione formale, principio metodologico, osservazione descrittiva
   e gesto retorico sfuma. Il sistema di conoscenza si riempie di asserzioni
   il cui stato è indistinguibile: che cosa è verificabile, che cosa è
   preso per fede, che cosa è eseguibile, che cosa è mero accompagnamento
   retorico?

La chiusura sui tre assi di CVE — testimone costruttivo (difende dalle
affermazioni infondate), controllo verificabile (difende dalle affermazioni
imperscrutabili), rappresentazione eseguibile (difende dalle affermazioni
puramente verbali) — sconfigge simultaneamente tutte e tre le erosioni.
Ogni corpus CVE-L5 costruito chiuso rispetto a CVE sopravvive a
generazioni di cambiamenti di strumenti; ogni corpus CVE-L5 non chiuso
rispetto a CVE viene dissolto dall'erosione a un tasso proporzionale agli
assi mancanti.

### 1.3 Il principio in una frase {#cve-principle}

Ogni artefatto di conoscenza $A$ — teorema, modello teorico, programma,
legge, protocollo, architettura di rete neurale, simulazione, specifica,
programma educativo, struttura organizzativa — deve soddisfare
simultaneamente tre assi:

1. **Costruttività (C).** $A$ possiede un testimone costruttivo esplicito:
   un oggetto concreto che realizza $A$, oppure una procedura formale che
   produce tale oggetto.
2. **Verificabilità (V).** $A$ possiede un controllo formale delle sue
   proprietà dichiarate, eseguibile meccanicamente — sia esso una prova
   in un sistema di verifica, una batteria di test con copertura dichiarata,
   la conformità formale a un contratto o il superamento di un protocollo
   di certificazione stipulato.
3. **Eseguibilità (E).** $A$ possiede una rappresentazione funzionante
   nel senso della **prontezza strutturale per l'esecuzione**: un programma
   distribuibile in un ambiente idoneo; un funtore che agisce tra categorie;
   un protocollo distribuibile tra parti; un'istruzione per un esecutore;
   una legge con una procedura di applicazione; un modello addestrato pronto
   ad accettare input; uno scenario di simulazione. La prontezza come
   proprietà dell'artefatto, distinta dal fatto dell'esecuzione presente e
   dalla cronaca a posteriori dell'esecuzione passata — si vedano i
   [tre sensi di E](./three-axes.md#three-senses).

La violazione di uno qualsiasi degli assi **rispetto allo scopo dichiarato
dell'artefatto** (si veda [terminazione dell'audit](#purpose-disclosure))
qualifica $A$ come difettoso e attiva una di tre azioni: integrazione
del componente mancante, declassamento dello stato o eliminazione. CVE è
**architetturale**, non specifico di una materia: non è derivato
dall'interno di un singolo dominio, ma è **scelto** come legge di
costruzione. La giustificazione è operativa: quando applicato con coerenza,
CVE protegge qualsiasi sistema di conoscenza dalle tre erosioni del §1.2,
garantisce compatibilità con l'evoluzione della toolchain e sostiene la
durabilità nel tempo.

CVE è **una** possibile legge architetturale dell'ingegneria della
conoscenza, non l'unica concepibile. Tripartizioni alternative sono
immaginabili e possono risultare razionali sotto obiettivi diversi. Il
vantaggio di CVE è la chiusura operativa su tre assi scelti in modo da
coprire l'intero ciclo, dalla costruzione dell'artefatto alla sua
verifica fino al suo uso eseguibile. Adottare CVE significa adottarlo per
queste proprietà, non come dogma. Dichiarare il substrato cognitivo
(si veda il §4.1 più avanti) fa parte di questa onestà operativa.

## 2. I tre assi in dettaglio {#2-the-three-axes-in-detail}

### 2.1 Costruttivo (C) {#2-1-constructive-c}

Un'affermazione è **costruttiva** quando esiste una procedura che produce
un'istanza — un valore, un termine di prova, un testimone — che il sistema
può manipolare come oggetto di prima classe.

| Modalità | Significato | Esempio |
|---|---|---|
| **Presente** | Un costruttore è realizzato nel linguaggio; il testimone è computabile. | `fn id<T>(x: T) -> T { x }` — un costruttore per l'identità polimorfa. |
| **Parziale** | Un costruttore è *formulato* ma non realizzato; il tipo del testimone esiste ma non è esibito alcun abitante. | `type Halts is (Program);` dichiarato senza un produttore di testimoni costruttivo. |
| **Assente** | Nessun costruttore, nemmeno parziale; l'affermazione è puramente descrittiva. | «X è un problema difficile.» |

La costruttività non è binaria; è la capacità di *consegnare a qualcuno*
un'istanza. Un teorema dimostrato per riduzione all'assurdo classica
senza costruzione del testimone è *meno* costruttivo di uno dimostrato
esibendo il testimone — anche se entrambi sono ugualmente veri.

### 2.2 Verificabile (V) {#2-2-verifiable-v}

Un'affermazione è **verificabile** quando esiste una procedura effettiva
(procedura di decisione, type checker, ri-verificatore del kernel o
replay di certificati di prova) che, dato un testimone candidato, decide
se soddisfi l'affermazione.

| Modalità | Significato | Esempio |
|---|---|---|
| **Presente** | Il sistema dispone di un controllo algoritmico che termina in tempo limitato. | Tipo di raffinamento `Int { self > 0 }` — il motore di verifica formale decide le istanze. |
| **Condizionale** | Il controllo è effettivo solo sotto assunzioni dichiarate. | «Terminazione sugli input terminanti» — verificabile solo se la terminazione è data. |
| **Assente** | Nessun controllo, nemmeno parziale; l'affermazione è asserita senza procedura. | Un Postulato `[P]` citato da un corpus esterno (V interno assente, delegato esternamente). |

La verificabilità è il *substrato dell'audit*. Un'affermazione costruttiva
ma non verificabile può comunque essere utile (il testimone esiste), ma
nessuna terza parte può confermarla senza ri-derivare il testimone da zero.

### 2.3 Eseguibile (E) {#2-3-executable-e}

Un'affermazione è **eseguibile** quando il costruttore si riduce a codice
eseguibile su una macchina target — bytecode, nativo, kernel GPU — senza
perdere la proprietà asserita dall'affermazione.

| Modalità | Significato | Esempio |
|---|---|---|
| **Presente** | Il costruttore si estrae in un programma o binario eseguibile a velocità nativa (la soglia di parità). | Una funzione `@verify(formal)` con `@extract(verum)`. |
| **Banale** | L'eseguibilità non è in questione; l'affermazione è una definizione o un marcatore di confine. | Una dichiarazione `type X is …;`. |
| **Assente** | Il costruttore esiste nella metateoria ma non si riduce a codice eseguibile. | Molti teoremi della matematica classica le cui prove usano AC. |

L'eseguibilità è ciò che fa sì che la verifica *arrivi* in produzione.
Verum predilige fortemente le prove positive su C, V ed E perché sono
quelle che producono codice distribuibile; il ragionamento puramente
classico è consentito ma esplicitamente marcato.

## 3. L'ortogonalità dei tre assi {#3-the-orthogonality-of-the-three-axes}

I tre assi sono *indipendenti*. Ogni combinazione di presente / assente
tra i tre costituisce uno stato significativo, e i
[sette simboli canonici CVE](./seven-symbols.md) coprono esattamente le
combinazioni che emergono nella pratica. Alcune celle illustrative:

| C | V | E | Glifo | Nome dello stato |
|---|---|---|---|---|
| presente | presente | presente | `[T]` | **Teorema** — chiusura completa; l'affermazione più forte che Verum possa esprimere. |
| presente | banale | presente | `[D]` | **Definizione** — un confine fissato per stipulazione; nulla da dimostrare. |
| cond. | cond. | cond. | `[C]` | **Condizionale** — dimostrato sotto le ipotesi elencate. |
| presente | est. | presente | `[P]` | **Postulato** — accettato tramite citazione esterna. |
| parziale | assente | assente | `[H]` | **Ipotesi** — speculativa, con un piano di maturazione. |
| assente | assente | assente | `[I]` | **Interpretazione** — solo descrittiva; stato transitorio. |
| n/d | n/d | n/d | `[✗]` | **Ritrattato** — ritirato, conservato a verbale. |

La tabella completa con l'interpretazione di ogni cella si trova in
[Sette configurazioni](./seven-configurations.md).

## 4. CVE si applica ricorsivamente — a se stesso {#4-cve-applies-recursively-to-itself}

CVE è *auto-applicabile*. Il quadro CVE è esso stesso una proposizione
su cui il quadro pone le medesime tre domande:

- Il quadro è **costruttivo**? Sì — i sette simboli sono realizzati come
  varianti di un tipo Verum `type Lifecycle is …`; la tabella delle
  configurazioni è realizzata come `seven_configurations_closure_witness`.
- Il quadro è **verificabile**? Sì — il manifesto lato kernel dei simboli
  CVE e i test incrociati di fissaggio verificano la parità delle varianti
  rispetto alla superficie sorgente Verum.
- Il quadro è **eseguibile**? Sì — ogni gate di audit che consuma gli
  stati CVE è un sottocomando eseguibile di `verum audit`.

Questa ricorsione non è decorativa. È la disciplina **L6 di igiene
dell'articolazione**: un quadro che non riesce ad articolare se stesso
nel proprio vocabolario è, per costruzione, più debole degli artefatti
che pretende di classificare. CVE sopravvive all'auto-applicazione.

### 4.1 Dichiarazione del substrato cognitivo {#substrate-disclosure}

CVE opera sotto una specifica modalità cognitiva — il substrato
**analitico-decomposizionale**. La decomposizione CVE si basa su un modo
concreto di leggere un artefatto di conoscenza: l'unità di $A$ viene
scomposta in tre proiezioni distinguibili (C, V, E) e la sua maturità
si legge come il soddisfacimento simultaneo di tutte e tre. Le operazioni
sono: differenziare le proiezioni, verificare ciascuna separatamente,
assemblare il verdetto. Questo è il substrato cognitivo operativo del
principio.

La modalità analitico-decomposizionale **non è l'unico** modo di lavorare
con artefatti di conoscenza. Esistono substrati alternativi: le modalità
**olistico-relazionali** valutano un artefatto come nodo non scomponibile
in una rete di relazioni (ad esempio, la vitalità di un insieme artigianale,
la maturità di una rete professionale, la durabilità di una tradizione
attraverso la riproduzione multigenerazionale); le modalità **incentrate
sull'azione** trattano l'azione stessa come l'artefatto (maestria
artigianale, discipline performative); le modalità **a trasmissione
tradizionale** collocano l'identità nella riproduzione multigenerazionale.

L'igiene operativa richiede che il quadro **conosca la propria modalità**
e non si mascheri da apparato universale-neutrale. CVE non sussume
questi substrati; afferma soltanto che la sua decomposizione è
operativamente produttiva e applicabile a **ogni artefatto che ammetta
un'articolazione esplicita**. Gli artefatti che esistono in una modalità
di non-articolabilità di principio (l'esperienza vivente di un maestro,
uno stile idiosincratico, un senso fine della situazione) non sono
coperti dall'audit CVE — questo è un confine esplicito di applicabilità,
la distinzione tra [zona CVE e fuori zona CVE](#cve-zone).

I substrati alternativi restano compatibili con CVE sotto una marcatura
esplicita dei confini: laddove i loro oggetti intersecano il contorno
articolabile, si applica CVE; oltre tale limite, governano i loro criteri
di maturità. Compatibilità, non concessione.

| Substrato | Modalità operativa | Quando si applica la zona CVE |
|---|---|---|
| **`AnalyticDecompositional`** | L'artefatto si scompone nelle proiezioni K/V/E, ciascuna valutata separatamente, e il verdetto viene assemblato. | Predefinito per `@arch_module(...)`; il substrato canonico di CVE. |
| **`HolisticRelational`** | L'artefatto è valutato come nodo non scomponibile in una rete di relazioni. | Tradizione vivente, maturità di reti professionali, insieme storico — CVE cattura solo il *contorno articolabile trasmissibile*. |
| **`ActionCentric`** | L'azione È l'artefatto (maestria artigianale, discipline performative). | CVE cattura il protocollo + i marcatori misurabili; la maestria non articolabile rimane fuori dalla zona CVE. |
| **`TraditionTransmitting`** | L'identità dell'artefatto risiede nella riproduzione multigenerazionale. | CVE cattura gli invarianti articolabili della linea di trasmissione. |

L'enum `CognitiveSubstrate` lato Verum
(`core/architecture/types.vr::CognitiveSubstrate`) espone tutti e
quattro i valori. Nei cog `[T]` in modalità rigorosa, l'omissione di una
dichiarazione esplicita del substrato attiva
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038):
operativamente indistinguibile da una pretesa vacua di universalità.

#### Zona CVE e fuori zona CVE {#cve-zone}

CVE cattura il **contorno articolabile trasmissibile** di ogni artefatto
— la parte che sopravvive al cambio di esecutore senza perdita di identità.
Esistono aspetti della maestria che non sono trasmissibili tramite
istruzioni e nascono solo attraverso il lavoro individuale: l'estetica di
un artigiano, una soluzione originale in una situazione inedita, una mano
riconoscibile. Questi **non** sono un guscio esterno avvolto attorno a un
nucleo formalizzabile e **non** sono un'essenza extra-formale della pratica
— sono un **oggetto distinto** con cui CVE, per costruzione, non opera,
così come con qualsiasi fenomeno non regolarmente individuale. La loro
presenza è legittima; semplicemente non ricadono nella zona CVE del
contorno trasmissibile e non sono soggetti ad audit CVE. Una pratica matura
**distingue chiaramente** ciò che di sé viene trasmesso (zona CVE) e ciò
che nasce nel lavoro individuale del maestro (fuori dalla zona CVE), e
non confonde i registri.

La critica CVE alle modalità *ingenue* incentrate sull'azione o sulla
tradizione colpisce violazioni di registro L6 non affrontate: appelli
«all'intuizione individuale del maestro», «all'esperienza intrasmissibile»,
«a qualità accessibili solo agli iniziati» — questi violano l'asse C
(nessuna procedura trasmissibile) e l'asse V (nessun criterio verificabile).
Una pratica matura incentrata sull'azione elimina questi appelli tramite
protocolli espliciti, marcatori misurabili e procedure di certificazione.
Ciò non rende la pratica meno «profonda» — la rende **verificabilmente
trasmissibile**.

### 4.2 Confine di ancoraggio formale {#anchoring-disclosure}

> **Dichiarazioni di sezione.** `FormalAnchoring`:
> `CurryHowardLawvere` — questa sezione È la formulazione canonica
> dell'ancoraggio CHL. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Definizione (l'ancoraggio
> CHL è definito qui; non è un teorema da dimostrare).

Nella tradizione dei fondamenti matematici la chiusura sui tre assi di
CVE possiede un **ancoraggio formale** sviluppato — la triade
**Curry-Howard-Lawvere** (CHL):

| Asse CVE | Registro | Corrispondenza formale |
|---|---|---|
| **C** — Costruttività | teoria dei tipi | programmi come termini (interpretazione BHK: una proposizione è un tipo, una prova è un termine) |
| **V** — Verificabilità | logica formale | proposizioni come tipi (Curry-Howard) |
| **E** — Eseguibilità | teoria delle categorie | funtori come trasformazioni (semantica categoriale di Lawvere) |

**Corrispondenza di Curry-Howard** (CVE-L4): esiste una biiezione
$\Phi : \mathrm{Proof}(P) \xrightarrow{\sim} \mathrm{Term}(P)$
tra le prove in deduzione naturale della proposizione $P$ e i termini di
tipo $P$ nel lambda-calcolo semplicemente tipato, e analogamente per
teorie dei tipi più ricche. Nei sistemi a tipi dipendenti (Idris, Lean 4,
Agda, Coq) la corrispondenza è operativa: il type-checking implementa la
verifica formale attraverso questa biiezione.

**Semantica categoriale di Lawvere** (CVE-L4): per ciascun sistema logico
$\mathcal{L}$ esiste una categoria $\mathsf{Syn}(\mathcal{L})$ in cui
la derivabilità $\Gamma \vdash \varphi$ corrisponde all'esistenza di
morfismi $\Gamma \to \varphi$. Un funtore
$F : \mathsf{Syn}(\mathcal{L}_1) \to \mathsf{Syn}(\mathcal{L}_2)$
trasporta canonicamente le derivazioni tra sistemi.

**Fondamenti univalenti (Voevodsky)** (CVE-L4): nella teoria omotopica
dei tipi l'assioma di univalenza $(A \simeq B) \simeq (A = B)$
identifica tipi equivalenti con tipi uguali. Sotto questa
identificazione, proposizioni, prove e programmi diventano tre proiezioni
di un unico oggetto; la compatibilità strutturale dei tre registri CVE
è garantita dall'univalenza.

CHL è l'ancoraggio **eponimo e più sviluppato**. **Non** è l'unico
valido. Altri domini possiedono i propri tri-registri a vari stadi di
formalizzazione. L'enum `FormalAnchoring` di Verum lo rende esplicito:

| Ancoraggio | Tri-registro | Stadio di formalizzazione |
|---|---|---|
| **`CurryHowardLawvere`** | logica ↔ tipi ↔ categorie | Più sviluppato; canonico per matematica/ingegneria del software |
| **`AutomataTheory`** | grammatiche ↔ automi ↔ linguaggi | Maturo, formalizzabile |
| **`ControlTheory`** | equazioni di stato ↔ funzioni di trasferimento ↔ realizzazioni | Maturo in contesti classici |
| **`DistributedProtocols`** | specifiche ↔ modelli di esecuzione ↔ tracce osservabili | Ricerca attiva |
| **`FunctionalSystems`** | sintesi afferente ↔ programma d'azione ↔ accettore di risultato | Biologia comportamentale, fisiologia cognitiva |
| **`InstitutionalDesign`** | struttura normativa ↔ procedura di decisione ↔ pratiche stabilizzate | Istituzioni sociali |
| **`CustomAnchoring(name)`** | registrato dall'utente | Catalogo aperto |

CHL è l'eponimo, **non** l'unico ancoraggio valido. CVE si applica in
due regimi: **CVE metodologico** (prima dell'ancoraggio formale in un
dominio) e **CVE formale-ancorato** (dopo). Un cog Teorema `[T]` sotto
una fondazione non-CHL (`CustomFoundation`) privo di un `FormalAnchoring`
dichiarato (`core/architecture/types.vr::FormalAnchoring`) attiva
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` in modalità rigorosa, `Warning` altrimenti; predicato
`check_anchoring_overextension` in
`crates/verum_kernel/src/arch_anti_pattern.rs`): l'artefatto eredita
silenziosamente una semantica CHL che non soddisfa.

L'ancoraggio formale **non** afferma che CVE si applichi solo dove CHL è
direttamente derivabile. Il principio CVE si applica **prima** e **dopo**
aver stabilito un ancoraggio formale completo in un dominio. *Prima* —
come disciplina metodologica con criteri C/V/E specifici del dominio.
*Dopo* — come teorema formale sulla chiusura tripla, con garanzie di
invarianza rispetto alla toolchain analoghe all'invarianza di Yoneda
nella matematica categoriale. Distinguere i due regimi è essenziale: il
paradigma CHL non va estrapolato su domini in cui la corrispondente
formalizzazione non è ancora stata costruita.

### 4.3 Terminazione dell'audit tramite Purpose dichiarato {#purpose-disclosure}

Un audit CVE ingenuo non possiede un criterio di terminazione incorporato:
ogni ispezione potrebbe rivelare un affinamento e l'audit scivola verso
una rifinitura infinita. La regola di decisione (integrare / declassare /
eliminare; si veda [sette-configurazioni §10](./seven-configurations.md#deciding-rule))
risponde a *che cosa fare con un artefatto difettoso*, ma non a *quando
l'audit è completo*. Senza un criterio esplicito di terminazione l'audit
cicla all'infinito — ogni ispezione trova un affinamento, l'artefatto
«migliora» ma non si chiude mai come maturo, e le risorse di audit si
consumano in una rifinitura perenne. Questa è una forma di decadimento
silenzioso: l'audit sembra funzionare, ma non termina mai.

L'audit si chiude rispetto allo **scopo dichiarato** (`Purpose`) di
ciascun artefatto: il ruolo per cui è costruito, con soglie esplicite su
ciascuno dei tre assi. La dichiarazione viene fissata **prima** che il
lavoro inizi:

- quale **livello dell'asse C** è sufficiente (testimone costruttivo
  completo / schema di costruzione con parametri tipizzati /
  implementazione di riferimento in un dominio limitato);
- quale **profondità dell'asse V** è richiesta (verifica formale completa /
  typecheck più batteria di test con copertura dichiarata / superamento
  di una certificazione nominata);
- quale **forma dell'asse E** deve essere raggiunta (prontezza strutturale
  per il deploy in qualsiasi ambiente della classe dichiarata / prontezza
  in uno specifico ambiente / rappresentazione funtoriale in una sola
  categoria).

Il record `Purpose` lato Verum e gli enum di soglia
(`CveThresholdK`, `CveThresholdV`, `CveThresholdE`) in
`core/architecture/types.vr` (rispecchiati in
`crates/verum_kernel/src/arch.rs`) enumerano i livelli per asse:

```verum
public type Purpose is {
    role: Text,
    k_min: CveThresholdK,  // FullWitness | TypedSchema | ReferenceImplBounded
    v_min: CveThresholdV,  // FullFormalProof | TypecheckPlusTests | NamedCertification
    e_min: CveThresholdE,  // StructurallyReady | DeployedInOneEnv | FunctorialOnly
};
```

Quando la configurazione soddisfa le soglie, l'audit si chiude —
**non viene intrapresa alcuna ulteriore azione**, l'artefatto è valido per
il ruolo dichiarato. Senza uno scopo dichiarato,
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
(predicato `check_boundless_audit` in
`crates/verum_kernel/src/arch_anti_pattern.rs`) scatta con severità `Error`
su qualsiasi cog `strict: true`: l'audit diventa critica perenne invece
di una procedura che termina.

La terminazione tramite scopo dichiarato non è un rilassamento del
rigore — è la distinzione portante tra **audit orientato allo scopo** e
**rifinitura infinita** che, per i sistemi Turing-completi, è vietata dal
teorema di Rice e, per i modelli addestrati, è vietata dalla naturale
opacità dei pesi ad alta dimensionalità.

#### Quattro funzioni di ogni ciclo di audit {#four-functions-of-every-audit-round}

Ogni ciclo completo di audit esegue quattro funzioni operativamente
distinte:

1. **Differenziazione** — determinare su quale asse l'artefatto è chiuso
   e su quale non lo è.
2. **Orientamento all'obiettivo** — confrontare la configurazione
   osservata con le soglie dichiarate.
3. **Traduzione** — convertire i difetti osservati in una delle tre
   azioni decisionali:
   [integrare, declassare, eliminare](./seven-configurations.md#deciding-rule).
4. **Terminazione** — emettere «audit completo» oppure «necessario un
   ulteriore ciclo» in base al confronto.

Le prime tre operano a ogni ciclo; la quarta determina se esista un ciclo
successivo. Senza una funzione esplicita di terminazione le prime tre
girano a vuoto. Un audit CVE che non giunge a «completo» oppure
«incompleto, è richiesta la seguente azione» non è un audit ma **critica
perenne**.

#### La quarta risoluzione — preservare invariato {#the-fourth-resolution-preserve-unchanged}

La regola di decisione (rispecchiata in
[sette-configurazioni](./seven-configurations.md#deciding-rule))
applica le tre azioni quando la configurazione **non raggiunge** le
soglie dichiarate. Quando la configurazione **le raggiunge**, nessuna
delle tre azioni si applica: l'artefatto viene preservato nella sua forma
attuale e l'audit si chiude. Questa quarta risoluzione — **preservazione
senza modifiche** — è l'esito normale di un audit riuscito; non è elencata
come azione separata perché è la *non-applicazione* delle tre, non una
quarta alternativa.

### 4.4 Stabilità rispetto all'evoluzione degli strumenti {#tool-stability}

CVE sopravvive a generazioni di cambiamenti negli strumenti grazie a tre
salvaguardie sovrapposte:

1. **Invarianza strumentale per asse.**
   - **L'asse C** non è legato ad alcun paradigma costruttivo specifico.
     BHK, la teoria dei tipi di Martin-Löf, la teoria cubica dei tipi,
     qualsiasi futuro paradigma costruttivo — tutti soddisfano il
     requisito di un testimone costruttivo esplicito.
   - **L'asse V** non è legato a uno specifico sistema di verifica.
     Lean, Coq, Agda, Isabelle, framework di test, procedure di
     certificazione o i loro successori forniscono tutti verificabilità
     meccanica.
   - **L'asse E** non è legato a uno specifico modello computazionale.
     Macchina di Turing, lambda-calcolo, programmi strutturati
     monadicamente, computazione omotopica, architetture neurali,
     protocolli distribuibili, statuti — ciascuno fornisce una
     rappresentazione eseguibile nel proprio dominio.

   Quando la toolchain cambia, CVE **si ri-ancora** sui nuovi strumenti.
   Il principio architetturale non è legato a implementazioni specifiche.

2. **Invarianza di Yoneda delle definizioni universali.** I concetti
   definiti tramite proprietà universali si trasportano canonicamente tra
   categorie — questa è la seconda salvaguardia. Rinominare l'apparato
   categoriale non fa perdere il significato delle caratterizzazioni
   universali.

3. **Meta-assicurazione per stratificazione.** A livello CVE-L1
   (metalinguaggio) ogni spazio di sistemi formali sufficientemente ricco
   da codificare l'aritmetica ricorsiva primitiva si stratifica per forza
   di formalizzazione: sistemi effettivi, fondazioni di sufficiente
   completezza, classificatori, classificatori massimali, un'ipotetica
   classe assoluta. I teoremi di impossibilità esistenti (Gödel, Tarski,
   Lawvere e le loro generalizzazioni) dimostrano: la classe assoluta
   superiore è vuota. Questa invarianza di strato sopravvive ai cambiamenti
   dei formalismi concreti — cambia soltanto il sistema all'interno di uno
   strato.

L'effetto composito delle tre salvaguardie è che un corpus costruito
chiuso rispetto a CVE sopravvive a generazioni di cambiamenti di toolchain
senza perdita di contenuto. Un corpus **non** costruito chiuso rispetto a
CVE non sopravvive all'evoluzione strumentale; uno costruito chiuso
rispetto a CVE sì. Questa è la ragione portante per scegliere CVE come
principio architetturale.

## 5. CVE e i sette livelli {#5-cve-and-the-seven-layers}

CVE è stratificato. Le stesse tre domande producono risposte diverse
quando vengono poste a livello *oggetto* rispetto al *meta*-livello o al
*meta-meta*-livello. Verum adotta una stratificazione a sette livelli:

| Livello | Soggetto | Esempio di domanda |
|---|---|---|
| **L0** | L'oggetto — codice, valore, enunciato del teorema | «`add(2, 3) = 5` è C-V-E?» |
| **L1** | La prova — il termine di prova o certificato | «La prova di `add(2, 3) = 5` è C-V-E?» |
| **L2** | Il metodo di prova — la tattica / strategia / motore di verifica | «La *tattica* usata è C-V-E?» |
| **L3** | La fondazione del metodo di prova — la metateoria | «ZFC + 2-inacc è C-V-E?» |
| **L4** | La forma architetturale che porta la prova | «La `Shape` del cog è C-V-E?» |
| **L5** | La comunicazione della prova a un lettore | «Il report di audit è C-V-E?» |
| **L6** | Il quadro stesso — CVE applicato a CVE | «CVE è C-V-E?» |

Ciascun gate di audit mira a un livello specifico, e `verum audit --bundle`
registra gli esiti correnti dell'esecuzione dei gate sotto un nuovo ID di
esecuzione (`l4_load_bearing: false`, `proof_status: "no_bound_proof_evidence"`).
Soddisfare un obbligo a un determinato livello richiede l'evidenza esatta
per quel livello anziché inferirla da un riepilogo del bundle.

La trattazione completa si trova in [Sette livelli](./seven-layers.md).
Una trattazione complementare dei **divieti di registro L6** — le
specifiche trappole antifilosofiche che L6 vieta — è in
[Igiene dell'articolazione](./articulation-hygiene.md).

## 6. Perché questo conta nella code review {#6-why-this-matters-in-code-review}

Supponiamo di stare revisionando una PR. La PR aggiunge una funzione che
chiama un modulo marcato `Lifecycle.Hypothesis(ConfidenceLevel.High)`.
Il revisore pone tre domande CVE:

- C: l'ipotesi possiede un costruttore? — di solito no, ed è proprio ciò
  che la rende un'ipotesi.
- V: esiste un controllo? — di solito no.
- E: viene eseguita? — di solito no.

La PR sta quindi citando `[H]` da un contesto che il tipo della funzione
dichiara essere almeno `[C]`.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) di
ATS-V riconosce staticamente questo pattern e rifiuta la build. Il
revisore non ha bisogno di *ricordare* che `Hypothesis` è inferiore a
`Conditional` nel poset del ciclo di vita; la fase architetturale lo
gestisce automaticamente.

Questo è il beneficio pratico di CVE: ogni domanda di code review che in
precedenza richiedeva conoscenza tribale diventa una diagnostica RFC
stabile con un unico nome canonico.

## 7. CVE non è specifico di Verum {#7-cve-is-not-verum-specific}

I tre assi C / V / E sono una *metadisciplina*. Si applicano a:

- **Matematica** — una dimostrazione costruttiva di un teorema classico
  è C-positiva; una dimostrazione di esistenza non costruttiva è C-assente.
- **Ingegneria del software** — un commento «TODO» è C-assente /
  V-assente / E-assente (`[I]` canonico); un test basato su proprietà che
  supera 1000 input casuali è C-parziale / V-parziale / E-positivo.
- **Documentazione** — un postulato accettato supportato da una citazione
  esterna è C-presente / V-esterno / E-presente (`[P]` canonico).
- **Progettazione architetturale** — un diagramma disegnato a mano è
  C-parziale / V-assente / E-assente; un'annotazione `Shape` di ATS-V è
  C-positiva / V-positiva (il verificatore architetturale è la procedura
  di decisione) / E-banale (le definizioni non vengono eseguite).

Il contributo di Verum non è il quadro — il quadro è più antico di Verum —
bensì la *meccanizzazione* del quadro: lo stato CVE di ogni artefatto è
calcolato dal compilatore, reso visibile dagli strumenti ed è portante
nei controlli architetturali.

### 7.1 Confine di lignaggio {#lineage-boundary}

Il CVE di Verum eredita cinque linee formali dalla **tradizione
matematico-ingegneristica occidentale** dei fondamenti e della
progettazione dei sistemi — la linea in cui CHL (si veda il §4.2 sopra) è
maggiormente sviluppato e le discipline ingegneristiche raggiungono il
livello di standard internazionali con progettazione contrattuale
esplicita.

| Lignaggio | Asse coperto | Contributo |
|---|---|---|
| **Programma di Hilbert** | V | richiedeva la completa verificabilità della matematica tramite riduzione a un insieme finito di regole formali; colpito dall'incompletezza di Gödel, ma il contributo metodologico — la verifica esplicita — è diventato lo standard di ogni sistema formale maturo |
| **Costruttivismo di Brouwer–Bishop** | C | richiedeva testimoni costruttivi per ogni affermazione esistenziale; CVE eredita il primato della testimonianza costruttiva ma non lo richiede in modo esclusivo (i passaggi classici sono ammissibili con marcatura esplicita dello stato) |
| **Corrispondenza di Curry–Howard** | C ↔ V | primo esempio sistematico di chiusura a due assi; fondamento dei sistemi a tipi dipendenti (Idris, Lean 4, Agda) |
| **Semantica categoriale di Lawvere** | V ↔ E | secondo ponte: ogni sistema logico possiede una semantica categoriale; uso sistematico dell'apparato categoriale per la rappresentazione eseguibile |
| **Fondamenti univalenti (Voevodsky)** | C ↔ V ↔ E | prima chiusura tripla sistematica nella teoria omotopica dei tipi; l'assioma di univalenza garantisce la compatibilità strutturale dei tre registri nel contesto univalente |

CVE eredita anche programmi ingegneristici: **Hoare** (semantica formale
dei programmi, contratti, invarianti — C e V nel software); **linguaggio
a pattern di Alexander** (realizzazione proto-formale di tutti e tre gli
assi in architettura); **ingegneria dei sistemi** (ISO/IEC/IEEE 15288,
modello a V, progettazione basata su contratti — tre assi a livello di
grandi sistemi); **prove di sicurezza crittografiche** (modello
dell'avversario, prova formale, audit dell'implementazione — tre assi in
crittografia). CVE è la generalizzazione sistematica di tutti questi
programmi — una legge che eredita le migliori pratiche delle discipline
formali e ingegneristiche, non una dottrina e non una posizione
filosofica.

La scelta del lignaggio matematico-ingegneristico occidentale **non è
neutrale**: è la linea in cui CHL si è cristallizzato in forma moderna e
le discipline ingegneristiche hanno raggiunto il livello di standard
internazionali con progettazione contrattuale esplicita. Il lignaggio è
una *constatazione dell'attuale prontezza formale*, non una preferenza.

Tradizioni parallele di lavoro rigoroso sulla conoscenza esistono in
altri contesti culturali-formali e restano direzioni aperte:

- **Logica classica indiana (Nyāya)** — teoria formale dell'inferenza
  tramite sillogistica a cinque membri, tipologia sistematica degli
  errori di ragionamento, i *pramāṇa* (criteri di cognizione valida).
- **Metodologia islamica medievale (kalām, uṣūl al-fiqh)** — lavoro
  sistematico sui fondamenti, gerarchia delle fonti, procedura
  formalizzata per conciliare i precedenti; tassonomia matura degli stati
  parallela allo schema a sette simboli.
- **Codificazione cinese del diritto** — codici sistemici Tang/Song/Ming/Qing
  con procedura esplicita di applicazione, disciplina dei precedenti e
  protocolli meta-amministrativi integrati.
- **Analisi concettuale buddhista** — tetralemma mādhyamika come
  procedura formale di confutazione, tassonomia dei dharma dell'abhidharma,
  epistemologia di Dignāga–Dharmakīrti.
- **Sillogistica antica ed ellenistica** — logica peripatetica / stoica
  trasmessa attraverso i commentatori arabi e latini; parzialmente
  assorbita nella linea occidentale e parzialmente conservata come
  lignaggio parallelo.

Queste tradizioni **non** sono citate come ancoraggi fondazionali perché
le loro corrispondenze formali con gli assi K/V/E richiedono un lavoro
sistematico indipendente non ancora completato in questa documentazione.
Stabilire tali corrispondenze è una direzione di ricerca aperta; CVE non
rivendica l'unicità occidentale, e ancoraggi paralleli (secondo il §4.2)
sono benvenuti man mano che la loro formalizzazione matura.

## 8. Come leggere una codebase classificata con CVE {#8-how-to-read-a-cve-classified-codebase}

Ogni cog Verum dichiara il proprio `Shape.lifecycle` come uno dei
[sette glifi canonici](./seven-symbols.md). Uno sguardo a
`@arch_module(lifecycle: …)` indica lo stato CVE del cog a un singolo
livello (L4 — la forma architetturale). Per ottenere il quadro completo
a sette livelli, ispezionare ciascun obbligo e la relativa evidenza. Il
comando `verum audit --bundle` esegue i gate configurati e registra gli
esiti correnti dell'esecuzione. Non stabilisce una prova a sette livelli:
`l4_load_bearing` è falso, e i file legacy per singolo gate non vengono
importati come evidenza vincolata. Si vedano il
[protocollo di audit](../audit-protocol.md) e il
[replay nativo](../../tooling/native-proof-replay.md).

## 9. CVE in tre frasi {#9-cve-in-three-sentences}

Se questa pagina è troppo lunga, ecco il nucleo:

> Un'affermazione è reale nella misura in cui è **costruttiva**
> (qualcuno può produrre un testimone), **verificabile** (una procedura
> decide il testimone) ed **eseguibile** (il testimone si riduce a
> codice eseguibile). Ogni artefatto Verum porta uno di sette stati
> canonici CVE, espresso come glifo e imposto attraverso i controlli
> architetturali. Il quadro CVE è applicato ricorsivamente a se stesso
> — sopravvive all'essere classificato da se stesso, che è la proprietà
> che lo rende adatto come fondazione anziché come convenzione.

Per i meccanismi tecnici si vedano
[tre assi](./three-axes.md), [sette configurazioni](./seven-configurations.md),
[sette simboli](./seven-symbols.md), [sette livelli](./seven-layers.md),
[igiene dell'articolazione](./articulation-hygiene.md). Per il modo in
cui CVE si collega alla primitiva `Lifecycle` di ATS-V si veda
[primitives/lifecycle](../primitives/lifecycle.md).
