---
sidebar_position: 1
title: core.net.quic — Trasporto QUIC v1
description: Implementazione in puro Verum delle RFC 9000 / 9001 / 9002 con invarianti tipizzate per raffinamento e architettura a pump a concorrenza strutturata.
locale: "it"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/it/docs/stdlib/net/quic"
---

# `core.net.quic` — Trasporto QUIC v1 {#core-net-quic-quic-v1-transport}

Un'implementazione in puro Verum di QUIC versione 1 che copre le
specifiche di trasporto, crittografia e ripristino:

| Specifica | Titolo | Ambito |
|-----------|--------|--------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Incapsulamento dei pacchetti, stream, controllo di flusso, validazione del percorso, rotazione dei CID |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Protezione dei pacchetti Initial / Handshake / 1-RTT, aggiornamento delle chiavi |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Conteggio dei pacchetti ack-eliciting, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Utilizzato da `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | Costanti di `version.vr` e gestione di GREASE |

Lo stack è autosufficiente: nessuna dipendenza da C, nessuna scappatoia
verso gli intrinsic. `core.net.quic.transport` astrae su un socket UDP e
`core.net.quic.connection_sm` guida la macchina a stati per singola
connessione attraverso attori con scope `nursery`, in modo che TX, RX e il
timer di rilevamento delle perdite non possano sopravvivere alla connessione
(regola di concorrenza strutturata di Verum, spec §4.4).

## Mappa dei moduli {#module-map}

Il modulo è organizzato secondo i confini delle sezioni RFC. Ogni modulo
ha un [budget di invarianti](#refinement-contracts): quando il sistema di
tipi può esprimere una proprietà di sicurezza, lo fa tramite tipi di
raffinamento — queste colonne rappresentano i puntatori di verifica
compilati per `verum verify`.

| Ambito | Modulo | Tipi principali |
|--------|--------|-----------------|
| Versionamento | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| ID di connessione | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| Pool di CID | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, gestione NEW/RETIRE |
| Livello pacchetti | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Codec dei frame | `core.net.quic.frame` | `Frame` (27 varianti), `decode_frame`, `encode_frame` |
| Intervalli ACK | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — disgiunti, decrescenti |
| Parametri di trasporto | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Crittografia | `core.net.quic.crypto` | AEAD Initial/Handshake/1-RTT, protezione dell'header, tag di integrità Retry |
| Validazione del percorso | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, anti-amplificazione |
| Scheduling dei percorsi | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Macchina a stati stream | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| SM di connessione | `core.net.quic.connection_sm` | Fasi tipizzate (`Initial → Handshake → OneRtt → Closing`) |
| Reset stateless | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Perdite e ripristino | `core.net.quic.recovery` | `LossDetector`, campionamento RTT, pianificazione PTO |
| Controllo congestione | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | Protocollo `CongestionCtrl` + tre algoritmi concreti |
| Aggiornamento chiavi (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, limiti di riservatezza/integrità |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` a token-bucket, `PacerDecision` |
| Timer di inattività (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Token di indirizzo (§8.1.3) | `core.net.quic.address_token` | `Token` opaco, sigillato con AES-GCM |
| Trasporto / pump UDP | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| Facciata ad alto livello | `core.net.quic.api` | `QuicClient`, `QuicServer`, builder per l'utente |
| Osservabilità | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Contatori, formato di esportazione |

`WeightedScheduler.next_path(&paths)` restituisce un `Maybe<PathId>`. Sceglie
il percorso idoneo con il rapporto più basso tra selezioni precedenti e
peso. I pareggi seguono l'ordine dei percorsi. Uno scheduler condiviso
conteggia ogni selezione prima che la chiamata successiva scelga un
percorso. I percorsi ritirati e quelli con peso zero vengono saltati. Un
insieme vuoto di percorsi idonei restituisce `Maybe.None`.

## Architettura {#architecture}

Per ogni connessione, QUIC esegue tre attività concorrenti. Il pump in puro
Verum le modella come attori cooperativi all'interno di un singolo scope
`nursery` — nient'altro può sopravvivere legalmente alla connessione, ed è
ciò che consente di scaricare la prova di concorrenza strutturata.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ timer loss-detection │◀─── callback PTO / OnAck        │
│                    └──────────┬───────────┘                                 │
│                               │                                              │
│                               ▼                                              │
│    scritture ──▶ ┌──────────────────┐  pacing  ┌───────────────┐            │
│    app           │  TX: pump        │─────────▶│ UdpTransport   │            │
│                  │  ┌─ coalesce ────│          │ .send(dgram)   │            │
│                  │  ├─ prot. header │          └───────────────┘            │
│                  │  ├─ AEAD seal    │                                       │
│                  │  └─ build_packet │          ┌───────────────┐            │
│                  └──────────────────┘          │ UdpTransport   │            │
│                                                │ .recv()        │            │
│                                                └───────┬────────┘            │
│                                                        │                    │
│                  ┌──────────────────┐                  │                    │
│    letture   ◀── │  RX: pump        │◀── datagramma ───┘                    │
│    app           │  ┌─ apri header  │                                       │
│                  │  ├─ AEAD open    │                                       │
│                  │  ├─ decod. frame │                                       │
│                  │  └─ dispatch SM  │                                       │
│                  └────────┬─────────┘                                       │
│                           │                                                 │
│                           ▼                                                 │
│          SM di connessione (tipizzata) ──▶ FC stream ──▶ {MAX_DATA, MAX_STREAM_DATA}
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Tre scelte progettuali plasmano ogni livello:

1. **Invarianti tipizzate per raffinamento** ovunque siano verificabili
   automaticamente (§4.6 intervalli ACK, §8.1.3 anti-amplificazione, §5.1.1
   limite di CID attivi, RFC 9002 §7.2 soglia minima cwnd). Le violazioni
   falliscono al costruttore, non sul peer.
2. **Transizioni di fase tipizzate** (`Initial → Handshake → OneRtt →
   Closing`) codificate come parametro di tipo della macchina a stati della
   connessione — il compilatore impedisce di inviare frame 1-RTT prima del
   completamento dell'handshake.
3. **Nessuno stato mutabile condiviso al di fuori di un singolo `nursery`**.
   La coda TX, il dispatcher RX e il timer di rilevamento delle perdite sono
   fratelli nello scope della connessione; la cancellazione della connessione
   cancella tutti e tre atomicamente.

### Ricezione degli stream e rotazione degli ID di connessione {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` restituisce il prefisso contiguo a partire dal byte
successivo non letto e un flag che indica se ha raggiunto la dimensione
finale. Un divario lascia i byte successivi nel buffer. I frammenti
sovrapposti e ripetuti consegnano ciascun byte una sola volta, anche quando
un nuovo frammento unisce due sequenze già bufferizzate.

`CidPool.on_new_connection_id(...)` verifica il limite attivo dopo aver
contabilizzato i ritiri proposti. Un'ammissione riuscita restituisce le
sequenze da ritirare. Un'ammissione rifiutata preserva gli ID attivi e il
watermark di ritiro.

## Contratti di raffinamento {#refinement-contracts}

Dieci invarianti (V1–V10) garantiscono la correttezza del protocollo QUIC —
mutua esclusione delle versioni, limite alla lunghezza dell'ID di
connessione, monotonicità degli intervalli ACK, monotonicità dei numeri di
pacchetto, soglia minima della finestra NewReno, limite dei CID attivi,
rapporto di anti-amplificazione, validità e limiti dell'indirizzo peer nei
parametri di trasporto e validazione della catena X.509. Ciascuna è
codificata nei tipi e scaricata da `verum verify`:

| # | Invariante | Modulo | File del teorema |
|---|------------|--------|------------------|
| V1 | Costanti di versione mutuamente esclusive | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` disgiunti, strettamente decrescenti, gap ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (monotonicità PN) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` prima della validazione del percorso | `path` | `v7_anti_amp_theorem.vr` |
| V8 | Parametro di trasporto `peer_addr` valido (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Limiti dei parametri di trasporto (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Timer di inattività monotonico | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Esegui `verum audit --framework-axioms` su un progetto che importa
transitivamente `core.net.quic` per visualizzare l'intero confine fidato di
queste prove; in tale audit emergono tutti i riferimenti esterni di ogni
teorema (numeri RFC, dimostratori di teoremi consultati).

## Uso della facciata ad alto livello {#using-the-high-level-facade}

`core.net.quic.api` esporta i builder delle opzioni dell'endpoint e i tipi
di handle degli stream `QuicApiStream`, `QuicSendStream` e
`QuicRecvStream`. `QuicApiStream.into_halves()` preserva l'ID dello stream
su entrambe le metà.

Entrambi i builder delle opzioni espongono `transport_params()`, una vista in
sola lettura dei limiti di ricezione annunciati dall'endpoint locale. Un
client annuncia una finestra di connessione di 1 MiB e un server ne annuncia
10 MiB. I parametri autenticati del peer stabiliscono il credito iniziale
del mittente.

La facciata client segnala `QuicClientError.Handshake` dopo una risoluzione
dei nomi riuscita. La facciata server segnala `QuicServerError.Bind`. Per la
codifica dell'annuncio locale, vedi
[Parametri di trasporto QUIC](/it/docs/stdlib/net/quic/transport-params).

A livello UDP, `RealUdpTransport.bind` esegue il bind di un indirizzo socket
e `local_addr()` restituisce la porta assegnata, anche quando il chiamante
ha richiesto la porta zero. Ogni `recv()` riuscito restituisce un datagramma
completo. Usa `bytes()`, `peer_address()` ed `ecn()` sul risultato. Un
datagramma superiore a `max_datagram_size()` produce
`TransportError.TooLarge`. La chiamata a `close()` consuma l'endpoint e
rilascia la relativa porta.

`ServerListener.bind` condivide un unico endpoint UDP associato tra le sue
connessioni. Chiama `receive_one().await` per elaborare un datagramma. Un
Initial autenticato del client crea una connessione quando è disponibile
capacità. Il relativo ACK proviene dalla porta associata del listener. Gli
Initial ritrasmessi dallo stesso peer possono indirizzare o l'ID di
destinazione originale o l'ID del server mentre l'handshake è in corso.
`accept().await` attende che TLS verifichi Finished. Il rilascio
dell'ultima sessione può segnalare un errore di distruzione per una
credenziale TLS in heap dopo che la porta UDP è stata rilasciata.

## Accesso diretto alla SM di connessione {#dropping-down-to-the-connection-sm}

La macchina a stati tipizzata in `core.net.quic.connection_sm` è il punto di
ingresso quando sotto QUIC risiede un trasporto personalizzato (come un
livello datagramma non-UDP o `SimNetwork` in memoria). `QuicConnectionSm<S>`
codifica la fase dell'handshake nel proprio parametro di tipo — partendo da
`QuicConnectionSm<Initial>` e consumando lo stato precedente alla transizione
attraverso `promote_to_handshake` (`QuicConnectionSm<Handshake>`),
`promote_to_app` (`QuicConnectionSm<OneRtt>`), `close`
(`QuicConnectionSm<Closing>`) e `recv_peer_close`
(`QuicConnectionSm<Draining>`). Poiché ogni transizione restituisce un tipo
distinto, il compilatore impone staticamente la progressione dell'handshake
anziché controllare un flag booleano mutabile in un ciclo.

Un event loop che prende a prestito un `HandshakeDriver` alimenta i byte TLS
ricevuti con `driver.receive_crypto_chunk(chunk)`, costruendo ciascun
frammento tramite `CryptoChunk.new(space, offset, bytes)` da
`core.net.quic.connection_sm.dispatch`. Ogni spazio di numeri di pacchetto
mantiene offset in byte indipendenti; il driver bufferizza i messaggi TLS
incompleti, attende il messaggio `Finished` del peer nello spazio
`Handshake` ed espone il risultato verificato tramite `driver.completion()`
finché il driver rimane in vita.

| Passo dell'event loop | Punto di ingresso |
|-----------------------|-------------------|
| Parsing di un pacchetto in ingresso | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Svuotamento dei frame in uscita | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Verifica completamento handshake | `HandshakeDriver.handshake_complete() -> Bool`, poi `promote_to_app` |
| Avanzamento dei timer di percorso | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` fornisce un iniettore deterministico di perdita pacchetti in
memoria per i test unitari della SM sotto pattern di perdita arbitrari
(`vcs/specs/L2-standard/net/quic/` — ogni punto di conformità RFC dispone
di uno scenario guidato da SimNetwork).

## Controllo della congestione {#congestion-control}

Tre algoritmi sono forniti rispetto allo stesso protocollo `CongestionCtrl`:

```verum
type CongestionCtrl is protocol {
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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — il controllore di
  riferimento della RFC 9002. Scelta predefinita per i test di conformità.
  L'invariante V5 (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) è verificata a livello di
  tipo a ogni aggiornamento della finestra.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — implementazione della RFC
  9438, corrispondente all'algoritmo distribuito su BSD/Linux. La funzione
  della finestra a crescita cubica è raffinata affinché la retta tangente
  venga valutata esclusivamente in aritmetica a virgola fissa.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — fasi BBRv1 (Startup, Drain,
  ProbeBw, ProbeRtt) con filtri per banda / min-RTT.

È possibile cambiare controllore costruendo la SM di connessione con
un'altra implementazione di `CongestionCtrl` — la SM è generica rispetto
ad essa.

## Osservabilità {#observability}

Le applicazioni popolano `QuicStats` con le misurazioni raccolte. Usa
`set_counter` per i totali cumulativi e `set_gauge` per campioni come
l'RTT livellato. Entrambe le operazioni accettano un nome di metrica
tipizzato da `core.net.quic.stats`. Un nuovo snapshot parte da zero.

`EndpointStats.merge_connection` somma i contatori degli snapshot forniti.
Per ogni gauge mantiene la lettura diversa da zero più recente. Unire due
volte lo stesso snapshot cumulativo conta quindi due volte i suoi totali. I
contatori dell'endpoint e il gauge delle connessioni attive sono registrati
separatamente.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

I campioni dell'endpoint non hanno etichetta di connessione. I campioni
aggregati delle connessioni usano `conn="aggregate"`.

## Infrastruttura di test {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — sostituto UDP deterministico in
  memoria con tasso di perdita, finestra di riordino e distribuzione del
  ritardo configurabili.
- Known-answer test della RFC 9001 §A.1–§A.5 (segreti Initial, tag di
  integrità Retry, maschere di protezione dell'header per AES-128 e
  ChaCha20) risiedono tutti in
  `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- Round-trip della codifica di interi a lunghezza variabile della RFC 9000
  §A.1 — vedi `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## Vedi anche {#see-also}

- [`core.net.h3`](/it/docs/stdlib/net/http3/) — HTTP/3 + QPACK si appoggia su questo livello.
- [`core.net.tls13`](/it/docs/stdlib/net/tls/) — driver dell'handshake TLS 1.3 che
  `connection_sm` utilizza tramite il percorso dei frame CRYPTO.
- [`core.net.weft`](/it/docs/stdlib/net/weft/overview) — pool di connessioni,
  controlli di integrità e circuit breaker si appoggiano su questo livello
  (indipendenti dal trasporto).

## Pagine di approfondimento {#deep-dive-pages}

La mappa precedente mostra la superficie; le pagine dedicate qui sotto
illustrano ciascun sottosistema con il layout wire esatto al byte, i
contratti di raffinamento e i riferimenti ai file KAT:

- [Frame (RFC 9000 §19)](/it/docs/stdlib/net/quic/frames) — tutti i 20 tipi di frame + DATAGRAM,
  classi di dimensione varint, classificazione ack-eliciting rispetto a probing.
- [Pacchetti (RFC 9000 §17)](/it/docs/stdlib/net/quic/packets) — Long-header Initial / Handshake
  / 0-RTT / Retry, Short-header 1-RTT, Version Negotiation.
- [Crittografia (RFC 9001)](/it/docs/stdlib/net/quic/crypto) — segreti Initial, protezione
  dell'header (AES-ECB + ChaCha20), tag di integrità Retry.
- [Parametri di trasporto (RFC 9000 §18)](/it/docs/stdlib/net/quic/transport-params) — i 19
  parametri wire, teorema V9 sui limiti, disciplina di encode/decode.
- [Ripristino (RFC 9002)](/it/docs/stdlib/net/quic/recovery) — rilevamento perdite, stimatore RTT,
  back-off PTO, NewReno / CUBIC / BBR.

## Stato {#status}

Tutti i moduli elencati nella mappa dispongono di implementazioni in puro
Verum, mentre la copertura di conformità varia per sottomodulo (`stable`,
`partial`, `regression-only` o `unverified` nell'inventario di conformità).
Una riga `unverified` non ha alcun risultato di conformità registrato e non
rappresenta né un superamento né un fallimento. Ispeziona direttamente le
righe dei moduli in `core-tests/INVENTORY.md`:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

I file dei teoremi di raffinamento per gli obblighi V1–V10 si trovano in
tre directory di conformità sotto `vcs/specs/L2-standard/`:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork` fornisce il replay deterministico per i test di integrazione e
`core.net.quic.transport.batch_io` espone `recvmmsg` e `sendmmsg` su Linux.
CUBIC e BBR seguono la RFC 9438 e draft-ietf-ccwg-bbr.
