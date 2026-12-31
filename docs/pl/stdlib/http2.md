---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Implementacja protokołu sieciowego HTTP/2 w czystym języku Verum (warstwa ramek, SETTINGS, automat stanów strumienia) oraz kompresji nagłówków HPACK (tablice statyczne i dynamiczne, kodowanie Huffmana, postaci literałowe). Podstawa dla dowolnego klienta, serwera lub proxy HTTP/2."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą we wszystkich 8 podmodułach w core-tests/net/http2: error, hpack, static_table i stream mają status stable, podczas gdy zestawy parasolowy, frame, settings i huffman mają pokrycie częściowe (partial); parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/pl/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementacja protokołu HTTP/2 (RFC 7540 / RFC 9113) oraz powiązanego z nim
formatu kompresji nagłówków HPACK (RFC 7541) w czystym języku Verum, umieszczona na poziomie **Ring 5 — domain** w `core/rings.toml`. Moduł `core.net.http2` dostarcza prymitywy poziomu sieciowego — kodowanie i dekodowanie ramek, koder i dekoder HPACK, walidację SETTINGS oraz automat stanów dla pojedynczego strumienia — z których buduje się klienta, serwer lub przezroczyste proxy HTTP/2.

## Wybór komponentu HTTP/2 {#choosing-an-http2-component}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Parsowanie lub serializacja 9-bajtowych nagłówków i typowanych ramek (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Negocjowanie limitów połączenia i walidacja granic z RFC §6.5.2 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Kompresja i dekompresja bloków nagłówków z użyciem tablic statycznej i dynamicznej | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Śledzenie przejść cyklu życia strumienia według RFC §5.1 oraz alokowanie identyfikatorów strumieni | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Współdzielony kodek Huffmana lub 61-elementowa tablica statyczna nagłówków (wykorzystywane również przez QPACK) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Sieć wyższego poziomu, transport QUIC/HTTP/3 lub płaszczyzny sterowania service mesh | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3) lub [`core.mesh`](./mesh) | Pokrewne moduły sieciowe / mesh |

## Zgodność ze specyfikacją {#spec-alignment}

| Specyfikacja | Tytuł | Pokrycie |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Warstwa ramek, SETTINGS, automat stanów strumienia, GOAWAY, kody błędów |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Tablica statyczna (§A), tablica dynamiczna, kodowanie Huffmana (§B), kodek liczb całkowitych (§5.1), postaci literałowe (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (zastępuje 7540) | Uwzględniono doprecyzowania; przestarzałe drzewo priorytetów strumieni nie jest zaimplementowane |

## Struktura modułu {#module-layout}

| Podmoduł | Przeznaczenie |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (24-bajtowa sekwencja magiczna) oraz reeksporty głównych typów ramkowania, SETTINGS, kodera/dekodera HPACK, automatu stanów strumienia i błędów (zaimportuj podmoduły bezpośrednio dla `StreamEvent`, `PriorityData`, stałych ustawień, `Http2DynamicTable`, `huffman` oraz `static_table`) |
| `core.net.http2.error` | Wariantowy typ `Http2Error` ze znacznikami zakresu, `ErrorCode` ze wszystkimi 14 stałymi z RFC §7, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, typowany ADT `Http2Frame`, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, wartości domyślne z RFC §6.5.2, metoda `apply` ze sprawdzaniem granic |
| `core.net.http2.huffman` | Kodowanie Huffmana z załącznika B do RFC 7541 oraz ograniczone dekodowanie współdzielone przez HPACK i QPACK |
| `core.net.http2.static_table` | 61-elementowa tablica statyczna HPACK (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, alokatory identyfikatorów strumieni |

## Szybki start {#quick-start}

Zakoduj i zdekoduj blok nagłówków HTTP/2 HPACK oraz przeprowadź automat stanów strumienia klienta ze stanu `Idle` do `Closed`:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## Prefiks połączenia (connection preface) {#connection-preface}

Każde połączenie HTTP/2 otwiera się przez wysłanie przez klienta dokładnie tych 24 bajtów (RFC 9113 §3.4) natychmiast po zakończeniu negocjacji TLS ALPN (`h2`):

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// Na TcpStream użyj write_all_bytes(&PREFACE).await (TlsStream udostępnia async write_all).
// Funkcja pomocnicza read_exact_24 odczytuje 24 bajty z transportu i mapuje błędy I/O na Http2Error.IoFailure.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

Po prefiksie każda strona wysyła ramkę `SETTINGS`; ramki `SETTINGS` są obowiązkowe i pojawiają się przed jakimkolwiek innym typem ramki.

## Potok ramek {#frame-pipeline}

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

Minimalna pętla ramek (gdzie `read_exact_9`, `read_exact_owned` i `send_settings_ack` to funkcje pomocnicze transportu mapujące błędy I/O na `Http2Error.IoFailure`):

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Dekodowanie HPACK + krok StreamFsm + rozesłanie do aplikacji.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Rozliczanie sterowania przepływem + składanie ciała.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## Typy ramek (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| Wariant `Http2Frame` | Bajt przewodowy `FrameType` | Przeznaczenie | Poprawne ID strumienia |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Ładunek aplikacji; podlega sterowaniu przepływem | strumień ≠ 0 |
| `HeadersFrame` | `0x1` | Fragment bloku nagłówków żądania / odpowiedzi | strumień ≠ 0 |
| `PriorityFrame` | `0x2` | Priorytet doradczy (przestarzały w RFC 9113) | strumień ≠ 0 |
| `RstStreamFrame` | `0x3` | Zakończenie pojedynczego strumienia | strumień ≠ 0 |
| `SettingsFrame` | `0x4` | Parametry połączenia lub ACK | strumień = 0 |
| `PushPromiseFrame` | `0x5` | Rezerwacja wypychania z serwera (server-push) | strumień ≠ 0 |
| `PingFrame` | `0x6` | Utrzymanie połączenia / sonda RTT (8 nieprzezroczystych bajtów) | strumień = 0 |
| `GoAwayFrame` | `0x7` | Łagodne zamknięcie połączenia | strumień = 0 |
| `WindowUpdateFrame` | `0x8` | Zwiększenie kredytu sterowania przepływem | 0 lub ID strumienia |
| `ContinuationFrame` | `0x9` | Fragment kontynuacji `HEADERS` / `PUSH_PROMISE` | strumień ≠ 0 |
| `UnknownFrame` | `> 0x9` | Nierozpoznana ramka rozszerzenia zachowana w surowej postaci | dowolne poprawne 31-bitowe ID |

Ramka przybywająca z nieprawidłowym ID strumienia ujawnia się jako `Http2Error.ConnectionError` z kodem `ErrorCode.PROTOCOL_ERROR` — zgodnie z RFC 9113 §5.1, `stream 0` jest zarezerwowany dla ramek o zasięgu całego połączenia i nie może przenosić danych żądania ani odpowiedzi. `Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` waliduje identyfikatory strumieni, granice ładunku i zależności priorytetów przed dopisaniem jakichkolwiek bajtów do `out`.

## `SettingId` i `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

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

| Parametr | Domyślna wg RFC | Granice wymuszane przez `Settings.apply` |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | 32-bitowa bez znaku, brak sztywnego limitu górnego |
| `ENABLE_PUSH` | `1` (`true`) | `0` lub `1` — każda inna wartość zwraca `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (bez limitu) | `0` wyłącza nowe strumienie (dozwolone) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); przepełnienie zwraca `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) do `16777215` (`2²⁴ − 1`); poza zakresem zwraca `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (bez limitu) | Doradcze — partnerzy mogą nadal wysyłać większe listy |

`Settings.apply(id, value)` wykonuje te sprawdzenia granic i w razie naruszenia zwraca `Http2Error.ConnectionError`, dzięki czemu wadliwie działający partner nie może po cichu zatruć stanu połączenia. Nieznane wartości `SettingId` są ignorowane zgodnie z RFC 9113 §6.5.2.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK koduje sekwencję pól nagłówków jako reprezentacje przewodowe:

| Postać | Prefiks | Sekcja RFC 7541 | Zastosowanie |
| --- | --- | --- | --- |
| Indeksowane pole nagłówka | `0b1xxxxxxx` | §6.1 | Odwołanie do wpisu tablicy statycznej lub dynamicznej |
| Literał z indeksowaniem przyrostowym | `0b01xxxxxx` | §6.2.1 | Emisja i wstawienie do tablicy dynamicznej |
| Literał bez indeksowania | `0b0000xxxx` | §6.2.2 | Emisja bez wstawiania |
| Literał nigdy nieindeksowany | `0b0001xxxx` | §6.2.3 | Emisja; serwery proxy muszą zachować kodowanie nigdy nieindeksowane (dla sekretów) |
| Aktualizacja rozmiaru tablicy dynamicznej | `0b001xxxxx` | §6.3 | Zmniejszenie lub zwiększenie tablicy dynamicznej dekodera |

### Para koder / dekoder {#encoder-decoder-pair}

Utrzymuj po jednym `HpackEncoder` i `HpackDecoder` na kierunek połączenia. W poniższym przykładzie pierwszy nagłówek trafia do tablicy dynamicznej, podczas gdy drugi używa reprezentacji nigdy nieindeksowanej:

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

Dekoder zwraca pola w kolejności przewodowej. Metody `name()` i `value()` każdego pola pożyczają jego tekst. Nieprawidłowe indeksy dają `HpackError.InvalidIndex`.

### Zmiana rozmiaru tablicy dynamicznej {#dynamic-table-sizing}

Tablica dynamiczna startuje z rozmiarem `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` bajtów. Wywołanie `decoder.set_max_table_size(size)` aktualizuje dozwolony limit i natychmiast zmniejsza tablicę, gdy `size` jest mniejsze niż bieżący limit tablicy; zwiększenie aktywnego rozmiaru tablicy następuje wtedy, gdy partner wyemituje instrukcję aktualizacji rozmiaru tablicy dynamicznej §6.3 w bloku nagłówków. Koder planuje zmianę rozmiaru przez `schedule_resize(new_max)`, emitując aktualizację rozmiaru §6.3 przed kolejnym kodowanym blokiem nagłówków.

Każdy wpis kosztuje `name.len() + value.len() + 32` bajtów. Wstawienie wpisu większego niż bieżący rozmiar maksymalny czyści tablicę dynamiczną, ale nadal emituje zdekodowane pole nagłówka.

### Kodek Huffmana (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` udostępnia kodowanie łańcuchów metodą Huffmana zgodne z RFC 7541 §5.2 / załącznikiem B oraz ograniczone dekodowanie (współdzielone z `core.net.h3` QPACK):

| Funkcja / Typ | Sygnatura / Warianty | Semantyka |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Dopisuje do `out` jeden łańcuch zakodowany kodem Huffmana z dopełnieniem EOS |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Dokładna długość zakodowana w bajtach wraz z końcowym dopełnieniem prefiksu EOS |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Dopisuje maksymalnie `max_output` zdekodowanych oktetów i zwraca liczbę dopisanych bajtów; pozostawia `out` niezmienione w razie błędu |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Odrzuca dopełnienie inne niż EOS lub `> 7`-bitowe, jawne symbole EOS oraz wyniki przekraczające `max_output` (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Tablica statyczna (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` zwraca `Maybe<HpackStaticEntry>`. Indeksy od `1` do `61` wybierają wpisy załącznika A do RFC 7541 od `:authority` do `www-authenticate`; każdy inny indeks daje `Maybe.None`. Zarówno `name()`, jak i `value()` pożyczają tekst statyczny. W połączonym wyszukiwaniu z `Http2DynamicTable.lookup` indeks `62` wybiera najnowszy wpis dynamiczny.

## Automat stanów strumienia (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // strumienie klienta są nieparzyste
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

Nieprawidłowe przejścia ujawniają się jako `StreamTransitionError.InvalidTransition { state, event }`; sterownik połączenia tłumaczy je na `RST_STREAM` poziomu strumienia z kodem `PROTOCOL_ERROR` albo na `GOAWAY` poziomu połączenia w zależności od wagi błędu (RFC 9113 §5.4).

### Przydzielanie identyfikatorów strumieni {#stream-id-allocation}

| Rola | Parzystość | Funkcja pomocnicza |
| --- | --- | --- |
| Inicjowane przez klienta | Nieparzyste | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Wypychanie z serwera (push) | Parzyste | `next_server_stream_id(current) -> Maybe<UInt32>` |

Obie zwracają `Maybe.None` po wyczerpaniu 31-bitowej przestrzeni identyfikatorów (`0x7FFFFFFF`) — sterownik MUSI wtedy wysłać `GOAWAY` i zamknąć połączenie (RFC 9113 §5.1.1).

## Model błędów (`core.net.http2.error`) {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### Stałe `ErrorCode` (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Hex | Stała | Znaczenie |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Czyste zamknięcie |
| `0x01` | `PROTOCOL_ERROR` | Ogólne naruszenie protokołu |
| `0x02` | `INTERNAL_ERROR` | Wewnętrzny błąd partnera |
| `0x03` | `FLOW_CONTROL_ERROR` | Niespójne rozliczanie okna |
| `0x04` | `SETTINGS_TIMEOUT` | Zbyt długie oczekiwanie na `SETTINGS` ACK |
| `0x05` | `STREAM_CLOSED` | Odebrano ramkę na zamkniętym strumieniu |
| `0x06` | `FRAME_SIZE_ERROR` | Ramka przekroczyła `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | Serwer odmówił przetworzenia strumienia — bezpieczne do ponowienia |
| `0x08` | `CANCEL` | Żądanie nie jest już potrzebne |
| `0x09` | `COMPRESSION_ERROR` | Stan HPACK uszkodzony — błąd krytyczny połączenia |
| `0x0A` | `CONNECT_ERROR` | Tunel `CONNECT` zawiódł |
| `0x0B` | `ENHANCE_YOUR_CALM` | Kontrola dopuszczania — zwolnij tempo (łączone także z `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | Zbyt słabe parametry TLS |
| `0x0D` | `HTTP_1_1_REQUIRED` | Partner nie może używać HTTP/2 dla tego żądania |

`connection_error(code, reason)` i `stream_error(stream_id, code, reason)` konstruują wartości `ConnectionError` oraz `StreamError`, opakowując surowy kod `UInt32` przez `ErrorCode.new` i klonując `reason`.

## Sterowanie przepływem {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) ogranicza, ile danych `DATA` każdy partner może przesłać przed otrzymaniem `WINDOW_UPDATE`. Każda ramka `DATA` zmniejsza zarówno okno strumienia, jak i okno połączenia; ujemne okno stanowi `FLOW_CONTROL_ERROR`. Warstwa przewodowa śledzi i waliduje prymitywy ramek; automatyczne dostrajanie okna oparte na BDP oraz szeregowanie poszczególnych strumieni należą do warstwy sterownika połączenia (takiej jak `core.net.weft.http2`).

## Znane ograniczenia {#known-limitations}

- Drzewo zależności priorytetów z RFC 7540 §5.3 nie jest zaimplementowane (zostało wycofane w RFC 9113 na rzecz rozszerzalnych priorytetów).
- Automatyczne dostrajanie okna BDP oraz pełne multipleksowanie połączeń znajdują się powyżej tego modułu warstwy przewodowej.
- Negocjacja ALPN (`h2`) jest obsługiwana przez `core.net.tls` i przekazywana do sterownika HTTP/2.

## Status {#status}

| Podmoduł | Status | Pakiet zgodności |
| --- | --- | --- |
| `core.net.http2` (parasol) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## Zobacz też {#see-also}

- [`core.net.http3` / `core.net.h3`](/pl/docs/stdlib/net/http3/) — HTTP/3 + QPACK współdzielące tablicę Huffmana oraz model tablicy statycznej.
- [`core.net.tls13`](/pl/docs/stdlib/net/tls/) — uzgadnianie TLS 1.3 negocjujące identyfikator ALPN `h2`.
- [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) — szkielet serwera HTTP integrujący połączenia HTTP/2.
- [`core.compress`](/pl/docs/stdlib/compress) — kompresja ładunku działa ponad ramkowaniem HTTP/2, a nie wewnątrz HPACK.
