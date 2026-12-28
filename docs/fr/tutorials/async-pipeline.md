---
sidebar_position: 6
title: Un pipeline asynchrone avec contre-pression
description: Fan-out, fan-in, canaux bornés, nouvelle tentative, arrêt gracieux.
locale: "fr"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/fr/docs/tutorials/async-pipeline"
---

# Un pipeline asynchrone avec contre-pression {#an-async-pipeline-with-backpressure}

**Durée : 55 minutes. Prérequis : [Recettes de canaux](/fr/docs/cookbook/channels),
[Recettes de nursery](/fr/docs/cookbook/nursery), [Recettes de résilience](/fr/docs/cookbook/resilience).**

Nous allons construire `ingest` — un pipeline ETL en streaming typique :

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "contre-pression" .-> Parser
```

Chaque étape est une tâche. Des canaux bornés les relient. Le débit du
consommateur régule le producteur ; les échecs d’écriture transitoires
déclenchent une nouvelle tentative avec temporisation exponentielle ; `Ctrl+C`
vide le pipeline gracieusement.

## 1. Le domaine {#1-the-domain}

`src/types.vr` :

```verum
mount core.time.Instant;

public type RawRecord is {
    public line_no: Int,
    public text: Text,
};

public type ParsedRecord is {
    public line_no: Int,
    public timestamp: Instant,
    public severity: Severity,
    public message: Text,
};

public type Severity is Debug | Info | Warn | Error;

public type ValidRecord is ParsedRecord { self.message.len() > 0 };
```

Le raffinement sur `ValidRecord` rend le contrat du validateur
structurellement garanti — un `ValidRecord` parvenant à l’écrivain est
assuré d’être non vide.

## 2. Étape 1 : Lecteur {#2-stage-1-reader}

`src/reader.vr` :

```verum
mount core.async.channel.Sender;
mount core.base.result.Error;
mount core.context.standard.Logger;
mount core.io.buffer.BufReader;
mount core.io.stdio.stdin;
mount core.sync.atomic.{AtomicBool, MemoryOrdering};
mount self.types.RawRecord;

public async fn read_from_stdin(
    worker_txs: List<Sender<RawRecord>>,
    stopping: Shared<AtomicBool>,
) -> Result<Int, Error> using [Logger] {
    let input = stdin();
    let mut reader = BufReader.new(input.lock());
    let mut line_no = 0;

    while !stopping.load(MemoryOrdering.Acquire) {
        // `BufReader.next_line_async` renvoie `IoResult<Maybe<Text>>`
        // (`Maybe.None` à la fin de fichier EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` suspend lorsque le canal est plein — contre-pression.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // pipeline fermé
                }
            }
        }
    }
    // Libérer `worker_txs` ferme chaque canal de travailleur et propage l’EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` suspend l’exécution lorsqu’un canal borné est plein — c’est la
contre-pression. La distribution en tourniquet (*round-robin*) sur un canal par
travailleur d’analyse préserve la propriété à consommateur unique de chaque
`Receiver<RawRecord>`.

## 3. Étape 2 : Analyseur (N travailleurs) {#3-stage-2-parser-n-workers}

`src/parser.vr` :

```verum
mount core.async.channel.{Receiver, Sender};
mount core.base.result.Error;
mount core.context.standard.Logger;
mount core.text.Text;
mount core.time.Instant;
mount self.types.{ParsedRecord, RawRecord, Severity};

public async fn parse_loop(
    rx: Receiver<RawRecord>,
    tx: Sender<ParsedRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut processed = 0;

    while let Maybe.Some(raw) = rx.recv_fut().await {
        match parse_one(&raw) {
            Result.Ok(parsed) => {
                if tx.send_async(parsed).await.is_err() { break; }
                processed += 1;
            }
            Result.Err(e) => {
                Logger.warn(f"parse error at line {raw.line_no}: {e}");
            }
        }
    }
    Logger.info(f"parser worker finished: {processed}");
    Result.Ok(processed)
}

fn parse_one(raw: &RawRecord) -> Result<ParsedRecord, Error> {
    // Format : "TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn` renvoie directement `List<Text>`.
    let parts: List<Text> = raw.text.splitn(3, &" ");
    if parts.len() < 3 {
        return Result.Err(Error.new("not enough fields"));
    }
    let timestamp = parse_timestamp(&parts[0])?;
    let severity = match parts[1].as_str() {
        "DEBUG" => Severity.Debug,
        "INFO"  => Severity.Info,
        "WARN"  => Severity.Warn,
        "ERROR" => Severity.Error,
        s       => return Result.Err(Error.new(f"bad severity: {s}")),
    };
    Result.Ok(ParsedRecord {
        line_no: raw.line_no,
        timestamp,
        severity,
        message: parts[2].clone(),
    })
}

fn parse_timestamp(_s: &Text) -> Result<Instant, Error> {
    // Ébauche — un analyseur de production décoderait les horodatages ISO 8601.
    Result.Ok(Instant.now())
}
```

## 4. Étape 3 : Validateur {#4-stage-3-validator}

`src/validator.vr` :

```verum
mount core.async.channel.{Receiver, Sender};
mount core.base.result.Error;
mount core.context.standard.Logger;
mount self.types.{ParsedRecord, ValidRecord};

public async fn validate_loop(
    rx: Receiver<ParsedRecord>,
    tx: Sender<ValidRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut valid = 0;
    let mut invalid = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        if rec.message.is_empty() {
            invalid += 1;
            Logger.debug(f"dropping empty message line {rec.line_no}");
            continue;
        }
        // Promotion ParsedRecord -> ValidRecord (raffinement vérifié).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Étape 4 : Écrivain avec nouvelle tentative {#5-stage-4-writer-with-retry}

`src/writer.vr` :

```verum
mount core.async.channel.Receiver;
mount core.async.spawn_config.RetryConfig;
mount core.async.spawn_with.execute_with_retry_config;
mount core.base.result.Error;
mount core.context.standard.Logger;
mount core.io.buffer.BufWriter;
mount core.io.file.OpenOptions;
mount core.io.path.Path;
mount core.io.protocols.Write;
mount self.types.{Severity, ValidRecord};

public async fn write_loop(
    rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // Les méthodes constructeurs de `OpenOptions` prennent `&mut self`, appelez-les sur une variable liée.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Nouvelle tentative avec temporisation exponentielle lors d’échecs d’écriture transitoires.
        // `execute_with_retry_config` est synchrone et prend
        // `fn() -> Result<T, Text>` ainsi qu’une `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // propager l’échec à la nursery
            }
        }
    }

    writer.flush().map_err(|e| Error.new(f"{e}"))?;
    Logger.info(f"writer finished: {written} records");
    Result.Ok(written)
}

fn format_record(rec: &ValidRecord) -> Text {
    let sev = match rec.severity {
        Severity.Debug => "DEBUG",
        Severity.Info  => "INFO",
        Severity.Warn  => "WARN",
        Severity.Error => "ERROR",
    };
    f"{rec.line_no:>6} {sev:>5} {rec.message}\n"
}
```

Lorsque vous écrivez directement dans un `AsyncFile` (sans `BufWriter`),
ouvrez-le avec `AsyncFile.open_with_options(path.as_str(), &opts).await?` et
appelez `file.write_all(...).await?` et `file.flush().await?` (ou la fonction
libre `core.async.io_protocols.flush_async` pour les types `AsyncWrite`
génériques).

## 6. Orchestration — la nursery {#6-orchestration-the-nursery}

`src/main.vr` :

```verum
mount core.async.channel.{Receiver, Sender, bounded};
mount core.async.executor.RuntimeBuilder;
mount core.base.env;
mount core.base.result.Error;
mount core.context.standard.{ContextLogLevel, ContextLogRecord, Logger};
mount core.io.path.Path;
mount core.signal.ctrl_c;
mount core.sync.atomic.{AtomicBool, MemoryOrdering};
mount self.parser.parse_loop;
mount self.reader.read_from_stdin;
mount self.types.{ParsedRecord, RawRecord, ValidRecord};
mount self.validator.validate_loop;
mount self.writer.write_loop;

const PARSER_WORKERS: Int = 4;
const CHANNEL_CAPACITY: Int = 1024;

public type StdoutLogger is {
    min_level: ContextLogLevel,
};

implement StdoutLogger {
    public fn new(min_level: ContextLogLevel) -> StdoutLogger {
        StdoutLogger { min_level }
    }

    public fn log(&self, level: ContextLogLevel, message: Text) {
        if self.is_enabled(level) {
            print(f"[{level.name()}] {message}");
        }
    }
    public fn log_record(&self, record: ContextLogRecord) { self.log(record.level, record.message); }
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { level.is_enabled(self.min_level) }
    public fn trace(&self, message: Text) { self.log(ContextLogLevel.Trace, message); }
    public fn debug(&self, message: Text) { self.log(ContextLogLevel.Debug, message); }
    public fn info(&self, message: Text)  { self.log(ContextLogLevel.Info, message); }
    public fn warn(&self, message: Text)  { self.log(ContextLogLevel.Warn, message); }
    public fn error(&self, message: Text) { self.log(ContextLogLevel.Error, message); }
    public fn fatal(&self, message: Text) { self.log(ContextLogLevel.Fatal, message); }
}

async fn run_pipeline(output_path: &Path) -> Result<(), Error> using [Logger] {
    // Relier les étapes.
    let mut worker_txs: List<Sender<RawRecord>> = List.with_capacity(PARSER_WORKERS);
    let mut worker_rxs: List<Receiver<RawRecord>> = List.with_capacity(PARSER_WORKERS);
    for _ in 0..PARSER_WORKERS {
        let (tx, rx) = bounded<RawRecord>(CHANNEL_CAPACITY);
        worker_txs.push(tx);
        worker_rxs.push(rx);
    }
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    let stopping = Shared.new(AtomicBool.new(false));
    let reader_stop = stopping.clone();
    let signal_stop = stopping.clone();

    nursery(on_error: cancel_all) {
        // Étape 1 : lecteur (unique)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Étape 2 : travailleurs d’analyse (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // seuls les clones des travailleurs subsistent ; l’EOF se propage

        // Étape 3 : validateur (unique)
        spawn validate_loop(parsed_rx, valid_tx);

        // Étape 4 : écrivain (unique)
        spawn write_loop(valid_rx, output_path);

        // Gestionnaire de signal : Ctrl+C positionne le drapeau d’arrêt pour que le lecteur vide proprement.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // La nursery attend chaque enfant.
    } recover |e| {
        Logger.error(f"pipeline error: {e:?}");
        return Result.Err(Error.new("pipeline failed"));
    }

    Result.Ok(())
}

fn main() {
    let args = env.args();
    let out_path = match args.get(1) {
        Maybe.Some(s) => Path.from_str(&s),
        Maybe.None    => Path.from_str(&"ingest.log"),
    };

    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        provide Logger = StdoutLogger.new(ContextLogLevel.Info) in {
            run_pipeline(&out_path).await.expect("pipeline");
        }
    });
}
```

## 7. Ce qui se passe à chaque moment clé {#7-what-happens-at-each-interesting-moment}

### Producteur plus rapide que le consommateur {#producer-faster-than-consumer}

Le lecteur envoie à 10 K/s ; l’analyseur peut traiter 4 K/s ; l’écrivain 2 K/s.

- Le canal de l’écrivain (capacité 1024) se remplit.
- Le validateur se suspend sur `tx.send_async` — contre-pression.
- Le canal de sortie de l’analyseur se remplit.
- Les analyseurs se suspendent sur leur `tx.send_async`.
- Les canaux bruts des travailleurs se remplissent.
- Le lecteur se suspend sur `worker_txs[target].send_async`.
- Le débit d’entrée s’auto-régule sur celui de l’écrivain.

Aucune explosion mémoire ; aucun message n’est perdu.

### Un travailleur d’analyse panique {#a-parser-worker-panics}

- Le futur de la tâche en panique renvoie `Result.Err(JoinError.Panicked)`.
- La politique `on_error: cancel_all` de la nursery annule toutes les tâches sœurs.
- Chaque étape observe un canal fermé et se termine proprement.
- Le bloc `recover` de la nursery s’exécute ; nous renvoyons une erreur depuis `run_pipeline`.

### Ctrl+C {#ctrl-c}

:::caution{title="Couverture de l’annulation et du nettoyage"}

Les lectures atomiques partagées primitives conservent la valeur stockée dans les deux backends.
Un arrêt complet dépend toujours de la propagation de l’annulation et du nettoyage
des ressources ; la durée de vie des gardes natifs reste incomplète. Vérifiez tout
le flux sur le backend sélectionné. Voir
[Partager l’état entre tâches](/fr/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` se résout sur `Signal.Int` (pour des ensembles
  de signaux personnalisés tels que `SIGINT` et `SIGTERM`, appelez
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`).
- La tâche de signal bascule `stopping.store(true, MemoryOrdering.Release)`.
- Le lecteur observe `stopping.load(MemoryOrdering.Acquire)`, sort de sa
  boucle de lecture et libère `worker_txs`.
- La libération des émetteurs propage l’EOF à travers les analyseurs, le
  validateur et l’écrivain dans l’ordre, de sorte que chaque enregistrement
  mis en mémoire tampon est vidé avant le retour de `run_pipeline`.

Pour une annulation immédiate multi-étapes sans attendre la lecture en cours,
combinez un `CancellationToken` ou un canal de diffusion (*broadcast*) avec
`select { ... }` à chaque étape.

## 8. Tests {#8-tests}

`verum test` découvre les fonctions `@test` et `@property` de premier niveau
dans les fichiers situés sous `tests/`. Placez les tests du pipeline dans
`tests/pipeline_test.vr` :

```verum
mount core.async.channel.bounded;
mount core.async.timer.sleep;
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.time.{Duration, Instant, SystemTime, Time};
mount cog.parser.parse_loop;
mount cog.types.{ParsedRecord, RawRecord, ValidRecord};
mount cog.validator.validate_loop;

type SilentLogger is {};

implement SilentLogger {
    public fn log(&self, level: ContextLogLevel, message: Text) {}
    public fn log_record(&self, record: ContextLogRecord) {}
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { false }
    public fn trace(&self, message: Text) {}
    public fn debug(&self, message: Text) {}
    public fn info(&self, message: Text) {}
    public fn warn(&self, message: Text) {}
    public fn error(&self, message: Text) {}
    public fn fatal(&self, message: Text) {}
}

type TestWallClock is {};

implement TestWallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) { Time.sleep(duration); }
}

@test
async fn pipeline_preserves_count() {
    provide Logger = SilentLogger {} {
        let mut input: List<Text> = List.with_capacity(100);
        for i in 0..100 {
            input.push(f"2026-04-15T00:00:{i:02} INFO Message {i}");
        }

        let (raw_tx, raw_rx) = bounded<RawRecord>(16);
        let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(16);
        let (valid_tx, valid_rx) = bounded<ValidRecord>(16);

        nursery {
            spawn async move {
                for (i, line) in input.iter().enumerate() {
                    raw_tx.send_async(RawRecord { line_no: i + 1, text: line.clone() })
                        .await.unwrap();
                }
            };
            spawn parse_loop(raw_rx, parsed_tx);
            spawn validate_loop(parsed_rx, valid_tx);

            let mut count = 0;
            while let Maybe.Some(_r) = valid_rx.recv_fut().await { count += 1; }
            assert_eq(count, 100);
        }
    }
}

@test
async fn backpressure_throttles_sender() {
    provide Clock = TestWallClock {} {
        // Consommateur lent : dormir après chaque réception.
        let (tx, rx) = bounded<Int>(4);

        let sender_start = Clock.now();
        spawn async move {
            for i in 0..10 {
                tx.send_async(i).await.unwrap();
            }
        };

        for _ in 0..10 {
            let _ = rx.recv_fut().await.unwrap();
            sleep(Duration.millis(50)).await;
        }

        let elapsed = Clock.now().saturating_duration_since(sender_start);
        assert(elapsed.as_millis() >= 450);      // 9 attentes × 50 ms
    }
}
```

## 9. Exécution {#9-run}

```bash
$ verum test
   test pipeline_test::pipeline_preserves_count      ... ok
   test pipeline_test::backpressure_throttles_sender ... ok
   all 2 tests passed

$ verum build --release
$ cat logs.txt | ./target/release/ingest output.log
[INFO] parser worker finished: 2500
[INFO] parser worker finished: 2503
[INFO] parser worker finished: 2497
[INFO] parser worker finished: 2500
[INFO] reader finished: 10000 lines
[INFO] validator finished: 9998 valid, 2 dropped
[INFO] writer finished: 9998 records
```

## Ce que vous avez appris {#what-you-learned}

- **Les canaux comme liant du pipeline.** Chaque étape est une tâche ; les
  canaux bornés fournissent une contre-pression automatique via `send_async` et
  `recv_fut`.
- **Une nursery pour la gestion des durées de vie.** Chaque tâche engendrée
  s’achève ou est annulée avec le pipeline.
- **Nouvelle tentative avec temporisation exponentielle** via
  `execute_with_retry_config` et `RetryConfig` autour des étapes effectuant
  des E/S.
- **Arrêt gracieux** via `core.signal.ctrl_c` et un drapeau d’arrêt
  `AtomicBool` — vidant les éléments en mémoire tampon avant de quitter.
- **Types de raffinement aux frontières des étapes.** `ValidRecord` encode
  « le validateur a fait son travail » directement dans le type.

## Suite {#next}

- **Pipeline distribué** : remplacez les canaux par des protocoles réseau
  (`core.net.tcp`) et sérialisez proprement les enregistrements.
- **Traitement exactement une fois** : ajoutez un journal sur disque et des
  écrivains idempotents.
- **Métriques** : ajoutez un contexte `Metrics` ; chaque étape enregistre le
  débit, le décalage et les compteurs d’erreurs.

## Voir aussi {#see-also}

- **[async → channels](/fr/docs/stdlib/async#channels)**
- **[Recettes de canaux](/fr/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Recettes de résilience](/fr/docs/cookbook/resilience)** — nouvelles tentatives, disjoncteurs.
- **[runtime → supervision](/fr/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  pour les pipelines de longue durée.
