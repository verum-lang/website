---
sidebar_position: 2
title: "TLS 1.3 el sıkışması (RFC 8446 §4)"
description: "Türlenmiş durumlu istemci ve sunucu el sıkışma durum makineleri, ileti yerleşimleri, döküm katlama ve oturum bileti doğrulaması."
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} ve şemsiye tls13 paketi yorumlayıcı altında geçer; core-tests/net/tls13/handshake/client_sm doğrulanmamış durumdadır ve yerel AOT eşliği ayrı olarak takip edilir."
locale: "tr"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/tr/docs/stdlib/net/tls/handshake"
---

# TLS 1.3 el sıkışması — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake`, bir TLS 1.3 el sıkışmasının iletilerini, kodeklerini, döküm özetini ve istemci/sunucu durum makinelerini tanımlar. İstemci, çözülen her el sıkışma iletisini `ClientSm.on_handshake` aracılığıyla tüketir ve bir `StepOutput` (veya bir `TlsError`) ile birlikte bir sonraki durumu döndürür.

## Hızlı başlangıç {#quick-start}

Oturum sürdürme için bir TLS 1.3 önceden paylaşılan anahtar (PSK) kimlik girdisi oluşturun ve doğrulayın:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Türlenmiş durum makinesi {#typed-state-machine}

Her `ClientSm` kolu, bir sonraki yasal el sıkışma iletisi için gereken tam durumu taşır:

```verum
// Every arm carries an `Sm` suffix so the sum variants do not collide
// with the underlying state record types.
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

- `ClientSm.start()`, geçici anahtar çiftlerini `LocalDhePool` içinden alır. Özel anahtar üretimi sağlayan uygulamalar `start_with_key_pool` işlevine `&mut dyn DhePool` geçirir. `DheKeyPair.from_x25519_secret`, çağıran tarafından sağlanan taze bir özel anahtardan açık yarıyı türetir.
- `ServerConfig.new`, yaprak-önce bir DER sertifika zinciri, bir `Heap<dyn CertSigner>`, bir `Heap<dyn DhePool>`, kabul edilen `NamedGroup` değerleri, ALPN tercihleri ve `CipherSuite` değerleri kabul eder. Her el sıkışma yeni bir `ServerHello.random` çeker ve yapılandırılmış havuzdan kendi geçici anahtar çiftini ister.
- `ServerSm` bir `ClientHello` tüketir, sunucu uçuşunu (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`) yayar ve bağlı bir oturuma geçmeden önce istemcinin `Finished` iletisini doğrular.

:::note{title="Dinamik CertSigner tutamaçları için yorumlayıcı notu"}
Yorumlayıcı şu anda dinamik olarak uygulanmış bir `CertSigner` nesnesine sahip olunan son tutamacı serbest bırakırken bir hata bildirmektedir.
:::

## El sıkışma ileti tablosu {#handshake-message-table}

| Tür kodu | İleti | Modül | RFC 8446 bölümü |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash` (yapay HRR özeti) | `handshake.transcript` | §4.4.1 |

Her el sıkışma iletisi ortak 4 baytlık sarmalayıcıyı kullanır:

```text
[msg_type u8] [length u24] [body ...]
```

Uzunluk ön ekli yardımcılar (`handshake.codec` içindeki `vec_u8`, `vec_u16`, `vec_u24`) çıktı arabelleğinde ön ek alanı ayırır ve eşzamanlı yazıcı kapanışı döndükten sonra uzunluğu geriye dönük doldurur; ön ek genişliğini aşan bir gövde `CodecError.Overflow` döndürür ve başarısız olan bir yazıcı halihazırda yazılmış baytları arabellekte bırakır.

### PSK teklifleri ve SNI çözümleme {#psk-offers-and-sni-resolution}

- **PSK teklifleri (`handshake.psk`)**: her kimliği `PskIdentity.new(identity, age)` (1–65.535 bayt) ile oluşturun ve teklifleri `OfferedPsks.new(identities, binders)` ile bir araya getirin. `encode_binders`, 32–255 baytlık her bağlayıcı için 1 baytlık uzunluklar yayar. Boş teklifler, 32 bayttan kısa bağlayıcılar veya eşleşmeyen sayılar `CodecError.InvalidValue` ile başarısız olur.
- **SNI çözümleme (`handshake.sni_resolver`)**: `ExactMatchResolver` yapısını `with_exact(host, identity)`, `with_wildcard(pattern, identity)` (desen `*.` ile başlamalıdır) ve `with_default(identity)` ile yapılandırın; `ServerIdentity.new(chain, signer)` aracılığıyla yaprak-önce zincirleri bir imzalayıcıyla eşleştirin. Tam ana bilgisayar adları tek etiketli joker karakterlerden, onlar da varsayılandan önceliklidir; eşleşmeyen veya eksik adlar `SniResolveError.NoMatch` ya da `SniResolveError.NoSniProvided` üretir.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // middlebox compatibility (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

`ClientSm` tarafından doldurulan ve `ServerHello` üzerinde doğrulanan ara kutu uyumluluğu gereksinimleri (`encode_client_hello` alanları sağlandığı biçimde yazar):

- `legacy_version` her zaman `0x0303` değerindedir; TLS 1.3 (`0x0304`), `supported_versions` eklentisinde müzakere edilir.
- `legacy_compression_methods` her zaman `[0x00]` değerindedir.
- `legacy_session_id`, sunucu tarafından `legacy_session_id_echo` içinde geri yansıtılır.

## `ServerHello`, `HelloRetryRequest` ve sürüm düşürme nöbetçileri {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` ve `HelloRetryRequest` aynı tel yerleşimini paylaşır. Bir sunucu, `ServerHello.random` alanını `"HelloRetryRequest"` dizgesinin sabit 32 baytlık SHA-256 özetine (RFC 8446 §4.1.3) ayarlayarak yeniden deneme sinyali verir:

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Bir HRR ile normal bir `ServerHello` iletisini ayırt etmek için `is_hello_retry_request(&server_hello)` kullanın.

RFC 8446 §4.1.3 uyarınca, TLS 1.2 veya 1.1 müzakere eden TLS 1.3 yetenekli bir sunucu `ServerHello.random` sonuna 8 baytlık bir nöbetçi yerleştirir:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` her iki nöbetçiyi de algılar ve `TlsError.ProtocolVersion` ile durdurur.

## Döküm özeti (§4.4.1) {#transcript-hash-4-4-1}

`Transcript`, `ClientHello1` iletisinden itibaren her el sıkışma iletisi baytını biriktirir. `Transcript.snapshot()`, çalışan özetleyiciyi değiştirmeden `HashKind.Sha256` için 32 baytlık veya `HashKind.Sha384` için 48 baytlık sahip olunan bir `List<Byte>` döndürür. `HelloRetryRequest` durumunda `Transcript.reseed_for_hrr()`, çalışan özetleyiciyi yapay `message_hash` çerçevelemesiyle tohumlanmış yeni bir örnekle değiştirir:

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## `Finished` MAC (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key`, yazıcının el sıkışma trafik sırrıdır (`client_handshake_traffic_secret` veya `server_handshake_traffic_secret`). Her iki durum makinesi de tam özet uzunluğunu doğrular ve `verify_data` değerini sabit zamanda karşılaştırır. İstemcinin `Finished` iletisini doğruladıktan sonra `ServerSm`, müzakere edilen oturumu tamamlama çıktısıyla paylaşır; böylece uygulama trafik sırları durum makinesi serbest bırakıldıktan sonra da kullanılabilir kalır.

## `Certificate` ve `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

Bir sunucu `Certificate` iletisi işlendikten sonra `WaitCertVerify.received_certificate()` ayrıştırılmış yaprak sertifikayı ödünç alır ve `received_chain_der()` ham DER girdilerini tel sırasıyla ödünç alır. `CertificateVerify`, güven zinciri/ana bilgisayar adı doğrulaması ve `Finished` başarılı olana kadar eş kimlik doğrulaması tamamlanmış sayılmaz; `StepOutput.is_connected()` el sıkışmanın ne zaman tamamlandığını bildirir.

Bir sunucu zincirini kodlamak için yaprak-önce DER girdilerini `CertificateMessage.server_chain` işlevine geçirin; bu işlev boş bir istek bağlamı ve boş girdi başına eklentiler yayar.

`CertificateVerify` şunu imzalar:

```text
64 * 0x20 (ASCII space)
|| context_string
|| 0x00
|| Transcript-Hash(up to and including Certificate)
```

Bağlam dizgeleri `"TLS 1.3, server CertificateVerify"` (sunucudan istemciye) ve `"TLS 1.3, client CertificateVerify"` (istemciden sunucuya) şeklindedir. RFC 8446 §4.4.3 uyarınca `CertificateVerify` içinde SHA-1 ve RSA PKCS#1 v1.5 yasaktır; `SignatureScheme.is_valid_for_certificate_verify()` bu kuralı zorunlu kılar.

## Tam 1-RTT uçuşu {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [grease extensions]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [optional ChangeCipherSpec middlebox compatibility]
-> Finished
-> (application data)

<- NewSessionTicket * N
```

## El sıkışma sonrası iletiler ve bilet sürdürme {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: uygulama trafik anahtarlarını `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)` aracılığıyla döndürür.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` son argüman olarak işaretsiz bir Unix zaman damgası (saniye) alır; taze işletim sistemi entropisi kullanarak (entropi hatasında kapalı başarısız olarak) şifrelenmiş bilet içinde ömür, yaş maskesi, üretim zamanı ve erken veri sınırının kimliğini doğrular ve `lifetime_seconds > 604_800` (7 gün) değerlerini `IssueError.Ticket(TicketError.MalformedTicket)` ile reddeder (`0` ömrü sürdürmeyi devre dışı bırakır).
- **İstemci sürdürme durumu (`handshake.resumption`)**: `client_session_from_nst` yerel monoton alım zamanını kaydeden bir `ClientSession` oluşturur; `offer_identity(now)` opak kimliği ve gizlenmiş bilet yaşını hesaplar.
- **Sunucu PSK doğrulaması (`handshake.resume_verify`)**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` `Result<ResumedSession, ResumeVerifyError>` döndürerek `selected_identity()` (0 tabanlı dizin) ve `early_data_limit()` sunar. 10 saniyeyi aşan yaş sapması, sıfır erken veri sınırıyla 1-RTT sürdürmeye izin verir; yalnızca `0` dizinli kimlik erken veri alabilir ve sunucular yine de yeniden oynatma korumasını (`core.net.tls13.handshake.zero_rtt_antireplay`) zorunlu kılmalıdır. Bağlayıcı uyuşmazlıkları `ResumeVerifyError.BinderMismatch` ile başarısız olur; süresi dolmuş, gelecek tarihli veya eski kimliği doğrulanmamış biletler atlanır.

## Ayrıca bkz. {#see-also}

- [`core.net.tls13` genel bakış](/tr/docs/stdlib/net/tls/) — modül haritası ve uyumluluk tablosu.
- [Eklentiler (RFC 8446 §4.2)](/tr/docs/stdlib/net/tls/extensions) — taşıyıcı bağlamlar ve tel biçimleri.
- [Anahtar çizelgesi (RFC 8446 §7)](/tr/docs/stdlib/net/tls/keyschedule) — gizli anahtar türetme zinciri.
- [Kayıt katmanı (RFC 8446 §5)](/tr/docs/stdlib/net/tls/record-layer) — AEAD çerçeveleme ve `HandshakeReassembler`.
