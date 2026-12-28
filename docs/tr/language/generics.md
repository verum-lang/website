---
sidebar_position: 7
title: Genel Türler
description: "Tür parametreleri, sınırlar, yüksek mertebeli türler (HKT), varoluşsal türler, kind açıklamaları, bağlam çok biçimliliği ve evren çok biçimliliği."
locale: "tr"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/tr/docs/language/generics"
---

# Genel Türler {#generics}

Verum'daki genel türler (generics), öğeleri **türler**, **derleme zamanı değerleri**, **kind'lar**, **bağlamlar** ve (nadiren) **evren düzeyleri** ile parametrelendirir. Bu sayfa her biçimi tek tek ele alır.

## Hızlı Başlangıç {#quick-start}

Sıfır maliyetli tekbiçimlendirme ile çözümlenen bir kaydı (`BoxPair<A, B>`) ve kısıtlanmış bir işlevi (`max_of<T: Ord>`) parametrelendirin:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## Bir bakışta parametre türleri {#parameter-kinds-at-a-glance}

| Parametre türü | Sözdizimi | Çözümlenme zamanı | Çalışma zamanı maliyeti |
|---|---|---|---|
| **Tür** | `<T: Ord>` | Derleme zamanında tekbiçimlendirilir | 0 ns |
| **Meta / sabit değer** | `<N: meta USize>` | Derleme zamanı sabiti | 0 ns |
| **Yüksek mertebeli (HKT)** | `<F<_>: Functor>` | Derleme zamanı tür kurucusu | 0 ns |
| **Bağlam çok biçimliliği** | `<using C>` | Kalıtılan / yayılan DI kümesi | 0–30 ns |
| **2. derece çok biçimli işlev** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | İşlev türü içinde nicelenmiş | Çağrı noktası gönderimi |
| **Evren düzeyi** | `<universe u>` | Derleme zamanı katmanlaması (kanıtlar) | 0 ns (silinir) |

## Tür parametreleri {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

Geleneksel olarak:

- `T`, `U`, `V` — genel amaçlı öğe türleri.
- `K`, `V` — eşleme (map) anahtarı / değeri.
- `A`, `B`, `C` — körilemeli (curried) bileşim (functor'lar, transducer'lar).
- `E` — hata türü.
- `F<_>`, `G<_>` — tür kurucuları (HKT).
- `I` — yineleyici; `S` — akış (stream).

Derleyici bu adlandırma kurallarını zorunlu kılmaz; standart kütüphane bunları izler.

## Açık tür argümanları {#explicit-type-arguments}

Açık tür argümanlarını doğrudan işlev adının hemen arkasına yerleştirin. Bir çağrı bunları alıcıdan, değer argümanlarından veya beklenen sonuç türünden de çıkarsayabilir.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

İlk çağrıda `<Int>` işlenenin türünü sabitler. İkincisinde `_i16` son eki olumsuzlama aracılığıyla `Int16` türünü belirler. İki değer sırasıyla sekiz ve iki bayt yer kaplar, bu nedenle `widths()` `10` döndürür. Mevcut kısıtlamalar bir parametreyi belirsiz bıraktığında açık bir tür argümanı sağlayın.

## Sınırlar {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

Anlambilim:

- `T: Bound1 + Bound2` — kesişim (her ikisi de geçerli olmalıdır).
- `T: !Bound` — **negatif** sınır. Tür `Bound` protokolünü **uygulamamalıdır**.
- `T: Protocol<A, B>` — parametrelendirilmiş sınır.
- `T: Protocol<Item = U>` — ilişkili tür bağlaması içeren sınır.
- `F: fn(Float) -> Float`, bir `Float` kabul edip `Float` döndüren çağrılabilir (callable) bir değer gerektirir. Sayısal türev alma yordamı, argümanını birbirine yakın iki noktada çağırmak için bu sınırı kullanabilir. Derleyici çağrı noktasında argüman sayısını, parametre türlerini ve sonuç türünü denetler. Adlandırılmış bir işlev ile yerel bir değeri yakalayan bir kapanış aynı imzayı sağlayabilir. Çağıran ikisini de `f(x)` olarak çağırır.

Çağrılabilir sınırı yönlüdür: eşzamanlı (synchronous) bir işlev eşzamansız (asynchronous) bir çağrı iznini karşılayabilirken, eşzamansız bir işlev yalnızca eşzamanlı bir gereksinimi karşılayamaz. İç içe çağrılabilir parametreler ters eşdeğişken (contravariant), çağrılabilir sonuçlar ise eşdeğişken (covariant) olarak denetlenir; diğer bileşenler tam tür kimliğini ve bağlam gereksinimlerini korur. Buna karşılık `where F = fn(A) -> B` bir çağrılabilir izni değil, kesin bir tür denklemidir. Hem kaynak denetleyici hem de korunan arşiv bildirimleri bu ayrımı sürdürür.

Bir protokol kendi tür parametrelerinden birine çağrılabilir sınırı koyabilir. Örneğin `Family<A, R: fn(A, A) -> Bool>`, `A` türü `Int` olduğunda `R` için `fn(Int, Int) -> Bool` kabul eder. Uygulamalar ve dinamik protokol türleri aynı çağrılabilir sınırını denetler. `Bool` türünde bir ikinci parametre, `Int` sonucu veya eşzamansız bir çağrılabilir bu örnekte başarısız olur. Genel bir uygulama kendi eşleşen çağrılabilir sınırını sağlayabilir.

### İlişkili tür sınırları {#associated-type-bounds}

Bir protokolün ilişkili türünü kısıtlayın:

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### Koşullu uygulamalar {#conditional-implementations}

Uygulamaların kendileri de sınırlar üzerinde genel olabilir:

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>`, **yalnızca** `T` uyguladığında `Display` uygular.

### Örnekleme başına dağıtım {#per-instantiation-dispatch}

Doğal (inherent) bir `implement` bloğu bir veya daha fazla tür parametresini somut bir türe sabitlediğinde, orada tanımlanan yöntemlere **yalnızca** eşleşen örneklemelerde ulaşılabilir. `core.sys.mmio`, `MmioRegister<T, MODE>` (ve `VerifiedRegister<T, MODE>`) gibi erişim etiketli türleri bu şekilde modeller:

```verum
// `read` yalnızca MODE = ReadOnly / ReadWrite / WriteOneToClear olduğunda vardır.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` yalnızca MODE = WriteOnly / ReadWrite / … olduğunda vardır.
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly `read` yöntemine sahiptir
    status.write(0x0001);        // ✗ Tür denetiminde E400 — ReadOnly'nin `write` yöntemi yoktur
}
```

Eşleştirme, seçilen uygulamanın tam alıcı türünü kullanır:

- Uygulama parametreleri alıcıdan çıkarsanır ve bildirilen sınırlarını sağlamalıdır. Bir parametrenin yinelenen görünümleri birbiriyle uyuşmalıdır.
- Somut ve iç içe argümanlar bildirim kimliklerini, referans izinlerini ve çağrılabilir sınırlarını korur. Takma adlar (aliases) bildirilen hedeflerine çözümlenir.
- Değer argümanları skaler sıralamalarını ve bildirilen tanım kümelerini korur. İyileştirme yüklemleri her iki yönde de aynı izin verilen değerleri tanımlamalıdır.
- Sıradan çağrı noktası çıkarsama değişkenleri çıkarsanabilir. Çağıranın evrensel olarak nicelenmiş bir parametresi kimliğini korur ve aday bir uygulama tarafından özelleştirilemez.

Yöntem parametreleri, uygulamanın alıcı parametrelerinden bağımsız olarak o yöntem çağrısından çıkarsanır.

## Where yan tümceleri {#where-clauses}

Sınırlar karmaşıklaştığında onları `where` içine taşıyın:

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // ilişkili tür sınırı
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

Bir işlev üzerinde dört yan tümce biçimi üst üste gelebilir — ikisi `where`
altında (sınırlar / meta) ve ikisi sözleşme yan tümcesi olarak (yalın anahtar
sözcükler, ayrıca son koşullar için `where ensures`):

- `where T: Bound` — genel kısıtlamalar (`where` anahtar sözcüğünden sonra).
- `where meta <expr>` — genel türler üzerinde derleme zamanı yüklemleri.
- `requires <expr>` — ön koşul yan tümcesi. Yalın, kendi imza satırında; birden
  çok yüklem virgülle ayrılabilir (`requires a, b`) veya `requires` anahtar
  sözcüğü tekrarlanarak yazılabilir.
- `ensures <expr>` — son koşul yan tümcesi. Yalın (`ensures p, q` veya
  tekrarlanan `ensures` yan tümceleri) ya da `where ensures <expr>` ile
  yazılabilir (virgülle ayrılmış `ensures` öğeleri).

`where requires` ayrıştırılmaz — ön koşulları her zaman yalın `requires`
anahtar sözcüğüyle yazın.

Tam dilbilgisi için [language/functions](/tr/docs/language/functions#contracts) ve [doğrulama → sözleşmeler](/tr/docs/verification/contracts) sayfalarına bakın.

## Meta parametreler {#meta-parameters}

Bir **meta parametre**, tür kimliğine katılan bir derleme zamanı değeridir. `Int` taşıyıcısına sahip bir değer parametresi bildirmek için `N: meta Int` yazın. Tür parametreleri ve değer parametreleri kendi bildirilen konumlarında yer alır; bir değer bir tür argümanının yerini alamaz ya da bir tür bir değer argümanının yerini alamaz.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

Her çağrı işlevin kendi parametresini örnekler. `inferred_call` içinde `Cell<7>`, `N` değerini belirler; `forward` içinde ise sonuç çağıranın `M` değerini korur. `Cell<1>` ve `Cell<2>` farklı türlerdir. Bağımsız olarak bildirilen iki parametre, yalnızca her ikisi de `Int` taşıyıcısına sahip olduğu veya aynı adı paylaştığı için eşit hale gelmez.

Sabit bir dizi uzunluğunda bir değer parametresi taşıyabilir. `bytes: &mut [Byte; N]` parametresi verildiğinde, 12 baytlık bir diziye sahip çağıran `<12>` değerini açıkça verebilir veya argümanın `N` değerini belirlemesine izin verebilir. Bu dizi için `<16>` vermek uzunluk uyuşmazlığına yol açar.

### Değer tanım kümeleri {#value-domains}

Bir iyileştirme, hangi değerlerin sağlanabileceğini kısıtlar:

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

Kimlik ve tanım kümesi ayrı yükümlülüklerdir:

- Bir sabit, bildirilen iyileştirmeyi sağlamalıdır. `Extent<-1>` reddedilir.
- Sembolik bir argümanın bildirilen tanım kümesi, gereken tanım kümesini gerektirmelidir (imply). Burada `M > 0` ve `M >= 7` ifadelerinin her biri `M >= 0` koşulunu kurar. Kısıtsız bir `M: meta Int`, `Extent<M>` argümanı olarak kullanılamaz.
- Açık ve çıkarsanan işlev argümanları aynı tanım kümesini sağlamalıdır. Çıkarsama bir iyileştirmeyi geçersiz kılmaz. Takma adlar bu yükümlülükleri korur.

Satır içi bir meta tanım kümesi parametresini açıkça adlandırabilir. `N: meta USize {N > 0}` içinde `N`, `it` ve `self` aynı değere başvurur. Bağlama, içe aktarmalar, işlev çağrıları ve uygulama kapsamları boyunca kendi bildirimine bağlı kalır; çağıran farklı bir parametre adı kullanabilir. Bir tür takma adından devralınan bir iyileştirme, takma adın kendi bağlamasını korur. Açık bir iyileştirme bağlayıcısı yalnızca bildirilen adını bağlar.

Sembolik tanım kümesi denetimi, ilkel tamsayı parametreleri ile taşıyıcılarının aralığı içinde tam olarak temsil edilen tamsayı değişmezleri arasındaki karşılaştırmaların mantıksal (Boolean) birleşimlerini destekler. Bilinmeyen yüklemler ve desteklenmeyen ifadeler reddedilir; özdeş yüklem metni tek başına bir kanıt değildir.

### Const genel türler {#const-generics}

Eski `const N: Int` yazımı da bir değer parametresi bildirir. Yeni kodda `N: meta Int` tercih edin; `const` mevcut bildirimler için korunmaktadır.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### Genel konumlarda const ifadeler {#const-expressions-in-generic-positions}

`2 + 3` gibi kapalı aritmetik, bir değer argümanını denetlemeden önce değerlendirilir. Mevcut bir parametreyi geçirmek o parametrenin kimliğini korur. Genel sembolik dizin aritmetiği temsil edilmez: sonuçları gereken tanım kümesini sağladığında bile `Extent<N + 1>` ve `Extent<N - 1>` reddedilir. Bunlar sessizce `Extent<N>` olarak ele alınamaz.

İlişkili tür aileleri, bildirimin sahip olduğu taşıyıcı kimliği ve tanım kümesi denetimiyle değer parametrelerini (`meta Int`, `meta Bool`, iyileştirilmiş değer tanım kümeleri ve karma tür/değer teleskopları) de destekler; bkz. **[Protokoller → Jenerik İlişkili Türler](/tr/docs/language/protocols#generic-associated-types-gats)**.

### Çalışma zamanı ve kütüphane sınırları {#runtime-and-library-boundaries}

VBC, bildirimin sahip olduğu değer parametrelerini işlev imzaları, çağrılar ve bayt kodu serileştirme boyunca korur. Açık argümanlar, nominal argümanlardan çıkarsama ve başka bir genel işlevden yönlendirme aynı tanık (witness) yuvalarını kullanır. Bir yöntemin yerel parametreleri, aynı ada sahip olduklarında bile alıcısının parametrelerinden ayrı kalır.

VBC, tamsayı değer argümanını işaretli 64 bitlik bir yuvada saklar. Tamsayı türünü bildirim sağlar. Bu nedenle çıkarsanan bir `USize` boyutu, bir yöntem onu yönlendirdiğinde işaretsiz aralığını korur. Bir değer hem bildirilen türüne hem de yuvaya sığmalıdır. Örneğin `UInt8` 255 taşıyabilirken, 9.223.372.036.854.775.807 üzerindeki `UInt64` değerleri yuvayı aşar.

Kaynak denetleyicisi şu anda `N: meta UInt8` ile serbest bir çağrıda `7_u8` gibi açık bir argümanı reddeder. Nominal bir alıcıdan çıkarsama, pozitif `USize` matris boyutları için çalışır.

Kütüphane üstverileri (metadata), bildirimin değer parametrelerini ve tanım kümelerini korumalıdır. Silinmiş çalışma zamanı türleri bu güvenceleri kuramaz. Çıkarsanan parametre adlarına veya kısıtsız bir yedek türe güvenmek yerine, üstverilerinde kaynak bildirimleri eksik olan kütüphaneleri yeniden derleyin.

## Yüksek mertebeli türler (HKT) {#higher-kinded-types-hkt}

Tür kurucuları — tür alan türler — birinci sınıftır:

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>`, `Type -> Type` kind'ında bir tür kurucusudur.
`F<A>` bunu uygular.

### Açık kind açıklamaları {#explicit-kind-annotations}

İki eşdeğer sözdizimi:

```verum
// Yer tutucu biçimi:
type Functor<F<_>> is protocol { ... };

// Kind açıklaması biçimi:
type Functor<F: Type -> Type> is protocol { ... };
```

Daha yüksek kind'lar:

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## Varoluşsal türler {#existential-types}

Somut türü protokol sınırlarının arkasına gizleyin:

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

Çağıran "*bir* `Int` yineleyicisi" görür — yineleyebilir, ancak somut türü bilmez. İlişkili ama birbirinden ayrı üç şey:

- `some I: P` (dönüş konumu) — varoluşsalın kendisi: bu işlev, işlev tarafından seçilen ve çağıran için opak olan tek bir somut türü `P` sınırının arkasına gizler.
- Yalın bir genel sınır, `<T: P>` (parametre konumu) — somut türü çağıran seçer; işlev her tür için tekbiçimleştirilir (monomorphised), tıpkı [Statik ve dinamik dağıtım](/tr/docs/language/protocols#static-vs-dynamic-dispatch) bölümünde olduğu gibi. Açık `<T: P>` parametreleri deyimsel üslup iken, dilbilgisi `implement P` (veya bağlamsal takma ad `impl P`) şeklinde yazılan statik protokol türlerini de kabul eder.
- `dyn T` — vtable aracılığıyla çalışma zamanı çok biçimliliği; daha az verimlidir ancak heterojen koleksiyonlar çalışır.

Varoluşsal tür takma adları:

```verum
type Plugin is some P: PluginInterface;
```

Bkz. [language/types](/tr/docs/language/types#existential-opaque-types).

## Tür düzeyinde işlevler {#type-level-functions}

Derleme zamanında türlerden türler hesaplayın:

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

Sağ taraf, parametreleri kullanan bir tür ifadesidir; çalıştırılacak bir işlev gövdesi yoktur — derleyici örnekleme sırasında yerine koyar.

## Bağlam parametreleri {#context-parameters}

Bir işlev, *hangi* bağlamı kullandığı üzerinde soyutlama yapabilir:

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// Çağıranlar özelleştirir:
forward<Kafka>(msg);
forward<Redis>(msg);
```

Bağlam çok biçimliliği, bağlamları geri çağırımdan (callback) çağırana **yayan** yüksek mertebeli birleştiriciler yazmanıza olanak tanır:

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // çağıran da C'yi sağlamalıdır
{
    items.iter().map(f).collect()
}
```

## 2. mertebeden çok biçimlilik {#rank-2-polymorphism}

Türü `fn<R>(...)` olan bir alan, her `R` için çalışan bir işlev tutar. Her çağrı kendi biriktirici (accumulator) türünü sağlar. Alan, bu çağrılar boyunca aynı yakalanmış değerleri koruyabilir.

Eşzamanlı 2. mertebeden bir işlev, aynı argüman türlerine, sonuca ve bağlam gereksinimlerine sahip bir `async fn<R>` kabul eden parametreye değer olarak geçirilebilir. `fn<R>` ile bildirilen bir parametre eşzamanlı bir işlev gerektirir.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

Her iki çağrı da tamsayı öğeleri tüketir. İlk indirgeyici (reducer) bunları bir tamsayı biriktiricisine ekler. İkincisi bir öğe yediye eşit olduğunda bir `Bool` değerini günceller. Tamsayı biriktiricileri için özelleştirilmiş bir işlevi `step` alanına atamak başarısız olur, çünkü alan diğer biriktirici türlerini de kabul eder.

`R` adı alanın işlev türü içinde kapsamdadır. Alan oluşturulurken kapanış parametresi `sink`, türünü bu bildirimden alır.

`verum-source-pi-id/1` altında denetlenen bağımlı teorem imzalarında, 2. mertebeden bir işlev türü boş bir değer parametresi listesiyle yalnızca meta parametreler üzerinde de niceleme yapabilir — örneğin `fn<i: meta X>() -> E(w(r(i)), w(i))` — ve sahte bir çalışma zamanı parametresi gerektirmez. Açık terim uygulaması (`law(j)`), bağlı meta parametreyi örnekler ve yerel kanıt yeniden oynatma altında `forall i: X. ...` ile aynı bağımlı çarpıma (dependent product) ayrıntılandırılır; bkz. [Bilgi Sistemi Doğrulama Profili](/tr/docs/verification/knowledge-systems#exact-verum-source-profile).

## Yaşam süresi / bölge parametreleri {#lifetime-region-parameters}

Dilbilgisi bir tür parametresinin görünebileceği her yerde bir yaşam süresini kabul eder, dolayısıyla şu kod ayrıştırılır:

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**Bu hiçbir şeyi kısıtlamaz.** Yaşam süresi açıklamaları ayrıştırılır ve atılır: `&'static Text` ve `&Text` birebir aynı şekilde denetlenir ve açıklamaları birbiriyle çelişen bir imza, açıklamaları uyuşan bir imzayla tamamen aynı şekilde kabul edilir. Verum'da referans güvenliği açıklamalardan değil, kodu okuyan CBGR ve kaçış analizinden (escape analysis) gelir.

Bunları yazacaksanız yalnızca belgeleme amacıyla yazın, derleyicinin sizi bağlı tutacağı bir iddia olarak asla kullanmayın. Güvencenin bulunduğu yer bölge *çıkarsamasıdır*; bkz. [Referanslar](/tr/docs/language/references).

## Evren çok biçimliliği {#universe-polymorphism}

Evrenler, türleri onları içeren evrenlerden ayırır. Açık düzey parametreleri projenin tür sistemi ayarını gerektirir:

```toml
[types]
universe_polymorphism = true
```

Serbest bir işlev, tür düzeyindeki bir değerin evrenini koruyabilir:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

Alternatif yazım aynı türden düzey parametresini bildirir:

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

Her çağrı `u` parametresini bağımsız olarak örnekler; işlev gövdesinin denetlenmesi onu katı (rigid) tutar. Bir düzey parametresi ne sıradan bir tür parametresidir ne de çalışma zamanı değeridir. `A: Type(u)` gibi evren oluşturma sınırları ve evren taşıyan yüksek mertebeli imzalar kabul edilmez. Sıradan değer çok biçimliliği için `fn identity<A>(value: A) -> A { value }` kullanın.

Hiyerarşi, içe aktarılan imzalar, denetlenen düzey çıkarsaması ve sınırları için [evrenler](/tr/docs/language/universes) sayfasına bakın.

## Genel parametrelerde varsayılanlar {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

Çağıran tür argümanını atladığında varsayılan kullanılır (`core.collections.Map<K, V>` türünün kendisinin iki tür parametresi aldığına ve `DefaultHasher` kullandığına dikkat edin):

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H varsayılan olarak DefaultHasher'dır

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H açıkça CustomHasher'dır
```

Sondaki bir varsayılan daha önceki tür argümanlarını kullanabilir. Örneğin `Packet<A, B = Boxed<A>, C = B>` ile `Packet<Int>` yazmak hem `B` hem de `C` parametrelerine `Boxed<Int>` türünü verir. `Packet<Int, Bool>` yazmak `C` parametresine `Bool` türünü verir.

`V = S.Item` gibi bir varsayılan, `S` üzerinde bildirilen protokol sınırı aracılığıyla `Item` türünü seçer. Bu durum, somut tür `Item` adlı bir ilişkili türe sahip başka bir protokolü uyguladığında da geçerlidir.

## Tutarlılık ve yetim kuralları {#coherence-and-orphan-rules}

`implement P for T`, yalnızca şu koşullardan *biri* sağlandığında tutarlıdır:

- `T` geçerli cog içinde tanımlanmıştır, *veya*
- `P` geçerli cog içinde tanımlanmıştır.

Bu **yetim kuralıdır** (orphan rule): iki cog'un aynı dış tür için aynı protokolü uyumsuz şekillerde uygulamasını engeller.

İhlaller şu anda reddedilmek yerine bir `[coherence]` uyarısı olarak bildirilir — kod derlenir ve çalışır. Tanılama ve bunun yerine ne yazmanız gerektiği için [Protokoller → Tutarlılık](/tr/docs/language/protocols#coherence-orphan-rule) bölümüne bakın.

Bir uzmanlaşma (specialisation) hiyerarşisi, *daha özgül* `implement` bloklarının *daha az özgül* olanları geçersiz kılmasına izin verir:

```verum
implement<T: Display> MyProto for T { ... }          // genel implement bloğu
@specialize
implement MyProto for Text { ... }                    // T = Text olduğunda kazanır
```

Bkz. [language/protocols](/tr/docs/language/protocols#specialisation).

## Genel birleştirme tuzakları {#generic-unification-gotchas}

### `T = U` yerine `T: U` {#t-u-instead-of-t-u}

`T: U` bir sınırdır (*T, U protokolünü uygular*). `T = U` bir eşitlik kısıtlamasıdır (*T, U ile aynı türdür*). Benzer görünürler ama farklı şeyler yaparlar:

```verum
where T: Into<U>     // T, U türüne dönüştürülebilir
where T = U          // T kelimenin tam anlamıyla U'dur (kısıtlayıcı)
```

### Değişkenlik (Variance) {#variance}

Verum, tür parametreleri üzerinde değişkenlik (variance) açıklamaları sunmaz. Birkaç standart kütüphane türü (`&T` `T` içinde eşdeğişken, `fn(T) -> U` `T` içinde ters eşdeğişken + `U` içinde eşdeğişken) dışında `Container<T>` ile `Container<U>` arasında alt türleme `T = U` gerektirir. Bu, tür sistemini basit tutar; bedeli ise aksi halde kendiliğinden elde edeceğiniz birkaç dönüşüm yazmaktır.

### Tür çıkarsama derinliği {#type-inference-depth}

Derinlemesine iç içe geçmiş genel türler çıkarsamayı durdurabilir. Çözücü şikayet ettiğinde ara türlere tür açıklaması ekleyin:

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## Ayrıca bkz. {#see-also}

- **[Türler](/tr/docs/language/types)** — tür dilbilgisi.
- **[Protokoller](/tr/docs/language/protocols)** — ilişkili türler, GAT'ler.
- **[Bağımlı türler](/tr/docs/language/dependent-types)** — Σ / Π / yol.
- **[Yetki türleri](/tr/docs/language/capability-types)** — `T with [...]`.
- **[İyileştirme türleri](/tr/docs/language/refinement-types)** — parametreler üzerindeki iyileştirmeler.
