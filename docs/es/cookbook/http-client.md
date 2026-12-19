---
title: Cliente HTTP
description: Realiza peticiones GET/POST tipadas con TLS, cabeceras y reintentos.
locale: "es"
canonicalId: "cookbook/http-client"
canonicalSha256: "19711976a65f2270"
slug: "/es/docs/cookbook/http-client"
---

# Cliente HTTP {#http-client}

:::info{title="`Http` es tu contexto, no el de la biblioteca"}
`core.net.http` te ofrece el vocabulario — `Request`, `Response`,
`Headers`, `Method`, `StatusCode`, `HttpUrl`, `Cookie` — y el punto de acoplamiento:

```verum
public type HttpClient is protocol {
    async fn send(&self, request: Request) -> Result<Response, HttpError>;
};
```

No incluye **ningún transporte**, y nada en el árbol implementa ese
protocolo. Por eso `Http` más abajo es un contexto que declaras y suministras con `provide`, de la
manera en que lo usa cada ejemplo en este sitio:

```verum
mount core.net.http.{Request, Response, HttpError};

context Http {
    async fn get(url: &Text) -> Result<Response, HttpError>;
    async fn post(url: &Text) -> RequestBuilder;
}
```

Ese es precisamente el propósito del punto de acoplamiento, no una carencia: el transporte es
intercambiable, y una prueba proporciona uno grabado sin tocar ningún socket.
:::

### GET simple {#simple-get}

```verum
async fn fetch(url: &Text) -> Result<Text, HttpError>
    using [Http]
{
    let resp = Http.get(url).await?;
    Result.Ok(resp.body_text())      // síncrono: el cuerpo ya está aquí
}

async fn main() using [Http] {
    let body = fetch(&"https://example.com/").await.unwrap();
    println(&body);
}
```

### POST JSON {#post-json}

```verum
// `core.net.http.HttpError` describe fallos de TRANSPORTE —
// ConnectionFailed / DnsError / Timeout / InvalidUrl / InvalidResponse /
// IoFailure / TlsError / TooManyRedirects / BodyTooLarge. No lleva ninguna
// variante para un ESTADO HTTP, porque un 401 es un intercambio exitoso.
// Por eso un llamador que quiera reaccionar a códigos de estado declara su propio
// error y conserva el de transporte en su interior.
type ApiError is
    | Transport(HttpError)
    | Unauthorized
    | RateLimited { retry_after_secs: Int }
    | Status(Int)
    | BadPayload(Text);

async fn create_user(name: &Text, email: &Text) -> Result<User, ApiError>
    using [Http]
{
    let body = json#"""{"name": "${name}", "email": "${email}"}""";
    let resp = Http.post(&"https://api.example.com/users")
        .header(&"Content-Type", &"application/json")
        .header(&"Authorization", &f"Bearer {env.var(&\"API_TOKEN\")?}")
        .body(body.to_bytes())
        .send().await
        .map_err(|e| ApiError.Transport(e))?;

    match resp.status_code().code() {
        200..=299 => {
            let text = resp.body_text();
            json.parse<User>(&text).map_err(|e| ApiError.BadPayload(f"{e}"))
        }
        401 => Result.Err(ApiError.Unauthorized),
        429 => {
            // `Headers.get` ya devuelve el PRIMER valor como un
            // `Maybe<&Text>`; `get_all` es el que devuelve cada
            // ocurrencia. No existe `get_first`.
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

No existe `HttpClient.builder()`. `HttpClient` es el protocolo citado
al principio de esta página — un único método `send` y nada más — así que
los tiempos de espera, los límites de redirección, el agente de usuario y el pool de conexiones son ajustes
de **tu** transporte, no de un constructor que te entregue la biblioteca. Dale a tu
implementación el registro de configuración que necesite y suminístrala con `provide`:

```verum
mount core.net.http.{Request, Response, HttpError};

type ClientConfig is {
    timeout_ms: Int,
    max_redirects: Int,
    user_agent: Text,
    max_connections: Int,
};

type MyClient is { config: ClientConfig };

implement HttpClient for MyClient {
    async fn send(&self, request: Request) -> Result<Response, HttpError> {
        // tu transporte, respetando self.config
    }
}

let client = MyClient {
    config: ClientConfig {
        timeout_ms: 10_000,
        max_redirects: 3,
        user_agent: "my-tool/1.0",
        max_connections: 16,
    },
};

provide Http = client in {
    do_work().await
}
```

### Cliente TLS {#tls-client}

```verum
let tls = TlsConfig.client()
    .with_root_certs(SystemCerts.load())
    .with_min_version(TlsVersion.Tls12)
    .with_alpn(&[&"h2", &"http/1.1"]);

// La parte de TLS es real y está disponible; el cliente que la consume es
// tuyo. `TlsConnector.from_config(tls)` es con lo que un transporte envuelve
// un `TcpStream`.
let connector = TlsConnector.from_config(tls);
```

### Reintentos con retroceso exponencial {#retries-with-exponential-backoff}

```verum
async fn robust_get(url: &Text) -> Result<Text, HttpError>
    using [Http]
{
    execute_with_retry_config(|| fetch_once(url),
        RetryConfig {
            max_attempts: 5,
            initial_backoff_ms: 200,
            max_backoff_ms: 5_000,
            backoff_factor: 2.0,
            jitter: true,
        }).await
}

async fn fetch_once(url: &Text) -> Result<Text, HttpError> using [Http] {
    Http.get(url).await?.body_text()
}
```

### Descarga {#download}

:::caution{title="Las descargas se almacenan en búfer"}

El cuerpo completo de la respuesta ya está en memoria. Usa `resp.body_bytes()`
para tomar prestados sus bytes, `resp.body_text()` para decodificarlos como texto, o
`resp.into_body()` para consumir la respuesta y quedarte con su `List<Byte>`.
Si necesitas las cabeceras, tómalas prestadas con `resp.headers()` antes de
consumir la respuesta. Acota el tamaño de descarga en el servidor.

:::

```verum
async fn download(url: &Text, dst: &Path) -> Result<(), Error>
    using [Http, IO]
{
    let resp = Http.get(url).await?;
    if !resp.is_success() {
        return Result.Err(Error.new(&f"HTTP {resp.status_code().code()}"));
    }
    // El cuerpo completo, ya recibido. `write_bytes` es una función LIBRE
    // en `core.io.file` que toma la ruta como `&Text`, no un
    // método de `File`.
    file.write_bytes(&dst.to_text(), resp.body_bytes())?;
    Result.Ok(())
}
```

### Pruebas — inyectar un mock {#testing-inject-a-mock}

```verum
type MockHttp is { responses: Map<Text, Response> };

implement Http for MockHttp { ... }

@test
async fn uses_cached_response() {
    let mock = MockHttp {
        responses: Map.from([
            ("https://a", resp_text("A"))   // core.net.weft.response_ext
        ]),
    };
    provide Http = mock;
    assert_eq(fetch(&"https://a").await.unwrap(), "A".to_string());
}
```

### Véase también {#see-also}

- **[net → HTTP](/es/docs/stdlib/http2)** — API completa de `Request`/`Response`.
- **[Resiliencia](/es/docs/cookbook/resilience)** — reintentos, disyuntores (`circuit breakers`), tiempos de espera.
- **[Servidor HTTP](/es/docs/cookbook/http-server)** — la otra cara.
