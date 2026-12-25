---
sidebar_position: 1
title: Weft — framework de servidor verificável
description: "Service / Layer / Handler / Router, transportes, rotas com tipos de refinamento, integração com supervisor, simulação determinística, filtros WASM e identidade SPIFFE. O framework de servidor do Verum."
locale: "pt-br"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "1b631d6780e2e25e"
slug: "/pt-br/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (de *weft* do tecelão — o fio transversal que une a urdidura em tecido) é o framework de servidor do Verum. Ele combina camadas de serviço componíveis e roteamento com rotas com tipos de refinamento, verificações de propriedades computacionais em middleware, máquinas de estado de protocolo com tipos dependentes, supervisão no estilo OTP e viveiros (*nurseries*) de conexão estruturalmente concorrentes.

:::caution{title="Cobertura de listener e desligamento"}

Controles focados do interpretador e nativos preservam os valores armazenados por meio de `Shared<AtomicBool>` e `Shared<AtomicInt>`. Essas verificações atômicas não estabelecem um ciclo de vida completo de listener, cancelamento ou desligamento.

Os controles HTTP do interpretador cobrem respostas binárias, prazos de cabeçalho e cancelamento antes da leitura. O tempo de vida do guarda de mutex permanece incompleto, e a propagação nativa de cancelamento bem como o atendimento de ponta a ponta exigem validação separada. Trate as APIs abaixo como contratos sujeitos a esses limites; consulte [cobertura do backend assíncrono](/pt-br/docs/stdlib/async#backend-coverage) e [tempo de vida do guarda](/pt-br/docs/language/async-concurrency#mutex-rwlock).
:::

Esta página é a referência de navegação do framework. Cada seção mapeia uma área de recursos para o módulo `core/net/weft/*.vr` que a implementa.

## Pirâmide arquitetural {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APLICAÇÃO         código do usuário: handlers, DI, neg. |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extratores|
+-------------------------------------------------------------+
| L4  SERVIÇO           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOLO         HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONEXÃO           nursery envolvendo Transport + FSM    |
+-------------------------------------------------------------+
| L1  TRANSPORTE        TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REATOR            IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISÃO        árvore de supervisão envolve L0..L5   |
+-------------------------------------------------------------+
```

A camada `S` não é outro estrato, mas um eixo ortogonal: qualquer nó de L0 (reator) a L6 (negócio) pode ser um filho supervisionado de uma árvore OTP. A árvore é descrita declarativamente na função raiz `fn main()` e validada por tipos em tempo de compilação.

## Mapa de módulos {#module-map}

| Módulo | Arquivo | Finalidade |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + camada `Identity`. |
| `error` | `core/net/weft/error.vr` | Protocolo `IntoResponse`, taxonomia `WeftError`, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Construtores de resposta por função livre: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, protocolo `Handler`, extratores (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Extrator `Json<T>` com cinco portões (content-type / limite de tamanho / UTF-8 / análise sintática / materialização) além do protocolo `JsonDeserialize<T>`. |
| `router` | `core/net/weft/router.vr` | Roteador em árvore radix: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | Protocolo duplex de bytes `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until` e implementação abrangente para `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | Pipeline HTTP/1.1 por conexão (keep-alive, entrada em blocos *chunked*, prazos, drenagem, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` com laço de aceitação, protocolo `ConnectionRunner`, `PlainHttp1Runner`, `SO_REUSEPORT`, desligamento em duas fases. |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`, `IoUringAcceptStrategy`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy`. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)` além de `child_spec()` para integração com supervisor. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, reutilizando `core.net.tls`. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (padrões rígidos contra Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, padrões de TLS híbrido pós-quântico. |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`, `WarpH3Server<H>`, `WarpRequestHandler<H>` — adaptador de servidor HTTP/3 sobre `core.net.h3.server`. |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | Auxiliares de conversão HTTP/3 independentes de transporte (`h3_to_weft_request`, `weft_to_h3_response`, `error_to_h3_response`). |
| `h3_priority` | `core/net/weft/h3_priority.vr` | Prioridades extensíveis da RFC 9218 — urgência 0..7 + sinalizador incremental (`PrioritySlot`, `extract`, `header_is_valid`). |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` aplica uma política a requisições marcadas como *early data*. Requisições rejeitadas recebem HTTP 425 por padrão. Requisições encaminhadas preservam o tipo de erro do handler interno. |
| `websocket` | `core/net/weft/websocket.vr` | Handshake completo RFC 6455, remontagem CONT, auto-PONG, eco de Close, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (compatível em fio com gRPC) — 17 códigos de status, mapeamento HTTP e `rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Concessão de arena por requisição com reinicialização RAII ao descartar; invalidação geracional em O(1) apoiada por CBGR. |
| `bufpool` | `core/net/weft/bufpool.vr` | Pool de buffers de bytes em slots fixos (`BufferPool`, `BufferHandle` afim) com suporte no Linux para `register_with_iouring` / `unregister_iouring` e slots de pool comuns em outros alvos. |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (admissão por tempo de permanência), `WfqLayer` justo por locatário. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — porte do algoritmo Vegas. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` para propagação de prazo por requisição. |
| `tracing` | `core/net/weft/tracing.vr` | Propagação de W3C Trace Context, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Registro em texto Prometheus, métricas padrão de RPS / histograma de latência / contagem de conexões. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | Exportador push OTLP/gRPC + OTLP/HTTP+JSON, ganchos de amostragem baseada em cauda, anexo de *exemplars*. |
| `health` | `core/net/weft/health.vr` | Verificações de vivacidade (*liveness*), prontidão (*readiness*) registradas e tokens de desligamento. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` com fábricas (`int_between`, `text_one_of`, `slug`) e extratores (`refined_path_int`, `refined_path_text`). |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Primitivas de Testes de Simulação Determinística — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` verifica o comprimento mínimo do cabeçalho e o número mágico Wasm. A camada conta invocações e encaminha cada requisição ao handler interno, preservando seu tipo de erro. Execução de módulos e imposição de limites de recursos não estão disponíveis. |

**Total:** 33 submódulos do weft reexportados por `core/net/weft/mod.vr`, além de `core/net/proxy/` — o kit de proxy reverso L7 (veja abaixo).

## Vivacidade e prontidão {#liveness-and-readiness}

`health_handlers(readiness)` cria um handler de vivacidade (*liveness*) e um handler de prontidão (*readiness*). A vivacidade retorna HTTP 200 com `ok`. A prontidão retorna 200 quando todas as verificações registradas são bem-sucedidas e todo token de cancelamento vinculado está ativo. Ela retorna 503 quando uma verificação falha ou o desligamento começa.

Registre uma dependência com `readiness.add(check)`. A verificação implementa `ReadinessCheck`, com `is_ready()` para seu estado atual e `name()` para diagnósticos. Uma resposta de prontidão amostra cada verificação uma vez. Seu corpo de texto lista o nome e o resultado de cada verificação na ordem de registro. Uma verificação adicionada durante uma sondagem participa da próxima sondagem. O registro libera seu mutex antes de invocar as verificações, de modo que uma verificação de aplicação suspensa possa coexistir com novos registros.

`clone_handle()` compartilha registros e o estado de desligamento. `bind_to_shutdown(&token)` começa a observar esse token imediatamente, inclusive quando ele já tiver sido cancelado. Uma resposta em drenagem começa com `draining=true`. Uma implementação registrada deve possuir os dados de que precisa após o retorno da função que a registra.

## `core.net.proxy` — kit de proxy reverso L7 {#core-net-proxy-l7-reverse-proxy-kit}

| Arquivo | Finalidade |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Pool de reutilização de conexões com política de aposentadoria. |
| `core/net/proxy/health_check.vr` | Sondagem ativa e passiva por meio de `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Aleatório / Menos Conexões Ponderado (*Weighted Least-Conn*). |
| `core/net/proxy/circuit_breaker.vr` | Disjuntor de três estados no estilo Hystrix. |
| `core/net/proxy/retry.vr` | Nova tentativa limitada com orçamento. |
| `core/net/proxy/rate_limit.vr` | Balde de fichas (*token bucket*) sensível a locatários. |

## Hello world em 20 linhas {#hello-world-in-20-lines}

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()` e `resp_text(...)` ficam em `core.net.weft.response_ext`
    // e encapsulam `Response.new(StatusCode.ok())`.
    resp_ok()
}

// Parâmetros de caminho são lidos de `WeftRequest` (`path_param`, `path_param_int`,
// `query_param`) ou via extratores auxiliares em `core.net.weft.handler`
// (`path_text`, `path_int`).
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) => resp_text(f"Hello, {name}!"),
        Maybe.None       => resp_text("no name"),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` retorna `Result<Server<H>, Text>` — desempacote antes de chamar `serve`.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Qual `Response` um handler weft retorna"}

`core/net/weft/mod.vr` reexporta `core.net.http`:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Construa respostas com os métodos construtores de `core.net.http.Response` — `Response.new(status)`, `.status(code)`, `.body(bytes)`, `.header(name, value)` com `StatusCode.ok()` — ou com as funções livres de `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response` em si não possui construtores estáticos `Response.ok(...)` ou `Response.text(...)`; não o confunda com `H3Response.ok(body)` em `core.net.h3.request`, que é um tipo de resposta HTTP/3 distinto que recebe `List<Byte>`.
:::

## API REST com DI, validação e erros {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` é o tipo de parâmetro de `SupervisorHandle.root`;
// importe-o de `core.runtime.supervisor`.
mount core.runtime.supervisor.{SupervisorConfig};
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

context Database {
    async fn find(id: UserId) -> Maybe<User>;
    async fn save(user: User) -> Result<UserId, DbError>;
}

type ApiError is
    | NotFound | Validation(Text) | Internal(Text) | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            // `resp_bad_request()` não recebe argumentos; anexe um corpo via
            // `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(req: WeftRequest)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    let raw_id = match req.path_param_int(&"id") {
        Maybe.Some(n) if n >= 1 => n,
        _ => return Result.Err(ApiError.Validation("id must be >= 1")),
    };
    let id: UserId = raw_id;
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Maybe.Some(u) => Result.Ok(Json { inner: u }),
        Maybe.None    => Result.Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` pertence a `ServiceBuilder`, não a `Router`: o roteador é o
    // serviço mais interno e o construtor o envolve.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle` é o manipulador concreto de supervisor (`root` para o
    // topo da árvore, `new` para uma subárvore).
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    root.supervise(
        || PgAdapter.connect(&PgConfig.new(
               Config.get_or("db.host", "localhost"),
               5432,
               Config.get_or("db.user", "app"),
               Config.get_or("db.password", ""),
               Config.get_or("db.name", "app"),
           )),
        ChildSpec.permanent("db"),
    ).await?;
    root.supervise(
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Cinco capacidades distintivas {#five-distinguishing-capabilities}

Estes cinco pilares arquiteturais se combinam em um único framework de servidor:

### 1. Rotas com tipos de refinamento {#1-refinement-typed-routes}

`core.net.weft.refined_routes` conecta a extração de capturas de URL aos tipos de refinamento do Verum com `PathRefinement<T>`, construtores de fábrica (`int_between`, `text_one_of`, `slug`) e extratores verificados (`refined_path_int`, `refined_path_text`):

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
    // Após a extração, o código subsequente que depende de `ValidApiVersion` e
    // `UserId` satisfaz estaticamente os predicados de refinamento.
    serve_user(version, id).await
}
```

### 2. Middleware tipado por efeitos {#2-effect-typed-middleware}

Propriedades computacionais (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`) são inferidas pelo compilador. `TracingLayer` deve ser `Pure` em sua lógica de composição — realizar silenciosamente uma chamada de banco de dados dentro de `wrap` vaza para o conjunto de propriedades computacionais e é rejeitado em tempo de compilação.

### 3. Concessões de arena por requisição {#3-request-arena-leases}

`ArenaPool.acquire()` retorna um `ArenaLease`. Clones do pool compartilham a mesma lista livre e os mesmos contadores. A concessão detém a posse de sua arena, e `arena_mut()` a empresta pelo tempo de vida dessa concessão.

Descartar uma concessão reinicia seu espaço utilizado e avança sua geração. Se a lista livre tiver espaço, a próxima requisição pode reutilizar essa arena. Adquirir enquanto a lista está vazia cria outra arena e incrementa `bursts_total()`. O pool destrói arenas excedentes à medida que suas concessões retornam.

#### Concessões de buffer fixo {#fixed-buffer-leases}

`BufferPool` detém uma única alocação de bytes fixa e inicializada com zeros. Sua contagem de slots configurada deve ser positiva, cada slot deve comportar pelo menos 4096 bytes e o tamanho total deve caber em `Int`. `acquire()` retorna `Maybe.None` quando todos os slots estão concedidos. Descartar um manipulador torna seu slot disponível novamente.

O pool emite um `BufferHandle` afim para cada slot adquirido. Atribuir um manipulador a outra vinculação transfere a concessão. Empreste-o para inspecionar o slot ou escrever nele. Quando seu detentor sai de escopo, o slot volta a ficar disponível.

`BufferHandle.slot()` fornece o deslocamento em bytes e o comprimento na alocação. `handle.write_at(data)` copia da fatia de entrada para o início do slot e retorna o número de bytes copiados, até o comprimento do slot. Ele aceita uma referência compartilhada para o manipulador. O chamador pode reutilizar ou alterar a entrada após a cópia. `build_iovecs()` retorna um descritor por slot em ordem crescente de deslocamento. Mantenha o pool vivo enquanto operações de E/S que usam esses descritores estiverem ativas. No Linux, remova o registro dos buffers fixos do mesmo driver antes de liberar o pool.

### 4. Árvore de supervisão como arquitetura raiz {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` oferece estratégias OTP completas (`OneForOne` / `OneForAll` / `RestForOne`) com uma API `ChildSpec` segura em tipos. Fora do ecossistema BEAM, a maioria dos frameworks de servidor depende de recuperação manual de pânico (como `JoinError::Panic` do Tokio em Rust; a variante equivalente no Verum é `JoinError.Panicked`).

### 5. Conexões com escopo de nursery {#5-nursery-scoped-connections}

Uma conexão é um `core.async.nursery`. Todas as tarefas relacionadas (leitor, escritor, batimento cardíaco, multiplexação por fluxo) são suas filhas. A árvore de cancelamento impede, por construção, que tarefas destacadas sobrevivam à conexão.

## Metas de desempenho {#performance-targets}

| Carga de trabalho | Meta |
|---|---|
| RPS em texto simples (1 núcleo, 1 conexão) | >= 180k RPS |
| RPS em texto simples (56 núcleos, 5000 conexões) | >= 20 M RPS |
| Latência de eco TCP p50 / p99 | <= 20 us / <= 80 us |
| Handshake TLS 1.3 (frio) | <= 2,5 ms |
| Retomada TLS 1.3 (0-RTT) | <= 500 us |
| Multiplexação HTTP/2 (1000 fluxos) | >= 1,5 M req/s |
| Distribuição WebSocket (100k assinantes, 1 msg/seg) | <= 50 ms p99 de ponta a ponta |
| Memória por conexão ociosa | <= 8 KB |
| Reinício gracioso sob 1M req/s | 0 descartadas |

## Estado de conformidade {#conformance-status}

A cobertura é registrada por API e backend no [guia de verificação de rede](/pt-br/docs/verification/networking) e no [inventário de conformidade](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md). As suítes de protocolo Weft, QUIC, TLS e HTTP possuem caminhos abertos distintos; uma única porcentagem de aprovação do framework ocultaria essas diferenças. Use os limites de listener e desligamento acima ao avaliar os exemplos desta página.

## Rede no interpretador de Nível 0 {#tier-0-interpreter-networking}

O interpretador implementa `__tcp_*_raw` e `__udp_*_raw` com soquetes do sistema operacional armazenados em um registro de descritores sintéticos local à thread. Um script pode vincular uma porta e atender tráfego por meio desses intrínsecos:

```verum
mount core.intrinsics.runtime.os.{
    __tcp_listen_raw, __tcp_accept_raw,
    __tcp_recv_raw, __tcp_send_raw, __tcp_close_raw,
};

fn main() {
    let listen_fd = __tcp_listen_raw(7878);
    let conn_fd   = __tcp_accept_raw(listen_fd);
    let req       = __tcp_recv_raw(conn_fd, 4096);
    let _         = __tcp_send_raw(conn_fd, "HTTP/1.0 200 OK\r\n\r\nhello");
    __tcp_close_raw(conn_fd);
    __tcp_close_raw(listen_fd);
}
```

A pilha completa do Weft — passando por `core/net/tcp.vr` e pela camada assíncrona do motor de E/S — executa por meio de compilação AOT; a emulação de chamadas de sistema no Nível 0 (`accept4`, `read`, `write` via `syscall_raw`) não está disponível.

## Documentação relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Handler e extratores FromRequest](./handler)
- [Roteador](./router)
- [`stdlib/net/quic/`](/pt-br/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/pt-br/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/pt-br/docs/stdlib/http2)
- [`stdlib/net/http3/`](/pt-br/docs/stdlib/net/http3/)
