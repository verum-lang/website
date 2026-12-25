---
sidebar_position: 2
title: "TLS 1.3 el sıkışması (RFC 8446 §4)"
description: "Türlenmiş durumlu istemci ve sunucu el sıkışma durum makineleri, ileti yerleşimleri ve döküm katlama."
locale: "tr"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/tr/docs/stdlib/net/tls/handshake"
---

# TLS 1.3 el sıkışması — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake`, bir TLS 1.3 el sıkışmasının iletilerini ve
durumlarını tanımlar. İstemci, çözülen her el sıkışma iletisini
`ClientSm.on_handshake` aracılığıyla tüketir ve bir sonraki durumu veya bir TLS
hatasını döndürür.

## Türlenmiş durum makinesi {#typed-state-machine}

İstemci durumu, bir sonraki ileti için gereken veriyi taşır.

```verum
// Her kol bir `Sm` son eki taşır — yalın adlar durum kayıt
// türleridir ve toplam türünün kolları bunlarla çakışmamalıdır.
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

`ClientSm.start()`, geçici anahtar çiftlerini `LocalDhePool` içinden alır.
Kendi geçici anahtar kaynağına sahip bir uygulama `start_with_key_pool`
işlevine bir `DhePool` geçirebilir. `DheKeyPair.from_x25519_secret`, çağırıcı
tarafından sağlanan yeni bir özel anahtardan açık yarıyı türetir. İstemci her
açık paylaşımı gönderir ve eşleşen özel yarıyı `ServerHello` için saklar.
X25519 seçildiğinde, QUIC istemcisi TLS `ClientHello` iletisini, onun 32
baytlık rastgele değerini ve 32 baytlık X25519 açık paylaşımını içeren bir
Initial uçuşu yayabilir. Bu yol yorumlayıcıda kaynak koddan ve serileştirilmiş
bayt kodundan çalışır.

`ServerConfig.new`, önce yaprak sertifika olacak şekilde bir DER sertifika
zinciri, bir `Heap<dyn CertSigner>`, bir `Heap<dyn DhePool>`, kabul edilen
grupları, ALPN tercihlerini ve şifreleme paketlerini alır. Her sunucu el
sıkışması yeni bir `ServerHello.random` çeker. Paylaşılan bir ilkeyi kullanan
bağlantılar aynı imzalayıcıyı kullanır ve kendi geçici anahtar çiftleri için
yapılandırılmış havuzdan istekte bulunur. Havuz üzerindeki kilit yalnızca bu
isteği kapsar.

`ServerSm` bir `ClientHello` bekler, kendi uçuşunu üretir ve bağlı bir oturum
bildirmeden önce istemci `Finished` iletisini doğrular.

## El sıkışma ileti tablosu {#handshake-message-table}

| Tür kodu | İleti | Modül | KAT |
|:---------:|---------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | aynı | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | aynı | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | aynı | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | aynı | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | aynı | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | aynı | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | aynı | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | aynı | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | aynı | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (yapay, §4.4.1) | aynı | [`derive_secret_label_bytes`](#references) |

Her ileti ortak 4 baytlık bir sarmalayıcı ile kodlanır:

```
[msg_type u8] [length u24] [body ...]
```

Kodlama → çözme gidiş-dönüşü, yayılan tüm 10 varyant için
[`handshake_roundtrip`](#references) içinde sınanır.

Kodlayıcı çıktıda uzunluk için yer ayırır ve gövde başarılı olduktan sonra
burayı doldurur. Başarısız olan bir yazıcı, halihazırda eklediği baytları
korur. Ön eki için fazla büyük olan bir gövde `CodecError.Overflow` döndürür.
Genel `vec_u8`, `vec_u16` ve `vec_u24` işlevleri eşzamanlı bir yazıcı gerektirir.

Bir PSK teklifi için her kimliği `PskIdentity.new(identity, age)` ile
oluşturun, ardından kimlikleri ve karşılık gelen bağlayıcılarını
`OfferedPsks.new` işlevine geçirin. Her iki yapıcı da
`Result<..., CodecError>` döndürür. Bir kimlik 1–65.535 bayt içerir.
`encode_binders`, 32–255 baytlık her bağlayıcı için bir bayt uzunluk yazar.
Boş bir teklif, 32 bayttan kısa bir bağlayıcı veya farklı sayıda kimlik ve
bağlayıcı `CodecError.InvalidValue` ile reddedilir.

`core.net.tls13.handshake.sni_resolver` içinden `ExactMatchResolver` yapısını
`with_exact(host, identity)`, `with_wildcard(pattern, identity)` ve
`with_default(identity)` ile yapılandırın. Her yöntem yapılandırılmış
çözümleyiciyi döndürür; joker karakter deseni `*.` ile başlamalıdır, aksi halde
`with_wildcard` çözümleyiciyi değiştirmeden bırakır.
`ServerIdentity.new(chain, signer)` önce yaprak sertifikalı zinciri ve imzalama
arka ucunu bir arada tutar. Tam ana bilgisayar adı, boş olmayan tek bir
etiketi eşleyen joker karakterden önce gelir. Varsayılan girdi, eşleşmeyen
veya eksik adları kapsar. Eşleşen girdisi veya varsayılanı olmayan bir
çözümleyici `SniResolveError.NoMatch` ya da `SniResolveError.NoSniProvided`
döndürür.

Yorumlayıcı şu anda dinamik olarak uygulanmış bir `CertSigner` nesnesine
sahip olunan son tutamacı serbest bıraktığında bir hata bildirmektedir.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← ara kutu uyumluluğu (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Kodlayıcıya yerleştirilmiş ara kutu geçiş incelikleri:

- `legacy_version` her zaman `0x0303` değerindedir; gerçek sürüm
  `supported_versions` eklentisine gider.
- `legacy_compression_methods` her zaman `[0x00]` değerindedir.
- `legacy_session_id`, sunucu tarafından `legacy_session_id_echo` içinde geri
  yansıtılır; 32 baytlık bir değer tipiktir.

## ServerHello ve HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello ve HRR aynı tel biçimini paylaşır. Sunucu, `random` alanını
`"HelloRetryRequest"` dizgesinin sabit 32 baytlık SHA-256 özetine (RFC 8446
§4.1.3) ayarlayarak "yeniden deneme istendi" sinyali verir:

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

İstemci algılaması: alınan rastgele değeri `HRR_RANDOM` ile bayt düzeyinde
karşılaştırma. Sunucular bu tam değeri yaymak ZORUNDADIR; bkz.
[`hrr_random_sentinel`](#references).

## Sürüm düşürme nöbetçisi (§4.1.3) {#downgrade-sentinel-4-1-3}

TLS 1.2 müzakere etmeye zorlanan TLS 1.3 yetenekli bir sunucu,
`ServerHello.random` alanının son 8 baytını bir nöbetçiye ayarlamalıdır:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

1.3 farkındalığına sahip bir istemci, bir 1.2 ServerHello içinde her iki
nöbetçiyi de algılar ve `TlsError.ProtocolVersion` ile durdurur. Bkz.
[`version_codepoints`](#references).

## Döküm özeti (§4.4.1) {#transcript-hash-4-4-1}

Tek bir çalışan özet, `ClientHello1`’den geçerli noktaya kadar her el sıkışma
iletisi baytını biriktirir. `Transcript.snapshot()`, SHA-256 için 32 baytlık
veya SHA-384 için 48 baytlık sahip olunan bir `List<Byte>` döndürür.
Şifreleme paketinin `HashKind` türü `Clone` uygular. Seçiciyi klonlamak,
algoritmayı dökümde ve anahtar takviminde kullanım için korur. Çağırıcılar,
döküm daha fazla ileti kabul ederken bir anlık görüntüyü saklayabilir veya
değiştirebilir. HelloRetryRequest, dökümü yapay bir `message_hash` kaydıyla
yeniden tohumlar.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()`, etkin özetleyiciyi yenisiyle değiştirir ve 4
baytlık ön eki + `Hash(CH1)` değerini besler. Bkz.
[`transcript_surface`](#references).

## Finished MAC (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key`, geçerli aşamadaki *yazıcının* trafik gizli anahtarıdır
(istemcinin Finished iletisi için `client_handshake_traffic_secret`,
sunucununki için `server_handshake_traffic_secret`). Finished el sıkışma
iletisinin gövdesi, standart 4 baytlık el sıkışma sarmalayıcısının ötesinde
hiçbir çerçeveleme olmaksızın tam olarak `verify_data` değeridir.

Her iki el sıkışma durum makinesi de MAC’in müzakere edilen özet uzunluğuna
sahip olduğunu denetler ve baytlarını sabit zamanda karşılaştırır. Geçerli bir
istemci Finished iletisinin ardından, sunucu durum makinesi ve onun tamamlama
çıktısı müzakere edilen oturumu paylaşır. Çıktı, durum makinesi serbest
bırakıldıktan sonra da istemci ve sunucu uygulama trafik gizli anahtarlarını
korur.

Bkz. [`finished_mac`](#references) ve [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

Bir sunucu `Certificate` iletisinden sonra
`WaitCertVerify.received_certificate()` ayrıştırılan yaprağı ödünç alır ve
`received_chain_der()` özgün DER girdilerini tel sırasıyla ödünç alır. Bu
aşamada eş bu baytları sunmuştur. Eşin kimliğini doğrulamak yine de
`CertificateVerify`, güven zinciri ve ana bilgisayar adı denetimleri ile
`Finished` doğrulamasını gerektirir. `StepOutput.is_connected()`, bir adımın
kurulmuş bir bağlantı üretip üretmediğini bildirir.

Bir sunucu `Certificate` iletisini kodlamak için DER girdilerini amaçlanan
sıralarıyla `CertificateMessage.server_chain` işlevine geçirin. Kodlayıcı boş
bir istek bağlamı ve boş girdi başına eklenti listeleri yayar.

İmza şunların üzerinden hesaplanır:

```
64 × 0x20 (boşluk dolgusu)
|| context_string
|| 0x00
|| Transcript-Hash(Certificate dahil olmak üzere buraya kadar)
```

Bağlam dizgeleri:

- `"TLS 1.3, server CertificateVerify"` (sunucu → istemci)
- `"TLS 1.3, client CertificateVerify"` (istemci → sunucu, mTLS)

`CertificateVerify` iletisi şunu taşır:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3, `CertificateVerify` için SHA-1 ve PKCS#1 v1.5 kullanımını
yasaklar; yalnızca RSA-PSS, ECDSA-SHA2 ve Ed25519/Ed448 şemaları uygundur.
`SignatureScheme.is_valid_for_certificate_verify()` bunu zorunlu kılar.

## ClientHello → Finished gidiş-dönüşü {#clienthello-finished-round-trip}

Tam 1-RTT uçuşu (HRR yok, sürdürme yok):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [grease eklentileri]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [diğerleri]
← Certificate
← CertificateVerify
← Finished

→ [isteğe bağlı ChangeCipherSpec ara kutu kuklası]
→ Finished
→ (uygulama verisi)

← NewSessionTicket × N   (sunucu bunları geciktirebilir)
```

RFC 8448 Ek A bu akış için bayt düzeyinde tam dökümü sabitler — bkz.
[`rfc8448_simple_1rtt`](#references). Ek B sürdürülen / 0-RTT varyantını; Ek
C ise HRR varyantını kapsar.

## El sıkışma sonrası {#post-handshake}

- **KeyUpdate (§4.6.3):** anahtar döndürme isteği; eş kendi `KeyUpdate`
  iletisiyle yanıt VERMELİDİR. Her iki taraf da
  `HKDF-Expand-Label(current, "traffic upd", "", len)` aracılığıyla yeni nesil
  trafik gizli anahtarları türetir. V2 teoremi monotonluk yükümlülüğünü
  yerine getirir (bkz. [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1):** sunucu, ana gizli anahtara bağlı oturum
  sürdürme malzemesi üretir; 0-RTT için `max_early_data_size` değerini bildiren
  `early_data` eklentisi taşıyabilir.
- **CertificateRequest (§4.6.2):** el sıkışma sonrası karşılıklı kimlik
  doğrulama — istemcinin `post_handshake_auth` eklentisi `ClientHello`
  zamanında bunu etkinleştirir.

`core.net.tls13.handshake.ticket_issuer` içindeki
`issue_post_handshake_ticket` ve `issue_post_handshake_tickets` işlevleri son
argüman olarak saniye cinsinden işaretsiz bir Unix zaman damgası alır. Sunucu
bu zaman damgasını şifrelenmiş biletin içinde saklar. Her bilet, yaş
gizleyicisi ve tek kullanımlık sayısı (nonce) için taze işletim sistemi
rastgeleliği kullanır. Bir işletim sistemi entropi hatasında bilet döndürülmeden
önce üretim durur. İstemci, bir oturum oluşturduğunda yerel alım zamanını
monoton bir `Instant` ile kaydeder.

`client_session_from_nst`, alınan `NewSessionTicket` üzerinden bir istemci
oturumu oluşturur. Opak kimliğini ve geçerli maskelenmiş yaşını üretmek için o
oturumda `offer_identity(now)` çağrısı yapın. Bilet üreticisi; ömrü, yaş
maskesini, üretim zamanını ve erken veri sınırını şifrelenmiş bilette doğrular.
En uzun ömür yedi gündür. Sıfır ömür sürdürmeyi devre dışı bırakır.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` işlevi
`Result<ResumedSession, ResumeVerifyError>` döndürür; burada
`selected_identity()` 0 tabanlı seçilen kimlik dizinini ve
`early_data_limit()` erken veri bayt sınırını verir. On saniyeden büyük bir yaş
farkı, sıfır erken veri sınırıyla 1-RTT sürdürmeye izin verir. Yalnızca ilk
sunulan kimlik erken veri alabilir. Sunucu, 0-RTT kabul etmeden önce yine de
kendi dağıtımının yeniden oynatma korumasına gereksinim duyar. Seçilen bir
biletteki uyumsuz bağlayıcı, el sıkışmayı `ResumeVerifyError.BinderMismatch` ile
başarısızlığa uğratır. Doğrulayıcı süresi dolmuş biletleri, gelecek üretim
zamanlarını ve kimliği doğrulanmış ömür taşımayan eski bilet biçimlerini atlar.

## Başvurular {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
