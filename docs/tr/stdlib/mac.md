---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Anahtarlı ileti doğrulama kodları — HMAC-SHA-2 ailesi ve Poly1305 tek kullanımlık doğrulayıcı."
status: unverified
locale: "tr"
canonicalId: "stdlib/mac"
canonicalSha256: "1757ccaef6154c97"
slug: "/tr/docs/stdlib/mac"
---

# `core.mac` — ileti doğrulama kodları (anahtarlı) {#core-mac-message-authentication-codes-keyed}

## MAC nedir ve neden gereklidir? {#what-is-a-mac-and-why-do-we-need-one}

**İleti Doğrulama Kodu** (MAC), şu iki girdiden hesaplanan sabit boyutlu
bir etikettir:

- bir **ileti** (herhangi bir bayt dizisi) ve
- bir **gizli anahtar** (gönderici ile alıcı arasında paylaşılan).

Bu etiket, aynı anahtara sahip olan tarafa iki şeyi kanıtlar:

1. **Kimlik doğrulama (Özgünlük)** — ileti gerçekten anahtara sahip birinden gelmiştir.
2. **Bütünlük** — ileti aktarım sırasında değiştirilmemiştir.

MAC olmadan, ağ üzerindeki baytları değiştirebilen bir saldırgan sahte
iletiler üretebilir veya mevcut iletileri tahrif edebilir. TLS, QUIC, HTTP
çerezleri, API belirteçleri, yazılım güncellemeleri — bunların tümü arka
planda MAC'lere dayanır.

### MAC, özet (hash) ve imza karşılaştırması {#mac-vs-hash-vs-signature}

Yeni başlayanlar bunları sıklıkla karıştırır. Aradaki fark önemlidir:

| Şema | Gizli anahtar? | Herkese açık doğrulayıcı? | Kullanım |
|---|---|---|---|
| Özet / Hash (SHA-256) | Anahtar yok | Herkes hesaplayabilir | Sağlama toplamları, dosya kimliği |
| MAC (HMAC) | Paylaşılan gizli anahtar | Yalnızca anahtar sahipleri | TLS kayıt bütünlüğü, çerezler |
| İmza (Ed25519) | Özel anahtar (imzalayan), açık anahtar (doğrulayan) | Açık anahtara sahip herkes | Sertifika imzaları, yazılım imzalama |

**Her iki** taraf da bir gizli anahtarı paylaşıyorsa MAC kullanın. Etiketleri
**yalnızca imzalayanın** üretebilmesi gerekiyorsa imza kullanın.

### Burada sunulan iki MAC {#two-macs-ship-here}

Verum'un standart kütüphanesi, her biri farklı bir iş için en uygun olan
iki MAC sunar:

- **[HMAC](#hmac)** — genel amaçlı anahtarlı özet. SHA-2 üzerine kuruludur.
  Her boyuttaki anahtar ve ileti ile çalışır. TLS 1.3 HKDF, JWT
  HS256/384/512, çerez imzalama ve temelde her yerde kullanılır.
- **[Poly1305](#poly1305)** — **tek kullanımlık** bir doğrulayıcı.
  Son derece hızlıdır, ancak anahtar **tam olarak bir kez** kullanılabilir.
  Tam bir AEAD elde etmek için bir akış şifresiyle (ChaCha20) eşleştirin.
  `chacha20_poly1305` içinde kullanılır.

Hangisini seçeceğinizden emin değilseniz: **HMAC-SHA-256** kullanın.
Durumların %95'inde doğru yanıt budur.

---

## HMAC {#hmac}

### Anahtarı birden çok iletide yeniden kullanma {#reuse-a-key-across-messages}

Birden fazla ileti aynı anahtarı kullandığında `core.mac.hmac.PreparedHmacSha256`
bileşenini bağlayın (`mount`). `PreparedHmacSha256.new(key)`, anahtarlı iç ve dış
dolguları (inner and outer pads) bir kez emer. `mac(data)` çağrılarının her biri
bu durumu ödünç alır ve yeni bir 32 baytlık etiket döndürür. Hazırlanan durumu
gizli anahtar materyali olarak ele alın. PBKDF2-HMAC-SHA-256 ardışık turlar
için bu işlemi kullanır.

VBC (Verum bayt kodu) bilinen yanıt testi; tek bir anahtar altındaki farklı
iletilerin etiketlerini, SHA-256 bloğundan uzun bir anahtarı ve çok bloklu bir
PBKDF2 sonucunu denetler. Yerel yürütme, dizi işleme için ayrı doğrulama
gerektirir.
[Verum bilinen yanıt programı](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Yerel dizi depolaması](/tr/docs/architecture/codegen#storage-of-array-call-results).

### HMAC nedir? {#what-is-hmac}

[RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)'te tanımlanan HMAC,
herhangi bir özet fonksiyonunu (SHA-256, SHA-384, SHA-512, ...) bir MAC'e
dönüştüren bir yapıdır. Paylaşılan bir anahtarla iletileri doğrulamak için
fiili endüstri standardıdır.

Algoritma (sezgi kazandırmak amacıyla):

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

Burada `H` altta yatan özet fonksiyonudur. Farklı XOR dolgularıyla yapılan
çift özetleme, saf bir `H(key || message)` yapısını kırabilecek uzunluk
uzatma saldırılarını (length-extension attacks) engeller.

### API {#api}

Verum'un `core.mac` modülü üç akışlı HMAC türü (her SHA-2 varyantı için
bir tane) ve üç tek seferlik yardımcı fonksiyon sunar:

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### Akışlı — büyük iletiler için {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize [Byte; 48] döndürür
// HmacSha512 — finalize [Byte; 64] döndürür
```

#### Tek seferlik — küçük iletiler için kolaylık {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### Hızlı başlangıç — çerez imzalama {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// gizli anahtarlardan yüklenir, koda SABİTLENMEZ
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list`; `vec` Verum söz varlığında yer almaz
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ `==` DEĞİL, constant_time_eq kullanın. Aşağıdaki "Güvenlik" bölümüne bakın.
    constant_time_eq(&expected, tag)
}
```

### Akışlı — büyük iletiler için {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### Hangi HMAC varyantı? {#which-hmac-variant}

| Uyguladığınız protokol/yapı... | Kullanın |
|---|---|
| TLS 1.3 AES-128-GCM-SHA256 el sıkışması | HMAC-SHA-256 |
| TLS 1.3 AES-256-GCM-SHA384 el sıkışması | HMAC-SHA-384 |
| HS256 ile JWT | HMAC-SHA-256 |
| HS384 / HS512 ile JWT | HMAC-SHA-384 / -SHA-512 |
| Genel API belirteci | HMAC-SHA-256 (en kısa etiket hâlâ yeterlidir) |
| Özel protokol, gelecek payı | HMAC-SHA-512 (uzun vadeli güvenlik marjı) |

### Algoritma — uzmanlar için {#algorithm-for-professionals}

RFC 2104 §2. Verilen blok boyutu `B` (özete bağlıdır: SHA-256 için 64,
SHA-384/512 için 128) ve çıktı boyutu `L`:

```
1. If len(key) > B:   key' = H(key)         # anahtarı ön özetle
   else if len(key) < B:  key' = key || 0x00...0   # B boyutuna sıfırla doldur
   else:                 key' = key

2. ipad = 0x36...0x36 (B bayt)
   opad = 0x5C...0x5C (B bayt)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

Verum'un `HmacSha256.new` fonksiyonu `(key' XOR ipad)` değerini önceden
hesaplar ve oluşturma sırasında iç özet durumunu önceden besler; böylece
`update` çağrıları doğrudan iç sıkıştırmaya gider — düz SHA-256'ya kıyasla
bayt başına sıfır ek iş.

### Test vektörleri — RFC 4231 {#test-vectors-rfc-4231}

Üç varyantın tamamı [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231)'deki
her vektörden geçer. Örnek kontrol:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Güvenlik hususları {#security-considerations}

- **Sabit zamanlı karşılaştırma zorunludur.** Etiketleri `==` ile
  karşılaştırmak bir zamanlama yan kanalı açar — saldırgan yanıt süresini
  ölçerek etiketi bayt bayt belirleyebilir. Her zaman
  [`constant_time_eq`](/tr/docs/stdlib/subtle) kullanın.

- **Anahtar uzunluğu.** RFC 2104, ≥ L (çıktı boyutu) baytlık anahtarlar
  önerir. Daha kısa anahtarlar da çalışır ancak kaba kuvvet güvenlik marjını
  azaltır. B (blok boyutu) değerinden uzun anahtarlar önceden özetlenerek
  L bayta indirgenir.

- **HMAC ve `hash(key || msg)`.** İkincisi, uzunluk uzatma nedeniyle
  Merkle-Damgård özetleri (SHA-2) için kırıktır. Asla kendi başınıza bir
  MAC uydurmayın. HMAC kullanın.

- **Altta yatan sabit zamanlı özet.** Her üç SHA-2 varyantı da doğal
  olarak sabit zamanlıdır (girdi baytları üzerinde dallanmasızdır).
  Dolayısıyla HMAC bu özelliği devralır.

- **Algoritma çevikliği.** Alt akış protokolleri (TLS 1.3, JWT vb.) HMAC
  varyantını çalışma zamanında müzakere eder. Kodunuz müzakere edilen
  şifre paketiyle eşleşen varyantı kabul etmelidir.

### Sık yapılan hatalar {#common-mistakes}

1. **Güvenilmeyen veri üzerinde önce doğrulama yapmadan HMAC kullanmak.**
   Yük ayrıştırıcısı bozuk girdide çökerse etiket denetimi hiçbir zaman
   çalışmaz. Her zaman şu sırayı izleyin: uzunluğu ayrıştır → etiketi doğrula → gövdeyi ayrıştır.

2. **Bir anahtarı protokoller arasında yeniden kullanmak.** HMAC anahtarları
   *alan ayrımı* (domain-separated) yapılmış olmalıdır: protokol başına bir
   anahtar; gerekirse HKDF aracılığıyla bir ana anahtardan türetilir.

3. **Etiketi kısaltmak (truncation).** Bazı protokoller HMAC-SHA-256'yı
   16 bayta kısaltır ("HMAC-SHA-256-128"). Bu, güvenlik düzeyini 128 bitten
   64 bite düşürür (doğum günü sınırı). Bir belirtim açıkça gerektirmediği
   sürece kısaltma yapmayın (JWT JWS için TLS 1.3 uygundur; özel olarak
   uydurduğunuz protokol değildir).

---

## Poly1305 {#poly1305}

### Poly1305 nedir? {#what-is-poly1305}

[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)'da tanımlanan
Poly1305, bir **Wegman-Carter tek kullanımlık doğrulayıcısıdır**. 32 baytlık
bir anahtardan ve rastgele uzunlukta bir iletiden 16 baytlık bir etiket üretir
ve şu özelliklere sahiptir:

- **Çok hızlıdır** — yazılımda HMAC-SHA-256'dan ~10× daha hızlıdır.
- **Tek kullanımlıktır** — anahtar **tam olarak bir kez** kullanılmalıdır.
  Asla tekrar edilmemelidir. Bir anahtarı yeniden kullanmak, saldırganın
  iki etiketten anahtarı geri kazanmasına olanak tanır.

"Tek kullanımlık" kısıtlaması korkutucu gelebilir ancak karşılanması kolaydır:
Poly1305'i, her iletide bir `(key, nonce)` çiftinden yeni bir anahtar türeten
bir akış şifresiyle eşleştirin. ChaCha20-Poly1305 AEAD'nin yaptığı tam olarak
budur — Poly1305 anahtarı, `ChaCha20(key, counter=0, nonce)` çıktısının ilk
32 baytıdır.

### Poly1305 doğrudan ne zaman kullanılır? {#when-to-use-poly1305-directly}

Neredeyse hiçbir zaman. Bunun yerine [`chacha20_poly1305` AEAD](/tr/docs/stdlib/security/aead)
kullanın — ileti başına anahtar türetimini sizin yerinize yönetir ve kimlik
doğrulamayı şifrelemeyle birleştirir.

`Poly1305` türünün herkese açık sunulmasının nedenleri şunlardır:

- Poly1305'i farklı bir biçimde kullanan **özel bir AEAD** uyguluyor
  olabilirsiniz (örneğin iç içe bir kimlik doğrulama şemasının iç katmanı
  veya akademik araştırma için bir değişiklik).
- Geçici bir anahtarla doğrudan Poly1305 kullanan bir protokolü (örneğin
  WireGuard'ın `mac1` / `mac2` alanları) entegre ediyor olabilirsiniz.

İkisi de geçerli değilse: `chacha20_poly1305` veya HMAC'a yönelin.

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Akışlı
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// Tek seferlik
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### Hızlı örnek {#quick-example}

```verum
// ⚠ Aynı anahtarı Poly1305 ile ASLA iki kez kullanmayın!
// Gerçek kullanım: `poly_key` değerini ChaCha20(master_key, counter=0, nonce) ile türetin.
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... alıcı aynı etiketi yeniden hesaplar, constant_time_eq ile karşılaştırır ...
```

### Algoritma — uzmanlar için {#algorithm-for-professionals-1}

RFC 8439 §2.5. GF(2^130 − 5) asal cisminde çalışır:

```
1. 32 baytlık anahtarı r (düşük 16 B) ve s (yüksek 16 B) olarak ikiye böl.
2. r'yi sıkıştır (clamp): 3,7,11,15. baytların üst 4 bitini ve 4,8,12. baytların alt 2 bitini temizle.
3. Birikim değişkeni a = 0.
4. Girdinin her 16 baytlık m bloğu için (son blok, son içerik baytından
   sonra 0x01 eklenerek sıfırlarla doldurulur):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (little-endian olarak serileştir)
```

4. adımdaki `2^128` terimi, her tam bloğun sonuna eklenen örtük "1" bitidir;
kısa son bloklarda bu bit, doldurulmuş bloğun içine açıkça yerleştirilir.

Verum'un referans uygulaması `a`'yı `UInt32` içinde beş adet 26 bitlik parça
(limb) olarak saklar, çarpmayı `UInt64` ara değerlerine tembel indirgemeli
(lazy reduction) klasik yöntemle yapar ve eldeyi blok başına bir kez yayar.
Son indirgeme, bir elde maskesi aracılığıyla sabit zamanlı koşullu çıkarma
kullanır (gizli veriye bağlı dallanma yoktur).

`@cfg(feature = "crypto-accel")`, iç çarpmayı tembel indirgeme kullanan
AVX2 / NEON vektörleştirilmiş varyantlarla değiştirir — tipik verim,
referans uygulamadaki ~100 MiB/s'ye karşılık 2–4 GiB/s'dir.

### Sıkıştırma (clamping) gerekçesi {#clamping-rationale}

`r`'yi sıkıştırmak (belirli bitleri 0'a maskelemek), Poly1305'i bilgi-kuramsal
olarak tek kullanımlık güvenli kılan şeydir. Sıkıştırma, tekdüze rastgele
sıkıştırılmış `r` değerleri üzerinde `r * (a + m + 2^128) mod p` dağılımının
neredeyse tekdüze olmasını sağlar — standart Wegman-Carter evrensel özet
sınırı geçerli olur.

Sıkıştırmayı atlamak veya değiştirmek **güvenlik argümanını yok eder**.
`Poly1305.new` sıkıştırmayı otomatik olarak yapar — bunu atlamayın.

### Güvenlik hususları {#security-considerations-1}

- **Tek kullanımlık anahtar, istisna yok.** Aynı `(r, s)` çiftini iki farklı
  iletiyle yeniden kullanmak, saldırganın `r`'yi geri kazanmasına ve
  istediği etiketleri taklit etmesine olanak tanır. AEAD yapısı, özellikle
  her nonce için yeni bir anahtar türeterek bunu önlemek amacıyla vardır.

- **Etiket uzunluğu 16 bayttır.** Kısaltmayın. 128 bitlik etiket standart
  Poly1305 çıktısıdır; daha kısa etiketler güvenliği kabul edilebilir eşiğin
  altına düşürür.

- **Sabit zamanlı doğrulama.** HMAC ile aynı kural — etiketleri `==` ile değil,
  [`constant_time_eq`](/tr/docs/stdlib/subtle) ile karşılaştırın.

- **Poly1305 bir özet (hash) değildir.** `(r, s)` anahtarı güvenliğin ayrılmaz
  parçasıdır; anahtarsız Poly1305'in bir anlamı yoktur.

### Test vektörleri — RFC 8439 {#test-vectors-rfc-8439}

Örnek kontrol (RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = test içine zaten gömülüdür; tam 32 baytlık anahtar:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Dosya yerleşimi {#file-layout}

| Dosya | Rol |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## İlgili modüller {#related-modules}

- [`core.hash.crypto`](/tr/docs/stdlib/hash) — HMAC'ın üzerine kurulduğu
  SHA-2 ilkeli.
- [`core.security.kdf.hkdf`](/tr/docs/stdlib/security/kdf) — temel PRF olarak
  HMAC kullanır.
- [`core.security.aead`](/tr/docs/stdlib/security/aead) — Poly1305'in TLS / QUIC
  içinde gerçekte kullanılma biçimi olan ChaCha20-Poly1305 AEAD.
- [`core.subtle.constant_time`](/tr/docs/stdlib/subtle) —
  sabit zamanlı etiket karşılaştırması (zorunlu).

## Kaynaklar {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — HMAC-SHA-2 için tanımlayıcılar ve test vektörleri](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — IETF protokolleri için ChaCha20-Poly1305](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message
  Authentication" (1996) — HMAC güvenlik kanıtı.
- Bernstein, "The Poly1305-AES message-authentication code" (2005).
