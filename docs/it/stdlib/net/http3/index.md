---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "HTTP/3 (RFC 9114), QPACK (RFC 9204) e priorità estensibili (RFC 9218) in puro Verum — facciate client e server sul trasporto core.net.quic."
locale: "it"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/it/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

Un'implementazione in puro Verum di HTTP/3, della compressione degli header QPACK e
dello schema di priorità estensibili:

| Specifica | Titolo | Ambito |
|-----------|--------|--------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Livello dei frame, SETTINGS, flussi, richieste, risposte |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Tabelle statica + dinamica, stato di encoder e decoder |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Header `priority` / frame `PRIORITY_UPDATE` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Tabella di Huffman | Riutilizzata dalla codifica delle stringhe QPACK |

`core.net.h3` fornisce il codec dei frame RFC 9114, il codec QPACK RFC 9204,
le priorità RFC 9218 e la macchina a stati del protocollo sopra
[`core.net.quic`](/it/docs/stdlib/net/quic/). Al suo fianco, `core.net.http3`
esporta il runtime live `Http3Client` e `Http3Server` in puro Verum direttamente
sopra `core.net.quic.{QuicConnection, QuicListener, QuicStream}`, riutilizzando
`core.net.h3.qpack` per la compressione degli header. Il livello QUIC fornisce i
flussi; i frame HTTP/3 scorrono al loro interno e QPACK utilizza una coppia di flussi
unidirezionali riservati per direzione come prescritto dalla RFC.

## Mappa dei moduli {#module-map}

| Area | Modulo | Tipi chiave |
|------|--------|-------------|
| Livello dei frame (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Impostazioni | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Richieste / risposte | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Facciata client | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Facciata server | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Driver di connessione | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Priorità (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| Encoder QPACK | `core.net.h3.qpack.encoder` | `encode_field_section` |
| Decoder QPACK | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| Tabella statica QPACK (99 voci) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| Tabella dinamica QPACK | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, capacità + espulsione |
| Huffman (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, tabella canonica |
| Errori | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Client runtime QUIC live | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Server runtime QUIC live | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Framing HTTP/3 e QPACK a runtime | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## Dati di richiesta e risposta {#request-and-response-data}

`H3Request.get(authority, path)` e `H3Request.post(authority, path, body)`
costruiscono richieste. Chiama `with_header(name, value)` per accodare un campo. Una
`H3Response` restituita espone lo stato, gli header ordinati, i byte del corpo e i trailer.
Ciascun `QpackHeaderField` possiede i campi pubblici `name` e `value`. I nomi ripetuti
mantengono il loro ordine di inserimento.

`H3Request.body_bytes()` prende in prestito il payload. Consumare una richiesta con
`into_parts()` produce il metodo, lo schema, l'authority, il target della richiesta, i campi
ordinari e il corpo, in quest'ordine. Weft suddivide il target al primo `?`.
I target `/cogs` e `/cogs?` producono rispettivamente una query assente e una query vuota.
L'authority HTTP/3 fornisce il valore `host`. Gli altri campi header
ripetuti mantengono il proprio ordine. Il metodo di estensione `TRACE` mappa a
`Method.Trace`, mentre un metodo non supportato restituisce `WeftError.MethodNotAllowed`.

Per fornire campi ripetuti in una risposta, accoda ciascun valore a un `Headers`
e passalo a `Response.with_headers(headers)`. La conversione Weft preserva
lo stato, i campi ordinati e il corpo. Su macOS il compilatore nativo rifiuta una
conversione che legge un array impaccato attraverso il flusso di controllo; l'interprete
esegue la stessa conversione.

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

`H3Connection.send_response(stream_id, &response)` accoda un frame HEADERS
con `:status` per primo, un frame DATA per un corpo non vuoto e un secondo frame HEADERS
per trailer non vuoti. La scrittura accodata trasporta FIN. Per recuperare i
byte codificati dello stream, chiama `drain_outbound()`.

Chiama `into_parts()` su ciascun `StreamWrite` in uscita per ottenerne l'ID di flusso,
i byte e il flag FIN. Un peer può ricevere il frame un byte alla volta.
`take_request()` e `take_response(stream_id)` consegnano i messaggi completati
una sola volta, dopo FIN. Le risposte informative lasciano aperto il flusso per la risposta
finale. I campi trailer di una risposta restano separati dai suoi header
iniziali. DATA prima degli header iniziali e FIN all'interno di un frame parziale
sono errori. Questi percorsi di invio e ricezione vengono eseguiti nell'interprete; su
macOS la compilazione nativa si ferma sull'array di lavoro a dimensione fissa del decoder Huffman.

## Impostazioni di connessione e trasporto {#connection-settings-and-transport}

`H3Settings.defaults()` lascia non specificato il limite di dimensione della sezione dei campi.
Usa `with_field_section_limit(maximum)` per annunciare un limite finito,
incluso zero. Passa le impostazioni risultanti a `ClientOptions.with_settings`
o `ServerOptions.with_settings`. La connessione le scrive nel suo primo
frame sul flusso di controllo. Vedi [Frame HTTP/3](/it/docs/stdlib/net/http3/frames).

Il driver di connessione HTTP/3 accetta byte di flussi QUIC e accoda le scritture
in uscita. Il client ad alto livello risolve un peer e costruisce lo stato HTTP/3.
La sua lettura del trasporto restituisce un batch vuoto e la sua scrittura scarta il batch,
quindi una richiesta tramite questa facciata non riceve una risposta di rete.
`H3Server.bind` apre un endpoint UDP e restituisce un errore di bind per un indirizzo
non valido o una porta occupata. Passa porta zero per richiedere una porta disponibile,
leggi l'indirizzo associato con `local_addr()` e rilascialo con `close().await`.
Ogni richiesta completata riceve un'invocazione del gestore. Il server legge il corpo dal flusso QUIC autenticato e invia gli header e il corpo della risposta su quello stesso flusso. Il listener rilascia il proprio socket quando il task proprietario viene annullato.

Entrambi i costruttori client richiedono un URL HTTPS con un host. Usano la porta 443 quando l'authority omette una porta e preservano le porte esplicite nell'authority HTTP. Un letterale IPv6 tra parentesi quadre viene analizzato localmente. Le informazioni utente e il percorso della richiesta sono esclusi dall'authority. Il costruttore ripreso rifiuta i dati anticipati (*early data*) più grandi del limite consentito dal ticket prima di risolvere il peer.

Il client ad alto livello espone `get(path)`, `post(path, content_type, body)`
e `send(&request)`. Il server accetta una closure con `run(handler)` oppure
un'implementazione di `H3Handler.serve(&self, req)` con `run_with(handler)`.

## QPACK {#qpack}

[QPACK](./qpack.md) codifica i campi header HTTP usando una tabella statica di 99 voci,
stringhe letterali e una tabella dinamica opzionale. L'encoder invia i cambiamenti della tabella
su un flusso separato. Una sezione di campi può arrivare prima di una voce di cui ha bisogno.

### Una sessione, entrambe le direzioni {#one-session-both-directions}

Usa `core.net.h3.qpack.QpackSession` quando gestisci entrambi i flussi di controllo.
Il primo argomento di `new` limita la tabella dell'encoder e il secondo limita
la tabella del decoder. Con entrambe le capacità impostate a zero, `encode_field_section`
e `decode_field_section` funzionano senza alcun traffico sui flussi di controllo.

Per i riferimenti dinamici, imposta la capacità dell'encoder e chiama `encode_stream`
e `decode_stream` con l'ID del flusso e il limite di flussi bloccati. Scambia in ordine
gli aggiornamenti dell'encoder e il feedback del decoder. Quando la decodifica restituisce
`QpackProgress.Blocked`, conserva il blocco originale e riprova dopo aver elaborato
gli aggiornamenti dell'encoder. Il chiamante pianifica i nuovi tentativi e l'annullamento.

### Copertura dei test known-answer {#known-answer-test-coverage}

| Test | File |
|------|------|
| Tabella statica — 99 voci + rifiuto fuori intervallo | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Round-trip Huffman (RFC 7541 §C.4 + stress test da 256 byte) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Round-trip encoder/decoder (4 varianti di rappresentazione) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Priorità {#priorities}

`core.net.h3.priority` analizza l'header `priority` (RFC 9218
§4) e il frame `PRIORITY_UPDATE` (§6). Le priorità trasportano due
parametri:

- `u` — **urgency** (urgenza), intero 0–7 (0 è la più alta), predefinito 3.
- `i` — **incremental** (incrementale), booleano, predefinito `false`. Quando `true`, il
  server può intercalare blocchi DATA provenienti da più richieste
  concorrenti alla stessa urgenza.

```verum
// Il tipo è `H3Priority`, e `urgency` / `incremental` sono CAMPI,
// non metodi di accesso. Non esiste un tipo `Urgency` — l'urgenza è un
// `UInt8` in 0..7 (0 = più alta, predefinito 3) secondo RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` è una funzione LIBERA e accetta il VALORE grezzo dell'header come
// byte, non un Text — non esiste `H3Priority.parse`.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Le priorità sono suggerimenti — lo scheduler lato server le usa per ordinare
i frame DATA in uscita ma non è obbligato a rispettarle (secondo §5).

## Contratti di raffinamento {#refinement-contracts}

Invarianti di H3 (la maggior parte di H3 è manipolazione a livello di byte, ma la tabella
dinamica QPACK ne porta uno):

| Invariante | Modulo |
|------------|--------|
| Dimensione della tabella dinamica ≤ capacità negoziata | `qpack.dynamic_table` |
| Albero di Huffman del frame HEADERS ben formato (RFC 7541 Appendice B) | `qpack.huffman` |
| ID del flusso di controllo < 4 (riservato) | `connection` |

## Pagine di approfondimento {#deep-dive-pages}

- [Frame (RFC 9114 §7)](/it/docs/stdlib/net/http3/frames) — tutti e 7 i tipi di frame esatti al byte,
  legittimità controllo vs richiesta, identificatori SETTINGS.
- [QPACK (RFC 9204)](/it/docs/stdlib/net/http3/qpack) — tabella statica + dinamica, codec di interi con prefisso,
  Huffman, istruzioni dei flussi encoder / decoder, sezioni di campi.
- [Priorità (RFC 9218)](/it/docs/stdlib/net/http3/priority) — H3Priority, frame PRIORITY_UPDATE,
  parsing Structured-Header.
- [Server push (§4.6 + §7.2.5)](/it/docs/stdlib/net/http3/server-push) — PushEmitter,
  ciclo di vita di `push_id`, MAX_PUSH_ID / CANCEL_PUSH.

## Stato {#status}

`core.net.h3` e `core.net.http3` forniscono il codec dei frame HTTP/3 in puro Verum,
le primitive QPACK a tabella statica e dinamica, il parsing delle priorità RFC 9218,
l'emettitore server push e le facciate client/server. La copertura di conformità
tra `net/h3` e `net/http3` è parziale, con copertura tramite interprete
per le suite di frame, QPACK, priorità e push insieme a verifiche mirate
AOT native (tipi di frame, varint, DATA, GOAWAY, SETTINGS e
prefissi dei flussi di controllo). Le sessioni QPACK a tabella dinamica richiedono una
pianificazione esplicita da parte del chiamante per i flussi bloccati, e la compilazione nativa su macOS incontra
le limitazioni di lowering degli array impaccati e dell'array di lavoro Huffman indicate sopra.
Consulta `core-tests/INVENTORY.md` per le righe di conformità per sottomodulo.

## Vedi anche {#see-also}

- [`core.net.quic`](/it/docs/stdlib/net/quic/) — il trasporto su cui poggia HTTP/3.
- [`core.net.tls13`](/it/docs/stdlib/net/tls/) — handshake TLS 1.3 consumato da QUIC.
- [`core.net.weft`](/it/docs/stdlib/net/weft/overview) — il middleware (circuit
  breaker, retry, rate limiter) si colloca sopra H3 sul lato server.
