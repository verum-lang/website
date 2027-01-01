---
sidebar_position: 1
title: "core.net.quic — transport QUIC v1"
description: "Implementacja RFC 9000, RFC 9001 i RFC 9002 w czystym Verum z typowanymi fazami połączenia, pompami UDP obsługującymi anulowanie oraz wymiennym sterowaniem przeciążeniem."
status: partial
status_detail: "Moduły wersji, identyfikatorów połączeń i błędów są stabilne w interpreterze; parasolowy zestaw QUIC oraz ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} i connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} mają pokrycie częściowe, podczas gdy connection_sm.aead pozostaje niezweryfikowany."
locale: "pl"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/pl/docs/stdlib/net/quic"
---

# `core.net.quic` — transport QUIC v1 {#core-net-quic-quic-v1-transport}

`core.net.quic` to stos transportowy QUIC w wersji 1 w czystym Verum
(**Pierścień 5 — domain** w `core/rings.toml`), zbudowany bez zewnętrznych
zależności od bibliotek QUIC w C. Łączy on wysokopoziomową asynchroniczną
fasadę czasu wykonania (`QuicConnection`, `QuicListener`, `QuicStream`,
`QuicConfig`) z modułowym silnikiem protokołu bez-I/O (`packet`, `frame`,
`crypto`, `recovery`, `stream_sm`, `connection_sm`, `transport`).

## Wybór warstwy QUIC {#choosing-a-quic-layer}

| Potrzeba | Moduł(y) | Główne typy i punkty wejścia |
| --- | --- | --- |
| Wysokopoziomowe asynchroniczne połączenia i strumienie QUIC klienta/serwera | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Parsowanie pakietów bez-I/O, 24-wariantowy kodek ramek i parametry transportowe | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Typowana maszyna stanów połączenia, składanie strumieni i pompa UDP | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Wykrywanie utraty, estymacja RTT, taktowanie (pacing) i sterowanie przeciążeniem | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Ochrona pakietów, ochrona nagłówka, aktualizacje kluczy oraz tokeny Retry/adresu | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Walidacja ścieżki, DPLPMTUD, identyfikatory CID QUIC-LB i harmonogramowanie wielościeżkowe | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Szybki start {#quick-start}

Zweryfikuj stałe negocjacji wersji QUIC i utwórz bezpieczny na poziomie sieciowym `ConnectionId` bez otwierania gniazda UDP:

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

## Zgodność ze specyfikacjami {#specification-alignment}

| Specyfikacja | Tytuł | Zakres |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Ramkowanie pakietów, strumienie, kontrola przepływu, walidacja ścieżki, rotacja CID, limit bezczynności |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Ochrona pakietów Initial / Handshake / 1-RTT, ochrona nagłówka, aktualizacja kluczy |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Rozliczanie pakietów wymagających ACK, estymator RTT, PTO, NewReno, pacer |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | Ramki `DATAGRAM` (`0x30`/`0x31`) i `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | Kontroler przeciążenia `Cubic` |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | Maszyna stanów DPLPMTUD `PmtuTracker` |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Stałe wersji i GREASE (oraz RFC 9369 `VERSION_2`, RFC 8701) | Stałe `version` i obsługa GREASE |

## Mapa modułów {#module-map}

| Obszar | Moduł | Kluczowe typy i funkcje |
| --- | --- | --- |
| Uchwyty czasu wykonania | `core.net.quic` i `core.net.quic.{connection, stream}` | `QuicConfig` (moduł główny), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Błędy | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Wersjonowanie | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| Identyfikatory połączeń | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| Pula CID | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| CID równoważenia obciążenia | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (trasowanie QUIC-LB) |
| Warstwa pakietów | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Kodek ramek | `core.net.quic.frame` | `QuicFrame` (24 warianty), `decode_frame`, `encode_frame`, `decode_all_frames` |
| Zakresy ACK | `core.net.quic.ack_ranges` | `AckRanges` (rozłączne, ściśle malejące, luka ≥ 2) |
| Parametry transportowe | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Kryptografia | `core.net.quic.crypto` i `core.net.quic.connection_sm.{keys, aead}` | Sekrety/klucze Initial, ochrona nagłówka, znacznik Retry (`crypto`); wyprowadzanie kluczy Handshake/1-RTT i AEAD `QuicSpaceKeys` (`connection_sm.{keys, aead}`) |
| Walidacja ścieżki | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, ochrona przed amplifikacją |
| Odkrywanie Path MTU | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Harmonogramowanie wielościeżkowe | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Maszyna stanów strumienia | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Maszyna stanów połączenia | `core.net.quic.connection_sm` | Typowane fazy (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Bezstanowy reset | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Utrata i odzyskiwanie | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Sterowanie przeciążeniem | `core.net.quic.recovery.cc` | Protokół `CongestionCtrl` + reeksportowane `NewReno`, `Cubic`, `Bbr` (`cc.{new_reno, cubic, bbr}`) |
| Aktualizacja kluczy (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` z kubełkiem żetonów, `PacerDecision` |
| Zegar bezczynności (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Tokeny adresu (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Transport / pompa UDP | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Fasada wysokopoziomowa | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Obserwowalność | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` zwraca `Maybe<PathId>`, wybierając
kwalifikującą się ścieżkę o najniższym stosunku wcześniejszych wyborów do wagi
(remisy rozstrzygane według kolejności ścieżek). Ścieżki wycofane i o wadze zero
są pomijane; pusty zbiór kwalifikujących się ścieżek zwraca `Maybe.None`.

## Architektura {#architecture}

Każde połączenie obsługuje składanie i taktowanie pakietów TX, deszyfrowanie
pakietów i dyspozycję ramek RX oraz zegary wykrywania utraty / PTO wewnątrz
pojedynczej pętli `loop` + `select` metody `ConnectionPump.run` obsługującej
anulowanie (multipleksującej anulowanie, `sleep_until` i `UdpRecvFuture`)
zamiast odłączonych zadań:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ zegar wykryw. utraty│<─── wywołania zwrotne PTO/OnAck  │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    zapisy apl. ──> ┌─────────────────┐  taktowanie ┌───────────────┐        │
│                   │  TX: pompa       │──────────> │ UdpTransport  │        │
│                   │  - coalesce      │            │ .send(dgram)  │        │
│                   │  - ochr. nagł.   │            └───────────────┘        │
│                   │  - pieczęć AEAD  │                                     │
│                   │  - build_packet  │            ┌───────────────┐        │
│                   └─────────────────┘            │ UdpTransport  │        │
│                                                  │ .recv()       │        │
│                    ┌─────────────────┐           └───────┬───────┘        │
│    odczyty apl. <─ │  RX: pompa      │<─── datagram ─────┘                │
│                    │  - otw. nagł.   │                                     │
│                    │  - otw. AEAD    │                                     │
│                    │  - dekod. ramek │                                     │
│                    │  - dyspozycja SM│                                     │
│                    └────────┬────────┘                                     │
│                             v                                              │
│          SM połączenia (typ.) ──> FC strum. ──> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└────────────────────────────────────────────────────────────────────────────┘
```

Każdą warstwę kształtują trzy zobowiązania projektowe:

1. **Sprawdzane niezmienniki protokołu** — konstruktory i przejścia stanów egzekwują rozłączność zakresów ACK (`AckRanges`), limity ochrony przed amplifikacją (`sent <= 3 * received` przed walidacją ścieżki), limity aktywnych CID (`CidPool`), minimalne okno przeciążenia NewReno (`2 * MAX_DATAGRAM_SIZE`) oraz granice parametrów transportowych RFC 9000 §18.2.
2. **Typowane przejścia faz** — `QuicConnectionSm<S>` przechodzi przez `Initial`, `Handshake`, `OneRtt`, `Closing` i `Draining`, konsumując poprzedni stan, dzięki czemu ramki 1-RTT nie mogą zostać wyemitowane przed zakończeniem uzgadniania.
3. **Anulowanie w jednej pętli** — `ConnectionPump.run` obsługuje wspólnie TX, RX oraz zegary odzyskiwania w jednej pętli `select` chronionej przez `CancellationToken`, dzięki czemu zamknięcie zatrzymuje wszystkie trzy elementy jednocześnie i czysto.

### Ponowne składanie strumienia i rotacja CID {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` zwraca ciągły prefiks zaczynający się od następnego nieodczytanego bajtu wraz z flagą wskazującą, czy strumień osiągnął swój końcowy rozmiar. Luki pozostawiają późniejsze porcje w buforze, a nakładające się lub powtarzane fragmenty dostarczają każdy bajt dokładnie raz.
- `CidPool.on_new_connection_id(...)` waliduje limit aktywnych CID po uwzględnieniu proponowanych wycofań, zwracając sekwencje do wycofania przy przyjęciu i pozostawiając aktywne identyfikatory oraz progi wycofań bez zmian przy odrzuceniu.

## Niezmienniki protokołu {#protocol-invariants}

Kluczowe niezmienniki RFC 9000 / 9001 / 9002 egzekwowane w drzewie modułów:

| Niezmiennik | Egzekwowany w |
| --- | --- |
| `VERSION_1`, `VERSION_2` i `VERSION_NEGOTIATION` są parami różne; wersje GREASE pasują do `0x?A?A?A?A` | `core.net.quic.version` |
| Długość `ConnectionId` mieści się ściśle w przedziale `0..=20` bajtów | `core.net.quic.connection_id` |
| `AckRanges` pozostaje rozłączne, ściśle malejące, z luką ≥ 2 | `core.net.quic.ack_ranges` |
| Przydział numerów pakietów dla przestrzeni jest ściśle monotoniczny (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| Okno przeciążenia NewReno pozostaje większe lub równe `2 * MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| Liczba aktywnych CID drugiej strony nigdy nie przekracza `active_connection_id_limit` | `core.net.quic.cid_pool` |
| Wyjście serwera przed walidacją spełnia ochronę przed amplifikacją (`sent <= 3 * received`) | `core.net.quic.path` |
| Parametry transportowe spełniają wszystkie granice RFC 9000 §18.2 (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| Termin bezczynności przesuwa się monotonicznie zgodnie z RFC 9000 §10.1 | `core.net.quic.idle_timeout` |

## Wysokopoziomowe API klienta/serwera i transport UDP {#high-level-client-server-api-and-udp-transport}

Dla kodu aplikacyjnego `core.net.quic` eksportuje `QuicConfig`,
`QuicConnection`, `QuicListener` i `QuicStream`:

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

`core.net.quic.api` udostępnia ponadto konstruktory opcji punktu końcowego
(`QuicClientOptions`, `QuicServerOptions`) oraz rozdzielone połówki strumienia
(`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)` zachowujące
identyfikator strumienia). Konstruktory opcji wystawiają `transport_params()`
(okno połączenia klienta 1 MiB, serwera 10 MiB); zwróć uwagę, że `QuicClient.connect`
oraz `QuicServer.bind` w `core.net.quic.api` są obecnie niepodpiętymi zaślepkami
zwracającymi `Result.Err(...)` (użyj `core.net.quic.{QuicConnection, QuicListener}`
lub `connection_sm` + `RealUdpTransport` / `ServerListener`).

W warstwie transportu:

- `RealUdpTransport.bind` wiąże adres UDP (`local_addr()` zwraca przydzielony port efemeryczny przy wiązaniu do portu `0`), dostarcza kompletne datagramy (`bytes()`, `peer_address()`, `ecn()`), odrzuca datagramy przekraczające `max_datagram_size()` błędem `TransportError.TooLarge` i zwalnia port przy `close()`. `core.net.quic.transport.batch_io` definiuje interfejs wsadowy UDP (`RealBatchUdp`, `BatchCapabilities`), choć linuksowe haki jądra `recvmmsg`/`sendmmsg` nie są obecnie podpięte i wracają do wejścia/wyjścia pojedynczych datagramów.
- `ServerListener.bind` multipleksuje jedno gniazdo UDP na przychodzące połączenia przez `receive_one().await` oraz `accept().await`, kierując retransmitowane pakiety Initial klienta zaadresowane albo do pierwotnego DCID, albo do wybranego przez serwer SCID.
- `SimNetwork` dostarcza deterministyczną sieć datagramową w pamięci z konfigurowalną utratą pakietów dla testów symulacyjnych (`with_reorder_rate_bp` jest zapisywane w `SimNetwork`, natomiast symulacja zmiany kolejności i opóźnień nie jest jeszcze stosowana w `SimUdpTransport`).

:::note{title="Uwaga interpretera dla dynamicznych poświadczeń TLS"}
Zwolnienie ostatniej sesji serwera na `ServerListener` może obecnie zgłosić błąd destrukcji na opakowanym w stertę poświadczeniu TLS po zwolnieniu portu UDP.
:::

## Zejście do `connection_sm` {#dropping-down-to-connectionsm}

Użyj `core.net.quic.connection_sm`, gdy integrujesz QUIC z własną warstwą
datagramów lub z `SimNetwork`. `QuicConnectionSm<S>` postępuje przez przejścia
konsumujące (`promote_to_handshake`, `promote_to_app`, `close`, `recv_peer_close`).
`core.net.quic.connection_sm.handshake_driver.HandshakeDriver` przyjmuje fragmenty TLS przez
`receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` (`CryptoChunk` znajduje się w `core.net.quic.connection_sm.dispatch`) i udostępnia
zweryfikowane zakończenie przez `completion()`.

| Krok pętli zdarzeń | Punkt wejścia |
| --- | --- |
| Parsuj pakiet przychodzący | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Opróżnij ramki wychodzące | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Sprawdź zakończenie uzgadniania | `HandshakeDriver.handshake_complete() -> Bool`, następnie `promote_to_app` |
| Posuń zegary ścieżek naprzód | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Sterowanie przeciążeniem {#congestion-control}

Wszystkie trzy kontrolery implementują protokół `core.net.quic.recovery.cc.CongestionCtrl`:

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

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — algorytm referencyjny RFC 9002, domyślny w `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — sześcienny kontroler wzrostu RFC 9438.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — maszyna stanów BBR (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`) z okienkowymi filtrami pasma i minimalnego RTT.

## Obserwowalność {#observability}

Wypełniaj `QuicStats` za pomocą `set_counter` (sumy skumulowane) oraz `set_gauge`
(odczyty chwilowe, takie jak wygładzone RTT) z użyciem typowanych nazw metryk
z `core.net.quic.stats`. `EndpointStats.merge_connection` sumuje liczniki między
migawkami (unikaj dwukrotnego scalania tej samej migawki skumulowanej) i
zachowuje najnowszą niezerową wartość miernika.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Próbki punktu końcowego nie niosą etykiety połączenia; zagregowane próbki
połączeń używają `conn="aggregate"`.

## Strony szczegółowe {#deep-dive-pages}

- [Ramki (RFC 9000 §19)](/pl/docs/stdlib/net/quic/frames) — wszystkie 24 warianty `QuicFrame`, kodowanie varint, reguły wymuszania ACK i sondowania.
- [Pakiety (RFC 9000 §17)](/pl/docs/stdlib/net/quic/packets) — długie nagłówki Initial / Handshake / 0-RTT / Retry, krótkie nagłówki 1-RTT, Version Negotiation, łączenie pakietów (coalescing).
- [Kryptografia (RFC 9001)](/pl/docs/stdlib/net/quic/crypto) — sekrety Initial, pieczętowanie/otwieranie AEAD, ochrona nagłówka, znacznik integralności Retry, aktualizacje kluczy.
- [Parametry transportowe (RFC 9000 §18)](/pl/docs/stdlib/net/quic/transport-params) — pełny katalog parametrów, walidacja granic, układ przewodowy.
- [Odzyskiwanie (RFC 9002)](/pl/docs/stdlib/net/quic/recovery) — wykrywanie utraty, estymator RTT, wykładnicze cofanie PTO, NewReno / CUBIC / BBR, taktowanie, odkrywanie PMTU.

## Status {#status}

| Podmoduł | Status | Zestaw zgodności |
| --- | --- | --- |
| `core.net.quic` (parasolowy) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` i `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## Zobacz także {#see-also}

- [`core.net.h3` / `core.net.http3`](/pl/docs/stdlib/net/http3/) — HTTP/3 i QPACK nałożone na QUIC.
- [`core.net.tls13`](/pl/docs/stdlib/net/tls/) — uzgadnianie TLS 1.3 przenoszone wewnątrz ramek QUIC `CRYPTO`.
- [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) — szkielet serwera HTTP integrujący punkty końcowe QUIC/HTTP/3.
