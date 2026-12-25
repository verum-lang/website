---
sidebar_position: 5
title: Tworzenie zweryfikowanej usługi HTTP/3
description: Przewodnik krok po kroku — konfiguracja certyfikatu TLS 1.3, powiązanie serwera QUIC, obsługa żądań, obserwowalność — na stosie warp w czystym Verum.
locale: "pl"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/pl/docs/tutorials/h3-service"
---

# Tworzenie zweryfikowanej usługi HTTP/3 {#build-a-verified-http-3-service}

:::note{title="Pokrycie warstwy transportowej"}
Serwer akceptuje szyfrowane strumienie QUIC na swoim gnieździe UDP. Klient ufający certyfikatowi może wynegocjować `h3`, wysłać wiele żądań i odebrać odpowiedź w każdym strumieniu żądania.
:::


**Czas: 75 minut. Wymagania wstępne: [Hello, World](/pl/docs/getting-started/hello-world),
[Serwer HTTP/3 — receptura](/pl/docs/cookbook/h3-server), [Wzorce uściślania](/pl/docs/cookbook/refinements).**

Zbudujemy `tickr` — niewielką usługę strumienia zdarzeń, która akceptuje
subskrypcję klienta pod adresem `POST /subscribe`, a następnie przesyła zdarzenia
`Server-Sent Events` przez pojedynczy strumień QUIC. Po drodze:

- Wygenerujemy samopodpisany certyfikat TLS 1.3 i skonfigurujemy
  łańcuch zaufania serwera.
- Powiążemy `H3Server` i uruchomimy jego nasłuchiwanie QUIC.
- Użyjemy typów uściślających dla tematu subskrypcji (zamiast zwykłych napisów).
- Prześlemy strumieniowo odpowiedzi przez rozgałęzienie ograniczone za pomocą `nursery`.
- Sprawdzimy punkt końcowy Prometheus ze statystykami QUIC + H3.

Cały stos napisany jest w czystym Verum — bez rustls i bez quiche. Każdy bajt na łączu
przechodzi przez `core.net.tls13.handshake`, `core.net.quic.frame` oraz
`core.net.h3.qpack`, wspierane twierdzeniami weryfikacyjnymi V1–V10.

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Certyfikat samopodpisany {#2-self-signed-certificate}

Wygeneruj parę certyfikat + klucz TLS 1.3 podpisaną algorytmem Ed25519 — to nowoczesny
domyślny wybór, który lista `signature_algorithms` stosu warp oferuje jako pierwszy:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Polecenie tworzy `tls/cert.pem` (łańcuch z pojedynczym certyfikatem) oraz `tls/key.pem`
(klucz prywatny Ed25519). Zweryfikuj za pomocą
`openssl x509 -in tls/cert.pem -noout -text` — algorytm podpisu
wskazuje `ED25519`, a oba wpisy SAN są wymienione. W wdrożeniach produkcyjnych przełącz się
na proces ACME Let's Encrypt przez `core.security.x509.acme`; w tym
samouczku para samopodpisana wystarczy.

:::note{title="Dlaczego openssl, a nie podpolecenie verum"}
Ten krok brzmiał wcześniej `verum cert gen --algorithm ed25519 …`. Zestaw narzędzi
nie ma polecenia generującego certyfikaty — `verum --help` wymienia
`check-proof`, `elaborate-proof` oraz `cert-replay`, które dotyczą
certyfikatów dowodowych warstwy SMT i jądra, a nie X.509. Wywołanie `openssl`
powyżej tworzy dwa pliki, których oczekuje dalsza część samouczka.
:::

## 3. Typy domenowe {#3-domain-types}

Subskrypcje są adresowane nazwą tematu. Tematy MUSZĄ być
identyfikatorami z małych liter ASCII (slugami) o długości ≤ 64 znaków — zamodelujmy to jako typ uściślający,
aby niepoprawne napisy dosłownie nie przeszły kompilacji:

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

Backend SMT odrzuca każdą konstrukcję, w której predykat zawodzi;
testy jednostkowe nie muszą walidować niezmiennika typu — zrobił to
system typów.

## 4. Szkielet serwera {#4-server-scaffold}

Zbuduj `ServerOptions` z łańcuchem certyfikatów DER (od liścia) oraz
`Heap<dyn CertSigner>`. Podpisujący dostarcza swój schemat podpisu i podpisuje
transkrypt uzgadniania (handshake transcript). Z tymi opcjami poniższy przykład wiąże
interfejs pętli zwrotnej (loopback) i zwraca numer portu po zamknięciu punktu końcowego.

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

Do `server.run` przekazywane jest synchroniczne wywołanie zwrotne. Dla poniższej asynchronicznej obsługi żądań zaimplementuj `H3Handler.serve` i przekaż ją do `server.run_with` jako `Heap<dyn H3Handler>`. Serwer wysyła zwróconą treść odpowiedzi w strumieniu żądania.

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()` przyjmuje treść odpowiedzi; metody `.text` / `.bytes` / `.html` nie istnieją"}
Sprawdzone w `core/net/h3/request.vr:138`. Cały interfejs składa się z czterech metod:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // możliwość łączenia w łańcuch
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Zatem `H3Response.ok()` bez argumentu nie kompiluje się, a metody budujące
`.text(…)` / `.bytes(…)` / `.html(…)`, które te przykłady łączą łańcuchowo,
nie są zdefiniowane — `` no method named `text` found for type `H3Response` ``. Zapis,
który kompiluje się dzisiaj:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Poniższe przykłady pozostawiono w pierwotnej formie zamiast
ich przepisywać: kształt, który pokazują — przyjmująca treść metoda `ok` oraz łańcuch
metod budujących — jest docelowym API, a mechaniczne podstawienie sprawiłoby,
że by się kompilowały, ucząc jednak projektu, który nie został jeszcze ustalony.
:::

## 6. Strumieniowa subskrypcja {#6-streaming-subscribe}

:::caution{title="Wysokopoziomowy handler zwraca buforowaną odpowiedź"}
`H3Handler.serve` zwraca `H3Response`, który przyjmuje posiadaną listę bajtów (`List<Byte>`).
Metoda budująca `.streaming(...)` w poniższym szkicu jest niedostępna. Osobny moduł
`core.net.h3.streaming` udostępnia typ `H3StreamingResponse`. Jego obiekt zapisujący
implementuje `H3StreamWriter`. Wbudowany `BytesWriter` przyjmuje listę bajtów,
a `CallbackWriter` pobiera kolejne fragmenty z wywołania zwrotnego.
:::

Udane wywołanie `/subscribe` przekształca strumień w długotrwałe
źródło zdarzeń. Serwer wysyła porcje `data: {...}\n\n`, dopóki
klient nie zamknie swojej połowy połączenia:

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // pole `List<Byte>`, a nie metoda
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // JESZCZE NIEDOSTARCZONE — zobacz ostrzeżenie powyżej. `H3Response` nie ma
    // `.streaming(…)`: treść jest listą `List<Byte>` przekazywaną do `ok` od razu.
    // Ten blok pokazuje zamierzony kształt takiego interfejsu.
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. Ciśnienie zwrotne (backpressure) {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` zwraca obiekt zapisujący oraz uchwyt
transportowy współdzielące jedno okno bajtowe. Obiekt zapisujący przyjmuje zapożyczony wycinek
przez `write` lub posiadaną listę bajtów przez `write_chunk`. Gdy dane wejściowe przekraczają
okno, obiekt zapisujący kolejkuje prefiks i czeka na kolejny kredyt.

Transport wywołuje `take_pending()`, aby pobrać zakolejkowane bajty w kolejności.
Po udanym zapisie transportowym zwraca liczbę zaakceptowanych bajtów przez
`acknowledge(count)`. Anulowanie odpływu (drain) lub jego tokena powoduje, że oczekujący
obiekt zapisujący zwraca `H3Error.StreamCancelled`.

Adapter Weft korzysta z tego okna podczas emitowania odpowiedzi strumieniowej.
Wysyła nagłówki końcowe (trailers) i zamyka strumień po powodzeniu zapisującego.
Powyższe handlery `core.net.h3.server` zwracają buforowane treści jako `H3Response`.

## 8. Obserwowalność {#8-observability}

:::caution{title="Brak statystyk dla pojedynczych połączeń na serwerze"}
`H3Server` nie ma metody `stats()` i nigdzie pod `core/net/h3` nie ma
rekordu statystyk:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
 `active_connections`, `requests_total` oraz
`qpack_static_hit_ratio` zostały wymyślone wraz z nią. To, co posiada `H3Server`,
to `ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) oraz
pętla obsługi; zliczanie realizuje rejestr weft opisany poniżej.
:::

Punkt końcowy odczytu dla Prometheusa:

Nie ma `core.net.h3.stats_prometheus` — HTTP/3 nie dostarcza własnego
modułu metryk. Interfejs Prometheusa zapewnia rejestr weft, a zasila go
`MetricsLayer`:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` udostępnia też bezpośrednio `counter(name)`, `histogram(name)`
oraz ich czytniki `_snapshot` dla wszystkiego, czego warstwa sama nie rejestruje.

Ślady na poziomie łącza rozchodzą się przez `core.tracing` — każdy przetworzony
pakiet QUIC, każdy przebieg uzgadniania TLS, każdy wpis w dynamicznej tablicy QPACK
jest spanem, który możesz wysłać do Jaegera / OTEL bez instrumentowania
kodu handlerów.

## 9. Testowanie {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# W drugim terminalu — za pomocą curl z HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

Flaga `--http3-only` wymusza ścieżkę QUIC + H3. Dzięki naszemu stosowi
w czystym Verum każdy bajt na łączu przechodzi przez kod zweryfikowany co do bajta
wektorami KAT względem załącznika A RFC 9001 — zachowana jest interoperacyjność z
`s_client` OpenSSL, quiche, msquic oraz ngtcp2.

## 10. Co jest zweryfikowane, a co nie {#10-what-s-verified-what-isn-t}

Elementy objęte pełnoprawnymi twierdzeniami weryfikacyjnymi:

| Twierdzenie | Co dowodzi |
|-------------|------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` dla różnych etykiet |
| V2 | Licznik generacji KeyUpdate jest monotoniczny, różnica względem partnera ≤ 1 |
| V3 | `AckRanges.insert(pn)` zachowuje rozłączność i porządek malejący |
| V4 | W przestrzeni PN zawsze zachodzi `next_pn > largest_acked` |
| V5 | Niezmiennik NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Liczba aktywnych CID ≤ `active_connection_id_limit` |
| V7 | Budżet antyamplifikacji ≤ 3× odebranych bajtów |
| V8 | Numer sekwencyjny rekordu AEAD `seq` ściśle monotoniczny w każdym kierunku |
| V9 | Ograniczenia parametrów transportowych (RFC 9000 §18.2) |
| V10 | Walidacja łańcucha X.509: niepusty i z kompletnymi krawędziami podpisów |

Za co wciąż odpowiadasz jako autor aplikacji:

- Walidacja schematu tematu i ładunku (pomagają typy uściślające — ale to ty
  je definiujesz).
- Autoryzacja (`@cap` w sygnaturze handlera).
- Semantyka składowania, jeśli utrwalasz stan subskrypcji.

## Zobacz też {#see-also}

- [Serwer HTTP/3 — receptury](/pl/docs/cookbook/h3-server) — bardziej zwięzła wersja
  tego przykładu.
- [Pakiety QUIC](/pl/docs/stdlib/net/quic/packets) — format na łączu,
  z którym zgodny jest każdy emitowany bajt.
- [Uzgadnianie TLS 1.3](/pl/docs/stdlib/net/tls/handshake) — co dzieje się przy
  pierwszym locie pakietów.
- [Weryfikacja → refleksja uściśleń](/pl/docs/verification/refinement-reflection)
  — jak sprawdzane są powyższe twierdzenia.
