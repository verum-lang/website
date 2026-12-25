---
sidebar_position: 7
title: Sözlük
description: "Verum belgeleri: Sözlük."
locale: "tr"
canonicalId: "reference/glossary"
canonicalSha256: "e81d6de13174f841"
slug: "/tr/docs/reference/glossary"
---

# Sözlük {#glossary}

Verum belgeleri boyunca geçen terimler ve kesin anlamları.

## A {#a}

**Afin tür (Affine type)** — Değerleri en fazla bir kez kullanılabilen tür;
derleyici çoğaltmayı yasaklar ancak göz ardı etmeye izin verir.
`type affine T is ...` ile bildirilir.

**AOT** — Önceden Derleme (Ahead-of-Time compilation). Yerel ikili
dosyalar üreten Verum'un LLVM arka ucu. İki katmanlı yürütme modelinin
Katman 1'idir.

**Örtüşme (Aliasing)** — Aynı değere birden fazla referans bulunması.
Verum'un kuralları: istenilen sayıda değişmez (`&T`) veya tam olarak
bir değiştirilebilir (`&mut T`) referans.

**Öznitelik (Attribute)** — `@derive(Clone)` veya `@verify(formal)` gibi
`@` önekiyle yazılan derleme zamanı ek açıklaması.

## C {#c}

**Yetki (Capability)** — (1) Bağlam sisteminde `Database` veya `Logger`
gibi tiplenmiş bir etki. (2) CBGR'de (yetki tabanlı nesil referansları),
monotonik daraltmaya tabi olarak bir referansın izin verilen işlemlerini
belirten sekiz bitten biri (`READ`, `WRITE`, `EXECUTE`, `DELEGATE`,
`REVOKE`, `BORROWED`, `MUTABLE`, `NO_ESCAPE`).

**CBGR** — Yetki Tabanlı Nesil Referansları (Capability-Based
Generational References). Verum'un varsayılan bellek güvenliği
mekanizması: dereferans başına 1.2–1.7 ns çalışma zamanı denetimi
(≤ 15 ns tasarım hedefi).

**Cog** — Bir Verum paketi. VBC (Verum bayt kodu), meta veri ve isteğe
bağlı kanıt sertifikaları içeren dağıtılabilir arşiv.

**Bağlam (Context)** — `using [...]` aracılığıyla istenen ve `provide`
ile sağlanan tiplenmiş bir yetki. Global / iş parçacığı-yerel
(thread-local) değişkenlerin yerini alır.

**Sözleşme (Contract)** — Bir fonksiyon belirtimi: `where requires`,
`where ensures`, döngü `invariant`, `decreases`.

**Kübik (Cubical)** — Kübik tip kuramı (Cubical type theory).
Hesaplamalı tekdeğerlilik (computational univalence) ile yol türleri ve
yüksek tümevarımsal türler için Verum'un temeli.

## D {#d}

**Bağımlı tür (Dependent type)** — Bir değere bağlı olan tür.
Π-türleri (dönüş türü bir argümana bağlı olan fonksiyon türleri),
Σ-türleri (ikinci bileşeni birinciye bağlı olan çiftler), yol türleri.

**Türetme (Derive)** — `@derive(P)` aracılığıyla protokol
gerçeklemelerinin otomatik üretilmesi.

## E {#e}

**Çağ (Epoch)** — CBGR referans anlık görüntülerinde ayırma meta
verilerine karşı denetlenen ek bir sürüm. Çağlar periyodik bir saatle
değil, açık işlemlerle ilerler. Ayırma-nesil tükenmesi ayrı olarak ele
alınır. Bkz. [Bellek yönetimi](/tr/docs/stdlib/mem).

**Kaçış analizi (Escape analysis)** — Bir referansın kendisini üreten
kapsamın ötesinde yaşayıp yaşayamayacağının derleme zamanında çıkarımı.
`&T` referansını `&checked T` referansına yükseltmek için kullanılır.

**Yürütme kipi (Execution mode)** — Yorumlayıcı (doğrudan VBC
yorumlama, anında başlatma) veya AOT (CPU için LLVM üzerinden, ya da
`@device(gpu)` kodu için MLIR üzerinden indirgenen VBC). Verum'da JIT
katmanı yoktur. Bkz. **[Çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)**.

**Yürütme katmanı (Execution tier)** — Her referansa eklenen CBGR
güvenlik katmanı: `Tier0_Full` (≤ 15 ns tasarım hedefi; 1.2–1.7 ns),
`Tier1_Epoch` (1.2–1.7 ns), `Tier2_Gen` (< `Tier1_Epoch`),
`Tier3_Unchecked` (0 ns). Yürütme kipinden bağımsızdır.

## F {#f}

**FatRef** — Boyutsuz türler (dilimler, `dyn`) için 32 baytlık referans.

**FFI** — Yabancı Fonksiyon Arayüzü (Foreign Function Interface).
`extern "C"` blokları; yalnızca C ABI.

## G {#g}

**Nesil (Generation)** — Bir ayırmanın CBGR başlığındaki 32 bitlik
sayaç; serbest bırakmada artırılır. Eski bir nesle sahip referans
reddedilir.

**Genel (Generic)** — Türler, sabit değerler (`const`), yaşam süreleri,
cinsler (kinds) veya bağlamlar ile parametrelendirilmiş bir tür veya
fonksiyon.

## H {#h}

**HIT** — Yüksek Tümevarımsal Tür (Higher-Inductive Type). Yol
kurucularına — yani yalnızca değerler değil eşitlikler de üreten
kuruculara — sahip bir toplam türü.

**HoTT** — Homotopi Tip Kuramı (Homotopy Type Theory). Yol türlerinin
ve tekdeğerliliğin (univalence) birinci sınıf olduğu tip kuramları
ailesi. Verum kübik bir parçayı gerçekler.

## I {#i}

**Artımlı derleme (Incremental compilation)** — Yalnızca kaynağı veya
bağımlılıkları değişen fonksiyonların yeniden derlenmesi. Verum'un
varsayılan kipidir.

**Değişmez (Invariant)** — Bir döngünün her yinelemesinde geçerli olan
ve `invariant` yan tümcesiyle belirtilen özellik.

**`is`** — Ayrılmış anahtar sözcük. `type T is ...` içinde ve desen /
tür-sınama operatörü olarak kullanılır.

## L {#l}

**Doğrusal tür (Linear type)** — Değerleri tam olarak bir kez kullanılmak
zorunda olan tür. Afin türden daha katıdır.

**LSP** — Dil Sunucusu Protokolü (Language Server Protocol). `verum lsp`,
LSP 3.17'yi gerçekler.

## M {#m}

**Kuram birlikte çalışabilirliği (Theory interop)** — `core.theory_interop`;
biçimsel olarak temsil edilen kuramları bir ∞-topos içindeki nesneler
olarak düzenleyen, Kan uzantıları aracılığıyla aralarında çeviri yapan
ve iniş (descent) koşulları aracılığıyla tutarlılığı denetleyen
araştırma odaklı standart kütüphane modülü.

**Meta fonksiyon (Meta function)** — `meta fn` — derleme zamanında çalışan
bir fonksiyon.

**MIR** — AST ile VBC arasında, optimizasyon aşamalarında kullanılan orta
düzey ara temsil (Mid-level IR).

**Modül (Module)** — Bir `.vr` dosyası veya içinde `mod.vr` bulunan bir
dizin. `mount` ile içe aktarılır.

## N {#n}

**Nursery** — Yapısal eşzamanlılık (structured concurrency) kapsamı. Bir
görev kümesinin sahibidir; tümü birleştirilene veya iptal edilene kadar
dönmez.

## O {#o}

**Yükümlülük (Obligation)** — Doğrulayıcı tarafından üretilen "`xs[i]`
sınırlar içinde olduğunu kanıtla" veya "son koşulun sağlandığını kanıtla"
gibi bir kanıt gereksinimi.

**Yetim kuralı (Orphan rule)** — Cog'lar arası protokol gerçekleme
tutarlılığı: bir `implement P for T` bildirimi yalnızca `P` veya `T`
tanımlayan cog'dan geliyorsa geçerlidir.

## P {#p}

**Yol türü (Path type)** — `Path<A>(a, b)` — `A` türünde `a` ve `b`'nin
eşit olduğunun, taşınabilen (transport) veri olarak ele alınan kanıtı.

**Portföy (doğrulama) (Portfolio (verification))** — Aynı yükümlülük
üzerinde birden fazla çözücü bağdaştırıcısını paralel çalıştırma ve
çapraz doğrulama.

**Protokol (Protocol)** — Diğer dillerin trait veya interface olarak
adlandırdığı yapının Verum'daki adı. `type P is protocol { ... }`
şeklinde bildirilir.

## R {#r}

**İyileştirme türü (Refinement type)** — Bir tür ile her değerin
sağlaması gereken bir yüklem: `Int { self > 0 }`.

**İyileştirme yansıması (Refinement reflection)** — Saf kullanıcı
yüklemlerini SMT tanımları olarak kullanılabilir kılarak iyileştirme
sözvarlığını genişletme.

## S {#s}

**Anlamsal dürüstlük (Semantic honesty)** — Verum'un tür adlarının
gerçeklemeyi değil anlamı tanımlaması kuralı: `List` (`Vec` değil),
`Text` (`String` değil).

**SMT** — Kuramlar Modülo Sağlanabilirlik (Satisfiability Modulo
Theories). Verum'un doğrulama arka ucunun yükümlülükleri yönlendirdiği
çözücü sınıfı. Dil düzeyinde Verum belirli bir SMT çözücüsüne bağlı
kalmaz; gerçekleme, yükümlülükleri yetki yönlendiricisi arkasındaki
çözücü bağdaştırıcılarına gönderir.

**SSA** — Statik tek atama biçimi (Static single assignment form). CBGR
analizi tarafından kullanılır.

**Yapısal eşzamanlılık (Structured concurrency)** — Görevlerinin yaşam
sürelerine sahip olan sözlüksel (lexical) kapsamlara (nursery'lere) göre
düzenlenmiş eşzamanlılık.

## T {#t}

**Görev (Task)** — Bir eşzamansız (async) yürütme birimi. `spawn` ile
başlatılır; bir `JoinHandle` aracılığıyla birleştirilir.

**Teorem (Theorem)** — `theorem` anahtar sözcüğüyle bildirilen
kanıtlanmış ifade.

**ThinRef** — Boyutlu türler için 16 baytlık referans.

**Katman (Tier)** — Bkz. "Yürütme katmanı (Execution tier)" ve "Referans
katmanı (Reference tier)".

**Taşıma (Transport)** — Bir değeri tür düzeyinde bir yol boyunca
hareket ettirme. Kübik tip kuramında temel işlem.

## U {#u}

**Tekdeğerlilik (Univalence)** — "Tür denkliği tür eşitliğidir" aksiyomu.
Verum bunu kübik parçasında hesaplamalı olarak gerçekler.

## V {#v}

**V-LLSI** — Verum Düşük Düzey Sistem Arayüzü (Verum Low-Level System
Interface). FFI'sız (Zero-FFI) çekirdek katmanı.

**VBC** — Verum Bayt Kodu (Verum ByteCode). Derleyicinin birleşik ara
temsili. Her katman VBC üzerinde çalışır.

**VCS** — Verum Uyumluluk Paketi (Verum Conformance Suite). `vcs/`
altındaki kapsamlı dil test paketi.
