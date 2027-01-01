---
sidebar_position: 1
title: core.net.quic — Trasporto QUIC v1
description: Implementazione in puro Verum delle RFC 9000, RFC 9001 e RFC 9002 con fasi di connessione tipizzate, pump UDP sensibili alla cancellazione e controllo della congestione collegabile.
status: partial
status_detail: "I moduli di versione, ID di connessione ed errore sono stabili sotto interprete; la suite ombrello QUIC insieme a ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} e connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} dispongono di copertura parziale, mentre connection_sm.aead resta non verificato."
locale: "it"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/it/docs/stdlib/net/quic"
---

# `core.net.quic` — Trasporto QUIC v1 {#core-net-quic-quic-v1-transport}

`core.net.quic` è lo stack di trasporto QUIC versione 1 in puro Verum di
Verum (**Anello 5 — domain** in `core/rings.toml`), realizzato senza dipendenze
da librerie C esterne per QUIC. Abbina una facciata runtime asincrona di alto
livello (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) a un
motore di protocollo modulare sans-I/O (`packet`, `frame`, `crypto`, `recovery`,
`stream_sm`, `connection_sm`, `transport`).

## Scelta di un livello QUIC {#choosing-a-quic-layer}

| Esigenza | Modulo/i | Tipi principali e punti di ingresso |
| --- | --- | --- |
| Connessioni e stream QUIC client/server asincroni di alto livello | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Parsing di pacchetti sans-I/O, codec di frame a 24 varianti e parametri di trasporto | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Macchina a stati di connessione tipizzata, assemblaggio degli stream e pump UDP | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Rilevamento delle perdite, stima dell'RTT, pacing e controllo della congestione | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Protezione dei pacchetti, protezione dell'header, aggiornamenti delle chiavi e token Retry/di indirizzo | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Validazione del percorso, DPLPMTUD, CID QUIC-LB e scheduling multipath | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Avvio rapido {#quick-start}

Valida le costanti di negoziazione della versione QUIC e costruisci un `ConnectionId` sicuro per il protocollo wire senza aprire un socket UDP:

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## Allineamento alle specifiche {#specification-alignment}

| Specifica | Titolo | Ambito |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Framing dei pacchetti, stream, controllo di flusso, validazione del percorso, rotazione dei CID, idle timeout |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Protezione dei pacchetti Initial / Handshake / 1-RTT, protezione dell'header, aggiornamento delle chiavi |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Conteggio dei pacchetti ack-eliciting, stimatore RTT, PTO, NewReno, pacer |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | Frame `DATAGRAM` (`0x30`/`0x31`) e `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | Controllore di congestione `Cubic` |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | Macchina a stati DPLPMTUD `PmtuTracker` |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Costanti di versione e GREASE (oltre a RFC 9369 `VERSION_2`, RFC 8701) | Costanti di `version` e gestione GREASE |

## Mappa dei moduli {#module-map}

| Area | Modulo | Tipi e funzioni principali |
| --- | --- | --- |
| Handle runtime | `core.net.quic` e `core.net.quic.{connection, stream}` | `QuicConfig` (radice), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Errori | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Versionamento | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| ID di connessione | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| Pool di CID | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| CID per load balancer | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (instradamento QUIC-LB) |
| Livello pacchetti | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Codec dei frame | `core.net.quic.frame` | `QuicFrame` (24 varianti), `decode_frame`, `encode_frame`, `decode_all_frames` |
| Intervalli ACK | `core.net.quic.ack_ranges` | `AckRanges` (non sovrapposti, strettamente decrescenti, gap ≥ 2) |
| Parametri di trasporto | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Crittografia | `core.net.quic.crypto` e `core.net.quic.connection_sm.{keys, aead}` | Segreti/chiavi Initial, protezione dell'header, tag Retry (`crypto`); derivazione delle chiavi Handshake/1-RTT e AEAD `QuicSpaceKeys` (`connection_sm.{keys, aead}`) |
| Validazione del percorso | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, anti-amplificazione |
| Scoperta Path MTU | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Scheduling multipath | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Macchina a stati stream | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Macchina a stati connessione | `core.net.quic.connection_sm` | Fasi tipizzate (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Reset stateless | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Perdita e ripristino | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Controllo congestione | `core.net.quic.recovery.cc` | Protocollo `CongestionCtrl` + `NewReno`, `Cubic`, `Bbr` riesportati (`cc.{new_reno, cubic, bbr}`) |
| Aggiornamento chiavi (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` a token-bucket, `PacerDecision` |
| Timer di inattività (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Token di indirizzo (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Trasporto / pump UDP | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Facciata di alto livello | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Osservabilità | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` restituisce `Maybe<PathId>`, selezionando
il percorso idoneo con il rapporto minimo tra selezioni precedenti e peso (i
pareggi seguono l'ordine dei percorsi). I percorsi ritirati e quelli con peso
zero vengono saltati; un insieme idoneo vuoto restituisce `Maybe.None`.

## Architettura {#architecture}

Ogni connessione gestisce l'assemblaggio e il pacing dei pacchetti TX, la
decifratura dei pacchetti RX e lo smistamento dei frame, e i timer di
rilevamento delle perdite / PTO all'interno di un singolo `loop` + `select` di
`ConnectionPump.run` sensibile alla cancellazione (eseguendo il multiplexing di
cancellazione, `sleep_until` e `UdpRecvFuture`) anziché tramite task separati:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ loss-detection timer │<─── callback PTO / OnAck        │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    scritture app ─> ┌─────────────────┐  pacing  ┌───────────────┐          │
│                     │  TX: pump       │────────> │ UdpTransport  │          │
│                     │  - coalesce     │          │ .send(dgram)  │          │
│                     │  - header prot. │          └───────────────┘          │
│                     │  - AEAD seal    │                                     │
│                     │  - build_packet │          ┌───────────────┐          │
│                     └─────────────────┘          │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│    letture app <─── ┌─────────────────┐          └───────┬───────┘          │
│                     │  RX: pump       │<─── datagram ────┘                  │
│                     │  - header open  │                                     │
│                     │  - AEAD open    │                                     │
│                     │  - frame decode │                                     │
│                     │  - SM dispatch  │                                     │
│                     └────────┬────────┘                                     │
│                              v                                              │
│          Connection SM (tipizzata) ─> stream FC ─> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Tre scelte progettuali modellano ogni livello:

1. **Invarianti di protocollo controllati** — costruttori e transizioni di stato
   impongono la disgiunzione degli intervalli ACK (`AckRanges`), i limiti
   anti-amplificazione (`sent <= 3 * received` prima della validazione del
   percorso), i limiti sui CID attivi (`CidPool`), la finestra minima di
   congestione NewReno (`2 * MAX_DATAGRAM_SIZE`) e i limiti dei parametri di
   trasporto RFC 9000 §18.2.
2. **Transizioni di fase tipizzate** — `QuicConnectionSm<S>` avanza attraverso
   `Initial`, `Handshake`, `OneRtt`, `Closing` e `Draining` consumando lo stato
   precedente affinché i frame 1-RTT non possano essere emessi prima del
   completamento dell'handshake.
3. **Cancellazione in un singolo ciclo** — `ConnectionPump.run` gestisce TX,
   RX e i timer di ripristino in modo cooperativo in un unico ciclo `select`
   protetto da un `CancellationToken`, così l'arresto li ferma tutti e tre in
   modo pulito e simultaneo.

### Riassemblaggio degli stream e rotazione dei CID {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` restituisce il prefisso contiguo a partire dal successivo
  byte non letto insieme a un flag che indica se lo stream ha raggiunto la
  dimensione finale. Eventuali buchi lasciano in buffer i chunk successivi, e i
  frammenti sovrapposti o ripetuti consegnano ciascun byte una sola volta.
- `CidPool.on_new_connection_id(...)` convalida il limite di CID attivi dopo
  aver tenuto conto dei ritiri proposti, restituendo le sequenze da ritirare
  all'ammissione e lasciando invariati gli ID attivi e i watermark di ritiro in
  caso di rifiuto.

## Invarianti di protocollo {#protocol-invariants}

Principali invarianti RFC 9000 / 9001 / 9002 imposti nell'albero dei moduli:

| Invariante | Imposto in |
| --- | --- |
| `VERSION_1`, `VERSION_2` e `VERSION_NEGOTIATION` sono reciprocamente distinti; le versioni GREASE corrispondono a `0x?A?A?A?A` | `core.net.quic.version` |
| La lunghezza di `ConnectionId` rientra rigorosamente in `0..=20` byte | `core.net.quic.connection_id` |
| `AckRanges` rimane non sovrapposto, strettamente decrescente, con gap ≥ 2 | `core.net.quic.ack_ranges` |
| L'allocazione dei numeri di pacchetto per spazio è strettamente monotonica (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| La finestra di congestione NewReno rimane pari o superiore a `2 * MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| Il conteggio dei CID attivi del peer non supera mai `active_connection_id_limit` | `core.net.quic.cid_pool` |
| L'output del server pre-validazione soddisfa l'anti-amplificazione (`sent <= 3 * received`) | `core.net.quic.path` |
| I parametri di trasporto soddisfano tutti i limiti RFC 9000 §18.2 (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| La scadenza dell'idle timeout avanza monotonicamente secondo RFC 9000 §10.1 | `core.net.quic.idle_timeout` |

## API client/server di alto livello e trasporto UDP {#high-level-client-server-api-and-udp-transport}

Per il codice applicativo, `core.net.quic` esporta `QuicConfig`,
`QuicConnection`, `QuicListener` e `QuicStream`:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api` fornisce inoltre i builder delle opzioni dell'endpoint
(`QuicClientOptions`, `QuicServerOptions`) e le metà separate dello stream
(`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)` che
preserva l'ID dello stream). I builder delle opzioni espongono `transport_params()`
(finestra di connessione client da 1 MiB, finestra di connessione server da 10 MiB);
si noti che `QuicClient.connect` e `QuicServer.bind` in `core.net.quic.api` sono
attualmente stub non collegati che restituiscono `Result.Err(...)` (usare
`core.net.quic.{QuicConnection, QuicListener}` oppure `connection_sm` +
`RealUdpTransport` / `ServerListener`).

A livello di trasporto:

- `RealUdpTransport.bind` esegue il bind di un indirizzo UDP (`local_addr()`
  restituisce la porta effimera assegnata quando associato alla porta `0`),
  restituisce datagrammi completi (`bytes()`, `peer_address()`, `ecn()`), rifiuta
  i datagrammi che superano `max_datagram_size()` con `TransportError.TooLarge`
  e rilascia la porta su `close()`. `core.net.quic.transport.batch_io` definisce
  l'interfaccia UDP batch (`RealBatchUdp`, `BatchCapabilities`), sebbene gli hook
  kernel `recvmmsg`/`sendmmsg` su Linux non siano attualmente collegati e
  ricadano sull'I/O a singolo datagramma.
- `ServerListener.bind` esegue il multiplexing di un socket UDP sulle
  connessioni in ingresso tramite `receive_one().await` e `accept().await`,
  instradando i pacchetti Initial ritrasmessi dal client indirizzati al DCID
  originale o allo SCID scelto dal server.
- `SimNetwork` fornisce una rete deterministica di datagrammi in memoria con
  perdita di pacchetti configurabile per test di simulazione
  (`with_reorder_rate_bp` è memorizzato su `SimNetwork`, mentre la simulazione
  di riordino e latenza non è ancora applicata in `SimUdpTransport`).

:::note{title="Nota sull'interprete per le credenziali TLS dinamiche"}
Il rilascio dell'ultima sessione server su `ServerListener` può attualmente
segnalare un errore di distruzione su una credenziale TLS incapsulata dopo che
la porta UDP è stata rilasciata.
:::

## Scendere al livello di `connection_sm` {#dropping-down-to-connectionsm}

Usa `core.net.quic.connection_sm` quando integri QUIC con un livello
datagrammi personalizzato o con `SimNetwork`. `QuicConnectionSm<S>` avanza
tramite transizioni a consumo (`promote_to_handshake`, `promote_to_app`,
`close`, `recv_peer_close`). `core.net.quic.connection_sm.handshake_driver.HandshakeDriver`
acquisisce frammenti TLS tramite `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))`
(`CryptoChunk` risiede in `core.net.quic.connection_sm.dispatch`) ed espone il
completamento verificato tramite `completion()`.

| Passo del ciclo eventi | Punto di ingresso |
| --- | --- |
| Parsing del pacchetto in ingresso | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Svuotamento dei frame in uscita | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Verifica completamento handshake | `HandshakeDriver.handshake_complete() -> Bool`, quindi `promote_to_app` |
| Avanzamento timer del percorso | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Controllo della congestione {#congestion-control}

Tutti e tre i controllori implementano `core.net.quic.recovery.cc.CongestionCtrl`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — algoritmo di riferimento RFC 9002, predefinito in `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — controllore a crescita cubica RFC 9438.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — macchina a stati BBR (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`) con filtri a finestra per banda e min-RTT.

## Osservabilità {#observability}

Popola `QuicStats` tramite `set_counter` (totali cumulativi) e `set_gauge`
(letture istantanee come l'RTT smussato) usando i nomi tipizzati delle metriche
da `core.net.quic.stats`. `EndpointStats.merge_connection` somma i contatori
tra gli snapshot (evita di unire due volte lo stesso snapshot cumulativo) e
mantiene l'ultimo valore gauge non nullo.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

I campioni dell'endpoint non portano alcuna etichetta di connessione; i campioni
aggregati di connessione usano `conn="aggregate"`.

## Pagine di approfondimento {#deep-dive-pages}

- [Frame (RFC 9000 §19)](/it/docs/stdlib/net/quic/frames) — tutte le 24 varianti di `QuicFrame`, codifica varint, regole ack-eliciting e di probing.
- [Pacchetti (RFC 9000 §17)](/it/docs/stdlib/net/quic/packets) — Long-header Initial / Handshake / 0-RTT / Retry, Short-header 1-RTT, Version Negotiation, coalescing.
- [Crittografia (RFC 9001)](/it/docs/stdlib/net/quic/crypto) — segreti Initial, AEAD seal/open, protezione dell'header, tag di integrità Retry, aggiornamenti delle chiavi.
- [Parametri di trasporto (RFC 9000 §18)](/it/docs/stdlib/net/quic/transport-params) — catalogo completo dei parametri, validazione dei limiti, layout wire.
- [Ripristino (RFC 9002)](/it/docs/stdlib/net/quic/recovery) — rilevamento delle perdite, stimatore RTT, backoff PTO, NewReno / CUBIC / BBR, pacing, scoperta PMTU.

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.net.quic` (ombrello) | **parziale** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stabile** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stabile** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stabile** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **parziale** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` e `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **parziale** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **non verificato** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## Vedi anche {#see-also}

- [`core.net.h3` / `core.net.http3`](/it/docs/stdlib/net/http3/) — HTTP/3 e QPACK stratificati su QUIC.
- [`core.net.tls13`](/it/docs/stdlib/net/tls/) — handshake TLS 1.3 trasportato nei frame `CRYPTO` di QUIC.
- [`core.net.weft`](/it/docs/stdlib/net/weft/overview) — framework server HTTP che integra endpoint QUIC/HTTP/3.
