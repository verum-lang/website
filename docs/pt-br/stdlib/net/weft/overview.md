---
sidebar_position: 1
title: Weft — framework de servidor verificável
description: "Service / Layer / Handler / Router, transportes, rotas com tipos de refinamento, integração com supervisor, simulação determinística, filtros WASM e identidade SPIFFE."
status: partial
status_detail: "O guarda-chuva core-tests/net/weft e as suítes dedicadas de submódulos (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) passam no interpretador; o atendimento nativo de ponta a ponta de listener/desligamento e a paridade AOT exigem validação separada."
locale: "pt-br"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/pt-br/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Framework de servidor Weft {#core-net-weft-weft-server-framework}

Weft (**Anel 5 — domain** em `core/rings.toml`) é o framework de servidor HTTP
e middleware tipado do Verum. Ele combina pipelines componíveis de
`Service`/`Layer` e roteamento em árvore radix com validação de caminhos
verificada por predicados (`refined_routes`), autenticação SPIFFE JWT-SVID e
X.509-SVID em Verum puro (`spiffe`), propriedades computacionais
inferidas pelo compilador em middleware, supervisão no estilo OTP
(`core.runtime.supervisor`) e pipelines por conexão sensíveis a cancelamento
com timeouts de requisição com escopo de viveiro (*nursery*)
(`core.net.weft.timeout`).

:::caution{title="Cobertura de listener e desligamento"}
Controles focados do interpretador e nativos preservam o estado armazenado por
meio de `Shared<AtomicBool>` e `Shared<AtomicInt>`. Essas verificações atômicas
não estabelecem um ciclo de vida completo de listener, cancelamento ou
desligamento.

Os controles HTTP do interpretador cobrem respostas binárias, prazos de
cabeçalho e cancelamento antes da leitura. O tempo de vida do guarda de mutex
permanece incompleto, e a propagação nativa de cancelamento bem como o
atendimento de ponta a ponta exigem validação separada. Trate as APIs abaixo
como contratos sujeitos a esses limites; consulte
[cobertura do backend assíncrono](/pt-br/docs/stdlib/async#backend-coverage) e
[tempo de vida do guarda](/pt-br/docs/language/async-concurrency#mutex-rwlock).
:::

## Escolhendo um componente Weft {#choosing-a-weft-component}

| Necessidade | Submódulo | API principal |
| --- | --- | --- |
| Rotear métodos HTTP, parâmetros de caminho, prefixos aninhados e fallbacks | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Validar parâmetros de caminho contra refinamentos em tempo de compilação/execução | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Construir handlers tipados, extratores e payloads de resposta | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Compor camadas de middleware, timeouts e descarte de carga | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| Autenticar cargas de trabalho com SPIFFE JWT-SVID / X.509-SVID | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Expor sondas de vivacidade/prontidão e telemetria | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Testar servidores deterministicamente sem sockets reais nem relógios de parede | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Pirâmide arquitetural {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APLICAÇÃO         código do usuário: handlers, DI, neg. |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extratores|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOLO         HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONEXÃO           Transport + FSM + CancellationToken   |
+-------------------------------------------------------------+
| L1  TRANSPORTE        TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REATOR            IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISÃO        árvore de supervisão envolve L0..L5   |
+-------------------------------------------------------------+
```

A supervisão (`S`) é ortogonal: qualquer nó de L0 (reator) a L6 (aplicação)
pode ser um filho supervisionado de uma árvore OTP declarada em `fn main()`.

## Mapa de módulos {#module-map}

Todos os submódulos abaixo são reexportados a partir do guarda-chuva
`core.net.weft` (junto com
`core.net.http.{Response, StatusCode, Method, Headers, Version}`):

### Módulos centrais de requisição, roteamento e pipeline {#core-request-routing-pipeline-modules}

| Submódulo | Página dedicada | Principais tipos e funções |
| --- | --- | --- |
| `core.net.weft.service` | [Service e Layer](./service) | `Service<Req, Resp>`, `Permit` afim, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Modelo de erros](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Handler e extratores](./handler) | `WeftRequest`, `Handler`, `Middleware`, `Next` afim, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Router](./router) | `Router` em árvore radix: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Rotas refinadas](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Transporte](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, impl concreta de `TcpStream` |
| `core.net.weft.connection` | [Conexão](./connection) | `ConnectionConfig`, `ConnError`, pipeline keep-alive / chunked HTTP/1.1 (`serve_http1`) |
| `core.net.weft.listener` | [Listener](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Contrapressão](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Contrapressão](./backpressure) | `AdaptiveConcurrencyLayer` (algoritmo Vegas) |
| `core.net.weft.spiffe` | [Identidade SPIFFE](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Testes por simulação](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Módulos de aplicação, protocolo, telemetria e recursos {#application-protocol-telemetry-resource-modules}

| Submódulo | Papel | Principal API pública |
| --- | --- | --- |
| `core.net.weft.app` | Construtor de aplicação supervisionada | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Construtores de resposta | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Extração tipada de JSON | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Prazos de requisição | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | Atendimento TLS 1.3 | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` sobre `core.net.tls` |
| `core.net.weft.http2` | HTTP/2 em texto claro / enquadramento | `Http2Limits` (limites contra Rapid-Reset), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (arcabouço h2c de conhecimento prévio; atualmente responde `501`) |
| `core.net.weft.http3` / `h3` | Atendimento HTTP/3 e QUIC | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | Defesa contra replay 0-RTT | `ZeroRttGateLayer` (`ZeroRttPolicy.SafeMethodsOnly` por padrão: admite métodos seguros, rejeita requisições early-data não seguras com HTTP 425; `RejectAll` rejeita todas) |
| `core.net.weft.websocket` | Servidor WebSocket | Handshake RFC 6455, remontagem de continuação, auto-PONG, Close-echo, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | RPC compatível com Connect / gRPC | 17 códigos de status com mapeamento HTTP, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Sondas de vivacidade e prontidão | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Rastreamento distribuído | Propagação W3C Trace Context, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Métricas e exportação OTLP | Registro em texto Prometheus, métricas padrão de RPS / latência / conexão, exportador push OTLP/HTTP+JSON |
| `core.net.weft.arena_pool` | Aluguéis de arena por requisição | `ArenaPool.acquire()` -> `ArenaLease` RAII reiniciando e avançando a geração CBGR no drop |
| `core.net.weft.bufpool` | Slabs de bytes de slot fixo | `BufferPool`, `BufferHandle` afim, `build_iovecs()`, registro opcional de buffer fixo `io_uring` no Linux |
| `core.net.weft.io_uring_accept` | Seleção de estratégia de aceite | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | Gancho de filtro WebAssembly | `WasmFilter.load_from_bytes` valida o comprimento do cabeçalho e o mágico Wasm e encaminha requisições; execução do módulo e limites de recursos ainda não estão disponíveis |

Para primitivas de resiliência de proxy reverso (`UpstreamPool`,
`ActiveHealthChecker`, `LbPool`, `CircuitBreakerLayer`, `RetryLayer`,
`RateLimiter`), consulte [`core.net.proxy`](/pt-br/docs/stdlib/proxy).

## Vivacidade e prontidão (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` retorna handlers de vivacidade e prontidão. A
vivacidade retorna HTTP 200 com corpo `ok`. A prontidão retorna HTTP 200 quando
cada `ReadinessCheck` registrado (`is_ready()`, `name()`) passa e todo token de
desligamento vinculado está ativo; caso contrário, retorna HTTP 503 com o nome e
o status de cada verificação na ordem de registro (prefixado com `draining=true`
durante o desligamento).

`readiness.add(check)` registra uma dependência (o mutex é liberado antes de
sondar as verificações para que sondas suspensas não bloqueiem registros).
`clone_handle()` compartilha o estado e `bind_to_shutdown(&token)` começa
imediatamente a observar `token`.

## Início rápido {#quick-start}

Construa respostas tipadas, validadores de caminho refinados e camadas de middleware em processo sem vincular uma porta ativa:

```verum
mount core.net.weft.{
    StatusCode, resp_ok, resp_text, resp_json,
    TimeoutLayer, LoadShedLayer,
    int_between, text_one_of,
};

fn main() {
    let ok = resp_ok();
    let txt = resp_text("hello weft".clone());
    let json = resp_json("{\"status\":\"ready\"}".clone());
    assert(ok.is_success());
    assert_eq(txt.status_code(), StatusCode.ok());
    assert_eq(json.status_code().code(), 200);

    let ver_rule = text_one_of("version", ["v1", "v2"]);
    let id_rule = int_between("id", 1, 1_000_000);
    let _timeout = TimeoutLayer.ms(5_000);
    let _shed = LoadShedLayer.with_retry_after(5);
    let _ = (ver_rule, id_rule);
}
```

## Olá, mundo {#hello-world}

```verum
// Configure `[runtime] async_scheduler = "work_stealing"` em verum.toml.
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, Handler, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

type HelloHandler is ();
implement Handler for HelloHandler {
    type Error = StatusCode;
    async fn handle(&self, _req: WeftRequest) -> Result<Response, StatusCode> {
        Result.Ok(resp_ok())
    }
}

type EchoNameHandler is ();
implement Handler for EchoNameHandler {
    type Error = StatusCode;
    async fn handle(&self, req: WeftRequest) -> Result<Response, StatusCode> {
        match req.path_param(&"name") {
            Maybe.Some(name) => Result.Ok(resp_text(f"Hello, {name}!")),
            Maybe.None       => Result.Ok(resp_text("no name")),
        }
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, HelloHandler)
        .route("/hello/:name", Method.Get, EchoNameHandler);

    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        print(f"server stopped: {e}");
    }
}
```

:::note{title="Construindo respostas HTTP no Weft"}
`core.net.weft` reexporta `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Construa respostas com `Response.new(status)` mais `.status(...)` / `.body(...)` / `.header(...)`, ou com as funções livres de `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response` em si não possui construtores estáticos `Response.ok(...)` nem `Response.text(...)` (não o confunda com `core.net.h3.request.H3Response`).
:::

## API REST com DI, validação e middleware {#rest-api-with-di-validation-and-middleware}

Componha implementações de `Layer` em torno de um `Router` com `.wrap(...)` (ou `ServiceBuilder.new(router).layer(&layer).build()`, onde `.layer` recebe `&L` por referência):

```verum
// Configure `[runtime] async_scheduler = "work_stealing"` em verum.toml.
mount core.net.weft.*;
mount core.context.standard.Config;
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

type ApiError is
    | NotFound
    | Validation(Text)
    | Internal(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

type GetUserHandler is ();

implement Handler for GetUserHandler {
    type Error = ApiError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, ApiError> {
        let raw_id = match req.path_param_int(&"id") {
            Maybe.Some(n) if n >= 1 => n,
            _ => return Result.Err(ApiError.Validation("id must be >= 1")),
        };
        let id: UserId = raw_id;
        // Serialize o JSON da resposta via `resp_json(...)` (`Json<T>` é um
        // extrator de entrada `FromRequest`, não um invólucro de resposta).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// Forneça `Config` na raiz da aplicação (por exemplo, `provide Config = ...;`)
// antes de invocar `serve_api().await`.
async fn serve_api() -> Result<(), Text> using [Config] {
    let pg_cfg = PgConfig.new(
        Config.get_or("db.host", "localhost"),
        5432,
        Config.get_or("db.user", "app"),
        Config.get_or("db.password", ""),
        Config.get_or("db.name", "app"),
    );
    let _db = match PgAdapter.connect(&pg_cfg) {
        Result.Ok(conn) => conn,
        Result.Err(e)   => return Result.Err(f"postgres connect failed: {e}"),
    };

    let router = Router.new()
        .route("/users/:id", Method.Get, GetUserHandler);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let shed = LoadShedLayer.with_retry_after(5);
    let app = shed.wrap(timeout.wrap(tracing.wrap(router)));

    match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    }
}
```

## Cinco capacidades distintivas {#five-distinguishing-capabilities}

### 1. Validação de caminho com tipos de refinamento {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` pareia regras `PathRefinement<T>`
(`int_between`, `text_one_of`, `slug` ou predicados personalizados) com
`refined_path_int` e `refined_path_text`:

```verum
mount core.net.weft.{
    WeftRequest, Response, ExtractRejection,
    text_one_of, int_between, refined_path_text, refined_path_int,
};

type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(req: WeftRequest) -> Result<Response, ExtractRejection> {
    let ver_rule = text_one_of("version", ["v1", "v2", "v3"]);
    let id_rule  = int_between("id", 1, 1_000_000_000);
    let version: ValidApiVersion = refined_path_text(&req, &ver_rule)?;
    let id: UserId               = refined_path_int(&req, &id_rule)?;
    serve_user(version, id).await
}
```

### 2. Middleware verificado por propriedades {#2-property-checked-middleware}

Propriedades computacionais (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`,
`Spawns`, `FFI`) são inferidas pelo compilador. A lógica de composição de
middleware, como `TracingLayer.wrap`, permanece `Pure` — realizar E/S oculta
dentro de `wrap` expande seu conjunto de propriedades computacionais e é
capturado em tempo de compilação.

### 3. Aluguéis de arena de requisição e pools de buffer fixos {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()` retorna um `ArenaLease` cujo `arena_mut()` toma emprestada a arena pelo tempo de vida do aluguel. Descartar um aluguel zera os bytes usados, avança sua geração CBGR e o devolve à lista livre (ou libera arenas de pico acima da capacidade).
- **`BufferPool`**: é dono de um slab de bytes fixo inicializado com zeros (contagem positiva de slots, cada slot ≥ 4096 bytes) e entrega aluguéis `BufferHandle` afins (`acquire()` retorna `Maybe.None` quando esgotado; descartar devolve o slot). `handle.slot()` relata o deslocamento em bytes e o comprimento, `handle.write_at(data)` copia para o slot e `build_iovecs()` retorna descritores em ordem crescente de deslocamento para E/S com buffer fixo.

### 4. Árvore de supervisão como arquitetura raiz {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` fornece estratégias OTP (`OneForOne`, `OneForAll`,
`RestForOne`) com definições tipadas de `ChildSpec`, evitando recuperação ad-hoc
de pânico em torno de laços de trabalhadores (`JoinError.Panicked`).

### 5. Conexões limitadas por cancelamento e timeouts com escopo de viveiro (*nursery*) {#5-nursery-scoped-connections}

Conexões aceitas executam em tarefas criadas por conexão que compartilham o
`CancellationToken` e a flag de drenagem do listener em cada prazo de leitura,
enquanto o `TimeoutLayer` por requisição (`core.net.weft.timeout`) executa
handlers dentro de um escopo `core.async.nursery` para que prazos de
requisição interrompam tarefas filhas de forma limpa.

## Metas de desempenho {#performance-targets}

| Carga de trabalho | Meta |
| --- | --- |
| RPS em texto claro (1 núcleo, 1 conexão) | >= 180k RPS |
| RPS em texto claro (56 núcleos, 5000 conexões) | >= 20 M RPS |
| Latência de eco TCP p50 / p99 | <= 20 µs / <= 80 µs |
| Handshake TLS 1.3 (frio) | <= 2.5 ms |
| Retomada TLS 1.3 (0-RTT) | <= 500 µs |
| Multiplexação HTTP/2 (1000 fluxos) | >= 1.5 M req/s |
| Fan-out WebSocket (100k assinantes, 1 msg/s) | <= 50 ms p99 ponta a ponta |
| Memória por conexão ociosa | <= 8 KB |
| Reinício gracioso sob 1M req/s | 0 descartadas |

## Status de conformidade {#conformance-status}

A suíte guarda-chuva do Weft e suas 11 suítes por submódulo são rastreadas em
[core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft)
(**partial** — a conformidade no interpretador passa na suíte guarda-chuva e nas
suítes por submódulo; o atendimento nativo de ponta a ponta e a paridade AOT
exigem validação separada). Consulte o
[guia de verificação de rede](/pt-br/docs/verification/networking) para limites
por backend e por protocolo.

## Nota sobre rede no interpretador de Nível 0 {#tier-0-interpreter-networking-note}

O interpretador expõe intrínsecos `__tcp_*_raw` e `__udp_*_raw` respaldados
por sockets do SO em um registro de descritores sintéticos para scripts
simples de Nível 0. A pilha completa do Weft por meio de `core.net.tcp` e o
motor de E/S assíncrona visam a compilação AOT; a emulação de syscalls no
Nível 0 (`accept4`/`read`/`write` via `syscall_raw`) não está disponível.

## Veja também {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Handler e extratores FromRequest](./handler)
- [Router](./router)
- [Validando parâmetros de caminho](./refined_routes)
- [Contrapressão e descarte de carga](./backpressure)
- [`core.net.proxy`](/pt-br/docs/stdlib/proxy)
- [`core.net.quic`](/pt-br/docs/stdlib/net/quic/), [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/), [`core.net.http2`](/pt-br/docs/stdlib/http2), [`core.net.http3`](/pt-br/docs/stdlib/net/http3/)
