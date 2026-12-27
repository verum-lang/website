---
locale: "de"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/de/docs/cookbook/h3-client"
title: "HTTP/3-Client"
description: "HTTP/3-Anfragen über QUIC mit core.net.http3.Http3Client senden sowie Low-Level-HTTP/3-Einstellungen, Framing und Anfragen mit core.net.h3 konfigurieren."
---

# HTTP/3-Client {#http-3-client}

Verum stellt Werkzeuge für HTTP/3-Clients auf zwei Schichten bereit:

- **`core.net.http3.client.Http3Client`** — durchgehender reiner Verum-HTTP/3-Client über `QuicConnection` (RFC 9114 + RFC 9204 QPACK), bereit für den Aufbau von Verbindungen zu laufenden QUIC-Servern und den Austausch von HTTP/3-Anfragen und -Antworten.
- **`core.net.h3`** — kanonisches HTTP/3-Framing auf Leitungsebene (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection` sowie die In-Memory-Fassade `core.net.h3.client.H3Client`.

`core.net.http3.error.Http3ErrorCode` ist ein direkter Re-Export von
`core.net.h3.error.H3ErrorCode`, und Konstanten für Frames bzw. `SETTINGS`
liegen in `core.net.h3.frame`.

## Schnellstart {#quick-start}

Konfigurieren Sie RFC-9114-`H3Settings`, erstellen Sie ein `H3Request`,
kodieren Sie es in QPACK-Header-Felder und parsen Sie es mit
`parse_request_from_fields` wieder zurück:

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

## Durchgehende HTTP/3-Anfragen mit `Http3Client` {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` baut eine QUIC-Verbindung auf
(wobei ALPN `"h3"` automatisch ergänzt wird, falls `config.alpn` leer ist),
öffnet die drei unidirektionalen Streams gemäß RFC 9114 §6.2 (Control mit
`SETTINGS`, QPACK-Encoder und QPACK-Decoder) und liefert ein
wiederverwendbares Client-Handle zurück.

Senden Sie Anfragen über
`client.request(method, &path, &headers, body_slice).await?` und schließen Sie
die Verbindung sauber mit `client.close().await?`:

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

    // 1. GET-Anfrage
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. POST-Anfrage mit JSON-Nutzlast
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

Lesen Sie `Http3Response` direkt über seine öffentlichen Felder aus:

| Feld | Typ | Beschreibung |
| --- | --- | --- |
| `status` | `StatusCode` | Dekodierter HTTP-Status (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Antwort-Header in Wire-Reihenfolge (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | Vollständige Antwortnutzlast, aus `DATA`-Frames zusammengesetzt. |
| `trailers` | `List<HeaderField>` | Nachgestellte Header nach `DATA`, sofern vorhanden. |

## Umgang mit `Http3Error` und Wire-Fehlercodes {#handling-http3error-and-wire-error-codes}

Operationen auf `Http3Client` liefern `Result<T, Http3Error>`
(`core.net.http3.error`). Verzweigen Sie auf Varianten von `Http3Error` und
vergleichen Sie `Http3ErrorCode` mit den Konstanten aus RFC 9114 §8.1 und
RFC 9204 §6:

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

Die Varianten von `Http3Error` sind `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore` und `Closed`.

## Low-Level-Einstellungen, -Anfragen und -Framing in `core.net.h3` {#low-level-core-net-h3-settings-requests-and-framing}

Nutzen Sie `core.net.h3` direkt, wenn Sie eigene HTTP/3-Zustandsautomaten
bauen, QPACK-/Frame-Wire-Codecs testen oder `H3Connection` über einen eigenen
Transport antreiben.

### Begrenzung der Feldsektion konfigurieren {#configure-a-field-section-limit}

Kündigen Sie eine Obergrenze von 32 KiB für unkomprimierte Feldsektionen der
Gegenseite an. `H3Settings.defaults()` lässt die Einstellung aus
(`field_section_limit()` liefert `Maybe.None`). Die Übergabe von `0_u64`
kündigt eine endliche Null-Byte-Grenze an; Werte oberhalb von `QUIC_VARINT_MAX`
(2⁶² − 1) geben `H3Error.SettingOutOfRange` zurück.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Übergeben Sie die zurückgegebenen Einstellungen an
`ClientOptions.default().with_settings(settings)`, wenn Sie das Options-Struct
von `core.net.h3.client` konfigurieren. `ClientOptions.default()` startet mit
einem leeren Trust-Store (`TrustStore.empty()`), ALPN `[b"h3"]`, einem
`idle_timeout` von 30 Sekunden, einem `connect_timeout` von 10 Sekunden und
`verify_hostname: true`; rufen Sie `ClientOptions.with_system_trust()` auf, um
Vertrauensanker des Systems zu laden, sofern verfügbar.

### `H3Request` erstellen und `H3Response` inspizieren {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` erstellt eine HTTPS-GET-Anfrage. Nutzen Sie
`H3Request.post(authority, path, body)` für einen eigenen `List<Byte>`-Body und
verketten Sie `with_header(name, value)`, um reguläre Header hinzuzufügen.
`to_field_list()` gibt zuerst die vier Anfrage-Pseudo-Header (`:method`,
`:scheme`, `:authority`, `:path`) aus, gefolgt von regulären Headern in
Einfügereihenfolge.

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

Auf `H3Response` ist `status` vom Typ `UInt16`, `body` vom Typ `List<Byte>`,
und `headers` sowie `trailers` sind `List<QpackHeaderField>`. Erstellen Sie
Antworten mit `H3Response.ok(body)` oder `H3Response.status(code)` plus
`.with_header(name, value)`.

### In-Memory-Fassade `H3Client` und Resumption-Prüfungen {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client vs. core.net.h3.client.H3Client"}

Verwenden Sie `core.net.http3.client.Http3Client` (erster Abschnitt oben) für
echte Netzwerkanfragen über QUIC. `core.net.h3.client.H3Client` löst die
Adresse der Gegenseite auf und bereitet eine In-Memory-Instanz von
`H3Connection.new_client(opts.settings)` vor (mit `authority()`, `peer_addr()`
und `selected_alpn()`), während seine QUIC-Sende-/-Empfangs-Transport-Hooks
nicht für den Byte-Austausch mit einer Gegenseite verdrahtet sind — der
Aufruf von `send`, `get` oder `post` wartet bis `opts.idle_timeout` und gibt
`H3ClientError.Timeout` zurück.

:::

`H3Client.connect(url_text, opts).await` validiert eine `https`-URL (und
liefert `H3ClientError.UnsupportedScheme` für jedes andere Schema) und löst die
Gegenseite über `core.net.dns.resolve_async` auf (oder parst ein geklammertes
IPv6-Literal direkt). `H3Client.connect_resumed(url_text, opts, session,
early_data).await` prüft zunächst `early_data.len()` gegen
`session.early_data_limit()` und liefert bei Überschreitung
`H3ClientError.EarlyDataTooLarge` zurück, bevor an `connect` delegiert wird.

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

## Siehe auch {#see-also}

- [HTTP/3-Modulübersicht](/de/docs/stdlib/net/http3/) — Fehlercodes und Verbindungs-Zustandsautomat.
- [HTTP/3-Frames](/de/docs/stdlib/net/http3/frames) — Wire-Frame-Kodierung und `SETTINGS`-Konstanten.
- [QPACK](/de/docs/stdlib/net/http3/qpack) — wie Anfrage- und Antwort-Header komprimiert werden.
- [QUIC-Client](/de/docs/cookbook/quic-client) — der zugrundeliegende `QuicConnection`-Transport.
- [HTTP/3-Server](/de/docs/cookbook/h3-server) — das Server-Gegenstück.
