---
locale: "es"
title: "Cliente HTTP/3"
description: "Envía peticiones HTTP/3 sobre QUIC con core.net.http3.Http3Client y configura ajustes, tramas y peticiones HTTP/3 de bajo nivel con core.net.h3."
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/es/docs/cookbook/h3-client"
---

# Cliente HTTP/3 {#http-3-client}

Verum proporciona herramientas de cliente HTTP/3 en dos capas:

- **`core.net.http3.client.Http3Client`** — cliente HTTP/3 de extremo a extremo en Verum puro sobre `QuicConnection` (RFC 9114 + RFC 9204 QPACK), listo para conectarse a servidores QUIC reales e intercambiar peticiones y respuestas HTTP/3.
- **`core.net.h3`** — entramado HTTP/3 canónico a nivel de cable (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection` y la fachada en memoria `core.net.h3.client.H3Client`.

`core.net.http3.error.Http3ErrorCode` es una reexportación directa de
`core.net.h3.error.H3ErrorCode`, y las constantes de cable para tramas /
`SETTINGS` residen en `core.net.h3.frame`.

## Inicio rápido {#quick-start}

Configura `H3Settings` según RFC 9114, construye un `H3Request`, codifícalo en
campos de cabecera QPACK y vuelve a analizarlo con `parse_request_from_fields`:

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## Peticiones HTTP/3 de extremo a extremo con `Http3Client` {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` establece una conexión QUIC
(añadiendo ALPN `"h3"` automáticamente si `config.alpn` está vacío), abre los tres
flujos unidireccionales de RFC 9114 §6.2 (control con `SETTINGS`, codificador
QPACK y decodificador QPACK) y devuelve un identificador de cliente reutilizable.

Emite peticiones con `client.request(method, &path, &headers, body_slice).await?`
y cierra limpiamente con `client.close().await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. Petición GET
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. Petición POST con carga útil JSON
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

Inspecciona `Http3Response` directamente a través de sus campos públicos:

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `status` | `StatusCode` | Estado HTTP decodificado (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Cabeceras de respuesta en orden de cable (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | Carga útil completa de respuesta reensamblada a partir de tramas `DATA`. |
| `trailers` | `List<HeaderField>` | Cabeceras finales (*trailers*) enviadas después de `DATA`, si las hay. |

## Manejo de `Http3Error` y códigos de error de cable {#handling-http3error-and-wire-error-codes}

Las operaciones de `Http3Client` devuelven `Result<T, Http3Error>` (`core.net.http3.error`).
Haz `match` sobre las variantes de `Http3Error` y compara `Http3ErrorCode` con
las constantes de RFC 9114 §8.1 y RFC 9204 §6:

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

Las variantes de `Http3Error` son `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore` y `Closed`.

## Ajustes, peticiones y entramado de bajo nivel con `core.net.h3` {#low-level-core-net-h3-settings-requests-and-framing}

Usa `core.net.h3` directamente al construir máquinas de estados HTTP/3
personalizadas, probar códecs de cable QPACK / tramas o controlar `H3Connection`
sobre tu propio transporte.

### Configurar un límite de sección de campos {#configure-a-field-section-limit}

Anuncia un límite de 32 KiB sobre las secciones de campos sin comprimir que
envíe el par remoto. `H3Settings.defaults()` omite el ajuste
(`field_section_limit()` devuelve `Maybe.None`). Pasar `0_u64` anuncia un límite
finito de cero bytes; los valores por encima de `QUIC_VARINT_MAX` (2⁶² − 1)
devuelven `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Pasa los ajustes devueltos a `ClientOptions.default().with_settings(settings)`
al configurar la estructura de opciones de `core.net.h3.client`.
`ClientOptions.default()` parte de un almacén de confianza vacío
(`TrustStore.empty()`), ALPN `[b"h3"]`, `idle_timeout` de 30 segundos,
`connect_timeout` de 10 segundos y `verify_hostname: true`; llama a
`ClientOptions.with_system_trust()` para cargar anclas de confianza del sistema
cuando estén disponibles.

### Construir un `H3Request` e inspeccionar un `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` construye una petición HTTPS GET. Usa
`H3Request.post(authority, path, body)` para un cuerpo `List<Byte>` en propiedad
y encadena `with_header(name, value)` para añadir cabeceras regulares.
`to_field_list()` emite primero las cuatro pseudocabeceras de petición
(`:method`, `:scheme`, `:authority`, `:path`), seguidas de las cabeceras
regulares en orden de inserción.

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

En `H3Response`, `status` es `UInt16`, `body` es `List<Byte>`, y `headers` /
`trailers` son `List<QpackHeaderField>`. Construye respuestas con
`H3Response.ok(body)` o `H3Response.status(code)` más `.with_header(name, value)`.

### Fachada en memoria `H3Client` y comprobaciones de reanudación {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client frente a core.net.h3.client.H3Client"}

Usa `core.net.http3.client.Http3Client` (primera sección anterior) para
peticiones de red reales sobre QUIC. `core.net.h3.client.H3Client` resuelve la
dirección del par y prepara una `H3Connection.new_client(opts.settings)` en
memoria (exponiendo `authority()`, `peer_addr()` y `selected_alpn()`), mientras
que sus ganchos de envío y recepción sobre el transporte QUIC no están conectados
para intercambiar bytes con el par — llamar a `send`, `get` o `post` espera hasta
`opts.idle_timeout` y devuelve `H3ClientError.Timeout`.

:::

`H3Client.connect(url_text, opts).await` valida una URL `https` (devolviendo
`H3ClientError.UnsupportedScheme` para cualquier otro esquema) y resuelve el par
mediante `core.net.dns.resolve_async` (o analiza directamente un literal IPv6
entre corchetes). `H3Client.connect_resumed(url_text, opts, session, early_data).await`
comprueba primero `early_data.len()` frente a `session.early_data_limit()`,
devolviendo `H3ClientError.EarlyDataTooLarge` en caso de desbordamiento antes de
delegar en `connect`.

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

## Véase también {#see-also}

- [Descripción general del módulo HTTP/3](/es/docs/stdlib/net/http3/) — códigos de error y máquina de estados de conexión.
- [Tramas HTTP/3](/es/docs/stdlib/net/http3/frames) — codificación de tramas de cable y constantes `SETTINGS`.
- [QPACK](/es/docs/stdlib/net/http3/qpack) — cómo se comprimen las cabeceras de petición y respuesta.
- [Cliente QUIC](/es/docs/cookbook/quic-client) — el transporte `QuicConnection` subyacente.
- [Servidor HTTP/3](/es/docs/cookbook/h3-server) — la contraparte del servidor.
