---
sidebar_position: 11
title: Referanslar
description: "Verum dokümantasyonu: Referanslar."
locale: "tr"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/tr/docs/language/references"
---

# Referanslar {#references}

Verum’da üç referans katmanı artı ham işaretçiler vardır. Referans
sözdizimi bir güvenlik yükümlülüğü seçer; yürütme arka ucunu seçmez veya
referans verilen değerin sahipliğini aktarmaz.

| Biçim | Geçerliliği kim belirler? |
|---|---|
| `&T` / `&mut T` | Yönetilen referanslar gerektiğinde çalışma zamanı CBGR doğrulamasını kullanır. |
| `&checked T` / `&checked mut T` | Gerekli kanıtı derleyici kurmalıdır. |
| `&unsafe T` / `&unsafe mut T` | Geçerlilikten programcı sorumludur. |

Bunlar yorumlayıcı/doğal [yürütme kiplerinden](/tr/docs/architecture/runtime-tiers)
bağımsızdır. Aşağıdaki bellek yerleşimleri her indirgenmiş referans için
kararlı bir yabancı işlev ABI’sini değil, CBGR çalışma zamanı yapılarını
tanımlar.

## Bir bakışta sahiplik ve ödünç alma {#ownership-and-borrowing-at-a-glance}

| Biçim | Sahiplik | Güvenlik denetimi | Tipik kullanım |
|---|---|---|---|
| `T` | Sahip olunan değer (değer-ile-kopyalama / `affine` için taşıma) | Derleme zamanı | Varsayılan veri aktarımı ve yerel değerler |
| `&T` / `&mut T` | Ödünç alınan yönetilen referans | CBGR başlık denetimi (~1.2–1.7 ns; `< 15 ns` bütçe) | Her yerde varsayılan ödünç alma |
| `&checked T` / `&checked mut T` | Ödünç alınan statik referans | Derleyici kaçış kanıtı (0 ns) | Yerelliği kanıtlanmış sıcak döngüler |
| `&unsafe T` / `&unsafe mut T` | Ödünç alınan denetimsiz referans | Programcı güvenlik kanıtı (0 ns) | Denetlenmiş güvensiz iç yapılar ve çekirdekler |
| `Heap<T>` | Tekil yığın ayırması | CBGR başlığı + deterministik düşürme (drop) | Özyinelemeli türler, kararlı sabitlenmiş adresler |
| `Shared<T>` | Atomik referans sayımlı yığın sahibi | Atomik refcount + CBGR | Görevler arasında paylaşılan değişmez / iç-değişebilir durum |
| `*const T` / `*mut T` | Ham C-ABI işaretçisi | Çözmek için `unsafe` gereklidir | FFI sınırları (`extern "C"`) ve MMIO |

## Katman 0 — `&T` (yönetilen) {#tier-0-t-managed}

Varsayılan katman. Şunlardan oluşan 16 baytlık bir referans (`ThinRef<T>`):

- nesneye işaret eden 8 baytlık bir işaretçi;
- 4 baytlık bir nesil etiketi;
- 4 baytlık çağ/yetki (epoch/capability) üst verisi.

Boyutsuz türler (dilimler, `dyn Protocol`) için referans, ek bir uzunluk
veya vtable işaretçisi taşıyan 32 baytlık bir `FatRef<T>`’dir.

**Her referans çözme (dereference)**, nesnenin başlığına karşı `< 15 ns`
tasarım hedefi bütçesiyle bir CBGR denetimi gerçekleştirir (kaçış analizi
referansı `&checked T` katmanına yükselttiğinde `0 ns` düzeyine indirilir).
Nesil ilerlemişse, denetim bir `UseAfterFreeError` ile sonlandırır.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**Derleyici referansın sarkan (dangling) olamayacağını kanıtlayabildiğinde**,
kaçış analizi (escape analysis) referansın kullanımları için denetimli
katmanı seçebilir ve çalışma zamanı doğrulamasını ortadan kaldırabilir.
Yükseltme, gerçek referans akışına dayanan derleme zamanı bir karardır;
tek başına kısa bir örnek yükseltmenin kanıtı değildir.

Değerle geçirilen bir kayıt, değiştirilebilir bir referans tutabilir.
Örneğin, `entry.current` kayıt alanı `&mut Cell` türündeyse, `self` alan
bir metot `self.current.value` alanına atama yapabilir. `self.current`
içindeki referansı değiştirmek kayda değiştirilebilir erişim gerektirir.
Kaydı `&Entry` üzerinden ödünç almak bu yol boyunca okuma erişimi verir.

## Katman 1 — `&checked T` (sıfır maliyetli) {#tier-1-checked-t-zero-cost}

İşaretçinin kullanıldığı süre boyunca canlı olduğuna dair **derleme zamanı
kanıtına** sahip ham 8 baytlık bir işaretçi.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T`, derleyici tarafından kanıtlanmış bir referans gereksinimini
ifade eder. Yaşam süresi ve takma ad (aliasing) olgularının analize açık
olduğu sınırlarda kullanışlıdır. Keyfi belleği güvenli kılan bir tür
dönüşümü değildir ve işaretçi güvensiz koddan kaynaklandığında çağıranın
yükümlülüklerini ortadan kaldırmaz.

`&checked T` tipik olarak şu durumlarda kullanılır:
- referans çözme başına bir CBGR denetiminin bile ölçülebilir ek yüke
  dönüştüğü sıcak yollarda (kare başına milyarlarca yineleme);
- çağıranın doğal olarak kısa ömürlü bir referans sağladığı işlev sınırlarında;
- derleyicinin kaçış analizinin sağlam olduğu jenerik sayısal / yineleyici
  kodlarında.

## Katman 2 — `&unsafe T` (siz kanıtlarsınız) {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T`, `&checked T` ile aynı 8 baytlık yerleşime sahiptir ancak
derleyici kanıtı gerektirmez. Bir tane oluşturmak, geçirmek ve saklamak
güvenlidir; **referansı çözmek** bir `unsafe { ... }` bloğu gerektirir.

`&unsafe T`’yi şu durumlarda kullanırsınız:
- C koduyla arayüz oluştururken;
- derleyicinin, sağlandığını bildiğiniz bir özelliği gerçekten
  doğrulayamadığı durumlarda (örneğin bellek eşlemeli bir bölgeden
  kaynaklanan bir işaretçi);
- `core.mem` içinde temel öğeler yazarken.

Uygulama kodunda `&unsafe T` nadir olmalıdır — tipik olarak yükümlülüğü
açıklayan bir yorumla tek bir işlevle sınırlandırılır.

## Metot alıcıları olarak katmanlar {#tiers-as-method-receivers}

Bir metodun alıcısı, diğer herhangi bir referansla aynı şekilde bir katman alır:

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Katman 0
    fn read_fast(&checked self) -> Int { self.value } // Katman 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Katman 2
}
```

Üçü de metottur ve aynı şekilde çağrılır — `c.read_fast()`. Katman,
referans güvenliği yükümlülüğünü değiştirir. Metot araması yine alıcının
bildirilen türünü kullanır.
Sahiplik alan bir alıcı (`%self`) ve değerle geçirilen bir alıcı (`self`) da
metottur; yalnızca hiç alıcısı olmayan bir işlev ilişkili bir işlevdir ve
`Counter.new()` şeklinde çağrılır.

## Zorlama kuralları {#coercion-rules}

```
&checked T   ≤   &T             (otomatik genişletme)
&unsafe T    ≤   &checked T     (`unsafe` gerektirir)
&T           ↛   &checked T     (kanıt gerektirir)
&T           ↛   &unsafe T      (`unsafe` gerektirir)
```

## Bir sarmalayıcının içinden erişim — `Deref` {#reaching-through-a-wrapper-deref}

`Deref`, bir sarmalayıcıyı bir `Target` ile ilişkilendirir ve o hedefe bir
referans sağlar. Alan erişimi, dizinleme ve metot araması bu ilişkiyi
izleyebilir. Açık `(*wrapper).method()` yazımı ara referans çözmeyi
kaynak kodda görünür kılar.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

Bu bildirimde `Boxy<Item>`, `Target = Item` değerine sahiptir. `Item`
olmaz: sarmalayıcı kendi türünü ve üzerinde bildirilen tüm metotları
korur. Alıcıya ait metotlar, bir `Deref` zinciri üzerinden aramaya göre
önceliklidir. Değiştirilebilir bir işlem ayrıca uygun değiştirilebilir
referansı ve `DerefMut` sözleşmesini gerektirir; `Deref` tek başına
mutasyon yetkisi vermez.

Bir `Deref` uygulamasının hedefini ödünç almak için `&*guard` kullanın.
Bağlama değiştirilebilir ise ve türü `DerefMut` uyguluyorsa, `&mut *guard`
aynı hedefi münhasıran ödünç alır. Bu referans üzerinden yapılan yazmalar,
ödünç alma sona erdikten sonra da koruyucu (guard) üzerinden görünür kalır.

Çağıranın jenerik sınırları, sarmalayıcı üzerinde koşullu bir uygulamanın
kullanılabilir olup olmadığını belirler. `T: Clone` bulunan bir işlevdeki
`value: &Maybe<T>` için `value.clone()` çağrısı `Maybe<T>` döndürür. Mevcut
bir değer yükünü bir kez klonlar. Boş bir değer `None` döndürür.

Bir `Deref` hedefi, sarmalayıcının kendisi sahiplenilmiş olsa bile ödünç
alınır. Bu nedenle, benzeşik (affine) veya doğrusal bir hedefi değerle alan
bir metodu çağırmak, `Deref`’in sağlamadığı sahipliği gerektirir. `&self`
alan metotlar hedefi tekrar tekrar inceleyebilir. Bu ayrım referans takma
adları ve iç içe referans çözmeler boyunca da geçerlidir.

`Heap<T>` ve `Shared<T>` bu ilişkiyi standart kütüphanede bildirir. Benzeşik
bir koruyucu `Drop` uyguladığında, onun `Deref` veya `DerefMut` uygulaması
aracılığıyla elde edilen bir referans yalnızca koruyucu canlı olduğu sürece
kullanılabilir. Bu durum, koruyucu kendisinden daha uzun yaşayan verilere
bir referans sakladığında da geçerlidir. Koruyucu kapsamdan çıkmadan önce
korunan değeri okuyun veya güncelleyin.

**Bilinen sınırlama:** nitelemeli sarmalayıcı alıcıları, zincirlenmiş metot
sonuçları ve `Deref` üzerinden iç içe alanlar bazı derlemelerde hâlâ
derleyici boşluklarına sahiptir. Özellikle, yorumlayıcıda çalışan doğrudan
bir erişim, içe aktarılmış bir jenerik zincirin doğal derleme boyunca türünü
koruduğunu kanıtlamaz. Doğrulama altındaki düzeltmeler genel bir uyumluluk
garantisi değildir.

## Nitelemeli tür kimliği {#qualified-type-identity}

Nitelemeli bir ad, türün yanı sıra bildiren modülü de tanımlar. Türü
bağlamak (`mount`), o kimlik için yerel bir yazım sunar:

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

Burada `Shared<AtomicBool>`, nitelemeli yazımla aynı tür argümanına başvurur
çünkü açık `mount` bildirimi `AtomicBool`’u o bildirime çözümler.
`Shared<Int>` farklı bir örneklemedir. Aynı kısa ada sahip bir tür bildiren
iki ilişkisiz modül, bu türleri birbirinin yerine kullanılabilir yapmaz.

Aynı kimlik kuralı referansların içinde ve iç içe jenerik argümanlarda da
geçerlidir. Hedeflenen bildirimi netleştirmek için modül sınırlarında açık
`mount` ifadeleri veya nitelemeli adlar kullanın; niteleme bir dönüşüm
gerçekleştirmez. Bkz. [modüller](/tr/docs/language/modules).

**Bilinen sınırlama:** içe aktarılmış imzalar ve kaynakta nitelenmiş
referans parametreleri, bazı derleyici yollarında hâlâ eksik tür kimliği
yayılımına sahiptir. İlişkisiz bir türü kabul edilebilir kılmak için tür
adını kısaltmayın veya bir alan-tahmin tanılamasını derleyicinin doğru
kayıt yerleşimini seçtiğinin kanıtı olarak görmeyin.

## Kaynak yaşam süresi {#resource-lifetime}

Bir işlev parametresi veya sonucu `Int` gerektirdiğinde, ödünç alınmış bir
tamsayı alabilir. Örneğin, `fn slot(n: &Int) -> Int` olarak bildirilen bir
işlev `n` döndürebilir ve çağıran bunun sonucunu bir dizi dizini olarak
kullanabilir. Bu şekilde geçirilen kısıtlamasız bir kayıt bağımsız bir
kopya sağlar. Seçilen türü `&T` olan bir parametre ise referansı ve erişim
izinlerini korur.

Bir kayıt, çağıranın sahip olduğu depolamaya yönelik bir dilim tutabilir.
Bir `data: &[Int]` alanı için `&cursor.data[i]`, o depolamanın bir öğesini
ödünç alır. `&cursor.data[start..end]` aynı yaşam süresi sınırıyla bir
aralığı ödünç alır. Yerel bir imleç, destekleyici depolama canlı kaldığı
sürece her iki değeri de döndürebilir. `&cursor.data` almak, imlecin
kendisindeki tanımlayıcı alanını ödünç alır. Birden çok dönüş noktasına
sahip bir metot, dönen her dalda yaşam süresi sınırını sağlamalıdır.

Bir metot, bir listede saklanan bir öğenin bir alanını ödünç alabilir.
Örneğin, `row = &rows[i]` iken `row.0` üzerindeki `clone` metodu kendi
alanına bir referans tutan bir değer döndürebilir. Kopya bu referansı
tuttuğu sürece kaynak liste canlı kalmalıdır.

`@noescape &mut self` ve `@noescape other: &Holder<T>` alan bir metot,
tutucuların herhangi birinde zaten saklanan bir referansı döndürebilir.
Her iki ödünç alma da çağrı döndüğünde sona erer. Referans verilen değer
canlı kaldığı sürece çağıran, sonucu kullanırken alıcıyı tekrar ödünç
alabilir.

Bir yoklama çerçevesi (polling frame), bir çalışanı münhasır referansla
tutabilir ve çalışanın metoduna ayrı bir geçici çalışma (scratch) alanı
geçirebilir. Çalışan zaten tuttuğu bir `&Int` döndürürse, çağıran çerçeve
tüketildikten sonra da bu referansı saklayabilir. Özgün tamsayı canlı
kalmalıdır. Kendi durumunda scratch’e bir referans saklayan bir çalışan,
scratch’e sahip olan çerçeveden daha uzun yaşayacaktır. Derleyici, metot
sahipli bir tamsayı döndürdüğünde bile bu çağrıyı reddeder. Jenerik bir
çağıran, protokolü ve çerçeveyi derlenmiş bir arşivden içe aktardığı
durumlar dahil olmak üzere seçilen çalışan uygulamasını denetler.

Bir varyant içinde döndürülen bir kapanış, yakalanan her değeri korur.
`fn command(&self) -> Job` olarak bildirilen somut bir protokol metodu,
`let n = self.n` ile bir `Int` alanını kopyalayabilir ve `Job.Run(move || n)`
döndürebilir. Komut, model kapsam dışına çıktıktan sonra çalışabilir. `n`,
`&Int` türünde bir alansa, alanı kopyalamak özgün referansı korur. Gösterdiği
hedef, komutun son kullanımına kadar canlı kalmalıdır. Bir `Int` alanı için
`&self.n` almak modelin kendisini ödünç alır ve komut ödüncü tuttuğu sürece
o alanın değiştirilmesini engeller. Bu yaşam süresi denetimleri, çağıran
uygulamayı derlenmiş bir arşivden içe aktardığında da geçerlidir.

Bir referans bir değere erişimi ödünç alır; o değerin nasıl yok edileceğine
kaynak sahibi karar verir. `&T` geçirmek, bir sarmalayıcının referansını
çözmek veya bir adresi dönüştürmek yeni bir sahip oluşturmaz. Bu nedenle
referans geçerliliği denetimleri, doğru `Drop` davranışının yerini alamaz.

Kaynak disiplini ona işaret eden bir referansa değil, değerin kendisine
aittir. Benzeşik veya doğrusal bir değere olan bir referansı eşlemek
(`match`) veya yeniden ödünç almak sahibi tüketmez. Ödünç alınmış
depolamadan bir kaynağı değerle okumak — alanlar, demet öğeleri, dizinleme
ve örtük argüman dönüşümü dahil — reddedilir. Referans katmanları bu
sahiplik gereksinimini ortadan kaldırmaz.

**Bilinen sınırlama:** genel doğal sahipli nesne yıkımı ve kilit koruyucu
serbest bırakması eksiktir. Yorumlayıcı muteks denetimleri de koruyucusu
hâlâ kapsam içindeyken bir kilidin serbest bırakıldığını bildirebilir.
Sahibin yaşam süresi yanlışken ödünç alınmış erişim çalışabilir; her arka
uçta koruyucunun kullanımı ve temizlenmesi boyunca sahipliği doğrulayın.

Tembel başlatma (lazy-initialization) erişimcileri üzerinden doğal ödünç
alınmış bir sonuç kullanmak, başarılı başlatmadan sonra da başarısız
olabilir. `root_supervisor()` erişimci zinciri etkilenen bir durumdur.
Yalnızca saklanan değeri denetlemek, tüm çağrı zinciri boyunca döndürülen
bir referansı doğrulamaz. Bkz.
[çalışma zamanı kapsamı](/tr/docs/stdlib/runtime#submodule-status-overview).

## Sahipli değerleri kopyalama {#copying-owned-values}

Açık bir `.clone()`, seçilen metodu ve onun bildirilen sözleşmesini
kullanır. Bir `(A, B)` çifti, her iki bileşeni de uyguladığında `Clone`
protokolünü uygular. Bir çifti klonlamak her bileşenin uygulamasını çağırır
ve konumunu korur. `T: Clone` gerektiren jenerik kod her iki tanığı da
denetler.

Sabit bir dizi `[T; N]`, `T` uyguladığında `Clone` uygular. Diziyi klonlamak
artan sırada dizin başına bir kez öğe metodunu çağırır ve her sonucu aynı
uzunluktaki yeni bir diziye koyar. Boş bir dizi hiç öğe metodu çağırmaz ve
yine de `T: Clone` gerektirir.

Bildirilen hiçbir metot uygulanmadığında derleyici, tam yerleşimi bilinen
kısıtlamasız bir değerin yapısal kopyasını kabul edebilir. İç içe kayıtlar,
demetler, toplam yükleri ve sabit diziler sahipli bileşenlerini bağımsız
olarak kopyalar:

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

Sonuç `73`’tür: `copied.item`’ı değiştirmek `original.item`’ı değiştirilmeden
bırakır. Bir referans alanı referansını ve yaşam süresini korur; çevreleyen
kaydı kopyalamak, referans gösterdiği hedefi kopyalamaz veya yerel bir
ödünç almanın kaçmasına izin vermez.

Bir alıcı (getter), paylaşılan bir tutamacın (handle) korunan bir kopyasını
içeren bir kayıt döndürebilir. Örneğin, `CancellationTokenSource.token()`
tarafından döndürülen belirteci (token) tüketmek, kaynağı `cancel()` için
kullanılabilir bırakır. Tutamaçta saklanan referanslar özgün yaşam
sürelerini korur. Yerel bir değere referans taşıyan bir tutamaç, o değerin
yaşam süresi içinde kalmalıdır.

Yapısal kopyalama, sahip olunan her bileşen için izin gerektirir. Benzeşik
ve doğrusal kaynaklar, değiştirilebilir referanslar, bilinmeyen çağrılabilir
yakalamalar ve opak depolama reddedilir. Bu nedenle jenerik bir işlev,
olası her `T`’nin bu işlemi desteklediğini varsayamaz. Koleksiyon ve
paylaşılan tutamaç metotları kendi bildirilen sahiplik sözleşmelerini korur;
yapısal kural keyfi bir nesne grafiğinin evrensel bir anlık görüntüsü
değildir.

Başarısız bir sahiplik denetimi, bir değeri kopyalamak veya bir kapanış
yakalamasını paylaşmak için gereken kanıtı tanımlar. Eksik bir VBC bildirimi,
bayt kodunun tanımlayıcısına ihtiyaç duyduğu türü adlandırır. Eksik bir alan
türü, dış değer birkaç kayıt içerse bile bildiren kaydı ve alanı işaret
eder. Benzeşik veya doğrusal bir sahiplik tanılaması, bu kısıtlamayı
dayatan bileşeni adlandırır. Çoğaltma kısıtlamayı ihlal edeceğinde o
bileşeni ödünç alın veya sahibini aktarın.

## Değiştirilebilir referanslar {#mutable-references}

Her katmanın değiştirilebilir bir çeşidi vardır.

```verum
&mut T            // münhasır, CBGR denetimli
&checked mut T    // münhasır, sıfır maliyetli
&unsafe mut T     // münhasır, siz kanıtlarsınız
```

Standart takma ad (aliasing) kuralları her katmanda geçerlidir:
değiştirilebilir bir referans varken aynı değere (herhangi bir katmandan)
başka hiçbir referans bir arada var olamaz.

Münhasır bir referans bir sonuç içinde taşınabilir. Çıkarılan referans
özgün sahibini ödünç alınmış hâlde tutar. Burada iç blok, kod aynı yığın
(heap) tahsisini tekrar ödünç almadan önce ilk ödüncü serbest bırakır.
Her iki referansı da canlı tutmak ikinci çağrıda bir ödünç alma hatasına
yol açar.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

Bir kayıt, yığın tahsislerinden oluşan bir listeye sahip olabilir. Alanı
`children: List<Heap<Node<T>>>` ise, `bucket.children[0].as_mut()` çağrısı
saklanan düğümü ödünç alır. Seçilen çocuk, tutamaç canlı olduğu sürece
ödünç alınmış kalır. Tutamaç kapsam dışına çıktıktan sonra çağıran,
`bucket.keys` gibi bir kardeş alanı güncelleyebilir. Tutamaç üzerinden
düğüme eklenen bir referans, düğümün onu tutabilmesi için yeterince uzun
yaşamalıdır.

Doğal Katman 1 AOT, hem değiştirilebilir hem de paylaşımlı metot ve işlev
çağrıları boyunca ödünç alınmış demet-öğesi depolamasını korur. Liste
içinde saklanan bir demetin bir öğesini ödünç almak (`&mut rows[i].1` veya
`&rows[i].1`), doğrudan yığıt (stack) üzerindeki bir demeti ödünç almak,
`Maybe<&mut T>` gibi bir varyant içinde değiştirilebilir bir öğe referansı
döndürmek ve salt okunur bir `&self` metodu üzerinden değiştirilebilir bir
ödünç geçirmek; bunların tümü alan güncellemeleri, tam değer değiştirme
ve zayıflatılmış paylaşımlı okumalar için yuva kimliğini korur.

## İçsel değiştirilebilirlik {#interior-mutability}

Bazen değişmez bir referans üzerinden mutasyona ihtiyaç duyarsınız
(önbellekleme, tembel başlatma). Standart kütüphane bunu şu türlerle sunar:

- `Cell<T>` — kopya tabanlı içsel değiştirilebilirlik, `!Sync`.
- `RefCell<T>` — çalışma zamanında ödünç denetimli, `!Sync`.
- `OnceCell<T>` — tek yazımlı, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — kilitsiz atomikler (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — kilitli, `Sync`.

Mutasyon API’sini bu türler taşır; dışarıdan referansları hâlâ `&T`’dir.

## Veri yapılarında referanslar {#references-in-data-structures}

Bir kayıtta referans saklamak, referans verilen hedefin yaşam süresini
uzatmaz. Derleyici, `match` tarafından seçilen referanslar ve döndürülen
verilerde taşınan referanslar dahil olmak üzere yerel depolamanın bilinen
kaçışlarını reddeder. Yönetilen referanslar da referansları çözüldüğünde
CBGR denetimleri alır. Veri yapısının içeriğini canlı tutması gerektiğinde
sahiplik alan bir alan kullanın:

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

Bir kayıt, hâlihazırda paylaşımlı bir referans tutan başka bir kaydı ödünç
alabilir. Örneğin, `handle.cell` yerel bir kayda işaret ediyorsa ve
`cell.loan` çağıran tarafından sağlanan bir referansı tutuyorsa,
`handle.cell.loan` okuması o referansı kopyalar. Her iki kayıttan da daha
uzun yaşayabilir. Seçilen alan yerel bir tamsayıya referans tutuyorsa,
derleyici bunu döndürmeyi reddeder.

Bir toplam alanı, çağıran tarafından sağlanan paylaşımlı bir referansı
tutabilir. `type Slot is Missing | Held(&Int);` için bir ayarlayıcı
`self.slot = Slot.Held(input);` atamasını yapabilir. Çağıran, özgün hedef
canlı olduğu sürece kaydı döndürebilir. Kapsam dışına çıkan bir yerele
olan bir referansla döndürmek bir yaşam süresi hatasıdır.

Kaydın bir değeri kendisini oluşturan kapsamın ötesinde canlı tutması
gerektiğinde `Shared<T>` gibi sahiplik alan bir tür kullanın. Açık bir
yaşam süresi parametresiyle bile ödünç alınmış bir referans sahiplik
aktarmaz veya hedefin yaşam süresini uzatmaz. Yukarıdaki kaynak temizleme
sınırlaması doğal yürütme için hâlâ geçerlidir.

## Yineleme sırasında ödünç alma {#borrowing-during-iteration}

Bir `for` yineleneni için oluşturulan yönetilen bir ödünç, hiçbir referans
kaçmadığında döngü ile birlikte sona erer. Koleksiyon bundan sonra
değiştirilebilir:

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

Bir öğe referansını dıştaki bir değişkende veya veri yapısında saklamak,
kaynağını döngüden sonra da ödünç alınmış hâlde tutar. Referansı bir
işlevden geçirmek bu yükümlülüğü ortadan kaldırmaz. Geçici yineleme
depolamasına işaret eden bir referans, o depolamadan daha uzun yaşayan bir
yerde saklanamaz.

### Geçici ödünç almalar ve deyim yaşam süresi {#temporary-borrows-and-statement-lifetime}

Geçici bir değerin ödünç alınması, aynı deyim içinde tüketildiğinde
geçerlidir (örneğin `Text.from("hello").as_bytes()` veya `&['a', 'e', 'i']`
ifadelerini doğrudan bir çağrıya geçirmek). Bir ödüncü, geçici sahibini
oluşturan deyimden daha uzun süre canlı tutmak `E312` ile reddedilir;
ödüncün sonraki deyimlere yayılması gerektiğinde önce sahibini adlandırılmış
bir değişkene bağlayın:

```verum
// Geçerli: geçici ödünç aynı deyim içinde tüketilir.
let len = Text.from("hello").as_bytes().len();

// Geçerli: adlandırılmış sahip ödünç alınan dilimden daha uzun yaşar.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## Adres alma {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // kanıt gerektirir
let u: &unsafe Int  = &unsafe x;    // açık
```

Adres alma işleçleri depolamanın katmanını izler. Bir yerelin `&x` ifadesi
her zaman `&T` olarak alınır; analiz başarılı olursa derleyici bunu
`&checked T` katmanına yükseltebilir.

## Ham işaretçiler {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

Ham işaretçiler FFI sınırlarını aşabilir ve açık işaretçi dönüşümleriyle
oluşturulabilir. Yönetilen bir yaşam süresi taşımazlar; referanslarını
çözmek `unsafe` gerektirir. Bir dönüşüm, kaynak tahsisi canlı tutmaz.

Ham işaretçileri şu durumlarda kullanın:
- `void*` / `T*` alan C API’leriyle FFI;
- bellek eşlemeli G/Ç (`*volatile` varyantı derleyici yeniden sıralamalarını yasaklar);
- bellek alt sisteminin kendi uygulaması.

## Referanslar üzerindeki yetki bitleri {#capability-bits-on-references}

Her `ThinRef` / `FatRef` yapısının `epoch_caps` sözcüğü, CBGR yetki
kümesinden alınan 8 yetki biti taşır:

| Bit | Ad | Anlam |
|-----|------|---------|
| 0 | `READ` | okumalara izin verilir |
| 1 | `WRITE` | yazmalara izin verilir |
| 2 | `EXECUTE` | hedef çağrılabilirdir |
| 3 | `DELEGATE` | başka bir bağlama devredilebilir |
| 4 | `REVOKE` | sahip kopyaları iptal edebilir |
| 5 | `BORROWED` | bu bir ödünçtür, sahip değildir |
| 6 | `MUTABLE` | `&mut` semantiği |
| 7 | `NO_ESCAPE` | iyileştirme ipucu — referans kaçamaz |

Yetkiler **monotonik olarak** zayıflatılır: `Database with [READ]`
referansının `WRITE` biti temizlenmiştir ve bunu bir daha geri kazanamaz.
Açık çalışma zamanı referans zayıflatması (`r.attenuate(Capability.ReadOnly)`
ve `r.attenuate(Capability.ReadWrite)`), hem Katman 0 (VBC yorumlayıcısı)
hem de Katman 1 (doğal AOT) genelinde yetkili bir CBGR yetki bit maskesi
(`READ` veya `READ | WRITE`) kodlar. Değiştirilebilir bir referansı
`Capability.ReadOnly` değerine zayıflatmak `ThinRef`, `FatRef`,
yansıtılmış yuvalar ve açığa çıkarılmış alan ödünçleri genelinde yazma
iznini kaldırır; salt okunur veya zaten zayıflatılmış bir referansı
`Capability.ReadWrite` ile zayıflatmak ise onu asla tekrar yazılabilir
hâle genişletmez. Desteklenmeyen yetkiler (yalın `WriteOnly` veya özel
alan yetkileri gibi) ve sahte ya da bilinmeyen aktarım yetki maskeleri kod
üretiminde, bayt kodu çözümlemesinde, Katman 0 dağıtımında ve Katman 1
indirgemesinde açıkça reddedilir. Çalışma zamanında yetki denetimleri bir
AND + bir dallanma (~1 ns) maliyetindedir.

## Tehlike işaretçisi protokolü {#hazard-pointer-protocol}

Bir okuyucunun `ThinRef` içinden nesli yüklediği an ile işaretçiyi
çözdüğü an arasında, ayırıcı (allocator) hedefi serbest bırakıp nesli
artırabilir. CBGR bu yarış durumunu **tehlike işaretçileri**
(`core/mem/hazard.vr`) ve `ThinRef<T>.try_deref` ile `deref_thin`
tarafından döndürülen kapsamlı `affine` `ThinRefGuard<T>` değerleri
aracılığıyla önler:

1. Boş işaretçileri ve eksik okuma yetkisini reddettikten sonra okuyucu,
   tahsis üst verisini okumadan önce hedef adresi `SeqCst` sıralamasıyla
   iş parçacığı başına bir tehlike yuvasında yayımlar.
2. Tam CBGR nesil ve çağ doğrulaması, AOT dahil her yürütme katmanında
   çalışır (yalnızca-null atlaması yoktur).
3. Başarılı olduğunda `try_deref` / `deref_thin`, düşürülene kadar tüm
   okumalar boyunca yayımlanmış tehlike yuvasını koruyan kapsamlı bir
   `affine` `ThinRefGuard<T>` döndürür (`Deref<Target = T>`, `as_ref`,
   `as_ptr`, `release` ve `Drop` uygular) ve türetilmiş ödünçleri statik
   olarak koruyucunun kapsamına bağlar.
4. `Heap<T>.drop` ve `cbgr_dealloc` emekliye ayırmayı `core/mem/hazard.vr`
   üzerinden koordine eder: nesil derhal iptal edilirken, herhangi bir
   tehlike yuvası hedefi koruyorsa yük yıkımı ve fiziksel serbest bırakma
   ertelenir ve son koruyucu düştüğünde deterministik olarak geri
   kazanılır.

## Katman başına VBC işlem kodları {#vbc-opcodes-per-tier}

Her katman ayrı bir VBC yönergesine indirgenir; böylece katman kararı
derleyiciden yürütücüye kadar tüm yol boyunca korunur:

| İşlem Kodu | Onaltılık | Katman | Çalışma zamanı davranışı |
|--------|-----|------|-------------------|
| `Ref` | 0x70 | 0 | Katman 0 yönetilen referans oluştur (`&src`) |
| `RefMut` | 0x71 | 0 | Katman 0 değiştirilebilir yönetilen referans oluştur (`&mut src`) |
| `Deref` | 0x72 | — | CBGR doğrulamalı çözme (`< 15 ns` hedefi) |
| `DerefMut` | 0x73 | — | CBGR doğrulamalı değiştirilebilir çözme |
| `ChkRef` | 0x74 | — | açık doğrulama koruması |
| `RefChecked` | 0x75 | 1 | 0 ns — derleyici tarafından güvenli kanıtlanmış |
| `RefUnsafe` | 0x76 | 2 | 0 ns — güvensiz, kullanıcı onaylı |
| `DropRef` | 0x77 | — | bir referansı düşür (defter tutma) |

Arka uç bu yönergeleri indirgerken katmanı ve referans verilen değerin
adresini korumalıdır. Bir alana yapılan referans başka bir işleve
geçirildiğinde hâlâ o alanı adreslemelidir; içeriği adresinin yerine
geçmez. Bkz.
**[CBGR iç yapısı → VBC katman işlem kodları](/tr/docs/architecture/cbgr-internals#vbc-tier-opcodes)**.

## Kaçış analizi yükseltme modeli {#escape-analysis-promotion-model}

Derleyicinin kaçış analizi paketi (`verum_cbgr`) her referansı dört
kaçış durumundan birine sınıflandırır:

| Durum | Anlam | Katman kararı |
|-------|---------|---------------|
| `NoEscape` | referans kanıtlanabilir şekilde yerel kalır | → Katman 1 (`RefChecked`) |
| `MayEscape` | sonuçsuz | → Katman 0 (`Ref`) |
| `Escapes` | bir yığın konumuna saklanır, döndürülür vb. | → Katman 0 (`Ref`) |
| `Unknown` | analiz başarısız oldu | → Katman 0 (`Ref`, ihtiyatlı) |

Yalnızca `NoEscape` yükseltmeye hak kazanır. Daha basit analizler sonuçsuz
kaldığında SMT-takma ad analizi (`smt_alias_verification.rs`) çağrılır.
Deyimsel kodlarda tipik yükseltme oranı: %60–95.

## İşlenmiş örnek — her üç katman {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Katman 0 (&T): `data` referansı Logger içine kaçabilir
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Katman 1 (&checked): derleyici `record` referansının döngü
        // gövdesinden kaçamayacağını kanıtlar. Burada CBGR ek yükü yoktur.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Katman 2 (&unsafe): bellek eşlemeli bir tampona ham işaretçi.
    // Tamponun bu çağrıdan daha uzun yaşadığını biliyoruz çünkü çağıran
    // mmap koruyucusunu tutuyor.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## Ayrıca bkz. {#see-also}

- **[Bellek modeli](/tr/docs/language/memory-model)** — sahiplik,
  değiştirilebilirlik, düşürmeler (drops), ayırıcı iç yapısı.
- **[CBGR](/tr/docs/language/cbgr)** — nesilsel denetimin nasıl çalıştığı.
- **[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals)** — başlık
  yerleşimi, 8 yetki bitli sistem, derleme zamanı analiz paketi.
- **[Yemek Kitabı → referanslar](/tr/docs/cookbook/references)** — pratikte
  her katmanın ne zaman kullanılacağı.
