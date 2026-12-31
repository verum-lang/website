---
sidebar_position: 9
title: "random — güvenli ve deterministik"
description: "Kriptografik olarak güvenli işletim sistemi entropisi (core.random.secure), bağlama (mount) yoluyla yeniden üretilebilir işlevsel ve durumlu PRNG'ler ile olasılık dağılımlarından (core.random.deterministic) ayrılır."
status: partial
status_detail: "İS CSPRNG yardımcıları (core.random.secure) ile deterministik PRNG'ler, dağılımlar, permütasyonlar ve karıştırma (core.random.deterministic), core-tests/random/{secure,deterministic} ve core-tests/math/random genelinde yorumlayıcı altında kapsanır; platformlar arası yerel AOT denkliği izlenmeye devam etmektedir."
locale: "tr"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/tr/docs/stdlib/random"
---

# `core.random` — Kriptografik ve deterministik rastgelelik {#core-random-cryptographic-and-deterministic-randomness}

`core.random`, **Katman 1.5 (byte-primitive)** düzeyinde yer alır ve rastgeleliği **kök yeniden dışa aktarım olmaksızın** bilinçli olarak iki alt modüle ayırarak her çağıranı güvenlik garantisini `mount` satırında bildirmeye zorlar:

## Rastgelelik modülü seçme {#choosing-a-randomness-module}

| Modül | Garanti | Tohumlanabilir / yeniden üretilebilir | Hata kipi | Kullanım alanı |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Önceki çıktılardan keyfi sayıda gözlemleyen bir saldırgan tarafından öngörülemez (İS CSPRNG). | Hayır | Kapalı hata (fail-closed): İS entropisi başarısız olursa süreç sonlanır (asla bir PRNG'ye geri dönmez). | Anahtarlar, nonce'lar, IV'ler, tuzlar, oturum belirteçleri, anahtar paylaşımı körleme, parola sıfırlama belirteçleri. |
| `core.random.deterministic` | Açık bir `UInt64` tohumundan bire bir akış yeniden üretimi; paralel görevler için işlevsel bölünebilir anahtarlar. | Evet | Saf hesaplama (geçersiz dağılım parametrelerinde doğrulama hatası). | Monte Carlo benzetimleri, özellik testleri, oyunlar, karıştırmalar, yeniden üretilebilir sayısal örnekleme. |

:::warning{title="Seçim kuralı"}
Bir saldırganın çıktıyı öngörmemesi gerekiyorsa `core.random.secure` kullanın. Bir çalıştırmanın bir tohumdan yeniden üretilmesi gerekiyorsa `core.random.deterministic` kullanın. `XorShift128` veya `PCG` çıktılarından yalnızca birkaçını gözlemlemek iç durumlarını açığa çıkarır — anahtarlar, nonce'lar, tuzlar veya belirteçler için asla `core.random.deterministic` kullanmayın.
:::

## Hızlı başlangıç {#quick-start}

`core.random.secure` aracılığıyla İS CSPRNG'sinden öngörülemez tamsayılar çekin ve `core.random.deterministic` aracılığıyla yeniden üretilebilir tohumlanmış akışlar veya bağımsız PCG alt akışları oluşturun:

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — İşletim sistemi CSPRNG'si {#core-random-secure-operating-system-csprng}

`core.random.secure`, `@intrinsic("random_u64")` (ve çalışma zamanı `RandomU64` / `RandomFloat` VBC işlemleri) aracılığıyla doğrudan platform CSPRNG'sinden bayt tamponlarını doldurur:

- **Linux:** `EINTR` yeniden denemeli doğrudan `getrandom(2)` sistem çağrısı (libc yok).
- **macOS:** `libSystem` üzerinden `getentropy(3)`.
- **Windows:** `BCryptGenRandom` (yorumlayıcı) / `ProcessPrng` (yerel AOT).
- **Desteklenmeyen hedefler:** anında süreç durdurma (saat tohumlu veya kullanıcı alanı geri dönüşü yoktur).

Hata döndürebilen bir bayt dilimi çekimine gereksinim duyan düşük seviyeli çalışma zamanı kodu `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>` kullanır.

### Güvenli API başvurusu {#secure-api-reference}

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Tüm `buf.len()` baytlarını yerinde taze İS CSPRNG baytlarıyla üzerine yazar. Sıfır uzunluklu listeler etkisizdir (tek başına `List.with_capacity(n)` değil, `List.from_elem(0_u8, n)` kullanın). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Yığın üzerinde ayrılmış sabit boyutlu bir bayt dizisinin üzerine `buf.len()` adet CSPRNG baytı yazar. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Herhangi bir değiştirilebilir bayt diliminin (veya alt diliminin) üzerine yerinde taze İS CSPRNG baytları yazar. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | `n` adet CSPRNG baytından oluşan yeni bir `List<Byte>` ayırır ve döndürür (`n <= 0` olduğunda boş bir `List` döndürür). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | İS CSPRNG'sinden tek bir kriptografik olarak güvenli işaretsiz tamsayı çeker. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Reddetme örneklemesi yoluyla `[0, bound)` aralığında tekdüze, yanlı olmayan kriptografik olarak güvenli bir tamsayı çeker (`bound <= 1_u64` ise `0_u64` döndürür). |

Üst düzey kriptografik API'ler (`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`) dahili olarak CSPRNG'den çeker; özel nonce'lar, tuzlar veya belirteçler oluştururken doğrudan `core.random.secure` çağırın:

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### Çalışma zamanı, donanım entropisi ve tel kodlama garantileri {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **Donanım destekli İS CSPRNG'leri:** Platform CSPRNG'leri donanım entropi kaynaklarından (x86 üzerinde RDRAND, ARM entropi yönergeleri ve İS kesme havuzları) yeniden tohumlanır ve NIST SP 800-90B gereksinimlerini karşılar.
- **IEEE 754 tekdüze kayan nokta çekimleri:** Çalışma zamanı `RandomFloat` çekimleri 53 kriptografik bitten `(bits >> 11) * 2^-53` hesaplar; böylece `[0.0, 1.0)` aralığındaki her temsil edilebilir ikili (dyadic) değer tekdüzedir ve yuvarlama asla `1.0` üretmez. Aralık ölçekli çekimler hem yorumlayıcı hem de yerel AOT indirmesi boyunca sayısal sınırları doğrular.
- **Kapalı hata (fail-closed) sözleşmesi:** İS entropisi elde edilemezse çalışma zamanı kısmi veya zayıf baytlar döndürmek yerine sonlanır.
- **`0xFF` kaçışlı VBC tel zarfı:** `RandomU64` ve `RandomFloat`, uzunluk ön ekli `0xFF` kaçışlı genişletilmiş işlem kodu zarfı içinde kodlanır ve yürütmeden önce artçı işlenen baytlarını ve eski kaçışsız işlem kodlarını reddeder.

## `core.random.deterministic` — Yeniden üretilebilir PRNG'ler ve dağılımlar {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` saf Verum'dur ve iki stili destekler:

1. **İşlevsel bölünebilir anahtarlar (`RandomKey`)** — paylaşılan değiştirilebilir durum olmadan deterministik paralel örnekleme için bağımsız alt anahtarlara bölünen JAX tarzı 128 bit anahtarlar.
2. **Emredici durumlu üreteçler (`XorShift128`, `PCG`, `Rng`)** — sıralı döngüler için değiştirilebilir üreteçler.

*(Dahili olarak `RandomKey` ve `XorShift128`, tohum genişletme ve anahtar bölme için özel bir SplitMix64 karıştırma işlevi kullanır; SplitMix64 dahili bir yardımcıdır ve herkese açık bir tür değildir.)*

### Üreteçler ve anahtarlar {#generators-and-keys}

#### `RandomKey` (işlevsel 128 bit anahtar) {#randomkey-functional-128-bit-key}

| Yöntem | İmza | Açıklama |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | 64 bitlik bir tohumu 128 bitlik bir `RandomKey` içine genişletir. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | İki bağımsız alt anahtara böler. Örneklemeden önce her zaman bölün; aynı anahtarı asla iki çekime geçirmeyin. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | `n` adet bağımsız alt anahtar üretir (paralel çalışanlar veya vektörleştirilmiş örnekler için). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Bir adım dizinini veya çalışan kimliğini deterministik olarak yeni bir alt anahtara karıştırır. |

#### `XorShift128` (durumlu XorShift128+, periyot $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Yöntem | İmza | Açıklama |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Durumu 64 bitlik bir tohumdan ilklendirir. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Sonraki 64 bit işaretsiz sözcük. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `[0.0, 1.0)` aralığında tekdüze `Float` (53 bit). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `[0.0, 1.0)` aralığında tekdüze `Float32` (24 bit). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | `[0, bound)` aralığında yanlı olmayan reddetme örneklemeli tamsayı (`bound == 0` ise `0` döndürür). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | En üst bitten tekdüze `Bool`. |

#### `PCG` (bağımsız akışlı PCG-XSH-RR 32/64) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Yöntem | İmza | Açıklama |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Bir PCG akışını ilklendirir (`inc = (stream << 1) \| 1`). Farklı `stream` kimlikleri aynı `seed` için bile istatistiksel olarak bağımsız diziler üretir. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Sonraki 32 bit permütasyonlu çıktı. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | İki `next_u32()` çekiminden birleştirilmiş 64 bit sözcük. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `[0.0, 1.0)` aralığında tekdüze `Float`. |

#### `Rng` (`RandomKey` üzerinde emredici sarmalayıcı) {#rng-imperative-wrapper-over-randomkey}

`Rng` bir `RandomKey` sarar ve her çekimde onu otomatik olarak böler:

- Yapıcılar: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Örnekleme yöntemleri: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Olasılık dağılımları {#probability-distributions}

17 işlevsel dağılım örnekleyicisinin tamamı bir `RandomKey` tüketir:

| İşlev | İmza | Dağılım ve notlar |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | `[0.0, 1.0)` üzerinde sürekli tekdüze. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | `[low, high)` üzerinde sürekli tekdüze. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Reddetme örneklemesiyle `[0, bound)` üzerinde ayrık tekdüze. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | `[low, high)` üzerinde ayrık tekdüze. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Box-Muller dönüşümüyle standart normal $\mathcal{N}(0, 1)$. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Normal $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | `[low, high]` üzerinde reddetme örneklemeli normal; `max_attempts` sonrasında son çekimi sıkıştırır. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | $\lambda$ oranlı üstel (ortalama $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | `p` olasılığıyla `true` döndüren tek deneme. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` adet bağımsız Bernoulli denemesi. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | İlk başarıdan önceki başarısızlıklar; `0.0 < p && p <= 1.0` doğrular (`p == 1.0` olduğunda `0` döndürür). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$); $\lambda < 30$ için Knuth algoritması, $\lambda \ge 30$ için normal reddetme; `lambda >= 0.0` doğrular. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Ahrens-Dieter ($\alpha < 1$) ve Marsaglia-Tsang ($\alpha \ge 1$) ile Gamma($\alpha, \beta$); `shape > 0.0 && rate > 0.0` doğrular. `core.math.special.gamma` ile çakışmamak için `gamma_sample` olarak adlandırılmıştır. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | İki bağımsız gama örneğinden `[0, 1]` üzerinde Beta($\alpha, \beta$). |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | `gamma_sample(key, k / 2.0, 0.5)` üzerinden $\chi^2(k)$. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | $\nu$ serbestlik dereceli Student $t$ dağılımı. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Ters CDF üzerinden Cauchy($x_0, \gamma$). |

### Karıştırma, permütasyonlar ve örnekleme {#shuffling-permutations-and-sampling}

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | `0..n` aralığının tekdüze Fisher-Yates permütasyonu. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | Yerinde Fisher-Yates karıştırması. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | `v` içinden tek bir tekdüze öğe. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | Yerine koymalı `n` bağımsız örnek. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `permutation` üzerinden `n` farklı örnek; `n <= v.len()` doğrular. |

### Yeniden üretilebilir Monte Carlo örneği {#reproducible-monte-carlo-example}

`RandomKey.fold_in` kullanmak, yürütme sırasından veya paralellikten bağımsız olarak her denemeye bağımsız bir alt anahtar verir:

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // çalıştırmalar arasında bit düzeyinde özdeş

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Bir RandomKey'i asla yeniden kullanmayın"}
`RandomKey` değerleri değiştirilebilir imleçler değil, deterministik tohumlardır. Aynı anahtarı iki çekime geçirmek (`uniform_01(key)` ve `uniform_01(key)`) özdeş sayılar üretir; her zaman `split()`, `split_n(n)` veya `fold_in(tag)` ile yeni alt anahtarlar türetin.
:::

### Emredici çoklu akış `PCG` ve `Rng` karıştırması {#imperative-multi-stream-pcg-and-rng-shuffling}

Sıralı döngüler veya bağımsız çalışan akışları yazarken anahtar bölmeyi otomatik yönetmek için farklı `stream` kimlikleriyle `PCG` veya `Rng` kullanın:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Aynı tohumdan iki bağımsız PCG akışı.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Durumlu Rng, her çekimde dahili RandomKey değerini otomatik olarak böler.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — yorumlayıcı altında `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` ve yanlı olmayan `secure_range` işlevlerini kapsar. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) ve [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — yorumlayıcı altında `RandomKey`, `XorShift128`, çoklu akış `PCG`, `Rng`, tüm dağılım örnekleyicilerini, permütasyonları, karıştırmayı ve örneklemeyi kapsar. |

## Ayrıca bakınız {#see-also}

- [`core.id`](/tr/docs/stdlib/id) — UUID, ULID, NanoID ve Snowflake tanımlayıcı üreteçleri.
- [`core.subtle`](/tr/docs/stdlib/subtle) — sabit zamanlı karşılaştırma ve gizli veri sıfırlama.
- [`core.hash`](/tr/docs/stdlib/hash) — kriptografik ve kriptografik olmayan özetler.
- [`core.math`](/tr/docs/stdlib/math) — temel işlevler, sabitler ve tensör örnekleme.
