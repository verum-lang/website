---
sidebar_position: 6
title: Un pipeline asynchrone avec contre-pression
description: Fan-out, fan-in, canaux bornés, nouvelle tentative, arrêt gracieux.
locale: "fr"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
slug: "/fr/docs/tutorials/async-pipeline"
---

# Un pipeline asynchrone avec contre-pression {#an-async-pipeline-with-backpressure}

**Durée : 55 minutes. Prérequis : [Recettes de canaux](/fr/docs/cookbook/channels),
[Recettes de nursery](/fr/docs/cookbook/nursery), [Recettes de résilience](/fr/docs/cookbook/resilience).**

Nous allons construire `ingest` — un pipeline ETL en streaming typique :

```mermaid
flowchart LR
    stdin(["stdin"])
    Parser["Analyseur"]
    Validator["Validateur"]
    Writer["Écrivain"]
    output(["sortie"])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "contre-pression" .-> Parser
```

Chaque étape est une tâche. Des canaux les relient. Le débit du
consommateur régule le producteur ; les échecs déclenchent une nouvelle
tentative avec temporisation exponentielle ; `Ctrl+C` vide le pipeline
gracieusement.

## 1. Le domaine {#1-the-domain}

`src/types.vr` :

```verum
public type RawRecord is {
    line_no: Int,
    text: Text,
};

public type ParsedRecord is {
    line_no: Int,
    timestamp: Instant,
    severity: Severity,
    message: Text,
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
mount core.async.*;
mount core.io.*;
mount .self.types.RawRecord;

public async fn read_from_stdin(tx: Sender<RawRecord>)
    using [Logger]
    -> Result<Int, Error>
{
    let stdin = stdin();
    let mut reader = BufReader.new(stdin.lock());
    let mut line_no = 0;

    loop {
        // `BufReader.next_line_async` renvoie `IoResult<Maybe<Text>>` ;
        // EOF correspond à `Maybe.None`. Il n’existe pas de `read_line_async`, et le
        // test de fin de fichier par nombre d’octets nul qu’il impliquait n’existe pas non plus.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Si la file est pleine, suspendre — le producteur attend le consommateur.
                if tx.send(rec).await.is_err() { break; } // pipeline fermé
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`tx.send` suspend l’exécution lorsque le canal est plein — c’est la contre-pression.

## 3. Étape 2 : Analyseur (N travailleurs) {#3-stage-2-parser-n-workers}

`src/parser.vr` :

```verum
mount core.async.*;
mount core.text.*;
mount .self.types.*;

public async fn parse_loop(
    mut rx: Receiver<RawRecord>,
    tx: Sender<ParsedRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut processed = 0;

    while let Maybe.Some(raw) = rx.recv().await {
        match parse_one(&raw) {
            Result.Ok(parsed) => {
                if tx.send(parsed).await.is_err() { break; }
                processed += 1;
            }
            Result.Err(e) => {
                Logger.warn(&f"parse error at line {raw.line_no}: {e}");
            }
        }
    }
    Logger.info(&f"parser worker finished: {processed}");
    Result.Ok(processed)
}

fn parse_one(raw: &RawRecord) -> Result<ParsedRecord, Error> {
    // Format : "TIMESTAMP SEVERITY MESSAGE..."
    let parts: List<&Text> = raw.text.splitn(3, &" ").collect();
    if parts.len() < 3 {
        return Result.Err(Error.new(&"not enough fields"));
    }
    let timestamp = parse_timestamp(parts[0])?;
    let severity = match parts[1].as_str() {
        "DEBUG" => Severity.Debug,
        "INFO"  => Severity.Info,
        "WARN"  => Severity.Warn,
        "ERROR" => Severity.Error,
        s       => return Result.Err(Error.new(&f"bad severity: {s}")),
    };
    Result.Ok(ParsedRecord {
        line_no: raw.line_no,
        timestamp,
        severity,
        message: parts[2].to_string(),
    })
}

fn parse_timestamp(s: &Text) -> Result<Instant, Error> {
    // Ébauche — un véritable analyseur gérerait l’ISO 8601, etc.
    Result.Ok(Instant.now())
}
```

## 4. Étape 3 : Validateur {#4-stage-3-validator}

`src/validator.vr` :

```verum
mount core.async.*;
mount .self.types.*;

public async fn validate_loop(
    mut rx: Receiver<ParsedRecord>,
    tx: Sender<ValidRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut valid = 0;
    let mut invalid = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        if rec.message.is_empty() {
            invalid += 1;
            Logger.debug(&f"dropping empty message line {rec.line_no}");
            continue;
        }
        // Promotion ParsedRecord -> ValidRecord (raffinement vérifié).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Étape 4 : Écrivain avec nouvelle tentative {#5-stage-4-writer-with-retry}

`src/writer.vr` :

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` n’existe pas ; le point d’entrée asynchrone est
    // `AsyncFile.open_with_options`. Et les constructeurs OpenOptions prennent
    // `&mut self`, ils sont donc appelés sur une variable LIÉE — les chaîner
    // directement sur `new()` provoque un déréférencement nul.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Nouvelle tentative avec temporisation exponentielle lors d’échecs d’écriture transitoires.
        let result = execute_with_retry_config(
            // `write_all` provient du protocole `Write` et est
            // SYNCHRONE — `BufWriter` n’a pas de méthode d’écriture asynchrone.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` possède exactement quatre champs, et
            // `backoff_factor` est un multiplicateur Int, pas un Float.
            // Il n’y a pas de champ `jitter`.
            RetryConfig {
                max_retries: 3,
                initial_delay_ms: 50,
                max_delay_ms: 500,
                backoff_factor: 2,
            }
        ).await;

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(&f"write failed after retries: {e}");
                break;          // propager l’échec à la nursery
            }
        }
    }

    writer.flush_async().await?;
    Logger.info(&f"writer finished: {written} records");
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

## 6. Orchestration — la nursery {#6-orchestration-the-nursery}

`src/main.vr` :

```verum
mount core.async.*;
mount core.io.*;
mount core.base.env;
mount .self.reader.read_from_stdin;
mount .self.parser.parse_loop;
mount .self.validator.validate_loop;
mount .self.writer.write_loop;
mount .self.types.*;

const PARSER_WORKERS: Int = 4;
const CHANNEL_CAPACITY: Int = 1024;

async fn run_pipeline(output_path: &Path) -> Result<(), Error> using [Logger] {
    // Relier les étapes.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Étape 1 : lecteur (unique)
        spawn read_from_stdin(raw_tx);

        // Étape 2 : travailleurs d’analyse (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // dernier clone libéré ; l’EOF se propage

        // Étape 3 : validateur (unique)
        spawn validate_loop(parsed_rx, valid_tx);

        // Étape 4 : écrivain (unique)
        spawn write_loop(valid_rx, output_path);

        // Gestionnaire de signal : Ctrl+C déclenche une vidange gracieuse.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Libérer tous les émetteurs déclenche une EOF gracieuse à chaque étape.
            drop(raw_tx);
        };

        // La nursery attend tous les enfants.
    } recover |e| {
        Logger.error(&f"pipeline error: {e:?}");
        return Result.Err(Error.new(&"pipeline failed"));
    }

    Result.Ok(())
}

fn main() {
    let args = env.args();
    let out_path = args.get(1)
        .map(|s| Path.from(s.as_str()))
        .unwrap_or(Path.from(&"ingest.log"));

    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        provide Logger = ConsoleLogger.new(LogLevel.Info) in {
            run_pipeline(&out_path).await.expect("pipeline")
        }
    });
}
```

## 7. Ce qui se passe à chaque moment clé {#7-what-happens-at-each-interesting-moment}

### Producteur plus rapide que le consommateur {#producer-faster-than-consumer}

Le lecteur envoie à 10 K/s ; l’analyseur peut traiter 4 K/s ; l’écrivain 2 K/s.

- Le canal de l’écrivain (capacité 1024) se remplit.
- Le validateur se suspend sur `tx.send` — contre-pression.
- Le canal de sortie de l’analyseur se remplit.
- Les analyseurs se suspendent sur leur `tx.send`.
- Le canal brut se remplit.
- Le lecteur se suspend sur `tx.send`.
- Le débit d’entrée s’auto-régule sur celui de l’écrivain.

Aucune explosion mémoire ; aucun message n’est perdu.

### Un travailleur d’analyse panique {#a-parser-worker-panics}

- Le futur de la tâche en panique renvoie `Err(JoinError.Panicked)`.
- La politique `on_error: cancel_all` de la nursery annule toutes les tâches sœurs.
- Chaque étape observe un canal fermé et se termine proprement.
- Le bloc `recover` de la nursery s’exécute ; nous renvoyons une erreur depuis `run_pipeline`.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` se réveille.
- La tâche de signal libère `raw_tx`. Comme le lecteur détient l’autre
  clone de l’émetteur, nous libérons en fait les deux : notre `raw_tx` local et,
  après que la tâche de signal libère son clone, le propre émetteur du lecteur est
  toujours actif — mais le lecteur est averti via un mécanisme d’annulation distinct...

Corrigeons la procédure d’arrêt :

:::caution{title="Couverture de l’annulation et du nettoyage"}

Les lectures atomiques partagées primitives conservent la valeur stockée dans les deux backends.
Un arrêt complet dépend toujours de la propagation de l’annulation et du nettoyage
des ressources ; la durée de vie des gardes natifs reste incomplète. Vérifiez tout
le flux sur le backend sélectionné. Voir
[Partager l’état entre tâches](/fr/docs/cookbook/shared-state).
:::

```verum
// Arrêt via drapeau partagé
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// Dans le lecteur :
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // lire la ligne suivante
}
```

Ou plus simplement : utilisez un canal de diffusion (broadcast) pour les
notifications d’arrêt et `select!` à chaque étape.

## 8. Tests {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Injecter une entrée factice via un Reader en mémoire.
        let input: List<Text> = (0..100).map(|i|
            f"2026-04-15T00:00:{i:02} INFO Message {i}"
        ).collect();

        let (raw_tx, raw_rx) = bounded<RawRecord>(16);
        let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(16);
        let (valid_tx, mut valid_rx) = bounded<ValidRecord>(16);

        nursery {
            spawn async move {
                for (i, line) in input.iter().enumerate() {
                    raw_tx.send(RawRecord { line_no: i + 1, text: line.clone() })
                        .await.unwrap();
                }
            };
            spawn parse_loop(raw_rx, parsed_tx);
            spawn validate_loop(parsed_rx, valid_tx);

            let mut count = 0;
            while let Maybe.Some(_r) = valid_rx.recv().await { count += 1; }
            assert_eq(count, 100);
        }
    }

    @test
    async fn backpressure_throttles_sender() using [Clock] {
        // Consommateur lent : attendre après chaque recv.
        let (tx, mut rx) = bounded<Int>(4);

        let sender_start = Clock.now();
        spawn async move {
            for i in 0..10 {
                tx.send(i).await.unwrap();
            }
        };

        for _ in 0..10 {
            let _ = rx.recv().await.unwrap();
            sleep(50.millis()).await;
        }

        let elapsed = Clock.now() - sender_start;
        assert(elapsed.as_millis() >= 450);      // 9 attentes × 50 ms
    }
}
```

## 9. Exécution {#9-run}

```bash
$ verum build --release
$ cat logs.txt | ./target/release/ingest output.log
[info] parser worker finished: 2500
[info] parser worker finished: 2503
[info] parser worker finished: 2497
[info] parser worker finished: 2500
[info] reader finished: 10000 lines
[info] validator finished: 9998 valid, 2 dropped
[info] writer finished: 9998 records
```

## Ce que vous avez appris {#what-you-learned}

- **Les canaux comme liant du pipeline.** Chaque étape est une tâche ; les
  canaux bornés fournissent une contre-pression automatique.
- **Une nursery pour la gestion des durées de vie.** Chaque tâche engendrée
  survit ou est annulée avec le pipeline.
- **Nouvelle tentative + disjoncteur** se composent naturellement autour des
  étapes effectuant des E/S.
- **Arrêt gracieux** via un drapeau et une tâche de signal — aucune perte
  de données provoquée par `Ctrl+C`.
- **Types de raffinement aux frontières des étapes.** `ValidRecord` encode
  « le validateur a fait son travail » directement dans le type.

## Suite {#next}

- **Pipeline distribué** : remplacez les canaux par des protocoles réseau
  (`net.tcp`) et sérialisez avec `@derive(Serialize)`.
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
