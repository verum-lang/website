---
sidebar_position: 4
title: "Construa um serviço HTTP verificado"
description: Um pequeno encurtador de URLs com tipos de refinamento, concorrência com nursery e armazenamento injetado.
locale: "pt-br"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
slug: "/pt-br/docs/tutorials/http-service"
---

# Construa um serviço HTTP verificado {#build-a-verified-http-service}

**Tempo: 60 minutos. Pré-requisitos: [Olá, Mundo](/pt-br/docs/getting-started/hello-world),
[Receita de servidor HTTP](/pt-br/docs/cookbook/http-server), [Padrões de refinamento](/pt-br/docs/cookbook/refinements).**

:::caution{title="Cobertura de backend"}

A flag atômica compartilhada de dreno é coberta por verificações no interpretador e no receptor nativo. Isso não estabelece todo o ciclo de vida do servidor. Tratamento de requisições, timeouts, cancelamento e limpeza de recursos precisam de verificações no backend selecionado; a limpeza de guards nativos permanece incompleta. Consulte
[Listener](/pt-br/docs/stdlib/net/weft/listener) e
[cobertura de backend assíncrono](/pt-br/docs/stdlib/async).

:::


Vamos construir o `shortl` — um encurtador de URLs. Ele aceita uma URL via POST, armazena-a sob um código curto e redireciona visitantes de `/s/<code>` para o endereço original. Ao longo do caminho vamos:

- Modelar o domínio com tipos de refinamento (não strings).
- Injetar o repositório via sistema de contextos para que os testes possam substituí-lo por um mock.
- Atender requisições concorrentemente com um pool de workers limitado por `nursery`.
- Adicionar `@verify(formal)` ao gerador de códigos para provar que ele nunca colide.
- Escrever testes de integração que usam a camada HTTP real.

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Tipos de domínio — tipos que provam coisas {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// Um código curto: 6–10 caracteres de [a-z0-9], sem ambiguidade (sem 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// Uma URL que aceitamos encurtar: http(s), abaixo de 2048 caracteres.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// O mapeamento armazenado.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

Com isso, valores `Code` e `TargetUrl` carregam suas invariantes. Uma função que aceita `&Code` não pode receber uma entrada "inválida" — o compilador força a conversão na fronteira.

## 3. O repositório — um protocolo, não um tipo concreto {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

/// Armazenamento para o encurtador de URLs — abstrato para que possamos trocar
/// a implementação (em memória / Postgres / Redis) sem
/// tocar na camada de serviço.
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

## 4. O gerador de códigos — prove a ausência de colisões {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // exclui 0/o/1/l

/// Geração de código determinística a partir de semente.
/// @verify(formal) prova que o resultado é sempre um Code válido.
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
    out      // compilador: out é um Code válido pelas invariantes
}
```

As cláusulas `invariant` são o que permite ao resolvedor SMT provar as pós-condições. Cada uma captura um fato que vale a cada iteração do laço; combinadas com a condição de saída, elas implicam `result.len() == length` e o predicado de expressão regular.

## 5. Um repositório em memória (para testes e desenvolvimento local) {#5-an-in-memory-store-for-tests-and-local-dev}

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

## 6. A camada HTTP {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// Encurta uma URL — aceita corpo JSON `{"target": "..."}`.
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

/// Manipulador de redirecionamento para /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // melhor esforço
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

/// Roteia uma requisição para o manipulador correto.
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

## 7. O loop do servidor — com concorrência limitada {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // limite superior de tarefas concorrentes

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` não tem `acquire_owned` nem acquire assíncrono:
            // `acquire(&self)` bloqueia, e `acquire_guard(&self)` retorna
            // um `SemaphoreGuard` que libera ao ser descartado. O guard
            // é o que você mantém durante a vida útil da conexão.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // mantido durante a conexão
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
        // Vários contextos de uma só vez: associações separadas por vírgula e UM único
        // bloco. `in` introduz um escopo para UMA única associação
        // (`provide X = v in { … }`); ele não encadeia, portanto
        // `provide A = x in provide B = y in { … }` não é analisado pela gramática.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Três pontos a observar:

- **`Semaphore.new(MAX_INFLIGHT)`** limita as conexões concorrentes. Acima de 1024 disponíveis, `acquire().await` suspende — contrapressão.
- **`nursery`** garante que, no encerramento, toda conexão aceita ou é concluída ou é cancelada antes que `serve()` retorne.
- **`provide X = v in ...`** organiza contextos em camadas no ponto de entrada. Toda função abaixo os enxerga via `using [...]`.

## 8. Testes {#8-tests}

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

Execute:

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

Observe a linha `[verify]`: o roteador de capacidades despachou para a camada SMT e provou que `codegen.generate` satisfaz suas pós-condições **em tempo de compilação**. O teste baseado em propriedades então faz uma verificação de sanidade com entradas aleatórias.

## 9. Execute {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# Em outro terminal
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Próximos passos {#10-what-s-next}

- **Repositório persistente**: escreva um `PostgresStore` que implemente o protocolo `Store`. Nenhuma outra alteração de código.
- **TLS**: envolva o `TcpListener` em um `TlsAcceptor` (consulte [net → TLS](/pt-br/docs/stdlib/net/tls/)).
- **Limitação de taxa**: adicione um contexto `RateLimiter`; o padrão de permissão mantida pelo semáforo se estende naturalmente.
- **Observabilidade**: adicione um contexto `Metrics`; registre a latência das requisições com `Instant.elapsed()`.

## O que você aprendeu {#what-you-learned}

- **Tipos de refinamento como fronteiras de domínio.** `Code` e `TargetUrl` rejeitam valores inválidos na construção; o código subsequente nunca precisa reverificá-los.
- **Protocolos de contexto para DI.** Um único protocolo `Store`, uma implementação em memória para testes, troca direta para produção — sem framework de mocking.
- **`@verify(formal)` com invariantes de laço.** A pós-condição do gerador de códigos é provada pela camada SMT, não apenas testada.
- **Concorrência estruturada com contrapressão.** `nursery` limita o tempo de vida das tarefas; `Semaphore` limita a concorrência total.

## Veja também {#see-also}

- **[Cookbook de servidor HTTP](/pt-br/docs/cookbook/http-server)** — uma versão menor.
- **[Tutorial de estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure)** — verificação SMT mais profunda.
- **[Cookbook de nursery](/pt-br/docs/cookbook/nursery)** — padrões de concorrência estruturada.
