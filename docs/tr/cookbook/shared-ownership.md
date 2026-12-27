---
title: "Shared<T> ve Weak<T> ile döngü kırma"
description: "Çok sahipli yığın (heap), başvuru sayımı, sızıntı olmadan döngüleri kırma."
locale: "tr"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/tr/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` tekil sahiplik sağlar; `Shared<T>` ise atomik başvuru sayımı
aracılığıyla çoklu sahiplik sunar. `Weak<T>` döngüleri kırar.

## Hızlı Başlangıç {#quick-start}

Tekil sahipli bir `Shared<Int>` değerini `get_mut()` ile yerinde değiştirin,
ardından tutamaçlar arasında salt okunur sahipliği paylaşmak için klonlayın ve
`strong_count()` değerini gözlemleyin:

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### `Shared` ne zaman tercih edilir {#when-to-reach-for-shared}

- Birden çok görev aynı veriye gereksinim duyduğunda.
- Kimse başvurmadığında verinin otomatik olarak serbest bırakılmasını
  istediğinizde.
- Tek bir sahip dayatamadığınızda (veya dayatmak istemediğinizde).

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // güçlü sayacı 2'ye çıkarır
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

Tüm klonlar aynı yüke (payload) işaret eder. Son güçlü sahip yükü
bırakır (drop). Zayıf tutamaçlar (handles) ondan daha uzun yaşayabilir
ve başvuru sayaçları için kullanılan bellek ayırmasını tutmaya devam
eder.

### `get_mut` ile özel erişim {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

Paylaşılan okuma için `borrow()` (veya `get()`) kullanın. `get_mut()`
üzerinden yazma; değişebilir bir tutamaç, tek bir güçlü sahip ve sıfır
zayıf tutamaç gerektirir. `is_unique()` yalnızca güçlü sayacı denetler.

Dahili olarak `core/base/memory.vr` içinde `get_mut()`, eşzamanlı
`downgrade()` çağrılarına karşı sıralama yaparken `strong_count == 1`
koşulunu denetleyerek zayıf-sayaç sözcüğü (`WEAK_COUNT_LOCKED`)
üzerinde karşılaştır-ve-değiştir (CAS) aracılığıyla atomik bir kilit
durumu edinir. `T: Clone` olduğunda yazma-üzerinde-kopyalama (clone-on-write)
mutasyonu için `make_unique()` kullanın; son güçlü sahip olduğunuzda `T`
değerini dışarı taşımak için `try_unwrap()` kullanın. Birkaç görev
tarafından eşzamanlı güncellenen bir değer için bunun yerine atomik bir
sayaç veya eşzamanlanmış bir kap paylaşın.

### `Weak` olmadan döngüler sızıntı yapar {#cycles-leak-without-weak}

Çocukların ebeveynlere `Shared` aracılığıyla işaret etmesi, ARC’nin
kıramayacağı bir başvuru döngüsü oluşturur:

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// Ebeveyn çocuğa sahip; çocuk ebeveyne sahip. Hiçbir sayaç 0'a ulaşmaz.
// Bellek sızıntısı olur.
```

### `Weak` ile kırın {#break-with-weak}

Bu bildirim taslağı, sahiplenen çocuk kenarlarını ve zayıf ebeveyn
bağlantılarını gösterir:

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // sahip değil
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

Paylaşılan bir düğümü güncellemek açık bir mutasyon API’si gerektirir.
Yukarıdaki sahiplik topolojisi, klonlanmış bir tutamaç üzerinden
mutasyonu geçerli kılmaz; özgün güçlü tutamaç canlı kaldığı sürece
`clone().get_mut().unwrap()` benzersiz erişim kuramaz.

- `s.downgrade() -> Weak<T>` — sahip olmayan bir tutamaç oluşturur.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — hedef hâlâ canlıysa `Some`;
  son `Shared` bırakıldıysa `None` döndürür.
- `Weak` bellek ayırmasını canlı tutmaz; yalnızca `Shared` + `Weak`
  içeren döngüler düzgün biçimde serbest bırakılır.

### Tipik durumlar {#typical-cases}

| İlişki | Örüntü |
|---|---|
| Ağaç (ebeveynler çocuklara sahip) | ebeveynler `Shared`, çocuklar `Weak` geri-işaretçi |
| Gözlemci (Observer) | özne `List<Weak<Observer>>` tutar; gözlemciler `Shared<Subject>` tutar (veya hiçbir şey) |
| Yüklenmiş değerlere zayıf başvurularla önbellek | `Map<Key, Weak<Value>>` |
| Paylaşılan düğümlü çizge | `Shared<Mutex<GraphData>>` — merkezi veri, döngülerden tamamen kaçının |

### Sayı denetimi {#count-inspection}

```verum
let strong = s.strong_count();      // geçerli Shared klonlarının sayısı
let weak = s.weak_count();          // geçerli Weak klonlarının sayısı
```

### İş parçacığı güvenliği {#thread-safety}

- `T: Send + Sync` olduğunda `Shared<T>`, `Send` ve `Sync` özelliklerini taşır.
- Klonlama / bırakma atomiktir.
- **İç mutasyon hâlâ eşzamanlama gerektirir** — çok görevli yazmalar
  için `Mutex<T>` / `RwLock<T>` içine sarın veya atomik türleri
  (`AtomicInt`, `AtomicU64`, `AtomicBool`, `AtomicPtr<T>`) kullanın.

### Tuzak — yanlışlıkla döngü oluşturma {#pitfall-accidentally-constructing-a-cycle}

Her zaman *her iki yönü de* denetleyin: bir `Shared<Parent>`,
`List<Shared<Child>>` tutuyorsa ve `Shared<Child>`, `Shared<Parent>`
tutuyorsa elinizde bir döngü vardır. İki oktan birinin `Weak` olması
**şarttır**.

### Neden ayrı bir tek iş parçacıklı `Rc<T>` yok? {#why-no-separate-single-threaded-rc}

Verum, atomik sayaçlara sahip tek bir başvuru sayımlı tutamaç olan
`Shared<T>` türünü sunar. Maliyet `.clone()` üzerinde bir atomik
getir-ekle ve bırakma (drop) üzerinde bir atomik getir-çıkar işlemidir —
modern işlemcilerde tipik olarak 1–2 ns sürer ve aynı önbellek satırındaki
çekişmesiz atomikler, çevredeki bellek trafiğine kıyasla neredeyse
ücretsizdir.

Sıkı bir tek iş parçacıklı döngüde atomik maliyetin önem taşıdığı nadir
durumlar için satır içi alternatifleri tercih edin — `&T` referansları
geçirin, sahipliği bir üst `Heap<T>` arkasında tutun veya `Cow.Borrowed`
kullanın. Böylece maliyet modeli, paralel bir başvuru sayımlı türün
arkasına gizlenmek yerine tür sınırında açık hale gelir.

### Ayrıca bakınız {#see-also}

- **[base → memory](/tr/docs/stdlib/base#heap-shared-cow-pin)** —
  `Heap`, `Shared`, `Weak`.
- **[mem](/tr/docs/stdlib/mem#shared-atomically-ref-counted)** —
  uygulama ayrıntıları.
- **[Paylaşılan durum](/tr/docs/cookbook/shared-state)** — çok görevli
  mutasyon örüntüleri.
