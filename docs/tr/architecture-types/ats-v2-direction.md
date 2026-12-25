---
sidebar_position: 90
title: "ATS-V-2 — Çıkarım Öncelikli Mimari"
description: "Çıkarım öncelikli mimari türleme: hesaplanan yetenek satırları, sabitlenmiş niyet, iki yönlü yargı, sınırlı protokol eklemleri ve verum arch query sözleşmesi."
locale: "tr"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/tr/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — Çıkarım Öncelikli Yaklaşım {#ats-v-2-inference-first}

Bu bölüm boyunca belgelenen ATS-V-1 *bildirimsel* bir sistemdir:
yazar `@arch_module(...)` yazar ve derleyici bildirilen iddiayı denetler.
Bildirimsel ek açıklamalarla edinilen deneyim, bu yönün davet ettiği
başarısızlık kipini ortaya koyar — gerçek kodla sürekli olarak
karşılaştırılmayan bir ek açıklama katmanı, kendinden emin yanlışlıklar
biriktirir (bkz. [Türler Olarak Mimari blog yazısındaki](/tr/blog/architecture-as-types)
güncelleme notu).

ATS-V-2 doğruluk yönünü tersine çevirir: derleyici önce yetenek
olgularını doğrudan koddan çıkarır ve çıkarılan bu olguları yazar
tarafından eklenen herhangi bir `@arch_module(...)` sabitlemesiyle
karşılaştırır.

## İki katmanlı yasa {#the-two-layer-law}

1. **Çıkarılan Shape.** Derleyici, tanınan işlemler için yetenek
   olgularını toplar ve bunları karşılıklı özyinelemeli yardımcılar da
   dahil olmak üzere çözümlenmiş çağrılar üzerinden yayar. Bir derleme
   oturumu, daha önce derlenmiş modüller için özetler sağlayabilir. Tek
   dosyalı bir sorgu, çözümleyemediği bağlanmış (mounted) çağrılanları
   listeler. Yüksek mertebeli bir özet, çağıranı bir argüman sağlayana
   kadar bir geri çağırım (callback) için açık bir satır tutabilir.
2. **Sabitlenmiş Shape.** Bir modül, gereken yetenekleri `requires`
   ile kısıtlayabilir. Karşılaştırma, bu kısıtın dışında kalan
   çıkarılmış yetenekleri (`escalations`) belirler. Tüm izlenen
   kenarlar ve satır değişkenleri çözümlendiğinde, çıkarılan olgularda
   bulunmayan bildirilmiş hakları (`dead_rights`) da tespit eder.
   Atlanmış bir `requires` bu yüzeyi kısıtlamaz; `requires: []` ise
   açıkça hiçbir gereken yeteneğe izin vermez. `exposes`, sunulan
   yüzeyi bağımsız olarak bildirir ve gövde içinde bu yetenekleri
   kullanma izni vermez.

Her olgu kendi köken bilgisini (provenance) taşır. `computed` olgusu
doğrudan gövde analizinden gelir. `cited` olgusu ise bildirilmiş bir
sınıra dayanır (örneğin bir protokol `@max_shape` bildirimi veya FFI ek
açıklaması). Özyinelemeli bir çağrı zincirinin herhangi bir yerinde
karşılaşılan bir atıf, kendisine bağımlı olan çağıranlara yayılır.
Eksik bir geri çağırım argümanı satırını açık tutar; bir geri
çağırımı saf olarak kapatmak için gerçek argümanının boş bir satır
sağlaması gerekir.

## Sınırlı eklemler {#bounded-seams}

- **Protokoller `@max_shape(...)` bildirir** — kendi
  gerçekleşimlerinin üst sınırıdır (örneğin
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  Protokol türündeki bir parametre üzerinden yapılan çağrı, sınırı
  atıf yapılmış (`cited`) bir olgu olarak ekler ve çağıranın özetini
  kapalı tutar. Tür silme yetenekleri aklamaz: protokol türündeki bir
  yuvaya değer saklamak da aynı sınırla yargılanır.
- **Extern / FFI** hiçbir zaman yabancı sınır ötesinden çıkarılmaz:
  yazarın yetkisine dayanarak `cited` olarak kaydedilen zorunlu bir
  sabitleme taşır.

## Süreç düzeyinde zorlama sınırı {#process-level-enforcement-boundary}

ATS-V-2 için bir diğer tasarım hedefi, bildirilen yetenek şekillerini
(Shape) işletim sistemi düzeyinde zorlamaya derlemektir — Shape'ten
türetilen süreç sistem çağrısı (syscall) filtreleri, derleme zamanında
hedef etki alanı tarafından yasaklanan hakları taşıyan yükleri reddeden
statik etki alanları arası değer akışı denetimiyle eşleştirilir. İşletim
sistemi sistem çağrısı filtreleri yalnızca daraltabildiğinden, hakları
genişletmek mevcut bir filtreyi değiştirmek yerine yeni bir süreç sınırı
gerektirir.

**Güncel sınırlama:** süreç düzeyinde sistem çağrısı filtresi üretimi ve
etki alanları arası yetenek akışı zorlaması tasarım belirtimleridir ve
henüz derleyici tarafından üretilmemektedir. Statik çıkarım, protokol
`@max_shape` eklemleri ve `verum arch query` karşılaştırması ise
uygulanmış olan yüzeydir.

## Güncel sorgu ve çıkarım yüzeyi {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — çıkarılan yetenek
  yüzeyini, yazar tarafından konulan sabitlemeyi, atom başına köken
  bilgisini (`computed` veya `cited: <kaynak>`), işlev başına özetleri
  (`function`, `atoms`, `open_over`) ve `unresolved_calls` alanlarını
  raporlar. JSON çıktısında:
  - `comparison` değeri `unpinned`, `partial`, `ground_match` ve
    `ground_difference` arasında ayrım yapar.
  - `partial` sonucu bilinen `escalations` değerlerini korur ve
    `dead_rights` alanını `null` bırakır (açık satırlar veya
    çözümlenmemiş çağrılar bir hakkın ölü olduğunu iddia etmeyi önler).
  - `pinned` yazarın koyduğu `requires` kısıtını raporlar;
    `pinned_exposes` ise `exposes` alanını ayrı olarak raporlar. Her iki
    alanda da `null` atlandığı, `[]` ise açıkça boş bırakıldığı anlamına
    gelir. Tek başına yetenek dışı üstveri boş bir kısıt oluşturmaz.
  - Geçersiz `@arch_module(...)` bildirimleri sorguyu başarısız kılar.
  - Bir `ground_match`, çıkarılan yetenek olgularını `requires`
    kısıtıyla karşılaştırır; davranışsal denkliği kanıtlamaz veya
    `exposes` yüzeyini doğrulamaz.
- Derleyicinin ATS-V aşamasında
  (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`) **geçişli,
  modüller arası çıkarım**; bu bölüm boyunca belgelenen aynı
  `ATS-V-AP-001` (`CapabilityEscalation`) tanılarını besler.
- Modül başına derleyici oturumunda toplanan ve protokol türündeki
  çağrı eklemleri boyunca uygulanan **protokol `@max_shape`
  bildirimleri**.
