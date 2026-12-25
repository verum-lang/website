---
sidebar_position: 6
title: "hash — garantilere göre gruplanmış özetler"
description: "checksum / fast / crypto / legacy. Bu dördü birbirinin yerine geçmez ve mount satırı hangisine güvendiğinizi belirtir."
status: unverified
locale: "tr"
canonicalId: "stdlib/hash"
canonicalSha256: "f84b4b37991587a6"
slug: "/tr/docs/stdlib/hash"
---

# `core.hash` — sağladıkları garantiye göre gruplanmış özet işlevleri {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

Bir özet (hash) işlevi gereksinim duyduğunuz özelliğe göre seçilir ve
aşağıdaki dört özellik **birbirinin yerine geçmez**. Bu modül algoritma
ailesine veya dönemine göre değil, garantiye göre bölünmüştür; böylece
bir çağrı noktasındaki `mount` satırı, çağıranın neye güvendiğini zaten
belirtir ve yanlış bir seçim dosya açılmadan gözden geçirmede görünür
hale gelir.

| modül | garanti | kullanım alanı | asla kullanılmaması gereken yer |
|---|---|---|---|
| `core.hash.checksum` | KAZARA bozulmayı algılar | gürültüye karşı aktarım/depolama bütünlüğü | bir saldırganın dokunduğu her yer |
| `core.hash.fast` | hızlı, iyi dağılımlı, KRİPTOGRAFİK OLMAYAN | özet tabloları, taslaklar (sketches), bölümleme (sharding), önbellek anahtarları | içerik adresleme, tekilleştirme (dedup), imzalar |
| `core.hash.crypto` | çakışma ve ön-görüntü (preimage) dirençli | taahhütler (commitments), imzalar, anahtar çizelgeleri, içerik adresleme | — |
| `core.hash.legacy` | tasarımı gereği kriptografik, pratikte KIRILMIŞ | yalnızca bir aktarım protokolü baytları zorunlu kıldığında | herhangi bir güvenlik özelliği |

Anahtarlı kimlik doğrulama bir özet değildir — [`core.mac`](/tr/docs/stdlib/mac) modülüne bakın.

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

Sağlama toplamları bit çevrilmelerini, kesilmiş yazmaları ve bozuk
sektörleri algılar. Hiçbir güvenlik özelliği sağlamazlar: aynı CRC'ye
sahip ikinci bir girdi üretmek bir saldırı değil, doğrusal cebir
alıştırmasıdır. Karşıdaki etken gürültü olduğunda kullanın.

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

Hızlı, anahtarsız, kriptografik olmayan. Özet tabloları, kardinalite
taslakları, bölümleme ve önbellek anahtarları için doğru varsayılandır.

**Tek tehlike:** bunlar anahtarsızdır ve iç yapıları açıktır; bu
nedenle girdileri seçen bir saldırgan çakışmalar hesaplayabilir ve bir
özet tablosunu listeye indirgeyebilir — algoritmik karmaşıklık temelli
bir hizmet engelleme (DoS) saldırısı. Girdiler bir güven sınırını
aştığında özeti [`core.mac.hmac`](/tr/docs/stdlib/mac) ile anahtarlayın
veya taslağı [`core.random.secure`](/tr/docs/stdlib/random) ile
tohumlayın.

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

Burada hiçbir şey serbest bir seçim değildir. SHA-1'in çakışma direnci
ölmüştür (SHAttered, 2017; 2020'den beri seçilmiş ön ek çakışmaları).
Ön-görüntü direnci hâlâ ayaktadır; RFC 6455'in onu kullanmaya devam
edebilmesinin nedeni budur: WebSocket accept-key, özeten hiçbir güvenlik
özelliği türetmeyen bir el sıkışma yankısıdır. SHA-1'i asla imzalar,
sertifikalar, taahhütler veya tekilleştirme için kullanmayın.

## `core.hash.crypto` — çakışma dirençli özetler {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="SHA-256 doğrulaması arka uca özgüdür"}

macOS arm64 üzerinde, sıradan bir yorumlayıcı `Sha256.digest` çağrısı
tamamlanır ve bir bloğu kapsayan bilinen yanıtlı (known-answer) girdi
için beklenen her özet baytıyla eşleşir. Bu, çıkarsanan `UInt64.to_be_bytes()`
uzunluk dönüşümü dahil olmak üzere [`Sha256` gerçeklenimindeki](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr)
güncellemeleri, sıkıştırmayı, dolguyu ve sonlandırmayı çalıştırır.

Bu sonuç; tam algoritma uyumluluğunu, diğer özet gerçeklenimlerini veya
yerel özet yürütümünü doğrulamaz. Yerel dizi tüketicileri
[depolama ve denetim akışı sınırlarını](/tr/docs/architecture/codegen#storage-of-array-call-results)
korur. Odaklanmış LLVM/JIT dönüştürme denetimleri tam bir AOT özet
programını doğrulamaz. Her algoritma ve arka uç kendi doğrulamasını
gerektirir.

:::

Üç özet ailesi birinci sınıf ilkeller olarak sunulur:

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. TLS 1.3
  varsayılanı, imza ekosistemleri ve standart aktarım özetleri.
* **SHA-3 ve SHAKE** (`sha3`) — FIPS PUB 202 Keccak-f[1600] süngeri
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Kuantum sonrası
  şemalar (ML-KEM, ML-DSA, SLH-DSA) ve XOF iş yükleri tarafından
  kullanılır.
* **BLAKE3** (`blake3`) — üç kipli (anahtarsız / anahtarlı /
  bağlam bağlayıcı KDF) ve genişletilebilir çıktılı XOF kipli modern
  hızlı özet. İçerik adresleme, modern Merkle taahhüdü ve hızlı akış
  için varsayılan.

| Varyant | Blok / oran boyutu | Çıktı boyutu | Tipik kullanım |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF varsayılanı, çoğu imza, sağlama toplamları, Rekor v1 girdi kimlikleri |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384` paketi, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 içsel özeti, HKDF-SHA512, geniş çıktılı varyantlar |
| SHA3-256 | 136 B (oran) | 32 B | FIPS 202 sünger özeti, kuantum sonrası anahtar çizelgeleri |
| SHA3-512 | 72 B (oran) | 64 B | FIPS 202 geniş sünger özeti |
| SHAKE128 / SHAKE256 | 168 B / 136 B (oran) | keyfi (XOF) | ML-KEM / ML-DSA matris ve tohum genişletme |
| BLAKE3 | 64 B | 32 B (varsayılan) / keyfi (XOF) | içerik adresleme, IPFS CIDv1, Merkle taahhüdü, hızlı akış |

Üç ailenin tümü — SHA-2 (`sha256`, `sha384`, `sha512`), SHA-3 / SHAKE
(`sha3`) ve BLAKE3 (`blake3`) — harici C bağımlılıkları ve ayrı bir
konak kripto-içsel yönlendirmesi olmadan, dalsız ve sabit zamanlı
tamsayı aritmetiği kullanılarak saf Verum'da gerçeklenmiştir.

## API yüzeyi {#api-surface}

### Tür + kurucular {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// Akış durumu
let mut s: Sha256 = Sha256.new();

// Tek seferlik
let digest: [Byte; 32] = Sha256.digest(data);
```

### Akış işlemleri {#streaming-operations}

Bayt beslemek için `update` ve bir akış durumunu tüketmek için `finalize`
kullanın. SHA-256 için `fork()`, zincirleme sözcüklerini, bayt sayacını
ve kısmi bloğu kopyalar. Birkaç mesaj aynı ön eki paylaştığında, onu
bir kez soğurun ve her soneki eklemeden önce çatallayın. Bir dalı
sonlandırmak diğerlerini kullanılabilir bırakır. Bilinen yanıtlı program,
bir blok içindeki çatallamadan sonra her iki özeti de denetler.
[SHA-256 çatallama testi](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### Boyut sabitleri {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (inherited from SHA-512)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### Düşük düzey sıkıştırma ilkeli (SHA-512) {#low-level-compression-primitive-sha-512}

SHA-384, SHA-512/256 ve sıkıştırma işlevini paylaşan diğer herhangi bir
SHA-512 tabanlı şema için dışa açılmıştır:

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## Temel kullanım {#basic-usage}

### Tek seferlik özet {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### Akış (büyük girdiler için) {#streaming-for-large-inputs}

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### Daha geniş çıktılar için SHA-512 {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // İki 256 bitlik alt anahtar türetmek için 512 bitlik bir anahtar istediğinizi varsayın.
    Sha512.digest(&concat(password, salt))
}
```

## Algoritma ayrıntıları {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- 512 bitlik (64 baytlık) blokları işler.
- Blok başına 64 tur.
- Sekiz adet 32 bitlik çalışma yazmacı (H[0..8]).
- Son özet için big-endian serileştirme.
- Başlangıç H değerleri — ilk 8 asal sayının (2..19) kareköklerinin
  kesirli kısımlarının ilk 32 biti.
- Tur sabitleri K[0..64] — ilk 64 asal sayının küpköklerinin kesirli
  kısımlarının ilk 32 biti.

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- 1024 bitlik (128 baytlık) blokları işler.
- Blok başına 80 tur.
- Sekiz adet 64 bitlik çalışma yazmacı.
- Dolguda 128 bitlik uzunluk alanı (akış durumunda `length_hi` +
  `length_lo` boyunca elde yayılımı).

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

SHA-512 ile özdeş sıkıştırmaya sahiptir, yalnızca şu noktalarda ayrılır:

- Başlangıç H değerleri (FIPS §5.3.4, 23..53 arası asal sayıların
  kareköklerinin kesirli kısımlarından alınmıştır).
- Son çıktı H[0..6] ile kesilir (384 bit = 48 bayt).

Dolayısıyla `sha384.vr` modülü, doğrudan `sha512.compress_block` işlevini
yeniden kullanan ince bir akış sarmalayıcısıdır.

## Test vektörleri {#test-vectors}

Aşağıdaki tablolar bir gerçeklenimi denetlemek için standart beklenen
çıktıları verir. Her varyantın ve arka ucun eksiksiz bir FIPS veya NIST
CAVP uyumluluk çalışmasından geçtiğini kanıtlamazlar.

| Girdi | SHA-256 çıktısı (hex) |
|---|---|
| `""` (boş) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Girdi | SHA-384 çıktısı (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Girdi | SHA-512 çıktısı (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

VCS deşarjı: `vcs/specs/L1-core/security/sha2_kat.vr` (biçim) ve
`L1-core/security/run/` altındaki CAVP güdümlü çalıştırmalar (bayt düzeyinde tam).

---

## SHA-3 ve SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3`, sabit uzunluklu özetler (`Sha3_256`, `Sha3_512`)
ve genişletilebilir çıktılı işlevler (`Shake128`, `Shake256`) için
Keccak-f[1600] süngerini saf Verum'da gerçekler. Her özetleyici, akışlı
`update` / `update_byte` ve `fork()` aracılığıyla ön ek paylaşımını
destekler.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// Tek seferlik sabit uzunluklu özetler
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Akışlı SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// SHAKE256 ile genişletilebilir çıktı (XOF)
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

Oran ve çıktı sabitleri: `SHA3_256_RATE` (136), `SHA3_256_OUTPUT_SIZE` (32),
`SHA3_512_RATE` (72), `SHA3_512_OUTPUT_SIZE` (64), `SHAKE128_RATE` (168) ve
`SHAKE256_RATE` (136). Sıktıktan (squeeze) sonra bir `Shake128` veya
`Shake256` örneğinde `update` ya da `update_byte` çağırmak panikler.

---

## BLAKE3 {#blake3}

BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020), modern hızlı
özettir. Tek bir ilkelden üç kip, paralelleştirilebilir ağaç yapılı
sıkıştırma ve keyfi çıktı uzunluğu için isteğe bağlı XOF sunar.

### SHA-2 yerine BLAKE3 ne zaman seçilmeli {#when-to-choose-blake3-over-sha-2}

| Özellik | BLAKE3 | SHA-2 |
|---|---|---|
| İş hacmi (modern x86 + AVX-512) | 2–4 GiB/s/çekirdek | 0.5–1.5 GiB/s/çekirdek (SHA-NI ile) |
| İş hacmi (ARM NEON) | 1–2 GiB/s/çekirdek | ~1 GiB/s/çekirdek |
| Ağaç yapılı (paralel) | ✓ | ✗ |
| Anahtarlı özet kipi (HMAC'in yerini alır) | ✓ | HMAC sarmalayıcısı gerektirir |
| Bağlam bağlayıcı KDF | ✓ (`derive_key`) | HKDF sarmalayıcısı gerektirir |
| Genişletilebilir çıktı (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| TLS 1.3 şifre paketi kimliği | ✗ | ✓ |

İçerik adresleme, modern Merkle taahhüdü ve hızlı akış için BLAKE3
kullanın. FIPS / NIST / TLS 1.3'ün zorunlu kıldığı yerlerde SHA-2 kullanın.

### API yüzeyi {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Tek seferlik anahtarsız özet.
let h: [Byte; 32] = blake3(b"hello world");

// Anahtarlı özet (MAC kipi) — HMAC-BLAKE2'nin yerini alır.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// Bağlam bağlayıcı KDF — kullanım etiketi başına bağımsız alt anahtarlar.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// Akışlı.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — keyfi uzunlukta çıktı.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### Üç kip — alan ayrımı {#three-modes-domain-separation}

Üç kip tek bir sıkıştırma işlevini paylaşır ve yalnızca IV içine
karıştırılan **bayrak baytı** bakımından farklılık gösterir:

| Kip | Kurucu | Alan bayrağı | Kullanım durumu |
|---|---|---|---|
| anahtarsız özet | `Blake3.new()` | (yok) | içerik adresleme, genel özet |
| anahtarlı özet | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; HMAC-BLAKE2'nin yerini alır |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; BLAKE3 sabitli şemalar için HKDF'nin yerini alır |

Bayrak baytı ayrımı, herhangi bir girdi için
`blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)`
olmasını garanti eder — belirli bir anahtar için yanlış kipin kullanılması
yapısal olarak algılanabilir.

### Ağaç yapısı {#tree-structure}

Girdi 1024 baytlık **yığınlara (chunks)** bölünür. Her yığın, sıkıştırma
işlevi aracılığıyla 16 × 64 baytlık bloğu işler ve 32 baytlık bir yığın-CV
(zincirleme değeri) üretir. Bitişik yığın-CV'ler bir **ebeveyn sıkıştırma**
çağrısı yoluyla çiftler halinde birleşerek bir ebeveyn-CV oluşturur;
ağaç Bao tarzı kanonik yerleşimle dengelenir. `finalize` sağ kenar
boyunca yürüyerek 32 baytlık kök özeti (veya XOF kipinde süresiz
uzunlukta bir akış) üretir.

Ağaçlar *paralelleştirilebilirdir*: bağımsız yığınlar paralel olarak
sıkıştırılır ve birleştirme geçişi logaritmik bir katlamadır (fold).

### Gerçeklenim {#backend-dispatch}

`core.hash.crypto.blake3`; blok sıkıştırma, yığın zincirleme, ebeveyn
birleştirmeleri ve XOF çıktı çıkarımı için tek bir saf Verum gerçeklenimi
(`compress`) kullanır. `verum.crypto.blake3_*` içsel işlevlerine veya
harici C/SIMD kütüphanelerine yönlendirme yapmaz.

Tam BLAKE3 ağacı ve yedi turlu sıkıştırma işlevi sabit zamanlı `UInt32`
aritmetiğinde sırayla yürütülür; böylece hem VBC yorumlayıcısı hem de
yerel AOT arka ucu altında özdeş saf Verum kodu çalışır.

### Sabitler {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### Sabit zamanlılık / yan kanallar {#constant-time-side-channels}

BLAKE3'ün sıkıştırması, yapısı gereği gizli veriye bağımlı dallanmalardan
ve bellek erişimlerinden arındırılmıştır (UInt32 üzerinde tamamen
aritmetik karıştırma). Gerçeklenim bu özelliği korur; BLAKE3'ü bir MAC
(`keyed_hash`) olarak kullanırken *çıktı karşılaştırma* noktasını
`core.subtle.constant_time_eq` ile eşleştirin.

### Kaynak {#reference}

* BLAKE3 belirtimi, "BLAKE3: one function, fast everywhere",
  O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09.
  [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01 (bilgilendirici).

## Başarım {#performance}

SHA-2, SHA-3/SHAKE ve BLAKE3, harici C veya donanım-kripto kütüphaneleri
olmadan saf Verum gerçeklenimleri üzerinden yürütülür. Temsili saf Verum
referans iş hacmi:

| Platform | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4.5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

Belleğe rahatça sığmayan girdiler için akışlı `update` kullanın; tek
seferlik `digest` kolaylık işlevi, girdi diliminin ötesinde sıfır ek
arabellek ayırır.

## Yan kanal notları {#side-channel-notes}

- **Zamanlama güvenliği.** Referans gerçeklenim girdi baytları üzerinde
  dalsızdır: tur döngüsü sabit bir yineleme sayısına sahiptir ve gizli
  veriye göre dizinlenen hiçbir arama tablosu yoktur (tüm işlemler bit
  işlemleri ve sabit dizinli H[] / K[] erişimleridir).

- **Uzunluk uzatma (Length-extension).** SHA-256 ve SHA-512, Merkle-Damgård
  özetleridir ve bu nedenle doğrudan anahtarlı bir MAC (`hash(key || message)`)
  olarak kullanıldıklarında uzunluk uzatma saldırılarına karşı savunmasızdır.
  Bu, özetin bir kusuru DEĞİLDİR — bir protokol hatasıdır. Kimlik doğrulama
  için her zaman uzunluk uzatmaya karşı dirençli olacak şekilde tasarlanmış
  [`core.mac.hmac`](/tr/docs/stdlib/mac) kullanın.

- **Çakışma direnci.** SHA-256 kriptografik olarak hâlâ çakışma
  dirençlidir; kamuya açık ön-görüntü ve ikinci ön-görüntü saldırıları
  ulaşılamaz durumdadır. SHA-1 imzalar için kullanımdan kaldırılmıştır
  ancak onu gerektiren protokoller için (Git SHA-1, TOTP'deki eski
  HMAC-SHA1 vb.) `core.hash.legacy.sha1` içinde kullanılabilir kalır.

## Diğer modüllerle ilişkisi {#relation-to-other-modules}

- [`core.mac.hmac`](/tr/docs/stdlib/mac), sıkıştırma işlevi olarak
  SHA-2 kullanır.
- [`core.security.kdf.hkdf`](/tr/docs/stdlib/security/kdf),
  HMAC-SHA-{256, 384, 512} üzerine kuruludur.
- [`core.net.tls`](/tr/docs/stdlib/net/tls/), TLS 1.3 anahtar
  çizelgesinde ve döküm (transcript) özetinde SHA-256/SHA-384 kullanır.

## Dosya yerleşimi {#file-layout}

| Dosya | Rol |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — kriptografik olmayan sağlama toplamı |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — kriptografik olmayan sağlama toplamı |
| `core/hash/fast/fnv.vr` | FNV-1 ve FNV-1a (32 bit ve 64 bit) — hızlı kriptografik olmayan özet |
| `core/hash/fast/murmur3.vr` | MurmurHash3 (32 bit ve 128 bit) — hızlı kriptografik olmayan özet |
| `core/hash/fast/xxhash.vr` | XXH64 — hızlı kriptografik olmayan özet |
| `core/hash/crypto/sha256.vr` | SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | SHA-384 (FIPS 180-4, `sha512.compress_block` işlevini paylaşır) |
| `core/hash/crypto/sha512.vr` | SHA-512 (FIPS 180-4, `compress_block` işlevini dışa açar) |
| `core/hash/crypto/sha3.vr` | SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | BLAKE3 (anahtarsız özet, anahtarlı MAC, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | SHA-1 (yalnızca eski aktarım uyumluluğu) |

Modül şemsiyeleri `core/hash/mod.vr` ve `core/hash/{checksum,fast,crypto,legacy}/mod.vr` konumlarında yer alır.

## `crc32` — kriptografik olmayan sağlama toplamı {#crc32-non-cryptographic-checksum}

Bayt odaklı bir özet olduğu için SHA-2 ailesiyle birlikte paketlenmiştir,
ancak **bu kriptografik bir özet değildir** — saldırganlar herhangi bir
hedef sağlama toplamını kolayca yeniden üretebilir. Bütünlük denetimi
kurcalamaya karşı dayanıklı olması gerektiğinde SHA-256 veya HMAC
kullanın.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// tek seferlik
let digest: UInt32 = crc32(b"hello world");

// akışlı
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

Yansıtılmış girdi, yansıtılmış çıktı, ön-XOR `0xFFFFFFFF` ve son-XOR
`0xFFFFFFFF` ile standart IEEE 802.3 / RFC 1952 (gzip) polinomu
`0xEDB88320`. zlib'in `crc32`, `crc32` CLI, Python'un `binascii.crc32`
ve Rust'ın `crc32fast.hash` işlevleriyle eşleşir.

## `crc32c` — Castagnoli polinomu {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

Yansıtılmış polinom `0x82F63B78` (Castagnoli). 27..127 bitlik yükler
üzerinde CRC-32/IEEE'den daha iyi hata algılama özelliklerine sahiptir
(Koopman & Chakravarty 2004). SCTP (RFC 4960 §6.8), iSCSI veri özeti
(RFC 7143 §10.4.3), ext4/btrfs/f2fs/XFS dosya sistemleri ve Google Cloud
Storage nesne sağlama toplamları tarafından kullanılır. SSE4.2 / ARMv8
CRC32C donanım komutları bir sonraki içsel işlev (intrinsic) arkasında
~10× hızlandırma sağlayabilir.

## `xxhash` — XXH64 hızlı kriptografik olmayan özet {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

Yann Collet'in XXH64 algoritması. Kriptografik olmayan hız şampiyonu:
saf Verum'da ~3 GB/s (≥ 32 baytlık girdiler için 4 şeritli paralel
toplayıcı; daha küçük girdiler için seed + PRIME64_5; son 3 turlu çığ).
Akışlı çıktı her zaman tek seferlik çıktıya eşittir — `update` / `finalize`
yolu kuyrukları özdeş biçimde arabelleğe alır.

Facebook RocksDB blob dosyası bütünlüğü, LZ4 çerçeve biçimi içerik
sağlama toplamları, ClickHouse analitik sütun özetleme, Redis rax ve
Ceph tarafından kullanılır. Kriptografik **değildir** — saldırgan girdiler
kolayca çakışır.

## `murmur3` — MurmurHash3 (32 bit + 128 bit) {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011. Cassandra Murmur3Partitioner, Guava
`Hashing.murmur3_*`, Apache Spark bölümleme, Apache Commons Codec ve
Rust `fastmurmur3` ile aktarım uyumludur. İki varyant — özet tabloları
için 32 bit, ölçekte doğum günü çakışmaları önemli olduğunda 128 bit
(x64 varyantı).

XXH64 ile aynı «kriptografik değil» uyarısı geçerlidir — yalnızca
bölümleme anahtarları, BloomFilter parmak izleri ve tekilleştirme parmak
izleri için kullanın. Güvenilmeyen eşlere karşı SHA-256 veya HMAC
kullanın.

## `fnv` — FNV-1 ve FNV-1a (32 bit + 64 bit) {#fnv-fnv-1-and-fnv-1a-32-bit-64-bit}

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

Sıfır arama tablosuna ve en düşük başlangıç ek yüküne sahip Fowler–Noll–Vo
kriptografik olmayan özetler; kısa anahtarlar ve kompakt hedefler için
uygundur. Bir aktarım biçimi özellikle FNV-1 gerektirmediği sürece
`fnv1_*` yerine `fnv1a_*` (önce XOR, sonra çarp) tercih edin.

## Kaynaklar {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — bilgilendirici SHA-2
- [NIST CAVP test vektörleri](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
