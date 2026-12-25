---
sidebar_position: 1
title: "core.net.quic — QUIC v1 aktarım katmanı"
description: "RFC 9000 / 9001 / 9002 standartlarının iyileştirme türüyle tanımlanmış değişmezlere ve yapılandırılmış eşzamanlılık pompa mimarisine sahip saf Verum uyarlaması."
locale: "tr"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/tr/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC v1 aktarım katmanı {#core-net-quic-quic-v1-transport}

Aktarım, kriptografi ve kurtarma belirtimlerini kapsayan, QUIC sürüm 1'in saf
Verum uyarlaması:

| Belirtim | Başlık | Kapsam |
|------|-------|-------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Paket çerçeveleme, akışlar, akış denetimi, yol doğrulaması, CID döndürme |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Initial / Handshake / 1-RTT paket koruması, anahtar güncellemesi |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | ACK tetikleyici paket muhasebesi, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `core.net.h3.priority` tarafından kullanılır |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | `version.vr` sabitleri ve GREASE işleme |

Yığın kendi kendine yeterlidir: C bağımlılığı yoktur, yerleşik kaçış kapısı
yoktur. `core.net.quic.transport` bir UDP soketi üzerinde soyutlama sağlar ve
`core.net.quic.connection_sm`, bağlantı başına durum makinesini `nursery`
kapsamlı aktörler aracılığıyla yürütür; böylece TX, RX ve kayıp algılama
zamanlayıcısı bağlantıdan daha uzun yaşayamaz (Verum'un yapılandırılmış
eşzamanlılık kuralı, belirtim §4.4).

## Modül haritası {#module-map}

Modül, RFC bölüm sınırlarına göre düzenlenmiştir. Her modülün bir
[değişmez bütçesi](#refinement-contracts) vardır: tür sistemi bir güvenlik
özelliğini ifade edebildiğinde bunu iyileştirme (refinement) yoluyla yapar —
bu sütunlar derlenmiş `verum verify` kanıt çözümleme işaretçileridir.

| Alan | Modül | Temel türler |
|---------|--------|-----------|
| Sürümleme | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| Bağlantı kimlikleri | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| CID havuzu | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, NEW/RETIRE bağlantıları |
| Paket katmanı | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Çerçeve kodeği | `core.net.quic.frame` | `Frame` (27 varyant), `decode_frame`, `encode_frame` |
| ACK aralıkları | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — örtüşmeyen, azalan |
| Aktarım parametreleri | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Kriptografi | `core.net.quic.crypto` | Initial/Handshake/1-RTT AEAD, başlık koruması, Retry bütünlük etiketi |
| Yol doğrulaması | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, yükseltme karşıtı |
| Yol çizelgeleme | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Akış durum makinesi | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Bağlantı SM | `core.net.quic.connection_sm` | Tiplenmiş aşamalar (`Initial → Handshake → OneRtt → Closing`) |
| Durumsuz sıfırlama | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Kayıp ve kurtarma | `core.net.quic.recovery` | `LossDetector`, RTT örneklemesi, PTO çizelgelemesi |
| Tıkanıklık denetimi | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | `CongestionCtrl` protokolü + üç somut algoritma |
| Anahtar güncellemesi (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, gizlilik/bütünlük sınırları |
| Hız ayarlayıcı (RFC 9002 §7.7) | `core.net.quic.pacer` | Belirteç kovası `Pacer`, `PacerDecision` |
| Boşta kalma zamanlayıcısı (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Adres belirteçleri (§8.1.3) | `core.net.quic.address_token` | Opak `Token`, AES-GCM mühürlü |
| Aktarım / UDP pompası | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| Üst düzey arayüz | `core.net.quic.api` | `QuicClient`, `QuicServer`, kullanıcıya dönük oluşturucular |
| Gözlemlenebilirlik | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Sayaçlar, sergileme biçimi |

`WeightedScheduler.next_path(&paths)` bir `Maybe<PathId>` döndürür. Önceki
seçimlerin ağırlığa oranının en düşük olduğu uygun yolu seçer. Eşitlikler
yol sırasını izler. Paylaşılan bir zamanlayıcı, bir sonraki çağrı yol
seçmeden önce her seçimi sayar. Emekliye ayrılmış yollar ve sıfır ağırlıklı
yollar atlanır. Uygun yolların boş kümesi `Maybe.None` döndürür.

## Mimari {#architecture}

Bağlantı başına QUIC üç eşzamanlı bileşeni çalıştırır. Saf Verum pompası
bunları tek bir `nursery` kapsamı içinde işbirlikçi aktörler olarak modeller
— başka hiçbir şey yasal olarak bağlantıdan daha uzun yaşayamaz; yapılandırılmış
eşzamanlılık kanıtının geçerli olmasını sağlayan da budur.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌─────────────────────────┐                              │
│                    │ kayıp algılama sayacı   │◀─── PTO / OnAck geri çağrısı │
│                    └──────────┬──────────────┘                              │
│                               │                                             │
│                               ▼                                             │
│  uyg. yazar ────▶ ┌─────────────────┐ hız ayarı  ┌───────────────┐          │
│                   │  TX: pompa      │───────────▶│ UdpTransport  │          │
│                   │  ┌─ birleştir   │            │ .send(dgram)  │          │
│                   │  ├─ başlık kor. │            └───────────────┘          │
│                   │  ├─ AEAD mühür  │                                       │
│                   │  └─ build_packet│            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                                                  └───────┬───────┘          │
│                                                          │                  │
│                   ┌─────────────────┐                    │                  │
│  uyg. okur ◀───── │  RX: pompa      │◀─── datagram ──────┘                  │
│                   │  ┌─ başlık aç   │                                       │
│                   │  ├─ AEAD aç     │                                       │
│                   │  ├─ çerçeve çöz │                                       │
│                   │  └─ SM yönlendir│                                       │
│                   └────────┬────────┘                                       │
│                            │                                                │
│                            ▼                                                │
│       Bağlantı SM (tiplenmiş) ──▶ akış FC ──▶ {MAX_DATA, MAX_STREAM_DATA}   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Her katmanı üç tasarım taahhüdü şekillendirir:

1. **İyileştirme türüyle tanımlanmış değişmezler**: makine tarafından
   denetlenebilen her yerde (§4.6 ACK aralıkları, §8.1.3 yükseltme karşıtı
   koruma, §5.1.1 etkin CID üst sınırı, RFC 9002 §7.2 cwnd alt sınırı).
   İhlaller karşı tarafta değil, kurucu işlevde başarısız olur.
2. **Tiplenmiş aşama geçişleri**: bağlantı durum makinesinin tür parametresi
   olarak kodlanmış (`Initial → Handshake → OneRtt → Closing`) — derleyici, el
   sıkışma tamamlanmadan 1-RTT çerçevelerinin gönderilmesini yasaklar.
3. **Tek bir `nursery` dışında paylaşılan değiştirilebilir durum yoktur**.
   TX kuyruğu, RX dağıtıcısı ve kayıp algılama zamanlayıcısı, bağlantının
   kapsamındaki kardeşlerdir; bağlantının iptal edilmesi üçünü de atomik
   olarak iptal eder.

### Akışları alma ve bağlantı kimliklerini döndürme {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()`, bir sonraki okunmamış bayttan başlayan bitişik ön eki
ve son boyuta ulaşıp ulaşmadığını gösteren bir bayrağı döndürür. Bir boşluk,
sonraki baytları arabellekte bırakır. Örtüşen ve yinelenen parçalar, yeni bir
parça arabelleğe alınmış iki çalıştırmayı birleştirdiğinde bile her baytı bir
kez teslim eder.

`CidPool.on_new_connection_id(...)`, önerilen emekliye ayırmaları hesaba
kattıktan sonra etkin sınırı denetler. Başarılı bir kabul, emekliye
ayrılacak sıra numaralarını döndürür. Reddedilen bir kabul, etkin kimlikleri
ve emekliye ayırma filigranını korur.

## İyileştirme sözleşmeleri {#refinement-contracts}

On değişmez (V1–V10), QUIC protokol doğruluğu güvencesini taşır — sürüm
karşılıklı dışlaması, bağlantı kimliği uzunluk sınırı, ACK aralığı
monotonluğu, paket numarası monotonluğu, NewReno pencere alt sınırı, etkin
CID üst sınırı, yükseltme karşıtı oran, aktarım parametresi eş adresi
geçerliliği ve sınırları ile X.509 zincir doğrulaması. Her biri türlerde
kodlanır ve `verum verify` tarafından çözümlenir:

| # | Değişmez | Modül | Teorem dosyası |
|---|-----------|--------|--------------|
| V1 | Sürüm sabitleri karşılıklı olarak dışlayıcıdır | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` örtüşmeyen, kesin azalan, boşluk ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (PN monotonluğu) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | Yol doğrulanmadan önce `sent ≤ 3 · received` | `path` | `v7_anti_amp_theorem.vr` |
| V8 | Aktarım parametresi peer_addr geçerli (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Aktarım parametresi sınırları (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Boşta kalma zamanlayıcısı monoton | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Bu kanıtların tam güvenilir sınırını görmek için `core.net.quic` modülünü
geçişli olarak içe aktaran bir proje üzerinde `verum audit --framework-axioms`
çalıştırın; her teoremin dış alıntıları (RFC numaraları, başvurulan teorem
kanıtlayıcıları) bu denetimde görünür.

## Üst düzey arayüzü kullanma {#using-the-high-level-facade}

`core.net.quic.api`, uç nokta seçenek oluşturucularını ve `QuicApiStream`,
`QuicSendStream` ile `QuicRecvStream` akış tutamaç türlerini dışa aktarır.
`QuicApiStream.into_halves()` her iki yarıda da akış kimliğini korur.

Her iki seçenek oluşturucu da yerel uç noktanın ilan ettiği alma
sınırlarının salt okunur bir görünümü olan `transport_params()` yöntemini
sunar. İstemci 1 MiB bağlantı penceresi, sunucu ise 10 MiB bağlantı penceresi
ilan eder. Karşı tarafın kimliği doğrulanmış parametreleri göndericinin
başlangıç kredisini belirler.

İstemci arayüzü, başarılı ad çözümlemesinden sonra `QuicClientError.Handshake`
bildirir. Sunucu arayüzü ise `QuicServerError.Bind` bildirir. Yerel ilanı
kodlamak için bkz.
[QUIC aktarım parametreleri](/tr/docs/stdlib/net/quic/transport-params).

UDP katmanında `RealUdpTransport.bind` bir soket adresine bağlanır ve
çağıran sıfır numaralı bağlantı noktasını istediğinde bile atanan bağlantı
noktasını `local_addr()` döndürür. Başarılı her `recv()` çağrısı tek bir
eksiksiz datagram döndürür. Sonuç üzerinde `bytes()`, `peer_address()` ve
`ecn()` yöntemlerini kullanın. `max_datagram_size()` üzerindeki bir datagram
`TransportError.TooLarge` üretir. `close()` çağrısı uç noktayı tüketir ve
bağlantı noktasını serbest bırakır.

`ServerListener.bind`, bağlı tek bir UDP uç noktasını bağlantıları arasında
paylaşır. Tek bir datagramı işlemek için `receive_one().await` çağrısı
yapın. Kapasite uygun olduğunda kimliği doğrulanmış bir istemci Initial
paketi bir bağlantı oluşturur. ACK yanıtı, dinleyicinin bağlı olduğu
bağlantı noktasından gelir. Aynı karşı taraftan yeniden iletilen Initial
paketleri, el sıkışma sürerken ya özgün hedef kimliğine ya da sunucunun
kimliğine adreslenebilir. `accept().await`, TLS'in Finished iletisini
doğrulamasını bekler. Son oturumu serbest bırakmak, UDP bağlantı noktası
serbest bırakıldıktan sonra kutulanmış bir TLS kimlik bilgisi için yok etme
hatası bildirebilir.

## Bağlantı durum makinesine inme {#dropping-down-to-the-connection-sm}

`core.net.quic.connection_sm` içindeki tiplenmiş durum makinesi, QUIC'in
altında özel bir aktarım (örneğin UDP dışı bir datagram katmanı veya bellek
içi `SimNetwork`) bulunduğunda giriş noktasıdır. `QuicConnectionSm<S>`, el
sıkışma aşamasını kendi tür parametresinde kodlar — `QuicConnectionSm<Initial>`
ile başlar ve `promote_to_handshake` (`QuicConnectionSm<Handshake>`),
`promote_to_app` (`QuicConnectionSm<OneRtt>`), `close` (`QuicConnectionSm<Closing>`)
ve `recv_peer_close` (`QuicConnectionSm<Draining>`) geçişlerinde önceki durumu
tüketir. Her geçiş ayrı bir tür döndürdüğünden, derleyici bir döngüde
değiştirilebilir bir boolean bayrağı denetlemek yerine el sıkışma
ilerleyişini statik olarak zorlar.

Bir `HandshakeDriver` ödünç alan olay döngüsü, alınan TLS baytlarını
`core.net.quic.connection_sm.dispatch` içinden `CryptoChunk.new(space, offset, bytes)`
ile her parçayı oluşturarak `driver.receive_crypto_chunk(chunk)` aracılığıyla
besler. Her paket numarası alanı bağımsız bayt konumlarını korur; sürücü
eksik TLS iletilerini arabelleğe alır, `Handshake` alanında karşı tarafın
`Finished` iletisini bekler ve sürücü hayatta kaldığı sürece doğrulanmış
sonucu `driver.completion()` üzerinden sunar.

| Olay döngüsü adımı | Giriş noktası |
|---|---|
| Gelen bir paketi ayrıştırma | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Giden çerçeveleri boşaltma | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| El sıkışma tamamlanmasını denetleme | `HandshakeDriver.handshake_complete() -> Bool`, ardından `promote_to_app` |
| Yol zamanlayıcılarını ilerletme | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork`, rastgele kayıp örüntüleri altında durum makinesini birim testine
tabi tutmak için deterministik, bellek içi bir paket kaybı enjektörü sağlar
(`vcs/specs/L2-standard/net/quic/` — her RFC uyumluluk noktasının
`SimNetwork` güdümlü bir senaryosu vardır).

## Tıkanıklık denetimi {#congestion-control}

Aynı `CongestionCtrl` protokolüne karşı üç algoritma sunulmaktadır:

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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — RFC 9002 başvuru
  denetleyicisi. Uyumluluk testleri için varsayılan seçimdir. V5 değişmezi
  (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) her pencere güncellemesinde makine tarafından
  denetlenir.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — RFC 9438 uyarlaması;
  BSD/Linux'ta konuşlandırılan algoritmayla eşleşir. Kübik büyüme penceresi
  işlevi, teğet doğrusunun yalnızca sabit noktalı aritmetikle değerlendirilmesi
  için iyileştirilmiştir.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — bant genişliği / min-RTT
  filtreleriyle BBRv1 aşamaları (Startup, Drain, ProbeBw, ProbeRtt).

Bağlantı durum makinesini farklı bir `CongestionCtrl` uyarlamasıyla
oluşturarak denetleyicileri değiştirin — durum makinesi bu tür üzerinde
geneldir.

## Gözlemlenebilirlik {#observability}

Uygulamalar `QuicStats`'ı topladıkları ölçümlerle doldurur. Kümülatif
toplamlar için `set_counter`, düzleştirilmiş RTT gibi örnekler için ise
`set_gauge` kullanın. Her iki işlem de `core.net.quic.stats` içinden
tiplenmiş bir metrik adı alır. Yeni bir anlık görüntü sıfırdan başlar.

`EndpointStats.merge_connection`, kendisine sağlanan anlık görüntülerin
sayaçlarını toplar. Her gösterge (gauge) için en son sıfır olmayan okumayı
korur. Bu nedenle aynı kümülatif anlık görüntüyü iki kez birleştirmek,
toplamlarını iki kez sayar. Uç nokta sayaçları ve etkin bağlantı göstergesi
ayrı olarak kaydedilir.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Uç nokta örneklerinin bağlantı etiketi yoktur. Toplu bağlantı örnekleri
`conn="aggregate"` kullanır.

## Test iskelesi {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — yapılandırılabilir kayıp oranı,
  yeniden sıralama penceresi ve gecikme dağılımı ile deterministik bellek içi
  UDP ikamesi.
- RFC 9001 §A.1–§A.5 bilinen yanıt testleri (Initial sırları, Retry bütünlük
  etiketi, AES-128 ve ChaCha20 için başlık koruma maskeleri) tümü
  `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr` içinde yer alır.
- RFC 9000 §A.1 değişken uzunluklu tamsayı kodlama gidiş-dönüş testi — bkz.
  `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## Ayrıca bakınız {#see-also}

- [`core.net.h3`](/tr/docs/stdlib/net/http3/) — HTTP/3 + QPACK bunun üzerinde çalışır.
- [`core.net.tls13`](/tr/docs/stdlib/net/tls/) — `connection_sm`'nin CRYPTO
  çerçeve yolu üzerinden kullandığı TLS 1.3 el sıkışma sürücüsü.
- [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) — bağlantı havuzları,
  sağlık denetimleri ve devre kesiciler bunun üzerinde çalışır (aktarımdan
  bağımsızdır).

## Derinlemesine inceleme sayfaları {#deep-dive-pages}

Yukarıdaki harita yüzeyi sunar; aşağıdaki özel sayfalar her alt sistemi bayt
düzeyinde birebir tel düzeni, iyileştirme sözleşmeleri ve KAT dosya
referanslarıyla ele alır:

- [Çerçeveler (RFC 9000 §19)](/tr/docs/stdlib/net/quic/frames) — tüm 20
  çerçeve türü + DATAGRAM, varint boyut sınıfları, ACK tetikleyici ve yoklama
  sınıflandırması.
- [Paketler (RFC 9000 §17)](/tr/docs/stdlib/net/quic/packets) — Uzun başlıklı
  Initial / Handshake / 0-RTT / Retry, Kısa başlıklı 1-RTT, Sürüm
  Müzakeresi.
- [Kriptografi (RFC 9001)](/tr/docs/stdlib/net/quic/crypto) — Initial sırları,
  başlık koruması (AES-ECB + ChaCha20), Retry bütünlük etiketi.
- [Aktarım parametreleri (RFC 9000 §18)](/tr/docs/stdlib/net/quic/transport-params)
  — 19 tel parametresi, V9 sınırlar teoremi, kodlama/kod çözme disiplini.
- [Kurtarma (RFC 9002)](/tr/docs/stdlib/net/quic/recovery) — kayıp algılama,
  RTT tahmincisi, PTO geri çekilmesi, NewReno / CUBIC / BBR.

## Durum {#status}

Haritada listelenen tüm modüllerin saf Verum uyarlamaları vardır; uyumluluk
kapsamı ise alt modüle göre değişir (uyumluluk envanterinde `stable`, `partial`,
`regression-only` veya `unverified`). `unverified` bir satırın kayıtlı bir
uyumluluk sonucu yoktur ve ne geçer ne de kalır anlamına gelir. Modül
satırlarını doğrudan `core-tests/INVENTORY.md` içinden inceleyin:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

V1–V10 yükümlülükleri için iyileştirme teoremi dosyaları `vcs/specs/L2-standard/`
altındaki üç uyumluluk dizininde yer alır:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork` tümleştirme testleri için deterministik yeniden oynatma sağlar ve
`core.net.quic.transport.batch_io`, Linux üzerinde `recvmmsg` ve `sendmmsg`
sunar. CUBIC ve BBR, RFC 9438 ve draft-ietf-ccwg-bbr belgelerini izler.
