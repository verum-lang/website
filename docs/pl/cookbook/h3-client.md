---
title: Klient HTTP/3
description: "Wysyłanie żądań HTTP/3 przez QUIC za pomocą core.net.http3.Http3Client oraz konfiguracja niskopoziomowych ustawień, ramkowania i żądań HTTP/3 przez core.net.h3."
locale: "pl"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/pl/docs/cookbook/h3-client"
---

# Klient HTTP/3 {#http-3-client}

Verum dostarcza narzędzia klienta HTTP/3 na dwóch warstwach:

- **`core.net.http3.client.Http3Client`** — kompleksowy (end-to-end) klient HTTP/3 w czystym Verum działający nad `QuicConnection` (RFC 9114 + RFC 9204 QPACK), gotowy do łączenia się z działającymi serwerami QUIC oraz wymiany żądań i odpowiedzi HTTP/3.
- **`core.net.h3`** — kanoniczne przewodowe ramkowanie HTTP/3 (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection` oraz działająca w pamięci fasada `core.net.h3.client.H3Client`.

`core.net.http3.error.Http3ErrorCode` jest bezpośrednim re-eksportem
`core.net.h3.error.H3ErrorCode`, a stałe przewodowe ramek i `SETTINGS` znajdują
się w `core.net.h3.frame`.

## Szybki start {#quick-start}

Skonfiguruj ustawienia RFC 9114 `H3Settings`, utwórz `H3Request`, zakoduj go
w polach nagłówka QPACK i sparsuj z powrotem za pomocą `parse_request_from_fields`:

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

## Żądania HTTP/3 end-to-end za pomocą `Http3Client` {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` ustanawia połączenie QUIC
(automatycznie dodając ALPN `"h3"`, jeśli `config.alpn` jest puste), otwiera
trzy jednokierunkowe strumienie z RFC 9114 §6.2 (sterujący z `SETTINGS`,
kodera QPACK oraz dekodera QPACK) i zwraca wielokrotnego użytku uchwyt
klienta.

Wysyłaj żądania wywołaniem `client.request(method, &path, &headers, body_slice).await?`
i zamykaj połączenie czysto za pomocą `client.close().await?`:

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

    // 1. Żądanie GET
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. Żądanie POST z ładunkiem JSON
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

Badaj `Http3Response` bezpośrednio poprzez jego pola publiczne:

| Pole | Typ | Opis |
| --- | --- | --- |
| `status` | `StatusCode` | Zdekodowany status HTTP (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Nagłówki odpowiedzi w kolejności na łączu (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | Kompletny ładunek odpowiedzi złożony z ramek `DATA`. |
| `trailers` | `List<HeaderField>` | Końcowe nagłówki wysłane po `DATA`, jeśli wystąpiły. |

## Obsługa `Http3Error` i przewodowych kodów błędów {#handling-http3error-and-wire-error-codes}

Operacje na `Http3Client` zwracają `Result<T, Http3Error>` (`core.net.http3.error`).
Dopasowuj warianty `Http3Error` i porównuj `Http3ErrorCode` ze stałymi
RFC 9114 §8.1 i RFC 9204 §6:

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

Warianty `Http3Error` to `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore` oraz `Closed`.

## Niskopoziomowe ustawienia, żądania i ramkowanie `core.net.h3` {#low-level-core-net-h3-settings-requests-and-framing}

Używaj `core.net.h3` bezpośrednio podczas budowania własnych automatów stanu
HTTP/3, testowania kodeków przewodowych QPACK / ramek albo sterowania
`H3Connection` nad własnym transportem.

### Konfiguracja limitu sekcji pól {#configure-a-field-section-limit}

Rozgłaszaj limit 32 KiB dla nieskompresowanych sekcji pól przesyłanych przez
drugą stronę. `H3Settings.defaults()` pomija to ustawienie
(`field_section_limit()` zwraca `Maybe.None`). Przekazanie `0_u64` rozgłasza
skończony limit równy 0 bajtów; wartości powyżej `QUIC_VARINT_MAX` (2⁶² − 1)
zwracają `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Przekaż zwrócone ustawienia do `ClientOptions.default().with_settings(settings)`
podczas konfiguracji struktury opcji `core.net.h3.client`.
`ClientOptions.default()` startuje z pustym magazynem zaufania
(`TrustStore.empty()`), ALPN `[b"h3"]`, czasem `idle_timeout` równym
30 sekund, `connect_timeout` równym 10 sekund oraz `verify_hostname: true`;
wywołaj `ClientOptions.with_system_trust()`, aby wczytać systemowe kotwice
zaufania, gdy są dostępne.

### Budowanie `H3Request` i inspekcja `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` buduje żądanie HTTPS GET. Użyj
`H3Request.post(authority, path, body)` dla posiadanego na własność ciała
`List<Byte>` i łącz wywołania `with_header(name, value)`, aby dodać zwykłe
nagłówki. `to_field_list()` emituje najpierw cztery pseudonagłówki żądania
(`:method`, `:scheme`, `:authority`, `:path`), a następnie zwykłe nagłówki w
kolejności wstawiania.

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

W `H3Response` pole `status` ma typ `UInt16`, `body` ma typ `List<Byte>`, a
`headers` / `trailers` mają typ `List<QpackHeaderField>`. Konstruuj
odpowiedzi za pomocą `H3Response.ok(body)` lub `H3Response.status(code)` wraz
z `.with_header(name, value)`.

### Fasada `H3Client` w pamięci i sprawdzanie wznawiania sesji {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client a core.net.h3.client.H3Client"}

Do rzeczywistych żądań sieciowych przez QUIC używaj
`core.net.http3.client.Http3Client` (pierwsza sekcja powyżej).
`core.net.h3.client.H3Client` rozwiązuje adres drugiej strony i przygotowuje
w pamięci `H3Connection.new_client(opts.settings)` (udostępniając
`authority()`, `peer_addr()` i `selected_alpn()`), natomiast jego punkty
podpięcia transportu QUIC do wysyłania i odbierania nie są połączone w celu
wymiany bajtów z drugą stroną — wywołanie `send`, `get` lub `post` czeka do
upływu `opts.idle_timeout` i zwraca `H3ClientError.Timeout`.

:::

`H3Client.connect(url_text, opts).await` waliduje adres URL `https` (zwracając
`H3ClientError.UnsupportedScheme` dla każdego innego schematu) i rozwiązuje
adres drugiej strony przez `core.net.dns.resolve_async` (albo parsuje
bezpośrednio literał IPv6 w nawiasach kwadratowych).
`H3Client.connect_resumed(url_text, opts, session, early_data).await` najpierw
sprawdza `early_data.len()` względem `session.early_data_limit()`, zwracając
`H3ClientError.EarlyDataTooLarge` przy przekroczeniu przed delegowaniem do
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

## Zobacz także {#see-also}

- [Przegląd modułu HTTP/3](/pl/docs/stdlib/net/http3/) — kody błędów i automat stanów połączenia.
- [Ramki HTTP/3](/pl/docs/stdlib/net/http3/frames) — przewodowe kodowanie ramek i stałe `SETTINGS`.
- [QPACK](/pl/docs/stdlib/net/http3/qpack) — sposób kompresji nagłówków żądań i odpowiedzi.
- [Klient QUIC](/pl/docs/cookbook/quic-client) — leżący u podstaw transport `QuicConnection`.
- [Serwer HTTP/3](/pl/docs/cookbook/h3-server) — odpowiednik po stronie serwera.
