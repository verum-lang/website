---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "HTTP/3 (RFC 9114) + QPACK (RFC 9204) + rozszerzalne priorytety (RFC 9218) w czystym Verum — fasady klienta i serwera nad transportem core.net.quic."
locale: "pl"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/pl/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

Implementacja w czystym Verum protokołu HTTP/3, kompresji nagłówków QPACK oraz
schematu rozszerzalnych priorytetów:

| Specyfikacja | Tytuł | Zakres |
|------|-------|-------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Warstwa ramek, SETTINGS, strumienie, żądania, odpowiedzi |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Tablice statyczna i dynamiczna, stan kodera i dekodera |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Nagłówek `priority` / ramka `PRIORITY_UPDATE` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Tablica Huffmana | Ponownie użyta przy kodowaniu ciągów w QPACK |

`core.net.h3` udostępnia kodek ramek RFC 9114, kodek QPACK RFC 9204,
priorytety RFC 9218 oraz maszynę stanów protokołu na bazie
[`core.net.quic`](/pl/docs/stdlib/net/quic/). Obok niego `core.net.http3`
eksportuje działające w czystym Verum środowisko wykonawcze `Http3Client` i `Http3Server` bezpośrednio
nad `core.net.quic.{QuicConnection, QuicListener, QuicStream}`, wykorzystując ponownie
`core.net.h3.qpack` do kompresji nagłówków. Warstwa QUIC dostarcza
strumienie; ramki HTTP/3 przepływają wewnątrz nich, a QPACK używa pary zarezerwowanych
strumieni jednokierunkowych na kierunek zgodnie z wymogami RFC.

## Mapa modułów {#module-map}

| Obszar | Moduł | Kluczowe typy |
|---------|--------|-----------|
| Warstwa ramek (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Ustawienia | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Żądania / odpowiedzi | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Fasada klienta | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Fasada serwera | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Sterownik połączenia | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Priorytet (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| Koder QPACK | `core.net.h3.qpack.encoder` | `encode_field_section` |
| Dekoder QPACK | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| Tablica statyczna QPACK (99 wpisów) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| Tablica dynamiczna QPACK | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, pojemność + eksmisja |
| Huffman (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, tablica kanoniczna |
| Błędy | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Klient środowiska wykonawczego QUIC na żywo | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Serwer środowiska wykonawczego QUIC na żywo | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Ramkowanie i QPACK środowiska wykonawczego HTTP/3 | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## Dane żądań i odpowiedzi {#request-and-response-data}

`H3Request.get(authority, path)` oraz `H3Request.post(authority, path, body)`
budują żądania. Wywołaj `with_header(name, value)`, aby dopisać pole. Zwrócony
`H3Response` udostępnia status, uporządkowane nagłówki, bajty ciała oraz stopki (trailers).
Każdy `QpackHeaderField` ma publiczne pola `name` i `value`. Powtarzające się nazwy
zachowują kolejność wstawiania.

`H3Request.body_bytes()` pożycza ładunek. Przejęcie żądania przez
`into_parts()` zwraca jego metodę, schemat, authority, cel żądania, zwykłe
pola oraz ciało w tej kolejności. Weft dzieli cel na pierwszym znaku `?`.
Cele `/cogs` oraz `/cogs?` dają odpowiednio brak zapytania i puste zapytanie.
Sekcja authority HTTP/3 dostarcza wartość `host`. Pozostałe powtarzające się
pola nagłówków zachowują swoją kolejność. Metoda rozszerzenia `TRACE` mapuje się na
`Method.Trace`, a nieobsługiwana metoda zwraca `WeftError.MethodNotAllowed`.

Aby dostarczyć powtarzające się pola w odpowiedzi, dopisz każdą wartość do `Headers`
i przekaż je do `Response.with_headers(headers)`. Konwersja Weft zachowuje
status, uporządkowane pola oraz ciało. W systemie macOS kompilator natywny odrzuca
konwersję, która odczytuje spakowaną tablicę przez przepływ sterowania; interpreter
wykonuje tę samą konwersję.

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` kolejkuje ramkę HEADERS
z `:status` jako pierwszym polem, ramkę DATA dla niepustego ciała oraz drugą ramkę HEADERS
dla niepustych stopek (trailers). Zakolejkowany zapis niesie flagę FIN. Aby pobrać
zakodowane bajty strumienia, wywołaj `drain_outbound()`.

Wywołaj `into_parts()` na każdym wychodzącym `StreamWrite`, aby przejąć jego identyfikator strumienia,
bajty oraz flagę FIN. Partner może odbierać ramkę po jednym bajcie naraz.
`take_request()` oraz `take_response(stream_id)` dostarczają ukończone komunikaty
jednokrotnie, po FIN. Odpowiedzi informacyjne pozostawiają strumień otwarty dla odpowiedzi
końcowej. Pola końcowe (trailers) odpowiedzi pozostają oddzielone od jej nagłówków
początkowych. Ramka DATA przed nagłówkami początkowymi oraz FIN wewnątrz niepełnej ramki
są błędami. Te ścieżki wysyłania i odbierania wykonują się w interpreterze; w
macOS kompilacja natywna zatrzymuje się na tablicy roboczej stałego rozmiaru dekodera Huffmana.

## Ustawienia połączenia i transport {#connection-settings-and-transport}

`H3Settings.defaults()` pozostawia limit rozmiaru sekcji pól nieokreślony.
Użyj `with_field_section_limit(maximum)`, aby ogłosić skończony limit,
w tym zero. Przekaż wynikowe ustawienia do `ClientOptions.with_settings`
lub `ServerOptions.with_settings`. Połączenie zapisuje je w swojej pierwszej
ramce strumienia sterującego. Zobacz [Ramki HTTP/3](/pl/docs/stdlib/net/http3/frames).

Sterownik połączenia HTTP/3 przyjmuje bajty strumienia QUIC i kolejkuje zapisy
wychodzące. Klient wysokiego poziomu rozwiązuje adres partnera i buduje stan HTTP/3.
Jego odczyt transportu zwraca pustą porcję, a zapis odrzuca porcję,
więc żądanie przez tę fasadę nie otrzymuje odpowiedzi sieciowej.
`H3Server.bind` otwiera punkt końcowy UDP i zwraca błąd wiązania dla nieprawidłowego
adresu lub zajętego portu. Przekaż port zero, aby poprosić o dostępny port,
odczytaj przypisany adres za pomocą `local_addr()` i zwolnij go przez `close().await`.
Każde ukończone żądanie otrzymuje jedno wywołanie procedury obsługi. Serwer odczytuje ciało z uwierzytelnionego strumienia QUIC i wysyła nagłówki oraz ciało odpowiedzi na tym samym strumieniu. Nasłuchiwacz zwalnia swoje gniazdo, gdy posiadające go zadanie zostanie anulowane.

Obaj konstruktorzy klienta wymagają adresu URL HTTPS z hostem. Używają portu 443, gdy sekcja authority pomija port, i zachowują jawne porty w sekcji authority HTTP. Literał IPv6 w nawiasach kwadratowych jest parsowany lokalnie. Informacje o użytkowniku oraz ścieżka żądania są wykluczane z sekcji authority. Konstruktor wznawiany (resumed) odrzuca wczesne dane (early data) większe niż limit biletu przed rozwiązaniem adresu partnera.

Klient wysokiego poziomu udostępnia `get(path)`, `post(path, content_type, body)`
oraz `send(&request)`. Serwer przyjmuje domknięcie w `run(handler)` albo
implementację `H3Handler.serve(&self, req)` w `run_with(handler)`.

## QPACK {#qpack}

[QPACK](./qpack.md) koduje pola nagłówków HTTP przy użyciu 99-elementowej tablicy statycznej,
ciągów dosłownych (literal strings) oraz opcjonalnej tablicy dynamicznej. Koder wysyła zmiany tablicy
osobnym strumieniem. Sekcja pól może nadejść przed wpisem, którego potrzebuje.

### Jedna sesja, oba kierunki {#one-session-both-directions}

Użyj `core.net.h3.qpack.QpackSession`, gdy zarządzasz oboma strumieniami sterującymi.
Pierwszy argument `new` ogranicza tablicę kodera, a drugi ogranicza
tablicę dekodera. Przy obu pojemnościach ustawionych na zero `encode_field_section`
i `decode_field_section` działają bez żadnego ruchu na strumieniach sterujących.

Dla odwołań dynamicznych ustaw pojemność kodera i wywołuj `encode_stream`
oraz `decode_stream` z identyfikatorem strumienia i limitem zablokowanych strumieni. Wymieniaj
aktualizacje kodera i informacje zwrotne dekodera w kolejności. Gdy dekodowanie zwróci
`QpackProgress.Blocked`, zachowaj oryginalny blok i ponów próbę po przetworzeniu
aktualizacji kodera. Wywołujący planuje ponowienia i anulowanie.

### Pokrycie testami known-answer {#known-answer-test-coverage}

| Test | Plik |
|------|------|
| Tablica statyczna — 99 wpisów + odrzucanie spoza zakresu | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Cykl Huffmana tam i z powrotem (RFC 7541 §C.4 + test obciążeniowy 256 B) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Cykl kodera/dekodera tam i z powrotem (4 warianty reprezentacji) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Priorytety {#priorities}

`core.net.h3.priority` parsuje nagłówek `priority` (RFC 9218
§4) oraz ramkę `PRIORITY_UPDATE` (§6). Priorytety niosą dwa
parametry:

- `u` — **pilność** (*urgency*), liczba całkowita 0–7 (0 to najwyższa), domyślnie 3.
- `i` — **przyrostowość** (*incremental*), wartość logiczna, domyślnie `false`. Gdy ma wartość `true`,
  serwer może przeplatać porcje DATA z wielu współbieżnych
  żądań o tej samej pilności.

```verum
// Typem jest `H3Priority`, a `urgency` / `incremental` są POLAMI,
// a nie metodami dostępowymi. Nie ma typu `Urgency` — pilność to
// `UInt8` z zakresu 0..7 (0 = najwyższa, domyślnie 3) wg RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` jest funkcją WOLNĄ i przyjmuje surową WARTOŚĆ nagłówka
// jako bajty, a nie Text — nie ma metody `H3Priority.parse`.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Priorytety są wskazówkami — harmonogram po stronie serwera używa ich do porządkowania
wychodzących ramek DATA, ale nie ma obowiązku się do nich stosować (wg §5).

## Kontrakty typów uściślających {#refinement-contracts}

Niezmienniki H3 (większość H3 to operowanie na bajtach, lecz tablica dynamiczna
QPACK ma przypisany jeden z nich):

| Niezmiennik | Moduł |
|-----------|--------|
| Rozmiar tablicy dynamicznej ≤ wynegocjowanej pojemności | `qpack.dynamic_table` |
| Drzewo Huffmana ramki HEADERS poprawnie uformowane (RFC 7541 Załącznik B) | `qpack.huffman` |
| Identyfikator strumienia sterującego < 4 (zarezerwowany) | `connection` |

## Strony szczegółowe {#deep-dive-pages}

- [Ramki (RFC 9114 §7)](/pl/docs/stdlib/net/http3/frames) — wszystkie 7 typów ramek co do bajtu,
  legalność na strumieniu sterującym vs żądania, identyfikatory SETTINGS.
- [QPACK (RFC 9204)](/pl/docs/stdlib/net/http3/qpack) — tablica statyczna + dynamiczna, kodek
  liczb całkowitych z prefiksem, Huffman, instrukcje strumieni kodera / dekodera, sekcje pól.
- [Priorytety (RFC 9218)](/pl/docs/stdlib/net/http3/priority) — H3Priority, ramki PRIORITY_UPDATE,
  parsowanie Structured-Header.
- [Server push (§4.6 + §7.2.5)](/pl/docs/stdlib/net/http3/server-push) — PushEmitter,
  cykl życia push_id, MAX_PUSH_ID / CANCEL_PUSH.

## Stan implementacji {#status}

`core.net.h3` i `core.net.http3` dostarczają w czystym Verum kodek ramek HTTP/3,
prymitywy QPACK dla tablicy statycznej i dynamicznej, parsowanie priorytetów RFC 9218,
emiter server push oraz fasady klienta i serwera. Pokrycie zgodności
dla `net/h3` i `net/http3` jest częściowe: obejmuje wykonywanie w interpreterze
dla zestawów ramek, QPACK, priorytetów i push, wraz z ukierunkowanymi
sprawdzeniami natywnego AOT (typy ramek, varinty, DATA, GOAWAY, SETTINGS oraz
prefiksy strumieni sterujących). Sesje QPACK z tablicą dynamiczną wymagają jawnego
planowania po stronie wywołującego dla zablokowanych strumieni, a kompilacja natywna w macOS napotyka
wspomniane wyżej ograniczenia obniżania spakowanych tablic i tablicy roboczej Huffmana.
Sprawdź `core-tests/INVENTORY.md`, aby zobaczyć wiersze zgodności poszczególnych podmodułów.

## Zobacz też {#see-also}

- [`core.net.quic`](/pl/docs/stdlib/net/quic/) — transport, na którym opiera się HTTP/3.
- [`core.net.tls13`](/pl/docs/stdlib/net/tls/) — uzgadnianie TLS 1.3 używane przez QUIC.
- [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) — oprogramowanie pośredniczące (wyłączniki
  automatyczne, ponowienia, ograniczniki przepływności) działające nad H3 po stronie serwera.
