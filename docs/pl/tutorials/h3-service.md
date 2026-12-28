---
sidebar_position: 5
title: Tworzenie zweryfikowanej usługi HTTP/3
description: Przewodnik krok po kroku — konfiguracja certyfikatu TLS 1.3, powiązanie serwera QUIC, obsługa żądań, strumieniowanie i obserwowalność — na stosie Weft i HTTP/3 w czystym Verum.
locale: "pl"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/pl/docs/tutorials/h3-service"
---

# Tworzenie zweryfikowanej usługi HTTP/3 {#build-a-verified-http-3-service}

:::note{title="Pokrycie warstwy transportowej"}
Serwer akceptuje szyfrowane strumienie QUIC na swoim gnieździe UDP. Klient ufający certyfikatowi może wynegocjować `h3`, wysłać wiele żądań i odebrać odpowiedź w każdym strumieniu żądania.
:::

**Czas: 75 minut. Wymagania wstępne: [Hello, World](/pl/docs/getting-started/hello-world),
[Serwer HTTP/3 — receptura](/pl/docs/cookbook/h3-server), [Wzorce uściślania](/pl/docs/cookbook/refinements).**

Zbudujemy `tickr` — zwięzłą usługę HTTP/3 z punktami końcowymi zdrowia i
metryk Prometheusa oraz walidowanym punktem końcowym subskrypcji. Po drodze:

- Wygenerujemy samopodpisany certyfikat TLS 1.3 z kluczem Ed25519 i
  skonfigurujemy `ServerOptions`.
- Powiążemy `H3Server` i zaimplementujemy `H3Handler` nad `H3Request` oraz
  `H3Response`.
- Zamodelujemy tematy subskrypcji jako typy uściślające (zamiast zwykłych napisów).
- Zaimplementujemy strumieniowane ciała odpowiedzi za pomocą `H3StreamingResponse`,
  `H3StreamWriter` oraz `H3DataSink`.
- Udostępnimy metryki Prometheusa za pomocą `WeftMetricsRegistry` i `MetricsLayer`
  oraz połączymy aplikacje Weft z HTTP/3 poprzez `WeftH3Server`.

Cały stos napisany jest w czystym Verum — bez żadnej zewnętrznej biblioteki TLS ani QUIC.
Każdy bajt na łączu przechodzi przez `core.net.tls13.handshake`,
`core.net.quic.frame` oraz `core.net.h3.qpack`, wspierane twierdzeniami
weryfikacyjnymi V1–V10.

## Szybki start {#quick-start}

Przetestuj w trybie offline czysty handler trasowania HTTP/3 dla `tickr` oraz
uściślony typ domenowy `TopicName`, zanim podłączysz TLS i gniazda UDP:

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

## 1. Szablon projektu {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

Biblioteka standardowa `core` jest wbudowana w zestaw narzędzi (`verum new` zapisuje też domyślnie `stdlib = "0.1"` w sekcji `[dependencies]` na potrzeby przypięcia wersji w manifeście, jednak moduły `core.*` rozwiązują się automatycznie bez dodawania dodatkowych zależności).

## 2. Certyfikat samopodpisany {#2-self-signed-certificate}

Wygeneruj certyfikat TLS 1.3 i klucz prywatny podpisany algorytmem Ed25519 —
domyślnym algorytmem podpisu preferowanym przez uzgadnianie TLS 1.3 w Verum
(`core.net.tls13`):

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Polecenie tworzy `tls/cert.pem` (łańcuch z jednym certyfikatem) oraz
`tls/key.pem` (klucz prywatny Ed25519). Zweryfikuj za pomocą
`openssl x509 -in tls/cert.pem -noout -text` — algorytm podpisu
wskaże `ED25519`, a oba wpisy SAN będą widoczne. Na potrzeby wdrożeń
produkcyjnych pozyskuj certyfikaty podpisane przez urząd CA (na przykład
przez zewnętrznego klienta ACME) i wczytuj łańcuch PEM za pomocą
`core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Typy domenowe {#3-domain-types}

Subskrypcje są adresowane nazwą tematu. Tematy muszą być małoliterowymi
identyfikatorami ASCII o długości od 1 do 64 bajtów — zamodeluj to jako
typ uściślający, aby niepoprawne napisy były odrzucane na granicy:

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

Po skonstruowaniu wartości `TopicName` dalsze procedury obsługi nie muszą
jej ponownie walidować — uściślenie podróżuje razem z typem.

## 4. Szkielet serwera {#4-server-scaffold}

Zbuduj `ServerOptions` z łańcuchem certyfikatów DER zaczynającym się od
liścia (wczytanym przez `Certificate.from_pem_chain` i skonwertowanym za
pomocą `.der_bytes()`) oraz `Heap<dyn CertSigner>`, który podpisuje
transkrypt uzgadniania TLS 1.3. Z tymi opcjami `H3Server.bind` otwiera
gniazdo UDP:

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## 5. Obsługa żądań {#5-request-handling}

Do `server.run` można przekazać synchroniczne wywołanie zwrotne
`fn(H3Request) -> H3Response`. Dla asynchronicznych procedur obsługi
zaimplementuj `H3Handler.serve` i przekaż `Heap<dyn H3Handler>` do
`server.run_with`.

`H3Request` utrzymuje swoje pola jako prywatne i przenosi własność przez
`req.into_parts()` (lub pożycza ładunek przez `req.body_bytes()`).
`H3Response` udostępnia `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)` oraz łańcuchowe
`.with_header(name: Text, value: Text)`:

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. Odpowiedzi strumieniowe {#6-streaming-responses}

:::caution{title="Buforowane H3Handler.serve a strumieniowe H3StreamingResponse"}
`H3Handler.serve` zwraca buforowane `H3Response`, które przechowuje całe
swoje ciało jako `List<Byte>`. Długowieczne lub porcjowane ciała odpowiedzi —
takie jak Server-Sent Events czy duże pobierania — korzystają z
`H3StreamingResponse`, `H3StreamWriter` oraz `H3DataSink` z modułu
`core.net.h3.streaming`. Moduł dostarcza również `BytesWriter` (opakowujący
posiadane na własność `List<Byte>`) oraz `CallbackWriter` (pobierający
porcje z wywołania zwrotnego `fn() -> Maybe<List<Byte>> + Send`).
:::

Zaimplementuj `H3StreamWriter`, aby emitować zdarzenia SSE do `H3DataSink`
z kontrolą przepływu (backpressure):

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. Ciśnienie zwrotne (backpressure) {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` zwraca pisarza (`H3DataSink`)
oraz uchwyt transportowy (`H3DataDrain`) współdzielące jedno okno bajtowe.
Pisarz przyjmuje pożyczony wycinek przez `write`, tekst UTF-8 przez
`write_text` lub posiadaną na własność listę bajtów przez `write_chunk`. Gdy
dane wejściowe przekraczają dostępny kredyt, pisarz kolejkuje prefiks i
oczekuje na dodatkowy kredyt.

Transport wywołuje `take_pending()`, aby pobrać zakolejkowane bajty w
kolejności. Po zapisaniu ich do strumienia QUIC zwraca kredyt wywołaniem
`acknowledge(count)`. Anulowanie uchwytu drain lub jego `CancellationToken`
powoduje, że oczekujący pisarz zwraca `Result.Err(H3Error.StreamCancelled)`.

Adapter Weft HTTP/3 korzysta z tego okna podczas emitowania odpowiedzi
strumieniowych, a następnie emituje nagłówki końcowe (trailers) i zamyka
strumień po zwróceniu `Result.Ok(())` przez pisarza.

## 8. Obserwowalność i integracja z Weft {#8-observability-and-weft-integration}

Metryki są zbierane poprzez `core.net.weft.metrics`:
`WeftMetricsRegistry` śledzi nazwane liczniki (`counter`) oraz milisekundowe
histogramy opóźnień (`histogram`), renderuje tekstowy format ekspozycji
Prometheusa przez `render_prometheus()` oraz udostępnia deterministyczne
migawki przez `counter_snapshot()` i `histogram_snapshot()`.

Podczas udostępniania `Handler` lub `Router` z Weft przez HTTP/3 opakuj go
w `MetricsLayer` i zamontuj na `WeftH3Server` (`core.net.weft.h3`):

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

Ślady na poziomie łącza rozchodzą się przez `core.tracing` — przetwarzanie
pakietów QUIC, przebiegi uzgadniania TLS oraz aktualizacje tablicy QPACK
emitują spany bez dodatkowej instrumentacji w kodzie procedur obsługi.

## 9. Testowanie {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# W drugim terminalu — za pomocą curl z HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

Flaga `--http3-only` wymusza ścieżkę QUIC + HTTP/3. Każdy bajt na łączu
przechodzi przez moduły TLS 1.3, QUIC i QPACK napisane w czystym Verum,
które są zgodne z wektorami testowymi z Załącznika A do RFC 9001 pod kątem
współpracy ze standardowymi klientami HTTP/3.

## 10. Co jest zweryfikowane, a co nie {#10-what-s-verified-what-isn-t}

Niezmienniki protokołu poparte pokryciem twierdzeń:

| Twierdzenie | Czego dowodzi |
|---|---|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` dla różnych etykiet |
| V2 | Licznik generacji KeyUpdate jest monotoniczny, luka drugiej strony ≤ 1 |
| V3 | `AckRanges.insert(pn)` zachowuje rozłączność + porządek malejący |
| V4 | W przestrzeni PN zawsze zachodzi `next_pn > largest_acked` |
| V5 | Niezmiennik NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Liczba aktywnych CID ≤ `active_connection_id_limit` |
| V7 | Budżet antyamplifikacji ≤ 3× odebranych bajtów |
| V8 | Numer sekwencyjny rekordu AEAD `seq` ściśle monotoniczny w każdym kierunku |
| V9 | Ograniczenia parametrów transportowych (RFC 9000 §18.2) |
| V10 | Walidacja łańcucha X.509: niepusty + pełna krawędź podpisów |

Za co nadal odpowiadasz jako autor aplikacji:

- Walidacja schematu tematów i ładunku (pomagają typy uściślające, ale to
  Ty definiujesz predykaty).
- Autoryzacja (wstrzyknij `using [Auth]` z `core.context.standard` albo
  egzekwuj kontrolę dostępu w swojej procedurze obsługi / warstwie pośredniej).
- Semantyka składowania danych, jeśli utrwalasz stan subskrypcji.

## Zobacz także {#see-also}

- [Serwer HTTP/3 — książka kucharska](/pl/docs/cookbook/h3-server) — bardziej
  zwięzła wersja tego przykładu.
- [Pakiety QUIC](/pl/docs/stdlib/net/quic/packets) — format przewodowy, z którym
  zgodny jest każdy emitowany bajt.
- [Uzgadnianie TLS 1.3](/pl/docs/stdlib/net/tls/handshake) — co dzieje się w
  pierwszym przebiegu.
- [Weryfikacja → refleksja uściśleń](/pl/docs/verification/refinement-reflection)
  — w jaki sposób sprawdzane są powyższe twierdzenia.
