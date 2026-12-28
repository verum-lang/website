---
sidebar_position: 4
title: Verum Studio
description: Uno spazio di lavoro grafico basato su browser per la modifica di codice Verum in locale e su nodi remoti, debugging interattivo VBC, Proof Infoview, promozione CBGR, checkpoint e collaborazione revisionata con agenti.
locale: "it"
canonicalId: "tooling/studio"
canonicalSha256: "87516fbf362d7ece"
slug: "/it/docs/tooling/studio"
---

# Verum Studio {#verum-studio}

Verum Studio apre uno spazio di lavoro nel browser. Permette di modificare
sorgenti Verum, eseguire uno script, verificare un modulo oppure controllare un
teorema o un contratto di funzione finita mantenendo sorgente e risultati
visibili insieme. Per una visita visiva con schermate affiancate in tema Dark
e Light, consulta la **[panoramica di Verum Studio](/it/studio)**.

<StudioShot view="workspace" hydrate="visible" locale="it" />

## Tour di Studio in 5 minuti {#five-minute-studio-tour}

Nuovo su Verum Studio? Segui questi cinque passaggi per passare dall'avvio al debugging live e all'ispezione delle prove:

1. **Avvia:** esegui `verum studio ./my-project` (oppure lo standalone `verum-studio --workspace ./my-project`) e apri l'URL con token `http://127.0.0.1:<port>/#<token>` stampato nel terminale.
2. **Modifica e verifica:** apri qualsiasi file `.vr` nell'albero dello spazio di lavoro; diagnostica, tipi all'hover e completamento vengono eseguiti rispetto all'indice condiviso del compilatore e dell'LSP.
3. **Esegui o esegui il debug VBC:** avvia Run per trasmettere in streaming stdout/stderr nel pannello di output, oppure imposta un breakpoint nel margine e avvia il debugger VBC interattivo per ispezionare frame e variabili locali.
4. **Ispeziona prove e CBGR:** posiziona il cursore su un `theorem`, su un contratto `requires`/`ensures` o su un riferimento per visualizzare affiancati gli obblighi di Proof Infoview e i suggerimenti di promozione del livello CBGR.
5. **Checkpoint e revisione:** acquisisci un checkpoint dello spazio di lavoro prima di refactoring importanti o modifiche revisionate da agenti, quindi confronta le differenze o ripristina direttamente dal pannello dei checkpoint.

## Avviare uno spazio di lavoro {#start-a-workspace}

Compila l'host standalone di Studio e il worker per le prove sui sorgenti dal
repository Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Apri l'URL stampato dal processo. L'URL contiene le credenziali della sessione:
mantienilo privato. Le risorse dell'editor sono incluse nel pacchetto, quindi la
modifica e l'esecuzione locale non richiedono una CDN né un servizio Node.js in
esecuzione. Per ospitare Studio su un nodo remoto di sviluppo, build o GPU,
passa `--host` e `--port` (vedi
[Hosting locale e su nodi remoti](#local-and-remote-node-hosting) di seguito).

Senza un token, Studio mostra una pagina di connessione. Lo spazio di lavoro si
apre solo dopo che il server ha accettato le credenziali; Escape non aggira
questo passaggio. Il token viene memorizzato nella scheda corrente del browser e
verificato a ogni richiesta API. Un accesso di sessione rifiutato blocca
nuovamente lo spazio di lavoro preservando la bozza nell'editor.

Le build della CLI che includono Studio forniscono anche
`verum studio [WORKSPACE]`, con `verum playground` come alias. Usa `--codex` o
`--agy` per selezionare l'eseguibile locale del provider e `--proof` per
selezionare il worker di prova sui sorgenti. Studio cerca i nomi predefiniti
degli eseguibili in `PATH`.

### Hosting locale e su nodi remoti {#local-and-remote-node-hosting}

Sia `verum studio [WORKSPACE]` (alias `verum playground`) sia l'eseguibile
standalone `verum-studio` supportano sessioni locali su singolo host così come
l'hosting su server remoti di sviluppo, build o GPU:

| Flag CLI | Variabile d'ambiente | Predefinito | Scopo |
| --- | --- | --- | --- |
| `--host <IP_OR_HOST>` | `VERUM_STUDIO_HOST` | `127.0.0.1` | IP o hostname dell'interfaccia di bind (`127.0.0.1`, `::1`, `0.0.0.0`, `::` oppure un IP specifico LAN / WireGuard / Tailscale). |
| `--port <PORT>` | — | `0` | Porta TCP di ascolto esplicita per nodi remoti, reverse proxy o container (`0` seleziona una porta disponibile). |
| `--public-origin <ORIGIN>` (ripetibile) | `VERUM_STUDIO_PUBLIC_ORIGIN` (separato da virgole) | *(nessuno)* | Fissa gli header `Host` e `Origin` consentiti dietro un reverse proxy HTTPS (ad es. `https://studio.node1.example.com`). |
| `--token <TOKEN>` | `VERUM_STUDIO_TOKEN` | *(generato)* | Token di sessione pre-condiviso opzionale (`>= 24` caratteri stampabili diversi da whitespace). Se omesso, Studio genera un nuovo token CSPRNG a 256 bit all'avvio. |

Per impostazione predefinita, Studio si associa a `127.0.0.1` con protezione
rigorosa contro il DNS rebinding e accetta sia `127.0.0.1:<port>` sia
`localhost:<port>`, il che funziona direttamente tramite port forwarding SSH.

**1. Port forwarding SSH (bind di loopback predefinito):**

```bash
# Sul nodo remoto
verum studio /srv/project --port 7788

# Sulla macchina locale
ssh -L 7788:127.0.0.1:7788 user@remote-node
```

Apri nel browser locale l'URL `http://127.0.0.1:7788/...` (oppure
`http://localhost:7788/...`) stampato a schermo.

**2. Bind diretto su interfaccia WireGuard o Tailscale:**

```bash
verum studio /srv/project \
  --host 100.64.0.12 \
  --port 7788
```

Quando è associato a un IP specifico non di loopback senza `--public-origin`,
Studio fissa `Host` a quell'interfaccia e richiede che gli header `Origin` del
browser corrispondano allo stesso host e alla stessa porta.

**3. Reverse proxy HTTPS (nginx, Caddy, Traefik, Tailscale Serve):**

```bash
verum studio /srv/project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com \
  --token "$VERUM_STUDIO_TOKEN"
```

Studio fissa sia `Host` sia `Origin` alle origini pubbliche dichiarate e invia
automaticamente `X-Accel-Buffering: no` sul proprio stream Server-Sent Events
(`GET /events`) affinché i reverse proxy consegnino gli aggiornamenti in tempo
reale senza buffering.

**4. Bind su interfaccia wildcard (`0.0.0.0` o `::`) per container o nodi remoti:**

```bash
verum studio /srv/project \
  --host 0.0.0.0 \
  --port 7788 \
  --token "$VERUM_STUDIO_TOKEN"
```

Quando è associato a un indirizzo wildcard senza `--public-origin`, Studio
accetta qualsiasi header `Host` sintatticamente valido purché l'`Origin` del
browser corrisponda allo stesso host e alla stessa porta. Aggiungi
`--public-origin` ogni volta che desideri limitare `Host` e `Origin` a specifici
endpoint pubblici. All'avvio, Studio stampa l'URL di accesso con token
(`http://<bind>/#<token>`, oppure `<public-origin>/#<token>` insieme a
`Listening on: http://<bind>`) ed emette un promemoria sul trasporto in modalità
remota quando il bind supera il loopback.

:::caution{title="Sicurezza e confini di esecuzione"}
L'autenticazione con token Bearer a tempo costante è obbligatoria per ogni
richiesta `/api` ed `/events`, e le richieste CSRF cross-origin vengono
rifiutate. Studio comunica in HTTP semplice sul proprio listener associato:
termina sempre la cifratura del trasporto tramite un reverse proxy HTTPS,
WireGuard, Tailscale o un tunnel SSH quando esponi Studio oltre il loopback. I
programmi inviati vengono eseguiti con i permessi del sistema operativo
dell'account sull'host remoto: apri ed esegui solo codice di cui ti fidi. I
budget esterni di tempo reale e output sono limiti di risorse, non una sandbox
del sistema operativo. La modifica collaborativa multi-utente non è supportata.
:::

## Organizzare lo spazio di lavoro {#arrange-your-workspace}

Le frecce nelle intestazioni dei pannelli comprimono Esplora e Collaboratore in
barre strette con lo stato dei file e degli agenti, e Risultati in una striscia
riepilogativa. Seleziona una barra o la freccia di Risultati per ripristinare il
pannello. Trascina un divisore per ridimensionare un pannello; con il divisore
selezionato, usa i tasti freccia, Home o End oppure Invio per comprimerlo. Le
dimensioni dei pannelli e le preferenze di compressione vengono salvate in questo
browser. L'intestazione fornisce la palette dei comandi, gli interruttori dei
pannelli, il cambio di tema e Impostazioni. Passa con il puntatore su un'icona
di azione o selezionala da tastiera per vederne l'etichetta. Il pulsante del
tema scorre direttamente tra Sistema, Chiaro e Scuro; Sistema segue la
preferenza del tuo sistema operativo.

Studio preserva lo spazio per l'editor man mano che la finestra si restringe.
L'espansione di un pannello laterale gli dà priorità quando entrambi i pannelli
laterali non possono stare nello spazio disponibile. Sugli schermi piccoli, usa
la navigazione inferiore per cambiare riquadro. Nelle finestre basse,
l'espansione di Risultati utilizza l'area centrale; la sua compressione riporta
all'editor. Le barre di scorrimento rimangono discrete a riposo e compaiono
durante l'interazione.

L'editor supporta una **barra multi-scheda** per mantenere aperti
contemporaneamente più file dello spazio di lavoro, insieme ai controlli per
**dimensione del carattere** e **legature di programmazione** in
**Impostazioni** (salvati per browser insieme al layout dei pannelli e alle
scelte del tema).

## Comandi da tastiera {#keyboard-commands}

<StudioShot view="commands" hydrate="visible" locale="it" />

Apri la **Palette dei comandi** con Command/Ctrl + Shift + P o con la relativa
icona nell'intestazione. Cerca per nome tradotto del comando o identificatore
stabile del comando, usa Su/Giù per selezionare e Invio per eseguire. Escape
chiude la palette e ripristina il focus. I comandi non disponibili restano
visibili ma non possono essere eseguiti. I comandi della palette e i pulsanti
della barra degli strumenti utilizzano le stesse azioni e gli stessi controlli
di disponibilità.

| Azione | Scorciatoia predefinita |
| --- | --- |
| Palette dei comandi | Command/Ctrl + Shift + P |
| Scorciatoie da tastiera | F1 |
| Impostazioni | Command/Ctrl + Virgola |
| Trova un file del progetto | Command/Ctrl + P |
| Mostra/nascondi Esplora | Command/Ctrl + B |
| Mostra/nascondi Collaboratore | Command/Ctrl + Shift + B |
| Mostra/nascondi Risultati | Command/Ctrl + J |
| Focus su editor / collaboratore / risultati | Alt + 1 / 2 / 3 |
| Salva sorgente | Command/Ctrl + S |
| Esegui sorgente, con l'editor attivo | Command/Ctrl + Invio |
| Verifica modulo, con l'editor attivo | Command/Ctrl + Shift + Invio |
| Verifica una dichiarazione, con l'editor attivo | Alt + Shift + Invio |
| Trova nel sorgente | Command/Ctrl + F |
| Ricerca nello spazio di lavoro | Command/Ctrl + Shift + F |
| Vai alla riga | Alt + G |
| Vai alla definizione | F12 |
| Anteprima definizione | Alt + F12 |
| Vai all'implementazione | Alt + Shift + F12 |
| Trova tutti i riferimenti | Shift + F12 |
| Simboli del documento / Simboli dello spazio di lavoro | Command/Ctrl + Shift + O / Alt + Shift + O |
| Gerarchia delle chiamate | Alt + Shift + H |
| Mostra tipo e documentazione | Command/Ctrl + Shift + Spazio |
| Naviga indietro / avanti | Ctrl + F12 / Ctrl + Shift + F12 |
| Diagnostica successiva / precedente nell'editor | F8 / Shift + F8 |
| Rinomina simbolo tra i file | F2 |
| Formatta documento | Alt + Shift + F |
| Richiedi completamento | Ctrl + Spazio |
| Attiva/disattiva breakpoint | F9 |
| Debugger: continua / passo oltre / passo dentro / passo fuori / arresta | F5 / F10 / F11 / Shift + F11 / Shift + F5 |
| Apri Proof Infoview e mappa termica CBGR | Alt + Shift + P |
| Ispeziona analisi di escape CBGR | Alt + Shift + E |
| Promuovi riferimento CBGR sicuro (`&T` → `&checked T`) | Alt + Shift + C |
| Invia messaggio agente, con il compositore attivo | Command/Ctrl + Invio |

**Mostra tipo e documentazione** apre lo stesso hover LSP utilizzato dal mouse,
comprese le firme formattate e la documentazione. Premi Escape per chiuderlo.
Spostare il cursore o modificare il documento chiude il popup da tastiera. Il
comando è disponibile anche nella palette e può essere rimappato.

**Formatta documento** utilizza l'operazione di formattazione condivisa di Verum
LSP e l'eseguibile Verum configurato. Modifica il buffer corrente senza salvare e
crea un unico passaggio di annullamento. Se il documento cambia durante la
formattazione, Studio scarta il risultato obsoleto. Intervalli non validi,
modifiche sovrapposte e modifiche che dividono un carattere Unicode vengono
rifiutati prima che qualsiasi cambiamento venga applicato. Il formattatore
mantiene i commenti associati agli stessi token di codice e preserva la grafia
dei letterali. L'ordinamento degli import viene saltato nei file che contengono
commenti o token su più righe. Un errore del formattatore segnala la propria
causa e lascia invariato il buffer.

Apri **Impostazioni → Scorciatoie da tastiera** o premi F1 per cercare,
modificare o ripristinare le associazioni. Inserisci una combinazione come
`Mod+Shift+K` o `F6`, quindi premi Invio in quel campo o seleziona la relativa
icona Applica. `Mod` segue la piattaforma: Command su macOS e Ctrl altrove.
`Ctrl` e `Meta` selezionano modificatori espliciti; `Alt` e `Shift` possono
qualificare un tasto. La punteggiatura utilizza nomi di tasti fisici come
`Slash` o `Comma`. Le associazioni seguono le posizioni dei tasti tra i diversi
layout di tastiera. Un'associazione vuota disabilita la scorciatoia; il
ripristino ristabilisce il valore predefinito. Le combinazioni originali di
Studio restano riservate dopo la rimappatura affinché non invochino inaspettatamente
un'azione del browser come Salva pagina.

Le associazioni di Studio in conflitto in contesti sovrapposti vengono rifiutate.
L'editor e il compositore dell'agente possono condividere una scorciatoia perché
i rispettivi contesti di input sono separati. I comandi principali dell'editor,
inclusi annulla, ripeti, ricerca e completamento, partecipano a questo registro;
le loro associazioni precedenti smettono di essere inviate dopo la rimappatura.
La selezione nativa del testo, il movimento del cursore e le restanti
scorciatoie di modifica dell'editor continuano a funzionare. Le associazioni
personalizzate hanno la precedenza su tali valori predefiniti dell'editor. Le
riserve del browser e del sistema operativo possono comunque impedire ad alcune
combinazioni di raggiungere la pagina.

Le preferenze vengono memorizzate in questo browser. I suggerimenti testuali e i
suggerimenti di accessibilità delle scorciatoie riflettono le associazioni
attive. I dialoghi e la composizione tramite metodo di input sospendono l'invio
nello spazio di lavoro. Tab sposta il focus tra i controlli; usa le frecce
nell'albero dei file, nelle schede dei risultati e nei divisori attivi. Escape
seguito da Tab consente di uscire dall'editor senza inserire indentazione. Anche
i controlli locali dell'albero e della palette rispettano la composizione del
metodo di input e i modificatori di tasto esatti. Tenere premuto Invio non apre
ripetutamente i file né esegue ripetutamente i comandi della palette; la
navigazione con le frecce può ripetersi. Nell'albero, Alt + Invio apre la
revisione di un file modificato e non fa nulla per un file invariato.

## Navigare in un progetto e rivedere le modifiche {#navigate-a-project-and-review-changes}

La navigazione nei sorgenti conserva le posizioni e le selezioni dei file per
questa sessione. Usa le icone Indietro/Avanti o i relativi comandi da tastiera
per tornare da definizioni, diagnostiche e collegamenti dell'architettura. Le
modifiche rimappano le posizioni all'interno del buffer corrente. L'annullamento
di un cambio file preserva la bozza e la destinazione nella cronologia. Se un
file salvato è cambiato esternamente, Studio apre il sorgente corrente e segnala
che non ha ripristinato la selezione obsoleta. Questi comandi possono essere
rimappati in **Impostazioni → Scorciatoie da tastiera**.

Esplora carica le directory quando le espandi e supporta la gestione dei file
dello spazio di lavoro (**creare**, **rinominare** ed **eliminare** file e
cartelle, con conferma e convalida della sicurezza del percorso). I sottoalberi
chiusi non richiedono una scansione ricorsiva iniziale. L'espansione delle
cartelle viene memorizzata per singolo spazio di lavoro. Usa i tasti freccia per
navigare, Sinistra/Destra per comprimere o espandere, Invio per aprire un file e
Home/End per raggiungere la prima o l'ultima voce visibile. Digitare il prefisso
di un nome file sposta il focus all'interno dell'albero visibile. **Comprimi
cartelle** ripristina la vista radice.

Il filtro file cerca i percorsi in tutto il progetto, comprese le cartelle
chiuse. Dopo Command/Ctrl + P, digita un percorso e premi Invio per aprire il
primo file corrispondente. Giù/Su sposta il focus sulla prima/ultima voce
visibile dell'albero per un'ulteriore navigazione da tastiera. I risultati
conservano la propria gerarchia di cartelle. La ricerca si arresta dopo 200
corrispondenze o 50.000 voci visitate e segnala il troncamento; affina la
ricerca per restringere il risultato. Una singola directory può contenere al
massimo 10.000 voci esposte. I percorsi nascosti, i collegamenti simbolici,
`target`, `node_modules` e `llvm` sono esclusi dalla navigazione.

**Modifiche** filtra l'albero mostrando le modifiche Git, inclusi i file
eliminati e non tracciati. I contatori sulle cartelle riepilogano i discendenti
modificati. I badge a due caratteri mantengono separatamente lo stato dell'indice
e della working tree di Git: `M` significa modificato, `A` aggiunto, `D`
eliminato, `R` rinominato e `??` non tracciato; un punto indica nessuna modifica
su quel lato. Gli stati di conflitto restano visibili. Il piè di pagina distingue
un ramo Git, uno spazio di lavoro senza Git e un'ispezione Git non disponibile.

Seleziona un badge di modifica o premi Alt+Invio su un file modificato per
esaminarlo. **Staged** confronta l'indice con HEAD; **Working tree** confronta i
file salvati con l'indice. Un file non tracciato mostra il suo testo salvato
completo. Le bozze non salvate nell'editor hanno un punto separato e non fanno
parte di nessuno dei due confronti Git. Dalla vista delle modifiche, Studio
supporta direttamente lo **staging** (`workspace.git_stage`), l'**unstaging**
(`workspace.git_unstage`) e il **commit** (`workspace.git_commit`) delle
modifiche revisionate; le operazioni distruttive di reset e discard restano al
di fuori di Studio. Lo stato si aggiorna automaticamente tramite eventi live
dello spazio di lavoro mentre la pagina è visibile; **Aggiorna file** richiede
un aggiornamento immediato. L'aggiornamento preserva le righe dei file
esistenti, il focus da tastiera e i pulsanti di revisione delle modifiche. Se un
file selezionato scompare, il focus si sposta su un genitore superstite o su una
riga adiacente; un albero vuoto riporta il focus al filtro dei file. Lo stato e
le patch Git descrivono il momento della loro lettura, non uno snapshot atomico
del repository.

### Checkpoint e ricerca nello spazio di lavoro {#checkpoints-and-workspace-search}

**Ricerca nello spazio di lavoro** (`Command/Ctrl + Shift + F`) apre un riquadro
ancorabile per cercare tra i file salvati dello spazio di lavoro con espressioni
regolari, corrispondenza di parole intere, distinzione tra maiuscole e minuscole
e filtri di inclusione/esclusione dei percorsi. Selezionando una corrispondenza
si passa direttamente al file e alla riga.

I **Checkpoint** creano snapshot dello stato dei file dello spazio di lavoro in
`.verum-studio/checkpoints/` così da poter sperimentare in sicurezza prima di
modifiche ampie o refactoring:

- `checkpoint.create` acquisisce uno snapshot con nome dei file tracciati dello spazio di lavoro.
- `checkpoint.list` sfoglia i checkpoint conservati con timestamp e conteggio dei file.
- `checkpoint.diff` mostra in tempo reale un'anteprima diff unificata tra un checkpoint e lo spazio di lavoro corrente.
- `checkpoint.restore` ripristina i file al checkpoint e ricarica in modo pulito le schede aperte interessate nell'editor.

Le modifiche multi-file (come la rinomina `F2` tra file e gli insiemi di
modifiche verificati dagli agenti) creano un checkpoint automatico pre-applicazione
prima di scrivere i cambiamenti su disco.

Studio mantiene inoltre un watcher del filesystem collegato al language server
(`didChangeWatchedFiles`) e invia diagnostiche in tempo reale, eventi del
watcher, aggiornamenti Git e notifiche di debug/test alle schede connesse tramite
uno stream Server-Sent Events autenticato (`GET /events`).

Gli strumenti revisionati per agenti `verum_files` e `verum_changes` utilizzano
questi stessi servizi di directory, ricerca percorsi e Git. L'individuazione sul
filesystem non stabilisce l'analisi del compilatore né la copertura delle prove.
Le proposte sui sorgenti Verum mantengono la loro capacità limitata ai sorgenti e
il controllo della revisione.

L'apertura, il ricaricamento o la creazione di un documento verificano che la
bozza corrente non sia cambiata mentre una lettura o una conferma era in
attesa. Se continui a digitare, Studio conserva quella bozza e segnala che la
transizione deve essere ritentata. Anche il salvataggio di una bozza preserva le
modifiche apportate mentre la richiesta di salvataggio è in corso.

## Esaminare il lint del progetto {#review-project-lint}

<StudioShot view="diagnostics" hydrate="visible" locale="it" />

Apri **Risultati → Diagnostica** e seleziona **Lint del progetto**. Studio
esamina i sorgenti Verum salvati nello spazio di lavoro e applica la
configurazione di lint di ciascun pacchetto. Cerca per percorso del file,
regola, messaggio o suggerimento. Scegli una gravità per restringere i
risultati. La scheda mostra il numero di corrispondenze e il totale quando un
filtro è attivo. Il riepilogo mostra inoltre quante corrispondenze sono sullo
schermo e quanti file il parser ha accettato. Seleziona una segnalazione per
aprire la sua posizione nel sorgente.

Usa le virgolette doppie per cercare una frase esatta all'interno di un singolo
campo. Puoi combinare una frase con parole separate. Ad esempio,
`main.vr "unused import"` corrisponde al percorso e alla frase nella stessa
segnalazione. La corrispondenza ignora maiuscole e minuscole. Una virgoletta di
apertura raggruppa il resto del testo mentre digiti.

Premi **Invio** nel campo di ricerca del progetto per aprire la prima
segnalazione visualizzata. **Shift + Invio** apre l'ultima segnalazione
visualizzata. Scegli **Mostra altre segnalazioni** per includere il gruppo
successivo nella navigazione da tastiera.

Usa **Copia diagnostica visibile** accanto ai filtri del progetto per copiare
le segnalazioni visualizzate in ordine. **Mostra altre segnalazioni** aggiunge
le corrispondenze successive al report. Ogni voce include la gravità, la regola,
il percorso relativo allo spazio di lavoro e il messaggio, oltre a riga e colonna
a base uno e **Azione suggerita** quando disponibile. Il report esclude i
payload di modifica, gli hash dei sorgenti e le modifiche non salvate. Aggiorna
l'ispezione dopo aver modificato i sorgenti salvati.

Espandi **File che non è stato possibile analizzare** per aprire qualsiasi file
interessato, anche quando le sue segnalazioni sono filtrate o si trovano in una
pagina successiva. Se un file non è stato analizzato dal parser e il report non
ha alcuna diagnostica del parser per esso, Studio conta un errore per quel file.
Le regole che esaminano il testo possono comunque segnalare altri risultati.

**Azione suggerita** mostra il consiglio del linter sotto il messaggio. Quando
il linter fornisce anche delle modifiche, scegli **Esamina modifica suggerita**
per ispezionare il testo esatto che la regola cambierebbe. **Applica
all'editor** crea una singola modifica annullabile. Salva il file quando la
modifica è pronta. Se il sorgente è cambiato dopo l'ispezione, aggiorna il
report prima di applicare la modifica.

La palette dei comandi espone **Ispeziona progetto con il linter**. Gli agenti
usano `verum_lint` e i client a riga di comando usano `verum lint --inspect`.
Ogni report include lo SHA-256 del sorgente e gli intervalli di modifica UTF-16
per ciascun file interessato. Nel report JSON, il campo opzionale
`finding.suggestion` contiene testo semplice. Una segnalazione può avere un
suggerimento senza modifiche applicabili automaticamente. Il language server
include il suggerimento su una riga separata del messaggio diagnostico.

### Runner di test nativo {#native-test-runner}

Studio integra un **Runner di test nativo** nel riquadro Risultati per scoprire
ed eseguire suite `@test` in tutto lo spazio di lavoro senza lasciare l'editor.
Filtra i test per nome o modulo, ispeziona lo stato superato/fallito/saltato e
le diagnostiche di fallimento per singolo test, e passa direttamente alle
asserzioni fallite. Gli agenti invocano lo stesso runner tramite `verum_test`.

## Scegliere una lingua dell'interfaccia {#choose-an-interface-language}

Apri **Impostazioni** per scegliere inglese o russo e ispezionare il percorso
dello spazio di lavoro, l'indirizzo del server e lo stato della connessione.
Studio segue inizialmente una lingua del browser supportata e ricorda una scelta
esplicita. Il cambio aggiorna l'interfaccia, le etichette di accessibilità e la
ricerca nell'editor senza ricaricare lo spazio di lavoro né scartare bozze,
cronologia di annullamento o operazioni attive. Il codice sorgente, le
diagnostiche del compilatore, i report delle prove e le risposte degli agenti
conservano il loro testo originale.

## Ispezionare una build della libreria standard {#inspect-a-standard-library-build}

In **Impostazioni → Report della libreria standard**, scegli un log di build
locale con una singola riga `[stdlib-unavailable]` oppure un file JSON
contenente il report da quella riga. Il browser legge localmente il file
selezionato. I totali descrivono la build che ha prodotto il report. Un elenco
vuoto lascia il comportamento a runtime non testato.

Filtra per qualsiasi parte di un nome di modulo, funzione o operazione. La
ricerca ignora maiuscole e minuscole. I gruppi corrispondenti si espandono e il
conteggio filtrato compare separatamente dai totali della build. Ogni voce
fornisce l'offset in byte nel sorgente del modulo usato per quella build.
**Cancella filtro** ripristina i gruppi precedenti. Scegliere un altro report
corrente azzera la ricerca.

Per confrontare le build, scegli il file più vecchio sotto **Report precedente
(opzionale)**. Studio elenca quali operazioni sono apparse, quali sono scomparse
e quali rimangono. Raggruppa le chiamate ripetute per modulo, funzione e
operazione. Spostare una chiamata a un offset in byte diverso lascia invariato
il suo conteggio.

Il confronto copre entrambi i report completi. Il campo di ricerca filtra solo
il report corrente. Scegli **Rimuovi report precedente** per tornare a una
singola build. Una chiamata può scomparire quando un modulo esce dalla build,
quindi utilizza un test a runtime separato per confermare che una funzionalità
funzioni.

## Esplorare uno script {#explore-a-script}

L'esperimento iniziale è uno script Verum completo:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Scegli **Esegui** per eseguirlo tramite il punto d'ingresso per scripting da
stdin della CLI. L'output è `42`. Il buffer inviato viene eseguito anche se non
è stato salvato. La modalità script utilizza la stessa implementazione del
linguaggio e della libreria standard della CLI; Studio non traduce gli
esperimenti in un altro linguaggio.

Apri **Opzioni di esecuzione** per selezionare la **Modalità sorgente**, il
budget di tempo reale e i permessi dello script. **Dichiarazioni sorgente**
preserva la sintassi dei moduli e riconosce un'intestazione di script.
**Ingresso script** consente esplicitamente istruzioni di primo livello nel
documento corrente. Questa scelta si applica insieme all'analisi nell'editor, a
Esegui e a Verifica; non modifica il modo in cui vengono analizzati i file
importati. La selezione dura per la scheda corrente del browser. Usa
l'intestazione di script quando l'intento deve viaggiare con il file. Le
operazioni di prova richiedono **Dichiarazioni sorgente**.

**Impostazioni predefinite Sorgente / CLI** preserva la politica frontmatter
della CLI; senza una politica esplicita, l'esecuzione può non avere restrizioni.
**Nega tutte le autorizzazioni** passa `--deny-all`, azzerando le autorizzazioni
incluse quelle nel frontmatter. **Consenti tutte le autorizzazioni** passa
`--allow-all`. Questi sono controlli di politica dell'interprete, non un
isolamento a livello di sistema operativo: la copertura dipende dall'operazione
di runtime e non confina ogni percorso FFI o di esecuzione annidata. Esegui
solo codice fidato.

**Ispeziona piano di esecuzione** mostra l'hash del sorgente, l'eseguibile, il
budget e la modalità selezionata senza avviare un processo. La modifica del
sorgente o delle impostazioni di esecuzione invalida il piano visualizzato.
Ogni esecuzione conserva lo stesso contratto nella propria ricevuta; una ricevuta
più vecchia priva di modalità di permessi registrata viene mostrata come **Non
registrata**. Le verifiche dei moduli e delle prove rifiutano le sostituzioni
dei permessi degli script anziché ignorarle silenziosamente. Gli strumenti per
agenti utilizzano lo stesso pianificatore e launcher: `verum_plan` ispeziona
una richiesta, mentre l'esecuzione segue comunque il flusso esistente di
revisione umana.

**Verifica modulo** esegue `verum check` su uno snapshot del sorgente. Usalo
per sorgenti di moduli, come:

```verum
fn main() {
    print(42);
}
```

L'intestazione di script seleziona il parsing come script per CLI, LSP e Studio.
Istruzioni di primo livello nude richiedono **Ingresso script** in Studio.
Cambiare modalità invalida analisi e piani anche quando i byte del sorgente sono
invariati. Le ricevute registrano la modalità: una modalità diversa, o una
ricevuta più vecchia senza modalità registrata, non può essere presentata come
evidenza per il documento corrente.

Studio serializza i propri salvataggi e confronta la revisione su disco con la
revisione aperta prima di sostituire un file. Una modifica esterna rilevata
rifiuta il salvataggio e lascia la bozza disponibile per la revisione. Questo è
un rilevamento ottimistico dei conflitti: uno scrittore indipendente può comunque
entrare in competizione con la sostituzione sul filesystem. Evita scritture
simultanee mentre applichi le modifiche. L'editor apre e salva anche normali
file di testo UTF-8 del progetto fino a 512 KiB. Esegui, Verifica e Dimostra si
applicano ai sorgenti `.vr`; il testo di supporto utilizza la modifica in testo
semplice senza diagnostiche Verum. Percorsi nascosti, risalite nella directory
genitore, contenuto binario e collegamenti simbolici vengono rifiutati.

## Debugger interattivo VBC {#interactive-vbc-debugger}

Studio include un **debugger interattivo VBC di Livello 0** integrato per
eseguire passo dopo passo i programmi Verum direttamente dall'editor:

- **Breakpoint**: fai clic sul margine dell'editor oppure premi **F9** per attivare o disattivare i breakpoint sulle righe eseguibili.
- **Controllo dell'esecuzione**: avvia o continua con **F5**, esegui passo oltre con **F10**, passo dentro con **F11**, passo fuori con **Shift + F11**, arresta con **Shift + F5** oppure metti in pausa una sessione in corso (`debug.pause`).
- **Call stack, variabili e registri**: ispeziona i frame dello stack attivi, i binding locali e i registri VBC a ogni arresto. I riferimenti CBGR mostrano inline **pillole di riferimento CBGR** con livello (`&T`, `&checked T`, `&unsafe T`), tipo di riferimento, generazione, epoca, capability e stato di vitalità.
- **Console e valutatore di espressioni**: ispeziona in tempo reale l'output catturato di `stdout` e `stderr` insieme al **valutatore di espressioni** (`debug.evaluate`) per interrogare i valori nel frame attivo.
- **Contatori di telemetria CBGR**: monitora in tempo reale i conteggi dei controlli CBGR, la suddivisione per livello e i conteggi degli errori nella barra di telemetria del debugger durante l'esecuzione.

## Ispezionare le diagnostiche di runtime {#inspect-runtime-diagnostics}

Scegli **Esegui con diagnostiche di runtime** nella palette dei comandi, oppure
abilita **Registra diagnostiche di runtime** nelle Opzioni di esecuzione. Il
comando può avere una propria associazione in Scorciatoie da tastiera. Lo
strumento revisionato per agenti `verum_run` accetta la stessa opzione
`runtime_diagnostics: true` e restituisce la stessa ricevuta. Usa un
eseguibile Verum che supporti `--runtime-report`.

**Misurazioni del dispatch dei metodi** registra i dispatch `CallM` VBC eseguiti
in questo interprete. Ogni riga identifica l'istanza del modulo, il chiamante,
la posizione nel bytecode, il selettore del metodo e l'esito, con il conteggio
delle chiamate e il tempo totale/massimo del gestore in nanosecondi. Le righe
sono ordinate per tempo totale del gestore. Questo è il tempo all'interno del
gestore di dispatch del metodo: una chiamata che entra nel frame di un'altra
funzione non include l'esecuzione successiva di quella funzione. Le chiamate
sincrone annidate possono sovrapporsi, quindi sommare tutte le righe non
restituisce il tempo totale del programma. La cattura limitata conserva fino a
64 righe distinte per sito/esito e segnala esplicitamente le chiamate scartate.
Le chiamate risolte staticamente e le altre istruzioni non vengono conteggiate
come `CallM`.

L'operazione conserva un report limitato degli errori CBGR restituiti dal
dispatcher a tabella di quell'interprete. Ispeziona il tipo di errore, il
registro o l'indirizzo opaco, i valori di generazione o epoca quando
disponibili, la funzione e la posizione nel bytecode. I contatori rimangono
stringhe decimali affinché i lettori JSON non li arrotondino. Il report indica
se i controlli CBGR erano abilitati all'avvio della cattura. Vengono conservate
al massimo 256 osservazioni di dispatch; una cattura piena segnala
esplicitamente le osservazioni scartate. Uno stesso errore può comparire a più
confini di chiamata.

**Coda dei task** mostra uno snapshot fino a 64 task cooperativi recenti,
inclusi i task i cui handle sono stati scartati. Ogni riga conserva il proprio
ID del task, lo stato corrente dello scheduler e la funzione di ingresso
effettiva quando si è entrati in un frame. I task falliti mostrano lo stesso
errore dell'interprete registrato che riceve un chiamante in attesa. Il testo
dell'errore è limitato a 2048 byte UTF-8; il troncamento e i task più vecchi
omessi sono espliciti. Un task completato può restituire un valore di errore
applicativo. Il completamento non stabilisce la correttezza.

Lo snapshot viene raccolto al termine dell'esecuzione della CLI; non è
telemetria in tempo reale proveniente da un server in esecuzione. I job di
nursery e i thread worker nativi sono al di fuori di questa cattura. Un
eseguibile più vecchio può omettere del tutto le osservazioni sui task;
l'assenza non significa che siano stati eseguiti zero task. La cattura non
modifica la pianificazione, non propaga un fallimento scollegato al genitore e
non accorcia il ciclo di vita degli handle dei task.

Il report JSON serializzato ha un limite condiviso di **1 MiB**. L'escaping
JSON rientra in tale limite. Se necessario, l'esportazione rimuove intere
osservazioni e segnala conteggi separati per record CBGR, siti dei metodi ed
esiti dei task omessi. Questi si aggiungono ai conteggi della cattura relativi
alle chiamate scartate e ai task più vecchi. Gli errori e le misurazioni
conservati non vengono riscritti per rientrare nei limiti. L'identità del
sorgente e dell'esecuzione rimane intatta. I record CBGR e dei metodi conservano
il prefisso originale; i record dei task conservano le voci più recenti. Sezioni
vuote con omissioni non stabiliscono che non si siano verificati errori.

L'involucro `verum.runtime-report/2` richiede la contabilizzazione `export_loss`,
inclusi i conteggi pari a zero. Studio legge anche i report della versione 1,
la cui assenza di contabilizzazione dell'esportazione non stabilisce una garanzia
sul budget di byte. I consumer che comprendono solo la versione 1 devono
rifiutare la versione 2 invece di ignorarne silenziosamente i metadati sulle
perdite.

Il report deve corrispondere sia all'ID dell'operazione sia all'hash del
sorgente inviato. I report mancanti, malformati o non corrispondenti rimangono
non disponibili. Non possono trasformarsi in una cattura vuota riuscita. Questi
sono record diagnostici provenienti da un processo locale fidato, non
certificati antimanomissione per programmi ostili.

**Mostra riga sorgente** apre il file registrato dello spazio di lavoro quando
una voce esatta della source-map lo identifica. Studio verifica la revisione del
sorgente prima di selezionare la riga e tiene conto dell'intestazione sintetica
di script della CLI. Per le dipendenze e il bytecode in cache privi di una
source map corrispondente, il report mostra le posizioni nel bytecode.

Questa cattura non traccia i tempi di vita delle allocazioni, i controlli dei
riferimenti riusciti, altre istanze dell'interprete o l'esecuzione nativa/AOT.
Una cattura CBGR vuota senza omissioni di cattura o di esportazione significa
che non è stato osservato alcun errore CBGR coperto; non è una prova di
sicurezza della memoria.

## Ispezionare le evidenze di prova {#inspect-proof-evidence}

<StudioShot view="proof" hydrate="visible" locale="it" />

Apri l'esempio dell'identità. In **Opzioni di esecuzione**, seleziona **Teorema
logico** sotto **Ambito della prova**, seleziona `identity` sotto
**Dichiarazione della prova** e scegli **Verifica una dichiarazione**:

```verum
theorem identity(A: Type, x: A): A proof = x;
```

Il worker per i sorgenti verifica questa dichiarazione usando il
[profilo logico esplicito `verum-source-pi-id/1`](./native-proof-replay.md).
Il selettore delle dichiarazioni proviene dall'analisi corrente del
compilatore. Propone teoremi logici, lemmi e corollari per l'ambito logico e
funzioni con postcondizioni per l'ambito finito. Gli assiomi e i nomi duplicati
ambigui non vengono proposti. L'individuazione non implica che una dichiarazione
sia supportata o dimostrata; il verificatore selezionato la controlla in modo
indipendente.

Studio ricorda separatamente l'ambito della prova e la selezione per ciascun
documento all'interno della sessione connessa. Un singolo target non ambiguo
viene selezionato al primo utilizzo. La modifica invalida le azioni di prova
finché non arriva una nuova analisi. La rimozione o la rinomina di una
dichiarazione selezionata richiede la scelta di un target attuale; Studio non
sostituisce un'altra dichiarazione. Il blocco della sessione azzera le
selezioni.

Cambiare il termine di prova da `x` ad `A` produce un rifiuto. Questo è un
giudizio logico di prova; non stabilisce corrispondenza con l'implementazione a
runtime né utilità empirica.

Per verificare il corpo di una funzione ordinaria e i suoi contratti, seleziona
**Contratto di funzione finita** e seleziona la funzione. Il
[profilo sorgente finito](./native-proof-replay.md#finite-source-function-contracts)
verifica funzioni booleane e con varianti prive di campi, incluse le chiamate
protette ad helper con contratto. Un risultato riuscito elenca i contratti di
funzione verificati e gli obblighi di chiamata con i rispettivi proprietari e
chiamati. Espandi **Report completo del checker** per ispezionare gli intervalli
esatti nel sorgente e il pacchetto di prova.

Per un contratto finito, abilita **Verifica presenza di input ammissibili** per
richiedere una prova separata che alcuni argomenti soddisfino `requires`. Se il
dominio è vuoto, Studio contrassegna questo controllo come fallito anche quando
l'implicazione è valida. Esegui nuovamente la verifica per confermare un
risultato salvato.

Usa **Mostra posizione della prova** accanto a una dichiarazione, a un obbligo
o a una diagnostica localizzata per selezionarne l'esatto sorgente. Gli obblighi
di chiamata mostrano il sito di chiamata; i contratti di funzione mostrano la
loro dichiarazione. La navigazione può riaprire il file registrato. Studio
verifica gli hash del sorgente e dell'intervallo, preserva i confini dei
caratteri Unicode e controlla nuovamente la revisione nell'editor prima di
spostare la selezione.

Ogni risultato registra il profilo, la dichiarazione e la revisione del sorgente
selezionati. Modificare il buffer contrassegna un risultato precedente come
appartenente a una revisione diversa. Studio convalida la risposta del worker
rispetto a quella richiesta, alle identità correnti dell'elaboratore sorgente e
del checker nativo e a un'evidenza nativa completa e coerente. Gli intervalli
delle dichiarazioni e delle dipendenze devono produrre lo stesso hash del
sorgente catturato; gli intervalli di chiamata devono trovarsi all'interno
della dichiarazione proprietaria catturata e riferirsi a un chiamato catturato.
Un codice di uscita zero o un campo di stato `verified` da soli non sono
sufficienti. Un successo conservato privo di questo legame, inclusa l'evidenza
di un'altra versione del checker, diventa inconcludente quando viene
ripristinato. Il worker configurato e l'archiviazione locale delle evidenze
restano fidati; questi controlli di coerenza non sono firme digitali né una
prova indipendente dell'implementazione del worker.

I costrutti sorgente non supportati rimangono distinti dai contratti rifiutati.
Un crash del worker, un report mancante o non corrispondente è inconcludente;
l'esaurimento di un limite di risorse non costituisce un teorema rifiutato. Gli
artefatti di prova dispongono del budget di output del worker per i sorgenti,
separato dal testo ordinario del processo, quindi i pacchetti completi
verificati non vengono troncati al limite del flusso della console. Studio
decodifica i report del worker (`SourceReport::decode_for`) e le ricevute dei
job di prova persistenti (`decode_bounded_json` con `RECEIPT_JSON_NESTING_LIMIT`
e i budget strutturali `AdmissionLimits`) attraverso un controllo iterativo
limitato dell'involucro JSON su stack ordinari, così i report di prova profondi
che superano 128 contenitori JSON vengono convalidati in modo pulito sia in
tempo reale sia dopo un riavvio.

### Proof Infoview e mappa termica CBGR {#proof-infoview-and-cbgr-heatmap}

Accanto al replay legato ai sorgenti, Studio fornisce due pannelli live di
metodi formali guidati dall'analisi del compilatore:

- **Proof Infoview interattiva** (**Alt + Shift + P**): segue il cursore
  all'interno di teoremi, lemmi e funzioni con contratto per mostrare gli
  obiettivi di prova aperti, le ipotesi e i suggerimenti di tattiche agnostici
  rispetto al risolutore. Un **REPL inline di prova delle tattiche** consente
  di testare tattiche candidate rispetto all'obiettivo corrente senza modificare
  il buffer, mentre i banner di onestà segnalano eventuali avvisi su **assiomi
  transitivi** o **dipendenze non dimostrate** (`admit` / `sorry` / chiamati non
  verificati) che interessano la dichiarazione.
- **Analisi di escape CBGR e mappa termica dei riferimenti** (**Alt + Shift + E** per l'analisi di escape; **Alt + Shift + P** per Proof Infoview e mappa termica CBGR): sovrappone
  direttamente nell'editor i livelli dell'analisi di escape affinché tu possa
  distinguere a colpo d'occhio i riferimenti predefiniti `&T` (Livello 0),
  `&checked T` dimostrati dal compilatore (Livello 1) e `&unsafe T` (Livello 2).
  Per i riferimenti dimostrati sicuri rispetto all'escape dal compilatore, premi
  **Alt + Shift + C** (oppure usa l'azione di codice inline) per promuovere in
  sicurezza con un clic da `&T` a `&checked T`.

## Lavorare con un agente {#work-with-an-agent}

In Collaboratore, scegli un provider, poi **Connetti**. Codex utilizza una CLI
Codex locale con app-server v2 e strumenti dinamici. Antigravity utilizza una
CLI `agy` locale che supporta l'Agent Client Protocol (ACP) tramite `agy acp`.
La connessione verifica il protocollo e la sessione salvata del provider.
**Accedi** utilizza il flusso dell'account del provider stesso, ChatGPT per
Codex o Google per Antigravity. Studio mantiene un profilo separato per ciascun
provider nella directory locale dei dati applicativi del sistema operativo sotto
`VerumStudio`. Si applicano l'accesso all'account e i limiti dell'abbonamento.

Antigravity riceve il testo inviato e utilizza il modello predefinito
dell'account. Viene eseguito in una directory di lavoro privata. Studio
verifica le restrizioni sugli strumenti del profilo prima di inoltrare un
prompt. Un carattere `/` iniziale invoca la sintassi dei comandi della CLI,
quindi Studio rifiuta tale input in una conversazione testuale.

Scegli un ruolo prima di inviare il primo messaggio. Un **Autore** Codex riceve
il buffer selezionato nell'editor, incluse le modifiche non salvate, e la sua
revisione salvata. Può proporre una sostituzione del sorgente o richiedere
un'esecuzione, una verifica o una prova Verum. Esamina la proposta esatta prima
di accettarla. Una sostituzione richiede la revisione attesa su disco.

Per `verum_run`, `verum_check` e `verum_proof`, l'host costruisce il piano a
partire dalla richiesta esatta in attesa di approvazione nel turno attivo
dell'autore. Espandi **Ispeziona sorgente esatto** per leggere il testo inviato.
Esamina percorso e SHA-256, l'eseguibile, la modalità di parsing e il limite di
tempo. Le esecuzioni mostrano anche la modalità dei permessi dello script e
l'impostazione delle diagnostiche di runtime. Le verifiche di prova mostrano
la dichiarazione e il profilo di prova. L'anteprima lascia la richiesta in
sospeso. Se fallisce, **Rifiuta** è l'unica azione disponibile. Quando
l'operazione termina, la risposta dello strumento include la ricevuta completa e
segnala il successo solo per lo stato `succeeded`. Leggi il report del checker
per un giudizio di prova. La ricevuta registra la connessione, la conversazione
e il turno, oltre a `review_id` emesso dall'host per la richiesta approvata.
Seleziona **Apri ricevuta dell'operazione** sulla richiesta completata per
vederne la ricevuta in **Risultati**. Allegare l'operazione a un pacchetto di
evidenza include questi identificatori così come registrati. Per le ricevute
più vecchie degli agenti prive di ID di revisione, il turno è l'identificatore
più specifico disponibile.

Usa un **Revisore** Codex per una valutazione indipendente. Forniscigli la
domanda, il comportamento atteso e gli eventuali ID di esecuzione da ispezionare.
Studio invia il percorso selezionato e la revisione salvata insieme
all'incarico. Il revisore può ispezionare il codice salvato, le modifiche Git,
le diagnostiche del compilatore, le definizioni e le ricevute delle operazioni
conservate. L'host limita questo ruolo alle letture revisionate per tutta la
durata della conversazione. Per eseguire una revisione indipendente mentre
l'autore lavora, scegli **Nuova conversazione**, seleziona **Revisore** e invia
la domanda di revisione. Usa il selettore **Conversazione** o il comando da
tastiera **Cambia conversazione** per spostarti tra di esse. Ogni conversazione
mantiene la propria bozza, trascrizione e cronologia degli eventi. Una
richiesta di revisione in background appare nel pannello del collaboratore.
Passa alla sua conversazione per ispezionarla e approvarla. **Arresta**
interrompe il turno selezionato. Queste conversazioni appartengono alla scheda
corrente del browser e alla sessione del provider.

Usa **Inoltra messaggio…** su una risposta completata dell'agente per
condividerla con un'altra conversazione. Scegli il destinatario ed esamina il
testo esatto. Studio identifica sia il mittente sia il destinatario tramite la
connessione del provider e l'ID della conversazione, seleziona la risposta in
base al numero di sequenza dell'evento e verifica lo SHA-256 del relativo testo
UTF-8. **Invia alla casella in ingresso** archivia il messaggio approvato nella
casella di posta del progetto. Apri **Messaggi condivisi** per leggere il testo
consegnato. **Intero progetto** consente all'operatore di trovare un
trasferimento dopo che la sessione originale del provider è terminata. La
consegna lascia all'operatore l'avvio del turno successivo del destinatario.

Un autore Codex può proporre un trasferimento con `verum_handoff`. L'operatore
esamina lo stesso messaggio prima della consegna. Un autore o revisore Codex
può richiedere `verum_inbox` per leggere la propria casella di posta. Per una
conversazione Antigravity, apri **Messaggi condivisi** e inserisci la citazione
ricevuta nella bozza prima di inviarla.

Espandi **Ordine delle azioni** in Collaboratore per ispezionare la
conversazione selezionata. L'host segue ciascun ID di revisione attraverso le
chiamate interfoliate. Verifica che l'approvazione preceda l'invio e che
l'esito appartenga allo stesso strumento, turno e revisione. Il rifiuto di una
richiesta la termina prima dell'invio. Una sequenza **verificata** può
includere una chiamata fallita o un rifiuto prima dell'invio. L'host conserva
fino a 128 passaggi per conversazione. **Incompleta** identifica una decisione
in sospeso, una chiamata non terminata, passaggi omessi o un'esecuzione
completata priva della propria ricevuta o identità di revisione. **Violazione**
identifica la prima osservazione in conflitto.

Autori e revisori Codex possono richiedere `verum_action_sequence` senza
argomenti per ispezionare la propria conversazione. Lo snapshot restituito
esclude quella lettura in corso e nomina il relativo ID di revisione in
`inspecting_review`. Il pannello dell'operatore include la lettura nell'ordine
delle azioni della conversazione.

Dalla vista dell'architettura, scegli **Ispeziona evidenza del documento** o il
pulsante di evidenza accanto a una dichiarazione. Il pacchetto mostra l'esatta
revisione del sorgente, l'ambito dell'analisi del compilatore, il conteggio
delle diagnostiche del documento e i contratti o i campi della dichiarazione
selezionata. Espandi **Evidenza leggibile dalla macchina** per ispezionare
l'intero pacchetto, oppure usa **Copia pacchetto** per consegnarlo a un
revisore.

Lo strumento revisionato `verum_evidence` accetta un percorso nello spazio di
lavoro e `expected_source_hash`. Usa l'ID della dichiarazione e la revisione del
progetto da `verum_analyze` per fissare la stessa selezione. Un `operation_id`
opzionale allega un'operazione conservata al relativo documento di ingresso
esatto. Per allegarla a una particolare dichiarazione, il report del checker
deve inoltre identificare tale dichiarazione per nome, intervallo in byte UTF-8
e digest. La revisione di progetto di un'esecuzione non viene registrata. Il
pacchetto riporta separatamente la revisione di progetto del compilatore. Usa
**Ispeziona evidenza dell'operazione** in Risultati quando l'editor
corrisponde all'input dell'operazione.

Ad esempio, chiedi al revisore di ispezionare un'esecuzione con `verum_receipt`.
Fornisci l'ID esatto dell'esecuzione e, quando valuti un sorgente specifico, il
relativo `expected_source_hash`. Un hash non corrispondente viene rifiutato.
L'esecuzione riuscita di uno script stabilisce un risultato osservato per
quell'invocazione. Per un teorema, ispeziona la dichiarazione, il profilo di
prova e il risultato del checker. Per un'affermazione sull'esecuzione nativa,
ispeziona l'ulteriore evidenza che collega il modello a tale implementazione.

### Gate di verifica sincrono e set di strumenti per agenti {#synchronous-verify-gate-and-agent-toolset}

Prima che l'insieme di modifiche proposto da un agente venga presentato per
l'accettazione, Studio esegue un **gate di verifica sincrono** sulla revisione
candidata e segnala direttamente sulla proposta le violazioni di policy e
architetturali:

- **Onestà delle regole architetturali (`ARH-001`..`ARH-009`)** e **controlli
  anti-pattern ATS-V (`ATS-V-AP-043`)** a protezione contro contratti vacui,
  fughe silenziose di assiomi o `admit` e confini architetturali violati.
- **Controlli di regressione CBGR (`CBGR-REG-001`, `CBGR-REG-002`)** che
  rilevano declassamenti non intenzionali di riferimenti da Livello 1 a
  Livello 0 o introduzioni di `unsafe` non controllate.
- **Controlli di escalation delle capability (`CAP-ESC-001`)** che segnalano
  nuove capability di contesto `using` aggiunte che ampliano l'autorità di una
  dichiarazione.

Oltre a `verum_files`, `verum_changes`, `verum_lint`, `verum_plan`,
`verum_run`, `verum_check`, `verum_proof`, `verum_analyze`, `verum_project`,
`verum_format`, `verum_evidence`, `verum_receipt`, `verum_handoff`,
`verum_inbox` e `verum_action_sequence`, Studio espone i seguenti strumenti
revisionati per agenti:

| Strumento | Scopo |
| --- | --- |
| `verum_test` | Esegue il Runner di test nativo dello spazio di lavoro con filtri opzionali per nome/modulo e restituisce diagnostiche strutturate superato/fallito. |
| `verum_grep` | Cerca nei file salvati dello spazio di lavoro con regex, parola intera, distinzione maiuscole/minuscole e filtri di percorso. |
| `verum_cbgr` | Ispeziona i livelli dell'analisi di escape CBGR e i candidati alla promozione sicura `&T` → `&checked T` per un file. |
| `verum_proof_view` | Interroga lo stato degli obiettivi di Proof Infoview, le ipotesi, i suggerimenti di tattiche e gli avvisi su assiomi transitivi/dipendenze non dimostrate in una posizione del cursore. |
| `verum_verify_proposal` | Esegue il gate di verifica sincrono (`ARH-001`..`009`, `CBGR-REG-001/002`, `CAP-ESC-001`, `ATS-V-AP-043`) su un insieme di modifiche candidato prima della revisione. |
| `verum_explain` | Consulta spiegazioni strutturate e indicazioni di rimedio per i codici diagnostici del compilatore, del linter e della verifica. |

I client locali utilizzano i protocolli documentati dei provider.
[Autenticazione e strumenti app-server di Codex](https://learn.chatgpt.com/docs/app-server) ·
[CLI Antigravity e ACP](https://antigravity.google/docs/cli/acp).
L'integrazione dell'abbonamento Claude non è fornita: la
[documentazione di Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)
richiede l'approvazione di Anthropic per i prodotti di terze parti che offrono
l'accesso tramite abbonamento Claude. Studio non sostituisce tale requisito con
un flusso basato su chiave API.

## Mantenere un esperimento ispezionabile {#keep-an-experiment-inspectable}

Studio conserva ciascun sorgente inviato e ciascuna ricevuta di esecuzione in
`.verum-studio/runs/` nello spazio di lavoro. Una ricevuta registra
l'operazione, l'hash del sorgente, il percorso dell'eseguibile, il budget di
tempo, l'output, le informazioni di uscita e il report di prova quando
disponibile. I risultati recenti vengono ripristinati dopo un riavvio;
un'esecuzione interrotta da uno spegnimento è inconcludente.

Ciò vincola il risultato al sorgente d'ingresso, non a una copia congelata di
tutte le dipendenze del progetto, del binario del compilatore o del sistema
operativo. I file importati possono cambiare indipendentemente. Conserva
separatamente tali artefatti quando un'affermazione riproducibile sull'intero
progetto li richiede.

Al massimo due operazioni vengono eseguite contemporaneamente. Ciascun flusso
di output è limitato; il limite esterno di tempo reale è configurabile fino a
cinque minuti. L'annullamento termina il processo figlio; su Unix termina anche
il relativo gruppo di processi. Il worker per le prove applica inoltre i propri
limiti di ammissione e di processo. Questi limiti non dimostrano che ogni
operazione aritmetica interna sia interrompibile o addebitata a un budget di
lavoro semantico.

## Ispezionare l'analisi del linguaggio e la struttura del progetto {#inspect-language-analysis-and-project-structure}

<StudioShot view="architecture" hydrate="visible" locale="it" />

Studio esegue lo stesso servizio LSP utilizzato da `verum lsp` su un worker di
analisi dedicato con **code di priorità veloce/lenta**: le interrogazioni
interattive (hover, completamento, guida alla firma, navigazione e token
semantici) restano reattive sulla corsia veloce mentre le verifiche complete
dello spazio di lavoro e la verifica formale vengono eseguite sulla corsia
lenta, e un watcher del filesystem propaga le modifiche esterne ai file
tramite `didChangeWatchedFiles`. Le diagnostiche si riferiscono al buffer
corrente, incluse le modifiche non salvate.

Nell'editor, il language server guida l'**evidenziazione semantica dei token**
(distinguendo visivamente i simboli `&checked`, `&unsafe`, `deprecated` e
`async`), il **ripiegamento del codice LSP**, la **Guida alla firma** con
tracciamento in tempo reale di `activeParameter`, gli **Inlay Hints** (tipi
inferiti e nomi dei parametri), la **Gerarchia delle chiamate**
(**Alt + Shift + H**), la **Gerarchia dei tipi**, **Vai alla definizione del
tipo**, **Vai all'implementazione** (**Alt + Shift + F12**; **Alt + F12**
apre **Anteprima definizione**), **Simboli del documento e
dello spazio di lavoro** (**Command/Ctrl + Shift + O** / **Alt + Shift + O**) e
**Trova tutti i riferimenti** (**Shift + F12**). Seleziona l'indicatore di
analisi nella barra di stato dell'editor per aprire **Diagnostica**. Le
diagnostiche provenienti da una dichiarazione importata mostrano il file della
dipendenza e il relativo intervallo sorgente. Non sottolineano testo nel file
che importa. Selezionarne una apre la dipendenza e ne verifica l'hash del
sorgente e la revisione del progetto prima di selezionare l'intervallo; sorgenti
modificati richiedono una nuova analisi.

In **File corrente**, cerca per codice diagnostico, messaggio o percorso. La
ricerca include le note del compilatore e le posizioni correlate. Inserisci più
parole per richiederle tutte, in qualsiasi ordine. Come nel lint del progetto,
le virgolette doppie mantengono insieme una frase. Ad esempio,
`E400 "type mismatch"` richiede sia il codice sia la frase. Scegli una gravità
per restringere ulteriormente i risultati. Il conteggio della scheda mostra le
segnalazioni corrispondenti e il totale, incluse le dipendenze.

Nel campo di ricerca delle diagnostiche, premi **Invio** per aprire la prima
corrispondenza visualizzata oppure **Shift + Invio** per aprire l'ultima.
Entrambe le scorciatoie possono aprire una dipendenza. La ricerca rimane attiva
quando torni all'elenco.

**F8** e **Shift + F8** si spostano tra le segnalazioni corrispondenti nel file
aperto. Quando l'unica corrispondenza è già selezionata, entrambi i tasti ne
aprono il tooltip. Seleziona nell'elenco una segnalazione di una dipendenza per
aprirne il sorgente. Usa **Ripristina filtri** o premi **Escape** nei controlli
di filtro per mostrare nuovamente tutte le segnalazioni. **Lint del progetto**
mantiene le proprie impostazioni di ricerca e gravità. Mentre quella vista è
aperta, **F8** e **Shift + F8** navigano tutte le diagnostiche nel file
corrente. Torna a **File corrente** per riprendere a usare i relativi filtri.

Seleziona una diagnostica per raggiungere il relativo intervallo sorgente.
Espandi **Dettagli del compilatore** accanto a una segnalazione per leggere le
note del compilatore e l'azione suggerita. L'editor mostra gli stessi dettagli
nel tooltip della diagnostica. Per gli errori all'interno di una funzione, la
nota nomina la dichiarazione che li racchiude quando il compilatore riesce a
localizzarla. Lo strumento di analisi per agenti riceve tali note e
suggerimenti insieme alla diagnostica.

Un'operazione salvata può presentare messaggi in **Diagnostica / standard
error**. Studio offre una ricerca per ciascuno dei primi otto codici distinti
nelle righe formattate di errore e avviso. Seleziona un codice per leggerne la
spiegazione. Al termine dell'operazione, seleziona una posizione come
`src/main.vr:2:19` per aprire la riga e la colonna corrispondenti. Studio elenca
fino a otto posizioni distinte in file Verum all'interno dello spazio di lavoro.
Per **Verifica**, il nome di file temporaneo rimanda al file che hai verificato.
Sia per **Verifica** sia per **Esegui**, il file di ingresso deve ancora
corrispondere al sorgente registrato, incluse le modifiche non salvate. Se il
compilatore contrassegna un'espressione con gli apici circonflessi e l'intera
riga sorgente corrisponde, Studio seleziona quell'espressione. Ad esempio, quando
una diagnostica sottolinea entrambe le cifre di `42`, il collegamento seleziona
entrambe le cifre. Se la sottolineatura manca o è ambigua, il collegamento
posiziona il cursore alla colonna segnalata. Una posizione in una dipendenza si
riferisce al buffer aperto o alla versione su disco.

Anche un programma può stampare testo in questo formato. Studio preserva l'output
originale e lo stato dell'operazione. Aprire una posizione o una spiegazione
lascia invariato il sorgente.

Scegli **Correzione rapida / Azioni codice** accanto a una segnalazione nel
file aperto per richiedere azioni unicamente per quella segnalazione. L'editor
mantiene la propria selezione. Per una segnalazione in una dipendenza, apri
prima la dipendenza.

Quando il compilatore fornisce una modifica testuale, **Dettagli del
compilatore** ne mostra il titolo. Puoi cercare il titolo nel filtro delle
diagnostiche. Seleziona un titolo nel file aperto per visualizzare l'anteprima
della modifica. Studio richiede al servizio del linguaggio un'azione attuale e
verifica che il file, l'intervallo e la sostituzione corrispondano ancora. Se
l'azione è cambiata o più azioni corrispondono, seleziona nuovamente la
segnalazione corrente.

Ad esempio, il compilatore può proporre di correggere un campo scritto in modo
errato quando esiste un'unica corrispondenza vicina tra i campi visibili. Per
un inizializzatore abbreviato, verifica che l'anteprima mantenga la variabile
originale a destra dei due punti.

Per un contesto sconosciuto in un elenco `using`, **F8** seleziona il nome.
Premi **Ctrl + .** (**Cmd + .** su macOS) per richiedere le azioni codice per
la selezione. Studio invia le diagnostiche presenti in quella selezione al
servizio del linguaggio. Nell'elenco possono comparire anche refactoring.

Scegli una modifica testuale per esaminarne le posizioni, il testo rimosso e il
testo inserito. **F2** apre un'anteprima diff unificata multi-file dopo aver
inserito un nuovo nome di simbolo. Per le modifiche su un singolo file,
**Applica all'editor** aggiorna il buffer corrente così da poter salvare quando
sei pronto; **Annulla** lascia il buffer intatto.

La rinomina `F2` multi-file e i refactoring tra file utilizzano l'applicazione
atomica compare-and-swap (`workspace.apply_edits`): Studio verifica la revisione
attesa di ciascun file di destinazione, crea un checkpoint automatico
pre-applicazione in `.verum-studio/checkpoints/`, applica tutte le modifiche
insieme ed esegue un rollback pulito in caso di mancata corrispondenza delle
revisioni, affinché rinomine parziali non arrivino mai su disco. Se hai
modificato un buffer di destinazione durante l'attesa, richiedi nuovamente
l'azione.

In **Diagnostica**, seleziona **File corrente** e scegli **Copia diagnostica
visibile** accanto ai filtri per copiare un report nell'ordine di
visualizzazione. Per raccogliere solo gli errori in una dipendenza, seleziona
**Errore** e inserisci il suo percorso nella casella di ricerca. Puoi anche
selezionare il pulsante di copia e premere **Invio**. La copia è disponibile
finché l'analisi corrente ha almeno una segnalazione corrispondente. Questa
vista include le diagnostiche delle dipendenze. Per i sorgenti salvati in tutto
lo spazio di lavoro, vedi [Esaminare il lint del progetto](#review-project-lint).

Usa **Copia diagnostica** accanto a una segnalazione in **File corrente** per
preparare una segnalazione di bug. Il testo include gravità, codice quando
disponibile, file, nonché riga e colonna a base uno. Include il messaggio
completo, le note, le azioni suggerite e le posizioni correlate, anche quando
**Dettagli del compilatore** è compresso. Le posizioni dei file utilizzano
percorsi relativi allo spazio di lavoro. Se Studio non riesce a risolvere un
percorso nello spazio di lavoro, mantiene la riga e la colonna e omette il
percorso.

Studio verifica che l'analisi sia aggiornata prima di copiare. Se il browser
blocca gli appunti, consenti l'accesso agli appunti e riprova. Esamina il
report prima di condividerlo. Studio non allega il buffer dell'editor, ma i
messaggi del compilatore possono citare il tuo sorgente.

Quando una scrittura invaliderebbe un testimone dipendente, la diagnostica
principale seleziona la destinazione della scrittura o il nome del metodo
mutante. La sua posizione correlata seleziona la precedente proiezione di campo
che ha stabilito il tipo del testimone. Entrambi gli intervalli tengono traccia
delle modifiche al buffer corrente.

Completamento e hover utilizzano il language server, e **F12** naviga verso una
definizione. La navigazione verso un altro file preserva il flusso di revisione
esistente per le modifiche non salvate.

**Struttura** proietta dichiarazioni, requisiti di contesto, precondizioni e
postcondizioni dall'AST analizzato del language server. Seleziona una
dichiarazione o una clausola per tornare al suo esatto intervallo sorgente. Le
schede di teoremi, lemmi e corollari forniscono un'azione di prova logica; le
funzioni con postcondizioni forniscono un'azione di contratto finito. Queste
azioni utilizzano lo stesso modello di dichiarazione corrente del selettore
delle prove. L'ispettore del progetto combina l'inventario dei file dello
spazio di lavoro con gli snapshot dei documenti analizzati. Ogni snapshot porta
con sé la versione del documento, l'hash del sorgente e l'hash di generazione
del progetto. Le dipendenze chiuse possono essere contrassegnate come
**Sorgente indicizzato**: le loro dichiarazioni sono disponibili per gli import,
mentre i rispettivi corpi non hanno ricevuto il controllo su buffer aperto. Gli
altri file sono contrassegnati come non analizzati. Le revisioni sorgente non
valide o in sospeso non mostrano una struttura precedente come attuale.

Apri **File del progetto** sotto **Architettura dei sorgenti** per sfogliare i
sorgenti dello spazio di lavoro in ordine di percorso. **Carica altri file
sorgente** aggiunge la pagina successiva e mantiene disponibili i file
precedenti. Lo strumento per agenti `verum_project` utilizza lo stesso
inventario. Passa `workspace.next` come `after` per continuare. Un cursore nullo
indica l'ultima pagina.

**Struttura** mostra anche le dichiarazioni
[`@arch_module`](../architecture-types/index.md) sul modulo o elemento
proprietario. **Architettura dichiarata** significa che l'attributo è stato
interpretato dallo stesso parser del kernel utilizzato dal compilatore. Non
significa che i vincoli dichiarati siano stati verificati o che il modulo sia
stato dimostrato. Gli argomenti espliciti, come `foundation`, `stratum` e
`lifecycle`, mantengono la loro grafia nel sorgente. Seleziona il valore di un
argomento o il nome dell'attributo per navigare verso il suo intervallo esatto
nella revisione catturata.

Espandi **Interpretazione del kernel e valori predefiniti** per ispezionare la
forma canonica, inclusi i valori forniti dal parser. Tali valori predefiniti
sono separati dagli argomenti espliciti del sorgente. Una **Dichiarazione di
architettura non valida** conserva i propri argomenti e segnala l'errore di
interpretazione senza presentare una forma canonica. Se il file non può essere
analizzato dal parser, le dichiarazioni di architettura non sono disponibili;
un'annotazione assente non stabilisce la correttezza architetturale.

L'analisi degli agenti e le richieste di evidenza ricevono questi stessi stati
delle dichiarazioni, argomenti e intervalli sorgente nello snapshot vincolato
alla revisione. Le diagnostiche del compilatore, le esecuzioni e i risultati
delle prove rimangono evidenze separate; un'annotazione sul ciclo di vita non
può sostituire una verifica di prova riuscita.

Il servizio condiviso risolve gli import per percorso di modulo rispetto ai
sorgenti catturati del progetto e alle dipendenze di percorso locali,
utilizzando il registro dei moduli del compilatore e la preparazione delle
dichiarazioni. **Struttura** visualizza i binding di import risolti e i tipi
inferiti delle dichiarazioni; le definizioni importate navigano verso il loro
sorgente dichiarante, anche attraverso alias e riesportazioni. Le modifiche
alle dipendenze che cambiano un'interfaccia esportata riverificano i consumer
interessati, mentre le modifiche al solo corpo riutilizzano le verifiche in
cache dei consumer tramite fingerprinting dell'interfaccia insensibile agli
span e aggiornano sul posto gli span delle definizioni. Usa il controllo di
aggiornamento del progetto dopo modifiche esterne; anche il ritorno del focus
aggiorna l'analisi del sorgente corrente.

Apri **Architettura dei sorgenti** su un file salvato del progetto per
ispezionare il modulo selezionato. **Importato da** elenca i moduli che
importano binding da esso, inclusi i file chiusi nell'editor. **Importa da**
raggruppa i nomi risolti del modulo selezionato per fornitore. Espandi un
modulo per vedere il `mount` originale e i relativi nomi locali. Seleziona il
`mount` per visitarne l'intervallo sorgente, oppure un nome con una definizione
nello spazio di lavoro per visitarne la dichiarazione.

**Dipendenti da import indiretti** elenca i moduli raggiungibili attraverso due
o più import risolti, ordinati per distanza minima. Espandi un modulo per
ispezionare una catena più breve e seleziona un `mount` per visitarne il
sorgente. La vista utilizza gli stessi archi del resolver vincolati alla
revisione esposti agli strumenti per agenti; non deduce collegamenti tramite
corrispondenza testuale o convenzioni di denominazione. I cicli non ripetono i
moduli. Questa è raggiungibilità degli import, non una prova che una modifica
cambi il comportamento. Import non risolti e sorgenti al di fuori dell'indice
possono nascondere percorsi aggiuntivi.

La riga di copertura mostra i moduli ispezionati rispetto ai sorgenti
indicizzati, gli import non risolti e i sorgenti che non è stato possibile
ispezionare. Espandila per vedere le lacune di parsing o di registrazione dei
moduli e i fallimenti del resolver, inclusi i file chiusi. Filtra l'elenco e
mostra voci aggiuntive senza renderizzare l'intero indice in una sola volta.
Seleziona un sorgente o un `mount` per visitarne la posizione. Un elenco vuoto
di archi risolti non stabilisce l'isolamento quando la copertura è incompleta.
Il modulo selezionato mostra anche i propri fallimenti e i relativi messaggi del
resolver. La configurazione determina quali import sono attivi. Le relazioni
descrivono la risoluzione dei nomi per la revisione del progetto visualizzata.
Per stabilire se un percorso viene eseguito o se un contratto vale, esegui la
corrispondente esecuzione o prova. Gli strumenti per agenti ricevono le stesse
relazioni in `import_topology` da `verum_project`. La topologia identifica il
proprio ambito come `indexed-source-mounts`, trasporta la revisione del
progetto e allega l'identità del sorgente catturato a ciascuna relazione o
fallimento. Studio rifiuta di combinare questi risultati con una revisione del
progetto o un hash del sorgente diverso. Le versioni dell'editor vengono
aggiornate anche quando i byte del sorgente rimangono invariati. Queste sono
relazioni di import; non attestano il flusso dei dati, l'ordine di esecuzione a
runtime né la copertura delle prove.

Un manifest di progetto seleziona la struttura del progetto: `src/` è la radice
dei sorgenti quando tale directory esiste. Senza un manifest, la directory
dello spazio di lavoro è la radice dei sorgenti; una directory `src/` annidata
rimane un normale namespace di moduli e non nasconde gli script accanto ad essa.

Una nuova voce non salvata può comunque utilizzare gli import, i tipi e la
navigazione verso le definizioni del progetto, anche quando il suo percorso si
trova al di fuori di `src/` ma all'interno dello spazio di lavoro. La sua
identità di modulo e il buffer dell'editor vengono catturati insieme. Le voci al
di fuori del layout dei sorgenti partecipano tramite le proprie sessioni di
documento senza richiedere un file su disco. Un proprietario di modulo in
conflitto viene diagnosticato anziché scelto in base all'ordine dei file. Le
stesse regole si applicano alla modalità sorgente dichiarata ed esplicita come
script.

`verum studio` utilizza i metadati incorporati della libreria standard del
compilatore della release. Il server standalone accetta
`--stdlib-metadata /path/to/runtime.core_metadata` dalla release corrispondente.
L'editor, la vista Struttura e gli strumenti revisionati per agenti condividono
la stessa identità dei metadati e l'analisi dei tipi. I tipi delle dichiarazioni
esportate conservano il proprio modulo dichiarante attraverso gli import
rinominati, inclusi i riferimenti annidati e gli argomenti generici. La grafia
privata di un import di una libreria non crea un nuovo tipo pubblico. Le
riesportazioni pubbliche preservano il proprietario della dichiarazione
sorgente piuttosto che il modulo dell'archivio che contiene un descrittore
copiato; dichiarazioni non correlate con lo stesso nome non stabiliscono
un'identità. I simboli di libreria privi di testo sorgente mostrano i propri tipi
e il modulo dichiarante senza una destinazione di navigazione. In
**Diagnostica**, l'ambito dell'analisi identifica i file sorgente e le
informazioni sulla libreria usate per la revisione corrente. Quando Studio ha
usato metadati di release, espandi l'ambito per vederne la versione dello schema
e il digest SHA-256. La modifica del documento azzera l'ambito precedente
finché l'analisi non termina.

I cog binari installati e il seeding dei protocolli blanket esclusivamente da
sorgente restano al di fuori di questo percorso dell'editor. La build dell'intero
progetto e l'accettazione delle prove richiedono comunque l'operazione CLI
corrispondente. Le richieste di analisi hanno un budget condiviso di 30
secondi, incluso il tempo in coda. Le richieste scadute o abbandonate segnalano
la cancellazione cooperativa all'analisi del compilatore; le richieste scadute
in coda vengono saltate. I checkpoint del compilatore arrestano il lavoro
interrotto senza pubblicare un verdetto positivo né conservare informazioni
parziali sui tipi. Questa è cancellazione cooperativa, non una garanzia di
esecuzione in tempo reale. L'apertura di un altro sorgente salvato e invariato
riutilizza l'analisi valida per i documenti già aperti. Anche le modifiche non
correlate riutilizzano le verifiche completate quando gli input osservati del
modulo corrispondono ancora; le modifiche al solo corpo in una dipendenza
riutilizzano le verifiche in cache dei consumer tramite fingerprinting
dell'interfaccia insensibile agli span e aggiornano gli span delle definizioni
senza eseguire nuovamente il typechecking dei consumer invariati, mentre le
modifiche all'interfaccia attivano nuove verifiche dei dipendenti interessati.
Un'analisi scaduta per timeout non è una verifica riuscita. La vista
dichiarazione/contesto è una proiezione dei sorgenti per esplorare
l'Architettura come Tipo; non è evidenza di corrispondenza con
l'implementazione a runtime. Vedi [Ambito dell'analisi LSP](./lsp.md#diagnostics)
per i limiti di cattura dei sorgenti e la copertura delle dipendenze. L'analisi
live e il pianificatore delle operazioni condividono la modalità sorgente
selezionata. Le richieste degli agenti accettano `source_mode: "source"` o
`source_mode: "script"`, con valore predefinito `"source"`; il pacchetto di
evidenza richiede la stessa modalità nella propria analisi e nell'operazione
conservata.

Gli strumenti revisionati per agenti `verum_analyze` e `verum_project`
utilizzano questo stesso servizio e formato di snapshot. L'analisi può
ispezionare il sorgente inviato senza scriverlo su disco; omettendo il sorgente
viene analizzato il file salvato. L'ispezione del linguaggio non può eseguire
comandi LSP arbitrari né aggirare le restrizioni sui percorsi dello spazio di
lavoro. Lo strumento revisionato `verum_format` restituisce modifiche vincolate
alla revisione tramite lo stesso formattatore senza scrivere file; l'applicazione
di una proposta rimane una revisione separata.

Il trasporto MCP, un grafo completo dell'architettura tra moduli, l'importazione
di artefatti nel caso nativo e la ripresa durevole delle conversazioni non sono
integrati in Studio. Gli strumenti da terminale esistenti restano capacità
separate.
