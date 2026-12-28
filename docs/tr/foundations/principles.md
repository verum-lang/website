---
sidebar_position: 1
title: Mühendislik İlkeleri
description: "Verum'daki her kararı şekillendiren mühendislik ilkeleri — kullandığın kadar öde, anlamsal dürüstlük, üç eksenli kapanış, gizli çalışma zamanı olmaması ve tek bir kaynağın mikrodenetleyici belleniminden doğrulanmış teorem derlemelerine kadar uzanmasını sağlayan ilkeler."
locale: "tr"
canonicalId: "foundations/principles"
canonicalSha256: "5224eada0cdd48b2"
slug: "/tr/docs/foundations/principles"
---

# Mühendislik İlkeleri {#engineering-principles}

Verum, azami ifade gücüne sahip, çok amaçlı bir sistem dilidir.
İlkeleri, bir sınır çizen ve dilbilgisinde, tür sisteminde, bellek
modelinde, çalışma zamanında ve araç zincirinde somut bir sonucu olan
**kısıtlamalar** — mühendislik yasaları — olarak ifade edilir.
Bunların hiçbiri biçimsel bir tercih değildir. Her biri dilin gömülü
bellenimden uygulama koduna, doğruluk mühendisliğinden saf matematiğe
kadar — hepsi aynı kaynaktan — ölçeklenmesini sağlayan şeydir.

İlkeler birleşir. Bunlardan herhangi birini çıkarmak dili değiştirir;
herhangi birini zayıflatmak hedef kitleyi kaydırır. Burada, bir
okuyucunun kod yazarken onlarla karşılaştığı sırayla sunulmaktadırlar.

## Hızlı başlangıç {#quick-start}

Verum'un temel ilkelerini — anlamsal türler, iyileştirme değişmezleri ve sihirsiz ödünç alma — yan yana koyan küçük bir modülü çalıştırın:

```verum
/// Semantic types (`List`, `Text`), refinement invariants, and explicit borrowing together.
type Port is Int{>= 1 && <= 65535};

type ServiceSpec is {
    name: Text,
    port: Port,
    tags: List<Text>,
};

fn format_spec(spec: &ServiceSpec) -> Text {
    f"{spec.name}:{spec.port} ({spec.tags.len()} tags)"
}

fn main() {
    let spec = ServiceSpec {
        name: "ledger",
        port: 9090,
        tags: ["core", "verified"],
    };
    let summary = format_spec(&spec);
    assert_eq(summary, "ledger:9090 (2 tags)");
    print(summary);
}
```

## 1. Yalnızca kullandığınız kadar ödeyin {#1-pay-only-for-what-you-use}

Bir sistem dilinin belirleyici maliyet disiplini şudur: *bunu
kullanmadığımda bu yapının maliyeti nedir?* Verum'un yanıtı **her
katmanda, tasarım gereği sıfırdır**.

- Ek açıklamasız bir fonksiyon, eşdeğer C / Rust / Zig fonksiyonunun
  çalıştıracağı makine kodunun aynısını çalıştırır. Gizli çalışma
  zamanı denetimi, gölge tahsis, örtük istisna mekanizması veya çöp
  toplayıcı duraklaması yoktur.
- Bir iyileştirme türü derleme zamanı yükümlülüğüne derlenir ve çalışma
  zamanında silinir. Çalışma zamanı altta yatan yalın türü görür.
- Bir yetki bildirimi tür denetleyicisi disiplinine derlenir ve çalışma
  zamanında silinir. Siz açıkça seçmedikçe ikili dosya hiçbir mimari
  üst veri taşımaz.
- Bir `using [Logger]` yan tümcesi derleme zamanı bağımlılık enjeksiyonu
  (DI) tür denetimiyle çözümlenir; çalışma zamanı maliyeti nanosaniyeler
  mertebesinde tek bir sağlayıcı aramasıdır.
- Bir kanıt sertifikası derleme zamanı yapıtıdır; çalışma zamanı onu
  hiç görmez. `@verify(formal)` düzeyinden `@verify(certified)`
  düzeyine yükseltmek ikili dosyanın değil, derlemenin maliyetini
  değiştirir.

Bu disiplin **gömülü kullanım için yük taşıyıcıdır**. Verum ile
derlenen bir mikrodenetleyici ikili dosyası, geliştiricinin yazmadığı
hiçbir çalışma zamanını taşımaz. Bağımsız (freestanding) / `no_std`
derlemeleri (hedef profil yapılandırması ve `@cfg(feature = "no_std")`
veya `core/` içinde `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")`
ile seçilir) konak çalışma zamanını soyar; geriye yalnızca geliştiricinin
içe aktardıkları kalır. Aynı
disiplin yukarı doğru da ölçeklenir: `@verify(formal)` düzeyinde
derlenen uzun ömürlü bir uygulama, boyut ve biçim bakımından
`@verify(runtime)` düzeyinde derlenen aynı uygulamadan ayırt
edilemez bir ikili dosya üretir — doğrulama işi derleme zamanında
gerçekleşmiş ve silinmiştir.

**Karşıt kalıp:** "Varsayılan olarak güvenli" bir özelliğin içine
çalışma zamanı maliyeti sızdıran diller. Maliyeti ikili dosya
çalıştığında ortaya çıkan "ücretsiz" bir özellik ücretsiz değildir.
Verum, açıkça çağrılmadıkça sıfır maliyetli olduğu gösterilemeyen
özellikleri reddeder.

**Sonuç:** Verum'un üç referans katmanı, doğrulama merdiveni, tür
olarak mimari ek açıklama yüzeyi ve bağlam sistemi, kullanılmayan
düzeylerin hiçbir maliyeti olmayacak şekilde açıkça tasarlanmıştır.
Derleyici, çalışma zamanı maliyeti kullanım noktasına göre denetlenemeyen
bir özelliği kabul edemez.

## 2. Anlamsal dürüstlük {#2-semantic-honesty}

Tür adları **gerçeklemeyi** değil, **anlamı** tanımlar. Bir liste
`List`'tir. Metin `Text`'tir. Bir eşleme `Map`'tir. Yığında tahsis
edilmiş bir değer `Heap`'tir. Referans sayımlı paylaşılan bir değer
`Shared`'dır. Bu adların hiçbiri gerçekleme stratejisini sızdırmaz.

Bu disiplin derine işler:

- `List<T>` bir listedir — çağıranlar sabit bir depolama yerleşimine
  değil, sıralı indeksleme ve yineleme anlambilimine dayanır.
- `Map<K, V>` bir eşlemedir — karma veya ağaç tabanlı arka uç
  stratejileri aynı genel yüzeyin arkasında kalır.
- `Heap<T>`, "bu değer yığında (heap) yaşar" demektir. Eniyileyici
  (optimiser) yığın tahsisinin gereksiz olduğunu kanıtlayabilirse onu
  ortadan kaldırır.
- `Shared<T>`, "bu değer paylaşılan sahipliğe sahiptir" demektir.
  Referans sayımı mekaniği kullanıcının söz dağarcığının parçası
  değildir.

**Karşıt kalıp:** `Vec` (vektör — belirli bir gerçekleme tercihi).
`String` (belirli bir UTF-8 bayt tamponu). `HashMap` (belirli bir karma
stratejisi). `Box` (gömülü tek-tahsis kalıplarına veya arena tabanlı
bağlamlara genellenemeyen, yığın tahsisine özgü bir ad).

**Sonuç:** Verum'un standart kütüphanesi gerçekleme açısından
*değiştirilebilir* niteliktedir. Yığın tahsisinin yasak olduğu bir hedef
arena destekli bir `List` sağlayabilir ve kullanıcının kodu değişmez.
Karma eşlemelerin çok maliyetli olduğu bir hedef kaynak değişikliği
olmadan B-ağacı destekli bir `Map` sağlayabilir.
`core.collections.{List, Map}` ve `core.text.Text` modüllerini içe
aktaran (veya `core.prelude` içindeki yeniden dışa aktarımları
kullanan) bir kullanıcı, standart kütüphanenin desteklediği her hedefte
çalışan kod yazar.

## 3. Üç eksenli kapanış — C / V / E {#3-three-axis-closure-c-v-e}

Yapmaya değer her iddia hakkında şu üç soruyu sormaya değer:

- **Yapıcı (C) — bir tanık var mı?** Birisi size iddia edilen şeyin
  bir örneğini (bir değer, bir kanıt terimi, türün bir sakini) verebilir
  mi?
- **Doğrulanabilir (V) — bir denetim var mı?** Aday bir tanık
  verildiğinde, iddiayı sağlayıp sağlamadığına karar veren etkili bir
  yordam var mı?
- **Çalıştırılabilir (E) — çalışıyor mu?** Tanık bir hedef makinede
  çalıştırılabilir koda indirgeniyor mu?

Bu üç eksen *bağımsızdır*. Farklı bileşimler niteliksel olarak farklı
durumlar üretir. Verum'un yaşam döngüsü taksonomisi, her yapıtı yedi
kanonik epistemik simgeye — Teorem (`[T]`), Tanım (`[D]`), Koşullu
(`[C]`), Postulat (`[P]`), Hipotez (`[H]`), Yorumlama (`[I]`) ve Geri
Çekilmiş (`[✗]`) — sınıflandırmak için bu üç ekseni kullanır; bunlar
`core.architecture.types.Lifecycle` içinde eski planlama ve kullanımdan
kaldırma varyantlarıyla (`Plan` ve `Obsolete`) birlikte temsil edilir.
Durum, yapıtın dışarıdan gözlemlenebilir arayüzünün bir parçasıdır,
denetim kapıları ve tür sistemi üzerinden yüzeye çıkarılır ve asla bir
yoruma indirgenmez.

Her iddianın **işlemsel yaşam döngüsü** budur:

```text
Hipotez → Postulat / Koşullu → Teorem
  [H]        [P]   /   [C]       [T]
```

Bir `[T]` Teorem bir `[H]` Hipoteze dayanamaz. Derleyici atıf çizgesini
dolaşır ve gerilemeleri reddeder. Bir durumu yükseltmek açık bir
mühendislik eylemidir.

Üç eksenli disiplin Verum'a özgü *değildir*. Şu alanları düzenleyen
evrensel bir kalıptır:

- Matematik (yapıcı bir kanıt C-pozitiftir; yapıcı olmayan bir varlık
  kanıtı C-yoktur).
- Yazılım mühendisliği (bir TODO yorumu C-yoktur; örneklenen girdileri
  çalıştıran bir özellik testi C-kısmi / V-kısmi / E-pozitiftir).
- Belgelendirme (harici bir kaynağa yapılan atıf C-harici / V-harici /
  E-önemsizdir).
- Mimari (elle çizilmiş bir diyagram C-kısmi / V-yok / E-yoktur;
  türlendirilmiş bir `@arch_module(...)` ek açıklaması C-pozitif /
  V-pozitif / E-önemsizdir).

Verum'un katkısı disiplinin *mekanikleştirilmesidir*: her yapıtın
C/V/E durumu derleyici tarafından hesaplanır, araçlar tarafından
yüzeye çıkarılır ve denetim kapılarında yük taşıyıcıdır. **Bkz.
[Tür Olarak Mimari → CVE genel bakışı](/tr/docs/architecture-types/cve).**

## 4. Doğrulama bir spektrumdur {#4-verification-is-a-spectrum}

Her yerde kanıt talep eden bir dil kendini sistem mühendisliği
alanının dışına fiyatlar. Hiçbir yerde kanıt kabul etmeyen bir dil ise
kendini güvenlik kritik alanın dışına fiyatlar. Verum her iki ucu ve
aradaki her düzeyi kabul eder; her katmanın gücü karşılaştırılabilir
olsun diye kesin olarak monoton bir sıra sayısıyla (ordinal) indekslenir.

Doğrulama merdiveni çalışma zamanı savlarından (`runtime`) ve statik
tür düzeyi denetimlerden (`static`) başlayarak otomatik biçimsel
doğrulamadan (`fast`, `formal`, `thorough`, `reliable`,
`complexity_typed`), kullanıcı tarafından sağlanan taktikler ve
çekirdek denetimli kanıtlardan (`proof`), sertifika dışa aktarımıyla
çapraz doğrulanmış çoklu arka uç mutabakatından (`certified`), çift
yönlü köprüler altında işlemsel tutarlılıktan (`coherent`,
`coherent_static`, `coherent_runtime`) ve program sentezinden
(`synthesize`) geçer. Her katman, her daha zayıf katmandan **en az onun
kadar güçlüdür** — bir fonksiyonu yükseltmek asla bir garantiyi
zayıflatmaz.

Bu disiplin fonksiyon başına, modül başına veya proje başınadır. Bir
prototip `runtime` ile başlar. Birleştirilmiş bir özellik `static` veya
`formal` düzeyine tırmanır. Güvenlik kritik bir fonksiyon `certified`
düzeyine tırmanır. Projenin doğruluk hikâyesinde merkezi olan bir teorem
`proof` veya `coherent` düzeyine tırmanır. Her yükseltme tek bir öznitelik
değişikliğidir; fonksiyon gövdesi yerinden kıpırdamaz.

**Karşıt kalıp:** "Doğrulanmış" veya "doğrulanmamış" ikili ayrımı.
Doğrulama dilin merkezi kullanım senaryosu olduğu için "doğrulanmış
kipte derlenmeyen" bir fonksiyon. Verum'da doğrulanmış kip yoktur —
doğrulama çağrı noktası başına isteğe bağlıdır ve sıradan kod, talep
etmedikçe hiçbir biçimsel doğrulama maliyeti ödemez.

**Sonuç:** Verum bir mikrodenetleyici önyükleyicisi (sıfır biçimsel
doğrulama), bir ağ işleyicisi (ayrıştırıcıda iyileştirme türleri),
kriptografik ilkeller (sabit zamanlı özelliklerde `@verify(formal)`),
bir ödeme defteri (çift kayıt değişmezinde `@verify(certified)`) ve
bir araştırma teorem derlemi (tüm modül boyunca `@verify(proof)`) için
— *aynı projede* — gerçekleme dili olarak rahattır. **Bkz.
[Doğrulama → kademeli doğrulama](/tr/docs/verification/gradual-verification).**

## 5. Gizli durum yok, gizli bağımlılık yok {#5-no-hidden-state-no-hidden-dependencies}

Her bağımlılık **açıktır**. Bir `Database` gerektiren bir fonksiyon
`using [Database]` bildirir. Bir `Logger` gerektiren bir fonksiyon
`using [Logger]` bildirir. Geçerli zamana ihtiyaç duyan bir fonksiyon
`using [Clock]` bildirir. Çağıranlar `provide` deyimleriyle
(`provide Database = prod;` veya `provide Logger = sink in { ... }`
gibi) eşleşen sağlayıcıları sunar; hiçbir şey örtük olarak enjekte
edilmez.

Aynı `using [...]` dilbilgisi hem **çalışma zamanı DI** hem de
**derleme zamanı meta** mekanizmasını yürütür:

- Çalışma zamanı (`core.context.standard`): `Database`, `Logger`,
  `Clock`, `FileSystem`, `Config`, `Metrics`, `Auth`, `Cache`,
  `Tracer` — sağlayıcılar `provide` ile açıkça bağlanır.
- Derleme zamanı (`core.meta.contexts`): `TypeInfo`, `AstAccess`,
  `CodeSearch`, `Schema`, `DepGraph`, `Hygiene`, `BuildAssets`,
  `CompileDiag`, `StageInfo` — metaprogramlama çağrı noktasında
  bildirilen derleyici tarafından sağlanan yetkiler.

Tek arama disiplini, tek maliyet modeli. Çalışma zamanı maliyeti bir
sağlayıcı aramasıdır (nanosaniyeler); derleme zamanı maliyeti sıfırdır.
İş parçacığı yerel değişkenler (thread-locals), ortamsal durum, küresel
tekiller (singletons) veya standart kütüphane tarafından örtük olarak
okunan ortam değişkenleri yoktur.

**Karşıt kalıp:** Gizli küreseller (bir günlükçünün içinde "`LOG_LEVEL`
ayarlıysa..." denetimi), maymun-yamalı standart kütüphane (sistem
saatini sessizce yeniden yazan bir test), örtük istisnalar (fırlatma
yapmak bildirimi değiştirmeden fonksiyonun imzasını değiştirir). Verum
bunların her birini reddeder — bir fonksiyonun sahip olduğu her
hesaplama özelliği derleme zamanında izlenir ve her bağımlılık
imzasının bir parçasıdır.

**Sonuç:** Yeniden düzenleme mekaniktir. Bir fonksiyonu farklı bir
bağlama taşımak, yeni bağlamın hangi sağlayıcıları sunduğu meselesidir;
fonksiyonun imzası taşınmanın kabul edilebilir olup olmadığını size
söyler. Test etmek mekaniktir: test istediği sağlayıcıları bağlar.
"Test kipi" standart kütüphanesi yoktur — her hedef aynı standart
kütüphaneyle derlenir.

## 6. Mimari bir türdür {#6-architecture-is-a-type}

Mimari niyet — *bu modül ne yapabilir, neye bağımlıdır, hangi
değişmezleri korur, hangi olgunluk aşamasındadır, hangi meta-kuramsal
temele dayanır* — derleyicinin zorladığı türlendirilmiş bir ek
açıklamadır. Sekiz ilkel (Capability, Boundary, Composition,
Lifecycle, Foundation, Tier, Stratum, Shape) söz dağarcığını kapsar;
bir `@arch_module(...)` ek açıklaması bir cog'un tam mimari türünü
taşır.

Yetki yükseltmesi, sınır ihlali, yaşam döngüsü gerilemesi, temel
kayması, katman karıştırma, kayıt düzeyi karıştırma, bileşim birleşme
özelliği kırılması, geçişli atıf gerilemesi — her biri derleme
zamanında üretilen, düzyazı yeniden yazımlarından etkilenmeyen kararlı
bir hata koduna sahip kararlı bir tanılama iletisidir. Tanılama, alt
akış araçlarının tüketebileceği yapılandırılmış bir çıktıdır.

Bu, tek bir gömülü yongada çalışmasını sağlayan disiplini kaybetmeden
Verum'un **federe sistemlere** ölçeklenmesini sağlayan ilkedir. Her biri
kendi sınır değişmezlerine ve yetki yüzeyine sahip bir servisler
federasyonu, derleyicinin proje genelinde doğruladığı bir mimari
türdür. Herhangi bir servisin ek açıklamasındaki bir kayma bir üretim
olayı olarak değil, bir tanılama iletisi olarak yüzeye çıkar.

**Karşıt kalıp:** Diyagramla mimari. Diyagramlar koddan uzaklaşır;
kod doğruluk kaynağıdır ve diyagramlar tarihsel bir durumu belgeler.
Verum, diyagramı türlendirilmiş bir ek açıklamaya dönüştürerek
diyagram-vs-kod boşluğunu kapatır: tek bir doğruluk kaynağı vardır ve
denetlenir.

**Sonuç:** Mimari bir değişikliğin kod incelemesi tek bir ek açıklama
farkının (diff) incelenmesine dönüşür. Çizge yürüyüşünü derleyici
yapar. Denetim günlüğü değişikliği kaydeder. **Bkz.
[Tür Olarak Mimari](/tr/docs/architecture-types).**

## 7. Güvenilir taban tek oturuşta okunabilecek kadar küçüktür {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

Verum'un doğruluk hikâyesi "otomatik doğrulayıcı öyle dedi, bize
güvenin" *değildir*. Güvenilir taban **açık, katmanlı ve
denetlenebilirdir**:

- Elle okunabilir bir Verum kaynaklı önyükleme çekirdeği — kural
  başına bir dosya olarak düzenlenmiş asgari çıkarım kuralları, artı
  destekleyici bağlam, yargı ve sağlamlık iskelesi. Bir gözden geçiren
  bunu harici bağımlılıklar olmadan baştan sona okuyabilir.
- Açık yerine koyma (substitution) ile doğrudan kural eşlemesi yapan
  asgari bir güvenilir-taban kanıt denetleyicisi. Bir gözden geçiren
  bunu da baştan sona okuyabilir.
- Her çekirdek kuralının meta-kuramsal ayak izini ayrıştıran bir
  denetim sicili — hangi küme kuramsal aksiyomlara dayandığı, hangi
  Grothendieck evrenlerini gerektirdiği, hangi harici atıfları kabul
  ettiği.

İkinci bir algoritmik çekirdek — ilkinden yapısal olarak farklı olan
değerlendirme yoluyla normalleştirme (normalisation-by-evaluation) —
paralel olarak çalışır. Diferansiyel test, ikisi herhangi bir sertifika
üzerinde uyuşmadığı anda denetimi başarısız kılar. Mutasyon
bulanıklaştırması (mutation fuzzing), diferansiyel denetimi kanonik
listenin kapsamadığı keyfî biçimli sertifikalara genişletir. Yapay bir
her-zaman-kabul-et canlılık pimi, diferansiyel denetimin boş (vacuous)
kalmasını önler.

Her harici atıf yapılandırılmış bir üçlüyle (çerçeve adı, yardımcı
teorem yolu, atıf dizesi) kaydedilir. Kayıtlı olmayan bir aksiyoma atıf
yapmak derleme hatasıdır. Güven sınırı *sayılabilir* niteliktedir:
`verum audit --framework-axioms` projenin dayandığı her harici
varsayımı listeler.

**Karşıt kalıp:** Tek oturuşta okunamayacak kadar büyük bir güvenilir
taban. Belgelenen ancak sayılmayan bir "LLVM'ye güveniyoruz" sınırı.
Atıfta bulunduğu aksiyomlar standart kütüphane ön sözünün (prelude)
parçası olduğu için görünmez hâle gelen bir kanıt sistemi. Verum
bunların her birini reddeder — güven sınırı gözden geçirenlerin
denetleyebileceği şeydir ve denetim saymayı gerektirir.

**Sonuç:** Yeni bir çerçeve aksiyomu eklemek denetim günlüğünde
görünür olan yük taşıyıcı bir mühendislik kararıdır. Atıfta bulunulan
bir aksiyomu kaldırmak ölçülebilir bir güven-tabanı küçültmesidir.
Borç senediyle-kabul-edilmiş bir kuralı çerçeve-tarafından-boşaltılmış
düzeyine yükseltmek somut, atfedilebilir bir iyileştirmedir. **Bkz.
[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel).**

## 8. Tek kaynak, lehçeler arasında çatallanma yok {#8-single-source-no-fork-between-dialects}

Bir Verum projesinin kaynağı yorumlayıcı, AOT hedefi, GPU hedefi,
gömülü hedef, doğrulama denetimi, kanıt dışa aktarımı ve program
çıkarımı için — hepsi aynı `.vr` dosyalarından — derlenir. "Araştırma
lehçesi"ne karşı "üretim lehçesi", "denetimli kip"e karşı "denetimsiz
kip" veya dilin yarısını devre dışı bırakan "katı kip" yoktur.

Profiller araç zincirinin ne ürettiğini daraltır (gömülü bir profil
yığın ayırıcısı bağımlılığını soyar; bir `no_std` profili standart
kütüphaneyi soyar), ancak kaynak dili değiştirmezler. Masaüstü
profilinde çalışan bir fonksiyon, profil kısıtlı bir özelliğe
bağlı değilse gömülü profilde de özdeş biçimde derlenir.

Aynı disiplin doğrulama düzeyleri için de geçerlidir:
`@verify(runtime)` ve `@verify(certified)` iki öznitelik değeridir;
fonksiyonun gövdesi özdeştir. Bir doğrulama düzeyini yükseltmek bir
yeniden yazım değil, saf bir öznitelik değişikliğidir.

**Karşıt kalıp:** Doğrulama veya platform hedefi ekseni boyunca
uyumsuz lehçelere çatallanan diller. Gerçekleme dilinin yanında ayrı
bir "belirtim dili" gerektiren diller. Doğrulanmış alt kümenin
gerçekleme dilinden kesin biçimde daha küçük olduğu ve bir fonksiyon
doğrulandığında yeniden gerçeklemeyi zorunlu kılan diller. Verum
bunların her birini reddeder.

**Sonuç:** Bir fonksiyonu "doğrulamasız gönderildi" durumundan "biçimsel
doğrulamayla gönderildi" durumuna yeniden düzenlemek, bir doğrulama
düzeyi yükseltmesi ve muhtemelen bir iyileştirme türü bildiriminden
ibarettir. Fonksiyon gövdesi yerinden kıpırdamaz. Tersi de geçerlidir
— bir fonksiyonu düşürmek (hızlı bir deneye geri çöken bir araştırma
prototipi) tek bir öznitelik değişikliğidir.

## 9. Tasarım gereği denetim dostudur {#9-audit-friendly-by-construction}

Verum'un yaptığı her iddia **mekanik olarak gözlemlenebilir**. Denetim
kapıları, şema sürümü belirlenmiş, bir çekirdek sürümüne sabitlenmiş,
arşivlemeye uygun yapılandırılmış JSON üretir. Projenin güven
duruşunda tam olarak nelerin değiştiğini görmek için sürümler arasında
iki raporu karşılaştırın (diff).

Denetim kategorileri bantlar hâlinde düzenlenir — çekirdek sağlamlığı,
mimari türleme, çerçeve atıfları, eklemleme hijyeni, çapraz biçim
kanıt dışa aktarımı, mekanikleştirme planları, araçlar ve proje
çapında yük taşıyıcı bir karar üreten tek bir paket toplayıcı. Yeşil
bir paket, listelenen *her* iddianın denetim anında mekanik olarak
doğrulandığına dair yapılandırılmış bir taahhüttür.

**Karşıt kalıp:** Hiçbir yapılandırılmış yapıtın desteklemediği "bana
güven, doğrulandı" iddiası. Anlamı hangi CI çalıştırmasından geldiğine
bağlı olan bir durum rozeti. Uyarıların yokluğunun başarı olarak
yorumlandığı bir doğrulama kipi. Verum bunların her birini reddeder —
yeşil bir denetim, kararlı bir şemaya ve farkı alınabilir bir biçime
sahip yapılandırılmış bir yapıttır.

**Sonuç:** Bir projenin doğrulama duruşu bakımı yapılabilir bir
yapıttır. Yeni bir katkıcıyı ekibe katmak, projenin "gerçek" güven
sınırı hakkında kıdemli mühendisleri sorgulamayı değil, denetim
günlüğünü okumayı içerir. Uyum denetimleri otomatik bir
günlük-karşılaştırma işlemine dönüşür. **Bkz. [Tür Olarak Mimari →
denetim protokolü](/tr/docs/architecture-types/audit-protocol).**

## 10. Hakkını verdiği yerde radikal ifade gücü {#10-radical-expressiveness-where-it-earns-its-keep}

Yukarıdaki ilkeler kısıtlamalardır. Madalyonun diğer yüzü — Verum'un
*kabul ettikleri* — "hakkını verdiği yerde ifade gücü" disiplini
etrafında inşa edilmiştir. Dil şunları kabul eder:

- Ayrı bir katman olarak değil, tür sisteminin içinde **iyileştirme
  türleri**. `Int { self > 0 }` bir türdür; üzerindeki fonksiyonlar
  normal tür çıkarımı üzerinden çalışır; doğrulama motoru kullanım
  noktalarında yüklemleri boşaltır; çalışma zamanı iyileştirmeyi hiç
  görmez.
- Σ, Π, özdeşlik türleri ve kübik yollarla **bağımlı türler**.
  Uzunluğu tür düzeyi bir tam sayı olan uzunluk indeksli bir dizi
  `[T; n]` (veya bağımlı bir çift `type SizedVec is n: Int, data: [Int; n];`)
  normal genel çağrı noktalarıyla birleşir. İki değer arasındaki bir yol
  `Path<A>(a, b)`, eşitliklerinin birinci sınıf bir kanıtıdır.
- Tam olarak bir kez veya en fazla bir kez kullanılması gereken
  kaynaklar için **doğrusal ve afin türler**. `@quantity(0)`,
  `@quantity(1)` ve `@quantity(omega)` bağlayıcı öznitelikleri, standart
  tür denetimi disiplininden ayrılmadan `affine` tür bildirimlerinin
  yanında alt-yapısal nicelikleri seçer.
- Dönüştürücü (transducer) tarzı soyutlamalar ve CPS-dönüştürülmüş
  kod için **yüksek dereceli çok biçimlilik** (`fn<R>(...)`).
- Yapısal olarak türlendirilmiş kayıtlar ve dağıtık sistem
  çerçevelerinin kullandığı açık uçlu ileti türleri için **satır çok
  biçimliliği (row polymorphism)**.
- Eşdeğerlik sınıfları, serbest monadlar ve yüksek kategorik yapılar
  hakkında akıl yürütmek için **bölüm tümevarımlı türler (QIT) ve
  yüksek tümevarımlı türler (HIT)**.
- Otomatik doğrulama motorunun kendi başına kapatamadığı kanıtlar için
  **metaprogramlamalı taktik DSL'si**. Taktikler çekirdek terimleri
  üretir; çekirdek bunları denetler; güven sınırından hiçbir şey
  kaçmaz.
- Çalışma zamanının kullandığı aynı bağlam sistemi üzerinden **derleme
  zamanı değerlendirme**. Metaprogramlama tür bilgisine, AST
  erişimine, kod aramasına ve şema yansımasına erişebilir.
- CPU'nun SIMD katmanının sağladığının ötesinde paralellik gerektiren
  tensör biçimli işler için MLIR üzerinden **GPU düşürme (lowering)**.

Her özellik dilin geri kalanıyla aynı disiplinle kapılanır: yalnızca
kullandığınız kadar ödeyin, gizli durum yok, gizli çalışma zamanı yok,
siz açıkça talep etmedikçe mekanizma silinir. Kübik yollara ihtiyaç
duymayan bir proje derlenmiş ikili dosyasında hiçbir kübik-yol
mekanizması görmez.

## İlkelerin nasıl birleştiği {#how-the-principles-compose}

İlkeler tek bir tutarlı disiplinde birleşir:

- **Kullandığın kadar öde** + **anlamsal dürüstlük** → çağrı
  noktalarını değiştirmeden hedefe göre gerçeklemesi değiştirilebilir
  bir standart kütüphane.
- **Üç eksenli kapanış** + **mimari bir türdür** → her cog'un
  durumunun derleyici tarafından görülebildiği ve denetim raporlarında
  yüzeye çıkarıldığı bir mimari yaşam döngüsü taksonomisi.
- **Doğrulama bir spektrumdur** + **tek kaynak lehçe yok** →
  gövdeleri yeniden yazmadan prototipten doğrulanmış koda pürüzsüz
  geçiş.
- **Gizli durum yok** + **okunabilecek kadar küçük güvenilir taban** →
  sayılabilir ve baştan sona denetlenebilir bir güven sınırı.
- **Denetim dostu** + **mimari bir türdür** → her mimari değişikliğin
  bir iz bıraktığı, farkı alınabilir denetim günlükleri.
- **Kullandığın kadar öde** + **radikal ifade gücü** → basit kullanım
  senaryosuna maliyet yüklemeden bağımlı türleri, kübik yolları,
  doğrusal kaynakları ve metaprogramlamayı kabul eden bir dil.

Bu on ilkeden herhangi birini çıkarmak dili değiştirir. Herhangi birini
zayıflatmak hedef kitleyi kaydırır. Bu birleşim, Verum'u gömülü
bellenim, uygulama kodu, doğruluk mühendisliği ve saf matematik
arasında tek bir kaynak dili yapan şeydir.

## Sırada ne var {#where-to-go-next}

- [Dil turu](/tr/docs/getting-started/tour) bu disiplini kod içinde
  gösterir.
- [Tür Olarak Mimari](/tr/docs/architecture-types), üç eksenli kapanış
  ve "mimari bir türdür" ilkelerinin ölçekte buluştuğu yerdir.
- [Doğrulama](/tr/docs/category/verification), spektrumun baştan sona
  gerçekleştirildiği yerdir.
- [Dilbilgisi başvurusu](/tr/docs/reference/grammar-ebnf), yüzey
  biçimlerinin sabitlendiği yerdir.
- [Denetim protokolü](/tr/docs/architecture-types/audit-protocol),
  mekanik gözlemlenebilirliğin işler hâle getirildiği yerdir.
