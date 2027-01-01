---
sidebar_position: 1
title: "core.net.h3 e core.net.http3 — HTTP/3 + QPACK"
description: "HTTP/3 (RFC 9114), QPACK (RFC 9204), priorità estensibili (RFC 9218), server push, streaming e WebTransport su QUIC in puro Verum."
status: partial
status_detail: "I test di conformità dell'interprete passano su tutte le suite HTTP/3 e QPACK: core.net.h3.error e core.net.http3.qpack sono stabili, mentre le suite ombrello net/h3 e net/http3, insieme a h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} e http3/{client, error, frame, server}, dispongono di copertura parziale; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/it/docs/stdlib/net/http3"
---

# `core.net.h3` e `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Lo stack HTTP/3 in puro Verum (**Anello 5 — domain** in `core/rings.toml`)
implementa HTTP/3, la compressione degli header QPACK, le priorità estensibili,
il server push, i writer di risposte in streaming e WebTransport sopra
[`core.net.quic`](/it/docs/stdlib/net/quic/).

## Scegliere un livello HTTP/3 {#choosing-an-http3-layer}

| Esigenza | Namespace | Tipi e punti di ingresso principali |
| --- | --- | --- |
| Client o server HTTP/3 dal vivo su socket QUIC/UDP | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Macchina a stati RFC 9114 sans-I/O, trasporti personalizzati o test deterministici | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Compressione degli header QPACK stateless o dinamica (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Priorità HTTP estensibili (RFC 9218) e scheduling Weft | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Server push, corpi in streaming con backpressure o WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Avvio rapido {#quick-start}

Costruisci una `H3Response` con header ripetuti, trailer e un limite esplicito della sezione di campi `H3Settings` senza aprire un socket UDP:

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

## Allineamento alle specifiche {#specification-alignment}

| Specifica | Titolo | Ambito |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Codec dei frame, `SETTINGS`, stream unidirezionali di controllo/push, richieste, risposte, server push |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Tabella statica a 99 voci, tabella dinamica, interi con prefisso, stream encoder/decoder, sezioni di campi |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Header `priority`, frame `PRIORITY_UPDATE`, ordinamento `H3Priority` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Tabella di Huffman | Codec canonico di Huffman condiviso per HPACK e QPACK |

## `core.net.h3` vs `core.net.http3` {#core-net-h3-vs-core-net-http3}

Lo stack HTTP/3 è suddiviso in due namespace cooperanti che condividono una sola fonte di verità per le costanti wire e i codici di errore:

- **`core.net.h3`** è il **motore di protocollo sans-I/O**: frame wire RFC 9114
  (`H3Frame`), `H3Settings`, macchina a stati `H3Connection`, `H3Request`/`H3Response`,
  codec QPACK completi (`static_table`, `dynamic_table`, `integer`, `huffman`,
  `instructions`, `encoder`, `decoder`, `session`), priorità RFC 9218
  (`H3Priority`), server push (`PushEmitter`), streaming con backpressure
  (`H3DataSink`/`H3StreamingResponse`), primitive di sessione WebTransport
  (`WtSession`) e facciate di protocollo tipizzate (`H3Client`/`H3Server`).
- **`core.net.http3`** è il **livello runtime QUIC dal vivo** costruito
  direttamente sopra `core.net.h3` e
  `core.net.quic.{QuicConnection, QuicListener, QuicStream}`: il suo ombrello
  riesporta `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`,
  `Http3ErrorCode`, `H3FrameType`, `Http3Frame` e gli adattatori
  `QpackEncoder`/`QpackDecoder` che accettano valori `HeaderField` di HTTP/2
  (mentre `Http3Response` risiede in `core.net.http3.client` e
  `Http3Request`/`Http3RequestHandle` risiedono in `core.net.http3.server`). Il
  suo tipo per i codici di errore è unificato direttamente come
  `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, e
  `core.net.http3.frame` attinge le proprie costanti di tipo frame RFC 9114
  (`FT_*`) e `SETTINGS` (`SETTING_*`) direttamente da `core.net.h3.frame`.

Usa `core.net.http3.{Http3Client, Http3Server}` quando apri reali connessioni di
rete QUIC. Usa `core.net.h3.*` direttamente quando guidi un trasporto
personalizzato, esegui test deterministici o incorpori i codec HTTP/3 e QPACK
all'interno di proxy e framework come `core.net.weft.h3` (`WeftH3Config`,
`WeftH3Server<H>`, `WeftH3RequestHandler<H>`) e `core.net.weft.http3`
(`WeftQuicConfig`, `Http3WeftServer<H>`).

## Mappa dei moduli {#module-map}

| Area | Modulo | Tipi e funzioni principali |
| --- | --- | --- |
| Codec dei frame | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Impostazioni | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Richieste / risposte | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Macchina a stati connessione | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Priorità (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Server push (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Corpi in streaming | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| Encoder / decoder QPACK | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| Sessione QPACK | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| Tabelle QPACK | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| Primitive wire QPACK | `core.net.h3.qpack.{instructions, integer, huffman}` | Istruzioni degli stream encoder/decoder, interi con prefisso RFC 9204 §4.1.1, Huffman RFC 7541 §B |
| Facciate di protocollo | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Errori | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, codici QPACK `0x0200`–`0x0202`) |
| Client runtime QUIC dal vivo | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Server runtime QUIC dal vivo | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Adattatori runtime | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (da `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (riesportazione di `core.net.h3.error.H3ErrorCode`) |

## Dati di richiesta e risposta {#request-and-response-data}

`H3Request.get(authority, path)` e `H3Request.post(authority, path, body)`
costruiscono richieste, e `.with_header(name, value)` accoda campi nell'ordine
di inserimento. Ciascun `QpackHeaderField` espone i campi pubblici `name` e
`value`. `H3Request.body_bytes()` prende in prestito il payload e `into_parts()`
consuma la richiesta in `(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` accoda un frame `HEADERS` che
inizia con `:status`, un frame `DATA` per payload non vuoti e un frame `HEADERS`
finale per i trailer non vuoti con `FIN` impostato. Chiama `drain_outbound()` e
`StreamWrite.into_parts()` per estrarre `(stream_id, bytes, fin)`. I peer
possono consegnare i byte incrementalmente; `take_request()` e
`take_response(stream_id)` restituiscono i messaggi completati una volta dopo
`FIN`. Le risposte informative `1xx` mantengono aperto lo stream per la risposta
finale, mentre `DATA` prima del `HEADERS` iniziale o `FIN` a metà frame
restituiscono errori di protocollo.

Nel bridging verso Weft (`core.net.weft.h3_conversion`), i target si dividono al
primo `?` (distinguendo una query assente `/cogs` da una query vuota `/cogs?`),
l'authority mappa su `host`, gli header ripetuti preservano l'ordine, `TRACE`
mappa su `Method.Trace` e i metodi non riconosciuti restituiscono
`WeftError.MethodNotAllowed`.

:::note{title="Nota sul compilatore nativo macOS"}
I percorsi di conversione delle risposte HTTP/3 e di decodifica Huffman QPACK
funzionano nell'interprete; la compilazione AOT nativa su macOS rifiuta
attualmente l'array di lavoro a dimensione fissa del decodificatore Huffman e le
letture di array impacchettati attraverso il flusso di controllo nella conversione Weft.
:::

## Codici di errore unificati e costanti wire {#unified-error-codes-and-wire-constants}

`core.net.http3` riutilizza direttamente le definizioni di protocollo in
`core.net.h3` anziché duplicare le tabelle wire:

- **`core.net.http3.error`**: unifica i codici di errore tramite
  `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, pertanto
  `Http3ErrorCode` e `H3ErrorCode` sono il medesimo tipo e contengono tutte le
  costanti RFC 9114 §8.1 (`0x0100`–`0x0110`) e RFC 9204 §6 (`0x0200`–`0x0202`)
  insieme a `Display`, `Debug`, `PartialEq` ed `Eq`.
- **`core.net.http3.frame`**: monta le costanti di tipo frame RFC 9114
  (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`,
  `FT_GOAWAY`, `FT_MAX_PUSH_ID`) da `core.net.h3.frame` per `H3FrameType.to_u64`
  e definisce alias diretti di `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`,
  `H3_SETTINGS_MAX_FIELD_SECTION_SIZE` e `H3_SETTINGS_QPACK_BLOCKED_STREAMS`
  verso `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`.

## Impostazioni di connessione e facciate di trasporto {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` omette `MAX_FIELD_SECTION_SIZE` (`0x06`); chiama
  `with_field_section_limit(max)` per annunciare un limite esplicito (incluso
  `0`). Passa le impostazioni a `ClientOptions.with_settings` o
  `ServerOptions.with_settings`.
- In `core.net.h3`, `H3Server.bind` apre un vero endpoint UDP (la porta `0`
  assegna una porta effimera, ispezionabile tramite `local_addr()` e rilasciata
  tramite `close().await`), smistando ciascuna richiesta completata a una closure
  (`run`) o a `H3Handler.serve` (`run_with`). Per le applicazioni Weft,
  `core.net.weft.h3` avvolge `H3Server` con `WeftH3Config` (`server`,
  `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`),
  `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`) e
  `WeftH3RequestHandler<H>` (che implementa `H3Handler`). Al contrario,
  `core.net.h3.client.H3Client` collega attualmente una coppia stub di
  lettura/scrittura di trasporto — usa **`core.net.http3.Http3Client`** per
  I/O client QUIC dal vivo su UDP.
- `H3Client.connect` e `H3Client.connect_resumed` (`core.net.h3.client`)
  convalidano URL HTTPS con un host (usando la porta predefinita `443`,
  gestendo letterali IPv6 tra parentesi quadre e rimuovendo userinfo e percorso
  da `:authority`), e `connect_resumed` rifiuta i dati early ripresi che
  superano la quota del session ticket prima della risoluzione del peer.
  `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` si connette
  direttamente a un `SocketAddr` risolto.

## QPACK (`core.net.h3.qpack` e `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/it/docs/stdlib/net/http3/qpack) comprime gli header utilizzando una
tabella statica a 99 voci, stringhe letterali/Huffman e una tabella dinamica
opzionale sincronizzata tramite stream unidirezionali dedicati di encoder e
decoder.

- Per il framing stateless esclusivamente statico, usa `encode_field_section` /
  `decode_field_section` (oppure `QpackSession.new(0, 0)`).
- Per la compressione con tabella dinamica, costruisci
  `QpackSession.new(encoder_cap, decoder_cap)` (oppure
  `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) e scambia in ordine gli
  aggiornamenti dell'encoder e le conferme del decoder. Quando la decodifica
  restituisce `QpackProgress.Blocked`, conserva il blocco degli header e
  riprova dopo aver applicato ulteriori byte dello stream dell'encoder.

## Priorità (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` modella l'urgenza RFC 9218 (`0..=7`, `0` massima, predefinita `3`)
e la consegna incrementale (`Bool`, predefinita `false`). I suoi campi sono
privati; leggili tramite `urgency(&self) -> UInt8`,
`is_incremental(&self) -> Bool` e confronta l'ordine di priorità con
`beats(&self, other: &H3Priority) -> Bool`:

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

`H3Priority` ha carattere consultivo; gli scheduler e `core.net.weft.h3_priority.PrioritySlot`
di Weft lo consumano esplicitamente.

## Invarianti di protocollo {#protocol-invariants}

| Invariante | Modulo |
| --- | --- |
| L'occupazione in byte della tabella dinamica non supera mai la capacità negoziata; le voci referenziate non vengono espulse | `core.net.h3.qpack.dynamic_table` |
| Il decodificatore canonico di Huffman RFC 7541 Appendice B rifiuta i simboli EOS e il padding non valido | `core.net.h3.qpack.huffman` |
| I tipi degli stream unidirezionali di controllo, push e QPACK sono convalidati prima dello smistamento dei frame | `core.net.h3.{frame, connection}` |

## Pagine di approfondimento {#deep-dive-pages}

- [Frame (RFC 9114 §7)](/it/docs/stdlib/net/http3/frames) — tutte le varianti di frame, prefissi dei tipi di stream, regole di validità, ID `SETTINGS`, `GOAWAY`.
- [QPACK (RFC 9204)](/it/docs/stdlib/net/http3/qpack) — interi con prefisso, tabelle statiche/dinamiche, istruzioni degli stream encoder/decoder, codec Huffman, API di sessione.
- [Priorità (RFC 9218)](/it/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, parsing Structured-Header e `PrioritySlot` di Weft.
- [Server push (RFC 9114 §4.6)](/it/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` e `CANCEL_PUSH`.

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.net.h3` (ombrello) | **parziale** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stabile** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (ombrello) | **parziale** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stabile** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` e `core.net.h3.qpack.*` | **parziale** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **parziale** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## Vedi anche {#see-also}

- [`core.net.quic`](/it/docs/stdlib/net/quic/) — trasporto QUIC v1 che trasporta gli stream HTTP/3.
- [`core.net.tls13`](/it/docs/stdlib/net/tls/) — handshake TLS 1.3 che negozia ALPN `"h3"`.
- [`core.net.http2`](/it/docs/stdlib/http2) — HTTP/2 + HPACK che condivide il codebook di Huffman.
- [`core.net.weft`](/it/docs/stdlib/net/weft/overview) — framework server HTTP che integra handler e priorità HTTP/3.
