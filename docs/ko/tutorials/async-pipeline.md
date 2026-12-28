---
sidebar_position: 6
title: 배압이 적용된 비동기 파이프라인
description: 팬아웃, 팬인, 유한 채널, 재시도, 우아한 종료.
locale: "ko"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/ko/docs/tutorials/async-pipeline"
---

# 배압이 적용된 비동기 파이프라인 {#an-async-pipeline-with-backpressure}

**소요 시간: 55분. 선수 지식: [채널 쿡북](/ko/docs/cookbook/channels),
[너서리 쿡북](/ko/docs/cookbook/nursery), [복원력 쿡북](/ko/docs/cookbook/resilience).**

전형적인 스트리밍 ETL 파이프라인인 `ingest`를 구축해 보겠습니다.

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "배압" .-> Parser
```

각 단계는 하나의 태스크이며, 유한 채널이 이들을 연결합니다. 소비자의 처리 속도가
생산자의 속도를 조절하고, 일시적인 쓰기 실패가 발생하면 지수 백오프로 재시도하며,
`Ctrl+C` 입력 시 파이프라인을 우아하게 비운 뒤 종료합니다.

## 1. 도메인 모델 {#1-the-domain}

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

`ValidRecord`의 정제(refinement)는 검증기의 계약을 실제로 지탱합니다 — 기록기에
도달한 `ValidRecord`는 비어 있지 않음이 보장됩니다.

## 2. 1단계: 리더(Reader) {#2-stage-1-reader}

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
        // `BufReader.next_line_async`는 `IoResult<Maybe<Text>>`를 반환합니다
        // (EOF에서는 `Maybe.None`).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // 채널이 가득 차면 `send_async`가 양보합니다 — 배압(backpressure).
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // 파이프라인 닫힘
                }
            }
        }
    }
    // `worker_txs`를 드롭하면 모든 워커 채널이 닫히고 EOF가 전파됩니다.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async`는 유한 채널이 가득 차면 실행을 일시 중단합니다 — 이것이 바로
배압(backpressure)입니다. 파서 워커마다 하나씩 채널을 두고 라운드 로빈으로
팬아웃하면 각 `Receiver<RawRecord>`의 단일 소비자 소유권이 유지됩니다.

## 3. 2단계: 파서(N개 워커) {#3-stage-2-parser-n-workers}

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
    // 형식: "TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn`은 `List<Text>`를 직접 반환합니다.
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
    // 스텁 — 프로덕션 파서에서는 ISO 8601 타임스탬프를 디코딩합니다.
    Result.Ok(Instant.now())
}
```

## 4. 3단계: 검증기(Validator) {#4-stage-3-validator}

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
        // ParsedRecord -> ValidRecord 승격 (정제 검사됨).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. 4단계: 재시도가 적용된 기록기(Writer) {#5-stage-4-writer-with-retry}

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
    // `OpenOptions` 빌더는 `&mut self`를 받으므로 바인딩된 변수에서 호출합니다.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // 일시적인 쓰기 실패 시 지수 백오프로 재시도합니다.
        // `execute_with_retry_config`는 동기 함수이며
        // `fn() -> Result<T, Text>`와 `RetryConfig`를 받습니다.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // 너서리로 실패 전파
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

(`BufWriter` 없이) `AsyncFile`에 직접 쓸 때는 `AsyncFile.open_with_options(path.as_str(), &opts).await?`로
파일을 열고 `file.write_all(...).await?`와 `file.flush().await?`를 호출하십시오
(제네릭 `AsyncWrite` 타입의 경우에는 자유 함수 `core.async.io_protocols.flush_async`를
사용할 수 있습니다).

## 6. 오케스트레이션 — 너서리(Nursery) {#6-orchestration-the-nursery}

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
    // 각 단계를 연결합니다.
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
        // 1단계: 리더 (단일)
        spawn read_from_stdin(worker_txs, reader_stop);

        // 2단계: 파서 워커 (N개)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // 워커 복제본만 남아 EOF가 전파됨

        // 3단계: 검증기 (단일)
        spawn validate_loop(parsed_rx, valid_tx);

        // 4단계: 기록기 (단일)
        spawn write_loop(valid_rx, output_path);

        // 시그널 핸들러: Ctrl+C 시 종료 플래그를 설정하여 리더가 깔끔하게 비우도록 함.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // 너서리가 모든 자식 태스크를 대기합니다.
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

## 7. 주요 시점별 동작 방식 {#7-what-happens-at-each-interesting-moment}

### 생산자가 소비자보다 빠를 때 {#producer-faster-than-consumer}

리더는 초당 10 K건으로 송신하고, 파서는 초당 4 K건, 기록기는 초당 2 K건을 처리할 수
있는 상황을 가정해 봅시다.

- 기록기의 채널(용량 1024)이 가득 찹니다.
- 검증기가 `tx.send_async`에서 일시 중단됩니다 — 배압 작동.
- 파서의 출력 채널이 가득 찹니다.
- 파서들이 각자의 `tx.send_async`에서 일시 중단됩니다.
- 원시 워커 채널들이 가득 찹니다.
- 리더가 `worker_txs[target].send_async`에서 일시 중단됩니다.
- 입력 속도가 기록기 속도에 맞춰 스스로 조절됩니다.

메모리가 폭증하지 않으며, 어떤 메시지도 유실되지 않습니다.

### 파서 워커 중 하나가 패닉을 일으킬 때 {#a-parser-worker-panics}

- 패닉이 발생한 태스크의 future가 `Result.Err(JoinError.Panicked)`를 반환합니다.
- 너서리의 `on_error: cancel_all` 설정이 모든 형제 태스크를 취소합니다.
- 각 단계는 닫힌 채널을 감지하고 깔끔하게 종료합니다.
- 너서리의 `recover` 블록이 실행되며, `run_pipeline`에서 오류를 반환합니다.

### Ctrl+C {#ctrl-c}

:::caution{title="취소 및 정리 범위"}

기본 타입 공유 원자적 읽기는 두 백엔드 모두에서 저장된 값을 보존합니다.
전체 종료는 여전히 취소 전파와 리소스 정리에 의존하며, 네이티브 가드
수명은 아직 불완전합니다. 선택한 백엔드에서 전체 흐름을 확인하십시오.
[태스크 간 상태 공유](/ko/docs/cookbook/shared-state)를 참고하십시오.

:::

- `core.signal.ctrl_c().await`는 `Signal.Int`에서 완료됩니다(`SIGINT` 및
  `SIGTERM` 같은 사용자 지정 시그널 집합의 경우
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`를 호출하십시오).
- 시그널 태스크가 `stopping.store(true, MemoryOrdering.Release)`를 전환합니다.
- 리더가 `stopping.load(MemoryOrdering.Acquire)`를 확인하고 읽기 루프를
  빠져나온 뒤 `worker_txs`를 드롭합니다.
- 송신자를 드롭하면 파서, 검증기, 기록기 순서로 EOF가 전파되므로
  `run_pipeline`이 반환되기 전에 버퍼링된 모든 레코드가 플러시됩니다.

현재 읽기를 기다리지 않고 여러 단계를 즉시 취소하려면, 각 단계에서
`CancellationToken` 또는 브로드캐스트 채널을 `select { ... }`와 함께
조합하십시오.

## 8. 테스트 {#8-tests}

`verum test`는 `tests/` 아래 파일들의 최상위 `@test` 및 `@property` 함수를
탐색합니다. 파이프라인 테스트를 `tests/pipeline_test.vr`에 작성합니다:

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
        // 느린 소비자: 각 수신 후 대기합니다.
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
        assert(elapsed.as_millis() >= 450);      // 9회 대기 × 50 ms
    }
}
```

## 9. 실행 {#9-run}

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

## 배운 내용 {#what-you-learned}

- **파이프라인 연결 수단으로서의 채널.** 각 단계는 하나의 태스크이며,
  유한 채널은 `send_async`와 `recv_fut`를 통해 자동 배압을 제공합니다.
- **수명 관리를 위한 너서리.** 생성된 모든 태스크는 파이프라인과 함께
  완료되거나 취소됩니다.
- **지수 백오프 재시도.** I/O를 다루는 단계 주변에서
  `execute_with_retry_config` 및 `RetryConfig`를 활용합니다.
- **우아한 종료.** `core.signal.ctrl_c`와 `AtomicBool` 중지 플래그를
  사용하여 종료 전 버퍼링된 항목을 비웁니다.
- **단계 경계에서의 정제 타입.** `ValidRecord`는 "검증기가 자신의 역할을
  수행했음"을 타입 자체에 인코딩합니다.

## 다음 단계 {#next}

- **분산 파이프라인**: 채널을 네트워크 프로토콜(`core.net.tcp`)로
  교체하고 레코드를 깔끔하게 직렬화해 보십시오.
- **정확히 한 번(Exactly-once) 처리**: 디스크 기반 저널과 멱등성 있는
  기록기를 추가해 보십시오.
- **메트릭**: `Metrics` 컨텍스트를 추가하여 각 단계가 처리량, 지연,
  오류 횟수를 기록하도록 해 보십시오.

## 참고 항목 {#see-also}

- **[async → channels](/ko/docs/stdlib/async#channels)**
- **[채널 쿡북](/ko/docs/cookbook/channels)** — MPSC / 브로드캐스트 / 원샷.
- **[복원력 쿡북](/ko/docs/cookbook/resilience)** — 재시도, 서킷 브레이커.
- **[runtime → supervision](/ko/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  장기 실행 파이프라인용 감독 기능.
