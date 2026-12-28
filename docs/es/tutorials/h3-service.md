---
sidebar_position: 5
title: Construir un servicio HTTP/3 verificado
description: "Recorrido completo — configuración de certificados TLS 1.3, enlace del servidor QUIC, manejo de peticiones, streaming y observabilidad — sobre la pila Weft y HTTP/3 en Verum puro."
locale: "es"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/es/docs/tutorials/h3-service"
---

# Construir un servicio HTTP/3 verificado {#build-a-verified-http-3-service}

:::note{title="Cobertura de transporte"}
El servidor acepta flujos QUIC cifrados en su socket UDP. Un cliente que confíe en el certificado puede negociar `h3`, enviar múltiples peticiones y recibir una respuesta en cada flujo de petición.
:::

**Tiempo: 75 minutos. Requisitos previos: [Hola, Mundo](/es/docs/getting-started/hello-world),
[Receta de servidor HTTP/3](/es/docs/cookbook/h3-server), [Patrones de refinamiento](/es/docs/cookbook/refinements).**

Construiremos `tickr`, un servicio HTTP/3 compacto con puntos de conexión de
estado y métricas de Prometheus, además de un punto de conexión de suscripción
validado. En el camino vamos a:

- Generar un certificado TLS 1.3 Ed25519 autofirmado y configurar `ServerOptions`.
- Enlazar `H3Server` e implementar `H3Handler` sobre `H3Request` y `H3Response`.
- Modelar temas de suscripción como tipos de refinamiento (no cadenas sin validar).
- Implementar cuerpos de respuesta en flujo (*streaming*) con `H3StreamingResponse`,
  `H3StreamWriter` y `H3DataSink`.
- Exponer métricas de Prometheus con `WeftMetricsRegistry` y `MetricsLayer`,
  y conectar aplicaciones Weft a HTTP/3 mediante `WeftH3Server`.

Toda la pila es Verum puro — sin biblioteca TLS ni QUIC externa.
Cada byte en el cable fluye a través de `core.net.tls13.handshake`,
`core.net.quic.frame` y `core.net.h3.qpack`, respaldados por los teoremas de
verificación V1–V10.

## Inicio rápido {#quick-start}

Ejercita el manejador de rutas HTTP/3 puro de `tickr` y el tipo de dominio refinado `TopicName` sin conexión antes de conectar sockets TLS y UDP:

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

## 1. Estructura inicial {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

La biblioteca estándar `core` está integrada en la cadena de herramientas (`verum new` también escribe `stdlib = "0.1"` bajo `[dependencies]` de forma predeterminada para fijar la versión en el manifiesto, pero los módulos `core.*` se resuelven automáticamente sin añadir dependencias adicionales).

## 2. Certificado autofirmado {#2-self-signed-certificate}

Genera un certificado TLS 1.3 y clave privada firmados con Ed25519 — el
algoritmo de firma predeterminado preferido por el saludo TLS 1.3 de Verum
(`core.net.tls13`):

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Esto crea `tls/cert.pem` (una cadena de un solo certificado) y
`tls/key.pem` (una clave privada Ed25519). Verifica con
`openssl x509 -in tls/cert.pem -noout -text` — el algoritmo de firma
indica `ED25519` y aparecen ambos SAN. Para despliegues en producción,
aprovisiona certificados firmados por una CA (por ejemplo, mediante un cliente
ACME externo) y carga la cadena PEM con
`core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Tipos del dominio {#3-domain-types}

Las suscripciones se dirigen mediante un nombre de tema. Los temas deben ser
identificadores ASCII en minúsculas de 1 a 64 bytes — modélalo como un tipo de
refinamiento para que las cadenas inválidas se rechacen en la frontera:

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

Una vez construido un `TopicName`, los manejadores aguas abajo no necesitan
volver a validarlo — el refinamiento viaja con el tipo.

## 4. Estructura del servidor {#4-server-scaffold}

Construye `ServerOptions` con una cadena de certificados DER con la hoja
primero (cargada mediante `Certificate.from_pem_chain` y convertida con
`.der_bytes()`) y un `Heap<dyn CertSigner>` que firme la transcripción del
saludo TLS 1.3. Con esas opciones, `H3Server.bind` abre el socket UDP:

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

## 5. Manejo de peticiones {#5-request-handling}

Se puede pasar una función de retorno síncrona `fn(H3Request) -> H3Response` a
`server.run`. Para manejadores asíncronos, implementa `H3Handler.serve` y
pasa un `Heap<dyn H3Handler>` a `server.run_with`.

`H3Request` mantiene privados sus campos y transfiere la propiedad mediante
`req.into_parts()` (o toma prestada la carga útil mediante `req.body_bytes()`).
`H3Response` expone `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)` y `.with_header(name: Text, value: Text)`
encadenable:

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. Respuestas en flujo (*streaming*) {#6-streaming-responses}

:::caution{title="H3Handler.serve con búfer frente a H3StreamingResponse en flujo"}
`H3Handler.serve` devuelve un `H3Response` almacenado en búfer, que posee su
cuerpo completo como `List<Byte>`. Los cuerpos de larga duración o fragmentados
—como los Server-Sent Events o las descargas grandes— utilizan
`H3StreamingResponse`, `H3StreamWriter` y `H3DataSink` de
`core.net.h3.streaming`. El módulo también incluye `BytesWriter` (que envuelve
un `List<Byte>` en propiedad) y `CallbackWriter` (que extrae fragmentos de una
función de retorno `fn() -> Maybe<List<Byte>> + Send`).
:::

Implementa `H3StreamWriter` para emitir eventos SSE hacia un `H3DataSink` con
contrapresión de control de flujo:

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. Contrapresión {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` devuelve un escritor
(`H3DataSink`) y un identificador de transporte (`H3DataDrain`) que comparten
una ventana de bytes. El escritor acepta un *slice* prestado con `write`, texto
UTF-8 con `write_text` o una lista de bytes en propiedad con `write_chunk`.
Cuando una entrada supera el crédito disponible, el escritor encola un prefijo y
espera crédito adicional.

El transporte llama a `take_pending()` para drenar los bytes encolados en orden.
Tras escribirlos en el flujo QUIC, devuelve crédito con `acknowledge(count)`.
Cancelar el drenador o su `CancellationToken` hace que un escritor en espera
devuelva `Result.Err(H3Error.StreamCancelled)`.

El adaptador HTTP/3 de Weft utiliza esta ventana mientras emite respuestas en
flujo, luego emite las cabeceras finales (*trailers*) y cierra el flujo una vez
que el escritor devuelve `Result.Ok(())`.

## 8. Observabilidad e integración con Weft {#8-observability-and-weft-integration}

Las métricas se recopilan a través de `core.net.weft.metrics`:
`WeftMetricsRegistry` rastrea contadores con nombre (`counter`) e histogramas de
latencia en milisegundos (`histogram`), renderiza la exposición de texto de
Prometheus mediante `render_prometheus()` y expone instantáneas deterministas
mediante `counter_snapshot()` y `histogram_snapshot()`.

Al servir un `Handler` o `Router` de Weft sobre HTTP/3, envuélvelo en
`MetricsLayer` y móntalo en `WeftH3Server` (`core.net.weft.h3`):

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

Las trazas a nivel de cable se distribuyen a través de `core.tracing` — el
procesamiento de paquetes QUIC, los vuelos de saludo TLS y las actualizaciones de
la tabla QPACK emiten tramos (*spans*) sin instrumentación adicional dentro del
código del manejador.

## 9. Probarlo {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# En otra terminal — usando curl con HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

La opción `--http3-only` fuerza la ruta QUIC + HTTP/3. Cada byte en el cable
fluye a través de los módulos TLS 1.3, QUIC y QPACK en Verum puro, que cumplen
con los vectores de prueba del Apéndice A de la RFC 9001 para interoperar con
clientes HTTP/3 estándar.

## 10. Qué está verificado y qué no {#10-what-s-verified-what-isn-t}

Invariantes de protocolo respaldadas por cobertura de teoremas:

| Teorema | Qué demuestra |
|---------|----------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` para etiquetas distintas |
| V2 | El contador de generación KeyUpdate es monótono, brecha del par ≤ 1 |
| V3 | `AckRanges.insert(pn)` preserva no solapamiento + orden descendente |
| V4 | En el espacio PN siempre se cumple `next_pn > largest_acked` |
| V5 | Invariante de NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Conteo de CID activos ≤ `active_connection_id_limit` |
| V7 | Presupuesto anti-amplificación ≤ 3× bytes recibidos |
| V8 | El número de secuencia `seq` del registro AEAD es estrictamente monótono por dirección |
| V9 | Límites de parámetros de transporte (RFC 9000 §18.2) |
| V10 | Validación de cadena X.509: no vacía + aristas de firma completas |

Lo que sigues asumiendo como autor de la aplicación:

- Validación de esquemas de tema y carga útil (los tipos de refinamiento ayudan, y
  tú defines los predicados).
- Autorización (inyecta `using [Auth]` desde `core.context.standard` o
  aplica comprobaciones de acceso en tu manejador o middleware).
- Semántica de almacenamiento si persistes el estado de las suscripciones.

## Véase también {#see-also}

- [Recetas de servidor HTTP/3](/es/docs/cookbook/h3-server) — versión más concisa
  de este ejemplo.
- [Paquetes QUIC](/es/docs/stdlib/net/quic/packets) — el formato de cable
  al que se ajusta cada byte emitido.
- [Saludo TLS 1.3](/es/docs/stdlib/net/tls/handshake) — lo que se ejecuta en
  el primer vuelo.
- [Verificación → reflexión de refinamientos](/es/docs/verification/refinement-reflection)
  — cómo se comprueban los teoremas anteriores.
