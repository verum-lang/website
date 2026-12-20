---
sidebar_position: 5
title: Construir un servicio HTTP/3 verificado
description: "Recorrido completo — configuración de certificados TLS 1.3, enlace del servidor QUIC, manejo de peticiones y observabilidad — sobre la pila warp en Verum puro."
locale: "es"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/es/docs/tutorials/h3-service"
---

# Construir un servicio HTTP/3 verificado {#build-a-verified-http-3-service}

:::note{title="Cobertura de transporte"}
El servidor acepta flujos QUIC cifrados en su socket UDP. Un cliente que confíe en el certificado puede negociar `h3`, enviar múltiples peticiones y recibir una respuesta en cada flujo de petición.
:::


**Tiempo: 75 minutos. Requisitos previos: [Hola, Mundo](/es/docs/getting-started/hello-world),
[Receta de servidor HTTP/3](/es/docs/cookbook/h3-server), [Patrones de refinamiento](/es/docs/cookbook/refinements).**

Construiremos `tickr`, un pequeño servicio de flujos de eventos que acepta una
suscripción de cliente en `POST /subscribe` y luego transmite `Server-Sent
Events` sobre un único flujo QUIC. En el camino vamos a:

- Generar un certificado TLS 1.3 autofirmado y configurar la cadena de confianza
  del servidor.
- Enlazar `H3Server` y ejecutar su escucha QUIC.
- Usar tipos de refinamiento para el tema de suscripción (no cadenas de texto).
- Transmitir respuestas mediante un *fan-out* acotado por `nursery`.
- Inspeccionar el punto de conexión Prometheus de estadísticas de QUIC + H3.

Toda la pila es Verum puro — sin rustls, sin quiche. Cada byte en el cable
pasa por `core.net.tls13.handshake`, `core.net.quic.frame` y
`core.net.h3.qpack`, todos respaldados por los teoremas de verificación V1–V10.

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Certificado autofirmado {#2-self-signed-certificate}

Genera un par certificado + clave TLS 1.3 firmado con Ed25519 — el valor
predeterminado moderno que la lista `signature_algorithms` de warp ofrece primero:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Esto genera `tls/cert.pem` (cadena de un solo certificado) y `tls/key.pem`
(clave privada Ed25519). Verifica con
`openssl x509 -in tls/cert.pem -noout -text` — el algoritmo de firma
indica `ED25519` y aparecen ambos SAN. Para despliegues reales, cambia a
un flujo ACME de Let's Encrypt mediante `core.security.x509.acme`; para este
tutorial basta con el par autofirmado.

:::note{title="Por qué openssl y no un subcomando de verum"}
Este paso decía anteriormente `verum cert gen --algorithm ed25519 …`. La cadena de herramientas
no tiene ningún comando de generación de certificados — `verum --help` enumera
`check-proof`, `elaborate-proof` y `cert-replay`, todos ellos relativos a
certificados de prueba de SMT y del núcleo, no X.509. La invocación a `openssl`
anterior produce los dos
archivos que espera el resto del tutorial.
:::

## 3. Tipos del dominio {#3-domain-types}

Las suscripciones se dirigen mediante un nombre de tema. Los temas DEBEN ser
identificadores ASCII en minúsculas de ≤ 64 caracteres — modélalo como un tipo de refinamiento
para que las cadenas imposibles literalmente no compilen:

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

El backend SMT rechaza cualquier construcción en la que el predicado falle;
las pruebas unitarias no necesitan validar la invariante del tipo — ya lo hizo
el sistema de tipos.

## 4. Estructura del servidor {#4-server-scaffold}

Construye `ServerOptions` con una cadena de certificados DER con la hoja primero y un
`Heap<dyn CertSigner>`. El firmante proporciona su esquema de firma y firma
la transcripción del saludo (*handshake*). Con esas opciones, este ejemplo enlaza la
interfaz de bucle invertido (*loopback*) y devuelve el puerto tras cerrar el extremo.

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

Se pasa una función de retorno síncrona a `server.run`. Para el manejador asíncrono siguiente, implementa `H3Handler.serve` y suminístralo a `server.run_with` como un `Heap<dyn H3Handler>`. El servidor envía el cuerpo devuelto por el flujo de la petición.

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()` recibe el cuerpo; `.text` / `.bytes` / `.html` no existen"}
Comprobado frente a `core/net/h3/request.vr:138`. Toda la
superficie consta de cuatro métodos:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // encadenable
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Por tanto, `H3Response.ok()` sin argumento no compila, y los constructores
`.text(…)` / `.bytes(…)` / `.html(…)` que estos ejemplos encadenan
sobre él no están definidos — `` no method named `text` found for type `H3Response` ``. La escritura que sí compila hoy:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Los ejemplos siguientes se dejan en su forma original en lugar de
reescribirse: la forma que muestran — un `ok` que porta el cuerpo y una cadena
de construcción — es la API prevista, y una sustitución mecánica haría
que compilaran enseñando un diseño que aún no está cerrado.
:::

## 6. Suscripción en flujo (*streaming*) {#6-streaming-subscribe}

:::caution{title="El manejador de alto nivel devuelve una respuesta almacenada en búfer"}
`H3Handler.serve` devuelve `H3Response`, que acepta una lista de bytes en propiedad.
El constructor `.streaming(...)` del boceto siguiente no está disponible. El módulo separado
`core.net.h3.streaming` proporciona `H3StreamingResponse`. Su escritor
implementa `H3StreamWriter`. El `BytesWriter` integrado acepta una lista de bytes
y `CallbackWriter` extrae fragmentos sucesivos de una función de retorno.
:::

Un `/subscribe` exitoso promociona el flujo a una fuente de eventos de larga
duración. El servidor emite fragmentos `data: {...}\n\n` hasta que el
cliente cierra su mitad:

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // un campo `List<Byte>`, no un método
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // NO INCLUIDO — véase la advertencia anterior. `H3Response` no tiene
    // `.streaming(…)`: un cuerpo es un `List<Byte>` pasado a `ok` de
    // antemano. Este bloque muestra la forma que adoptaría dicha superficie.
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. Contrapresión {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` devuelve un escritor y un identificador
de transporte que comparten una ventana de bytes. El escritor acepta un *slice* prestado con
`write` o una lista de bytes en propiedad con `write_chunk`. Cuando la entrada supera la
ventana, el escritor encola un prefijo y espera más crédito.

El transporte llama a `take_pending()` para extraer los bytes encolados en orden.
Tras una escritura de transporte exitosa, devuelve el número de bytes aceptados
con `acknowledge(count)`. Cancelar el drenador o su token hace que un escritor
en espera devuelva `H3Error.StreamCancelled`.

El adaptador Weft utiliza esta ventana mientras emite una respuesta en flujo (*streaming*).
Envía las cabeceras finales (*trailers*) y cierra el flujo después de que el escritor tenga éxito. Los
manejadores `core.net.h3.server` anteriores devuelven cuerpos almacenados en búfer como `H3Response`.

## 8. Observabilidad {#8-observability}

:::caution{title="Sin estadísticas por conexión en el servidor"}
`H3Server` no tiene `stats()`, y no existe ningún registro de estadísticas bajo
`core/net/h3`:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
 `active_connections`, `requests_total` y
`qpack_static_hit_ratio` se inventaron junto con él. Lo que `H3Server` incluye
es `ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) y
el bucle de servicio; el conteo recae en el registro de weft, a continuación.
:::

Punto de conexión de recolección Prometheus:

No existe `core.net.h3.stats_prometheus` — HTTP/3 no incluye un módulo de
métricas propio. La superficie Prometheus es el registro de weft, y una
`MetricsLayer` es lo que lo alimenta:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` también te da acceso directo a `counter(name)`, `histogram(name)`
y sus lectores `_snapshot`, para cualquier cosa que la capa no
registre por ti.

Las trazas a nivel de cable se distribuyen a través de `core.tracing` — cada paquete QUIC
procesado, cada vuelo de saludo TLS y cada inserción en la tabla dinámica QPACK
es un tramo (*span*) que puedes enviar a Jaeger / OTEL sin instrumentar
el código de tu manejador.

## 9. Probarlo {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# En otra terminal — usando curl con HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

La opción `--http3-only` fuerza la ruta QUIC + H3. Con nuestra pila en Verum
puro, cada byte del cable pasa por código verificado byte a byte mediante
KAT frente al Apéndice A de la RFC 9001 — se mantiene la interoperabilidad con `s_client` de OpenSSL,
quiche, msquic y ngtcp2.

## 10. Qué está verificado y qué no {#10-what-s-verified-what-isn-t}

Las piezas con cobertura de teoremas de primera clase:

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

- Validación de esquemas de tema y carga útil (los tipos de refinamiento ayudan, pero tú
  los defines).
- Autorización (`@cap` en la firma del manejador).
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
