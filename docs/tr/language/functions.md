---
sidebar_position: 8
title: Fonksiyonlar
description: "Verum dokümantasyonu: Fonksiyonlar."
locale: "tr"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/tr/docs/language/functions"
---

# Fonksiyonlar {#functions}

## Hızlı Başlangıç {#quick-start}

Tek bir çalıştırılabilir örnekte bir `pure fn`, yüksek mertebeli bir fonksiyon parametresi (`fn(Int) -> Int`) ve bir `&mut` parametre güncellemesini birleştirin:

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## Anatomi {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

Dıştan içe:

- `public` — görünürlük; `pub` da kabul edilir.
- `async` — eşzamansız işlemlere izin verir; çağrı hevesli (eager) biçimde
  çalışır ve bildirilen sonucunu döndürür.
- `fn` — fonksiyon bildirimi.
- `callback: async fn(&mut Int) -> Int` — açık bir eşzamansız sözleşmeye
  sahip çağrılabilir parametre.
- `counter: &mut Int` — değiştirilebilir referans parametresi.
- `-> Int` — örtük bir future sarmalayıcısı olmadan sonuç türü.
- `{ ... }` — gövde; son ifadesi sonucu sağlar.

Jenerik parametreler, `using [...]` bağlam gereksinimleri, türlendirilmiş
hata sınırları ve önkoşullar ya da sonkoşullar ayrı imza bileşenleridir.
Bağlamlar çalışma zamanı bağımlılıklarını sağlar; hesaplama özellikleri ise
gövdeden çıkarılan işlemleri tanımlar. Bir çağrılabilir ek açıklaması
saflığı tesis etmez. Bkz. [bağlam enjeksiyonu](./context-system.md),
[hata yönetimi](./error-handling.md) ve
[eşzamansızlık ve eşzamanlılık](./async-concurrency.md).

## Fonksiyon Değiştiricileri {#function-modifiers}

Görünürlük, fonksiyon değiştiricilerinden önce gelir (`visibility` ve
`function_modifiers`, `verum.ebnf` içinde ayrı üretimlerdir). Görünürlük
biçimleri `public` (veya kısaltması `pub`), `public(cog)`, `public(super)`,
`public(in path)`, `internal` (şu anda tanımlayıcı modülle sınırlıdır),
`protected` ve `private` (belirtilmediğinde varsayılan) biçimleridir.

`function_modifiers` için sıra önemlidir:

| Değiştirici | Anlamı | Gerektirdiği / İma Ettiği |
|-------------|--------|---------------------------|
| `pure` | çıkarılan hesaplama özelliklerinin denetlenmesini ister | bağlam tümceciği genişletmesi yoktur; aşağıdaki sınırlamalara bakın |
| `meta` / `meta(N)` | N aşamasında derleme zamanında çalıştırılabilir | `pure`; yalnızca meta bağlamlarla `using` kullanabilir |
| `async` | hevesli biçimde çalışır ve bildirilen sonucu döndürür | ayrı bir görev için `spawn` kullanın; açık future’ların kendi yoklama (polling) sözleşmesi vardır |
| `cofix` | koindüktif sabit nokta (ko-özyinelemeli) | bir üretkenlik (productivity) denetimini sağlamalıdır |
| `unsafe` | denetlenmemiş işlemler gerçekleştirebilir | çağıranlar `unsafe { ... }` bloğu gerektirir |

Değiştiriciler ve bağlam gereksinimleri farklı sözleşmeleri ifade eder.
Özellikle `async` saflık istemez ve `using [...]` bir hesaplama özellikleri
kümesi yerine çalışma zamanı bağımlılıklarını bildirir.

### İmza sırası şablonu {#signature-order-template}

Her Verum fonksiyon imzası tek bir kanonik tümcecik sırasını izler (`grammar/verum.ebnf`):

```verum
@verify(formal)                                 // 1. öznitelikler
public                                          // 2. görünürlük (public | pub | public(cog) | ...)
pure async unsafe                               // 3. değiştiriciler (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. çalışma zamanı DI bağlamları
    where T: Display                            // 6. jenerik sınırlar
    requires items.len() > 0                    // 7. önkoşullar
    ensures result >= 0                         // 8. sonkoşullar
{
    items.len()
}
```

### Saflık ve Hesaplama Özellikleri {#purity-and-computational-properties}

`pure fn`, gövdesinin ve çağırdığı çağrılabilirlerin hesaplama
gereksinimlerini denetler. Özellik kuralı `IO`, `Async`, `Mutates`,
`ReadsExternal`, `WritesExternal`, `FFI` ve `Spawns` özelliklerini dışlar.
`Fallible`, `Divergent` ve `Allocates` özelliklerine izin verir: saflık,
sonlanmayı veya hatasızlığı tesis etmez. Kaynağa özgü özellik varyantlarının
tümü bu dışlama kuralı tarafından kapsanmaz; bkz.
[özellik gereksinimi uygulaması](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs).

Saf bir fonksiyon kendi sahibi olduğu bir kaydın alanını güncelleyebilir.
Aynı alana değiştirilebilir bir referans üzerinden atama yapmak çağıranın
kaydını değiştirir ve `Mutates` ekler. `DerefMut` üzerinden örtük alan erişimi
de aynı kuralı izler. Alanı okumak saf kısıtı korur.

Varsayılan argüman ifadeleri ve `requires`/`ensures` tümcecikleri de
denetlenen fonksiyon kısıtına katkıda bulunur. Bu ifadelerdeki bilinmeyen
işlemler, yönlendirici sarmalayıcılar boyunca bilinmeyen olarak kalır.

Özyinelemeli bir fonksiyon, derleyici erişilebilir her çağrıyı izleyip
askıya almayı (suspension) eleyebildiğinde eşzamanlı bir geri çağırma
gereksinimini karşılayabilir. Bu durum farklı modüllerdeki karşılıklı
özyinelemeli fonksiyonlar için de geçerlidir. Erişilebilir bir eşzamansız
veya çözümlenmemiş çağrı kısıtı açık bırakır. Eşzamanlı bir özyinelemeli
fonksiyon yine de süresiz çalışabilir.

Çağrı gereksinimleri seçilen çağrılabilirin türünden gelir. Bilinen bir
gövde ayak izi veya bildirilen bir kısıtlama gereken özelliği tesis edebilir;
eksik bilgi saflığı tesis edemez. Özellikle, tek başına ne `fn(A) -> B` ne de
`async fn(A) -> B` saf bir geri çağırma vaat eder.

`pure fn(A) -> B` türündeki bir parametre, işlemleri saf kısıtı sağlayan
eşzamanlı bir geri çağırma gerektirir. Aynı kısıt `pure fn<T>(T) -> T` gibi
yerel olarak nicelenmiş bir geri çağırma için de geçerlidir.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

Ödünç alınmış saf bir fonksiyonu çağırmak onun çağrılmasını denetler.
Sahipliğini almak ayrıca yakalamalarının (captures) temizliğini de hesaba
katmayı gerektirir. Bir tür indeksinde, kararlı girdilere uygulanan
bağlamsız saf bir geri çağırma, geri çağırmanın kimliğini ve argümanlarının
sırasını korur. Örneğin, `p: C.at(f(x))` verildiğinde, `p`’yi `C.at(g(x))`
olarak döndürmek indeks değerlerinin uyuştuğuna dair kanıt gerektirir.

Somut kaynak yöntemleri başka eşzamanlı işlemleri çağırdığında, bir kapanış
veya adlandırılmış bir fonksiyon eşzamanlı bir geri çağırma parametresini
karşılayabilir. Gövde sahipli bir değer üzerinde yineleme yaptığında,
denetleyici seçilen `into_iter` ve `next` yöntemlerini izler ve imlecin ile
öğelerinin temizliğini denetler. Bir fonksiyon veya kapanış, döndüğünde hala
sahip olduğu değer olarak alınan parametreleri serbest bırakır. Bir
parametrenin tamamını döndürmek sahipliği çağırana geçirir. Bir geri çağırma,
iki afin (affine) kaydın yalnızca tek alanlarını eşzamanlı bir fonksiyona
geçirebilir. Örneğin `sink(left.take(), right.take())` içinde her `take`
kendi kaydını tüketir ve alanını döndürür. Bir kaydın kendi yıkıcısı varsa
veya erken bir dönüş onu tüketilmemiş bırakırsa, temizliği yine de geri
çağırmanın kısıtına sayılır. Bir geri çağırmanın kopyasını saklayan bir
kayıt kurucusu, döndürülen kayıtta yakalamalarını canlı tutar. Kendi `Drop`
uygulamasına sahip bir girdi kaydı, özgün kopya kapsamdan çıktığında bu
yıkıcıyı yine de çalıştırabilir. Bu yollardan herhangi birindeki bilinmeyen
bir işlem geri çağırma kısıtını açık bırakır. Örneğin bir geri çağırma,
bir `Text` değerini `parse_int()` ile ayrıştırabilir, başarı değerini
`Result.map` ile dönüştürebilir ve hata değerini `Result.map_err` ile
dönüştürebilir. Her iki dönüşüm de bildirilen eşzamanlı geri çağırma
türlerini sağlamalıdır. Eşzamansız bir dönüşüm geçirmek, bunu gerektiren
çağrıda başarısız olur.

Aynı kural `@intrinsic(...)` için de geçerlidir: işlenenlerini denetlemek,
işlemin hesaplama özelliklerini tesis etmez. Bilinen bir işlem sözleşmesi
olmadan, denetleyici kısıtlanmamış bir ayak izini korur ve bunu saflık
kanıtı olarak kullanmayı reddeder. Sabitlere alçaltılan işlemler saf
sözleşmelerini kanonik VBC (Verum bayt kodu) kayıt defterinden alır; bu,
çalışma zamanı işlemlerine veya argümanlarına saflık kazandırmaz.
Denetlenen skaler toplama, çıkarma, çarpma ve işaretli bölme işlemlerinin
bir değer oluşturma (value-construction) kısıtı vardır: `Maybe` sonuçlarını
ayırabilir ve ayırma sırasında başarısız olabilirler, ancak kullanıcı kodu
çağırmaz veya harici duruma erişmezler. Aritmetik taşma `Maybe.None` ile
temsil edilir. Bu kısıt, argümanlarının gereksinimlerinden bağımsız olarak
seçilen veri kurucuları için de geçerlidir. Derleme hedefinin `@cfg`
yüklemleri tarafından dışlanan deyimler hiçbir özellik eklemez.

Gövdesiz bir içkin (intrinsic) bildirim, yalnızca seçilen VBC (Verum bayt kodu)
alçaltmasının tesis ettiği kısıtı devralır; buna içe aktarılan takma adlar
üzerinden devralma da dahildir. Bir kaynak gövdesi üzerindeki içkin ek
açıklaması o gövdeyi denetlemenin yerine geçmez. Eşzamanlı bir kısıt askıya
almayı dışlar; saflığı tesis etmez veya argüman ifadelerinin gereksinimlerini
kaldırmaz. Sınıflandırılmamış işlemler kısıtlanmamış kalır.

Text bayt uzunluğu ve bayt görünümleri, dilim uzunluğu ve yerleşik dilim/dizi
işaretçi görünümleri değer oluşturma kısıtına sahiptir. Sağlanan girdiyi
okurlar ve bellek ayırabilir ya da başarısız olabilirler; işlenen hesaplamaları
kendi gereksinimlerini korur.

Salt referanslı bir sarmalayıcı, bildirilen parametreleri doğrudan seçilen
işleme ilettiğinde tam gövdesi denetlenmeden önce bir içkinin kısıtını
koruyabilir. Jenerik parametreler bildirime ait olmalı, argüman türleri
birebir uyuşmalı ve her skaler dönüşüm sıradan tür dönüştürme (cast)
denetiminden geçmelidir. Fazladan çalıştırılabilir iş, gizli girdiler veya
kanıtlanmamış bir dönüşüm bu kanıtı devralmaz.

Bir yöntem gövdesi denetlendikten sonra, çıkarılan kısıtı doğrudan çağrılar
ve fonksiyon değeri olarak kullanım için o yönteme bağlı kalır. Aynı ada
sahip başka bir yöntem bu kanıtı sağlayamaz.

Bir kayıt alanı ve bir örnek yöntemi aynı ada sahip olduğunda, bir üye
ifadesi alanı okur. Aksi halde `counter.read` gibi seçilen bir yöntem, bir
çağrılabilir haline geldiğinde somut alıcı türünü korur. Sıradan
parametreleri, sonucu ve eşzamansız kısıtı yine geçerlidir. Örneğin bir
`async fn read(&self, n: Int) -> Int` yöntemi `async fn(Int) -> Int` olarak
saklanabilir. `fn(Int) -> Int` gerektiren bir tüketici onu reddeder. İçe
aktarılan bir `pure fn` imzası, uygulama gövdesi kullanılamıyor olsa bile
eşzamanlı bir kısıt sağlar.

Çıkarılan özellik bilgisi ileri çağrılar ve içe aktarılan bildirimler için
kullanılamayabilir. Bu nedenle, yeterli kanıtı olmayan bir çağrı, uygulaması
saf olsa bile saf bir fonksiyon içinde reddedilebilir. Bildirim sırasından
bağımsız özellik çıkarımı veya derlenmiş kütüphaneler üzerinden eksiksiz
özellik aktarımı için genel bir garanti yoktur.

Bağlam gereksinimleri ayrıdır. `using [C]` bir çalışma zamanı bağımlılığı
bildirir ve saf bir fonksiyonda yasaktır. `using [!C]` bir saflık ek
açıklaması değildir ve gövdede bağlam kullanımının dışlanması tam olarak
zorunlu kılınmaz. IO gibi hesaplama özellikleri örtük olarak erişilebilir
bağlam bildirimleri değildir. Desteklenen bağlam denetimleri için
[bağlam enjeksiyonuna](./context-system.md) bakın.

## Parametreler {#parameters}

Yalnızca adlar değil, parametre örüntüleri:

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

Alıcı parametresi özel biçimleri kullanır:

```verum
fn method(&self) { ... }               // değişmez ödünç alma
fn mutate(&mut self) { ... }           // değiştirilebilir ödünç alma
fn consume(self) { ... }               // değer olarak
fn read_checked(&checked self) { ... } // güvenli olduğu kanıtlanmış ödünç alma
```

Güvenli eşzamanlı bir fonksiyonda, adlandırılmış bir `&T` veya `&mut T`
parametresi üzerindeki `@noescape`, ödünç almayı çağrı ile sınırlar.
Uygulama, gösterilen değeri (referent) okuyabilir ve değiştirilebilir bir
referans üzerinden değiştirebilir. Ödünç almayı döndürmek, hayatta kalan bir
nesnede saklamak veya döndürülen bir kapanışta yakalamak yaşam süresi hatasıdır.
Gösterilen değerin içinde halihazırda saklanan bir referans, kopyalandığında
kendi yaşam süresini korur.

Bir `move` kapanışı bir kaydın sahibi olabilir ve her çağrıda onu kapsamlı
(scoped) bir fonksiyona geçirebilir. Bu fonksiyon kayıttan paylaşılan bir
referansı sonucuna kopyalarsa, sonuç özgün gösterilen değeri ödünç alır.
Yakalamanın kendi alanına yönelik bir referans çağrı içinde kalır.

`&self` veya `&mut self` üzerindeki aynı öznitelik, alıcının ödünç alınmasını
çağrı ile sınırlar. Bir yöntem, gösterilen değeri yeterince uzun yaşadığı
sürece alıcıda daha önce saklanmış bir referansı döndürebilir. Alıcının kendi
depolamasını ödünç alıp o ödünç almayı döndürmek yaşam süresi hatasıdır.
`pair.exchange(first, last)` gibi bir yöntem önceki iki değeri döndürebilir
ve iki yeni referans saklayabilir. Çağıran ilgili saklanan referansı
kullandığı sürece her yeni gösterilen değer canlı kalmalıdır.

Bir protokol uygulaması, farklı bir parametre adı kullansa bile bu
gereksinimi alıcı veya argüman konumunda devralır. Çağıranlar, jenerik bir
protokol kısıtı veya dinamik bir protokol alıcısı üzerinden yerel bir
tampon geçirebilir.

### Varsayılan Parametre Değerleri {#default-parameter-values}

Sondaki parametreler, bir çağrı bu argümanları atladığında değerlendirilen
varsayılan değer ifadeleri bildirebilir:

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // bildiren modülün seed değeriyle 42 olarak değerlendirilir
}
```

Varsayılan argüman değerlendirmesi dört derleme zamanı sözleşmesini zorunlu
kılar:

- **Sözcüksel kapsam yalıtımı.** Atlanan bir varsayılan ifade, kendisini
  bildiren modülün sözcüksel kapsamında değerlendirilir (bildiren modülün
  sabitlerini, yardımcılarını, türlerini ve alıcı kapsamını çözümler).
  Hiçbir zaman çağıranın yerel değişkenlerini, çağıran modül bağlamalarını,
  çağıran dönüş türü ipuçlarını veya çağıran jenerik bağlamalarını yakalamaz.
- **Döngü ve derinlik reddi.** Doğrudan ve karşılıklı döngüsel varsayılan
  argüman zincirleri derleme zamanında reddedilir ve iç içe varsayılan
  argüman açılımı en fazla 8 düzey derinlik ile sınırlandırılır.
- **Bildirilen skaler taşıyıcılar.** Serileştirilmiş değişmez (literal)
  varsayılanlar, silinmiş bir işaretçi ABI yuvası veya metinsel bir tür ipucu
  yerine parametrenin bildirilen anlamsal skaler taşıyıcısına göre doğrulanır.
  İşaretçi genişliğindeki tamsayı takma adları (`USize`, `UIntSize`, `usize`,
  `ISize`, `IntSize`, `isize` ve bunlar üzerindeki saydam tür takma adları)
  işaretliliklerini ve tam 64 bitlik tanım kümelerini (`USize` için
  `0..=18446744073709551615`; `ISize` için
  `-9223372036854775808..=9223372036854775807`) korur. Tamsayı değişmez
  son ekleri bildirilen taşıyıcıyla eşleşmelidir; aralık dışı değişmezler,
  uyumsuz son ekler ve ham işaretçiler ya da güvenli olmayan referanslar
  (`*const T`, `*mut T`, `&unsafe T`) üzerindeki skaler değişmez varsayılanlar
  reddedilir.
- **Arşivden içe aktarılan varsayılanlar.** Skaler değişmez varsayılanlar
  modül meta verilerinde serileştirilir ve derlenmiş arşiv sınırları
  boyunca tam taşıyıcı denetimiyle yeniden oynatılır. Değişmez olmayan
  varsayılan ifadeler tanımlandıkları sözcüksel kapsama bağlıdır ve arşivden
  içe aktarılan bir fonksiyona yapılan çağrıda atlandıklarında, sessizce
  başarısız olmak veya yanlış argüman sayısı hatası bildirmek yerine açık
  bir tanılama (diagnostic) ile reddedilir.

### Fonksiyon Türlerinde Adlar {#names-in-function-types}

Bir fonksiyon türündeki adlandırılmış bir girdi, sonraki girdi türlerinde
ve sonuçta yer alabilir. Her çağrı argümanlarını geçirilme sırasıyla yerine
koyar. Burada sonuç `op`’a sağlanan iki değerle indekslenir.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

Bağlamsız bir `pure fn` bildirimi bir indeks sağlayabilir. Örneğin
`difference(left, right)` ve `difference(right, left)` farklı indeksler seçer.
Bir içe aktarma takma adı özgün fonksiyonun kimliğini korur.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

İç içe bir fonksiyon türü dışarıdaki bir girdiyi kullanabilir. Aynı ada
sahip bir iç girdi onu gölgeler. `Int where |x| true` gibi bir iyileştirme
içinde tanıtılan bir ad kendi yüklemine yereldir.

## Dönüş {#return}

Gövdedeki son ifade dönüş değeridir. `return expr;`, erken dönüş için bir
kontrol akışı operatörüdür.

Atlanan bir dönüş ek açıklaması fonksiyon gövdesinden çıkarılabilir. Herkese
açık bir sınırda açık bir dönüş türü kullanın; değer döndürmeyen bir
fonksiyonun türü `()`’dır.

Jenerik bir fonksiyon, kendi sahip olduğu bir parametre üzerinde ödünç
alınan bir yöntemin sonucunu döndürebilir. Bu örnekte `take_first`
döndüğünde imleç tüketilir. Seçilen `next` uygulaması, öğesinin imleçten
daha uzun yaşayıp yaşayamayacağını belirler.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

Bir tamsayı üreten bir imleç onu değer olarak döndürebilir. Bir alandan
paylaşılan bir referans kopyalayan bir imleç, özgün hedefi yaşadığı sürece
o referansı döndürebilir. İmlecin içinde saklanan bir tamsayıya referans
döndürmek `E312` hatası üretir; çünkü imlecin depolaması dönüşte sona erer.
Aynı denetim bir yönlendirme fonksiyonu ve içe aktarılan bir bildirim
üzerinden de geçerlidir.

Bir çalışan (worker), bekleyen (pending) bir yoklama boyunca çağırana ait
veriye yönelik bir referansı koruyabilir. Örneğin bir sarmalayıcı
`self.work.read(&mut self.clock)` çağırıp çalışanı çağırana döndürebilir.
Seçilen `read` yöntemi döndürülen çalışanın içinde sarmalayıcının saatine
yönelik bir referans saklarsa, saat sarmalayıcıyla birlikte yok edildiği
için çağrı `E312` üretir. Çağıran uygulamayı bir arşivden içe aktardığında
da aynı denetim geçerlidir.

Bir fonksiyon değiştirilebilir bir `Maybe<F>` yuvasından bir çalışanı
çıkardığında da aynı kural geçerlidir. Çalışanı `Pending` durumunda geri
koyabilir ve bir sonraki yoklamada çağırana ait veriden bir sonuç
okuyabilir. Yoklamanın geçici bağlamına yönelik bir referansı çalışanda
saklamak, fonksiyon yalnızca bir Mantıksal (Boolean) döndürdüğünde bile
`E312` üretir.

Statik bir yöntem de aynı türden bir sonuç döndürebilir. Örneğin bir
`Source<T>` uygulaması `origin<I: Feed<Item = T>>(input: I) -> T`
bildirebilir. Seçilen `read` yöntemi `input`’tan mevcut bir referansı
kopyalarsa, `Source<&Int>.origin(input)` özgün tamsayıya bir referans
döndürür. Bu tamsayı sonuçtan daha uzun yaşamalıdır. `origin`, `input`’u
`read` çağıran jenerik bir yardımcıya ilettiğinde de aynı gereksinim
geçerlidir.

Bir demet (tuple), yöntem sonucunu özgün girdisiyle birlikte taşıyabilir.
Burada `pair(73)` çağrısı `(73, 73)` döndürür. Paylaşılan referans alanına
sahip bir kayıt için seçilen `clone`, hedefi döndürülen çiftten daha uzun
yaşadığında alanın mevcut referansını kopyalayabilir.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

Bildirilen bir `List<T>` sonucu,
[bir diziyi liste olarak döndürme sınırlamalarına](./types.md#returning-an-array-as-a-list)
tabi olarak doğrudan üretilen paketlenmiş sayısal dizileri yeni ve
büyütülebilir bir listeye kopyalamayı destekler. Bu, fonksiyonun veya
kapanışın kendi dönüş sınırında geçerlidir.

`?` ile hata yayılımı, aynı çağrılabilirdeki bir `try` başarısızlığı ele
almadığı sürece en yakın fonksiyonun veya kapanışın dönüş sınırını kullanır.
Kayıt alanları, argümanlar ve tür belirtimli yerel değişkenler için beklenen
türler çağrılabilirin dönüş türünün yerini almaz. Bkz.
[hata yayılımı](/tr/docs/language/error-handling).

## Üreteç Fonksiyonları {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**Bir üreteç döndürdüğü türü değil, ÜRETTİĞİ (YIELD) türü bildirir.**
`fn* fibonacci() -> Int`, çağıranlarının `Iterator<Item = Int>` aldığı bir
fonksiyondur; `-> Int` tek bir `yield` değerini tanımlar. `-> Iterator<Int>`
yazmak üretecin bütün yineleyiciler (iterators) ürettiğini söyler.

- `fn*` — eşzamanlı üreteç; `-> T` bildirin, çağıranlar `Iterator<Item = T>` alır.
- `async fn*` — eşzamansız üreteç; `-> T` bildirin, çağıranlar bir
  `Stream<T>` olan `AsyncIterator<Item = T>` alır.

`grammar/verum.ebnf` kuralı `yield` üretiminde belirtir (`fn* range(n: Int) -> Int`)
ve standart kütüphane bunu aynı şekilde yazar: `core/shell/command.vr`,
birer birer sonuç üreten `async fn* stream_lines(&self) -> Result<Text, ShellError>`
bildirimini yapar.

## Döngü Değişmezleri ve Azalan Ölçütler {#loop-invariants-and-decreases}

Doğrulanmış fonksiyonların içindeki döngüler iki tümcecik alır:

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` — girişte ve her yinelemeden sonra sağlanmalıdır.
- `decreases` — her yinelemede kesin olarak azalan iyi temelli (well-founded)
  bir ölçüt. Sonlanmayı kanıtlar.

## Sözleşmeler {#contracts}

### `requires` — Önkoşullar {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Birden çok önkoşul tek bir `requires` tümceciğinde virgülle ayrılabildiği gibi
`requires` anahtar sözcüğünü ayrı satırlarda tekrarlayarak da birleştirilebilir.

### `ensures` — Sonkoşullar {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Birden çok sonkoşul ya tek bir `ensures` tümceciğinde virgülle ayrılarak ya da
`ensures` anahtar sözcüğü tekrarlanarak yazılabilir; sonkoşullar için
`where ensures <expr>` biçimi de kabul edilir (`where requires` ayrıştırılmaz).
`result` dönüş değerini ifade eder. Tümcecik dilbilgisinin tamamı için
**[doğrulama → sözleşmeler](/tr/docs/verification/contracts)** sayfasına bakın.

### Sonkoşullarda `old(expr)` {#old-expr-in-postconditions}

`old(expr)`, fonksiyon girişindeki `expr` değerini yakalar — "fark (delta)"
sözleşmeleri için kullanışlıdır:

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` — Döngü Sözleşmeleri {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // her yinelemede doğru
        decreases hi - lo                             // kesin azalan → sonlanma
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

`invariant`, döngü koşulunun değillemesiyle birleştirildiğinde sonkoşulu
gerektirmelidir. `decreases` ifadesi, her yinelemede kesin olarak azalan
negatif olmayan, iyi temelli bir değer olmalıdır — döngünün sonlandığını
kanıtlar.

### Sözleşmeler Nasıl Çözülür {#how-contracts-are-discharged}

1. `requires` / `ensures` tümcecikleri **Aşama 3a** (sözleşmeler) ve
   **Aşama 4**’te (anlamsal analiz) SMT yükümlülükleri üretir.
2. `invariant + decreases`, Aşama 4’te döngüye yerel yükümlülükler üretir.
3. Her yükümlülük, fonksiyonun `@verify(...)` stratejisine göre tek bir
   çözücü bağdaştırıcısına veya portföye sevk edilir.
4. Sonuçlar SMT-LIB parmak izine göre anahtarlanarak önbelleğe alınır ve
   artımlı derlemelerde yeniden kullanılır.

Tam anlambilim için **[doğrulama → sözleşmeler](/tr/docs/verification/contracts)**
ve rehberli bir anlatım için
**[yemek kitabı → doğrulama ekleme](/tr/docs/cookbook/adding-verification)**
sayfalarına bakın.

## Hata Yönetimi {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?`, çağrılabilirin dönüş dönüşümü veya yerel `try` işleyicisi üzerinden
  bir `Result.Err` veya `Maybe.None` değerini yayar.
- `throw E`, bir hata oluşturur ve yayar. Bir `try ... recover` bloğunun
  dışında, eşleşen bir `throws(...)` tümceciği olmayan bir fonksiyonda `throw`
  kullanmak bir derleyici uyarısı yayar (imzada `throws(...)` bildirin veya
  hatayı `try ... recover` içinde ele alın).

## Kapanışlar (Closures) {#closures}

Sıradan bir `fn(T) -> U` değeri, adlandırılmış bir fonksiyonu veya
paylaşılan bir ortama sahip bir kapanışı temsil edebilir. Bir kapanış
`|parameters| expression` söz dizimini kullanır; parametre yoksa
`|| expression` yazın.

Bir çağrılabilir sözleşmesi, atlanan kapanış parametrelerinin türlerini
sağlar. Bir parametreyi türle açıkladığınızda, çağıranın geçirebileceği
her girdiyi kabul etmelidir. Örneğin `Bool` alan bir kapanış
`fn(Int) -> Int` parametresini dolduramaz. Aynı kural her `A` seçimi
için `fn<A>(A) -> A` türünde de geçerlidir.

Bir fonksiyon türüne dönüştürme (cast), uyumlu bir imzaya sahip bir
çağrılabilir gerektirir. Bir tamsayı veya ham işaretçi, `unsafe` içinde
bile bir geri çağırma sağlayamaz.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

Bu fonksiyon `7` döndürür. Kapanış oluşturma, yakalanan her değerin özgün
bildirim türünü denetler. Sahipli yakalamalar sınırsız kullanıma sahip
olmalıdır: afin veya doğrusal bir kaynak sıradan paylaşılan bir çağrılabilire
giremez. Eksik tür kanıtı kopyalama izni değil, bir rettir. Fonksiyon
parametre ve sonuç türleri, ortamının sahipliğini tanımlamaz.

Yorumlayıcıda değişmez bir yakalama, yakalanan türün sıradan değer-kopyalama
kuralları kullanılarak yapılmış bir kopyaya sahip olur. Ortaya çıkan
çağrılabilirin kopyalanması aynı ortamı korur. Yakalanan değerleri, son
çağrılabilir sahibi serbest bırakıldığında yok edilir. Bir kayıt alanından
okunan bir çağrılabiliri bağlamak da bir sahibini tutar; o bağlamayı
sonlandırmak kaydın çağrılabilirini geçersiz kılmaz.

Jenerik bir fonksiyon, sağlanan bir fonksiyonu çağıran bir kapanış
döndürebilir. Bu fonksiyon yakalanan paylaşılan bir referansın kopyasını
döndürdüğünde, döndürülen referans hala özgün değeri gösterir. Bu örnekte
`later(4)` `value` değerine bir referans döndürür ve `probe_reference()`
`73` okur.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

Özgün değer referansın son kullanımına kadar yaşamalıdır. Sağlanan fonksiyon
kendi yakalanan alıcısının bir alanını ödünç alırsa, sonuç kullanımda olduğu
sürece o alıcı da canlı kalmalıdır.

Saf geri çağırmalar, döndürülen bir kapanış onları çağırdığında aynı depolama
gereksinimlerini taşır. `A: Copy` girdi kısıtı, her çağrının argümanını ilk
geri çağırmaya geçirmesine ve özgün argümanı eşzamanlı olarak serbest
bırakmasına olanak tanır.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

İkiye katlama ve ardından üç ekleme ile bileşim 20’yi 43’e eşler. Geri
çağırmaları tersine çevirmek 20’yi 46’ya ve 11’i 28’e eşler. Jenerik bir
geri çağırma kendi yakalanan depolamasına bir referans döndürebiliyorsa,
çağıran referansın geçerli kaldığını kanıtlamalıdır. Bileşimi derlenmiş
bir modülden içe aktarmak bu denetimi korur.

Bir örnek yöntemi de çağrılabilir olarak saklanabilir.
`let read = make_counter().read` ifadesini değerlendirmek `make_counter()`’ı
bir kez değerlendirir ve ortaya çıkan alıcıyı her çağrı için kullanılabilir
tutar. Özgün geçici değer ve çağrılabilirin kopyası sıradan yok etme
kurallarını izler. Bir kayıt üzerinde `&mut self` alan bir yöntemi
saklamak için onu `let loan = &mut counter; let update = loan.update;` gibi
canlı bir değiştirilebilir referans üzerinden bağlayın. Ardından `update`
üzerinden yapılan çağrılar `counter`’ı değiştirir. Sahipli bir yakalama
hücresi gerektirecek değiştirilebilir bir kayıt, bu hücrenin türlendirilmiş
bir yaşam döngüsü olmadığında bir tanılama (diagnostic) alır.

Değiştirilebilir yakalamalar paylaşılan hücreler kullanır. Denetim hücrenin
içeriğine uygulanır; dolayısıyla bir kaynağı kutulamak (boxing) sahiplik
kısıtlamasını aşmaz:

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

Bu fonksiyon `9` döndürür: her iki çağrı da aynı hücreye erişir. Bir
çağrılabiliri paylaşmak bağımsız durum veya iş parçacığı güvenliği vaat
etmez. Açık referanslar kendi referans türlerini korur ve ödünç alma ile
yaşam süresi kurallarına tabi kalır; bu sahiplik denetimi tek başına o
kuralları kanıtlamaz. Değiştirilebilir yakalama hücreleri, sahipli
çağrılabilir argümanlar veya yakalanan çağrılabilir sahipleri için gereken
türlendirilmiş yaşam döngüsünü taşımaz. Bu sınırlar desteklenmeyen taşıyıcıyı
reddeder; yerel hücre tabanlı çağrı yorumlayıcıda kullanılabilir kalır.

Jenerik kapanışlar, yakalanan değerlerden bağımsız olarak oluşturucularının
kesin tür argümanlarını korur. Bu argümanlar, kapanış başka bir kapanış
oluşturduğunda da dahil olmak üzere oluşturucu döndükten sonra kullanılabilir
kalır:

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

Bu fonksiyon `7` döndürür. Farklı örneklemeler ayrı tür argümanlarını korur.
Çağrı, eşzamanlı geri çağırmalar ve panik kurtarma kapanışın kendi kanıtını
kullanır. Yerel özelleştirme kapanış oluşturmayı izler ve iç içe gövdeleri
özelleştirerek dinamik tür argümanlarını kaldırır. Yerel yürütme,
çağrılabilirin kesin üreticisinin alçaltıcı (lowerer) için erişilebilir
kalmasını gerektirir. Yerel olarak oluşturulan ve kopyalanan değişmez
ortamların türlendirilmiş yaşam döngüleri vardır; parametreleri, dönüş
değerlerini, bileşik depolamayı veya kontrol akışı birleşimlerini geçen
çağrılabilir değerler, üretici sözleşmeleri tesis edilemediğinde reddedilir.
Ne eşleşen bir imza ne de beklenen biçime sahip bir işaretçi bu eksik
yetkiyi sağlar. Tüm adlandırılmış fonksiyon değerlerinin ve değiştirilebilir
ortamların eksiksiz geri kazanımı yerel alçaltma sözleşmesinin dışındadır.

Eksik argümanlar, çözümlenmemiş ilişkili türler ve belirsiz eski jenerik
yuvalar reddedilir. Adlandırılmış bir jenerik fonksiyon değeri, tür
argümanlarını belirlemek için eksiksiz bir beklenen çağrılabilir imzasına
ihtiyaç duyar. Yakalanan değerlere sahip ancak bildirilmiş yakalama türleri
olmayan eski bayt kodu yeniden derlenmelidir.

Bir kapanışın kendi dönüş ve kurtarma sınırı vardır. `?` operatörü, ister
açıkça yazılmış ister çağrılabilir imzasından çıkarılmış olsun, kendi dönüş
türünü kullanır. Kapanış ifadesini çevreleyen bir dış `try`, kapanışın
işleyicisi haline gelmez. Bkz.
[iç içe çağrılabilirler ve kurtarma](/tr/docs/language/error-handling#nested-callables-and-recovery).

## İleri Bildirimler {#forward-declarations}

`extern` bloklarında ve protokol gövdelerinde `fn`, bir gövde yerine `;` ile
sona erer:

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
