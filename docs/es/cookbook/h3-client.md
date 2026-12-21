---
locale: "es"
title: "Cliente HTTP/3"
description: "Configura ajustes, peticiones y respuestas de un cliente HTTP/3 con `core.net.h3.client.H3Client` sobre la pila QUIC en Verum puro."
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/es/docs/cookbook/h3-client"
---

# Cliente HTTP/3 {#http-3-client}

Las API de mensajes y tramas HTTP/3 operan sobre bytes de flujos QUIC.
`H3Client` resuelve la dirección del par remoto y encola los flujos
unidireccionales iniciales de control HTTP/3 y QPACK dentro de una
`H3Connection` en memoria, mientras que sus ganchos de envío y recepción sobre
el transporte de red QUIC aún no están conectados para intercambiar bytes con el
par. Los ejemplos siguientes muestran cómo configurar opciones y ajustes del
cliente, construir peticiones e inspeccionar respuestas en memoria.

## Configurar un límite de sección de campos {#configure-a-field-section-limit}

Anuncia un límite de 32 KiB sobre las secciones de campos sin comprimir que
envíe el par remoto. `H3Settings.defaults()` omite el ajuste
(`field_section_limit()` devuelve `Maybe.None`). Pasar `0_u64` anuncia un límite
finito de cero bytes; los valores por encima de `QUIC_VARINT_MAX` (`2⁶² − 1`)
devuelven `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Pasa los ajustes devueltos a `ClientOptions.default().with_settings(settings)`
antes de crear el cliente. `ClientOptions.default()` parte de un almacén de
confianza vacío (`TrustStore.empty()`), ALPN `[b"h3"]`, `idle_timeout` de 30
segundos, `connect_timeout` de 10 segundos y `verify_hostname: true`; llama a
`ClientOptions.with_system_trust()` para cargar anclas de confianza del sistema
cuando estén disponibles.

## Construir una petición {#build-a-request}

`H3Request.get(authority, path)` construye una petición HTTPS GET. Usa
`H3Request.post(authority, path, body)` para un cuerpo `List<Byte>` en propiedad
y encadena `with_header(name, value)` para añadir `content-type` u otro campo de
cabecera. `to_field_list()` emite primero las cuatro pseudocabeceras de petición
(`:method`, `:scheme`, `:authority`, `:path`), seguidas de las cabeceras
regulares en orden de inserción.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

Sobre un `H3Client`, `send(&req).await` encola la petición en el siguiente flujo
bidireccional del cliente y bombea hasta que llega una respuesta o vence
`idle_timeout`. Los métodos abreviados `get(path).await` y
`post(path, content_type, body).await` reutilizan la autoridad analizada desde
la URL de conexión.

## Leer una respuesta {#read-a-response}

Lee directamente los campos públicos de `H3Response`: `status` es un `UInt16`,
`body` es un `List<Byte>` en propiedad, y `headers` y `trailers` son listas de
valores `QpackHeaderField` (texto `name` y `value`). Recorre la lista en orden
cuando importen los nombres de campo repetidos. Una lista `trailers` vacía
representa una respuesta sin sección de campos final.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Al construir una respuesta, usa `H3Response.ok(body)` para el estado `200_u16` o
`H3Response.status(code)` para un código de estado explícito. Añade cabeceras
con `with_header(name, value)`. Puedes asignar `body` y `trailers` antes de
pasar la respuesta a `H3Connection.send_response`. Consulta la
[descripción general del módulo HTTP/3](/es/docs/stdlib/net/http3/).

## Transporte y reanudación {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` analiza una URL `https` (devolviendo
`H3ClientError.UnsupportedScheme` para cualquier otro esquema), resuelve la
dirección del par mediante `core.net.dns.resolve_async` (o analiza directamente
un literal IPv6 entre corchetes) y crea una `H3Connection.new_client(opts.settings)`
en memoria. Inspecciona el estado resuelto con `authority()`, `peer_addr()` y
`selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await` comprueba
primero `early_data.len()` frente a `session.early_data_limit()`, devolviendo
`H3ClientError.EarlyDataTooLarge` en caso de desbordamiento antes de delegar en
`H3Client.connect`. Enviar peticiones, recibir respuestas del par y confirmar la
aceptación de datos tempranos requiere un transporte de flujos QUIC acoplado;
sin uno, `send`, `get` y `post` esperan hasta `opts.idle_timeout` y devuelven
`H3ClientError.Timeout`. El límite de sección de campos controla el tamaño de
las cabeceras HTTP/3 con independencia del límite de datos tempranos del ticket.

## Errores {#errors}

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

`H3Layer(_)` envuelve el modelo de errores de RFC 9114 §8.1 — consulta el
[catálogo de errores HTTP/3](/es/docs/stdlib/net/http3/).

## Véase también {#see-also}

- [Tramas HTTP/3](/es/docs/stdlib/net/http3/frames) — la capa de cable que
  emite `H3Client`.
- [QPACK](/es/docs/stdlib/net/http3/qpack) — cómo se comprimen las cabeceras de
  petición.
- [`core.net.quic.api.QuicClient`](/es/docs/cookbook/quic-client) — el
  transporte subyacente.
