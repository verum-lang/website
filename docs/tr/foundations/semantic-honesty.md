---
sidebar_position: 2
title: Anlamsal Dürüstlük
description: Türler değerlerin nasıl saklandığını değil, ne anlama geldiğini adlandırır.
locale: "tr"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/tr/docs/foundations/semantic-honesty"
---

# Anlamsal Dürüstlük {#semantic-honesty}

> Bir tür adı, değerin **nasıl saklandığına** değil, **ne anlama
> geldiğine** dair bir sözdür.

Tutarlı biçimde uygulanan bu tek kural, Verum'un neden bu şekilde
okunduğunun açıklamasıdır — ve dilin
[mühendislik ilkelerinin](/tr/docs/foundations/principles) ikincisidir. Bu sayfa
bunun ne anlama geldiğini, maliyetini ve neleri yasakladığını açıklar.

## Hızlı başlangıç {#quick-start}

Verum'un anlamsal söz dağarcığını (`Text`, `List`, `Map`, `Maybe`) doğrudan çalıştırılabilir bir kod parçasında deneyimleyin:

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## İşlemsel adlarla ilgili sorun {#the-problem-with-operational-names}

Çoğu sistem dilinde varsayılan koleksiyon `Vec<T>` (Rust), `vector<T>`
(C++) veya `ArrayList<T>` (Java) olarak adlandırılır. Bu ad yerleşimi
tanımlar: bitişik bellekte tutulan, büyüyebilen bir dizi.

Ancak API tüketicileri yerleşimle nadiren ilgilenir. İlgilendikleri
şeyler şunlardır:

- sıralı olması;
- sonuna amorti edilmiş O(1) sürede eleman ekleyebilmeleri;
- O(1) sürede indeksleme yapabilmeleri.

Depolamanın bitişik olup olmadığı, geometrik büyüme kullanıp
kullanmadığı ya da yığında (heap) yer ayırıp ayırmadığıyla
ilgilenmezler. Bunlar gerçekleme tercihleridir.

Ad *gerçeklemenin kendisi* olduğunda üç maliyet birikir:

1. **Yeniden düzenleme olarak ad değiştirme.** Artık başa da ekleme
   yaptığınız için `Vec` yerine `VecDeque` kullanmaya geçmek, yalnızca
   türün sıralı olmasıyla ilgilenenler dahil her çağrı noktasını
   değiştirmek anlamına gelir.
2. **Sızdıran genel API'ler.** `fn process(xs: &Vec<Int>)` gibi bir
   fonksiyon imzası, gövde hiçbir zaman tampon geometrisine veya
   kapasiteye bağlı olmasa bile çağıranların alternatif bir arka uç
   geçirmesini yasaklar.
3. **Belgelendirme kayması.** Tür adları davranışsal garantiler yerine
   mikro-optimizasyon ipuçlarına dönüşür. Okuyucular artık `HashMap`
   türünün O(1) ortalama karmaşıklığı için mi seçildiğini, yoksa
   programcının yalnızca tek bir eşleme türü bildiği için mi
   kullanıldığını anlayamaz.

Ad *anlamın kendisi* olduğunda ise gerçekleme evrilebilir — ve evrilir.

## Verum nesneleri nasıl adlandırır {#how-verum-names-things}

| Kavram                             | Tür                  | Kaçınılan işlemsel ad       |
|------------------------------------|----------------------|-----------------------------|
| Sıralı koleksiyon                  | `List<T>`            | `Vec`, `ArrayList`          |
| Anahtar-değer eşlemesi             | `Map<K, V>`          | `HashMap`, `Dict`           |
| Sırasız koleksiyon                 | `Set<T>`             | `HashSet`                   |
| Sıralı eşleme                      | `BTreeMap<K, V>`     | `TreeMap`                   |
| Çift uçlu kuyruk                   | `Deque<T>`           | `VecDeque`                  |
| Öncelik kuyruğu                    | `BinaryHeap<T>`      | `PriorityQueue`             |
| UTF-8 metin                        | `Text`               | `String`, `str`             |
| Sahiplenilmiş yığın tahsisi        | `Heap<T>`            | `Box`                       |
| Atomik referans sayımlı tahsis     | `Shared<T>`          | `Arc`, `Rc`, `shared_ptr`   |
| İsteğe bağlı değer                 | `Maybe<T>`           | `Option`, `Optional`        |
| Hata verebilir sonuç               | `Result<T, E>`       | —                           |
| İçsel değiştirilebilirlik hücreleri| `Cell<T>`, `RefCell<T>` | —                        |
| Yönetilen kapsamlı referans        | `&T`                 | `*const T`, `*mut T`        |
| Ham bayt tamponu elemanı           | `Byte`, `Bytes`      | `u8`, `Vec<u8>`             |

### Zorlu durumlar {#the-tough-cases}

Yukarıdaki tablodaki birkaç ad *hâlâ* gerçekleme izleri taşır:

- `BTreeMap<K, V>` — "B-ağacı" somut bir veri yapısıdır.
- `BinaryHeap<T>` — "ikili yığın" somut bir veri yapısıdır.
- `Shared<T>` — tek bir atomik referans sayımlı tutamaç (`core.base.memory`);
  "Shared" sözcüğü `Arc` / `Rc` ayrımına dayalı söz dağarcığını açığa
  çıkarmadan iş parçacıkları arasında paylaşılan sahipliği adlandırırken,
  `Weak<T>` sahiplik taşımayan tutamacı adlandırır.
- `Cell<T>` ve `RefCell<T>` — `core.base.cell`, `OnceCell<T>` ve
  `LazyCell<T>` ile birlikte değer değiştirmeli içsel değiştirilebilirlik
  (`Cell<T>`) ile dinamik ödünç alma denetimli içsel değiştirilebilirlik
  (`RefCell<T>`) arasındaki tanıdık ayrımı korur.

Kural "hiçbir zaman bir veri yapısından söz etme" kadar katı değildir.
Şudur: *adın, makul biçimde değişebilecek bir gerçekleme ayrıntısına
bağlanmasına asla izin verme.* `Map<K, V>` için içsel karma tablo
stratejisi, her genel imzayı yeniden adlandırmadan evrilebilir; ad aynı
kalır. `BTreeMap<K, V>` için ise "B-ağacı" yük taşıyıcıdır — kullanıcı
sıralı gezinme, logaritmik zamanlı aralık sorguları ve önbellek
davranışı için bir B-ağacı seçmiştir. Ona yalnızca `OrderedMap` demek,
seçimi motive eden algoritmik sözleşmeyi gizlerdi.

### `Heap` ve `Box` karşılaştırması {#heap-vs-box}

`Heap<T>`, yığın (heap) üzerinde sahiplenilmiş bir tahsistir. Ad
dürüsttür: *değer yığında yaşar*. Akıllı bir işaretçi olduğunu iddia
etmez. Ödünç alma denetleyicisine (borrow checker) sihirli bir biçimde
katıldığını iddia etmez. Bir değeri yığında hayatta tutan şeydir.

`Box<T>` aynı anlambilime sahiptir ancak adı — onu kullanan dillerde —
yerleşimi değil depolamayı (bir *kutu*) duyurur. Verum `Heap<T>` adını
tercih eder çünkü dilin geri kalanı yaşam süreleri — değerin *nerede*
yaşadığı — hakkında konuşurken, `Box` biçim/düzen hakkında konuşur.

## Her gün hissedeceğiniz sonuçlar {#consequences-you-feel-every-day}

### Test etmek daha nettir {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

arka bellek düzenini nasıl kurduğunuz hakkında hiçbir şey söylemez.
Taklit nesneler (mocks), özellik üreteçleri ve test düzenekleri bir
ayırıcı (allocator) veya tampon stratejisi yerine anlamsal sözleşme
etrafında serbestçe birleşir.

### Belgelendirme daha kısadır {#documentation-is-shorter}

API belgeleri düz yazı gibi okunur. "Kullanıcıların bir listesini
döndürür" ifadesi hem doğru hem de kesindir. `List<T>` belgelendirmesi
"`T` elemanlarından oluşan sahiplenilmiş, büyüyebilir, bitişik, yığın
tahsisli bir tampon" diye başlamak zorunda değildir — çünkü Verum'daki
`List<T>` *bir* `T` *listesidir*, hepsi bu.

### Yeniden düzenleme yerel kalır {#refactoring-is-local}

Artık O(1) başa eklemeye ihtiyaç duyduğunuz için içsel bir `List`
türünü `Deque` ile değiştirmek, yalnızca tanıma ve kuyruk
anlambilimine dayanan koda dokunur. Yalnızca yineleme yapan kod
değişmez.

### Doğrulama daha kolaydır {#verification-is-easier}

İyileştirme yüklemleri tampon geometrisinden değil, mantıksal
özelliklerden — `self.is_sorted()`, `self.len() > 0` — söz eder.
Doğrulama motoru, `Vec<T, A: Allocator>` yerine `List<T>` hakkında
akıl yürütürken çok daha rahat çalışır. `Allocator` parametresi hiçbir
mantıksal bilgi taşımaz; yalnızca dil her koleksiyon imzasında onu
açığa çıkarmayı taahhüt ettiği için vardır.

### Hedefler arasında gösterim özgürlüğü {#representation-freedom-across-targets}

Kullanıcı kodu `List<T>` ve `Map<K, V>` türlerini sabit bir depolama
mekanizması yerine anlamsal sözleşmeleriyle adlandırdığı için, standart
kütüphane gerçeklemeleri ve hedef profilleri çağıran imzalarını bozmadan
içsel gösterimleri ve ayırıcı arka uçlarını ayarlayabilir. Bu özgürlük
yalnızca *kullanıcı gereksiz bir yerleşim taahhüdü yazmadığı için* vardır.

## Kaçış yolları {#the-escape-hatches}

Yerleşimi gerçekten önemsediğinizde — FFI sınırları, önbellek yerelliği
mikro-optimizasyonu, belirli bellek hizalaması — Verum açık kaçış
yolları sağlar.

### Daha dar bir yetki sözleşmesi isteyin {#request-a-narrower-capability-contract}

```verum
// Bir kaynağı veya bağlam türünü tam olarak gereken yetkilere daraltın:
type ReadOnlyDb is Database with [Read];
```

Yetki daraltma (capability attenuation), yetki alt türlemesini
koruyarak bir API'nin yapmasına izin verilen işlemleri daraltır: daha
geniş bir yetki kümesine (örneğin `Database with [Read, Write]`) sahip
çağıranlar, `Database with [Read]` beklenen yere bu değeri geçebilir.

### Sabit dizilere veya `@repr(C)` yerleşimlerine inin {#drop-to-fixed-arrays-or-repr-c-layouts}

Sabit, sıkıştırılmış bitişik bir yerleşime ihtiyacınız olduğunda veya
bir C ABI sınırını geçmeniz gerektiğinde yerleşim kararını açık hâle
getirin:

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

`@repr(C)` özniteliği ve ham işaretçi `*mut Byte` yerleşim taahhüdünü
açık kılar; tür kendisini anlamsal bir `List<Byte>` gibi göstermez.
Sabit boyutlu yığın dizileri (`[T; N]`) ve dilimler (`&[T]`) de
yerleşimin kendisi sözleşmenin parçası olduğunda bitişik belleği
doğrudan ifade eder.

### Performans için katmanlı bir referans kullanın {#use-a-tiered-reference-for-performance}

[Üç katmanlı referans sistemi](/tr/docs/language/references), çalışma
zamanı referans denetimlerinden kaçmanın en yaygın yoludur: kaçış
analizi (escape analysis) CBGR denetiminin gereksiz olduğunu
kanıtlayabildiğinde `&List<T>` türünü `&checked List<T>` türüne,
güvenlik kanıtını siz üstlendiğinizde ise `&unsafe List<T>` türüne
yükseltin.

## Anlamsal dürüstlük ne *değildir* {#what-semantic-honesty-is-not}

- "Hiçbir yerde gerçeklemelerden söz etme" değildir. B-ağacı asıl
  nokta olduğunda B-ağacından söz ederiz.
- "Her yerde soyut protokoller kullan" değildir. Protokoller daha
  zayıf bir kaçıştır — *yalnızca* soyut bir koleksiyon protokolü
  üzerinden genel (generic) olan bir fonksiyon çoğu zaman hem derleme
  süresinde hem de okunabilirlikte bedel öder. Varsayılan olan somut,
  anlamsal olarak dürüst türlerdir; genel protokoller genelleştirmedir.
- "Kullanıcı kodunda işlemsel adları yasakla" değildir. Programınızın
  gerçekten bir SwissTable'a ihtiyacı varsa ona `SwissTable` deyin.
  Kural *standart kütüphanenin genel yüzeyi* için geçerlidir.

## Neyin bedelini öderiz {#what-we-pay-for}

Anlamsal dürüstlük ücretsiz değildir. Özellikle:

- **Standart kütüphanede açık protokol bağlantıları.** `List<T>`,
  `Index<Int>`, `IndexMut<Int>`, `Length`, `IntoIterator`,
  `FromIterator<T>` ve `Extend<T>` protokollerini gerçekler; böylece
  genel fonksiyonlar somut bir depolama stratejisine bağlanmadan tam
  olarak ihtiyaç duydukları davranışsal özelliklere dayanabilir.
- **Anlamsal türler ile FFI yerleşim türleri arasında net ayrım.**
  Bir C ABI sınırını geçmek, her standart koleksiyonun C uyumlu bir
  yerleşime sahip olduğunu varsaymak yerine açık `@repr(C)` kayıtları,
  sıkıştırılmış `[Byte; N]` dizileri veya ham işaretçiler gerektirir.
- **Öğrenme maliyeti.** `Vec` / `HashMap` / `Option` adlarına alışkın
  öğrenciler adları eşleştirmek için bir iki dakika harcar. Bundan
  sonra Verum programlarını kaynak dillerinden daha hızlı okurlar.

Bu ödünleşim bilinçlidir: standart kütüphane disiplinindeki küçük bir
artış, dilin ömrü boyunca kullanıcı kodundaki çalkantıda büyük bir
azalma sağlar.

## Kuralın karşımıza çıktığı yerler {#where-the-rule-shows-up}

- **Koleksiyonlar** — [`stdlib/collections`](/tr/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **Bellek** — [`stdlib/mem`](/tr/docs/stdlib/mem) (CBGR referansları ve ayırıcılar) ve [`stdlib/base`](/tr/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **Metin** — [`stdlib/text`](/tr/docs/stdlib/text) (`Text`, `String` değil).
- **Hatalar ve isteğe bağlılık** — [`stdlib/base`](/tr/docs/stdlib/base) (`Maybe`, `Result`, `Option` yok).
- **Tahsis** — [`cookbook/arenas`](/tr/docs/cookbook/arenas).

## Ayrıca bkz. {#see-also}

- **[Mühendislik İlkeleri](/tr/docs/foundations/principles)** — 2. ilke.
- **[Karşılaştırmalar](/tr/docs/foundations/comparisons)** — bunun Rust, Swift ve Haskell yanında nasıl göründüğü.
- **[Dil Genel Bakışı](/tr/docs/language/overview)** — anlamsal dürüstlüğün tür yığınındaki yeri.
- **[`stdlib/collections`](/tr/docs/stdlib/collections)** — koleksiyonlar kataloğu.
