---
sidebar_position: 9
title: "random — güvenli ve deterministik"
description: "Tek bir ad altında iki tür rastgelelik; böylece seçim mount satırında bir kez ve bilinçli olarak yapılır."
status: partial
locale: "tr"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
slug: "/tr/docs/stdlib/random"
---

# `core.random` — taşıdığı garantiye göre ayrılmış rastgelelik {#core-random-randomness-split-by-the-guarantee-it-carries}

Burada iki tür rastgelelik bulunur ve yanlış olanı seçmek sessiz, tam bir
başarısızlıktır: çıktı hem bir testte hem de bir hata ayıklayıcıda eşit
derecede rastgele görünür. Seçimin `mount` satırında bir kez ve bilinçli
olarak yapılabilmesi için tek bir ad altında yan yana dururlar.

| modül | garanti | kullanım alanı |
|---|---|---|
| `core.random.secure` | önceki çıktılardan herhangi bir miktarda görmüş bir saldırgan tarafından öngörülemez | gizli bilgi taşıyan her çekim: anahtarlar, nonce'lar, IV'ler, tuzlar (salts), oturum belirteçleri, anahtar paylaşımı körleme, sıfırlama belirteçleri |
| `core.random.deterministic` | bir tohum (seed) tüm akışı bire bir yeniden üretir | Monte Carlo, benzetim, özellik testleri, karıştırmalar (shuffles), tensör ilklendirme |

## Seçim kuralı {#the-choice-rule}

Bir saldırganın değeri öngörmemesi gerekiyorsa `secure` kullanın. Bir
çalıştırmanın bir tohumdan tekrarlanabilir olması gerekiyorsa
`deterministic` kullanın. Hiçbir şey ikisine birden ihtiyaç duymaz —
öngörülemez olması gereken bir çekim asla yeniden üretilebilir olamaz.

Hız, `deterministic` seçeneğine yönelmek için bir neden değildir: platform
CSPRNG'si bir arabellek üzerinde amorti edilmiş tek bir sistem çağrısına
mal olur ve her gerçek protokol özetlediğinden (hash) çok daha az
rastgelelik çeker.

`deterministic` (PCG, XorShift128+, SplitMix64) çıktılarından birkaçını
gözlemlemek iç durumunu açığa çıkarır; onu gizli herhangi bir şey için
kullanılamaz yapan — ve yeniden üretilebilir bir benzetim için tam olarak
kullanışlı kılan — şey de budur.

## `core.random.secure` {#core-random-secure}

`core.random.secure`, çalışma zamanı VBC rastgele işlemleri
(`@intrinsic("random_u64")` ile sunulan `RandomU64` ve `RandomFloat`)
aracılığıyla işletim sistemi CSPRNG'sinden çekim yapar. Hem Katman 0
yorumlama hem de Katman 1 AOT bu çekimleri denetlenmiş tek bir işletim
sistemi CSPRNG otoritesi üzerinden indirger:

- **Linux** → `EINTR` yeniden denemeli doğrudan `getrandom(2)` sistem çağrısı (libc yok).
- **macOS** → `libSystem` üzerinden `getentropy(3)`.
- **Windows** → `BCryptGenRandom` (Katman 0) / `ProcessPrng` (Katman 1 AOT).
- **Diğer hedefler** → süreç durdurma (saat tohumlu veya kullanıcı alanı PRNG yedeği yok).

Kayan nokta çekimleri, kriptografik 64 bitlik bir sözcüğün en üst 53
bitinden (`(bits >> 11) * 2^-53`) `[0.0, 1.0)` aralığında tekdüze bir
IEEE 754 `Float` çıkarır; böylece `[0.0, 1.0)` aralığındaki her temsil
edilebilir ikili (dyadic) değer eşit olasılıklıdır ve yuvarlama asla `1.0`
üretmez. Aralık ölçekli `RandomFloat` çekimleri sayısal `Float`/`Int`
sınırlarını doğrular (sayısal olmayan işlenenleri bir tür uyuşmazlığıyla
reddeder) ve hem yorumlayıcıda hem de yerel kod üretiminde kayan nokta
yazmaç türlendirmesini korur.

Hata verebilir bir bayt dilimi çekimine ihtiyaç duyan düşük düzey çalışma
zamanı ve ayırıcı kodu (örneğin `core.mem.init_encoding_keys` içinde yığın
işaretçisi-kodlama anahtarı tohumlama),
`core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`
çağrısı yapar. Bu, Linux'ta doğrudan `getrandom(2)` sistem çağrıları
yapar; Windows'ta `BCryptGenRandom` çağırır; macOS'ta ise hem Katman 0
hem de Katman 1 AOT'de `@intrinsic("sys_getentropy", buf, len)` aracılığıyla
dağıtım yapan `core.sys.darwin.libsystem.safe_getentropy(buf, len)`
üzerinden parçalar hâlinde alır (`0 <= len <= 256` ve `len > 0` için boş
olmayan `buf` doğrulanır). Katman 1 AOT'de `verum_sys_getentropy`, sıfır
doldurma taslağı olmadan ve belgelenmiş OS ABI'leri dışında libc
kullanmadan hedef-üçlü (target-triple) OS entropisini kullanır (Darwin
`getentropy` + `__error`, Linux `-EINTR` yeniden denemeli doğrudan
`SYS_GETRANDOM` satır içi sistem çağrısı, Windows `ProcessPrng` ve
desteklenmeyen hedeflerde `-ENOSYS`).

Bu OS CSPRNG'leri donanım entropisinden (x86'da RDRAND, ARM'da
`arch_get_random_*`, PMU rastgeleliği, fiziksel kesmeler) yeniden tohumlanır
ve `NIST SP 800-90B` rastgele bit üreteci gereksinimlerini karşılar.

### Rastgele baytlara ihtiyaç duyduğunuzda {#when-you-need-random-bytes}

Çoğu zaman buna ihtiyacınız olmaz — yüksek düzey API'ler bunu halleder:

- `X25519.generate_secret_key()` — CSPRNG'yi kullanır.
- `ml_kem_keygen(variant)` — CSPRNG'yi kullanır.
- `ml_dsa_sign(...)` — korumalı (hedged) imzalama için CSPRNG'yi kullanır.

Doğrudan ham rastgele baytlara ihtiyaç duyduğunuzda (örneğin, özel bir
protokol için bir nonce üretirken), `core.random.secure` içindeki
yardımcıları kullanın:

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // fixed-size form
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // dynamic-size in-place form

let salt: List<Byte> = secure_random_bytes(16); // allocating convenience form
```

Üçü de `core.random.secure` içindeki serbest fonksiyonlardır. `n`
uzunluğunda bir liste oluşturmak için `List.from_elem(value, n)` kullanın;
`fill_secure`'ün doldurduğu şey uzunluktur (`buf.len()` okur, bu nedenle
sıfır uzunluklu bir `with_capacity` listesi boş dönecektir).

Sabit boyutlu bir anahtar veya nonce için `fill_secure_array<N>` kullanın
ve bildirilen uzunluğunu `N` olarak sağlayın. Mevcut bir listeyi doldurmak
için `fill_secure`, veya `n` adet güvenli rastgele bayttan oluşan yeni bir
`List<Byte>` ayırmak için `secure_random_bytes(n)` kullanın. Başarısız bir
OS entropi çekimi, bu fonksiyonlardan herhangi biri çağırana dönmeden önce
süreci sonlandırır. Dolayısıyla anahtar ve nonce üreteçleri, sonuçlarını
yalnızca gerekli tüm çekimler başarılı olduktan sonra yayımlar.

### Kullanılmaması gerekenler {#what-not-to-use}

Kriptografik amaçlar için `core.random.deterministic` veya başka bir
kullanıcı alanı PRNG'si **kullanmayın**. Bunlar deterministiktir, yeniden
üretilebilirdir, hız için optimize edilmiştir — benzetim ve testler için
mükemmel, kripto için ölümcüldür.

Genel kural: **çıktı herhangi bir zaman anahtar, nonce, IV, tuz veya imza
rastgeleliği olarak kullanılacaksa**, `core.random.secure` içinden (veya
düşük düzey hata verebilir OS entropi çekimleri için
`core.sys.common.random_bytes` içinden) gelmelidir.

### Başarısızlık sessiz değildir {#failure-is-not-silent}

Güvenli rastgelelik isteği ya başarılı olur ya da süreç durur. Bilinçli
olarak hiçbir PRNG yedeği ve "en iyi çaba" yolu yoktur: bir çağıran güvenli
rastgelelik ister çünkü bir anahtar, nonce, tuz veya oturum belirteci buna
bağlıdır ve tahmin edilebilir bir yanıt hiç yanıt olmamasından daha
kötüdür — sessizce başarısız olur, her testi geçer ve bizim yerimize bir
saldırgan tarafından bulunur.

### Bayt kodu tel kodlaması ve denetimli işaretsiz aritmetik {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **`0xFF`-kaçışlı tel zarfı.** `RandomU64` ve `RandomFloat` uzunluk
  ön ekli `0xFF`-kaçışlı genişletilmiş işlem kodu (extended-opcode) zarfı
  içinde kodlanır ve çözücü bir zarf içindeki artçı işlenen baytlarını
  reddeder. Eski kaçışsız çıplak RNG işlem kodları yalnızca geçiş için
  çözülebilir kalır ve yeniden kodlanana kadar yürütmeden önce reddedilir.
- **Denetimli işaretsiz bölme ve mod alma.** Hem VBC yorumlayıcısında hem
  de yerel AOT indirgemesinde, işaretsiz tam sayı bölme ve mod alma
  (`UDivI` ve `UModI`) satır içi tam sayılar, kutulanmış 64 bit tam sayılar
  ve 128 bit tam sayılar genelinde işlenen türlerini denetler. Dar bir
  64 bit işaretsiz tam sayıyı 128 bit bir işlenenle karıştırmak 64 bitlik
  bit örüntüsünü sıfırla genişletir (işaret genişletmek yerine bit 63'ü
  korur), tam sayı olmayan işlenenler bir tür uyuşmazlığı hatası yükseltir
  ve sıfır bölen temiz bir şekilde sıfıra bölme hatası yükseltir.

## `core.random.deterministic` {#core-random-deterministic}

Yeniden üretilebilir üreteçler (PCG, XorShift128+, SplitMix64) ve olasılık
dağılımları (tekdüze, normal, üstel) ile karıştırma ve permütasyon
yardımcıları. Saf Verum ile yazılmıştır; bir `RandomKey` bir akışı
işlevsel ve paralelleştirilebilir kılar.

## Ayrıca bkz. {#see-also}

- [`core.subtle`](/tr/docs/stdlib/subtle) — sabit zamanlı karşılaştırma ve sıfırlama
- [`core.hash`](/tr/docs/stdlib/hash) — garantiye göre gruplanmış özetler
