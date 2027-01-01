---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Türlenmiş el sıkışma aşamaları, doğrusal HKDF anahtar çizelgesi ve saf Verum X25519/Ed25519 ilkelleriyle RFC 8446, RFC 8449 ve RFC 8879'un saf Verum uygulaması."
status: partial
status_detail: "Kod noktası alt modülleri (alert, cipher_suite, named_group, sig_scheme, version) yorumlayıcı altında kararlıdır (stable); şemsiye tls13, cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} ve session.state paketleri kısmi yorumlayıcı kapsamına sahiptir; yerel AOT eşliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/tr/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13`, Verum'un saf Verum TLS 1.3 protokol motorudur (`core/rings.toml` içinde **Katman 5 — domain**). Harici C TLS kütüphanelerine gereksinim duymadan üst düzey [`core.net.tls`](/tr/docs/stdlib/net#tls-transport) akış ön yüzünü (`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` ve `SSL_CERT_FILE` ile platform CA paketi yüklemeli `SystemCerts`) destekler.

## TLS 1.3 katmanı seçme {#choosing-a-tls13-layer}

| Gereksinim | Modül(ler) | Temel türler ve giriş noktaları |
| --- | --- | --- |
| Sistem kök CA'larına sahip üst düzey TLS istemci/sunucu soketleri | [`core.net.tls`](/tr/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Türlenmiş sans-I/O istemci/sunucu oturumları (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Doğrudan RFC 8446 el sıkışma durum makineleri, eklentiler ve SNI yönlendirme | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Doğrusal HKDF anahtar çizelgesi ve döküm özetleme | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Kayıt koruması, çerçeveleme ve şifre/grup/imza müzakeresi | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| 0-RTT erken veri, oturum biletleri ve tekrar oynatma koruması | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Hızlı başlangıç {#quick-start}

Bir ağ soketi açmadan bir TLS 1.3 şifre paketi müzakere edin ve Ed25519 imza yeteneğini doğrulayın:

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## Belirtim uyumu {#specification-alignment}

| Belirtim | Başlık | Kapsam |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Kayıt katmanı, el sıkışma durum makineleri, HKDF anahtar çizelgesi, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Tel düzeyi iz hizalaması |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `record_size_limit` eklentisi |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Genişletilebilirlik GREASE yardımcıları |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | `compress_certificate` eklentisi ve sıkıştırılmış sertifika iletileri |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Anahtar çizelgesi türetme ilkeli |

Verum'da TLS 1.3 iki yapısal özelliği vurgular:

1. **Türlenmiş oturum ve el sıkışma aşamaları** — `TlsClient<Phase>` ve `TlsServer<Phase>` yaşam döngüsü aşamalarını (`Handshaking`, `Established`, `Closed`) tür düzeyinde taşır; `ClientSm` / `ServerSm` ise her RFC 8446 el sıkışma adımını açık bir durum varyantı olarak kodlar.
2. **Aşamalı anahtar çizelgesi ve monotonik döküm** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` ve `TrafficSecret`, `Transcript` anlık görüntülerini tüketen ayrı türlerdir ve aşamalar arası sırların yanlış kullanımını önler.

## Modül haritası {#module-map}

| Konu | Modül | Temel türler ve işlevler |
| --- | --- | --- |
| Kayıt katmanı | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Anahtar çizelgesi | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| El sıkışma durum makineleri | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (`client_sm.Tls13ClientConfig` takma adı), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Türlenmiş oturumlar | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Şifre paketleri | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Adlandırılmış gruplar | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| İmza şemaları | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Eklentiler | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Uyarılar ve hatalar | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT ve sürdürme | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Tekrar oynatma koruması | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| SNI yönlendirme | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Sertifika sıkıştırma | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` ve RFC 8701 kod noktası yardımcıları |

## Türlenmiş oturum akışı {#typed-session-flow}

Bir uygulama `TrustStore` deposu, `ClientHello.random` için taze bir 32 baytlık CSPRNG değeri ve sunulan adlandırılmış gruplar, şifre paketleri, imza şemaları ile ALPN protokolleriyle bir istemci yapılandırması oluşturun:

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` el sıkışmayı başlatır ve giden `ClientHello` el sıkışma baytlarını taşıyan `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` döndürür. Çözümlenen her eş el sıkışma iletisini `progress(self, &inbound) -> Result<Progress, TlsError>` işlevine besleyin (geçerli tutamacı tüketerek). Kuyruktaki giden el sıkışma baytlarını bir kez boşaltmak için `Progress.Continue` veya `Progress.Done` içinde döndürülen oturum üzerinde `take_pending()` çağırın; son istemci uçuşu `Finished` taşır ve kayıt katmanı bunu uygulama verisi göndermeden önce istemci el sıkışma trafik anahtarı altında korur ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

Kurulmuş bir `TlsClient<Established>` veya `TlsServer<Established>`, `write(&mut self, data: &[Byte])` ve `recv(&mut self, wire: &[Byte])` yöntemlerini sunar. `TlsServer<Closed>.connected_summary()`, kapalı sunucunun yaşam süresi boyunca müzakere özetini ödünç alır. Hem X25519 anahtar değişimi hem de Ed25519 imzalama/doğrulama (`core.security.ecc.ed25519`) harici C kriptografi kütüphaneleri olmadan saf Verum içinde çalışır.

## Anahtar çizelgesi (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Anahtar çizelgesi, aşamalar arası sır karışıklığının derleme zamanında reddedilmesi için her aşama için ayrı türlere sahip doğrusal bir HKDF zinciridir:

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`, `HandshakeSecret`, `MasterSecret` ve `TrafficSecret` türleri `core.net.tls13.keyschedule.schedule` içinde yer alır ve hem `HashKind.Sha256` hem de `HashKind.Sha384` destekler.

## Protokol değişmezleri {#protocol-invariants}

Modül mimarisi, türleri ve kodekleri boyunca şu çekirdek RFC 8446 değişmezlerini zorunlu kılar:

| Değişmez | Zorunlu kılındığı yer |
| --- | --- |
| Yön başına AEAD sıra sayacı monotonik olarak artar ve `UInt64` taşmasında kapalı hata (fail-closed) verir | `core.net.tls13.record.aead` (`AeadState`) |
| Kayıt başına AEAD nonce değeri, statik 12 baytlık IV ile büyük-endian 64 bit sıra sayacının XOR sonucuna eşittir (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` benzersiz ve boştan farklıdır; `CertificateVerify` için SHA-1 ve RSA PKCS#1 v1.5 reddedilir | `core.net.tls13.sig_scheme` |
| Her `CipherSuite` temiz biçimde RFC 8446 `(AeadKind, HashKind)` çiftine eşlenir | `core.net.tls13.cipher_suite` |
| `Transcript` monotonik olarak genişler ve HelloRetryRequest üzerinde sentetik `message_hash` üzerinden yeniden tohumlanır (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Sürüm düşürme nöbetçileri (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) sürüm düşürülmüş el sıkışmaları durdurur (§4.1.3) | `core.net.tls13.version` ve `client_sm` |
| Dönen iki kovalı Bloom-filtresi `ReplayCache`, tam tazelik penceresini ek süre örtüşmesiyle kapsar (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| `Finished` ve PSK bağlayıcıları (binder) için sabit zamanlı MAC doğrulaması | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Gizli veri tamponu işleme"}
`SecretBytes`, `List<Byte>` türünü türlenmiş bir gizli veri taşıyıcısı olarak sarar; bırakma (drop) sırasında otomatik sıfırlama henüz derleyici tarafından üretilmediğinden, katı bellek temizleme gereksinimleri olan çağıranlar hassas tamponları bırakmadan önce açıkça üzerine yazmalıdır.
:::

## 0-RTT ve oturum sürdürme {#0-rtt-and-session-resumption}

İstemcinin `Finished` iletisini aldıktan sonra sunucu, `core.net.tls13.handshake.ticket_issuer` aracılığıyla bir veya daha fazla `NewSessionTicket` iletisi yayımlayabilir. Kurulmuş bir istemcide `recv`, en son el sıkışma sonrası olayı `last_post_handshake()` üzerinden sunar. Bu çağrı `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))` döndürdüğünde, bir sonraki el sıkışma sonrası iletiyi işlemeden veya (`last_post_handshake()` yönteminin artık sunulmadığı `TlsClient<Closed>` durumuna geçiş yapan) `close()` çağrısı yapmadan önce biletin sahipliğini alın.

`TlsClient.new(config)` her zaman yeni bir 1-RTT el sıkışması başlatır; kaydedilmiş bir bilet sunan ve erken uygulama verisi gönderen herkese açık bir sürdürülmüş istemci yapıcısı henüz `TlsClient` üzerinde sunulmamaktadır. Sunucu tarafı PSK doğrulaması (`core.net.tls13.handshake.resume_verify.verify_offered_psks`) ve 0-RTT tekrar oynatma koruması (`ReplayCache` dönen Bloom filtreleri ve tek kullanımlık bilet izleme) sans-I/O bileşenleri olarak mevcuttur.

## El sıkışma sonrası kimlik doğrulama ve kTLS yük boşaltma {#post-handshake-authentication-ktls-offload}

- **El sıkışma sonrası kimlik doğrulama (RFC 8446 §4.6.2):** `core.net.tls13.handshake.extension`, `Extension.PostHandshakeAuthExt` tel eklentisini (ID 49) modeller ve `core.net.tls13.handshake.messages`, `CertificateRequest` (tür 13) kodlar/çözer. Otomatik el sıkışma sonrası istemci yeniden kimlik doğrulaması `TlsClient`/`TlsServer` içine bağlanmamıştır.
- **Çekirdek TLS (kTLS) yük boşaltma:** kTLS, `core.net.tls13.record` içinde değil, akış sarmalayıcısı [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/tr/docs/stdlib/net#tls-transport) üzerinde sunulur. Bir Linux soketi üzerinde TLS 1.3 el sıkışması tamamlandığında `enable_ktls`, anlaşılan trafik anahtarlarını çekirdek soketine yükler; böylece el sıkışma, anahtar güncelleme ve uyarı mantığını Verum'da tutarken sonraki okumalar ve yazmalar AEAD işlemini çekirdeğe devreder.

## Derinlemesine sayfalar {#deep-dive-pages}

- [El sıkışma durum makinesi (RFC 8446 §4)](/tr/docs/stdlib/net/tls/handshake) — `ClientSm` / `ServerSm` ilerleyişi, el sıkışma iletileri, döküm katlama, HRR yeniden tohumlama, `Finished` MAC, `CertificateVerify` ve sürdürme bileti doğrulaması.
- [Eklentiler (RFC 8446 §4.2)](/tr/docs/stdlib/net/tls/extensions) — tel yerleşimi, taşıyıcı bağlamları, GREASE, PSK, erken veri ve QUIC aktarım parametreleriyle eklenti kataloğu.
- [Anahtar çizelgesi (RFC 8446 §7)](/tr/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, erken/el sıkışma/ana türetme, trafik anahtarları ve `KeyUpdate` döndürmesi.
- [Kayıt katmanı (RFC 8446 §5)](/tr/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, iç düz metin dolgusu, `AeadState` mühürleme/açma, nonce oluşturma ve `HandshakeReassembler`.

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.net.tls13` (şemsiye) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` ve `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## Ayrıca bakınız {#see-also}

- [`core.net.tls`](/tr/docs/stdlib/net#tls-transport) — üst düzey `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` ve `enable_ktls`.
- [`core.net.quic`](/tr/docs/stdlib/net/quic/) — QUIC, `CRYPTO` çerçeveleri içinde `core.net.tls13.handshake` taşır.
- [`core.net.h3`](/tr/docs/stdlib/net/http3/) — QUIC üzerine katmanlandırılmış ALPN müzakereli HTTP/3.
- [`core.security`](/tr/docs/stdlib/security/overview) — X.509 `TrustStore.verify`, AEAD'ler, eğriler ve HKDF ilkelleri.
