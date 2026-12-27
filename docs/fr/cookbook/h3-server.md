---
title: "Serveur HTTP/3"
description: "Lier un point de terminaison UDP, composer des routeurs et middlewares Weft, diffuser des réponses en flux continu, gérer le server push et exporter des métriques sur HTTP/3."
locale: "fr"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/fr/docs/cookbook/h3-server"
---

# Serveur HTTP/3 {#http-3-server}

Verum expose les couches serveur HTTP/3 à trois niveaux d'abstraction :

- **`core.net.h3.server.H3Server`** — écouteur HTTP/3 direct sur UDP + TLS 1.3 acceptant un callback synchrone (`run`) ou un `H3Handler` asynchrone (`run_with`).
- **`core.net.weft.h3.WeftH3Server`** (et **`core.net.weft.http3.Http3WeftServer`**) — intègre HTTP/3 avec `Router`, `Handler` et la pile de middlewares `ServiceBuilder` de Weft.
- **`core.net.http3.server.Http3Server`** — API à poignées de requête (`Http3RequestHandle`) pour la diffusion incrémentale d'en-têtes, de trames `DATA` et de trailers au-dessus de `QuicListener`.

Les constantes de trames filaires et les identifiants `SETTINGS` résident dans `core.net.h3.frame`, et `core.net.http3.error.Http3ErrorCode` est un réexport direct de `core.net.h3.error.H3ErrorCode`.

## Démarrage rapide {#quick-start}

Construisez un indice de priorité RFC 9218 `H3Priority` et une `H3Response`,
sérialisez ses champs d'en-tête et effectuez un aller-retour avec
`parse_response_from_fields` :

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

## Choisir un serveur HTTP/3 {#choosing-an-http3-server}

| API serveur | Module | Forme du gestionnaire | Intergiciels et routage | Contrôle du streaming | Idéal pour |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | Synchrone `fn(H3Request) -> H3Response` (`run`) ou asynchrone `Heap<dyn H3Handler>` (`run_with`) | Gestionnaire direct (sans routeur) | Tampons complets de requête/réponse | Points de terminaison HTTP/3 UDP + TLS 1.3 minimaux et benchmarks |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | `Router` + `Handler` asynchrones Weft | Couches complètes `ServiceBuilder` (limitation de débit, délai d’expiration, traçage, métriques, SPIFFE) | Délégué via les réponses Weft | Services en production partageant routeurs et middlewares entre HTTP/1.1, HTTP/2 et HTTP/3 |
| `Http3Server` | `core.net.http3.server` | `Http3RequestHandle` explicite sur `QuicListener` | Manuel | En-têtes incrémentaux, morceaux DATA et trailers | Téléversements/téléchargements en continu, mandataires et protocoles personnalisés au niveau des trames |

## Lier un point de terminaison UDP {#bind-a-udp-endpoint}

Fournissez une chaîne de certificats DER commençant par la feuille (`List<List<Byte>>`) et un `Heap<dyn CertSigner>` propriétaire à `ServerOptions.from_cert`. Les constructeurs optionnels incluent `.with_alpn(alpn)`, `.with_settings(settings)` et `.with_idle_timeout(duration)`. La liaison (`bind`) ouvre le socket UDP ; passer le port `0` demande un port éphémère au système d'exploitation.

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

## Servir les requêtes directement avec `H3Server` {#serve-requests-directly-with-h3server}

Passez un callback synchrone `fn(H3Request) -> H3Response` à `server.run(...)` lorsque les requêtes peuvent recevoir une réponse sans attendre d'E/S. Chaque réponse revient sur son flux de requête. `H3Response` fournit `H3Response.ok(body)`, `H3Response.status(code)`, `.with_header(name, value)` et `.to_field_list()`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

Après la liaison, appelez `server.run(echo).await?` sur le `H3Server` mutable. Les requêtes concurrentes s'exécutent sur des flux bidirectionnels indépendants.

Pour un travail asynchrone, implémentez `H3Handler` et passez un `Heap<dyn H3Handler>` encapsulé à `server.run_with(...)`. Le serveur partage le gestionnaire entre les tâches de pépinière par requête et envoie chaque `H3Response` retournée sur son flux d'origine :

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

## Routeur et middlewares avec Weft {#router-and-middleware-with-weft}

`H3Server.run` attend une fonction synchrone `fn(H3Request) -> H3Response`, alors que `Router` de Weft implémente le protocole asynchrone `Handler` (`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`). Pour servir un `Router` Weft et une pile de middlewares sur HTTP/3, utilisez `WeftH3Config` et `WeftH3Server` depuis `core.net.weft.h3`.

Composez des middlewares autour de `Router` avec `ServiceBuilder` et `Layer` (`core.net.weft.service`). La bibliothèque standard fournit des couches prêtes pour la production incluant :

- **Contre-pression (`core.net.weft.backpressure`)** : `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Concurrence adaptative (`core.net.weft.adaptive`)** : `AdaptiveConcurrencyLayer`
- **Délais d'expiration (`core.net.weft.timeout`)** : `TimeoutLayer`
- **Observabilité (`core.net.weft.tracing`, `core.net.weft.metrics`)** : `TracingLayer`, `MetricsLayer`
- **Sécurité et passerelles (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)** : `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Résilience de mandataire (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)** : `CircuitBreakerLayer`, `RetryLayer`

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

Si vous détenez déjà un `Certificate` et une `PrivateKey` analysés (`core.security.x509.credential`) plutôt qu'un `CertSigner` personnalisé, vous pouvez de manière équivalente lier `core.net.weft.http3.Http3WeftServer` avec `WeftQuicConfig.server(cert, key)`. Si vous pilotez `H3Server.run_with` directement, `WeftH3RequestHandler.new(app, max_concurrent, token)` adapte tout `Handler` Weft vers `H3Handler`.

## Réponses en flux continu {#streaming-responses}

`H3Response` tamponné transporte sa charge utile complète sous forme de `List<Byte>`. Pour les événements envoyés par le serveur (SSE), les gros téléchargements ou les encodeurs fragmentés dont le corps complet n'est pas matérialisé à l'avance, Verum fournit deux API de flux continu complémentaires.

### `H3StreamWriter` et `H3StreamingResponse` avec contrôle de flux {#flow-controlled-h3streamwriter-and-h3streamingresponse}

Implémentez `core.net.h3.streaming.H3StreamWriter` (`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`), enveloppez l'écrivain dans `H3StreamingResponse.ok(...)` ou `H3StreamingResponse.status(code, ...)` et transmettez-le à `core.net.weft.http3.emit_streaming_response` avec un `Http3RequestHandle`.

`H3DataSink` respecte le crédit de contrôle de flux du canal et expose `write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)` et `finish()`. Lorsque le pair envoie `STOP_SENDING` ou que le jeton d'annulation se déclenche, `write` / `write_text` renvoie `Result.Err(H3Error.StreamCancelled)`. Les adaptateurs intégrés `BytesWriter.new(bytes)` et `CallbackWriter` couvrent les tampons à émission unique et les callbacks de style générateur.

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

### Trames incrémentales directes avec `Http3Server` et `Http3RequestHandle` {#direct-incremental-frames-with-http3server-and-http3requesthandle}

Lorsque vous souhaitez un contrôle direct sur les en-têtes, les morceaux `DATA` et les trames `HEADERS` finales (trailers, RFC 9114 §4.4), acceptez les requêtes depuis `core.net.http3.server.Http3Server` et écrivez dans `Http3RequestHandle` :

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

L'appel à `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` interrompt les deux directions du flux de requête avec un code d'erreur RFC 9114.

## Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

Les budgets de server push sont suivis par connexion par `core.net.h3.push.PushEmitter`. L'émetteur applique l'octroi cumulatif `MAX_PUSH_ID` du client, enregistre les trames `CANCEL_PUSH` du client et respecte les limites `GOAWAY` du client :

- `PushEmitter.new()` démarre sans **aucun octroi** (`limit_inclusive: Maybe.None`). Selon RFC 9114 §7.2.7, le push est désactivé lorsque le client n'a pas envoyé `MAX_PUSH_ID` ; appeler `reserve(...)` renvoie `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`.
- Recevoir `MAX_PUSH_ID = 0` du client **autorise l'identifiant de push `0`** (la limite est inclusive). Appelez `emitter.grant(limit)` chaque fois qu'une trame `MAX_PUSH_ID` arrive sur le flux de contrôle.
- Encodez les en-têtes de requête promis avec `core.net.h3.qpack.encode_field_section`, puis appelez `emitter.reserve(encoded_headers)` pour allouer le prochain `push_id` et construire la `H3Frame.PushPromiseFrame` (`reservation.id()` et `reservation.into_frame()`).
- Enregistrez les annulations du client avec `emitter.mark_cancelled(push_id)` (interrogeable via `emitter.is_cancelled(push_id)`) et les bornes `GOAWAY` du client avec `emitter.mark_client_goneaway(max_push_id)`.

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

    // 1. Octets filaires pour la trame PUSH_PROMISE sur le flux de requête d'origine.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Préfixe de type de flux (0x01 + varint push_id) pour le flux de push unidirectionnel.
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Vérifiez `!emitter.is_cancelled(push_id)` avant de transmettre le corps de réponse poussé sur le flux de push unidirectionnel, et transmettez les trames `PUSH_PROMISE` sur le flux de requête d'origine avant les trames `DATA` de réponse qui font référence à la ressource poussée.

## Arrêter l'écouteur {#stop-the-listener}

- **`H3Server` direct** : une tâche peut détenir le serveur et attendre `run` ou `run_with`. Annuler la pépinière englobante détruit la tâche et son écouteur, libérant ainsi le port UDP pour une autre liaison. Un `H3Server` inactif et détenu peut être fermé explicitement avec `server.close().await`.
- **`WeftH3Server`** : appelez `server.shutdown()` (ou annulez le jeton renvoyé par `server.shutdown_token()`). Les requêtes ultérieures reçoivent HTTP `503 Service Unavailable`, tandis que `serve()` attend jusqu'à 30 secondes pour laisser les requêtes déjà admises se terminer.

## Observabilité {#observability}

Les métriques de la couche HTTP et du transport QUIC sont exportées séparément :

- **Compteurs de requêtes et histogrammes de latence HTTP** proviennent de `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — enveloppez votre `Router` avec `MetricsLayer` et servez `registry.render_prometheus()` depuis une route `/metrics`.
- **Compteurs et jauges du transport QUIC** résident dans `core.net.quic.stats.{EndpointStats, QuicStats}` et se rendent au format d'exposition texte Prometheus via `core.net.quic.stats_prometheus.{render_endpoint, render_connection}`.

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

## Voir aussi {#see-also}

- [Trames HTTP/3](/fr/docs/stdlib/net/http3/frames) — cadrage filaire et constantes `SETTINGS`.
- [Server push](/fr/docs/stdlib/net/http3/server-push) — cycle de vie de `push_id` et règles RFC 9114.
- [Client HTTP/3](/fr/docs/cookbook/h3-client) — émettre des requêtes HTTP/3 sur QUIC.
- [Serveur QUIC](/fr/docs/cookbook/quic-server) — la couche de transport sous-jacente.
- [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) — routeur, gestionnaires et pile de middlewares.
