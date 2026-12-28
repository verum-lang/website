---
sidebar_position: 1
title: Principi di ingegneria
description: "I principi ingegneristici che guidano ogni decisione in Verum — pagare solo per ciò che si usa, onestà semantica, chiusura su tre assi, nessun runtime nascosto e i principi che consentono a un unico sorgente di spaziare dal firmware per microcontrollori fino ai corpora di teoremi verificati."
locale: "it"
canonicalId: "foundations/principles"
canonicalSha256: "5224eada0cdd48b2"
slug: "/it/docs/foundations/principles"
---

# Principi di ingegneria {#engineering-principles}

Verum è un linguaggio di sistema multiuso estremamente espressivo.
I suoi principi sono enunciati come **vincoli**: leggi ingegneristiche che
tracciano un confine netto e hanno conseguenze concrete nella grammatica, nel
sistema di tipi, nel modello di memoria, nel runtime e nella toolchain. Nessuno
di essi è una preferenza stilistica. Ciascuno è ciò che consente al linguaggio di
scalare attraverso firmware embedded, codice applicativo, ingegneria della
correttezza e matematica pura — tutto a partire dallo stesso sorgente.

I principi si compongono tra loro. Rimuoverne anche uno solo cambia il
linguaggio; indebolirne uno sposta il pubblico di riferimento. Qui sono
enunciati nell'ordine in cui chi legge li incontra scrivendo codice.

## Avvio rapido {#quick-start}

Esegui un piccolo modulo che affianca i principi fondamentali di Verum — tipi semantici, invarianti di raffinamento e prestito senza magie:

```verum
/// Semantic types (`List`, `Text`), refinement invariants, and explicit borrowing together.
type Port is Int{>= 1 && <= 65535};

type ServiceSpec is {
    name: Text,
    port: Port,
    tags: List<Text>,
};

fn format_spec(spec: &ServiceSpec) -> Text {
    f"{spec.name}:{spec.port} ({spec.tags.len()} tags)"
}

fn main() {
    let spec = ServiceSpec {
        name: "ledger",
        port: 9090,
        tags: ["core", "verified"],
    };
    let summary = format_spec(&spec);
    assert_eq(summary, "ledger:9090 (2 tags)");
    print(summary);
}
```

## 1. Pagare solo per ciò che si usa {#1-pay-only-for-what-you-use}

La disciplina di costo che definisce un linguaggio di sistema è rispondere alla
domanda: *quanto costa questo costrutto quando non lo uso?* La risposta di Verum
è **zero, per costruzione, a ogni livello**.

- Una funzione priva di annotazioni esegue lo stesso codice macchina che
  eseguirebbe la funzione equivalente in C / Rust / Zig. Non ci sono controlli
  nascosti a runtime, nessuna allocazione ombra, nessun meccanismo implicito di
  eccezioni, nessuna pausa del garbage collector.
- Un tipo di raffinamento si compila in un obbligo a tempo di compilazione e
  svanisce a runtime. Il runtime vede il puro tipo sottostante.
- Una dichiarazione di capability si compila in disciplina del type checker e
  svanisce a runtime. Il binario non trasporta metadati architetturali a meno
  che non li si richieda esplicitamente.
- Una clausola `using [Logger]` si risolve tramite verifica dei tipi per DI a
  tempo di compilazione; il costo a runtime è una singola ricerca del provider,
  nell'ordine dei nanosecondi.
- Un certificato di prova è un artefatto a tempo di compilazione; il runtime non
  lo vede mai. Promuovere da `@verify(formal)` a `@verify(certified)` cambia il
  costo della build, non quello del binario.

Questa disciplina è **portante per l'uso embedded**. Un binario per
microcontrollore compilato con Verum non trasporta alcun runtime che lo
sviluppatore non abbia scritto. Le build freestanding / `no_std` (selezionate
tramite la configurazione del profilo target e `@cfg(feature = "no_std")`, oppure
`@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` all'interno di `core/`)
rimuovono il runtime host; ciò che resta è ciò che lo sviluppatore ha importato. La stessa
disciplina scala verso l'alto: un'applicazione a lunga esecuzione compilata con
`@verify(formal)` produce un binario indistinguibile per dimensione e forma
dalla stessa applicazione compilata con `@verify(runtime)` — il lavoro di
verifica è avvenuto in fase di build ed è stato eliminato.

**Anti-pattern:** Linguaggi che introducono costi a runtime di nascosto in una
funzionalità presentata come «sicura per impostazione predefinita». Una
funzionalità «gratuita» il cui costo si manifesta quando il binario gira non è
gratuita. Verum rifiuta le funzionalità di cui non si possa dimostrare il costo
zero salvo invocazione esplicita.

**Conseguenza:** I tre livelli di riferimento di Verum, la scala di verifica, la
superficie di annotazione dell'architettura come tipi e il sistema di contesti
sono tutti progettati esplicitamente affinché i livelli inutilizzati non costino
nulla. Il compilatore non può accettare una funzionalità il cui costo a runtime
non possa essere controllato in ogni punto di utilizzo.

## 2. Onestà semantica {#2-semantic-honesty}

I nomi dei tipi descrivono il **significato**, non l'**implementazione**. Una
lista è un `List`. Il testo è `Text`. Una mappa è una `Map`. Un valore allocato
sullo heap è un `Heap`. Un valore condiviso con conteggio dei riferimenti è uno
`Shared`. Nessuno di questi nomi lascia trapelare la strategia di
implementazione.

La disciplina è profonda:

- `List<T>` è una lista — i chiamanti dipendono dalla semantica di indicizzazione
  ordinata e iterazione anziché da un layout di memorizzazione fisso.
- `Map<K, V>` è una mappa — le strategie sottostanti basate su hashing o alberi
  restano dietro la stessa superficie pubblica.
- `Heap<T>` significa «questo valore risiede sullo heap». Se l'ottimizzatore può
  dimostrare che l'allocazione sullo heap non è necessaria, la elide.
- `Shared<T>` significa «questo valore ha ownership condivisa». I meccanismi di
  conteggio dei riferimenti non fanno parte del vocabolario dell'utente.

**Anti-pattern:** `Vec` (vettore — una scelta implementativa specifica).
`String` (uno specifico buffer di byte UTF-8). `HashMap` (una specifica
strategia di hash). `Box` (un nome specifico per l'allocazione sullo heap che
non generalizza a pattern embedded a singola allocazione o a contesti basati su
arena).

**Conseguenza:** La libreria standard di Verum è *intercambiabile*
nell'implementazione. Un target in cui l'allocazione sullo heap è vietata può
fornire un `List` basato su arena e il codice dell'utente non cambia. Un target
in cui le hash map sono troppo costose può fornire una `Map` basata su B-tree
senza modifiche al sorgente. Chi importa `core.collections.{List, Map}` e
`core.text.Text` (o usa i re-export in `core.prelude`) scrive codice che funziona
su qualsiasi target supportato dalla libreria standard.

## 3. Chiusura su tre assi — C / V / E {#3-three-axis-closure-c-v-e}

Per ogni asserto che valga la pena formulare vale la pena porsi tre domande:

- **Costruttivo (C) — esiste un testimone?** Qualcuno può consegnarti un'istanza
  di ciò che viene affermato (un valore, un termine di prova, un abitante del
  tipo)?
- **Verificabile (V) — esiste un controllo?** Esiste una procedura effettiva
  che, dato un testimone candidato, decide se soddisfa l'asserto?
- **Eseguibile (E) — viene eseguito?** Il testimone si riduce a codice
  eseguibile su una macchina target?

I tre assi sono *indipendenti*. Combinazioni diverse producono stati
qualitativamente diversi. La tassonomia del ciclo di vita di Verum usa i tre
assi per classificare ogni artefatto nei sette simboli epistemici canonici —
Teorema (`[T]`), Definizione (`[D]`), Condizionale (`[C]`), Postulato (`[P]`),
Ipotesi (`[H]`), Interpretazione (`[I]`) e Ritirato (`[✗]`) — rappresentati in
`core.architecture.types.Lifecycle` insieme alle varianti storiche di
pianificazione e deprecazione (`Plan` e `Obsolete`). Lo stato fa parte
dell'interfaccia osservabile esternamente dell'artefatto, esposta attraverso i
gate di audit e il sistema di tipi, mai relegata a un commento.

Questo è il **ciclo di vita operativo** di ogni asserto:

```text
Hypothesis → Postulate / Conditional → Theorem
   [H]          [P]   /   [C]            [T]
```

Un Teorema `[T]` non può poggiare su un'Ipotesi `[H]`. Il compilatore percorre
il grafo delle citazioni e rifiuta le regressioni. Promuovere uno stato è
un'azione ingegneristica esplicita.

La disciplina dei tre assi *non* è specifica di Verum. È un pattern universale
che organizza:

- Matematica (una prova costruttiva è C-positiva; una prova d'esistenza non
  costruttiva è C-assente).
- Ingegneria del software (un commento TODO è C-assente; un test basato su
  proprietà che esercita input campionati è C-parziale / V-parziale /
  E-positivo).
- Documentazione (una citazione a una fonte esterna è C-esterna / V-esterna /
  E-banale).
- Architettura (un diagramma disegnato a mano è C-parziale / V-assente /
  E-assente; un'annotazione tipizzata `@arch_module(...)` è C-positiva /
  V-positiva / E-banale).

Il contributo di Verum è la *meccanizzazione* della disciplina: lo stato C/V/E
di ogni artefatto è calcolato dal compilatore, esposto dagli strumenti ed è
portante nei gate di audit.
**Si veda [Architettura come tipi → panoramica CVE](/it/docs/architecture-types/cve).**

## 4. La verifica è uno spettro {#4-verification-is-a-spectrum}

Un linguaggio che pretende prove ovunque si autoesclude dallo spazio
dell'ingegneria dei sistemi. Un linguaggio che non ammette prove da nessuna
parte si autoesclude dallo spazio critico per la sicurezza. Verum ammette
entrambi gli estremi e ogni livello intermedio, indicizzato da un ordinale
strettamente monotono affinché la forza di ogni livello sia confrontabile.

La scala di verifica parte dalle asserzioni a runtime (`runtime`) e dai
controlli statici a livello di tipo (`static`), passa attraverso la verifica
formale automatizzata (`fast`, `formal`, `thorough`, `reliable`,
`complexity_typed`), le tattiche fornite dall'utente e le prove verificate dal
kernel (`proof`), l'accordo convalidato in modo incrociato su più backend con
esportazione dei certificati (`certified`), la coerenza operazionale sotto ponti
bidirezionali (`coherent`, `coherent_static`, `coherent_runtime`), fino alla
sintesi di programmi (`synthesize`). Ogni livello è **almeno altrettanto forte**
di ogni livello più debole — promuovere una funzione non indebolisce mai una
garanzia.

La disciplina vale per singola funzione, per modulo o per progetto. Un
prototipo parte da `runtime`. Una funzionalità integrata sale a `static` o
`formal`. Una funzione critica per la sicurezza sale a `certified`. Un teorema
centrale per la correttezza del progetto sale a `proof` o `coherent`. Ogni
promozione è la modifica di un singolo attributo; il corpo della funzione non
si sposta.

**Anti-pattern:** Una distinzione binaria «verificato» o «non verificato». Una
funzione che «non compila in modalità verificata» perché la verifica è il caso
d'uso centrale del linguaggio. Verum non ha alcuna modalità verificata: la
verifica è opt-in in ogni punto di utilizzo e il codice ordinario non paga alcun
costo di verifica formale a meno che non lo richieda.

**Conseguenza:** Verum è a proprio agio come linguaggio di implementazione per un
bootloader per microcontrollori (zero verifica formale), un gestore di rete
(tipi di raffinamento sul parser), primitive crittografiche (`@verify(formal)`
sulle proprietà a tempo costante), un registro di pagamenti (`@verify(certified)`
sull'invariante della partita doppia) e un corpus di teoremi di ricerca
(`@verify(proof)` sull'intero modulo) — *all'interno dello stesso progetto*.
**Si veda [Verifica → verifica graduale](/it/docs/verification/gradual-verification).**

## 5. Nessuno stato nascosto, nessuna dipendenza nascosta {#5-no-hidden-state-no-hidden-dependencies}

Ogni dipendenza è **esplicita**. Una funzione che ha bisogno di un `Database`
dichiara `using [Database]`. Una funzione che ha bisogno di un `Logger` dichiara
`using [Logger]`. Una funzione che ha bisogno dell'ora corrente dichiara
`using [Clock]`. I chiamanti forniscono i provider corrispondenti tramite
istruzioni `provide` (come `provide Database = prod;` o
`provide Logger = sink in { ... }`); nulla viene iniettato implicitamente.

La stessa grammatica `using [...]` guida la **DI a runtime** e la
**metaprogrammazione a tempo di compilazione**:

- A runtime (`core.context.standard`): `Database`, `Logger`, `Clock`,
  `FileSystem`, `Config`, `Metrics`, `Auth`, `Cache`, `Tracer` — provider
  collegati esplicitamente tramite `provide`.
- A tempo di compilazione (`core.meta.contexts`): `TypeInfo`, `AstAccess`,
  `CodeSearch`, `Schema`, `DepGraph`, `Hygiene`, `BuildAssets`, `CompileDiag`,
  `StageInfo` — capability fornite dal compilatore dichiarate al sito di
  chiamata della metaprogrammazione.

Una sola disciplina di ricerca, un solo modello di costo. Il costo a runtime è
una ricerca del provider (nanosecondi); il costo a tempo di compilazione è zero.
Non ci sono thread-local, nessuno stato ambientale, nessun singleton globale,
nessuna variabile d'ambiente letta implicitamente dalla libreria standard.

**Anti-pattern:** Globali nascosti (un controllo «se `LOG_LEVEL` è impostato...»
dentro un logger), libreria standard modificata con monkey-patch (un test che
riscrive silenziosamente l'orologio di sistema), eccezioni implicite (lanciare
un'eccezione modifica il comportamento della funzione senza cambiarne la firma).
Verum rifiuta ciascuno di questi casi: ogni proprietà computazionale di una
funzione è tracciata a tempo di compilazione e ogni dipendenza fa parte della
sua firma.

**Conseguenza:** Il refactoring è meccanico. Spostare una funzione in un
contesto diverso è questione di quali provider esponga il nuovo contesto; la
firma della funzione ti dice se lo spostamento è ammissibile. Anche il testing è
meccanico: il test collega i provider che desidera. Non esiste una libreria
standard in «modalità test» — ogni target compila con la stessa libreria
standard.

## 6. L'architettura è un tipo {#6-architecture-is-a-type}

L'intento architetturale — *cosa può fare questo modulo, da cosa dipende, quali
invarianti preserva, a quale stadio di maturità si trova, su quale fondamento
metateorico poggia* — è un'annotazione tipizzata che il compilatore impone. Otto
primitive (Capability, Boundary, Composition, Lifecycle, Foundation, Tier,
Stratum, Shape) coprono il vocabolario; un'annotazione `@arch_module(...)`
trasporta l'intero tipo architetturale di un cog.

Escalation di capability, violazione dei confini, regressione del ciclo di
vita, deriva del fondamento, mescolanza di livelli, mescolanza di registri,
rottura dell'associatività di composizione, regressione transitiva delle
citazioni — ciascuna è una diagnostica stabile emessa in fase di build, con un
codice di errore stabile che sopravvive alle riscritture del testo. La
diagnostica è un output strutturato che gli strumenti a valle possono elaborare.

Questo è il principio che permette a Verum di scalare fino ai **sistemi
federati** senza perdere la disciplina che lo fa funzionare su un singolo chip
embedded. Una federazione di servizi, ciascuno con i propri invarianti di
confine e la propria superficie di capability, è un tipo architetturale che il
compilatore convalida su tutto il progetto. Una deriva nell'annotazione di
qualsiasi servizio emerge come diagnostica, non come incidente in produzione.

**Anti-pattern:** Architettura tramite diagrammi. I diagrammi divergono dal
codice; il codice è la fonte di verità e i diagrammi documentano uno stato
storico. Verum elimina il divario tra diagramma e codice rendendo il diagramma
un'annotazione tipizzata: esiste un'unica fonte di verità ed è verificata.

**Conseguenza:** La revisione del codice di una modifica architetturale diventa
la revisione del diff di una singola annotazione. Il compilatore esegue
l'attraversamento del grafo. La cronaca di audit registra la modifica.
**Si veda [Architettura come tipi](/it/docs/architecture-types).**

## 7. La base fidata è abbastanza piccola da poter essere letta in una sola seduta {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

La storia della correttezza di Verum *non* è «il verificatore automatico ha detto
così, fidatevi». La base fidata è **esplicita, stratificata e verificabile tramite
audit**:

- Un kernel di bootstrap in sorgente Verum leggibile a mano — regole di
  inferenza minimali, organizzate in un file per regola, più il relativo
  contesto, il giudizio e l'impalcatura di correttezza. Chi revisiona può
  leggerlo da cima a fondo senza dipendenze esterne.
- Un verificatore di prove a base fidata minimale, che esegue corrispondenza
  diretta delle regole con sostituzione esplicita. Anche questo può essere letto
  da cima a fondo da chi revisiona.
- Un registro di audit che scompone l'impronta metateorica di ogni regola del
  kernel — su quali assiomi di teoria degli insiemi poggia, quali universi di
  Grothendieck richiede, quali citazioni esterne ammette.

Un secondo kernel algoritmico — normalizzazione per valutazione,
strutturalmente distinto dal primo — gira in parallelo. Il testing differenziale
fa fallire l'audit nel momento in cui i due divergono su qualsiasi certificato.
Il mutation fuzzing estende il controllo differenziale a certificati di forma
arbitraria non coperti dal repertorio canonico. Un vincolo sintetico di
vitalità «accetta sempre» impedisce che il controllo differenziale diventi
vacuo.

Ogni citazione esterna è registrata con una tripla strutturata (nome del
framework, percorso del lemma, stringa di citazione). Citare un assioma non
registrato è un errore di compilazione. Il confine di fiducia è *enumerabile*:
`verum audit --framework-axioms` elenca ogni assunzione esterna da cui dipende
il progetto.

**Anti-pattern:** Una base fidata troppo grande per essere letta in una sola
seduta. Un confine «ci fidiamo di LLVM» documentato ma non enumerato. Un
sistema di prova i cui assiomi citati diventano invisibili perché fanno parte
del preludio della libreria standard. Verum rifiuta ciascuno di questi casi — il
confine di fiducia è ciò che i revisori possono ispezionare, e l'ispezione
richiede enumerazione.

**Conseguenza:** Aggiungere un nuovo assioma di framework è una decisione
ingegneristica portante, visibile nella cronaca di audit. Rimuovere un assioma
citato è una riduzione misurabile della base fidata. Promuovere una regola
ammessa con riserva a regola dimostrata dal framework è un miglioramento
concreto e attribuibile. **Si veda [Architettura → kernel fidato](/it/docs/architecture/trusted-kernel).**

## 8. Un unico sorgente, nessuna biforcazione tra dialetti {#8-single-source-no-fork-between-dialects}

Il sorgente di un progetto Verum compila per l'interprete, il target AOT, il
target GPU, il target embedded, l'audit di verifica, l'esportazione delle prove
e l'estrazione di programmi — tutto dagli stessi file `.vr`. Non esiste alcun
«dialetto di ricerca» contro «dialetto di produzione», nessuna «modalità
verificata» contro «modalità non verificata», nessuna «modalità rigorosa» che
disabiliti metà del linguaggio.

I profili restringono ciò che la toolchain emette (un profilo embedded rimuove
la dipendenza dall'allocatore sullo heap; un profilo `no_std` rimuove la
libreria standard), ma non cambiano il linguaggio sorgente. Una funzione che
funziona nel profilo desktop compila identicamente nel profilo embedded se non
dipende da una funzionalità limitata dal profilo.

La stessa disciplina si applica ai livelli di verifica: `@verify(runtime)` e
`@verify(certified)` sono due valori di attributo; il corpo della funzione è
identico. Promuovere un livello di verifica è una pura modifica di attributo,
non una riscrittura.

**Anti-pattern:** Linguaggi che si biforcano in dialetti incompatibili lungo
l'asse della verifica o del target di piattaforma. Linguaggi che richiedono un
«linguaggio di specifica» separato accanto al linguaggio di implementazione.
Linguaggi in cui il sottoinsieme verificato è strettamente più piccolo del
linguaggio di implementazione e costringe a reimplementare una funzione quando la
si verifica. Verum rifiuta ciascuno di questi casi.

**Conseguenza:** Trasformare una funzione da «distribuita senza verifica» a
«distribuita con verifica formale» è una promozione del livello di verifica più
eventualmente una dichiarazione di tipo di raffinamento. Il corpo della funzione
non si sposta. Lo stesso vale al contrario: declassare una funzione (un
prototipo di ricerca che torna a essere un esperimento rapido) è la modifica di
un singolo attributo.

## 9. Predisposto all'audit per costruzione {#9-audit-friendly-by-construction}

Ogni asserto che Verum formula è **osservabile meccanicamente**. I gate di audit
emettono JSON strutturato — versionato nello schema, ancorato a una versione
del kernel, adatto all'archiviazione. Confronta due report tra release diverse
per vedere esattamente cosa è cambiato nella postura di fiducia del progetto.

Le categorie di audit sono organizzate in fasce — correttezza del kernel,
tipizzazione architetturale, citazioni di framework, igiene dell'articolazione,
esportazione di prove tra formati, piani di meccanizzazione, strumenti — e un
unico aggregatore di bundle produce un verdetto portante a livello di intero
progetto. Un bundle verde è un impegno strutturato che *ogni* asserto elencato è
verificato meccanicamente al momento dell'audit.

**Anti-pattern:** Un'affermazione «fidati di me, è verificato» non supportata da
alcun artefatto strutturato. Un badge di stato il cui significato dipende da
quale esecuzione CI l'ha prodotto. Una modalità di verifica la cui assenza di
avvisi viene interpretata come successo. Verum rifiuta ciascuno di questi casi —
un audit verde è un artefatto strutturato con uno schema stabile e una forma
confrontabile tramite diff.

**Conseguenza:** La postura di verifica di un progetto è un artefatto
manutenibile. L'inserimento di un nuovo collaboratore include la lettura della
cronaca di audit, non l'interrogatorio degli ingegneri senior sul «vero» confine
di fiducia del progetto. Gli audit di conformità diventano un'operazione
automatica di confronto delle cronache. **Si veda [Architettura come tipi →
protocollo di audit](/it/docs/architecture-types/audit-protocol).**

## 10. Espressività radicale dove se lo merita {#10-radical-expressiveness-where-it-earns-its-keep}

I principi precedenti sono vincoli. Il rovescio della medaglia — ciò che Verum
*ammette* — è costruito attorno alla disciplina dell'«espressività dove se lo
merita». Il linguaggio ammette:

- **Tipi di raffinamento** nel sistema di tipi, non come strato separato.
  `Int { self > 0 }` è un tipo; le funzioni su di esso operano attraverso la
  normale inferenza di tipo; il motore di verifica chiude i predicati nei siti
  di utilizzo; il runtime non vede mai il raffinamento.
- **Tipi dipendenti** con Σ, Π, tipi identità e path cubici. Un array
  indicizzato per lunghezza `[T; n]` (o una coppia dipendente
  `type SizedVec is n: Int, data: [Int; n];`) la cui lunghezza è un
  intero a livello di tipo si compone con i normali siti di chiamata generici.
  Un path `Path<A>(a, b)` tra due valori è una prova di prima classe della loro
  uguaglianza.
- **Tipi lineari e affini** per risorse che devono essere usate esattamente una
  volta o al massimo una volta. Gli attributi di binder `@quantity(0)`,
  `@quantity(1)` e `@quantity(omega)` selezionano quantità substrutturali accanto
  alle dichiarazioni di tipo `affine` senza uscire dalla disciplina standard di
  verifica dei tipi.
- **Polimorfismo di rango superiore** (`fn<R>(...)`) per astrazioni in stile
  transducer e codice trasformato in CPS.
- **Polimorfismo di riga (row polymorphism)** per record tipizzati
  strutturalmente e per i tipi di messaggio aperti usati dai framework per
  sistemi distribuiti.
- **Tipi induttivi quoziente e HIT** per ragionare su classi di equivalenza,
  monadi libere e strutture di categorie superiori.
- **DSL per tattiche con metaprogrammazione** per prove che il motore di verifica
  automatico non riesce a chiudere da solo. Le tattiche producono termini del
  kernel; il kernel li verifica; nulla sfugge al confine di fiducia.
- **Valutazione a tempo di compilazione** tramite lo stesso sistema di contesti
  usato dal runtime. La metaprogrammazione ha accesso alle informazioni di tipo,
  all'accesso all'AST, alla ricerca nel codice e alla riflessione sullo schema.
- **Abbassamento su GPU** tramite MLIR per carichi tensoriali che necessitano di
  un parallelismo superiore a quello offerto dallo strato SIMD della CPU.

Ogni funzionalità è governata dalla stessa disciplina del resto del linguaggio:
pagare solo per ciò che si usa, nessuno stato nascosto, nessun runtime nascosto;
il meccanismo svanisce a meno che non venga richiesto esplicitamente. Un progetto
che non ha bisogno di path cubici non vede alcun meccanismo per path cubici nel
proprio binario compilato.

## Come si compongono i principi {#how-the-principles-compose}

I principi si compongono in un'unica disciplina coerente:

- **Pagare solo per ciò che si usa** + **onestà semantica** → una libreria
  standard intercambiabile nell'implementazione per singolo target senza
  modificare i punti di chiamata.
- **Chiusura su tre assi** + **l'architettura è un tipo** → una tassonomia
  architetturale del ciclo di vita in cui lo stato di ogni cog è visibile al
  compilatore ed esposto nei report di audit.
- **La verifica è uno spettro** + **unico sorgente senza dialetti** →
  migrazione fluida dal prototipo al codice verificato senza riscrivere i corpi.
- **Nessuno stato nascosto** + **base fidata abbastanza piccola da leggere** → un
  confine di fiducia enumerabile e verificabile da cima a fondo.
- **Predisposto all'audit** + **l'architettura è un tipo** → cronache di audit
  confrontabili tramite diff in cui ogni modifica architetturale lascia traccia.
- **Pagare solo per ciò che si usa** + **espressività radicale** → un linguaggio
  che ammette tipi dipendenti, path cubici, risorse lineari e metaprogrammazione
  senza imporne il costo al caso d'uso semplice.

Rimuovere uno qualsiasi dei dieci principi cambia il linguaggio. Indebolirne uno
qualsiasi sposta il pubblico di riferimento. La combinazione è ciò che rende
Verum un unico linguaggio sorgente tra firmware embedded, codice applicativo,
ingegneria della correttezza e matematica pura.

## Dove andare adesso {#where-to-go-next}

- Il [tour del linguaggio](/it/docs/getting-started/tour) mostra la disciplina
  nel codice.
- [Architettura come tipi](/it/docs/architecture-types) è il punto in cui i
  principi della chiusura su tre assi e «l'architettura è un tipo» si
  incontrano su scala.
- [Verifica](/it/docs/category/verification) è dove lo spettro di verifica si
  realizza da cima a fondo.
- Il [riferimento della grammatica](/it/docs/reference/grammar-ebnf) è il luogo
  in cui sono fissate le forme sintattiche di superficie.
- Il [protocollo di audit](/it/docs/architecture-types/audit-protocol) è dove
  l'osservabilità meccanica viene resa operativa.
