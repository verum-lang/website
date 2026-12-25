---
sidebar_position: 1
title: core.net.quic — transport QUIC v1
description: Implementacja RFC 9000 / 9001 / 9002 w czystym Verum z niezmiennikami opartymi na typach uściślających i architekturą pompy opartą na współbieżności strukturalnej.
locale: "pl"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/pl/docs/stdlib/net/quic"
---

# `core.net.quic` — transport QUIC v1 {#core-net-quic-quic-v1-transport}

Implementacja protokołu QUIC w wersji 1 w czystym Verum, obejmująca
specyfikacje transportu, kryptografii oraz odzyskiwania po utracie:

| Specyfikacja | Tytuł | Zakres |
|------|-------|-------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Ramkowanie pakietów, strumienie, kontrola przepływu, walidacja ścieżki, rotacja CID |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Ochrona pakietów Initial / Handshake / 1-RTT, aktualizacja kluczy |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Rozliczanie pakietów wymagających ACK, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Wykorzystywane przez `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | Stałe `version.vr` i obsługa GREASE |

Stos jest samowystarczalny: bez zależności od języka C i bez obejść przez
funkcje wbudowane (intrinsic). `core.net.quic.transport` stanowi abstrakcję
gniazda UDP, a `core.net.quic.connection_sm` napędza maszynę stanów
pojedynczego połączenia poprzez aktorów w zakresie `nursery`, dzięki czemu
TX, RX i zegar wykrywania utraty nie mogą przeżyć połączenia (reguła
współbieżności strukturalnej w Verum, specyfikacja §4.4).

## Mapa modułów {#module-map}

Moduł jest zorganizowany według granic sekcji RFC. Każdy moduł ma własny
[budżet niezmienników](#refinement-contracts): gdy system typów potrafi
wyrazić własność bezpieczeństwa, robi to za pomocą uściśleń — kolumny te
wskazują skompilowane dowody rozładowywane przez `verum verify`.

| Obszar | Moduł | Kluczowe typy |
|---------|--------|-----------|
| Wersjonowanie | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| Identyfikatory połączeń | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| Pula CID | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, obsługa NEW/RETIRE |
| Warstwa pakietów | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Kodek ramek | `core.net.quic.frame` | `Frame` (27 wariantów), `decode_frame`, `encode_frame` |
| Zakresy ACK | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — rozłączne, malejące |
| Parametry transportowe | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Kryptografia | `core.net.quic.crypto` | AEAD Initial/Handshake/1-RTT, ochrona nagłówka, znacznik integralności Retry |
| Walidacja ścieżki | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, antyamplifikacja |
| Szeregowanie ścieżek | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Maszyna stanów strumienia | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Maszyna stanów połączenia | `core.net.quic.connection_sm` | Typowane fazy (`Initial → Handshake → OneRtt → Closing`) |
| Bezstanowy reset | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Utrata i odzyskiwanie | `core.net.quic.recovery` | `LossDetector`, próbkowanie RTT, planowanie PTO |
| Kontrola przeciążenia | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | Protokół `CongestionCtrl` + trzy konkretne algorytmy |
| Aktualizacja kluczy (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, limity poufności/integralności |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` z koszykiem tokenów, `PacerDecision` |
| Zegar bezczynności (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Tokeny adresowe (§8.1.3) | `core.net.quic.address_token` | Nieprzezroczysty `Token`, zapieczętowany AES-GCM |
| Transport / pompa UDP | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| Fasada wysokiego poziomu | `core.net.quic.api` | `QuicClient`, `QuicServer`, budowniczowie dla użytkownika |
| Obserwowalność | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Liczniki, format ekspozycji |

`WeightedScheduler.next_path(&paths)` zwraca `Maybe<PathId>`. Wybiera
kwalifikującą się ścieżkę o najniższym stosunku wcześniejszych wyborów do
wagi. Remisy rozstrzyga kolejność ścieżek. Współdzielony harmonogram zlicza
każdy wybór przed wybraniem ścieżki w kolejnym wywołaniu. Ścieżki wycofane
oraz ścieżki o zerowej wadze są pomijane. Pusty zbiór kwalifikujących się
ścieżek zwraca `Maybe.None`.

## Architektura {#architecture}

Dla każdego połączenia QUIC realizuje trzy współbieżne zadania. Pompa w
czystym Verum modeluje je jako współpracujących aktorów w obrębie jednego
zakresu `nursery` — nic innego nie może zgodnie z prawem przeżyć połączenia,
dzięki czemu przechodzi dowód współbieżności strukturalnej.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌──────────────────────┐                                 │
│                    │ zegar wykrywania     │◀─── wywołania PTO / OnAck       │
│                    │ utraty               │                                 │
│                    └──────────┬───────────┘                                 │
│                               │                                             │
│                               ▼                                             │
│  zapisy aplikacji ──▶ ┌─────────────────┐   pacing   ┌───────────────┐      │
│                       │  TX: pompa       │──────────▶│ UdpTransport   │      │
│                       │  ┌─ łączenie     │            │ .send(dgram)   │      │
│                       │  ├─ ochr. nagł.  │            └───────────────┘      │
│                       │  ├─ AEAD seal    │                                  │
│                       │  └─ build_packet │            ┌───────────────┐      │
│                       └─────────────────┘            │ UdpTransport   │      │
│                                                       │ .recv()        │      │
│                                                       └───────┬────────┘      │
│                                                               │               │
│                       ┌─────────────────┐                    │               │
│ odczyty aplikacji ◀── │  RX: pompa       │◀─── datagram ──────┘               │
│                       │  ┌─ otw. nagł.   │                                    │
│                       │  ├─ AEAD open    │                                    │
│                       │  ├─ dekod. ramek │                                    │
│                       │  └─ dyspozycja SM│                                    │
│                       └────────┬─────────┘                                    │
│                                │                                              │
│                                ▼                                              │
│             Maszyna stanów (typowana) ──▶ FC strum. ──▶ {MAX_DATA, ...}     │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

Każdą warstwę kształtują trzy założenia projektowe:

1. **Niezmienniki w typach uściślających** wszędzie tam, gdzie da się je
   sprawdzić maszynowo (§4.6 zakresy ACK, §8.1.3 antyamplifikacja, §5.1.1
   limit aktywnych CID, RFC 9002 §7.2 dolna granica `cwnd`). Naruszenia
   zawodzą u konstruktora, a nie u partnera.
2. **Typowane przejścia faz** (`Initial → Handshake → OneRtt → Closing`)
   zakodowane jako parametr typu maszyny stanów połączenia — kompilator
   zabrania wysyłania ramek 1-RTT przed zakończeniem uzgadniania.
3. **Brak współdzielonego stanu mutowalnego poza jednym `nursery`**. Kolejka
   TX, dyspozytor RX i zegar wykrywania utraty są rodzeństwem w zakresie
   połączenia; anulowanie połączenia anuluje wszystkie trzy atomowo.

### Odbieranie strumieni i rotacja identyfikatorów połączeń {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` zwraca ciągły prefiks rozpoczynający się od kolejnego
nieprzeczytanego bajtu oraz flagę wskazującą osiągnięcie rozmiaru końcowego.
Luka pozostawia późniejsze bajty w buforze. Nakładające się i powtórzone
fragmenty dostarczają każdy bajt dokładnie raz, także wtedy, gdy nowy
fragment łączy dwa zbuforowane ciągi.

`CidPool.on_new_connection_id(...)` sprawdza limit aktywnych identyfikatorów
po uwzględnieniu proponowanych wycofań. Pomyślne przyjęcie zwraca numery
sekwencyjne do wycofania. Odrzucone przyjęcie zachowuje aktywne
identyfikatory oraz znak wodny wycofania.

## Kontrakty uściśleń {#refinement-contracts}

Dziesięć niezmienników (V1–V10) stanowi o gwarancji poprawności protokołu
QUIC — wzajemne wykluczanie wersji, ograniczenie długości identyfikatora
połączenia, monotoniczność zakresów ACK, monotoniczność numerów pakietów,
dolna granica okna NewReno, limit aktywnych CID, współczynnik
antyamplifikacji, poprawność i granice adresu partnera w parametrach
transportowych oraz walidacja łańcucha X.509. Każdy z nich jest zakodowany
w typach i rozładowywany przez `verum verify`:

| # | Niezmiennik | Moduł | Plik twierdzenia |
|---|-----------|--------|--------------|
| V1 | Stałe wersji wzajemnie się wykluczają | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` rozłączne, ściśle malejące, odstęp ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (monotoniczność PN) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` przed walidacją ścieżki | `path` | `v7_anti_amp_theorem.vr` |
| V8 | `peer_addr` w parametrach transportowych poprawny (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Granice parametrów transportowych (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Monotoniczność zegara bezczynności | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Uruchom `verum audit --framework-axioms` na projekcie, który przechodnio
importuje `core.net.quic`, aby zobaczyć pełną granicę zaufania tych dowodów;
wszystkie zewnętrzne odwołania każdego twierdzenia (numery RFC, użyte
narzędzia dowodzenia) pojawiają się w tym audycie.

## Korzystanie z fasady wysokiego poziomu {#using-the-high-level-facade}

`core.net.quic.api` eksportuje budowniczych opcji punktów końcowych oraz
typy uchwytów strumieni `QuicApiStream`, `QuicSendStream` i
`QuicRecvStream`. `QuicApiStream.into_halves()` zachowuje identyfikator
strumienia w obu połówkach.

Obaj budowniczowie opcji udostępniają `transport_params()` — widok tylko do
odczytu limitów odbioru ogłaszanych przez lokalny punkt końcowy. Klient
ogłasza okno połączenia 1 MiB, a serwer ogłasza 10 MiB. Uwierzytelnione
parametry partnera ustanawiają początkowy kredyt nadawcy.

Fasada klienta zgłasza `QuicClientError.Handshake` po pomyślnym rozwiązaniu
nazwy. Fasada serwera zgłasza `QuicServerError.Bind`. Kodowanie lokalnego
ogłoszenia opisano w [Parametry transportowe QUIC](/pl/docs/stdlib/net/quic/transport-params).

W warstwie UDP `RealUdpTransport.bind` wiąże adres gniazda, a `local_addr()`
zwraca przydzielony port, również wtedy, gdy wywołujący zażądał portu zero.
Każde pomyślne `recv()` zwraca jeden kompletny datagram. Na wyniku można
użyć metod `bytes()`, `peer_address()` i `ecn()`. Datagram przekraczający
`max_datagram_size()` daje `TransportError.TooLarge`. Wywołanie `close()`
konsumuje punkt końcowy i zwalnia jego port.

`ServerListener.bind` współdzieli jeden powiązany punkt końcowy UDP między
swoimi połączeniami. Wywołaj `receive_one().await`, aby przetworzyć jeden
datagram. Uwierzytelniony pakiet Initial klienta tworzy połączenie, gdy
dostępna jest pojemność. Jego potwierdzenie ACK pochodzi z powiązanego portu
nasłuchującego. Retransmitowane pakiety Initial od tego samego partnera
mogą adresować albo jego oryginalny identyfikator docelowy, albo
identyfikator serwera w trakcie trwania uzgadniania. `accept().await` czeka,
aż TLS zweryfikuje komunikat Finished. Zwolnienie ostatniej sesji może
zgłosić błąd destrukcji dla zapakowanego poświadczenia TLS po zwolnieniu
portu UDP.

## Zejście do maszyny stanów połączenia {#dropping-down-to-the-connection-sm}

Typowana maszyna stanów w `core.net.quic.connection_sm` stanowi punkt
wejścia, gdy pod QUIC pracuje niestandardowy transport (taki jak warstwa
datagramowa inna niż UDP albo działająca w pamięci `SimNetwork`).
`QuicConnectionSm<S>` koduje fazę uzgadniania w swoim parametrze typu —
zaczynając od `QuicConnectionSm<Initial>` i konsumując poprzedni stan przy
przejściu przez `promote_to_handshake` (`QuicConnectionSm<Handshake>`),
`promote_to_app` (`QuicConnectionSm<OneRtt>`), `close`
(`QuicConnectionSm<Closing>`) oraz `recv_peer_close`
(`QuicConnectionSm<Draining>`). Ponieważ każde przejście zwraca odrębny typ,
kompilator wymusza postęp uzgadniania statycznie, zamiast sprawdzać
mutowalną flagę logiczną w pętli.

Pętla zdarzeń pożyczająca `HandshakeDriver` podaje odebrane bajty TLS za
pomocą `driver.receive_crypto_chunk(chunk)`, konstruując każdy fragment
przez `CryptoChunk.new(space, offset, bytes)` z
`core.net.quic.connection_sm.dispatch`. Każda przestrzeń numerów pakietów
utrzymuje niezależne przesunięcia bajtowe; sterownik buforuje niekompletne
komunikaty TLS, oczekuje komunikatu `Finished` partnera w przestrzeni
`Handshake` i udostępnia zweryfikowany wynik przez `driver.completion()`,
dopóki sterownik pozostaje aktywny.

| Krok pętli zdarzeń | Punkt wejścia |
|---|---|
| Parsowanie pakietu przychodzącego | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Opróżnianie ramek wychodzących | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Sprawdzenie zakończenia uzgadniania | `HandshakeDriver.handshake_complete() -> Bool`, a następnie `promote_to_app` |
| Przesuwanie zegarów ścieżek | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` zapewnia deterministyczny, działający w pamięci symulator
utraty pakietów do testów jednostkowych maszyny stanów pod dowolnym wzorcem
strat (`vcs/specs/L2-standard/net/quic/` — każdy punkt zgodności z RFC ma
scenariusz sterowany przez `SimNetwork`).

## Kontrola przeciążenia {#congestion-control}

Z tym samym protokołem `CongestionCtrl` dostarczane są trzy algorytmy:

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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — referencyjny
  kontroler z RFC 9002. Domyślny wybór do testów zgodności. Niezmiennik V5
  (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) jest sprawdzany maszynowo przy każdej
  aktualizacji okna.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — implementacja RFC 9438,
  zgodna z algorytmem wdrożonym w BSD/Linux. Funkcja sześciennego wzrostu
  okna jest uściślona tak, że styczna obliczana jest wyłącznie w arytmetyce
  stałoprzecinkowej.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — fazy BBRv1 (Startup, Drain,
  ProbeBw, ProbeRtt) z filtrami przepustowości i minimalnego RTT.

Zmiana kontrolera polega na skonstruowaniu maszyny stanów połączenia z inną
implementacją `CongestionCtrl` — maszyna stanów jest wobec niego generyczna.

## Obserwowalność {#observability}

Aplikacje wypełniają `QuicStats` zbieranymi przez siebie pomiarami. Użyj
`set_counter` dla sum skumulowanych oraz `set_gauge` dla próbek takich jak
wygładzony RTT. Obie operacje przyjmują typowaną nazwę metryki z
`core.net.quic.stats`. Nowa migawka startuje od zera.

`EndpointStats.merge_connection` sumuje liczniki z przekazanych mu migawek.
Dla każdego miernika (gauge) zachowuje najnowszy niezerowy odczyt. Dwukrotne
scalenie tej samej migawki skumulowanej policzy zatem jej sumy dwukrotnie.
Liczniki punktu końcowego oraz miernik aktywnych połączeń są rejestrowane
osobno.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Próbki punktu końcowego nie mają etykiety połączenia. Zbiorcze próbki
połączeń używają etykiety `conn="aggregate"`.

## Infrastruktura testowa {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — deterministyczny zamiennik UDP
  w pamięci z konfigurowalną stopą strat, oknem zmiany kolejności oraz
  rozkładem opóźnień.
- Testy ze znaną odpowiedzią RFC 9001 §A.1–§A.5 (sekrety początkowe,
  znacznik integralności Retry, maski ochrony nagłówka dla AES-128 i
  ChaCha20) znajdują się w `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- Przebieg tam i z powrotem (round-trip) kodowania liczb całkowitych o
  zmiennej długości z RFC 9000 §A.1 — zobacz
  `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## Zobacz też {#see-also}

- [`core.net.h3`](/pl/docs/stdlib/net/http3/) — HTTP/3 + QPACK działa na tej warstwie.
- [`core.net.tls13`](/pl/docs/stdlib/net/tls/) — sterownik uzgadniania TLS 1.3,
  z którego `connection_sm` korzysta przez ścieżkę ramek CRYPTO.
- [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) — pule połączeń,
  kontrole kondycji (health checks) i wyłączniki obwodowe (circuit breakers)
  działają na tej warstwie (niezależnie od transportu).

## Strony szczegółowe {#deep-dive-pages}

Powyższa mapa przedstawia powierzchnię modułu; poniższe strony szczegółowe
omawiają każdy podsystem wraz z dokładnym co do bajtu układem przewodowym,
kontraktami uściśleń oraz odnośnikami do plików KAT:

- [Ramki (RFC 9000 §19)](/pl/docs/stdlib/net/quic/frames) — wszystkie 20 typów
  ramek + DATAGRAM, klasy rozmiarów varint, klasyfikacja wymagających ACK
  względem sondujących.
- [Pakiety (RFC 9000 §17)](/pl/docs/stdlib/net/quic/packets) — długi nagłówek
  Initial / Handshake / 0-RTT / Retry, krótki nagłówek 1-RTT, negocjacja
  wersji (Version Negotiation).
- [Kryptografia (RFC 9001)](/pl/docs/stdlib/net/quic/crypto) — sekrety początkowe,
  ochrona nagłówka (AES-ECB + ChaCha20), znacznik integralności Retry.
- [Parametry transportowe (RFC 9000 §18)](/pl/docs/stdlib/net/quic/transport-params) —
  19 parametrów przewodowych, twierdzenie o granicach V9, dyscyplina
  kodowania/dekodowania.
- [Odzyskiwanie (RFC 9002)](/pl/docs/stdlib/net/quic/recovery) — wykrywanie
  utraty, estymator RTT, wycofywanie PTO, NewReno / CUBIC / BBR.

## Status {#status}

Wszystkie moduły wymienione na mapie mają implementacje w czystym Verum,
natomiast pokrycie zgodnością różni się w zależności od podmodułu (`stable`,
`partial`, `regression-only` lub `unverified` w inwentarzu zgodności). Wiersz
`unverified` nie ma zarejestrowanego wyniku zgodności i nie stanowi ani
zaliczenia, ani błędu. Sprawdź wiersze modułów bezpośrednio w
`core-tests/INVENTORY.md`:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

Pliki twierdzeń uściśleń dla zobowiązań V1–V10 znajdują się w trzech
katalogach zgodności w `vcs/specs/L2-standard/`:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork` zapewnia deterministyczne odtwarzanie w testach integracyjnych,
a `core.net.quic.transport.batch_io` udostępnia w systemie Linux wywołania
`recvmmsg` i `sendmmsg`. CUBIC i BBR są zgodne z RFC 9438 oraz
draft-ietf-ccwg-bbr.
