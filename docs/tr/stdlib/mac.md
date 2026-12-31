---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Anahtarlı ileti doğrulama kodları — HMAC-SHA-{256, 384, 512, 1} ve Poly1305 tek kullanımlık doğrulayıcı."
status: partial
status_detail: "Saf Verum HMAC ve Poly1305 uygulamaları. core-tests/mac/hmac ve core-tests/mac/poly1305 içindeki yorumlayıcı uyumluluk paketleri RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), akışlı parça eşliğini, uzun anahtar ön-özetlemeyi ve sabit zamanlı verify pozitif/negatif denetimlerini doğrular; yerel AOT eşliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/tr/docs/stdlib/mac"
---

# `core.mac` — ileti doğrulama kodları (anahtarlı) {#core-mac-message-authentication-codes-keyed}

**Halka 1.5 (`byte-primitive`) — Saf Verum anahtarlı ileti doğrulama kodları**

Bir **İleti Doğrulama Kodu (MAC)**, paylaşılan gizli bir anahtardan ve bir
iletiden sabit boyutlu bir etiket hesaplayarak hem **özgünlüğü** (anahtar
sahibi tarafından oluşturulduğunu) hem de **bütünlüğü** (aktarım sırasında
değiştirilmediğini) kanıtlar.

| İlkel | Sır var mı? | Herkese açık doğrulayıcı? | Tipik kullanım |
|---|---|---|---|
| Özet (`core.hash.crypto`) | Yok | Herkes | İçerik kimliği, taahhütler |
| MAC (`core.mac`) | Paylaşılan anahtar | Yalnızca anahtar sahipleri | Çerezler, API belirteçleri, HKDF/PBKDF2, AEAD etiketleri |
| İmza (`core.security.ecc`, `core.security.sig`) | Özel imzalama anahtarı | Açık anahtara sahip herkes | Sertifikalar, sürüm imzalama, JWT RS/EdDSA |

`core.mac` içinde iki MAC ailesi sunulur:

- **[HMAC](#hmac)** (`core.mac.hmac`) — SHA-256, SHA-384, SHA-512 ve eski SHA-1
  üzerinde genel amaçlı anahtarlı özet. Herhangi bir anahtar uzunluğuyla çalışır
  ve iletiler boyunca yeniden kullanılabilir. Varsayılan olarak **HMAC-SHA-256** seçin.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — `ChaCha20Poly1305` içinde
  kullanılan hızlı 16 baytlık **tek kullanımlık** doğrulayıcı. Bir Poly1305
  anahtarı asla birden fazla iletiyi doğrulamamalıdır.

## Bir MAC ilkeli seçme {#choosing-a-mac-primitive}

| Gereksinim | API | Etiket boyutu | Anahtar disiplini |
|---|---|---|---|
| Genel amaçlı ileti doğrulama (çerezler, web kancaları, API belirteçleri, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` bayt | Herhangi bir uzunlukta yeniden kullanılabilir paylaşılan anahtar (varsayılan seçim) |
| Tek bir uzun ömürlü anahtar altında yüksek sıklıkta imzalama/doğrulama | `PreparedHmacSha256` | `32` bayt | İç/dış dolgu bloklarını bir kez önceden emer; değeri gizli materyal olarak değerlendirin |
| Geniş çıktılı MAC veya TLS 1.3 / JWT HS384 ve HS512 birlikte çalışabilirliği | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` bayt | Yeniden kullanılabilir paylaşılan anahtar; SHA-512 blok boyutu `128` bayttır |
| Eski protokol uyumluluğu (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` bayt | Yalnızca eski tel biçimi birlikte çalışabilirliği içindir; yeni protokoller için `hmac_sha256` tercih edin |
| Özel AEAD veya garantili tek kullanımlık doğrulayıcı | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` bayt | **Kesinlikle tek kullanımlık** 32 baytlık anahtar — bir anahtarı yeniden kullanmak özgünlüğü bozar |
| Birlikte gizlilik ve bütünlük (doğrulanmış şifreleme) | [`core.security.aead`](/tr/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` bayt | İleti başına nonce + etiket türetimini otomatik olarak yönetir |

---

## HMAC {#hmac}

`core.mac.hmac`, saf Verum içinde [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
standardını uygular:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

Çift özet yapısı, Merkle–Damgård özetleri üzerinde yalın `H(key || message)`
şemalarını kıran uzunluk uzatma saldırılarına karşı dirençlidir.

### API yüzeyi {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Tür / İşlev | Çıktı boyutu | Yöntemler / İmza | Tipik kullanım |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | Varsayılan MAC, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Tek anahtar altında yinelenen MAC'ler ve sabit zamanlı doğrulama için önceden emilmiş iç/dış dolgular |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, geniş çıktılı anahtar türetme |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Eski protokol uyumluluğu (RFC 4226 HOTP, RFC 6238 TOTP) |

Tüm `.verify(...)` yöntemleri ve `verify_hmac_*` serbest işlevleri doğrudan [`core.subtle.constant_time.constant_time_eq`](/tr/docs/stdlib/subtle) işlevine devreder; böylece çağıranlar asla erken çıkışlı `==` karşılaştırmalarına düşmez.

### `PreparedHmacSha256` ile anahtar yeniden kullanımı {#key-reuse-with-preparedhmacsha256}

Birçok ileti aynı anahtarı paylaştığında `PreparedHmacSha256.new(key)`,
anahtarlanmış iç ve dış dolguları bir kez emer ve her `mac(data)` çağrısında bu
durumları çatallar; böylece yinelenen anahtar dolgulama ve başlangıç bloğu
sıkıştırmasından kaçınır. Bir `PreparedHmacSha256` değerini gizli anahtar
materyali olarak değerlendirin. Dizi döndüren kripto çağrılarının yerel AOT
yürütmesi, [yerel dizi depolama sınırları](/tr/docs/architecture/codegen#storage-of-array-call-results)
uyarınca ayrı doğrulama gerektirir.

### Hızlı başlangıç — bir çerezi imzalama ve doğrulama {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Her zaman constant_time_eq kullanın, asla `==` kullanmayın.
    constant_time_eq(&expected, tag)
}

fn main() {
    // Üretimde 32 baytlık anahtarı gizli anahtar yöneticinizden yükleyin.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Akışlı — büyük iletiler {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` ve eski protokol uyumluluğu {#hmacsha1-and-legacy-interop}

SHA-1 sayısal imzalarda çakışma direnci açısından kırılmış olsa da RFC 6151,
HMAC'nin anahtarlı yapısının aynı biçimde çökmediğini belirtir. `HmacSha1` ve
`hmac_sha1`, HMAC-SHA-1'i zorunlu kılan protokoller (özellikle RFC 4226 HOTP
ve RFC 6238 TOTP varsayılanları) için mevcuttur. Tüm yeni protokoller için
`hmac_sha256` tercih edin.

### Referans test vektörleri (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

20 kez tekrarlanan `key = 0x0b` ve `data = b"Hi There"` için:

| Algoritma | Beklenen etiket (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Güvenlik değerlendirmeleri {#security-considerations}

- **Sabit zamanlı doğrulama zorunludur.** Etiketleri [`core.subtle.constant_time.constant_time_eq`](/tr/docs/stdlib/subtle) ile karşılaştırın, asla `==` kullanmayın.
- **Anahtar boyutlandırma.** RFC 2104, en az özet çıktısı `L` kadar uzun anahtarlar önerir. Blok boyutundan (SHA-1/SHA-256 için `64` B, SHA-384/SHA-512 için `128` B) uzun anahtarlar önceden `L` bayta özetlenir.
- **Ayrıştırmadan önce doğrulayın.** Karmaşık gövde ayrıştırıcılarını çalıştırmadan önce kablo çerçevelerini doğrulayın.
- **Anahtarları alana göre ayırın.** Tek bir anahtarı bağlamlar arasında yeniden kullanmak yerine HKDF aracılığıyla protokol başına ayrı HMAC anahtarları türetin.

---

## Poly1305 {#poly1305}

`core.mac.poly1305`, [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5)
standardını — GF(2^130 − 5) içinde 32 baytlık bir anahtardan 16 baytlık bir
etiket üreten Wegman–Carter **tek kullanımlık** doğrulayıcısını — uygular.

:::caution{title="Tek kullanımlık anahtar değişmezi — bir Poly1305 anahtarını asla yeniden kullanmayın"}
Aynı 32 baytlık Poly1305 anahtarı altında iki farklı iletiyi doğrulamak
gizli `r` parametresini sızdırır ve keyfi etiket sahteciliğini mümkün kılar.
Uygulama kodu neredeyse her zaman ileti başına `ChaCha20(key, counter = 0, nonce)`
üzerinden yeni bir tek kullanımlık anahtar türeten
[`core.security.aead.chacha20_poly1305`](/tr/docs/stdlib/security/aead#chacha20-poly1305)
yapısını kullanmalıdır. `Poly1305`'i yalnızca tek kullanımlığı garanti edilmiş
bir anahtar sağlayan özel bir AEAD veya protokol oluştururken doğrudan kullanın.
:::

### API yüzeyi {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Akışlı
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// Tek seferlik
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Hızlı örnek {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Algoritma ve uygulama notları {#algorithm-and-implementation-notes}

1. 32 baytlık tek kullanımlık anahtarı `r = key[0..16]` (alt 16 bayt) ve `s = key[16..32]` (üst 16 bayt) olarak bölün.
2. `Poly1305.new` `r` değerini otomatik olarak kırpar (3, 7, 11, 15. baytların en üst 4 bitini ve 4, 8, 12. baytların en alt 2 bitini temizler).
3. Her 16 baytlık blok, `UInt64` ara çarpımları ve modulo 2^130 − 5 tembel elde yayılımıyla beş adet 26 bitlik `UInt32` uzuv üzerinde biriktirilir.
4. Son indirgeme, `s` değerini modulo 2^128 ekleyip küçük sonlu (little-endian) serileştirmeden önce dalsız elde maskelemesi kullanır.

`core.mac.poly1305` C FFI veya ayrı donanım hızlandırma özellik bayrakları
olmadan tamamen saf Verum içinde yürütülür.

### Referans test vektörü (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Dosya düzeni {#file-layout}

| Dosya | Görev |
|---|---|
| `core/mac/mod.vr` | `hmac` ve `poly1305` modüllerini dışa aktaran şemsiye modül |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1` ve tek seferlik işlevler |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag` ve `poly1305_mac` |

## Ayrıca bkz. {#see-also}

- [`core.hash`](/tr/docs/stdlib/hash) — alttaki SHA-2 ve eski SHA-1 özetleri
- [`core.security.kdf`](/tr/docs/stdlib/security/kdf) — HMAC üzerine kurulu HKDF ve PBKDF2
- [`core.security.aead`](/tr/docs/stdlib/security/aead) — ChaCha20-Poly1305 AEAD (Poly1305 için önerilen sarmalayıcı)
- [`core.subtle`](/tr/docs/stdlib/subtle) — zamanlama güvenli etiket karşılaştırması (`constant_time_eq`) ve sıfırlama
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
