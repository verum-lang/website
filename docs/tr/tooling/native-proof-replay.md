---
sidebar_position: 21
title: Yerel kanıt yeniden oynatma
description: "Verum belgeleri: Yerel kanıt yeniden oynatma."
locale: "tr"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/tr/docs/tooling/native-proof-replay"
---

# Yerel kanıt yeniden oynatma {#native-proof-replay}

`verum_proof`, Verum'un yerel terim denetleyicisinin taşınabilir uygulamasıdır. Derleyici
çekirdeği bu uygulamayı yeniden dışa aktarır; böylece gömülü tümleştirmeler ve derleyici
tüketicileri aynı kuralları kullanır. Paket derleyiciye, LLVM'ye veya bir SMT çözücüye
gereksinim duymaz.

## Hızlı başlangıç {#quick-start}

`verum-native/1` altında `verum_proof` tarafından denetlenen çok biçimli özdeşlik yargısının yürütülebilir Verum karşılığını çalıştırın:

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## Kesin yargı {#exact-judgment}

`verum-native/1` profili kapalı bir `term : statement` yargısını kabul eder. Terimleri
bağımlı fonksiyonları, bağımlı çiftleri, evrenleri ve eleme özellikli özdeşlik türlerini
destekler. Değişkenler de Bruijn indislerini kullanır. Adlandırılmış evren değişkenleri
biçimsel parametrelerdir; üstverilerden hiçbir keyfi terim aksiyomu içe aktarılmaz.

Bir yargı bağımsız olarak sağlanan bir `statement` ile `term`, `claimed_type` ve etkisiz
`metadata` alanlarını içeren bir `certificate` barındırır. `statement`, çözümlenen
`claimed_type` ile birebir eşleşmelidir. Hem yerine koyma denetleyicisi hem de
değerlendirme ile normalleştirme (normalization-by-evaluation) denetleyicisi yargıyı kabul
etmelidir. Denetim yalnızca çıkarılan türle karşılaştırmayı değil, iddia edilen türün iyi
biçimlendirilmişliğini de kapsar.

Bu tam örnek, ilk evrendeki her türün bir özdeşlik fonksiyonuna sahip olduğunu kanıtlar:

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

Bunu `identity.json` olarak kaydedin, ardından Verum kaynak ağacından şunu çalıştırın:

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

Süreç tek bir JSON raporu üretir. Başarılı bir raporda `outcome: "accepted"`,
`accepted: true`, `diagnostic: null`, mantıksal profil ve tam denetim kaynaklarından
türetilmiş bir kimlik yer alır. Raporlar ayrıca seçilen kabul sınırlarını ve yalıtılmış
yeniden oynatma için istenen süreç ilkesi ile kurulu işletim sistemi tavanlarını da
kaydeder. Başarısızlık sıfırdan farklı bir çıkış koduyla sonlanır. Denetleyici kimliği
yeniden üretilebilirliği destekler; bir dijital imza ya da denetleyicinin sağlamlığının
(soundness) kanıtı değildir.

## Tanımsal eşitlik {#definitional-equality}

Bağımlı bir fonksiyon için dönüştürme (conversion), iki tarafı aynı yeni bağlı argümanda
karşılaştırır. Örneğin `g c` bir fonksiyon ise `λx. g ((λy. c) x) x` ile `g c` tanımsal
olarak eşittir. İç uygulama `c`'ye indirgenir. Bunun `x` ile değiştirilmesi gerçek bir
bağımlılığı korur; bu nedenle yalnızca yansıma (reflexivity) keyfi bir `g` için bu
eşitliği kuramaz. İçlemsel (intensional) profil ilk eşitliği yansıma yoluyla kabul eder.

Evren parametreleri doğal sayılar üzerinde birbirinden bağımsız olarak değişir. İki düzey
ifadesi, ancak ve ancak her atama onlara aynı değeri verdiğinde eşittir. Örneğin
`max(u, u + 1)`, `u + 1`'e eşittir. `max(u, v)` ve `u` ifadeleri `v > u` olduğunda
farklıdır. Kompakt kaydırmalar (offset), iletim hattı (wire) tamsayı sınırı boyunca
matematiksel değerlerini korur.

## Fonksiyon kaplamsallığı {#function-extensionality}

Ayrı `verum-native-funext/1` profili bağımlı fonksiyon kaplamsallığını (function
extensionality) ekler. Bir `FunExt` terimi `function_type`, `lhs`, `rhs` ve `pointwise`
sağlar. Bir Π(x : A). B(x) fonksiyon türü için denetleyici, her iki fonksiyonun da bu
türe sahip olmasını ve her x için bir Id(B(x), lhs(x), rhs(x)) kanıtını gerektirir.
Ardından Id(Π(x : A). B(x), lhs, rhs) üretir. Keyfi tanım kümeleri ve bağımlı değer
kümesi aileleri desteklenir; sonlu sayıda girdiyi sınamak bu öncülü sağlayamaz.

Doğrulayıcının temeli (foundation) açıkça seçmesi ve yargının da tam olarak bu profili
adlandırması gerekir:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

Gömülü çağırıcılar `process::replay_with_foundation` aracılığıyla
`Foundation::FunctionExtensionality` seçimini yapar. Varsayılan yeniden oynatma ve
sertifika API'leri içlemsel kalır. Üstveri ve gönderilen bir profil adı tek başına bu ek
ilkeyi etkinleştiremez. Başarılı bir rapor seçilen profili kaydeder.

Kaplamsallık kanıtları opak kalır: özdeş uç noktalar için bile yansımaya indirgenmezler.
Kural ne eşitlik yansımasını ne de kanıt ilgisizliğini ekler. Hem yerel algoritmalar hem
de bağımsız Lean denetleyicisi bağımlı öncülü doğrular. Doğrudan Lean formülasyonu, temel
denetiminin `Quot.sound` bildirdiği `funext`'i kullanır. Bu, projeye özgü bir aksiyom ya
da tüm denetleyicinin sağlamlığının kanıtı değil, açık bir temel varsayımdır.
`verum-source-pi-id/1` altındaki kaynak ayrıntılandırması içlemsel kalır; bu yerel
yetenek kaynak düzeyinde bir `funext` taktiği eklemez.

## Sonlu kaynak-fonksiyon sözleşmeleri {#finite-source-function-contracts}

Açık `verum-source-finite/1` profili sıradan fonksiyon gövdelerini `requires` ve `ensures`
cümleciklerine bağlar. Boolean değerleri ile kapalı, alansız varyant türlerini, değişmez
yerel değişkenleri, korumasız eksiksiz `match` ifadelerini, koşullu ifadeleri ve
sözleşmeli yardımcılar da dahil olmak üzere yerel yardımcılara yönelik çevrimsiz
çağrıları kabul eder. Kurucular, kendilerini bildiren türle nitelenmelidir. Bu profildeki
eşitlik işleçleri Boolean değerleri karşılaştırır; varyant ilişkileri örüntü eşleme
kullanabilir.

Örneğin `publish` içindeki dal, `finish` gereksinimini kurar:

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

Üretici her gerçek fonksiyon gövdesini çevirir ve hesaplanan değerini sonkoşullarındaki
`result` değerine bağlar. Sözleşmeli her fonksiyon için, girdi kurucularının her bileşimi
adına önkoşulların tümel evetlemesinin (conjunction) sonkoşulların tümel evetlemesini
gerektirdiğine dair bir kanıt oluşturur. Önkoşulu bulunan bir yardımcıya yapılan her
çağrı, o çağrı yürütüldüğünde gereksinimin sağlandığına dair ayrı bir kanıt katkısı
sunar. Bu yükümlülükler fonksiyon gövdelerindeki çağrıların yanı sıra sözleşmelerdeki
çağrıları da kapsar.

Yükümlülükler değerlendirmeyi izler: `if`, `match`, `&&` ve `||` seçtikleri dalları korur;
fonksiyon argümanları ve yerel ilklendiriciler ise değerleri kullanılmasa bile istekli
(eager) kalır. Sözleşme cümlecikleri sıralı bir kısa devre tümel evetlemesi oluşturur.
Bir önkoşulu değerlendirmek için kullanılan çağrı, o önkoşulu ya da sonraki bir cümleciği
varsayamaz. `requires` içermeyen bir yardımcı, çağırıcısı sabit bir argüman sağlasa bile
her girdi için kendi çağrılarını gerekçelendirmelidir.

Tam bağımlı tümevarım tüm girdi durumlarını sağlar; her iki yerel denetleyici de
yaprakları indirgeme yoluyla doğrular. Yardımcı sözleşmeleri, çağrı gereksinimleri ve
seçilen fonksiyonun sözleşmesi tek bir dengeli bağımlı-çift kanıt paketi oluşturur. Her
bileşen denetlenmelidir: `ensures true` geçersiz bir çağrıyı veya yanlış bir yardımcı
vaadini gizleyemez. Ne bir konak Boolean sonucu ne de bir yükümlülük durum alanı kanıtın
yerini tutar. Bağımsız Lean yeniden oynatması aynı sertifikayı denetler ve doğrudan Lean
çevirisi üretilen kanıt terimlerini denetler.

Tam örneği `"profile": "verum-source-finite/1"` ve `"declaration": "publish"` içeren bir
istekte `source` olarak gönderin:

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

Önkoşulların herhangi bir girdiyi kabul edip etmediğini denetlemek için bu seçeneği
destekleyen bir çalışanla `verum-source-replay --check-requires < request.json` komutunu
kullanın. Yukarıdaki örnekte `finish` seçimini yapın. Bir tanığın `ready = true` olması
gerekir. `implementation.requires_evidence.status` alanını sözleşme kararından ayrı
okuyun. `inhabited` değeri denetlenmiş bir argüman demeti içerir, `empty` hiçbir demetin
koşulu sağlamadığını kanıtlar ve `inconclusive` soruyu açık bırakır. `publish` seçimini
yapmak, giriş önkoşulu olmadığı için `unconditional` sonucunu verir.

Başarılı bir rapor kapalı yargıyı, çevrilen fonksiyonu ve türünü, kesin kaynak/bildirim
özetlerini (hash) ve kanıt tarafından kullanılan yardımcı ve tür bildirimlerinin
özetlerini içerir. `implementation.obligations` girdileri her paket bileşenini sahibi,
türü ve çağrı yükümlülükleri için tam çağrı aralığı ile çağrılan öğeye göre
konumlandırır. Başarısız bir bileşen, tanılama kaynak aralığında çağrıyı veya fonksiyon
sözleşmesini tanımlar. Seçilen fonksiyonun açık bir sonkoşulu olmalıdır. Desteklenmeyen
yapılar kullanılmayan argümanlarda veya erişilemeyen dallarda bile reddedilir. Bir girdi,
kanıt, süreç veya çıktı bütçesinin tükenmesi sonuçsuzdur (`inconclusive`); hiçbir zaman
bir kanıt veya karşı örnek oluşturmaz.

Alt sürecin çalışma süresini ve fiziksel bellekte kapladığı alanı izlemek için `verum-source-replay --supervised < request.json` komutunu çalıştırın. Önkoşulları da denetlemek için `--supervised --check-requires` kullanın. `verum-source-supervised/1` kaydında `worker.requested` istenen sınırları, `worker.installed` ise işletim sisteminin doğruladığı sınırları gösterir. Doğrulama yoksa `worker.installed` değeri `null` olur.

Önce `outcome` alanındaki genel sonucu okuyun. Gözetmen, kaynak tükenmesi (`resource_exhausted`), ret (`rejected`) ve desteklenmeyen durumlar (`unsupported`) arasında ayrım yapar. Sözleşme kanıtlanmış olsa bile önkoşul denetimi tamamlanmazsa sonuç `accepted` olamaz. Doğrudan denetimin sonucu varsa `report` alanında yer alır. Yerel denetim kaynak kodunu denetleyen süreçte yapıldığından `report.native.worker` değeri `null` olur. Ayrı bir yerel denetim kaydı almak için `report.judgment` değerini `verum-proof` programına iletin.

[Geçiş düzeneği (transition fixture)](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)
değişmez korunumunu ve noktasal iyileştirmeyi sıradan Verum fonksiyonları olarak ifade
eder.
[Sözleşmeli çağrı düzeneği (contracted-call fixture)](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)
iç içe yardımcılar ve korumalı çağrılar ekler. Her ikisi de giriş noktası önkoşullarını
sağlayan tüm girdiler üzerinde yürütülebilir denetimler içerir.

Kanıt, çevrilmiş kaynak sözleşmelerini açık önkoşullar altında kurar. Bu önkoşulların
karşılanabilir olduğunu veya sözleşmelerin amaçlanan her gereksinimi yakaladığını kurmaz.
Yardımcı tanımları çevrilmiş hesaplamada kalır; bu, opak modül kanıtı yeniden kullanımı
değildir. Kaynak ayrıntılandırıcısı güven sınırının bir parçasıdır; derleyici alçaltması
(lowering), yürütülebilir davranış, yığın (heap) sahipliği, zamanlama ve canlılık ayrı
karşılık argümanları gerektirir. Profil aritmetiği, mutasyonu, özyinelemeyi, dış
çağrıları ve öznitelikli ya da bağlama bağımlı bildirimleri reddeder. Döngüsel belirtimler
özyinelemeli gövdelerle birlikte reddedilir. Studio'da **Yürütme seçenekleri**ni
(**Execution options**) açın, **Kanıt kapsamı** (**Proof scope**) altında **Sonlu
fonksiyon sözleşmesi** (**Finite function contract**) seçeneğini seçin ve **Kanıt
bildirimi** (**Proof declaration**) altına fonksiyon adını girin. **Bir bildirimi
denetle** (**Check a declaration**) tam olarak bu profili kullanır; **Mantıksal teorem**
(**Logical theorem**) ise ayrı içlemsel teorem profilini seçer. Gözden geçirilmiş ajan
araçları aynı açık `proof_profile` seçimini kabul eder.

## Tersinir gözlemler ve okumalar {#reversible-observations-and-readouts}

`verification/certificates/check_adaptive_observation.py` yeniden oynatma bataryası,
kaynağını koruyarak bir XOR gözlemi eklemeye, kaldırmayı (lift) iki kez uygulayarak özgün
durumu kurtarmaya ve bir okumayı (readout) kanıtlanmış bir iyileştirme üzerinden taşımaya
yönelik evrensel yasaları denetler. Kısmi okumalar, yokluk dahil olmak üzere tam
`Option` değerini korur. Ayrılmış lif (separated-fibre) teoremi, ayrı hedefleri
birleştiren bir gözlemin neden ikisini birden yeniden yapılandıramayacağını kanıtlar.

Bu kanıtlar, bağımsız evren düzeylerine sahip keyfi türler ve fonksiyonlar üzerinde
niceleme yapar. Fonksiyon değerli kaldırma yasaları açık kaplamsal temeli kullanır; diğer
yasalar içlemsel kalır. Kontroller kaynağı silmeyi, sabit bir okuma üzerinden keyfi
bitleri yeniden yapılandırmayı ve gerekli kanıtları atlamayı reddeder. Eşleşen Lean
kaynağı `VerumExternalReplay/AdaptiveObservation.lean` dosyasıdır. Her iki yeniden
oynatma da çalışma zamanı kodu çevirisini, sonlu bir fiziksel yazmacı, yürütme
maliyetini veya istatistiksel risk garantilerini kurmaz.

## Eylem koşullu gözlemsel çarpanlar {#action-conditioned-observational-factors}

Lean yeniden oynatma modülü
[ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean),
somut durumlardan soyut durumlara bir izdüşümü denetler. `Factor` sözleşmesi, anlamsal
tanımsızlık dahil olmak üzere her eylemin ve her sorgunun sonucunu korur. Bu tek adımlı
yasalar her sonlu eylem dizisi altında davranışı korur. Somut durumlar sonsuz olabilir:
evrensel olarak kanıtlanmış bir sayaç izdüşümü yine de sonlu bir soyut durum uzayına
sahip olabilir.

`check_sound`, somut durumların, eylemlerin ve sorguların tam kapsamını gerektirir.
Örneklenmiş satırlar üzerinde başarılı bir denetim bu kapsamı sağlamaz. Sonsuz bir tanım
kümesi için sözleşme, evrensel bir kanıt veya kapalı bir değişmeze yönelik gerekçeli bir
kısıtlama gerektirir. Denetleyici tükenmesi ve kaynak askıya alma sonuçsuz kalır; anlamsal
tanımsızlığın yerine geçemezler.

Sonlu bir durum uzayı özerk bir sonlu saat anlamına gelmez. Tek durumlu bir dönüştürücü
(transducer) sınırsız bir dış yaşı yankılayabilir. `Separating` ek olarak farklı soyut
durumların ayırt edilebilir gelecek davranışına sahip olmasını gerektirir; tüm soyut
durumların erişilebilirliğini kanıtlamadan, izdüşümün görüntüsündeki davranışsal sınıfları
tanımlar. Saat bölünebilirliği, yer değiştirebilen (commuting) bir faz eylemi ve
kanıtlanmış kapalı bir dünya saati gerektirir. Periyodunu bir birim grubu derecesiyle
ilişkilendirmek ayrı bir grup ve uygulama-karşılık argümanı gerektirir.

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean)
kaynak ortamını somut duruma dahil eder. Bir tanık bildirilen dünyanın kapsanmasını,
tamamlanan eylemlerin geçişleriyle uyumunu ve her okumanın korunmasını gerektirir. Bu
nedenle özdeşlik eylemleri dahil olmak üzere tüm dünya eylem ilişkilerini gözlemciye
taşır. Dış girdilere bağımlılık, bu girdiler bu sözleşmeye uyduğunda geçerli olabilir.
Aynı faza sahip iki yaşın farklı okuma değerleri varsa, mutlak yaş okuması tekrarlayan
bir faza inemez. Saat bölünebilirliği ek olarak kanıtlanmış bir faz artışı ve gerçek
dünya kapanışı gerektirir; tek başına bir iç program çevrimi ikisini de sağlamaz.

Bunlar Lean model kanıtlarıdır. Keyfi bir yürütülebilir dosyayı, öğrenilmiş bir
gösterimi, bir bütçe dahilinde edinimi veya bir dış dünyaya karşılık gelmeyi
sertifikalandırmazlar. Ek kaynak-kanıt taktikleri ya da otomatik bir Rust'tan Verum'a
doğrulama geçişi değillerdir.

## Yürütme kanıtlarının yeniden kullanımı {#reusing-execution-evidence}

Lean modülü
[ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean),
mevcut sonlu ilkel/çağrı yürütme modeli için tam rapor uyumunu kanıtlar. Özdeş kod,
ilkel anlambilim, sınırlar ve başlangıç kullanımıyla, girdilerin yalnızca modelin tutucu
girdi ayak izi üzerinde anlaşması yeterlidir. Bu ayak izi, istekli çağrılar ve sonuçları
kullanılmayan yönergeler dahil olmak üzere her yönergenin girdi işlenenlerini içerir.
Eksik girdiler mevcut değerlerden ayrı kalır. Teorem yalnızca seçilen çıktıyı değil;
durmaları, tutulan tüm yazmaçları, kullanımı ve tanılamaları da korur.

Model belirtilen sınırlı sayacı kullanır ve yerel dallanma veya katlama (fold)
yönergelerini kapsamaz. Tüm girdi ortamını kaydeden bir çalışma zamanı izi, bu ayak
izinin sağladığından daha güçlü bir uyum gerektirir. Yerel yeniden kullanım ayrıca
değişmez anlamsal sahiplik, alıcıya özgü arayüz ve yaşam döngüsü denetimleri ile başarılı
kök seçimi gerektirir. Geçmiş yürütme kanıtlarını yeniden kullanmak programı yeniden
yürütmek sayılmaz: bir bağdaştırıcı (adapter) gerçek paylaşılan yürütmeyi ve alıcı kabul
işini ayrı ayrı hesaba katmalıdır. Bu kanıtlar çalışma zamanı önbelleği kurmaz ya da
keyfi bir yabancı bağdaştırıcıyı sertifikalandırmaz.

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean)
bu ayak izini mevcut girdi bağlama anlambilimine bağlar. Hesaplanan sertifikası,
yalnızca istekli olarak yürütülen hiçbir girdi işleneni bunlara başvurmadığında durumu
veya seçili dış portları dışlayabilir. Başarısız olabilen kullanılmayan bir yönerge yine
de ayak izine katkıda bulunur. Sabit bir kesitte (cut) ve sorguda yapılan bir okuma,
dışlanan bir açığa çıkmış önek portu değişirken değerini koruyabilir; öneke bağımlı
okumalar bu sertifikayı sağlamaz. Kurucu-geçerli bağlama yuvaları ve denetlenmiş girdi
genişliği, saf değer modelinde başarılı bağlamayı gerektirir; bağlama başarısının ayrıca
varsayılması gerekmez. Bir değerin mevcut olup olmadığı dahil olmak üzere tüm ilgili
portlar uyuşmalıdır. Eşit girdi genişlikleri, aynı arayüz ve aynı başlangıç bütçesi ile
model; retler dahil olmak üzere tam kabul sonucunu, yürütme raporunu ve ortaya çıkan
bütçeyi de korur. Başarılı tamamlanma ve seçilen çıktı, daha sonra mevcut saf tipli
alçaltmada aynı değeri kanıtlar.

Bu bağlama modeli değerleri izdüşürür; yabancı klonlama kodunu yürütmez. Yerel bir
uygulama, kullanılmayan portlar dahil olmak üzere her bağlama yuvasını klonlayabilir.
Keyfi bir Rust `Clone` uygulaması paniğe yol açabilir veya gözlemlenebilir durumu
değiştirebilir ve tek başına bir `Copy` sınırı özel bir `Clone` uygulamasını
engellemez. Bu nedenle yönerge bağımsızlığı tam yerel çağrı bağımsızlığını kurmaz.
Klonlama, arayüz karşılaştırması, bellek ayırma ve yakalanan izler kendi uygulama
karşılıklarını gerektirir.

Bu, başarılı bir okuma değerini farklı gözlemci adayları arasında paylaşma üzerine akıl
yürütmeye olanak tanır. Her aday kendi güncelleme tanım kümesini, kesitini, adını,
fiyatını ve kanıtını korur. Eşit okuma değerleri bir `Reading` yeteneğini kesitler
arasında aktarmaz ve sonraki bir güncelleme başarısızlığı kendi adayına aittir. Kaynak
reddi anlamsal tanımsızlık olarak önbelleğe alınamaz. Teorem ne bir çalışma zamanı
önbelleği ne de alıcı kabulünü atlama izni sağlar; yeniden kullanımı uygulamak yine de
yerel sahiplik ve muhasebe karşılığı gerektirir.

## Tanım kümesi desteği ve tutulan taramalar {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean)
genel destek yasalarını sonlu bir dışa aktarılmış memo geçiş modelinden ayırır. Genel
yasalar noktasal-eşit çıktılar altında desteği korur, ayrı durum yüklemlerini tümel
evetlemeyle birleştirir ve kısmen biriktirilmiş bir taramayı kalan sonekiyle bileştirir.
Yeniden kullanım, tam bir tanım kümesi anahtarı ve değeri aynı değişmez alt çıktıların
desteği olan tutulan bir girdi gerektirir.

**Durum desteklerinin** kesiştirilmesi, tanım kümesi bit kümelerinin kesiştirilmesinden
farklıdır. `3` değerindeki bir çıktı bit kümesi hem `1` tanım kümesiyle hem de `2` tanım
kümesiyle kesişirken, bu iki tanım kümesinin kesişimi boştur. İki destek denetimini tek
bir kesiştirilmiş tanım kümesi denetimiyle değiştirmek geçerli bir durumu atar.

Dondurulmuş `synarc-domain-support-native-v1` yeniden oynatması yakalanan tekli (unary)
memo adımlarını, yerel hücre sayısı değişikliklerini, ücretlendirilmiş retleri ve devam
durumlarını denetler. Bu dışa aktarma biçiminin kapsamını korur; yedek üretici
tasarımlarını sertifikalandırmaz. Kaydedilmemiş üretici hatlarının toplamları yürütmeden
yeniden yapılandırılmaz, aritmetik tutarlılık açısından denetlenir. Yabancı sahip
kontrolü mevcut düzleştirme (flatten) sınırıyla ilgilidir. Bu sonlu gözlemler ve genel
cebirsel yasalar zamanlamayı, bellek ayırma davranışını veya Rust kodunun evrensel bir
iyileştirmesini kurmaz.

`synarc-domain-incidence-native-v2` bağdaştırıcısı farklı bir gösterimi denetler: tam
argüman tanım kümesine göre anahtarlanmış özgün kurucu konumlarının değişmez grupları.
[DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean),
gruplamanın her anahtarlı konumu ve çokluğunu (multiplicity) koruduğunu kanıtlar.
Yakalanan plan, tüketilen özgün konumların sıraları dahil olmak üzere kanonik
gruplamasına eşit olmalıdır. Genişletme yeniden oynatması kısmi ve tam durum
maskelerini, boş grup atlamayı, sahiplenilmiş alt devamlılıkları, ücretlendirilmiş
retleri ve yerel tutulan hücre değişikliklerini denetler.

Bu dışa aktarım tekli kurucuları açıklar. Genişletme imleçlerini ve hücre sayılarını
kaydeder, ancak Rust tarafından eklenen bloğun (slab) içeriğini kaydetmez. Bu gözlemler
bu nedenle yayınlama yazmasını, daha yüksek arity davranışını veya yedek üretici
uygulamalarını kanıtlamaz. Genel gruplama yasaları ile sonlu yerel gözlemler bu ayrı
kapsamları korur.

## Ekleme taahhüdü ve devir gözlemleri {#append-commitment-and-handoff-observations}

[Ekleme-devir bağdaştırıcısı (append-handoff adapter)](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py),
açık `synarc-causal-constructor-native-v4` ve `synarc-causal-constructor-native-v5` gözlem
biçimlerini denetler. Bir ifade teslim edilmeden önce katalog indisinin taahhüt
edildiğini, bekleyen bir işlemin kimliğini ve olağan zamanlama imleçlerini koruduğunu ve
reddedilen adımların kaydedilen her anlık görüntü alanını koruduğunu doğrular. Üretilen
sahip ve çıktılar, indeksleyici tarafından daha önce gözlemlenen aynı gelişle
eşleşmelidir. Anlık görüntü eşitliği özet (digest) eşitliği veya üretici tarafından
sağlanan bir başarı bayrağı değil, kesin veriyi kullanır.

[Genel devir yasaları](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)
izdüşürülen devir fonksiyonunun koşullarını belirtir. Eski biçim, kendisini türetmek için
gereken imleç olmadan bir `append_ready` bayrağı kaydeder. Yeni biçim hem ham uyandırma
imlecini hem de bekleyen katalog sahibini dışa aktarır.
[Uyandırma modeli](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)
hazırlığı bekleyen indisten, taahhüt edilmiş katalog uzunluğundan ve tamamlanmış kurucu
gezintisinden türetir. Yeniden oynatma; taahhütte imleç sıfırlamasını, her ücretli
ziyareti ve kurucu güncellemesini ve devirden önceki tam sıralı ziyaret dizisini
denetler. Tümevarım, tamamlanmış bir dizinin kurucu indislerini atlanan veya tekrarlanan
ziyaretler olmadan sırayla tam olarak ziyaret ettiğini kanıtlar.

Bekleyen sahip aynı indekslenen geliş ve üretilen sahip ile uyuşmalıdır. İndeksleme
sırasında bir kurucunun görüntülenen kaydı (posting) değişebilir; çünkü büyüyen kayıt
bankasına yapılan bir aramadır. Yeniden oynatma bu aramayı tutulan kurucu alanlarından
ayrı olarak kaydedilen bankaya karşı denetler.

Her iki biçim de sonlu dondurulmuş gözlemleri açıklar. Yeniden oynatma kaynak, ikili
dosya, dışa aktarım ve makbuz kimliklerini korur ve bağımsız mutasyon kontrollerini
denetler. Ne yerel bir Verum sertifikası üretir ne de Rust'ın keyfi yürütmelerini
kanıtlar. Gizli çalışma zamanı durumu, bellek ayırma davranışı, ifade anlambilimi ve
evrensel uygulama karşılığı ek kanıt gerektirir. Bu sınırlı dışa aktarım için elde edilen
başarı, aynı üreticinin diğer testlerinin geçtiği anlamına gelmez. Değiştirilen üretici
uygulamaları ayrı doğrulama hedefleri olarak kalır.

[Kaynak türevli birleştirme kanıtı](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)
kurucunun gerçek `merge` yöntemi için bu gözlemlerin ötesine geçer. Tutulan yerel
kaynaklardan değişmemiş yöntem ve tür bildirimlerini derler. Rustdoc üstverisi, yerel
MIR yapılandırmasıyla derlenen kapsamlı alan ve varyant tanıklarına karşı denetlenir:
rustdoc'un örtük `cfg(doc)` yönergesi kabul edilen yerleşimi değiştirmemelidir. Bu
tanıklar mevcutken seçilen yöntemin MIR'i özdeş kalmalıdır. Lean, keyfi girdiler ve
tutulan alanlar için tam kayıt eşitliğini denetler. Aynı uyandırma modeli keyfi bir
tutulan çerçeveyi kabul eder; böylece kanıt, etkinleştirme koşulu sağlandığında
uygulamanın sıfırlamasını modele bağlar. Hiçbir öncül dokunulmayan alanların korunduğunu
varsaymaz.

Doğum-bileti (birth-ticket) profili ayrıca gerçek paylaşılan `idle` alıcısını (getter) da
çıkarır. Sonucu açık uyku bayrağıdır; tek başına bir faz adı uygunluğu kurmaz. Kanıt bu
alıcıyı sıfırlamayla bileştirir ve tam oluşturma-bileti, kabul-bileti, etkin-bilet, yığın
ve demet çerçevesini korur. Bu, ziyaret başına bir ilkel sonuçtur. Çevreleyen Rust
uyandırma döngüsünün tamamlanması hâlâ ayrı bir karşılık yükümlülüğüdür.

Sahiplik taşıyan alanlar boş kapsayıcı ikameleri yerine keyfi değerler olarak kalır. Ön
uç, yorumlanmayan alanlar üzerindeki işlemleri reddeder ve denetimli-aritmetik
paniğinden önceki yazmaları korur. Derlenen anlamsal mutasyonlar karşı örnekler
üretmelidir. Bu ilkel kanıt geçerli bir münhasır referans varsayar ve yerel üstveri
denetimleri dahil olmak üzere gözden geçirilmiş kaynak seçimine, Rust derleyicisine ve
MIR çeviricisine güvenir. Bu deneysel çıkarma bağdaştırıcısı Verum'un kanıt çekirdeği ya
da yerel bir Verum sertifikası değil, dış doğrulama aracıdır. Çevreleyen yığın
indekslemesini, referans sayımını, uyandırma döngüsünü, zamanlayıcıyı veya makine kodunu
henüz kanıtlamaz. Yerel bellek ayırma denetimleri ayrı sonlu kontrollerdir; bu evrensel
iddiaları kurmazlar.

## Dış dışa aktarımlarda paylaşılan değerler {#shared-values-in-foreign-exports}

[Edinilen-gözlemci kodeği](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)
geçmiş değer ağaçlarını ve açık `synarc.value-dag.v1` çizge biçimini kabul eder. Bir
`ValueDag` sıfır köküne ve boş olmayan bir düğüm tablosuna sahiptir. Çift çocukları yerel
tamsayı düğüm indislerine başvurur; diğer düğümler mevcut katı yaprak kodeklerini
kullanır. Her düğüm erişilebilir olmalıdır. Döngüler, yabancı indisler, Boolean indisler,
iç içe çizge düğümleri ve beklenmeyen alanlar reddedilir. Çizge çevrimsiz olduğunda ileri
ve geri başvurular geçerlidir.

Çıkarma yinelemeli bir gezinme kullanır ve üstel olarak daha büyük bir ağaca
genişletmekten kaçınarak düğüm başına bir paylaşılan Lean bağlaması üretir. Düğüm
indisleri ve bellek ayırma paylaşımı anlamsal kimlikler değildir: bir yaprağı paylaşmak
ile iki eşit yaprak ayırmak aynı değeri temsil edebilir. Değer eşitliği JSON
eşitliğinden çıkarılmaz, Lean modelinde denetlenir. Kompakt çıkarma, sonraki
normalleştirme veya eşitlik kanıtlarının maliyetini sınırlamaz. Özellikle, derin bir
paylaşılan çizge yapısal doğrulamadan geçerken ürettiği Lean tanımı özyineleme veya
bellek bütçesini aşabilir. Böyle bir yeniden oynatma sonuçsuzdur (`inconclusive`):
yapısal kabul, bayt-özdeş yeniden dışa aktarım ve daha küçük başarılı eşitlik kanıtları
tamamlanmamış anlamsal denetimin yerini tutamaz.

Periyodik yerleşik sınır denetleyicisi, sınırını ve sahiplik izdüşümünü denetlerken her
kesitin değer kodlamasını doğrular. VM'nin değer geçişlerini yeniden oynatmaz. Bu
nedenle başarılı bir yapısal denetim, bu geçişlere veya tam yerel uygulamaya dair hiçbir
kanıt sunmaz.

## Kesin sayım-bankası devamlılığı {#exact-count-bank-continuation}

Lean modülü
[CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean),
kabul edilen satırların eklenmesinin etiketli sayım bankalarını toplamakla uyuştuğunu
kanıtlar. Bu bankaları mevcut kategorik puanlayıcıya bağlar; böylece birleştirilmiş
sayımları puanlamak, birleştirilmiş satırları puanlamakla uyuşur. Tam bir hücre sayımı
sıra değiştirebilir; etiketler, çokluklar ve bildirilen alfabe kesin kalmalıdır.
Ayrık-hücre desteği kardinaliteleri toplayarak değil, küme birleşimiyle birleşir.

Son oranlar devamlılık için yetersizdir: aynı puana sahip iki önek aynı sonraki
gözlemden sonra farklı puan alabilir. Model kayıp hücre kimlikleri, yinelenen kanıtlar ve
bağımsız olarak sıfırlanan tahminciler için karşı örnekler içerir. Başarılı-adım karşılık
teoremi, arama-güncelleme yasasını kanıtlayan herhangi bir depolama gösterimini kabul
eder.

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean)
fiziksel gözlem aralıklarının özetleri için denetimli bir birleştirme (join) ekler. Her
iki özet de değişmez bir girdi defterini ve uyumlu bölüm/sınıflandırıcı revizyonunu
tanımlayan aynı sahibe sahip olmalıdır. Herhangi bir girdide zaten bulunan aralıklar
dahil olmak üzere her aralık ayrık olmalıdır. Aynı boş olmayan öneki içeren iki dal
reddedilir; farklı fiziksel konumlardaki eşit değerler yine de ayrı ayrı katkıda bulunur.
Denetimli bölmeler özgün aralığın dışındaki kesitleri reddeder ve geçerli önek/delta
bankalarını birleştirmek bölünmemiş bankayı geri kazanır.

Kabul-edilen-birleştirme teoremi, girdi özetleri o deftere ve sınıflandırıcıya karşılık
geldiğinde kesin sayımları ve fiziksel gözlem çokluğunu korur. Birleştirme sağlanan
aralık sırasını korur; sayım-tablosu denkliği fiziksel olayları yeniden sıralamaya veya
yeniden oynatmayı özgün yürütme olarak değerlendirmeye yetki vermez. Yabancı bir
bağdaştırıcı gerçek sahip kimliğini, girdi karşılığını, sonlu-sayaç taşma işlemesini,
bellek ayırma ve ret önceliğini ve kanıt ömrünü kurmalıdır. Bekleyen yürütme durumu ayrı
bir yükümlülük olarak kalır. Bunlar Lean yeniden oynatma yasalarıdır; ek Verum
kaynak-kanıt taktikleri veya çalışma zamanı önbelleği değillerdir.

Tam bir çıktı histogramını koruyan bölümler üzerindeki kesin bir maksimum için bkz.
[Sabit sayılı KT maksimumu](../architecture/verification-pipeline.md#fixed-count-kt-maximum).
Evrensel yerel sertifikaları ve bağımsız Lean terim yeniden oynatması, sonlu
dondurulmuş-dışa-aktarım denetimlerinden ve yabancı uygulamaların kanıtlarından ayrıdır.

## Çevrimiçi kesin puan güncellemeleri {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean)
artımlı güncellemeleri doğrudan mevcut sonlu kategorik puanlayıcıdan kanıtlar. `K`
boyutunda sabit bir alfabe, eski bağlam toplamı `N` ve eski seçilen sembol sayısı `n`
için KT çarpanı `(2n + 1) / (2N + K)` olur. Görgül üst-olabilirlik çarpanı `0^0 = 1`
olmak üzere `((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))` şeklindedir. Sonuç
olarak ilk gözlemin üst-olabilirlik çarpanı bir ve KT çarpanı `1 / K` olur.

Aynı çarpan `(n + 1) / (N + 1)` çarpı `((n + 1) / n)^n` çarpı `(N / (N + 1))^N` olarak
çarpanlara ayrılabilir. Aşamalarının kesin eşitliği ve pozitifliği kanıtlanmıştır. Sıfır
üs, tabanı oluşturmadan önce aşamasını atlar: aksi takdirde `n = 0` sıfır payda ve
`N = 0` pozitif-oran imlecinin reddetmesi gereken sıfır pay oluştururdu. Çarpanlara ayırma
bir değer belirtir; aritmetik iş veya depolama sınırı belirtmez.

Her iki puan da payda çocuk KT değerini korur. Sıkıştırma, seçilen çocuğun KT çarpanının
ebeveyninin KT çarpanına bölümüyle çarpar; öngörücü puan ise bunun yerine
üst-olabilirlik çarpanına böler. Seçilen sayımlar artırılmadan önce okunur. Tam-banka
teoremi diğer her hücreyi korur ve yeni ayrılmış boş bir çocuk ilk gözleminden önce bir
katkısı sunar. Çok satırlı bir yasa, pozitif paydaları koruyarak karşılığı mevcut kabul
edilmiş bir güncelleme üzerinden taşır. Retler paylaşılan devamlılık anlambilimi boyunca
yapışkan kalır; reddedilen bir satırı atmak başarılı bir puan üretemez.

Bu kesin rasyonel yasalar, yerel bir uygulamanın yalnızca bir puanı yeniden hesaplamak
için tüm bankayı kopyalamaktan kaçınmasına olanak tanır. Tutulan sayımları ortadan
kaldırmaz, bir bellek sınırı kurmaz veya yerel bir geçişi sertifikalandırmazlar. Bir
bağdaştırıcı dondurulmuş alfabeyi, çocuk-ebeveyn ilişkisini, eski sayımları, örnek
çokluğunu ve kabul davranışını korumalıdır. Makine-tamsayı taşması, keyfi boyutlu
aritmetik maliyetleri, askıya alma ve bellek ayırma ayrı yükümlülükler olarak kalır.
Sonlu karşılaştırıcı bağımsız bir doğrulama kâhini (oracle) olarak kalır.

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean)
tam çarpan çokluklarının kesin rasyonel üslere gruplanabileceğini kanıtlar. Yeniden
gruplama her özgün çarpanı ve çokluğunu korumalıdır. Ortak çarpan kesin olarak pozitif
olduğunda ortak üsler bir bölümde sadeleştirilebilir; mutlak olasılıklar ayrı kalır. Bu
yasalar hesaplama boyunca tek bir sabit model varsayar. Eşit olasılık çarpanları gözlem
konumlarını birbirinin yerine geçebilir kılmaz: sayım-bankası güncellemeleri tam
anahtarlarını korumalıdır. Yerel numaralandırma, tamsayı sınırları, yürütme maliyetleri ve
başarılı tamamlanmadan sonra yayınlama ayrı karşılık denetimleri gerektirir.

## Program çevirisi ve kaynak bütçeleri {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` kısmi program anlambilimleri
arasındaki kesin çevirileri denetler. Program, girdi ve çıktı gömmeleri (embedding)
bağımsız türlere sahiptir. Bileşim, anlamsal yokluğu ve başarılı sonuçları korur; belirli
bir başarılı değeri yansıtmak birebir (injective) bir çıktı gömmesi gerektirir. Anlamsal
yokluk işlevsel askıya almadan ayrıdır.

Monoton bir bütçe eşlemi açık bir maliyet sınırını taşır. Skaler bütçe eşlemleri
yalnızca her iki sözleşme de iddia edilen çeviri, arama, kütüphane edinimi ve yürütme
ücretleri dahil olmak üzere aynı birikmiş maliyet anlambilimini kullandığında bileşir.
Daraltıcı bir eşlem, zaten ödenmiş işi atmayı haklı çıkaramaz.

Ayrı ödenmiş-iş modeli bir `(A, B)` çifti taşır: zaten ödenmiş edinim işi ve kalan
yürütme bütçesi. `a`, `b` ek yükleri ve `f`, `g` yürütme eşlemleri olan ardışık adımlar
`(A + a + b, g(f(B)))` üretir. Ödenmiş iş asla azalmaz ve son bütçe dahilinde yürütme
`A + a + b + g(f(B))` yaşam boyu sınırı verir. Bu toplamsal muhasebe tepe belleği
açıklamaz; her kaynak boyutu kendi bileşim yasasına gereksinim duyar.

Hem yerel denetleyiciler hem de bağımsız Lean yeniden oynatması terimleri denetler.
Eşleşen kaynak `VerumExternalReplay/ResourceTransfer.lean` dosyasıdır. Noktasal kayıp
aktarımı, kesin sonlanım çıktılarında uyumlu kayıplar gerektirir. Bu kayıpların sabit
bir toplaması açık fonksiyon-kaplamsallığı temeli altında korunur. Bu sözleşmeler çalışma
zamanı maliyet ölçümlerini, en iyi (optimal) aramayı, olasılıksal yaklaşımı veya
istatistiksel geçerliliği kurmaz. Bozulma kontrolleri silinen ek yükü, atılan ödenmiş işi
ve yokluk yerine başarının ikame edilmesini reddeder.

## Paylaşılan bellek ayırma sahipliği {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean`, paylaşılan bellek ayırma muhasebesinin dış
bir Lean modelidir. Bir yuva tek bir bellek ayırmayı ifade eder; takma adlar (alias) bayt
ücretini yinelemeden referans sayısını değiştirir. Son serbest bırakma ücreti kaldırır.
Yer değiştirme depolaması serbest bırakmaya kadar eski bellek ayırmayla bir arada var
olur; bu nedenle geri alma (rollback) kaydedilen tepe değeri korur. Zehirleme (poison),
mevcut takma ad ve serbest bırakma yetkisini korurken yeni kabulü engeller. Sürdürme,
hesap ve kapasite koşulları sağlandığında sağlanan hesaplama kimliğini korur.

`VerumExternalReplay/ResourceWake.lean` sürdürülen işten önce uygun bir beklemenin
tüketilmesini modeller. Daha sonraki kapasite değişiklikleri tüketilen o geçidi yeniden
etkinleştiremez. Hâlâ engellenmiş bellek ayırma beklemeleri ve değişmemiş yalnızca-kanıt
sınırları engellenmiş kalır. Hazır olma kapasite ayırmaz veya ilerlemeyi garanti etmez:
başka bir sahip veya sürdürülen devamlılık bunu tüketebilir ve yeni bir ret
gerektirebilir.

`VerumExternalReplay/AdmissionRound.lean` kuyruktaki ziyaretleri etkin yuvadan ayırır.
Kesin matematiksel borcu, depolanan sayaçları sarmalamadan bir makine sözcüğünü bir birim
aşabilir. Kanıtlar ziyaret muhasebesini ve denetimli tanılama toplamlarını kurar; FIFO
sahip kapsamı ayrı bir çağırıcı yükümlülüğü olarak kalır.

`VerumExternalReplay/PaidPrefix.lean` yalnızca-eklemeli üyelerin dondurulmuş bir
önekindeki bir sonraki kesin kimliği izler. Tamamlanma, yakalanan her kimliğe
pozitif-ücretli bir ziyareti gerektirir. Ücretsiz, yinelenen ve sıra dışı ziyaretler
ziyaret edilmemiş kimlikleri ibra edemez. Yerel çağırıcı bu kimlikleri korumalı ve gerçek
ücretli dağıtımlar (dispatch) sağlamalıdır; kanıt anlamsal ilerleme veya zamanlayıcının
sonunda her üyeyi dağıtacağı anlamına gelmez.

Model temsil edilebilir bayt maksimumunu açık tutar. Yerel dışa aktarım bağdaştırıcısı
`verification/external/lean/check_resource_ledger_export.py` dondurulmuş hesap anlık
görüntülerini kanıtlanmış ayırma (reserve), hibe (grant), takma ad ve serbest bırakma
işlemleriyle karşılaştırır. Tam işaretsiz 64 bit maksimumu koruyarak kotayı, tutulan
baytları, tepe değeri, sınıf ücretlerini ve ayırma sayısını denetler. Gerileme geçidi
modeli yalıtılmış olarak yeniden derler, teorem aksiyomlarını denetler ve değiştirilmiş
gözlemlerin anlamsal reddini gerektirir. Denetleyici tükenmesi reddedilmiş bir yanlış
iddia sayılmaz.

Bunlar model yasaları ve sonlu karşılık denetimleridir; taşınabilir yerel Verum
sertifikaları ya da tüm yabancı uygulamanın kanıtı değildirler. Tanılama ret sayaçları,
ayırıcı üstverileri, iç içe yük depolaması, toplam süreç belleği ve zamanlayıcı canlılığı
bu muhasebe izdüşümünün dışındadır. Kutudan çıkarma (unboxing), hazırlık yüklemi
döndükten sonraki yükü açıklar; geri çağırma saflığını varsaymaz. Yeni çalışma zamanı
değişiklikleri, karşılık iddia etmeden önce yeni kaynak-bağlı dışa aktarımlar gerektirir.

## Sonlu bir ikili bölümden bilginin sınırlandırılması {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` kesin rasyonel olasılıklarla sabit ikili
Krichevsky–Trofimov öngörüsünü modeller. Herhangi bir sonlu gözlem bölümü için,
koşullu olabilirliğin üst olabilirliğe bölümünün en fazla `C(n, k)` binom katsayısı
olduğunu kanıtlar; burada `n` tüm gözlemleri, `k` ise pozitif sonuçları sayar.
Sonuçları saf hücrelere ayırmak bu sınıra ulaşır. Model ayrıca öngörü yinelemesini ve üst
olasılığın pozitifliğini kanıtlar.

Tek başına pozitif sonuçlar bilgi kazancını sınırlamaz. Saf hücrelere bölünmüş dört
pozitif ve dört negatif gözlem 70'lik bir olabilirlik oranı verir; aynı sayımları iki
dengeli hücreye karıştırmak 18/35 verir. Adlandırma maliyetleri karşılaştırmanın parçası
olarak kalır: 20'lik bir fiyat çarpanını sekiz adla çarpmak onu 70'in üzerine çıkarır.
Kesin karşı örnekler ve anlamsal ret kontrolleri bu ayrımları kayan nokta logaritmaları
olmadan denetler.

Bunlar Lean tarafından denetlenen sonlu matematiksel model kanıtlarıdır. İstediğiniz
zaman (anytime) istatistiksel bir garantiyi, yerel bir puanlayıcıyla karşılığı veya
gerçek sayımları dışa aktarılmamış bir çalışma zamanı izinden başarılı edinimi
kanıtlamazlar. Yerel yürütme ve taşınabilir Verum kanıt terimleri ayrı kanıt
gereksinimlerine sahiptir.

## Hazır değerler (literal) olmadan sayı oluşturma {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` kısmi yinelemeyi denetler: sıfır
yineleme başlangıç sonucunu korur, bir sonraki yineleme kısmi ardılı uygular ve tanımsız
bir sonuç tanımsız kalır. Tümevarım, ardılların izlediği sıfırın her matematiksel doğal
sayıyı ifade ettiğini kanıtlar. Hem yerel denetleyiciler hem de bağımsız Lean yeniden
oynatması bu yapısal çekirdeği denetler.

`VerumExternalReplay/NumeralPrograms.lean` sonucu mevcut içsel olarak tiplenmiş
(intrinsically typed) yazmaç programlarına ve bileşim teoremlerine bağlar. Kapalı
programın girdisi yoktur ve hazır değer (literal) türü boştur. Ayrı bir sınırlı
yorumlama, tam olarak bildirilen aralığa sığdığında bir sayı döndürür; maksimumdaki
ardıl tanımsızdır. İşaretsiz 64 bit bir aralık için bu, taşmanın sıfıra sarmalanması
veya sınırsız bir değer üretmesi yerine reddedilmesi anlamına gelir. Tipli-program
bağlantısı ve sınırlı aritmetik Lean teoremleridir; ek yerel ilkeller ya da bir çalışma
zamanı numaralandırıcısının bu tür her programı sonlu zaman veya bellek içinde
ürettiğinin kanıtı değildir. `VerumExternalReplay/CheckedNumerals.lean` gözlemci VM
modelinin denetimli ardılını taşma sınıflandırması, arity ve tür hataları dahil olmak
üzere bu sınırlı yorumlamaya bağlar. Genişletilmiş çalışma zamanı dışa aktarma çözücüsü
bu yönergeyi açıkça kabul eder; eski çözücü özgün sözvarlığını korur.

`verification/external/lean/check_numeral_export.py` dondurulmuş yerel sayı
programlarını, iç içe çağrıları ve sınır yürütme raporlarını VM modeline karşı denetler.
Karşılaştırma tutulan her yazmacı, dağıtım ve çağrı sayaçlarını, tamamlanma veya reddi ve
kesin durma konumu ile nedenini kapsar. Ayrıca dışa aktarılan özgün ve çözümlenen program
ağaçlarının uyuştuğunu da denetler. Dondurulmuş örnekler kapalı sayıları, en büyük
temsil edilebilir ardılı, taşmayı, yanlış arity'yi ve yanlış argüman türünü kapsar;
değiştirilen raporlar çekirdek denetiminde başarısız olmalıdır. Bunlar sonlu karşılık
denetimleridir. Taşınabilir bayt kod çözme, bağlama ve sözdizimi-hücre muhasebesi,
bellek ayırma davranışı ve çalışma zamanı numaralandırmasının tamlığı ayrı kanıt
gerektirir.

## Fiziksel geçmişler ve zamanlama {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py`, fiziksel gözlemlerinin
durumu güncellediği ve hizmet olaylarının durumu değiştirmediği bir durum makinesi için
evrensel yasaları denetler. Hizmet olaylarını silmek tam son durumu korur. Aynı durumdan
başlatılan, aynı sıralı fiziksel gözlemlere sahip iki geçmiş bu nedenle aynı sonucu
üretir. Gözlem yükleri kaynak kimliklerini ve fiziksel olay tanımlayıcılarını
koruyabilir; ne sıra ne de yük kimliği atılır.

Terimler bağımsız evren düzeylerinde keyfi durum, gözlem ve hizmet türleri üzerinde
niceleme yapar. Hem yerel denetleyiciler hem de bağımsız Lean yeniden oynatması tümevarım
kanıtlarını doğrular. Kontroller hizmet sırasında durumu değiştirmeyi, bir gözlemi
silmeyi ve gözlemleri yer değiştirmeyi reddeder. Eşleşen kaynak
`VerumExternalReplay/PhysicalTransducers.lean` dosyasıdır. Hizmet kekelemesi (service
stuttering) bu matematiksel modelin parçasıdır: teoremi bir çalışma zamanına uygulamak
kapasite, taşma ve ret davranışı dahil olmak üzere gerçek geçişleri için ayrı kanıt
gerektirir. Bir kalibrasyon algoritmasını veya istatistiksel garantiyi sertifikalandırmaz.

## Sahiplenilmiş fiziksel zaman ve yeniden başlatma {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` hazır, uçuşta (in-flight) ve
bekleyen-sonlanma aşamalarına sahip bir dağıtım saatini modeller. Bir makbuz saatin
kökeni, dönemi (episode) ve eylem öncesi yaşıyla eşleşmelidir. Gözlemlenen bir adım veya
ret yaşı bir kez ilerletir; bir sonlanma, sonlanma kapanışına kadar eski dönemi korurken
yaşı sıfırlar. Bilinmeyen teslimat sahipliği beklemede bırakır. Bir günlük girdisi
yayınlamak taahhüt edilmemiş zaman makbuzunu atılabilir kılmaz ve izlenmemiş bir dağıtım
beklemedeyken yeniden başlatmayı hâlâ engeller. Reddedilen yeniden başlatma saati ve
çağırıcının döneme-özgü yerel durumunu korur. Denetimli dönem tükenmesi asla sıfıra
sarmalanmaz.

`verification/external/lean/check_physical_clock_export.py` dondurulmuş yerel devirleri
bu işlemlerle karşılaştırır. Durum sürekliliğini, tutulan makbuzları, tüketimi, taze
yeniden başlatma kökenlerini ve izdüşürülen yeniden başlatma durumunu denetler. Tutulan
derlem (corpus) olağan yürütmeyi ve tam işaretsiz 64 bit sınırında açıkça etiketlenmiş
enjekte edilmiş aritmetik sınırlarını içerir. Kanıt gerilemeleri aksiyomları denetler ve
değiştirilmiş gözlemlerin anlamsal reddini gerektirir.

Lean dışa aktarıcısı sonlu yerel karşılık kanıtı sağlar. Tamamlayıcı kaynak-bağlı Rust
denetimleri, sembolik tam genişlikli tamsayılar ve gerçek standart kütüphane `Arc`
kimlikleri kullanarak üretim saati yöntemlerini
[Kani](https://model-checking.github.io/kani/usage.html) aracılığıyla yürütür. Koşum
takımlarının (harness) kabul ettiği girdiler boyunca ilkel sahipliği, reddedilen
yeniden başlatma korunumunu, taze kökenleri, tutulan reddedilmiş makbuzları ve sonlanma
taşmasını denetlerler. Gerekli erişilebilirlik durumları aritmetik sınırları ve ret
dallarını sınar; kasıtlı olarak bozulan korumalar, köken denetimleri ve taşma davranışı
karşı örnekler üretmelidir.

Yürütülebilir
[yerel saat gerilemesi](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)
ayrıca başarılı tüketimin `Applied` içinde tam kenarı koruduğunu, sonlanma kanıtının bir
tik ardılı üretemeyeceğini ve kabul edilen bir yeniden başlatmanın eski kökenden tutulan
noktaları geçersiz kıldığını denetler. Üretim kaynak baytları, iz derlemi tarafından
kullanılan aynı yerel derleme makbuzuyla eşleştirilir.

`verification/external/kani/rust_replay.py` kesin kaynak baytlarını, açık kaynak
seçimlerini, koşum takımlarını, araç zinciri kimliklerini ve ham doğrulama sonuçlarını
korur. Eksik yükümlülükleri, erişilemeyen sözleşme savlarını ve karşılanmayan gerekli
kapsamları (cover) reddeder. Bu dış sembolik sonuç, bir Verum veya Lean çekirdek
sertifikasından ayrıdır. Kaynak seçimi ve koşum takımı varsayımları sözleşmenin gözden
geçirilebilir parçaları olarak kalır; bir kaynak özeti (hash) bir belirtimin yeterli
olduğunu kanıtlamaz.

Bu ilkel denetimler sıralı Rust anlambilimini kullanır ve derleyiciye, standart
kütüphane/ayırıcı modeline ve çözücüye güvenir. Eşzamanlı serpiştirmeleri
(interleaving), tam organizma çağırıcı bileşimini veya yakalama özgünlüğünü
doğrulamazlar. Özel makbuz API'sinin afin disiplini Rust'ın tür denetleyicisi tarafından
zorlanır. Bildirilen yeni bir çalıştırma dış dünyanın sıfırlandığını sertifikalandırmaz ve
bu yasalar ne sonlu bir periyot ne de o dünyanın sonlu-çarpanlı bir gösterimini kurar.

## Fiziksel geçişler boyunca gözlemci çevrimleri {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean)
gözlemci sahipliği ve fiziksel-saat modellerini birleştirir. Sonlu bir faz çarpanı,
değişmezi içindeki kabul edilen her güncellemede ilerlemeli ve her sorgu için okumaları
belirlemelidir. Bir dış sorgu yaşını yankılamak bu özerklik sözleşmesini karşılamaz.
Çarpanın minimal bir periyoda sahip olması veya olası her girdiyi kabul etmesi gerekmez.

Eşleştirilmiş bir adım her iki makbuzu da tek bir tutulan dağıtım kimliğine, gerçek
girdiye, kesin gözlemci kesitine ve taahhüt edilmiş fiziksel geçişe bağlar. Bir tik,
çıpanın (anchor) tutulan durumundan ve yaşından göreli faz kaydırmasını korur. Fiziksel
yaşın periyot modülo gözlemci fazına eşit olması gerekmez. Bir sonlanma adımı yine de
gözlemci güncellemesini taahhüt eder, ardından yaş çıpasını geçersiz kılar. Kabul edilen
yeni bir çalıştırma saat kökenini değiştirir ve gözlemci durumunu korurken o çıpayı
geçersiz kılar; reddedilen bir yeniden başlatma ikisini de korur. Yeniden çıpalama
tutulan durumun gerçek fazını kullanır ve sıfır fazı üretemez.

Bunlar sahte ardıllar, yabancı dağıtımlar, bayat bellek ayırmalar ve uydurulmuş
sıfırlamalar için anlamsal ret kontrollerine sahip evrensel koşullu model yasalarıdır.
Yerel bağdaştırıcı, özel dağıtım kimliklerinin her iki makbuzu ve girdilerini
doğruladığını ve gerçek gözlemci değerlendirmesinin faz çarpanını uyguladığını kurmalıdır.
Tek başına dondurulmuş örnekler bu yükümlülükleri ibra edemez. Yasalar ne fiziksel bir
dünya periyodu ne de uygun bir çarpanın otomatik keşfini kurar.

`verification/external/lean/check_source_cycle_export.py` yerel VM hazırlık ve taahhüt
makbuzlarını yakalanan dağıtım, tüketilen fiziksel makbuz ve uygulanan saat geçişiyle
birleştirir. Tam taşıyıcı değerlerini ve yürütme raporlarını, kesin bellek ayırma
kimliklerini, genel denetimi, bekleyen yarımları ve yeniden başlatma korunumunu denetler.
Yanlış bir eylem, yalnızca özerk bir güncelleme aynı ardıl değeri üretiyor diye geçerli
bir çift hâline gelemez.

Desteklenen ilkel ve sözlüksel-çağrı (lexical-call) programları için bağdaştırıcı tüm
istekli girdi ayak izini bağımsız olarak denetler ve dışlanan dış girdilerdeki
değişiklikler altında yürütme uyumunu kanıtlar. Kullanılmayan bir dış okuma yine de bu
sertifikayı engeller. Tek başına dışa aktarılan özerklik bayrağı hiçbir kanıt sağlamaz.
Argüman sabit ilkel anlambilim ve bağımsız olarak geçerli bağlamalar kullanır; yabancı
etkiler, yakalama özgünlüğü ve tam çağırıcı kapsamı uygulama yükümlülükleri olarak kalır.

Gecikmeli üyelik yeniden oynatması, geçen güncellemeleri kaydedilen taahhüt zincirinden
türetir ve sınırlı özetini ile son taşıyıcı indisini denetler. Özette geçmiş çıkarımı
yapmaz. Yerel iş makbuzları hibelerini korumalıdır; yürütme raporları yerel kaynak
borçlandırmasını yeniden yapılandırdığını iddia etmeden açık doğrulama bütçeleri
kullanır. Atlanan önekler ve sentetik kontroller açık kanıt kapsamları olarak kalır.

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean)
gecikmeli bir üyelik sonucunun bir başlangıç yolu ve tekrarlayan bir çevrimi olan kapalı
belirlenimci bir geçiş çizgesini nasıl izleyebileceğini kanıtlar. Son durumu `c` indisine
dönen `N` boyutundaki bir taşıyıcı için `k` sayıda güncellemeyi `min(k, N)` ve
`k mod (N - c)` ile temsil eder. Taşıma yasası çevrim modülünü uygulamadan önce
başlangıç yolunu korur, her taşıyıcı indisinden çalışır ve kesin artımlı bileşimi
kanıtlar. Korumalı aritmetik depolanan değerleri sınırlar ve iki tam genişlikli
kalıntıyı toplamaktan kaçınır.

Bu özet benzersiz bir geçmişi veya taahhüt sayısını değil, bir geçiş fonksiyonunu temsil
eder: tam çevrim turları aynı özete sahip olabilir. Gerçek sahiplik ve revizyon
denetimleri yine de taahhüt edilen güncelleme başına bir artışı zorlamalıdır. Kanıt
gecikmeli analizi taşımak için bir aritmetik sözleşme sağlar; yerel zamanlama
ilerlemesini, uygulama karşılığını veya fiziksel bir dünya çevrimini kurmaz.

[Derleyici destekli aritmetik yeniden oynatma](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)
dondurulmuş bir yerel taşıma uygulamasını bu modele bağlar. Seçilen gerçek Rust kaynağını
MIR'e derler, desteklenen işaretsiz işlemlerini ve denetim akışını çevirir ve ortaya
çıkan aritmetiği Lean ile denetler. Kanıt kement (lasso) değişmezini sağlayan tüm 64 bit
durumları ve keyfi mantıksal geçen sayımları kapsar. Taşma korumaları, sıfıra bölme
denetimleri ve özgün üyelik başarısızlığı açık kalır. Yerel sınır denetimleri ve ayrı
derlenen anlamsal mutasyonlar evrensel kanıtı tamamlar.

Bu bağdaştırıcı kısıtlı çevrimsiz bir skaler alt kümeyi destekler ve desteklenmeyen
yönergeleri reddeder. Rust derleyicisi, gözden geçirilmiş kaynak seçimi ve MIR çeviricisi
güvenilir ön uç bileşenleri olarak kalır; Lean çekirdeği çevrilmiş kanıtı denetler. Bu
tamamlayıcı sonucun henüz yerel bir Verum sertifikası yoktur. Rust makine kodunu, genel
yabancı programları veya özeti ilerletip tüketen çağırıcıları sertifikalandırmaz. Zaman
aşımları ve araç hataları sonuçsuz kalır ve anlamsal bir ret kontrolünü karşılayamaz.

## Kanonik oluşturma bölümleri {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean`, alt geliş kimliklerinden oluşan boş olmayan her
sonlu demeti en büyük kimliğine ve bu en büyük değere ulaşan ilk konuma göre böler.
Çıpadan önceki konumlar kesin olarak en büyük değerin altında değişir; ondan sonraki
konumlar en büyük değere eşit olabilir. Yapıcı seçici, tekrarlanan en büyük değerler
dahil olmak üzere keyfi arity için tam kapsam ve ayrıklık kanıtlar.

Ağaç-boyutu sınırı gibi kesin bir kabul yüklemi, kabul edilen demetler için bu benzersiz
bölümü korur. Bu, önce tam bir boyut katmanı gerektirmeden sonlu Kartezyen bölgelerin
artımlı olarak zamanlanmasına olanak tanır. Yasalar değişmez kimlikler ve matematiksel
bölümle ilgilidir; yerel taşma işlemesini, zamanlayıcı adaletini, kaynak sınırlarını
veya üretilen programların doğruluğunu kurmazlar. Boş demetler ayrı bir sıfırlı-kurucu
durumu gerektirir.

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean)
sıralı alternatif blokları ve Kartezyen yönerge sözcükleri için sıralamaları (rank)
kanıtlar. Bir alternatif `pool^arity × product(child cardinalities)` ad kaplar. İlkel ve
önceden yakalanmış çağrı alternatifleri bir çocuk ağırlığına sahiptir; boş bir çocuk
ailesi tüm alternatif bloğunu boş yapar. Yalnızca düz bir alt küme seçmek özgün
kataloğun tam ağırlıklı tabanlarını (radix) korur.

Yasalar kapsamı, birebirliği (injectivity) ve sıra sınırlarını,
`rank′ = rank × radix + digit` aritmetik adımını ve çıktı seçimi dahil ayrık kümülatif
uzunluk bloklarını kurar. Önceki adreslerin numaralandırılması gerekmez. Çocuk sayımları
kesin olmalıdır: doymuş alt sınırlar bir sıra sayısını (ordinal) belirlemez. Bu yasaları
bir çalışma zamanına uygulamak ek olarak yerel numaralandırması ve kodlamasıyla aynı
değişmez kataloğu, çarpan sahipliğini ve sıralamayı gerektirir.

## Sürdürülebilir işle FIFO hizmeti {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` paylaşılan FIFO hizmet modelini baş-tutmalı
(held-head) mikro adımlarla genişletir. Seçilen sahip başta kalırken gelişler sona
eklenir; tamamlanan bir kuantum o sahibi kaldırır veya önceden kabul edilmiş gelişlerin
arkasına yeniden kuyruğa alır. İş veya depolama reddi kuyruğu korur ve tamamlanmış hizmet
sayılmaz.

Sonlu bir kuyrukta zaten bulunan bir sahip, araya giren her kuantumun sonlu bir
tamamlanma tanığına sahip olması koşuluyla, başlangıçtaki her öncülü artı kendisi için
bir kuantum içinde tamamlanmış hizmet alır. Bu öncülün uygulanması tutulan depolamayı,
sonunda kullanılabilir iş ve depolama hibelerini, sonlu dondurulmuş girdileri ve sonlanan
ilkel geri çağırmaları gerektirir. Keyfi duraklatma önekleri hiçbir hizmet garantisi
sağlamaz. Sınır tamamlanan kuantumları sayar; sabit bir gecikme, garantili aday kabulü,
sabit bellekte sınırsız tutma veya Rust iyileştirmesi sağlamaz.

`VerumExternalReplay/WorkDrain.lean`, geri çağırmanın mevcut iş hibesini kullanarak bir
dış hizmet ziyareti için muhasebeyi kanıtlar. Pozitif bir hibe geri çağırmaya
değiştirilmeden geçirilir; kalan işi artmamalıdır. Hiçbir şey harcamazsa devir bir birim
tüketir. Aksi takdirde ek ücret yoktur. Tam ziyaret maliyeti `max(1, harcanan yerel iş)`
olup kesin olarak daha küçük, negatif olmayan bir kalana sahiptir. Bu dış ücret bir geri
çağırma içindeki ücretsiz faz değişikliklerini yeniden faturalandırmaz.

Kabul edilen herhangi bir sonlu dizi için, ziyaret maliyetleri artı son kalan özgün
hibeye eşittir. Hem toplamları hem de ziyaret sayısı bu hibeyle sınırlıdır; bitişik
turlar eşitliği korur. Sıfır hibeler hiçbir ziyareti kabul etmez. Yönetimsel ek yük hibe
bölümlemesine göre değişebilir. Bu aritmetik yasalar geri çağırma sonlanmasını, sahiplik
korunumunu veya yerel uygulama karşılığını kurmaz.

## Hesaplamadan önce kanıt ayırma {#reserving-evidence-before-computation}

Ertelenmiş bir hesaplama, kanıt bütçesini belirleyen bildirimi korumalıdır.
`verification/certificates/check_predeclared_evidence.py` artan, birebir ayırma
indisleri, tamamlanmada değişmeyen ayırmalar ve bir indisi iade etmeden ret için model
yasalarını denetler. Bildirim değişmez bir değerdir: kaynağı, kökeni, kalibrasyon
sonunu, imzayı, aile adresini ve ölçütü içerebilir. Hesaplamaları farklı bir sırada
tamamlamak onlara yeni ayırma indisleri atamaz.

Sıralı arabellekler ayırmalarını ve kesin satır dizilerini korur. Toplu işler eklemek
birleştirmeyle bileşir; duraklatmak öneki değiştirmeden bırakır ve aktarım bu öneki
korur. Ayrı bir doğrulama arabelleği sağlanan bir seçim sınırında boş olarak başlar. Bu
yapısal yasalar hem yerel denetleyiciler hem de bağımsız Lean yeniden oynatması
tarafından denetlenen taşınabilir kanıt terimlerine sahiptir.

`VerumExternalReplay/PredeclaredEvidence.lean` ayrıca kesin kabul ve risk-muhasebesi
yasalarını da kanıtlar. Kaynak-bağlı geçişi yabancı kaynakları, artmayan satır sıra
sayılarını ve tükenmiş kapasiteyi reddeder. Kalibrasyon son tüketilen satırı kaydeder; bu
nedenle deneme satırları kesin olarak daha büyük sıra sayılarına sahip olmalıdır. Seçim
bir sonraki fiziksel sıra sayısını kaydeder: doğrulama, aynı kaynak, sıralama ve kapasite
denetimlerini korurken o sıra sayısını ve sonrakileri kabul eder.
`1 / ((j + 1) * (j + 2))` rasyonel dağılımı, atlanan ayırmalara sahip önekler dahil olmak
üzere en fazla bir toplam sonlu-önek kütlesine sahiptir. Bu aritmetik ve kabul
uzantıları Lean kanıtlarıdır; yerel terim denetleyicisinde ek aritmetik ilkeller
değildirler.

`verification/external/lean/check_predeclared_export.py` dondurulmuş bildirim ve seçim
anlık görüntülerini bu yasalara karşı denetler. Bildirim kimliğini, yerel ücretli sıra
sayılarını, tutulan kaynağı ve kökeni, sıralı örnek öneklerini, kapasiteyi, önbelleğe
alınmışa karşı bağımsız türetilmiş girdileri ve doğrulama kabulünü karşılaştırır.
Reddedilen bir seçim öncesi satır için, olağan kaynak, sıra ve kapasite korumalarının onu
kabul edeceğini, seçim sınırının ise onu reddedip arabelleği koruduğunu denetler. İlk
taze satır, sınır uygulanarak aynı korumalardan geçmelidir. Eksik bir imza eksik kalır;
eşleşen null alanlar bir imza kuramaz. Rapor, ret tanılama metni, dönemler arası yedek
kaynaklar, ölçüt anlambilimi ve kesin dilbilgisi kardinalitesi dahil doğrulanmamış
yükümlülükleri listeler.

Modeli bir programa uygulamak gerçek dondurulmuş bildirim, satır kökeni, kaynak retleri
ve seçim sınırı için dışa aktarılmış tanıklar gerektirir. Model tek başına bir çalışma
zamanı kaynağının tekil tüketimini, istatistiksel bağımsızlığı veya doğrulamanın
fiziksel seçimden sonra başladığını kurmaz.

## Güvenilmeyen girdiler ve sınırlar {#untrusted-inputs-and-limits}

Güvenilmeyen yapıtlar için süreç bağdaştırıcısını kullanın. Terimleri ayrıştırmadan önce
taze bir alt süreç başlatır, devralınan ortam değişkenlerini temizler ve tamamlanma, hata
veya zaman aşımında alt süreci toplar (reap). Üst süreç çalışanın mantıksal profilini,
denetleyici kimliğini, kaynak ilkesini ve sonuç tutarlılığını doğrular. Kanıt üstverisi
doğrulayıcının bütçesini seçemez veya büyütemez.

Varsayılan kabul ilkesi 1 MiB girdiye, 65.536 terim ve evren düğümüne ve 128 mantıksal
yapısal derinliğe izin verir. Yinelemeli bir JSON zarf denetimi kod çözmeden önce
fiziksel iç içe geçmeyi sınırlar; mantıksal sınırlar ayrı denetlenir.
`verum_source_proof`, aynı yinelemeli `O(1)`-yığın JSON zarf denetimini
(`REPORT_JSON_NESTING_LIMIT` / `RECEIPT_JSON_NESTING_LIMIT`)
`SourceReport::decode_bounded` ve `SourceReport::decode_for` içindeki `AdmissionLimits`
yapısal sınırlarıyla birlikte uygular; böylece 128 JSON kapsayıcısından daha derin
geçerli serileştirilmiş kanıt raporları ve kalıcı Studio makbuzları, sabit bir 128
kapsayıcılı ayrıştırıcı tavanına takılmadan sıradan yığınlarda temiz biçimde çözülür.
Varsayılan çalışan ilkesi beş saniye duvar saati süresi, üç saniye CPU süresi, 16 MiB
yığın, 64 KiB çıktı ve 512 MiB bellek sonlandırma eşiğine izin verir. Bunlar matematiksel
teoremlerin boyutu üzerindeki sınırlar değil, doğrulayıcı varsayılanlarıdır.

Çağırıcılar bir ilkeyi açıkça seçer. Yukarıdaki özdeşlik örneği için:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

CLI ayrıca `--max-bytes`, `--max-depth`, `--cpu-seconds`, `--memory-bytes`,
`--stack-bytes` ve `--output-bytes` seçeneklerini de kabul eder. Gömülü tümleştirmeler
bir `limits::ReplayLimits` değeriyle `process::replay_with_limits` kullanır. Doğrudan
güvenilir yeniden oynatma bir `limits::AdmissionLimits` ile
`admission::replay_with_limits` kullanır. Açık ilkeler sessizce varsayılanlara kırpılmaz.
Devralınan işletim sistemi sınırları çalışanın kaydettiği daha katı tavanlar
dayatabilir. Desteklenmeyen süreç-sınırı yapılandırmaları sınırsız yeniden oynatmaya
geri dönmez.

Raporlar `accepted`, `rejected`, `unsupported`, `resource_exhausted` ve `inconclusive`
durumlarını ayırt eder. Yapısal veya bilinen bir süreç bütçesi tükenmesi
`resource_exhausted`; erişilemeyen bir çalışan, çökme veya geçersiz çalışan yanıtı
`inconclusive` olur. Çıkış kodları kabul için 0, ret için 1, desteklenmeyen istek veya
kullanım hatası için 2, kaynak tükenmesi için 3 ve sonuçsuz durum için 4'tür. Ne tükenme
ne de sonuçsuz durum teoremin yanlış olduğunu kurar. Bütçeyi artırmak daha fazla denetim
çalışmasına yetki verir; eksik kanıt delili sağlamaz.

Adres-alanı sınırlarını destekleyen Unix sistemleri seçilen sınırı uygular. macOS
örneklenmiş yerleşik-bellek (resident-memory) izleme kullanır: eşik örnekler arasında
aşılabilir ve anlık bir bellek ayırma garantisi değildir. Kesin bir toplam bellek sınırı
gerektiren dağıtımlar, çalışan hizmetini ek olarak işletim sistemi veya kapsayıcı
düzeyinde kısıtlamalıdır.

Yerel yeniden oynatma bir yargıyı önce açık yerine koyma ile, ardından değerlendirme ile
normalleştirme yoluyla denetler. Her algoritma hâlâ kurması gereken tipleme öncüllerini
açık bir iş yığınında izler. Bir türetme öncül bütçesini tüketirse rapor
`derivation_limit` tanılama koduyla `resource_exhausted` taşır. Yerine koyma denetleyicisi
zayıf-baş indirgemesi (weak-head reduction) adımlarını tükettiğinde ayrıca
`normalization_limit` bildirir. Her iki sonuç da yargıyı açık bırakır.

Bağımsız Lean yeniden oynatması kendi tipleme kurallarını çalıştırır ve kendi kaynak
sınırlarını bildirir. Özyineleme-derinliği bütçesi ile yerel denetleyicilerin öncül ve
indirgeme bütçeleri farklı işlemleri sayar. CPU süresini ve belleği de sınırlamak için
güvenilmeyen girdide yalıtılmış yeniden oynatma kullanın.

Taşınabilir sertifika kontrolleri yerel ve bağımsız denetimden tamamlanmış anlamsal
kararlar gerektirir. Boş bataryalar, desteklenmeyen sonuçlar, tükenen denetimler ve
tutarsız raporlar geçidi başarısız kılar. Ayrımsal (differential) kampanyalar ayrıca boş
olmayan iş ve en az iki ayrı kayıtlı denetleyici gerektirir. Algoritmalar arasındaki uyum
gerileme kanıtıdır; çekirdeğin sağlamlığının kanıtı değildir.

Taşınabilir yeniden oynatma makbuzları taze bir çağrı UUID'sini tam bataryaya, beklenen
sonuçlara, temellere, üretici kaynaklarına ve denetleyici yürütülebilir dosya
özetlerine (hash) bağlar. Otomatik iş akışları için çağırıcı tarafından üretilmiş taze
bir UUID ile `--run-id` kullanın; yeniden denemede asla yeniden kullanmayın. Yayınlama
atomik değiştirme kullanır. Kesintiye uğrayan iş `running` veya `failed` kalır ve
çalıştırma başına makbuzlar raporun yanındaki `.runs` dizininde yer alır. Tüketiciler
beklenen çalıştırma kimliği, istek bildirimi (manifest) ve süreç çıkış kodu ile
`certificate_runner.require_replay_report` kullanır. İstek karşılaştırması her derinlikte
kesin JSON değerlerini korur: `true`, `1` ve `1.0` birbirinin yerine geçemez. Tek başına
bir yol, eski bir makbuz veya bir çıkış kodu istenen yeniden oynatmanın tamamlandığını
kuramaz.

Eski CLI denetim yapıtları böyle bir girdi/çalıştırma bağlamasına sahip değildir.
`verum audit --bundle` geçerli geçit yürütme durumunu ve yürütülebilir dosya kimliğini
kaydeder ve bu dosyaları kanıt olarak yüklemez. `checks_passed` alanı yapılandırılmış
geçit yürütmesini açıklar; `l4_load_bearing` yanlıştır (`false`). Bağımsız kanıt kabulü
hâlâ kesin bir bildirim, varsayımlar ve denetlenmiş bir sertifika gerektirir.

Evren düzeyleri kompakt serileştirme için sınırlı tamsayılar ve daha büyük değerler için
yapılandırılmış ardıllar kullanır. Tamsayı genişliği evren hiyerarşisini sınırlamaz. Hem
yerel algoritmalar hem de bağımsız Lean yeniden oynatması, taşma muafiyetleri olmadan
iddia edilen türün türü (kind) dahil olmak üzere bu düzeylerde olağan oluşumu denetler.
Lean ardıl teoremi kesin artışı ve sıkı büyümeyi kanıtlar. Gerçek kompakt-kaydırma
uygulaması yapısal olarak tamdır (total); Lean kesin anlamlandırmayı (denotation),
sınırlı iletim hattı hazır değerlerinin korunmasını ve bildirilen iletim hattı-tanım
kümesi koşulları altında ortak bir kaydırmanın sadeleştirilmesini kanıtlar. Önek çıkarma
ve kaldırma da yapısal olarak tamdır. Lean, mevcut bir öneki kaldırmanın tam olarak o
miktarı çıkardığını, geçerli iletim hattı hazır değerlerini koruduğunu ve önek geri
eklendiğinde özgün anlamlandırmayı geri yüklediğini kanıtlar. Kullanılabilirlik koşulu
esastır: fazla kaldırma, kesilmiş (truncated) doğal sayı çıkarmasıyla gerekçelendirilmez.
Maksimum düzleştirme ve yeniden birleştirme Lean denetleyicisinde tam fonksiyonlardır.
Kanıtları boş girdi ve sıfır kaldırma dahil tam sonlu maksimumu korur ve geçerli-girdi
koşulları altında geçerli iletim hattı sözdizimini muhafaza eder. Bu yasalar tüm düzey
normalleştiricisinin veya tür denetleyicisinin sağlamlığını kurmaz.

## Kanıtın kapsamı {#scope-of-the-evidence}

Kabul, tam olarak sağlanan biçimsel yargıyla ilgilidir. Düz yazı bir teoremin doğru
çevrildiğini, bir çalışma zamanı programının matematiksel bir modeli uyguladığını veya
dış alıntıların ve çizge kenarlarının geçerli öncüller olduğunu sertifikalandırmaz.
Kaynak ayrıntılandırması ve içe aktarılan kuramlar ayrı sözleşmeler ve kanıtlar
gerektirir.

Bir bilgi sistemi yeniden oynatma sonuçlarını tam kaynak yapıtına, revizyona ve
denetleyiciye bağlamalıdır. Değişen baytlar başka bir yeniden oynatma gerektirir.
Başarılı doğrulama iddia eden içe aktarılmış JSON'a, denetleyiciyi çalıştırmak yerine
asla güvenilmemelidir. Bağımlılık güncelliği ve kanıt geçerliliği ayrı özelliklerdir: tek
bir kesin bildirimin kanıtı düzenlenmiş bir bildirimi gerekçelendirmez.
