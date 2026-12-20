---
sidebar_position: 4
title: Створіть верифікований HTTP-сервіс
description: Мініатюрний сервіс скорочення URL із типами-уточненнями, конкурентністю через nursery та впровадженим сховищем.
locale: "uk"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
slug: "/uk/docs/tutorials/http-service"
---

# Створіть верифікований HTTP-сервіс {#build-a-verified-http-service}

**Час: 60 хвилин. Передумови: [Привіт, світе](/uk/docs/getting-started/hello-world),
[Рецепт HTTP-сервера](/uk/docs/cookbook/http-server), [Патерни уточнень](/uk/docs/cookbook/refinements).**

:::caution{title="Покриття бекендів"}

Спільний атомарний прапорець зупинки покритий перевірками приймача в інтерпретаторі та нативному
бекенді. Це не доводить коректність усього життєвого циклу сервера. Обробка запитів,
таймаути, скасування та очищення ресурсів потребують перевірки на обраному
бекенді; очищення нативних сторожових об'єктів (guards) залишається неповним. Дивіться
[Listener](/uk/docs/stdlib/net/weft/listener) та
[покриття асинхронних бекендів](/uk/docs/stdlib/async).

:::


Ми створимо `shortl` — сервіс скорочення URL. Він приймає URL через
POST, зберігає його під коротким кодом і переспрямовує відвідувачів
`/s/<code>` на початкову адресу. У процесі ми:

- Змоделюємо предметну область за допомогою типів-уточнень (не звичайних рядків).
- Впровадимо сховище через систему контекстів, щоб у тестах можна було підставити заглушку.
- Обслуговуватимемо запити конкурентно з пулом воркерів, обмеженим `nursery`.
- Додамо `@verify(formal)` до генератора кодів, щоб довести відсутність некоректних значень.
- Напишемо інтеграційні тести, які використовують реальний HTTP-шар.

## 1. Каркас проєкту {#1-scaffold}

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

## 2. Предметні типи — типи, що доводять властивості {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// Короткий код: 6–10 символів з [a-z0-9], без неоднозначних (без 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// URL, який ми готові скоротити: http(s), до 2048 символів.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// Збережене відображення.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

Завдяки цьому значення `Code` і `TargetUrl` несуть свої інваріанти із собою.
Функція, що приймає `&Code`, не може отримати «погані» вхідні дані — компілятор
змушує виконати перетворення на межі системи.

## 3. Сховище — протокол, а не конкретна реалізація {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

/// Сховище для сервісу скорочення URL — абстрактне, щоб можна було
/// підмінити реалізацію (in-memory / Postgres / Redis), не
/// торкаючись сервісного шару.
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

## 4. Генератор кодів — доведіть коректність {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // виключає 0/o/1/l

/// Детермінована генерація коду за початковим значенням (seed).
/// @verify(formal) доводить, що результат завжди є валідним Code.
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
    out      // компілятор: out є валідним Code згідно з інваріантами
}
```

Конструкції `invariant` саме й дають SMT-розв'язувачу змогу довести
післяумови. Кожна з них фіксує факт, який справджується на кожній ітерації
циклу; у поєднанні з умовою виходу вони імплікують `result.len()
== length` і предикат регулярного виразу.

## 5. Сховище в пам'яті (для тестів і локальної розробки) {#5-an-in-memory-store-for-tests-and-local-dev}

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

## 6. HTTP-шар {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// Скорочення URL — приймає JSON-тіло `{"target": "..."}`.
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

/// Обробник переспрямування для /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // без гарантії (best-effort)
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

/// Маршрутизація запиту до відповідного обробника.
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

## 7. Цикл сервера — з обмеженою конкурентністю {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // верхня межа конкурентних задач

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` не має `acquire_owned` і асинхронного acquire:
            // `acquire(&self)` блокує, а `acquire_guard(&self)` повертає
            // `SemaphoreGuard`, який звільняється при знищенні. Саме цей
            // сторожовий об'єкт утримується протягом життя з'єднання.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // утримується для з'єднання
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
        // Кілька контекстів одночасно: прив'язки через кому та ОДИН
        // блок. `in` відкриває область видимості для ОДНІЄЇ прив'язки
        // (`provide X = v in { … }`); воно не утворює ланцюжків, тож
        // `provide A = x in provide B = y in { … }` не розбирається парсером.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

На три речі варто звернути увагу:

- **`Semaphore.new(MAX_INFLIGHT)`** обмежує кількість одночасних з'єднань.
  Після вичерпання 1024 дозволів `acquire().await` призупиняється — зворотний тиск.
- **`nursery`** гарантує, що при зупинці кожне прийняте з'єднання
  або завершиться, або буде скасовано до того, як `serve()` поверне керування.
- **`provide X = v in ...`** нашаровує контексти в точці входу.
  Усі нижчі за викликом функції бачать їх через `using [...]`.

## 8. Тести {#8-tests}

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

Зверніть увагу на рядок `[verify]`: маршрутизатор повноважень передав задачу SMT-шару
й довів, що `codegen.generate` задовольняє свої післяумови **під час
компіляції**. Тест властивостей після цього додатково перевіряє роботу на випадкових
вхідних даних.

## 9. Запустіть {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# В іншій оболонці
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Що далі {#10-what-s-next}

- **Персистентне сховище**: напишіть `PostgresStore`, що реалізує
  протокол `Store`. Жодних інших змін у коді.
- **TLS**: загорніть `TcpListener` у `TlsAcceptor` (дивіться
  [net → TLS](/uk/docs/stdlib/net/tls/)).
- **Обмеження частоти запитів**: додайте контекст `RateLimiter`; патерн
  володіння дозволом із семафора розширюється природно.
- **Спостережуваність**: додайте контекст `Metrics`; вимірюйте затримку
  запитів за допомогою `Instant.elapsed()`.

## Чого ви навчилися {#what-you-learned}

- **Типи-уточнення як межі предметної області.** `Code` і `TargetUrl`
  відхиляють некоректні значення при створенні; решті коду не потрібно
  перевіряти їх повторно.
- **Контекстні протоколи для DI.** Один протокол `Store`, реалізація
  в пам'яті для тестів, підміна для продакшену — без фреймворку моків.
- **`@verify(formal)` з інваріантами циклу.** Післяумова генератора кодів
  доводиться SMT-шаром, а не тестами.
- **Структурована конкурентність зі зворотним тиском.** `nursery` обмежує
  час життя задач; `Semaphore` обмежує загальну конкурентність.

## Дивіться також {#see-also}

- **[Книга рецептів HTTP-сервера](/uk/docs/cookbook/http-server)** — менша версія.
- **[Посібник із верифікованої структури даних](/uk/docs/tutorials/verified-data-structure)**
  — глибша SMT-верифікація.
- **[Книга рецептів Nursery](/uk/docs/cookbook/nursery)** — патерни структурованої конкурентності.
