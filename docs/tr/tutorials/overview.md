---
sidebar_position: 1
title: Eğitimler
description: Çok adımlı rehberli uygulamalar. Sıfırdan çalışan bir programa ulaşın.
slug: "/tr/docs/tutorials"
locale: "tr"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Eğitimler {#tutorials}

Daha uzun, adım adım uygulamalar. Her eğitim çalıştırılabilir bir program
üretir ve dilin tutarlı bir kesitini öğretir. **İstediğiniz sırayla**
okunabilecek şekilde tasarlanmışlardır — her biri ön koşullarını listeler
ve tek bir kavramsal kesiti derinlemesine ele alır.

**Tüm eğitimler için ön koşullar**:
[Kurulum](/tr/docs/getting-started/installation) ve
[Dil turu](/tr/docs/getting-started/tour).

Belirli bir göreve yönelik kısa kod parçaları mı arıyorsunuz?
**[Yemek Kitabı](/tr/docs/cookbook)** bölümüne bakın.

## Hızlı başlangıç {#quick-start}

Aşağıdaki yollardan birine başlamadan önce araç zincirinizi 15 satırlık bir programla doğrulayın:

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## Yol haritası seçme {#picking-a-track}

| Öğrenmek istediğiniz konu…                                     | Başlangıç noktası                                                            |
|----------------------------------------------------------------|------------------------------------------------------------------------------|
| Küçük bir proje üzerinden dili baştan sona öğrenme             | **[Tipli CLI aracı](/tr/docs/tutorials/cli-tool)**                           |
| Birim testleri, `@test_case`, özellik testi ve karşılaştırmalar| **[Test rehberi](/tr/docs/tutorials/testing-walkthrough)**                   |
| İyileştirme türleri ve biçimsel doğrulama                      | **[İyileştirme türleri](/tr/docs/tutorials/refinement-types)**               |
| Desen eşleme, `match`, aktif desenler                          | **[Desen eşleme](/tr/docs/tutorials/pattern-matching)**                      |
| Protokoller ve trait benzeri soysal (generic) programlama      | **[Protokoller](/tr/docs/tutorials/protocols)**                              |
| Bağlam enjeksiyonu (DI)                                        | **[Bağlam sistemi](/tr/docs/tutorials/context-system)**                      |
| Eşzamanlı (async) çalışma zamanı, nursery, select              | **[Eşzamanlı veri hattı](/tr/docs/tutorials/async-pipeline)**                |
| Bellek modeli ve üç katmanlı referans sistemi                  | **[Bellek güvenliği](/tr/docs/tutorials/memory-safety)**                     |
| Kapsamlı bir program oluşturma (ayrıştırıcı, makine öğrenimi)  | **[Ayrıştırıcı](/tr/docs/tutorials/parser)** / **[Küçük sinir ağı](/tr/docs/tutorials/small-nn)** |

## Yeni başlayanlar için {#for-beginners}

### [Tipli bir CLI aracı oluşturun](/tr/docs/tutorials/cli-tool) — 30 dk {#build-a-typed-cli-tool-30-min}

Bayrakları, metin/JSON/CSV çıktı biçimleri, birim testleri ve
karşılaştırmalı başarım ölçütü (`@bench`) bulunan bir komut satırı satır,
sözcük ve bayt sayacı olan `wordcount` uygulamasını oluşturun.

- **Öğrettikleri**: `Result`, `?` hata yayılımı, komut satırı argümanları
  (`core.base.env`), dosya G/Ç (`core.io.fs`, `Path`), biçim dizgeleri,
  `tests/` altında birim testleri ve `@bench`.
- **Varsayılan ön bilgi**: yok.
- **Ayrıca bkz.**: [cookbook/cli-tool](/tr/docs/cookbook/cli-tool),
  [cookbook/file-io](/tr/docs/cookbook/file-io),
  [language/error-handling](/tr/docs/language/error-handling).

### [Test rehberi](/tr/docs/tutorials/testing-walkthrough) — 30 dk {#testing-walkthrough-30-min}

Küçük bir metin yardımcı kütüphanesi oluşturun ve test paketini tek bir
`@test` biriminden `@test_case` tablolarına, `@property` küçültmeye
(shrinking) ve gerileme kilitlemeye, CI biçimlerine ve `@bench` taban
ölçümlerine kadar büyütün.

- **Öğrettikleri**: `@test`, `@test_case`, `@property`, tümleşik
  küçültme, `pbt-regressions.json`, `--interp` ile `--aot` karşılaştırması,
  JUnit / SARIF / TAP çıktısı ve `verum bench` taban çizgileri.
- **Varsayılan ön bilgi**: yok.
- **Ayrıca bkz.**: [tooling/testing](/tr/docs/tooling/testing),
  [tooling/property-testing](/tr/docs/tooling/property-testing),
  [guides/testing-best-practices](/tr/docs/guides/testing-best-practices).

### [Desen eşleme](/tr/docs/tutorials/pattern-matching) — 30 dk {#pattern-matching-30-min}

Küçük bir Scheme yorumlayıcısı (sözcüksel çözümleme, ayrıştırma,
değerlendirme) yazarak her desen eşleme biçiminin üzerinden geçin.

- **Öğrettikleri**: `match`, kayıt desenleri, varyant ayrıştırma,
  koruyucular (`if` / `where`), `or` ve `and` desenleri, `is` tür sınamaları.
- **Varsayılan ön bilgi**: yok.
- **Ayrıca bkz.**: [language/patterns](/tr/docs/language/patterns),
  [language/active-patterns](/tr/docs/language/active-patterns),
  [language/destructuring](/tr/docs/language/destructuring).

## Tür kuramı için {#for-type-theory}

### [İyileştirme türleri](/tr/docs/tutorials/refinement-types) — 45 dk {#refinement-types-45-min}

Boş olmama, sınırlılık ve sıralı olma gibi değişmezleri çalışma zamanında
değil derleme zamanında SMT çözücü tarafından denetlenen bir halka
tampon gerçekleştirin.

- **Öğrettikleri**: `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`,
  döngüler üzerinde `invariant` / `decreases`.
- **Varsayılan ön bilgi**: `match` hakkında temel düzeyde aşinalık.
- **Ayrıca bkz.**: [language/refinement-types](/tr/docs/language/refinement-types),
  [verification/smt-routing](/tr/docs/verification/smt-routing),
  [cookbook/refinements](/tr/docs/cookbook/refinements).

### [Protokoller](/tr/docs/tutorials/protocols) — 45 dk {#protocols-45-min}

Küçük bir serileştirme çatısı oluşturun: bir `Serialize` protokolü
tanımlayın, bunu çekirdek türler için gerçekleştirin ve kullanıcı türleri
için türetin (`@derive`).

- **Öğrettikleri**: `type X is protocol { ... }`, `implement ... for ...`,
  ilişkili türler, soysal (generic) kısıtlar, `extends` ile protokol
  genişletme, `@derive`.
- **Varsayılan ön bilgi**: soysal (generic) türler.
- **Ayrıca bkz.**: [language/protocols](/tr/docs/language/protocols),
  [language/generics](/tr/docs/language/generics),
  [cookbook/write-a-derive](/tr/docs/cookbook/write-a-derive).

## Uygulamalar için {#for-applications}

### [Doğrulanmış bir HTTP servisi oluşturun](/tr/docs/tutorials/http-service) — 60 dk {#build-a-verified-http-service-60-min}

İyileştirme türleriyle tanımlanmış yönlendirmelere, bağlam enjekte
edilmiş depolamaya ve yapılandırılmış eşzamanlılığa sahip küçük bir URL
kısaltıcı.

- **Öğrettikleri**: yönlendirme, iyileştirmeler, `nursery`, `Semaphore`
  ile sınırlandırılmış işçiler, sağlanan sahte (mock) bileşenlerle test,
  döngü değişmezleriyle `@verify(formal)`.
- **Varsayılan ön bilgi**: CLI eğitimi (proje yapısı için).
- **Ayrıca bkz.**: [cookbook/http-server](/tr/docs/cookbook/http-server),
  [language/async-concurrency](/tr/docs/language/async-concurrency).

### [Doğrulanmış bir HTTP/3 servisi oluşturun](/tr/docs/tutorials/h3-service) — 75 dk {#build-a-verified-http-3-service-75-min}

QUIC ve TLS 1.3 üzerinden çalışan, iyileştirme türleriyle tanımlanmış
konulara ve `nursery` ile sınırlandırılmış dağıtıma (fanout) sahip bir
olay akışı HTTP/3 servisi olan `tickr` uygulamasını oluşturun.

- **Öğrettikleri**: TLS 1.3 sertifika kurulumu, `H3Server`, QUIC
  dinleyicileri, iyileştirme türleriyle tanımlanmış abonelik konuları,
  Server-Sent Events akışı ve gözlemlenebilirlik.
- **Varsayılan ön bilgi**: HTTP servisi eğitimi veya HTTP/3 sunucu tarifi.
- **Ayrıca bkz.**: [cookbook/h3-server](/tr/docs/cookbook/h3-server),
  [cookbook/refinements](/tr/docs/cookbook/refinements).

### [Bağlam sistemi](/tr/docs/tutorials/context-system) — 30 dk {#context-system-30-min}

Mevcut bir işlevi alın ve örtük genel durum (global state) kullanımından
tamamen açık `using [...]` bildirimine doğru aşamalı olarak yeniden
düzenleyin.

- **Öğrettikleri**: `context`, `provide`, koşullu bağlamlar
  (`if cfg.feature`), adlandırılmış/takma adlı bağlamlar, saflık kanıtları
  için negatif bağlamlar.
- **Varsayılan ön bilgi**: CLI eğitimi.
- **Ayrıca bkz.**: [language/context-system](/tr/docs/language/context-system),
  [`stdlib/context`](/tr/docs/stdlib/context).

## Kütüphaneler için {#for-libraries}

### [Sıfırdan ayrıştırıcı yazın](/tr/docs/tutorials/parser) — 45 dk {#write-a-parser-from-scratch-45-min}

Küçük bir aritmetik DSL için birleştirici (combinator) tarzında
ayrıştırma.

- **Öğrettikleri**: işlev türleri, `Maybe` tabanlı başarı/başarısızlık,
  birleştirici bileşimi, `Heap<T>` ile özyinelemeli AST, özellik testi.
- **Varsayılan ön bilgi**: soysal türler, desenler.
- **Ayrıca bkz.**: [cookbook/regex](/tr/docs/cookbook/regex),
  [language/functions](/tr/docs/language/functions).

## Sistemler için {#for-systems}

### [Doğrulanmış bir veri yapısı](/tr/docs/tutorials/verified-data-structure) — 60 dk {#a-verified-data-structure-60-min}

Sıralı bir liste gerçekleştirin ve `@verify(formal)` ile sıralama
değişmezini kanıtlayın.

- **Öğrettikleri**: iyileştirme yansıması (refinement reflection),
  değişmezler, yansıtılmış yüklemler, döngü değişmezleri, sonlandırma
  için `decreases`.
- **Varsayılan ön bilgi**: iyileştirme türleri eğitimi.
- **Ayrıca bkz.**: [language/refinement-types](/tr/docs/language/refinement-types),
  [language/proof-dsl](/tr/docs/language/proof-dsl),
  [cookbook/calc-proofs](/tr/docs/cookbook/calc-proofs).

### [Bellek güvenliği](/tr/docs/tutorials/memory-safety) — 45 dk {#memory-safety-45-min}

Kendine referans veren bir veri yapısını (çift yönlü bağlı liste) üç kez
oluşturun: `&T` (Katman 0 varsayılanı) ile, kaçış analizinin (escape
analysis) izin verdiği yerlerde `&checked T` ile ve kanıt yükümlülüğünü
kendinizin yazdığı `&unsafe T` ile.

- **Öğrettikleri**: üç katmanlı referans modeli, CBGR (yetki tabanlı
  nesil referansları), nesil etiketleri, `ThinRef` / `FatRef`, `Cell` /
  `RefCell` üzerinden güvenli içsel değişebilirlik, kaçış analizi,
  Katman 1'in ne zaman otomatik olduğu.
- **Varsayılan ön bilgi**: yok (ancak sahiplik konusu yoğundur).
- **Ayrıca bkz.**: [language/memory-model](/tr/docs/language/memory-model),
  [language/references](/tr/docs/language/references),
  [language/cbgr](/tr/docs/language/cbgr),
  [cookbook/arenas](/tr/docs/cookbook/arenas).

## Eşzamanlılık için {#for-concurrency}

### [Geri basınçlı bir eşzamanlı veri hattı](/tr/docs/tutorials/async-pipeline) — 55 dk {#an-async-pipeline-with-backpressure-55-min}

Sınırlı kanallar, yeniden deneme mantığı ve sonlandırma (kill) sinyalinde
zarif kapanma ile dağıt-topla (fan-out-fan-in) mimarisi.

- **Öğrettikleri**: kanallar, `select`, `Semaphore`, gözetmen (supervisor)
  deseni, sinyal işleme, iyileştirme türleriyle tanımlanmış aşama
  sözleşmeleri, yapılandırılmış iptal, `nursery` üzerinde zaman aşımı
  işleyicileri.
- **Varsayılan ön bilgi**: bağlam sistemi eğitimi.
- **Ayrıca bkz.**: [language/async-concurrency](/tr/docs/language/async-concurrency),
  [cookbook/channels](/tr/docs/cookbook/channels),
  [cookbook/scheduler](/tr/docs/cookbook/scheduler),
  [cookbook/resilience](/tr/docs/cookbook/resilience).

## Makine öğrenimi / sayısal hesaplama için {#for-ml-numerics}

### [Küçük bir sinir ağı eğitin](/tr/docs/tutorials/small-nn) — 45 dk {#train-a-small-neural-net-45-min}

`math.nn` ve otomatik türev (autodiff) kullanarak MNIST sınıflandırıcısı.

- **Öğrettikleri**: tensörler, durağan şekiller, `autodiff.value_and_grad`,
  `nn.Linear`, `AdamW`, eğitim döngüsü, bağımlı türler üzerinden şekil
  doğrulaması.
- **Varsayılan ön bilgi**: iyileştirme türleri yararlıdır ancak zorunlu değildir.
- **Ayrıca bkz.**: [`stdlib/math`](/tr/docs/stdlib/math),
  [cookbook/shape-safe](/tr/docs/cookbook/shape-safe).

## Eğitimlerden sonra sırada ne var? {#what-s-next-after-tutorials}

- **[Yemek Kitabı](/tr/docs/cookbook)** — yaygın görevler için kısa,
  odaklı tarifler.
- **[Dil başvurusu](/tr/docs/language/overview)** — her özelliğin
  normatif açıklamaları.
- **[Standart kütüphane](/tr/docs/stdlib/overview)** — eksiksiz API
  kataloğu.
- **[Mimari](/tr/docs/architecture/overview)** — derleyicinin, VBC'nin
  (Verum bayt kodu), çalışma zamanı katmanlarının ve SMT arka uçlarının
  birlikte nasıl çalıştığı.
