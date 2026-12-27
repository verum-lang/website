---
title: "Servidor HTTP/3"
description: "Vincule um endpoint UDP, componha roteadores e middlewares Weft, transmita respostas em streaming, gerencie server push e exporte métricas sobre HTTP/3."
locale: "pt-br"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/pt-br/docs/cookbook/h3-server"
---

# Servidor HTTP/3 {#http-3-server}

O Verum expõe camadas de servidor HTTP/3 em três níveis de abstração:

- **`core.net.h3.server.H3Server`** — ouvinte direto UDP + TLS 1.3 HTTP/3 que aceita um callback síncrono (`run`) ou um `H3Handler` assíncrono (`run_with`).
- **`core.net.weft.h3.WeftH3Server`** (e **`core.net.weft.http3.Http3WeftServer`**) — integra HTTP/3 com a pilha de `Router`, `Handler` e middleware `ServiceBuilder` do Weft.
- **`core.net.http3.server.Http3Server`** — API baseada em identificador de requisição (`Http3RequestHandle`) para streaming incremental de cabeçalhos, quadros `DATA` e trailers sobre `QuicListener`.

Constantes de quadro wire e identificadores `SETTINGS` residem em
`core.net.h3.frame`, e `core.net.http3.error.Http3ErrorCode` é uma
reexportação direta de `core.net.h3.error.H3ErrorCode`.

## Início rápido {#quick-start}

Construa uma dica `H3Priority` da RFC 9218 e uma `H3Response`, serialize seus
campos de cabeçalho e faça a ida e volta com `parse_response_from_fields`:

```verum
mount core.net.h3.priority.{H3Priority};
mount core.net.h3.request.{H3Response, parse_response_from_fields};

fn main() {
    let prio = H3Priority.new(3_u8, true);
    assert_eq(prio.urgency(), 3_u8);
    assert(prio.is_incremental());

    let resp = H3Response.status(200_u16)
        .with_header("content-type", "application/json");
    let fields = resp.to_field_list();
    let parsed = parse_response_from_fields(&fields, List.new()).unwrap();
    assert_eq(parsed.status, 200_u16);
    print(f"h3-server ok: status={parsed.status}, urgency={prio.urgency()}");
}
```

## Escolhendo um servidor HTTP/3 {#choosing-an-http3-server}

| API do servidor | Módulo | Formato do handler | Middleware e roteamento | Controle de streaming | Melhor para |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | Síncrono `fn(H3Request) -> H3Response` (`run`) ou assíncrono `Heap<dyn H3Handler>` (`run_with`) | Handler direto (sem roteador) | Buffers completos de requisição/resposta | Endpoints HTTP/3 mínimos em UDP + TLS 1.3 e benchmarks |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | Assíncrono `Router` + `Handler` do Weft | Camadas completas de `ServiceBuilder` (limitação de taxa, timeout, tracing, métricas, SPIFFE) | Delegado por meio das respostas do Weft | Serviços em produção compartilhando roteadores/middleware entre HTTP/1.1, HTTP/2 e HTTP/3 |
| `Http3Server` | `core.net.http3.server` | `Http3RequestHandle` explícito sobre `QuicListener` | Manual | Cabeçalhos incrementais, blocos `DATA` e trailers | Uploads/downloads em streaming, proxies e protocolos personalizados em nível de quadro |

## Vincular um endpoint UDP {#bind-a-udp-endpoint}

Forneça uma cadeia de certificados DER começando pela folha
(`List<List<Byte>>`) e um `Heap<dyn CertSigner>` proprietário para
`ServerOptions.from_cert`. Construtores opcionais incluem `.with_alpn(alpn)`,
`.with_settings(settings)` e `.with_idle_timeout(duration)`. A vinculação
abre o socket UDP; passar a porta `0` solicita ao sistema operacional uma
porta efêmera.

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## Servir requisições diretamente com `H3Server` {#serve-requests-directly-with-h3server}

Passe um callback síncrono `fn(H3Request) -> H3Response` para
`server.run(...)` quando as requisições puderem ser respondidas sem
aguardar E/S. Cada resposta retorna em seu próprio stream de requisição.
`H3Response` fornece `H3Response.ok(body)`, `H3Response.status(code)`,
`.with_header(name, value)` e `.to_field_list()`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

Após a vinculação, chame `server.run(echo).await?` no `H3Server` mutável.
Requisições concorrentes executam em streams bidirecionais independentes.

Para trabalho assíncrono, implemente `H3Handler` e passe um
`Heap<dyn H3Handler>` encaixotado para `server.run_with(...)`. O servidor
compartilha o manipulador entre tarefas de requisição na nursery e envia
cada `H3Response` retornado em seu stream de origem:

```verum
mount core.net.h3.{H3Request, H3Response};
mount core.net.h3.server.{H3Handler, H3Server, H3ServerError, ServerOptions};

type HealthHandler is {};

implement H3Handler for HealthHandler {
    async fn serve(&self, request: H3Request) -> H3Response {
        let (_, _, _, path, _, _) = request.into_parts();
        if path == "/health" {
            H3Response.ok("ok\n".into_bytes())
                .with_header("content-type", "text/plain; charset=utf-8")
        } else {
            H3Response.status(404_u16)
        }
    }
}

async fn run_async_h3(options: ServerOptions) -> Result<(), H3ServerError> {
    let addr: Text = "0.0.0.0:4433";
    let mut server = H3Server.bind(&addr, options).await?;
    let handler: Heap<dyn H3Handler> = Heap.new(HealthHandler {}) as Heap<dyn H3Handler>;
    server.run_with(handler).await
}
```

## Roteador e middleware com Weft {#router-and-middleware-with-weft}

`H3Server.run` espera um `fn(H3Request) -> H3Response` síncrono, enquanto o
`Router` do Weft implementa o protocolo assíncrono `Handler`
(`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`).
Para servir um `Router` e uma pilha de middleware do Weft sobre HTTP/3, use
`WeftH3Config` e `WeftH3Server` de `core.net.weft.h3`.

Componha middlewares ao redor de `Router` com `ServiceBuilder` e `Layer`
(`core.net.weft.service`). A biblioteca padrão distribui camadas de
produção incluindo:

- **Contrapressão (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Concorrência adaptativa (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **Timeouts (`core.net.weft.timeout`)**: `TimeoutLayer`
- **Observabilidade (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **Segurança e gateways (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Resiliência de proxy (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

```verum
mount core.collections.list.{List};
mount core.time.duration.{Duration};
mount core.net.http.{Response};
mount core.net.tls13.handshake.server_sm.{CertSigner};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.router.{Router};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};

type UserGetHandler is {};

implement Handler for UserGetHandler {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let id = req.path_param(&"id")
            .ok_or(WeftError.BadRequest("missing id"))?;
        Result.Ok(resp_text(f"user {id}\n"))
    }
}

async fn serve_weft_h3(
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("ok\n"))))
        .get("/users/:id", UserGetHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let app = ServiceBuilder.new(router)
        .layer(&TimeoutLayer.secs(10))
        .layer(&ConcurrencyLimitLayer.new(512))
        .layer(&RateLimitLayer.new(2_000, 200))
        .layer(&TracingLayer.named("orders-h3"))
        .layer(&metrics_layer)
        .build();

    let config = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(4_096)
        .with_idle_timeout(Duration.from_secs(30));

    let addr: Text = "0.0.0.0:4433";
    let server = WeftH3Server.bind(&addr, app, config).await?;
    server.serve().await
}
```

Se você já detém um `Certificate` e uma `PrivateKey` analisados
(`core.security.x509.credential`) em vez de um `CertSigner` personalizado,
pode equivalentemente vincular `core.net.weft.http3.Http3WeftServer` com
`WeftQuicConfig.server(cert, key)`. Se estiver conduzindo `H3Server.run_with`
diretamente, `WeftH3RequestHandler.new(app, max_concurrent, token)` adapta
qualquer `Handler` do Weft para `H3Handler`.

## Respostas em streaming {#streaming-responses}

Um `H3Response` em buffer carrega sua carga útil completa como uma
`List<Byte>`. Para Server-Sent Events, downloads grandes ou codificadores em
partes nos quais o corpo completo não é materializado antecipadamente, o
Verum oferece duas APIs complementares de streaming.

### `H3StreamWriter` e `H3StreamingResponse` com controle de fluxo {#flow-controlled-h3streamwriter-and-h3streamingresponse}

Implemente `core.net.h3.streaming.H3StreamWriter`
(`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`),
envolva o escritor em `H3StreamingResponse.ok(...)` ou
`H3StreamingResponse.status(code, ...)` e entregue-o a
`core.net.weft.http3.emit_streaming_response` junto a um
`Http3RequestHandle`.

`H3DataSink` respeita o crédito de controle de fluxo do stream e expõe
`write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)` e
`finish()`. Quando o par envia `STOP_SENDING` ou o token de cancelamento
dispara, `write` / `write_text` retorna
`Result.Err(H3Error.StreamCancelled)`. Os adaptadores embutidos
`BytesWriter.new(bytes)` e `CallbackWriter` cobrem buffers de uso único e
callbacks em estilo gerador.

```verum
mount core.async.cancellation.{CancellationToken};
mount core.async.timer.{sleep_ms};
mount core.net.h3.error.{H3Error};
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount core.net.http3.error.{Http3Error};
mount core.net.http3.server.{Http3RequestHandle};
mount core.net.weft.http3.{emit_streaming_response};

type SseTickWriter is {
    ticks: Int,
};

implement H3StreamWriter for SseTickWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        let mut i: Int = 0;
        while i < self.ticks {
            let event = f"data: tick {i}\n\n";
            sink.write_text(&event).await?;
            sleep_ms(1_000).await;
            i = i + 1;
        }
        Result.Ok(())
    }
}

async fn stream_sse(
    handle: Http3RequestHandle,
    cancel: CancellationToken,
) -> Result<(), Http3Error> {
    let writer: Heap<dyn H3StreamWriter> =
        Heap.new(SseTickWriter { ticks: 100 }) as Heap<dyn H3StreamWriter>;
    let response = H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache");
    emit_streaming_response(handle, response, cancel).await
}
```

### Quadros incrementais diretos com `Http3Server` e `Http3RequestHandle` {#direct-incremental-frames-with-http3server-and-http3requesthandle}

Quando quiser controle direto sobre cabeçalhos, fragmentos `DATA` e
quadros finais `HEADERS` (RFC 9114 §4.4), aceite requisições de
`core.net.http3.server.Http3Server` e escreva em `Http3RequestHandle`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.http.{StatusCode};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.error.{Http3Error, Http3ErrorCode};
mount core.net.http3.server.{Http3Request, Http3RequestHandle, Http3Server};
mount core.net.quic.{QuicConfig};

async fn serve_streaming_chunks(local: &SocketAddr, config: QuicConfig) -> Result<(), Http3Error> {
    let server = Http3Server.bind(local, config).await?;
    loop {
        let (req, handle) = server.accept().await?;
        if req.path == "/stream" {
            let headers: List<HeaderField> = [
                HeaderField.new("content-type", "text/plain; charset=utf-8"),
            ];
            handle.send_response_headers(StatusCode.ok(), &headers).await?;
            handle.write_body("chunk 1\n".as_bytes()).await?;
            handle.write_body("chunk 2\n".as_bytes()).await?;
            let trailers: List<HeaderField> = [
                HeaderField.new("x-checksum", "ok"),
            ];
            handle.write_trailers(&trailers).await?;
            handle.finish().await?;
        } else {
            let empty: List<HeaderField> = [];
            handle.send_response_headers(StatusCode.not_found(), &empty).await?;
            handle.finish().await?;
        }
    }
}
```

Chamar `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` aborta
ambas as direções do stream de requisição com um código de erro RFC 9114.

## Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

Os orçamentos de server push são rastreados por conexão por
`core.net.h3.push.PushEmitter`. O emissor impõe a concessão cumulativa
`MAX_PUSH_ID` do cliente, registra quadros `CANCEL_PUSH` do cliente e
respeita os limites de `GOAWAY` do cliente:

- `PushEmitter.new()` inicia **sem concessão** (`limit_inclusive: Maybe.None`). Conforme a RFC 9114 §7.2.7, o push fica desabilitado quando o cliente não enviou `MAX_PUSH_ID`; chamar `reserve(...)` retorna `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`.
- Receber `MAX_PUSH_ID = 0` do cliente **permite o push ID `0`** (o limite é inclusivo). Chame `emitter.grant(limit)` sempre que um quadro `MAX_PUSH_ID` chegar no stream de controle.
- Codifique os cabeçalhos da requisição prometida com `core.net.h3.qpack.encode_field_section` e então chame `emitter.reserve(encoded_headers)` para alocar o próximo `push_id` e construir o `H3Frame.PushPromiseFrame` (`reservation.id()` e `reservation.into_frame()`).
- Registre cancelamentos do cliente com `emitter.mark_cancelled(push_id)` (consultável via `emitter.is_cancelled(push_id)`) e fronteiras `GOAWAY` do cliente com `emitter.mark_client_goneaway(max_push_id)`.

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{encode_frame, encode_stream_type, UniStreamType};
mount core.net.h3.push.{PushEmitter, PushError, PushReservation};
mount core.net.h3.qpack.{QpackHeaderField, encode_field_section};

fn reserve_stylesheet_push(
    emitter: &mut PushEmitter,
    authority: Text,
) -> Result<(UInt64, List<Byte>, List<Byte>), PushError> {
    let promised_fields: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method",    value: "GET" },
        QpackHeaderField { name: ":scheme",    value: "https" },
        QpackHeaderField { name: ":authority", value: authority },
        QpackHeaderField { name: ":path",      value: "/style.css" },
    ];
    let encoded_headers = encode_field_section(&promised_fields);
    let reservation: PushReservation = emitter.reserve(encoded_headers)?;
    let push_id = reservation.id();

    // 1. Bytes de fio para o quadro PUSH_PROMISE no stream de requisição de origem.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Prefixo de tipo de stream (0x01 + varint push_id) para o stream unidirecional de push.
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Verifique `!emitter.is_cancelled(push_id)` antes de transmitir o corpo da
resposta em push no stream unidirecional de push e transmita quadros
`PUSH_PROMISE` no stream de requisição de origem antes dos quadros `DATA`
da resposta que referenciam o recurso enviado por push.

## Parar o listener {#stop-the-listener}

- **`H3Server` direto**: Uma tarefa pode deter a posse do servidor e aguardar `run` ou `run_with`. Cancelar a nursery envolvente descarta a tarefa e seu ouvinte, liberando a porta UDP para outra vinculação. Um `H3Server` ocioso e de propriedade exclusiva pode ser fechado explicitamente com `server.close().await`.
- **`WeftH3Server`**: Chame `server.shutdown()` (ou cancele o token retornado por `server.shutdown_token()`). Requisições subsequentes recebem HTTP `503 Service Unavailable`, enquanto `serve()` aguarda até 30 segundos para drenar requisições já admitidas.

## Observabilidade {#observability}

Métricas da camada HTTP e do transporte QUIC são exportadas separadamente:

- **Contadores de requisições HTTP e histogramas de latência** vêm de `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — envolva seu `Router` com `MetricsLayer` e sirva `registry.render_prometheus()` a partir de uma rota `/metrics`.
- **Contadores e medidores do transporte QUIC** vivem em `core.net.quic.stats.{EndpointStats, QuicStats}` e renderizam para exposição de texto Prometheus via `core.net.quic.stats_prometheus.{render_endpoint, render_connection}`.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};
mount core.net.weft.metrics.{WeftMetricsRegistry};

fn render_all_metrics(http_reg: &WeftMetricsRegistry, quic: &EndpointStats) -> Text {
    let http_prom = http_reg.render_prometheus();
    let quic_prom = render_endpoint(quic);
    f"{http_prom}\n{quic_prom}"
}
```

## Veja também {#see-also}

- [Quadros HTTP/3](/pt-br/docs/stdlib/net/http3/frames) — enquadramento de fio e constantes `SETTINGS`.
- [Server push](/pt-br/docs/stdlib/net/http3/server-push) — ciclo de vida de `push_id` e regras da RFC 9114.
- [Cliente HTTP/3](/pt-br/docs/cookbook/h3-client) — emitindo requisições HTTP/3 sobre QUIC.
- [Servidor QUIC](/pt-br/docs/cookbook/quic-server) — a camada de transporte abaixo.
- [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) — roteador, manipuladores e pilha de middleware.
