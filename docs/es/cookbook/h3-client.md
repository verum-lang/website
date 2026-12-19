---
title: Cliente HTTP/3
description: "Emite peticiones HTTP/3 con `core.net.h3.client.H3Client` sobre la pila QUIC escrita íntegramente en Verum."
locale: "es"
canonicalId: "cookbook/h3-client"
canonicalSha256: "12efbb3d85e533d8"
slug: "/es/docs/cookbook/h3-client"
---

# Cliente HTTP/3 {#http-3-client}

Las API de mensajes y tramas HTTP/3 operan sobre bytes de flujos QUIC. El
cliente de alto nivel actualmente resuelve el par y encola sus flujos de control,
pero su transporte no intercambia bytes de aplicación. Los siguientes ejemplos
cubren la configuración de la conexión y el trabajo con datos de respuesta en memoria.

## Configurar un límite de sección de campos {#configure-a-field-section-limit}

Anuncia un límite de 32 KiB sobre las secciones de campos sin comprimir que envía el par.
El valor por defecto omite el ajuste. Un valor de cero es un límite finito.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Pasa la configuración devuelta a `ClientOptions.default().with_settings(settings)`
antes de crear el cliente.

## Construir una petición {#build-a-request}

`H3Request.get(authority, path)` construye un GET. Usa
`H3Request.post(authority, path, body)` para un cuerpo de bytes en propiedad y encadena
`with_header(name, value)` para proporcionar un tipo de contenido u otro campo.
`to_field_list()` emite primero las pseudocabeceras de la petición. Las cabeceras regulares
siguen en el orden en que las añadiste. Pasa la petición a `client.send(&req)`.
Los auxiliares `get(path)` y `post(path, content_type, body)` del cliente usan
la autoridad de la URL de conexión.

## Leer una respuesta {#read-a-response}

Lee los campos directamente. `status` es un `UInt16`, y `body` es un
`List<Byte>` en propiedad. Las listas `headers` y `trailers` contienen
valores `QpackHeaderField` con texto `name` y `value`. Itera en el orden de la lista
cuando importen los nombres repetidos. Una lista de `trailers` vacía representa una respuesta
sin sección de campos final.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Al construir una respuesta, usa `H3Response.ok(body)` para el estado 200 o
`H3Response.status(code)` para elegir un estado explícitamente. Añade cabeceras
con `with_header(name, value)`. Puedes asignar el cuerpo y añadir `trailers`
antes de pasar la respuesta a `H3Connection.send_response`.
[Ejemplo de respuesta HTTP/3](/es/docs/stdlib/net/http3/)

## Transporte y reanudación {#transport-and-resumption}

`H3Client.connect` analiza una URL HTTPS y resuelve la dirección del par.
`connect_resumed` también comprueba la longitud de los datos tempranos (`early-data`) frente al ticket de
sesión TLS. Ambos constructores crean una conexión HTTP/3 en memoria. Enviar
peticiones, recibir respuestas y confirmar la aceptación de datos tempranos con un
par requieren un transporte de flujos QUIC. Un límite de sección de campos controla el tamaño de las
cabeceras HTTP/3 independientemente del límite de datos tempranos del ticket.

## Errores {#errors}

```verum
public type H3ClientError is
    | UrlParse(UrlError)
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

`H3Layer(_)` envuelve los códigos de error de RFC 9114 §8.1 — consulta
[`h3_error_variants`](/es/docs/stdlib/net/http3/).

## Véase también {#see-also}

- [Tramas HTTP/3](/es/docs/stdlib/net/http3/frames) — la capa de red que
  emite `H3Client`.
- [QPACK](/es/docs/stdlib/net/http3/qpack) — cómo se comprimen las cabeceras de petición.
- [`core.net.quic.api.QuicClient`](/es/docs/cookbook/quic-client) — el
  transporte subyacente.
