---
sidebar_position: 10
title: "Ayırma mantığı"
description: "Kesin yığın sahipliği, desteklenen ayırma önermeleri ve SMT gerektirmesi ile program doğrulaması arasındaki sınır."
slug: "/tr/docs/verification/separation-logic"
locale: "tr"
canonicalId: "verification/separation-logic"
canonicalSha256: "e8338af9d44f4fb7"
---

# Ayırma mantığı {#separation-logic}

Ayırma mantığı (separation logic), bir programın bellekte neye sahip olduğunu
tanımlar. Bir points-to önermesi tek bir hücreye sahiptir; ayırıcı tümel
evetleme (separating conjunction), ayrık hücreler üzerindeki önermeleri
birleştirir. Bu, yerel akıl yürütmeyi mümkün kılar: bir işlem, o bölgedeki
her hücreyi tanımlamadan ilişkisiz bir bölgeyi koruyabilir.

Verum’un SMT ayırma kodlayıcısı, yığın önermeleri arasındaki gerektirmeleri
denetler. Tek başına bir işlev gövdesinin yürütülmesini doğrulamaz veya
çekirdek tarafından denetlenmiş bir kanıt üretmez. Bu ayrım, bir bellek
güvenliği iddiası için gereken kanıtı seçerken önemlidir.

## Hızlı başlangıç {#quick-start}

Sıfır örtüşme (aliasing) çakışmasıyla ayrık alanları yalnızca tek bir
`&mut` referansı (`swap_slots`) üzerinden değiştirin:

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## Verum'un stdlib ve doğrulama katmanlarıyla ilişkisi {#relationship-to-stdlib}

| Katman | Konum | Sağladığı |
|---|---|---|
| Cebirsel ayırma mantığı modeli | [`core.logic.separation`](/tr/docs/stdlib/logic) | Kullanıcı araçları ve testler için saf Verum veri türleri (`HeapPredicate`, ayırıcı tümel evetleme, çerçeve kuralı modeli) |
| SMT gerektirme kodlayıcısı (bu sayfa) | `verum_smt::separation_logic::SepLogicEncoder` | `PartialHeap` önermeleri üzerinde otomatik çözücü denetimleri (`Valid` / `Invalid` / `Unknown`) |
| Program düzeyinde yığın üçlüleri | `verum_verification::separation_logic::verify_triple` | Aynı uzamsal cebir üzerinde tekil açık yığın komutu denetimi |
| Güvenilir kanıt kabulü | `verum_kernel` | Sertifikalı kanıt iddiaları için gereken bağımsız çekirdek yeniden denetimi |

## Yığın önermeleri {#heap-assertions}

Gerektirme arka ucu `verum_smt::separation_logic::SepLogicEncoder`’dır.
Uzamsal işlemleri paylaşılan `verum_smt::partial_heap::PartialHeap` cebirini
kullanır. Her ikisi de 64 bit adreslerle indislenen bir değer dizisi ve bir
boole ayırma haritası kullanarak kısmi bir yığını temsil eder. Değerler
64 bit sözcüklerdir. Yalnızca ayrılmış hücreler yığına aittir.

Aşağıdaki gösterim çalıştırılabilir Verum sözdizimini değil, mantığı
tanımlar.

| Önerme | Anlamı |
|--------|--------|
| `emp` | Sahip olunan tanım kümesi boştur. |
| `x ↦ v` | Sahip olunan tanım kümesi tam olarak değeri `v` olan `x`’i içerir. |
| `P ∗ Q` | Sahip olunan tanım kümesinin tamamı, `P` ve `Q`’yu sağlayan iki ayrık parçaya bölünür. |
| `P ∧ Q`, `P ∨ Q` | Aynı yığın üzerinde olağan tümel evetleme veya tikel evetleme. |
| `pure(b)` | Yığın sahipliğinden bağımsız bir boole önermesi. Boş bir yığın gerektirmez. |
| `∃x. P`, `∀x. P` | Sözlüksel bağlama ve gölgeleme ile sözcük değerleri üzerinde niceleme. |
| `P −∗ Q` | `P`’yi sağlayan her ayrık genişleme, birleşik yığının `Q`’yu sağlamasını sağlar. |
| Adlandırılmış yüklem | Adının, tüm argümanlarının ve sahip olunan yığının opak bir ilişkisi. Sahip olunmayan değerleri inceleyemez. |

Örneğin `x ↦ a ∗ y ↦ b` ayrık adresler gerektirir ve tam olarak iki
hücreye sahiptir. `x ↦ a` önermesini gerektirmez: bu sonuç sahip olunan
ikinci hücreyi çöpe atardı. Buna karşılık `P ∗ emp` ve `emp ∗ P`, `P` ile
aynı anlama sahiptir. Bölümleme tanıkları, sonuçtakiler de dahil olmak
üzere her önermeye yereldir.

Yinelenen serbest değişkenler bir yükümlülük boyunca kimliklerini korur.
Bağlı değişkenler bir dış değişkeni yalnızca kendi niceleyicilerinin gövdesi
içinde gizler. Adlandırılmış yüklemlerin örtük bir tanımı yoktur: bir yüklemi
varsaymak farklı bir adı, farklı argümanları veya belirli bir şekli
kurmaz.

## Skaler ifadeler ve desteklenmeyen düzenler {#scalar-expressions-and-unsupported-layouts}

Kodlayıcı boole mantığını, sözcük eşitliğini ve işaretli karşılaştırmaları
ile sözcük toplama, çıkarma, çarpma ve negatiflemeyi kabul eder. Aritmetik
64 bit sözcük boyutuna göre modülerdir. Tam sayı değişmezleri işaretli 64 bit
aralığına sığmalı ve soneksiz veya açıkça `i64` olmalıdır. Diğer genişlikler,
işaretsiz sonekler, birim sonekleri, keyfi çağrılar ve desteklenmeyen ifade
biçimleri bir kodlama hatası üretir. Aynı yükümlülükte bir değişken hem
boole hem de sözcük olamaz. Bunlar kodlayıcının anlambilimidir; keyfi kaynak
türleri veya denetimli aritmetik için bir çeviri garantisi değildir.

Boş liste parçası temel durumu eşit uç noktalar ve boş bir yığın gerektirir.
Boş olmayan liste parçaları, ağaçlar, bloklar ve dizi parçaları bu kodlayıcıda
kesin bir düzen/tanım kümesi tanımından yoksundur ve reddedilir. Bir açma
bütçesini artırmak bu eksik tanımı sağlamaz. Bir iş sınırına ulaşmak,
tamamlanmamış bir önermeyi asla `true` ile değiştirmez.

## Sonuçlar ve kanıtlar {#results-and-evidence}

`verify_entailment`, öncül ile olumsuzlanmış sonucun birlikte geçerli olup
olamayacağını sorar:

| Sonuç | Yorum |
|-------|-------|
| `Valid` | Çözücü, kodlanmış karşı örnek koşulunu sağlanamaz (unsatisfiable) buldu. |
| `Invalid` | Çözücü, kodlanmış gerektirmeye bir karşı örnek buldu. |
| `Unknown` | Zaman aşımı veya eksik kuram desteği dahil çözücü karar veremedi. |
| Kodlama hatası | Önerme, kodlayıcının temsil edemediği anlambilim kullanıyor. |

`verum_smt::separation_recognizer` içindeki açık AST yorumlama API’si
kodlama hatalarını `Unknown` ile eşler. Kaynak bildirimlerini çözümlemez. Bir
çözücü sonucu, kodlanmış önermeler hakkında bir kanıttır. Çekirdek
sertifikasyonu ayrıca aynı önermenin çekirdeğin denetlediği bir kanıtını
gerektirir.

## Açık yığın komutları {#explicit-heap-commands}

Rust uyumluluk API’si `verum_verification::separation_logic::verify_triple`
ve çözücü destekli tanılama türevi, aynı uzamsal cebirle tek bir açık yığın
komutunu denetler. Bu ön yüz matematiksel tam sayı adresleri ve değerleri
kullanır. Bunları sessizce sarmalanan makine sözcüklerine dönüştürmez veya
keyfi bir Verum işlev gövdesiyle karşılık kurmaz.

Bir yazma işlemi adreslenen değeri günceller ve diğer hücreleri korur. Bir
yükleme işlemi adresi değerlendirdikten sonra seçilen değeri hedefine atar;
bir serbest bırakma işlemi o hücreyi sahip olunan tanım kümesinden kaldırır.
Her işlem, sonkoşul `true` olduğunda bile sahipliği kurmalıdır. Ayırma
işlemi kullanılabilir bir adres gerektirir, dolu hücreleri korur ve her taze
seçim için sonkoşulu denetler. Tükenme, yükümlülüğü boşuna (vacuously)
geçiremez.

Desteklenen skaler terimler tam sayı değişmezleri ve değişkenleri, toplama,
çıkarma, çarpma, negatifleme, mutlak değer ve desteklenen tam sayı
karşılaştırmaları üzerindeki koşullulardır. Uzamsal niceleyiciler tam
sayıları sözlüksel olarak bağlar. Alanlar bildirilen bir düzen gerektirir;
yapılandırılmış ve boole yığın değerleri açık bir temsil gerektirir. API, bu
eksik yorumları ve desteklenmeyen saf formülleri reddeder. Çözücü
belirsizliği hata olarak kalır. Eski sembolik formül üretme yardımcıları bu
komut doğrulama yolu tarafından kapsanmaz.

## Kaynak tümleşimi ve yerel akıl yürütme {#source-integration-and-local-reasoning}

Kaynak teoremler ve genel SMT çevirisi işlev çağrılarını bildirilen
biçimlerinde tutar. `emp` ve `points_to` gibi adlar özel bir mantıksal yetki
vermez. Teorem doğrulayıcısı gerçek önermeyi ve kanıt gövdesini denetler;
eşleşen önkoşullar ve sonkoşullar bu önermenin yerini alamaz veya başarısız
olan bir taktiği atlayamaz.

Derleyici; detaylandırılmış hedefi, başlangıç hipotezlerini ve kanıt türünü
(varsayım, taktik çözümü veya açık kabul) içeren bir `ProofSummary` döndürür.
Bu üstveri bir çekirdek sertifikası değildir. Uzamsal yüklemlerin bildirime
bağlı detaylandırılması ve ayırmaya özgü bir kaynaktan çekirdeğe kanıt
zinciri henüz gerçekleştirilmemiştir. Açık SMT önerme API’sini yalnızca
belgelenmiş yorumuyla kullanın.

`core/logic/separation.vr` ve `verum_kernel::separation_logic` içindeki
`HeapPredicate` ve `HoareTriple` taşıyıcıları önermeleri ve üçlüleri
tanımlar. Bunların varlığı metin yüklerinin kayıpsız detaylandırılmasını,
gövde doğrulamasını veya kanıt yeniden oynatmayı kurmaz. Opak metin
çalıştırılabilir bir yığın modeli değildir.

Çerçeve kuralı (frame rule), bir işlem ilişkisiz bir yığın bölgesini
değiştiremediğinde o bölgeyi korur. Bu kuralı gerçek programlara uygulamak,
tam sahiplik ayak izlerini ve işlemin gerçek bellek erişimlerini gerektirir.
Mevcut ayak izi yardımcıları keyfi düzenler veya adlandırılmış yüklemler
için bunu henüz kurmamaktadır. Burada açıklanan çekirdek gerektirme
desteğinden genel otomatik çerçeveleme ve dizi bölgesi kanıtları
varsayılmamalıdır.

Olağan program sözleşmeleri için [Sözleşmeler](./contracts.md) ile başlayın.
Kanıtlar ve güven sınırı için [Güvenilir çekirdek](./trusted-kernel.md)
sayfasına bakın.
