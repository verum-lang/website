---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Protocollo wire HTTP/2 in puro Verum (livello frame, SETTINGS, macchina a stati degli stream) e compressione delle intestazioni HPACK (tabelle statiche e dinamiche, Huffman, forme letterali). Il substrato per qualsiasi client, server o proxy HTTP/2."
status: partial
locale: "it"
canonicalId: "stdlib/http2"
canonicalSha256: "b6fd890d41203a47"
slug: "/it/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementazione in puro Verum di HTTP/2 (RFC 7540) e del relativo formato di
compressione delle intestazioni HPACK (RFC 7541). `core.net.http2` fornisce le
primitive a livello wire — codifica / decodifica dei frame, codificatore /
decodificatore HPACK, macchina a stati dello stream — a partire dalle quali si
costruiscono un client, un server o un proxy trasparente.

## Allineamento alle specifiche {#spec-alignment}

| Specifica | Titolo | Copertura |
|-----------|--------|-----------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Livello frame, SETTINGS, FSM degli stream, GOAWAY, codici di errore |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Tabella statica (§A), tabella dinamica, Huffman (§B), codec per interi (§5.1), forme letterali (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (rende obsoleta la 7540) | Tutti i chiarimenti recepiti; l'albero di priorità degli stream è deprecato e non implementato |

## Struttura del modulo {#module-layout}

| Sottomodulo | Scopo |
|-------------|-------|
| `core.net.http2` (mod) | `PREFACE` (sequenza magica di 24 byte), riesportazione diretta della superficie pubblica sottostante |
| `core.net.http2.error` | Variante `Http2Error` con etichetta di ambito, `ErrorCode` con tutte le 14 costanti RFC §7 |
| `core.net.http2.frame` | `FrameHeader`, ADT tipizzato `Frame`, `FrameType`, `FrameFlags`, codifica / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, valori predefiniti RFC §6.5.2, `apply` con verifica dei limiti |
| `core.net.http2.huffman` | Codifica Huffman dell'Appendice B RFC 7541 e decodifica limitata con la tabella condivisa tra HPACK e QPACK |
| `core.net.http2.static_table` | Tabella statica HPACK a 61 voci (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Preambolo di connessione {#connection-preface}

Ogni connessione HTTP/2 si apre con il client che trasmette esattamente
questi 24 byte (RFC 7540 §3.5) subito dopo il completamento del TLS
negoziato tramite ALPN:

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

Dopo il preambolo ciascun peer invia un frame `SETTINGS`; i frame SETTINGS
non sono facoltativi e compaiono prima di qualsiasi altro tipo di frame.

## Pipeline dei frame {#frame-pipeline}

```mermaid
flowchart LR
    R["Leggi intestazione di 9 byte"] --> D[FrameHeader.decode]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|sì| P["Leggi payload"]
    P --> F[Frame.decode_payload]
    F --> M["Smista per variante"]
```

Un ciclo minimo:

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
                // Decodifica HPACK + passo FSM dello stream + dispatch applicativo.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Contabilizzazione controllo di flusso + assemblaggio del corpo.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM gestiti dal driver di connessione */ }
        }
    }
}
```

## Tipi di frame (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Tipo | Hex | Scopo | ID stream valido |
|------|-----|-------|------------------|
| `DataFrame` | 0x0 | Dati applicativi; soggetti a controllo di flusso | stream ≠ 0 |
| `HeadersFrame` | 0x1 | Blocco intestazioni di richiesta / risposta | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Priorità indicativa (deprecata nella 9113) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Termina un singolo stream | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Parametri di connessione / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Prenotazione server-push | stream ≠ 0 |
| `PingFrame` | 0x6 | Keepalive / sonda RTT | stream = 0 |
| `GoAwayFrame` | 0x7 | Chiusura controllata della connessione | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Credito per il controllo di flusso | 0 o ID stream |
| `ContinuationFrame` | 0x9 | Coda di HEADERS / PUSH_PROMISE | stream ≠ 0 |

Un frame su un ID stream errato emerge come `Http2Error.ConnectionError`
con `ErrorCode.PROTOCOL_ERROR` — .1, `stream 0` è riservato ai frame con
ambito di connessione e non può trasportare dati di richiesta o risposta.

## `SettingId` e `Settings` {#settingid-and-settings}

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

### Valori predefiniti e limiti {#default-values-and-bounds}

| Parametro | Predefinito RFC | Limiti |
|-----------|-----------------|--------|
| HEADER_TABLE_SIZE | 4096 | intero senza segno a 32 bit, nessun limite superiore rigido |
| ENABLE_PUSH | 1 (true) | 0 o 1 — qualsiasi altro valore è `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | illimitato | 0 disabilita nuovi stream (valido) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; l'overflow è `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; fuori intervallo è `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | illimitato | indicativo — i peer possono comunque superarlo |

`Settings.apply(id, value)` esegue queste verifiche sui limiti e restituisce
un `Http2Error.ConnectionError` in caso di violazione, impedendo a un peer
anomalo di corrompere silenziosamente lo stato della connessione. Gli ID
`SettingId` sconosciuti vengono ignorati (§6.5.2, MUST).

## HPACK {#hpack}

HPACK codifica una sequenza di campi di intestazione come *rappresentazioni*:

| Forma | Prefisso | § | Uso |
|-------|----------|---|-----|
| Campo intestazione indicizzato | `0b1xxxxxxx` | 6.1 | Fa riferimento a una voce della tabella statica/dinamica |
| Letterale con indicizzazione incrementale | `0b01xxxxxx` | 6.2.1 | Emette + inserisce nella tabella dinamica |
| Letterale senza indicizzazione | `0b0000xxxx` | 6.2.2 | Emette senza inserire |
| Letterale mai indicizzato | `0b0001xxxx` | 6.2.3 | Emette; i proxy devono inoltrarlo come mai indicizzato |
| Aggiornamento dimensione tabella dinamica | `0b001xxxxx` | 6.3 | Riduce / amplia la tabella dinamica del decodificatore |

### Coppia codificatore / decodificatore {#encoder-decoder-pair}

Mantieni un codificatore e un decodificatore per ciascuna direzione della connessione. Qui il primo letterale entra nella tabella dinamica. Il secondo usa la rappresentazione mai indicizzata.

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

Il decodificatore restituisce i campi nell'ordine wire. I metodi `name()` e `value()` di ciascun campo prendono in prestito il rispettivo testo. Indici non validi producono `HpackError.InvalidIndex`.

### Dimensionamento della tabella dinamica {#dynamic-table-sizing}

La tabella dinamica parte da `DEFAULT_HEADER_TABLE_SIZE = 4096` byte.
Quando i `SETTINGS` del peer annunciano un `HEADER_TABLE_SIZE` diverso, il
decodificatore ridimensiona immediatamente (§6.3). Il codificatore può pianificare
un ridimensionamento tramite `schedule_resize(new_max)` — la chiamata successiva
a `encode` emette una rappresentazione di aggiornamento §6.3 prima del blocco di intestazioni.

Ogni voce occupa le lunghezze in byte di nome e valore più 32 byte.
Un inserimento più grande del massimo svuota la tabella dinamica. Il campo
fuori misura compare comunque nell'elenco delle intestazioni decodificate.

## Tabella statica (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` restituisce `Maybe<HpackStaticEntry>`.
Gli indici da 1 a 61 selezionano le voci da `:authority` a
`www-authenticate`. Qualsiasi altro indice produce `Maybe.None`. Sia `name()` sia
`value()` prendono in prestito testo statico. In una ricerca combinata con
`Http2DynamicTable.lookup`, l'indice 62 seleziona la voce dinamica più recente.

## Macchina a stati degli stream (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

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
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // gli stream client sono dispari
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Le transizioni non valide emergono come `StreamTransitionError.InvalidTransition
{ state, event }`; il driver di connessione le traduce in un
`RST_STREAM` a livello di stream con `PROTOCOL_ERROR` oppure in un `GOAWAY`
a livello di connessione a seconda della gravità (§5.4.1 vs §5.4.2).

### Allocazione degli ID stream {#stream-id-allocation}

| Ruolo | Parità | Helper |
|-------|--------|--------|
| Avviato dal client | Dispari | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Server push | Pari | `next_server_stream_id(current) -> Maybe<UInt32>` |

Entrambi restituiscono `None` una volta esaurito lo spazio di ID a 31 bit (`0x7FFFFFFF`)
— il driver DEVE allora inviare `GOAWAY` e chiudere la
connessione (RFC 7540 §5.1.1).

## Modello degli errori {#error-model}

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

### Costanti `ErrorCode` (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Hex | Nome | Significato |
|-----|------|-------------|
| 0x00 | `NO_ERROR` | Chiusura pulita |
| 0x01 | `PROTOCOL_ERROR` | Violazione generica della specifica |
| 0x02 | `INTERNAL_ERROR` | Errore interno del peer |
| 0x03 | `FLOW_CONTROL_ERROR` | Conteggio della finestra incoerente |
| 0x04 | `SETTINGS_TIMEOUT` | SETTINGS ACK ha impiegato troppo tempo |
| 0x05 | `STREAM_CLOSED` | Frame ricevuti su uno stream chiuso |
| 0x06 | `FRAME_SIZE_ERROR` | Il frame ha superato MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | Il server ha rifiutato di elaborare lo stream — sicuro riprovare |
| 0x08 | `CANCEL` | La richiesta non è più necessaria |
| 0x09 | `COMPRESSION_ERROR` | Stato HPACK corrotto — fatale per la connessione |
| 0x0A | `CONNECT_ERROR` | Tunnel del metodo CONNECT non riuscito |
| 0x0B | `ENHANCE_YOUR_CALM` | Controllo di ammissione — rallentare |
| 0x0C | `INADEQUATE_SECURITY` | Parametri TLS troppo deboli |
| 0x0D | `HTTP_1_1_REQUIRED` | Il peer non può parlare HTTP/2 su questa richiesta |

`connection_error(code, reason)` e `stream_error(stream_id, code, reason)`
sono i costruttori canonici; avvolgono il codice u32 grezzo in
`ErrorCode.new` e clonano il testo del motivo.

## Controllo di flusso {#flow-control}

`INITIAL_WINDOW_SIZE` (predefinito 65535) limita quanti DATA ciascun peer
può trasmettere prima di ricevere un `WINDOW_UPDATE`. Ogni frame DATA
decrementa sia la finestra a livello di stream sia quella a livello di connessione;
una finestra che diventerebbe negativa costituisce un `FLOW_CONTROL_ERROR`. Il livello
frame traccia gli interi grezzi del credito; l'orchestrazione di livello superiore
(regolazione automatica guidata da BDP, prioritizzazione per stream) si trova sopra
questo modulo ed è tipicamente implementata nel livello middleware weft.

## Funzionalità differite {#deferred}

- Albero di priorità completo RFC 7540 §5.3 (deprecato in RFC 9113 a favore
  dello schema di priorità estensibili usato da HTTP/3).
- Regolazione automatica della finestra basata su BDP (risiede nel driver
  di connessione, non nel livello wire).
- Collante per la negoziazione ALPN — `core.net.tls` espone l'ALPN selezionato.

## Vedi anche {#see-also}

- [`stdlib/net/http3`](/it/docs/stdlib/net/http3/) — HTTP/3 + QPACK; condivide
  la filosofia di disposizione della tabella statica.
- [`stdlib/net/tls`](/it/docs/stdlib/net/tls/) — handshake TLS 1.3 che
  trasporta l'identificatore ALPN `h2`.
- [`stdlib/compress`](/it/docs/stdlib/compress) — corpi opzionali in stile
  `permessage-deflate` si collocano sopra HPACK, non al suo interno.
