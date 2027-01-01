---
sidebar_position: 1
title: "core.net.h3 i core.net.http3 — HTTP/3 + QPACK"
description: "HTTP/3 (RFC 9114), QPACK (RFC 9204), rozszerzalne priorytety (RFC 9218), server push, strumieniowanie oraz WebTransport nad QUIC w czystym Verum."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą we wszystkich zestawach HTTP/3 i QPACK: core.net.h3.error oraz core.net.http3.qpack są stabilne, a parasolowe zestawy net/h3 i net/http3 oraz h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} i http3/{client, error, frame, server} mają pokrycie częściowe; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/pl/docs/stdlib/net/http3"
---

# `core.net.h3` i `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Stos HTTP/3 w czystym Verum (**Pierścień 5 — domain** w `core/rings.toml`)
implementuje HTTP/3, kompresję nagłówków QPACK, rozszerzalne priorytety,
server push, piszące obiekty strumieniowych odpowiedzi oraz WebTransport nad
[`core.net.quic`](/pl/docs/stdlib/net/quic/).

## Wybór warstwy HTTP/3 {#choosing-an-http3-layer}

| Potrzeba | Przestrzeń nazw | Główne typy i punkty wejścia |
| --- | --- | --- |
| Klient lub serwer HTTP/3 na żywo nad gniazdami QUIC/UDP | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Maszyna stanów RFC 9114 bez-I/O, własne transporty lub testy deterministyczne | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Bezstanowa lub dynamiczna kompresja nagłówków QPACK (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Rozszerzalne priorytety HTTP (RFC 9218) i harmonogramowanie w Weft | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Server push, ciała strumieniowane z ciśnieniem zwrotnym lub WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Szybki start {#quick-start}

Skonstruuj `H3Response` z powtórzonymi nagłówkami, zwiastunami (trailers) oraz jawnym limitem sekcji pól `H3Settings` bez otwierania gniazda UDP:

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## Zgodność ze specyfikacjami {#specification-alignment}

| Specyfikacja | Tytuł | Zakres |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Kodek ramek, `SETTINGS`, jednokierunkowe strumienie sterujące/push, żądania, odpowiedzi, server push |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 99-elementowa tablica statyczna, tablica dynamiczna, liczby całkowite z prefiksem, strumienie kodera/dekodera, sekcje pól |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Nagłówek `priority`, ramki `PRIORITY_UPDATE`, porządek `H3Priority` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Tablica Huffmana | Wspólny kanoniczny kodek Huffmana dla HPACK i QPACK |

## `core.net.h3` vs `core.net.http3` {#core-net-h3-vs-core-net-http3}

Stos HTTP/3 podzielono na dwie współpracujące przestrzenie nazw współdzielące
jednolity zestaw stałych przewodowych i kodów błędów:

- **`core.net.h3`** to **silnik protokołu bez-I/O**: ramki przewodowe RFC 9114 (`H3Frame`), `H3Settings`, maszyna stanów `H3Connection`, `H3Request`/`H3Response`, pełne kodeki QPACK (`static_table`, `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`, `session`), priorytety RFC 9218 (`H3Priority`), server push (`PushEmitter`), strumieniowanie z ciśnieniem zwrotnym (`H3DataSink`/`H3StreamingResponse`), prymitywy sesji WebTransport (`WtSession`) oraz typowane fasady protokołu (`H3Client`/`H3Server`).
- **`core.net.http3`** to **warstwa wykonawcza na żywym QUIC** zbudowana bezpośrednio na `core.net.h3` oraz `core.net.quic.{QuicConnection, QuicListener, QuicStream}`: jej moduł parasolowy reeksportuje `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame` oraz adaptery `QpackEncoder`/`QpackDecoder` przyjmujące wartości `HeaderField` z HTTP/2 (podczas gdy `Http3Response` znajduje się w `core.net.http3.client`, a `Http3Request`/`Http3RequestHandle` w `core.net.http3.server`). Jej typ kodów błędów jest bezpośrednio zunifikowany jako `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, a `core.net.http3.frame` pobiera swoje stałe typów ramek RFC 9114 (`FT_*`) oraz `SETTINGS` (`SETTING_*`) bezpośrednio z `core.net.h3.frame`.

Użyj `core.net.http3.{Http3Client, Http3Server}`, gdy otwierasz prawdziwe
połączenia sieciowe QUIC. Sięgaj bezpośrednio po `core.net.h3.*`, gdy napędzasz
własny transport, testujesz deterministycznie albo osadzasz kodeki HTTP/3 i
QPACK wewnątrz serwerów proxy i szkieletów takich jak `core.net.weft.h3`
(`WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`) oraz
`core.net.weft.http3` (`WeftQuicConfig`, `Http3WeftServer<H>`).

## Mapa modułów {#module-map}

| Obszar | Moduł | Kluczowe typy i funkcje |
| --- | --- | --- |
| Kodek ramek | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Ustawienia | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Żądania / odpowiedzi | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Maszyna stanów połączenia | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Priorytety (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Server push (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Ciała strumieniowane | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| Koder / dekoder QPACK | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| Sesja QPACK | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| Tablice QPACK | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| Prymitywy przewodowe QPACK | `core.net.h3.qpack.{instructions, integer, huffman}` | Instrukcje strumienia kodera/dekodera, liczby z prefiksem RFC 9204 §4.1.1, Huffman RFC 7541 §B |
| Fasady protokołu | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Błędy | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, kody QPACK `0x0200`–`0x0202`) |
| Klient QUIC czasu wykonania | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Serwer QUIC czasu wykonania | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Adaptery czasu wykonania | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (pobierane z `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (reeksport `core.net.h3.error.H3ErrorCode`) |

## Dane żądań i odpowiedzi {#request-and-response-data}

`H3Request.get(authority, path)` oraz `H3Request.post(authority, path, body)`
konstruują żądania, a `.with_header(name, value)` dopisuje pola w kolejności
wstawiania. Każdy `QpackHeaderField` udostępnia publiczne pola `name` i `value`.
`H3Request.body_bytes()` pożycza ładunek, a `into_parts()` konsumuje żądanie
do `(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` kolejkuje ramkę `HEADERS`
zaczynającą się od `:status`, ramkę `DATA` dla niepustych ładunków oraz końcową
ramkę `HEADERS` dla niepustych zwiastunów (trailers) z ustawioną flagą `FIN`.
Wywołaj `drain_outbound()` i `StreamWrite.into_parts()`, aby wydobyć
`(stream_id, bytes, fin)`. Partnerzy mogą dostarczać bajty przyrostowo;
`take_request()` oraz `take_response(stream_id)` zwracają ukończone komunikaty
raz po `FIN`. Odpowiedzi informacyjne `1xx` utrzymują strumień otwarty dla
odpowiedzi końcowej, natomiast `DATA` przed początkowym `HEADERS` lub `FIN` w
środku ramki zwracają błędy protokołu.

Przy mostkowaniu do Weft (`core.net.weft.h3_conversion`) cele są dzielone na
pierwszym `?` (odróżniając brak zapytania `/cogs` od pustego zapytania `/cogs?`),
`authority` odwzorowuje się na `host`, powtórzone nagłówki zachowują kolejność,
`TRACE` odwzorowuje się na `Method.Trace`, a nierozpoznane metody zwracają
`WeftError.MethodNotAllowed`.

:::note{title="Uwaga kompilatora natywnego macOS"}
Ścieżki konwersji odpowiedzi HTTP/3 oraz dekodowania Huffmana QPACK działają w
interpreterze; natywna kompilacja AOT na macOS odrzuca obecnie tablicę roboczą
o stałym rozmiarze w dekoderze Huffmana oraz odczyty ze spakowanej tablicy
przez przepływ sterowania w konwersji Weft.
:::

## Ujednolicone kody błędów i stałe przewodowe {#unified-error-codes-and-wire-constants}

`core.net.http3` bezpośrednio wykorzystuje definicje protokołu z `core.net.h3`
zamiast powielać tabele przewodowe:

- **`core.net.http3.error`**: ujednolica kody błędów poprzez `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, dzięki czemu `Http3ErrorCode` i `H3ErrorCode` są tym samym identycznym typem niosącym wszystkie stałe RFC 9114 §8.1 (`0x0100`–`0x0110`) i RFC 9204 §6 (`0x0200`–`0x0202`) wraz z implementacjami `Display`, `Debug`, `PartialEq` oraz `Eq`.
- **`core.net.http3.frame`**: importuje stałe typów ramek RFC 9114 (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`, `FT_GOAWAY`, `FT_MAX_PUSH_ID`) z `core.net.h3.frame` dla `H3FrameType.to_u64` oraz tworzy aliasy `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE` i `H3_SETTINGS_QPACK_BLOCKED_STREAMS` bezpośrednio do `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`.

## Ustawienia połączenia i fasady transportowe {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` pomija `MAX_FIELD_SECTION_SIZE` (`0x06`); wywołaj `with_field_section_limit(max)`, aby ogłosić jawny limit (w tym `0`). Przekaż ustawienia do `ClientOptions.with_settings` lub `ServerOptions.with_settings`.
- W `core.net.h3` metoda `H3Server.bind` otwiera rzeczywisty punkt końcowy UDP (`port 0` przydziela port efemeryczny, sprawdzany przez `local_addr()`, zwalniany przez `close().await`), przekazując każde ukończone żądanie do domknięcia (`run`) lub `H3Handler.serve` (`run_with`). Dla aplikacji Weft `core.net.weft.h3` opakowuje `H3Server` typami `WeftH3Config` (`server`, `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`), `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`) oraz `WeftH3RequestHandler<H>` (implementującym `H3Handler`). Dla porównania `core.net.h3.client.H3Client` podpina obecnie zaślepkę pary odczyt/zapis transportu — używaj **`core.net.http3.Http3Client`** dla żywego I/O klienta QUIC przez UDP.
- `H3Client.connect` oraz `H3Client.connect_resumed` (`core.net.h3.client`) walidują adresy URL HTTPS z hostem (domyślnie port `443`, obsługując literały IPv6 w nawiasach kwadratowych, usuwając userinfo i ścieżkę z `:authority`), a `connect_resumed` odrzuca wznawiane wczesne dane przekraczające limit biletu sesji przed rozwiązaniem partnera. `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` łączy się bezpośrednio z rozwiązanym adresem `SocketAddr`.

## QPACK (`core.net.h3.qpack` i `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/pl/docs/stdlib/net/http3/qpack) kompresuje nagłówki przy użyciu
99-elementowej tablicy statycznej, napisów dosłownych/Huffmana oraz opcjonalnej
tablicy dynamicznej synchronizowanej przez dedykowane jednokierunkowe strumienie
kodera i dekodera.

- Dla bezstanowego ramkowania wyłącznie statycznego użyj `encode_field_section` / `decode_field_section` (lub `QpackSession.new(0, 0)`).
- Dla kompresji z tablicą dynamiczną utwórz `QpackSession.new(encoder_cap, decoder_cap)` (lub `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) i wymieniaj aktualizacje kodera oraz potwierdzenia dekodera po kolei. Gdy dekodowanie zwróci `QpackProgress.Blocked`, zachowaj blok nagłówków i ponów po zastosowaniu dodatkowych bajtów ze strumienia kodera.

## Priorytety (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` modeluje pilność RFC 9218 (`0..=7`, `0` najwyższa, domyślnie `3`)
oraz dostarczanie przyrostowe (`Bool`, domyślnie `false`). Jego pola są prywatne;
odczytuj je przez `urgency(&self) -> UInt8`, `is_incremental(&self) -> Bool` i
porównuj kolejność priorytetów za pomocą `beats(&self, other: &H3Priority) -> Bool`:

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` ma charakter doradczy; harmonogramy oraz
`core.net.weft.h3_priority.PrioritySlot` z Weft konsumują go jawnie.

## Niezmienniki protokołu {#protocol-invariants}

| Niezmiennik | Moduł |
| --- | --- |
| Bajtowa zajętość tablicy dynamicznej nigdy nie przekracza wynegocjowanej pojemności; przywoływane wpisy nie są usuwane | `core.net.h3.qpack.dynamic_table` |
| Kanoniczny dekoder Huffmana z dodatku B RFC 7541 odrzuca symbole EOS i niepoprawne dopełnienie | `core.net.h3.qpack.huffman` |
| Typy jednokierunkowych strumieni sterujących, push oraz QPACK są walidowane przed dyspozycją ramek | `core.net.h3.{frame, connection}` |

## Strony szczegółowe {#deep-dive-pages}

- [Ramki (RFC 9114 §7)](/pl/docs/stdlib/net/http3/frames) — wszystkie warianty ramek, prefiksy typów strumieni, reguły legalności, identyfikatory `SETTINGS`, `GOAWAY`.
- [QPACK (RFC 9204)](/pl/docs/stdlib/net/http3/qpack) — liczby z prefiksem, tablice statyczna/dynamiczna, instrukcje strumieni kodera/dekodera, kodek Huffmana, API sesji.
- [Priorytety (RFC 9218)](/pl/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, parsowanie Structured-Header oraz `PrioritySlot` w Weft.
- [Server push (RFC 9114 §4.6)](/pl/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` oraz `CANCEL_PUSH`.

## Status {#status}

| Podmoduł | Status | Zestaw zgodności |
| --- | --- | --- |
| `core.net.h3` (parasolowy) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (parasolowy) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` i `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## Zobacz także {#see-also}

- [`core.net.quic`](/pl/docs/stdlib/net/quic/) — transport QUIC v1 przenoszący strumienie HTTP/3.
- [`core.net.tls13`](/pl/docs/stdlib/net/tls/) — uzgadnianie TLS 1.3 negocjujące ALPN `"h3"`.
- [`core.net.http2`](/pl/docs/stdlib/http2) — HTTP/2 + HPACK współdzielący książkę kodową Huffmana.
- [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) — szkielet serwera HTTP integrujący procedury obsługi i priorytety HTTP/3.
