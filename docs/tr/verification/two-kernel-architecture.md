---
sidebar_position: 8
title: "Diferansiyel Çekirdek Doğrulaması"
description: "Doğrudan ve NbE kanıt denetimi, bildirim destekli bir ilke sarmalayıcısı ve uygulamalar arası doğrulamanın kapsamı."
slug: "/tr/docs/verification/two-kernel-architecture"
locale: "tr"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# Diferansiyel Çekirdek Doğrulaması {#differential-kernel-verification}

Verum’un kayıt defteri aynı sertifika üzerinde birden fazla doğrulama
mekanizması çalıştırır. Doğrudan denetleyici ve NbE denetleyicisi farklı
algoritmalar kullanır. `kernel_v0` yuvası, doğrudan denetleyiciyi ek
bildirim ve meta-kuram ilkesi denetimleriyle sarmalar. Bu ayrım, bir
karşılaştırmanın hangi tür paylaşılan kusurları ortaya çıkarabileceğini
belirler.

## Hızlı başlangıç {#quick-start}

Hem Verum'un yerine koyma denetleyicisinin hem de NbE denetleyicisinin özdeş biçimde doğruladığı kapalı bir aritmetik özdeşliği doğrulayın:

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. Neden birden fazla çekirdek? {#1-why-multiple-kernels}

Bağımsız uygulamalar bir yerine koyma, dönüştürme, türleme veya evren
işleme kusuru nedeniyle anlaşmazlığa düşebilir. Bunları geçerli ve
geçersiz sertifikalar üzerinde karşılaştırmak bu tür anlaşmazlıkları
tekrarlanabilir kılar. Mutabakat; paylaşılan bir belirtim hatasını,
paylaşılan bir yardımcı işlev kusurunu veya çalıştırılmamış bir durumu
dışlamaz.

Karşılaştırma birimi, daha geniş `verum_kernel` kasası tarafından temsil
edilen her özellik değil, desteklenen parçadaki bir sertifikadır. Bir
sonuç, katılan uygulamaları ve denetimlerinin seçilen sınırlar altında
tamamlanıp tamamlanmadığını belirtmelidir.

## 2. Güvenilir taban çekirdeği — Algoritma A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker`; bağımlı işlevler, bağımlı çiftler,
evren düzeyi ifadeleri ve uygulanan taşıma eleme operatörüne sahip
özdeşlik türleri içeren bir de Bruijn `Term` dilini denetler. Açık
kaydırma/yerine koyma ve dönüştürme denetimi gerçekleştirir.

Kapalı bir `Certificate`, terimi ve iddia edilen türünü içerir.
`Certificate::verify`, iddia edilen türü ve terimi boş bağlamda denetler.
Keyfî SMT, iyileştirme, kübik ve çerçeve aksiyomu düğümleri bu dilin
parçası değildir. Bkz. [kural başvurusu](./trusted-kernel.md).

## 3. NbE çekirdeği — Algoritma B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe`, aynı terim dilini Değerlendirme ile
Normalleştirme (Normalisation by Evaluation) kullanarak denetler.
Terimler değerlere ve kapanışlara (closure) değerlendirilir; alıntılama
(quotation) karşılaştırma için normal biçimleri yeniden oluşturur.

Değerlendirme ve bağlayıcı işleme algoritmaları doğrudan denetleyiciden
farklıdır. Uygulamalar; düzey yardımcıları dâhil olmak üzere sözdizimini,
düzey temsillerini ve hata türlerini paylaşır. Bu nedenle paylaşılan
evren normalleştirmesindeki bir kusur her ikisini de etkileyebilir.
“Farklı algoritma” yararlı bir mühendislik özelliğidir, tam uygulama
bağımsızlığı iddiası değildir.

## 4. kernel_v0 bildirim doğrulayıcısı — Algoritma C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` şu işlemleri gerçekleştirir:

1. Doğrudan denetleyici olan `Certificate::verify` işlevini çağırır.
2. Önyükleme bildiriminin kapatma durumu (discharge-status) ilkesini denetler.
3. Beyan edilen meta-kuram gereksinimlerini yapılandırılmış bir tavana karşı denetler.
4. Karşılık gelen katı-içsel (strict-intrinsic) dağıtım sonuçlarını denetler.

Bu sarmalayıcı bildirim veya ilke sapmasını tespit edebilir. İlk
adımıyla zaten paylaşılan hatalı bir terim kararını bağımsız olarak
çürütemez. Ayrıca Verum dili önyükleme derlemini ayrı bir kanıt
denetleyicisi olarak derleyip çalıştırmaz. “Algoritma C” etiketi,
dönüştürmenin üçüncü bir bağımsız uygulamasını değil, bir kayıt defteri
yuvasını adlandırır.

Yetki [`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs)
dosyasında görülebilir.

## 5. Diferansiyel kapı {#5-the-differential-gate}

İstenen ikili dosya seçili olarak bir Verum deposu kopyasından çalıştırın:

```bash
verum audit --differential-kernel --format json
```

Denetim `verum_kernel::canonical_battery` içindeki kanonik bataryayı
kullanır. Kayıt defteri; oybirliğiyle kabul, oybirliğiyle ret veya
katılan denetleyicilerin tanılarıyla birlikte anlaşmazlık raporlar.
Batarya beklenen ret durumlarını içerir: her girdiyi kabul etmek
başarılı bir denetim değil, bir kusurdur.

`verum check-proof file.vproof` doğrudan denetleyiciyi kullanır. Tüm
kayıt defterini örtük olarak çalıştırmaz. Birden fazla denetim
gerektiren tüketiciler, seçtikleri karşılaştırma profilini çağırmalı
ve sonucunu saklamalıdır.

Bir denetleyiciden gelen hata desteklenmeyen bir girdiyi, bir kaynak
sınırını veya bir ilke kısıtlamasını yansıtabilir. Başka bir
denetleyicinin geçersiz bir teoremi kabul ettiğini iddia etmeden önce
somut sonucu araştırın. Hatalı biçimlendirilmiş bir sertifika ve yanlış
bir matematiksel önerme de farklı iddialardır.

## 6. Mutasyon-fuzz katmanı {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

Mutasyon denetimi, tohum sertifikalardaki değişiklikleri araştırır ve
mutabakata karşı örnekleri saklar. Kapsam; tohum derlemine, mutasyon
işlemlerine ve bütçeye bağlıdır. En aza indirilmiş bir anlaşmazlık
yararlı bir gerileme kanıtıdır; anlaşmazlığın yokluğu kalkülüsün veya
uygulamalarının kapsamlı doğrulaması değildir.

Diller arası karşılaştırma için:

```bash
verum audit --differential-lean-checker --format json
```

Bu, Lean’de yazılmış yürütülebilir bir Verum referans denetleyicisini
çalıştırır. Denetleyicinin Lean’de sağlam olduğunu kanıtlamaktan
farklıdır ve her Verum kanıtını Lean’in kendi tür kuramında bir türetme
olarak dışa aktarmaktan da yine farklıdır.
Bkz. [Lean karşılaştırma protokolü](../architecture/differential-lean-checker.md).

## 7. Canlılık pimi — denetimin kendi kontrolü {#7-liveness-pin-the-audit-s-own-check}

Kasıtlı olarak her zaman kabul eden bir denetleyici yararlı bir test
dublörüdür: reddeden kontrollerde anlaşmazlığa düşmelidir. Bu, test
düzeneğinin gerçek sonuçları karşılaştırdığını denetler. Pozitif
kontroller ek olarak bozuk ve her zaman reddeden bir uygulamanın
başarılı görünmesini önler.

Bu kontrolleri üretim yetkisinden ayrı tutun. Bir test dublörü denetimi
çalıştırabilir; asla bir teoremi yetkilendiren bir oy katkısında
bulunmamalıdır.

## 8. Bu pratikte neden önemlidir {#8-why-this-matters-in-practice}

Bir kuram yönetim sistemi için bir karşılaştırma makbuzu; bir yapıtı,
onu denetleyen mekanizmaları, sonuçlarını ve herhangi bir anlaşmazlığı
tanımlar. Kesin gerileme raporlarını ve bir denetleyici güncellemesinden
sonra yeniden denetlemeyi destekler. [Noesis profili](./knowledge-systems.md),
bu kanıtı temel varsayımlardan ve çeviri iddialarından ayrı tutar.

Bu tekniğin emsalleri vardır. Lean’in kendi belgeleri bağımsız
denetleyici uygulamalarını açıklar; Verum’un katkısı, diğer sistemlerin
bağımsız denetimden yoksun olduğu iddiasıyla değil, uygulanmış kapsamı
ve yararlı bütünleşmesiyle değerlendirilmelidir.
[Lean’in çekirdek belgeleri](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

## 9. Güven devri {#9-the-trust-delegation}

Kabul edilen her sertifika; seçilen denetleyicinin doğruluğuna, kod
çözücüye ve yürütme ortamına bağlı kalır. Algoritmaları karşılaştırmak
bazı uygulama hatalarına maruz kalmayı azaltır. Paylaşılan kodu,
derleyici veya donanım bağımlılıklarını ortadan kaldırmaz ve biçimsel
ifade ile amaçlanan dış iddia arasındaki karşılığı kanıtlamaz.

Bildirim girişleri ve çerçeve atıfları ek varsayımları belgeler; eksik
bir türetmenin yerini alamazlar. Kanıt denetimini, varsayım envanterlerini
ve derleme koruma kanıtlarını ayrı tutun.

## 10. Öz-barındırma sözleşmesi {#10-self-hosting-contract}

Öz-barındırılan bir denetleyici; Verum’da yürütülebilir bir uygulama,
sabitlenmiş bir önyükleme/derleyici yolu ve aynı sertifika dili üzerinde
karşılaştırma testleri gerektirir. Kendi derlemesi ve meta-kuramı için
yine de açık bir güven argümanı gerekir. Mevcut bildirim sarmalayıcısı,
Verum ile yazılmış beyanları okuyarak bu özellikleri tesis etmez.

## 11. Çapraz başvurular {#11-cross-references}

- [Kanıt terimi kuralları](./trusted-kernel.md)
- [Çekirdek güven sınırları](../architecture/trusted-kernel.md)
- [Süreç içi diferansiyel protokol](../architecture/three-kernel-differential.md)
- [Dış kanıtlayıcı yeniden oynatma](../architecture/external-prover-verification.md)
- [Bilgi sistemi doğrulama profili](./knowledge-systems.md)
