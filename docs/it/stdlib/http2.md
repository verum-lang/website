---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Protocollo wire HTTP/2 in puro Verum (livello frame, SETTINGS, FSM degli stream) e compressione delle intestazioni HPACK (tabelle statiche e dinamiche, Huffman, forme letterali). Il substrato per qualsiasi client, server o proxy HTTP/2."
status: partial
status_detail: "I test di conformità dell'interprete passano su tutti gli 8 sottomoduli in core-tests/net/http2: error, hpack, static_table e stream sono stable, mentre le suite ombrello, frame, settings e huffman dispongono di copertura partial; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/it/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementazione in puro Verum di HTTP/2 (RFC 7540 / RFC 9113) e del relativo
formato di compressione delle intestazioni HPACK (RFC 7541), collocata al
**Ring 5 — domain** in `core/rings.toml`. `core.net.http2` fornisce le
primitive a livello wire — codifica/decodifica dei frame, codificatore/decodificatore
HPACK, validazione di `SETTINGS` e macchina a stati finiti per singolo stream —
da cui si assemblano un client, un server o un proxy trasparente HTTP/2.

## Scegliere un componente HTTP/2 {#choosing-an-http2-component}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Analizzare o serializzare intestazioni da 9 byte e frame tipizzati (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Negoziare i limiti di connessione e validare i vincoli RFC §6.5.2 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Comprimere e decomprimere blocchi di intestazioni con tabelle statiche e dinamiche | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Tracciare le transizioni del ciclo di vita degli stream RFC §5.1 e allocare gli ID degli stream | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Codec Huffman condiviso o tabella statica delle intestazioni a 61 voci (riutilizzati anche da QPACK) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Networking di livello superiore, trasporto QUIC/HTTP/3 o control plane per service mesh | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3) o [`core.mesh`](./mesh) | Moduli fratelli di networking / mesh |

## Allineamento alle specifiche {#spec-alignment}

| Specifica | Titolo | Copertura |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Livello frame, SETTINGS, FSM degli stream, GOAWAY, codici di errore |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Tabella statica (§A), tabella dinamica, Huffman (§B), codec per interi (§5.1), forme letterali (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (rende obsoleta la 7540) | Chiarimenti recepiti; l'albero deprecato di priorità degli stream non è implementato |

## Struttura del modulo {#module-layout}

| Sottomodulo | Scopo |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (sequenza magica di 24 byte) e riesportazioni dei tipi principali di framing, SETTINGS, encoder/decoder HPACK, FSM degli stream ed errori (montare direttamente i sottomoduli per `StreamEvent`, `PriorityData`, le costanti di impostazione, `Http2DynamicTable`, `huffman` e `static_table`) |
| `core.net.http2.error` | Variante `Http2Error` con etichetta di ambito, `ErrorCode` con tutte le 14 costanti RFC §7, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, ADT tipizzato `Http2Frame`, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, valori predefiniti RFC §6.5.2, `apply` con verifica dei limiti |
| `core.net.http2.huffman` | Codifica Huffman dell'Appendice B RFC 7541 e decodifica limitata condivisa da HPACK e QPACK |
| `core.net.http2.static_table` | Tabella statica HPACK a 61 voci (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, allocatori di stream-ID |

## Avvio rapido {#quick-start}

Codifica e decodifica un blocco di intestazioni HPACK HTTP/2 e fai avanzare la macchina a stati finiti di uno stream client da `Idle` a `Closed`:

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

## Preambolo di connessione {#connection-preface}

Ogni connessione HTTP/2 si apre con il client che trasmette esattamente questi
24 byte (RFC 9113 §3.4) subito dopo il completamento del TLS negoziato via ALPN
(`h2`):

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// Su TcpStream usare write_all_bytes(&PREFACE).await (TlsStream espone async write_all).
// L'helper read_exact_24 legge 24 byte dal trasporto e mappa gli errori di I/O in Http2Error.IoFailure.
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

Dopo il preambolo ciascun peer invia un frame `SETTINGS`; i frame `SETTINGS`
sono obbligatori e compaiono prima di qualsiasi altro tipo di frame.

## Pipeline dei frame {#frame-pipeline}

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

Un ciclo minimo dei frame (dove `read_exact_9`, `read_exact_owned` e `send_settings_ack` sono helper di trasporto che mappano gli errori di I/O in `Http2Error.IoFailure`):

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
                // Decodifica HPACK + passo StreamFsm + dispatch applicativo.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Contabilizzazione del controllo di flusso + assemblaggio del corpo.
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

## Tipi di frame (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| Variante `Http2Frame` | Byte wire `FrameType` | Scopo | Stream ID valido |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Payload applicativo; soggetto a controllo di flusso | stream ≠ 0 |
| `HeadersFrame` | `0x1` | Frammento del blocco di intestazioni di richiesta / risposta | stream ≠ 0 |
| `PriorityFrame` | `0x2` | Priorità consultiva (deprecata nella RFC 9113) | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | Termina un singolo stream | stream ≠ 0 |
| `SettingsFrame` | `0x4` | Parametri di connessione o ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | Prenotazione server-push | stream ≠ 0 |
| `PingFrame` | `0x6` | Keepalive / sonda RTT (8 byte opachi) | stream = 0 |
| `GoAwayFrame` | `0x7` | Chiusura controllata della connessione | stream = 0 |
| `WindowUpdateFrame` | `0x8` | Incremento di credito del controllo di flusso | 0 o stream ID |
| `ContinuationFrame` | `0x9` | Frammento di continuazione `HEADERS` / `PUSH_PROMISE` | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | Frame di estensione non riconosciuto preservato grezzo | qualsiasi ID valido a 31 bit |

Un frame che arriva sullo stream ID sbagliato emerge come
`Http2Error.ConnectionError` con `ErrorCode.PROTOCOL_ERROR` — secondo la RFC
9113 §5.1, `stream 0` è riservato ai frame a livello di connessione e non può
trasportare dati di richiesta o risposta.
`Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` convalida gli stream ID, i
limiti del payload e le dipendenze di priorità prima di accodare alcun byte a
`out`.

## `SettingId` e `Settings` {#settingid-and-settings}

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

### Valori predefiniti e limiti {#default-values-and-bounds}

| Parametro | Predefinito RFC | Limiti applicati da `Settings.apply` |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | Intero senza segno a 32 bit, nessun limite superiore rigido |
| `ENABLE_PUSH` | `1` (`true`) | `0` o `1` — qualsiasi altro valore restituisce `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (illimitato) | `0` disabilita nuovi stream (valido) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); l'overflow restituisce `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | Da `16384` (`2¹⁴`) a `16777215` (`2²⁴ − 1`); fuori intervallo restituisce `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (illimitato) | Consultivo — i peer possono comunque inviare liste più grandi |

`Settings.apply(id, value)` esegue questi controlli sui limiti e restituisce
`Http2Error.ConnectionError` in caso di violazione, in modo che un peer
difettoso non possa corrompere silenziosamente lo stato della connessione. I
valori `SettingId` sconosciuti vengono ignorati secondo la RFC 9113 §6.5.2.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK codifica una sequenza di campi di intestazione come rappresentazioni wire:

| Forma | Prefisso | Sezione RFC 7541 | Uso |
| --- | --- | --- | --- |
| Campo di intestazione indicizzato | `0b1xxxxxxx` | §6.1 | Fa riferimento a una voce della tabella statica o dinamica |
| Letterale con indicizzazione incrementale | `0b01xxxxxx` | §6.2.1 | Emette e inserisce nella tabella dinamica |
| Letterale senza indicizzazione | `0b0000xxxx` | §6.2.2 | Emette senza inserire |
| Letterale mai indicizzato | `0b0001xxxx` | §6.2.3 | Emette; i proxy devono preservare la codifica mai indicizzata (per i segreti) |
| Aggiornamento dimensione tabella dinamica | `0b001xxxxx` | §6.3 | Riduce o ingrandisce la tabella dinamica del decoder |

### Coppia encoder / decoder {#encoder-decoder-pair}

Mantieni un `HpackEncoder` e un `HpackDecoder` per ciascuna direzione di una
connessione. Nell'esempio seguente, la prima intestazione entra nella tabella
dinamica mentre la seconda usa la rappresentazione mai indicizzata:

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

Il decoder restituisce i campi nell'ordine wire. `name()` e `value()` di
ciascun campo prendono in prestito il relativo testo. Indici non validi
producono `HpackError.InvalidIndex`.

### Dimensionamento della tabella dinamica {#dynamic-table-sizing}

La tabella dinamica parte da `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` byte.
La chiamata a `decoder.set_max_table_size(size)` aggiorna il limite consentito e
riduce immediatamente la tabella quando `size` è inferiore al limite corrente della
tabella; l'aumento della dimensione attiva della tabella avviene quando il peer
emette un'istruzione §6.3 di aggiornamento della dimensione della tabella dinamica
in un blocco di intestazioni. L'encoder pianifica un ridimensionamento tramite
`schedule_resize(new_max)`, emettendo un aggiornamento di dimensione §6.3 prima
del blocco di intestazioni codificato successivo.

Ciascuna voce costa `name.len() + value.len() + 32` byte. Inserire una voce più
grande della dimensione massima corrente svuota la tabella dinamica emettendo
comunque il campo di intestazione decodificato.

### Codec Huffman (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` espone la codifica di stringhe Huffman RFC 7541 §5.2 / Appendice B e la decodifica limitata (condivise con QPACK di `core.net.h3`):

| Funzione / Tipo | Firma / Varianti | Semantica |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Accoda a `out` una stringa codificata in Huffman con padding EOS |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Lunghezza esatta in byte della codifica, incluso il padding finale con prefisso EOS |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Accoda fino a `max_output` ottetti decodificati e restituisce i byte accodati; lascia `out` invariato in caso di errore |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Rifiuta padding non-EOS o di `> 7` bit, simboli EOS espliciti e output che superano `max_output` (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Tabella statica (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` restituisce
`Maybe<HpackStaticEntry>`. Gli indici da `1` a `61` selezionano le voci
dell'Appendice A RFC 7541 da `:authority` a `www-authenticate`; qualsiasi altro
indice produce `Maybe.None`. Sia `name()` sia `value()` prendono in prestito
testo statico. In una ricerca combinata con `Http2DynamicTable.lookup`,
l'indice `62` seleziona la voce dinamica più recente.

## Macchina a stati degli stream (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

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
    let mut fsm = StreamFsm.new(3);  // gli stream del client sono dispari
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

Le transizioni non valide emergono come
`StreamTransitionError.InvalidTransition { state, event }`; il driver di
connessione le traduce in un `RST_STREAM` a livello di stream con
`PROTOCOL_ERROR` oppure in un `GOAWAY` a livello di connessione a seconda della
gravità (RFC 9113 §5.4).

### Allocazione degli stream-ID {#stream-id-allocation}

| Ruolo | Parità | Helper |
| --- | --- | --- |
| Avviato dal client | Dispari | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Server push | Pari | `next_server_stream_id(current) -> Maybe<UInt32>` |

Entrambi restituiscono `Maybe.None` una volta esaurito lo spazio degli ID a 31
bit (`0x7FFFFFFF`) — il driver DEVE quindi inviare `GOAWAY` e chiudere la
connessione (RFC 9113 §5.1.1).

## Modello degli errori (`core.net.http2.error`) {#error-model-core-net-http2-error}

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

### Costanti `ErrorCode` (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Hex | Costante | Significato |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Arresto pulito |
| `0x01` | `PROTOCOL_ERROR` | Violazione generica del protocollo |
| `0x02` | `INTERNAL_ERROR` | Errore interno del peer |
| `0x03` | `FLOW_CONTROL_ERROR` | Contabilizzazione della finestra incoerente |
| `0x04` | `SETTINGS_TIMEOUT` | ACK di `SETTINGS` troppo lento |
| `0x05` | `STREAM_CLOSED` | Frame ricevuto su uno stream chiuso |
| `0x06` | `FRAME_SIZE_ERROR` | Il frame ha superato `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | Il server ha rifiutato di elaborare lo stream — sicuro riprovare |
| `0x08` | `CANCEL` | La richiesta non è più necessaria |
| `0x09` | `COMPRESSION_ERROR` | Stato HPACK corrotto — fatale per la connessione |
| `0x0A` | `CONNECT_ERROR` | Tunnel `CONNECT` fallito |
| `0x0B` | `ENHANCE_YOUR_CALM` | Controllo di ammissione — rallentare (abbinato anche a `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | Parametri TLS troppo deboli |
| `0x0D` | `HTTP_1_1_REQUIRED` | Il peer non può parlare HTTP/2 su questa richiesta |

`connection_error(code, reason)` e `stream_error(stream_id, code, reason)`
costruiscono valori `ConnectionError` e `StreamError` avvolgendo il codice grezzo
`UInt32` in `ErrorCode.new` e clonando `reason`.

## Controllo di flusso {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) limita quanti `DATA` ciascun peer può
trasmettere prima di ricevere un `WINDOW_UPDATE`. Ciascun frame `DATA`
decrementa sia la finestra a livello di stream sia quella a livello di
connessione; una finestra negativa costituisce un `FLOW_CONTROL_ERROR`. Il
livello wire traccia e convalida le primitive dei frame; l'auto-tuning della
finestra guidato dal BDP e la pianificazione per singolo stream appartengono al
livello del driver di connessione (come `core.net.weft.http2`).

## Limitazioni note {#known-limitations}

- L'albero delle dipendenze di priorità RFC 7540 §5.3 non è implementato
  (deprecato nella RFC 9113 a favore delle priorità estensibili).
- L'auto-tuning automatico della finestra BDP e il multiplexing completo delle
  connessioni risiedono sopra questo modulo a livello wire.
- La negoziazione ALPN (`h2`) è gestita da `core.net.tls` e passata al driver
  HTTP/2.

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.net.http2` (ombrello) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## Voci correlate {#see-also}

- [`core.net.http3` / `core.net.h3`](/it/docs/stdlib/net/http3/) — HTTP/3 + QPACK che condividono la tabella di Huffman e il modello di tabella statica.
- [`core.net.tls13`](/it/docs/stdlib/net/tls/) — handshake TLS 1.3 che negozia l'identificatore ALPN `h2`.
- [`core.net.weft`](/it/docs/stdlib/net/weft/overview) — framework per server HTTP che integra connessioni HTTP/2.
- [`core.compress`](/it/docs/stdlib/compress) — la compressione del payload risiede sopra il framing HTTP/2, non dentro HPACK.
