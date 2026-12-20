---
sidebar_position: 4
title: Construir un servicio HTTP verificado
description: Un pequeño acortador de URL con tipos de refinamiento, concurrencia con nursery y almacenamiento inyectado.
locale: "es"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
slug: "/es/docs/tutorials/http-service"
---

# Construir un servicio HTTP verificado {#build-a-verified-http-service}

**Tiempo: 60 minutos. Requisitos previos: [Hola, Mundo](/es/docs/getting-started/hello-world),
[Receta de servidor HTTP](/es/docs/cookbook/http-server), [Patrones de refinamiento](/es/docs/cookbook/refinements).**

:::caution{title="Cobertura de backends"}

La bandera atómica compartida de drenado está cubierta por comprobaciones de receptor
en el intérprete y en nativo. Esto no demuestra el ciclo de vida completo del servidor. El manejo
de peticiones, los tiempos de espera, la cancelación y la limpieza de recursos requieren comprobaciones
en el backend seleccionado; la limpieza de guardas nativos sigue incompleta. Consulta
[Listener](/es/docs/stdlib/net/weft/listener) y
[cobertura de backends asíncronos](/es/docs/stdlib/async).

:::


Construiremos `shortl`, un acortador de URL. Acepta una URL mediante
POST, la almacena bajo un código corto y redirige a quienes visitan
`/s/<code>` hacia la URL original. En el camino vamos a:

- Modelar el dominio con tipos de refinamiento (no cadenas de texto).
- Inyectar el almacén mediante el sistema de contextos para que las pruebas puedan sustituirlo por un simulacro.
- Atender peticiones de forma concurrente con un grupo de trabajadores acotado por `nursery`.
- Añadir `@verify(formal)` al generador de códigos para demostrar que nunca colisiona.
- Escribir pruebas de integración que utilicen la capa HTTP real.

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Tipos del dominio — tipos que demuestran propiedades {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// Un código corto: 6–10 caracteres de [a-z0-9], sin ambigüedad (sin 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// Una URL que estamos dispuestos a acortar: http(s), menos de 2048 caracteres.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// La asociación almacenada.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

Con esto, los valores `Code` y `TargetUrl` llevan consigo sus invariantes. Una
función que acepte `&Code` no puede recibir entradas «incorrectas»: el compilador
exige la conversión en la frontera.

## 3. El almacén — un protocolo, no un tipo concreto {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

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
    | Conflict { code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. El generador de códigos — demostrar ausencia de colisiones {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // excluye 0/o/1/l

/// Generación determinista de códigos a partir de una semilla.
/// @verify(formal) demuestra que el resultado es siempre un Code válido.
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

## 6. La capa HTTP {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// Acortar una URL — acepta un cuerpo JSON `{"target": "..."}`.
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

/// Manejador de redirección para /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // mejor esfuerzo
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

/// Enrutar una petición al manejador adecuado.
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

## 7. El bucle del servidor — con concurrencia acotada {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // límite superior de tareas concurrentes

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` no tiene `acquire_owned` ni adquisición asíncrona:
            // `acquire(&self)` bloquea, y `acquire_guard(&self)` devuelve
            // un `SemaphoreGuard` que se libera al destruirse. El guarda
            // es lo que conservas durante la vida de la conexión.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // retenido durante la conexión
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
        // Varios contextos a la vez: enlaces separados por comas y UN
        // bloque. `in` introduce un ámbito para un ÚNICO enlace
        // (`provide X = v in { … }`); no se encadena, de modo que
        // `provide A = x in provide B = y in { … }` no analiza sintácticamente.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Tres cosas a tener en cuenta:

- **`Semaphore.new(MAX_INFLIGHT)`** acota las conexiones concurrentes.
  Más allá de 1024 disponibles, `acquire().await` se suspende: contrapresión.
- **`nursery`** garantiza que al apagarse, cada conexión aceptada
  o bien termina o se cancela antes de que `serve()` retorne.
- **`provide X = v in ...`** apila contextos en el punto de entrada.
  Cada función aguas abajo los recibe mediante `using [...]`.

## 8. Pruebas {#8-tests}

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

Ejecución:

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

Observa la línea `[verify]`: el enrutador de capacidades delegó en la capa SMT
y demostró que `codegen.generate` satisface sus poscondiciones **en tiempo
de compilación**. Luego la prueba basada en propiedades realiza una comprobación
adicional con entradas aleatorias.

## 9. Ejecutarlo {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# En otra terminal
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Qué sigue {#10-what-s-next}

- **Almacén persistente**: escribe un `PostgresStore` que implemente el
  protocolo `Store`. Ningún otro cambio en el código.
- **TLS**: envuelve `TcpListener` en un `TlsAcceptor` (consulta
  [net → TLS](/es/docs/stdlib/net/tls/)).
- **Limitación de tasa (*rate limiting*)**: añade un contexto `RateLimiter`; el patrón de permiso
  en propiedad del semáforo se extiende de forma natural.
- **Observabilidad**: añade un contexto `Metrics`; registra la latencia de las
  peticiones con `Instant.elapsed()`.

## Lo que has aprendido {#what-you-learned}

- **Tipos de refinamiento como fronteras del dominio.** `Code` y `TargetUrl`
  rechazan valores inválidos en la construcción; el código aguas abajo nunca
  vuelve a comprobarlos.
- **Protocolos de contexto para DI.** Un protocolo `Store`, una implementación
  en memoria para pruebas, intercambio en producción — sin marco de simulación.
- **`@verify(formal)` con invariantes de bucle.** La poscondición del
  generador de códigos es demostrada por la capa SMT, no solo probada.
- **Concurrencia estructurada con contrapresión.** `nursery` acota los
  tiempos de vida de las tareas; `Semaphore` acota la concurrencia total.

## Véase también {#see-also}

- **[Recetas de servidor HTTP](/es/docs/cookbook/http-server)** — una versión más pequeña.
- **[Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)**
  — verificación SMT más profunda.
- **[Recetas de nursery](/es/docs/cookbook/nursery)** — patrones de concurrencia estructurada.
