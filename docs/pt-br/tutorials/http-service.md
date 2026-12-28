---
sidebar_position: 4
title: "Construa um serviço HTTP verificado"
description: Um pequeno encurtador de URLs com tipos de refinamento, concorrência com nursery e armazenamento injetado.
locale: "pt-br"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/pt-br/docs/tutorials/http-service"
---

# Construa um serviço HTTP verificado {#build-a-verified-http-service}

**Tempo: 60 minutos. Pré-requisitos: [Olá, Mundo](/pt-br/docs/getting-started/hello-world),
[Receita de servidor HTTP](/pt-br/docs/cookbook/http-server), [Padrões de refinamento](/pt-br/docs/cookbook/refinements).**

:::caution{title="Cobertura de backend"}

A flag atômica compartilhada de dreno é coberta por verificações no interpretador e
no receptor nativo. Isso não estabelece todo o ciclo de vida do servidor. Tratamento
de requisições, timeouts, cancelamento e limpeza de recursos precisam de verificações
através do backend selecionado; a limpeza de guards nativos permanece incompleta.
Consulte [Listener](/pt-br/docs/stdlib/net/weft/listener) e
[cobertura de backend assíncrono](/pt-br/docs/stdlib/async).

:::

Vamos construir o `shortl` — um encurtador de URLs. Ele aceita uma URL via
POST, armazena-a sob um código curto e redireciona visitantes de
`/s/<code>` para o endereço original. Ao longo do caminho vamos:

- Modelar o domínio com tipos de refinamento (não strings brutas).
- Injetar o repositório via sistema de contextos para que os testes possam substituí-lo por um mock.
- Atender requisições concorrentemente com concorrência de conexões limitada e
  encerramento gracioso gerenciado por `nursery`.
- Adicionar `@verify(formal)` ao gerador de códigos para provar que cada código
  gerado satisfaz suas invariantes.
- Escrever testes sob `tests/` que exercitam o repositório e os manipuladores HTTP.

## 1. Estrutura inicial {#1-scaffold}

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
# Todos os módulos usados aqui são fornecidos em `core`.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Tipos de domínio — tipos que provam coisas {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// Um código curto: 6–10 caracteres de [a-z0-9], excluindo os ambíguos 0/o/1/l.
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// Uma URL que aceitamos encurtar: http(s), com menos de 2048 bytes.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// O mapeamento armazenado.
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

Com esses refinamentos, valores de `Code` e `TargetUrl` carregam suas
invariantes. `Text.matches` é um iterador de substrings literais, portanto
verificações com regex usam `Regex.is_match` (seja via `rx#"..."` ou `Regex.new`).
Uma função que aceita `&Code` não pode receber entrada não verificada — a
validação acontece uma única vez na fronteira.

## 3. O repositório — um protocolo, não um tipo concreto {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// Armazenamento para o encurtador de URLs — abstrato para que possamos
/// trocar a implementação (em memória / Postgres / Redis) sem
/// tocar na camada de serviço.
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

## 4. O gerador de códigos — prove a validade {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // exclui 0/o/1/l

/// Geração determinística de código a partir da semente.
/// @verify(formal) prova que o resultado é sempre um Code válido.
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
    out      // compilador: out é um Code válido pelas invariantes
}
```

As cláusulas `invariant` são o que permite ao resolvedor SMT provar as
pós-condições. Cada uma captura um fato que vale a cada iteração do
laço; combinadas com a condição de saída, elas implicam `result.len()
== length` e o predicado da regex.

## 5. Um repositório em memória (para testes e desenvolvimento local) {#5-an-in-memory-store-for-tests-and-local-dev}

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
        // `core.sync.rwlock.RwLock` é síncrono; mantenha o escopo do lock
        // curto e nunca segure um guard através de um `.await`.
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

## 6. A camada HTTP {#6-the-http-layer}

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

/// Encurta uma URL — aceita corpo JSON `{"target": "..."}`.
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

    // Constrói JSON dinâmico com `JsonValue` + `stringify` (o literal etiquetado
    // `json#` emite um modelo literal e não interpola `${...}`).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// Manipulador de redirecionamento para /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // melhor esforço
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

/// Roteia uma requisição Weft para o manipulador correspondente.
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

/// Adaptador `Handler` do Weft que delega para `route`.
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

## 7. O laço do servidor — com concorrência limitada {#7-the-server-loop-with-bounded-concurrency}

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

const MAX_INFLIGHT: Int = 1024;     // limite superior de conexões concorrentes

/// Provedor de `Clock` de produção apoiado por `Instant`, `SystemTime` e `Time.sleep`.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` é síncrono; use `Time.sleep` em vez do future preguiçoso
        // `core.async.timer.sleep`.
        Time.sleep(duration);
    }
}

/// Provedor mínimo de `Logger` em stdout para `core.context.standard.Logger`.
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
        // Observa Ctrl+C e aciona o encerramento do servidor.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // Executa o laço de aceitação e despacho HTTP/1.1 até ser cancelado.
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
        // `provide` multicontexto: vinculações separadas por vírgula compartilham um bloco.
        // (`in` introduz um escopo para uma única vinculação apenas.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Três pontos a observar:

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** limita conexões
  em andamento concorrentes por meio do `ConnectionLimiter` do Weft (para laços
  síncronos personalizados sobre `TcpListener.bind` — que é síncrono —
  `core.sync.Semaphore.acquire_guard()` fornece uma permissão RAII bloqueante).
- **`nursery`** garante que a tarefa observadora de sinal e o laço do servidor
  compartilhem um tempo de vida limitado para que o encerramento drene de forma
  limpa antes de `serve()` retornar.
- **`provide A = x, B = y { ... }`** vincula múltiplos contextos para um único
  escopo léxico; toda função a jusante declara do que precisa via `using [...]`.

## 8. Testes {#8-tests}

`verum test` descobre funções de nível superior `@test` e `@property` em
arquivos sob `tests/`. Coloque os testes em `tests/shortl_test.vr`:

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

Execute os testes e a verificação formal:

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

`verum verify` despacha `codegen.generate` para o resolvedor SMT e
prova suas pós-condições **em tempo de compilação**. Em seguida, `verum test`
executa testes unitários e de propriedades (por padrão, 256 casos gerados por `@property`).

## 9. Execute {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# Em outro terminal
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Próximos passos {#10-what-s-next}

- **Repositório persistente**: escreva um `PostgresStore` que implemente o
  protocolo `Store`. Nenhuma outra alteração de código.
- **TLS**: passe um `TlsConfig.server()` para `server.serve_tls(tls)` (veja
  [net → TLS](/pt-br/docs/stdlib/net/tls/)).
- **Limitação de taxa**: adicione um contexto `RateLimiter` ou limites por IP via
  `ListenerConfig.with_per_ip_max`.
- **Observabilidade**: envolva `ShortlHandler` em `MetricsLayer` de
  `core.net.weft.metrics` para registrar contagens de requisições e histogramas de latência.

## O que você aprendeu {#what-you-learned}

- **Tipos de refinamento como fronteiras de domínio.** `Code` e `TargetUrl`
  rejeitam valores inválidos na construção; o código a jusante nunca
  verifica novamente.
- **Protocolos de contexto para injeção de dependências.** Um único protocolo `Store`,
  uma implementação em memória para testes, troca para produção — sem framework de mocking.
- **`@verify(formal)` com invariantes de laço.** A pós-condição do gerador de
  códigos é provada por `verum verify`, e não apenas testada.
- **Concorrência estruturada com carga limitada.** `WeftApp` limita
  conexões em andamento e `nursery` delimita o encerramento gracioso.

## Veja também {#see-also}

- **[Livro de receitas de servidor HTTP](/pt-br/docs/cookbook/http-server)** — uma versão menor.
- **[Tutorial de estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure)**
  — verificação SMT mais aprofundada.
- **[Livro de receitas de Nursery](/pt-br/docs/cookbook/nursery)** — padrões de concorrência estruturada.
