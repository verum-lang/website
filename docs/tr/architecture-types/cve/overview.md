---
sidebar_position: 1
title: "CVE — Yapıcı / Doğrulanabilir / Yürütülebilir"
description: "Verum'un her önermeye uyguladığı evrensel doğruluk çerçevesi: türler, teoremler, mimari biçimler ve kanıtlar için ortak yapı."
slug: "/tr/docs/architecture-types/cve"
locale: "tr"
canonicalId: "architecture-types/cve/overview"
canonicalSha256: "17b08082fb368598"
---

# CVE — Yapıcı / Doğrulanabilir / Yürütülebilir {#cve-constructive-verifiable-executable}

## Belgeye CVE öz-uygulaması {#document-cve-declarations}

Bu sayfanın kendisi de belgelediği disipline tabi bir CVE-L0
artefaktıdır. [§4.3 denetim sonlandırma](#purpose-disclosure)
uyarınca, kendi denetiminin sonlanabilmesi için amacını ve
eşiklerini açıkça bildirir:

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical statement of the CVE architectural law",
        k_min: CveThresholdK.FullWitness,        // her kavram açıkça tanımlanır
        v_min: CveThresholdV.NamedCertification, // web sitesi derleme ve doğrulama kapılarından geçer
        e_min: CveThresholdE.StructurallyReady,  // sayfa web sitesinde okunmaya ve yayımlanmaya hazırdır
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[P]` CVE mimari yasasının Postulatı
(bu sayfa yasayı **ifade eder**; yasa alt sayfalarda
**uygulanır** ve
[CVE-AH bandı](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
tarafından işlevselleştirilir).

CVE — **C**onstructive (Yapıcı) / **V**erifiable (Doğrulanabilir) /
**E**xecutable (Yürütülebilir) — Verum'un sistemin taşıyabileceği
her önermeye uyguladığı evrensel doğruluk çerçevesidir.
Verum'a özgü bir özellik değildir; dilin içe aktardığı,
kendisine özyinelemeli olarak uyguladığı ve her artefaktın
güven sınırını tek bir makine tarafından okunabilir biçimde
sunduğu bir *meta-disiplindir*.

Temel sezgi şudur: ortaya atmaya değer her iddia, kendisi
hakkında şu üç soruyu sormaya değerdir.

1. **Bir yapıcı (constructor) var mı?** — İddia edilen şeyin
   bir örneğini (bir tanık, bir kanıt terimi, bir değer)
   üreten bir yordam var mı?
2. **Bir denetim (check) var mı?** — Bir aday verildiğinde,
   onun gerçekten bir örnek olup olmadığına karar veren etkili
   bir yordam var mı?
3. **Yürütülüyor mu?** — Yapıcı çalıştırılabilir makine
   koduna indirgeniyor mu, yoksa kâğıt-kalem düzeyinde bir
   artefakt olarak mı kalıyor?

Bu üç soru birbirine dik eksenler oluşturur. Farklı
bileşimler, [yedi kanonik CVE sembolü](./seven-symbols.md)
tarafından yakalanan niteliksel olarak farklı durumlar üretir.

## 1. Neden evrensel bir çerçeve? {#1-why-a-universal-frame}

Mühendislik ekipleri alışkanlıkla — "bu bir taslak", "bunu
sonra doğrularız", "çalışıyor ama kanıtlanmadı", "bu bir
taslak uç (stub)" gibi — düz yazıdan makine tarafından
denetlenebilir duruma kesin bir eşleme olmaksızın geçici
terminoloji kullanır. Bu gevşekliğin maliyeti birikerek artar:

- "Taslak" bir işlev, bağımlılık zinciri kimsenin dikkatini
  çekmeden üretim kodundan referans alınabilir.
- "Taslak uç" bir teorem, denetimin döngüsel bir referansa
  indirgendiğini kimse fark etmeden bir denetim iddiasının
  temeli hâline gelebilir.
- "Kullanımdan kaldırılmış" (deprecated) bir tür, belirgin bir
  tanı üretmeden "doğrulanmış" bir sınırdan referans alınabilir
  — doğrulayıcı türü görür, kullanımdan kaldırmayı görmez ve
  iddiayı onaylar.

CVE, her artefakta sonlu ve tüketici bir sözlükten alınan tek
bir kanonik durum vererek bu gevşekliği ortadan kaldırır.
"Kısmen doğrulanmış" ya da "neredeyse teorem" diye bir şey
yoktur. Her artefakt tam olarak tek bir CVE yapılandırmasındadır,
tam olarak tek bir CVE simgesiyle gösterilir ve bu simge
artefaktın dışarıdan gözlemlenebilir arayüzünün bir parçasıdır.

### 1.1 Nesne olarak bilgi mühendisliği {#knowledge-engineering}

CVE, tek bir disiplinden daha geniş bir artefakt sınıfını
ele alır: matematiksel kuramlar ve teoremler, fiziksel modeller
ve öngörüler, yazılım sistemleri ve belirtimler, sinir ağları
ve eğitimleri, hukuki metinler ve uygulamaları, standartlar ve
protokoller, dersler ve müfredatlar, örgütsel yapılar ve
**bilginin kullanım amacıyla ifade edildiği diğer her türlü
artefakt**. Sınıf açıktır: yeni disiplinler ortaya çıktıkça —
programlanabilir hukuk, makine tarafından denetlenebilir bilim,
özerk ajan ekosistemleri, uygarlık düzeyinde dayanıklılık
altyapıları — her biri aynı mimari disiplini gerektirir. CVE,
tümüne uygulanabilir evrensel mimari yasadır.

### 1.2 Bir bilgi sisteminin aşması gereken üç aşınma {#three-erosions}

Bildirilen amacı bir kuşaktan uzun bir yaşam süresini kapsayan
CVE-L5 (küme düzeyi) her bilgi sistemi üç tür aşınmayla
karşılaşır. CVE-L4 düzeyindeki CVE çerçevesi, CVE-L0'dan
CVE-L6'ya kadar uygulandığında bu üçüne karşı eşzamanlı olarak
savunma sağlar:

1. **Sözlüksel aşınma.** Terimlerin anlamı zamanla kayar.
   Yazıldığı anda kesin okunan ifadeler on yıllar sonra
   belirsiz, çok anlamlı veya uygulanamaz hâle gelir. Bu durum
   matematiksel teoremleri (meta-matematiksel uzlaşımlardaki
   değişimler), hukuki metinleri (hukuk doktrininin evrimi),
   yazılım arayüzlerini (sürüm uyumsuzlukları) ve bilimsel
   modelleri (paradigma değişimi) etkiler.

2. **Araçsal aşınma.** Doğrulama sistemleri, hesaplama
   modelleri, ölçüm araçları ve programlama dilleri birbirinin
   yerini alır. Bir sistemdeki kanıt, araç zinciri değiştiğinde
   yeniden türetme gerektirir. Belirli bir biçim için derlenen
   bir program taşınmayı gerektirir; bir araçla yapılan ölçüm,
   bir sonraki kuşakta yeniden kalibre edilmeyi gerektirir.
   Belirli gerçeklemelere bağlı bir bilgi sistemi, yürütme
   ortamından kopar.

3. **Kayıt (register) aşınması.** Açık bir ölçüt olmadığında
   biçimsel sav, yöntemsel ilke, betimsel gözlem ve retorik
   jest arasındaki sınır bulanıklaşır. Bilgi sistemi, statüsü
   birbirinden ayırt edilemeyen savlarla dolar: neyin
   denetlenebilir olduğu, neyin inanca dayalı kabul edildiği,
   neyin yürütülebilir olduğu ve neyin yalnızca retorik bir
   eşlik olduğu belirsizleşir.

CVE'nin üç eksenli kapanımı — yapıcı tanık (temelsiz iddialara
karşı savunur), doğrulanabilir denetim (kapalı/anlaşılmaz
iddialara karşı savunur), yürütülebilir temsil (salt sözel
iddialara karşı savunur) — üç aşınmayı aynı anda yener. CVE
kapalı olarak inşa edilen her CVE-L5 kümesi kuşaklar boyu
araç değişimine dayanır; CVE kapalı olmayan her CVE-L5
kümesi ise eksik eksenleriyle orantılı bir hızda aşınarak
çözülür.

### 1.3 Tek cümlede ilke {#cve-principle}

Her bilgi artefaktı $A$ — teorem, kuramsal model, program,
yasa, protokol, sinir ağı mimarisi, benzetim, belirtim, eğitim
programı, örgütsel yapı — üç ekseni eşzamanlı olarak
sağlamalıdır:

1. **Yapıcılık (C).** $A$ açık bir yapıcı tanığa sahiptir:
   $A$'yı gerçekleştiren somut bir nesne ya da böyle bir nesneyi
   üreten biçimsel bir yordam.
2. **Doğrulanabilirlik (V).** $A$, bildirilen özelliklerinin
   mekanik olarak yürütülebilen biçimsel bir denetimine
   sahiptir — bu ister bir doğrulama sistemindeki kanıt, ister
   belirtilmiş kapsama sahip bir test kümesi, ister biçimsel
   sözleşme uyumluluğu, isterse adlandırılmış bir sertifikasyon
   protokolünden geçiş olsun.
3. **Yürütülebilirlik (E).** $A$, **yürütme için yapısal
   hazırlık** anlamında çalışan bir temsile sahiptir: uygun bir
   ortamda konuşlandırılabilir bir program; kategoriler arasında
   işleyen bir funktor; taraflar arasında konuşlandırılabilir bir
   protokol; bir yürütücü için talimat; uygulama yordamına sahip
   bir yasa; girdi kabul etmeye hazır eğitilmiş bir model; bir
   benzetim senaryosu. Mevcut yürütme olgusundan ve geçmiş
   yürütmelerin sonradan tutulmuş güncesinden ayrı olarak
   artefaktın bir özelliği biçimindeki hazırlık — bkz.
   [E'nin üç anlamı](./three-axes.md#three-senses).

**Artefaktın bildirilen amacına göre** (bkz.
[denetim sonlandırma](#purpose-disclosure)) bu eksenlerden
herhangi birinin ihlali $A$'yı kusurlu olarak niteler ve üç
eylemden birini tetikler: eksik bileşenin tamamlanması,
statünün düşürülmesi, silinme. CVE belirli bir alana özgü
değil **mimaridir**: tek bir alanın içinden türetilmez, bir
inşa yasası olarak **seçilir**. Gerekçesi işlevseldir — tutarlı
biçimde uygulandığında CVE, herhangi bir bilgi sistemini
§1.2'deki üç aşınmaya karşı korur, araç zinciri evrimiyle
uyumluluğu sağlar ve kalıcılığı destekler.

CVE, bilgi mühendisliğinin **olası** bir mimari yasasıdır;
akla gelebilecek tek yasa değildir. Alternatif üçlü bölümler
düşünülebilir ve farklı amaçlar altında akılcı olabilir. CVE'nin
üstünlüğü, artefakt inşasından doğrulamasına ve yürütülebilir
kullanımına kadar tüm döngüyü kapsayacak şekilde seçilmiş üç
eksen üzerindeki işlevsel kapanımdır. CVE'yi benimsemek, onu
bir dogma olarak değil bu özellikleri için benimsemektir.
Bilişsel alt katmanı açıklamak (bkz. aşağıdaki §4.1) bu
işlevsel dürüstlüğün bir parçasıdır.

## 2. Ayrıntılı olarak üç eksen {#2-the-three-axes-in-detail}

### 2.1 Yapıcı (C) {#2-1-constructive-c}

Sistemin birinci sınıf bir nesne olarak işleyebileceği bir
örneği — bir değer, bir kanıt terimi, bir tanık — üreten bir
yordam mevcut olduğunda bir iddia **yapıcıdır**.

| Kip | Anlam | Örnek |
|---|---|---|
| **Mevcut** | Dilde bir yapıcı gerçekleştirilmiştir; tanık hesaplanabilir. | `fn id<T>(x: T) -> T { x }` — çok biçimli birim işlevi için bir yapıcı. |
| **Kısmi** | Bir yapıcı *formüle edilmiştir* ancak gerçekleştirilmemiştir; tanık türü vardır fakat hiçbir üyesi gösterilmemiştir. | Yapıcı tanık üreticisi olmadan bildirilen `type Halts is (Program);`. |
| **Yok** | Kısmi bile olsa yapıcı yoktur; iddia salt betimseldir. | "X zor bir problemdir." |

Yapıcılık ikili bir özellik değildir; birisine bir örnek
*uzatabileceğiniz* iddiasıdır. Tanık inşası olmaksızın klasik
olmayana ergi (reductio) ile kanıtlanan bir teorem, ikisi de
eşit derecede doğru olsa bile, tanığı sergileyerek kanıtlanan
bir teoremden *daha az* yapıcıdır.

### 2.2 Doğrulanabilir (V) {#2-2-verifiable-v}

Bir aday tanık verildiğinde, onun iddiayı sağlayıp
sağlamadığına karar veren etkili bir yordam (karar yordamı,
tür denetleyicisi, çekirdek yeniden denetleyicisi veya
kanıt-sertifikası yeniden oynatma) mevcut olduğunda bir iddia
**doğrulanabilirdir**.

| Kip | Anlam | Örnek |
|---|---|---|
| **Mevcut** | Sistem sınırlı sürede çalışan algoritmik bir denetim taşır. | İyileştirme türü `Int { self > 0 }` — biçimsel doğrulama motoru örneklere karar verir. |
| **Koşullu** | Denetim yalnızca belirtilen varsayımlar altında etkilidir. | "Sonlanan girdilerde durma" — yalnızca sonlanma verilmişse denetlenebilir. |
| **Yok** | Kısmi bile olsa denetim yoktur; iddia bir yordam olmaksızın öne sürülür. | Dış bir kümeden alıntılanan bir `[P]` Postulatı (iç V yoktur, dışa devredilmiştir). |

Doğrulanabilirlik *denetim alt katmanıdır*. Yapıcı olup
doğrulanabilir olmayan bir iddia yine yararlı olabilir (tanık
mevcuttur), ancak hiçbir üçüncü taraf tanığı sıfırdan yeniden
türetmeden onu onaylayamaz.

### 2.3 Yürütülebilir (E) {#2-3-executable-e}

Yapıcı, iddianın öne sürdüğü özelliği kaybetmeden bir hedef
makinede — bayt kodu, yerel kod, GPU çekirdeği —
çalıştırılabilir koda indirgendiğinde bir iddia
**yürütülebilirdir**.

| Kip | Anlam | Örnek |
|---|---|---|
| **Mevcut** | Yapıcı yerel hızda (eşlik çıtası) çalıştırılabilir bir programa veya ikili dosyaya çıkarılır. | `@extract(verum)` ile işaretlenmiş bir `@verify(formal)` işlevi. |
| **Önemsiz (Trivial)** | Yürütülebilirlik söz konusu değildir; iddia bir tanım veya sınır belirtecidir. | Bir `type X is …;` bildirimi. |
| **Yok** | Yapıcı meta-kuramda vardır ancak çalıştırılabilir koda indirgenmez. | Kanıtları Seçim Aksiyomu'nu (AC) kullanan pek çok klasik matematik teoremi. |

Yürütülebilirlik, doğrulamanın üretimde *karşılık bulmasını*
sağlayan şeydir. Verum kararlılıkla C-, V- ve E-pozitif
kanıtları yeğler çünkü kod üretenler bunlardır; yalnızca
klasik akıl yürütmeye izin verilir ancak işaretlenir.

## 3. Üç eksenin dikliği {#3-the-orthogonality-of-the-three-axes}

Üç eksen birbirinden *bağımsızdır*. Üçü boyunca mevcut / yok
biçimindeki her bileşim anlamlı bir durumdur ve
[yedi kanonik CVE sembolü](./seven-symbols.md) pratikte
ortaya çıkan bileşimleri tam olarak kapsar. Birkaç örnek hücre:

| C | V | E | Simge | Durum adı |
|---|---|---|---|---|
| mevcut | mevcut | mevcut | `[T]` | **Teorem** — tam kapanım; Verum'un yapabileceği en güçlü iddia. |
| mevcut | önemsiz | mevcut | `[D]` | **Tanım** — karar ile konulan bir sınır; kanıtlanacak bir şey yok. |
| koş. | koş. | koş. | `[C]` | **Koşullu** — listelenen hipotezler altında kanıtlanmış. |
| mevcut | dış | mevcut | `[P]` | **Postulat** — dış alıntı yoluyla kabul edilmiş. |
| kısmi | yok | yok | `[H]` | **Hipotez** — olgunlaşma planıyla birlikte kurgusal. |
| yok | yok | yok | `[I]` | **Yorum** — yalnızca betimsel; geçiş durumu. |
| geçersiz | geçersiz | geçersiz | `[✗]` | **Geri Çekilmiş** — geri çekilmiş, kayıt için tutuluyor. |

Her hücrenin yorumunu içeren tam tablo
[Yedi yapılandırma](./seven-configurations.md) sayfasındadır.

## 4. CVE özyinelemeli olarak uygulanır — kendisine de {#4-cve-applies-recursively-to-itself}

CVE *öz-uygulanabilirdir*. CVE çerçevesinin kendisi de,
çerçevenin hakkında aynı üç soruyu sorduğu bir önermedir:

- Çerçeve **yapıcı** mı? Evet — yedi sembol bir Verum
  `type Lifecycle is …` türünün varyantları olarak
  gerçekleştirilir; yapılandırma tablosu
  `seven_configurations_closure_witness` olarak gerçekleştirilir.
- Çerçeve **doğrulanabilir** mi? Evet — CVE sembollerinin
  çekirdek tarafındaki bildirimi ve çapraz taraflı sabitleme
  testleri Verum kaynak yüzeyine karşı varyant eşliğini denetler.
- Çerçeve **yürütülebilir** mi? Evet — CVE durumlarını tüketen
  her denetim kapısı `verum audit` komutunun çalıştırılabilir
  bir alt komutudur.

Bu özyineleme süs değildir. Bu, **L6 ifade hijyeni**
disiplinidir: kendini kendi sözlüğünde ifade edemeyen bir
çerçeve, inşası gereği sınıflandırdığını iddia ettiği
artefaktlardan daha zayıftır. CVE öz-uygulamadan sağ çıkar.

### 4.1 Bilişsel alt katman bildirimi {#substrate-disclosure}

CVE belirli bir bilişsel kip altında çalışır —
**analitik-ayrıştırıcı** (analytic-decompositional) alt katman.
CVE ayrıştırması, bir bilgi artefaktını okumanın somut bir
yoluna dayanır: $A$'nın bütünlüğü üç ayırt edilebilir izdüşüme
(C, V, E) ayrıştırılır ve olgunluğu bu üçünün eşzamanlı
sağlanması olarak okunur. İşlemler şunlardır: izdüşümleri
ayırt etmek, her birini ayrı ayrı denetlemek, hükmü bir araya
getirmek. Bu, ilkenin çalışma bilişsel alt katmanıdır.

Analitik-ayrıştırıcı kip, bilgi artefaktlarıyla çalışmanın
**tek yolu değildir**. Alternatif alt katmanlar mevcuttur:
**bütüncül-ilişkisel** (holistic-relational) kipler, bir
artefaktı ilişkiler ağındaki ayrıştırılamaz bir düğüm olarak
değerlendirir (örneğin bir zanaat topluluğunun canlılığı, bir
mesleki ağın olgunluğu, bir geleneğin çok kuşaklı yeniden
üretim yoluyla dayanıklılığı); **eylem-merkezli**
(action-centric) kipler eylemin kendisini artefakt olarak ele
alır (zanaat ustalığı, icra disiplinleri); **gelenek-aktarıcı**
(tradition-transmitting) kipler kimliği çok kuşaklı yeniden
üretimde konumlandırır.

İşlevsel hijyen, çerçevenin **kendi kipini bilmesini** ve
evrensel-tarafsız bir aygıt gibi görünmemesini gerektirir. CVE
bu alt katmanları kendi içine almaz; yalnızca kendi
ayrıştırmasının işlevsel olarak verimli olduğunu ve **açık
ifadeye elverişli her artefakta** uygulanabileceğini iddia
eder. İlkesel olarak ifade edilemezlik kipinde var olan
artefaktlar (bir ustanın canlı deneyimi, kendine özgü bir
üslup, ince bir durum sezgisi) CVE denetiminin kapsamında
değildir — bu, açık bir uygulanabilirlik sınırıdır; yani
[CVE-bölgesi ile CVE-dışı-bölge ayrımı](#cve-zone).

Alternatif alt katmanlar açık sınır işaretlemesi altında
CVE ile uyumlu kalır: nesnelerinin ifade edilebilir çevreyle
kesiştiği yerde CVE uygulanır; bunun ötesinde kendi olgunluk
ölçütleri geçerlidir. Ödün değil, uyumluluk.

| Alt katman | İşlevsel kip | CVE-bölgesi ne zaman uygulanır |
|---|---|---|
| **`AnalyticDecompositional`** | Artefakt K/V/E izdüşümlerine ayrıştırılır, her biri ayrı değerlendirilir, hüküm birleştirilir. | `@arch_module(...)` için varsayılan; kanonik CVE alt katmanı. |
| **`HolisticRelational`** | Artefakt, ilişkiler ağındaki ayrıştırılamaz bir düğüm olarak değerlendirilir. | Yaşayan gelenek, mesleki ağ olgunluğu, tarihsel bütünlük — CVE yalnızca *aktarılabilir ifade edilebilir çevreyi* yakalar. |
| **`ActionCentric`** | Eylemin KENDİSİ artefakttır (zanaat ustalığı, icra disiplinleri). | CVE protokolü + ölçülebilir belirteçleri yakalar; ifade edilemeyen ustalık CVE-bölgesinin dışında kalır. |
| **`TraditionTransmitting`** | Artefaktın kimliği çok kuşaklı yeniden üretimdedir. | CVE aktarım soyunun ifade edilebilir değişmezlerini yakalar. |

Verum tarafındaki `CognitiveSubstrate` numaralandırması
(`core/architecture/types.vr::CognitiveSubstrate`) dördünü de
sunar. Katı kipli `[T]` cog'larda açık bir alt katman
bildirimini atlamak
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
hatasını tetikler: işlevsel olarak boş bir evrensellik
iddiasından ayırt edilemez.

#### CVE-bölgesi ve CVE-dışı-bölge {#cve-zone}

CVE her artefaktın **aktarılabilir ifade edilebilir çevresini**
— yürütücü değiştiğinde kimlik kaybı olmaksızın ayakta kalan
kısmını — yakalar. Ustalığın talimatla aktarılamayan ve
yalnızca bireysel çalışma yoluyla ortaya çıkan yönleri vardır:
bir zanaatkârın estetiği, yeni bir durumda özgün bir çözüm,
tanınabilir bir el izi. Bunlar biçimselleştirilebilir bir
çekirdeğin etrafına sarılmış bir dış kabuk **değildir** ve
pratiğin biçim-dışı bir özü de **değildir** — tıpkı düzenli
olmayan her bireysel olgu gibi, inşası gereği CVE'nin
çalışmadığı **ayrı bir nesnedir**. Varlıkları meşrudur;
yalnızca aktarılabilir çevrenin CVE-bölgesine girmezler ve
CVE denetimine tabi değildirler. Olgun bir pratik, kendisinin
hangi kısmının aktarıldığını (CVE-bölgesi) ve hangi kısmının
bireysel usta çalışmasında ortaya çıktığını (CVE-bölgesi dışı)
**açıkça bilir** ve kayıtları birbirine karıştırmaz.

*Safdil* eylem-merkezli veya gelenek-merkezli kiplere yönelik
CVE eleştirisi, ele alınmamış L6 kayıt ihlallerini hedef alır:
"ustanın bireysel sezgisi", "aktarılamaz deneyim", "yalnızca
ermişlere açık nitelikler" gibi başvurular — bunlar C eksenini
(aktarılabilir yordam yok) ve V eksenini (denetlenebilir
ölçüt yok) ihlal eder. Olgun bir eylem-merkezli pratik bu
başvuruları açık protokoller, ölçülebilir belirteçler ve
sertifikasyon yordamları aracılığıyla ortadan kaldırır. Bu,
pratiği daha az "derin" yapmaz — onu **doğrulanabilir biçimde
aktarılabilir** kılar.

### 4.2 Biçimsel dayanak sınırı {#anchoring-disclosure}

> **Bölüm bildirimleri.** `FormalAnchoring`:
> `CurryHowardLawvere` — bu bölüm CHL dayanağının kanonik
> formülasyonunun KENDİSİDİR. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Tanım (CHL
> dayanağı burada tanımlanır; kanıtlanacak bir teorem değildir).

Matematiksel temeller geleneğinde CVE üç eksenli kapanımı
gelişkin bir **biçimsel dayanağa** sahiptir —
**Curry–Howard–Lawvere** (CHL) üçlüsü:

| CVE ekseni | Kayıt | Biçimsel karşılık |
|---|---|---|
| **C** — Yapıcılık | tür kuramı | terimler olarak programlar (BHK yorumu: bir önerme bir türdür, bir kanıt bir terimdir) |
| **V** — Doğrulanabilirlik | biçimsel mantık | türler olarak önermeler (Curry–Howard) |
| **E** — Yürütülebilirlik | kategori kuramı | dönüşümler olarak funktorlar (Lawvere kategorik semantiği) |

**Curry–Howard karşılığı** (CVE-L4): $P$ önermesinin doğal
çıkarım kanıtları ile basit tipli lambda hesabındaki $P$ türü
terimleri arasında bir eşleme
$\Phi : \mathrm{Proof}(P) \xrightarrow{\sim} \mathrm{Term}(P)$
vardır; aynı durum daha zengin tür kuramları için de
geçerlidir. Bağımlı tipli sistemlerde (Idris, Lean 4, Agda,
Coq) bu karşılık işlevseldir: tür denetimi bu eşleme üzerinden
biçimsel doğrulamayı gerçekleştirir.

**Lawvere kategorik semantiği** (CVE-L4): her mantıksal sistem
$\mathcal{L}$ için, $\Gamma \vdash \varphi$ türetilebilirliğinin
$\Gamma \to \varphi$ morfolojilerinin varlığına karşılık
geldiği bir $\mathsf{Syn}(\mathcal{L})$ kategorisi vardır. Bir
$F : \mathsf{Syn}(\mathcal{L}_1) \to \mathsf{Syn}(\mathcal{L}_2)$
funktoru türetimleri sistemler arasında kanonik olarak taşır.

**Tek-değerli temeller (Voevodsky)** (CVE-L4): homotopi tür
kuramında tek-değerlilik aksiyomu $(A \simeq B) \simeq (A = B)$
denk türleri eşit türlerle özdeşleştirir. Bu özdeşleştirme
altında önermeler, kanıtlar ve programlar tek bir nesnenin üç
izdüşümüne dönüşür; üç CVE kaydının yapısal uyumluluğu
tek-değerlilik tarafından güvence altına alınır.


CHL, **adını veren ve en gelişmiş** dayanaktır. Geçerli **tek**
dayanak değildir. Başka alanların çeşitli biçimselleştirme
aşamalarındaki kendi üçlü kayıtları vardır. Verum'daki
`FormalAnchoring` numaralandırması bunu açıkça ortaya koyar:

| Dayanak | Üçlü kayıt | Biçimselleştirme aşaması |
|---|---|---|
| **`CurryHowardLawvere`** | mantık ↔ türler ↔ kategoriler | En gelişmiş; matematik/YM için kanonik |
| **`AutomataTheory`** | dilbilgileri ↔ otomatlar ↔ diller | Olgun, biçimselleştirilebilir |
| **`ControlTheory`** | durum denklemleri ↔ aktarım işlevleri ↔ gerçeklemeler | Klasik ortamlarda olgun |
| **`DistributedProtocols`** | belirtimler ↔ yürütme modelleri ↔ gözlemlenebilir izler | Etkin araştırma |
| **`FunctionalSystems`** | afferent sentez ↔ eylem programı ↔ sonuç alıcısı | Davranışsal biyoloji, bilişsel fizyoloji |
| **`InstitutionalDesign`** | normatif yapı ↔ karar yordamı ↔ kararlı pratikler | Toplumsal kurumlar |
| **`CustomAnchoring(name)`** | kullanıcı tarafından kayıtlı | Açık katalog |

CHL adını veren dayanaktır, geçerli **tek** dayanak değildir.
CVE iki rejimde uygulanır: **yöntemsel CVE** (bir alanda
biçimsel dayanak kurulmadan önce) ve **dayanaklı-biçimsel CVE**
(kurulduktan sonra). Bildirilmiş bir `FormalAnchoring`
(`core/architecture/types.vr::FormalAnchoring`) olmaksızın
CHL dışı bir temel (`CustomFoundation`) altındaki bir `[T]`
Teorem cog'u
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
hatasını tetikler (katı kipte `Error`, aksi durumda `Warning`;
`crates/verum_kernel/src/arch_anti_pattern.rs` içindeki
`check_anchoring_overextension` yüklemi): artefakt,
sağlamadığı CHL semantiğini sessizce devralır.

Biçimsel dayanak, CVE'nin yalnızca CHL'nin doğrudan
türetilebildiği yerlerde uygulandığını **öne sürmez**. CVE
ilkesi, bir alanda tam biçimsel dayanak kurulmasından **önce**
ve **sonra** uygulanır. *Önce* — alana özgü C/V/E ölçütlerine
sahip yöntemsel bir disiplin olarak. *Sonra* — kategori
matematiğindeki Yoneda değişmezliğine benzer araç zinciri
değişmezliği güvenceleriyle birlikte, üçlü kapanım hakkında
biçimsel bir teorem olarak. İki rejimi ayırt etmek esastır:
CHL paradigması, karşılık gelen biçimselleştirmenin henüz
kurulmadığı alanlara genelleştirilmemelidir.

### 4.3 Bildirilen Purpose üzerinden denetim sonlandırma {#purpose-disclosure}

Safdil bir CVE denetiminin yerleşik bir sonlandırma ölçütü
yoktur: her inceleme bir iyileştirme ortaya çıkarabilir ve
denetim sonsuz bir cilalamaya sürüklenir. Karar kuralı
(tamamla / düşür / sil; bkz.
[seven-configurations §10](./seven-configurations.md#deciding-rule)),
*kusurlu bir artefaktla ne yapılacağını* yanıtlar ama *denetimin
ne zaman tamamlandığını* yanıtlamaz. Açık bir sonlandırma
ölçütü olmadan denetim sonsuza dek döner — her inceleme bir
iyileştirme bulur, artefakt "gelişir" fakat hiçbir zaman olgun
olarak kapanmaz ve denetim kaynakları bitimsiz cilalamada
tükenir. Bu bir tür sessiz çürümedir: denetim çalışıyor gibi
görünür ama asla sonlanmaz.

Denetim, her artefaktın **bildirilen amacına** (purpose) göre
kapanır: üç eksenin her biri üzerinde açık eşiklerle birlikte,
artefaktın inşa edildiği rol. Bildirim çalışma başlamadan
**önce** sabitlenir:

- **C ekseninin hangi düzeyinin** yeterli olduğu (tam yapıcı
  tanık / tiplenmiş parametrelerle inşa şeması / sınırlı bir
  alanda referans gerçekleme);
- **V ekseninin hangi derinliğinin** gerektiği (tam biçimsel
  doğrulama / tür denetimi artı belirtilmiş kapsama sahip test
  kümesi / adlandırılmış bir sertifikasyondan geçiş);
- **E ekseninin hangi biçimine** ulaşılması gerektiği
  (bildirilen sınıftaki herhangi bir ortamda konuşlandırma için
  yapısal hazırlık / tek bir belirli ortamda hazırlık / tek
  bir kategoride funktoriyel temsil).

`core/architecture/types.vr` içindeki Verum tarafı `Purpose`
kayıt türü ve eşik numaralandırmaları (`CveThresholdK`,
`CveThresholdV`, `CveThresholdE`; `crates/verum_kernel/src/arch.rs`
içinde yansıtılır) eksen başına düzeyleri sıralar:

```verum
public type Purpose is {
    role: Text,
    k_min: CveThresholdK,  // FullWitness | TypedSchema | ReferenceImplBounded
    v_min: CveThresholdV,  // FullFormalProof | TypecheckPlusTests | NamedCertification
    e_min: CveThresholdE,  // StructurallyReady | DeployedInOneEnv | FunctorialOnly
};
```

Yapılandırma eşikleri karşıladığında denetim kapanır — **başka
hiçbir eylem yapılmaz**, artefakt bildirilen rolü için sağlamdır.
Bildirilen bir amaç olmadan, herhangi bir `strict: true` cog
üzerinde [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
(`crates/verum_kernel/src/arch_anti_pattern.rs` içindeki
`check_boundless_audit` yüklemi) `Error` ciddiyetinde tetiklenir:
denetim, sonlanan bir yordam yerine bitimsiz bir eleştiriye
dönüşür.

Bildirilen amaç üzerinden sonlandırma, titizlikten verilen bir
ödün değildir — Turing-tam sistemler için Rice teoreminin ve
eğitilmiş modeller için yüksek boyutlu ağırlıkların doğal
opaklığının yasakladığı **amaçlı denetim** ile **sonsuz
cilalama** arasındaki taşıyıcı ayrımdır.

#### Her denetim turunun dört işlevi {#four-functions-of-every-audit-round}

Her tam denetim turu işlevsel olarak birbirinden ayrı dört
işlev yürütür:

1. **Ayırt etme** — artefaktın hangi eksende kapalı olduğunu ve
   hangisinde olmadığını belirleme.
2. **Hedef yönlendirme** — gözlemlenen yapılandırmayı
   bildirilen eşiklerle karşılaştırma.
3. **Çevirme** — gözlemlenen kusurları üç karar eyleminden
   birine dönüştürme:
   [tamamla, düşür, sil](./seven-configurations.md#deciding-rule).
4. **Sonlandırma** — karşılaştırmaya dayanarak "denetim
   tamamlandı" ya da "bir tur daha gerekli" kararını verme.

İlk üçü her turda çalışır; dördüncüsü bir sonraki turun olup
olmayacağını belirler. Açık bir sonlandırma işlevi olmadan ilk
üçü boşa döner. "Tamamlandı" veya "tamamlanmadı, şu eylem
gereklidir" sonucuna ulaşmayan bir CVE denetimi, bir denetim
değil **bitimsiz eleştiridir**.

#### Dördüncü çözüm — değiştirmeden koru {#the-fourth-resolution-preserve-unchanged}

Karar kuralı ([seven-configurations](./seven-configurations.md#deciding-rule)
sayfasında yansıtılır), yapılandırma bildirilen eşiklere
**ulaşamadığında** üç eylemi uygular. Yapılandırma eşiklere
**ulaştığında** ise üç eylemden hiçbiri uygulanmaz: artefakt
mevcut biçimiyle korunur ve denetim kapanır. Bu dördüncü
çözüm — **değişiklik yapmadan koruma** — başarılı bir
denetimin olağan sonucudur; ayrı bir eylem olarak listelenmez
çünkü dördüncü bir alternatif değil, üç eylemin *uygulanmamasıdır*.

### 4.4 Araç evrimi altında kararlılık {#tool-stability}

CVE, birbiriyle örtüşen üç güvence sayesinde kuşaklar boyu
araç zinciri değişiminden sağ çıkar:

1. **Eksen başına araç-değişmezliği.**
   - **C ekseni** belirli bir yapıcı paradigmaya bağlı değildir.
     BHK, Martin-Löf tür kuramı, kübik tür kuramı, gelecekteki
     herhangi bir yapıcı paradigma — hepsi açık bir yapıcı
     tanık gereksinimini sağlar.
   - **V ekseni** belirli bir doğrulama sistemine bağlı değildir.
     Lean, Coq, Agda, Isabelle, test çerçeveleri, sertifikasyon
     yordamları veya bunların ardılları mekanik denetlenebilirlik
     sunar.
   - **E ekseni** belirli bir hesaplama modeline bağlı değildir.
     Turing makinesi, lambda hesabı, monadik olarak
     yapılandırılmış programlar, homotopik hesaplama, sinir
     mimarileri, konuşlandırılabilir protokoller, yasalar —
     her biri kendi alanında yürütülebilir bir temsil sağlar.

   Araç zinciri değiştiğinde CVE yeni araçlara **yeniden
   dayanır**. Mimari ilke belirli gerçeklemelere bağlı
   değildir.

2. **Evrensel tanımların Yoneda değişmezliği.** Evrensel
   özellikler aracılığıyla tanımlanan kavramlar kategoriler
   arasında kanonik olarak taşınır — bu ikinci güvencedir.
   Kategorik aygıtı yeniden adlandırmak, evrensel
   nitelemelerin anlamını kaybettirmez.

3. **Katmanlandırma meta-sigortası.** CVE-L1 (meta-dil)
   düzeyinde, ilkel özyinelemeli aritmetiği kodlayabilecek kadar
   zengin her biçimsel sistem uzayı biçimselleştirme gücüne göre
   katmanlara ayrılır: etkili sistemler, yeterli tamlığa sahip
   temeller, sınıflandırıcılar, maksimal sınıflandırıcılar ve
   varsayımsal bir mutlak sınıf. Mevcut olanaksızlık teoremleri
   (Gödel, Tarski, Lawvere ve bunların genelleştirmeleri) şunu
   gösterir: üstteki mutlak sınıf boştur. Bu katman değişmezliği,
   somut biçimciliklerdeki değişimlerden sağ çıkar — yalnızca
   bir katmanın içindeki sistem değişir.

Bu üç güvencenin bileşik etkisi, CVE kapalı inşa edilen bir
kümenin içerik kaybı olmadan kuşaklar boyu araç zinciri
değişiminden sağ çıkmasıdır. CVE kapalı inşa **edilmeyen** bir
küme araçsal evrimden sağ çıkmaz; CVE kapalı inşa edilen
çıkar. CVE'yi bir mimari ilke olarak seçmenin taşıyıcı nedeni
budur.

## 5. CVE ve yedi katman {#5-cve-and-the-seven-layers}

CVE katmanlıdır. Aynı üç soru *nesne* düzeyinde sorulduğunda,
*meta* düzeyinde veya *meta-meta* düzeyinde sorulduğundan farklı
yanıtlar verir. Verum yedi katmanlı bir katmanlandırma kullanır:

| Katman | Konu | Örnek sorucu |
|---|---|---|
| **L0** | Nesne — kod, değer, teorem ifadesi | "`add(2, 3) = 5` C-V-E mi?" |
| **L1** | Kanıt — kanıt terimi veya sertifika | "`add(2, 3) = 5` kanıtı C-V-E mi?" |
| **L2** | Kanıt yöntemi — taktik / strateji / doğrulama motoru | "Kullanılan *taktik* C-V-E mi?" |
| **L3** | Kanıt yönteminin temeli — meta-kuram | "ZFC + 2-inacc C-V-E mi?" |
| **L4** | Kanıtı taşıyan mimari biçim | "Cog'un `Shape`'i C-V-E mi?" |
| **L5** | Kanıtın bir okuyucuya aktarılması | "Denetim raporu C-V-E mi?" |
| **L6** | Çerçevenin kendisi — CVE'ye uygulanan CVE | "CVE'nin kendisi C-V-E mi?" |

Her denetim kapısı belirli bir katmanı hedefler ve
`verum audit --bundle` komutu güncel kapı yürütme sonuçlarını
yeni bir çalıştırma kimliği altında kaydeder
(`l4_load_bearing: false`, `proof_status: "no_bound_proof_evidence"`).
Belirli bir katmandaki bir yükümlülüğü yerine getirmek, bunu bir
paket özetinden çıkarsamak yerine o katman için tam kanıtı
gerektirir.

Tam tartışma [Yedi katman](./seven-layers.md) sayfasındadır.
**L6 kayıt yasaklarının** — L6'nın yasakladığı belirli
felsefi-karşıtı tuzakların — eşlik eden tartışması
[İfade hijyeni](./articulation-hygiene.md) sayfasındadır.

## 6. Kod incelemesinde bu neden önemlidir {#6-why-this-matters-in-code-review}

Bir PR incelediğinizi varsayalım. PR,
`Lifecycle.Hypothesis(ConfidenceLevel.High)` olarak işaretlenmiş
bir modülü çağıran bir işlev ekliyor. İnceleyen kişi üç CVE
sorusunu sorar:

- C: Hipotezin bir yapıcısı var mı? — genellikle hayır, onu
  hipotez yapan da budur.
- V: Bir denetim var mı? — genellikle hayır.
- E: Yürütülüyor mu? — genellikle hayır.

Dolayısıyla PR, işlev türünün en azından `[C]` olduğunu iddia
ettiği bir bağlamdan `[H]`'ye atıf yapmaktadır. ATS-V'nin
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
denetimi bu örüntüyü statik olarak tanır ve derlemeyi
reddeder. İnceleyenin yaşam döngüsü kısmi sıralamasında
`Hypothesis`'in `Conditional`'ın altında olduğunu *hatırlaması*
gerekmez; mimari aşama bunu kendiliğinden halleder.

CVE'nin pratik getirisi budur: daha önce sözlü ekip bilgisi
gerektiren her kod inceleme sorusu, tek bir kanonik ada sahip
kararlı bir RFC tanısına dönüşür.

## 7. CVE Verum'a özgü değildir {#7-cve-is-not-verum-specific}

Üç eksen C / V / E bir *meta-disiplindir*. Şunlara uygulanır:

- **Matematik** — klasik bir teoremin yapıcı kanıtı
  C-pozitiftir; yapıcı olmayan bir varlık kanıtı C-yoktur.
- **Yazılım mühendisliği** — bir "TODO" yorumu C-yok / V-yok /
  E-yoktur (kanonik `[I]`); 1000 rastgele girdiden geçen bir
  özellik testi C-kısmi / V-kısmi / E-pozitiftir.
- **Belgelendirme** — dış bir alıntıyla desteklenen kabul
  edilmiş bir postulat C-mevcut / V-dış / E-mevcuttur (kanonik
  `[P]`).
- **Mimari tasarım** — elle çizilmiş bir diyagram C-kısmi /
  V-yok / E-yoktur; bir ATS-V `Shape` ek açıklaması C-pozitif /
  V-pozitif (mimari denetleyici karar yordamıdır) /
  E-önemsizdir (tanımlar yürütülmez).

Verum'un katkısı çerçeve değildir — çerçeve Verum'dan daha
eskidir — çerçevenin *mekanikleştirilmesidir*: her artefaktın
CVE durumu derleyici tarafından hesaplanır, araçlar tarafından
yüzeye çıkarılır ve mimari denetimlerde taşıyıcı rol oynar.

### 7.1 Soy sınırı {#lineage-boundary}

Verum'un CVE'si, **Batı matematik-mühendislik geleneğinin**
temeller ve sistem tasarımı alanındaki beş biçimsel çizgisini
devralır — CHL'nin (bkz. yukarıdaki §4.2) en gelişkin olduğu ve
mühendislik disiplinlerinin açık sözleşmeli tasarımla
uluslararası standartlar düzeyine ulaştığı çizgi.

| Soy | Kapsanan eksen | Katkı |
|---|---|---|
| **Hilbert programı** | V | matematiğin sonlu bir biçimsel kural kümesine indirgenerek tam doğrulanabilirliğini gerektirdi; Gödel'in eksiklik teoremiyle sarsıldı, ancak yöntemsel katkısı — açık doğrulama — her olgun biçimsel sistemin standardı oldu |
| **Brouwer–Bishop yapıcılığı** | C | her varlık iddiası için yapıcı tanıklar gerektirdi; CVE yapıcı tanıklığın önceliğini devralır ancak onu münhasır olarak şart koşmaz (klasik adımlar açık durum işaretlemesi altında kabul edilebilir) |
| **Curry–Howard karşılığı** | C ↔ V | iki eksenli kapanımın ilk sistematik örneği; bağımlı-tipli sistemlerin (Idris, Lean 4, Agda) temeli |
| **Lawvere kategorik semantiği** | V ↔ E | ikinci köprü: her mantıksal sistemin kategorik bir semantiği vardır; yürütülebilir temsil için kategorik aygıtın sistematik kullanımı |
| **Tek-değerli temeller (Voevodsky)** | C ↔ V ↔ E | homotopi tür kuramında ilk sistematik üçlü kapanım; tek-değerlilik aksiyomu tek-değerli bağlamda üç kaydın yapısal uyumluluğunu güvence altına alır |

CVE ayrıca mühendislik programlarını da devralır: **Hoare**
(biçimsel program semantiği, sözleşmeler, değişmezler —
yazılımda C ve V); **Alexander'ın örüntü dili** (mimaride her
üç eksenin ön-biçimsel gerçekleşimi); **sistem mühendisliği**
(ISO/IEC/IEEE 15288, V-modeli, sözleşme tabanlı tasarım — büyük
sistemler düzeyinde üç eksen); **kriptografik güvenlik kanıtları**
(saldırgan modeli, biçimsel kanıt, gerçekleme denetimi —
kriptografide üç eksen). CVE tüm bu programların sistematik
genelleştirilmesidir — bir doktrin ya da felsefi bir tutum değil,
biçimsel ve mühendislik disiplinlerinin en iyi pratiklerini
devralan bir yasadır.

Batı matematik-mühendislik soyunun seçimi **tarafsız değildir**:
bu, CHL'nin modern biçimde kristalleştiği ve mühendislik
disiplinlerinin açık sözleşmeli tasarımla uluslararası
standartlar düzeyine ulaştığı çizgidir. Bu soy bir tercih değil,
*mevcut biçimsel hazırlığın bir saptamasıdır*.

Diğer kültürel-biçimsel bağlamlarda da sıkı bilgi çalışmasının
paralel gelenekleri vardır ve açık yönler olarak kalmaktadır:

- **Klasik Hint mantığı (Nyāya)** — beş üyeli kıyas yoluyla
  biçimsel çıkarım kuramı, akıl yürütme hatalarının sistematik
  tipolojisi, *pramāṇa*'lar (geçerli bilginin ölçütleri).
- **Ortaçağ İslam metodolojisi (kelâm, usûl-i fıkıh)** —
  sistematik temeller çalışması, kaynaklar hiyerarşisi,
  emsalleri uzlaştırmak için biçimselleştirilmiş yordam; yedi
  sembol şemasıyla paralellik gösteren olgun durum taksonomisi.
- **Çin hukuk kodifikasyonu** — açık uygulama yordamı, emsal
  disiplini ve bütünleşik meta-idari protokollerle Tang/Song/Ming/Qing
  sistemik yasaları.
- **Budist kavramsal çözümleme** — biçimsel çürütme yordamı
  olarak Mādhyamika tetralemması, abhidharma dharma taksonomisi,
  Dignāga–Dharmakīrti epistemolojisi.
- **Antik ve Helenistik kıyas mantığı** — Arapça ve Latince
  yorumcular aracılığıyla aktarılan Peripatetik / Stoacı mantık;
  kısmen Batı çizgisine emilmiş ve kısmen paralel bir soy olarak
  korunmuştur.

Bu gelenekler temel dayanaklar olarak **gösterilmez** çünkü
K/V/E eksenleriyle biçimsel karşılıkları bu belgelendirmede
henüz tamamlanmamış bağımsız sistematik çalışma gerektirir. Bu
tür karşılıklar kurmak açık bir araştırma yönüdür; CVE Batı'ya
özgülük iddia etmez ve (§4.2 uyarınca) paralel dayanaklar
biçimselleştirmeleri olgunlaştıkça memnuniyetle karşılanır.

## 8. CVE ile sınıflandırılmış bir kod tabanı nasıl okunur {#8-how-to-read-a-cve-classified-codebase}

Her Verum cog'u `Shape.lifecycle` alanını
[yedi kanonik simgeden](./seven-symbols.md) biri olarak
bildirir. `@arch_module(lifecycle: …)` ek açıklamasına bir
bakış, cog'un tek bir katmandaki (L4 — mimari biçim) CVE
durumunu gösterir. Yedi katmanlı tam resmi elde etmek için her
yükümlülüğü ve kanıtını inceleyin. `verum audit --bundle` komutu
yapılandırılmış kapıları çalıştırır ve güncel yürütme
sonuçlarını kaydeder. Yedi katmanlı bir kanıt kurmaz:
`l4_load_bearing` yanlıştır (false) ve eski kapı-başına
dosyalar bağlı kanıt olarak içe aktarılmaz. Bkz.
[denetim protokolü](../audit-protocol.md) ve
[yerel yeniden oynatma](../../tooling/native-proof-replay.md).

## 9. Üç cümlede CVE {#9-cve-in-three-sentences}

Bu sayfa çok uzunsa, özü şudur:

> Bir iddia, **yapıcı** olduğu (birisi bir tanık üretebildiği),
> **doğrulanabilir** olduğu (bir yordam tanığa karar verdiği)
> ve **yürütülebilir** olduğu (tanık çalıştırılabilir koda
> indirgendiği) ölçüde gerçektir. Her Verum artefaktı, bir simge
> olarak yüzeye çıkarılan ve mimari denetimler boyunca
> uygulanan yedi kanonik CVE durumundan birini taşır. CVE
> çerçevesi özyinelemeli olarak kendine uygulanır — kendisi
> tarafından sınıflandırılmaktan sağ çıkar; bu da onu bir
> uzlaşımdan ziyade bir temel olarak uygun kılan özelliktir.

Teknik mekanikler için bkz.
[üç eksen](./three-axes.md), [yedi yapılandırma](./seven-configurations.md),
[yedi sembol](./seven-symbols.md), [yedi katman](./seven-layers.md),
[ifade hijyeni](./articulation-hygiene.md). CVE'nin ATS-V'nin
`Lifecycle` ilkel yapısına nasıl bağlandığı için bkz.
[primitives/lifecycle](../primitives/lifecycle.md).
