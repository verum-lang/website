---
title: "Client HTTP/3"
description: "Invia richieste HTTP/3 su QUIC con core.net.http3.Http3Client e configura impostazioni, framing e richieste HTTP/3 di basso livello con core.net.h3."
locale: "it"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/it/docs/cookbook/h3-client"
---

# Client HTTP/3 {#http-3-client}

Verum fornisce strumenti per client HTTP/3 su due livelli:

- **`core.net.http3.client.Http3Client`** — client HTTP/3 end-to-end in puro Verum su `QuicConnection` (RFC 9114 + RFC 9204 QPACK), pronto a connettersi a server QUIC attivi e scambiare richieste e risposte HTTP/3.
- **`core.net.h3`** — framing canonico HTTP/3 a livello wire (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection` e la facciata in memoria `core.net.h3.client.H3Client`.

`core.net.http3.error.Http3ErrorCode` è una riesportazione diretta di
`core.net.h3.error.H3ErrorCode`, e le costanti wire di frame / `SETTINGS`
risiedono in `core.net.h3.frame`.

## Avvio rapido {#quick-start}

Configura `H3Settings` secondo la RFC 9114, costruisci una `H3Request`,
codificala in campi header QPACK e analizzala nuovamente con
`parse_request_from_fields`:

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

## Richieste HTTP/3 end-to-end con `Http3Client` {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` stabilisce una connessione QUIC
(aggiungendo automaticamente ALPN `"h3"` se `config.alpn` è vuoto), apre i tre
stream unidirezionali previsti dalla RFC 9114 §6.2 (controllo con `SETTINGS`,
encoder QPACK e decoder QPACK) e restituisce un handle client riutilizzabile.

Invia richieste con `client.request(method, &path, &headers, body_slice).await?`
e chiudi in modo pulito con `client.close().await?`:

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

    // 1. Richiesta GET
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. Richiesta POST con payload JSON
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

Ispeziona `Http3Response` direttamente attraverso i suoi campi pubblici:

| Campo | Tipo | Descrizione |
| --- | --- | --- |
| `status` | `StatusCode` | Stato HTTP decodificato (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Intestazioni della risposta in ordine wire (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | Payload completo della risposta riassemblato dai frame `DATA`. |
| `trailers` | `List<HeaderField>` | Eventuali intestazioni trailer inviate dopo `DATA`. |

## Gestione di `Http3Error` e codici di errore wire {#handling-http3error-and-wire-error-codes}

Le operazioni di `Http3Client` restituiscono `Result<T, Http3Error>`
(`core.net.http3.error`). Esegui il match sulle varianti di `Http3Error` e
confronta `Http3ErrorCode` con le costanti RFC 9114 §8.1 e RFC 9204 §6:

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

Le varianti di `Http3Error` sono `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore` e `Closed`.

## Impostazioni, richieste e framing `core.net.h3` di basso livello {#low-level-core-net-h3-settings-requests-and-framing}

Usa direttamente `core.net.h3` quando costruisci macchine a stati HTTP/3
personalizzate, testi codec wire QPACK / dei frame oppure piloti `H3Connection`
sul tuo trasporto.

### Configurare un limite per la field section {#configure-a-field-section-limit}

Annuncia un limite di 32 KiB sulle field section non compresse inviate dal peer.
`H3Settings.defaults()` omette l'impostazione (`field_section_limit()`
restituisce `Maybe.None`). Passando `0_u64` si annuncia un limite finito di
zero byte; valori superiori a `QUIC_VARINT_MAX` (2⁶² − 1) restituiscono
`H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Passa le impostazioni restituite a `ClientOptions.default().with_settings(settings)`
quando configuri la struct delle opzioni di `core.net.h3.client`.
`ClientOptions.default()` parte con un trust store vuoto (`TrustStore.empty()`),
ALPN `[b"h3"]`, `idle_timeout` di 30 secondi, `connect_timeout` di 10 secondi
e `verify_hostname: true`; chiama `ClientOptions.with_system_trust()` per
caricare le anchor di fiducia di sistema quando disponibili.

### Costruire una `H3Request` e ispezionare una `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` costruisce una richiesta HTTPS GET. Usa
`H3Request.post(authority, path, body)` per un corpo `List<Byte>` di proprietà
e concatena `with_header(name, value)` per aggiungere intestazioni regolari.
`to_field_list()` emette prima le quattro pseudo-intestazioni di richiesta
(`:method`, `:scheme`, `:authority`, `:path`), seguite dalle intestazioni
regolari in ordine di inserimento.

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

Su `H3Response`, `status` è `UInt16`, `body` è `List<Byte>`, mentre `headers` /
`trailers` sono `List<QpackHeaderField>`. Costruisci le risposte con
`H3Response.ok(body)` o `H3Response.status(code)` più `.with_header(name, value)`.

### Facciata in memoria `H3Client` e controlli di ripresa {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client vs. core.net.h3.client.H3Client"}

Usa `core.net.http3.client.Http3Client` (prima sezione sopra) per le richieste
di rete reali su QUIC. `core.net.h3.client.H3Client` risolve l'indirizzo del
peer e prepara una `H3Connection.new_client(opts.settings)` in memoria
(esponendo `authority()`, `peer_addr()` e `selected_alpn()`), mentre i suoi hook
di invio e ricezione sul trasporto QUIC non sono collegati per scambiare byte
con il peer — chiamare `send`, `get` o `post` attende fino a `opts.idle_timeout`
e restituisce `H3ClientError.Timeout`.

:::

`H3Client.connect(url_text, opts).await` valida un URL `https` (restituendo
`H3ClientError.UnsupportedScheme` per qualsiasi altro schema) e risolve il peer
tramite `core.net.dns.resolve_async` (oppure analizza direttamente un letterale
IPv6 tra parentesi quadre).
`H3Client.connect_resumed(url_text, opts, session, early_data).await` verifica
prima `early_data.len()` rispetto a `session.early_data_limit()`, restituendo
`H3ClientError.EarlyDataTooLarge` in caso di superamento prima di delegare a
`connect`.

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

## Vedi anche {#see-also}

- [Panoramica del modulo HTTP/3](/it/docs/stdlib/net/http3/) — codici di errore e macchina a stati della connessione.
- [Frame HTTP/3](/it/docs/stdlib/net/http3/frames) — codifica wire dei frame e costanti `SETTINGS`.
- [QPACK](/it/docs/stdlib/net/http3/qpack) — come vengono compresse le intestazioni di richiesta e risposta.
- [Client QUIC](/it/docs/cookbook/quic-client) — il trasporto `QuicConnection` sottostante.
- [Server HTTP/3](/it/docs/cookbook/h3-server) — la controparte server.
