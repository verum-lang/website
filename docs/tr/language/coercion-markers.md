---
sidebar_position: 35
title: Tür Zorlama İşaretçileri
description: "Bir türün derleyicinin türler arası zorlamalarına nasıl dahil olduğu — ve kapsayıcıların neden asla dahil olmaması gerektiği."
locale: "tr"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/tr/docs/language/coercion-markers"
---

# Tür Zorlama İşaretçileri {#coercion-markers}

Verum'un birleştiricisi (unifier), türlerinizden hangisinin bir diğerinin
yerini alabileceğini **tahmin etmez**. Bir tür, `core/base/coercion.vr` içinden
bir işaretçi protokolü uygulayarak açıkça dahil olur. İşaretçiler boş
protokollerdir — yöntem yok, çalışma zamanı maliyeti yok — böylece tür zorlama
yüzeyi derleyicinin içine gömülü bir tablo değil, **okuyabileceğiniz bir
bildirimdir**.

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd artık Int yerine geçebilir

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

İşaretçiler yalnızca standart kütüphanenin türleri için değil, kendi
türleriniz için de çalışır.

## Hızlı Başlangıç {#quick-start}

Özel bir yeni türü (`CustomFd`), `implement IntCoercible for CustomFd {}` ile tamsayı tür zorlamasına açıkça dahil edin:

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## İşaretçiler {#the-markers}

| İşaretçi | Uygulamanın kazandırdığı | Şunun için uygulayın |
|--------|---------------------------|------------------|
| `IntCoercible` | Tür her iki yönde de `Int` ile birleşir. | Çalışma zamanı temsili bir tamsayı **olan** yeni bir tür (newtype): `FileDesc`, `Port`, `Duration` (nanosaniye), `MachPort`, `VmAddress`. |
| `SizedNumeric` | Boyutlu sayısal türler birbirleriyle çapraz zorlanır (`USize` ↔ `UInt64`, `Int32` ↔ `Int64`, `Duration` ↔ `Int64`). | `Duration` ve `Instant` gibi boyutlu sayısal skaler sarmalayıcılar. Kullanıcı kodunda nadiren gerekir. |
| `TensorLike` | Aritmetikte `Float ↔ Tensor<Float>`, böylece `tensor + 1.0` yükseltme gerektirmez. | Tensör biçimli değerler: `DynTensor`, `Vector`. |
| `RangeLike` | Tür bir `(start, end)` demetiyle birleşir, böylece dilim gösterimi bileşir. | Aralık biçimi sunan türler: `Range`, `RangeInclusive`. |
| `ArrayCoercible` | Dizi sabitleri (`[1, 2, 3]`) kullanım noktalarında türle birleşir. | Dizi kapsayıcıları: `List`, `Deque`. |
| `BytewiseFfi` | Tür, FFI için `[Byte]` / `[UInt8]` ile birleşir. | Bellek içi yerleşimi paketlenmiş bir C-struct bayt aynası **olan** türler: `Sockaddr`, `SockaddrIn`. Asla `SocketStream` gibi üst düzey bir sarmalayıcı için değil. |

`ArrayCoercible` tür uyumluluğu kurar. Bunu uygulamak bir kapsayıcı için
çalışma zamanı dönüşümü sağlamaz veya mevcut bir değerin depolamasını
değiştirmez. Desteklenen
[diziden listeye dönüşüm](./types.md#returning-an-array-as-a-list) bir işlevin
veya kapamanın dönüş sınırında bellek ayırır ve kopyalar. Diğer kullanım
noktaları kendi dönüşüm desteğine gereksinim duyar.

`Indexable` da `core/base/coercion.vr` içinde yer alır, ancak **yalnızca
bildirimsel bir işaretçidir** — birleştirici onu okumaz ve uygulanması hiçbir
derleyici zorlama davranışını tetiklemez. İndeksleme (`xs[i]`) onsuz da çalışır.

## Bir işaretçinin ne zaman uygulanmaması gerektiği {#when-not-to-implement}

| Senaryo | Önerilen eylem | Neden |
|---|---|---|
| Yanlışlıkla karıştırılmayı önlemesi gereken alan sarmalayıcısı (`UserId` vs `OrderId`) | `IntCoercible` **uygulamayın** | Tekrar `Int` içine çökmek yerine tür düzeyindeki ayrımı korur |
| Üst düzey ağ veya G/Ç tanıtıcısı (`TcpStream`, `File`) | `BytewiseFfi` **uygulamayın** | Yalnızca düz paketlenmiş C-struct bayt aynaları `[Byte]` ile birleşebilir |
| Çalışma zamanı dönüşümü gerektiren genel kapsayıcı | `ArrayCoercible` yerine `From` / `Into` uygulayın | İşaretçiler birleştirmeyi yönlendirir; çalışma zamanı dönüşüm mantığı sentezlemez |

## Önemli olan kural {#the-rule-that-matters}

> Bir işaretçiyi yalnızca zorlandığı şeyin kendisi **olan** bir tür için uygulayın.

`IntCoercible`, "bu türden bir değer `Int` bildirilen yerde kullanılabilir ve
tersi de geçerlidir" der. Bu bir dosya tanımlayıcısı için doğrudur. Bir `Maybe`,
bir `List` veya bir aralık için doğru değildir — bunlar bir şeyler *içerir*,
tamsayı değildirler.

Bu ayrım biçimsel değildir. Bir kapsayıcı üzerindeki işaretçi o türden her
değer için tür denetimini devre dışı bırakır ve hata sessizdir:

```verum
// Eğer Maybe<T> IntCoercible olsaydı:
let m: Maybe<Int> = xs.first();
let z: Int = m;        // kabul edildi — hiçbir şey hiçbir şeyi dönüştürmez
print(z + 1);          // her çalıştırmada değişen büyük bir sayı yazdırır
```

`z`, `Maybe`'nin ham temsilini tutar ve `z + 1` bir işaretçiye bir ekler.
Panik yok, uyarı yok, çıkış durumu 0. Bu kodu *çalıştıran* bir test geçer;
yalnızca çıktıyı denetleyen bir test bunu yakalar.

Aynı durum bir liste için `let y: Int = xs;` ve bir yapıcı argümanı için de
geçerlidir: `Maybe.Some(xs.first())`, `Maybe<Int>` sözü verilen yerde
`Maybe<Maybe<Int>>` oluşturur.

Üçü de tür denetleyicisi tarafından reddedilir:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## İndeksleme zorlama gerektirmez {#indexing-does-not-need-a-coercion}

Yaygın bir hata şöyle akıl yürütmektir: "`xs[i]` boyutlu bir tamsayı üretir,
öyleyse kapsayıcı `Int` ile zorlanmalıdır". Bu doğru bir çıkarım değildir. Bir
indeks ifadesi **öğeyi** üretir ve öğe-ile-`Int` genişletmesi — öğenin `USize`
olduğu `slice[i] + 1` — `IntCoercible` ve `SizedNumeric`'in zaten öğe türü
üzerinde kapsadığı şeydir. Kapsayıcı asla karşılaştırmaya girmez:

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // öğe, kapsayıcı zorlaması söz konusu değil
let n: Int = xs.len();
for i in 0..3 { ... }    // aralıklar da aynı şekilde
```

## İşaretçi kontrol listesi {#marker-checklist}

`implement <Marker> for MyType {}` eklemeden önce şunları yanıtlayın:

1. **Çalışma zamanı temsili aynı şey mi?** `Int` üzerinde bir newtype
   `IntCoercible` için uygundur; diğer alanların yanında bir `Int` tutan bir
   kayıt türü uygun değildir.
2. **Kullanım noktası bir çalışma zamanı dönüşümü gerektiriyor mu?** Tek başına
   bir işaretçi dönüşüm sağlamaz. Derleyicinin veya somut bir yöntemin o
   kullanım noktasında gerekli dönüşümü sağlayıp sağlamadığını denetleyin;
   tür uyumluluğu yeterli değildir.
3. **Bir yöntem daha mı anlaşılır?** `fd.as_int()` tek bir çağrıya mal olur ve
   yanlışlıkla uygulanamaz. Zorlama kimlikten ziyade kolaylık sağladığında onu
   tercih edin.

## Ayrıca bkz. {#see-also}

- [Türler](./types.md) — bildirim biçimleri, yeni türler, takma adlar
- [Geneller](./generics.md) — tür parametrelerinin nasıl birleştiği
- [FFI](./ffi.md) — `BytewiseFfi` ve bayt arabelleği sınırı
