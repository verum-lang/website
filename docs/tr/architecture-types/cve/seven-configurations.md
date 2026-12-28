---
sidebar_position: 3
title: "CVE — yedi yapılandırma"
description: "C/V/E eksenleri üzerinde tam olarak yedi kanonik CVE sembolünü üreten doğruluk tablosu. Başka hiçbir hücrenin neden kararlı durumlara eşlenmediği."
slug: "/tr/docs/architecture-types/cve/seven-configurations"
locale: "tr"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — yedi yapılandırma {#cve-seven-configurations}

## Belge CVE öz-uygulaması {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: Yedi hücreli kapanış `[T]` Teoremi —
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ olmak üzere 27 hücreli
$\mathcal{M}^3$ yapılandırma uzayı, geçiş eşlemi altında §1'deki üretken
yapılandırmalara çöker (altı üretken glif ve ayrıca $\mathcal{M}^3$ dışında yer
alan `[✗]` Geri Çekilmiş meta-durumu). Yapıcı tanık: aşağıdaki §9, tüm 27
hücreyi açık geçiş hedefleriyle birlikte sıralar. Doğrulayıcı:
`crates/verum_kernel/tests/k_arch_v_alignment.rs` içindeki taraflar arası
sabitleme testi `pin_seven_configurations_closure_exhaustive`, durum analizini
test zamanında yeniden çalıştırır. Yürütülebilir:
`core/architecture/types.vr` içindeki `seven_configurations_closure_witness(c, v, e)`
tanık fonksiyonu (`crates/verum_kernel/src/arch.rs` içinde yansıtılmıştır),
herhangi bir girdi hücresi için kanonik üretken glifi döndürür.

Üç eksen olan C / V / E değerlerinin her biri üç değer alır (mevcut /
kısmi-veya-koşullu / yok) ve 27 hücreli bir uzay üretir. Bu 27 hücreden
uygulamada yalnızca **yedisi üretkendir** — geri kalanı ya tutarsızdır
(kurucusu olmayan doğrulanabilir bir sav dejeneredir) ya da kararsızdır
(kurucusu olmayan yürütülebilir bir sav işlemsel olarak bir taslak/saplama
niteliğindedir).

Yedi üretken hücre, yedi kanonik CVE yapılandırmasıdır. Bu sayfa doğruluk
tablosu semantiğini ortaya koyar, üretken olmayan hücrelerin neden
elendiğini gösterir ve her üretken hücre için işlenmiş bir örnek sunar.

## 1. Yedi üretken yapılandırma {#1-the-seven-productive-configurations}

| # | C | V | E | Glif | Durum |
|---|---|---|---|---|---|
| 1 | mevcut | mevcut | mevcut | `[T]` | Theorem (Teorem) |
| 2 | mevcut | önemsiz | mevcut | `[D]` | Definition (Tanım) |
| 3 | koşullu | koşullu | koşullu | `[C]` | Conditional (Koşullu) |
| 4 | mevcut | harici | mevcut | `[P]` | Postulate (Postulat) |
| 5 | kısmi | yok | yok | `[H]` | Hypothesis (Hipotez) |
| 6 | yok | yok | yok | `[I]` | Interpretation (Yorum) |
| 7 | yok/geçersiz | yok/geçersiz | yok/geçersiz | `[✗]` | Retracted (Geri Çekilmiş) |

Her üretken hücre ayrı bir *mühendislik sorusunu* yanıtlar.

## 2. Hücre 1 — C∧V∧E = `[T]` Teorem {#2-cell-1-c-v-e-t-theorem}

**Soru:** *bu yapıt taşıyıcı mıdır?*

`[T]` Teorem mümkün olan en güçlü durumdur. Her üç eksen de pozitiftir:
bir kurucu vardır, bir denetim vardır ve yapıt yürütülebilir koda
indirgenir. Teorem sınıfı yapıtlar herhangi bir bağlamdan alıntılanabilir
ve herhangi bir hedefe çıkarılabilir.

**İşlenmiş örnek:** Her iki özelliği de karşılayan çalıştırılabilir bir
AOT ikilisine derlenen, yerinde veya fonksiyonel `List<T>` ters çevirme
uygulamasının (uzunluk korumasını ve eleman sırası tersine çevirmeyi
kanıtlayan `ensures` sözleşmeleriyle eşleştirilmiş `List.reverse` gibi)
`@verify(certified)` gerçekleştirimi.

## 3. Hücre 2 — C∧trivial(V)∧E = `[D]` Tanım {#3-cell-2-c-trivial-v-e-d-definition}

**Soru:** *bu bir sınır mı yoksa bir teorem mi?*

`[D]` Tanım, doğrudan kararla bir sınır koyar. Kanıtlanacak bir teorem
yoktur (V ekseni *önemsizdir* — yapıt kendi kendisinin denetimidir).
Kurucu mevcuttur (tanımın kendisi). E ekseni önemsiz anlamda mevcuttur
(tanımlar kendilerine indirgenir).

**İşlenmiş örnek:** `type Probability is Float { 0.0 <= self && self <= 1.0 };`.
İyileştirme sınırı belirler; bu katmanda hiçbir teorem ileri
sürülmemektedir.

V eksenindeki "önemsiz" hücresi, tanımları teoremlerden ayıran şeydir. Bir
tanımın doğrulayıcısı "tanım, bildirilen biçimiyle eşleşir" şeklindedir —
yani bir totolojidir. Bir teoremin doğrulayıcısı ise önemsiz olmayan bir
karar yordamıdır.

## 4. Hücre 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Koşullu {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**Soru:** *yapıt hangi varsayımlar altında geçerlidir?*

`[C]` Koşullu, *listelenen varsayımlara göre* `[T]` sınıfındadır.
Varsayımların dışında yapıt tanımsızdır. İçinde ise `[T]` Teorem
olarak okunur.

**İşlenmiş örnek:** `fn realpath(path: &Text) -> Result<Text, Error>`,
konak işletim sisteminin POSIX `realpath(3)` semantiğini karşılaması
*koşuluna bağlı olarak* Teorem sınıfı bir yapıttır. POSIX dışında yapıt
tanımsızdır.

Denetim kroniği koşulları harfi harfine kaydeder; böylece koşulları
harici olarak doğrulayan bir denetçi, o denetimin özel kapsamı için
cog'un kararını `[C]`'den `[T]`'ye yükseltebilir.

## 5. Hücre 4 — C∧external(V)∧E = `[P]` Postulat {#5-cell-4-c-external-v-e-p-postulate}

**Soru:** *bu dahili olarak mı kanıtlandı yoksa harici olarak mı alıntılandı?*

`[P]` Postulat pozitif C ve E eksenlerine sahiptir (bir kurucu vardır,
yapıt çalışır), ancak V ekseni *haricidir* — doğrulama, alıntı yoluyla
güvenilir bir harici tabana devredilmiştir.

**İşlenmiş örnek:** Güvenilir taban çekirdek kuralı `K-Universe-Ascent`,
`@framework(verum_internal_meta, "K-Universe-Ascent")` altında alıntılanan
bir `[P]` Postulattır. Doğrulama, kuralın sağlamlığının dahili olarak
yeniden türetilmek yerine meta-kuramdan kabul edilmesi anlamında *haricidir*.

Harici/dahili V ayrımı gerçektir. Kanıt sertifikası yeniden oynatma ile
*dahili olarak* doğrulanan bir sav `[T]`'dir; alıntı ile *harici olarak*
doğrulanan bir sav `[P]`'dir. İkisinin denetim kroniği muamelesi farklıdır.

## 6. Hücre 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Hipotez {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**Soru:** *bu bir spekülasyon, taslak veya üretim ürünü mü?*

`[H]` Hipotez yalnızca *kısmi* C'ye sahiptir — yapıt *formüle edilmiştir*
ancak gerçekleştirilmemiştir. V ve E eksenleri yoktur. Bir Hipotez,
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
tarafından denetlenen bir olgunlaştırma planı
([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h))
taşıyacak biçimde tasarlanmıştır.
(Mevcut derleyici geçişinde `@plan(...)` henüz
`DiagnosticContext.has_plan_attribute` içine ayrıştırılmamaktadır;
dolayısıyla `AP-034` şu anda ekli bir `@plan(...)` özniteliğinden
bağımsız olarak her `Lifecycle.Hypothesis` cog'unda tetiklenmektedir.)

**İşlenmiş örnek:** `my_app.experimental.zk_proof` adlı bir araştırma
cog'u gelecekteki bir sıfır-bilgi kanıtı özelliğini formüle eder ancak
uygulaması, testi ve kanıtı yoktur. Cog, olgunlaştırma planıyla
(`@plan(target: "v0.5", ...)`) birlikte `[H]`
`Lifecycle.Hypothesis(ConfidenceLevel.High)` durumundadır.

## 7. Hücre 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Yorum {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**Soru:** *bu düz yazıdan fazlası mı?*

`[I]` Yorum, *her üç ekseni de eksik* olan durumdur. Yalnızca betimleyici
düz yazıdır — yazıya dökülmüştür, ancak gerçekleştirilmemiş,
doğrulanmamış ve çıkarılmamıştır.

`[I]` Yorumlar **yalnızca geçişseldir**. Olgun külliyatlar sıfır `[I]`
girdisi içerir; `strict: true` kipinde veya olgun bir külliyat içinde
bir cog'u `[I]` olarak bildirmek
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
hatasını tetikler.

**Bu durumun neden var olduğu:** Keşif sırasında bazı yapıtlar, C/V/E'den
herhangi biri gerçekleştirilmeden önce yazıya dökülür. Durumu "yapılacak"
("todo") veya "taslak" ("draft") yerine `[I]` olarak adlandırmak, sessiz
bozunma yerine açık geçişi zorunlu kılar.

## 8. Hücre 7 — n/a = `[✗]` Geri Çekilmiş {#8-cell-7-n-a-retracted}

**Soru:** *ne denendi ve reddedildi?*

`[✗]` Geri Çekilmiş bir CVE yapılandırması değildir; yapılandırma
uzayının *değillemesidir*. Yapıt bilinçli olarak geri çekilmiştir —
çürütülmüş, kullanımdan kaldırılmış veya kapsam dışı bırakılmıştır. Kayıt,
denetim kroniğinde *negatif örnek* olarak korunur.

Bir `[✗]` cog'unu alıntılamak
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
ihlalidir.

**İşlenmiş örnek:** Eski DES şifrelemesini uygulayan bir cog, "zayıf
ilkel — NIST SP 800-131A tarafından kullanımdan kaldırıldı" gerekçesi ve
`my_app.crypto.aes256_gcm` ikamesiyle geri çekilir.

## 9. Kapanış teoremi — kapsamlı durum analizi {#closure-theorem}

> **Teorem (CVE yedi hücreli kapanış).**
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ eksen başına
> kipleri (`CveAxisMode.Positive`, `Partial`, `Absent`) göstersin.
> Yapılandırma uzayı $\mathcal{M}^3$, 27 hücreye sahiptir. Her hücre
> `seven_configurations_closure_witness` altında §1'deki altı üretken
> gliften (`[T]`, `[D]`, `[C]`, `[P]`, `[H]`, `[I]`) birine tekil
> olarak geçerken, yedinci glif `[✗]` Geri Çekilmiş bir meta-durum
> (bilinçli geri çekme) olarak $\mathcal{M}^3$ dışında yer alır.

Kanıt, $\mathcal{M}^3$ üzerinde kapsamlı durum analizi ile yapılır.
Durum kipleri:
- $\checkmark$ (`Positive`) — eksen pozitif (kurucu mevcut, doğrulayıcı
  mevcut, yürütülebilir);
- $\blacklozenge$ (`Partial`) — eksen kısmi (formüle edilmiş tanık,
  koşullu doğrulama, harici devir veya tanım gereği önemsiz);
- $\times$ (`Absent`) — eksen yok.

Geçiş eşlemi işlemseldir: her hücre ya üretken bir hücreyle *örtüşür*
ya da yapıt olgunlaştırıldığında ([karar kuralı §10](#deciding-rule)
uyarınca) üretken bir hücreye *geçer*.

| # | C | V | E | Tanık glifi | Gerekçe |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Theorem | tam kapanış — §1'deki 1. hücre ile örtüşür |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditional | kısmi E, belirtilen ortam altında E-koşullu duruma yükselir |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Conditional | kağıt-kalem kanıtı; koşul eksik çıkarıcıyı kaydeder |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]` (varsayılan; V-kısmi türüne göre `[D]` veya `[P]` olarak özelleşir) | kısmi V, kısmilik türüne göre ayrıştırılır — aşağıdaki V-kısmi alt sınıflandırmasına bakın |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditional | hem V hem E kısmi; birleşim koşullu kapanış olarak okunur |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Conditional | V-kısmi ve E-yok durumunu kaydeden koşullu kapanış |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` Hypothesis | doğrulama olmadan çalışan kod — kanıtlanana kadar bir olgunlaştırma planıyla `[H]` düzeyine düşürülür |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Hypothesis | kurucu mevcut, V yok, kısmi E — belirtimi olmayan spekülatif gerçekleştirim |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Hypothesis | V veya E olmadan kurucu — derlenen çıplak formülasyon |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Conditional | kısmi C, koşullu kurulum (tiplenmiş şema veya sınırlı referans gerçekleştirim) olarak okunur |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditional | V mevcutken kısmi C ve E — koşullu kapanış |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Conditional | kısmi C, mevcut V, yok E — yürütmesi olmayan kanıt |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Conditional | kısmi C ve V, mevcut E — varsayımlar altında çalışan prototip |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditional | tümü kısmi — §1'deki 3. hücre ile örtüşür |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Hypothesis | kısmi C+V, E yok — olgunlaştırma planı gerektiren bir öngörü/bahis |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Hypothesis | kısmi C, V yok, mevcut E — belirtimsiz çalışan prototip, planlı öngörü/bahis |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Hypothesis | kısmi C, V yok, kısmi E — hipotez durumu |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Hypothesis | yalnızca kısmi C — §1'deki 5. hücre ile örtüşür |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interpretation *(geçişsel)* | C olmadan V ve E, yapıcı tanığı olmayan bir çalışma zamanı denetimidir; C-tanığı eklenmeli veya kaldırılmalıdır |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(geçişsel)* | daha zayıf E ile 19. hücre ile aynı — olgunlaştırılmalı veya kaldırılmalıdır |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(geçişsel)* | tek başına V işlemsel olarak boştur; geçişseldir |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(geçişsel)* | C olmadan E bir kara kutu yapıtıdır; (C-planı ile) `[H]` durumuna olgunlaştırılmalı veya kaldırılmalıdır |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(geçişsel)* | C olmadan kısmi V ve E — yalnızca betimleyicidir |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(geçişsel)* | tek başına kısmi V — betimleyicidir |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(geçişsel)* | belirtim veya tanık olmadan çalışan kod — bir olgunlaştırma planıyla (`@plan(...)`) `[H]` durumuna olgunlaştırılmalıdır |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(geçişsel)* | tek başına kısmi E — betimleyicidir |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interpretation | boş hücre — §1'deki 6. hücre ile örtüşür |
| $\bot$ | yok/geçersiz | yok/geçersiz | yok/geçersiz | `[✗]` Retracted | $\mathcal{M}^3$ dışında meta-durum: bilinçli geri çekme; kayıt negatif örnek olarak korunur |

**V-kısmi alt sınıflandırması (4. hücrede kullanılır):**

| V-kısmi kipi | Geçiş hedefi |
|---|---|
| `trivial` (doğrudan kararla tanım) | `[D]` Tanım (§1'deki 2. hücre) |
| `external` (güvenilir bir alıntıya devredilmiş) | `[P]` Postulat (§1'deki 4. hücre) |
| `conditional` (belirtilen varsayımlar altında) | `[C]` Koşullu (§1'deki 3. hücre) |

**Kapanış (kanıt sonu).** $\mathcal{M}^3$'ün her hücresine tekil bir
üretken geçiş hedefi atanmıştır. $\mathcal{M}^3$ içindeki doğrudan
temsilciler 1 (`[T]`), 4 (V-kısmi türüne bağlı olarak `[D]` / `[P]` /
`[C]`), 14 (`[C]`), 18 (`[H]`) ve 27 (`[I]`) numaralı hücrelerdir; diğer
tüm hücreler *geçişseldir* ve karar kuralı (§10) bunları ya üretken bir
hücreye (Eylem A — tamamlama veya Eylem B — durum düşürme yoluyla) ya da
geri çekme/kaldırmaya (Eylem C) yönlendirir. `[✗]` Geri Çekilmiş
meta-durumuyla birlikte §1'deki yedi yapılandırma, tüm yapılandırma
uzayının **kararlı çekicileridir**. ∎

Verum tarafındaki kapanış tanığı `core/architecture/types.vr` içindeki
`seven_configurations_closure_witness(c, v, e)` fonksiyonudur (herhangi
bir girdi hücresi için en genel üretken glifi — V-kısmi için `[C]` —
döndürür); `crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`
konumunda yansıtılır ve `crates/verum_kernel/tests/k_arch_v_alignment.rs`
içindeki `pin_seven_configurations_closure_exhaustive` tarafından
sabitleme testine tabi tutulur.

## 10. Karar kuralı — üç eylem {#deciding-rule}

CVE kapanışı **yapıtın bildirilen amacına göre ihlal edildiğinde** (bkz.
[denetimin sonlandırılması](./overview.md#purpose-disclosure)), denetim
üç karar eyleminden birini uygular. Bildirilen amaç karşılanıyorsa ve buna
göre hiçbir kusur yoksa hiçbir eylem uygulanmaz — yapıt olduğu gibi
korunur ve denetim kapanır ([dördüncü çözüm](./overview.md#purpose-disclosure):
değişiklik yapılmadan koruma).

### Eylem A — Eksik bileşenin tamamlanması {#action-a-replenishment-of-the-missing-component}

Eksik bileşen makul bir sürede inşa edilebiliyorsa inşa edilir.

- **Matematik örneği.** Daralan $\mathcal{T}$ için *"$\mathcal{T}$
  operatörünün bir sabit noktası vardır"* savı V eksenini (Banach teoremi)
  karşılar ancak C eksenini (açık bir tanık yok) karşılamaz. Tamamla:
  $x_{n+1} = \mathcal{T}(x_n)$ yinelemeli yordamını belirt ve yakınsamayı
  kanıtla; limit noktası yapıcı tanıktır ve E ekseni kendiliğinden gelir.
  Yapılandırma V → CVE⁺.
- **Yazılım mühendisliği örneği.** Bir belirtim, referans gerçekleştirimi
  olmayan bir API ileri sürer: C ekseni ihlal edilmiştir. Tamamla: bir
  referans gerçekleştirim yaz, test kümesi üzerinden doğrula. Yapılandırma
  V → CVE⁺.
- **Hukuk sistemi örneği.** Bir yasa, gerçekleştirme usulü olmadan bir
  hak bildirir: E ekseni ihlal edilmiştir. Tamamla: bir uygulama usulü
  geliştir, ikincil mevzuatla yürürlüğe koy. Yapılandırma CV → CVE⁺.

### Eylem B — Durum düşürme {#action-b-status-downgrade}

Tamamlama makul bir sürede mümkün değilse, yapıtın durumu fiili
yapılandırmayı yansıtacak bir duruma düşürülür. Kanıtı veya karşı örneği
olmayan bir hipotez `[H]` durumuna (veya alanındaki karşılığına: bir
iş listesi maddesine, açık bir bilimsel soruya, bekleyen bir yasa
tasarısına) geçer.

### Eylem C — Silme {#action-c-deletion}

Ne tamamlama ne de durum düşürme anlamlı bir sonuç veriyorsa yapıt
silinir. Kanonik örnek: özdeşleştirmenin gerçekleştiği kategori
belirtilmeden ve kavramlar arasında biçimsel bir funktor olmadan ileri
sürülen *"X, Y'dir"* biçimindeki metafiziksel bir savın hiçbir CVE
yapılandırması yoktur. Sil.

### Belirsiz durumlu savların evrensel olarak kaldırılması {#universal-removal-of-unclear-status-assertions}

`[T]`-olgun toplu durum iddia eden her CVE-L5 külliyatı, **belirli bir
CVE-L0 yapılandırmasına sahip olmayan** savları eler. Mekanizma alana
göre özelleşir: matematik kuramında `[I]` durumundaki CVE-L0 savları
kanonik basımdan önce kaldırılır; yazılım mühendisliğinde *"TODO: figure
out"* yorumları sürümden önce temizlenir; hukuk sistemlerinde belirli
bir uygulama usulünden yoksun normlar kodifikasyonda kaldırılır;
standartlarda muğlak ifadeler son halin verilmesinde kaldırılır. CVE-L5
olgunluk yüklemi şudur: **külliyattaki her CVE-L0 yapıtı,
[yedi sembollü taksonomiden](./seven-symbols.md) açık bir durumla
sabitlenmiş, kesin olarak belirlenmiş bir CVE yapılandırmasına sahiptir**.

### Tablo biçiminde çözümleme kuralı {#solving-rule-in-tabular-form}

[Denetim protokolü](../audit-protocol.md#purpose-termination) uyarınca
(burada `C`, Verum/çekirdek eşik türlerindeki `CveThresholdK` karşılığıdır):

| C / V / E yanıtlarının yapılandırması | Eylem |
|---|---|
| Üçü de "evet" | CVE-kapalı, olgun durum, koru |
| İki "evet" + bir "hayır" veya "kısmi" | Eylem A (tamamla) veya Eylem B (durum düşür) |
| Bir "evet" + iki "hayır" veya "kısmi" | Eylem B (hipoteze düşür) veya Eylem C (sil) |
| Üçü de "hayır" | Eylem C (sil) |

Karar kuralı alanlar arasında tekdüzedir; yalnızca her eksen için
"evet" / "kısmi" / "hayır" ölçütleri alana göre değişir.

## 11. Doğruluk tablosu *kapalıdır* {#11-the-truth-table-is-closed}

Yeni bir üretken yapılandırma eklemek, ya C/V/E kiplerinin yeni bir
birleşimini ya da eksenlerden birinde (mevcut / kısmi / koşullu /
harici / yok ötesinde) yeni bir kipi gerektirirdi. Verum'un tasarım
kısıtı, yedi yapılandırmanın *kapalı* olmasıdır: C/V/E kiplerine karşılık
gelen bir genişleme olmaksızın yeni hiçbir varyant kabul edilmez.

Bu kapanış, *çerçevenin L6'daki C-pozitifliğidir* — kendisine sorulan
CVE çerçevesi, "yedi kanonik yapılandırma doğruluk tablosunun tam olarak
üretken hücreleridir" yanıtını verir. Yeni bir yapılandırma bu yanıtı
yanlışlardı.

## 12. Çapraz başvurular {#12-cross-references}

[Three-axes §5](./three-axes.md#5-cross-references) içinde tanıtılan
uzlaşım uyarınca ilişki belirteçleri:

- *çerçeve:* [CVE genel bakışı](./overview.md) — evrensel çerçeve.
- *çerçeve:* [Üç eksen](./three-axes.md) — bu sayfanın doğruluk
  tablosunu sıraladığı C / V / E boyutları.
- *özelleştirme:* [Yedi kanonik sembol](./seven-symbols.md) — yedi hücre
  için glif referansı.
- *iyileştirme:* [Yedi katman](./seven-layers.md) — aynı yapılandırmalar
  üzerinden CVE'nin katmanlı uygulaması.
- *iyileştirme:* [İfade hijyeni](./articulation-hygiene.md) — CVE-L6
  söylem düzlemi yasakları disiplini.
- *işlemselleştirme:* [Yaşam döngüsü ilkeli](../primitives/lifecycle.md) —
  yedi glifi taşıyan ATS-V ilkeli.
