---
sidebar_position: 1
title: "core.net.h3 y core.net.http3 — HTTP/3 + QPACK"
description: "HTTP/3 en Verum puro (RFC 9114), QPACK (RFC 9204), prioridades extensibles (RFC 9218), envío desde el servidor, transmisión en flujo y WebTransport sobre QUIC."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en todas las suites de HTTP/3 y QPACK: core.net.h3.error y core.net.http3.qpack son estables, y las suites paraguas net/h3 y net/http3 junto con h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} y http3/{client, error, frame, server} cuentan con cobertura parcial; la paridad AOT nativa se sigue por separado."
locale: "es"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/es/docs/stdlib/net/http3"
---

# `core.net.h3` y `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

La pila HTTP/3 en Verum puro (**Anillo 5 — dominio** en `core/rings.toml`)
implementa HTTP/3, compresión de cabeceras QPACK, prioridades extensibles, envío
desde el servidor (*server push*), escritores de respuestas en flujo y
WebTransport sobre [`core.net.quic`](/es/docs/stdlib/net/quic/).

## Cómo elegir una capa HTTP/3 {#choosing-an-http3-layer}

| Necesidad | Espacio de nombres | Tipos principales y puntos de entrada |
| --- | --- | --- |
| Cliente o servidor HTTP/3 activo sobre sockets QUIC/UDP | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Máquina de estados RFC 9114 *sans-I/O*, transportes personalizados o pruebas deterministas | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Compresión de cabeceras QPACK sin estado o dinámica (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Prioridades HTTP extensibles (RFC 9218) y planificación en Weft | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Envío desde el servidor (*server push*), cuerpos en flujo con contrapresión o WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Inicio rápido {#quick-start}

Construya un `H3Response` con cabeceras repetidas, *trailers* y un límite explícito de sección de campos en `H3Settings` sin abrir un socket UDP:

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## Alineación con especificaciones {#specification-alignment}

| Espec. | Título | Alcance |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Códec de tramas, `SETTINGS`, flujos unidireccionales de control/envío, solicitudes, respuestas, *server push* |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Tabla estática de 99 entradas, tabla dinámica, enteros con prefijo, flujos de codificador/decodificador, secciones de campos |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Cabecera `priority`, tramas `PRIORITY_UPDATE`, ordenación `H3Priority` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Tabla de Huffman | Códec canónico compartido de Huffman para HPACK y QPACK |

## `core.net.h3` frente a `core.net.http3` {#core-net-h3-vs-core-net-http3}

La pila HTTP/3 se divide en dos espacios de nombres cooperativos que comparten una única fuente de verdad para constantes de cable y códigos de error:

- **`core.net.h3`** es el **motor de protocolo *sans-I/O***: tramas de cable RFC 9114 (`H3Frame`), `H3Settings`, máquina de estados `H3Connection`, `H3Request`/`H3Response`, códecs QPACK completos (`static_table`, `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`, `session`), prioridades RFC 9218 (`H3Priority`), envío desde el servidor (`PushEmitter`), transmisión con contrapresión (`H3DataSink`/`H3StreamingResponse`), primitivas de sesión WebTransport (`WtSession`) y fachadas tipadas de protocolo (`H3Client`/`H3Server`).
- **`core.net.http3`** es la **capa de tiempo de ejecución QUIC activa** construida directamente encima de `core.net.h3` y `core.net.quic.{QuicConnection, QuicListener, QuicStream}`: su paraguas reexporta `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame` y adaptadores `QpackEncoder`/`QpackDecoder` que aceptan valores `HeaderField` de HTTP/2 (mientras que `Http3Response` vive en `core.net.http3.client` y `Http3Request`/`Http3RequestHandle` viven en `core.net.http3.server`). Su tipo de código de error está unificado directamente mediante `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, y `core.net.http3.frame` obtiene sus constantes de tipo de trama RFC 9114 (`FT_*`) y de `SETTINGS` (`SETTING_*`) directamente desde `core.net.h3.frame`.

Use `core.net.http3.{Http3Client, Http3Server}` al abrir conexiones de red
QUIC reales. Use `core.net.h3.*` directamente al operar un transporte
personalizado, realizar pruebas deterministas o incrustar códecs HTTP/3 y QPACK
dentro de proxies y marcos como `core.net.weft.h3` (`WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`) y `core.net.weft.http3` (`WeftQuicConfig`, `Http3WeftServer<H>`).

## Mapa de módulos {#module-map}

| Área | Módulo | Tipos y funciones clave |
| --- | --- | --- |
| Códec de tramas | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Configuración | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Solicitudes / respuestas | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Máquina de estados de conexión | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Prioridad (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Envío desde el servidor (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Cuerpos en flujo | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| Codificador / decodificador QPACK | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| Sesión QPACK | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| Tablas QPACK | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| Primitivas de cable QPACK | `core.net.h3.qpack.{instructions, integer, huffman}` | Instrucciones de flujo codificador/decodificador, enteros con prefijo RFC 9204 §4.1.1, Huffman RFC 7541 §B |
| Fachadas de protocolo | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Errores | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, códigos QPACK `0x0200`–`0x0202`) |
| Cliente de ejecución QUIC activo | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Servidor de ejecución QUIC activo | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Adaptadores de ejecución | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (obtenidos de `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (reexportación de `core.net.h3.error.H3ErrorCode`) |

## Datos de solicitud y respuesta {#request-and-response-data}

`H3Request.get(authority, path)` y `H3Request.post(authority, path, body)`
construyen solicitudes, y `.with_header(name, value)` añade campos en orden de
inserción. Cada `QpackHeaderField` expone campos públicos `name` y `value`.
`H3Request.body_bytes()` toma prestada la carga útil y `into_parts()` consume la
solicitud devolviendo `(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` encola una trama `HEADERS`
comenzando con `:status`, una trama `DATA` para cargas útiles no vacías y una
trama `HEADERS` de cierre para *trailers* no vacíos con `FIN` activado. Llame a
`drain_outbound()` y `StreamWrite.into_parts()` para extraer
`(stream_id, bytes, fin)`. Los pares pueden entregar bytes de forma incremental;
`take_request()` y `take_response(stream_id)` devuelven mensajes completados una
sola vez tras `FIN`. Las respuestas informativas `1xx` mantienen el flujo abierto
para la respuesta final, mientras que `DATA` antes del `HEADERS` inicial o `FIN`
a mitad de trama devuelven errores de protocolo.

Al enlazar con Weft (`core.net.weft.h3_conversion`), los destinos se dividen en
el primer `?` (distinguiendo la ausencia de consulta `/cogs` de la consulta vacía
`/cogs?`), `authority` se asigna a `host`, las cabeceras repetidas conservan su
orden, `TRACE` se asigna a `Method.Trace` y los métodos no reconocidos devuelven
`WeftError.MethodNotAllowed`.

:::note{title="Nota sobre el compilador nativo en macOS"}
Las rutas de conversión de respuestas HTTP/3 y de decodificación Huffman de
QPACK se ejecutan en el intérprete; la compilación AOT nativa en macOS rechaza
actualmente el arreglo de trabajo de tamaño fijo del decodificador Huffman y las
lecturas de arreglos empaquetados a través de flujo de control en la conversión
de Weft.
:::

## Códigos de error y constantes de cable unificados {#unified-error-codes-and-wire-constants}

`core.net.http3` reutiliza directamente las definiciones de protocolo en `core.net.h3` en lugar de duplicar tablas de cable:

- **`core.net.http3.error`**: unifica los códigos de error mediante `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, por lo que `Http3ErrorCode` y `H3ErrorCode` son el mismo tipo con todas las constantes de RFC 9114 §8.1 (`0x0100`–`0x0110`) y RFC 9204 §6 (`0x0200`–`0x0202`) junto con `Display`, `Debug`, `PartialEq` y `Eq`.
- **`core.net.http3.frame`**: monta las constantes de tipo de trama RFC 9114 (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`, `FT_GOAWAY`, `FT_MAX_PUSH_ID`) desde `core.net.h3.frame` para `H3FrameType.to_u64` y crea alias de `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE` y `H3_SETTINGS_QPACK_BLOCKED_STREAMS` directamente hacia `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`.

## Configuración de conexión y fachadas de transporte {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` omite `MAX_FIELD_SECTION_SIZE` (`0x06`); llame a `with_field_section_limit(max)` para anunciar un límite explícito (incluido `0`). Pase la configuración a `ClientOptions.with_settings` o `ServerOptions.with_settings`.
- En `core.net.h3`, `H3Server.bind` abre un extremo UDP real (`port 0` asigna un puerto efímero, inspeccionado mediante `local_addr()` y liberado mediante `close().await`), despachando cada solicitud completada a una clausura (`run`) o a `H3Handler.serve` (`run_with`). Para aplicaciones Weft, `core.net.weft.h3` envuelve `H3Server` con `WeftH3Config` (`server`, `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`), `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`) y `WeftH3RequestHandler<H>` (que implementa `H3Handler`). Por el contrario, `core.net.h3.client.H3Client` conecta actualmente un par de lectura/escritura de transporte de resguardo — use **`core.net.http3.Http3Client`** para E/S de cliente QUIC activa sobre UDP.
- `H3Client.connect` y `H3Client.connect_resumed` (`core.net.h3.client`) validan las URLs HTTPS con un host (tomando por defecto el puerto `443`, manejando literales IPv6 entre corchetes, eliminando `userinfo` y ruta de `:authority`), y `connect_resumed` rechaza datos tempranos reanudados que superen la asignación del ticket de sesión antes de resolver el par. `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` se conecta directamente a un `SocketAddr` resuelto.

## QPACK (`core.net.h3.qpack` y `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/es/docs/stdlib/net/http3/qpack) comprime cabeceras mediante una tabla
estática de 99 entradas, cadenas literales/Huffman y una tabla dinámica opcional
sincronizada sobre flujos unidireccionales dedicados de codificador y
decodificador.

- Para entramado sin estado únicamente con tabla estática, use `encode_field_section` / `decode_field_section` (o `QpackSession.new(0, 0)`).
- Para compresión con tabla dinámica, construya `QpackSession.new(encoder_cap, decoder_cap)` (o `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) e intercambie actualizaciones del codificador y confirmaciones del decodificador en orden. Cuando la decodificación devuelva `QpackProgress.Blocked`, conserve el bloque de cabeceras y reintente tras aplicar bytes adicionales del flujo del codificador.

## Prioridades (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` modela la urgencia de RFC 9218 (`0..=7`, `0` la máxima,
predeterminado `3`) y la entrega incremental (`Bool`, predeterminado `false`). Sus
campos son privados; léalos mediante `urgency(&self) -> UInt8`,
`is_incremental(&self) -> Bool` y compare el orden de prioridad con
`beats(&self, other: &H3Priority) -> Bool`:

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` es orientativa; los planificadores y `core.net.weft.h3_priority.PrioritySlot`
de Weft la consumen explícitamente.

## Invariantes del protocolo {#protocol-invariants}

| Invariante | Módulo |
| --- | --- |
| La ocupación en bytes de la tabla dinámica nunca supera la capacidad negociada; las entradas referenciadas no se desalojan | `core.net.h3.qpack.dynamic_table` |
| El decodificador canónico Huffman del Apéndice B de RFC 7541 rechaza símbolos EOS y relleno inválido | `core.net.h3.qpack.huffman` |
| Los tipos de flujo unidireccional de control, envío (*push*) y QPACK se validan antes del despacho de tramas | `core.net.h3.{frame, connection}` |

## Páginas de análisis en profundidad {#deep-dive-pages}

- [Tramas (RFC 9114 §7)](/es/docs/stdlib/net/http3/frames) — todas las variantes de trama, prefijos de tipo de flujo, reglas de legalidad, IDs de `SETTINGS`, `GOAWAY`.
- [QPACK (RFC 9204)](/es/docs/stdlib/net/http3/qpack) — enteros con prefijo, tablas estática y dinámica, instrucciones de flujo codificador/decodificador, códec Huffman y API de sesión.
- [Prioridad (RFC 9218)](/es/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, análisis de cabeceras estructuradas y `PrioritySlot` de Weft.
- [Envío desde el servidor (RFC 9114 §4.6)](/es/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` y `CANCEL_PUSH`.

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.net.h3` (paraguas) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (paraguas) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` y `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## Véase también {#see-also}

- [`core.net.quic`](/es/docs/stdlib/net/quic/) — transporte QUIC v1 que transporta flujos HTTP/3.
- [`core.net.tls13`](/es/docs/stdlib/net/tls/) — handshake TLS 1.3 que negocia ALPN `"h3"`.
- [`core.net.http2`](/es/docs/stdlib/http2) — HTTP/2 + HPACK que comparte el libro de códigos Huffman.
- [`core.net.weft`](/es/docs/stdlib/net/weft/overview) — marco de servidor HTTP que integra manejadores y prioridades HTTP/3.
