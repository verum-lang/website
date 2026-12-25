---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Implementacja protokołu sieciowego HTTP/2 w czystym języku Verum (warstwa ramek, SETTINGS, automat stanów strumienia) oraz kompresji nagłówków HPACK (tablice statyczne i dynamiczne, kodowanie Huffmana, postaci literałowe). Podstawa dla dowolnego klienta, serwera lub proxy HTTP/2."
status: partial
locale: "pl"
canonicalId: "stdlib/http2"
canonicalSha256: "b6fd890d41203a47"
slug: "/pl/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementacja protokołu HTTP/2 (RFC 7540) oraz powiązanego z nim
formatu kompresji nagłówków HPACK (RFC 7541) w czystym języku Verum.
Moduł `core.net.http2` dostarcza prymitywy poziomu sieciowego —
kodowanie i dekodowanie ramek, koder i dekoder HPACK, automat stanów
strumienia — z których buduje się klienta, serwer lub przezroczyste
proxy.

## Zgodność ze specyfikacją {#spec-alignment}

| Specyfikacja | Tytuł | Pokrycie |
|--------------|-------|----------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Warstwa ramek, SETTINGS, automat stanów strumienia, GOAWAY, kody błędów |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Tablica statyczna (§A), tablica dynamiczna, kodowanie Huffmana (§B), kodek liczb całkowitych (§5.1), postaci literałowe (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (zastępuje 7540) | Uwzględniono wszystkie doprecyzowania; drzewo priorytetów strumieni jest przestarzałe i nie zostało zaimplementowane |

## Struktura modułu {#module-layout}

| Podmoduł | Przeznaczenie |
|----------|---------------|
| `core.net.http2` (mod) | `PREFACE` (24-bajtowa sekwencja magiczna), płaskie reeksporty poniższego interfejsu publicznego |
| `core.net.http2.error` | Wariantowy typ `Http2Error` ze znacznikami zakresu, `ErrorCode` ze wszystkimi 14 stałymi z RFC §7 |
| `core.net.http2.frame` | `FrameHeader`, typowany ADT `Frame`, `FrameType`, `FrameFlags`, kodowanie i `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, wartości domyślne z RFC §6.5.2, metoda `apply` ze sprawdzaniem granic |
| `core.net.http2.huffman` | Kodowanie Huffmana z załącznika B do RFC 7541 oraz ograniczone dekodowanie za pomocą tablicy współdzielonej przez HPACK i QPACK |
| `core.net.http2.static_table` | 61-elementowa tablica statyczna HPACK (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Przedmowa połączenia {#connection-preface}

Każde połączenie HTTP/2 rozpoczyna się od wysłania przez klienta dokładnie
tych 24 bajtów (RFC 7540 §3.5) natychmiast po zakończeniu uzgadniania TLS
z negocjacją ALPN:

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

Po przedmowie każdy z partnerów wysyła ramkę `SETTINGS`; ramki SETTINGS
nie są opcjonalne i muszą pojawić się przed jakimkolwiek innym typem ramki.

## Potok przetwarzania ramek {#frame-pipeline}

```mermaid
flowchart LR
    R["Odczytaj 9-bajtowy nagłówek"] --> D[FrameHeader.decode]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|nie| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|tak| P["Odczytaj ładunek"]
    P --> F[Frame.decode_payload]
    F --> M["dyspozycja według wariantu"]
```

Minimalna pętla:

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Dekodowanie HPACK + krok automatu strumienia + dyspozycja do aplikacji.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Rozliczanie kontroli przepływu + składanie treści.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM obsługiwane przez sterownik połączenia */ }
        }
    }
}
```

## Typy ramek (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Typ | Hex | Przeznaczenie | Poprawny identyfikator strumienia |
|-----|-----|---------------|-----------------------------------|
| `DataFrame` | 0x0 | Dane aplikacji; objęte kontrolą przepływu | stream ≠ 0 |
| `HeadersFrame` | 0x1 | Blok nagłówków żądania / odpowiedzi | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Priorytet doradczy (przestarzały w 9113) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Zakończenie pojedynczego strumienia | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Parametry połączenia / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Rezerwacja wypychania z serwera (server push) | stream ≠ 0 |
| `PingFrame` | 0x6 | Podtrzymanie połączenia (keepalive) / sonda RTT | stream = 0 |
| `GoAwayFrame` | 0x7 | Łagodne zamykanie połączenia | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Kredyt kontroli przepływu | 0 lub id strumienia |
| `ContinuationFrame` | 0x9 | Dalsza część ramki HEADERS / PUSH_PROMISE | stream ≠ 0 |

Ramka odebrana z nieprawidłowym identyfikatorem strumienia zgłasza
`Http2Error.ConnectionError` z kodem `ErrorCode.PROTOCOL_ERROR` — .1,
strumień `stream 0` jest zarezerwowany dla ramek o zasięgu całego
połączenia i nie może przenosić danych żądań ani odpowiedzi.

## `SettingId` i `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Wartości domyślne i ograniczenia {#default-values-and-bounds}

| Parametr | Domyślna wartość RFC | Ograniczenia |
|----------|----------------------|--------------|
| HEADER_TABLE_SIZE | 4096 | 32-bitowa liczba bez znaku, brak twardego górnego limitu |
| ENABLE_PUSH | 1 (true) | 0 lub 1 — każda inna wartość powoduje `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | bez limitu | 0 blokuje nowe strumienie (dozwolone) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; przepełnienie powoduje `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; wartość spoza zakresu powoduje `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | bez limitu | informacyjny — partnerzy mogą nadal go przekraczać |

`Settings.apply(id, value)` wykonuje powyższe sprawdzenia granic i w razie
naruszenia zwraca `Http2Error.ConnectionError`, dzięki czemu wadliwie
działający partner nie może po cichu zatruć stanu połączenia. Nieznane
identyfikatory `SettingId` są ignorowane (§6.5.2, MUST).

## HPACK {#hpack}

HPACK koduje sekwencję pól nagłówków jako *reprezentacje*:

| Postać | Prefiks | § | Zastosowanie |
|--------|---------|---|--------------|
| Indeksowane pole nagłówka | `0b1xxxxxxx` | 6.1 | Odwołanie do wpisu w tablicy statycznej/dynamicznej |
| Literał z przyrostowym indeksowaniem | `0b01xxxxxx` | 6.2.1 | Emisja + wstawienie do tablicy dynamicznej |
| Literał bez indeksowania | `0b0000xxxx` | 6.2.2 | Emisja bez wstawiania |
| Literał nigdy nieindeksowany | `0b0001xxxx` | 6.2.3 | Emisja; serwery proxy muszą przekazywać go jako nigdy nieindeksowany |
| Aktualizacja rozmiaru tablicy dynamicznej | `0b001xxxxx` | 6.3 | Zmniejszenie / powiększenie tablicy dynamicznej dekodera |

### Para koder / dekoder {#encoder-decoder-pair}

Należy utrzymywać osobny koder i dekoder dla każdego kierunku połączenia.
W poniższym przykładzie pierwszy literał trafia do tablicy dynamicznej,
a drugi wykorzystuje reprezentację nigdy nieindeksowaną.

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);
    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

Dekoder zwraca pola w kolejności występowania w strumieniu sieciowym.
Metody `name()` i `value()` każdego pola pożyczają jego tekst. Nieprawidłowe
indeksy powodują błąd `HpackError.InvalidIndex`.

### Rozmiarowanie tablicy dynamicznej {#dynamic-table-sizing}

Tablica dynamiczna startuje z rozmiarem `DEFAULT_HEADER_TABLE_SIZE = 4096`
bajtów. Gdy ramka SETTINGS partnera ogłasza inną wartość
`HEADER_TABLE_SIZE`, dekoder natychmiast zmienia rozmiar (§6.3). Koder
może zaplanować zmianę rozmiaru przez `schedule_resize(new_max)` — kolejne
wywołanie `encode` wyemituje reprezentację aktualizacji z §6.3 przed
blokiem nagłówków.

Koszt każdego wpisu wynosi sumę długości bajtowych jego nazwy i wartości
plus 32 bajty. Wstawienie wpisu większego niż maksimum czyści tablicę
dynamiczną. Zbyt duży nagłówek nadal pojawia się jednak na liście
zdekodowanych nagłówków.

## Tablica statyczna (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` zwraca `Maybe<HpackStaticEntry>`.
Indeksy od 1 do 61 wybierają wpisy od `:authority` do
`www-authenticate`. Każdy inny indeks zwraca `Maybe.None`. Zarówno
`name()`, jak i `value()` pożyczają statyczny tekst. Przy łącznym
wyszukiwaniu z `Http2DynamicTable.lookup` indeks 62 wskazuje najnowszy
wpis dynamiczny.

## Automat stanów strumienia (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: wysłanie PUSH_PROMISE
    Idle --> ReservedRemote: odbiór PUSH_PROMISE
    Idle --> Open: wysłanie/odbiór HEADERS (bez END_STREAM)
    Idle --> HalfClosedLocal: wysłanie HEADERS + END_STREAM
    Idle --> HalfClosedRemote: odbiór HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: wysłanie HEADERS
    ReservedRemote --> HalfClosedLocal: odbiór HEADERS
    Open --> HalfClosedLocal: wysłanie END_STREAM
    Open --> HalfClosedRemote: odbiór END_STREAM
    HalfClosedLocal --> Closed: odbiór END_STREAM lub RST_STREAM
    HalfClosedRemote --> Closed: wysłanie END_STREAM lub RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // strumienie klienta są nieparzyste
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Nieprawidłowe przejścia są zgłaszane jako `StreamTransitionError.InvalidTransition
{ state, event }`; sterownik połączenia tłumaczy je na ramkę `RST_STREAM`
na poziomie strumienia z kodem `PROTOCOL_ERROR` albo na ramkę `GOAWAY` na
poziomie połączenia w zależności od wagi błędu (§5.4.1 vs §5.4.2).

### Przydział identyfikatorów strumieni {#stream-id-allocation}

| Rola | Parzystość | Funkcja pomocnicza |
|------|------------|--------------------|
| Inicjowany przez klienta | Nieparzysty | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Wypychanie z serwera | Parzysty | `next_server_stream_id(current) -> Maybe<UInt32>` |

Obie funkcje zwracają `None` po wyczerpaniu 31-bitowej przestrzeni
identyfikatorów (`0x7FFFFFFF`) — sterownik MUSI wtedy wysłać `GOAWAY`
i zamknąć połączenie (RFC 7540 §5.1.1).

## Model błędów {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### Stałe `ErrorCode` (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Hex | Nazwa | Znaczenie |
|-----|-------|-----------|
| 0x00 | `NO_ERROR` | Czyste zamknięcie |
| 0x01 | `PROTOCOL_ERROR` | Ogólne naruszenie specyfikacji |
| 0x02 | `INTERNAL_ERROR` | Błąd wewnętrzny partnera |
| 0x03 | `FLOW_CONTROL_ERROR` | Niespójne rozliczanie okna |
| 0x04 | `SETTINGS_TIMEOUT` | Oczekiwanie na SETTINGS ACK trwało zbyt długo |
| 0x05 | `STREAM_CLOSED` | Odebrano ramki na zamkniętym strumieniu |
| 0x06 | `FRAME_SIZE_ERROR` | Ramka przekroczyła MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | Serwer odmówił przetworzenia strumienia — można bezpiecznie ponowić |
| 0x08 | `CANCEL` | Żądanie nie jest już potrzebne |
| 0x09 | `COMPRESSION_ERROR` | Stan HPACK uległ uszkodzeniu — błąd krytyczny połączenia |
| 0x0A | `CONNECT_ERROR` | Tunel metody CONNECT nie powiódł się |
| 0x0B | `ENHANCE_YOUR_CALM` | Kontrola dopuszczania — należy zwolnić |
| 0x0C | `INADEQUATE_SECURITY` | Parametry TLS są zbyt słabe |
| 0x0D | `HTTP_1_1_REQUIRED` | Partner nie obsługuje HTTP/2 dla tego żądania |

`connection_error(code, reason)` oraz `stream_error(stream_id, code, reason)`
to kanoniczne konstruktory; opakowują one surowy kod `u32` w `ErrorCode.new`
i klonują tekst przyczyny.

## Kontrola przepływu {#flow-control}

`INITIAL_WINDOW_SIZE` (domyślnie 65535) ogranicza ilość danych DATA, jaką
każdy partner może przesłać przed otrzymaniem ramki `WINDOW_UPDATE`. Każda
ramka DATA zmniejsza zarówno okno na poziomie strumienia, jak i okno na
poziomie połączenia; okno, które stałoby się ujemne, powoduje błąd
`FLOW_CONTROL_ERROR`. Warstwa ramek śledzi surowe wartości całkowite
kredytu; wyższa orkiestracja (automatyczne strojenie oparte na BDP,
priorytetyzacja poszczególnych strumieni) znajduje się ponad tym modułem
i jest zazwyczaj implementowana w warstwie pośredniej weft.

## Funkcjonalności odłożone {#deferred}

- Pełne drzewo priorytetów z RFC 7540 §5.3 (uznane za przestarzałe w RFC 9113
  na rzecz rozszerzalnego schematu priorytetów używanego przez HTTP/3).
- Automatyczne strojenie okna oparte na BDP (należy do sterownika połączenia,
  nie do warstwy sieciowej).
- Warstwa wiążąca negocjację ALPN — wybrane ALPN udostępnia `core.net.tls`.

## Zobacz też {#see-also}

- [`stdlib/net/http3`](/pl/docs/stdlib/net/http3/) — HTTP/3 + QPACK; współdzieli
  filozofię układu tablicy statycznej.
- [`stdlib/net/tls`](/pl/docs/stdlib/net/tls/) — uzgadnianie TLS 1.3, które
  przenosi identyfikator ALPN `h2`.
- [`stdlib/compress`](/pl/docs/stdlib/compress) — opcjonalne treści w stylu
  `permessage-deflate` znajdują się ponad HPACK, a nie wewnątrz niego.
