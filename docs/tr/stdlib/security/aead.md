---
sidebar_position: 6
title: "aead — AEAD şifreleyicileri (AES-GCM, ChaCha20-Poly1305)"
description: "İlişkili verili kimlik doğrulamalı şifreleme. AES-128/256-GCM ve ChaCha20-Poly1305. TLS 1.3 ve QUIC tarafından kullanılan AEAD katmanı."
status: unverified
status_detail: "Ring 1.5 (bayt ilkeli). Saf Verum AES-GCM ve ChaCha20-Poly1305 uygulamaları. Paketler uyumluluk envanterinde henüz doğrulanmamıştır; yorumlayıcı bilinen yanıt testleri geçerken yerel AOT paketlenmiş bayt dizisi alanı indirme sınırlamalarını paylaşmaktadır."
locale: "tr"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/tr/docs/stdlib/security/aead"
---

# `core.security.aead` — kimlik doğrulamalı şifreleme {#core-security-aead-authenticated-encryption}

**Ring 1.5 (`byte-primitive`) — İlişkili verili saf Verum kimlik doğrulamalı şifreleme**

## Hızlı başlangıç {#quick-start}

Bir iletiyi `chacha20_poly1305_seal` / `chacha20_poly1305_open` ile mühürleyin ve açın; ayrıca ilişkili verinin (AAD) kurcalanmasının kimlik doğrulamada başarısız olduğunu doğrulayın:

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // AAD kurcalaması kimlik doğrulamayı temiz biçimde başarısız kılar
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## AEAD nedir ve neden önemlidir? {#what-is-aead-and-why-does-it-matter}

**AEAD**, **A**uthenticated **E**ncryption with **A**ssociated **D**ata
(İlişkili Verili Kimlik Doğrulamalı Şifreleme) anlamına gelir. Aktarım sırasında
kurcalanabilecek verileri şifrelemenin modern, *isteğe bağlı olmayan* yoludur.

Bir AEAD şeması tek bir çağrıda üç şey yapar:

1. Düz metni (plaintext) → şifreli metne (ciphertext) **şifreler** (paylaşılan bir anahtar + benzersiz bir tek seferlik sayı / nonce kullanarak).
2. Şifreli metnin **kimliğini doğrular** — alıcının denetlediği kısa bir etiket (tag, 16 bayt) üretir.
3. **İlişkili verinin (AAD) kimliğini doğrular** — şifrelenmeyen ancak etiket tarafından *kapsanan* ek baytlar (paket başlıkları, yönlendirme üst verileri, …).

Şifreli metin veya AAD aktarım sırasında değiştirildiyse, şifre çözme işlemi
temiz bir şekilde `TagMismatch` hatasıyla başarısız olur — düz metin asla
açığa çıkarılmaz. Bu, bütün saldırı sınıflarını önler:

- Şifreli metinde **bit çevirme** (klasik CTR modu saldırısı).
- **Dolgu kâhini (padding-oracle)** saldırıları (klasik CBC modu saldırısı).
- Genel olarak **seçilmiş şifreli metin (chosen-ciphertext)** saldırıları.

TLS 1.3 (RFC 8446) AEAD gerektirir. QUIC (RFC 9001) AEAD gerektirir. TLS 1.2'nin
eski "önce şifrele sonra MAC" (encrypt-then-MAC) CBC şifre paketleri, birçok
uygulamada MAC doğrulamasını incelikli biçimde hatalı yapan bir AEAD yaması
oldukları için kullanımdan kaldırılmıştır.

Depolanacak veya iletilecek verileri şifreliyorsanız: bir AEAD kullanın. Ham
AES + ham HMAC değil. CBC + şifrelemeden sonra HMAC değil. Her seferinde AEAD.

## İki AEAD, tek API biçimi {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                 AEAD API (her ikisi için aynı biçim)             │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Saf Verum         │              │  Saf Verum (ARX)         │
   │  TLS/QUIC varsay.  │              │  Sabit zamanlı yazılım   │
   └────────────────────┘              └──────────────────────────┘
```

Her iki AEAD de aynı `encrypt(iv, aad, plaintext, &mut ct, &mut tag)` /
`decrypt(iv, aad, ct, &tag, &mut pt)` sözleşmesini sunar; AES-GCM için
`Result<(), GcmError>` ve ChaCha20-Poly1305 için `Result<(), AeadError>`
döndürür.

## Hangi AEAD'yi kullanmalıyım? {#which-aead-should-i-use}

| Senaryo | Öneri |
|---|---|
| AES-NI destekli sunucu, toplu şifreleme | AES-128-GCM veya AES-256-GCM |
| Mobil istemci, pil duyarlı | ChaCha20-Poly1305 |
| AES hızlandırmasız gömülü sistem | ChaCha20-Poly1305 |
| Uzun vadeli (50+ yıl) güvenlik gereksinimi | AES-256-GCM |
| Beklemedeki veriyi (data at rest) depolama | herhangi biri — AES-256-GCM yaygındır |
| TLS 1.3 ile birlikte çalışabilirlik | el sıkışmada (handshake) anlaşılır |
| QUIC ile birlikte çalışabilirlik | TLS 1.3 anlaşmasını miras alır |

Kararsız kaldığınızda **protokol belirtiminin önerdiğini izleyin**. Protokol
kısıtlaması olmayan yeni tasarımlar için **AES-NI bulunan konaklarda AES-128-GCM,
bulunmayan konaklarda ChaCha20-Poly1305** — ki TLS 1.3'ün uygulamada anlaştığı
da tam olarak budur.

## Üç katı kural — iki kez okuyun {#the-three-hard-rules-read-twice}

1. **Aynı anahtarla bir tek seferlik sayıyı (nonce) asla yeniden kullanmayın.**
   Bir kez bile. Nonce yeniden kullanımı hem AES-GCM'yi hem de
   ChaCha20-Poly1305'i *felaket düzeyde* kırar — saldırgan kimlik doğrulama
   anahtarını kurtarabilir ve keyfi iletiler uydurabilir. Standart kütüphane
   AES-GCM ve ChaCha20-Poly1305 sağlar; AES-GCM-SIV ve genişletilmiş nonce'lu
   XChaCha20-Poly1305 gibi nonce kötüye kullanımına dayanıklı şemalar şu anda
   sağlanmamaktadır. Sunulan her şifreleyici için nonce'lar **(anahtar, ileti)
   başına benzersiz** olmalıdır.

2. **Etiketi (tag) asla kısaltmayın.** Tam 16 baytlık etiket, kimlik doğrulama
   garantisidir. 8 veya 12 bayta kısaltmak sahtecilik sınırını ciddi biçimde
   zayıflatır.

3. **Başarısız bir şifre çözme işleminden kısmi düz metni asla açığa çıkarmayın.**
   Kütüphane bunu zaten zorunlu kılar: `decrypt`, herhangi bir düz metni ortaya
   çıkarmadan *önce* etiketi doğrular. Alt düzey temelleri doğrudan
   çağırıyorsanız bu değişmezi korumanız gerekir.

Bunlar Verum'a özgü tuhaflıklar değildir — evrensel AEAD kurallarıdır. Her
güvenli AEAD dağıtımı bunlara uyar.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### AES-GCM nedir? {#what-is-aes-gcm}

AES-GCM, **Sayaç modundaki (Counter mode)** AES'i (gizlilik için) **GHASH**
(GF(2^128) üzerinde bir polinom özeti MAC'i) ile eşleştirir.
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D) içinde
tanımlanmıştır. TLS 1.2'den itibaren standartlaştırılmıştır ve TLS 1.3'te
zorunludur.

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — özdeş biçim; anahtar &AesKey256 (32 bayt)
```

### 12 baytlık IV — TLS/QUIC geleneği {#12-byte-iv-the-tls-quic-convention}

API'miz **yalnızca** 12 baytlık IV'leri kabul eder. NIST SP 800-38D ayrıca
dâhilî bir `GHASH(IV || 0^s || len(IV))` türetmesi yoluyla keyfi uzunlukta
IV'lere izin verir, ancak:

- 12 baytlık IV'ler doğrudan `J_0 = IV || 0x00000001` yapısını kullanır
  (daha hızlı, daha basit).
- Her modern protokol (TLS 1.3, QUIC, GCM-SIV kaynak malzemesi, IPsec ESP)
  12 üzerinde standartlaşmıştır.
- Standart dışı IV uzunlukları bir kötüye kullanım tuzağıdır: yedek GHASH
  türetmesi fazladan bir AES-ECB bloğuna mal olur ve nonce benzersizlik modelini
  karıştırır.

Yalnızca 12 baytlık yolu sunarak yanlışlıkla nonce yeniden kullanımını yazmayı
zorlaştırıyoruz.

### Hızlı örnek {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // Mühürle
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … ct + tag (ve aad) kablo üzerinden gönder …

    // Aç
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// Anahtar deponuzdan 32 bayt
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// Aes128Gcm ile özdeş encrypt/decrypt API'si
```

### Algoritma — profesyoneller için {#algorithm-for-professionals}

#### Kurulum {#setup}

```
H    = E_K(0^128)                    # "özet alt anahtarı" — GHASH anahtarı
J_0  = IV || 0x00 0x00 0x00 0x01     # başlangıç sayacı (96 bit IV durumu)
```

#### Şifreleme {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # J_0+1'den başlayan sayaç modu
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # kimlik doğrulama etiketi
```

- `GCTR_K(counter, plain)`, düz metni `E_K(counter)`, `E_K(counter+1)`,
  `E_K(counter+2)`, … ile XOR'lar.
- `GHASH_H(X)`, H ile anahtarlanmış GF(2^128) içindeki polinom özetidir;
  indirgeme polinomu `x^128 + x^7 + x^2 + x + 1`.

#### Şifre çözme {#decrypt}

Etiketi *önce* doğrulayın:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

Etiket karşılaştırması [`constant_time_eq`](/tr/docs/stdlib/subtle) kullanır —
aksi hâlde saldırganın etiketleri bayt bayt taklit etmesine olanak tanıyacak
zamanlama saldırılarını önlemek için elzemdir.

### GHASH iç yapısı ve gerçeklenimi {#ghash-internals-and-implementation}

GHASH, GF(2^128) içinde bir Wegman-Carter evrensel özetidir. Her 16 baytlık
blok için bunu toplayıcıya (accumulator) XOR'layın, ardından toplayıcıyı
GF(2^128) içinde `H` ile çarpın. İndirgeme polinomu, 16 baytlık bir bloğun
yüksek baytında bit-ters çevrilmiş olarak `0xE1` biçiminde temsil edilir —
referans bit düzeyindeki gerçeklenim için `core/security/aead/aes_gcm.vr`
(`gf_mul`) işlevine bakın.

`core.security.aead.aes_gcm`, hiçbir C FFI ara katmanı ve ayrı donanım
hızlandırma özellik bayrağı içermeyen **saf Verum** bir uygulamadır. Alttaki
saf Verum AES blok şifreleyicisi S-box arama tabloları kullandığından,
paylaşılan donanımda sabit zamanlı saf yazılım yürütmesi gerektiğinde
`ChaCha20Poly1305` tercih edin.

Tek çağrılık kablo çerçevelemesi (`ciphertext || tag`) için modül ayrıca
`aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal` ve
`aes256_gcm_open` işlevlerini de sunar.

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### Nedir? {#what-is-it}

ChaCha20'yi Poly1305 ile eşleştiren RFC 8439 AEAD yapısı. Bu tasarımın
güzelliği:

- **Poly1305 tek kullanımlık bir MAC'tir** — ancak yapı, her ileti için
  `ChaCha20(key, counter=0, nonce)` üzerinden taze bir Poly1305 anahtarı türetir.
- Her benzersiz (anahtar, nonce) çifti kendi bağımsız Poly1305 anahtarını alır.
  Tek kullanımlık anahtar disiplini otomatiktir — bunu düşünmek zorunda
  kalmazsınız.
- Veriler `ChaCha20(key, counter=1..N, nonce)` ile şifrelenir.
- Alttaki temellerde her şey yalnızca TOPLAMA (ADD), XOR ve tam sayı çarpması
  üzerinde çalışır. **Yazılımda doğal olarak sabit zamanlıdır.**

Onu mobil/gömülü AEAD tercihi yapan özellik budur.

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

Nonce türü takma adı: `cipher/chacha20.vr` içindeki `ChaChaNonce` da
`[Byte; 12]` türündedir, bu nedenle AEAD parametrelerinin `[Byte; 12]` türüyle
birbirinin yerine kullanılabilir.

### Hızlı örnek {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### Algoritma — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# İlk ChaCha20 bloğundan tek kullanımlık Poly1305 anahtarını türet.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Düz metni counter=1'den başlayarak şifrele.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# MAC girdisini oluştur.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Etiketi hesapla.
tag = Poly1305(poly_key, mac_data)
```

Doğrulama: alınan şifreli metin+AAD üzerinden `tag` değerini yeniden hesaplayın,
`constant_time_eq` kullanarak kablo etiketiyle karşılaştırın, ardından ve
yalnızca bundan sonra `ChaCha20_XOR` ile şifresini çözün.

### Gerçeklenim notları {#implementation-notes}

`core.security.aead.chacha20_poly1305`, tablo aramaları veya ayrı donanım
hızlandırma özellik bayrakları olmadan tamamen saf Verum olarak
`core.security.cipher.chacha20` ve `core.mac.poly1305` üzerinde çalışır.
Tek çağrılık `ciphertext || tag` çerçevelemesi için `chacha20_poly1305_seal`
ve `chacha20_poly1305_open` işlevlerini kullanın.

### Test vektörleri — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## Güvenlik değerlendirmeleri — her iki AEAD için ortak {#security-considerations-shared-by-both-aeads}

### Nonce benzersizliği — #1 numaralı kural {#nonce-uniqueness-the-1-rule}

Bir (anahtar, nonce) çifti iki farklı iletiyi şifrelerse hem AES-GCM hem de
ChaCha20-Poly1305 **felaket düzeyde kırılır**:

- Saldırgan iki şifreli metni XOR'lar ve iki düz metnin XOR'unu elde eder —
  klasik akış şifreleyici kırılması.
- Daha da kötüsü, saldırgan kimlik doğrulama anahtarını kurtarabilir ve o
  (anahtar, nonce) için keyfi iletiler uydurabilir.

Benzersizliği garanti etme stratejileri:

1. **Sayaç tabanlı nonce'lar** — anahtar başına 64 bitlik bir sayaç tutun,
   12 baytlık nonce'un alt 8 baytına serileştirin. En yaygın TLS / QUIC yapısı.
2. **Rastgele 96 bitlik nonce'lar** — doğum günü sınırı çakışmasından önce
   ~2^48 nonce. Anahtar başına birkaç milyar ileti için kabul edilebilir.
3. **Bir sıra numarasıyla XOR'lama** — TLS 1.3 aslında kayıt sıra numarasını
   anahtar başına sabit bir IV ile XOR'lar. Bu deterministiktir ancak sıra
   numarası taşmadığı (wrap) sürece benzersizliği sağlar.

Verum'un API'si nonce benzersizliğini **zorlamaz** — bu çağıranın
sorumluluğudur. Emin değilseniz, hedef protokolünüzün bunu nasıl yaptığına bakın.

### İleti uzunluğu sınırları {#message-length-limits}

- **AES-GCM**: ileti başına en fazla `2^36 - 32 = ~64 GiB`. Sınır, 32 bitlik
  sayaç + 128 bitlik blok boyutundan kaynaklanır. Buna yaklaşmadan anahtarları
  döndürün (rotate).
- **ChaCha20-Poly1305**: ileti başına en fazla `2^38 - 64 = 274_877_906_880` bayt
  (~256 GiB) (`(2^32 - 1) × 64`, çünkü `0` sayacı tek kullanımlık Poly1305
  anahtarını türetir).

Uygulamada TLS 1.3 anahtarları bu sınırların *çok* altında döndürür (her
2^24 ≈ 16 M kayıtta bir).

### Etiket sahteciliği {#tag-forgery}

Her iki AEAD de 128 bitlik etiketlere sahiptir. Sahtecilik ortalama 2^128
tahmin gerektirir — hesaplamalı olarak olanaksızdır. Kısaltmayın.

### İlişkili veri (AAD) semantiği {#authenticated-associated-data-aad-semantics}

- AAD'nin kimliği doğrulanır ancak **şifrelenmez**. Açık metin olarak taşınır.
- Tipik kullanım: protokol başlıkları (TLS kayıt türü, QUIC paket numarası,
  yönlendirme üst verileri).
- AAD + düz metin kriptografik olarak birbirine bağlıdır. Anahtar olmadan
  ikisini de değiştirirseniz → `TagMismatch`.

AAD içine gizli bilgi KOYMAYIN. Açık metindir.

### ChaCha20-Poly1305'in biraz daha güvenli olduğu durumlar {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305'in AES-GCM'ye göre bir mimari avantajı vardır: sabit zamanlı
bir AES uygulamasına (ki yazılımda zordur) gereksinim DUYMAZ. AES-NI bulunmayan
platformlarda referans AES, önbellek-zamanlama saldırılarına açık hâle gelir;
ChaCha20 doğal olarak zamanlama-güvenlidir.

Bu nedenle AWS mobil cihazlarda istemci tarafı şifreleme için ChaCha20-Poly1305'i
önerir ve Google Android'de QUIC için bunu güçlü biçimde tercih etmiştir.

---

## Dosya yerleşimi {#file-layout}

| Dosya | Rolü |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305 AEAD |

## İlgili modüller {#related-modules}

- [`core.security.cipher.aes`](/tr/docs/stdlib/security/cipher#aes) — alttaki blok şifreleyici.
- [`core.security.cipher.chacha20`](/tr/docs/stdlib/security/cipher#chacha20) — alttaki akış şifreleyici.
- [`core.mac.poly1305`](/tr/docs/stdlib/mac#poly1305) — ChaCha20-Poly1305 içindeki tek kullanımlık MAC.
- [`core.subtle.constant_time`](/tr/docs/stdlib/subtle) — sabit zamanlı etiket doğrulaması.
- [`core.security.kdf.hkdf`](/tr/docs/stdlib/security/kdf) — genellikle paylaşılan bir gizli anahtardan AEAD anahtarını türetmek için kullanılır.

## Kaynaklar {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — AEAD arayüzü
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — ChaCha20-Poly1305 TLS şifre paketi
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — TLS 1.3 AEAD kullanımı
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC paket koruması
- Rogaway, "Authenticated encryption and the GCM security proof" (2004)
