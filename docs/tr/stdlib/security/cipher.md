---
sidebar_position: 5
title: cipher — AES + ChaCha20
description: "Blok şifreleme (AES) ve akış şifreleme (ChaCha20) temel yapı taşları. AEAD yapıları tarafından dahili olarak kullanılır; doğrudan kullanımı nadirdir."
status: unverified
status_detail: "Halka 1.5 (bayt-ilkel). Saf Verum AES-128/256 ve ChaCha20 uygulamaları. Uyumluluk paketleri envanterde unverified olarak kalmaktadır; tek bloklu AES FIPS 197 vektörleri yorumlayıcı ve AOT üzerinde geçer ve ChaCha20 yorumlayıcı altında geçer."
locale: "tr"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/tr/docs/stdlib/security/cipher"
---

# `core.security.cipher` — simetrik şifreleyiciler {#core-security-cipher-symmetric-ciphers}

**Halka 1.5 (`byte-primitive`) — Saf Verum AES-128/256 blok şifreleyici ve ChaCha20 akış şifreleyici**

## Hızlı başlangıç {#quick-start}

NIST FIPS 197 Ek B test vektörünü kullanarak tek bir 16 baytlık bloğu şifreleyin ve şifresini çözün (uygulama verileri için [`core.security.aead`](/tr/docs/stdlib/security/aead) katmanını tercih edin):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // NIST FIPS 197 Ek B anahtarı ve düz metin bloğu
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // FIPS 197 Ek B şifreli metni 0x39, 0x25, 0x84, 0x1d ile başlar
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## İki şifreleyici, ikisi de AEAD üzerinden kullanılır {#two-ciphers-both-used-through-aead}

Verum, her biri farklı bir *aileden* iki simetrik şifreleyici sunar:

- **AES** — bir *blok şifreleyici*. Her seferinde sabit boyutlu bir bloğu (16 bayt) şifreler veya şifresini çözer. Blok şifreleyiciler yalnızca bir *çalışma kipine* (CTR, GCM, CBC, ECB, …) sarıldığında kullanışlı şifreleme şemalarına dönüşür.
- **ChaCha20** — bir *akış şifreleyici*. Düz metinle XOR'ladığınız bir anahtar akışı üretir. Herhangi bir uzunluğu doğal olarak şifreler; blok yoktur, dolgulama (padding) yoktur.

Üretim Verum kodunda bunları neredeyse hiç doğrudan kullanmazsınız — her şifreleyiciyi bir kimlik doğrulayıcı ile eşleştiren ve TLS 1.3 ile QUIC'in ihtiyaç duyduğu eksiksiz mühürleme/açma (sealed/opened) API'sini üreten [`aead`](/tr/docs/stdlib/security/aead) katmanını kullanırsınız.

Bu modül şu nedenlerle mevcuttur:

1. AEAD yapılarının temiz, yalıtılmış ve denetlenebilir bir şifreleyici çekirdeğine ihtiyacı vardır. Şifreleyiciyi kimlik doğrulamadan ayırmak denetim izini daha temiz kılar.
2. Bazı protokoller haklı olarak ham şifreleyicileri kullanır — örn. QUIC'in **başlık koruması** (header protection), paket numaralarını maskelemek için tek bloklu AES (kip olmadan) kullanır. Bu, AEAD katmanını atlayarak doğrudan `aes.vr` üzerine kurulur.
3. Nadiren bir uygulama özel anahtar akışı-XOR kullanımına ihtiyaç duyar (örn. özel akış tabanlı protokoller).

Uygulama verilerini şifrelemek istiyorsanız, **bu sayfayı atlayın ve [`aead`](/tr/docs/stdlib/security/aead) kullanın.**

## Altta hangi şifreleyici var? {#which-cipher-underneath}

Seçim esas olarak AEAD katmanında kendini gösterir:

| AEAD | Alttaki şifreleyici | Sabit zamanlı yazılım davranışı |
|---|---|---|
| AES-128-GCM | AES-128 | Tablo tabanlı saf Verum referansı (bkz. [Yan kanallar](#side-channels)) |
| AES-256-GCM | AES-256 | Tablo tabanlı saf Verum referansı (256 bit anahtar) |
| ChaCha20-Poly1305 | ChaCha20 | Saf yazılımda doğal olarak sabit zamanlı (yalnızca ARX, tablo araması yok) |

Seçim rehberi:

- Saf yazılımda öngörülebilir sabit zamanlı davranışa ihtiyacınız olduğunda veya çeşitli donanımlara dağıtım yaparken **ChaCha20-Poly1305**'i tercih edin.
- Protokol uyumluluğu AES-GCM gerektirdiğinde (örn. TLS 1.3 / QUIC paketleri) veya 256 bit anahtar marjı zorunlu kılındığında **AES-128-GCM** veya **AES-256-GCM** kullanın.

---

## AES — `core.security.cipher.aes` {#aes}

### AES nedir? {#what-is-aes}

AES (Advanced Encryption Standard — Gelişmiş Şifreleme Standardı), dünyanın en yaygın kullanılan simetrik şifreleyicisidir. NIST FIPS 197, 2001. Blok boyutu 128 bit, anahtar boyutları 128/192/256 bittir. Verum 128 ve 256'yı destekler — hiçbir modern protokol anlaşma sırasında müzakere etmediği için AES-192 kasıtlı olarak dışarıda bırakılmıştır.

AES tek başına bir şifreleme şeması değildir — sözde rastgele bir permütasyondur (PRP). Ona 16 baytlık bir blok + bir anahtar verirsiniz, size 16 baytlık dönüştürülmüş bir blok geri verir. Daha uzun verileri şifrelemek için onu bir **çalışma kipi** (mode of operation) ile birleştirirsiniz — AEAD için CTR/GCM, eski sistemlerle birlikte çalışabilirlik için CBC, yalnızca nadir özel kullanımlar için (QUIC başlık koruması) tek bloklu ECB.

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Sabit değerler
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — tur sayısı
    AES128_NK,                   // 4  — u32 sözcük cinsinden anahtar uzunluğu
    AES128_RK_WORDS,             // 44 — toplam tur anahtarı u32 sözcük sayısı

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Türlendirilmiş anahtarlar ve tur anahtarı durumu
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // İşlemler
    aes128_encrypt_block,
    aes256_encrypt_block,
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### Kavramlar — tur anahtarları, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES her 16 baytlık bloğu şu adımlardan geçirerek işler:

1. **Başlangıç anahtar eklemesi** (bloğu tur anahtarı 0 ile XOR'lama).
2. Belirli sayıda **tam tur** (AES-128 için 9, AES-256 için 13), her biri şunlardan oluşur:
   - **SubBytes** — her baytı sabit 256 girdili S-box üzerinden ikame etme.
   - **ShiftRows** — durum matrisindeki bayt konumlarını döndürme.
   - **MixColumns** — her sütunu GF(2^8) içinde sabit bir polinomla çarpma. Her baytı bir sütun boyunca yayar.
   - **AddRoundKey** — bir sonraki tur anahtarı ile XOR'lama.
3. MixColumns olmadan tam turla özdeş bir **son tur**.

Tur anahtarları dizisi (AES-128 için 44 `UInt32`, AES-256 için 60 `UInt32`), `RoundKeys128.expand` veya `RoundKeys256.expand` aracılığıyla şifre anahtarından bir kez genişletilir. Bunları saklamak, blok işlemlerinin her blokta yeniden türetmeyi atlamasını sağlar.

### Hızlı örnek — bir bloğu şifreleme {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Ek C.1 — kurallı AES-128 test vektörü.
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### Tek bloklu şifre çözme (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` ve `aes256_decrypt_block`, **aynı** genişletilmiş `RoundKeys128` / `RoundKeys256` çizelgesini ters tur sırasında gezerek FIPS 197 §5.3 ters şifreleyicisini (`InvShiftRows` → `InvSubBytes` → `AddRoundKey` → `InvMixColumns`) uygular; böylece çağıranların ayrı bir şifre çözme anahtar çizelgesine ihtiyacı olmaz.

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

AES-GCM gibi modern AEAD kipleri sayaç kipine dayanır ve hem şifreleme hem de şifre çözme için yalnızca `aes128_encrypt_block` / `aes256_encrypt_block` işlevlerini çağırır. Ters blok işlevleri, blok kipli protokollerle birlikte çalışan çağıranlar için mevcuttur; uygulama verileri için her zaman [`core.security.aead`](/tr/docs/stdlib/security/aead) tercih edin.

### Neden AES-192 yok? {#why-no-aes-192}

AES-192, protokollerde nadiren kullanılan garip bir anahtar boyutu (24 bayt) pahasına AES-128 ile AES-256 arasında bir güvenlik sunar. TLS 1.3 ve QUIC, AES-192 müzakeresi yapmaz. Bunu dışarıda bırakmak denetim yüzeyini daha küçük tutar.

### Algoritma derinlemesine incelemesi — profesyoneller için {#algorithm-deep-dive-for-professionals}

#### Anahtar genişletme (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

AES-128 için (Nk = 4, Nr = 10, toplam `Nk × (Nr+1) = 44` u32 sözcük):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

AES-256 için (Nk = 8, Nr = 14, toplam `4 * 15 = 60` sözcük) döngü ayrıca belirtimle eşleşmesi için `if i mod Nk == 4: temp = SubWord(temp)` işlemini yapar — her 4 sözcükteki bu ek SubWord, daha uzun anahtar çizelgesini dengeler.

Verum'un `RoundKeys128.expand` ve `RoundKeys256.expand` işlevleri doğrudan çevirilerdir.

#### Tur işlevi (FIPS 197 §5.1 & §5.3) {#round-function-fips-197-5-1-5-3}

İleri yön turu 16 durum baytını 256 baytlık ileri S-box (`SBOX`) üzerinden okur, ShiftRows sütun dizinlerini doğrudan eşler, MixColumns uygular ve tur anahtarını XOR'lar.

**MixColumns**, GF(2^8) içinde her sütunu `{03}x^3 + {01}x^2 + {01}x + {02}` ile çarpar. `xtime` yardımcısı `{02}` ile çarpmayı (`{1b}` indirgeme polinomuyla sola kaydırma) uygular; `xtime(x) ^ x`, `{03}x` verir. Ters tur `INV_SBOX` kullanır ve `InvMixColumns` için `{09}`, `{0b}`, `{0d}`, `{0e}` GF(2^8) çarpanlarını oluşturmak üzere `xtime` bileşimini yapar.

#### Cisim aritmetiği {#field-arithmetic}

GF(2^8) elemanları `Byte` (işaretsiz 8 bit) olarak temsil edilir. AES için indirgeme polinomu `x^8 + x^4 + x^3 + x + 1`'dir (9 bitlik değer olarak = `0x11b`). `xtime` 1 bit sola kaydırır, 8 bite maskeler, en yüksek biti (`b & 0x80`) sınar ve ayarlı olduğunda koşullu olarak `0x1B` ile XOR'lar.

### Yan kanallar {#side-channels}

`core/security/cipher/aes.vr`, 256 baytlık arama tabloları (`SBOX` ve `INV_SBOX`) ve `xtime` içinde veriye bağımlı bir dal kullanan saf Verum referans uygulamasını sunar. **256 baytlık bir S-box'ta yapılan tablo aramaları, paylaşılan donanımda önbellek zamanlamasına (cache-timing) karşı hassastır** — aynı fiziksel CPU üzerinde bulunan bir saldırgan önbellek satırı erişimlerini gözlemleyebilir ve anahtar baytlarını istatistiksel olarak kurtarabilir. Donanım AES-NI / ARMv8 Crypto Extension ikamesi, saf Verum referans modülünün bir parçası değildir.

Donanım AES yönergeleri olmayan paylaşılan veya güvenilmeyen donanımda sabit zamanlı yazılım yürütmesi gerektiğinde, yalnızca sabit zamanlı ARX işlemlerini kullanan **ChaCha20**'yi ([`core.security.aead.chacha20_poly1305`](/tr/docs/stdlib/security/aead#chacha20-poly1305) üzerinden) tercih edin.

### Test vektörleri — FIPS 197 Ek C {#test-vectors-fips-197-appendix-c}

Tek bloklu AES-128 (FIPS 197 Ek C.1) ve AES-256 (Ek C.3) şifreleme/şifre çözme gidiş-dönüş vektörleri, hem yorumlayıcı hem de AOT yürütmesinde yayımlanan FIPS 197 çıktılarıyla eşleşir.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### ChaCha20 nedir? {#what-is-chacha20}

ChaCha20, Daniel J. Bernstein tarafından geliştirilen ve [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439) ile standartlaştırılan bir akış şifreleyicidir. Temel özellikleri:

- 256 bit anahtar, 96 bit nonce (IETF varyantı), 32 bit sayaç.
- Her (anahtar, sayaç, nonce) için 64 baytlık bir anahtar akışı bloğu üretir.
- Şifreleme = düz metin XOR anahtar akışı. Şifre çözme özdeştir.
- **Yazılımda doğal olarak sabit zamanlıdır.** Tablo yoktur, veriye bağımlı dal yoktur. Yalnızca 32 bit sözcükler üzerinde ADD / XOR / ROT işlemleri vardır.

Tercih edildiği durumlar:

- AES donanımı olmayan platformlar (mobil, gömülü sistemler, eski CPU'lar).
- Öngörülebilir sabit zamanlı yazılım yürütmesinin önemli olduğu durumlar.
- TLS 1.3'ün `TLS_CHACHA20_POLY1305_SHA256` şifre paketi.

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### Hızlı örnek — ham anahtar akışı {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Hızlı örnek — bir iletiyi şifreleme ve şifresini çözme {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // RFC 8439 uyarınca counter=1
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // Şifre çözme özdeştir — XOR kendi tersidir
    xor_stream(key, nonce, ct.as_slice())
}
```

### Sayaç başlangıç değeri {#counter-starting-value}

- Sayaç **0**, ChaCha20-Poly1305 AEAD içinde tek kullanımlık Poly1305 anahtarını türetmek için ayrılmıştır.
- Sayaç **1**, gövde şifrelemesinin başladığı yerdir.

AEAD dışında ham ChaCha20 kullanıyorsanız, tam anahtar akışına ihtiyacınız varsa `counter = 0` ile başlayın; birlikte çalışabilirlik için RFC 8439 kurallarını izliyorsanız `counter = 1` ile başlayın.

### Algoritma — profesyoneller için {#algorithm-for-professionals}

#### Durum matrisi (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20, 4×4'lük bir `UInt32` matrisi üzerinde çalışır:

```
row 0:  c   c   c   c       constants "expand 32-byte k" in little-endian
row 1:  k0  k1  k2  k3      key words 0..4
row 2:  k4  k5  k6  k7      key words 4..8
row 3:  n0  n1  n2  n3      n0 = counter, n1..n3 = nonce
```

#### Çeyrek tur {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Bir çift tur (double-round), çeyrek turu şunlara uygular:

- Dört sütun dörtlüsü: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Dört köşegen dörtlüsü: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

Toplam 20 tur (= 10 sütun + 10 köşegen). Turlardan sonra başlangıç durumunu geri ekleyin (sarmalayan 32 bitlik toplama) ve küçük sonlu (little-endian) olarak → 64 bayta serileştirin.

#### Sayaç ve nonce evrimi {#counter-and-nonce-evolution}

Blok başına `counter` 1 artar (sarmalayarak; TLS ve QUIC gibi çağıranlar, bir sayacın aynı anahtar/nonce çifti altında asla sarmalanmaması için nonce başına 2^32 × 64 baytlık azami düz metin sınırını zorunlu kılar). Nonce tüm ileti boyunca sabit kalır.

### ChaCha20 yan kanal profili {#chacha20-side-channel-profile}

ChaCha20 yazılımda doğal olarak sabit zamanlıdır — tablo araması yoktur, sırlar üzerinde dallanma yoktur. `core/security/cipher/chacha20.vr`, özel donanım olmadan saf Verum içinde sabit zamanlı yürütmeyi koruyarak turları tamamen 32 bitlik sarmalayan toplama, XOR ve bit döndürme ile uygular.

### Test vektörleri — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Dosya düzeni {#file-layout}

| Dosya | Görev |
|---|---|
| `core/security/cipher/aes.vr` | AES-128 + AES-256 blok şifreleme ve şifre çözme çekirdeği |
| `core/security/cipher/chacha20.vr` | ChaCha20 blok + XOR akışı |

## İlgili modüller {#related-modules}

- [`core.security.aead.aes_gcm`](/tr/docs/stdlib/security/aead#aes-gcm) — kimlik doğrulamalı GCM kipinde AES.
- [`core.security.aead.chacha20_poly1305`](/tr/docs/stdlib/security/aead#chacha20-poly1305) — Poly1305 ile eşleştirilmiş ChaCha20.
- [`core.mac.poly1305`](/tr/docs/stdlib/mac#poly1305) — AEAD içinde ChaCha20 ile eşleştirilen tek kullanımlık kimlik doğrulayıcı.

## Kaynaklar {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — ChaCha20 belirtimi
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — AES tasarım kitabı.
