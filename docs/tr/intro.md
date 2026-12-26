---
sidebar_position: 1
title: Giriş
description: "Verum dil platformunu — dil, yürütme, kütüphaneler, araçlar ve doğrulamayı — keşfedin ve bir başlangıç noktası seçin."
slug: "/tr/docs/intro"
locale: "tr"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# Verum dil platformu {#the-verum-language-platform}

**Verum; bir sistem dili, yürütme motoru, standart kütüphane,
geliştirici araçları ve doğrulama altyapısını tek bir platformda bir
araya getirir.** Temel tasarım sorusu; türlerin, belleğin,
bağımlılıkların, sözleşmelerin ve mimarinin bir programın yaşamı boyunca
nasıl uyum içinde çalışmasının sağlanacağıdır.

Sıradan işlevler, kayıtlar ve örüntü eşleme ile başlayabilirsiniz.
İyileştirmeler değerler üzerindeki kısıtları ifade eder; bağlamlar
bağımlılıkları adlandırır; sözleşmeler ve kanıtlar ise daha güçlü
özellikleri belirtmenize ve denetlemenize olanak tanır. Platformun
hedefi, bir sistem hakkındaki bir iddianın hem gerçekleştirimine hem
de doğrulamasına kadar izlenebilmesini sağlayacak düzeyde bu katmanları
birbirine sıkı biçimde bağlamaktır.

## 30 saniyede Verum {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

Bunu `order.vr` olarak kaydedin ve `verum run --interp order.vr`
komutunu çalıştırın (`--interp`, `--tier interpret` için kısaltmadır;
`Order 1 paid: 42` çıktısını verir) ya da
`Positive` iyileştirmelerini statik olarak çözümlemek için
`verum verify order.vr` komutunu çalıştırın. Tek bir birleşik
`type ... is` biçimi iyileştirme türlerini, kayıtları ve toplam
türlerini kapsar; `implement` metotları bağlar; `match` kapsayıcılığı
denetler; `print(f"...")` ise makro sözdizimi olmadan çıktıyı
biçimlendirir ve yazar.

## Bir başlangıç noktası seçin {#choose-a-starting-point}

| Hedefiniz | Buradan başlayın | Bununla devam edin |
|-----------|------------------|---------------------|
| Rust, TypeScript, Go veya C++ geçmişinden geliyorsanız | [Zihinsel Model ve Rosetta Taşı](/tr/docs/getting-started/mental-model) | [Geçiş kılavuzları](/tr/docs/migrating/from-rust) |
| Bir program çalıştırmak | [Kurulum](/tr/docs/getting-started/installation) | [İlk saatiniz](/tr/docs/getting-started/first-hour) |
| Sözdizimini öğrenmek | [Dil turu](/tr/docs/getting-started/tour) | [Dil başvurusu](/tr/docs/language/overview) |
| Bir uygulama geliştirmek | [Proje yapısı](/tr/docs/getting-started/project-structure) | [Standart kütüphane](/tr/docs/stdlib/overview) |
| Doğruluk denetimleri eklemek | [İyileştirme türleri](/tr/docs/language/refinement-types) | [Sözleşmeler](/tr/docs/verification/contracts) |
| Yürütmeyi anlamak | [Çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers) | [Derleme hattı](/tr/docs/architecture/compilation-pipeline) |
| Bir tanıyı incelemek | [Tanılar](/tr/docs/reference/diagnostics) | [CLI başvurusu](/tr/docs/reference/cli-commands) |

## Katmanlar bir araya nasıl gelir {#how-the-layers-fit-together}

### Dil ve veri {#language-and-data}

Kayıtlar, toplam türleri ve kapsayıcı eşleme alanınızı modeller.
Protokoller ve jenerikler yeniden kullanılabilir davranışı ifade eder.
`List`, `Map`, `Set` ve `Text` ortak bir koleksiyon söz dağarcığı
sunarken, `Result` ve `Maybe` başarısız olabilen işlemleri ve isteğe
bağlı değerleri temsil eder.

[Türler](/tr/docs/language/types) ile başlayın, ardından
[protokoller](/tr/docs/language/protocols) ve
[jenerikler](/tr/docs/language/generics) konularını keşfedin. Nitelikli
tür adları bir bildirimin sahibi olan modülü tanımlar; özdeş alanlara
sahip iki kayıt yine de farklı türler olabilir.

### Yürütme ve bellek {#execution-and-memory}

Derleyici kaynak kodu Verum bayt koduna indirger. Yorumlayıcı bu bayt
kodunu doğrudan yürütürken, LLVM AOT onu yerel bir programa derler.
Davranışı karşılaştırırken açık kip seçeneklerini kullanın:

```bash
verum run --tier interpret events.vr   # kısaltma: verum run --interp events.vr
verum run --tier aot events.vr         # kısaltma: verum run --aot events.vr
```

`--interp` ve `--aot`, `--tier interpret` ve `--tier aot` için
kısaltmalardır. Bu kipler aynı dili ve ara gösterimi paylaşır; ancak
gerçekleştirim kapsamları kullandığınız iş yüküne göre değerlendirilmelidir.
[Çalışma zamanı kılavuzu](/tr/docs/architecture/runtime-tiers) kip
seçimini ve kısıtlamaları açıklar.

Referans niteleyicileri erişim ve denetim politikasını tanımlar.
Yürütme kipinden ve sahiplikten ya da kaynak temizliğinden ayrıdırlar.
Bir yaşam süresi garantisi ifade etmek için bir referans niteleyicisine
dayanmadan önce [referans kılavuzunu](/tr/docs/language/references)
okuyun.

### Bağımlılıklar, eşzamanlılık ve kütüphaneler {#dependencies-concurrency-and-libraries}

Bir işlevin `using [...]` tümcesi gereksinim duyduğu bağlamları adlandırır.
Bu, günlükleme ve saatler gibi bağımlılıkları arayüzünün bir parçası
haline getirir. Bkz. [bağlam sistemi](/tr/docs/language/context-system).

Eşzamansız API'lerin de yürütme sözleşmeleri vardır. Mevcut
gerçekleştirimde, bir eşzamansız işlevi çağırmak gövdesini hemen
başlatır; halihazırda hesaplanmış bir sonucu bir zaman aşımı veya iptal
sarmalayıcısına geçirmenin özgün işlemi kesilebilir hale getirdiğini
varsaymayın. [Eşzamansız programlama kılavuzu](/tr/docs/language/async-concurrency)
işlem sınırlarını açıklar.

[Standart kütüphane](/tr/docs/stdlib/overview) temel koleksiyonları,
G/Ç'yi, eşzamanlılığı ve uygulama modüllerini kapsar. API'sini ve
desteklenen yollarını değerlendirmek için her modülün başvuru belgesini
ve belgelenmiş durumunu kullanın.

### Sözleşmeler, kanıtlar ve mimari {#contracts-proofs-and-architecture}

İyileştirmeler türlerin üzerine yüklemler koyar. Sözleşmeler
gereksinimleri ve sonkoşulları ifade eder. Doğrulama ayarları, bir
yükümlülüğün yürütme sırasında mı denetleneceğini, statik olarak mı
çözümleneceğini yoksa bir sertifikayla mı destekleneceğini belirler.
Çalışma zamanı denetimlerinin çalışma zamanı maliyeti vardır; kanıt
garantileri özelliğe, desteklenen yapılara ve belirtilen varsayımlara
bağlıdır.

Uygulama düzeyindeki özellikler için
[sözleşmeler](/tr/docs/verification/contracts), açık kanıt çalışmaları
için [kanıtlar](/tr/docs/verification/proofs) ve denetim sınırı için
[güvenilir çekirdek](/tr/docs/architecture/trusted-kernel) belgelerini
okuyun. Bir özelliğin doğrulanması tek başına derleyiciyi, kütüphaneleri
veya dağıtım ortamını sertifikalandırmaz.

[Türler olarak mimari](/tr/docs/architecture-types) aynı yaklaşımı
yeteneklere, bağımlılıklara ve sınır değişmezlerine genişletir. Mimari
iddialar ve bunların yaşam döngüsü durumları, hedeflenen yapıyı
denetlenebilir kılar.

### Araçlar ve geliştirme döngüsü {#tools-and-the-development-loop}

CLI; derleme ve yürütmeyi biçimlendirme, test etme ve analiz
komutlarıyla bir araya getirir. Bir düzenleyici, kaynak-mimari görünümü
ve kaynağa bağlı çalıştırma sonuçları içeren tümleşik bir yerel çalışma
alanı için **Verum Studio**'yu `verum studio .` ile başlatın (bkz.
[Studio genel bakışı](/tr/studio) ve
[Studio kılavuzu](/tr/docs/tooling/studio)). Düzenleyici tümleştirmesi
dil sunucusunu kullanır. [CLI araçları](/tr/docs/tooling/cli),
[düzenleyici desteği](/tr/docs/tooling/lsp) veya
[komut başvurusu](/tr/docs/reference/cli-commands) ile başlayın.

## Mevcut gerçekleştirim {#current-implementation}

**Bilinen kısıtlamalar:** yorumlayıcı ve yerel AOT kapsamı birbiriyle
değiştirilebilir değildir. Yerel kaynak yok etme ve içe aktarılan
jenerik ile çağrılabilir türlerin bazı birleşimleri hâlâ açık doğruluk
boşluklarına sahiptir. Bir API'nin varlığı, başarılı bir tür denetimi
veya geçen bir yorumlayıcı çalıştırması, aynı programın yerel bir
dağıtım için hazır olduğunu göstermez. Etkilenen sözleşmeler için
[yürütme kılavuzuna](/tr/docs/architecture/runtime-tiers) ve
[referanslara](/tr/docs/language/references) başvurun.

Somut bir değerlendirme için araç zinciri sürümünü, hedefi, yürütme
kipini ve ayarları kaydedin; programın başarı ve hata yollarını bu
yapılandırmada sınayın. Süreç çıkış durumunun yanı sıra gözlemlenebilir
çıktıyı ve kaynak davranışını da denetleyin. Araç zincirindeki
değişikliklerin aynı gereksinimlere göre değerlendirilebilmesi için bu
denetimleri uygulamayla birlikte tutun.

Endüstriyel güvenilirlik platformun mühendislik hedefidir. Hazır olma
durumu; desteklenen bir yapılandırmanın ve doğrulanmış bir iş yükünün,
dayandığınız garantilerin arkasında açık sınırlar ve kanıtlarla birlikte
sahip olduğu bir özelliktir.
