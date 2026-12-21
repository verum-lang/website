---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "HTTP/3 en Verum puro (RFC 9114) + QPACK (RFC 9204) + prioridades extensibles (RFC 9218): fachadas de cliente y servidor sobre el transporte core.net.quic."
locale: "es"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/es/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

Una implementación en Verum puro de HTTP/3, compresión de cabeceras QPACK y el
esquema de prioridades extensibles:

| Especificación | Título | Alcance |
|----------------|--------|---------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Capa de tramas, SETTINGS, flujos, solicitudes, respuestas |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Tablas estática + dinámica, estado del codificador y del decodificador |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Cabecera `priority` / trama `PRIORITY_UPDATE` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Tabla de Huffman | Reutilizada por la codificación de cadenas QPACK |

`core.net.h3` proporciona el códec de tramas RFC 9114, el códec QPACK
RFC 9204, las prioridades RFC 9218 y la máquina de estados del protocolo sobre
[`core.net.quic`](/es/docs/stdlib/net/quic/). Junto a él, `core.net.http3`
exporta el tiempo de ejecución activo en Verum puro `Http3Client` y
`Http3Server` directamente sobre `core.net.quic.{QuicConnection, QuicListener,
QuicStream}`, reutilizando `core.net.h3.qpack` para la compresión de
cabeceras. La capa QUIC proporciona los flujos; las tramas HTTP/3 fluyen
dentro de ellos y QPACK utiliza un par de flujos unidireccionales reservados
por dirección tal como prescribe el RFC.

## Mapa de módulos {#module-map}

| Área | Módulo | Tipos clave |
|------|--------|-------------|
| Capa de tramas (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Ajustes | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Solicitudes / respuestas | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Fachada de cliente | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Fachada de servidor | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Controlador de conexión | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Prioridad (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| Codificador QPACK | `core.net.h3.qpack.encoder` | `encode_field_section` |
| Decodificador QPACK | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| Tabla estática QPACK (99 entradas) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| Tabla dinámica QPACK | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, capacidad + desalojo |
| Huffman (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, tabla canónica |
| Errores | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Cliente activo sobre QUIC | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Servidor activo sobre QUIC | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Entramado HTTP/3 y QPACK del tiempo de ejecución | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## Datos de solicitud y respuesta {#request-and-response-data}

`H3Request.get(authority, path)` y `H3Request.post(authority, path, body)`
construyen solicitudes. Llame a `with_header(name, value)` para añadir un campo.
Una `H3Response` devuelta expone su estado, cabeceras ordenadas, bytes del
cuerpo y tráileres. Cada `QpackHeaderField` tiene campos públicos `name` y
`value`. Los nombres repetidos conservan su orden de inserción.

`H3Request.body_bytes()` toma prestada la carga útil. Consumir una solicitud con
`into_parts()` entrega su método, esquema, autoridad, destino de solicitud,
campos ordinarios y cuerpo, en ese orden. Weft divide el destino en el primer
`?`. Los destinos `/cogs` y `/cogs?` producen una consulta ausente y una
consulta vacía, respectivamente. La autoridad HTTP/3 proporciona el valor de
`host`. Otros campos de cabecera repetidos conservan su orden. El método de
extensión `TRACE` se asigna a `Method.Trace`, y un método no soportado devuelve
`WeftError.MethodNotAllowed`.

Para proporcionar campos repetidos en una respuesta, añada cada valor a un
`Headers` y páselo a `Response.with_headers(headers)`. La conversión de Weft
conserva el estado, los campos ordenados y el cuerpo. En macOS, el compilador
nativo rechaza una conversión que lee un arreglo empaquetado a través del flujo
de control; el intérprete ejecuta la misma conversión.

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` encola una trama HEADERS con
`:status` en primer lugar, una trama DATA para un cuerpo no vacío y una segunda
trama HEADERS para tráileres no vacíos. La escritura encolada lleva FIN. Para
recuperar los bytes codificados del flujo, llame a `drain_outbound()`.

Llame a `into_parts()` en cada `StreamWrite` saliente para obtener su ID de
flujo, sus bytes y su indicador FIN. Un par puede recibir la trama byte a byte.
`take_request()` y `take_response(stream_id)` entregan los mensajes completados
una sola vez, después de FIN. Las respuestas informativas dejan abierto el flujo
para la respuesta final. Los campos finales de una respuesta permanecen
separados de sus cabeceras iniciales. DATA antes de las cabeceras iniciales y
FIN dentro de una trama parcial son errores. Estas rutas de envío y recepción
se ejecutan en el intérprete; en macOS, la compilación nativa se detiene
en el arreglo de trabajo de tamaño fijo del decodificador Huffman.

## Ajustes de conexión y transporte {#connection-settings-and-transport}

`H3Settings.defaults()` deja sin especificar el límite de tamaño de sección de
campos. Use `with_field_section_limit(maximum)` para anunciar un límite finito,
incluido cero. Pase los ajustes resultantes a `ClientOptions.with_settings` o
`ServerOptions.with_settings`. La conexión los escribe en su primera trama del
flujo de control. Véase [Tramas HTTP/3](/es/docs/stdlib/net/http3/frames).

El controlador de conexión HTTP/3 acepta bytes de flujo QUIC y encola
escrituras salientes. El cliente de alto nivel resuelve un par y construye el
estado HTTP/3. Su lectura de transporte devuelve un lote vacío y su escritura
descarta el lote, por lo que una solicitud mediante esta fachada no recibe
una respuesta de red. `H3Server.bind` abre un extremo UDP y devuelve un
error de enlace para una dirección inválida o un puerto ocupado. Pase el puerto
cero para solicitar un puerto disponible, lea la dirección enlazada con
`local_addr()` y libérela con `close().await`. Cada solicitud completada recibe
una invocación del manejador. El servidor lee el cuerpo desde el flujo QUIC
autenticado y envía las cabeceras y el cuerpo de la respuesta por ese mismo
flujo. El listener libera su socket cuando se cancela su tarea propietaria.

Ambos constructores de cliente requieren una URL HTTPS con anfitrión. Utilizan el
puerto 443 cuando la autoridad omite el puerto y conservan los puertos explícitos
en la autoridad HTTP. Un literal IPv6 entre corchetes se analiza localmente. La
información de usuario y la ruta de solicitud se excluyen de la autoridad. El
constructor reanudado rechaza datos tempranos (*early data*) mayores que el
margen del ticket antes de resolver el par.

El cliente de alto nivel expone `get(path)`, `post(path, content_type, body)` y
`send(&request)`. El servidor acepta una clausura con `run(handler)` o una
implementación de `H3Handler.serve(&self, req)` con `run_with(handler)`.

## QPACK {#qpack}

[QPACK](./qpack.md) codifica campos de cabecera HTTP mediante una tabla estática
de 99 entradas, cadenas literales y una tabla dinámica opcional. El codificador
envía los cambios de tabla en un flujo separado. Una sección de campos puede
llegar antes que una entrada que necesita.

### Una sesión, ambas direcciones {#one-session-both-directions}

Use `core.net.h3.qpack.QpackSession` cuando gestione ambos flujos de control. El
primer argumento de `new` limita la tabla del codificador y el segundo limita la
tabla del decodificador. Con ambas capacidades establecidas a cero,
`encode_field_section` y `decode_field_section` funcionan sin tráfico en el
flujo de control.

Para referencias dinámicas, establezca la capacidad del codificador y llame a
`encode_stream` y `decode_stream` con el ID de flujo y el límite de flujos
bloqueados. Intercambie en orden las actualizaciones del codificador y la
retroalimentación del decodificador. Cuando la decodificación devuelva
`QpackProgress.Blocked`, conserve el bloque original y reinténtelo tras procesar
las actualizaciones del codificador. El llamador planifica los reintentos y la
cancelación.

### Cobertura de pruebas de respuesta conocida {#known-answer-test-coverage}

| Prueba | Archivo |
|--------|---------|
| Tabla estática — 99 entradas + rechazo fuera de rango | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Ida y vuelta de Huffman (RFC 7541 §C.4 + prueba de estrés de 256 bytes) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Ida y vuelta codificador/decodificador (4 variantes de representación) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Prioridades {#priorities}

`core.net.h3.priority` analiza la cabecera `priority` (RFC 9218 §4) y la trama
`PRIORITY_UPDATE` (§6). Las prioridades llevan dos parámetros:

- `u` — **urgencia**, entero 0–7 (0 es la más alta), valor por defecto 3.
- `i` — **incremental**, booleano, valor por defecto `false`. Cuando es `true`,
  el servidor puede intercalar fragmentos DATA de múltiples solicitudes
  concurrentes con la misma urgencia.

```verum
// El tipo es `H3Priority`, y `urgency` / `incremental` son CAMPOS,
// no métodos de acceso. No existe un tipo `Urgency`: la urgencia es un
// `UInt8` en 0..7 (0 = máxima, valor por defecto 3) según RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` es una función LIBRE y recibe el VALOR bruto de la cabecera como
// bytes, no un Text — no existe `H3Priority.parse`.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Las prioridades son sugerencias: el planificador del lado del servidor las utiliza
para ordenar tramas DATA salientes, pero no está obligado a obedecerlas (según §5).

## Contratos de refinamiento {#refinement-contracts}

Invariantes de H3 (la mayor parte de H3 es manipulación a nivel de bytes, pero la
tabla dinámica de QPACK incluye uno):

| Invariante | Módulo |
|------------|--------|
| Tamaño de la tabla dinámica ≤ capacidad negociada | `qpack.dynamic_table` |
| Árbol de Huffman de la trama HEADERS bien formado (RFC 7541 Apéndice B) | `qpack.huffman` |
| ID del flujo de control < 4 (reservado) | `connection` |

## Páginas en profundidad {#deep-dive-pages}

- [Tramas (RFC 9114 §7)](/es/docs/stdlib/net/http3/frames) — los 7 tipos de
  trama exactos a nivel de bytes, legalidad de control vs. solicitud,
  identificadores SETTINGS.
- [QPACK (RFC 9204)](/es/docs/stdlib/net/http3/qpack) — tabla estática +
  dinámica, códec de enteros con prefijo, Huffman, instrucciones de flujo de
  codificador / decodificador, secciones de campos.
- [Prioridad (RFC 9218)](/es/docs/stdlib/net/http3/priority) — H3Priority,
  tramas PRIORITY_UPDATE, análisis de cabeceras estructuradas.
- [Empuje del servidor (§4.6 + §7.2.5)](/es/docs/stdlib/net/http3/server-push)
  — PushEmitter, ciclo de vida de `push_id`, MAX_PUSH_ID / CANCEL_PUSH.

## Estado {#status}

`core.net.h3` y `core.net.http3` proporcionan el códec de tramas HTTP/3 en
Verum puro, primitivas QPACK de tabla estática y dinámica, análisis de
prioridades RFC 9218, emisor de empuje del servidor y fachadas de cliente y
servidor. La cobertura de conformidad en `net/h3` y `net/http3` es parcial,
con cobertura en el intérprete para las suites de tramas, QPACK, prioridades
y empuje junto con comprobaciones nativas AOT dirigidas (tipos de trama,
varints, DATA, GOAWAY, SETTINGS y prefijos de flujo de control). Las sesiones
QPACK con tabla dinámica requieren planificación explícita por parte del
llamador para flujos bloqueados, y la compilación nativa en macOS alcanza las
limitaciones de reducción de arreglos empaquetados y del arreglo de trabajo
de Huffman señaladas anteriormente. Consulte `core-tests/INVENTORY.md` para
ver las filas de conformidad por submódulo.

## Véase también {#see-also}

- [`core.net.quic`](/es/docs/stdlib/net/quic/) — el transporte sobre el que se asienta HTTP/3.
- [`core.net.tls13`](/es/docs/stdlib/net/tls/) — negociación TLS 1.3 consumida por QUIC.
- [`core.net.weft`](/es/docs/stdlib/net/weft/overview) — middleware
  (disyuntores, reintentos, limitadores de tasa) situado por encima de H3 en el
  lado del servidor.