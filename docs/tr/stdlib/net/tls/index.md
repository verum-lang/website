---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Türlenmiş el sıkışma aşamaları, iyileştirme ile kanıtlanmış dökümler ve SMT ile denetlenen oturum değişmezleriyle RFC 8446 + RFC 8449 + RFC 8879’ün saf Verum uygulaması."
locale: "tr"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "95a4e41f6e6248be"
slug: "/tr/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Yüksek düzey [`core.net.tls`](/tr/docs/stdlib/net#tls-transport) akış ön
yüzünü (`TlsStream`, `TlsConfig` ve `SSL_CERT_FILE` ile platform CA paketi
yüklemeli `SystemCerts`) tamamen türlenmiş, iyileştirme doğrulamalı bir boru
hattı ile destekleyen saf bir Verum TLS 1.3 uygulamasıdır. Modül şu
belirtimleri izler:

| Belirtim | Başlık | Kapsam |
|------|-------|-------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Kayıt katmanı, el sıkışma, anahtar takvimi, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Bayt düzeyinde KAT kapsamı |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `max_fragment_length` eklentisi |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | brotli / zstd sıkıştırmasıyla birlikte çalışabilirlik |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Anahtar takvimi ilkeli |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | QUIC 0-RTT tarafından çapraz başvurulu |

Verum’daki TLS 1.3 tasarımı, tel-ayna (wire-mirror) uygulamalarından iki
bilinçli ayrım içerir:

1. **Türlenmiş el sıkışma aşamaları** — oturum değeri, el sıkışma durumunu bir
   tür parametresi olarak taşır. `Handshaking` durumundan `Established`
   durumuna geçmek bir çalışma zamanı denetimi değil, bir tür geçişidir.
2. **Bağımlı parametre olarak döküm özeti** — her el sıkışma iletisi,
   eklenmesi gereken ön ek özeti ile dizinlenir; böylece döküm uyuşmazlığı
   hataları (ör. Lucky-13 tarzı) çalışma zamanı protokol durdurmaları yerine
   derleme zamanı hataları olur.

## Modül haritası {#module-map}

| Sorumluluk | Modül | Temel türler |
|---------|--------|-----------|
| Kayıt katmanı | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Anahtar takvimi | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| El sıkışma sürücüsü | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Türlenmiş oturum | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Şifreleme paketleri | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Adlandırılmış gruplar | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| İmza şemaları | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Eklentiler | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Uyarılar | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / sürdürme | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| El sıkışma sonrası doğrulama | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, CertificateRequest tetikleyicisi |
| Yeniden oynatma koruması | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, bloom filtresi + vuruş kaydı |
| kTLS devri | `core.net.tls13.record.ktls` | Linux 5.x çekirdeğe devredilmiş kayıt katmanı |

## Türlenmiş oturum akışı {#typed-session-flow}

Bir uygulama güven deposu, `ClientHello.random` için taze bir 32 baytlık CSPRNG
değeri ve sunulacak gruplar, şifreleme paketleri, imza şemaları ile ALPN
protokollerini kullanarak bir istemci yapılandırması oluşturun.

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` el sıkışmayı başlatır ve el sıkışan oturumu ile giden
`ClientHello` baytlarını döndürür. Çözülmüş bir el sıkışma iletisini `progress`
işlevine iletin. `Progress.Continue` veya `Progress.Done` tarafından döndürülen
oturum üzerinde `take_pending()` çağrısı yapın. Bu işlev kuyruğa alınmış el
sıkışma iletilerini bir kez aktarır. Son istemci uçuşu `Finished` içerir.
Kayıt katmanı, uygulama verisi göndermeden önce o iletiyi istemci el sıkışma
trafik anahtarıyla korumalıdır.
[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Kurulmuş bir istemci veya sunucu `write` ve `recv` yöntemlerini dışa açar.
`TlsServer<Closed>.connected_summary()`, kapalı sunucunun yaşam süresi boyunca
müzakere özetini ödünç verir. Hem X25519 anahtar paylaşımı türetimi
(`verum.x25519.scalar_mult`) hem de Ed25519 imzalama/doğrulama
(`core.security.ecc.ed25519`), harici C kriptografi kütüphaneleri olmadan
çalışır.

## Anahtar takvimi (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Anahtar takvimi doğrusal bir HKDF zinciridir. Bir gizli anahtarın yanlış
etiketlenmesinin (örneğin, `server_handshake_secret` içinden `c hs traffic`
gizli anahtarının türetilmesinin) tür sistemi tarafından yakalanması için her
türetme ayrı bir işlevdir:

```text
zero_salt                        PSK (veya sıfır)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

Üç giriş noktası (`early_secret`, `handshake_secret`, `master_secret`) ayrı
türlerdir; `derive_secret` özet (`Sha256`, `Sha384`) üzerinde modül
parametrelidir.

## İyileştirme sözleşmeleri (V1–V9) {#refinement-contracts-v1-v9}

Tür düzeyinde kodlanan ve `verum verify` tarafından kanıtlanan değişmezler:

| # | Değişmez | Modül |
|---|-----------|--------|
| V1 | Kayıt sırası monoton (yön başına) | `record` |
| V2 | AEAD nonce = statik IV xor sıra sayacı (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` ayrık + boş değil | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` özet türüyle eşleşir (TLS 1.3 demet değişmezi) | `cipher_suite` |
| V5 | Döküm özeti monoton olarak genişler | `handshake.transcript` |
| V6 | El sıkışma sonrası doğrulama CertificateRequest, 0 veya daha fazla konumda izin verilir | `handshake.post_handshake_auth` |
| V7 | Yeniden oynatma koruması `(psk_id, ClientHello özeti)` penceresi asla küçülmez | `handshake.zero_rtt_antireplay` |
| V8 | Uyarı düzeyleri (`Warning`/`Fatal`) açıklama sayımını tüketir | `alert` |
| V9 | Anahtar güncelleme sınırları ≥ gizlilik sınırı | QUIC `key_update` ile paylaşılır |

Her değişmezin `vcs/specs/L2-standard/net/tls13/` altında bir teorem dosyası
vardır. Kanıtlar, HKDF’nin RFC 5869 belirtimine karşı aksiyomlaştırılmış
olmasına dayanır (`verum audit --framework-axioms` üzerinden görülebilir).

## 0-RTT / sürdürme {#0-rtt-resumption}

Bir sunucu, istemcinin `Finished` iletisini aldıktan sonra bir
`NewSessionTicket` gönderebilir. Kurulmuş bir istemcide `recv`, en son el
sıkışma sonrası olayı `last_post_handshake()` aracılığıyla erişilebilir kılar.
Bu olay `NewSession(ticket)` olduğunda biletin sahibi çağırıcıdır. Bir sonraki
el sıkışma sonrası iletiyi işlemeden veya oturumu kapatmadan önce onu alın.
`close` bu olayı temizler.
[RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` yeni bir el sıkışma başlatır. Kayıtlı bir bilet sunmak
ve erken uygulama verisi göndermek, genel API’nin sağlamadığı bir sürdürülen
istemci yapıcısı gerektirir.

Sunucu yeniden oynatma korumasını uygulamak zorundadır. `zero_rtt_antireplay`,
RFC 8446 §8 uyarınca iki strateji sunar: tek kullanımlık biletler (ilk
kullanımda yakma) ve `(psk_id, ClientHello-özeti)` üzerinde bloom filtresi
tekilleştirmesi.

## El sıkışma sonrası kimlik doğrulama (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt`, el sıkışma tamamlandıktan sonra
sunucunun herhangi bir noktada bir `CertificateRequest` üretmesine olanak
tanır. Türlenmiş oturum, istemci el sıkışma sonrası `Certificate` iletisini
gönderdiğinde tersine dönen bir hayalet (phantom) `HasClientAuth` parametresi
taşır; böylece uygulama katmanı iyileştirme türlenmiş bir bağlamda
`client.is_authenticated()` doğrulamasını ileri sürebilir.

## kTLS devri {#ktls-offload}

`core.net.tls13.record.ktls`, Linux 5.x çekirdeğe devredilmiş bir kayıt
katmanını dışa açar: el sıkışma tamamlandığında `TlsClient<Established>`,
`setsockopt(TLS_TX)` / `setsockopt(TLS_RX)` aracılığıyla trafik anahtarlarını
çekirdeğe devredebilir. Sonraki `write`/`read` işlemleri yalın `TcpStream` G/Ç
üzerinden geçer — AEAD’yi çekirdek uygular. Bu, TLS 1.3 durum makinesi
güvencelerini zayıflatmadan (el sıkışma, anahtar güncelleme, uyarılar ve el
sıkışma sonrası kimlik doğrulamanın tümü Verum’da kalır) veri düzleminde bir
kopyalamadan tasarruf sağlar.

## Testler {#testing}

- Bayt düzeyinde RFC 8448 izleri:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- Uyarı testleri, her iki düzeydeki tüm uyarı açıklamalarını sınar.
- Yeniden oynatma koruması önbelleği birim testleri 10⁶ girdili bloom
  filtrelerini benzetir ve yanlış pozitif oranını doğrular.

## Derinlemesine sayfalar {#deep-dive-pages}

- [El sıkışma durum makinesi (RFC 8446 §4)](/tr/docs/stdlib/net/tls/handshake) — türlenmiş
  durumlu istemci / sunucu ilerlemesi, tüm 10 el sıkışma iletisi, döküm özeti
  katlama + HRR yeniden tohumlama, Finished MAC, CertificateVerify bağlamı.
- [Eklentiler (RFC 8446 §4.2)](/tr/docs/stdlib/net/tls/extensions) — tel yerleşimiyle
  eksiksiz katalog: SNI, ALPN, key_share, supported_versions, PSK, early_data,
  signature_algorithms(_cert), cookie, status_request, record_size_limit,
  quic_transport_parameters.
- [Anahtar takvimi (RFC 8446 §7)](/tr/docs/stdlib/net/tls/keyschedule) —
  HKDF-Expand-Label, Derive-Secret, early → handshake → master zinciri, V1/V2
  teoremleri.
- [Kayıt katmanı (RFC 8446 §5)](/tr/docs/stdlib/net/tls/record-layer) — TLSPlaintext dış
  üst bilgisi, TLSInnerPlaintext, AEAD mühürleme/açma, tek kullanımlık sayı
  (nonce) oluşturma, V8 monotonluğu.

## Ayrıca bkz. {#see-also}

- [`core.net.quic`](/tr/docs/stdlib/net/quic/) — QUIC, CRYPTO çerçeveleri
  aracılığıyla `tls13.handshake` modülünü tüketir; `session` yüzeyi yeniden
  kullanılır.
- [`core.net.h3`](/tr/docs/stdlib/net/http3/) — ALPN ile müzakere edilen HTTP/3
  bunun üzerinde çalışır.
- [`core.security`](/tr/docs/stdlib/security/overview) — sertifika zinciri
  doğrulaması (`TrustStore.verify(...)`) ve anahtar takviminin tükettiği
  şifreleyici / AEAD / KDF ilkelleri.

## Durum {#status}

`core.net.tls13`; saf Verum X25519 ve Ed25519 ilkelleriyle desteklenen RFC 8446
1-RTT ve 0-RTT el sıkışma durum makinesini, HKDF anahtar takvimini,
HelloRetryRequest’i, sunucu tarafı el sıkışma sonrası kimlik doğrulamasını,
yeniden oynatma koruma önbelleklerini (bloom filtresi ve vuruş kaydı
stratejileri), kayıt korumasını ve Linux kTLS devrini uygular.

`core.net.tls13` alt modülleri genelindeki uyumluluk kapsamı yorumlayıcıda
kısmidir ve erken uygulama verisiyle kayıtlı bir bilet sunmaya yönelik bir
sürdürülen istemci yapıcısı genel `TlsClient` API’sinde dışa açılmamıştır.
Alt modül başına uyumluluk durumu için `core-tests/INVENTORY.md` dosyasını;
RFC 8448 bilinen yanıt izleri ve SMT ile kanıtlanan iyileştirme teoremleri
(`V1`, `V2`, `V8`) için `vcs/specs/L2-standard/net/tls13/` dizinini inceleyin.

Modül genelindeki güvenlik hijyeni; sabit zamanlı gizli anahtar
karşılaştırmasını, gizli bayt arabellekleri için düşürmede sıfırlamayı,
protokol sürüm düşürme önlemini, platform CSPRNG entropisini, 0-RTT yeniden
oynatma korumasını ve hatalı biçimlendirilmiş girdi reddini zorunlu kılar.
