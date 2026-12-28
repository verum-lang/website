---
sidebar_position: 6
title: Protokoller
description: "Verum belgeleri: Protokoller."
locale: "tr"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/tr/docs/language/protocols"
---

# Protokoller {#protocols}

**Protokol**, Verum'un arayüz mekanizmasıdır — bir türün gerçekleyebileceği
yöntem ve ilişkili tür imzaları kümesidir. Protokoller, istediğiniz statik
çok biçimlilik ile derleyicinin düzenlediği gönderim (dispatch) arasındaki
köprüdür.

## Bir bakışta gönderim biçimleri {#dispatch-forms-at-a-glance}

| Biçim | Sözdizimi | Gönderim (Dispatch) | En iyi kullanım alanı |
|---|---|---|---|
| **Statik genel sınır** | `fn f<T: Display>(x: &T)` | Tekbiçimlendirilmiş (0 ns) | Sıcak yollar, koleksiyonlar, sıfır ek yüklü soyutlamalar |
| **Varoluşsal dönüş** | `fn items() -> some I: Iterator<Item = Int>` | Protokol arkasına gizlenmiş statik somut tür | Karmaşık yineleyici/future bağdaştırıcılarını temiz biçimde döndürmek |
| **Dinamik protokol nesnesi** | `&dyn Widget`, `Heap<dyn Shape>` | Vtable dolaylı yönlendirmesi | Heterojen koleksiyonlar, eklentiler, çalışma zamanı genişletilebilirliği |
| **Bağlam protokolü** | `context type Logger is protocol { ... }` | Görev-yerel DI (`using [Logger]` / `provide`) | Çağrı ağaçları boyunca değiştirilebilir servisler (DB, Clock, Logger, HTTP) |

## Protokol tanımlama {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` protokolü bildirir.
- Yöntem imzaları gövdesiz olarak `fn name(...) -> ReturnType` biçimini kullanır.
- **İlişkili türler** (`type Item;`), gerçeklemelerin tür düzeyinde
  parametreler sağlamasına olanak tanır.
- `Self` gerçekleyen türe; `Self.Item` ise onun ilişkili türüne başvurur.

:::warning{title="Tek başına protocol P { ... } dilbilgisine uygun değildir"}

Dilbilgisi `protocol` anahtar sözcüğüne yalnızca bir tür tanımı üzerinden
ulaşır; bu nedenle `type P is protocol { ... };` kanonik yüzeydir. Şöyle
yazmak:

```verum
public protocol P {           // not the grammar
    fn f(&self) -> Int;
}
```

ayrıştırıcı tarafından hâlâ kabul edilir ve kendi dosyası içinde tür
denetiminden geçebilir, ancak yalın `protocol` bildirimleri modül
içe aktarımlarında güvenilir biçimde dışa aktarılmaz.

Her zaman `type P is protocol { ... };` biçimini kullanın.

:::

## Gerçekleme {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

Somut bir alıcı uygun bir içkin (inherent) yönteme sahip olduğunda, bir
protokol aynı ada sahip bir üye tanımlasa bile `g.reading()` gibi bir çağrı
o yöntemi seçer. İki gerçeklemenin sırası seçimi etkilemez. `T: Sample`
kısıtına sahip jenerik bir işlevde denetleyici, `T` üzerindeki çağrıları
denetlemek için `Sample` tarafından bildirilen imzayı kullanır.

Somut bir gerçekleme, parametrelerinin ve sonuçlarının bildirilen toplam
türlerini korur. Örnek ve ilişkili yöntemleri aynı toplam türün değerlerini
değiş tokuş edebilir. İki ayrı bildirim, aynı yük türleriyle aynı varyantları
listeleseler bile birbirinden ayrı kalır.

Birden fazla protokol somut bir alıcı için aynı yöntemi kalıtım alabilir.
Bunlar tek bir bildirime başvurduğunda ve alıcının tek bir gerçeklemesi
olduğunda, döndürülen bir referansın nereye işaret edeceğini o gerçekleme
belirler. Örneğin, `ListIter<Int>.next()` özgün listenin içine işaret eden
bir referans verebilir. Elemanı kullanılırken listenin yaşamaya devam etmesi
gerekir.

Otomatik temizleme, kanonik `core.base.protocols.Drop` bildiriminin bir
gerçeklemesini kullanır; nitelikli ve yeniden adlandırılmış içe aktarımlar
(`mount`) bu kimliği korur. `Drop` adlı ilgisiz bir protokol veya `drop`
adlı bir içkin yöntem otomatik temizlemeyi kaydetmez.

## Protokol kalıtımı {#protocol-inheritance}

Protokoller diğerlerini genişletebilir:

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Marker: types are trivially copyable. No new methods.
};
```

## Varsayılan yöntemler {#default-methods}

`PartialEq` karşılaştırma yöntemlerini bildirir. `Eq` yansımalılık
sözleşmesini ekler.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Default methods — overridable in implementations.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

Gövdeli bir yöntem, gerçeklemelerin geçersiz kılabileceği bir varsayılan
sağlar. Gövdesiz bir yöntem zorunludur. `PartialEq` içinde `eq`'yu ve `Ord`
içinde `cmp`'yi gerçekleyin. Bir `Eq` gerçeklemesi `PartialEq`'yu da
sağlamalıdır ve bir `Ord` gerçeklemesi `Eq`'yu sağlamalıdır. Her üst
yükümlülük, bildirilen tür argümanları ve ilişkili bağlamlarla denetlenir.

Varsayılan bir yöntem içinde `Self.number()`, gerçekleyen tür tarafından
sağlanan alıcısız `number` yöntemini çağırır. Protokol bu yöntemi kendisi
bildirebilir veya bir üst protokolden kalıtım alabilir. Çağrı, üst protokolün
uygulanan tür argümanlarını ve gereken `using` bağlamlarını denetler. İki
üst protokol aynı ada sahip bağımsız yöntemler bildiriyorsa çağrı belirsizdir.

Örneğin bir tam sayı anahtarı karşılaştırmasını sağlayıp ardından yansımalı
eşitlik bildirebilir.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` varsayılan karşılaştırma gövdesini kullanır. `eq` yöntemini
işaretçi gerçeklemenin içine koymak, eksik `PartialEq` gerçeklemesi tanısı
üretir.

## Özelleştirme {#specialisation}

Jenerik bir gerçekleme daha özgül bir geçersiz kılmaya sahip olabilir:

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // generic
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // memcpy fast path
        /* ... */
    }
}
```

Derleyici, `Verum.toml` içindeki `[protocols].coherence` tarafından yönetilen
(varsayılan olarak `strict`; `lenient` ve `unchecked` de mevcuttur) bir
tutarlılık aşamasını her derlemede çalıştırır. Üç kuralı denetler:

- **Çakışma (Overlap)** — iki gerçekleme `@specialize` olmadan aynı
  `(protocol, type)` çiftine uygulanamaz. Varsayılan `strict` kipinde,
  çakışan gerçeklemeler `error<E405>` ile reddedilir (`lenient` altında
  ise uyarılara düşürülür).
- **Açık katılım (Opt-in)** — çakışan bir özelleştirme `@specialize`
  taşımalıdır.
- **Yetim kuralı (Orphan rule)** — bir gerçekleme, protokolün veya türün
  tanımlandığı yerde bulunmalıdır (şu anda bir `[coherence]` uyarısı olarak
  raporlanır; bkz. [Tutarlılık (yetim kuralı)](#coherence-orphan-rule)).

Denetlemediği şey ise **sözleşme denkliğidir**. Özelleştirilmiş gövdenin
jenerik gövdeyle aynı sözleşmeleri sağladığını hiçbir şey doğrulamaz:
jenerik gerçeklemeden farklı davranan bir `@specialize` geçersiz kılması
kabul edilir — ikisinin birbirinin yerine geçebilir kalmasını sağlamak
sizin sorumluluğunuzdadır.

## İlişkili tür projeksiyonları — `Self.Item` {#associated-type-projections-self-item}

Bir ilişkili tür, onu bildiren protokole aittir. Bu örnekte `Samples`,
`Item`'ı bildirir. Alt protokolü `Readable` ise aynı türü `read` sonucunun
türü olarak kullanır.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

Bir yöntemin `where` yan tümcesi, bildiren protokoldeki ilişkili türü
kullanır. Hem `Supplier` hem de `Sibling` tek bir somut tür için `Item`
tanımlarsa, `where Self.Item: Enabled` yan tümcesine sahip bir `Supplier`
yöntemi `Supplier` tarafından seçilen türü denetler. Aynı kural protokol
içe aktarılan bir modülden geldiğinde de geçerlidir.

Bir gerçekleme `S: Source` ve `P: fn(&S.Item) -> Bool` bildirdiğinde,
`P`'nin argümanını `Source` kısıtı belirler. `Source.Item = Int` ve
`Alternate.Item = Bool` olan bir tür için yüklem `&Int` alır. Derleyici
yüklemi denetlemeden önce bir ilişkili tür eşitliği `S`'nin somut türünü
sağlayabilir.

Bir yöntem, biçimi bir ilişkili tür eşitliğiyle sabitlenmiş bir öğeyi
yapıbozumuna uğratabilir. `where Self.Piece = (Int, Int)` ile, `Self.Piece`
okuyan bir yöntem bunu `let (left, right) = self.read();` ile açabilir.
`where Self.Piece = Choice<Int>` ile `Choice.Value(value)` ve `Choice.Empty`
ile eşleştirebilir. Alan görünürlüğü bildirilen toplam türü izler.

Varsayılan bir yöntem, öğesini kısıtlı bir jenerik işleve aktarabilir.
`fn identity<T: Mark>(value: T) -> T` olarak bildirilmiş bir işlev için
hem `identity(value)` hem de `identity<Self.Item>(value)` yöntemin
`Self.Item: Mark` kısıtını kullanır.

Bir protokol yöntemi, bir ilişkili türü kısıtlı bir kayıt için argüman
olarak kullanabilir. Örneğin, veritabanı `Pool` protokolü
`type Conn: Connection` bildirir. Bu kısıt, `PoolHandle<C>` türü
`C: Connection` gerektirdiğinden `acquire` yönteminin bir `Result` içinde
`PoolHandle<Self.Conn>` döndürmesine izin verir.
[Veritabanı havuzu protokolü](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

`Sample<T>` için `Samples` gerçeklemesi, `T: Sensor` olduğunda her zaman
`Item = T` ayarlar. `Readable` gerçeklemesi üzerindeki aynı kısıt, `read`
yönteminin gereken türü döndürdüğünü kanıtlar. Bu kısıtı kaldırmak üst
gerçeklemeyi kanıtlanmamış bırakır.

Bir gerçekleme, protokol argümanlarını ve ilişkili türleri yerine koyduktan
sonra kalıtım alınan imzalar da dahil olmak üzere geçerli her yöntem
imzasını korumalıdır. `Item = Bool` seçmek, `Self.Item` döndüren bir
yöntemi `Int` döndüren bir yöntemle karşılayamaz. Alıcı sahipliği ve
async kipi de uyuşmalıdır. Yönteme özgü jenerik adlar farklılık gösterebilir,
ancak bir gerçekleme protokolü çağıranların sağlamak zorunda olduğundan daha
güçlü kısıtlar gerektiremez. Bu yalnızca tür uyumluluğunu denetler;
davranış yasaları hâlâ kendi kanıtlarına ihtiyaç duyar.

Tam sayı iyileştirmeleri için yöntem uyumluluğu aynı temel türü ve her iki
yönde denetlenmiş gerektirmeyi gerektirir. Ayrı bildirimlerde `Int{>=0}`
yinelemek tanım kümesini korur; bunu `Int{>0}` ile değiştirmek korumaz.
Desteklenen kanıt parçası dışındaki yüklemler, aynı bildirilmiş takma ad
gibi yerleşik bir ortak kimliğe ihtiyaç duyar; yalnızca eşleşen metin yeterli
değildir. Desteklenen yüklemler ve reddedilme durumları için bkz.
[otomatik gerektirme denetimleri](/tr/docs/language/refinement-types#automatic-implication-checks).

Bir ilişkili tür üzerindeki kısıt, yöntemlerini jenerik çağıranlara sağlar.
`Source` protokolü `type Failure: Render;` ve `issue(&self) -> Self.Failure`
bildiriyorsa, `Render` `status` bildirdiğinde `S: Source` ile kısıtlanmış
bir çağıran `sample.issue().status()` çağrısını yapabilir. Seçilen
gerçekleme gerçek hata türüne aittir. Kalıtım alınmış bir `Source<Int>`
kısıtı `Render<Int>` içindeki `Int` argümanını da korur. İki kısıt aynı
yöntemi bildirirse niteliksiz çağrı belirsizdir.

### Projeksiyon altında yönteme özgü jenerikler {#method-local-generics-under-projection}

Bir protokol yöntemi kendi jeneriklerini tanımlayabilir ve bunlar aynı
imzada protokolün ilişkili türleriyle birleşir:

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` yineleyici gerçeklemesinden gelir. Her çağrı `U` türünü seçer.
İmza denetimi her iki kapsamı da korur. VBC indirmesi, alıcının bir
protokol kısıtı aracılığıyla bilindiği ve seçilen yöntemin kendi tür
parametrelerine sahip olduğu standart kütüphanedeki `Rev.fold` içinde
`self.iter.rfold(init, f)` gibi bir çağrıyı hâlâ reddeder.

### Varsayılan yöntem gövdeleri {#default-method-bodies}

Varsayılan yöntem gövdeleri, gerçekleyicinin sonraki iyileştirmesine göre
değil, bildirdikleri projeksiyon yüzeyine göre denetlenir. `Maybe<Self.Item>`
döndüren bir varsayılan gövde, protokol bildirimi sırasında bir kez tür
denetiminden geçirilir ve her gerçekleme için yeniden örneklenir; gövde,
belirli bir gerçekleyicinin `Item` seçimine bağlı olamaz.

## Jenerik ilişkili türler (GAT'ler) {#generic-associated-types-gats}

Bir ilişkili tür, tür veya değer parametreleri alabilir. GAT'ler varsayılan
olarak etkindir (`Verum.toml` içinde `[protocols].generic_associated_types
= true` ve `associated_types = true` gerektirir); bu bayrağı devre dışı
bırakan projeler jenerik ilişkili tür bildirimlerini reddeder. Aşağıdaki
protokol her girdi türünü bir çıktı türüne eşler.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

Gerçekleme, ilişkili türü protokolün bildirdiği **aynı sayıda**
parametreyle bağlamalıdır. Bildirilen `type Out<T>` karşısında
`type Out = Int` bağlamak bir uyumluluk hatasıdır (`E405`) ve bağlama
noktasında raporlanır.

İlişkili tür varsayılanları iyileştirmeler içerebilir: `type Size =
Int{it > 0};` yüklemi varsayılan türe yerleştirir. `:` sonrasındaki
kısıtlar protokolleri adlandırır; bir skaler iyileştirme protokol kısıtı
değildir. İlişkili bir bildirim `where` yan tümcesini varsayılandan önce
veya sonra koyabilir, ancak her iki konumda birden koyamaz.

### İlişkili aileler üzerindeki kısıtlar {#bounds-on-associated-families}

Olağan türlerle parametrelendirilen aileler için kaynak denetleyici, kabul
edilen her argüman için protokol kısıtlarını ve ilişkili tür eşitliklerini
denetler. `type Rows<R>: Stream<Item = R>;` gibi bir bildirim, seçilen
ailenin `Stream` gerçeklediğini ve `Item` türünün tam olarak `R` olduğunu
taahhüt eder. Bir gerçekleme bu taahhüdü keyfi `R` için bir `Text` akışıyla
veya bildirilmemiş bir `R: Row` varsayımına ihtiyaç duyan koşullu bir
gerçeklemeyle karşılayamaz. Bu gereksinim API'nin bir parçası olduğunda
bunu protokol ailesi üzerinde bildirin. Ailenin sonuç kısıtları olmasa
bile bir gerçekleme bu gereksinimi güçlendiremez.

Sahip parametreleri, aile parametreleri ve yöntem parametreleri ayrı
kapsamlara sahiptir. Kalıtım alınan kısıtlar ve ilişkili tür varsayılanları
kendi bildirim kapsamları kullanılarak denetlenir. Olası bir özelleştirilmiş
gerçekleme, ailenin taahhüt ettiği ilişkili tür eşitliklerini korumalıdır.
Eksik, çelişen veya desteklenmeyen kanıtlar bir uyumluluk tanısı üretir.

**Gerçekleme sınırı:** Olağan tür parametrelerine sahip aileler, kaynak
denetimi ve VBC arşivleri boyunca ayrı alıcı ve yerel parametre
kapsamlarını korur. Uygulama, sonuçtaki sabit türleri değiştirmeden,
yeniden adlandırılmış veya gölgelenmiş parametreler de dahil olmak üzere
gerçeklemenin kendi yerel parametrelerini yerine koyar. Yeniden sıralanmış
alıcı parametreleri kimliklerini korur. Her uygulama argüman sayısını ve
bildirilen tanım kümesini denetler; çağrılabilir sözleşmeler dahil
gerçekleme koşulları da sağlanmalıdır. Kalıtım alınan aileler, bildiren
protokollerinin gerçek argümanlarını korur.

Arşiv üst verileri gerçekleme başlığını ve ailenin yerel parametreleri ile
sonuç ifadesini korur. Yayımlama ve içe aktarma bu imzayı bildiren
modülünde detaylandırır ve protokol ile alıcı sahipliğini, bildirilen tanım
kümesini ve sonuç kısıtlarını denetler. Eksik veya tutarsız bildirim
kanıtları reddedilir. Bu denetimler imzaları ve tür uygulamalarını
doğrular; çalışma zamanı gerçekleme uyumluluğu ayrı doğrulama gerektirir.

`type Cell<N: meta Int{>= 0}>;` gibi bir değer parametresi sonucu belirli
bir negatif olmayan tam sayıyla dizinler. Bir gerçekleme `Cell<M>` tanımını
`Indexed<M>` olarak yaparsa, `Owner.Cell<3>` türü `Indexed<3>` olur.
`Indexed<4>` isteyen bir çağıran tür uyuşmazlığı alır. Aynı kural simgesel
dizinler ve `meta Bool` ile bildirilen Boole parametreleri için de geçerlidir.
Bir gerçekleme, protokolün bildirilen tanım kümesindeki her değeri kabul
etmelidir. Derleyici bir kütüphane yayımlarken ve arşivinden bir uygulamayı
çözerken bu kuralları denetler.

Yüksek mertebeli (higher-kinded) ve yaşam süresi aile parametreleri hâlâ
desteklenmemektedir. Açıkça protokolle nitelendirilmiş aile uygulamaları
ve denetlenmiş kanıtı olmayan ilişkili sonuç iyileştirmeleri reddedilir.
Bir protokolün kendi bildirimi içinde `Self` üzerinden kalıtım alınan
ailelere yapılan başvurular tam olarak desteklenmez.

### Yaşam süreleri bir GAT'i parametrelendirmez {#lifetimes-do-not-parameterise-a-gat}

Ayrıştırıcı `type Item<'a>` sözdizimini kabul eder, ancak kaynak denetimi
bu ilişkili aile parametresini `E405` ile reddeder. Bu boş bir parametre
listesi değildir ve Rust tarzı yaşam süresi nicelemesi sağlamaz. Sonucu
bir türe göre değişen bir aile için tür parametresi kullanın.

## Statik ve dinamik gönderim {#static-vs-dynamic-dispatch}

Somut bir alıcıyla jenerik bir çağrı o alıcının türünü korur. Bir `dyn`
nesnesi, çağıranların çalışma zamanında farklı alıcı türleri arasında
seçim yapmasına izin verir. İlişkili tür eşitlikleri yöntem imzasını bu
sınır boyunca görünür tutar.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` çağrıyı `R` üzerindeki kısıtı kullanarak denetler.
`read_dynamic` içinde çağıran `read()` yönteminin bir `Int` döndürdüğünü
bilir ve nesne gerçekleyen yöntemi seçer. `Item = Bool` olan bir gerçekleme
her iki işleve de aktarılamaz.

Bir yöntem `Self.Item` döndürdüğünde nesne üzerinde `Item`'ı açıkça
bağlayın. Bu, sonuç projeksiyonu bir demet (tuple) veya başka bir tür
içinde barındırdığında da geçerlidir. İlişkili tür varsayılanı,
gerçekleyicilerin geçersiz kılabileceği bir seçim sunar. Alıcı türü `Self`'in
kendisini döndüren bir yöntem somut bir alıcı gerektirir.

Bir nesne referansı jenerik çağrılarda bildirilen protokol kanıtını korur.
`&dyn Reading<Item = Int>` türündeki bir alıcı `read_static` işlevine de
aktarılabilir. Kanıt, tanımlayan protokolü, tam ilişkili eşitliklerini ve
bildirilen argümanlarıyla kalıtım alınan kısıtları içerir. Derleyici
derlenmiş bir kütüphaneyi yüklerken bu gereksinimleri korur.

`dyn Policy<Int>` gibi bir nesne ek açıklamasındaki konumsal protokol
argümanları şu anda `E405` üretir. `dyn Reading<Item = Int>` gibi adlandırılmış
ilişkili tür eşitlikleri, desteklenen ilişkili tür sözleşmesini tanımlar.

VBC indirmesi, bildirilen bir `Deref` gerçeklemesi veya bir takma ad
üzerinden alıcıyı çözerken tam protokol uygulamasını korur. Nesnenin gizli
`Self` türü o nesnenin kapsamında kalır; çağıranın jenerik parametresi
haline gelemez. Yukarıdaki ön uç sınırlaması hâlâ geçerlidir. Genel
varoluşsal açma ve keyfi ilişkili tür sonuçları kendi desteklenen bildirim
tanıklarını gerektirir.

Sahipli dinamik yükler somut bir çalışma zamanı kaynak tanımlayıcısı
gerektirir. Yorumlayıcı, eksik veya çözümlenmemiş bir bildirim tanığını
`generic ownership requires a resolved declaration witness` ile reddeder.
Protokol kısıtları kullanılabilir işlemleri tanımlar; bir ayırma yerleşimi
veya yok etme planı oluşturmaz. Kapsayan bir taşıyıcı kendi bildirilmiş
kaynak sözleşmesini korumalıdır. Bağlı bir ilişkili tür döndüren yöntemler
dahil ödünç alınmış nesne yöntem çağrıları VBC üzerinden yürütülür ve
serileştirmeden sonra sözleşmelerini korur.

Sahipli bir `Heap<dyn P>`, `Heap.new` tarafından kullanılan somut türü
korur. Sahip kapsam dışına çıktığında, yorumlayıcı ve yerel kod sahip
olunan alanları dahil o somut değer için yıkıcıyı (destructor) çalıştırır.
Yığını (heap) başka bir işleve aktarmak aynı sahibi devreder.

### Değiştirilebilir dinamik referanslar {#mutable-dynamic-references}

Doğrudan değiştirilebilir bir dinamik referans `&mut self` ile bildirilen
yöntemleri destekler. Seçilen gerçekleme somut alıcının depolaması üzerinde
çalışır. `fn measure(&mut self, q: &Quota) -> Int64` gibi bir yöntem
alıcıyı güncelleyebilir ve her çağrı tarafından sağlanan kayıttan `q.amount`
alanını okuyabilir. Değiştirilebilir bir nesne referansı, kısıtı çağrılan
yöntemleri bildiren jenerik bir `&mut T` parametresine de iletilebilir.

Nominal taşıyıcılara yönelik değiştirilebilir referanslar tam tür
argümanlarını korur. `type Carrier<T> is { value: T };` kaydı için bir
`&mut Carrier<Counter>`, `&mut Carrier<dyn Reading<Item = Int>>` haline
gelemez. Böyle bir referans, saklanan `Counter`'ın farklı bir gerçeklemeyle
değiştirilmesine izin verirdi. Takma adlar, açık tür dönüştürmeleri (cast)
ve işlev değeri dönüşümleri bu kuralı korur. Kural yönetilen, denetlenen ve
güvensiz referans katmanlarının tümüne uygulanır.

Silinmiş (erased) bir referans üzerinden tam değer kopyalama hâlâ
çözülmemiş bir depolama denetimi sınırlamasına sahiptir. `*destination =
*source` atamasını yapan jenerik bir işlev, somut türleri farklı olan
bağımsız olarak silinmiş alıcıları kabul edebilir. Yöntem gönderimi
denetimleri ve taşıyıcı değişmezliği bu işlemin doğruluğunu kanıtlamaz.
Bir referans üzerinden tam bir değeri kopyalarken veya değiştirirken somut
işaret edilen türü koruyun.

## Negatif kısıtlar {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

"`T`, `Send` olmalıdır ama `Sync` _olmamalıdır_" şeklinde okunur. İş
parçacığı başına tek sahip (single-owner-per-thread) API'ler için yararlıdır.

## Bağlam protokolleri {#context-protocols}

Bir protokol bir bağlam olarak bildirilebilir:

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

Bağlam protokolleri işlevler tarafından hem **gereksinim duyulabilir**
(`using [Logger]`) hem de günlükleyici arka uçları olarak hizmet veren
türler tarafından **gerçeklenebilir**. Bkz.
**[Bağlam sistemi](/tr/docs/language/context-system)**.

## Tutarlılık (yetim kuralı) {#coherence-orphan-rule}

Bir `implement P for T` gerçeklemesi yalnızca şu koşullardan biri
sağlanıyorsa tutarlıdır:
- Gerçeklemeyi sağlayan cog `P` protokolünü tanımlar veya
- Gerçeklemeyi sağlayan cog `T` türünü tanımlar.

İki cog'un birden bir `implement P for T` sağlaması alt akış çağrılarını
belirsiz bırakır; kural da bunu önlemek için vardır.

Aynı somut tür için aynı protokolün `@specialize` olmadan çakışan
gerçeklemeleri, varsayılan `strict` kipinde `error<E405>` ile reddedilir.
Çakışmayan bir yetim gerçekleme şu anda ilgili cog'ları adlandıran ve bir
newtype sarmalayıcısı öneren bir `[coherence]` uyarısı verir:

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

Kodu yetim kuralı katı biçimde uygulanıyormuş gibi yazın — taşınabilir
biçim newtype sarmalayıcısıdır.

## İşaretçi protokoller {#marker-protocols}

Tür denetleyicisine bir olguyu bildiren, yöntemsiz protokollerdir.
`core/base/protocols.vr` dosyasından:

```verum
type Send  is protocol {};                  // safe to move across threads
type Sync  is protocol {};                  // safe to share across threads
type Copy  is protocol extends Clone {};    // trivial copy semantics
type Sized is protocol {};                  // statically sized
type Unpin is protocol {};                  // can be moved while pinned
```

Derleyici kanıtlayabildiği yerlerde bunları otomatik olarak türetir;
`!Send`, `!Sync` vb. ile kapsam dışında bırakabilirsiniz.
