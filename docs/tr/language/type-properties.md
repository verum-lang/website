---
sidebar_position: 30
title: Tür Özellikleri
description: "T.size, T.alignment, T.name ve benzerleri aracılığıyla derleme zamanı tür üstverisi."
locale: "tr"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/tr/docs/language/type-properties"
---

# Tür Özellikleri {#type-properties}

Verum, derleme zamanında türleri birinci sınıf değerler olarak ele alır.
Herhangi bir tür ifadesi, sıradan nokta gösterimiyle erişilebilen — şeklini,
kimliğini ve sınırlarını tanımlayan sabitlerden oluşan — bir **özellikler**
kümesi taşır:

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

Parantez yok. İçsel fonksiyon (intrinsic) yok. Özellikler türün kendisine
bağlı değerlerdir; derleyici bunları bildirimden ve tür argümanlarından çözer.
Yorumlanan soysal (generic) çağrılar bu argümanları tanık (witness) olarak
korur.

Yerleşim ve kimlik bu özellikleri doğrudan kullanır; paralel
`size_of<T>()`, `align_of<T>()`, `stride_of<T>()`, `bits_of<T>()`,
`type_id<T>()` veya `type_name<T>()` standart kütüphane fonksiyonları yoktur.
Bu adlar örtük derleyici yerleşikleri değildir. Bir proje bu adlarla kendi
fonksiyonlarını bildirebilir; sıradan imza ve argüman denetimleri uygulanır.
`@size_of(T)` ve `@align_of(T)` biçimleri reddedilir: `T.size` ve `T.alignment`
ya da bir dizide elemanları aralıklarken `T.stride` kullanın.

## Tam özellik kümesi {#the-full-property-set}

Dilbilgisinden:

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| Özellik      | Tür     | Anlamı                                               |
|--------------|---------|------------------------------------------------------|
| `T.size`     | `Int`   | `T` değerinin bayt cinsinden boyutu.                 |
| `T.alignment`| `Int`   | Bayt cinsinden gereken hizalama.                     |
| `T.stride`   | `Int`   | Hizalamaya yuvarlanmış boyut — bir dizideki adım (stride). |
| `T.min`      | `T`     | Sayısal bir skaler türün en küçük sonlu değeri.      |
| `T.max`      | `T`     | Sayısal bir skaler türün en büyük sonlu değeri.      |
| `T.bits`     | `Int`   | Sayısal bir türün, `Bool`'un veya `Char`'ın depolama genişliği. |
| `T.name`     | `Text`  | Derleme zamanı dizgesi olarak kanonik tür adı.       |
| `T.id`       | `UInt64`| Bağlanmış tek bir program içinde tam türün denetlenmiş kimliği. |

Derleyici özellikleri bildirim üstverisinden çözer. Soysal sorgular,
özelleştirme veya yorumlanan yürütme gerçekleşene kadar tür tanıklarını korur.
Eksik üstveri bir hatadır; bir özellik, keyfi yansımanın (reflection) bir
sabit-ifade bağlamında yürütülebileceğinin vaadi değildir.

## Herhangi bir tür ifadesinde çalışır {#works-on-any-type-expression}

Uygulanabilir özellikler çözümlenen türe bağlıdır. Yerleşim özellikleri,
ilkel türlerin yanı sıra kullanıcı tanımlı türlerde de çalışır.

```verum
// İlkeller
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (Unicode skaler değeri)

// Kullanıcı tanımlı türler
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// Diziler ve dilimler
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// Referanslar — her katman için derleme zamanı sabitleri
&Int.size                      // 16  (ThinRef: ptr + generation + caps)
&checked Int.size              // 8   (katman 1: ham işaretçi)
&unsafe Int.size               // 8   (katman 2: ham işaretçi)
&[Int].size                    // 32  (FatRef: ThinRef + metadata + offset + reserved)

// Çok biçimli bir fonksiyondaki soysal türler
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

Sıradan bir toplam türü, varyant etiketi ve alan sayısı için sekiz bayt
ayırır. En büyük varyantın her alanı bir adet sekiz baytlık değer yuvası
ekler. Yalnızca birim varyantlara sahip bir toplamın boyutu sekizdir. En büyük
varyantı üç alan taşıyan bir toplamın boyutu ve adımı 32, hizalaması sekizdir.
Soysal yükler aynı yuvaları kaplar. Bu özellikler tahsis başlığını hariç
tutar.

Açık bir işaretsiz ayırt ediciye (discriminant) sahip bir toplam, her varyant
veri taşıdığında bu yerleşimi kullanabilir. Derleyici her etiketin belirtilen
genişliğe sığıp sığmadığını denetler. Örneğin, `@repr(UInt8)` 0'dan 255'e
kadar olan sıra sayılarını kabul eder. Yük yine de bir sonraki sekiz baytlık
yuvada başlar. Bu nedenle iki alanlı bir varyant hâlâ 24 bayta ihtiyaç duyar.

Yerleşim sorgusu böyle bir toplamda tek bir `@repr(UInt8)`, `@repr(UInt16)`
veya `@repr(UInt32)` yönergesini destekler. Bir birim varyant, ek bir
yerleşim yönergesi veya desteklenmeyen bir gösterimle birlikte açık bir etiket
genişliği tek başına boyutu ve hizalamayı belirleyemez.

`describe<T>` içinde, her tekbiçimlendirme (monomorphisation) somut `T`'yi
yerine koyar — çağırının sağladığı her `T` için bir sürüm vardır ve her
birinde `T.size` kendi sabitine katlanır.

## Sayısal özellikler {#numeric-properties}

`T.min` ve `T.max`, kayıtlı bir tam sayı veya kayan noktalı skaler türün en
küçük ve en büyük sonlu değerlerini verir. Çözümlenen bildirim gösterimi,
genişliği ve işaretliliği sağlar. Saydam takma adlar, `Int128` ve `UInt128`'in
tüm 128 biti dahil olmak üzere bu sınırları korur.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

Burada `probe` fonksiyonu `2^128 - 1` döndürür. Sayısal bir tür gibi
adlandırılan bir tür onun gösterimini kazanmaz. Tek başına `Numeric`
uygulamak da skaler sınırlar sağlamaz: kayıtlar, `Bool` ve `Char` `min` veya
`max` kullanamaz. Desteklenmeyen somut bir sorgu derleme hatasıdır.

Kayan noktalı türler için `min` en negatif sonlu değerdir ve `max` en büyük
pozitif sonlu değerdir. Her iki özellik de sonsuz döndürmez; `min` en küçük
pozitif değer anlamına gelmez.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

Bu, yaklaşık `-3.4028235e38` olan sonlu `Float32` alt sınırını döndürür.
Karşılık gelen `Float64` sınırları yaklaşık `-1.7976931348623157e308` ve
`1.7976931348623157e308`'dir.

Soysal bir sorgu, özelleştirme veya yorumlanan yürütme tam tür tanığını
sağlayana kadar ertelenir:

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

Özelleştirilmiş `probe` fonksiyonu `-2^127` döndürür. Yorumlanan bir çağrı,
tanığı eksikse veya skaler sınırları olmayan bir türe çözümlenirse başarısız
olur.

`T.bits` depolama genişliğini tanımlar ve `Bool` ile `Char` için de
kullanılabilir; bu kullanılabilirlik her iki türe de sayısal uç değerler
kazandırmaz.

## Adlar ve tanımlayıcılar {#names-and-identifiers}

`T.name`, çözümlenen bildirimden türetilen tanılama metnidir. Adsal (nominal)
türler modüllerini içerir; takma adlar hedef adı kullanır ve soysal argümanlar
görünür kalır. Bir tanılama adı tür dönüştürmeye yetki vermez veya kimlik
tesis etmez.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id`, **tek bir bağlanmış program içinde** eksiksiz çözümlenmiş bir türü
tanımlar. Bir kayıt değeri üzerinde `entry.id` kendi türüyle bildirilen alanı
okur. Dereferans yapan bir sahip üzerinden alan araması da aynı kuralı izler.
Takma adlar hedeflerine normalize olur. Ayrı adsal bildirimler, soysal
argümanlar, dizi uzunlukları ve referans değiştirilebilirliği veya güvenlik
katmanları ayrı kalır. Görüntülenen adlar kimlik tesis etmez. Birim türü bir
kimlik sorgusunda soysal argüman olarak kullanılabilir. Kimlik sorguları
bağlanmış programın bildirimlerine ihtiyaç duyar; bağımsız bir meta
değerlendirici kaynak yazımından bir kimlik somutlaştıramaz.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

Her sıkıştırılmış tanımlayıcı tam kanonik anahtarına karşı denetlenir. Bir
çakışma iki türü eşitlemek yerine başarısız olur. Çözümlenmemiş tanıklar,
eksik bildirimler, döngüsel takma adlar ve aşırı iç içe geçme de başarısız
olur. Üstverisi tam hesaplama sözleşmesini dışarıda bırakan çağrılabilir türler
tanımlanamaz.

Program içindeki çözümlenmiş türleri karşılaştırmak için kimlikleri kullanın.
Derlemeler, ayrı bağlanmış programlar veya derleyici sürümleri arasında kararlı
değildirler; bunları veritabanı şema tanımlayıcıları veya ağ protokolü
etiketleri olarak saklamayın. İki sayının eşitliği tek başına bir tür
dönüştürmeye yetki vermez veya denetlenmiş bir tür tanığının yerini almaz.

## Referanslar, dilimler ve demetler {#references-slices-and-tuples}

Referans türlerinin katman başına iyi tanımlanmış boyutları vardır:

| Referans biçimi          | Boyut    | Notlar                                  |
|--------------------------|----------|-----------------------------------------|
| `&T` (Katman 0, boyutlu) | 16 bayt  | ThinRef — ptr + generation + capabilities |
| `&T` (Katman 0, boyutsuz)| 32 bayt  | FatRef — ThinRef + metadata + offset + reserved |
| `&checked T` (Katman 1)  | 8 bayt   | yalın işaretçi                          |
| `&unsafe T` (Katman 2)   | 8 bayt   | yalın işaretçi                          |

`&[T]` dilimi her zaman FatRef biçimini (32 bayt) alır.

Demetler anonim kayıtlar olarak yerleştirilir:

```verum
(Int, Bool).size               // 16 — Int için 8 + Bool için 1 + 7 dolgu
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## İyileştirmelerde ve türlerde kullanım {#use-in-refinements-and-types}

Tür özellikleri iyileştirme yüklemlerinde ve dizi sınırlarında yer alır:

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

Özellikler sabit olduğundan, SMT çözücüsü doğrulama sırasında bunları somut
sayısal değişmezler olarak ele alır.

## Örnekler {#examples}

### Arena boyutlandırma {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### Yansımalı hata ayıklama {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### Derleme zamanı doğrulaması {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## Ayrıca bkz. {#see-also}

- **[Türler](/tr/docs/language/types)** — tür dilbilgisi.
- **[İyileştirme Türleri](/tr/docs/language/refinement-types)** — yüklemlerde `T.size` kullanımı.
- **[`stdlib/mem`](/tr/docs/stdlib/mem)** — bellek işlemleri.
- **[Meta Programlama](/tr/docs/language/meta/overview)** — derleme zamanı programlaması.
