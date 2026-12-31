---
sidebar_position: 5
title: "intrinsics — Yerleşik işlevler"
description: "Derleyici yerleşik işlevleri — aritmetik, bit düzeyi, kayan nokta, bellek, atomik, tensör, GPU, çalışma zamanı ve alt düzey donanım işlemleri."
status: partial
status_detail: "Yorumlayıcı ve yerel uyumluluk kapsamı arithmetic, bitwise, conversion, float, memory, atomic, control, type_info, simd, tensor ve gpu yerleşik işlevlerine uzanır; alt modül başına belgelenen Katman-1 AOT boşlukları INVENTORY.md içinde izlenmektedir."
locale: "tr"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/tr/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Derleyici yerleşik işlevleri {#core-intrinsics-compiler-intrinsics}

Verum kodu ile CPU/çalışma zamanı işlemleri arasındaki derleyici tarafından
sağlanan köprüdür. Daha üst düzey standart kütüphane modülleri bunları güvenli
API'lerle sarmalar; bu sayfa ise çalışma zamanı yazarları, sürücü geliştiricileri
ve mikro-eniyileme uzmanları için ham arayüzü listeler.

## Üst düzey stdlib API'lerini tercih edin {#prefer-high-level-apis}

Çoğu uygulama kodu, doğrudan `core.intrinsics.*` çağırmak yerine güvenli üst düzey sarmalayıcıları bağlamalıdır (`mount`):

| Yerleşik işlev alanı | Bunun yerine bu üst düzey modülü kullanın |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | [`core.base`](/tr/docs/stdlib/base) içindeki `Int`, `Float`, `UInt*`, `Int*` üzerindeki içsel yöntemler |
| `float` (temel trigonometri, üstel, karekök, yuvarlama) | [`core.math`](/tr/docs/stdlib/math) |
| `atomic` (yüklemeler, depolamalar, CAS, bariyerler) | [`core.sync`](/tr/docs/stdlib/sync) içindeki `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` |
| `memory` (ayırma, kopyalama, ilklendirilmemiş) | [`core.base`](/tr/docs/stdlib/base) ve [`core.mem`](/tr/docs/stdlib/mem) içindeki `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` |
| `simd` / `tensor` / `gpu` | [`core.simd`](/tr/docs/stdlib/simd), `core.math.tensor` ve [`core.math`](/tr/docs/stdlib/math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](/tr/docs/stdlib/sys) ve [`core.runtime`](/tr/docs/stdlib/runtime) |

## Bir yerleşik işlev grubu seçme {#choosing-an-intrinsic-group}

Daha üst düzey standart kütüphane sarmalayıcılarıyla ifade edilemeyen düşük düzeyli çalışma zamanı, ayırıcı (allocator) veya çekirdek temel öğelerini uygularken bu karar tablosunu kullanın:

| Görev | Yerleşik işlev alt modülü | Halka | Notlar |
| --- | --- | --- | --- |
| Denetimli, sarmalayan, doygun veya genişleyen tamsayı aritmetiği | `core.intrinsics.arithmetic` | Ring 0 | `Int`/`UInt*` içsel işlemlerini destekleyen genişlik açısından doğru temel öğeler |
| Kaydırmalar, döndürmeler, huni kaydırmalar, `clz`/`ctz`/`popcnt`, bayt takasları | `core.intrinsics.bitwise` | Ring 0 | Katman 0 ve Katman 1 genelinde deterministiktir |
| IEEE 754 yuvarlama, FMA/FMS, sınıflandırma, bit yeniden yorumlama | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Taşınabilir skaler matematik için `core.math` tercih edin |
| Kilitsiz yüklemeler, depolamalar, CAS, RMW işlemleri, bellek/derleyici bariyerleri | `core.intrinsics.atomic` | Ring 0 | `core.sync` (`AtomicInt`, `AtomicBool`, `AtomicPtr`) tercih edin |
| Ham işaretçi kopyaları, `uninit`/`zeroed`, uçucu bloklar, ham dilim işlemleri | `core.intrinsics.memory` | Ring 0 | Yerleşim tanıklarını koruyun; `core.mem` güvenli sarmalayıcılarını tercih edin |
| Derleme zamanı tür yerleşimi (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Bildirim sahipliğindeki yerleşim özellikleri |
| Dallanma ipuçları, tuzaklar, `catch_unwind`, hedef meta verileri, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | İşletim sistemi RNG'si ve geri sarma (unwind) sınırları |
| Vektör şeritleri, opak tensör işlemleri ve GPU aygıt/akış çekirdekleri | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | `core.simd` ve `core.math.tensor` tercih edin |
| Doğrudan çalışma zamanı ABI kancaları (eşzamansız, CBGR, ham bellek, eşzamanlama, TLS, betikleme) | `core.intrinsics.runtime.*` | Ring 0 | Dahili çalışma zamanı sınırı; `core.async`/`core.runtime`/`core.sys` kullanın |
| Mimariye özgü yazmaçlar, CPU özellikleri, çekirdek ve MMIO işlemleri | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64` ve `kernel` `@llvm_only` kapsamındadır; `mmio` her iki katmanda da çalışır |

## Hızlı başlangıç {#quick-start}

Denetimli aritmetiği, genişlik açısından doğru bit sayımını ve bildirim sahipliğindeki tür yerleşim özelliklerini doğrudan çağırın:

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### Halka katmanlaması: Ring 0 ve Ring 1 {#ring-layering-ring-0-vs-ring-1}

| Alt ağaç | Halka | Neden |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Ring 0 (`primitive`, yapışkan)** | `core.base` (`Maybe`, `Result`) ve `core.types` ile karşılıklı bağımlı olan çekirdek derleyici tanımlı ilkeller. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Ring 1 (`platform`, yapışkan)** | Donanım özelliği yoklaması (`lowlevel.aarch64`), `core.sys.linux.auxv` okur ve `core.sys` doğrudan bu yerleşik işlevler üzerine kuruludur. |

| Kategori | Modül / Dosyalar | Görev |
|---|---|---|
| [Aritmetik](#arithmetic) | `arithmetic.vr` | Denetimli, sarmalayan, doygun, taşma bildiren ve genişleyen tamsayı/sayısal aritmetik |
| [Bit düzeyi](#bitwise) | `bitwise.vr` | Bit işleme, kaydırmalar, döndürmeler, huni kaydırmalar, popülasyon/sıfır sayımları, bayt/bit takasları |
| [Kayan nokta](#float) | `float.vr` | Temel matematik, yuvarlama, FMA/FMS, IEEE 754 sınıflandırma ve bit yeniden yorumlama |
| [Atomik](#atomic) | `atomic.vr` | Genel ve genişliğe göre türlenmiş atomik yükleme, depolama, CAS, RMW işlemleri ve bellek/derleyici bariyerleri |
| [Bellek](#memory) | `memory.vr` | Yığın/türlenmiş kopyalama, ham işaretçiler, dilimler, `uninit`/`zeroed`, `list_storage_move`, uçucu bloklar |
| [Tür bilgisi](#type-info) | `type_info.vr` | Derleme zamanı yerleşim özellikleri (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Dönüşüm](#conversion) | `conversion.vr` | Sayısal dönüşümler, `bitcast`, bayt sırası bayt dönüşümleri, IEEE 754 bit kodekleri |
| [Denetim](#control) | `control.vr` | Dallanma ipuçları (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, işletim sistemi RNG |
| [Platform](#platform) | `platform.vr` | Hedef sorguları (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Şerit düzeyinde vektör yayma (splat), çıkarma/ekleme, karıştırma, aritmetik, indirgemeler, maskeler |
| [Tensör](#tensor) | `tensor.vr` | Opak tutamaçlı tensör oluşturma, şekil, doğrusal cebir, indirgemeler, evrişimler, normalizasyon |
| [GPU](#gpu) | `gpu.vr` | Aygıt yönetimi, bellek ayırma, aktarımlar, akışlar, olaylar, çizge yakalama, çekirdek başlatma |
| [Çalışma zamanı](#runtime) | `runtime/*.vr` | Eşzamansız işlemler, CBGR, G/Ç motoru, ham bellek, OS sistem çağrıları, betikleme, eşzamanlama, metin, katman, zaman ve TLS için çalışma zamanı ABI'si |
| [Alt düzey](#low-level) | `lowlevel/*.vr` | Ring 1 mimariye özgü donanım yerleşik işlevleri (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Yerleşik işlev bildirimlerinde karşınıza çıkacak öznitelikler:
- `@intrinsic("…")` — bir bildirimi kayıtlı bir VBC yerleşik işlev anahtarına bağlar.
- `@llvm_only` — yalnızca LLVM'e indirgendiğinde kullanılabilir (VBC
  yorumlayıcısında yoktur).
- `@inline(always)` — derleyici her zaman satır içi (inline) genişletir.
- `@target_feature(enable = "…")` — belirli bir hedef CPU özelliği gerektirir.

---

## Kayıtlı olmayan yerleşik işlev anahtarları {#unimplemented-intrinsic-keys}

Kayıtlı olmayan bir `@intrinsic` anahtarıyla bildirilen işlev kapalı
(fail-closed) biçimde başarısız olur: kullanıcı kodunu derlemek bilinmeyen
anahtar hakkında uyarı verir ve işlevi çağırmak yer tutucu bir değer döndürmek
yerine eksik anahtarı adlandıran bir çalışma zamanı tuzağı (trap) yükseltir.

`core/` içinde bildirilen ad alanlı tüm `verum.*` yerleşik işlev anahtarları
(`verum.io.write_stderr`, `verum.process.exit` ve `verum.x25519.scalar_mult`)
VBC kayıt defterinde kayıtlıdır; standart kütüphanede uygulanmamış tek bir
`verum.*` anahtarı kalmamıştır. Kriptografik temel öğeler (SHA-2, SHA-3/SHAKE,
BLAKE3, Ed25519, NIST P-256 ve kuantum sonrası şemalar), TLS 1.3, QUIC, HTTP/3,
deterministik IEEE 754 kayan nokta işlemleri (`core.math.ieee754_deterministic`),
SPIFFE kimliği, Kubernetes ve gizli anahtar deposu istemcileri
(`core.security.secrets`), uygulanmamış konak yerleşik işlevleri yerine
kayıtlı VBC temel öğelerinin üzerine saf Verum ile kurulmuştur.

Dil ve standart kütüphane temel öğeleri doğrudan yorumlayıcı ve yerel LLVM
arka ucu tarafından indirgenen kayıtlı VBC yerleşik işlevleri olarak uygulanır;
proje kaynaklı hiçbir C/C++ ara katmanı yoktur. Hedef seçimi ve katman
kısıtlamaları geçerlidir (örneğin `@llvm_only` donanım yerleşik işlevleri VBC
yorumlayıcısında kullanılamaz). [CLI araçları](/tr/docs/tooling/cli) seçili
hedef için derlemeye özgü yerleşik işlev tanılarını raporlar.

## Alt modüle göre uyumluluk durumu {#conformance-status-by-submodule}

Durumlar, `core-tests/intrinsics/<module>/` altındaki uyumluluk paketleriyle
birlikte [durum kuralını](./status-convention.md) izler.

| Alt modül | Durum | Uyumluluk paketi ve notlar |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — genel denetimli ve doygun tamsayı işlemleri bildirilen işlenen genişliklerine uyar; diğer işlem aileleri ayrı doğrulama gerektirir. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — temel kaydırmalar, döndürmeler, bit sayımları ve takaslar kapsanır; alt küme gerilemeleri izlenmeye devam etmektedir. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — temel, yuvarlama (`RoundEvenF64` üzerinden `roundeven`/`rint`/`nearbyint`), uç değer (`minimum`/`maximum`) ve sınıflandırma yardımcıları her iki katmanda da kapsanır; çok biçimli kayan nokta işaret tersleme (`fneg`/`fms`) AOT indirmesinde sınırlı kalmaktadır. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — değer düzeyindeki işlemler ve ham işaretçi köprüsü; `uninit<T>()` ve `zeroed<T>()` her iki katmanda genel örnekleme boyunca bildirilen depolama yerleşim meta verilerini (`InitMemory`) korur. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — yorumlayıcı paketi yükleme/depolama/RMW/CAS/bariyer işlemlerini çalıştırır; AOT karşılaştır-ve-takas `(observed, succeeded)` demet işlemesi ve `List` destekli ham işaretçi atomik depolaması kısmi kalmaktadır. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — tür özellikleri her iki katmanda da bildirim tanıklarını korur; `needs_drop<T>()` bildirilen yok etme planını okur ve eksik tanıkları reddeder. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — bkz. [bayt dönüşümü sınırlamaları](#byte-conversion-limitations); Float32 bit yeniden yorumlamasında da bir AOT sınırlaması vardır. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — dallanma ipuçları, boş işlemler ve işletim sistemi rastgele sayı yardımcıları yorumlayıcı altında geçer; `catch_unwind` panik yükü kurtarma ve aritmetik altında genel `expect<T>` kutudan çıkarma sınırlı kalmaktadır. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — hedef meta verileri, atomik yeteneği, CPU özellik sorguları, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — yorumlayıcı tam CPU çekirdeklerini çalıştırır; AOT çekirdek grubu indirger ve desteklenmeyen işlemlerde açıkça tuzak (trap) üretir. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` şu anda tek şeritli skaler geri dönüşe indirgenir; `gpu` tam arka uç uyumluluğundan yoksundur. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` her iki katmanda da çalışır; `x86_64`, `aarch64` ve `kernel` ayrıcalıklı/`@llvm_only` kapsamındadır ve yorumlayıcıda kullanılamaz. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — katman sorgularını, saatleri, ham belleği, CBGR'yi, futex/spinlock/bariyer/waitgroup yapılarını ve TLS yuvalarını kapsayan çalışma zamanı köprüsü paketleri yorumlayıcı altında geçer. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — düşük düzeyli UTF-8 ve metin kodlaması çalışma zamanı köprüsü yorumlayıcı altında birim/özellik paketlerinden geçer; seçili tümleştirme yolları kısmi kalmaktadır. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — düşük düzeyli G/Ç motoru ve işletim sistemi sistem çağrısı yerleşik köprüleri doğrulanmamış durumdadır. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — yorumlayıcı sonuç sınıflandırmasını, `last_error_kind` değerini, genelleri, korumalı alan yakıtını ve `List` düzenlemesini kapsar; derleyici kancası olmayan AOT, hata türü `4` bildirir. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — ham ABI bildirimleri; `core.async` ve `core.sys` içindeki türlenmiş sarmalayıcıları tercih edin. |
| `mod` şemsiyeleri | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — joker karakterli küme-bağlamaları yerine açık yeniden dışa aktarma listelerini tercih edin. |

Açık kesişen sınırlamalar: Katman 0 denetimleri altında ham işaretçi
dereferansı, joker karakterli şemsiye küme-bağlamalarının deterministik
olmayan biçimde çözümlenmesi, aritmetik paketi dışındaki seçili önceden
derlenmiş genel yerleşik işlev gövdeleri, önceden derlenmiş serbest işlevlerde
yalın `Int` sabitlerinin `USize`/`ISize` parametrelerine zorlanması, `const`
öğelerinde `@cfg` geri dönüş seçimi ve yüksek eşzamanlılıklı yorumlayıcı test
koşuları altında testler arası durum yalıtımı.

---

## Aritmetik {#arithmetic}

Kısıtsız `<T>` veya `<T: Integer>` üzerinde genel aritmetik. Birden çok biçim denetimli (`checked`),
sarmalayan (`wrapping`), doygun (`saturating`) ve taşma bildiren
(`overflowing`) anlambilimleri kapsar.

Aynı türdeki tamsayı argümanları için `checked_add`, `checked_sub` ve
`checked_mul`, kesin sonuç o türün aralığının dışına düşerse `None` döndürür.
Karşılık gelen `saturating_add`, `saturating_sub` ve `saturating_mul` ise
sonucu en yakın sınıra sabitler. Örneğin `UInt8` olarak 250 ve 10 toplandığında
denetimli toplama `None`, doygun toplama ise 255 verir. `Int64` işlenenleriyle
aynı çağrılar `Some(260)` ve 260 döndürür.

```verum
// Temel
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Denetimli — taşmada None olmak üzere Maybe<T> döndürür
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// Taşma bildiren — (sonuç, taştı: Bool) döndürür
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Sarmalayan — modüler aritmetik, taşma yok
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Doygun — T.MIN / T.MAX sınırına sabitler
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Karşılaştırma
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Geniş aritmetik
widening_mul<T: Integer>(a, b) -> (T, T)          // düşük, yüksek
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Yardımcılar
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` bildirilen tamsayı genişliğinde işaretsiz çarpımın düşük ve
yüksek yarılarını döndürür. `widening_mul_signed` her iki işleneni o genişlikte
işaretli ikiye tümleyen değerler olarak yorumlar. `carrying_add` ve
`borrowing_sub`, argümanlar işaretli bir türe sahip olsa bile aynı genişlikte
işaretsiz bir elde (carry) veya ödünç (borrow) döndürür. Örneğin iki `255_u8`
değerini çarpmak `(1_u8, 254_u8)` üretir. Sözcük işlemleri,
`core.base.protocols.Integer` aracılığıyla temel tamsayıları ve bunların saydam
takma adlarını kabul eder. Bir `UInt128` değerini `as T` ile dönüştürmek,
`T: Integer` olduğunda hedefin genişliğini ve işaretliliğini kullanır. Örneğin
`254_u128`, `Int8` için `-2_i8` ve `UInt8` için `254_u8` olur. Kullanıcı
tanımlı kayıtlar `Mul` gibi işleç protokolleriyle aritmetik sağlayabilir.

Sıcak yollarda genel örneklemeden kaçınmak için genişliğe özgü varyantlar
(ör. `wrapping_add_u32`, `saturating_mul_u8`) sağlanmıştır.

### Tuzak (trap) üreten biçimlerde panik koşulları {#panic-conditions-on-the-trapping-forms}

`checked` / `wrapping` / `saturating` olmayan işlemler aşağıdaki girdilerde
panik oluşturur. Panik oluşturmadan kurtarmak için `checked_*` ailesini
kullanın.

| İşlem | Panik koşulu (işaretli tamsayı T) | Kayan nokta davranışı |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | taşma / alttan taşma | IEEE 754 — `±inf` değerine doyar |
| `div` | `b == 0`; **ayrıca** `T.MIN / -1` (matematiksel sonuç temsil edilemez) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (matematiksel sonuç `\|T.MIN\|` temsil edilemez) | işareti tersine çevirir / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (`T.MIN / -1` çifti panik yerine sarmalanır) | geçerli değil |

`signum` tam tanımlıdır: tamsayılar için `-1` / `0` / `1` döndürür; kayan nokta
`NaN` değeri için `NaN` döndürür. İşaretsiz T üzerindeki `add` / `sub` / `mul`,
bit genişlikleri üzerindeki olağan modüler işlemlerdir ve taşma nedeniyle asla
panik oluşturmaz.

### Uyumluluk durumu — aritmetik (kısmi) {#conformance-status-arithmetic-partial}

Paket: `core-tests/intrinsics/arithmetic/`.

**`--interp` altında kapsananlar:** `add`, `sub`, `mul`, `div`, `rem`, `neg`,
`abs`, `abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(artı `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow` ve
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) ve genişliğe özgü `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` ve `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`;
karşılaştırma sarmalayıcıları (`eq`/`ne`/`lt`/`le`/`gt`/`ge`) ve tamsayı
yardımcıları (`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Özel VBC işlem kodu
olmayan işlemler (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
doğrudan `core/intrinsics/arithmetic.vr` içinde saf Verum gövdeleri olarak
uygulanmıştır. Açık `mount X.{name}` bildirimleri, bağlanmamış aşırı yüklemelerle
çakışmadan bağlanan yerleşik işlev adını doğrudan bağlar. Genel serbest işlevler `min`, `max` ve `clamp`, tamsayı ve kayan noktalı
türler genelinde kesin sıralama için genel karşılaştırma yerleşikleri (`le` /
`ge`) üzerinden indirgenir (`x.min(y)`, `x.max(y)` ve `x.clamp(lo, hi)` ile
eşleşir).

**Bilinen sınırlama:**

- **İç içe çağrı dağıtımı:** `mul(a, add(b, c))` gibi iç içe genel yerleşik
  işlev çağrıları dış çağrıyı yanlış dağıtabilir. İç içe genel ifadelerde işleç
  biçimlerini (`==`, `<`, `+`, `*`, …) ve genişliğe özgü yerleşik işlevleri
  (`saturating_add_u32`, …) tercih edin.

---

## Bit düzeyi (Bitwise) {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (aritmetik)  lshr (mantıksal)  ashr (aritmetik)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // huni kaydırma (funnel shift)

clz<T>(a) -> Int            // baştaki sıfırları say
ctz<T>(a) -> Int            // sondaki sıfırları say
popcnt<T>(a) -> Int         // 1 bitlerinin sayısı (population count)
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Boyutlu varyantlar: `clz_u32`, `ctz_u64`, `popcnt_u64` vb.

Tüm genel biçimler **64 bit genişlikte** çalışır (VBC tamsayı `Value` değerleri
çalışma zamanında i64'tür — [aritmetik](#arithmetic) ile aynı model). `_u32`
sayım varyantları genişlik açısından doğrudur: `clz_u32`, 32 bitlik taşıyıcı
boşluğunu çıkarır (`clz64(x) - 32`) ve `ctz_u32`, tamamı sıfır olan bir
sözcüğün `64` değil `32` üretmesi için bir koruma biti koyar
(`ctz64(x | 1<<32)`).

`byte_swap_bits`, her bayt *içindeki* bit sırasını tersine çevirir (bayt
konumları değişmez) — `byte_swap_bits = bswap ∘ bitreverse` özdeşliği geçerlidir.
`ashr` işaret genişletir; `lshr` sıfır doldurur; yalın `shr` aritmetiktir.

### Uyumluluk durumu — bit düzeyi (kısmi) {#conformance-status-bitwise-complete}

Paket: `core-tests/intrinsics/bitwise/`. Hem `verum test --interp` hem de
`verum test --aot`, Boole cebiri yasaları (değişme, birleşme, De Morgan,
dağılma, eşgüçlülük), bit işleme değişmezleri (involüsyonlar, popcnt
korunumu, döndürme tersi), genişlik açısından doğru `clz_u32`/`ctz_u32`,
mantıksal ve aritmetik sağa kaydırmalar (`lshr`/`ashr`) ve `byte_swap_bits`
dahil açık bit düzeyi yüzeyini çalıştırır. Seçili gerilemeler uyumluluk
envanterinde izlenmeye devam etmektedir.

Normal AOT derleme kipinde, `core` standart kütüphane cog'u gömülü önceden
derlenmiş arşivden sunulur; böylece yerel kod üretimi yalnızca ulaşılabilir
işlevleri derler.

---

## Kayan nokta (Float) {#float}

```verum
// Temel
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Yuvarlama
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Birleşik
fma<T>(a, b, c) -> T       // tek yuvarlamalı a*b+c
fms<T>(a, b, c) -> T       // a*b-c

// İşaret / büyüklük
copysign<T>(mag, sign) -> T
minnum / maxnum            // NaN işleyen IEEE 754
minimum / maximum          // işaretli sıfıra duyarlı
fmod / remquo              fabs / fneg

// Trigonometri
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Hiperbolik
sinh / cosh / tanh / asinh / acosh / atanh

// Sınıflandırma
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

`Float32` ve `Float64` için `exp10(x)` onun `x` üssünü hesaplar. Her iki
işaretli sıfır da bir verir. Eksi sonsuz artı sıfır, artı sonsuz ise artı
sonsuz verir.

`remquo(x, y)` IEEE kalanını ve bir `Int` döndürür. Bölümü en yakın tamsayıya
yuvarlar; eşit uzaklık durumlarını çift tamsayıya doğru kırar. Tamsayı sonucu,
bölüm büyüklüğünün düşük yedi bitini bölümün işaretiyle birlikte tutar. Sıfır
kalan `x` işaretini korur. `NaN` girdisi, sonsuz bölünen veya sıfır bölen
`(NaN, 0)` verir. Sonlu bölünen ve sonsuz bölen için sonuç `(x, 0)` olur.

### IEEE 754 bit işlemleri {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Çalışma zamanı modeli: VBC kayan noktaları IEEE **f64**'tür (`Float32` çalışma
zamanında f64'e genişletilir); genel biçimler f64-doğaldır ve `_f32`/`_f64` kendi
genişliklerini taşır. Çoğu işlev bir `MathExtended` işlem kodu (~2 ns) üzerinden
dağıtılır.

### Uyumluluk durumu — kayan nokta (kısmi) {#conformance-status-float-partial}

Paket: `core-tests/intrinsics/float/`. Her iki katman da temel matematiği,
çifte-yuvarlama (`MathSubOpcode::RoundEvenF64` üzerinden `roundeven`, `rint`,
`nearbyint`), `trunc` (`trunc_f64` üzerinden), uç değerleri (`minimum`,
`maximum`), sınıflandırma yüklemlerini (`is_subnormal`, `is_sign_negative`,
`is_sign_positive`), `expm1`, `log1p`, `hypot`, `cbrt`, `powi` ve IEEE-754
sabitlerini (`epsilon`, `min_positive`, `max_float`) kaydeder ve indirger.

**Bilinen sınırlama — yalnızca AOT (yorumlayıcı geçer):** çok biçimli kayan nokta
işaret tersleme (`fneg`/`fms`) AOT indirgemesinde kayan noktaların işaretini
tersine çevirmez.

---

## Atomik (Atomic) {#atomic}

`MemoryOrder` beş varyanta sahiptir: `Relaxed`, `Acquire`, `Release`, `AcqRel`
ve `SeqCst`. Her işlem açık bir bellek sıralaması alır.

| İşlem | Genel kısıt | Depolama ve sonuç |
|---|---|---|
| `atomic_load` | `T: Atomic` | `&T` okur, `T` döndürür |
| `atomic_store` | `T: Atomic` | `&mut T` konumuna bir değer yazar |
| `atomic_xchg` | `T: Atomic` | `&mut T` üzerinden takas eder, eski değeri döndürür |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | `&mut T` üzerinden karşılaştırır ve takas eder, `(T, Bool)` döndürür |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | `&mut T` üzerinden günceller, eski değeri döndürür |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | İşaretli karşılaştırma kullanır ve eski değeri döndürür |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | İşaretsiz karşılaştırma kullanır ve eski değeri döndürür |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Bit düzeyinde güncelleme yapar ve eski değeri döndürür |

Karşılaştır-ve-takas, ayrı başarı ve başarısızlık sıralamaları alır. Zayıf
varyant sahte (spurious) başarısızlık gösterebilir. `atomic_fence(order)` ve
`compiler_fence(order)`, depolama işleneni olmadan bariyer sağlar.

`Atomic` ve `Integer` bağımsız yeteneklerdir: tamsayı aritmetiği 128 bit
değerleri içerirken, standart atomik uygulamalar 64 bite kadar skaler
genişlikleri kapsar. `target_has_atomic<T>()` seçili hedef için desteği
denetler; tek başına bir protokol uygulaması hedef desteğini veya kilit
serbestliğini (lock freedom) kanıtlamaz.

11 genel RMW işlemi (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) genişliği koruyan doğrudan kayıt
defteri girdilerine (`DeclaredAtomicRmw`) sahiptir; `atomic_load`,
`atomic_store`, `atomic_cmpxchg` ve `atomic_cmpxchg_weak` hâlâ 64 bitlik VBC
işlemlerine takma ad olarak bağlanır, bu nedenle daha dar depolamalar için açık
genişliğe özgü temel işlevleri kullanın. Genel yönlendirme işlevleri,
denetleyici depolanmış-referans kökenini belirlerken `E312` ile de
reddedilebilir. Bu sınırlamalar hedef yetenek sorgusundan bağımsız olarak
genel sarmalayıcı yolundadır. Bkz.
[yerleşik işlev dağıtım uygulaması](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Doğrudan VBC genişliğe özgü temel işlevler {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Int boyutlu (platform işaretçi genişliğinde) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Her `atomic_cas_*` yerleşik işlevi `(T, Bool)` — `(observed_value, succeeded)`
döndürür: başarı durumunda `observed == expected` olur ve `desired`
yerleştirilir (`succeeded == true`); başarısızlık durumunda `observed` geçerli
hücre değeridir ve hücreye dokunulmaz (`succeeded == false`). `ORDERING_*`
sabitleri, genişlik türündeki yerleşik işlevlerin tükettiği `UInt8` güç
merdivenidir (`Relaxed` = `0` … `SeqCst` = `4`); `MemoryOrder` ADT'si ise
bunların üzerindeki türlenmiş arayüzdür.

### Uyumluluk durumu — atomik (kısmi) {#conformance-status-atomic-partial}

Paket: `core-tests/intrinsics/atomic/`. Tek iş parçacıklı uyumluluk testleri,
yorumlayıcı altında yükleme/depolama, `fetch_add`/`sub`/`and`/`or`/`xor`,
`exchange`, karşılaştır-ve-takas ve bariyerler için değer anlambilimini
(oku-değiştir-yaz sonucu ve döndürülen önceki değer) doğrular. Atomik yükleme,
depolama, karşılaştır-takas ve RMW işlemleri, Katman 0 ve Katman 1 genelinde
çağrı sınırları boyunca hem açığa çıkarılmış yerel skaler yazmaçlar hem de kayıt
alanları üzerinde tekdüze biçimde çalışır; aynı zamanda bellek erişiminden önce
uyumsuz taşıyıcıları (yönetilen yığın nesne başlıkları, uyumsuz skaler
genişlikler, emekli edilmiş açık yazmaç adresleri, tamsayı olmayan işlenenler
ve salt okunur ödünç almalar üzerinden yazmalar) temiz biçimde reddeder.

**Bilinen sınırlamalar — yalnızca AOT:** atomik işlemleri `List.as_mut_ptr()`
aracılığıyla elde edilen bir ham işaretçi üzerinden süren işlemsel testler
(düz `store` ve `load` dahil), atomik yönergelerin kendisinden değil AOT'deki
`List` destekli ham işaretçi depolama yolundan dolayı AOT altında başarısız
olur. `MemoryOrder` türü, `ORDERING_*` sabitleri ve bariyerler her iki
katmanda da geçer. İş parçacıkları arası sıralama anlambilimi bir eşzamanlılık
paketine aittir (burada kapsam dışıdır).

---

## Bellek {#memory}

```verum
// Yığın (Bulk)
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Türlenmiş (Typed)
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // örtüşüyorsa UB
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // sızdır, drop yok
transmute<S, D>(value: S) -> D                    // bitleri yeniden yorumla

// İşaretçi
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Dilim (güvensiz)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// Ham başlatma
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// core.intrinsics.lowlevel.mmio'dan tek yazmaçlı işlemler
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// core.intrinsics.memory'den güvensiz blok ve liste-depolama işlemleri
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Kardeş yardımcılar: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Referans dönüşümü
ptr_to_ref<T>(p: *const T) -> &T                   // null ise UB
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

`*const Byte` üzerindeki bir ham dilim, sağlanan adresten başlayarak bitişik
baytları okur. Yerinde bayt yazmak için `slice_from_raw_parts_mut` işlevine
bir `*mut Byte` sağlayın. Uzunluk, eleman sayısını sayar. Sahibi bir
`List<Byte>` olduğunda, görünümün listenin depolama yerleşimini koruması için
`as_slice()` veya `as_mut_slice()` yöntemini kullanın.

`list_storage_move` tek bir münhasıran ödünç alınmış liste içinde `count`
eleman yuvasını taşır ve `()` döndürür. Her iki aralık da listenin
kapasitesine sığmalıdır ve örtüşebilir. İşlem uzunluğu değiştirmez ve hiçbir
eleman kopyalama ya da düşürme (drop) çalıştırmaz. Çağıran, hangi yuvaların
başlatılmış kaldığını izlemeli ve her canlı değerin tam olarak bir kez
düşürülmesini sağlamalıdır. Bir referansı yuvalar arasında taşımak özgün yaşam
süresini korur.

Doğrudan `@intrinsic("replace", slot, replacement)` çağrıları
`core.base.memory.replace` ile aynı denetimli yuva yazma sözleşmesini izler:
tür denetleyicisi argüman sayısını doğrular, münhasır değişebilir bir yuva
referansı gerektirir, yerine koyma türlemesini denetler, çağrı-ödünç
(call-loan) ve afin tüketim kurallarını uygular, denetimli referans
kaçışlarını reddeder, döndürülen değerde eski yük kökeni takibini korur ve
hedef yuvada depolanmış-ödünç yazma kökenini muhafaza eder.

### Başlatma durumunu izleme {#tracking-initialization}

Bir yuvanın değer tutup tutmadığını denetlemeniz gerektiğinde `Maybe<T>`
kullanın. `is_some()` ham depolamayı okumadan varyantı denetler.
`replace(value)` `Some(value)` depolar ve önceki seçeneği döndürür. `take()`
geçerli seçeneği döndürür ve `None` bırakır. Sıfır geçerli bir yüktür.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

`core.intrinsics.memory` içinde güvensiz `uninit<T>()` ve `zeroed<T>()`
işlevleri doğrudan `T` döndürür ve her iki yürütme katmanında da genel
örnekleme boyunca `T`'nin bildirilen depolama yerleşim meta verilerini
(`InitMemory`) korur. `uninit<T>()` üzerinden gelen depolamayı okumadan veya
düşürmeden önce başlatın. `zeroed<T>()` sonucunu yalnızca tamamı sıfır olan bit
örüntüsü `T` için geçerli olduğunda bir değer olarak kullanın.

Elle başlatma için `core.base.memory.MaybeUninit<T>`, başlatma etiketi
olmadan tek bir `T` sarmalar. `as_mut_ptr()` üzerinden yapılan yazmalar dahil
olmak üzere başarılı yazmaları kendiniz izleyin. `assume_init()`,
`assume_init_ref()` veya `assume_init_mut()` işlevlerini yalnızca yuvanın
geçerli bir `T` içerdiğini kesinleştirdikten sonra çağırın. Ham bir referans
bu olguyu kesinleştiremez.

Sarmalayıcının `write(value)` yöntemi eski yükü düşürmeden yuvanın üzerine
yazar. Sarmalayıcıyı düşürmek de yükün yıkıcısını (destructor) atlar.
Depolamayı yeniden kullanmadan veya serbest bırakmadan önce canlı bir değeri
dışarı taşıyın ya da tam olarak bir kez düşürün.

### Ham bellek ve hizalama {#raw-memory-and-alignment}

Adresi `T.alignment` ile karşılaştırıp denetlemek için `ptr_is_aligned<T>`
kullanın. Bu denetim değeri okumaz veya adresin canlı olduğunu kesinleştirmez.
`T`'nin doğal hizalamasından yoksun olabilecek bir adresteki değer için
`ptr_read_unaligned<T>` veya `ptr_write_unaligned<T>` kullanın. Çağıran,
değerin tamamını kapsayan canlı, okunabilir veya yazılabilir bir bölgeye
gereksinim duyar. Depolamadan okunan bir değer, bildirilen türü için geçerli
bir gösterime sahip olmalıdır. `volatile_copy` ve `volatile_set` işlevlerini
bir `unsafe` bloğu içinde çağırın. Sayım eleman cinsindendir. 8, 16, 32 veya
64 bit genişliğinde somut bir tamsayı, `Float32`, `Float64`, `Bool` ya da `Char`
sağlayın. Açık bir tür parametresi veya aynı boyuttaki bir kayıt eleman türünü
belirleyemez.

Sıfırdan farklı bir sayım için hizalanmış işaretçiler ve hedefte yeterli
yazılabilir alan sağlayın. Kopyalama ayrıca başlatılmış, okunabilir kaynak
elemanlar gerektirir. Örtüşen aralıklara izin verilir. Öz-kopyalama her
uçucu (volatile) okuma ve yazmayı gerçekleştirir. Sıfır sayım null işaretçilere
izin verir. Uçucu erişim hiçbir atomiklik veya eşzamanlılık sağlamaz.

Ham yazma argümanının sahipliğini aktarır ve önceki içeriğin yıkıcısını atlar.
Önce varsa önceki sahibi serbest bırakın. Afin bir değeri geri okuduktan sonra
o sahibi bir kez tüketin ve eski baytları başlatılmamış kabul edin. Birden çok
alanlı bir kayıt tam Verum değer yuvaları kaplar. Harici bir kablo biçimi için
tek tek skaler alanları okuyun ve bayt sırasını açıkça hesaba katın.

---

## Tür bilgisi {#type-info}

Depolama yerleşimi ve kimliği için tür özelliklerini kullanın. Bunlar genel
çağrılar ve kaydedilmiş bayt kodu boyunca kesin tür argümanlarını korur.

| Özellik | Sonuç | Anlam |
|----------|--------|---------|
| `T.size` | `Int` | Bayt cinsinden bildirilen depolama boyutu |
| `T.alignment` | `Int` | Gerekli depolama hizalaması |
| `T.stride` | `Int` | Hizalanmış dizi-eleman adımı (stride) |
| `T.bits` | `Int` | Bit cinsinden bildirilen depolama boyutu |
| `T.id` | `UInt64` | Tek bir bağlanmış program içindeki denetlenmiş kimlik |
| `T.name` | `Text` | Tam türün tanılama adı |

Boyutlar, takma adlar ve genel argümanlar dahil çözümlenmiş bildirimden gelir.
Bir türün yazımı yerleşimini belirlemez. Eksik yerleşim meta verisi bir
hatadır; varsayılan bir makine-sözcük boyutu üretmez.

`T.id`, tek bir bağlanmış program içinde eksiksiz çözümlenmiş türü tanımlar.
Takma adlar hedefleriyle kimliği paylaşır; nominal bildirimler ve genel
argümanlar ayrı kalır. Uygulama, kompakt bir tanımlayıcıyı kabul etmeden önce
tam anahtarı denetler. Eksik tanıklar veya bir çakışma hata üretir. Bu sayılar
kalıcı şema veya derlemeler arası tanımlayıcılar değildir. Bkz.
[tür özellikleri](/tr/docs/language/type-properties#names-and-identifiers).

`T.name` takma adları çözümler ve nominal sahipleri ile genel argümanları
içerir. Bu bir tanılama metnidir; benzersiz bir anahtar veya bir değeri
dönüştürme yetkisi değildir. VBC için eksiksiz hesaplama sözleşmesi
kullanılamayan çağrılabilir türler ve çözümlenmemiş izdüşümler, silinmiş bir
ad atanmak yerine reddedilir.

`core.intrinsics.type_info` iki ek sorgu dışa aktarır:

- `needs_drop<T>() -> Bool`, bildirim sahipliğindeki gerçek yok etme planının
  temizlik gerçekleştirip gerçekleştirmediğini bildirir. Eksik alan veya yıkıcı
  kanıtı bir hatadır. Sahipli bir kayıt, alanları skaler olsa bile temizlik
  gerektirir.
- `min_align() -> USize`, bildirilen bayt yerleşiminden en küçük temel
  hizalamayı elde eder.


---

## Dönüşüm {#conversion}

```verum
// Tamsayı ↔ kayan nokta
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Duyarlılık
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Bit düzeyinde yeniden yorumlama
unsafe fn bitcast<S, D>(x: S) -> D   // eşit genişlikli sayısal skalerler

// Bayt yerleşimleri
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Genişliğe özgü: 2, 4 veya 8 baytlık dizilerle Int girdi/çıktı
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Bayt sırası (Endianness)
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Kolaylık işlevleri
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Bir tamsayının veya IEEE kayan nokta değerinin bitlerini yeniden yorumlamak
için `unsafe` bir blok içinde `bitcast` kullanın. Her iki tür argümanı da eşit
bit genişliğine sahip sayısal skalerlere çözümlenmelidir. Bir referans, kayıt
veya tutamaç yalnızca depolaması aynı boyutta olduğu için sayısal bir skaler
görevi göremez.

Sabit IEEE çiftleri için `f32_to_bits`, `f32_from_bits`, `f64_to_bits` ve
`f64_from_bits` kullanın. Yorumlayıcı, kendi değer etiketleriyle çakışacak
binary64 NaN örüntülerini reddeder. Little-endian hedeflerde `to_le` ve
`from_le` bayt sırasını korur, `to_be` ve `from_be` ise tersine çevirir.

### Uyumluluk durumu — dönüşüm (kısmi) {#conformance-status-conversion-partial}

Paket: `core-tests/intrinsics/conversion/`.

Bayt dönüşümü desteği seçilen sayısal bildirime ve yürütme arka ucuna
bağlıdır. [`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
içindeki bildirimler sonuç biçimlerini belirtir; depolamalarını ise seçilen
üretici de belirler.

### Bayt dönüşümü sınırlamaları {#byte-conversion-limitations}

macOS arm64 üzerindeki olağan yorumlayıcı denetimleri bu biçimler için her
çıktı baytını doğrular:

| Çağrı ve sonuç bağlaması | Yorumlayıcı |
|---|---|
| `UInt64.to_be_bytes()`, çıkarımlanan sonuç türü | Döngüde dizinlenmiş okumalar dahil beklenen baytlar geçer. |
| `UInt64.to_be_bytes()` veya `UInt64.to_le_bytes()`, açık `[Byte; 8]` sonucu | Beklenen baytlar geçer. |
| Türlenmiş `[Byte; 8]` sabiti | Beklenen baytlar geçer. |
| `[Byte; 2]` ile `UInt16.to_be_bytes()` veya `[Byte; 4]` ile `UInt32.to_be_bytes()` | Beklenen baytlar geçer. |

AOT doğrulaması ayrı kalır. Odaklanmış LLVM/JIT denetimleri seçili sayısal
gövdeleri ve dizi çağrı-sonucu depolamasını kapsar, ancak eksiksiz AOT
programlarını, ters dönüşümleri veya keyfi işlev-sınırı kullanımını
kesinleştirmez. Kanıtlanmamış depolamaya sahip yerel tüketiciler
[belgelenmiş derleme retlerini](/tr/docs/architecture/codegen#storage-of-array-call-results)
korur.

Sabit boyutlu bayt dizilerinin evrensel tek bir depolama yerleşimi yoktur.
Özdeş dizi imzalarına sahip seçili işlevler paketlenmiş veya liste destekli
değerler döndürebilir. Bir sonucu `[Byte; N]` türüne bağlamak, onu tek başına
bitişik bir bayt arabelleğine kopyalamaz. Ne bildirilen bir dönüş türü ne de
geçen bir eleman denetimi FFI için güvenli bir ham bayt işaretçisini kanıtlar.
Hedef arka uçtaki gerçek üretici ve tüketici için
[bayt arabelleği sözleşmesini](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
izleyin.

[`Sha256.digest`](/tr/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
ayrıca dahili big-endian uzunluk dönüşümü dahil olmak üzere olağan yorumlayıcı
üzerinden bilinen yanıtlı bir girdi için beklenen özeti döndürür. Diğer özetler
ve yerel özet yürütmesi kendi doğrulamalarını gerektirir.

Float32 bit yeniden yorumlamasının ayrı bir AOT sınırlaması vardır:
`f32_to_bits` ve `f32_from_bits` beklenen bit örüntüsü yerine `0`
döndürebilir.

---

## Denetim {#control}

```verum
trap() -> !                         // durdur — "yürütülmemeli"
unsafe fn unreachable() -> !         // UB ipucu
debugtrap()                          // kesme noktası
nop()                                 // boş işlem yer tutucusu
unsafe fn assume(cond: Bool)          // eniyileyici ipucu
likely(cond: Bool) -> Bool            // dallanma tahmini ipucu
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // anında; geri sarma (unwinding) yok
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // İşletim sistemi RNG
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` eşzamanlı bir geri çağrıyı çalıştırır
ve değerini `Result.Ok` içinde döndürür. Bir panik yakalarsa hata bir
`IntrinsicPanicInfo` olur. Metnini ödünç almak için `message()` çağırın ve
isteğe bağlı ödünç alınmış bir `IntrinsicSourceLocation` elde etmek için
`location()` çağırın. Konumu `file()`, `line()`, `column()` ve `offset()`
ile okuyun. `panic_impl` girişi dosya, satır ve sütunu sağlar ve sıfır ofset
kaydeder. [Panik yükü testleri](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Uyumluluk durumu — denetim (doğrulanmamış) {#conformance-status-control-value-surface-both-tiers}

Paket: `core-tests/intrinsics/control/` (`verum test --interp` ve `--aot`).

**Dallanma ipucu (branch-hint)** yerleşik işlevleri anlamsal olarak
saydamdır — birincil işlenenlerini değiştirmeden döndürürken eniyileyiciyi
yönlendirirler: `likely(c)` / `unlikely(c)` `c` döndürür ve `expect<T>(v, hint)`
`v` döndürür (ipucu yalnızca yol göstericidir).

`likely`, `unlikely` ve `expect`, her iki yürütme katmanında da ilk argümanını
değiştirmeden döndüren ve ipucu işlenenini yol gösterici kabul eden kayıtlı
`expect` yerleşik işlevi üzerinden indirgenir.

Kapsanan işlemler arasında dallanma ipucu özdeşliği (`Int` / `Bool` / `Text`),
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈ `[0.0, 1.0)`,
`random_u64()` ve denetim akışına gömülü ipuçları bulunur.

**Bilinen sınırlama:** genel `expect<T>`, aritmetik kullanımı
(`acc + expect(i * i, 0)`) hatalı bir sonuç üreten kutulanmış bir değer
gösterimi döndürebilir; genel olmayan `likely` ve `unlikely` ipuçları bundan
etkilenmez.

Panik yükü testleri, serileştirilmiş bayt kodundan yürütme dahil olmak üzere
yorumlayıcıda normal geri çağrı tamamlanmasını ve konumlu bir paniğin
kurtarılmasını kapsar. Iraksak (diverging) ve öngetirme (prefetch) işlemleri
için kapsam kısmi kalır.

---

## Platform {#platform}

Hedef ve derleme kipi sabitleri seçili derleme yapılandırmasını kullanır.
`is_debug()` hata ayıklama doğrulamaları bayrağını izler; `is_release()` bunun
tümleyenidir. Bu sorgular derleyiciyi çalıştıran makineyi değil hedefi
tanımlar.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // kompakt kodlama, bkz. platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // pause / yield yönergesi
```

x86_64 üzerinde `rdtscp()` zaman damgası sayacını ve `IA32_TSC_AUX` değerini
birlikte okur. Yardımcı değeri işletim sistemi seçer. İşlemci kimliğinden
farklı bir anlama sahip olabilir. Yürütme CPUID kullanma ve sayacı okuma izni
gerektirir ve RDTSCP olmayan bir CPU'da başarısız olur. Bu işlem çekirdekler
arasında tam bir bellek bariyeri veya eşzamanlılık sağlamaz.

`target_has_atomic<T>()`, takma adlar dahil olmak üzere bildirilen bir
tamsayı, boole veya işaretçi türü için atomik depolama desteğini bildirir.
Seçili arka ucun atomik genişlik sınırını VBC tarafından uygulanan
genişliklerle birleştirir. Eşit boyut bir kaydı atomik yapmaz; çözümlenmemiş
tür argümanları reddedilir. Genel bayt kodu tür tanığını tutar ve bunu
yürütme hedefine karşı değerlendirir.

`target_has_feature(feature: Text)` seçili CPU özellik kataloğunu tam adla
denetler. Devre dışı ve bilinmeyen adlar `false` döndürür; kullanılamayan
hedef meta verisi bir hatadır. CPU ve özellik seçenekleri hem sorguları hem de
yerel kod üretimini yönetir. Geçersiz CPU adları ve özellik anahtarları
reddedilir.

Atomik depolama desteği hedefin yürütme modelini izler; paylaşılan bellekli iş
parçacığı sözü vermez. Örneğin WebAssembly, `atomics` CPU özelliği olmadan tek
iş parçacıklı modelinde atomik depolama işlemlerini destekleyebilir. Bu ayrım
önemli olduğunda özellik sorgusunu kullanın. Bu işlevler desteklenen `@cfg`
yüklemlerini genişletmez. Tek başına VBC gömücüleri hedef yeteneklerini açıkça
sağlamalıdır; eksik yetenekler asla tahmin edilmiş bir yanıta dönüşmez.

---

## SIMD {#simd}

Şerit düzeyinde temel öğeler (`core/intrinsics/simd.vr`). Daha üst düzey API
[`simd`](/tr/docs/stdlib/simd) modülünde yer alır.

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Yatay indirgemeler
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Eleman bazlı aritmetik
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Karşılaştırmalar ve maskeli seçim
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Bit düzeyi ve kaydırma işlemleri
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Tensör {#tensor}

**Opak tutamaçlar** (arayüzde `Int`) üzerinde çalışma zamanı tensör
hesaplaması. `math.tensor` ve autodiff yığınını destekler. Yorumlayıcı CPU
çekirdeklerini çalıştırır (`crates/verum_vbc/src/interpreter/tensor.rs`;
SVD/QR/eig/einsum/conv2d dahildir); Katman 1 ise C/C++ ara katmanları olmadan
doğrudan LLVM IR'ye indirger.

**Kablo sözleşmesi ve alt işlem kodu kodlaması.** Her tensör yerleşik işlevi
`[dst][mode?][arg-registers…]` işlenenleriyle `Opcode::TensorExtended`
(`0xFC`) yayar — tüm değerler yazmaçlarda gelir, asla satır içi anlık
değerler (immediate) olarak gelmez ve yönerge akışını ilerleten şey kolun
okumaları değil işlenen-bayt zarfıdır. Bu, yayıcı, yorumlayıcı kolları ve AOT
indirgemesi tarafından paylaşılan tek otoritedir. `TensorSubOpcode` içinde:

- `TensorSubOpcode::BatchNorm`, **`0xB9`** alt işlem koduna atanmıştır.
- **`0xFF`** alt işlem kodu baytı, genişletilmiş `TensorExtSubOpcode` kaçış
  zarfları (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`)
  için kalıcı olarak `TENSOR_EXT_ESCAPE_SUB_OP` biçiminde ayrılmıştır.
  `TensorSubOpcode::from_byte(0xFF)` kalıcı olarak `None` döndürür; böylece
  `BatchNorm` işlenenlerinin kaçış zarflarıyla çakışmaması sağlanır.

### Eleman veri türleri (`DTYPE_*` sabitleri) {#element-dtypes-dtype-constants}

Bunları `tensor_new` / `tensor_fill` / `tensor_from_slice` / `tensor_cast`
işlevlerine geçirin — çalışma zamanındaki `DType` bayt kodlamasını yansıtırlar:

| Sabit | Kimlik | | Sabit | Kimlik |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Okumalar (`tensor_get_scalar → Float`) ve yazmalar (`tensor_set_scalar`,
doldurmalar, `from_slice` kopyaları), F32 ve tamsayı tensörleri dahil olmak
üzere her iki yönde de **dtype dönüştürücüdür**. Yerel tensör ayırma, dilim
başlatma ve serbest bırakma (`verum_tensor_free`), ayırma ve serbest bırakma
genişliklerinin her zaman eşleşmesi için destekleyici arabellek bayt
boyutlarını tensör başlığında saklanan `u8` `dtype` değerinden hesaplar
(`DTYPE_COMPLEX128` için eleman başına `16` bayt, skaler dtype'lar için
eleman başına `8` bayt).

### İşlem kodu (op-code) tabloları {#op-code-tables}

| `tensor_unop` op | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (Bool tensör).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 tümünü indirger).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

Bayt değerleri VBC yönerge tanımlarındaki `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` ve `CompareOp` tarafından belirlenir.

### Gruba göre arayüz {#surface-by-group}

```verum
// Oluşturma                       // Üreticiler
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Şekil                           // Dizinleme
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // Tutamaç listesi
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // Tutamaç listesi
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Eleman bazlı                    // Doğrusal cebir
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// İndirgemeler                    // Normalleştirme
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // şerit bazlı
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // kararlı LSE
tensor_argmax(t, axis)  // → I64 dizin TENSÖRÜ (axis<0 ⇒ düz global)
tensor_topk(t, k, axis) // → DEĞERLER tensörü, azalan sıralı
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Evrişimler (valid padding, stride 1)
tensor_conv(input, kernel)     // 1-B işlenenler otomatik NCHW'ye sarmalanır
tensor_conv2d(input, kernel)   // NCHW girdi, OIHW çekirdek

// Gelişmiş
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Tek çıktılı sözleşmeler {#single-output-contracts}

`.vr` arayüzü TEK bir tutamaç döndürür; bu nedenle her ayrıştırma
belgelenmiş **birincil çarpanını** döndürür: `tensor_qr → Q`,
`tensor_svd → tekil değerler`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → özdeğerler`, `tensor_topk → değerler`,
`tensor_split` → tutamaç (bölünmüş listeye bir tutamaç döndürür). Çok çarpanlı dönüş
demetleri bu ham tutamaç arayüzü üzerinden sunulmaz; tüm çarpanlar
gerektiğinde `core.math.linalg` ayrıştırmalarını kullanın.

### Katman sözleşmesi {#tier-contract}

* **Yorumlayıcı (Katman 0)** — tam arayüz, CPU çekirdekleri;
  uyumluluk: `core-tests/intrinsics/tensor`.
* **AOT (Katman 1)** — çekirdek grup (`new`/`fill`/`from_slice`/
  eleman erişimi/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) yerel IR gövdelerine indirgenir; diğer tüm
  işlemler tanımsız bir extern yerine desteklenmeyen işlemi adlandıran bir
  çalışma zamanı tuzağına indirgenir, böylece desteklenmeyen bir işlem bağlantı
  zamanı yerine çağrı noktasında başarısız olur. Eksene duyarlı `reduce` ve
  `softmax`, Katman 1 indirgemesi olmayan işlemler arasındadır.

### Bilinen sınırlamalar {#open-defects}

| Sınırlama | Sizin için anlamı |
|---|---|
| Bir matrise karşı satır-döşemesi (row-tile) için yayınlama (broadcasting) hiçbir şey döndürmez | İşlemden önce işleneni açıkça genişletin. |
| `det` ve `trace` yanlış değer kanalı üzerinden yanıt verir | Sonuçları kullanılabilir değildir; bunun yerine bir çarpanlara ayırmadan hesaplayın. |
| İndirgeme ve softmax önceden derlendiğinde `axis` parametresini yok sayar | Her şey üzerinden indirgeme yaparlar. Yorumlayıcı altında `axis` dikkate alınır. |
| Tensörlerde otomatik bellek geri kazanımı ve `Display` biçimlendirmesi yoktur | Yerel tensörler ayırma ve `verum_tensor_free` için dahili `dtype`/şekil başlık meta verilerini saklar, ancak tensörler uzun döngüler boyunca otomatik olarak geri kazanılmaz ve f-dizgileri içinde ham tutamaçlar olarak işlenir. |
| Eleman erişimi bir görünümün adımlarını (strides) yok sayar | Bir görünüm üzerinden değil temel tensör üzerinden okuyun. |

---

## GPU {#gpu}

`math.gpu` ve `@kernel` tarafından kullanılan alt düzey düzenleme
(orchestration) yerleşik işlevleri (`core/intrinsics/gpu.vr`). Bu ham
katmandaki her işlev genel değildir ve opak `Int` tutamaçları/durum kodları
alıp verir:

```verum
// Aygıt yönetimi
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Ayırma
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Aktarımlar
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Akışlar ve olaylar
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Çekirdek başlatma (6 arg: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// Çizge API'si (yakalama + yeniden oynatma)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Numaralandırma
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Profilleme
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Çalışma zamanı {#runtime}

`core/intrinsics/runtime/` altında yer alan ve etkin çalışma zamanı
özelliklerini destekleyen çalışma zamanı katmanı yerleşik işlevleri.
Yapılandırılmış biçimler için [`runtime`](/tr/docs/stdlib/runtime) sayfasına bakın.

### Eşzamansız (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Bu modül ham çalışma zamanı ABI'sini bildirir. Opak tutamaçları `Future`
uygulamaz ve tek başına bir bildirim arka uç desteğini kesinleştirmez.

Türlenmiş tek seferlik yoklama (polling) işlevi
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`
işlevidir. Çağıranın `&mut Context` değeriyle seçilen `Future.poll`
uygulamasını bir kez çağırır; `Poll.Ready(value)` için `Some(value)` ve
`Poll.Pending` için `None` döndürür. Bekleyen bir future daha sonra bildirim
almak üzere sağlanan uyandırıcıyı (waker) klonlayabilir ve hazır bir değer,
future veya bağlam tarafından sağlanan herhangi bir referans yaşam süresini
korur. Bir yürütücüyü sürmez.

Ham `@intrinsic("future_poll_sync")` ve `@intrinsic("exec_with_recovery")`
işlemlerinin uygulaması yoktur. Bu bildirimlere yapılan çağrılar VM tarafından
reddedilir; AOT indirgemesi ulaşılabilir desteklenmeyen bildirimleri reddeder.
Bu ham işlemlerden ne bekleyen bir sonuç ne de başarılı bir kurtarma
çıkarılabilir. Yoklama için türlenmiş `Future` arayüzünü kullanın; kurtarma
API'leri kendi uygulamalarını ve doğrulamalarını gerektirir.

`core.intrinsics` tarafından yeniden dışa aktarılan diğer ham bildirimler
arasında `spawn_with_env`, `executor_spawn`, `executor_block_on`,
`default_executor`, `default_io_driver`, `global_allocator`,
`middleware_chain_empty`, `single_thread_block_on`, `async_sleep_ms`,
`async_sleep_ns`, `spawn_supervised`, `supervisor_log_escalation` ve
`supervisor_set_parent` ile `RecoveryError` (`RawRecoveryError` üzerinden
yeniden dışa aktarılır) ve opak tutamaç sarmalayıcıları `RawJoinHandleOpaque`,
`RawExecutorHandle`, `RawFutureHandle`, `RawSupervisorHandleOpaque`,
`RawChildSpecOpaque`, `RawExecutionEnvOpaque`, `RawRecoveryContextOpaque`,
`RawCircuitBreakerOpaque`, `RawIODriverHandle`, `RawMiddlewareChainOpaque`
ve `RawSingleThreadExecutorOpaque` bulunur. Türlenmiş API'ler ve
sınırlamaları için [async](/tr/docs/stdlib/async) ve
[runtime](/tr/docs/stdlib/runtime) sayfalarına bakın.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### Sistem çağrıları (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Zaman (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` çalışma zamanında yürütme konağını sorgular. AOT indirgemesi
Linux ve macOS için bir uygulama sağlar; desteklenmeyen hedefler reddedilir.
Bir işletim sistemi sorgu hatası uydurulmuş bir işlemci sayısı yerine hata
olarak raporlanır.

### Ham bellek (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Ham adres (`Int`-işaretçi) bellek işlemleri — `core/intrinsics/memory.vr`'nin
türlenmiş işaretçilerinin altındaki bayt taneli katmandır. Adresler yalın
tamsayılardır (`cbgr_allocate` veya FFI'dan alınır); tüm ofsetler bayt
cinsindendir.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // örtüşmeyen (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // örtüşmeye güvenli (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // value % 256 ile doldurur (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // memset_addr(dst, 0, n) üzerinde sarmalayıcı
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // ilk NUL'a kadar
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

`memcpy_addr`, `memmove_addr`, `memset_addr` ve `memcmp_addr` adlarındaki
`_addr` son eki, bu `Int`-adres işlevlerini `core.intrinsics.memory`
içindeki türlenmiş işaretçili `memcpy`, `memmove`, `memset` ve `memcmp`
bildirimlerinden ayırır.

### İşletim sistemi sistem çağrıları (`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

`core.sys`, `core.io`, `core.net` ve `core.base.panic` modüllerini
destekleyen merkezî çekirdek sınırı yerleşik işlevleri. Bildirimler
`__*_raw` adlandırma kuralını korur; Katman 0, VBC çalışma zamanı işleyicileri
üzerinden dağıtım yaparken Katman 1 hedef üçlüsüne (target-triple) özgü LLVM
IR yayar (Linux'ta `syscall`/`svc #0`, macOS'ta `libSystem`, Windows'ta
`kernel32`/`ntdll`).

| Grup | İşlevler |
|---|---|
| **Dosya G/Ç** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **Reaktör zaman aşımlı G/Ç** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (durum: `>0` ilerleme, `0` boş/yok, `-1` EOF, `-2` zaman aşımı, `-3` reaktör hatası, `-4` G/Ç hatası) |
| **Zaman ve ham bellek ayırma** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Süreç ve ortam** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Bağlam, erteleme ve eşzamanlama** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr ve çıkış** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### G/Ç motoru ve soketler (`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

`core.io.engine` modülünü destekleyen düşük düzeyli hazırlık çoklayıcısı ve
soket seçeneği yerleşik işlevleri (Linux'ta `epoll`, macOS'ta `kqueue`,
Windows'ta IOCP + WinSock):

```verum
// Hazırlık çoklayıcısı
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Soket seçenekleri
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// Motor aracılı eşzamansız soket G/Ç
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Gömülü betikleme (`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

Ergonomik [`core.script`](/tr/docs/stdlib/script) API'sinin altındaki
konaktan betiğe VBC yorumlayıcı bağlamaları. Uygulama kodu `core.script`
modülünü tercih etmelidir; bu yerleşik işlevleri yalnızca özel konak
bağlamaları oluştururken kullanın. Kaynak derlemesi yüklü bir derleyici
kancası gerektirir (CLI ve REPL'de mevcuttur); derleyici kancası olmayan
soyulmuş AOT ikilileri hata türü `4` (`compiler-unavailable`) bildirir.

| Grup | Türler / İşlevler |
|---|---|
| **Opak tutamaçlar** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Motor ve korumalı alan** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Değerlendirme ve bağlı oturumlar** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` yok, `1` derleme, `2` çalışma zamanı, `3` giriş-bulunamadı, `4` derleyici-yok, `5` dahili) |
| **Sonuç inceleme** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` opak), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Koleksiyon düzenleme (marshaling)** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Geneller ve geri çağrılar** | Konak tarafı: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. Betik tarafı: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Paylaşılan dünyalar** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Eşzamanlama (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Ham WaitGroup ilkelleri:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Doğrulama — tuzak üretmez (kararı döndürür; ChkRef tarzı tuzaklar
// bu API değil, dereferans noktası denetimleridir)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Açık ayırma köprüsü — 32 baytlık AllocationHeader modeli
// (size@0, align@4, generation@8, epoch@12, flags@20) üzerinde kullanıcı işaretçisi API'si.
// Her iki katman yerleşimi paylaşır: AOT verum_cbgr_* çalışma zamanı üzerinden,
// yorumlayıcı bit düzeyinde özdeş bir uygulama üzerinden.
// Hizalama 32'ye kadar (ikinin kuvveti) dikkate alınır; 0 = başarısızlık.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // 0 üzerinde boş işlem (no-op)
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // min(old,new) korur

// Ek çalışma zamanı yaşam döngüsü ve denetim ilkelleri:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Metin (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

Kopya kendi UTF-8 baytlarına sahiptir ve gömülü NUL'ları korur. Uzunluk
baytları sayar. Her iki işlem de çalışma zamanında oluşturulan değerler dahil
ödünç alınmış metni kabul eder.

| İşlem | Sonuç |
| --- | --- |
| `text_capacity(&Text)` | Bayt cinsinden kullanılabilir depolama kapasitesi |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Ham bayt görünümü ve sahipli depolama yaşam döngüsü yardımcıları |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` ve `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | Sahipli `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | Bir bayt dilimi için `Char` ve `(Char, Int)` |
| `char_encode_utf8(ch, buf)` | Değişebilir bayt dilimine yazılan UTF-8 bayt sayısı |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Unicode karakter sınıflandırma yüklemleri (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Büyük/küçük harf eşleme, hata ayıklama kaçışı ve Unicode genel kategori araması |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Metin iletili çalışma zamanı panik ve hata ayıklama doğrulama kancaları |


### Yürütme katmanı (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // VBC yorumlayıcısında (Katman 0) true; AOT'de false
get_tier() -> UInt8             // 0 = VBC yorumlayıcısı, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // katman yükseltme ipucu
```

`get_tier()` VBC/AOT yürütme katmanını bildirir (VBC yorumlayıcısı için `0`,
LLVM AOT için `3`); Verum, JIT olmadan VBC yorumlayıcısına veya yerel AOT'ye
derler. CBGR referans güvenliği katmanları (`ExecutionTier`),
`core.runtime.env` içinde tanımlanan ayrı bir türdür.

---

## Alt düzey (Ring 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel`, donanım algılama `core.sys` ile etkileşime
girdiği için Ring 0 yerine **Ring 1 (`platform`)** katmanında yer alır
(örneğin `lowlevel.aarch64`, `core.sys.linux.auxv` modülünü inceler).
`x86_64`, `aarch64` ve `kernel` içindeki mimariye özgü yerleşik işlevler
`@llvm_only` kapsamındadır ve VBC yorumlayıcısında kullanılamaz;
`lowlevel.mmio` içindeki uçucu yazmaç ilkelleri her iki katmanda da
desteklenir.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Öğe | İmza / Tür | Açıklama |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Taşınabilir hedef CPU yetenek anlık görüntüsü. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Bit cinsinden azami hedef SIMD yazmaç genişliği. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Bit cinsinden tercih edilen hedef SIMD yazmaç genişliği. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

Çıplak donanım sürücüleri (`core.sys.mmio`) ile düşük düzeyli eşzamanlama
arasında paylaşılan uçucu bellek eşlemeli G/Ç yazmaç erişimleri ve bellek
bariyerleri. Hem yorumlayıcı hem de yerel AOT, yazmacın genişliğinde uçucu
erişimler yayar (işaretçiler canlı, doğal olarak hizalanmış depolamayı
adreslemelidir).

```verum
// Uçucu yazmaç yükleme ve depolamaları
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Bellek bariyerleri (BarrierKind, core.sys.mmio tarafından yeniden dışa aktarılır)
public type BarrierKind is
    | Compiler    // Yalnızca derleyici yeniden sıralamasını önle
    | Acquire     // Yükleme bariyeri
    | Release     // Depolama bariyeri
    | AcqRel      // Acquire + release
    | SeqCst;     // Tam sıralı tutarlılık

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Veri eşzamanlama bariyeri

@intrinsic("isb")
public fn isb();   // Yönerge eşzamanlama bariyeri
```

Barındırılan hedeflerde (yorumlayıcı ve AOT), `volatile_load_acquire` /
`volatile_store_release` ve atomik yerleşik işlevler açık sıralama
anlambilimi taşırken `barrier(kind)` şu anda boş işlem (no-op)
sarmalayıcısıdır; çekirdek ve gömülü derlemeler `volatile_*` işlemlerini
`dsb()` ve `isb()` ile eşleştirir.


### `lowlevel/x86_64.vr` (yalnızca x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// Bit işleme
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Kriptografik
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Ayrıcalıklı ve çekirdek denetimi
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Zamanlama / serileştirme
rdtsc / rdtscp / mfence / lfence / sfence / pause

// Port G/Ç
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (yalnızca aarch64) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Daha önce burada kısaltılanlar dahil her yetenek alanı `has_` ön ekini taşır;
// tek UInt32 olan `sve_width`tir.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // taşınabilir takma ad
cpu_features() -> Aarch64CpuFeatures

// NEON kayan nokta
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON tamsayı
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Nokta çarpım (biriktirmeli: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Kriptografik
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE atomikleri
ldadd_i64 / swp_i64 / cas_i64

// Sistem yazmaçları ve istisnalar
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Bellek bariyerleri
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Önbellek ve TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// İpuçları
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Başlangıç girişleri
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Kesme prologları / epilogları ve kesme denetimi
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Çapraz başvurular {#cross-references}

- **[simd](/tr/docs/stdlib/simd)** — SIMD yerleşik işlevlerinin etrafındaki üst düzey sarmalayıcılar.
- **[math](/tr/docs/stdlib/math)** — bu yerleşik işlevler üzerine kurulu libm, tensör, GPU katmanları.
- **[mem](/tr/docs/stdlib/mem)** — CBGR, atomik + bellek yerleşik işlevlerini kullanır.
- **[sys](/tr/docs/stdlib/sys)** — sistem çağrısı yerleşik işlevleri platform işlemlerini sürer.
- **[Dil → öznitelikler](/tr/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
