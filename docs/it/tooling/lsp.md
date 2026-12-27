---
sidebar_position: 4
title: LSP
description: Language Server Protocol 3.17 — diagnostica, completamento, hover, controesempi di raffinamento, suggerimenti CBGR.
locale: "it"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/it/docs/tooling/lsp"
---

# Language Server {#language-server}

`verum lsp` esegue un server **Language Server Protocol 3.17** su
stdin/stdout per impostazione predefinita, e supporta inoltre `--transport socket --port <PORT>`
(TCP su `127.0.0.1`) e `--transport pipe` (socket di dominio Unix
`/tmp/verum-lsp.sock` o named pipe Windows `\\.\pipe\verum-lsp`). Ogni editor principale
può connettersi. Il server condivide la propria infrastruttura di indicizzazione con
[Studio](/it/docs/tooling/studio) e con il REPL.

## Avvio rapido {#quick-start}

Apri questo file autonomo in qualsiasi editor con supporto LSP per ispezionare le firme dei raffinamenti al passaggio del cursore, i livelli di prestito CBGR e la diagnostica in tempo reale da `verum lsp`:

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## Verificare la configurazione LSP in 60 secondi {#verify-lsp-in-60-seconds}

1. **Conferma che il binario del server si avvii:** esegui `verum lsp --help` e verifica che il tuo editor punti allo stesso eseguibile `verum` presente su `PATH` (usa `verum doctor` per verificare la disponibilità dei metadati della stdlib).
2. **Verifica la modalità di trasporto:** la maggior parte degli editor avvia `verum lsp` su stdio; per debugging remoto o ispezione manuale, passa `--transport socket --port 9257` oppure `--transport pipe`.
3. **Ispeziona l'ambito dell'analisi live:** passa il cursore su un simbolo del preludio (`List`, `Maybe`) o su un import `mount core.*`. Se la diagnostica segnala metadati della stdlib mancanti in un host autonomo, verifica che l'artefatto `.core_metadata` incorporato nel binario release sia intatto.
4. **Allinea la modalità script rispetto a modulo:** i file privi di frontmatter `#!` o `// /// script` usano la sintassi dei moduli per impostazione predefinita; apri gli script di prova di primo livello con `languageId: "verum-script"` oppure aggiungi un'intestazione script.
5. **Conferma i controlli sull'intero progetto:** l'LSP verifica i buffer aperti e le dichiarazioni delle dipendenze referenziate per fornire un feedback a bassa latenza; esegui `verum check` o `verum verify` dalla CLI per la compilazione dell'intero progetto e l'accettazione dei contratti.

## Funzionalità {#features}

### Diagnostica {#diagnostics}

I documenti aperti vengono analizzati sintatticamente e verificati nei tipi rispetto a una generazione
catturata dei sorgenti di progetto. Il servizio condivide la risoluzione dei candidati di modulo,
la visibilità delle esportazioni, la risoluzione delle importazioni e la preparazione delle dichiarazioni
con il compilatore. Tipi, funzioni, alias e riesportazioni del progetto alimentano quindi la diagnostica,
il completamento dei nomi importati, l'hover e la navigazione alle definizioni a partire dallo stesso
registro dei sorgenti.

I file sorgente che iniziano con `#!` (tolleranti al BOM UTF-8) o con un blocco di frontmatter inline
`// /// script` vengono analizzati come script. Le loro istruzioni di primo livello
utilizzano lo scope script del compilatore e la diagnostica conserva le posizioni
sorgente originali. Quando un blocco di frontmatter `// /// script` ... `// ///`
dichiara dipendenze `path` locali — in forma di array di tabelle
(`dependencies = [{ name = "helper", path = "./helper" }]`) o di tabella
(`[dependencies]` / `helper = { path = "./helper" }`) — il language server
estrae e risolve automaticamente tali moduli locali per diagnostica, hover,
completamento e go-to-definition senza richiedere un `verum.toml`. I file
privi di intestazione script usano per impostazione predefinita la sintassi dei moduli. I client possono
aprire esplicitamente una voce con `languageId: "verum-script"` per consentire istruzioni di primo livello,
oppure `"verum"` per preservare le dichiarazioni sorgente. La modalità appartiene a quel
documento, partecipa alla revisione del progetto e sopravvive alle modifiche incrementali.
Non autorizza la sintassi script nei file importati. Per cambiare modalità,
chiudere e riaprire il documento con il corrispondente language ID. Studio
espone questa politica condivisa nelle proprie opzioni di esecuzione.

Un manifest `Verum.toml` o `verum.toml` fornisce il nome del cog e le dipendenze
di percorso locali, e seleziona `src/` come radice dei sorgenti quando tale directory esiste.
Senza un manifest, la directory del workspace rimane la radice dei sorgenti. I buffer
aperti sovrascrivono i contenuti acquisiti su disco. Le modifiche ai contenuti effettivi delle dipendenze
riverificano i consumer aperti, inclusi i consumer la cui versione del documento non è cambiata.
L'apertura o la chiusura di un sorgente salvato invariato riutilizza l'analisi degli altri documenti.
La chiusura di una dipendenza modificata nel layout dei sorgenti ne ripristina i contenuti su disco e
invalida i consumer quando tali contenuti differiscono. La chiusura di un file mai salvato rimuove le sue
dichiarazioni dalla generazione. Il riutilizzo si basa sui dati effettivi del modulo letti dal
checker, inclusi lookup falliti e alias. Modifiche non correlate possono conservare un controllo
completato facendo avanzare la sua ricevuta di generazione del progetto. Riesportazioni, modifiche
osservate alle dichiarazioni e importazioni nuovamente risolvibili invalidano tale riutilizzo;
una scansione del catalogo dipende in modo conservativo dall'intero catalogo. Le notifiche del file watcher
e le richieste di analisi rilevano inoltre i sorgenti su disco e i manifest modificati.

Le voci aperte all'interno del progetto ma al di fuori della radice dei sorgenti configurata
partecipano anch'esse all'analisi. La loro appartenenza al modulo relativa al progetto e i byte esatti
del buffer entrano nella stessa generazione dei sorgenti; il servizio non ha bisogno di
salvarli prima né di cercare in directory aggiuntive. Queste voci partecipano
mentre sono aperte. Importazioni, tipi e navigazione utilizzano lo stesso registro dei normali
sorgenti di progetto. Due file sorgente che rivendicano lo stesso modulo vengono rifiutati come
ambigui; nessun file prevale sull'altro. La modalità script esplicita non
aggira questa regola né consente a una voce di sostituire un modulo di libreria installato.
L'appartenenza al modulo è preservata quando lo spazio dei nomi del progetto è configurato. I moduli
locali e delle dipendenze con lo stesso suffisso mantengono identità distinte; una
richiesta relativa ambigua deve essere qualificata anziché selezionarne una in base all'ordine
di registrazione.

Ogni insieme diagnostico pubblicato include la propria versione del documento; le richieste di snapshot
restituiscono inoltre un hash di generazione del progetto derivato dai sorgenti effettivi, dalla configurazione
del progetto e dall'identità delle librerie. Le versioni dei documenti e le incarnazioni di riapertura
restano guardie di pubblicazione separate. Generazioni diagnostiche obsolete non possono sostituire
i risultati correnti. `verum/getProfile` riporta i controlli di progetto completati in
`compilationMetrics.projectChecks`, rendendo osservabile il riutilizzo dei documenti invariati. Le posizioni
utilizzano colonne UTF-16 LSP, inclusi i caratteri non-BMP e i terminatori di riga CRLF. Senza una
radice del workspace, l'analisi rimane locale al modulo.

La CLI release fornisce a questo servizio i propri metadati di tipo della libreria standard
incorporati. Le importazioni di libreria utilizzano la proiezione di esportazione dei moduli e il type
checker del compilatore, incluse la proprietà delle dichiarazioni, la visibilità pubblica, le costanti e i
valori statici. Gli snapshot includono `library_metadata.sha256`; l'identità dell'artefatto partecipa
anch'essa all'hash di generazione del progetto. I simboli di libreria privi di testo sorgente
forniscono informazioni di tipo senza una posizione di navigazione inventata.

Gli host autonomi possono fornire il corrispondente artefatto release `.core_metadata`.
Senza di esso, `analysis_scope` segnala l'analisi con i soli builtin. I cog binari
installati dal registro non vengono caricati dal servizio dell'editor. Il seeding dei protocolli
blanket per soli sorgenti rimane una responsabilità del compilatore. Un elenco di diagnostica vuoto
copre i corpi dei moduli aperti e le dichiarazioni delle dipendenze disponibili, non ogni corpo di dipendenza
né i contratti dell'intero progetto. Usare il project checker da CLI per l'accettazione della build. Il lint
opzionale su disco viene eseguito soltanto quando il sorgente salvato corrisponde al buffer; la validazione dei
raffinamenti al cursore è una richiesta separata.

Gli intervalli diagnostici appartengono al file e alla revisione sorgente che li hanno prodotti.
Gli errori scoperti durante l'importazione di una dipendenza vengono pubblicati per quella dipendenza,
inclusi i file chiusi; le risposte diagnostic pull li includono come report di documenti correlati.
Gli snapshot dei documenti li espongono in `dependency_diagnostics`, con l'URI del sorgente e lo
SHA-256, separatamente dalla diagnostica per il buffer corrente.
Le colonne Unicode utilizzano coordinate UTF-16 LSP.

Le richieste `verum/documentSnapshot` e `verum/projectSnapshot` espongono queste
stesse dichiarazioni, binding risolti, hash dei sorgenti, revisione del progetto e problemi di acquisizione
a Studio, alla vista Architecture di VS Code e agli strumenti agente revisionati. L'acquisizione dei sorgenti
è limitata a 4.096 file, 512 KiB per file e 64 MiB totali; il superamento di un limite segnala
analisi non disponibile anziché conservare una generazione precedente.
Directory esplicite di librerie sorgente possono essere fornite tramite la mappa di avvio
`initializationOptions.libraryRoots` dal nome del cog alla radice assoluta dei sorgenti.
La selezione personalizzata delle feature di build, i mount relativi al file e il caricamento degli archivi binari
rimangono responsabilità della build del compilatore.

### Albero sintattico lossless per l'IDE {#lossless-ide-syntax-tree}

I documenti aperti vengono analizzati tramite la pipeline dell'albero sintattico incrementale lossless
(`LosslessParser` / `EventBasedParser` con `AstSink`), preservando il testo sorgente
round-trip alla lettera insieme all'AST semantico usato per diagnostica,
navigazione e refactoring.

Le dichiarazioni di protocollo in ogni grafia superficiale — `protocol`,
`context protocol`, `context type ... is protocol`, `type ... is protocol` e
`unsafe type ... is protocol` — delegano direttamente alla grammatica canonica del
compilatore anziché a un parser ridotto separato. Sia l'albero sintattico concreto
lossless sia il carrier canonico `TypeDecl` del protocollo abbassato conservano l'identità esatta
di `FileId`, span precisi al byte, attributi esterni contigui precedenti
(come `@cfg` e `@deprecated`), modificatori di visibilità (incluso `public(in ...)`
ristretto), parametri generici, vincoli `extends`, clausole `where` e
`where meta`, tipi e costanti associati e firme dei metodi di contesto.
Quando il recupero sintattico interviene all'interno di una dichiarazione di protocollo malformata,
ogni diagnostica recuperata dal parser viene emessa esattamente sullo span del token errato.

### Navigazione del codice {#code-navigation}

- **Vai alla definizione / dichiarazione / definizione di tipo / implementazione.**
- **Trova riferimenti** — inclusi i dispatch dei metodi di protocollo.
  Per una funzione montata, il server segue la dichiarazione attraverso i file
  aperti, incluse le chiamate tramite un alias di importazione. Un binding locale con lo
  stesso nome appartiene a una dichiarazione diversa.
- **Simboli del documento** — albero comprimibile degli elementi di primo livello.
- **Simboli del workspace** — ricerca fuzzy attraverso i cog.
- **Evidenziazioni e collegamenti nel documento** — evidenziazione dello stesso simbolo e
  collegamenti `mount` cliccabili.
- **Intervalli di selezione e compressione** — espansione/contrazione della selezione consapevole
  della sintassi e folding del codice.
- **Gerarchia delle chiamate** — chi chiama questa funzione, chi viene chiamato da essa.
- **Gerarchia dei tipi** — chi implementa questo protocollo, chi lo estende.
- **Code lens e valori di debug inline** — punti di ingresso eseguibili e ispezione
  dei valori del debugger.

### Modifica {#editing}

- **Completamento** — sensibile al contesto, metodi di protocollo dopo `.`,
  completamenti di pattern in `match`, elementi del modulo dopo `mount`.
  Gli argomenti di attributo con un insieme finito di valori ammessi emettono snippet
  di scelta LSP: digitando `@inline(` vengono proposti `always | never | hint | release`
  inline; `@repr(` propone `C | packed | transparent | cache_optimal`;
  `@optimize(` propone `none | size | speed | balanced`;
  `@device(` propone `cpu | gpu`.
- **Aiuto alla firma** — suggerimenti live sugli argomenti durante la digitazione di una chiamata.
- **Hover** — tipo completo, raffinamenti, contratti, attributi, commenti doc
  e proprietà **effettive** calcolate (es. «promosso a `&checked`»).
- **Suggerimenti inlay**:
  - Tipi inferiti sui binding `let`.
  - Livello CBGR (`&T` → `&checked T` dopo la promozione).
  - Bit di capability (`Database with [Read]`).
  - Clausole di contesto `using [...]` (quando implicite).
  - Predicati di raffinamento (quando inferiti).
- **Rinomina** — consapevole dei simboli, rispetta la visibilità.
  Per le funzioni montate, aprire i file importatori prima di rinominare la
  dichiarazione. Se il grafo del progetto identifica un importatore chiuso, il
  server rifiuta la rinomina per evitare una modifica parziale. Rifiuta inoltre
  modifiche ambigue e cambiamenti che sovrascriverebbero un alias di importazione locale.
- **Azioni sul codice**:
  - Auto-importazione.
  - Derivazione dei metodi di protocollo mancanti.
  - Aggiunta dell'annotazione `@verify(...)`.
  - Suddivisione / unione dei rami `match`.
  - Promozione a `&checked` dove la dimostrazione ha successo.
  - Conversione di `if let` in `match`.
  - Espansione inline delle macro.
  - «Estrai funzione» con propagazione automatica di `using [...]`.

### Formattazione {#formatting}

- **Formattazione di intero file, intervallo e durante la digitazione** (attivata su `}`, `;`, `\n` e
  `>` per le pipeline `|>`) tramite `verum fmt` (con fallback integrato nell'LSP quando
  `fmt.enabled` è `false`).
- Configurabile tramite `[fmt]` (o `[format]`) in `verum.toml` o `.verum.toml`:

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### Refactoring {#refactoring}

- **Estrai funzione / variabile.**
- **Inserisci inline funzione / variabile.**
- **Converti forma di raffinamento** — inline ↔ a livello di tipo ↔
  clausola `requires` esplicita.
- **Solleva / abbassa** — sposta un binding verso l'alto o verso il basso nella struttura dei blocchi.
- **Desugar** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`.

### Token semantici {#semantic-tokens}

Evidenziazione della sintassi a grana fine basata sull'analisi statica:

- Distingue variabili **non utilizzate** / mutate / spostate.
- Colora in modo diverso i **riferimenti portatori di capability**.
- Indica i percorsi di codice **verificati** rispetto a quelli non verificati.
- Tonalità diversa per funzioni **pure** rispetto a funzioni che usano contesti o producono effetti collaterali.

## Configurazione {#configuration}

Il server rispetta ogni opzione di configurazione inviata dal client tramite
`initializationOptions` (all'avvio) **e** tramite
`workspace/didChangeConfiguration` (a caldo, senza riavvio). Gli oggetti
annidati `{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
inviati tramite `workspace/didChangeConfiguration` vengono appiattiti sulle
stesse chiavi di `LspConfig` mostrate di seguito.

### Chiavi di `initializationOptions` {#initializationoptions-keys}

| Chiave | Tipo | Predefinito | Scopo |
|-----|------|---------|---------|
| `enableRefinementValidation` | bool | `true` | Interruttore principale per la diagnostica dei raffinamenti. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | Scadenza per singola chiamata: 100 ms, 1 s oppure il valore configurato di `verificationTimeout`. |
| `showCounterexamples` | bool | `true` | Include controesempi concreti nella diagnostica. |
| `maxCounterexampleTraces` | int | `5` | Limite massimo ai passi della traccia di esecuzione in un controesempio. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | Strategia di verifica agnostica rispetto al solver per la validazione dei raffinamenti al cursore (`"disabled"` disabilita le interrogazioni al worker e restituisce `unknown`). |
| `verificationTimeout` | int (ms) | `50` | Timeout di verifica per singola query nella validazione live al cursore (accetta anche l'alias `smtTimeout`). |
| `cacheValidationResults` | bool | `true` | Mette in cache le query di verifica in modo da non rieseguire i raffinamenti invariati. |
| `cacheTtlSeconds` | int | `300` | TTL delle voci nella cache. |
| `cacheMaxEntries` | int | `1000` | Capacità della cache. In caso di riduzione, le voci più vecchie vengono rimosse. |
| `cbgrEnableProfiling` | bool | `false` | Attiva la strumentazione di profiling a runtime per CBGR (riferimenti generazionali basati su capability). |
| `cbgrShowOptimizationHints` | bool | `false` | Suggerimenti inlay CBGR opzionali (badge `0ns` / `~1.5ns`). |
| `verificationShowCostWarnings` | bool | `true` | Pubblica diagnostica quando una funzione è lenta da verificare. |
| `verificationSlowThresholdMs` | int | `5000` | Soglia oltre la quale una funzione viene considerata «lenta». |
| `lint.enabled` | bool | `true` | Esegue `verum lint` sui documenti salvati durante la pubblicazione della diagnostica (alias piatto: `lintEnabled`). |
| `lint.profile` | string \| null | `null` | Opzione `--profile NAME` facoltativa inoltrata a `verum lint` (alias piatto: `lintProfile`). |
| `lint.binary` | string \| null | `null` | Percorso esplicito al binario `verum` per il linting (`null` usa `PATH`; alias piatto: `lintBinary`). |
| `fmt.enabled` | bool | `true` | Instrada `textDocument/formatting` attraverso `verum fmt` (`false` ripiega sul formattatore interno all'LSP; alias piatto: `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | Percorso esplicito al binario `verum` per la formattazione (`null` usa `PATH`; alias piatto: `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | Mappa di avvio opzionale dal nome del cog alla directory radice assoluta dei sorgenti per le librerie sorgente. |

Il server applica queste chiavi una volta al momento di `initialize` e le riapplica
ogni volta che riceve `workspace/didChangeConfiguration`. La cache
viene ridimensionata (`resize`) sul posto — le voci calde sopravvivono quando la nuova capacità
lo consente. Si noti che `verum_lsp` legge la propria configurazione da
`initializationOptions` e `workspace/didChangeConfiguration` dell'LSP, non da una
sezione `[lsp]` in `verum.toml`.

### Sovrascritture lato editor (VS Code) {#editor-side-overrides-vs-code}

L'estensione VS Code contribuisce queste impostazioni `verum.*` in `settings.json`
e inoltra le chiavi rivolte al server all'avvio e alle modifiche di
configurazione a caldo:

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="Schema di VS Code vs. opzioni complete di inizializzazione LSP"}
`verum.lsp.smtTimeout` viene inoltrato come `smtTimeout` (che `verum lsp` accetta
insieme a `verificationTimeout`). Le chiavi aggiuntive lato server
`verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*` e
`libraryRoots` vengono accettate direttamente da `verum lsp` tramite
`initializationOptions` dell'LSP (ad esempio in Neovim o in client LSP
personalizzati) anziché essere dichiarate come impostazioni nel manifest
dell'estensione VS Code.
:::

### Metodi JSON-RPC personalizzati `verum/*` — architettura {#custom-verum-json-rpc-methods-architecture}

I metodi `verum/*` supportati sono elencati sotto [Estensioni LSP personalizzate](#custom-lsp-extensions). Il loro percorso di chiamata è:

1. Il client invia `verum/validateRefinement` (o simile) sul trasporto
   stdio / TCP / pipe.
2. Il router LSP smista al corrispondente metodo asincrono `handle_*`,
   registrato tramite la catena standard dei metodi personalizzati.
3. Gli handler di raffinamento acquisiscono il documento aperto e analizzano esattamente quel sorgente.
   La validazione invia il lavoro SMT a un thread dedicato `verum-smt-worker`. Una risposta
   viene rifiutata se il documento è stato modificato, chiuso o riaperto durante l'analisi.
4. Il thread worker possiede in modo esclusivo il contesto dell'adattatore del solver; restituisce
   `SmtCheckResult` tramite un `tokio.sync.oneshot`. Soltanto tipi `Send`
   attraversano il confine di await.
5. `getEscapeAnalysis` e `getProfile` non toccano il livello SMT — vengono eseguiti
   direttamente nel contesto asincrono dell'handler.

Superfici complementari lato client:

- `verum.showEscapeAnalysis` (comando VS Code) riposiziona il cursore
  e invoca `editor.action.showHover` — il riquadro hover contiene già
  l'intero markdown CBGR restituito dal server.
- Le correzioni rapide e la promozione a checked sono disponibili anche tramite
  lo standard `textDocument/codeAction`, che l'LSP instrada già.
- I comandi CLI `verum profile` / `verum verify --profile` restano
  i punti di ingresso non interattivi.

## Integrazione negli editor {#editor-integration}

### VS Code {#vs-code}

Installare [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) dal Marketplace oppure eseguire il comando seguente in un terminale. L'estensione richiede VS Code 1.150 o successivo.

```bash
code --install-extension MaximSereda.verum-vscode
```

Funzionalità esclusive dell'estensione VS Code:

- Esploratore inline dei controesempi.
- Code lens «Run test at cursor».
- Validazione esplicita dei raffinamenti al cursore con esiti inconcludenti distinti.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### IDE JetBrains {#jetbrains-ides}

Installare il plugin **Verum** dal marketplace. Registra un client
LSP nativo ed espone le correzioni rapide specifiche di Verum nel menu
delle intenzioni di IntelliJ.

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / qualsiasi editor compatibile con LSP {#kate-sublime-any-lsp-capable-editor}

Configurazione LSP generica: comando `verum lsp`, marcatore di radice `verum.toml`,
tipo di file `.vr`.

## Estensioni LSP personalizzate {#custom-lsp-extensions}

Oltre allo standard LSP 3.17, il server Verum instrada questi metodi JSON-RPC:

| Metodo                       | Scopo                                                                                                     |
|------------------------------|-------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource`         | Restituisce il testo sorgente della libreria standard incorporata per un URI di modulo `core.*` (usato per «Vai alla definizione» nella stdlib). |
| `verum/validateRefinement`   | Valida il raffinamento alla posizione del cursore; restituisce `{ status, valid, diagnostics, performance_ms }` con controesempi e modifiche di correzione rapida. |
| `verum/promoteToChecked`     | Aggiorna `&T` → `&checked T` con commento di dimostrazione; restituisce i `TextEdit` da applicare.                           |
| `verum/inferRefinement`      | Inferisce il tipo di raffinamento più stretto per un simbolo dai suoi utilizzi; restituisce `{ inferred_type, confidence, usages, edits }`. |
| `verum/getEscapeAnalysis`    | Report di analisi di escape CBGR per il sigillo di riferimento sotto il cursore; restituisce `{ markdown, range, sigil, tier, derefCostNs, promotable }`. |
| `verum/getProfile`           | Restituisce il riepilogo di compilazione / profiling CBGR per singolo documento memorizzato in cache, usato dalla webview della dashboard.           |
| `verum/documentSnapshot`     | Restituisce `verum-document-analysis/1` per un documento aperto (hash del sorgente, versione, diagnostica, dichiarazioni, contesti, mount, diagnostica delle dipendenze). |
| `verum/documentEvidence`     | Restituisce evidenze strutturate di verifica e analisi per lo snapshot di un documento aperto.                          |
| `verum/projectSnapshot`      | Restituisce `verum-project-analysis/1` attraverso documenti aperti e dipendenze sorgente (`coverage: "open-documents-and-source-dependencies"`), incluse topologia delle importazioni e metadati di libreria. |
| `verum/checkSnapshot`        | Verifica un documento aperto (percorso caldo) o un sorgente bozza alternativo transitorio ripristinando il buffer aperto al ritorno. |

Questi metodi sono registrati tramite la catena dei metodi personalizzati
del servizio LSP. La sessione dell'adattatore SMT che guida i metodi di raffinamento
viene eseguita su un thread OS dedicato (`verum-smt-worker`)
isolato dal runtime asincrono, così che i future che attraversano il vincolo
`Send` non catturino mai tipi di binding dell'adattatore non-`Send`.

## Revisioni dell'analisi ed esiti della verifica {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot` accetta `{ textDocument: { uri }, version }` e restituisce
`verum-document-analysis/1`: l'hash esatto del sorgente, la versione, la diagnostica del compilatore,
gli intervalli delle dichiarazioni, i requisiti di contesto e i mount. Una versione non corrispondente viene
rifiutata con `ContentModified`. `verum/documentEvidence` esamina evidenze strutturate
per lo snapshot di un documento aperto, mentre `verum/checkSnapshot` verifica il buffer
aperto a caldo oppure un sorgente bozza transitorio ripristinando il buffer aperto
all'uscita. `verum/projectSnapshot` restituisce `verum-project-analysis/1`
attraverso i documenti aperti e le dipendenze sorgente con
`coverage: "open-documents-and-source-dependencies"`; non costituisce una dimostrazione
sull'intero progetto. [Studio](./studio.md) e l'[estensione VS Code](./vscode-extension.md)
consumano queste proiezioni condivise.

I metodi di raffinamento utilizzano campi in snake_case: `text_document`, `include_proof`,
`inferred_type` e `performance_ms`. Il documento deve essere aperto nella sessione LSP.
`verum/validateRefinement` riporta uno dei seguenti stati:

| Stato | Significato |
|--------|---------|
| `valid` | L'obbligo di raffinamento selezionato è stato scaricato. |
| `invalid` | È stato trovato un controesempio per tale obbligo. |
| `unknown` | La validazione era disabilitata, non supportata dal worker selezionato, scaduta per timeout o inconcludente. |
| `not_applicable` | Non è stato trovato alcun obbligo di raffinamento supportato al cursore. |

Il campo di compatibilità `valid` è true soltanto per lo stato `valid`. Un obbligo
assente, un risultato mancante o un timeout non devono mai essere presentati come una dimostrazione.
Le cache di validazione sono vincolate al contenuto del sorgente, alla posizione del cursore, alla modalità e alla
configurazione. I risultati inconcludenti non vengono memorizzati in cache. Impostando
`verificationEngine` su `"disabled"` si ottiene `unknown` anziché dichiarare la
validità. Questa operazione al cursore non stabilisce la correttezza dell'intera funzione o
dell'intero progetto; utilizzare i comandi di verifica per tali obblighi.

## Prestazioni {#performance}

Il language server combina tre meccanismi incrementali per mantenere reattiva
la modifica su workspace di grandi dimensioni:

- **Impronta dell'interfaccia distinta tra dichiarazioni e corpi**: ciascun modulo calcola un
  hash insensibile agli span delle proprie dichiarazioni esportate separatamente dai corpi
  delle funzioni. Le modifiche limitate al corpo in una dipendenza riutilizzano i risultati di type-check in cache per
  i consumer invariati e aggiornano gli span delle definizioni sul posto senza
  rieseguire il type-check dei moduli dipendenti; le modifiche a firme o esportazioni riverificano
  i consumer interessati.
- **Worker di verifica lazy**: il thread worker dedicato alla verifica in background
  viene avviato in modo lazy alla prima richiesta di validazione di un raffinamento anziché
  durante l'avvio del server, mantenendo basso il tempo di cold-start per la modifica ordinaria.
  Le query di raffinamento rispettano le scadenze per singola chiamata e riutilizzano i risultati in cache su
  sorgente e impostazioni identici; un timeout della scadenza non conta mai come successo
  della verifica.
- **`CoreMetadataIndex` partizionato `VRMETA2`**: i metadati di tipo della libreria standard vengono
  caricati da un file collaterale partizionato `VRMETA2` che decodifica in anticipo solo la directory dei
  moduli (zero-copy per i metadati release incorporati) e decodifica
  su richiesta i singoli shard dei moduli stdlib man mano che le importazioni vi fanno riferimento.

## Log e diagnostica {#logging-and-diagnostics}

Poiché `stdout` e `stderr` trasportano lo stream JSON-RPC dell'LSP in modalità stdio,
`verum lsp` accoda i log di tracciamento del server in `/tmp/verum-lsp.log`:

```bash
tail -f /tmp/verum-lsp.log
```

È inoltre possibile impostare il livello di traccia LSP dell'editor su `"verbose"` per ispezionare
i messaggi JSON-RPC, le tempistiche delle richieste, i tassi di hit della cache e le decisioni
del worker di verifica direttamente nel pannello di output del proprio editor.

## Robustezza contro input avversariali {#robustness-against-adversarial-input}

L'LSP viene eseguito nel processo dell'editor o come sottoprocesso server
a lunga durata; un panic in qualsiasi handler di richiesta interrompe la connessione
del language server e costringe a un riavvio manuale. L'LSP di Verum mantiene un rigido
contratto **nessun panic su alcun input**: ogni punto di ingresso che acquisisce
testo arbitrario di un documento e una posizione del cursore deve terminare
senza andare in crash, anche su:

- **Cursori UTF-8 multi-byte** — accenti combinati (`U+0301`),
  code point del piano supplementare a 4 byte (`U+1F980`), identificatori CJK
  (`测试`, `函数`), lettere greche / cirilliche / ebraiche / arabe in posizione di
  identificatore o commento. La posizione del cursore trasportata dall'LSP può cadere
  all'interno di una sequenza multi-byte (arrotondamento di colonna UTF-16 ↔ UTF-8);
  il server allinea per difetto al confine di carattere precedente più vicino
  anziché andare in panic sullo slice.
- **Delimitatori sbilanciati** (es. `((((((`, `}}}}}}`,
  intercalati `({[<({[<({[<`).
- **Token troncati** — ogni parola chiave e forma strutturale tagliata
  a metà parola.
- **Input strutturali patologici** — generici annidati fino a 256 livelli,
  `match` con 1000 rami, catene di metodi da 1000 passi, 256 attributi `@inline`
  impilati, riga singola da 64 KB, documenti con 100K righe vuote.
- **Sequenze di escape malformate** in letterali stringa e carattere,
  incluse forme non terminate.
- **Byte NUL** in mezzo al sorgente.

Le primitive testuali sicure per UTF-8 del server risiedono in
`verum_common::text_utf8` e sono condivise tra LSP, REPL,
diagnostica e disassemblatore del bytecode:

- `clamp_to_char_boundary(text, byte_offset)` — arrotonda un offset in byte
  PER DIFETTO al confine di carattere precedente più vicino.
- `safe_prefix(text, byte_offset)` — sostituto sicuro per UTF-8 di `&text[..n]`.
- `truncate_chars(text, max_chars)` — troncamento per conteggio di caratteri
  (per gli snippet di anteprima diagnostica).
- `find_word_bounds(text, byte_offset, is_word_char)` — restituisce
  gli estremi iniziale/finale in byte della parola ai confini di carattere; usato da
  `prepare_rename`, `word_at_position`, `complete_at_position`.

Le primitive sono a zero allocazioni sul percorso caldo, usano solo la stdlib
(`is_char_boundary` / `char_indices`) ed eseguono in
`O(prefix-length)` — lo stesso limite asintotico del codice ad hoc difettoso
che sostituiscono.

## Vedi anche {#see-also}

- **[CLI](/it/docs/tooling/cli)** — sottocomando `verum lsp`.
- **[Studio](/it/docs/tooling/studio)** — workspace grafico che utilizza lo stesso servizio di linguaggio.
- **[REPL](/it/docs/tooling/repl)** — modalità interattiva orientata alla riga.
- **[Installazione](/it/docs/getting-started/installation)** — configurazione
  dell'editor.
