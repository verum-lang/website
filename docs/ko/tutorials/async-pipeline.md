---
sidebar_position: 6
title: 배압이 적용된 비동기 파이프라인
description: 팬아웃, 팬인, 유한 채널, 재시도, 우아한 종료.
locale: "ko"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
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

각 단계는 하나의 태스크이며, 채널이 이들을 연결합니다. 소비자의 처리 속도가
생산자의 속도를 조절하고, 실패가 발생하면 지수 백오프로 재시도하며,
`Ctrl+C` 입력 시 파이프라인을 우아하게 비운 뒤 종료합니다.

## 1. 도메인 모델 {#1-the-domain}

`src/types.vr`:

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

`ValidRecord`의 정제 타입은 검증기(validator)의 계약을
핵심 불변식으로 만듭니다. 기록기(writer)에 도달한 `ValidRecord`는 비어 있지 않음이 보장됩니다.

## 2. 1단계: 리더(Reader) {#2-stage-1-reader}

`src/reader.vr`:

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
        // `BufReader.next_line_async`는 `IoResult<Maybe<Text>>`를 반환하며,
        // EOF는 `Maybe.None`입니다. `read_line_async`는 존재하지 않으며,
        // 그에 따른 바이트 수 0 기준 EOF 검사 역시 존재하지 않습니다.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // 큐가 가득 차면 일시 중단 — 생산자가 소비자를 기다립니다.
                if tx.send(rec).await.is_err() { break; } // 파이프라인이 닫힘
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

채널이 가득 차면 `tx.send`가 일시 중단됩니다. 이것이 바로 배압(backpressure)입니다.

## 3. 2단계: 파서(N개 워커) {#3-stage-2-parser-n-workers}

`src/parser.vr`:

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
    // 형식: "TIMESTAMP SEVERITY MESSAGE..."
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
    // 스텁 — 실제 파서는 ISO 8601 등을 처리합니다.
    Result.Ok(Instant.now())
}
```

## 4. 3단계: 검증기(Validator) {#4-stage-3-validator}

`src/validator.vr`:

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
        // ParsedRecord -> ValidRecord 승격 (정제 검사 수행).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. 4단계: 재시도가 적용된 기록기(Writer) {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async`는 존재하지 않으며 비동기 진입점은
    // `AsyncFile.open_with_options`입니다. 또한 OpenOptions 빌더는
    // `&mut self`를 받으므로 바인딩된 변수에서 호출해야 합니다.
    // `new()`에 바로 체이닝하면 널 역참조가 발생합니다.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // 일시적인 쓰기 실패 시 지수 백오프로 재시도합니다.
        let result = execute_with_retry_config(
            // `write_all`은 `Write` 프로토콜에서 제공되며
            // 동기(SYNCHRONOUS) 함수입니다. `BufWriter`에는 비동기 라이터가 없습니다.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig`에는 정확히 네 개의 필드만 있으며,
            // `backoff_factor`는 Float가 아닌 Int 배수입니다.
            // `jitter` 필드는 존재하지 않습니다.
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
                break;          // 실패를 nursery로 전파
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

## 6. 오케스트레이션 — 너서리(nursery) {#6-orchestration-the-nursery}

`src/main.vr`:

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
    // 각 단계를 연결합니다.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // 1단계: 리더 (단일 태스크)
        spawn read_from_stdin(raw_tx);

        // 2단계: 파서 워커 (N개 태스크)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // 마지막 복제본 해제; EOF 전파

        // 3단계: 검증기 (단일 태스크)
        spawn validate_loop(parsed_rx, valid_tx);

        // 4단계: 기록기 (단일 태스크)
        spawn write_loop(valid_rx, output_path);

        // 시그널 핸들러: Ctrl+C가 우아한 드레인을 트리거합니다.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // 모든 송신자를 드롭하면 각 단계를 거쳐 우아하게 EOF가 전파됩니다.
            drop(raw_tx);
        };

        // Nursery는 모든 자식 태스크를 기다립니다.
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

## 7. 주요 상황에서 일어나는 동작 {#7-what-happens-at-each-interesting-moment}

### 생산자가 소비자보다 빠를 때 {#producer-faster-than-consumer}

리더가 초당 10K건을 보내고, 파서는 초당 4K건, 기록기는 초당 2K건을 처리할 수 있다고 가정해 봅시다.

- 기록기의 채널(용량 1024)이 가득 찹니다.
- 검증기가 `tx.send`에서 일시 중단됩니다 — 배압이 걸립니다.
- 파서의 출력 채널이 가득 찹니다.
- 파서들이 각자의 `tx.send`에서 일시 중단됩니다.
- 원시 레코드 채널이 가득 찹니다.
- 리더가 `tx.send`에서 일시 중단됩니다.
- 입력 속도가 기록기의 처리 속도에 맞춰 자동으로 조절됩니다.

메모리가 폭증하지 않으며 메시지도 유실되지 않습니다.

### 파서 워커 중 하나가 패닉할 때 {#a-parser-worker-panics}

- 패닉이 발생한 태스크의 퓨처가 `Err(JoinError.Panicked)`를 반환합니다.
- 너서리의 `on_error: cancel_all`이 모든 형제 태스크를 취소합니다.
- 각 단계는 닫힌 채널을 감지하고 깔끔하게 종료합니다.
- 너서리의 `recover` 블록이 실행되며, `run_pipeline`에서 에러를 반환합니다.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)`가 깨어납니다.
- 시그널 태스크가 `raw_tx`를 드롭합니다. 리더가 다른 송신자 복제본을 보유하고 있으므로 실제로는 둘 다 드롭해야 합니다. 즉, 로컬 `raw_tx`와 시그널 태스크의 복제본을 드롭하더라도 리더 자신의 송신자가 여전히 살아 있으므로, 별도의 취소 메커니즘을 통해 리더에게 알려야 합니다.

종료 처리를 다음과 같이 바로잡겠습니다.

:::caution{title="취소 및 정리 지원 범위"}

원시 공유 원자적(atomic) 읽기는 두 백엔드 모두에서 저장된 값을 보존합니다.
전체 종료 과정은 여전히 취소 전파와 리소스 정리에 의존하며, 네이티브 가드(guard) 수명 관리는 아직 완전하지 않습니다. 선택한 백엔드에서 전체 흐름을 반드시 확인하시기 바랍니다.
[태스크 간 상태 공유](/ko/docs/cookbook/shared-state)를 참고하십시오.
:::

```verum
// 공유 플래그를 통한 종료
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// 리더 내부:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // 다음 줄 읽기
}
```

또는 더 간단하게, 종료 알림용 브로드캐스트 채널과 각 단계의 `select!`를 사용할 수도 있습니다.

## 8. 테스트 {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // 인메모리 Reader를 통해 가짜 입력 주입.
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
        // 느린 소비자: 각 recv 이후 sleep.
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
        assert(elapsed.as_millis() >= 450);      // 9회 sleep × 50 ms
    }
}
```

## 9. 실행 {#9-run}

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

## 배운 내용 {#what-you-learned}

- **파이프라인 접착제 역할의 채널.** 각 단계는 태스크이며, 유한 채널이
  자동으로 배압을 제공합니다.
- **수명 관리를 위한 너서리.** 생성된 모든 태스크는 파이프라인이 끝날 때까지
  함께 유지되거나 파이프라인과 함께 취소됩니다.
- **재시도 + 서킷 브레이커**는 I/O를 다루는 단계 주변에서 자연스럽게 조합됩니다.
- **우아한 종료** — 플래그와 시그널 태스크를 통해 `Ctrl+C`로 인한
  데이터 유실을 방지합니다.
- **단계 경계에서의 정제 타입.** `ValidRecord`는 "검증기가 역할을 완수했다"는
  사실을 타입으로 인코딩합니다.

## 다음 단계 {#next}

- **분산 파이프라인**: 채널을 네트워크 프로토콜(`net.tcp`)로 교체하고
  `@derive(Serialize)`로 직렬화해 보십시오.
- **정확히 한 번(Exactly-once) 처리**: 디스크 저널과 멱등(idempotent)
  기록기를 추가해 보십시오.
- **메트릭**: `Metrics` 컨텍스트를 추가하여 각 단계에서 처리량, 지연,
  에러 횟수를 기록해 보십시오.

## 참고 자료 {#see-also}

- **[async → 채널](/ko/docs/stdlib/async#channels)**
- **[채널 쿡북](/ko/docs/cookbook/channels)** — MPSC / 브로드캐스트 / 원샷 채널.
- **[복원력 쿡북](/ko/docs/cookbook/resilience)** — 재시도, 서킷 브레이커.
- **[runtime → 슈퍼비전](/ko/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  장기 실행 파이프라인용.
