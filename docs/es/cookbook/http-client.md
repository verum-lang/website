---
title: Cliente HTTP
description: Realiza peticiones GET/POST tipadas con Http1Client, TLS, cabeceras y reintentos.
locale: "es"
canonicalId: "cookbook/http-client"
canonicalSha256: "19b20be92a5828b2"
slug: "/es/docs/cookbook/http-client"
---

# Cliente HTTP {#http-client}

:::info{title="Cliente HTTP/1.1 incluido y punto de acoplamiento intercambiable HttpClient"}
`core.net.http` define el vocabulario HTTP — `Request`, `Response`, `Headers`,
`Method`, `StatusCode`, `Version`, `HttpUrl`, `Cookie`, `ClientConfig`,
`HttpPoolConfig`, `HttpError` — y el protocolo de cliente:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

`core.net.http1_client.Http1Client` (reexportado como `core.net.Http1Client`)
implementa `HttpClient` en Verum puro sobre `TcpStream` (`http://`) y TLS 1.3
en Verum puro mediante `TlsStream` (`https://`), con soporte para
`Content-Length`, decodificación de transferencia por fragmentos (*chunked*),
respuestas intermedias 1xx, tiempos límite y redirecciones configurables
(eliminando las cabeceras `Authorization`, `X-Vault-Token` y `Cookie` entre
orígenes distintos).

`Http1Client` envía actualmente `Connection: close` en cada petición (todavía
no hay reutilización de conexiones entre peticiones). Para inyección de
dependencias y pruebas sin conexión, también puedes declarar un `context Http`
de aplicación respaldado por `Http1Client` en producción y un simulacro en
pruebas. HTTP/2 (`core.net.http2`) y HTTP/3 (`core.net.http3` / `core.net.h3`)
son capas de protocolo de red independientes.
:::

### GET simple {#simple-get}

```verum
mount core.net.{Http1Client, HttpError};

async fn fetch(url: Text) -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let resp = client.get(url).await?;
    Result.Ok(resp.body_text())      // síncrono: el cuerpo ya está en búfer
}

async fn run_get() {
    let body = fetch("https://example.com/").await.unwrap();
    print(body);
}
```

Para verificar la construcción del cliente y de la petición localmente sin abrir un socket de red:

```verum
mount core.net.{Http1Client, Method, Request};

fn main() {
    let _client = Http1Client.new();
    let req = Request.get("https://example.com/");
    assert(req.method is Method.Get);
    print("http1 request ok");
}
```

### POST JSON {#post-json}

`core.net.http.HttpError` describe fallos de **transporte**
(`ConnectionFailed`, `DnsError`, `Timeout`, `InvalidUrl`, `InvalidResponse`,
`IoFailure`, `TlsError`, `TooManyRedirects`, `BodyTooLarge`). Los códigos de
estado HTTP como `401` o `429` son intercambios HTTP válidos, por lo que los
invocadores que ramifican según el código de estado envuelven `HttpError` en un
tipo de error de aplicación:

```verum
mount core.base.env;
mount core.encoding.json;
mount core.encoding.json.JsonValue;
mount core.net.{Http1Client, HttpClient, HttpError, Request};

type ApiError is
    | MissingToken
    | Transport(HttpError)
    | Unauthorized
    | RateLimited { retry_after_secs: Int }
    | Status(Int)
    | BadPayload(Text);

async fn create_user(
    client: &Http1Client,
    name: &Text,
    email: &Text,
) -> Result<JsonValue, ApiError> {
    let token = env.var(&"API_TOKEN").map_err(|_| ApiError.MissingToken)?;
    let auth = f"Bearer {token}";
    let payload = f"{\"name\": \"{name}\", \"email\": \"{email}\"}";

    let req = Request.post("https://api.example.com/users")
        .header(&"Authorization", &auth)
        .body_json(payload);

    let resp = client.send(req)
        .await
        .map_err(|e| ApiError.Transport(e))?;

    match resp.status_code().code() {
        200..=299 => {
            let text = resp.body_text();
            json.parse(&text).map_err(|e| ApiError.BadPayload(f"{e}"))
        }
        401 => Result.Err(ApiError.Unauthorized),
        429 => {
            // `Headers.get` devuelve el primer valor como `Maybe<&Text>`;
            // `get_all` devuelve todas las apariciones.
            let retry = resp.headers().get(&"Retry-After")
                .and_then(|s| s.parse_int().ok())
                .unwrap_or(60);
            Result.Err(ApiError.RateLimited { retry_after_secs: retry })
        }
        code => Result.Err(ApiError.Status(code)),
    }
}
```

### Configuración del cliente {#client-configuration}

Configura tiempos límite, límites de redirección, cabeceras predeterminadas y la
cabecera `User-Agent` con `core.net.http.ClientConfig` y pásalo a
`Http1Client.with_config`:

```verum
mount core.net.{ClientConfig, Http1Client, HttpPoolConfig};

fn build_client() -> Http1Client {
    let pool = HttpPoolConfig.new()
        .with_max_idle(32)
        .with_max_per_host(8)
        .with_idle_timeout_ms(60_000);

    let config = ClientConfig.new()
        .with_timeout_ms(10_000)
        .with_connect_timeout_ms(5_000)
        .with_max_redirects(3)
        .with_follow_redirects(true)
        .with_user_agent("my-tool/1.0")
        .with_default_header(&"Accept", &"application/json")
        .with_pool(pool);

    Http1Client.with_config(config)
}
```

`HttpPoolConfig` se transporta en `ClientConfig` para transportes `HttpClient`
personalizados que implementen agrupación de conexiones; `Http1Client` envía
actualmente `Connection: close` en cada petición.

### Cliente TLS {#tls-client}

Personaliza los certificados raíz, la versión mínima de TLS y los protocolos
ALPN con `core.net.tls.{TlsConfig, TlsVersion, TlsConnector, SystemCerts}`.
Adjunta `TlsConfig` directamente a `Http1Client` mediante
`.with_tls_config(tls)`, o envuelve un `TcpStream` manualmente con
`TlsConnector.from_config(tls)`:

```verum
mount core.net.Http1Client;
mount core.net.tls.{SystemCerts, TlsConfig, TlsConnector, TlsVersion};

fn build_tls_client() -> (Http1Client, TlsConnector) {
    let tls = TlsConfig.client()
        .with_root_certs(SystemCerts.load())
        .with_min_version(TlsVersion.Tls12)
        .with_alpn(["http/1.1"]);

    let client = Http1Client.new().with_tls_config(tls.clone());
    let connector = TlsConnector.from_config(tls);
    (client, connector)
}
```

### Reintentos con retroceso exponencial {#retries-with-exponential-backoff}

Para fallos HTTP asíncronos transitorios, reintenta con retardo exponencial
acotado usando `core.async.timer.sleep_ms`:

```verum
mount core.async.timer.sleep_ms;
mount core.net.{Http1Client, HttpError};

async fn robust_get(client: &Http1Client, url: Text) -> Result<Text, HttpError> {
    let max_attempts = 5;
    let mut delay_ms = 200;
    let max_delay_ms = 5_000;
    let mut attempt = 0;

    loop {
        match client.get(url.clone()).await {
            Result.Ok(resp) => return Result.Ok(resp.body_text()),
            Result.Err(err) => {
                attempt += 1;
                if attempt >= max_attempts {
                    return Result.Err(err);
                }
                sleep_ms(delay_ms).await;
                delay_ms = (delay_ms * 2).min(max_delay_ms);
            }
        }
    }
}
```

Para bucles de reintento síncronos que devuelven `Result<T, Text>`,
`core.async.spawn_with.execute_with_retry_config(f, RetryConfig.new(5, 200, 5_000, 2))`
proporciona un auxiliar integrado de retroceso exponencial con un
`backoff_factor` entero.

### Descarga {#download}

:::caution{title="Las descargas se almacenan en búfer"}
`Response` almacena en memoria el cuerpo completo. Usa `resp.body_bytes()` para
tomar prestado `&[Byte]`, `resp.body_text()` para decodificar como `Text`, o
`resp.into_body()` para tomar posesión del `List<Byte>`. Lee `resp.headers()`
antes de llamar a `into_body()`. `Http1Client` impone un límite de 32 MiB al
cuerpo de la respuesta y devuelve `HttpError.BodyTooLarge` por encima de ese
límite.
:::

```verum
mount core.io.file;
mount core.io.path.Path;
mount core.net.Http1Client;

async fn download(client: &Http1Client, url: Text, dst: &Path) -> Result<(), Text> {
    let resp = client.get(url).await.map_err(|e| f"{e}")?;
    if !resp.is_success() {
        return Result.Err(f"HTTP {resp.status_code().code()}");
    }
    // `core.io.file.write_bytes` es una función libre que recibe `&Text`.
    file.write_bytes(&dst.to_text(), resp.body_bytes()).map_err(|e| f"{e}")?;
    Result.Ok(())
}
```

### Pruebas — inyectar un mock {#testing-inject-a-mock}

Como `HttpClient` es un protocolo, cualquier invocador genérico (o `context` de
aplicación) puede aceptar una implementación simulada en memoria en las pruebas
sin abrir ningún socket:

```verum
mount core.net.{HttpClient, HttpError, Request, Response};
mount core.net.weft.response_ext.resp_text;

type MockHttp is {
    responses: Map<Text, Response>,
};

implement HttpClient for MockHttp {
    async fn send(&self, request: Request) -> Result<Response, HttpError> {
        let (_method, url, _ver, _headers, _body) = request.into_parts();
        match self.responses.get(url.clone()) {
            Maybe.Some(resp) => Result.Ok(resp.clone()),
            Maybe.None => Result.Err(HttpError.InvalidResponse(f"unmocked URL: {url}")),
        }
    }
}

async fn fetch_text<C: HttpClient>(client: &C, url: Text) -> Result<Text, HttpError> {
    let resp = client.send(Request.get(url)).await?;
    Result.Ok(resp.body_text())
}

@test
async fn uses_mock_response() {
    let mut responses: Map<Text, Response> = Map.new();
    responses.insert("https://example.test/a", resp_text("A"));
    let mock = MockHttp { responses: responses };

    let body = fetch_text(&mock, "https://example.test/a").await.unwrap();
    assert_eq(body, "A");
}
```

### Véase también {#see-also}

- **[`stdlib/net`](/es/docs/stdlib/net)** — `Http1Client`, `Request`,
  `Response`, `ClientConfig` y configuración TLS.
- **[`stdlib/http2`](/es/docs/stdlib/http2)** — tramado HTTP/2 y HPACK.
- **[Resiliencia](/es/docs/cookbook/resilience)** — reintentos, disyuntores,
  tiempos límite.
- **[Servidor HTTP](/es/docs/cookbook/http-server)** — el lado del servidor.
