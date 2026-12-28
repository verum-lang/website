---
sidebar_position: 4
title: Создание верифицированного HTTP-сервиса
description: Компактный сокращатель URL с типами-уточнениями, конкурентностью через nursery и внедряемым хранилищем.
locale: "ru"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/ru/docs/tutorials/http-service"
---

# Создание верифицированного HTTP-сервиса {#build-a-verified-http-service}

**Время: 60 минут. Предварительные требования: [Hello, World](/ru/docs/getting-started/hello-world),
[Рецепт HTTP-сервера](/ru/docs/cookbook/http-server), [Паттерны типов-уточнений](/ru/docs/cookbook/refinements).**

:::caution{title="Покрытие бэкендов"}

Общий атомарный флаг дренирования покрыт проверками интерпретатора и нативного приёмника. Этого недостаточно, чтобы считать проверенным весь жизненный цикл сервера. Обработка запросов, таймауты, отмена и очистка ресурсов требуют проверки на выбранном бэкенде; очистка защитников (guard) в нативном бэкенде остаётся неполной. См.
[Listener](/ru/docs/stdlib/net/weft/listener) и
[покрытие асинхронных бэкендов](/ru/docs/stdlib/async).

:::

Мы создадим `shortl` — сокращатель URL. Он принимает URL по методу POST,
сохраняет его под коротким кодом и перенаправляет посетителей `/s/<code>`
на исходный адрес. По ходу работы мы:

- Смоделируем предметную область типами-уточнениями (а не обычными строками).
- Внедрим хранилище через систему контекстов, чтобы в тестах его можно было подменить заглушкой.
- Организуем конкурентную обработку запросов с ограничением числа одновременных соединений
  и плавной остановкой под управлением `nursery`.
- Добавим `@verify(formal)` к генератору кодов, чтобы доказать, что каждый
  сгенерированный код удовлетворяет своим инвариантам.
- Напишем тесты в `tests/`, которые проверяют хранилище и HTTP-обработчики.

## 1. Создание каркаса проекта {#1-scaffold}

```bash
$ verum new shortl
$ cd shortl
```

`verum.toml`:

```toml
[cog]
name    = "shortl"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
# Все используемые здесь модули входят в поставку `core`.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Типы предметной области — типы, которые доказывают свойства {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// Короткий код: 6–10 символов из [a-z0-9], без двусмысленности (без 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// URL, который мы готовы сокращать: http(s), короче 2048 байт.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// Сохранённое соответствие.
@derive(Clone)
public type Link is {
    public code:    Code,
    public target:  TargetUrl,
    public created: Instant,
    public hits:    Int { self >= 0 },
};

public fn parse_code(raw: Text) -> Result<Code, Text> {
    let re = Regex.new("^[a-hj-km-np-z2-9]+$").unwrap();
    if 6 <= raw.len() && raw.len() <= 10 && re.is_match(raw.clone()) {
        Result.Ok(raw)
    } else {
        Result.Err("invalid short code")
    }
}

public fn parse_target_url(raw: Text) -> Result<TargetUrl, Text> {
    let re = Regex.new("^https?://[^\\s<>\"]+$").unwrap();
    if raw.len() <= 2048
        && (raw.starts_with(&"http://") || raw.starts_with(&"https://"))
        && re.is_match(raw.clone())
    {
        Result.Ok(raw)
    } else {
        Result.Err("invalid target URL")
    }
}
```

Благодаря этим уточнениям значения `Code` и `TargetUrl` несут свои инварианты
внутри типа. `Text.matches` — это итератор по обычным подстрокам, поэтому проверки
по регулярным выражениям выполняются через `Regex.is_match` (либо через `rx#"..."`,
либо через `Regex.new`). Функция, принимающая `&Code`, не может получить
непроверенные входные данные — валидация выполняется один раз на границе.

## 3. Хранилище — протокол, а не конкретная реализация {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// Хранилище для сокращателя URL — абстрактное, чтобы мы могли подменять
/// реализацию (в памяти / Postgres / Redis), не затрагивая сервисный слой.
public context protocol Store {
    async fn insert(&self, link: Link) -> Result<(), StoreError>;
    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError>;
    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError>;
    async fn total_count(&self) -> Result<Int, StoreError>;
}

public type StoreError is
    | Conflict { public code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. Генератор кодов — доказательство корректности {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // исключает 0/o/1/l

/// Детерминированная генерация кода из начального числа.
/// @verify(formal) доказывает, что результат всегда является валидным Code.
@verify(formal)
public fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures rx#"^[a-hj-km-np-z2-9]+$".is_match(result.clone())
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant rx#"^[a-hj-km-np-z2-9]*$".is_match(out.clone())
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.char_at(idx).unwrap();
        out.push(ch);
        s = s.wrapping_div(n);
        if s == 0 { s = seed.wrapping_add(i as UInt64 + 1); }
        i += 1;
    }
    out      // компилятор: согласно инвариантам, out — валидный Code
}
```

Утверждения `invariant` — это именно то, что позволяет SMT-решателю доказать
постусловия. Каждое из них фиксирует факт, выполняющийся на каждой итерации цикла;
в сочетании с условием выхода они влекут `result.len() == length` и предикат
регулярного выражения.

## 5. Хранилище в памяти (для тестов и локальной разработки) {#5-an-in-memory-store-for-tests-and-local-dev}

`src/store_memory.vr`:

```verum
mount core.collections.map.{Map, MapEntry};
mount core.sync.rwlock.RwLock;
mount self.domain.{Code, Link};
mount self.store.{Store, StoreError};

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    public fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        // `core.sync.rwlock.RwLock` синхронен; держите область блокировки
        // короткой и никогда не удерживайте guard через `.await`.
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.get(code.clone()))
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared")),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.len())
    }
}
```

## 6. Слой HTTP {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Clock, Logger};
mount core.encoding.json.{JsonMap, JsonValue, decode_bytes, stringify};
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.WeftError;
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.text.Text;
mount core.time.Instant;
mount self.codegen;
mount self.domain.{Link, parse_code, parse_target_url};
mount self.store.Store;

fn extract_target(body: &[Byte]) -> Result<Text, Error> {
    let doc = decode_bytes(body)
        .map_err(|e| Error.new(f"invalid JSON: {e.message}"))?;
    match doc {
        JsonValue.JsonObject(fields) => match fields.get("target") {
            Maybe.Some(JsonValue.JsonString(raw)) => Result.Ok(raw),
            _ => Result.Err(Error.new("missing string field 'target'")),
        },
        _ => Result.Err(Error.new("request body must be a JSON object")),
    }
}

fn json_object_field(key: Text, value: JsonValue) -> List<Byte> {
    let mut fields: JsonMap = Map.new();
    fields.insert(key, value);
    stringify(&JsonValue.JsonObject(fields)).into_bytes()
}

/// Сократить URL — принимает JSON-тело `{"target": "..."}`.
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let raw = extract_target(body)?;
    let target = parse_target_url(raw)
        .map_err(|msg| Error.new(msg))?;

    let seed = Clock.now().as_nanos() as UInt64;
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await
        .map_err(|e| Error.new(f"store: {e:?}"))?;

    // Формируем динамический JSON через `JsonValue` + `stringify` (тегированный
    // литерал `json#` выдаёт буквальный шаблон и не интерполирует `${...}`).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// Обработчик перенаправления для /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // по возможности
            Result.Ok(Response.new(StatusCode.new(302))
                .header("location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    let body = json_object_field("count", JsonValue.JsonInt(count));
    Response.new(StatusCode.ok())
        .header("content-type", "application/json")
        .body(body)
}

/// Направить запрос Weft подходящему обработчику.
public async fn route(req: WeftRequest) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.path.as_str()) {
        (Method.Post, "/shorten") => match handle_shorten(req.body_bytes()).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(f"shorten failed: {e}");
                let body = json_object_field("error", JsonValue.JsonString(f"{e}"));
                Response.new(StatusCode.bad_request())
                    .header("content-type", "application/json")
                    .body(body)
            }
        },
        (Method.Get, path) if path.starts_with(&"/s/") => {
            let code = path.slice(3, path.len());
            handle_redirect(&code).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}

/// Адаптер `Handler` для Weft, делегирующий в `route`.
public type ShortlHandler is {};

implement Handler for ShortlHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>
        using [Store, Clock, Logger]
    {
        Logger.info(f"{req.method} {req.path}");
        Result.Ok(route(req).await)
    }
}
```

## 7. Серверный цикл — с ограниченным параллелизмом {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.async.executor.RuntimeBuilder;
mount core.base.result.Error;
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.net.weft.app.WeftApp;
mount core.signal.ctrl_c;
mount core.time.{Duration, Instant, SystemTime, Time};
mount self.http.ShortlHandler;
mount self.store.Store;
mount self.store_memory.MemoryStore;

const MAX_INFLIGHT: Int = 1024;     // верхний предел одновременно выполняемых соединений

/// Продакшен-провайдер `Clock` на основе `Instant`, `SystemTime` и `Time.sleep`.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` синхронен; используйте `Time.sleep` вместо ленивой
        // футуры `core.async.timer.sleep`.
        Time.sleep(duration);
    }
}

/// Минимальный провайдер `Logger` в stdout для `core.context.standard.Logger`.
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

async fn serve() -> Result<(), Error> using [Store, Clock, Logger] {
    let server = WeftApp.new(ShortlHandler {})
        .with_max_connections(MAX_INFLIGHT)
        .bind("0.0.0.0:8080")
        .map_err(|msg| Error.new(msg))?;

    let drain_token = server.shutdown_token();
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        // Отслеживаем Ctrl+C и запускаем остановку сервера.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // Запускаем цикл приёма и диспетчеризации HTTP/1.1 до отмены.
        server.serve().await.map_err(|msg| Error.new(msg))?;
    }

    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // Мультиконтекстный `provide`: связывания через запятую разделяют один блок.
        // (`in` открывает область видимости только для одного связывания.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Три детали, на которые стоит обратить внимание:

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** ограничивает число
  одновременных активных соединений с помощью `ConnectionLimiter` из Weft
  (для пользовательских синхронных циклов поверх `TcpListener.bind` — который
  является синхронным — `core.sync.Semaphore.acquire_guard()` предоставляет
  блокирующее RAII-разрешение).
- **`nursery`** гарантирует, что задача отслеживания сигнала и цикл сервера
  разделяют ограниченное время жизни, благодаря чему остановка завершает
  обработку активных соединений до возврата из `serve()`.
- **`provide A = x, B = y { ... }`** связывает несколько контекстов для одной
  лексической области видимости; каждая нижележащая функция объявляет нужные
  зависимости через `using [...]`.

## 8. Тесты {#8-tests}

`verum test` обнаруживает функции верхнего уровня с атрибутами `@test` и
`@property` в файлах внутри `tests/`. Разместите тесты в `tests/shortl_test.vr`:

```verum
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.encoding.json.{JsonValue, decode_bytes};
mount core.text.regex.Regex;
mount core.time.{Duration, Instant, SystemTime};
mount cog.codegen;
mount cog.domain.{Link, parse_code, parse_target_url};
mount cog.http.{handle_redirect, handle_shorten};
mount cog.main.WallClock;
mount cog.store.Store;
mount cog.store_memory.MemoryStore;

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

@test
fn codegen_produces_valid_code() {
    let c = codegen.generate(12345, 7);
    assert_eq(c.len(), 7);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@property
fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= it && it <= 10 }) {
    let c = codegen.generate(seed, length);
    assert_eq(c.len(), length);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@test
async fn memory_store_round_trip() {
    provide Clock = WallClock {} {
        let store = MemoryStore.new();
        let link = Link {
            code:    parse_code("abc234x").unwrap(),
            target:  parse_target_url("https://example.com").unwrap(),
            created: Clock.now(),
            hits:    0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }
}

@test
async fn shorten_then_redirect() {
    provide Store = MemoryStore.new(),
            Clock = WallClock {},
            Logger = SilentLogger {} {
        let body = "{\"target\": \"https://example.com\"}".into_bytes();
        let resp = handle_shorten(body.as_slice()).await.unwrap();
        assert(resp.status_code().is_success());

        let doc = decode_bytes(resp.body_bytes()).unwrap();
        let code_str = match doc {
            JsonValue.JsonObject(fields) => match fields.get("code") {
                Maybe.Some(JsonValue.JsonString(s)) => s,
                _ => panic("missing 'code' field"),
            },
            _ => panic("expected JSON object"),
        };

        let r = handle_redirect(&code_str).await.unwrap();
        assert_eq(r.status_code().code(), 302);
        let location = r.headers().get(&"location").unwrap();
        assert_eq(location.as_str(), &"https://example.com");
    }
}
```

Запустите тесты и формальную верификацию:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ codegen.generate: Proved in 28.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
   test shortl_test::codegen_produces_valid_code          ... ok
   test shortl_test::codegen_is_always_valid              ... ok (256 cases)
   test shortl_test::memory_store_round_trip              ... ok
   test shortl_test::shorten_then_redirect                ... ok
   all 4 tests passed
```

`verum verify` передаёт `codegen.generate` SMT-решателю и доказывает его
постусловия **на этапе компиляции**. Затем `verum test` запускает модульные
тесты и тесты свойств (по умолчанию 256 сгенерированных случаев на каждый `@property`).

## 9. Запуск {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# В другом терминале
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Что дальше {#10-what-s-next}

- **Персистентное хранилище**: напишите `PostgresStore`, реализующий протокол
  `Store`. Остальной код не изменится.
- **TLS**: передайте `TlsConfig.server()` в `server.serve_tls(tls)` (см.
  [net → TLS](/ru/docs/stdlib/net/tls/)).
- **Ограничение частоты запросов**: добавьте контекст `RateLimiter` или лимиты
  по IP через `ListenerConfig.with_per_ip_max`.
- **Наблюдаемость**: оберните `ShortlHandler` в `MetricsLayer` из
  `core.net.weft.metrics`, чтобы записывать счётчики запросов и гистограммы задержек.

## Что вы узнали {#what-you-learned}

- **Типы-уточнения как границы предметной области.** `Code` и `TargetUrl`
  отклоняют некорректные значения при создании; нижележащему коду не нужно
  перепроверять их.
- **Контекстные протоколы для DI.** Один протокол `Store`, реализация в памяти
  для тестов и простая подмена в продакшене — без фреймворков мокирования.
- **`@verify(formal)` с инвариантами циклов.** Постусловие генератора кодов
  доказывается с помощью `verum verify`, а не только проверяется тестами.
- **Структурированный параллелизм с ограниченной нагрузкой.** `WeftApp` ограничивает
  число активных соединений, а `nursery` задаёт область плавной остановки.

## См. также {#see-also}

- **[Рецепты HTTP-сервера](/ru/docs/cookbook/http-server)** — более компактная версия.
- **[Руководство по верифицированной структуре данных](/ru/docs/tutorials/verified-data-structure)**
  — более глубокая SMT-верификация.
- **[Рецепты nursery](/ru/docs/cookbook/nursery)** — паттерны структурированного параллелизма.
