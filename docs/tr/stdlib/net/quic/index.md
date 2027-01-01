---
sidebar_position: 1
title: "core.net.quic — QUIC v1 aktarım katmanı"
description: "Türlendirilmiş bağlantı evreleri, iptal duyarlı UDP pompaları ve takılabilir tıkanıklık denetimi ile RFC 9000, RFC 9001 ve RFC 9002 belirtimlerinin saf Verum uyarlaması."
status: partial
status_detail: "Sürüm, bağlantı kimliği ve hata modülleri yorumlayıcı altında kararlıdır; şemsiye QUIC paketi ile ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} ve connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} kısmi kapsama sahiptir, connection_sm.aead ise doğrulanmamış durumdadır."
locale: "tr"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/tr/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC v1 aktarım katmanı {#core-net-quic-quic-v1-transport}

`core.net.quic`, harici C QUIC kütüphanesi bağımlılıkları olmadan inşa edilmiş Verum'un saf Verum QUIC sürüm 1 aktarım yığınıdır (`core/rings.toml` içinde **Halka 5 — domain**). Yüksek düzeyli bir asenkron çalışma zamanı ön yüzünü (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) modüler bir sans-I/O protokol motoruyla (`packet`, `frame`, `crypto`, `recovery`, `stream_sm`, `connection_sm`, `transport`) eşleştirir.

## QUIC katmanı seçme {#choosing-a-quic-layer}

| Gereksinim | Modül(ler) | Temel türler ve giriş noktaları |
| --- | --- | --- |
| Yüksek düzeyli asenkron QUIC istemci/sunucu bağlantıları ve akışları | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Sans-I/O paket ayrıştırma, 24 varyantlı çerçeve kodeği ve aktarım parametreleri | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Türlendirilmiş bağlantı durum makinesi, akış birleştirme ve UDP pompası | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Kayıp algılama, RTT tahmini, hız düzenleme ve tıkanıklık denetimi | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Paket koruması, başlık koruması, anahtar güncellemeleri ve Retry/adres belirteçleri | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Yol doğrulaması, DPLPMTUD, QUIC-LB CID'leri ve çoklu yol zamanlaması | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Hızlı başlangıç {#quick-start}

Bir UDP soketi açmadan QUIC sürüm müzakeresi sabitlerini doğrulayın ve tel açısından güvenli bir `ConnectionId` oluşturun:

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

## Belirtim uyumu {#specification-alignment}

| Belirtim | Başlık | Kapsam |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Paket çerçeveleme, akışlar, akış denetimi, yol doğrulaması, CID döndürme, boşta kalma zaman aşımı |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Initial / Handshake / 1-RTT paket koruması, başlık koruması, anahtar güncellemesi |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | ACK tetikleyici paket muhasebesi, RTT tahmincisi, PTO, NewReno, hız düzenleyici (pacer) |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | `DATAGRAM` çerçeveleri (`0x30`/`0x31`) ve `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | `Cubic` tıkanıklık denetleyicisi |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | `PmtuTracker` DPLPMTUD durum makinesi |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Sürüm sabitleri ve GREASE (ayrıca RFC 9369 `VERSION_2`, RFC 8701) | `version` sabitleri ve GREASE işleme |

## Modül haritası {#module-map}

| İlgi alanı | Modül | Temel türler ve işlevler |
| --- | --- | --- |
| Çalışma zamanı tutamaçları | `core.net.quic` ve `core.net.quic.{connection, stream}` | `QuicConfig` (kök), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Hatalar | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Sürümleme | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| Bağlantı kimlikleri | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| CID havuzu | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| Yük dengeleyici CID'leri | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (QUIC-LB yönlendirmesi) |
| Paket katmanı | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Çerçeve kodeği | `core.net.quic.frame` | `QuicFrame` (24 varyant), `decode_frame`, `encode_frame`, `decode_all_frames` |
| ACK aralıkları | `core.net.quic.ack_ranges` | `AckRanges` (örtüşmeyen, kesin azalan, boşluk ≥ 2) |
| Aktarım parametreleri | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Kriptografi | `core.net.quic.crypto` ve `core.net.quic.connection_sm.{keys, aead}` | Initial sırları/anahtarları, başlık koruması, Retry etiketi (`crypto`); Handshake/1-RTT anahtar türetme ve `QuicSpaceKeys` AEAD (`connection_sm.{keys, aead}`) |
| Yol doğrulaması | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, yükseltme karşıtı (anti-amplification) |
| Yol MTU keşfi | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Çoklu yol zamanlaması | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Akış durum makinesi | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Bağlantı durum makinesi | `core.net.quic.connection_sm` | Türlendirilmiş evreler (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Durumsuz sıfırlama | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Kayıp ve kurtarma | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Tıkanıklık denetimi | `core.net.quic.recovery.cc` | `CongestionCtrl` protokolü + yeniden dışa aktarılan `NewReno`, `Cubic`, `Bbr` (`cc.{new_reno, cubic, bbr}`) |
| Anahtar güncellemesi (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Hız düzenleyici (RFC 9002 §7.7) | `core.net.quic.pacer` | Belirteç kovası `Pacer`, `PacerDecision` |
| Boşta kalma zamanlayıcısı (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Adres belirteçleri (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Aktarım / UDP pompası | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Yüksek düzeyli ön yüz | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Gözlemlenebilirlik | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)`, önceki seçim sayısının ağırlığa oranının en düşük olduğu uygun yolu seçerek `Maybe<PathId>` döndürür (eşitlikler yol sırasını izler). Emekliye ayrılmış yollar ve sıfır ağırlıklı yollar atlanır; boş bir uygun küme `Maybe.None` döndürür.

## Mimari {#architecture}

Her bağlantı; bağımsız görevler yerine tek bir iptal duyarlı `ConnectionPump.run` `loop` + `select` döngüsü (iptali, `sleep_until` ve `UdpRecvFuture` yapılarını çoklayarak) içinde TX paket birleştirme ve hız düzenlemeyi, RX paket şifre çözme ve çerçeve dağıtımını ve kayıp algılama / PTO zamanlayıcılarını yürütür:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ kayıp algılama zam. │<─── PTO / OnAck geri çağrıları   │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    uygulama yazar ──> ┌───────────────┐  hız düz. ┌───────────────┐         │
│                       │  TX: pompa    │─────────> │ UdpTransport  │         │
│                       │  - coalesce   │           │ .send(dgram)  │         │
│                       │  - başlık kor.│           └───────────────┘         │
│                       │  - AEAD mühür │                                     │
│                       │  - build_pkt  │           ┌───────────────┐         │
│                       └───────────────┘           │ UdpTransport  │         │
│                                                   │ .recv()       │         │
│                       ┌───────────────┐           └───────┬───────┘         │
│    uygulama okur <──  │  RX: pompa    │<─── datagram ─────┘                 │
│                       │  - başlık aç  │                                     │
│                       │  - AEAD aç    │                                     │
│                       │  - çerç. çöz  │                                     │
│                       │  - SM dağıt   │                                     │
│                       └───────┬───────┘                                     │
│                               v                                             │
│         Bağlantı SM (türlü) ──> akış FC ──> {MAX_DATA, MAX_STREAM_DATA}     │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Her katmanı üç tasarım taahhüdü şekillendirir:

1. **Denetimli protokol değişmezleri** — kurucular ve durum geçişleri ACK aralığı ayrıklığını (`AckRanges`), yol doğrulaması öncesi yükseltme karşıtı sınırları (`sent <= 3 * received`), etkin CID üst sınırlarını (`CidPool`), NewReno asgari tıkanıklık penceresini (`2 * MAX_DATAGRAM_SIZE`) ve RFC 9000 §18.2 aktarım parametresi sınırlarını zorlar.
2. **Türlendirilmiş evre geçişleri** — `QuicConnectionSm<S>`, el sıkışma tamamlanmadan 1-RTT çerçevelerinin yayımlanamaması için önceki durumu tüketerek `Initial`, `Handshake`, `OneRtt`, `Closing` ve `Draining` boyunca ilerler.
3. **Tek döngülü iptal** — `ConnectionPump.run`, kapatmanın üçünü de birlikte temiz biçimde durdurması için bir `CancellationToken` ile korunan tek bir `select` döngüsünde TX, RX ve kurtarma zamanlayıcılarını işbirlikçi olarak yürütür.

### Akış yeniden birleştirme ve CID döndürme {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()`, akışın son boyutuna ulaşıp ulaşmadığını gösteren bir bayrakla birlikte bir sonraki okunmamış bayttan başlayan bitişik ön eki döndürür. Boşluklar sonraki yığınları arabellekte bırakır; örtüşen veya yinelenen parçalar her baytı bir kez teslim eder.
- `CidPool.on_new_connection_id(...)`, önerilen emekliye ayırmaları hesaba kattıktan sonra etkin CID sınırını doğrular; kabulde emekliye ayrılacak dizileri döndürür, ret durumunda etkin kimlikleri ve emekliye ayırma eşiklerini değiştirmeden bırakır.

## Protokol değişmezleri {#protocol-invariants}

Modül ağacı genelinde zorlanan temel RFC 9000 / 9001 / 9002 değişmezleri:

| Değişmez | Zorlandığı yer |
| --- | --- |
| `VERSION_1`, `VERSION_2` ve `VERSION_NEGOTIATION` birbirinden ayrıkdır; GREASE sürümleri `0x?A?A?A?A` ile eşleşir | `core.net.quic.version` |
| `ConnectionId` uzunluğu kesinlikle `0..=20` bayt aralığındadır | `core.net.quic.connection_id` |
| `AckRanges` örtüşmeyen, kesin azalan ve boşluğu ≥ 2 biçiminde kalır | `core.net.quic.ack_ranges` |
| Uzay başına paket numarası ayırması kesin monotondur (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| NewReno tıkanıklık penceresi `2 * MAX_DATAGRAM_SIZE` veya üzerinde kalır (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| Etkin eş CID sayısı asla `active_connection_id_limit` değerini aşmaz | `core.net.quic.cid_pool` |
| Doğrulama öncesi sunucu çıktısı yükseltme karşıtı kuralı (`sent <= 3 * received`) karşılar | `core.net.quic.path` |
| Aktarım parametreleri tüm RFC 9000 §18.2 sınırlarını karşılar (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| Boşta kalma zaman aşımı son tarihi RFC 9000 §10.1 uyarınca monoton olarak ilerler | `core.net.quic.idle_timeout` |

## Yüksek düzeyli istemci/sunucu API'si ve UDP aktarımı {#high-level-client-server-api-and-udp-transport}

Uygulama kodu için `core.net.quic`; `QuicConfig`, `QuicConnection`, `QuicListener` ve `QuicStream` türlerini dışa aktarır:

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

`core.net.quic.api` ek olarak uç nokta seçenek oluşturucularını (`QuicClientOptions`, `QuicServerOptions`) ve bölünmüş akış yarılarını (`QuicApiStream.into_halves()` -> akış kimliğini koruyan `(QuicSendStream, QuicRecvStream)`) sağlar. Seçenek oluşturucuları `transport_params()` sunar (1 MiB istemci bağlantı penceresi, 10 MiB sunucu bağlantı penceresi); `core.net.quic.api` içindeki `QuicClient.connect` ve `QuicServer.bind` yöntemlerinin şu anda `Result.Err(...)` döndüren bağlanmamış taslaklar (stub) olduğuna dikkat edin (`core.net.quic.{QuicConnection, QuicListener}` ya da `connection_sm` + `RealUdpTransport` / `ServerListener` kullanın).

Aktarım katmanında:

- `RealUdpTransport.bind` bir UDP adresine bağlanır (`0` portuna bağlandığında `local_addr()` atanan geçici portu döndürür), tam datagramlar üretir (`bytes()`, `peer_address()`, `ecn()`), `max_datagram_size()` değerini aşan datagramları `TransportError.TooLarge` ile reddeder ve `close()` sırasında portu serbest bırakır. `core.net.quic.transport.batch_io` toplu UDP arayüzünü (`RealBatchUdp`, `BatchCapabilities`) tanımlar; ancak Linux `recvmmsg`/`sendmmsg` çekirdek kancaları şu anda bağlanmamıştır ve tek datagramlı G/Ç'ye geri düşer.
- `ServerListener.bind`, tek bir UDP soketini `receive_one().await` ve `accept().await` aracılığıyla gelen bağlantılar arasında çoklar ve özgün DCID ya da sunucunun seçtiği SCID adresine gönderilen yeniden iletilmiş istemci Initial paketlerini yönlendirir.
- `SimNetwork`, benzetim testleri için yapılandırılabilir paket kaybına sahip deterministik bir bellek içi datagram ağı sağlar (`with_reorder_rate_bp` değeri `SimNetwork` üzerinde saklanır; ancak yeniden sıralama ve gecikme benzetimi henüz `SimUdpTransport` içinde uygulanmamaktadır).

:::note{title="Dinamik TLS kimlik bilgileri için yorumlayıcı notu"}
`ServerListener` üzerindeki son sunucu oturumunu serbest bırakmak, UDP portu serbest bırakıldıktan sonra kutulanmış bir TLS kimlik bilgisinde şu anda bir yok etme hatası bildirebilir.
:::

## `connection_sm` katmanına inme {#dropping-down-to-connectionsm}

QUIC'i özel bir datagram katmanıyla veya `SimNetwork` ile tümleştirirken `core.net.quic.connection_sm` kullanın. `QuicConnectionSm<S>` tüketen geçişlerle (`promote_to_handshake`, `promote_to_app`, `close`, `recv_peer_close`) ilerler. `core.net.quic.connection_sm.handshake_driver.HandshakeDriver`, TLS parçalarını `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` aracılığıyla alır (`CryptoChunk`, `core.net.quic.connection_sm.dispatch` içinde yer alır) ve doğrulanmış tamamlanmayı `completion()` ile sunar.

| Olay döngüsü adımı | Giriş noktası |
| --- | --- |
| Gelen paketi ayrıştır | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Giden çerçeveleri boşalt | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| El sıkışma tamamlanmasını denetle | `HandshakeDriver.handshake_complete() -> Bool`, ardından `promote_to_app` |
| Yol zamanlayıcılarını ilerlet | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Tıkanıklık denetimi {#congestion-control}

Üç denetleyicinin tamamı `core.net.quic.recovery.cc.CongestionCtrl` protokolünü uygular:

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

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — `connection_sm` içinde varsayılan olan RFC 9002 referans algoritması.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — RFC 9438 kübik büyüme denetleyicisi.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — Pencereli bant genişliği ve min-RTT filtrelerine sahip BBR durum makinesi (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`).

## Gözlemlenebilirlik {#observability}

`core.net.quic.stats` içindeki türlendirilmiş metrik adlarını kullanarak `QuicStats` yapısını `set_counter` (kümülatif toplamlar) ve `set_gauge` (yumuşatılmış RTT gibi anlık okumalar) ile doldurun. `EndpointStats.merge_connection` anlık görüntüler arasında sayaçları toplar (aynı kümülatif anlık görüntüyü iki kez birleştirmekten kaçının) ve en son sıfır olmayan gösterge değerini korur.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Uç nokta örnekleri bağlantı etiketi taşımaz; toplanmış bağlantı örnekleri `conn="aggregate"` kullanır.

## Derinlemesine sayfalar {#deep-dive-pages}

- [Çerçeveler (RFC 9000 §19)](/tr/docs/stdlib/net/quic/frames) — 24 `QuicFrame` varyantının tamamı, varint kodlaması, ack-tetikleyici ve yoklama kuralları.
- [Paketler (RFC 9000 §17)](/tr/docs/stdlib/net/quic/packets) — Uzun başlıklı Initial / Handshake / 0-RTT / Retry, Kısa başlıklı 1-RTT, Sürüm Anlaşması, birleştirme.
- [Kriptografi (RFC 9001)](/tr/docs/stdlib/net/quic/crypto) — Initial sırları, AEAD mühürle/aç, başlık koruması, Retry bütünlük etiketi, anahtar güncellemeleri.
- [Aktarım parametreleri (RFC 9000 §18)](/tr/docs/stdlib/net/quic/transport-params) — tam parametre kataloğu, sınır doğrulaması, aktarım düzeni.
- [Kurtarma (RFC 9002)](/tr/docs/stdlib/net/quic/recovery) — kayıp algılama, RTT tahmincisi, PTO geri çekilmesi, NewReno / CUBIC / BBR, hız düzenleme, PMTU keşfi.

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.net.quic` (şemsiye) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` ve `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## Ayrıca bkz. {#see-also}

- [`core.net.h3` / `core.net.http3`](/tr/docs/stdlib/net/http3/) — QUIC üzerinde katmanlanmış HTTP/3 ve QPACK.
- [`core.net.tls13`](/tr/docs/stdlib/net/tls/) — QUIC `CRYPTO` çerçeveleri içinde taşınan TLS 1.3 el sıkışması.
- [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) — QUIC/HTTP/3 uç noktalarını bütünleştiren HTTP sunucu çatısı.
