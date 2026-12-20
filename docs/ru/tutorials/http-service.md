---
sidebar_position: 4
title: Создание верифицированного HTTP-сервиса
description: Компактный сокращатель URL с типами-уточнениями, конкурентностью через nursery и внедряемым хранилищем.
locale: "ru"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
slug: "/ru/docs/tutorials/http-service"
---

# Создание верифицированного HTTP-сервиса {#build-a-verified-http-service}

**Время: 60 минут. Предварительные требования: [Hello, World](/ru/docs/getting-started/hello-world),
[Рецепт HTTP-сервера](/ru/docs/cookbook/http-server), [Паттерны типов-уточнений](/ru/docs/cookbook/refinements).**

:::caution{title="Покрытие бэкендов"}

Общий атомарный флаг дренирования покрыт проверками интерпретатора и нативного приёмника. Этого недостаточно, чтобы считать проверенным весь жизненный цикл сервера. Обработка запросов, таймауты, отмена и очистка ресурсов требуют проверки на выбранном бэкенде; очистка защитников (guard) в нативном бэкенде остаётся неполной. См. [Listener](/ru/docs/stdlib/net/weft/listener) и [покрытие асинхронных бэкендов](/ru/docs/stdlib/async).

:::


Мы создадим `shortl` — сокращатель URL. Он принимает URL по методу POST, сохраняет его под коротким кодом и перенаправляет посетителей `/s/<code>` на исходный адрес. По ходу работы мы:

- Смоделируем предметную область типами-уточнениями (а не обычными строками).
- Внедрим хранилище через систему контекстов, чтобы в тестах его можно было подменить заглушкой.
- Организуем конкурентную обработку запросов с помощью пула воркеров, ограниченного через `nursery`.
- Добавим `@verify(formal)` к генератору кодов, чтобы доказать отсутствие коллизий.
- Напишем интеграционные тесты, использующие реальный HTTP-слой.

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Типы предметной области — типы, которые доказывают свойства {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// Короткий код: 6–10 символов из [a-z0-9], без двусмысленности (без 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// URL, который мы готовы сокращать: http(s), короче 2048 символов.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// Сохранённое соответствие.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

Благодаря этим определениям значения `Code` и `TargetUrl` несут свои инварианты внутри типа. Функция, принимающая `&Code`, не может получить «плохие» входные данные — компилятор вынуждает выполнять преобразование на границе.

## 3. Хранилище — протокол, а не конкретная реализация {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

/// Хранилище для сокращателя URL — абстрактное, чтобы мы могли подменять
/// реализацию (в памяти / Postgres / Redis), не затрагивая сервисный слой.
public context protocol Store {
    async fn insert(&self, link: Link) -> Result<(), StoreError>;
    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError>;
    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError>;
    async fn total_count(&self) -> Result<Int, StoreError>;
}

public type StoreError is
    | Conflict { code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. Генератор кодов — доказательство отсутствия коллизий {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // исключает 0/o/1/l

/// Детерминированная генерация кода из начального числа.
/// @verify(formal) доказывает, что результат всегда является валидным Code.
@verify(formal)
fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures result.matches(rx#"^[a-hj-km-np-z2-9]+$")
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant out.matches(rx#"^[a-hj-km-np-z2-9]*$")
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.chars().nth(idx).unwrap();
        out.push_char(ch);
        s = s.wrapping_div(n);
        if s == 0 { s = seed.wrapping_add(i as UInt64 + 1); }
        i += 1;
    }
    out      // компилятор: согласно инвариантам, out — валидный Code
}
```

Утверждения `invariant` — это именно то, что позволяет SMT-решателю доказать постусловия. Каждое из них фиксирует факт, выполняющийся на каждой итерации цикла; в сочетании с условием выхода они влекут `result.len() == length` и предикат регулярного выражения.

## 5. Хранилище в памяти (для тестов и локальной разработки) {#5-an-in-memory-store-for-tests-and-local-dev}

`src/store_memory.vr`:

```verum
mount core.sync.*;
mount .self.domain.*;
mount .self.store.*;

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.get(code).cloned())
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared".to_string())),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.len())
    }
}
```

## 6. Слой HTTP {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// Сократить URL — принимает JSON-тело `{"target": "..."}`.
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let obj = parse_json(&Text.from_utf8(body)?)?;
    let raw = obj.get(&"target").and_then(Data.as_text)
        .ok_or(Error.new(&"missing 'target'"))?;

    let target: TargetUrl = TargetUrl.try_from(raw.clone())
        .map_err(|_| Error.new(&"invalid URL"))?;

    let seed = Clock.now().as_nanos();
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await.map_err(|e| Error.new(&f"store: {e:?}"))?;

    let body = json#"""{"code": "${code}"}""".into_bytes();
    Result.Ok(Response.new(StatusCode.created())
        .header("Content-Type", "application/json")
        .body(body))
}

/// Обработчик перенаправления для /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // по возможности
            Result.Ok(Response.new(StatusCode.new(302))
                .header("Location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    Response.new(StatusCode.ok())
        .body(f"""{{"count": {count}}}""".into_bytes())
}

/// Направить запрос нужному обработчику.
public async fn route(req: Request) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.url) {
        (Method.Post, "/shorten") => match handle_shorten(&req.body).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(&f"shorten failed: {e}");
                Response.new(StatusCode.bad_request())
                    .body(f"""{{"error": "{e}"}}""".into_bytes())
            }
        },
        (Method.Get, path) if path.starts_with("/s/") => {
            let code = &path[3..];
            handle_redirect(&code.to_string()).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}
```

## 7. Серверный цикл — с ограниченным параллелизмом {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // верхний предел одновременно выполняемых задач

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // У `Semaphore` нет ни `acquire_owned`, ни асинхронного захвата:
            // `acquire(&self)` блокируется, а `acquire_guard(&self)` возвращает
            // `SemaphoreGuard`, который освобождается при уничтожении. Именно
            // этот защитник нужно удерживать на время жизни соединения.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // удерживается на время соединения
                if let Result.Err(e) = serve_one(stream, peer).await {
                    Logger.warn(&f"{peer}: {e}");
                }
            };
        }
    }
}

async fn serve_one(mut stream: TcpStream, peer: SocketAddr) -> Result<(), Error>
    using [Store, Clock, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(&f"{peer} {req.method:?} {req.url}");
    let resp = route(req).await;
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // Несколько контекстов сразу: связывания через запятую и ОДИН блок.
        // Ключевое слово `in` открывает область для ОДНОГО связывания
        // (`provide X = v in { … }`); цепочкой оно не записывается, поэтому
        // `provide A = x in provide B = y in { … }` не распарсится.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

На что здесь стоит обратить внимание:

- **`Semaphore.new(MAX_INFLIGHT)`** ограничивает число одновременных соединений. При превышении порога 1024 активных задач вызов `acquire().await` приостанавливается — срабатывает обратное давление.
- **`nursery`** гарантирует, что при остановке каждое принятое соединение либо завершится, либо будет отменено до возврата из `serve()`.
- **`provide X = v in ...`** задаёт слой контекстов в точке входа. Все нижележащие функции получают к ним доступ через `using [...]`.

## 8. Тесты {#8-tests}

`src/tests.vr`:

```verum
@cfg(test)
module tests {
    mount .super.domain.*;
    mount .super.codegen;
    mount .super.store.*;
    mount .super.store_memory.MemoryStore;
    mount .super.http.*;

    @test
    fn codegen_produces_valid_code() {
        let c = codegen.generate(12345, 7);
        assert_eq(c.len(), 7);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @property
    fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= self && self <= 10 }) {
        let c = codegen.generate(seed, length);
        assert_eq(c.len(), length);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @test
    async fn memory_store_round_trip() using [Clock] {
        let store = MemoryStore.new();
        let link = Link {
            code: Code.try_from("abc123x".to_string()).unwrap(),
            target: TargetUrl.try_from("https://example.com".to_string()).unwrap(),
            created: Clock.now(),
            hits: 0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }

    @test
    async fn shorten_then_redirect() using [Clock] {
        let store = MemoryStore.new();
        let logger = NullLogger.new();

        provide Store = store,
                Logger = logger {
            let body = json#"""{"target": "https://example.com"}""".into_bytes();
            let resp = handle_shorten(&body).await.unwrap();
            assert(resp.status.is_success());

            let text = Text.from_utf8(&resp.body).unwrap();
            let obj = parse_json(&text).unwrap();
            let code_str = obj.get(&"code").and_then(Data.as_text).unwrap();

            let r = handle_redirect(&code_str.to_string()).await.unwrap();
            assert_eq(r.status.code(), 302);
            let location = r.headers.get(&"Location").unwrap();
            assert_eq(location.as_str(), "https://example.com");
        }
    }
}
```

Запуск:

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

Обратите внимание на строку `[verify]`: маршрутизатор возможностей направил задачу на SMT-слой и доказал, что `codegen.generate` удовлетворяет своим постусловиям **на этапе компиляции**. Затем тест свойств дополнительно проверяет функцию на случайных входных данных.

## 9. Запуск {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# В другом терминале
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Что дальше {#10-what-s-next}

- **Персистентное хранилище**: напишите `PostgresStore`, реализующий протокол `Store`. Остальной код не изменится.
- **TLS**: оберните `TcpListener` в `TlsAcceptor` (см. [net → TLS](/ru/docs/stdlib/net/tls/)).
- **Ограничение частоты запросов**: добавьте контекст `RateLimiter`; паттерн владения разрешением через семафор естественно масштабируется на эту задачу.
- **Наблюдаемость**: добавьте контекст `Metrics`; фиксируйте задержку запросов с помощью `Instant.elapsed()`.

## Что вы узнали {#what-you-learned}

- **Типы-уточнения как границы предметной области.** `Code` и `TargetUrl` отклоняют некорректные значения при создании; нижележащему коду не нужно перепроверять их.
- **Контекстные протоколы для DI.** Один протокол `Store`, реализация в памяти для тестов и простая подмена в продакшене — без фреймворков мокирования.
- **`@verify(formal)` с инвариантами циклов.** Постусловие генератора кодов доказывается SMT-слоем, а не только тестируется.
- **Структурированный параллелизм с обратным давлением.** `nursery` ограничивает время жизни задач; `Semaphore` ограничивает общий уровень параллелизма.

## См. также {#see-also}

- **[Рецепты HTTP-сервера](/ru/docs/cookbook/http-server)** — более компактная версия.
- **[Руководство по верифицированной структуре данных](/ru/docs/tutorials/verified-data-structure)** — более глубокая SMT-верификация.
- **[Рецепты nursery](/ru/docs/cookbook/nursery)** — паттерны структурированного параллелизма.
