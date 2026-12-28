---
sidebar_position: 4
title: Construir un servicio HTTP verificado
description: Un pequeño acortador de URL con tipos de refinamiento, concurrencia con nursery y almacenamiento inyectado.
locale: "es"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/es/docs/tutorials/http-service"
---

# Construir un servicio HTTP verificado {#build-a-verified-http-service}

**Tiempo: 60 minutos. Requisitos previos: [Hola, Mundo](/es/docs/getting-started/hello-world),
[Receta de servidor HTTP](/es/docs/cookbook/http-server), [Patrones de refinamiento](/es/docs/cookbook/refinements).**

:::caution{title="Cobertura de backends"}

La bandera atómica compartida de drenado está cubierta por comprobaciones de receptor
en el intérprete y en nativo. Esto no establece el ciclo de vida completo del servidor. El manejo
de peticiones, los tiempos de espera, la cancelación y la limpieza de recursos requieren comprobaciones
a través del backend seleccionado; la limpieza de guardas nativos sigue incompleta. Consulta
[Listener](/es/docs/stdlib/net/weft/listener) y
[cobertura de backends asíncronos](/es/docs/stdlib/async).

:::

Construiremos `shortl`, un acortador de URL. Acepta una URL mediante
POST, la almacena bajo un código corto y redirige a quienes visitan
`/s/<code>` hacia la URL original. En el camino vamos a:

- Modelar el dominio con tipos de refinamiento (no cadenas sin validar).
- Inyectar el almacén mediante el sistema de contextos para que las pruebas puedan sustituirlo por un doble de prueba (*mock*).
- Atender peticiones de forma concurrente con concurrencia de conexiones acotada y
  apagado elegante gestionado con `nursery`.
- Añadir `@verify(formal)` al generador de códigos para demostrar que cada código
  generado satisface sus invariantes.
- Escribir pruebas bajo `tests/` que ejerciten el almacén y los manejadores HTTP.

## 1. Estructura inicial {#1-scaffold}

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
# Todos los módulos usados aquí se distribuyen en `core`.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Tipos del dominio — tipos que demuestran propiedades {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// Un código corto: 6–10 caracteres de [a-z0-9], excluyendo los ambiguos 0/o/1/l.
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// Una URL que estamos dispuestos a acortar: http(s), menos de 2048 bytes.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// La asociación almacenada.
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

Con estos refinamientos, los valores `Code` y `TargetUrl` llevan consigo sus
invariantes. `Text.matches` es un iterador de subcadenas simples, por lo que las
comprobaciones de expresiones regulares usan `Regex.is_match` (ya sea mediante
`rx#"..."` o `Regex.new`). Una función que acepte `&Code` no puede recibir entradas
sin comprobar — la validación ocurre una sola vez en la frontera.

## 3. El almacén — un protocolo, no un tipo concreto {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// Almacenamiento para el acortador de URL — abstracto para poder cambiar
/// la implementación (en memoria / Postgres / Redis) sin
/// tocar la capa de servicio.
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

## 4. El generador de códigos — demostrar validez {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // excluye 0/o/1/l

/// Generación determinista de códigos a partir de una semilla.
/// @verify(formal) demuestra que el resultado es siempre un Code válido.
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
    out      // compilador: out es un Code válido según las invariantes
}
```

Las cláusulas `invariant` son las que permiten al solucionador SMT demostrar las
poscondiciones. Cada una captura un hecho que se cumple en cada iteración del
bucle; combinadas con la condición de salida, implican `result.len()
== length` y el predicado de expresión regular.

## 5. Un almacén en memoria (para pruebas y desarrollo local) {#5-an-in-memory-store-for-tests-and-local-dev}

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
        // `core.sync.rwlock.RwLock` es síncrono; mantén el ámbito del bloqueo
        // breve y nunca retengas una guarda a través de un `.await`.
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

## 6. La capa HTTP {#6-the-http-layer}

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

/// Acortar una URL — acepta un cuerpo JSON `{"target": "..."}`.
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

    // Construye JSON dinámico con `JsonValue` + `stringify` (el literal etiquetado
    // `json#` emite una plantilla literal y no interpola `${...}`).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// Manejador de redirección para /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // mejor esfuerzo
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

/// Enrutar una petición de Weft al manejador correspondiente.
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

/// Adaptador `Handler` de Weft que delega en `route`.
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

## 7. El bucle del servidor — con concurrencia acotada {#7-the-server-loop-with-bounded-concurrency}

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

const MAX_INFLIGHT: Int = 1024;     // límite superior de conexiones concurrentes

/// Proveedor `Clock` de producción respaldado por `Instant`, `SystemTime` y `Time.sleep`.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` es síncrono; usa `Time.sleep` en lugar del futuro
        // perezoso `core.async.timer.sleep`.
        Time.sleep(duration);
    }
}

/// Proveedor `Logger` mínimo a stdout para `core.context.standard.Logger`.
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
        // Vigila Ctrl+C y dispara el apagado del servidor.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // Ejecuta el bucle de aceptación y despacho HTTP/1.1 hasta que se cancele.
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
        // `provide` multicontexto: enlaces separados por comas comparten un bloque.
        // (`in` introduce un ámbito para un único enlace solamente.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Tres cosas a tener en cuenta:

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** limita las conexiones
  en vuelo concurrentes mediante `ConnectionLimiter` de Weft (para bucles
  síncronos personalizados sobre `TcpListener.bind` —que es síncrono—,
  `core.sync.Semaphore.acquire_guard()` proporciona un permiso RAII bloqueante).
- **`nursery`** garantiza que la tarea observadora de señales y el bucle del
  servidor compartan un tiempo de vida acotado para que el apagado drene
  limpiamente antes de que `serve()` retorne.
- **`provide A = x, B = y { ... }`** enlaza múltiples contextos para un único
  ámbito léxico; cada función aguas abajo declara lo que necesita mediante
  `using [...]`.

## 8. Pruebas {#8-tests}

`verum test` descubre funciones `@test` y `@property` de nivel superior en
archivos bajo `tests/`. Coloca las pruebas en `tests/shortl_test.vr`:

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

Ejecuta las pruebas y la verificación formal:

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

`verum verify` envía `codegen.generate` al solucionador SMT y
demuestra sus poscondiciones **en tiempo de compilación**. A continuación,
`verum test` ejecuta las pruebas unitarias y basadas en propiedades (por defecto
256 casos generados por cada `@property`).

## 9. Ejecutarlo {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# En otra terminal
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Qué sigue {#10-what-s-next}

- **Almacén persistente**: escribe un `PostgresStore` que implemente el
  protocolo `Store`. Ningún otro cambio en el código.
- **TLS**: pasa un `TlsConfig.server()` a `server.serve_tls(tls)` (consulta
  [net → TLS](/es/docs/stdlib/net/tls/)).
- **Limitación de tasa (*rate limiting*)**: añade un contexto `RateLimiter` o
  límites por IP mediante `ListenerConfig.with_per_ip_max`.
- **Observabilidad**: envuelve `ShortlHandler` en `MetricsLayer` de
  `core.net.weft.metrics` para registrar recuentos de peticiones e histogramas de latencia.

## Lo que has aprendido {#what-you-learned}

- **Tipos de refinamiento como fronteras del dominio.** `Code` y `TargetUrl`
  rechazan valores inválidos en la construcción; el código aguas abajo nunca
  vuelve a comprobarlos.
- **Protocolos de contexto para DI.** Un protocolo `Store`, una implementación
  en memoria para pruebas, intercambio en producción — sin marco de simulación.
- **`@verify(formal)` con invariantes de bucle.** La poscondición del
  generador de códigos es demostrada por `verum verify`, no solo probada.
- **Concurrencia estructurada con carga acotada.** `WeftApp` limita las
  conexiones en vuelo y `nursery` acota el apagado elegante.

## Véase también {#see-also}

- **[Recetas de servidor HTTP](/es/docs/cookbook/http-server)** — una versión más pequeña.
- **[Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)**
  — verificación SMT más profunda.
- **[Recetas de nursery](/es/docs/cookbook/nursery)** — patrones de concurrencia estructurada.
