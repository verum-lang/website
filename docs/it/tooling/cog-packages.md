---
sidebar_position: 3
title: Pacchetti cog
description: "Documentazione di Verum: Pacchetti cog."
locale: "it"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/it/docs/tooling/cog-packages"
---

# Pacchetti cog {#cog-packages}

Un **cog** è l'unità di distribuzione dei pacchetti in Verum. La CLI dei pacchetti
pubblica archivi sorgenti e metadati su un registro HTTP configurato. Gli archivi
compilati `.vbca` dispongono di un [flusso di lavoro di precompilazione](/it/docs/reference/cli-commands#verum-cog-precompile) separato.

Il registro di riferimento implementa l'autenticazione bearer, l'ammissione
degli archivi e record di rilascio immutabili. Gli operatori possono usare lo
store predefinito su filesystem oppure selezionare PostgreSQL. Per controllare
localmente il proprio cog, esegui `verum package publish --dry-run`.

Un interprete macOS compilato con un archivio della libreria standard più
vecchio può effettuare il bind della propria porta TCP e accettare connessioni
senza restituire una risposta HTTP. Prima di caricare un pacchetto su
un'istanza self-hosted, invia una richiesta non autenticata
`GET /api/v1/cogs/publish`. Una rotta di pubblicazione funzionante restituisce
`405 Method Not Allowed` con `Allow: POST`. Questo verifica la rotta HTTP. Per
verificare la persistenza, pubblica su un registro di test, riavvialo con lo
stesso store e recupera il rilascio per nome e versione.

Per PostgreSQL, applica entrambe le migrazioni dello schema del registro in
ordine, assegna al suo ruolo di runtime `SELECT` e `INSERT` su
`public.verum_publications` e imposta `VERUM_REGISTRY_STORAGE=postgres`. La
migrazione di proiezione rifiuta una tabella legacy popolata; non inventa
metadati di rilascio mancanti.

L'adattatore memorizza il record completo e la sua proiezione di nome, versione e
indice in un'unica operazione di inserimento. Un nuovo tentativo identico deve
corrispondere ai byte e alla proiezione originali; contenuti diversi alle stesse
coordinate restituiscono un conflitto. I controlli a livello di PostgreSQL
esercitano scritture concorrenti, rollback e ripristino dopo un riavvio non
pulito. L'adattatore Verum ricompilato e l'intero flusso HTTP dalla pubblicazione
all'installazione richiedono ancora una validazione end-to-end. Vedi la
[configurazione del registro e i comandi di test](https://github.com/verum-lang/registry/blob/main/README.md).

## Avvio rapido {#quick-start}

Analizza e ispeziona versioni semantiche dei pacchetti usando
`core.base.semver.SemVer`, in corrispondenza delle stringhe di versione
dichiarate in `Verum.toml`:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## Configurare un registro {#configure-a-registry}

Imposta esplicitamente l'URL di base del registro nel `Verum.toml` del progetto:

```toml
[registry]
index = "https://registry.example.com"
```

Sostituisci l'URL di esempio con l'indirizzo del tuo registro. Nonostante il
nome del campo, questo è l'URL di base: le operazioni sui pacchetti accodano
`/api/v1` e il rispettivo endpoint. Non includere `/api/v1` in `index`.

`verum package publish`, `search` e `install` utilizzano questa impostazione. Un
manifesto di progetto non valido provoca un errore invece di selezionare
silenziosamente un altro registro. Senza un'impostazione esplicita, le
operazioni basate su manifesto e quelle prive di progetto utilizzano la stessa
base predefinita, `https://vcogs.io`. Configura un URL quando utilizzi un
registro self-hosted. La selezione di un indirizzo predefinito non garantisce la
disponibilità del servizio.

Il [registro locale dei cog](/it/docs/tooling/cog-registry) è un catalogo
separato di manifesti di verifica, con i propri comandi `verum cog-registry`.

## Pubblicazione {#publishing}

Esegui questi comandi dal progetto cog:

```bash
verum package publish --dry-run
verum package publish
```

Una prova a vuoto (`--dry-run`) valida il manifesto e le dipendenze di
pubblicazione, crea l'archivio dei sorgenti, calcola il suo digest SHA-256 e
verifica i metadati di pubblicazione e i limiti di dimensione. Non carica nulla
né richiede un token di autenticazione. Al termine della validazione rimuove
l'archivio temporaneo.

La creazione dell'archivio verifica il completamento dello stream tar, dello
stream gzip e del flush finale dell'output. Un errore in una qualsiasi di queste
fasi fa fallire il comando prima del caricamento, anche durante un dry run.

Un caricamento reale legge `VERUM_REGISTRY_TOKEN` oppure il file delle
credenziali (`<config_dir>/verum/credentials`, cercando una riga
`token = "..."`) e invia una richiesta con autenticazione bearer. Fornisci il
token tramite la shell o la configurazione dei segreti CI. La CLI non dispone di
un sottocomando `login`.

La pubblicazione da un albero di lavoro Git con modifiche non sottoposte a commit
viene rifiutata a meno che non venga fornito `--allow-dirty`. Il dry run
consente un albero di lavoro sporco. Compilazione, test, linting e compatibilità
con una release precedente sono controlli separati; il comando di pubblicazione
non li esegue.

Il client accetta l'operazione come riuscita solo quando il registro restituisce
una ricevuta JSON il cui nome, versione e checksum dell'archivio corrispondono
alla richiesta. I reindirizzamenti in fase di pubblicazione vengono rifiutati.
Una ricevuta corrispondente attesta tali byte e coordinate; non certifica la
correttezza dei sorgenti né dimostra un'archiviazione durevole.

### Ammissione e rilasci immutabili {#admission-and-immutable-releases}

L'implementazione di riferimento per la pubblicazione verifica il digest
dell'archivio, l'integrità degli stream gzip e tar, i limiti delle risorse, i
percorsi relativi sicuri e la concordanza tra il `Verum.toml` alla radice e i
metadati dei sorgenti inviati prima di scrivere un rilascio. I percorsi
nell'archivio devono rimanere distinti dopo il case folding ASCII. Ad esempio,
`Verum.toml` e `verum.toml` non possono comparire entrambi nello stesso archivio.
Un file regolare e una directory non possono occupare lo stesso percorso, anche
quando una voce figlia implica la propria directory padre. Il registro rifiuta
inoltre collegamenti (link), stream incompleti e metadati discordanti.

Un unico record immutabile memorizza l'archivio esatto, i metadati completi,
l'editore e l'autorità autenticati e un timestamp del server. Una ricevuta di
successo segue la sincronizzazione dei file e delle directory. Un nuovo
tentativo identico da parte dello stesso editore e della stessa autorità
conserva il record e il timestamp originali, anche dopo una rotazione delle
credenziali o un riavvio. Una seconda pubblicazione valida con metadati, byte
dell'archivio, editore o autorità diversi per lo stesso nome e la stessa versione
produce un conflitto. I record memorizzati illeggibili o corrotti producono un
errore; non vengono mai trattati come rilasci assenti.

### Archivio dei sorgenti {#source-archive}

Il comando di pacchettizzazione crea un archivio tar compresso con gzip contenente:

```text
Verum.toml
src/               # file dalla directory dei sorgenti, quando presente
README.md          # prima variante di README disponibile, quando presente
LICENSE            # prima variante di LICENSE disponibile, quando presente
```

La voce del manifesto è sempre `Verum.toml`, anche per i progetti che utilizzano
il nome file legacy in minuscolo. I collegamenti simbolici e i file non regolari
in `src/` o nelle voci archiviate alla radice vengono rifiutati. Bytecode
compilato, documentazione API generata e certificati di prova non vengono
generati da questo comando.

I metadati di pubblicazione contengono identità, campi descrittivi, dipendenze,
feature e il checksum SHA-256 dei byte esatti dell'archivio. I limiti predefiniti
del client sono 256 KiB di metadati serializzati e 64 MiB di dati dell'archivio.

La pubblicazione dei sorgenti non accetta attestazioni di firma, prova, profilo,
IPFS o artefatti derivati. Il comando `package` individua comunque
automaticamente le chiavi di firma esistenti; se una chiave produce una firma, la
pubblicazione e il relativo dry run falliscono con un errore di attestazioni non
supportate (`unsupported-claims`). La pubblicazione firmata richiede un'ulteriore
integrazione.

## Dipendenze {#dependencies}

Le voci in `[dependencies]` possono usare un requisito di versione oppure una
dichiarazione dettagliata:

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

I metadati di pubblicazione proiettano la normale tabella `[dependencies]`; le
tabelle delle dipendenze di sviluppo e di build rimangono nel manifesto
archiviato. La loro validazione in fase di pubblicazione e la gestione lato
consumatore non sono ancora integrate. La pubblicazione preserva `features`,
`optional` e `default-features`, inclusi gli elenchi vuoti espliciti e i valori
`false`. Anche `default_features` è accettato nel manifesto. Una dipendenza
pubblicata dettagliata deve contenere un requisito di versione esplicito valido;
un `"*"` esplicito è consentito, mentre una versione mancante costituisce un
errore.

Verifica un [requisito di pubblicazione](/it/docs/reference/verum-toml#version-requirements)
con [`parse_cargo`](/it/docs/stdlib/base#version-requirements). La grammatica
estesa di `parse` accetta espressioni aggiuntive. Il solo parsing non risolve né
installa una dipendenza.

Per lo sviluppo è possibile dichiarare sorgenti locali e Git:

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

Il formato di pubblicazione dei sorgenti non può rappresentare `path`, `git`,
`branch`, `tag` o `rev`. La pubblicazione rifiuta una dipendenza che contenga
uno qualsiasi di questi campi, anche quando fornisce anche una versione.
Sostituisci esplicitamente le sorgenti di sviluppo con dipendenze di registro
prima di pubblicare; non esiste alcuna riscrittura automatica da percorso a
versione.

I campi sconosciuti nelle dipendenze dettagliate generano errori durante il
caricamento del manifesto. Campi quali `ipfs`, `registry`, `package` e
`workspace` non sono accettati dallo schema delle dipendenze della CLI.

La conservazione delle dichiarazioni delle feature nei metadati di
pubblicazione non garantisce l'attivazione completa delle feature lato
consumatore. Le dipendenze opzionali, le feature predefinite e l'unificazione
transitiva delle feature richiedono ancora un'integrazione end-to-end. Vedi il
[riferimento del manifesto](/it/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
per lo schema del progetto.

## Ricerca e installazione {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

Usa una versione esatta con `--version`. Sebbene l'argomento venga analizzato
come requisito di versione, questo comando passa il testo fornito all'endpoint
della versione; non seleziona un rilascio corrispondente da un intervallo.
Omettendo il flag viene utilizzato l'endpoint dell'ultima versione del registro.

L'installazione ottiene i metadati e l'archivio dal registro configurato,
controlla il checksum dell'archivio e verifica un'eventuale firma se i metadati
ne includono una. Aggiorna quindi la dipendenza del progetto e il lockfile. La
cache degli archivi si trova nella directory di cache del sistema operativo, in
`verum/cogs`.

L'installazione di un singolo pacchetto richiesto non stabilisce una chiusura di
dipendenze transitive risolta e verificata. Esegui la build e i test del
progetto dopo averne modificato le dipendenze; un download riuscito da solo non
equivale all'accettazione della build.

## Modello di fiducia {#trust-model}

Il confronto del checksum stabilisce la concordanza con i metadati recuperati.
Non autentica in modo indipendente l'editore. La verifica della firma, quando i
metadati ne includono una, è distinta dalla decisione su quali chiavi degli
editori ritenere fidate. Non esiste alcuna opzione dei pacchetti che richieda un
editore fidato o un livello di verifica specificato.

Prima di scaricare un archivio, l'installazione richiede un report delle
vulnerabilità al registro configurato per il cog e la versione selezionati. Una
risposta HTTP non riuscita, un errore di trasporto, un report malformato o un
report che nomina un cog o una versione diversa arrestano l'installazione.
Questi errori si verificano prima di scaricare o mettere in cache un archivio e
prima di modificare il manifesto del progetto o il lockfile.

Un report valido contenente avvisi produce avvertimenti e l'installazione
prosegue. «No known vulnerabilities» viene stampato solo per una risposta
riuscita con un report valido, corrispondente e vuoto. Descrive il report del
registro; non stabilisce che il pacchetto sia sicuro.

Vedi [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)
per la validazione del report e
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
per la sequenza di installazione.

## Gestione delle dipendenze {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` accetta `--version` (con valore predefinito `"*"` se omesso) e
`--dev` o `--build` per selezionare `[dev_dependencies]` o `[build_dependencies]`
al posto di `[dependencies]`. `deps remove` rimuove soltanto dalla tabella
selezionata quando viene specificato `--dev` o `--build`, oppure da tutte e tre
le tabelle quando non viene fornito alcun flag. `deps list` stampa
`[dependencies]` e `[dev_dependencies]` (non `[build_dependencies]`).
`deps update` opera su `[dependencies]` e accetta facoltativamente il nome di un
pacchetto. Questi comandi non espongono alcun flag `--require-verification`.

`deps update` richiede una risposta riuscita dall'indice delle versioni. Errori
di rete e HTTP, risposte malformate e l'assenza di versioni corrispondenti non
ritirate (`non-yanked`) costituiscono errori, non l'indicazione che le
dipendenze siano aggiornate. Le letture dal registro e la risoluzione terminano
prima che il comando scriva il manifesto o il lockfile; un errore in questa fase
lascia entrambi i file invariati.

Il client richiede `GET /api/v1/cogs/{name}/index`, mantenendo l'eventuale
prefisso del percorso base configurato e codificando il nome del cog come un
unico segmento di percorso. Richiede HTTP `200`, identità del pacchetto
corrispondente, versioni esatte e checksum SHA-256 validi, e campi completi per
feature e stato di ritiro (`yank`). Versioni o chiavi JSON duplicate, risposte
parziali e reindirizzamenti sono errori. La risposta completa è limitata a 1 MiB
e 1024 versioni; il superamento di uno dei due limiti fallisce invece di
restituire un insieme di versioni troncato.

Il server di riferimento non fornisce ancora l'endpoint dell'indice delle
versioni necessario a `deps update`. La pubblicazione di un rilascio immutabile
non garantisce di per sé la disponibilità degli aggiornamenti delle dipendenze.

## Pubblicazione del workspace {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

Esegui questi comandi dalla radice del workspace. Selezionano prima
`Verum.toml`, ricorrendo al file legacy `verum.toml` quando il file canonico è
assente. Un manifesto canonico non valido è un errore anche se esiste anche un
file legacy valido. `workspace add` valida il membro prima di aggiungerne il
percorso; `workspace remove` accetta il percorso di un membro o il nome del
pacchetto. Entrambi rendono persistenti le modifiche di appartenenza nel
manifesto del workspace selezionato.

`workspace exec` esegue il comando fornito in sequenza nella directory di
ciascun membro dichiarato. Un manifesto del membro mancante o non valido, un
comando che non può avviarsi o un'uscita con codice diverso da zero di un
processo figlio fanno fallire il comando complessivo. Gli altri membri vengono
comunque tentati, quindi un'invocazione fallita può aver completato il lavoro in
alcuni membri.

Ogni invocazione di `package publish` applica i propri controlli sul manifesto e
sulle dipendenze. Non riscrive le dipendenze dei membri né fornisce un rilascio
multipacchetto atomico.

## Riferimenti implementativi {#implementation-references}

Il dispatch dell'eseguibile si trova in
[`PackageCommands` e `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs).
Il [gestore dei pacchetti](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
gestisce la creazione degli archivi e l'installazione; la
[proiezione delle dipendenze di pubblicazione](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
la [codifica delle richieste](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)
e la [verifica delle ricevute](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
definiscono il confine di ammissione lato client.

## Vedi anche {#see-also}

- [Sistema di build](/it/docs/tooling/build-system)
- [Riferimento del manifesto](/it/docs/reference/verum-toml)
- [API della libreria cog](/it/docs/stdlib/cog)
- [Bytecode VBC](/it/docs/architecture/vbc-bytecode)
