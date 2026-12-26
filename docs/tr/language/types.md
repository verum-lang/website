---
sidebar_position: 3
title: Türler
description: "Verum'un birleşik tür sistemi — ilkel türler, kayıtlar, toplam türleri, demetler, diziler, dilimler, fonksiyonlar, jenerikler, iyileştirmeler, bağımlı türler ve yetki türleri."
locale: "tr"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/tr/docs/language/types"
---

# Türler {#types}

Verum tek bir tür tanımlama biçimine sahiptir: `type Name is ...;`. `is`
sözcüğünün ardından gelen ifade, tanımladığınız türün niteliğini belirler —
bir kayıt, toplam türü, newtype, tür takma adı, iyileştirme, bağımlı ikili
veya protokol:

```verum
type Point is { x: Float, y: Float };                     // kayıt
type Shape is Circle { radius: Float } | Point;           // toplam türü
type UserId is (Int);                                     // newtype
type NonEmptyText is Text { self.len() > 0 };             // iyileştirme
type Show is protocol { fn show(&self) -> Text; };        // protokol
```

Tüm anlamsal koleksiyon ve metin türleri, gerçeklemeye özgü adlar yerine
niyeti ortaya koyan adlar kullanır — `List<T>`, `Map<K, V>`, `Set<T>`,
`Text`, `Maybe<T>`, `Result<T, E>` ve `Heap<T>`.

## İlkel türler {#primitives}

| Tür | Açıklama |
|-----|----------|
| `Bool` | `true` veya `false` (1 bayt) |
| `Int` | kanonik 64 bit işaretli tam sayı |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | boyutlandırılmış işaretli tam sayılar |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | boyutlandırılmış işaretsiz tam sayılar |
| `ISize`, `USize` | platform işaretçisi boyutunda tam sayılar |
| `Float` / `Float64` | kanonik 64 bit IEEE 754 kayan noktalı sayı |
| `Float32` | 32 bit IEEE 754 kayan noktalı sayı (aşağıdaki Katman 0 notuna bakın) |
| `Char` | Unicode skaler değeri (4 bayt, U+0000..U+10FFFF) |
| `Text` | UTF-8 dizgisi (`core.text` içinde) |
| `Byte` | `UInt8` için takma ad |
| `()` | birim (0 bayt) |
| `!` / `Never` | never (elemanı olmayan boş alt tür) |
| `unknown` | üst tür (kullanılmadan önce daraltılmalıdır) |

:::warning{title="`Float32`, Katman 0'da daraltılmaz"}
Katman 0 VBC (Verum bayt kodu) yorumlayıcısında bir `Float32` değeri `f64`
bit örüntüsü taşır ve `Float` yöntemlerine yönlendirilir:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (f64 kodlaması; f32 için 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1, f32 içinde temsil edilemez
print(f"{y}");                  // 16777217 (gerçek f32, 16777216'ya yuvarlanır)

let small: Float32 = 1e-40;     // f32 olarak alt normal (subnormal)
print(f"{small.is_normal()}");  // true (f64 aralığında değerlendirilir)
```

`Float32` ek açıklaması tür sistemi tarafından denetlenir, ancak Katman 0
çalışma zamanında 64 bit depolamayı korur. Sonucu bit genişliğine bağlı olan
her `Float32` yöntemi (`to_bits`, `from_bits`, `is_normal`, `is_subnormal`
ve yuvarlama sınırları) yorumlayıcıda 64 bit duyarlılıkla değerlendirilirken,
genişlikten bağımsız denetimler (`is_finite`, `is_nan`) her iki genişlikte
de uyuşur.
:::

## Boş tür {#empty-type}

`!` türünün hiçbir değeri yoktur. Iraksayan bir ifade, herhangi bir sonuç
türünün beklendiği yerde kullanılabilir; bu durum `!` türünü o türle eşit
kılmaz. Ne `()`, ne bir `unknown` değeri ne de bir kayıt değişmezi bu türü
kurabilir. Takma adlar bu kuralı korur; ilgisiz bir adlandırılmış türün
yazılışı ise özel bir davranış sağlamaz.

`core.math.logic.Void`, `!` için bir takma addır. Onun `Proof<P>` kaydı,
tanığı olarak gerçek bir `P` değeri tutar; rastgele bir tam sayı rastgele bir
önermeyi kanıtlamaz.

## Kayıtlar (çarpım türleri) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Kayıt değişmezleri:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

Bir kayıt değişmezi, türün bildirdiği **her** alanı adlandırmak zorundadır:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Bu kural, bir kayıt değişmezinin göründüğü her yerde ve başlığının nasıl
yazıldığına bakılmaksızın geçerlidir — `Point { … }`, bir `implement` bloğu
içindeki `Self { … }`, tür açıklamalı bir `let` bağlaması veya bir fonksiyon
dönüş ifadesi.

Kayıt güncellemesi, kalan alanları bir temel değerden doldurur ve alanların
bir alt kümesini adlandırabilen tek biçimdir:

```verum
let p2 = Point { x: 3.0, ..p };    // y alanını p'den kopyalar
```

### Alan görünürlüğü {#field-visibility}

Bir kaydı dışa aktarmak, işaretlenmemiş alanları tanımlandığı modüle özel
bırakır. Diğer modüllerden doğrudan erişime izin vermek için bir alanı
`public` yapın. Bunun yerine genel bir fabrika fonksiyonu ve erişimciler
kontrollü erişim sağlayabilir. Yukarıdaki örnekler alanları kendi
tanımlandıkları modül içinde kullanmaktadır.

Bir alanı okumak, yazmak veya bir örüntü içinde adlandırmak o alana erişim
gerektirir. Yapılandırma, `..base` veya bir varsayılan değerle sağlananlar da
dahil olmak üzere her alana erişim gerektirir. Özel alanlarına erişmeden de
adlandırılmış türünden bir değeri iletebilir veya ödünç alabilirsiniz.

Kapalı bir yapısal kayda dönüştürmek özel alanları açığa çıkaramaz.
Adlandırılmış bir türe geri dönüştürmek, alanların adları ve türleri birebir
aynı olsa bile, onu yapılandırma izni gerektirir.

### Satır çok biçimliliği {#row-polymorphism}

Kayıt türleri *genişletilebilir* olabilir — bilinen alanları belirtin ve
geri kalanını sonda yer alan bir satır değişkeniyle açık bırakın. Satır
çok biçimli fonksiyonlar, en azından listelenen alanlara sahip olan her
kayıtla çalışır:

```verum
// Başka ne içerdiğine bakılmaksızın `x: Int` alanına sahip herhangi bir
// kaydı kabul eder. Satır değişkeni `r` kalan alanları yakalar.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // Tamam — r, { y: Int } ile birleşir
get_x(p3d);  // Tamam — r, { y: Int, z: Int } ile birleşir
```

Birden fazla bilinen alan ve bir satır değişkeni:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

İç içe satır çok biçimliliği — her iç kayıt kendi satır değişkenini
taşıyabilir:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Kapalı bir kayıt — satır değişkeni olmayan — alan kümesinde birebir eşleşme
gerektirir; satır çok biçimli kod kesin olarak daha esnek olacak şekilde
tasarlanmıştır. Açık biçimin şu anda alan-varlığı kısıtını zorunlu kılmadan
*ayrıştırıldığına* dikkat edin: adlandırılan alanları eksik olan bir kayıt
henüz reddedilmemektedir. Güncel durum için
**[Satır Çok Biçimliliği](/tr/docs/language/row-polymorphism)** sayfasına
bakın.

## Toplam türleri (varyantlar) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Veri yükü olmayan, adlandırılmış alanlara sahip veya demet veri yüküne sahip
varyantların tümü aynı bildirim içinde desteklenir.

Adlandırılmış varyant alanlarının kendi görünürlüğü vardır. Bir toplam
türünü dışa aktarmak, onun özel alanlarını dışa aktarmaz. Tanımlandığı
modülün dışında yapılandırma yapmak, seçilen veri yükündeki her alana
erişim gerektirir. Örüntüler görünür alanları bağlayabilir ve geri kalanını
`..` ile atlayabilir; özel bir alanı açıkça adlandırmak `_` ile bile olsa
reddedilir. Yeniden adlandırılmış içe aktarmalar ve tür takma adları, özgün
bildirimin alan görünürlüğünü korur.

Demet veri yüklü bir yapıcı, adlandırılmış bir yerden veya açık bir
referans çözmeden (dereference) okunan kısıtlanmamış bir değeri kopyalar.
Afin veya doğrusal bir yerel değişken, sahipliğini veri yüküne aktarır. Bir
referans veri yükü, referans türünü korur ve özgün değere işaret eder. Yeni
hesaplanmış bir değer doğrudan veri yükü hâline gelir.

Yerel (native) çıktıda, açık bir referans çözmeden yapılandırılan kayıt veri
yükleri için hâlâ bir sınırlama vardır: `Choice.Value(*borrowed)` biçiminde,
özgün kaydın sonradan değiştirilmesi veri yükünü değiştirebilir.

Yapıcılar tür adı altında ad alanına alınır:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Bir yapıcı, kendisini bildiren toplam türünü ve tür argümanlarını korur.
Örneğin `Color.Red`, `Color` türündedir; protokol sınırları bu bildirilen
türe göre denetlenir. Bildirilen bir durumu veya demet kaydını yapılandırmak
bellek ayırabilir ve başarısız olabilir, ancak bir kullanıcı geri çağırımını
tetiklemez veya haricî duruma erişmez; bu nedenle `pure fn` içinde izin
verilir. Veri yükünü hesaplayan çağrılar kendi hesaplama özelliklerini
korur; eşzamansız veya saf olmayan bir çağrıyı bir yapıcı içine sarmak o
çağrıyı saf hâle getirmez. Bir yapıcı adını gölgeleyen bir fonksiyon kendi
sözleşmesini korur.

Ayrı toplam bildirimleri, durumları ve veri yükleri çakışsa veya bir bildirim
diğerinin tüm durumlarını içerse bile farklı türler olarak kalır. Aralarında
dönüşüm yapmak için hedef durumları açıkça yapılandırın. Şeffaf bir
[takma ad](#type-aliases) özgün bildirimi korur; durumlarını örüntü eşleme
ile incelemek bu kimliği değiştirmez.

## Demetler {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

Sondaki virgül hem `(42,)` değerinde hem de `(Int,)` türünde tek elemanlı bir
demet (tuple) oluşturur. Parantezler tek başlarına içlerindeki ifadeyi veya
türü gruplar.

Bir demet bileşeni, daha sonraki bir bileşeni türlendirmek için kullanılan
değeri adlandırabilir. `(key: Int, C.at(key))` içinde `C.at` saf yöntemi
ikinci bileşenin türünü seçer. Bir `p` ikilisi `p.1: C.at(p.0)` türüne
sahiptir. Her iki bileşeni birlikte yapı bozmak (destructuring) bu ilişkiyi
korur. Bir ikilinin ilk bileşenini başka bir ikilinin ikinci bileşeniyle
karıştırmak, indekslerinin uyuştuğuna dair kanıt gerektirir.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

`p.0`'a yazmak veya onu değiştirilebilir biçimde ödünç almak `p.1`'i
geçersiz kılar. Eski veri yükü atılabildiğinde tüm ikiliyi değiştirin.
`(key: Int, Int where |value| value == key)` gibi ham bir iyileştirme bir
tanı iletisi (diagnostic) alır; daha önceki bir değere bağımlılık için
denetlenmiş bir tür ailesi kullanın.

Yeni döndürülmüş bir demetten afin bir alan seçmek o alanı aktarır ve
kardeşlerini düşürür (drop). Örneğin `let sender = oneshot<Int>().0;`
göndericiyi tutar; atılan alıcı bir sonraki deyimden önce kanalı kapatır ve
ardından `sender.send(73)` çağrısı `Result.Err(73)` döndürür.

`type Position is (Int, Int);` gibi bir bildirim, adlandırılmış bir demet
kaydı tanımlar. Onu `Position(12, 5)` ile yapılandırın. `(12, 5)` ifadesi
isimsiz `(Int, Int)` türüne sahiptir. Her iki biçim de konumsal örüntüleri
destekler. `(first, .., last)` gibi bir örüntüde, çarpım bir toplam
durumunun içine yerleştirilmiş olduğunda bile `last` bağlaması bildirilen
son alanı seçer.

## Diziler ve dilimler {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // sabit boyutlu dizi
let zeros: [Int; 10] = [0; 10];                // yinelenen eleman
let ys: &[Int]       = &xs[..];                // dilim (uzunluk taşıyan referans)
```

`[T; N]` **sabit boyutlu** bir türdür: `N` türün parçasıdır, dolayısıyla
`xs.len()` derleme zamanı sabitidir ve bir bağlama altında değişemez.

Sabit bir dizi, dilimler üzerinde bildirilen yöntemleri çağırabilir. Örneğin
`mac.finalize().to_list()`, sabit dizili bir özeti bir kez değerlendirir ve
baytlarını listeye kopyalar. Paylaşılan bir alıcı özgün diziyi okuyabilir;
değiştirilebilir bir dilim yöntemi ise yazılabilir bir dizi veya taze bir
dizi değeri gerektirir.

`[T; _]` türündeki bir parametre, eleman türü `T`'yi korurken uzunluğu
belirtilmeden bırakır. `pairs: &[(Int, Bool); _]` ile bir `for pair in pairs`
döngüsü `pair.0`'dan bir `Int` ve `pair.1`'den bir `Bool` okur.

Bir diziye yapılan referans **dilime boyutsuzlaşır** (unsizes to a slice).
Aşağıdaki üç yazılışın tümü uzunluk taşıyan bir dilim referansı üretir;
dolayısıyla `&[T]` alan bir fonksiyon doğrudan bir diziyi kabul eder:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // yalın referans — uzunluğu 5 olacak şekilde boyutsuzlaşır
total(&xs[..]);     // açık tam aralık alt dilimi — uzunluk 5
total(&xs[1..3]);   // daha dar pencere — uzunluk 2
```

Bir dizi, dilim veya `List<T>` üzerindeki bir aralık, elemanlarını ödünç alır.
Hem `xs[1..3]` hem de `&xs[1..3]`, aynı iki eleman üzerinde paylaşılan bir
`&[T]` üretir. `xs` yazılabilir olduğunda, `&mut xs[1..3]` bu elemanların
güncellenmesine izin verir. Görünüm, yaşam süresi boyunca dayandığı
depolamayı ödünç alır.

Değiştirilebilir bir dilim üzerinden yazmak çağıranın dizisini günceller:

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys artık [0, 10, 20, 30]
```

### Bir diziyi liste olarak döndürme {#returning-an-array-as-a-list}

Bildirilmiş `List<T>` sonucuna sahip bir fonksiyon veya kapanış (closure)
için, doğrudan döndürülen paketlenmiş sayısal bir dizi yeni bir listeye
kopyalanabilir. Dönüş işlemi liste depolaması ayırır ve her elemanı
kopyalar; böylece çağıran sonucu `push` ile büyütebilir. Boş bir dizi de
büyütülebilen boş bir liste üretir. Kopyalama işlemi eleman sayısıyla
orantılı süre alır.

Bu dönüşüm, kanonik `List` bildirimini ve onun desteklenen yapılandırma
işlemini kullanır. Aynı adlı bir kullanıcı türü, eşleşen jenerik argümanlar
veya tek başına bir `ArrayCoercible` işaretçisi buna yetki vermez.

Bu destek, yerel olarak yapılandırılmış bayt, tam sayı ve kayan noktalı
diziler için açık `return` ve kuyruk ifadelerini kapsar. Derleyici, basit iç
içe bloklar da dahil olmak üzere dizi yapılandırmasını ve dönüşe yapılan
doğrudan değer taşımalarını izleyebilmelidir. Bir kapanış kendi bildirilmiş
sonuç türünü kullanır.

Keyfî dizi parametreleri, diğer fonksiyon çağrılarından gelen sonuçlar veya
dallar ve döngüler arasından seçilen değerler için otomatik dönüşüm
kurulmaz. Tek başına bir dizi tür ek açıklaması bu dönüşümü kurmaz. Mevcut
bir listeyi döndürmek liste depolamasını korur; bir argüman, kayıt alanı
veya yerel değişken üzerinde bir liste türü bildirmek bu diğer konumlarda
aynı dönüş dönüşümünü etkinleştirmez.

### Bayt tamponları ve FFI {#byte-buffers-and-ffi}

Açıkça türlendirilmiş bir bayt dizisi değişmezi, `N` adet bitişik bayt
içeren paketlenmiş bir tampon oluşturur. Ek açıklamasız `[0; N]` genel liste
depolaması kullanır. Bir çağrı tarafından döndürülen değere `[Byte; N]`
ek açıklaması eklemek, o değeri kendi başına bitişik bir bayt tamponuna
kopyalamaz. Ham bayt erişimi, gerçek tampon yapılandırması ve hedef arka uç
için **[FFI bayt tamponu sözleşmesini](/tr/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**
izlemelidir.

```verum
let mut buf: [Byte; 128] = [0; 128];   // paketlenmiş, ABI-bitişik
let ptr = buf.as_ptr();                 // bir başlığı değil, buf[0] adresini gösterir
```

Yukarıdaki paketlenmiş tampon için `.as_ptr()` ve `.as_mut_ptr()`, ister
tampon üzerinde ister bir alt dilim üzerinde çağrılsın, ilk elemanın
adresini döndürür. İndeksleme aritmetiği korunur: `&buf[1..]` işaretçisi,
`&buf[..]` işaretçisinden tam olarak bir bayt ileridedir.

## Fonksiyon türleri {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

Fonksiyon **türleri** şunları içerir:

- isteğe bağlı bir `async` veya `pure` belirteci,
- parametre türleri (bağımlı imzalar için isteğe bağlı olarak adlandırılmış),
- dönüş türü,
- isteğe bağlı `using [...]` bağlam yan tümcesi,
- daha yüksek dereceli türler için 2. derece (rank-2) evrensel niceleme:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (çağıran `R`'yi _seçmez_ —
  fonksiyon her `R` için çalışmak zorundadır).

`async fn(A) -> B` türünün sonucu `B`'dir: onu çağırmak örtük bir future
oluşturmaz. Eşzamanlı (senkron) bir çağrılabilir, eşzamansız (asenkron) bir
çağrılabilir parametresini karşılayabilir; tersi için ise eşzamanlı
sözleşmenin kurulmuş olması gerekir. Her iki ek açıklama da saflık vaat
etmez. `using [...]`, çıkarılan hesaplama özelliklerinden ayrı olarak çalışma
zamanı bağlam bağımlılıklarını tanımlar. Türlendirilmiş hata sınırları
fonksiyon bildirimlerine aittir; `throws(E)` çağrılabilir-tür sözdizimi
değildir.

## Tür takma adları {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Takma adlar şeffaftır — derleyici birleştirme (unification) sırasında
`UserId` ve altta yatan iyileştirilmiş `Int` türünü aynı tür olarak ele
alır.

Bir tür takma adı üzerinden yapılan statik bir çağrı, seçilen yöntemin
parametre türlerini ve hesaplama özelliklerini korur. Eşzamanlı bir geri
çağırım, aynı eşzamanlı yöntemi her iki yazılış üzerinden de çağırabilir.
Bir takma ad üzerinden ulaşılan veri yükü yapıcısı da argümanlarındaki
hesaplamaları denetler.

Jenerik bir fabrika fonksiyonu, bir geri çağırım tutan bir kayıt
döndürebilir. Örneğin `Rule<Int>.new(even)`, adlandırılmış `even`
fonksiyonunu bir `Rule<Int>` içinde saklayabilir. Ödünç alınmış bir
argümanı saklayan bir fabrika, onun yaşam süresini de döndürülen kayda
taşır.

Dil kapsamı `Epoch` (`Int`), `u32` (`UInt32`) ve `RawPtr` (`*mut Int`)
düşük seviyeli takma adlarını içerir. Bildirilen tür parametreleri, yerel tür
bildirimleri ve açıkça içe aktarılan (mounted) türler bu adları gölgeleyebilir.
Nitelikli arşiv bildirimleri, eşleşen kısa bir ad üzerinden bir dil takma
adının yerini almak yerine sahiplerini korur.

Ham bir işaretçinin VBC (Verum bayt kodu) ABI temsili opaktır. Düzeni tek
başına sahiplik veya türlendirilmiş bir kopyalama/yok etme tanığı kurmaz.
Kaynak alan üst verisi, yalnızca her bileşen bildirilmiş bir temsile sahip
olduğunda anlamsal bir türü korur; bkz.
`crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

:::note{title="Üst düzey `is` ve ilişkili tür `=` karşılaştırması"}
Üst düzey tür tanımları her zaman `is` kullanır, asla `=` kullanmaz. `=`
biçimi **`implement` ve `protocol` blokları içindeki ilişkili tür
bağlamaları** için ayrılmıştır (örneğin, `implement Iterator for Watch { … }`
içinde `type Item = WatchEvent<T>;`). Tüm kurallar için
[Dilbilgisi başvurusu — Tür tanımları](/tr/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)
bölümüne bakın.
:::

## Yeni türler (Newtypes) {#newtypes}

Bir newtype, tek bir veri yükü üzerinde tanımlanan ayrı bir adlandırılmış
türdür:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` bir dönüşüm olmadan `Fahrenheit` türüne ATANAMAZ.
```

Newtype'lar veri yüklerinin çalışma zamanı temsilini kullanır. Değer
kopyaları ve yapısal temizleme, veri yükünün bildirilmiş sahiplik kurallarını
izler; afin veya doğrusal bir veri yükü kopyalanabilir hâle gelmez. Bkz.
**[sahiplenilmiş değerleri kopyalama](/tr/docs/language/references#copying-owned-values)**.

Türlendirilmiş yok etme şu anda, yalnızca veri yükünü sessizce düşürerek
bildirilmiş yıkıcıyı atlamak yerine, şeffaf bir newtype üzerinde açık bir
`Drop` gerçeklemesini reddeder.

## Birim türü {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Sıradan adlandırılmış bir birim türünün boyutu ve adımı (stride) sıfır,
hizalaması ise bir bayttır. Jenerik bir birim türü her tür argümanı için
aynı düzene sahiptir.

## Varoluşsal (opak) türler {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

Çağıran, somut tür imzaya sızmadan `Iterator<Item = Int>` protokolünü
gerçekleyen _bir_ tür görür.

## Dinamik (protokol) nesneler {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P`, boyutu belirsiz (unsized) bir çalışma zamanında çok biçimli
protokol nesnesidir; bu nedenle karma koleksiyonlar kutulanmamış değerler
yerine kutulanmış sahiplenici tutamaçlar (`Heap<dyn P>`) veya ödünç
alınmış referanslar (`&dyn P`) saklar. `List<T>`, doğrudan bir
`[a, b, c]` dizi değişmezinden yapılandırılır — koleksiyon makrosuna
gerek yoktur. `dyn` yerine statik jenerik bir sınırın ne zaman tercih
edileceği için **[Protokoller](/tr/docs/language/protocols)** sayfasına
bakın.

## Jenerikler {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Sınırlar `:` ile yazılır ve `+` ile birleştirilir. Negatif sınırlar `!`
kullanır:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Tam tür-parametresi sözdizimi için
**[Jenerikler](/tr/docs/language/generics)** sayfasına bakın.

## İyileştirme türleri (önizleme) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

**[İyileştirme Türleri](/tr/docs/language/refinement-types)** bölümünde
ele alınmıştır.

## Bağımlı türler (önizleme) {#dependent-types-preview}

```verum
// Sigma türü — uzunluk indeksli vektör
type SizedVec is n: Int, data: [Int; n];

// Yol türü yapıcısı (kübik HoTT): A içinde a'dan b'ye yollar
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

**[Bağımlı Türler](/tr/docs/language/dependent-types)** bölümünde ele
alınmıştır.

## `where` yan tümceleri {#where-clauses}

Değer iyileştirmeleri, daha doğal okunduğunda bir `where` yan tümcesinden
sonra da yazılabilir:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Afin türler {#affine-types}

Sıradan Verum türleri kısıtlanmamıştır (değerle kopyalama). Münhasır bir
kaynağı modellerken tür tanımının başına `affine` (en fazla bir kez:
yalnızca taşıma, düşürülebilir) veya `linear` (tam olarak bir kez: açıkça
tüketilmelidir) ekleyin:

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

Bkz. **[Doğrusallık](/tr/docs/language/linearity)** ve
**[Bellek Modeli](/tr/docs/language/memory-model)**.

## Yetki kısıtlı türler {#capability-restricted-types}

Yetki kısıtlı bir tür (`T with [...]`), derleme zamanında bir değer üzerinde
hangi yöntemlerin çağrılabileceğini daraltır:

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

Yerleşik yetki sözlüğü `Read`, `Write`, `ReadWrite`, `Admin`, `Transaction`,
`Network`, `FileSystem`, `Query`, `Execute`, `Logging`, `Metrics`, `Config`,
`Cache` ve `Auth` değerlerini kapsar; ayrıca herhangi bir tanımlayıcı özel
bir yetki tanımlayabilir.

Yetki daraltma **monoton biçimde daralır**: `Database with [Read, Write]`,
`Database with [Read]` türünün bir alt türüdür; dolayısıyla daha dar bir
kümenin beklendiği yere daha zengin bir tutamaç (handle) geçirmek otomatik
olarak başarılı olurken, yetkileri genişletmek derleme zamanında
reddedilir. Yetki kısıtlı türler ayrıca `using [...]` yan tümceleriyle
doğrudan birleşir (örneğin, `using [Database with [Read], Logger]`).

Tüm tür düzeyi kurallar için
**[Yetki Türleri](/tr/docs/language/capability-types)** sayfasına ve CBGR
(yetki tabanlı nesil referansları) referanslarında taşınan 8 bitlik çalışma
zamanı yetki maskesi için
**[CBGR iç yapısı → Yetki bitleri](/tr/docs/architecture/cbgr-internals#capability-bits)**
bölümüne bakın.
