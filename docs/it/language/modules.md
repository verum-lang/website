---
sidebar_position: 13
title: Moduli
description: "Documentazione di Verum: Moduli."
locale: "it"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/it/docs/language/modules"
---

# Moduli {#modules}

Per impostazione predefinita, i percorsi dei moduli di Verum seguono la struttura delle directory: ogni file `.vr` è un modulo;
ogni directory contenente `mod.vr` è un modulo; le importazioni sono esplicite
con `mount`.

## File = modulo {#file-module}

```
src/
├── main.vr           // modulo `my_cog.main` (punto di ingresso dell'applicazione)
├── lib.vr            // modulo `my_cog.lib`
├── util.vr           // modulo `my_cog.util`
├── http/
│   ├── mod.vr        // modulo `my_cog.http`
│   ├── client.vr     // modulo `my_cog.http.client`
│   └── server.vr     // modulo `my_cog.http.server`
```

Il nome del cog nel manifest fornisce il prefisso dello spazio dei nomi. I trattini diventano
trattini bassi. Un file contribuisce con il proprio nome base a meno che non si chiami `mod.vr`, nel qual
caso è la directory che lo contiene a fornire il percorso del modulo. La funzione di ingresso
viene verificata nel modulo del proprio file, con le stesse regole di visibilità
dei suoi moduli fratelli. [Segui un esempio su due file](/it/docs/getting-started/project-structure#mounting-modules).

Definisci `my_cog.http` in `src/http.vr` oppure in `src/http/mod.vr`. Se entrambi i file definiscono questo modulo, `verum check` e `verum run` segnalano l’errore `E_MODULE_PATH_COLLISION` e si interrompono. Mantieni una sola definizione o sposta l’altra in un percorso di modulo diverso.

Una dichiarazione `module` esplicita e completamente qualificata fornisce lo spazio dei nomi
dichiarato del file. Il file di ingresso utilizza questa identità in modo coerente per le importazioni e
la coerenza dei protocolli. Non può sostituire un sorgente diverso caricato sotto la
stessa identità di modulo dichiarata.

Il controllo dei tipi sui sorgenti applica le stesse regole al codice della libreria standard e al codice
di progetto. Collocare un file sotto `core/`, inclusa una directory con `mod.vr`,
non sopprime gli errori di tipo né accetta metodi e campi non risolti.
Le dipendenze devono risolversi nelle rispettive dichiarazioni prima che i loro utilizzi possano essere
verificati. Il controllo riuscito di un singolo file sorgente non dimostra che un
intero archivio di libreria sia stato compilato e validato.

## `mount` — importazione {#mount-import}

Un `mount` con nome seleziona dichiarazioni da un modulo. In un cog chiamato
`my-project`, `mount my_project.model.{read};` rende la funzione `read` del modello
disponibile al chiamante. L'importazione di una funzione preserva anche i
tipi nella sua firma. Tali tipi si risolvono nel file che dichiara la
funzione, anche attraverso i `mount` di quel file stesso. Un tipo con lo stesso nome nel
chiamante non può sostituirsi al tipo di ritorno.

I moduli utente ricevono un `mount core.prelude.*;` privato e implicito. Questo fornisce
nomi come `Result` sia nel file di ingresso sia nei moduli di progetto importati,
senza riesportarli. Per disabilitare il `mount` implicito per un file, posiziona
`@no_implicit_prelude` direttamente sull'intestazione del suo modulo:

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

I `mount` espliciti continuano ad applicarsi in quel modulo. Per altri elementi della libreria, importa
la dichiarazione dal modulo che la possiede. Un glob come `mount core.*;`
richiede le esportazioni dell'intera radice e può aumentare sostanzialmente il
lavoro di compilazione.

Il checker impacchettato può anche risolvere alcune costanti pubbliche dell'archivio al di fuori
del preludio. Ad esempio, `fn main() { print(WAL_MAGIC_LE); }` supera il controllo senza
un `mount`. Usa un `mount` con nome quando una dipendenza deve essere esplicita. Osservare la sola
lista dei `mount` di un file può far sfuggire questi nomi ambientali.

## Visibilità {#visibility}

Le costanti associate definite nei sorgenti mantengono il tipo dichiarante e la visibilità
attraverso importazioni e binding rinominati. Importare un tipo non ne espone le
costanti private. Un valore locale che condivide il nome di un tipo ha la precedenza;
l'accesso ai membri utilizza quindi quel valore anziché il costruttore di tipo.

Ogni [campo di record](/it/docs/language/types#field-visibility) ha la propria visibilità. Un
alias di tipo o di modulo e un valore restituito da una factory mantengono i permessi originali dei
campi. Il compilatore risolve un percorso relativo in `pub(in path)` a partire dal
modulo dichiarante.

I modificatori di visibilità si applicano alle singole dichiarazioni. `public` e `pub`
sono grafie equivalenti; una dichiarazione priva di marcatura è privata. La grammatica accetta anche
forme pubbliche ristrette, `internal`, `protected` e l'esplicito `private`.

L'attuale verificatore di accesso ai moduli applica queste regole quando un elemento esportato
lo raggiunge:

| Modificatore | Regola nel verificatore di accesso ai moduli |
|--------------|----------------------------------------------|
| (nessuno) o `private` | Solo il modulo definente. |
| `pub(super)` | Solo il modulo padre immediato; non concede accesso a fratelli né ad antenati più distanti. |
| `pub(in path)` | Il modulo nominato e il suo sottoalbero. |
| `pub(cog)` | Moduli nello stesso cog. |
| `public` o `pub` | Qualsiasi modulo. |
| `internal` | Solo il modulo definente nell'implementazione attuale. |
| `protected` | Solo il modulo definente nell'implementazione attuale. |

**Limitazione dell'implementazione:** `internal` viene analizzato come modificatore distinto,
non come alias di `pub(cog)`. Sebbene esprima l'intenzione di visibilità all'interno
del cog, il verificatore dei moduli non gli assegna lo stesso accesso di `pub(cog)`.
Analogamente,
`protected` non concede accesso ai sottomoduli o ai tipi implementanti tramite
questo controllo. Vedi il
[parser della visibilità](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
il [modello delle dichiarazioni](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)
e [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs).

:::caution{title="La visibilità degli import non è uniforme tra i percorsi del compilatore"}

L'estrazione ordinaria delle esportazioni dai sorgenti preserva le dichiarazioni ristrette e le relative
politiche di accesso. Le importazioni nominali e le importazioni wildcard dirette applicano tali politiche
al modulo importatore: un helper `public(cog)` è disponibile all'interno del proprio cog e
rimane inaccessibile da un altro cog. Importare una singola funzione pubblica non
porta le funzioni private del suo modulo nello scope dei nomi non qualificati del chiamante.

Anche le librerie compilate mantengono lo scope dichiarato dei tipi nominali e degli alias di
tipo. Un modulo fratello sotto `core` può nominare un tipo `public(in core)` tramite il suo
percorso qualificato o importarlo con un alias locale. Un modulo al di fuori di `core`
riceve un errore di visibilità o di importazione per entrambe le grafie.

Il compilatore utilizza questa estrazione che preserva le dichiarazioni per le dipendenze tra cog sorgente
e la registrazione dei moduli tra file. Un percorso separato di caricamento dei file di progetto inserisce
dichiarazioni altrimenti non pubbliche nella propria tabella di esportazione come pubbliche. Di conseguenza,
l'accettazione di un'importazione tramite un percorso non garantisce che gli helper privati
rimangano nascosti in ogni percorso di compilazione. Queste sono limitazioni dell'implementazione attuale.

I confini rilevanti sono
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
il [caricamento delle dipendenze e dei file di progetto](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)
e la [registrazione tra file](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs).

Esiste anche un fallback separato per la risoluzione dei nomi nel
[generatore di codice](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs):
una ricerca qualificata fallita può associare al suo posto un nome non qualificato. Un avviso `[mount-fallback]`
identifica tale percorso. Una chiamata riuscita attraverso di esso non costituisce prova
che il percorso del modulo scritto o la sua visibilità siano stati rispettati.

:::

## Coerenza dei protocolli {#protocol-coherence}

Per qualsiasi `implement P for T`, almeno uno tra `P` e `T` deve essere definito
nel cog che fornisce l'implementazione. Questa è la **regola dell'orfano** (*orphan rule*).
Senza di essa, due cog potrebbero entrambi fornire un `implement Display for
ThirdPartyType`, e gli utenti a valle avrebbero ambiguità su quale
istanza chiamare.

Il `CoherenceChecker` di Verum verifica quattro garanzie a tempo di compilazione sotto
`[protocols].coherence` (`strict` per impostazione predefinita, con `lenient` e
`unchecked` disponibili):

1. **Orfano** — la regola di co-locazione di `P`/`T` descritta sopra. Attualmente, una
   implementazione orfana non sovrapposta segnala un avviso `[coherence]`
   anziché far fallire la compilazione.
2. **Rilevamento delle sovrapposizioni** — due blocchi `implement` applicabili allo stesso
   tipo concreto senza `@specialize` vengono rifiutati con `error<E405>`
   nella modalità predefinita `strict` (e declassati ad avvisi sotto
   `lenient`).
3. **Verifica della specializzazione** — un `implement<T: A> P for List<T>`
   e un più specifico `implement<T: A + B> P for List<T>` formano una
   gerarchia ben fondata; i diamanti vengono segnalati.
4. **Rilevamento dei conflitti tra cog** — quando due cog di dipendenza forniscono entrambi
   delle implementazioni, il linker segnala il conflitto anziché sceglierne
   silenziosamente una.

Se devi estendere un tipo esterno con un protocollo esterno, avvolgi il
tipo in un newtype:

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## Riesportazioni {#re-exports}

```verum
public mount .self.internal.Tool;    // rende `Tool` parte dell'API di questo modulo
public mount .self.util.*;            // riesporta tutto ciò che è pubblico da `util`
```

Le riesportazioni ti permettono di costruire un'API pubblica piatta a partire da una struttura interna
più profonda.

Una riesportazione conserva l'identità nominale originale del tipo, inclusi i suoi parametri
generici. Nella compilazione sorgente VBC, un `mount` di spazio dei nomi o un alias di spazio dei nomi
può qualificare un tipo esposto attraverso quell'API pubblica. Rinominare l'importazione non
cambia il tipo né rende pubblica una dichiarazione privata. Un tipo esportato mancante o
ambiguo viene rifiutato anche se un altro modulo dichiara lo stesso
nome breve. I metadati di libreria preservano il modulo dichiarante canonico attraverso
importazioni nominali, importazioni wildcard e catene di riesportazione. Il ricaricamento di una dichiarazione
utilizza tali binding invece di risolvere i suoi nomi di tipo nel chiamante. Una
riesportazione esplicita non risolta non può essere sostituita da un tipo omonimo proveniente da una
seconda importazione wildcard. Le limitazioni di visibilità specifiche del caricatore descritte sopra
continuano ad applicarsi.

Un glob — sia montato sia riesportato — trasporta i tipi pubblici,
i protocolli, le costanti e le funzioni libere del bersaglio:

* `mount core.prelude.*` poi `range(0, 5)` — funziona;
* `mount core.base.iterator.*` poi `range(0, 5)` — funziona;
* `mount core.text.format.*` poi `println_empty()` — funziona.

Le limitazioni di visibilità specifiche del caricatore documentate sopra continuano ad applicarsi.

## Usare un nome senza montarlo {#using-a-name-without-mounting-it}

Un percorso completamente qualificato è un'espressione, quindi un nome può essere usato una sola volta
senza portarlo affatto nello scope:

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

Questa è la stessa risoluzione eseguita da `mount`, applicata a quella singola
occorrenza: il modulo viene caricato e l'elemento risolto esattamente come farebbe un
`mount`, ma il nome breve **non** rimane associato in seguito. Scrivere
`core.a.b.NAME` una volta non rende `NAME` visibile alla riga successiva — per
quello, usa `mount`.

Preferisci `mount` quando un nome viene usato più di una volta; la forma qualificata
è conveniente quando un singolo riferimento imporrebbe altrimenti un'importazione
che apparirebbe come una dipendenza che il file in realtà non ha.

Entrambe le grafie caricano gli stessi moduli e compilano nello stesso tempo, quindi
la scelta riguarda esclusivamente la leggibilità.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // una funzione libera, nello scope grazie al glob
    let e: Range<Int> = r;    // un tipo, allo stesso modo
}
```

I metodi intrinseci (`List.push`) non sono nomi a livello di modulo e non vengono mai
introdotti da un `mount` — vengono raggiunti attraverso il loro ricevitore.

## Elementi a livello di modulo {#module-level-items}

I seguenti elementi sono validi a livello di modulo:

- `type T is ...` — definizioni di tipo.
- `fn ...` — funzioni.
- `const X: T = v;` — costanti.
- `static X: T = v;` — variabili statiche (richiedono `unsafe` per `mut`).
- `implement ...` — implementazioni di protocolli.
- `module M { ... }` — sottomoduli inline.
- `extern "C" { ... }` — dichiarazioni FFI.
- `context ...` — definizioni di contesto.
- `mount ...` — importazioni.
- `public mount ...` — riesportazioni.

## Moduli ciclici {#cyclic-modules}

Un `mount` ciclico è consentito — il compilatore risolve i cicli mediante
ragionamento sull'ordine delle dichiarazioni ed elaborazione differita. Il limite
pratico è che le definizioni di **tipo** cicliche richiedono un'indirezione
(`Heap<T>` o `Shared<T>`) per spezzare il ciclo di dimensione infinita:

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

Quando un ciclo non può essere risolto, la diagnostica include una lista ordinata
di **strategie di rottura** ricavate dal grafo effettivo delle dipendenze:

| Strategia           | Azione suggerita dal compilatore |
|---------------------|----------------------------------|
| `ExtractInterface`  | Estrai un protocollo condiviso in un nuovo modulo da cui entrambe le parti dipendono. |
| `InvertDependency`  | Passa una callback o un provider invece di importare direttamente. |
| `LazyInit`          | Posticipa l'inizializzazione a un helper al primo utilizzo. |
| `MergeModules`      | Unisci due moduli strettamente accoppiati in uno solo. |
| `MoveItems`         | Sposta gli elementi coinvolti per spezzare l'arco. |
| `RuntimeDependency` | Accetta il ciclo con dispatch a runtime (`dyn` / `@injectable`). |

Le strategie sono classificate da 1 a 4 per complessità di refactoring (`MoveItems` è 1;
`LazyInit` e `MergeModules` sono 2; `ExtractInterface` e
`InvertDependency` sono 3; `RuntimeDependency` è 4) così puoi scegliere
l'opzione più economica adatta al caso.

## Moduli condizionali {#conditional-modules}

I moduli possono essere controllati tramite attributi `@cfg`; il caricatore salta i moduli
condizionati il cui predicato risulta falso e non li analizza affatto,
mantenendo minimo il grafo delle dipendenze.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

Usa questa funzionalità per backend opzionali, codice specifico per piattaforma e
implementazioni specifiche per livello di runtime senza il rumore in stile IFDEF.

## Profili del linguaggio {#language-profiles}

Ogni cog sceglie un **profilo** che vincola quali funzionalità del linguaggio e
impostazioni predefinite di verifica si applicano. Il profilo è dichiarato sotto `[language]`
in `Verum.toml` (accettando anche il formato legacy minuscolo `verum.toml`) e
si propaga a ogni modulo del cog.

| Profilo       | `unsafe` | Verifica predefinita | Destinazione tipica |
|---------------|----------|----------------------|---------------------|
| `application` | vietato per impostazione predefinita | controlli a runtime + raffinamenti | servizi, strumenti CLI, app |
| `systems`     | consentito | controlli a runtime + raffinamenti | allocatori, driver, motori |
| `research`    | vietato per impostazione predefinita | verifica formale abilitata | tipi dipendenti, codice ricco di prove (`cubical`, `hott`) |

I target bare-metal e senza runtime vengono configurati separatamente tramite
impostazioni di target/runtime e attributi di compilazione condizionale come
`@cfg(runtime = "embedded")`, anziché come un quarto valore di profilo `[language]`.

## Caricamento incrementale e parallelo {#incremental-and-parallel-loading}

Il caricatore dei moduli memorizza in cache i sorgenti analizzati; l'analisi del compilatore traccia separatamente le
dipendenze dei moduli e gli hash degli elementi. La compilazione della libreria standard può verificare
moduli sorgente indipendenti con un pool limitato di worker, selezionato tramite
`verum stdlib precompile --threads N`. Ogni sorgente selezionato deve superare la verifica prima
dell'emissione dell'archivio, e la diagnostica finale mantiene l'ordine dei sorgenti.

Queste sono fasi distinte: il caricamento parallelo non implica l'esecuzione parallela
di ogni passata del compilatore né un'accelerazione fissa. Vedi
[compilazione incrementale](/it/docs/architecture/incremental-compilation) per i confini della cache,
i controlli dei worker e la profilazione.

## La privacy è per singolo elemento, non per file {#privacy-is-by-item-not-by-file}

`public` contrassegna l'API esportata prevista per una dichiarazione. Il modulo deve anche
risolversi e l'elemento deve raggiungere la relativa tabella di esportazione. Vedi le
[limitazioni di visibilità](#visibility) per le differenze attuali tra
importazioni dai sorgenti e caricamento dei file di progetto; un modificatore da solo non garantisce
che ogni percorso di accesso qualificato applichi lo stesso confine.

## `cog` — il pacchetto {#cog-the-package}

Un cog è l'unità di distribuzione. I cog sono descritti in `Verum.toml`
(accettando anche il formato legacy minuscolo `verum.toml`); vedi
**[Pacchetti Cog](/it/docs/tooling/cog-packages)** e
**[riferimento verum.toml](/it/docs/reference/verum-toml)**.

In un percorso qualificato, `cog` parte dalla radice del pacchetto corrente.
Ad esempio, `cog.api` nomina il suo elemento `api`. Un `cog` nudo in un'espressione di
valore legge il binding locale con quel nome, quindi `&cog` lo prende in prestito.
La stessa distinzione si applica a un `super` nudo e a un percorso che inizia dal
modulo padre, come `super.api`.

## Nomi di modulo riservati {#reserved-module-names}

- `core` — la libreria standard integrata.
- `std` — un alias per `core` a tempo di compilazione.
- `meta` — la libreria standard a tempo di compilazione.
- `intrinsics` — le primitive intrinseche del compilatore.

Questi nomi non possono essere oscurati.

## Avvisi di oscuramento e deprecazione {#shadowing-and-deprecation-warnings}

| Codice | Significato |
|--------|-------------|
| W001 | `PreludeShadowing` — una dichiarazione locale oscura un elemento del preludio con lo stesso nome |
| W002 | `UnusedImport` — l'importazione non introduce nulla che venga usato |
| W003 | `GlobImportShadowing` — lo stesso nome arriva da due `mount` glob |
| W004 | `DeprecatedItem` — l'elemento importato è `@deprecated` |
| W005 | `SelfShadowing` — una definizione ne oscura una con lo stesso nome in uno scope esterno |
| W006 | `ModuleNameCollision` — lo stesso nome di modulo è dichiarato sia da un file sia inline |

Ogni codice è sopprimibile individualmente con `@allow(W0NN)` sul
modulo o sull'elemento interessato.

## Vedi anche {#see-also}

- **[Strumenti → pacchetti cog](/it/docs/tooling/cog-packages)** — come i
  moduli si mappano sull'unità di distribuzione.
- **[Riferimento → verum.toml](/it/docs/reference/verum-toml)** — dichiarazione del profilo,
  gate delle funzionalità, sintassi delle dipendenze.
- **[Architettura → compilazione incrementale](/it/docs/architecture/incremental-compilation)**
  — il meccanismo di cache e caricamento parallelo.
- **[Ricettario → aggiungere la verifica](/it/docs/cookbook/adding-verification)**
  — contratti di raffinamento tra moduli.
