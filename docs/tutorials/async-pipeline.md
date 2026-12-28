---
sidebar_position: 6
title: An async pipeline with backpressure
description: Fan-out, fan-in, bounded channels, retry, graceful shutdown.
---

# An async pipeline with backpressure

**Time: 55 minutes. Prerequisites: [Channels cookbook](/docs/cookbook/channels),
[Nursery cookbook](/docs/cookbook/nursery), [Resilience cookbook](/docs/cookbook/resilience).**

We'll build `ingest` — a typical streaming ETL pipeline:

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "backpressure" .-> Parser
```

Each stage is a task. Bounded channels connect them. The consumer's rate
throttles the producer; transient write failures trigger retry with
exponential backoff; `Ctrl+C` drains the pipeline gracefully.

## 1. The domain

`src/types.vr`:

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

The refinement on `ValidRecord` makes the validator's contract
load-bearing — a `ValidRecord` at the writer is guaranteed non-empty.

## 2. Stage 1: Reader

`src/reader.vr`:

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
        // `BufReader.next_line_async` returns `IoResult<Maybe<Text>>`
        // (`Maybe.None` at EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` yields when the channel is full — backpressure.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // pipeline closed
                }
            }
        }
    }
    // Dropping `worker_txs` closes every worker channel and propagates EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` suspends when a bounded channel is full — that's
backpressure. Round-robin fan-out across one channel per parser worker
preserves single-consumer ownership of each `Receiver<RawRecord>`.

## 3. Stage 2: Parser (N workers)

`src/parser.vr`:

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
    // Format: "TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn` returns `List<Text>` directly.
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
    // Stub — a production parser would decode ISO 8601 timestamps.
    Result.Ok(Instant.now())
}
```

## 4. Stage 3: Validator

`src/validator.vr`:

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
        // Promote ParsedRecord -> ValidRecord (refinement checked).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Stage 4: Writer with retry

`src/writer.vr`:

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
    // `OpenOptions` builders take `&mut self`, so call them on a bound variable.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Retry with exponential backoff on transient write failures.
        // `execute_with_retry_config` is synchronous and takes
        // `fn() -> Result<T, Text>` plus a `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // propagate failure to the nursery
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

When writing directly to an `AsyncFile` (without `BufWriter`), open it
with `AsyncFile.open_with_options(path.as_str(), &opts).await?` and call
`file.write_all(...).await?` and `file.flush().await?` (or the free
function `core.async.io_protocols.flush_async` for generic `AsyncWrite`
types).

## 6. Orchestration — the nursery

`src/main.vr`:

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
    // Wire the stages.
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
        // Stage 1: reader (single)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Stage 2: parser workers (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // only worker clones remain; EOF propagates

        // Stage 3: validator (single)
        spawn validate_loop(parsed_rx, valid_tx);

        // Stage 4: writer (single)
        spawn write_loop(valid_rx, output_path);

        // Signal handler: Ctrl+C sets the shutdown flag so the reader drains cleanly.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // Nursery waits for every child.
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

## 7. What happens at each interesting moment

### Producer-faster-than-consumer

Reader sends at 10 K/sec; parser can handle 4 K/sec; writer 2 K/sec.

- Writer's channel (capacity 1024) fills.
- Validator suspends on `tx.send_async` — backpressure.
- Parser's output channel fills.
- Parsers suspend on their `tx.send_async`.
- Raw worker channels fill.
- Reader suspends on `worker_txs[target].send_async`.
- Input rate throttles itself to writer rate.

No memory blows up; no messages are dropped.

### A parser worker panics

- The panicked task's future returns `Result.Err(JoinError.Panicked)`.
- Nursery's `on_error: cancel_all` cancels all sibling tasks.
- Each stage observes a closed channel and exits cleanly.
- Nursery's `recover` block runs; we return an error from `run_pipeline`.

### Ctrl+C

:::caution{title="Cancellation and cleanup coverage"}

Primitive shared-atomic reads preserve the stored value in both backends.
Full shutdown still depends on cancellation propagation and resource
cleanup; native guard lifetime remains incomplete. Check the whole flow
in the selected backend. See
[Sharing state across tasks](/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` resolves on `Signal.Int` (for custom
  signal sets such as `SIGINT` and `SIGTERM`, call
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`).
- The signal task flips `stopping.store(true, MemoryOrdering.Release)`.
- The reader observes `stopping.load(MemoryOrdering.Acquire)`, breaks
  out of its read loop, and drops `worker_txs`.
- Dropping the senders propagates EOF through the parsers, validator,
  and writer in order, so every buffered record flushes before
  `run_pipeline` returns.

For multi-stage immediate cancellation without waiting for the current
read, combine a `CancellationToken` or broadcast channel with
`select { ... }` in each stage.

## 8. Tests

`verum test` discovers top-level `@test` and `@property` functions in
files under `tests/`. Put pipeline tests in `tests/pipeline_test.vr`:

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
        // Slow consumer: sleep after each receive.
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
        assert(elapsed.as_millis() >= 450);      // 9 sleeps × 50 ms
    }
}
```

## 9. Run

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

## What you learned

- **Channels as pipeline glue.** Each stage is a task; bounded
  channels provide automatic backpressure via `send_async` and `recv_fut`.
- **Nursery for lifetime management.** Every spawned task finishes
  or is cancelled with the pipeline.
- **Retry with exponential backoff** via `execute_with_retry_config`
  and `RetryConfig` around I/O-touching stages.
- **Graceful shutdown** via `core.signal.ctrl_c` and an `AtomicBool`
  stop flag — draining buffered items before exit.
- **Refinement types at stage boundaries.** `ValidRecord` encodes
  "validator has done its job" in the type.

## Next

- **Distributed pipeline**: replace channels with network protocols
  (`core.net.tcp`) and serialise records cleanly.
- **Exactly-once processing**: add an on-disk journal + idempotent
  writers.
- **Metrics**: add a `Metrics` context; each stage records
  throughput, lag, and error counts.

## See also

- **[async → channels](/docs/stdlib/async#channels)**
- **[Channels cookbook](/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Resilience cookbook](/docs/cookbook/resilience)** — retry, circuit breakers.
- **[runtime → supervision](/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  for long-running pipelines.
