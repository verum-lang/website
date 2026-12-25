---
sidebar_position: 26
title: "core.shell — scripting di shell tipizzato"
description: "Il framework di scripting di shell di Verum — letterali con tag sh#\"...\", Pipeline / Transducer tipizzati, DSL GitCmd / DockerCmd, descrittori di file gestiti da CBGR e contesto di shell con permessi tipizzati."
status: regression-only
slug: "/it/docs/stdlib/shell"
locale: "it"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — scripting di shell tipizzato {#core-shell-typed-shell-scripting}

`core.shell` è il framework di scripting di shell di Verum. Rappresenta
l'equivalente pratico di `bash` / `zsh` / `fish` con in più la disciplina
tipizzata che Verum porta nei compiti di sistema: ogni comando è un
`ShellResult` tipizzato, ogni descrittore di file è una risorsa gestita da
CBGR (riferimenti generazionali basati su capability), ogni permesso è una
capability tipizzata, ogni comando esterno ammette un `MockLayer` per i test.

Il framework mira a script di livello shell (in sostituzione di `bash`) senza
compromettere le garanzie di verifica che distinguono Verum come linguaggio di
sistema. Uno script `core.shell` di 20 righe ottiene tipi di raffinamento,
disciplina delle capability e verifica formale opzionale insieme alla consueta
ergonomia di shell.

## 1. Superficie a importazione singola {#1-single-import-surface}

```verum
mount core.shell.*;
```

Dopo questa singola riga `mount`, il chiamante ha accesso a:

- `sh#"..."` — dispatch di shell tramite letterali con tag (a livello di parser)
- `sh()` / `sh_check()` / `run()` — esecutori a livello di funzione
- `Executor` — esecutore di comandi con timeout, retry e cancellazione
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — concorrenza
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — streaming
- `Pipeline<A,B>` — builder tipizzato per pipeline fluenti
- `Transducer<A,B>` — operatori di stream componibili
- `GitCmd` / `DockerCmd` — DSL tipizzati per comandi
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — primitive integrate
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — risorse gestite da CBGR
- `ShellContext` / `PermissionSet` / `MockLayer` — primitive di DI
- `Escaper` / `ShellEscape` / `ShellRaw` — protocollo di escape
- `ShellResult` / `ShellError` — tipi di ritorno ed errore

## 2. Le tre funzioni esecutrici {#2-the-three-executor-functions}

| Funzione | Ritorna | Comportamento |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Esegue il testo di shell e cattura stdout, stderr e lo stato di uscita. Un errore di dispatch produce un risultato con codice di uscita 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Esegue il testo di shell e restituisce gli errori di dispatch al chiamante. Un processo figlio completato conserva il proprio stato di uscita. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Passa una `List<Text>` di argomenti direttamente al programma e ne cattura l'output. |

Usare `result.code()`, `result.stdout()` e `result.stderr()` per ispezionare un processo completato. La chiamata a `result.ok()` converte un'uscita con errore in `ShellError.NonZeroExit` con comando, stato e stderr.

### Ripetere un comando {#retrying-a-command}

`Executor.new().sh(&command).await` e `Executor.new().run(&program, args).await` restituiscono lo stato del processo figlio completato, inclusa un'uscita diversa da zero. Configurare `with_retry(policy)` per trattare tale uscita come un `ShellError.NonZeroExit`. Il predicato riceve l'errore finché è disponibile un altro tentativo. Il primo invio conta ai fini del limite. Un tentativo successivo riuscito restituisce il proprio output. Un retry rifiutato o esaurito restituisce l'ultimo errore.

`with_timeout(duration)` applica una sola scadenza complessiva tra tentativi e backoff. `with_cancel(token)` accetta inoltre la cancellazione da parte del chiamante. Entrambi possono interrompere l'attesa di retry. Quando un comando in esecuzione viene annullato, l'esecutore arresta il figlio e restituisce `ShellError.Cancelled`.

Un chiamante in un altro modulo può costruire una variante di `ShellError` o associarne i campi con nome in un `match`. Ogni variante identifica il comando associato in un campo pubblico `command: Text`.

| Variante | Altri campi pubblici |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Globbing del filesystem {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` restituisce valori
`PathBuf` ordinati per le corrispondenze sotto una directory di base esplicita.
`glob`, `glob_files` e `glob_dirs` usano la directory di lavoro del processo ed
escludono i nomi che iniziano con un punto. `glob_with_hidden` consente al
chiamante di includerli. `glob_files` seleziona i file regolari e `glob_dirs`
seleziona le directory. Un collegamento può corrispondere al tipo del proprio
bersaglio. L'attraversamento entra nelle directory reali ed evita la discesa
attraverso i collegamenti, inclusi i collegamenti agli antenati. Un pattern non
valido restituisce `ShellError.SpawnFailed`.

`*` rimane all'interno di un singolo componente del percorso. Un `**` finale può
consumare l'intero percorso rimanente, inclusi i separatori. In `**/file`, il
prefisso corrisponde a zero o più componenti di directory completi. Il pattern
corrisponde a `file` e `src/file` ed esclude `profile`. Il carattere jolly `?`
corrisponde a un byte.

## 3. Dispatch di shell con letterali con tag {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` costruisce un valore `ShellCommand` senza eseguirlo immediatamente;
chiamare `.run().await` o `.run_check().await?` per eseguire. Ogni
interpolazione `${expr}` viene sottoposta automaticamente a escape tramite
`Escaper` / `ShellEscape` affinché i valori incorporati restino singoli token
di shell sicuri. Usare `$unsafe{expr}` all'interno di un blocco `unsafe` solo
quando si inserisce deliberatamente sintassi di shell fidata.

## 4. Pipeline tipizzate + trasduttori {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` restituisce una `Pipeline<Text, Text>` i cui stadi di comando si
uniscono con pipe di shell (`|`) e i cui stadi di riga (`with_filter`,
`with_map`, `with_take`, `with_drop`, `with_transducer`) vengono eseguiti
nell'ordine dichiarato sullo stdout catturato. Un
`core.base.iterator.Transducer<A, B>` trasforma un reducer su `B` in un reducer
su `A`. Ogni chiamata sceglie il proprio tipo di accumulatore.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` consuma la
lista nell'ordine di ingresso. La trasformazione identità passa ciascun
elemento al sink. Restituire `ReduceResult.Reduced(acc)` arresta l'esecuzione
prima dell'elemento successivo. Una lista vuota restituisce l'accumulatore
iniziale senza invocare il sink.

Passare `counter` come sink per contare gli elementi a partire da un intero
iniziale.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` rilascia l'elemento e restituisce `ReduceResult.Continue(())`.
Un reducer sincrono richiede una pulizia sincrona per il proprio tipo di input.

Per una fold con stato, passare l'operazione e lo stato del chiamante
separatamente a `transduce_stateful(inputs, operation, &mut state, initial, sink)`.
L'operazione riceve il sink e lo stato mutabile una sola volta, prima del primo
elemento. Il reducer restituito elabora gli elementi in ordine e si arresta su
`Reduced`. `StatefulTransducer.new(initial_state, operation)` li abbina per la
memorizzazione. Usare `let (mut state, operation) = stage.into_parts();` per
recuperare entrambi per valore e ispezionare lo stato dopo la fold. Se
l'accumulatore contiene un riferimento, il referente deve rimanere vivo finché
il risultato è in uso.

## 5. DSL di comandi tipizzati — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` e `DockerCmd` sono TIPI SOMMA con varianti record, non builder
fluenti: si indica il sottocomando e se ne compilano i campi. Inoltre non
eseguono comandi — `render()` produce il testo del comando con quoting, ed è
`sh` a eseguirlo. Non esiste `.run()` su nessuno dei due tipi, né alcun
costruttore `GitCmd.log()` / `DockerCmd.build(..)`.

```verum
mount core.shell.{GitCmd, GitLogFormat, DockerCmd, DockerImage, sh};

let cmd = GitCmd.Log {
    format:    GitLogFormat.Oneline,   // Oneline | Short | Medium | Full | Custom(Text)
    max_count: Maybe.None,
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
};
let log = sh(&cmd.render()).await.ok()?;

let build = DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],   // un CAMPO, non un passaggio `.build_arg`
};
let img = sh(&build.render()).await.ok()?;
```

Il valore del DSL risiede nel RENDERING: ogni campo passa attraverso le regole di
quoting dell'host (`render_for(flav)` seleziona un diverso `ShellFlavour`),
così che un nome di branch o un tag contenente uno spazio o una virgoletta non
possa uscire dal proprio argomento.
Ogni campo della variante corrisponde a un flag o operando tipizzato, quindi i
nomi errati emergono come errori a tempo di compilazione.

## 6. Risorse gestite da CBGR {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock` e `SharedFd` possiedono i propri handle di
sistema operativo e li rilasciano automaticamente al drop (`close`, `unlink`,
sblocco consultivo) senza la cerimonia di `defer`.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // lock esclusivo mantenuto per l'intera durata di vita di `lock`
    do_critical_work();
}  // lock rilasciato qui, automaticamente
```

## 7. Permessi di shell {#7-shell-permissions}

Un `PermissionSet` mantiene regole separate per l'avvio di programmi, la lettura e la scrittura di percorsi, il contatto con host e l'accesso alle variabili d'ambiente. Costruire una policy con `PermissionSet.deny_all()` e abilitare ciascuna capability necessaria. Ogni metodo `with_*` sostituisce la allowlist di quella capability. Una lista vuota nega tutte le richieste per quella capability.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Passare la policy a `ShellContext.with_permissions`. L'esecutore di comandi controlla il programma prima di avviarlo e restituisce `ShellError.PermissionDenied` quando la verifica fallisce. Le regole per i programmi accettano un comando esatto o il suo basename. Le regole per l'ambiente confrontano il nome completo della variabile.

Usare `with_fs_read` e `with_fs_write` per le regole sui percorsi. I due controlli confrontano un percorso assoluto dopo normalizzazione lessicale. Una directory letterale copre i suoi discendenti. I pattern glob come `/project/out/*.log` selezionano i percorsi corrispondenti. I collegamenti simbolici vengono risolti dal filesystem quando il chiamante utilizza il percorso.

Usare `with_net` per host esatti, domini con caratteri jolly e reti IPv4 o IPv6. Aggiungere una porta per restringere una regola, ad esempio `*.example.invalid:443` o `[::1]:22`. Un chiamante che passa porta zero richiede un controllo sul solo host.

`core.shell.permissions.parse_frontmatter` legge le direttive `// !@permission(...)`, partendo da una policy deny-all e raccogliendo i permessi elencati. Uno script privo di direttive riceve `PermissionSet.unrestricted()`. Per i permessi degli script applicati dalla CLI tra Livello 0 e Livello 1 AOT, usare il frontmatter TOML `// /// script` con `permissions = [...]` e `verum run --allow` / `--deny-all` (vedere [Modalità script](../getting-started/script-mode.md#frontmatter)).

## 8. MockLayer — script di shell testabili {#8-mocklayer-testable-shell-scripts}

Il livello di mock viene costruito da una lista di `MockResponse` e consegnato
a un `ShellContext` tramite un costruttore statico — non esiste alcun builder
concatenabile `.mock(pattern, output)`:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` e
`MockResponse.failure(pattern, stderr, code)` sono i due costruttori.
Un pattern corrisponde prima esattamente, poi per sottostringa; `"*"` funge da
catch-all. `ShellContext.lenient_mock([..])` è equivalente ma con
`strict_no_match` disattivato, così che un comando senza corrispondenza passi a
una shell reale anziché sollevare errore.

:::caution{title="Non ancora collegato al sistema di contesti"}
`provide ShellContext = ctx;` non raggiunge ancora `sh()` / `sh_check()`.
Entrambe risolvono il proprio contesto chiamando `ShellContext.default()`
INTERNAMENTE (`core/shell/exec.vr`), quindi un contesto di mock fornito tramite
`provide` viene costruito e poi ignorato — il comando viene comunque avviato
realmente.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` afferma la stessa
cosa nel proprio commento ed è una specifica `typecheck-pass` proprio per questo
motivo: fissa la superficie di costruzione, che È disponibile, e non dichiara
il dispatch, che non lo è.

Finché tale collegamento non sarà completato, usare il livello di mock
attraverso un `ShellContext` passato esplicitamente e leggere i risultati da
`ShellResult` — `.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Job in background {#9-background-jobs}

Chiamare `background(command)` o `background_with_grace(command, grace)` all'interno di un task asincrono in esecuzione. Il job assume la proprietà del testo del comando e restituisce immediatamente un `JobHandle`. Usare `command()` per ispezionare il comando inviato e `is_finished()` per verificarne lo stato.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

Sia `wait()` sia `kill()` consumano l'handle e restituiscono un future `JobWait`. Attenderlo con `await` per ricevere `Result<ShellResult, ShellError>`. Un'uscita normale preserva il codice di uscita del processo, incluso un codice diverso da zero, insieme a stdout e stderr. La cancellazione ha effetto al momento della richiesta. Un processo in esecuzione dispone del periodo di grazia specificato per terminare prima che il runtime forzi la terminazione e ne raccolga lo stato.

`parallel(commands).await` restituisce l'esito di ciascun comando nell'ordine di ingresso. `parallel_bounded(commands, limit).await` mantiene attivi fino a `limit` comandi quando il limite è positivo. Entrambi preservano lo stato di uscita di ciascun processo completato.

`fail_fast(commands).await` restituisce i risultati riusciti nell'ordine di ingresso. Se un comando fallisce mentre uno precedente è ancora in esecuzione, il gruppo annulla i propri pari e ne attende la pulizia prima di restituire il primo errore osservato. Un'uscita diversa da zero produce `ShellError.NonZeroExit` con lo stato originale e lo stderr.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` esegue i comandi in una nursery e restituisce un esito per ciascun input. Un comando che termina senza successo contribuisce con un `ShellError.NonZeroExit` alla propria posizione. La nursery segnala i propri errori di task tramite il `Result` esterno.

## 10. Streaming — lettori di righe limitati {#10-streaming-bounded-line-readers}

Chiamare `core.shell.stream.stream_lines_bounded(&command, config).await` da un `AsyncRuntime` attivo. Avvia il comando di shell e restituisce `Result<LineStream, ShellError>`. Il ricevitore produce le righe di stdout in UTF-8. I terminatori di riga vengono rimossi e una riga finale può terminare a EOF. UTF-8 non valido produce `ShellError.SpawnFailed` con il comando.

`StreamConfig.default()` bufferizza fino a 256 righe, legge fino a 8192 byte alla volta e limita lo stdout totale a 16 MiB inclusi i terminatori di riga. Un buffer pieno mette in attesa il produttore. `StreamConfig.lossy(capacity)` scarta la riga bufferizzata più vecchia quando il buffer è pieno. `StreamConfig.sampled(capacity, interval)` conserva la prima riga e poi una riga ogni `interval` posizioni. Capacità e intervallo devono essere positivi.

`stream.collect().await` svuota un `LineStream` in `Result<List<Text>, ShellError>`. Attendere `stream.job.wait()` per lo stato di uscita del comando. Il generatore asincrono `stream_lines(&command)` usa un prefetch limitato e non ha alcun limite totale di byte.

### Monitoraggio dei percorsi {#watching-paths}

`core.shell.watch.watch(pattern)` esegue il polling della directory corrente
ogni 200 ms. Usare `watch_with(pattern, interval, filter)` per modificare
l'intervallo o configurare un `WatchFilter`. Il glob primario e qualsiasi
pattern di filtro confrontano i percorsi relativi alla directory monitorata.
Usare `/` tra i componenti di un glob.

`WatchFilter.default()` salta i percorsi esistenti e utilizza una finestra di
debounce di 100 ms. `with_initial(true)` segnala le corrispondenze esistenti
come `Created`. `with_pattern(pattern)` restringe ulteriormente le
corrispondenze. `with_debounce(window)` pubblica le modifiche nette alla prima
scansione alla scadenza della finestra o successivamente. Una modifica che
rientra prima di tale scansione non produce alcun evento. Una finestra nulla
pubblica le modifiche nella scansione che le osserva. Il polling confronta i
tempi di modifica con risoluzione di un secondo.

Avviare un watcher all'interno di un `AsyncRuntime` attivo. Su macOS,
`watch_native(pattern)` usa kqueue per sottoscriversi ai percorsi che
corrispondono all'avvio. Una ridenominazione nativa trasporta il percorso
segnalato dal sistema operativo. Le modifiche native riportano `Maybe.None` per
entrambi i timestamp. Le modifiche da polling riportano `Maybe.Some` con i
timestamp Unix precedente e corrente.

Leggere un evento con `handle.receiver.recv_fut().await`. L'attesa di
`handle.job.kill()` richiede la cancellazione e restituisce
`ShellError.Cancelled` dopo l'arresto del worker. Il ricevitore di eventi si
chiude quando il worker termina. Attendere `handle.job.wait()` per osservare
un errore di registrazione o di filesystem.

Il backend nativo Linux seleziona inotify e attualmente non compila. Su Windows,
`watch_native` ripiega sul watcher a polling, che usa `core.io.fs.read_dir` e
`core.io.fs.metadata` supportati da handle di ricerca directory e query sulle
informazioni dei file nativi di Windows.

## 11. Riferimenti incrociati {#11-cross-references}

- [Cookbook → Strumento CLI](../cookbook/cli-tool.md) — costruzione
  di un'applicazione CLI completa con `core.shell`.
- [Cookbook → Scripting di shell](../cookbook/shell-scripting.md) —
  ricette per `core.shell`.
- [Tutorial → Strumento CLI](../tutorials/cli-tool.md) — percorso
  guidato.
- [Stdlib → io](./io.md) — il livello base di I/O su file.
- [Stdlib → context](./context.md) — il meccanismo di DI per
  `ShellContext`.
- [Linguaggio → sistema di contesti](../language/context-system.md) —
  la superficie linguistica sottostante.
- [Tipi architetturali → Capability](../architecture-types/primitives/capability.md)
  — la controparte architetturale di `PermissionSet`.
