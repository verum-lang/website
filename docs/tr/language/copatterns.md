---
sidebar_position: 29
title: Eşörüntüler ve Eşindüksiyon
description: "Gözlemler aracılığıyla sonsuz veri yapıları — `cofix`, eşörüntü gövdeleri ve üretkenlik."
locale: "tr"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/tr/docs/language/copatterns"
---

# Eşörüntüler ve Eşindüksiyon {#copatterns-coinduction}

Verum'daki verilerin çoğu **indüktiftir**: kurucularla oluşturulur,
örüntü eşleme ile tüketilir. Listeler `Nil | Cons(head, tail)`
biçimindedir; onları aşağıdan yukarıya kurar, yukarıdan aşağıya
yapılarını bozarsınız.

Eşindüktif veri bunun tam tersidir: **gözlemlerle kurulur, adım adım
tüketilir, potansiyel olarak sonsuzdur**. Bir `Stream<Int>`, sonlu bir
tamsayı listesi değildir — her doğal sayı *n* için "n'inci eleman
nedir?" sorusunu yanıtlama vaadidir.

Verum'un bunun için kullandığı söz dizimi, **eşörüntü gövdesi**ne
sahip `cofix` işlev niteleyicisidir.

## Temel yapı {#the-basic-shape}

Karşılaştırma için indüktif tanım:

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

Eşindüktif — `.head` ve `.tail` gözlemleriyle tanımlanan bir `Stream<T>`:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

Her kol bir gözlemi yanıtlar. Tüm değer *gözlem işlevi*dir: `.head`
sorun, `n` alın; `.tail` sorun, devamı (continuation) alın.

Ortaya çıkan akış tembeldir — bir gözlem tetiklenene kadar hiçbir iş
yapılmaz. `nats_from(0).tail().tail().head()`, sonsuz bir liste
oluşturmadan `2` olarak değerlendirilir.

## Dil bilgisi {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

Bu gövde *yalnızca* `cofix` ile işaretlenmiş işlevlerde geçerlidir.
Her kol, bir protokol yöntemine işaret eden bir **gözlem**i (`.name`)
o gözlem tetiklendiğinde döndürülecek ifadeyle eşleştirir.

## Üretkenlik {#productivity}

Bir `cofix fn` tanımının iyi tanımlı olması için her gözlem **ilerleme
kaydetmelidir** — özyineleme yapmadan önce *bir şey* üretmelidir.
Üretkenlik denetimi yapısaldır:

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // ilerleme: 1 değerini üretir
    .tail => ones(),            // kendine kuyruk çağrısı, ancak .head karşılandı
}
```

Koruyucu bir kurucu olmadan `.head` içinde özyineleme yapan bir tanımın
reddedilmesi amaçlanır:

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // ilerleme yok
    .tail => bad(),
}
```

Bu, indüksiyonun sonlanma denetiminin ikilisidir: indüksiyon girdinin
küçülmesini gerektirir; eşindüksiyon ise çıktının büyümesini gerektirir.

:::warning{title="Eşörüntü tür çıkarımı sınırlaması"}
Ayrıştırıcı, eşörüntü gövdeli `cofix` işlevlerini kabul eder ve derleyici
yapısal üretkenlik denetimini (`check_cofix_productivity`) bağlar; ancak
`copattern body` ifadeleri için tür çıkarımı eksiktir ve üretkenlik
denetimi çalışmadan önce hem üretken hem de üretken olmayan tanımlar
için `Type inference for expression kind 'copattern body' requires additional context`
hatasını bildirir.
:::

## Eşindüktif protokoller ve türler {#coinductive-protocols}

Bir `cofix` işlevinin yanıt verdiği protokol sıradan bir protokol olarak
bildirilebilir:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

Dilbilgisi ayrıca türleri doğrudan gözlemlerine göre (yöntem yıkıcıları
veya kayıt alanları olarak) bildirmek için özel `coinductive` ve
`codata` tür tanımları (`coinductive_def`) sağlar:

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// Kayıt biçimli yazılış (`codata` bağlamsal bir tanımlayıcıdır):
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

Gözlemleri aynı türü (veya başka bir eşindüktif türü) döndüren herhangi
bir protokol veya eşindüktif tür, `cofix` hedefi olarak kabul
edilebilir.

## Uygulamalı örnek: Hamming sayıları {#worked-example-hamming-numbers}

Hamming dizisi (2^i · 3^j · 5^k biçimindeki sayılar) ders kitabı
niteliğinde bir eşindüktif tanımdır.

:::caution{title="Örnekleyici eşindüktif tanım"}
`merge3` ve `map_stream`, `core/` dışa aktarımları değil kullanıcı
tanımlı akış birleştiricileridir (`map_stream` ve `take` bir sonraki
bölümde gösterilmektedir; `core.async.stream` ise bununla ilgisiz asenkron
bir `Stream` sağlar). Eşörüntü gövdeleri yukarıda belirtilen tür çıkarımı
sınırlamasına da tabidir; bu nedenle bu tanımı çalıştırılabilir bir kod
parçasından ziyade eşörüntü biçimini örnekleyen bir gösterim olarak ele
alın.
:::

```verum
// Örnekleyici eşörüntü biçimi (kullanıcı tanımlı `merge3` ve
// `map_stream` işlevlerine bağlıdır ve yukarıdaki eşörüntü çıkarımı sınırlamasına tabidir).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## Birleştiriciler: `take`, `zip`, `map_stream` {#combinators-take-zip-mapstream}

Eşindüktif bir kütüphane tanıdık görünür:

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` sıradandır (indüktiftir): akıştan sonlu bir ön ek soyar.
Eşindüktif bir değeri indüktif özyinelemeyle tüketir ve eşindüktif
özyinelemeyle üretirsiniz — bu ikisi tanımın aynı tarafında asla
karışmaz.

## Eşbenzetim kanıtları {#bisimulation-proofs}

İki akışın eşit olduğunu kanıtlamak eşbenzetim (bisimulation)
gerektirir: `.head` üzerinde mutabakat ve iki `.tail` gözlemi üzerinde
bir eşbenzetim ilişkisi. Doğrulama alt sistemi dahili eşindüktif
eşbenzetim denetimi (`CoinductiveChecker`) içerse de, `bisimulation`,
`grammar/verum.ebnf` içinde bir yüzey taktiği değildir — Verum
kaynak kodunda `proof by bisimulation` yazmak kanıt adımı
ayrıştırıcısı tarafından reddedilir.

Yol eşitlikleri ve `cubical` taktiği için
[verification/cubical-hott](/tr/docs/verification/cubical-hott)
sayfasına bakın.

## `cofix` ve `async` {#cofix-and-async}

`cofix`, `async` ile birleşir. Asenkron-eşindüktif bir işlev,
gözlemleri G/Ç (I/O) gerçekleştiren bir `Stream` üretir:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

Her gözlem bir veri yolu okuması gerçekleştirir; alttaki veri yolu
başarısız olana kadar akış sonsuzdur.

## Üreteçlerle (`fn*`) ilişkisi {#relationship-with-generators-fn}

Üreteçler (`fn*`) bunun zorunlu (imperative) karşılığıdır. Bir üreteç,
değerleri adım adım üretmek için `yield` kullanır; ancak biçimi, her
`yield` noktasında kontrolü çağırana geri döndüren bir **işlev**dir.
Bir `cofix` tanımı ise **veri**dir: istendiğinde gözlemleri yanıtlayan
bir nesne.

| Özellik                           | `fn* üreteç`           | `cofix` akış          |
|-----------------------------------|------------------------|-----------------------|
| Biçim                             | `yield` ile zorunlu    | gözlemsel             |
| Gerekli protokol                  | `Iterator`             | kullanıcı tanımlı     |
| Doğal sonuç                       | `Iterator<T>`          | eşindüktif tür        |
| Eşbenzetim kanıtları              | dolaylı                | `cofix` ile doğrudan  |
| `async` ile birleşim              | evet                   | evet                  |

Kontrol akışı yoğun üreticiler için üreteçleri; veri akışı yoğun
sonsuz değerler için `cofix` kullanın.

## Ayrıca bakınız {#see-also}

- **[Örüntüler](/tr/docs/language/patterns)** — **indüktif** yapı bozma için.
- **[İşlevler → üreteçler](/tr/docs/language/functions#generator-functions)**.
- **[Kanıt DSL'si](/tr/docs/language/proof-dsl)** — yapılandırılmış kanıtlar ve yüzey taktikleri.
- **[verification/cubical-hott](/tr/docs/verification/cubical-hott)**.
