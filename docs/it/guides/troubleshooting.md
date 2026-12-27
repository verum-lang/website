---
sidebar_position: 4
title: Risoluzione dei problemi
description: Errori comuni e come risolverli.
locale: "it"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/it/docs/guides/troubleshooting"
---

# Risoluzione dei problemi {#troubleshooting}

Brevi ricette per i problemi più comuni. Per un codice diagnostico specifico, esegui
`verum explain E####` (ad esempio, `verum explain E310` o
`verum explain E0601`).

## Avvio rapido {#quick-start}

Mantieni le espressioni `match` esaustive su tutte le varianti di un tipo somma
affinché il compilatore non sollevi mai `E0601`:

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## Triage rapido — dal sintomo al comando {#symptom-to-command}

| Sintomo | Primo comando da eseguire | Cosa indica |
|---|---|---|
| Errore di sintassi, `mount` o tipo | `verum check` | Diagnostica rapida del frontend senza codegen né linking |
| Codice di errore sconosciuto (`E####` / `W####`) | `verum explain E####` | Spiegazione della regola, riproduttore minimo e schema di correzione |
| Fallimento di raffinamento / `requires` / `ensures` | `verum verify` (o `verum verify --dump-smt <DIR>`) | Stampa controesempi concreti del solver e opzionalmente salva le query `.smt2` |
| Errore di escape `&checked T` (`E310`) o controllo CBGR inatteso | `verum analyze --escape` | Report di escape-analysis che mostra perché un riferimento è rimasto al Livello 0 |
| Crash del compilatore o segnalazione di errore interno | `verum diagnose show` | Ispeziona il bundle locale di crash e i breadcrumb acquisiti |
| Problema con la toolchain, il linker o l'ambiente target | `verum doctor` | Verifica lo stato della toolchain, i target e i percorsi di ambiente |

## Errori di compilazione {#build-errors}

### Violazione di raffinamento o contratto {#refinement-or-contract-violation}

Quando `verum verify` rileva una postcondizione o un obbligo di raffinamento
violato, stampa un report di verifica per singola funzione contenente
l'obbligo non soddisfatto e un controesempio, anziché un blocco di errore di
compilazione in stile rustc. Consulta
[strumenti → LSP](/it/docs/tooling/lsp#diagnostics) per un esempio reale
dell'output diagnostico.

Per soddisfare una precondizione o un obbligo di raffinamento nel sito di chiamata:
1. Restringi il valore con una guardia prima di chiamare (`if input != 0 { divide(10, input) }`), *oppure*
2. Riporta il raffinamento sul parametro del chiamante (`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

L'analisi di escape non è riuscita a dimostrare che un riferimento `&checked T`
rimanga entro il tempo di vita del suo target (oppure ha rilevato un borrow in
conflitto o un uso dopo il move). Puoi scegliere una di queste due soluzioni:
1. Usare un riferimento gestito `&T` e accettare il controllo CBGR (l'avviso
   `W1009` indica i riferimenti mantenuti al Livello 0); *oppure*
2. Ristrutturare la chiamata in modo che il target del riferimento sia
   dimostrabilmente locale e non sfugga dallo scope.

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

Aggiungi i rami di match mancanti. Il compilatore segnala quali pattern non
sono coperti dall'espressione `match`.

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

Percorso `mount` digitato in modo errato oppure dipendenza non dichiarata in
`verum.toml`. Esegui `verum check`: valida gli import e la risoluzione dei
moduli prima della generazione del codice.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

Sulla piattaforma manca un linker. Su Debian/Ubuntu:
`apt install build-essential`; su Arch: `pacman -S base-devel`; su
macOS: `xcode-select --install`.

## Problemi di verifica {#verification-issues}

### «The verification engine timed out» {#the-verification-engine-timed-out}

In `verum.toml`, `[verify].solver_timeout_ms` ha valore predefinito `10_000` ms
(10 s), con moltiplicatori di strategia (`fast` 0.3×, `thorough` 2×,
`certified` 3×, `synthesize` 5×). Da CLI, `verum verify --timeout`
ha valore predefinito `120` secondi. Cause comuni dei timeout:

- Quantificatore non limitato: `forall x: Int. P(x)` → limitalo — `forall x in 0..n. P(x)`.
- Forte non linearità: passa a `@verify(thorough)` oppure esegui
  `verum verify --solver portfolio` per provare più strategie di verifica.
- Risultato memorizzato nella cache obsoleto: esegui `verum clean` e riprova.

Aumenta il valore per singolo progetto in `verum.toml`:

```toml
[verify]
solver_timeout_ms = 30_000
```

### «Verification backends disagreed on obligation» {#verification-backends-disagreed-on-obligation}

Un'esecuzione con validazione incrociata a doppio motore (`@verify(reliable)` o
`@verify(certified)`) ha rilevato una discordanza tra due backend indipendenti.
Acquisisci il sorgente che fallisce insieme alla traccia di verifica e alle
query salvate in modo che il problema possa essere analizzato:

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### «Vedo che il mio obbligo è vero, ma la verifica automatica no» {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

Tre leve possibili:
1. **Aggiungi un predicato helper puro** che assegni un nome alla proprietà
   chiave, così il verificatore può riutilizzare il frammento anziché ri-derivarlo.
2. **Fornisci un suggerimento tramite `have`** all'interno di un blocco di prova:
   `have h: x < y by auto;`.
3. **Passa a `@verify(proof)`** (o `@verify(certified)` quando hai
   bisogno anche di un certificato di prova esportabile) e scrivi esplicitamente
   la prova basata su tattiche.

### «Cannot reflect a reflected function — NotReflectable» {#cannot-reflect-a-reflected-function-notreflectable}

La funzione ha violato il gate di correttezza (pura + totale + chiusa).
Verifica che sia:
- Pura: nessun I/O, nessuna mutazione, nessun contesto.
- Totale: copre ogni input. Usa una misura `decreases` sulla ricorsione.
- Chiusa: nessuna variabile libera catturata dall'ambiente.

Consulta [refinement reflection → limitazioni](/it/docs/verification/refinement-reflection).

## Problemi a runtime {#runtime-issues}

### `UseAfterFreeError` {#useafterfreeerror}

CBGR ha intercettato un riferimento pendente o un'intestazione generazione/epoca
non valida. `UseAfterFreeError` contiene:
- Il nome del tipo target (`type_name`).
- La generazione e l'epoca attese (`expected_gen`, `expected_epoch`)
  rispetto alla coppia osservata `(actual_gen, actual_epoch)` (`actual`).
- Una `description` diagnostica.

Ciò indica solitamente un `&unsafe T` mantenuto oltre il tempo di vita del suo
target, un'arena reimpostata mentre un handle era ancora attivo oppure un
riferimento sopravvissuto alla propria allocazione. Rivedi il commento `SAFETY`
di ogni blocco `&unsafe` e assicurati che l'invariante dichiarato sia rispettato.

### «stack overflow» {#stack-overflow}

Ricorsione profonda. Puoi scegliere tra:
- Riscriverla in forma iterativa con una worklist esplicita.
- Aumentare la dimensione dello stack dei task avviati in `verum.toml`:
  `[runtime] task_stack_size = 4_194_304` (0 usa il valore predefinito del sistema operativo).
- Usare uno stile trampoline / continuation-passing per catene di chiamate
  mutuamente ricorsive.

### «attempt to panic during panic» {#attempt-to-panic-during-panic}

Un distruttore (`fn drop`) ha causato un panic mentre il processo era già in
fase di unwinding. Rendi `drop` infallibile: gestisci o registra gli errori al
suo interno, senza propagarli.

### «nursery task panicked» {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

Con `on_error: cancel_all`, i task fratelli vengono annullati e la nursery
restituisce `NurseryError.Panic(msg)`. Intercettalo con
`recover { NurseryError.Panic(msg) => ... }` se il panic è recuperabile;
altrimenti lascialo propagare.

## Problemi di prestazioni {#performance-issues}

### «Il mio ciclo critico è lento» {#my-hot-loop-is-slow}

Esegui `verum analyze --escape` per esaminare i tassi di promozione CBGR e
capire perché singoli riferimenti sono rimasti al Livello 0:

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

Un basso tasso di promozione significa che la maggior parte dei riferimenti `&T`
sta eseguendo controlli a runtime. Opzioni:
1. Ristruttura il codice affinché i riferimenti non sfuggano — ad esempio
   iterando su una collezione locale o su uno slice.
2. Richiedi esplicitamente `&checked T`; il compilatore spiegherà perché non
   riesce a dimostrare la sicurezza.
3. Per i cicli interni dimostratamente critici, usa `&unsafe T` con una
   giustificazione `// SAFETY: ...`.

### «La build è lenta» {#build-is-slow}

```bash
verum build --timings
```

stampa i tempi per singola fase. I colpevoli più frequenti:
- Verifica di contratti e raffinamenti su un file grande con molte funzioni
  `@verify(formal)`: limita la verifica formale alle funzioni critiche oppure
  definisci profili con nome `[verify.profiles.<name>]` in `verum.toml` e
  selezionali con `verum verify --verify-profile <name>`.
- Generazione di codice LLVM AOT su un cog di grandi dimensioni: aumenta
  `codegen_units` in `[profile.release]` (maggiore parallelismo, inlining
  inter-unità leggermente inferiore).

### «Il binario di release è troppo grande» {#release-binary-too-large}

Regola le ottimizzazioni di release e LTO in `verum.toml`:

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

Rimuovi i simboli al momento della compilazione tramite i flag CLI:

```bash
verum build --release --lto full --strip
```

Esporta il VBC con `verum build --emit-vbc` ed esamina il disassemblaggio
`.vbc.txt` generato alla ricerca di funzioni sovradimensionate (un'espansione
estesa delle macro è una causa comune).

## Problemi della toolchain {#toolchain-issues}

### `"verum: command not found"` dopo l'installazione {#verum-command-not-found-after-install}

L'installer colloca il binario in `~/.verum/bin`. Aggiungilo a `PATH`:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### `"verum.toml not found"` {#verum-toml-not-found}

Stai eseguendo `verum build` al di fuori della directory di un progetto. Spostati
con `cd` nella directory del progetto oppure passa il percorso del progetto (o il
file `.vr`) come argomento posizionale: `verum build path/to/project`.

### «L'LSP non risponde» {#lsp-not-responding}

Nel tuo editor, controlla il canale di output di Verum Language Server (ad
esempio, Output → Verum Language Server in VS Code, oppure `:LspLog` in
Neovim). Cause abituali:
- Binario `verum` errato nel `PATH`; controlla con `verum --version`.
- Workspace privo di `verum.toml`; l'LSP richiede una radice di progetto.
- Progetto di grandi dimensioni alla prima apertura; l'indicizzazione iniziale
  può richiedere decine di secondi.

### «`@verify(proof)` o `@verify(certified)` richiede un termine di prova» {#verify-proof-or-verify-certified-needs-a-proof-term}

Le strategie che richiedono termini di prova verificati dal kernel rifiutano le
dichiarazioni i cui obblighi non possono essere risolti senza un corpo di prova.
Inizia con `proof by auto;` sul teorema o lemma e raffina passo dopo passo
usando le tattiche (`have`, `induction`, `rewrite`, `smt`). Consulta
[verifica → prove](/it/docs/verification/proofs).

## Problemi di impacchettamento {#packaging-issues}

### «Publication archive checksum mismatch» {#publication-archive-checksum-mismatch}

Il client calcola l'hash dei byte esatti dell'archivio sorgente e confronta il
risultato con il checksum nei metadati di pubblicazione prima di inviare una
richiesta HTTP. Ricrea insieme l'archivio e i relativi metadati e assicurati che
l'archivio non venga modificato tra il calcolo del digest e il caricamento.

Un conflitto di versione nel registro è una risposta distinta del server.
Consulta [pubblicazione](/it/docs/tooling/cog-packages#publishing) per i
controlli lato client e i limiti dell'integrazione con il registro.

### «Dependency version conflict» {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Allinea i vincoli di versione in `[dependencies]` tra i cog (ad esempio,
aggiornando `cog-a` a una versione compatibile con `2.0` oppure selezionando una
versione compatibile di `cog-b`), quindi aggiorna `Verum.lock` con
`verum deps update`.

## Arresti anomali del compilatore (panic, SIGSEGV, …) {#compiler-crashes-panics-sigsegv}

Se `verum` va in crash — va in panic oppure termina con
`[1] … segmentation fault` — la toolchain ha già acquisito i dettagli. Non
rieseguire con log personalizzati; leggi semplicemente il report appena scritto
dal reporter.

### Individuare il report {#locate-the-report}

```bash
verum diagnose list
```

Ogni riga mostra il percorso del report, il tipo (`panic` vs segnale fatale),
il messaggio, l'identità della build e l'*ultima fase nota* della pipeline di
compilazione. Quella fase è di solito sufficiente per categorizzare il crash.

### Leggere il report più recente {#read-the-most-recent-report}

```bash
verum diagnose show                       # formato completo leggibile dall'utente
verum diagnose show --json                # formato strutturato
verum diagnose show --scrub-paths         # sicuro da incollare pubblicamente
```

Il report contiene:

- l'esatto comando `verum …`, la directory corrente (`cwd`) e l'ambiente filtrato (`env`);
- l'identità della build (versione di `verum`, SHA git, profilo, target,
  versione di `rustc`) — sufficiente a chiunque per riprodurre la build;
- una traccia di breadcrumb fino alla fase che ha fallito
  (ad es. `compiler.phase.generate_native`, `compiler.phase.verify`);
- un backtrace Rust.

Se il backtrace mostra solo simboli LLVM con mangling, ricompila con il profilo
`release-debug-tables` e riprova: le tabelle delle righe finiscono in un bundle
esterno `.dSYM` / `.dwp` e il reporter le rileva automaticamente:

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # riproduci il crash
verum diagnose show                              # file:line ora viene risolto
```

### Segnalare un problema {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # tar.gz da allegare
verum diagnose submit --dry-run                  # oppure lascia fare a gh
```

`submit` compone una issue su GitHub tramite la CLI `gh`, precompilata con il
riepilogo del report più recente (con i percorsi oscurati). Consulta
**[Strumenti → Diagnostica dei crash](/it/docs/tooling/diagnostics)** per il
flusso di lavoro completo.

## Ottenere ulteriore aiuto {#getting-more-help}

- `verum explain E####` — spiegazione dettagliata di un codice diagnostico.
- [Diagnostica dei crash](/it/docs/tooling/diagnostics) — report,
  breadcrumb, gestione dei segnali.
- [Glossario](/it/docs/reference/glossary) — definizione di ogni termine.
- [FAQ](/it/docs/guides/faq) — domande concettuali comuni.
- Discussioni GitHub sul repository del progetto
- IRC / Matrix: #verum su libera.chat
