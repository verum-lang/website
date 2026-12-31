---
sidebar_position: 1
title: math
description: "Katmanlı matematik yığını — libm, linalg, kalkülüs, tensörler, autodiff, sinir ağları (NN), SSM, ajanlar, saf matematik."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete) için geçer; bilimsel hesaplama (advanced, autodiff, checked, complex, internal, tensor dahil), sinir ağı/SSM/ajan, saf matematik ve ∞-topos (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) ve temel çerçeve alt ağaçları (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) kısmi yorumlayıcı kapsamına sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/tr/docs/stdlib/math"
---

# `core.math` — Matematik {#core-math-mathematics}

`core.math`, Verum'un katmanlı matematik kütüphanesidir: 10 katmanlı bir
bilimsel hesaplama yığınının yanı sıra saf matematik, ∞-topos ve temel
çerçeve (foundational-framework) dalını içerir. libm'sizdir — her skaler,
aşkın ve doğrusal cebir yordamı CPU intrinsikleri üzerine Verum ile
gerçeklenmiştir.

- **Halka katmanları** (`core/rings.toml`):
  - **Ring 2 (`data`)**: çekirdek matematik yığını (`core.math` ve
    `core.math.frameworks.msfs.key_symbols`).
  - **Ring 3 (`runtime`)**: çalışma zamanı ve vektör köprüsü alt modülleri
    (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Ring 5 (`domain`)**: dış çerçeve-aksiyom katalogları ve öz tanıma
    (`core.math.frameworks`, `core.math.foundations`).
- **Bağlama (mount) yolları:** `core.math`, Katman 0–7 içindeki yaygın
  kullanılan öğeleri yeniden dışa aktarır veya tekil alt modülleri doğrudan
  içe aktarabilirsiniz (`core.math.linalg`, `core.math.calculus`,
  `core.math.big_uint`, `core.math.coding`, `core.math.hott` ya da
  `core.math.frameworks` gibi).
- **Alternatifler yerine `core.math` seçimi:** kullanışlı tensör/eğitim
  yardımcıları için `core.math.simple`, açık döşeme, arabellekler ve özel
  CPU çekirdekleri için `core.math.advanced`, ham taşınabilir SIMD şeritleri
  için `core.simd` ve skaler sözde rastgele veya kriptografik olarak güvenli
  rastgele sayı üretimi için `core.random` kullanın.

## `core.math` alanı seçme {#choosing-a-math-domain}

| İş yükü | Başlangıç noktası | Halka | Tipik giriş noktaları |
|---|---|---|---|
| Skaler matematik, tamsayı aritmetiği, büyük tamsayılar, bit vektörleri | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, Öklid/taban/tavan bölme |
| Vektörler, matrisler, ayrıştırmalar, sayısal kalkülüs | `linalg`, `calculus`, `complex` | Ring 2 | Matris işlemleri, devrik, sayısal integral/türev |
| Tensörler, otomatik türevlendirme, sinir ağları, SSM'ler | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, ileri/geri autodiff, katmanlar |
| Dağıtık toplu işlemler ve vektör PRNG | `distributed`, `random_vec` | Ring 3 | Toplu işlem üstverisi, bölünebilir vektör RNG |
| Saf matematik, HoTT/küpsel, ∞-topos ve çerçeve aksiyomları | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | Yollar, fibrasyonlar, epistemik kuramlar, OWL 2 FS |

## Hızlı başlangıç {#quick-start}

Odaklanmış bir alt modülü doğrudan bağlayın — burada Öklid/taban bölme ve sayı kuramı işlemleri için `core.math.integers`:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Modül durumu {#module-status}

Denetlenen her `core.math.*` modülü, [ortak durum kuralı](./status-convention.md#status-keywords)
altında `core-tests/math/` içinde uyumluluğu izler:

| Modül | Durum | Uyumluluk paketi |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — `DivMode` varyantları, Öklid/taban/tavan bölme, EBOB/EKOK (GCD/LCM) ve modüler aritmetik |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — `RandomKey` oluşturma ve bölünebilir PRNG anahtar işlemleri |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` ve ajan durum ilkelleri |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — `BigUint` keyfi duyarlıklı işaretsiz aritmetik |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — sabit genişlikli bit vektörü kurucuları ve işlemleri |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — matris devriği (transpose) ve doğrusal cebir veri yüzeyi |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — gözlemsel tür kuramı `OttType` yüzeyi |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — MSFS katmanlama `Stratum` varyantları ve etiketleri |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — yorumlayıcı ve AOT üzerinde bayt dilimleri, tamsayı taşıyıcıları, depolama sahipliği, tür dönüşümleri, adımlı görünümler ve sınırlar |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — `exp`, `exp2`, `expm1`, `ln` ve `log2` için bit düzeyinde birebir karşılaştırmalar |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — ileri/geri otomatik türevlendirme alt kümesi |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — toplu iletişim türleri ve üstveri |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — yorumlayıcı ve AOT altında işaretli uç değerler, beraberlikler (ties) ve büyüklükler |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` ve denetimli/doyurmalı `Int64` işlemleri |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — sonlu kategoriler, nesneler, morfizmalar ve bileşim araması |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — türevlenebilir taşıyıcılar, GPU tanımlayıcıları, sinir ağı `Module` protokolü, RAG/koruma kuralı/SSM ilkelleri ve vektör PRNG |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) içindeki saf matematik, ∞-topos ve kategorik paketler; cebirsel/topolojik/analitik yapıları, HoTT/küpsel yolları, yapışkan modaliteleri, Kan genişlemelerini, Day konvolüsyonunu, kuantum mantığı yoğunluk matrislerini, simpleksel/model/∞-kategori/∞-topos protokollerini, Giry sigma-cebirlerini, sentetik diferansiyel geometriyi ve epistemik/Diakrisis/MSFS taşıyıcı tanıklarını kapsar |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) içindeki çerçeve-aksiyom taşıyıcı paketleri; katastrof sınıflandırmasını, epistemik etiketleri, OWL 2 FS türlerini/sayımlarını, kanonik çerçeve kayıt defteri tekilliğini ve kategorik/geometrik tanık protokollerini kapsar |

## Katman genel bakışı {#layer-overview}

`core/math/` içindeki düz alt modüller tekil `.vr` dosyalarıdır (sonda `/`
yoktur); yalnızca `frameworks/`, `foundations/`, `rich_s/` ve
`s_definable/` alt dizinlerdir.

```text
Katman 9  Ajanlar, koruma kuralları ve RAG          agent  guardrails  rag
Katman 8  Durum uzayı modelleri ve dağıtık         ssm  distributed (Ring 3)
Katman 7  Sinir ağları                             nn
Katman 6  Otomatik türevlendirme                   differentiable  autodiff
Katman 5  GPU / hızlandırıcı                       gpu
Katman 4  Tensör sistemi                           tensor
Katman 3  Sayısal analiz ve vektör rastgeleliği    calculus  random_vec (Ring 3)  (skaler PRNG: core.random.deterministic)
Katman 2  Doğrusal cebir (BLAS tarzı)              linalg
Katman 1  Skaler matematik                         constants  elementary  hyperbolic  special
Katman 0  Temel                                    ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Saf matematik:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**∞-Topos temelleri:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Temel ve çerçeve paketleri:** `frameworks/`, `foundations/`, `rich_s/`,
`s_definable/` alt dizinleri ile üst düzey Diakrisis ve MSFS modülleri
(`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`, `syn_mod`,
`syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**Diğerleri:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Katman 0 — Temel {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

Ayrıştırma fonksiyonları üç açık alana sahip kayıtlar döndürür. `sign`
negatif işaret biti için `true` değerini alır. `exponent` işaretsiz
kaydırılmış (biased) üs alanıdır. `mantissa` saklanan kesir bitlerini
içerir. İlgili birleştirme fonksiyonu aşağıda gösterilen kayıt türünü kabul eder.

| Biçim | Ayrıştır | Kayıt | Birleştir |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` ve `classify_f32` sıfır, alt-normal (subnormal), normal,
sonsuz ve NaN değerlerini ayırt eder. Modül ayrıca ilgili yüklemleri,
buna ek olarak `signbit` ve `copysign` işlevlerini sağlar. Binary64 için
`next_up` ve `next_down` seçilen yöndeki bitişik temsil edilebilir değeri
döndürür. `ulp_distance` temsil edilebilir adımları sayar, her iki işaretli
sıfırı eşit kabul eder ve girdilerden biri NaN ise `UInt64.MAX` döndürür.

`core.intrinsics.conversion.f64_from_bits` intrinsiki bir `UInt64` değerini
binary64 olarak yeniden yorumlar. Yerel bit dönüştürmeleri (bitcast) ve
serileştirilmiş kayan nokta sabitleri NaN yükleri (payload) dahil tüm 64 biti
korur.

Yorumlayıcı yazmaçları her sonlu değeri, sonsuzu ve sinyal veren NaN’ı
(signalling NaN) korur. Sessiz bir NaN (quiet NaN) için işaret ve düşük 48
kesir biti her zaman korunur. Üst üç yük biti (50 ile 48 arasındaki kesir
bitleri) hangi sessiz NaN’ların tam olarak sığacağını belirler. Pozitif bir
sessiz NaN, bu bitler sıfır olduğunda sığar. Negatif bir sessiz NaN ise
sıfırdan altıya kadar olan değerler için sığar. Kalan iki durumdan herhangi
biri için açık bir bit dönüştürme veya kayan nokta sabiti yüklemesi yazmaç
sınırını bildirir. Aritmetik sonuçlar, bir betikten veya dış çağrıdan içeri
aktarılan kayan noktalı sayılar ve paketlenmiş depolamadan okunan kayan
noktalı sayılar, `f64_to_bits` değeri gözlemlediğinde bu üç biti zaten
temizlenmiş olarak bulundurabilir.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

Modül `sqrt(x: Float) -> Float` ve `sqrtf(x: Float32) -> Float32`
fonksiyonlarını dışa aktarır. Her ikisi de sıfırın işaretini korur.
Pozitif sonsuz için pozitif sonsuz, sıfır olmayan negatif girdiler için NaN
döndürürler. Yorumlayıcı ve yerel kod, bildirilen duyarlılıkta bir karekök
kullanır.

`hypot(x, y)` ve `hypotf(x, y)` iki boyutlu bir vektörün uzunluğunu hesaplar.
Bileşenlerden biri sonsuz ise, diğer bileşen NaN olsa bile sonuç pozitif
sonsuzdur. İki sıfır bileşeni pozitif sıfır verir.

`cbrt(x)` ve `cbrtf(x)` gerçek küpkökü hesaplar. Sıfırın ve sonsuzun
işaretini korurlar ve negatif sonlu girdileri kabul ederler.

Bu dört fonksiyon tam sayı anlamlı kısımları (significand) üzerinde çalışır
ve en yakın temsil edilebilir sonuca bir kez yuvarlar; eşitlik durumunda
çift anlamlı kısmı seçer. Sonu `f` ile biten adlar `Float32` alır ve
döndürür. Diğer ikisi `Float` (binary64) kullanır.

Doğal üstel `exp(x)`, *e* üzeri *x*’i hesaplar. İki tabanlı üstel
`exp2(x)`, iki üzeri *x*’i hesaplar. İkisi de binary64 kullanır. Karşılık
gelen binary32 fonksiyonları `expf(x)` ve `exp2f(x)`’tir. Dördü de
sıfırın her iki işareti için bir, negatif sonsuz için sıfır ve pozitif
sonsuz için pozitif sonsuz döndürür. NaN girdiler NaN üretir.

*e* üzeri *x* eksi bir için `expm1(x)`, binary32 için `expm1f(x)`
kullanın. Bu fonksiyonlar yuvarlamadan önce bir çıkarır. Bu, önce üsteli
yuvarlamanın tam olarak bir verebileceği sıfıra yakın küçük sonuçları korur.
Her ikisi de sıfırın işaretini korur. Negatif sonsuz −1’e, pozitif sonsuz
pozitif sonsuza ve NaN ise NaN’a eşlenir.

Gerçeklenim sonucu tam sayı aritmetiği ile sınırlar. Doğal üstel için,
önce ln(2)’nin bir katını çıkardıktan sonraki kalanı çevreler (enclose).
Alt-normal sonuçlar dahil olmak üzere her iki uç nokta aynı değere
yuvarlanana kadar duyarlılığı artırır. Uç noktalar uyuşmadan duyarlılık
bütçesi tükenirse işlem panikler.

Kalan trigonometrik (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`,
`atan2`), hiperbolik (`sinh`, `cosh`, `tanh`), logaritmik (`ln`, `log2`,
`log10`, `ln1p`) ve üs alma (`pow`) fonksiyonları — bunların binary32 `*f`
karşılıklarıyla birlikte — benzer şekilde `core/math/ieee754_deterministic.vr`
içinde, yalnızca kayıtlı `sqrt_f64`/`sqrt_f32` ve
`f{32,64}_{to,from}_bits` intrinsikleri üzerine kurulu uyarlanabilir sabit
noktalı çevrelemeler (fixed-point enclosures) kullanılarak saf Verum ile
gerçeklenmiştir. Tam bit düzeyinde kesin yuvarlama gerektirmeyen daha hızlı
genel amaçlı aşkın fonksiyonlar için `core.math.libm` veya
`core.math.elementary` modüllerine bakın.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory mod_pow sağlar
```

`gcd`, `gcd_binary` ve `lcm` negatif olmayan işaretli tam sayılar döndürür.
Sonuç `Int.MAX` değerini aşarsa paniklerler. Denetlenen `try_gcd` ve
`try_lcm` biçimleri `Maybe<Int>` döndürür. Örneğin, `try_gcd(Int.MIN, -12)`
`Some(4)` döndürür ve `lcm(0, Int.MIN)` sıfır döndürür.

`gcd_magnitude(a, b)` tam böleni `UInt64` olarak döndürür. Aynı işlev
`core.math.number_theory.gcd` olarak da mevcuttur. `(Int.MIN, 0)` için
bölen 9223372036854775808’dir. `UInt64` sonuçlu en küçük ortak kat hesaplamak
için `try_lcm_magnitude(a, b)` kullanın. Çarpım `UInt64.MAX` değerini
aştığında `None` döndürür.

`core.math.number_theory.prime_factors` büyüklüğü çarpanlarına ayırır ve
her asal sayıyı katlılığına göre yineler. `Int.MIN` için 63 adet iki
döndürür. `IntFraction.try_new(p, q)` işaretli aralıkları test etmeden
önce her iki bileşeni sadeleştirir. Sıfır payda için veya her iki bileşeni
`Int` içinde kalarak pozitif paydaya sahip olamayan sadeleştirilmiş bir
kesir için `None` döndürür.

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

Taşmaya karşı güvenli aritmetik sarmalayıcıları (intrinsikler üzerinde ince
bir katman, ancak değişmezleri belgelemek için iyileştirme türlerini kullanır).

### `math.big_uint` {#math-biguint}

Sondaki sıfır uzuvları olmayan normalleştirilmiş little-endian
`List<UInt32>` uzuvları olarak depolanan keyfi duyarlıklı işaretsiz tam
sayılar (`BigUint`; `BigUint.zero()` sıfır uzva sahiptir). Sabit 64 bitlik
tam sayıların yetersiz kaldığı açık anahtarlı RSA/DH doğrulaması ve modüler
aritmetik için tasarlanmıştır.

| Öğe | İmza | Anlambilim |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Toplamsal ve çarpımsal birim elemanlar |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | 64 bitlik işaretsiz bir tam sayıdan oluşturur |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Big-endian tel baytlarını çözer (baştaki sıfır baytlarını soyar) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | `target_len` uzunluğuna soldan sıfır doldurarak big-endian kodlar; negatifse veya `bit_len()` sığmıyorsa `Maybe.None` döndürür |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `self` hiç uzva sahip değilse `true` |
| `BigUint.bit_len` | `fn(&self) -> Int` | En yüksek ayarlı bitin konumu (sıfır için `0`) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Üç yönlü karşılaştırma (`-1`, `0`, `+1`) ve değer eşitliği |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Tam işaretsiz toplama |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Alttan taşmada (`a < b`) `Maybe.None` döndürür |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Okul yöntemi `O(n · m)` uzuv çarpımı |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Normalleştirilmiş `2^32` tabanlı uzun bölme (Algoritma D); `m.is_zero()` ise `BigUint.zero()` döndürür |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | `n` bit sola mantıksal kaydırma |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Her adımda `modulus` değerine göre indirgeyen sağdan sola ikili kare-ve-çarpma |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="Sabit zamanlı değildir"}
`core.math.big_uint`, değişken zamanlı okul yöntemi çarpımı ve dala bağlı
modüler üs alma uygular. Açık anahtar doğrulaması ve açık üsler için
uygundur; hassas üsler üzerinde gizli anahtar imzalama veya şifre çözme
için uygun değildir.
:::

### `math.libm` {#math-libm}

Sıfır C kütüphanesi bağımlılığıyla yukarıdaki bit düzeyindeki ilkellerin
üzerine kurulmuş saf Verum skaler matematik kütüphanesi (`sin`, `cos`, `exp`,
`log`, `pow` vb.). `core.math.libm.atan` ve `atan2`, `|x| = 1` yakınında
kısa bir polinom serisi kullanır; aralık indirgemeli `atan`/`atan2` için
`core.math.elementary` veya doğru yuvarlanmış sonuçlar için
`core.math.ieee754_deterministic` tercih edin.

---

## Katman 1 — Skaler matematik {#layer-1-scalar-math}

### Karmaşık sayı çarpımı {#complex-multiplication}

`core.math.complex.Complex<T>`, bileşenler `Copy` uyguladığında ve toplama,
çıkarma ile çarpmanın her biri `T` döndürdüğünde `left * right` işlemini
destekler. Örneğin, `Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` ifadesi
`Complex<Int>.new(-7, 22)` sonucuna eşittir.

`Clone` uygulayan bileşenler için `left.product(&right)` her iki işleneni
ödünç alır ve klonlanmış bileşenlerini çarpar. Bileşen türü bir klonun
alıcısından ödünç alabiliyorsa işlenenleri canlı tutun. `left.scale(&factor)`
her iki bileşeni de `T` türünde ödünç alınmış bir skalerle çarpar.

:::note{title="Skaler matematik davranışı ve duyarlılık"}

Kayıtlı `core.math.elementary` kontrolleri, seçilen fonksiyonu varsayılan
değerli bir sonuçtan ayırt etmek için sıfır olmayan girdiler kullanır:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Bunların her biri doğru sayıdır. Kalan sapmalar yanlış bir çağrılan
fonksiyon değil, olağan duyarlılık farkıdır: `exp`, `expm1` ve `log`
yaklaşık dokuz anlamlı basamağa ulaşır; bu da platformun libm’si yerine
bu yığının saf Verum gerçeklenimidir.

`atan`, `(−π/2, π/2)` aralığını korumak ve `|x| = 1` yakınında kısa bir
Taylor serisinin yavaş yakınsamasından kaçınmak için aralık indirgemesi
kullanır. Kayıtlı karşılaştırmalar şunları verir:

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

`[−40, 40]` aralığındaki kayıtlı en büyük hata `1.65e-10`’dur; bu tüm
kayan noktalı girdiler üzerinde bir garanti değil, sınırlı bir sayısal
kontroldür. `atan2` aynı gerçeklenimi kullanır.

**Üç `atan` gerçeklenimi.** `core.math.elementary.atan` / `atan2` aralık
indirgemesi kullanır ve yaklaşık `1.65e-10` doğruluğa ulaşır (`atan(1.0) ≈ 0.7853981636`);
`core.math.libm.atan` / `atan2` `|x| = 1` yakınında kısa bir Taylor serisi
değerlendirir (`atan(1.0) ≈ 0.7543`); ve `core.math.ieee754_deterministic.atan` /
`atan2` doğru yuvarlanmış binary64 sonuçları için uyarlanabilir sabit
noktalı çevrelemeler kullanır (`atan(1.0) = 0.7853981633974483`). Yalın bir
`mount core.math.*` ifadesi `core.math.elementary` modülüne çözümlenir;
katı yuvarlama önemli olduğunda modülü açıkça adlandırın.

`core.math.elementary.asin` ve `acos` `[−1, 1]` aralığındaki değerleri alır
ve radyan döndürür. `0.5` değerinde sonuçlar kayan nokta duyarlılığına kadar
π/6 ve π/3’tür. `1` yakınında `acos` küçük açıyı doğrudan hesaplar. Aralığı
bilinmeyen bir girdi için `asin_safe` ve `acos_safe`, NaN veya aralık
dışındaki bir değer için `None` döndürür.
:::

### `math.constants` {#math-constants}

Matematiksel tanım kümeleri için temel binary64/binary32 sabitleri ve
iyileştirme türü takma adları:

| Sembol | Tanım / Değer | Tanım kümesi veya görev |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | `Float` sabitleri | Dairesel, üstel ve altın oran sabitleri (ayrıca `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | `Float` IEEE 754 sabitleri | Binary64 özel değerleri ve sınırları (ayrıca `Float32` için `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Açık aralık `(0, 1)` (`Probability`, `MathProbability` takma adıdır) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Kapalı aralık `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Radyan cinsinden asal açı `[-π, π)` |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Radyan cinsinden negatif olmayan açı `[0, 2π)` |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Korelasyon katsayısı `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Negatif olmayan tam sayı, pozitif tam sayı ve pozitif matris boyutu |

### `math.elementary` {#math-elementary}

```verum
// Trigonometry
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Exponentials & logs
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Powers & roots
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Rounding
floor / ceil / round / rint / trunc / fract

// Min/max/clamp
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Fused operations
fma(a, b, c)                            // (a*b + c) with single rounding
lerp(a, b, t)                            // linear interpolation
inverse_lerp(a, b, x) -> Float           // where x sits in [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // remap x from [lo1, hi1] to [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Safe variants — return Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

`core.math.elementary` (`exp`, `log`, `sqrt`) üzerine kurulu saf Verum
hiperbolik ve ters hiperbolik fonksiyonları.

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

`core.math.elementary` üzerine kurulu saf Verum özel fonksiyonları
(Lanczos / Stirling yaklaşımları ve seri açılımları).

---

## Katman 2 — Doğrusal cebir {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` satır öncelikli (row-major) bir liste
alır. Her iki boyut da negatif olmamalı, çarpımları `Int` içine sığmalı ve
liste tam olarak o kadar elemana sahip olmalıdır. Boş bir liste sıfır satırlı
veya sıfır sütunlu bir matrisi temsil edebilir. `get(row, col)` ve
`set(row, col, value)` her iki koordinatın da kendi ekseni içinde olmasını
gerektirir. Sınır dışı bir koordinat panikler.

`transpose()` herhangi biri sıfır olduğunda bile satır ve sütun sayılarını
yer değiştirir. `m`’ye `k` bir matris ile `k`’ya `n` bir matris üzerindeki
`matmul()` satır öncelikli düzende `m`’ye `n` bir matris döndürür. `k` sıfır
olduğunda her çıktı girdisi toplama etkisiz elemanıdır. `matvec()` de her
çıktı satırı için aynı kuralı izler.

`Vector.get(i)` ve `Matrix.get(row, col)` elemanı değer olarak döndürür.
Her ikisi de sınır dışı bir dizinde panikler. `@noescape &self` alıcıları,
kapsayıcının paylaşılan ödünç alınmasını çağrıyla sınırlar. Döndürülen
elemanda saklanan tüm referanslar özgün yaşam sürelerini korur.

`Vector.get_ref(i)` ve `Matrix.get_ref(row, col)` saklanan elemana
paylaşılan bir referans döndürür. Her ikisi de alt sınırı dahil olmak üzere
her dizini denetler. Doğrusal/afin (affine) bir elemanı sahibi üzerinden
incelemek için bu erişimcileri kullanın. Kopyalanabilir bir eleman için
`Vector.get_or(i, default)`, dizin sınırlar içindeyse elemanı, aksi halde
sağlanan değeri döndürür.

Her iki kapsayıcıda da `clone()`, `T: Clone` gerektirir ve elemanın klon
gerçeklenimini çağırır. `Vector.swap(&mut other)` eşit uzunluktaki
vektörlerin dayanak listelerini değiş tokuş eder. `Matrix.swap_rows(i, j)`
iki satırı yerinde değiş tokuş eder. Her iki değiş tokuş da klon
gerçeklenimi olmayan elemanları destekler.

`gemv`, `Transpose.NoTrans`, `Transpose.Trans` ve `Transpose.ConjTrans`
değerlerini kabul eder. `m` satırlı ve `n` sütunlu bir matris için
devrik çarpım `m` girdi elemanı okur ve `n` çıktı elemanını günceller.
Şekil uyuşmazlığı panikler.

`gemm`, `C = α op(A) op(B) + β C` işlemini hesaplar. İki devrik bayrağı
bağımsız olarak özgün matrisi, devriğini veya karmaşık eşlenik devriğini
seçer. İç boyutlar uyuşmalı ve `C` ortaya çıkan satır ve sütun sayılarına
sahip olmalıdır. Boş bir iç boyutla işlem `C`’yi `β` ile ölçekler.

`trsm`, `B`’nin üzerine soldan `op(A) X = α B` veya sağdan
`X op(A) = α B` çözümünü yazar. Üçgen bayrağı, devrik alınmadan önce
saklanan kare matris `A`’yı tanımlar. `DiagonalType.Unit` köşegenini birler
olarak ele alır.

`syrk`, bir kare çıktının seçilen üçgenini `α A Aᵀ + β C` veya
`α Aᵀ A + β C` ile günceller. Karşı üçgen özgün girdilerini korur. Bu
simetrik çarpım, çağıran `Transpose.ConjTrans` sağlasa bile olağan devriği
kullanır.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` ve `Matrix<T>` çalışma zamanı boyutlarına sahiptir.
`StaticVector<T, N>` ve `StaticMatrix<T, M, N>` pozitif boyutlarını
`meta USize` parametreleri olarak taşır. `StaticMatrix.from_rows` tam
olarak `N` elemanlı `M` satır alır. `into_rows()` çağrısı matrisi tüketir
ve satırları özgün sıralarında döndürür.
VBC yorumlayıcısı bu sabit satırları çıkarmayı destekler. Bunları çıkarıp
dizinleyen bir programın yerel derlemesi, kontrol akışı boyunca döndürülen
dizinin depolamasını kanıtlarken durabilir.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Level 1 (vector ops)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // index of max |element|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Level 2 (matrix-vector)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // triangular solve
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // symmetric rank-1

// Level 3 (matrix-matrix)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Decompositions
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Solvers
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` her sütunda büyüklüğe göre bir pivot seçer. `T` matris
eleman türüdür ve `R` normu tarafından döndürülen gerçek sayı türüdür.
Ardışık sağ taraflar için aynı kare çarpanla `lu_solve` kullanın. Üst
çarpanın köşegeninde tam bir sıfır bulunması `lu_solve` işlevinin
paniklemesine neden olur. `solve<T, R>` tekil bir kare matris için
`Maybe.None` döndürür. `inverse<T, R>` tek bir LU çarpanlarına ayırma ile
tersin her sütunu için çözüm yapar ve tekil bir matris için yine
`Maybe.None` döndürür.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` simetrik pozitif tanımlı bir kare matrisi alt üçgenini
kullanarak çarpanlarına ayırır. Pozitif olmayan bir pivot `Maybe.None`
döndürür. Aynı matrisle başka bir sistemi çözmek için çarpanı
`cholesky_solve` işlevine geçirin.

En az sütun sayısı kadar satırı olan gerçek bir matris için `qr_solve`, en
küçük kareleri çözmek amacıyla Householder QR çarpanlarına ayırmasını
kullanır. Tam sütun mertebesi için artık (residual), girdinin sütunlarına
dik olur. Üçgensel çarpanın bir köşegen girdisinin büyüklüğü en fazla makine
epsilonu kadar ise, `qr_solve` o çözüm bileşenini sıfıra ayarlar.

`m` satırlı ve `n` sütunlu sonlu gerçek bir matris için
`svd(&a).into_factors()` `(u, values, vt)` döndürür. `k = min(m, n)` ile
`u` `k` adet ortonormal sütuna sahiptir, `values` azalan düzende `k` adet
negatif olmayan tekil değer içerir ve `vt` tam `n`’ye `n` devrik sağ
çarpandır. `u`, `values` köşegeni ve `vt`’nin ilk `k` satırının çarpımı
`a`’yı yeniden kurar.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` en büyük tekil değerin en küçük tekil değere oranının
`Maybe.Some` değerini döndürür. Boş bir spektrum veya sıfır olan en küçük
tekil değer `Maybe.None` üretir. `cond(&a)` boş bir spektrumda panikler.
Tekil bir matris için skaler türünde biri sıfıra böler. `Float` ve `Float32`
pozitif sonsuz döndürür. `rank(&a, tol)` kesinlikle negatif olmayan mutlak
toleransın üzerindeki tekil değerleri sayar. `null_space(&a, tol)` sütunları
ilgili sağ sıfır uzayı için bir ortonormal taban oluşturur.

Sonlu simetrik bir kare matris için `eigh(&a).into_eigenpairs()` azalan
düzende özdeğerleri ve sütunları bunlara karşılık gelen özvektörler olan bir
matrisi döndürür. Asimetrik bir girdi bir doğrulamayı (assertion) tetikler.
`into_eigenvalues()` aynı ayrıştırmayı tüketir ve yalnızca özdeğerlerini
`List<T>` olarak döndürür.

Sonlu gerçek bir kare matris için `schur(&a).into_factors()` `(t, z)`
döndürür. `z`’nin ortogonal sütunları `a z = z t` eşitliğini sağlar.
`t`’nin köşegeni gerçek bire bir bloklar ve eşlenik çiftler için ikiye iki
bloklar içerir. `eig(&a).into_parts()` blok düzeninde gerçek ve sanal
kısımların paralel vektörlerini döndürür. Her eşlenik çift önce pozitif
sanal kısmını listeler. Schur yinelemesi yineleme sınırına ulaşırsa panikler.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` normalize edilmiş tümü birlerden oluşan
vektörle başlar. `a v − λ v` Öklid normu en fazla `tol` olduğunda veya
yineleme bütçesi tükendiğinde durur. `inverse_iteration(&a, sigma, max_iter, tol)`
`a − sigma I` çarpanlarına ayırmasını yeniden kullanır. Yalnızca işaretle
ayrılan ardışık birim vektörler aynı yönü temsil eder. Tekil bir kaydırılmış
çözüm panikler.

---

## Katman 3 — Sayısal analiz ve rastgelelik {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Differentiation
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // second derivative, O(h²)
diff_central_5pt(f, x, h) -> Float           // 5-point stencil, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // central difference with optimal_h
richardson(f, x, h, order: USize) -> Float   // order in 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Integration
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // requires positive even n
simpson38(f, a, b, n: USize) -> Float        // requires positive n divisible by 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2-, 3-, or 5-point (defaults to 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// ODE solvers — system dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Root finding
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // carries the last approximation

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // explicit derivative df
newton(f, x0, tol, max_iter: USize) -> RootResult               // derivative-free (central diff)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Optimisation
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

`newton` ve `newton_raphson` arasındaki ayrıma dikkat edin: `newton`
türevsizdir ve `optimal_h(x)` kullanarak merkezi farklar yoluyla `f'(x)`
değerine yaklaşır; `newton_raphson` ise analitik bir `df` türevi kabul eder.
Her kök bulucu `RootResult` (`Found(x)` veya `NoConvergence(last)`) ve her
eniyileyici `OptimResult` (son nokta `x`, amaç değeri `f_val`, yakınsama
bayrağı `converged` ve `iterations` alanlarını taşır) döndürür.

### Rastgele örnekleme (`core.random.deterministic`) {#mathrandom}

Deterministik sözde rastgele üreteçler ve skaler/liste dağılımları
`core.random.deterministic` (Ring 1.5) içinde yer alır.
`core.math.linalg.Vector<Float>` döndüren veya ödünç alan vektör değerli
örnekleyiciler ise `core.math.random_vec` (Ring 3, aşağıda belgelenmiştir)
içinde ayrı olarak bulunur.

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// RAW GENERATORS — a stream of bits, nothing else.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // two words: seed and stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// SAMPLING — `Rng` is a RECORD holding a key, and it owns the
// stateful distribution methods. The raw generators above do NOT have these.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```
```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="core.random.deterministic içindeki anahtar alan skaler ve liste örnekleyicileri"}
`Rng`, `RandomKey` (`{ high: UInt64, low: UInt64 }`) etrafında durumlu bir
sarmalayıcıdır; `XorShift128` ve `PCG` gibi ham üreteçler ise ayrı
türlerdir. `core.random.deterministic` içindeki durumsuz anahtar alan serbest
işlevler arasında `uniform_01`, `uniform`, `uniform_int`,
`uniform_int_range`, `normal_01`, `normal`, `truncated_normal`,
`exponential`, `bernoulli`, `bernoulli_vec` (`List<Bool>` döndürür),
`geometric`, `poisson`, `gamma_sample`, `beta_sample`, `chi_squared`,
`student_t`, `cauchy`, `permutation`, `shuffle_vec`, `choice`,
`choice_with_replacement` ve `choice_without_replacement` yer alır.

`Vector<Float>` örnekleyicileri — `categorical`, `categorical_logits`,
`multinomial` ve `*_vec` vektör üreteçleri dahil — `core.random.deterministic`
yerine `core.math.random_vec` içinde yer alır.
:::

### Vektör örnekleyicileri (`core.math.random_vec`, Ring 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec`, `core.random.deterministic.RandomKey` (Ring 1.5)
ile `core.math.linalg.Vector<Float>` (Ring 2) arasında köprü kurar; bu
nedenle katı aşağı yönlü halka bağımlılıklarını korumak üzere **Ring 3 (`runtime`)**
katmanına yerleştirilmiştir. Her işlev, sağlanan `RandomKey` değerini
`key.split_n(...)` aracılığıyla eleman başına bağımsız alt anahtarlara böler.

| İşlev | İmza | Anlambilim |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | `[0.0, 1.0)` aralığında `n` bağımsız değer örnekler |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | `[low, high)` aralığında `n` bağımsız değer örnekler |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | `n` standart normal değer `N(0, 1)` örnekler |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | `n` normal değer `N(mean, std²)` örnekler |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | `rate` oranıyla `n` üstel çekim örnekler |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Normalleştirilmiş olasılıklardan `0..probs.len()` içinde bir kategori dizini örnekler |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Normalleştirilmemiş log-olasılıklardan sayısal olarak kararlı Gumbel-max örneklemesi |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | `n` bağımsız kategorik örnek çeker ve kategori başına sayıları döndürür |

---

## Katman 4 — Tensör sistemi {#layer-4-tensor-system}

`DynTensor<T>` çalışma zamanında belirlenen bir eleman türüne ve şekle
sahiptir. `Tensor<T>` ve `RuntimeShapedTensor<T>` aynı türün takma
adlarıdır. `DynTensor<USize>` dizinleri, `DynTensor<Bool>` ise eleman
bazlı bir karşılaştırmanın ürettiği yüklemleri taşıyabilir. Her doğru
konumda `x`’ten, her yanlış konumda ise `y`’den bir eleman seçmek için
bu maskeyi `where_tensor(&mask, &x, &y)` işlevine geçirin. Üç tensörün
de aynı şekle ve aygıta sahip olması gerekir. Sonuç, `x`’in şeklini ve
eleman türünü korur. CPU üzerinde `ge(&scores, &zero)` sıfıra eşit
skorları dahil eder. `[-1, 3, 0, -2]` skorları için maske ikinci ve
üçüncü değerleri `x`’ten, birinci ve dördüncü değerleri ise `y`’den
seçer. Her işlenen kendi adımlarını (strides) kullanır.

Şekil sorguları her eleman türü için aynı arayüzü kullanır. `rank()` ve
`ndim()` eksen sayısını verir. `dim(axis)` bir eksenin uzunluğunu okur
ve `axis < rank()` koşulunu gerektirir. Aritmetik fonksiyonlar kendi
gereksinimlerini bildirir. Örneğin, `tensor_sqrt` bir `RealField` elemanı
gerektirir.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

Derleyici bir dizin tensörü üzerindeki mertebe (rank) sorgusunu kabul
eder. O tensöre `tensor_sqrt` uygulamak ise çağrı noktasında bir sınır
(bound) hatası üretir. Aynı ayrım eleman türü üzerinde genel (generic)
fonksiyonlar için de geçerlidir.

`core.math.tensor.Device.from_device_id(id)` bir kayıt defteri
tanımlayıcısını `Maybe<Device>` türüne dönüştürür. CPU tanımlayıcısı
`Maybe.Some(Device.CPU)` döndürür. Dizinlenmiş bir GPU kendi dizinini
korur. Bir TPU tanımlayıcısı `Maybe.None` döndürür. `Device.current()`
bu yerleşimi sağlanan `ComputeDevice` bağlamından okur. İki CPU
yerleşimi eşit kabul edilir. İki GPU yerleşimi aygıt dizinleri
eşleştiğinde eşit kabul edilir. Bir CPU yerleşimi ile bir GPU yerleşimi
eşit değildir. `core.math.simple.device()` kayıt defterinin varsayılan
yerleşimini okur. Seçilen tanımlayıcı temsil edilemiyorsa her ikisi de
desteklenmeyen yerleşim bildirir.

`core.math.simple` kurucuları `zeros`, `ones`, `full`, `arange`,
`linspace`, `eye` ve `tensor` çağıranın `ComputeDevice` bağlamını
gerektirir. `layer_norm(shape)` ölçek ve sapma tensörlerini oluşturmak
için aynı bağlamı kullanır. `rms_norm(width)` ölçek tensörünü oluşturmak
için bunu kullanır. `rand` ve `randn` örnekleme fonksiyonları ile
`linear` ve `linear_no_bias` katman kurucuları hem `Random` hem de
`ComputeDevice` gerektirir. Çağıran bu bağlamları imzasında bildirebilir
veya çağrıdan önce sağlayabilir. Örneğin, aşağıdaki bildirimler tür
denetiminden geçer.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` işaretli eksen uzunluklarını kabul eder. Bir
tane `-1`, girdi eleman sayısını koruyan tekil uzunluğu ister. 24 eleman
için `[2, -1, 3]` şekli `[2, 4, 3]` olarak çözümlenir. Boş bir şekil tek
bir skaler tanımlar. Boş bir tensör için `[3, -1]` şekli `[3, 0]` olarak
çözümlenirken `[0, -1]` çıkarılan ekseni belirsiz bırakır. Şekil
hesaplaması birden fazla çıkarılan ekseni, diğer negatif uzunlukları,
`USize` sınırını aşan bir çarpımı ve eleman sayısındaki bir değişikliği
reddeder.

Doldurulmuş tensörler çağıranın `ComputeDevice` bağlamı tarafından seçilen
CPU depolamasını kullanır. `full<Float>` 64 bitlik değerler,
`full<Float32>` ise 32 bitlik değerler saklar. `zeros_like`, `ones_like`
ve `full_like` girdi tensörünün aygıtında onun şekliyle bellek ayırır.
Boş bir şekil tek bir skaler içerir. Sıfır uzunluklu bir eksen tensörü
boş yapar ve diğer eksen uzunluklarını korur. CPU depolaması sekiz
eksene kadar destekler. Bir GPU üzerinde doldurma isteği bellek ayırmadan
önce başarısız olur.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

Bir CPU sağlayıcısı ile `make_sheet().get(&[1, 2])` `-3.5` değerini okur
ve diğer beş koordinat `7.25` değerini korur. `eye`, `arange` ve
`linspace` CPU fabrikaları hesaplanan depolamalarının şeklini ve eleman
türünü dışa açar. Örneğin, `eye(2)` köşegeninde birler bulunan `[2, 2]`
şekline sahiptir.

`core.math.tensor.mm` iki adet 2. mertebe tensörü çarpar. Örneğin,
`[[1, -2, 3], [4, 0, -1]]` ile `[[2, 1], [-1, 3], [0, 2]]` çarpımı
`[[4, 1], [8, 2]]` sonucunu verir. `bmm` eşit toplu iş (batch)
boyutlarına sahip iki adet 3. mertebe tensördeki matrisleri eşleştirir.
`matmul` öndeki toplu iş boyutlarını yayınlar (broadcast) ve sol
işlenenin son eksenini sağ işlenenin matris satır ekseniyle daraltır
(contract). Tekil toplu iş eksenleri bağımsız olarak genişleyebilir. İki
vektör bir skaler nokta çarpım üretir. Bir matrisle eşleştirilen bir
vektör bir vektör üretir. Boş bir daraltma sıfırlar üretir. Uyumsuz
daraltma veya toplu iş boyutları hata yükseltir.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)`
elemanları `source`’un mantıksal sırasında sayar. `offset` ilk elemanı
seçer. `[2, 2]` şekli, `[3, -1]` adımları ve `2` kaydırması (offset)
`[[2, 1], [5, 4]]` dizinlerini seçer. Görünüm taban tensörü elinde tutar.
Seçilen değerleri somutlaştırmak için `to_tensor()` çağırın.

`core.math.advanced.tensor_with_buffer` elemanlarını kopyalamadan
yazılabilir bir dilimi ödünç alır. `[2, 2]` şekli ve `[3, 1]`
adımlarıyla iki satır `0, 1` ve `3, 4` konumlarını kaplar. `2`
konumundaki eleman dokunulmadan kalır. Sonraki erişim için `write`
tarafından döndürülen görünümü saklayın. Ters satır düzeni için `[-3, 1]`
adımları ve `3` başlangıç noktasıyla `HostTensorView<Float>.at_offset`
kullanın. Yazılabilir eksenler ayrık aralıklara (disjoint spans) sahip
olmalıdır.

`core.math.internal.tensor_debug_info` bir `DynTensor`’ün anlık
görüntüsünü alır. `id` alanı çalışma zamanı içindeki sonucu tanımlar.
`storage_size` ayrılan yük baytlarını sayar; bu, mantıksal eleman sayısı
çarpı eleman türünün boyutundan farklı olabilir.

İki CPU matrisi için `PrecisionMode` değerini `Float32` elemanlar için
`MatrixFloat32` veya `Float` elemanlar için `MatrixFloat64` olarak
ayarlayın. Her iki mod da en yakına yuvarlar, eşitlikte çifte yuvarlar ve
alt-normal değerleri korur. `core.math.advanced.matmul_precise` her eksen
boyunca 32 boyutlu döşemeler (tiles) kullanır. `matmul_tiled` üç pozitif
döşeme boyutu alır ve bir CPU `ComputeDevice` gerektirir. Her ikisi de
uyuşmayan eleman türlerini ve `Float16`, `BFloat16` ve `TensorFloat32`
modlarını reddeder.

`core.math.advanced` içinde `CpuStream.new(DeviceId.cpu(), initial, tasks)`
bir `CpuTask` değerleri yığınının sahipliğini alır. `record_event(&work, 2)`
iki görevden sonraki noktayı onları çalıştırmadan işaretler.
`wait_event(work, &event)` tarafından döndürülen akışı saklayın. Çağrı,
tamamlanan görevleri yinelemeden o noktaya kadar olan görevleri çalıştırır.
`stream_synchronize` geri kalanını çalıştırır ve akışı döndürür.
`with_stream` kalan görevleri çalıştırır ve son durumu bir geri çağrıya
(callback) geçirir. Akış başka bir yığından gelen olayları reddeder ve
bir GPU’ya iş gönderemez.

`core.math.advanced` içinde bir CPU çekirdeği (kernel) kaydetmek için,
`register_kernel`’in başarı durumunda döndürdüğü yeni
`KernelRegistry<T>`’yi saklayın. Özgün kayıt defteri değişmeden kalır.
`core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` tam
adı arar ve girdi tensörlerini ödünç alır. `Float` veya `Float32`
türünde CPU tensörlerini kabul eder ve her iki geri çağrıyı çalıştırmadan
önce hedefin SIMD desteğini ve girdi sayısını denetler. Önce şekil geri
çağrısı çalışır. Çekirdek farklı bir mertebe veya eksen uzunluğu
döndürürse çağrı `KernelError.ShapeMismatch` döndürür.

Bir `indices: DynTensor<USize>` dizin tensörü için
`indices.cast<Float32>()` şekli korur ve her tam sayıyı doğrudan
binary32’ye yuvarlar. Örneğin, `16777217` değeri `16777216` olur. Tam
aramalar (lookups) için özgün dizin tensörünü saklayın.

### İndirgemeler ve sınıflandırma {#reductions-and-classification}

VBC içinde `core.math.simple.sum`, `mean`, `min` ve `max` tüm tensörü
tek bir skalere indirger. `sum_dim` ve `mean_dim` seçilen ekseni kaldırır
ve kalan eksenleri sırasında tutar. Negatif bir eksen sondan sayar.
`[2, 3, 4]` şeklinde 0’dan 23’e kadar tam sayıları içeren bir tensör için
eksen 1 boyunca toplam `[2, 4]` şekline sahiptir ve `[1, 2]` konumundaki
elemanı 54’tür. `core.math.tensor.sum_keepdim` bu ekseni uzunluğu bir
olarak korur. Tensörün mertebesi dışındaki bir eksen hata yükseltir.
macOS yerel arka ucunda, `[2, 3]` şekli üzerindeki bir eksen indirgemesi
üç sütun toplamının gerektiği yerde tek elemanlı bir tensör üretebilir.

VBC içinde `core.math.tensor.softmax` ve `log_softmax` seçilen eksen
boyunca her şeridi normalleştirir. Eksen `-1` olduğunda satırlar
bağımsızdır. `[[1000, 1001], [1000, 999]]` logitleri için ilk satır
`[0.26894142, 0.73105858]` olasılıklarına sahiptir. `0` ekseni boyunca
ilk sütun `[0.5, 0.5]` olasılıklarına sahiptir. Her iki fonksiyon da
tensörün şeklini ve eleman türünü korur. Yerel softmax eksen bazında
değil tüm elemanları birlikte normalleştirir.

`core.math.tensor.one_hot<Float32>(labels, 3)` VBC içinde `[2, 0, 1]`
içeren bir `DynTensor<USize>`’ı `[0, 0, 1]`, `[1, 0, 0]` ve `[0, 1, 0]`
olmak üzere üç satıra dönüştürür. `one_hot<Float>` çift duyarlıklı
girdiler üretir. Etiketler 1. mertebe bir tensör oluşturmalı, sınıf sayısı
pozitif olmalı ve her etiket bu sayıdan küçük olmalıdır. Boş bir etiket
vektörü `[0, classes]` şeklini verir. Yerel one-hot işlemi hata yükseltir.

`core.math.tensor.accuracy` aynı şekle sahip tensörlerde eşit elemanları
sayar. `top_k_accuracy`, `[rows, classes]` şeklindeki skorları ve
`argmax_axis`’ten gelebilecek satır başına bir sınıf dizinini kabul eder.
Skorlar eşit olduğunda daha düşük sınıf dizini önce sıralanır. Sınıf
dizinleri aralık içinde olmalı ve `k` bir ile sınıf sayısı arasında
olmalıdır. İşaretli skorlar ve etiketler için `true_positives`,
`false_positives` ve `false_negatives` sıfırdan büyük değerleri pozitif
sınıf olarak kullanır.

Bir CPU hesaplama sağlayıcısı ile VBC’de `bernoulli<Float>(shape, p)`,
eleman başına etkin `Random` sağlayıcısından bir tekdüze çekim alır.
`p`’nin altındaki bir çekim 1.0, `p`’ye eşit veya üzerindeki bir çekim ise
0.0 verir. `p` için kabul edilen aralık 0 ile 1 (dahil) arasındadır.
`[rows, classes]` şeklindeki logitler için `categorical_sample<Float>(&logits)`
logit başına bir kez çekim yapar ve her satır için bir tam sayı sınıf
dizini döndürür.

---

## Katman 5 — GPU {#layer-5-gpu}

`get_registry()` ilk çağrısında aygıtları keşfeder ve paylaşılan bir anlık
görüntü döndürür. CPU sıfır dizinini işgal eder. `get_registry().get_device(DeviceId.cpu())`
işlemci bilgisini döndürür ve `select_device(DeviceSelector.ByIndex(i))`
kayıt defterinin ötesindeki bir dizin için `None` döndürür. Varsayılan
yorumlayıcıda `DeviceId.cpu()` üzerindeki bellek ayırmalar ve kopyalamalar
ana bellek (host memory) kullanır. Bu kayıt defteri üzerinden fiziksel
GPU numaralandırması Metal, CUDA, ROCm ve Vulkan için mevcut değildir.

| İşlem | Sonuç |
|---|---|
| `get_registry().device_count()` | CPU dahil kayıtlı aygıt sayısı |
| `GPUBuffer.allocate(count, device)` | Bildirilen arabellek türünden `count` eleman için sahiplenilmiş depolama |
| `to_device(&values[..], device)` | Ana bellek diliminin elemanlarını içeren sahiplenilmiş arabellek |
| `to_host(&buffer)` | Özgün eleman sırasında yeni bir `List<T>` |
| `buffer.free()` | Arabelleği tüketir ve ayırdığı belleği serbest bırakır |
| `parallel_devices(&ids[..], &data[..], f)` | Aygıt sırasında `f(device, &element)` uygular ve sonuçları bir listede döndürür |

Aktarımlar makine boyutlu tam sayıları, 8, 16, 32 ve 64 bitlik tam
sayıları, `Float32` ve `Float` türlerini kabul eder. Kopyalamadan önce
eleman türünü ve bayt sayısını denetlerler. Boş bir sayısal dilim boş
bir arabellek verir ve boş bir liste olarak geri okunur. Aygıt eşleme,
istenen her aygıt için en az bir girdi elemanı gerektirir.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` bir `DevicePtr<T>` işaretçisini `n` eleman
ilerletir. Özgün tutamaç adresini korur. Üç eleman ilerlemek `UInt8` için
üç bayt, `UInt16` için altı bayt hareket ettirir. Bayt kaydırması `ISize`
içine sığmalıdır. Sonuç aynı tahsis içinde kalmalı veya sonunun bir
sonrasını göstermelidir. Yalnızca sınırlar içindeki bir işaretçi
dereference edilebilir.

`MemorySpace` yerleşimi tanımlar ve `PinnedBuffer<T>` sabitlenmiş (pinned)
bir ana bellek aralığını belirtir. Çekirdek API’si
`launch(config, kernel, args)` ve `device_synchronize()` işlevlerini
bildirir. Akış, olay ve çizge türleri `GpuStream`, `GpuEvent` ve
`CudaGraph`’tır.

Aygıt tarafı intrinsikler için [`simd.gpu`](/tr/docs/stdlib/simd#gpu-simd-gpu)
ve [`intrinsics → gpu`](/tr/docs/stdlib/intrinsics#gpu) sayfalarına bakın.

---

## Katman 6 — Otomatik türevlendirme {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Picks ForwardMode when output_dim > input_dim, else ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Gradients
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Vector-Jacobian products
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Higher-order
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // Hessian-vector product
gnvp(f, &x, &v) -> Vector<Float>            // Gauss–Newton product

// Control
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Memory
core.math.autodiff.checkpoint(f, x)         // mark the active gradient tape
recompute(values)
```

`ComputeGraph.new()` boş bir çizge oluşturur. `record_op` metodu
bağımlılıkları işlenen sırasında kaydeder. Dış girdiler kenar eklemez.
Hesaplanmış bir değeri iki kez kullanmak iki kenar ekler. Bir çıktı
kimliğini yeniden kullanmak veya çıktı olarak bir girdiyi kullanmak
çizgeyi değiştirmeden hata döndürür. Yalnızca kayıt yapmak gradyanları
hesaplamaz.

`core.math.autodiff.TensorTape` CPU işlemlerini açıkça kaydeder. Her
yaprak üzerinde `watch(&w)` çağırın. `Add`, `Sub`, `Mul`, `Div`, `Neg`
ve tam bir `Sum` için `apply` kullanın. Özel bir işlem için aynı şeritte
`register_vjp` ve `apply_custom` çağırın. `backward(&loss)` tek elemanlı
kayıtlı bir kayıp gerektirir. `get_grad(&w)` yalnızca kayba katkıda
bulunan yapraklar için bir gradyan döndürür.

İki adım üzerinden gradyanların ortalamasını almak için
`accumulated_backward(&first, 2, false)` kullanın, aynı ağırlıklar
üzerinde yeniden `watch` çağırın, ikinci çizgeyi kaydedin ve
`accumulated_backward(&second, 2, true)` çağırın. Yalnızca son adım
yerel ortalamayı kullanılabilir hale getirir. `w = 3` ve kayıplar `w²` ile
`4w` için gradyan `(6 + 4) / 2 = 5`’tir. Sonraki toplu iş için yeni bir
şerit başlatın.

### Kayıt kapsamları {#recording-scopes}

`GradientScope.no_grad()` geçerli şeritteki kaydı askıya alır.
`GradientScope.enable_grad()` bir `no_grad` kapsamı içinde kaydı
sürdürebilir. `GradientScope.inference_mode()` iç içe `enable_grad`
çağrıları boyunca kaydı askıya alınmış halde tutar. Koruyucunun (guard)
bırakılması çevreleyen modu geri yükler. Denetlenen bir istisna, kurtarma
bloğunun `try` ifadesine girerken etkin olan modu geri yükler.

Kayıt etkin hesaplamayı izler ve bir `AutodiffContext` sağlayıcısı
gerektirmez. `with_no_grad(f)` ve `with_inference(f)`, `f` çalışırken
ilgili koruyucuyu elinde tutar. Kayıt askıya alınmışken bir türev
başlatmak hata bildirir. Kayıt askıya alınmışken yapılan bir skaler
hesaplama yine de değerini sonuca katar ve türevine sıfır katkıda bulunur.

### Kontrol noktası konumları {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)`
artan düzende katman konumlarını döndürür. Boş bir dizinin konumu
yoktur. Boş olmayan bir dizi için sıfır konumu başlangıç girdisini
temsil eder. Bütçe, çizelgenin kaç ek konum tutacağını sınırlar. Bir ek
yuvaya sahip dokuz katman `[0, 5]` verir. Sekiz yuvayla karekök aralığı
`[0, 3, 6]` verir.

### Tensör kontrol noktaları {#tensor-checkpoints}

Bayt kodu yorumlayıcısında `core.math.advanced.checkpoint(segment, inputs)`
bir tensör segmentini bir kez çalıştırır. `GradientCheckpoint` nesnesi
segmentin ve girdi tensörlerinin sahibidir. İleri sonuç için `value()`
ve girdi sırasında girdi gradyanlarının listesi için `pullback(seed)`
çağırın. Her geri çekme (pullback) segmenti yeniden hesaplar.
`CheckpointSegment.forward` işlevini, yeniden oynatmanın kaydedilen
girdilerden aynı sonucu üretmesi için gerçekleyin. `pullback` işlevi bu
girdileri, yeniden hesaplanan çıktıyı ve gelen gradyanı alır. İşleminiz
için vektör-Jacobian çarpımını sağlayın. Tohum (seed) çıktının şekli ve
aygıtıyla eşleşmeli ve döndürülen her gradyan kendi girdisiyle
eşleşmelidir.

3’ün karesi için −2 tohumu −12 gradyanını verir.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

Tekli (unary) segmentlerden oluşan bir dizi için
`optimal_checkpoint(layers, input)` girdiyi her blok sınırında tutar. Her
blok en fazla `ceil(sqrt(layers.len()))` katman içerir. Geriye doğru bir
geçiş blokları ters sırada ziyaret eder, her bloğun çıktılarını yeniden
hesaplar ve sondan başa doğru segment geri çekmelerini uygular. Boş bir
dizi girdiyi döndürür ve tohumu doğrudan geçirir. Ayrı olarak nitelenmiş
`core.math.autodiff.checkpoint`, yorumlayıcıdaki etkin gradyan şeridini
işaretler. Geriye doğru bir geçişin sağlanan bir segmenti yeniden
oynatması gerektiğinde yukarıdaki tensör API’sini kullanın.

### Karma duyarlıklı kayıp ölçekleme {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` pozitif, sonlu
bir `Float` alır. `scale_loss` sonucu tensörün depolama duyarlılığına
yuvarlamadan önce bu ölçeği uygular. Örneğin, 4 ölçeğiyle saklanan
−10’luk bir Float32 gradyanı ölçeği kaldırıldığında −2.5 olur.
`unscale_and_check(&mut grads)` adımlı görünümler dahil listedeki her
tensörü günceller. Herhangi bir sonuç sonsuz veya NaN olduğunda `false`
döndürür. Bu adım ölçeği yarıya indirir ve büyüme sayacını sıfırlar.
Ardışık 2.000 sonlu adımdan sonra ölçek iki katına çıkar. Yeni değer
sıfıra alt-taşma (underflow) veya sonsuza taşma (overflow) yapacaksa bir
güncelleme önceki ölçeği korur.

### Skaler fonksiyonların Hessian’ları {#hessians-of-scalar-functions}

`hessian(f)(&point)` geri çağrıyı bir kez değerlendirir ve satır öncelikli
düzende bir kare `Matrix<Float>` döndürür. Eşit değerlere sahip koordinatlar
dahil her girdi koordinatının kendi türevi vardır. Boş bir nokta sıfıra
sıfır bir matris verir. Geri çağrı paylaşılan bir `Vector<Float>` alır ve
sonlu bir `Float` döndürür. Bir koordinatı okumak için `point.get_or(i, 0.0)`
kullanın.

`hvp(f, &point, &direction)` tek bir yönlü geçişte Hessian çarpı yönü
hesaplar. Girdi koordinatı başına bir sonlu yön bileşeni alır. `(-2, 3)`
noktasındaki `f(x, y) = x³ + 2xy + xy²` için Hessian satırları `[-12, 8]`
ve `[8, -4]` şeklindedir. `(2, -3)` yönü `(-48, 28)` sonucunu verir.

Her iki işlem de geri çağrının ulaştığı skaler yönergelerin türevini alır.
Sonlu olmayan bir girdi koordinatını reddederler ve geri çağrı türevi
alınan bir koordinatı bir kayıt alanında saklarsa hata bildirirler.

### Skaler ileri mod türevleri {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` bir `JVPResult` döndürür. `f(x)` değerini ödünç
almak için `primal()` ve yönlü türevi ödünç almak için `tangent()`
çağırın. Geri çağrı bir kez çalışır. 3’ün karesi için −2 yönü 9 ana
değerini (primal) ve −12 teğetini (tangent) verir. Sıfır yönü sıfır teğet
verir. Her zaman 3 döndüren bir fonksiyon için, girdisi de 3’e eşit
olduğunda bile teğet sıfırdır.

Yorumlayıcı ve macOS yerel arka ucu, bağımsız bir katsayıyı yakalayan bir
geri çağrı dahil olmak üzere bu `Float` polinomlarını destekler. İç içe
bir gradyan kaydı daha yüksek mertebeden türevlendirme hatası yükseltir.
Kendi `Differentiable` gerçeklenimine sahip bir kaydın geçirilmesi skaler
ileri türevlendirme sırasında desteklenmeyen taşıyıcı (carrier) hatası
yükseltir.

### Yorumlayıcıda skaler gradyanlar {#scalar-gradients-in-the-interpreter}

`grad(f)` bir türev fonksiyonu döndürür. `value_and_grad(f)` ana değeri
bir kez değerlendiren ve hem değerini hem de türevini döndüren bir
fonksiyon döndürür. Bu eşzamanlı fonksiyonların girdi türü
`Differentiable` ve `Copy` uygular. Bir `Copy` tanığı (witness), girdinin
sonlandırılmasının bir kullanıcı yıkıcısı (destructor) çalıştıramayacağını
garanti eder. Genel `vjp` ve `jvp` arayüzleri bir `Differentiable` girdi
alır. Bunların skaler şeridi yorumlayıcıda `Float` aritmetiğini çalıştırır.

`f(x) = (x − 2)⁴ + x` için `value_and_grad(f)(4.0)` `(20.0, 33.0)` ve
`value_and_grad(f)(-1.0)` `(80.0, -107.0)` verir.

`grad_argnums(f, positions)` bir konumsal argümana sahip bir geri çağrı
alır. `[0]` seçimi bu argümanın koteğetini (cotangent) içeren bir liste
döndürür. `[]` seçimi geri çağrıyı bir kez değerlendirir ve boş bir liste
döndürür. Yinelenen bir konum veya geri çağrının parametre listesi
dışındaki bir dizin, dönüşüm oluşturulduğunda hata yükseltir.

`jacobian` ve `gnvp`, `fn(&Vector<Float>) -> Vector<Float>` türünde bir
geri çağrı alır. Girdileri ve türevleri vektörlerdir. Boş olmayan
vektörler üzerinde bu çarpımları yürütmek, skaler yorumlayıcı şeridinin
desteklemediği toplu (aggregate) kayıt gerektirir.

`vjp(f, x)`, `f`’yi bir kez değerlendirir. Sonuç ana değerini ve kayıtlı
işlemleri saklar. Bu değeri ödünç almak için `primal()` ve türevi bir
koteğet tohumuyla çarpmak için `pullback(seed)` çağırın. Her geri çekme
sağlanan tohumla başlar; böylece başka bir girdinin türevini aldıktan
sonra bir sonucu yeniden kullanabilirsiniz.

`f(x) = x³ − 4x + 1` için 2’deki ana değer 1 ve türev 8’dir. −0.5 tohumu
−4 verir. −1’de ana değer 4 ve türev −1’dir. 3 tohumu o zaman −3 verir.
Yorumlayıcı, sonuç kapsam dışına çıktıktan sonra kayıtlı skaler şeridi
tutar; bu nedenle yinelenen kayıtlar belleği büyütebilir.

Yorumlayıcıda her skaler kayıt en fazla 65.536 tensör düğümü tutabilir.
Girdi, ara sonuçlar ve ayrı kaydedilen tüm işlenenler bu sınıra sayılır.
Şerit başka bir işlemi saklayamazsa yorumlayıcı bu türevi reddeder. Yeni
bir kayıt kendi kapasitesiyle başlar.

Skaler `Float` gradyan kaydı sırasında, seçilen bir sayısal kaynak metodu
gövdesinin yürüttüğü aritmetiğe katkıda bulunur. Alıcı ve açık argümanlar,
döndürülen skaler gibi çağrı boyunca gradyan bağlantılarını korur. Bu,
değerle geçirilen `self` parametresine aktarılan doğrudan değerleri ve
yerel referansları kapsar. Gradyan şeridi kökeni kurtarılamayan referans
alıcıları desteklenmeyen gradyan hatası üretir.
`sin` gibi bir ad için yerleşik bir türev kuralı, o yerleşik işlem
yürütüldüğünde uygulanır. Bu ada sahip bir kaynak metodu kendi gövdesini
izler.

Bu yorumlayıcı davranışı tensör veya yerel türevlendirmeyi kurmaz ya da
`@differentiable` fonksiyonlar için ayrı derleyici dönüşümünü doğrulamaz.
Bkz. [otomatik türevlendirme derlemesi](/tr/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Ölçekli nokta-çarpım dikkati {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)`, `[B,H,Q,D]`
şeklinde sorgular (queries), `[B,H,K,D]` şeklinde anahtarlar (keys) ve
`[B,H,K,V]` şeklinde değerler (values) alır. Çıktısı `[B,H,Q,V]`
şeklindedir. Üç tensörün tümü bir aygıtı paylaşır. Her toplu iş ve kafa,
`1 / sqrt(D)` ölçeğiyle anahtarlar üzerinde kendi softmax’ini hesaplar.
Öznitelik genişliği pozitif olmalı ve boş olmayan bir sorgu dizisi en az
bir anahtara sahip olmalıdır.

`memory_efficient_attention_pullback(q, k, v, dy)` çıktı şekline sahip
bir koteğet kabul eder ve üç girdi gradyanını sorgu, anahtar ve değer
sırasıyla döndürür. Geri çekme her seferinde bir dikkat ağırlığı satırını
yeniden hesaplar. Her iki fonksiyon da yorumlayıcıda CPU `Float` ve
`Float32` tensörlerini destekler. Bu işlem için doğrudan tensör geri
çekmesini çağırın.

Bir toplu iş ve bir kafa için `[0, ln(3)]` sorguları ve `[0, 1]`
anahtarları `[1/2, 1/2]` ve `[1/4, 3/4]` satır olasılıklarını verir.
`[[2, -1], [6, 3]]` değerleriyle çıktı `[[4, 1], [5, 2]]` olur.
`[[2, -1], [-3, 2]]` şeklinde bir çıktı koteğeti `[1, -0.75]` sorgu
gradyanlarını verir.

### Teğet değerleri ve skaler katsayılar {#tangent-values-and-scalar-coefficients}

`core.math.differentiable`, `Differentiable` ve `AutodiffScalar`
protokollerini tanımlar. Her ikisi de `core.math` ve `core.math.autodiff`
üzerinden kullanılabilir. Toplama etkisiz elemanı için
`primal.zero_tangent()` çağırın. Bir vektör uzunluğunu, bir matris satır
ve sütun sayılarını korur ve dinamik bir tensör ana tensörün şeklini ve
aygıtını kullanır.

`Float`, `Vector<Float>` ve `Matrix<Float>`, `Differentiable` uygular.
Teğetleri ana değerle aynı türdedir. `scale_tangent` her elemanı sağlanan
katsayıyla çarpar ve ölçeklenmiş teğeti döndürür. Dinamik tensörler,
`RealField`’ı `from_float(value: Float) -> Self` ile genişleten
`AutodiffScalar` koşulunu sağlayan elemanlar için protokolü uygular.

`Float` dönüşümü katsayıyı korur. `Float32` dönüşümü binary32’ye
yuvarlar. Örneğin, 16777217 değeri `Float32` olarak 16777216’ya dönüşür
ve `Float` olarak 16777217 kalır. Bu dönüşümler tensör kurallarının eleman
türünde bir sabit ifade etmesine olanak tanır.
`Differentiable`’ın tek başına skaler gerçeklenimi `Float` içindir.
Kullanıcı tanımlı kayıtlar protokolü doğrudan uygulayabilir.
`@derive(Differentiable)`, derleyicinin bu protokol için bir üreteci
olmadığından `W0507` uyarısı bildirir.

---

## Katman 7 — Sinir ağları {#layer-7-neural-networks}

Katmanın gereksinim duyduğu bağımlılıklara göre bir ileri geçiş (forward)
sözleşmesi seçin. `Module<In, Out>` bağlamdan bağımsız bir
`forward(&self, input: In) -> Out` metoduna sahiptir. `StochasticModule<In, Out>`
aynı işlemde `using [Random, ComputeDevice]` bildirir. `Random`’ı
`core.context.random` ve `ComputeDevice`’ı `core.math.gpu` modülünden
içe aktarın. Her iki protokol de tensör ağırlıklarını ödünç almak için
`parameters()` ve `parameters_mut()` işlevlerini sunar.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` ve normalleştirme katmanları
`Module` uygular. Kurucuları, ileri geçişleri bağlamdan bağımsız olsa
bile bir aygıt veya rastgele başlatma gerektirebilir. `Dropout`,
`MultiHeadAttention`, `FeedForward` ve `TransformerBlock` ise
`StochasticModule` uygular. Dikkat ve dönüştürücü blokları
`AttentionInput(input, mask)` alır. Dikkat içeren bir durum uzayı modeli
için `Jamba`, `JambaLayer` veya `MoETransformerBlock` çağırırken
stokastik sınırı kullanın.

`Dropout.new(p)`, `0 ≤ p < 1` aralığını kabul eder ve eğitim modunda
başlar. `eval()` bunu çıkarıma (inference) geçirir. Çıkarım ve `p == 0`
ile eğitim girdiyi değiştirmeden döndürür ve sıfır rastgele çekim yapar.
Pozitif `p` ile ileri işlem bir maske örnekler ve tutulan elemanları
`1 / (1 - p)` ile ölçekler. Olağan kayıt metotlarıyla gerçeklenmiş
enjekte edilen bir `Random` sağlayıcısına yapılan çağrı da sağlayıcı
metodu seçilirken çalışma zamanında başarısız olabilir.

Gradyan durumuna sahip parametre kayıtları için `Parameterized.params()`
ve `params_mut()` kullanın. `Parameter.from_tensor(data)` mevcut bir
kayan nokta tensörü alır. `Parameter.new(shape)` sıfırlar oluşturur ve
`ComputeDevice` gerektirir. Bir eniyileyici (optimizer) `step` ve
`zero_grad` içinde değiştirilebilir parametre referanslarını alır. Hem
`SGD.simple(lr)` hem de `AdamW.new(lr, weight_decay)`, `Optimizer`
üzerinden öğrenme oranını okumayı ve değiştirmeyi destekler.

`core.math.simple.train` hem `Trainable<SimpleTensor, SimpleTensor>`
hem de `Parameterized` uygulayan bir modeli kabul eder. Modelin
gradyanlarını temizlemek için `zero_grad` ve sağlanan türevi
parametrelerinde biriktirmek için `backward` gerçekleyin. Boş olmayan
her toplu iş, logit satırı başına bir tam sayı sınıf dizini sağlar.
Eğitim döngüsü gradyanları temizler, modelin ileri ve geri geçişlerini
çalıştırır, ardından `params_mut()`’u `AdamW.step`’e geçirir. Eniyileyici
aynı `train` çağrısındaki dönemler (epochs) boyunca momentlerini korur.
Boş bir dönem ağırlıkları değiştirmeden bırakır.

Örneğin, sıfır girdilere sınıf başına bir sapma (bias) ekleyen iki
sınıflı bir modeli ele alın. Her iki sapmayı `1.0` değerinden başlatın ve
dönem başına bir kez `1` sınıfı üzerinde eğitin. CPU VBC yorumlayıcısında,
yerleşik `0.001` öğrenme oranı ve `0.01` ağırlık azalmasıyla iki dönem,
yaklaşık `0.9979800363` ve `1.0019799639` sapmalarını verir. Bildirilen
kayıp `0.6931`’den `0.6921`’e düşer.

Eğitim modunda `BatchNorm.new(channels).forward(input)`, kanallar için
eksen 1’i korur ve toplu iş ile tüm uzamsal eksenler boyunca her kanalın
ortalamasını ve popülasyon varyansını hesaplar. Çıktı girdiyle aynı
şekle sahiptir. Başlangıç ölçeği bir ve kaydırması sıfır olduğunda, sabit
girdiye sahip bir kanal sıfırlar üretir.

| İşlem | Girdiler |
| --- | --- |
| `Linear.new` | Girdi genişliği, çıktı genişliği, sapma bayrağı |
| `Embedding.new` | Sözlük boyutu, gömme genişliği |
| `Conv2d.new` | Girdi kanalları, çıktı kanalları, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Şekil dilimi / genişlik / öznitelik sayısı |
| `MultiHeadAttention.new` | Gömme genişliği, kafa sayısı, dropout olasılığı |
| `FeedForward.new` | Genişlik, gizli genişlik, dropout olasılığı, etkinleştirme |
| `TransformerBlock.new` | Genişlik, kafa sayısı, gizli genişlik, dropout olasılığı |
| `RoPE.new` | Pozitif çift genişlik ve pozitif frekans tabanı |
| `SGD.new` | Öğrenme oranı, momentum, ağırlık azalması |
| `CosineScheduler.new` | Başlangıç oranı, en küçük oran, ısınma adımları, toplam adım |
| `LinearWarmup` | `target_lr` ve `warmup_steps` |
| `cross_entropy_loss` | Kayan nokta logitler `[batch, classes]` ve tam sayı sınıf dizinleri `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Tahmin ve hedef tensörleri |
| `clip_grad_norm` | Değiştirilebilir parametre listesi ve negatif olmayan en büyük norm |

Etkinleştirme fonksiyonları `relu`, `gelu`, `silu`, `sigmoid`,
`softmax_axis` ve `softplus` işlevlerini içerir.

---

## Katman 8 — SSM ve dağıtık hesaplama {#layer-8-ssm-distributed}

### `math.ssm` — durum uzayı modelleri {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

Bayt kodu yorumlayıcısında `DataParallel<M, I, O>.new(model, devices)`,
bir satır yığınını işlemek üzere klonlanabilir bir
`Module<DynTensor<I>, DynTensor<O>>` yapılandırır. `I` ve `O` varsayılan
olarak `Float`’tır. Boş olmayan bir `Device.CPU` girdileri dilimi
geçirin. Tek bir CPU girdisinde `forward` özgün modeli bir kez çağırır.
Birden fazla girdiyle boş olmayan parçaları (shards) sırasında ziyaret
eder ve her birine bir model klonu verir. Parça boyutları en fazla bir
satır farklılık gösterir; fazla satırlar ilk parçalara atanır. Örneğin,
beş satır ve iki girdi, üç ve iki boyutlu yığınlar üretir. Çıktılar
girdi sırasında eksen sıfır boyunca birleştirilir. Boş bir yığın özgün
modelden bir kez geçer.

`parameters()` ve `parameters_mut()` özgün modelin ağırlıklarını dışa
açar. Orada yapılan değişiklikler bir sonraki `forward` tarafından
oluşturulan klonlar tarafından görülür. Sarmalayıcı oluşturulurken GPU
girdileri reddedilir. macOS’ta, derleyici dallar boyunca paketlenmiş bir
dizinin depolamasını belirleyemediğinde çok kopyalı bir ileri geçişin
yerel derlemesi yürütmeden önce durabilir.

`ProcessGroup.world()` başlatılan işçinin `WORLD_SIZE` ve `RANK`
değişkenlerini veya Open MPI’ın `OMPI_COMM_WORLD_SIZE` ve
`OMPI_COMM_WORLD_RANK` değişkenlerini okur. Her çift birlikte
sağlanmalıdır. Her iki çift de mevcutsa boyutları ve sıraları (ranks)
uyuşmalıdır. Hiçbir çift yoksa, bir süreç bir kişilik dünyada sıfır
sırasına sahiptir. `ProcessGroup.from_ranks(ranks)` farklı dünya
sıralarından oluşan boş olmayan sıralı bir liste alır. `rank()`, çağıranın
bu listedeki konumudur. Grup dışındaki bir çağıran katılamaz.
[İşçi ortamı](https://docs.pytorch.org/docs/stable/elastic/run.html) ·
[Open MPI ortamı](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

Tekil (singleton) bir grupta indirgemeler sağlanan değerleri korur.
`all_gather` ve `gather` uzunluğu bir olan bir önde gelen eksen ekler.
`broadcast` ve `gather` kaynaklarını veya hedeflerini dünya sırasına göre
tanımlar. İkinci bir süreç gerektiren bir kolektif, süreçler arası
aktarımın kullanılamadığını bildirir.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
çıktı özniteliklerini grup boyunca böler. Toplama devre dışı
bırakıldığında her sıra kendi çıktı sütunlarını döndürür.
`RowParallelLinear.new(in_features, out_features, group, input_is_parallel)`
girdi özniteliklerini böler. Her iki kurucu da `Random` ve
`ComputeDevice` gerektirir ve bölümlenmiş öznitelik sayısı grup boyutuna
tam bölünmelidir. `with_bias()` sıfırla başlatılmış eğitilebilir bir
sapma ekler. `parameters_mut()` yerel ağırlık matrisini ve ardından
isteğe bağlı sapmasını sunar.

`RowParallelLinear.local_contribution(input)` toplama veya sapma öncesi
yerel çarpımı hesaplar. Tam girdi `[1, 2, 3, 4]` ve yerel ağırlık
satırları `[1, 2]` ile `[3, 4]` için iki katkı `5` ve `25`’tir.
`input_is_parallel` etkinleştirildiğinde yalnızca bu sıranın girdi
özniteliklerini geçirin. Tam bir satır-paralel `forward` katkıları toplar
ve sapmayı bir kez ekler.
Bu işlem, tıpkı toplanmış (gathered) bir sütun-paralel `forward` gibi grup
kolektifini gerektirir.

`DistributedDataParallel` bir model ve bir süreç grubu alır.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` sıralı bir
tekli (unary) `CheckpointSegment<T>` aşamaları listesi ve bunların dünya
sıralarını (world ranks) alır. Yerel `OneFOneBSchedule` için
`forward_backward_1f1b(inputs, &objective)` her mikro yığını (microbatch)
her aşamadan geçirir, skaler hedefi uygular ve ardından her aşamanın
`pullback` işlevini ters sırada çağırır. Uzak bir yerleşim ilk aşama
çalışmadan önce başarısız olur. Diğer çizelge varyantlarının yürütücüsü
yoktur.

Hedef, çıktısı tek elemanlı olan tekli bir `CheckpointSegment<T>`’dir.
Geri çekmesi (pullback) `1 / num_microbatches` tohumunu alır. Döndürülen
`PipelineStep<T>`, `mean_loss()` üzerinden ortalama kaybı ve
`input_gradients()` üzerinden girdi sırasında mikro yığın başına bir girdi
gradyanını sunar. `2` ve `−1` girdileri, `x²` ve `3x + 1` aşamaları ve
karesel bir hedef için ortalama kayıp `92.5`, girdi gradyanları ise
`156` ve `−24`’tür.

`FSDP<M, In, Out>` bir `Module<In, Out>` sarmalar. Girdi ve çıktı türleri
varsayılan olarak `DynTensor<Float>`’tır. Tekil bir grupta her parametre
ve gradyanı özgün şekillerini ve değerlerini korur. `parameters_mut()`
çağrıları bir sonraki `forward` tarafından kullanılan modeli değiştirir.
`NoShard` ve `ShardGradOp` yerelde çoğaltılmış bir ileri geçiş
çalıştırabilir. Birden çok katılımcıyla `FullShard` bir parametre
değişimi, `reduce_scatter_grads()` ise bir gradyan değişimi gerektirir.
Bu değişimlerden birini istemek veya karma duyarlılık yapılandırmak,
model çağrısından veya parametre güncellemesinden önce hata üretir.

`ActorMesh.spawn(dims, init, capacity)` yerel aktörler ve sınırlı FIFO
posta kutuları oluşturur. Başlatıcı tek bir ana makineyi destekler. Sıra
düzeninde mantıksal GPU ve boru hattı yuvası başına bir kez `init(rank)`
çağırır. Örneğin, `MeshDims.new(1, 2, 2)` 0’dan 3’e kadar sıralara sahip
dört aktör oluşturur. Bir aktörün geçerli durumunu okumak için
`mesh.state_at(rank)` kullanın.

Aktör türünün klonlanabilir bir iletisiyle `mesh.broadcast(message)`
çağırın. Döndürülen `List<Bool>`, her posta kutusunun iletiyi sıra
düzeninde kabul edip etmediğini kaydeder. Dolu veya kapalı bir posta
kutusu `false` döndürür. `mesh.process_one(rank)` çağrısı en eski iletiyi
o aktöre teslim eder ve isteğe bağlı yanıtını döndürür. Boş bir posta
kutusu açıkken `TryRecvError.Empty`, kapandıktan sonra
`TryRecvError.Disconnected` bildirir.

`mesh.slice_mesh(selector)` ana makine, GPU ve boru hattı eksenleri
boyunca sıraları seçer. Örtüşen iki seçim aynı aktörlere adreslenir. Bir
seçimin `broadcast`, `process_one` veya `close` metoduna özgün ağı (mesh)
geçirin. İki GPU ve iki boru hattı yuvasına sahip bir ağ için GPU 1’i ve
tüm boru hattı yuvalarını seçmek 2 ve 3 sıralarını hedefler.

`RdmaRef<T>.from_local(value, actor)` sahipliği aktarım katmanına
devreder. Benzersiz bir etki alanı kimliğine sahip güvenilir bir
`RdmaContext` sağlayın ve değer türü için `RdmaPayload` uygulayın. Her
bölge belirteci (token) bir kaydın tek bir neslini tanımlar. `fetch` ve
`write` aktarımdan önce etki alanını ve canlılığı denetler. Bir kayıt
`is_valid()` çağrısından sonra süresini doldurabilir; bu nedenle sağlayıcı
okurken veya yazarken sahibi ve nesli yeniden denetlemelidir. Standart
kütüphane donanım RDMA sürücüsü sağlamaz.

---

## Katman 9 — Ajanlar, RAG, koruma kuralları {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` bir sistem iletisi alır ve `T.json_schema()`
tarafından döndürülen JSON Şemasını sağlar. Sonuç türü üzerinde
`JsonSchemaType` ve `TryFrom<JsonValue, Error = AgentParseError>`
uygulayın. `add_example` işlevine geçirilen örnekler
`core.encoding.json.JsonValue` kullanır. `parse_response` tam bir JSON
belgesini veya kod bloğuyla çevrelenmiş (fenced) bir JSON yanıtını kabul
eder, yinelenen nesne anahtarlarını reddeder ve sonuç türünün dönüştürme
hatasını yayar. Bir sözdizimi hatası yanıttaki bayt kaydırmasını taşır.

`FunctionCall.parse_arguments<T>()` çağrıdan tam bir JSON belgesi okur.
Çözümlenen argümanları doğrulamak için `T` üzerinde
`TryFrom<JsonValue, Error = AgentParseError>` uygulayın. Sondaki metin,
Markdown çitleri (fences) ve dönüştürme tarafından reddedilen değerler
hata döndürür.

`PromptTemplate<Params>`, `Params.to_map()` tarafından sağlanan metin
değerlerini kullanır. `é {name}, {name}` gibi bir şablonu `Ada` adıyla
işlemek `é Ada, Ada` sonucunu üretir. İşleme, bilinmeyen yer tutucuları
ve yerine koyma değerleri içindeki süslü parantezleri korur. Her yer
tutucunun sağlanmış bir değere sahip olduğunu denetlemek için
`validate(&params)` kullanın.

`Agent.think(&mut self, observation: Text)` bir `Text` yanıtı döndürür.
`Agent.act(&mut self, action: Text)` bir `Result<JsonValue, Error>`
döndürür. Başarı değeri `core.encoding.json.JsonValue` kullanır. Her iki
metot da sahiplenilmiş bir istek alır; durumlu bir ajan bunu bir çağrı
döndükten sonra saklayabilir.

`LLMAgent.with_tool(tool)` veya `ReActAgent.with_tool(tool)` ile bir
`Tool` kaydedin ve döndürülen ajanı kullanın. `Tool.execute` paylaşılan
bir `Map<Text, JsonValue>` alır ve `Result<JsonValue, Error>` döndürür.
Bir etiketin karakter sayısını bir sayıya ekleyen bir araç,
`score(label="é,к", count=7)` çağrısından `é,к` metnini ve `7` tam
sayısını alır ve `JsonValue.JsonInt(10)` döndürebilir.
`{"name":"score","arguments":{"label":"x","count":3}}` JSON biçimi aynı
argüman türlerini geçirir. Bilinmeyen bir araç veya hatalı biçimlendirilmiş
adlandırılmış bir argüman hata döndürür.

Başarılı bir araç çağrısı JSON sonucunu konuşmaya ekler. Bir ReAct
çalışması bu sonucu modele sonraki gözlemi olarak sunar veya bir araç
başarısız olduğunda hatayı sunar. Nihai bir yanıt döngüyü sonlandırır.
`with_max_iterations(n)` sınırının tükenmesi hata döndürür. Aynı ad
altında bir aracı değiştirmek, o araca hala sahip olan diğer ajanlarda
aracı korur. Aynı kayıtlı `LLMAgent` üzerindeki ardışık doğrudan `act`
çağrıları tür denetimi sırasında saklanan-referans (stored-reference)
tanısı bildirebilir.

Bir `LLMAgent` yanıt üretirken sistem istemini ve önceki turları dahil
eder. `generate(&prompt)` konuşma geçmişini okur. `think(observation)`
ayrıca kullanıcı iletisini ve asistanın yanıtını tek bir tur olarak
kaydeder. `reset()` çağrısı turları temizler ve sistem istemini korur.

`with_max_tokens(n)` her yanıtı `n` üretilen belirteçle (token) sınırlar.
Sıfır bütçe model çağrısını atlar. Pozitif bir bütçeyle tokenizer boş
olmayan bir önek sağlamalıdır. Model her adımda tam öneki alır ve
`[1, prefix length, vocabulary]` şeklinde logitler sağlar. Üretim, yanıta
EOS (belirteç kimliği 2) eklemeden önce durur.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` ayrı
`Guardrail` gerçeklenimlerini kabul eder. Örneğin, bir girdi
`LengthGuardrail.max_only(3).with_truncation()` kuralı `"éclair"` gözlemi
için ajana `"écl"` geçirir. Çıktı kuralı `think` yanıtını denetler.
Engellenen bir eylem, `act` alttaki ajana ulaşmadan önce hata döndürür.

`GuardedAgent<A>` her iki ilke türünü de varsayılan olarak
`GuardrailChain` yapar. Heterojen kurallara sahip bir zincir, silinmiş
(erased) bir kuralı serbest bırakırken çalışma zamanı hatası yükseltir.
Bu zincirlere sahip bir ajan üzerindeki yinelenen değiştirilebilir çağrılar
da tür denetimi sırasında saklanan-referans tanısı üretebilir. Somut
kural türleri sahiplik bilgilerini korur.

`LlmTokenizer.encode(&text)` bir `List<U32>` döndürür ve `decode(tokens)`
bir `&[U32]` alır. Bir modele belirteç kimlikleri beslemek için
`DynTensor.from_indices(values, shape)` ile bir CPU tensörü oluşturun.
Girdi değerleri satır öncelikli bir `&[USize]`’dır ve sayıları boyutların
çarpımına eşit olmalıdır. `to_indices()` satır öncelikli düzende tam
tam sayı değerlerini döndürür.

`SpeculativeDecoder.new(draft, target, k)` `Module<DynTensor<USize>, DynTensor<Float>>`
uygulayan iki nedensel (causal) model alır. `generate_step(&ids)` işlevine
`[1, length]` şeklinde boş olmayan bir CPU belirteç tensörü geçirin. Her
model tam bir önek alır ve `[1, prefix length, vocabulary]` şeklinde
logitler döndürür. Taslak (draft) model açgözlü (greedy) `k` belirteç
önerir. Tek bir hedef (target) çağrısı, önerileri önceki girdi
konumlarından gelen tahminlerle karşılaştırır.

Sonuç, yayılan `List<U32>` ile bunun uzunluğunu içeren bir çifttir. İlk
uyuşmazlıkta liste hedefin düzeltmesiyle sona erer. Tüm öneriler
eşleşirse liste bir ek hedef belirteci içerir. Sıfır bütçe hedefi bir
kez çağırır ve bir belirteç döndürür.

`ContinuousBatcher.new(model, max_batch_size)` pozitif bir toplu iş
boyutu kabul eder. `add_request` ile belirteç kimliklerini ve bir üretim
bütçesini gönderin ve döndürülen istek kimliğini saklayın. Her `step()`
kuyruktaki istekleri geliş sırasıyla kabul eder, belirteçlere gereksinim
duyan etkin istekler için bir model çağrısı yapar ve tamamlanan
`(id, tokens)` çiftlerini döndürür. Bir istek belirteç bütçesinde veya
EOS (belirteç kimliği 2) üzerinde tamamlanır. Sıfır bütçeli bir istek
boş bir liste döndürür. Pozitif bir bütçe boş olmayan bir önek
gerektirir.

Model `[batch, time]` şeklinde sağa doldurulmuş (right-padded) bir CPU
tensörü alır ve `[batch, time, vocabulary]` şeklinde logitler döndürür.
Zamanlayıcı her tahmini o isteğin son belirtecinden alır. Yalnızca sıfır
bütçeli istekler içeren bir adım model çağrısını atlar.

Yorumlayıcıda `sample_top_p(logits, p)` boş olmayan bir `DynTensor<Float>`
elemanlarını tek bir dağılım olarak ele alır. Belirteç olasılıklarını
en yüksekten en düşüğe sıralar, olasılıklarının toplamı en az `p` olan
en kısa öneki tutar ve bu önek içinden örnekleme yapar. Döndürülen `U32`,
mantıksal satır öncelikli sıradaki dizindir. Sıfır olasılık kütlesinde
örnekleyici en olası belirteci seçer. Boş bir tensör veya `[0, 1]`
dışındaki bir `p` hata yükseltir. Yerel arka uç bu işlemi her `p` için
argmax’e indirir.

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` bir `Linear` katmanından bir
çıkarım katmanı oluşturur ve isteğe bağlı sapmasını korur. Ağırlık
matrisinin her çıktı satırı kendi ölçeğini ve sıfır noktasını alır.
Desteklenen her iki kod genişliği (4 ve 8 bit) işaretli bayt depolaması
kullanır. Yorumlayıcıda `forward`, bir girdi vektörünü veya son boyutu
girdi genişliği olan bir vektör yığınını kabul eder.

`CallableTool<Params, Output>` tek bir JSON belgesi ayrıştırır ve
`Params.try_from` değerini kabul ettiğinde sağlanan fonksiyonu çağırır.
Parametre türü üzerinde `JsonSchemaType` ve
`TryFrom<JsonValue, Error = AgentParseError>`, çıktı türü üzerinde ise
`Into<JsonValue>` uygulayın. Örneğin, negatif olmayan bir tam sayıyı iki
katına çıkaran bir araç `7` argüman metni için `JsonValue.JsonInt(14)`
döndürür. Hatalı biçimlendirilmiş JSON ve parametre türü tarafından
reddedilen değerler hata üretir.

`FunctionCallingAgent.with_tool(tool)` bir `ExecutableTool` kaydeder.
Şeması modele gönderilen adı, açıklamayı ve parametre şemasını sağlar.
`generate_with_tools(messages)`, `tool_calls` dizisine sahip bir model
yanıtını kabul eder. Her girdi bir kimlik, bir ad ve bir JSON argüman
değeri sağlar. Örneğin, bu yanıt iki aritmetik aracı sırayla çağırır.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

`offset` üç eklediğinde ve `scale` üçle çarptığında, bir sonraki model
girdisi `first` altında `5` ve `second` altında `12` içerir. Araç
hataları da çağrı kimliklerini taşır. Model daha sonra nihai metnini
döndürebilir. Kalan bütçeyi aşan bir toplu iş sıfır çağrı çalıştırır.
Eksik bir argüman veya boş bir toplu iş hata döndürür.
`ToolChoice.Required` bir başlangıç çağrısı gerektirir, `Specific(name)`
tüm toplu işi o ada karşı denetler ve `None` araç dağıtımını atlar.

`FunctionCallResult.success(id, value).to_message_content()`
`MessageContent.FunctionResultContent` döndürür. Açık `name` alanı çağrı
kimliğini ve açık `content` alanı sonucun JSON metnini içerir.

`MemoryStore.new(model, dimension)` her metin için belirtilen boyutta
sonlu, sıfır olmayan bir vektör döndüren bir gömme (embedding) modeli
alır. `add(content, metadata)` bir girdi saklar.
`add_batch(contents, metadata_list)` her metni aynı konumdaki meta veri
eşlemiyle eşleştirir ve eşit uzunlukta listeler gerektirir.

`retrieve(&query, k)` eşitliklerde önceki girdiler önce gelecek şekilde
skora göre sıralanmış en fazla `k` adet metin ve kosinüs benzerliği çifti
döndürür. Boş bir depo veya sıfır sınırı modeli çağırmadan boş bir liste
döndürür. `remove(predicate)` meta verisi yüklemi sağlayan her girdiyi
kaldırır.

### `math.guardrails` {#math-guardrails}

Boş bir sonuç oluşturmak için `ClassificationResult.new()` kullanın. 0
ile 1 (dahil) arasında bir güven değeri kaydetmek veya değiştirmek için
`set_score(label, score)` çağırın. `get(&label)` bir `Maybe<Float>`
döndürür. Eksik bir etiket `Maybe.None` döndürür. Sıfır skoru
`Maybe.Some(0.0)` döndürür. `exceeds_threshold(&label, threshold)` eşitliği
kabul eder ve eksik bir etiket için `false` döndürür.

| API | Amaç |
|---|---|
| `ContentClassifier.new(model)` | Bir modeli varsayılan kategori eşikleriyle sarmalar. |
| `Guardrail` | Girdi ve çıktı metnini denetlemek için protokol. |
| `PIIFilter.with_patterns(patterns, replacement)` | Çağıran tarafından sağlanan gizleme örüntülerini ve yerine koyma metnini kullanır. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Konu skorlarını yapılandırılmış listelere karşı denetler. |
| `GuardrailChain.new(mode)` | Girdi ve çıktı denetimlerini bir `GuardrailMode` altında bir araya getirir. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Ajanın girdisine ve çıktısına ayrı denetimler ekler. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight defaults to 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` ödünç alınmış bir belge dilimi kabul eder. Çağıran
yerel bir `List<Document>` oluşturabilir ve dilimini genel bir depoya
geçirebilir. Belgeleri çağrının ötesinde saklayan bir depo, tuttuğu
verilerin sahibi olmalıdır. HNSW gerçeklenimi gömmelere sahip belgeleri
klonlar.

`TextChunker.chunk` boyutu ve örtüşmeyi Unicode skaler değerleriyle ölçer.
Ayırıcı hedef boyuta doğru sayılır. Hedefi dört, örtüşmesi bir ve
ayırıcısı `|` olduğunda, `A𝄞|λ|界` girdisi `A𝄞|λ` ve `λ|界` üretir.
Paragraflar bütün kalır; bu nedenle bir parça (chunk) hedefi aşabilir.

`TextChunker.chunk_with_metadata(&text, &metadata)` bir belge listesi
döndürür. Her belge sağlanan girdilere, sıfır tabanlı `chunk_index` ve
`total_chunks` sayısına sahip bir meta veri eşlemine sahiptir. Bir metin
`source` alanı belge kimliği önekini sağlar. Örneğin, `manual` kaynağı
`manual_0` ve `manual_1` verir. Eksik bir kaynak veya başka türde bir
kaynak `doc` önekini verir. Girdi eşlemi özgün içeriğini korur.

`Document.clone()` kopyaya kendi meta veri eşlemini verir. Özgün belge
kendi girdilerini korurken kopyadaki bir meta veri girdisini
değiştirebilir veya yenisini ekleyebilirsiniz.

`HNSWIndex.search(&query, k)` komşuları Öklid mesafesine göre sıralar ve
en fazla `k` adet belge kimliği ve benzerlik skoru çifti döndürür. Skor
`1 / (1 + distance)`’tır; bu nedenle daha yakın komşular önce görünür.
`k = 0` ile yapılan bir arama boş bir liste döndürür.

---

## Saf matematik {#pure-mathematics}

Doğrulama sistemi ve `theory_interop` tarafından kullanılan arayüzler,
çalıştırılabilir modeller ve açık matematiksel varsayımlar. Destek dala
göre değişir: bildirilen bir protokol, bir Boolean yasa denetimi ve
çekirdek tarafından denetlenen bir kanıt farklı garantiler sağlar.

- **`algebra`** — gruplar, halkalar, cisimler, kafesler, modüller.
- **`graph`** — kategorik/basit/spektral çizge yapıları.
  `graph.dijkstra` negatif olmayan kenar ağırlıklarına sahip yönlü
  bir çizgede bir düğümden en küçük ağırlıkları hesaplar. Döndürülen `Map`,
  çizgede bulunmasa bile başlangıç düğümüne sıfır atar ve diğer ulaşılamaz
  düğümleri hariç tutar. Paralel kenarlar ve sıfır ağırlıklı kenarlar
  aynı yol hesaplamasına katılır. Yorumlayıcı algoritmayı `AdjacencyList`
  üzerinde çalıştırır. macOS’ta yerel derleme, en küçük mesafe taramasında
  tam sayı aralık yineleyicisini çözümlerken durur.
- **`category`** — kategoriler, funktorlar, doğal dönüşümler,
  eşlenikler (adjunctions), monadlar, limitler, kolimitler.
- **`topology`** — nokta-küme topolojisi, manifoldlar, homoloji.
- **`analysis`** (ve `analysis_axioms`) — gerçel analiz, fonksiyonel analiz, ölçü kuramı.
- **`logic`** — tür olarak önermeler, kanıt terimleri, karar verilebilirlik.
- **`hott`** — kübik HoTT: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, artı somut `PathInt` taşıyıcıları (`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). Bir bölüm sağlayıcısı `Q`, `QuotientRelation<A>` uygulayan
  bir `R` bağıntısı kullanır. Sıralı bir `(a, b)` çifti için `R.at(a, b)`
  kanıtının türünü verir. Bu türün bir tanığı verildiğinde
  `Q.relate(a, b, witness)`, `Q.class(a)`’dan `Q.class(b)`’ye bir yol
  döndürür.
- **`hott_theorems`** — kanıtlanmış HoTT taşıma, yol-grupoid, `ap` ve somut
  `PathInt` teoremleri (aşağıya bakın).
- **`cubical`** — aralık işlemleri, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`,
  `InfSheaf`, `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — operadlar, `E_n` operadları, ∞-operadlar.
- **`number_theory`** (ve `number_theory_axioms`) — Peano doğal sayıları,
  asallar, bölünebilme, modüler aritmetik.
- **`coding`** — ikili `[7, 4, 3]` Hamming kodu ve Fano düzlemi `PG(2, 2)`
  (aşağıya bakın).

### Homotopi Tür Kuramı teoremleri (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems`, `core.math.hott` içindeki ilkeller üzerinde sıfır
`axiom` bildirimiyle taşıma, yol-grupoid, funktorluk ve tam sayı-yolu
özelliklerini kanıtlar:

| Grup | Çözümleme taktiği | Kanıtlanmış teoremler |
| --- | --- | --- |
| Taşıma lemmaları (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Türlerin grupoid yapısı (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| `ap` funktorluğu (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Somut `PathInt` ve eşitlik yasaları | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Cebirsel kodlama (`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding`, `F_2` üzerinde mükemmel `[7, 4, 3]` ikili Hamming
kodunu saf bit aritmetiği ile ve onun ağırlık-3 katmanı olan yedi doğrulu
Fano düzlemini `PG(2, 2)` gerçekleştirir. Sözcükler, `j ∈ 1..=7`
koordinatının `j - 1` bitine karşılık geldiği ve eşlik-denetim matrisi `H`
içindeki `j` sütununun `binary(j)` olduğu `Int` bit maskeleridir; bu
sayede `j` koordinatındaki tek bitlik bir hatanın sendromu `j` olur.

| Öğe | İmza / Değer | Anlambilim |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | `[7, 4]` Hamming kodunun eşlik-denetim satır maskeleri |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Döngüsüz SWAR popülasyon sayımı (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Mod 2 ağırlık (`0` veya `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | Kod sözcüklerinde `0`, aksi halde benzersiz en yakın tek-bit hatasının koordinatı `1..=7` |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `hamming_syndrome(w) == 0` ise `true` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Herhangi bir tek-bit hatasını düzeltir (kod sözcüklerinde birim) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | `d0..d3` bitlerini `3, 5, 6, 7` koordinatlarına ve eşlik bitlerini `1, 2, 4` konumlarına yerleştiren sistematik kodlayıcı |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Bir kod sözcüğünden 4 bitlik veri dörtlüsünü (`0..15`) çıkarır |
| `hamming_codewords` | `fn() -> List<Int>` | Artan sırada tüm 16 kod sözcüğü |
| `fano_lines` | `fn() -> List<Int>` | 7 bitlik ağırlık-3 kod sözcüğü maskeleri olarak `PG(2, 2)` içindeki yedi Fano doğrusu |
| `fano_lines_points` | `fn() -> List<List<Int>>` | `{0..6}` kümesinin `{p, (p + 1) % 7, (p + 3) % 7}` 3-noktalı alt kümeleri olarak yedi Fano doğrusu |

`core.math.coding` içinde kanıtlanmış teoremler (`proof by auto`):
`hamming7_perfect_tiling` (16 kod sözcüğü etrafındaki yarıçap-1 toplar tüm
128 adet 7 bitlik sözcüğü benzersiz biçimde döşer) ve `hamming7_weight_census`
(tam ağırlık dağılımı `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // 5. koordinatı boz
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Kategorik modeller ve yasa kanıtları {#categorical-models-and-law-evidence}

Bir `InfinityCategory` nesne türünü `Object`, ok türünü `Arrow` ve saf
uç nokta işlemlerini `source` ile `target` olarak bildirir.
`F: InfPresheaf<C>` ile `p: &F` için `p.sections(c)`, `c` nesnesindeki
o ön demetin (presheaf) kesitlerinin türüdür. `f: C.Arrow` boyunca
kısıtlama `p.sections(C.target(f))` türünde bir kesit alır ve
`p.sections(C.source(f))` türünde bir kesit döndürür. Başka bir ön
demetten veya başka bir uç noktadan gelen bir kesit, iki türün
uyuştuğuna dair kanıt gerektirir.

Bir yer (site) bir kategoriyi o kategori üzerindeki bir topolojiyle
eşleştirir. `category: C` ve `J: GrothendieckTopology<C>` olmak üzere
`topology: J` verildiğinde, `Site.new(category, topology)` bir `Site<C, J>`
oluşturur. `category()` ve `topology()` metotları sağlanan değerleri
ödünç alır. Örneğin, tek bir nesneye ve onun birim okuna sahip bir
kategoride en kaba topoloji, eleğin (sieve) birimi içermesini gerektirir.
Her eleğin örttüğü topoloji boş eleği de kabul eder.

Uç (terminal) model `point_simplicial_set()`, her ikisi de `()` türünde
olan bir nesne ve bir okla `InfinityTopos` uygular. Ön demet sunumu boş
kategoriyi kullanır. Her derecede tek boş bileşen ailesi, sıfır
tepesindeki sabit simplekse karşılık gelir. Bir yüz veya dejenere alma
işlemi farklı bir tepedeki simpleksi reddeder. Bu modelde
`is_presentable()` `true` döndürür ve `is_cocartesian_closed()` tekil ok
üzerindeki değerlendirme ile devriğin iki bileşkesini denetler. Her iki
metot da `Bool` döndürür.
[Uç nokta modeli](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Bir `SheafInfinityTopos<C>` modeli `Topology`’sini, her ön demet için bir
demetleştirme (sheafification) türünü ve Yoneda gömmesi için temsil
edilebilir bir demet türünü bildirir. Bir `site: Site<C, X.Topology>`
için `construct_sheaf_topos<C, X>(site)`, `X.from_site(site)` çağırır ve
çağıranın seçtiği `X` modelini döndürür.
[Demet ve yer bildirimleri](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

`f: X → Y` ve `g: Y → Z` geometrik morfizmaları için
`compose_geometric(f, g)`, `X`’ten `Z`’ye bir morfizma döndürür.
`apply_direct_image(&simplex)` çağrısı önce `f`’nin, sonra `g`’nin
doğrudan eylemlerini uygular. `apply_inverse_image(&simplex)` çağrısı
önce `g`’nin, sonra `f`’nin ters eylemlerini uygular. Ortadaki iki
kategori uyuşmalıdır. `id_geometric<X>()` girdi simpleksini koruyan birim
eylemler sağlar. Kütüphane eşlenik (adjunction) ve sol-tamlık
(left-exactness) bildirimlerini boolean olarak saklar. Bir simpleks
gönderiminin değerlendirilmesi o girdideki eylemini denetler.
[Geometrik morfizma bildirimleri](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
açık nesne ve morfizma taşıyıcılarıyla `Category<Obj, Mor>` sunar.
`Mor` düz bir türdür: `source` ve `target` bir morfizmanın hangi
nesneleri bağladığını kısıtlayan dizinler değil, işlemlerdir.
`compose(f, g)` **f’nin ardından g** anlamına gelir. İmzası
`target(f) == source(g)` koşulunu zorlamaz; genel bir model bu tanım
kümesi koşulunu açıkça ele almalıdır.

`left_identity`, `right_identity` ve `associativity` metotları `Bool`
döndürür. Bunlar tanısal sorgulardır. Protokol uyumluluğu ve döndürülen
bir `true` değeri evrensel kategori yasalarını kurmaz veya çekirdek kanıt
değerleri sağlamaz.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr),
`Category<(), ()>` uygulayan `TerminalCategory` sağlar. Bir nesnesi ve
bir oku vardır; bu nedenle her ok çifti birleştirilebilir. Birim,
bileşke, kaynak ve hedef işlemleri çalıştırılabilirdir; yasa sorguları
bu işlemlerden oluşturulan ifadeleri karşılaştırır. Kaynak denetimi,
genel bir kategori tüketicisi ve VBC serileştirme/yürütme bu somut
modeli çalıştırır. Bu Set, Cat veya Top’un bir gerçeklenimi değildir ve
modül evrensel erişilebilirlik veya Grothendieck-inşası tanığı sağlamaz.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr),
taşıyıcıları `AccessibleCategory<Obj, Mor, kappa>` ve `C`’nin
`Category<Obj, Mor>` uygulamasını gerektiren
`LambdaPresentable<Obj, Mor, C, lambda>` içinde tutar. Sunulabilir
(presentable) bir nesnenin `underlying_object` alanı `Obj` döndürür. Bu
arayüzler model gereksinimlerini belirtir; Boolean sorguları düzenlilik,
sunulabilirlik veya erişilebilirlik kanıtları değildir. `axiom` olarak
yazılan bildirimler açık varsayımlar olarak kalır.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
sonlu sunumları saklar. `FiniteCategory` oluşturmak veya bir tablo
girdisi eklemek yasalarını onaylamaz. Birim ve bileşke arama API’leri
eksik girdiler için boş `Text` döndürür; bu nedenle çağıranlar eksik bir
girdiyi kurulmuş bir birim veya bileşke olarak yorumlamamalıdır.

Ayrı
[yerel sonlu-kategori denetleyicisi](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
sonlu bir sunum anlık görüntüsünü doğrular. Her nesne için bir birim ve
her birleştirilebilir çift için bir bileşke gerektirir, uç noktaları
denetler ve birim ile birleşme (associativity) denklemlerini denetler.
Ayrıca bir morfizmanın değiştirilmesinden etkilenenler dahil saklanan
tablo girdilerini yeniden denetler. Bu denetleyici Verum sunum API’si
tarafından otomatik olarak çağrılmaz ve numaralandırılmış sonlu bir
model için başarı sonsuz bir kategori hakkındaki bir iddiayı kanıtlamaz.

### ∞-Topos temelleri {#topos-foundations}

Üst düzey `core.math` modülü `core.math.algebra`’dan `OrthomodularLattice`,
`core.math.analysis`’ten `MeasurableSpace` ve `core.math.category`’den
`SymmetricMonoidalCategory` öğelerini yeniden dışa aktarır.

- **`quantum_logic`** — `EpistemicHilbertSpace`, ölçü, değişimleyici (commutator).
- **`giry`** — `ProbabilityMeasure`, Giry monadı, `LlmOracle`.
  Sözlük sırasında skorlar sağlamak için `FunctorProposal.new(name, log_prob)`
  kullanın. Kâhinin `softmax_probs(&proposals)` metodu aynı sırada öneri
  başına bir olasılık döndürür. Sıcaklık 2’de `2 * ln(3)`, sıfır ve eksi
  sonsuz skorları 0.75, 0.25 ve sıfır olasılıklarını verir. Eksi sonsuz
  bir öneriyi maskeler. Boş bir liste boş bir liste üretir. Boş olmayan
  bir liste sonlu bir skor içermelidir. Metot NaN ve artı sonsuzu
  reddeder ve kâhin pozitif sonlu bir sıcaklık gerektirir.
- **`epistemic`** — sonlu iddia çizgeleri ve durum kapsaması.
  `Theory.is_covered_by(&witnesses)` iddia kimliklerinden
  `EpistemicStatus`’a eşlemlerin bir listesini alır. Her hedef iddia
  en az bir eşlemde kendi durumunda veya üzerinde görünmelidir. Farklı
  eşlemler farklı iddialara tanıklık edebilir. Boş bir hedef boş aile
  tarafından kapsanır. Geri çekilmiş (retracted) bir hedef iddia yine de
  kendi kimliği altında bir tanığa gereksinim duyar.
  [Kuram ve durum bildirimleri](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — yapışkan (cohesive) yapı: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — sonlu Day konvolüsyonu, Yoneda birimi ve
  `CognitiveExtension`.
- **`sdg`** — sentetik diferansiyel geometri: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`) ve modal
  sarmalayıcılar `ImModality` / `RhModality`.

#### Beklenen değerler ve göreli entropi {#expectations-and-relative-entropy}

Bir `MeasuredSpace` referans ölçüsü üzerinde bir skaler gözlemlenebilirin
integralini alan `integrate_reference` işlevini sağlar. Bir kez
`Shared.new(space)` kullanın ve bu tutamacın klonlarını aynı referans
ölçüsü üzerindeki yoğunluklara geçirin.
`ProbabilityMeasure.new(density, reference)`, `NonNegative`’in
`core.math.constants` modülünden geldiği `fn(Float) -> NonNegative`
türünde bir yoğunluk gerektirir. Kurucu, entegre edilmiş kütlenin
birden en fazla `1e-12` farklı olduğunu denetler.
`measure.expect(&observable)` gözlemlenebiliri yoğunlukla ağırlıklandırır.
Sıfır yoğunluklu noktalar, gözlemlenebilir orada sonsuz olsa bile sıfır
katkı sağlar.

Örneğin, 0 ve 1 noktalarına 2 ve 1 referans ağırlıkları verin.
`p = (1/8, 3/4)` ve `q = (1/4, 1/2)` yoğunlukları o zaman `(1/4, 3/4)` ve
`(1/2, 1/2)` olasılıklarını verir. `p`’nin ortalaması 0.75’tir. Doğal
logaritmalarla `kl_divergence(&p, &q)` yaklaşık 0.130812 ve tersi
yaklaşık 0.143841’dir. `q`’nun sıfırlandığı pozitif `p` kütlesine sahip
bir küme pozitif sonsuz verir. `RadonNikodym.new(q, p)`, `p`’nin `q`’ya
göre yoğunluğunu verir; burada 0 noktasında 0.5 ve 1 noktasında 1.5’tir.
Kurucu bir `q`-sıfır (null) kümesi üzerinde pozitif `p` kütlesini
reddeder. Türevi ortak sıfır noktalarında sıfır değerini alır.

Bir Dirac ölçüsü gözlemlenebiliri kendi noktasında değerlendirir.
`giry_unit(reference, point)` ile bir tane oluşturun veya bir yoğunluk
için `measure.into_giry()` kullanın. `giry_map(mu, f, target)`
gözlemlenebiliri `f` ile bileştirerek beklenen değerleri hesaplar.
`giry_bind(mu, kernel)` çekirdeğin koşullu beklenen değerini `mu`’ya
göre entegre eder. `mu` ile aynı paylaşılan kaynağı kullanarak
`MarkovKernel.new(source, target, conditional)` ile çekirdeği oluşturun.
İki çekirdeği bileştirmek için birinci hedefi ikinci kaynakla paylaşın.

`core.math.quantum_logic.axiom_antitone(a, b)` ve
`axiom_orthomodular_law(a, b)`, `PartialEq` uygulayan bir
`OrthomodularLattice` kabul eder. Her ikisi de sırayı `a.meet(b).eq(a)`
ifadesinden türetir. `a ≤ b` olduğunda ilki `b⊥ ≤ a⊥` koşulunu, ikincisi
ise `a ∨ (a⊥ ∧ b) = b` eşitliğini denetler. `a ≤ b` yanlış olduğunda
her iki gerektirme de sağlanır. `core.math.examples` içindeki `Bool2` ve
`Pow2` bu eşitliği sağlar.

`core.math.day_convolution` içinde `Presheaf<C>`, bir taban kategori
`C: Category<Int, Int>` için kesit kümesi tutamacını, kısıtlamayı ve
funktorluk fonksiyonlarını taşır. Bu kategori üzerinde iki ön demeti
eşleştirmek için `day_conv(base, f, g)` çağırın. `convolve` işlevinin
beş argümanı ödünç alınmış konvolüsyon, `SmcFull<C>` uygulayan ödünç
alınmış bir tanık, hedef nesne ve bir nesnede `f` ile `g`’nin kesitlerini
numaralandıran iki fonksiyondur. `a ⊗ b`’den hedefe giden her ok için
sonuç, kesit çifti başına bir `FactorizationTriple` içerir. Açık alanları
`obj_a`, `obj_b`, `mor`, `fa` ve `gb`’dir. Bu liste koendin (coend)
serbest sunumudur. Koendin kendisini hesaplamak morfizmalar boyunca
yeniden dizinlemeyle bölüm almayı gerektirir.
[Day konvolüsyonu bildirimleri](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>`, `CohesiveStructure<H>` uygulayan bir model
alır ve taban toposunu, dört funktorunu, üç bileşik modalitesini ve üç
eşlenik tanığını bir `CohesiveToposData<H>` kaydında toplar.
`differentially_cohesive_data<H, M>` bir `DifferentiallyCohesive<H>`
modeli alır ve üç sonsuz küçük modalitesini ile iki ek eşleniğini
`DifferentiallyCohesiveData<H>` içine dahil eder. Her ikisi de
`H: InfinityTopos` gerektirir. Model tam sayı nesne tutamaçları üzerinde
eşzamanlı fonksiyonlar sağlar.

`composed_apply<H>(&modality, &handle)` iç fonksiyonu bir kez uygular ve
sonucunu dış fonksiyona geçirir. Modalite bildirilen çevreleyen toposu
`H`’yi korur. İç fonksiyon dört eklediğinde ve dış fonksiyon sonucu
üçle çarptığında, bileşik şekil modalitesi `5` tutamacını `27`’ye eşler.
[Yapışkan bildirimler](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Dönüştürülmüş nesneler oluşturmak ve bir yük (payload) için yapışkanlık
yasalarını kanıtlamak somut bir çevreleyen model ve doğrulanmış
karşılaştırma gönderimleri gerektirir. `sdg` içindeki modal
sarmalayıcılar alttaki değerlerini dışa açar.
[SDG bildirimleri](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Sonlu Čech örtüleri {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`
bir `Result<CechNerve, CechNerveError>` döndürür. `k` düzeyinde bir
bileşen örtüdeki `k + 1` sıralı konumdan oluşur. Dizin 0’dan 5’e kadar
düzeyleri temsil eder ve istenen düzeyler genelinde en fazla
`MAX_CECH_COMPONENTS` (1.000.000) bileşen kabul eder. Örtünün kopyasını
ayırmadan önce sayıyı denetler. İstek üzerine tekil demetler (tuples)
hesaplar.

`component_count(level)` demet sayısını verir. `component(level, ordinal)`
üye tutamaçlarını sözlükbilimsel konum sırasında döndürür.
`face(level, ordinal, position)` bir konumu kaldırır ve
`degeneracy(level, ordinal, position)` onu yineler. Bu işlemler `Maybe`
döndürür. Farklı konumlardaki eşit tutamaçlar ayrı sıra numaralarını
(ordinals) korur. `[1001, -12]` örtüsü için düzey 1’deki 2 sıra numarası
`[-12, 1001]`’i belirtir. Yüzleri 0 ve 1 sıra numaralarına sahiptir.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` sonlu
küme değerli bir ön demetin önerilen küresel tam sayı kesitini denetler.
`to_member` metodu adayı bir örtü üyesine kısıtlayan bir
`CechRestrictions` gerçeklenimi sağlayın. `from_first` ve `from_second`
metotları iki yerel kesiti aynı sıralı örtüşmeye kısıtlar. Boş olmayan
bir örtü düzey 1 gerektirir. Denetim tüm yerel kesitleri ve her sıralı
örtüşmeyi tam olarak karşılaştırır. Bir başarısızlık eksik veriyi veya
ilk uyuşmazlığı tanımlar. Başarı bu adayı doğrular. Eşleşen her aile
için bir kesitin varlığı, biricikliği ve daha yüksek iniş (descent) ek
matematiksel kanıt gerektirir.

Çağıranlar önce kısıtlama gönderimlerini sağlar ve adayı denetlemeden
önce `compute_cech_nerve` tarafından döndürülen `Result`’ı işler.
[Sonlu Čech bildirimleri](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Çeşitli {#miscellaneous}

- **`complex`** — karmaşık sayılar (`Complex<T>`).
- **`category_finite`** — sonlu kategori sunumları: objects,
  morfizmalar, birim ve bileşke tabloları.
- **`bitvec`** — doğrulanmış donanım ve kriptografi için sabit genişlikli bit vektörleri.
- **`observational`** — gözlemsel tür kuramı (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — cebir, kategori, simpleksel ve topoloji katmanlarını kapsayan çözümlü referans uygulamaları.
- **`internal`** — `core.math.bytecode.FunctionBody` skaler aritmetik,
  bit sayıları ve tensör meta verileri için düz hatlı VBC dışa aktarır.
  `core.math.mlir.MLIRBuilder` skaler MLIR dışa aktarır. `emit` sonuç
  türünü çıkarır ve `emit_typed` istenen türü denetler. Her iki
  oluşturucu da bir yönerge eklemeden önce işlenen türlerini ve
  sahipliği denetler. Üretilen kodu yürütmeden baytları veya modül
  metnini dışa aktarmak için `finish` kullanın.

  `core.math.internal` içinde `ffi_symbol`, sağladığınız `FFIExport`
  girdilerinde tam bir kütüphane ve sembol çifti arar. Eksik veya
  yinelenen eşleşmeler hata döndürür. `ffi_call_raw` kayıtlı bağdaştırıcıyı
  çağırmadan önce argüman sayısını (arity) denetler. Bağdaştırıcı sıfır
  ila üç `USize` argümanı alır ve bir `USize` döndürür. Arama hiçbir
  zaman bir kütüphane yüklemez veya bir tam sayıyı fonksiyon adresi
  olarak ele almaz.

  `copy_bytes` ve `fill_bytes` yazmadan önce tüm aralığı doğrular. Tek
  bir değiştirilebilir bayt dilimi içindeki örtüşen aralıklar için
  `copy_bytes_within` kullanın. `compare_bytes` fonksiyonu sıfırlar dahil
  işaretsiz baytları karşılaştırır. Geçersiz aralıklar
  `Result.Err(ByteSpanError)` döndürür.

  `Value.from_int(n)` bir `IntegerValue` döndürür. İşaretli 48 bitlik
  tam sayılar tek bir VBC sözcüğüne sığar. Bu aralığın dışında değer bir
  `I64` yüküne sahip olur. Özgün sayıyı kurtarmak için `to_int()`
  çağırın. Bir VM tablo dizini satır içi (inline) sözcük olarak
  geçersizdir.

- **`simple` / `advanced`** — kolaylık API’si / ince taneli API.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)`
  mevcut bir `List<Byte>` aralığını ödünç alır. Aralık başlatılmış
  listeye sığdığında ve baytları ardışık adresleri kapladığında
  `Maybe.Some(workspace)` döndürür. Boş bir aralık geçerlidir. Aralık
  dışı konumlar ve sözcük boyutlu bayt yuvalarından oluşan boş olmayan
  aralıklar `Maybe.None` döndürür. Çalışma alanı sağlanan ana bellekten
  adreslenebilir depolamayı kullanır.

  `workspace.alloc(size, alignment)` tam olarak `size` baytlık
  değiştirilebilir bir dilim döndürür. Hizalama, bir alt dilimin
  başlangıç konumu dahil olmak üzere gerçek depolama adresinde ölçülen
  ikinin pozitif bir kuvvetidir. Yetersiz alan ve geçersiz hizalama
  `Maybe.None` döndürür ve imleci korur. Sıfır baytlık bir istek
  hizalama dolgusu (padding) tüketebilir. Bayt adresi olmayan boş
  depolama hizalama bir değerini destekler. `capacity()` özgün uzunluğu
  bildirir, `used()` dolguyu içerir ve `remaining()` hala kullanılabilir
  alanı bildirir. Döndürülen bir dilimin son kullanımından sonra
  `reset()` tüm arabelleği yeniden kullanılabilir hale getirir ve
  içeriğini korur.

  Ardışık ayırmalar yapmak için çalışma alanını `&mut Workspace` alan bir
  fonksiyona geçirin. `Maybe.Some`’dan çıkarılan yerel bir çalışma
  alanı üzerindeki ikinci bir doğrudan `alloc` çağrısı, ilk dilimin son
  kullanımından sonra bile `E312` bildirebilir.
- **`tactics`** — kanıt otomasyonu için taktik kütüphanesi.

---

## Temel ve çerçeve paketleri {#foundational-and-framework-packages}

Bilimsel hesaplama ve saf matematik katmanlarının yanı sıra `core.math`,
biçimsel üst sınıflandırmayı, kanıt sınırı denetimini ve çerçeveler arası
birlikte çalışabilirliği destekleyen dört alt dizine ve bir dizi üst düzey
MSFS ile Diakrisis modülüne ev sahipliği yapar.

:::info{title="Kanıtlanmış teoremleri @framework aksiyomlarından ayırma"}
Bu daldaki modüller iki ayrı bildirim türünü bir araya getirir:

- **Kanıtlanmış `theorem` bildirimleri** Verum'un doğrulama yığını
  (`proof by auto`, `proof by cubical` vb.) tarafından çözümlenir ve atıfta
  bulundukları semboller dışında yeni dış varsayımlar getirmez.
- **`@framework(<corpus>, "<citation>")` `axiom` bildirimleri** dış
  matematik literatüründeki sonuçlara atıfta bulunan açık güven sınırı
  postulatlarıdır. Bir `@framework` aksiyomuna olan her geçişli bağımlılık
  kanıt sertifikalarına kaydedilir ve `verum audit --framework-axioms` ile
  listelenir.
:::

### `core/math/` alt dizinleri {#subdirectories-under-core-math}

| Alt dizin | Halka | İçerik | Kanıtlanmış teoremler ve `@framework` aksiyomları |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5 (`frameworks.msfs.key_symbols` Ring 2'de) | Dış atıf paketleri: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (üst sınıflandırıcı), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; iç içe alt dizinler `owl2_fs/` (`types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion` genelinde W3C OWL 2 Direct Semantics), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); ve çalışma zamanı kataloğu `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Neredeyse tamamen saf çalışma zamanı kayıt defteri yardımcıları (`registry.vr`) ile eşleştirilmiş `@framework` aksiyomları. |
| `foundations/` | Ring 5 | `self_recognition` — Verum çekirdek kurallarının tanık-parametreli aynası (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Yalnızca `@framework(diakrisis, ...)` aksiyomları (kanıtlanmış `theorem` bildirimi yoktur). |
| `rich_s/` | Ring 2 | Makul Zengin-Üstkuram `(R1)`–`(R5)` taşıyıcıları (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), kurallı üyeler (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, Lurie ∞-topos, cohesive, NCG, motivic) ve bağımsızlık karşı tanıkları (`non_examples`). | Yalnızca `@framework(msfs, ...)` aksiyomları. |
| `s_definable/` | Ring 2 | S-tanımlanabilir yapıların `S_S` sınıfı (`class_s_s`: `SSMembership`, `RefinedSSMembership`), Lemma 3.4 aksiyomları ve taşıyıcısı (`axioms`, `lemma_3_4`: `FormallySDefinable`) ve `theorems`. | Karma: `class_s_s` ve `axioms` `@framework(msfs, ...)` aksiyomları bildirir; `lemma_3_4.vr` bu aksiyomları yeniden dışa aktarır ve `msfs_lemma_3_4_outputs_in_s_s_global` bildirimini kanıtlar; `theorems.vr` ise `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global` ve `msfs_refined_ss_depth_nonneg` bildirimlerini kanıtlar. |

### Üst düzey Diakrisis ve MSFS modülleri {#top-level-diakrisis-and-msfs-modules}

| Modül | Halka | Anahtar türler ve çalıştırılabilir taşıyıcılar | Kanıtlanmış `theorem` ve `@framework` `axiom` sınırı |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, kurucu tanıklar (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Yalnızca `@framework(msfs, ...)` aksiyomları (Önerme 2.2 / 2.3 ve `L_Abs = ∅` çürütmesi) |
| `core.math.stack_model` | Ring 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Yalnızca `@framework(diakrisis, ...)` aksiyomları (evren yükselişi `κ_1 → κ_2`, Drake yansıması, temsil edilemezlik, sıkı 2-ulaşılmaz sınırı) |
| `core.math.meta_cls` ve `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Bölünmüş: `meta_cls.vr` `@framework(msfs, ...)` adım aksiyomlarını bildirir; `meta_cls_theorems.vr` bu tanıklar üzerinde `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full` ve `msfs_theorem_9_6_meta_classification_stabilization_full` bildirimlerini `theorem` olarak kanıtlar |
| `core.math.syn_mod_axioms` ve `core.math.syn_mod` | Ring 2 | `Syn(F)` / `Mod(F)` kategorik taşıyıcıları ve erişilebilirlik köprüsü | Bölünmüş: `syn_mod_axioms.vr` `@framework(msfs, ...)` aksiyomlarını bildirir; `syn_mod.vr` `msfs_definition_3_3_o2_via_accessibility` ve `syn_mod_lemma_3_4_steps_2_3` bildirimlerini `theorem` olarak kanıtlar |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Yalnızca `@framework(msfs, ...)` aksiyomları (Tanım 4.4 ve AFN-T adım köprüleri) |
| `core.math.dual_absolute_layer` ve `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness` ve tanık adım protokolleri | Bölünmüş: `dual_absolute_layer.vr` `@framework(msfs, ...)` aksiyomlarını bildirir; `dual_absolute_layer_theorems.vr` `msfs_theorem_10_4_ac_oc_morita_duality_full` bildirimini `theorem` olarak kanıtlar |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | Kanıtlanmış `theorem` (`diakrisis_refined_t_alpha_rank_nonneg`); sıfır `axiom` bildirimi |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | Kanıtlanmış `theorem` (`open_question_status_dichotomy`); sıfır `axiom` bildirimi |

---

## Ayrıca bkz. {#see-also}

- **[simd](/tr/docs/stdlib/simd)** — `math.tensor` tarafından perde arkasında kullanılan SIMD vektörleri.
- **[intrinsics](/tr/docs/stdlib/intrinsics)** — ham CPU/GPU ilkelleri.
- **[theory_interop](/tr/docs/stdlib/theory-interop)** — `math.infinity_topos`, `math.kan_extension` ve `math.giry` modüllerini tüketen kuram kayıt defteri, çeviri, tutarlılık denetimi ve MSFS koordinatları.
- **[action](/tr/docs/stdlib/action)** — `core.math` ile eşleştirilen DC tarafı eylemler ve Kleisli monad kataloğu.
- **[architecture](/tr/docs/stdlib/architecture)** — `@arch_module` temeli ve MSFS katman ek açıklamaları.
- **[proof](/tr/docs/stdlib/proof)** — matematik modülü yükümlülüklerini doğrulayan kanıt sertifikaları.
- **[Doğrulama → kübik ve HoTT](/tr/docs/verification/cubical-hott)** — `math.hott` ve `math.hott_theorems` tarafından modellenen kübik yol türleri.
- **[Doğrulama → çerçeve aksiyomları](/tr/docs/verification/framework-axioms)** — `core.math.frameworks` içindeki `@framework` postulatlarını denetleme.
