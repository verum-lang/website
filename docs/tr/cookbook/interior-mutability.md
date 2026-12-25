---
title: "İçsel değişebilirlik"
description: "Değişmez bir referans üzerinden değişiklik yapma — Cell, RefCell, OnceCell, LazyCell, Atomikler, Mutex, RwLock, OnceLock."
locale: "tr"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/tr/docs/cookbook/interior-mutability"
---

# İçsel değişebilirlik {#interior-mutability}

Bazen `&T` üzerinden değişiklik yapmanız gerekir — önbellekler, tembel
başlatma, referans sayımı, notlama (memoisation) ve zaman zaman ortaya çıkan
değişebilir paylaşımlı durumlar. Verum her senaryo için bir hücre (cell) sunar.

Temel kural şudur: **yalın sahipliği tercih edin; yalnızca yapamadığınızda
bir hücre kullanın**. İçsel değişebilirlik, olağan değişmezlik kurallarından
isteğe bağlı bir kaçıştır ve her kaçış bilişsel ve çalışma zamanı maliyeti ekler.

## Karar matrisi {#decision-matrix}

| Hücre             | Sync? | Ne zaman kullanılır                                               |
|-------------------|-------|-------------------------------------------------------------------|
| `Cell<T>`         | Hayır | `T: Copy`, tek iş parçacıklı, yalnızca değerleri takas etmek için. |
| `RefCell<T>`      | Hayır | Tek iş parçacıklı, çalışma zamanında denetlenen ödünç almalar.     |
| `OnceCell<T>`     | Hayır | Tek iş parçacıklı, **tek yazımlık**.                              |
| `LazyCell<T>`     | Hayır | Tek iş parçacıklı, ilk erişimde başlatılan.                       |
| `AtomicU64`, …    | Evet  | Çok iş parçacıklı, ilkel türlerle çalışan.                        |
| `Mutex<T>`        | Evet  | Çok iş parçacıklı, herhangi bir `T: Send`; aynı anda tek yazıcı.   |
| `RwLock<T>`       | Evet  | Çok iş parçacıklı, çoğunlukla okuma ağırlıklı.                    |
| `OnceLock<T>`     | Evet  | Çok iş parçacıklı, tek yazımlık.                                  |
| `AtomicArc<T>`    | Evet  | Çok iş parçacıklı, bütün değerleri atomik olarak takas etmek için. |

## `Cell<T>` — kopyalama takası {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

`inc(&self)` imzasına dikkat edin — `&mut` değil, paylaşımlı bir referans alır.
`Cell` türünün `set` / `get` yöntemleri `&self` üzerinden çalışır çünkü bu istisnayı
sağlayan yapının kendisi hücredir.

**`.get()` için `T` türünün `Copy` uygulaması gerekir.** `Clone` için `.take()`
(hücrenin değerini `Default.default()` ile değiştirir) + geri yükleme kullanın.

```verum
let v: Text = cell.take();               // dışarı taşır, "" bırakır
process(&v);
cell.set(v);                              // geri yükler
```

## `RefCell<T>` — çalışma zamanı ödünç alma denetimi {#refcell-runtime-borrow-check}

```verum
type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // eşzamanlı ödünç almada panikler
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell`, çalışma zamanında **tek bir `borrow_mut` veya birden çok `borrow`**
kuralını zorunlu kılar. İhlal durumunda panikler. Ödünç alma kapsamlarını küçük
tutun; gerekirse açıkça bırakın:

```verum
let r = cell.borrow_mut();
// ... r'yi güncelle ...
drop(r);
// ... sonraki ödünç alma artık geçerli ...
```

Paniklemeyen alternatifler:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — tek seferlik başlatma {#oncecell-initialise-once}

```verum
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` eşgüçlüdür (idempotent) — başlatıcı en fazla bir kez
çalışır ve sonuç önbelleğe alınır.

### `.set()` ve `.get_or_init()` karşılaştırması {#set-vs-getorinit}

- `.set(v)` — başlatılmamışsa ayarlar; aksi halde `Err(v)` döndürür.
- `.get_or_init(|| compute())` — gerekirse başlatır, `&T` döndürür.
- `.get_or_try_init(|| compute_result())` — aynısı, ancak `Result<T, E>` ile.

## `LazyCell<T>` — tembel + önbellekli {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

`OnceCell.get_or_init` gibidir, ancak başlatıcı hücrenin içine gömülüdür.
Hiç ihtiyaç duymayabileceğiniz maliyetli hesaplamalar için uygundur.

## İş parçacığı güvenli eşdeğerler (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Tek iş parçacıklı Cell<u64>   →   çok iş parçacıklı AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Tek iş parçacıklı RefCell<T>  →   çok iş parçacıklı Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Tek iş parçacıklı OnceCell<T> →   çok iş parçacıklı OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// Çoğunlukla okunan paylaşımlı durum → RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

API biçimleri kasıtlı olarak birbirini yansıtır — kod, türleri değiştirerek
ve (zaman zaman) `await` ekleyerek tek iş parçacıklıdan çok iş parçacıklıya
taşınır.

## Atomikler {#atomics}

İlkel boyutlu atomik işlemler `core.sync.atomic` içindeki `AtomicT` türlerinden geçer:

```verum
type AtomicInt32  is core.sync.atomic.AtomicI32;
type AtomicInt64  is core.sync.atomic.AtomicI64;
type AtomicU64    is core.sync.atomic.AtomicU64;
type AtomicBool   is core.sync.atomic.AtomicBool;
type AtomicUsize  is core.sync.atomic.AtomicUsize;
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
counter.compare_exchange(old, new, MemoryOrdering.AcqRel, MemoryOrdering.Acquire);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

Bellek sıralamaları — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — C++ modelini izler. Hangi sıralamaya ihtiyacınız olduğunu bilmiyorsanız
`SeqCst` kullanın; en muhafazakâr seçim budur.

## `Mutex<T>` — tek yazıcı, çoklu tüketici {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // guard düşer, kilit serbest kalır
```

Verum'da **mutex yapıları varsayılan olarak asenkrondur** — çekişmeli bir kilidi
edinmek, işletim sistemi iş parçacığını engellemek yerine mevcut görevi askıya alır.
`.lock_blocking()` yöntemini yalnızca asenkron olmayan kod içinde kullanın (ve iki kez düşünün).

### Zehirlenme {#poisoning}

Bir görev `Mutex` tutarken paniklerse mutex **zehirlenir** (poisoned).
Sonraki `lock()` çağrıları, hâlâ erişilebilir (ancak bozulmuş olabilecek) iç
değeri taşıyan `Err(PoisonError)` döndürür. Kurtarıp kurtarmayacağınıza siz
karar verirsiniz.

## `RwLock<T>` — çok sayıda okuyucu, tek yazıcı {#rwlock-many-readers-one-writer}

```verum
context Settings {
    fn read() -> Shared<RwLock<SettingsData>>;
    fn write() -> Shared<RwLock<SettingsData>>;
}

async fn read_setting(key: &Text) -> Maybe<Value>
    using [Settings]
{
    Settings.read().await.get(key).cloned()
}

async fn write_setting(key: Text, value: Value)
    using [Settings]
{
    Settings.write().await.set(key, value);
}
```

Somut değer `using` yan tümcesinde değil, bağlamın sağlandığı yerde verilir —
`provide Settings = Shared.new(RwLock.new(...));`. Bir `using` yan tümcesi
bağlamları adlandırır (isteğe bağlı olarak `as` ile takma ad verir); türlerini
bağlamaz.

`read()` salt okunur bir koruyucu (guard) döndürür; birçoğu aynı anda bulunabilir.
`write()` özel (exclusive) bir koruyucu döndürür. Yazıcı açlığı (writer starvation),
varsayılan zamanlama politikasıyla önlenir.

## Bütün değerleri takas etme — okuma ağırlıklı durum {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` mevcut değil"}
`core/sync/atomic.vr` yalnızca `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` ve `AtomicPtr<T>` — yani skaler hücreler ve ham bir işaretçi içerir.
Atomik olarak takas edilebilir paylaşımlı bir işaretçi yoktur; bu nedenle bütün
bir değer için beklemesiz (wait-free) bir okuyucu yolu bulunmamaktadır.
:::

Kütüphanenin size sunduğu yapı `RwLock<Shared<T>>` tür: okuyucular paylaşır,
yazıcı tutamacı (handle) değiştirir ve herhangi bir okuyucu kendi `Shared<_>`
tutamacını tuttuğu sürece eski değer hayatta kalır.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Okuyucu — paylaşımlı ve ucuz, ancak beklemesiz değil:
{
    let snapshot = config.read().clone();     // Config'i değil, tutamacı klonla
    process(&snapshot);
}

// Yazıcı — seyrek, bütün tutamacı değiştirir:
let fresh = Config.new();          // bu sayfanın yukarıda bildirdiği kurucu
*config.write() = Shared.new(fresh);
```

Okuma koruyucusu içindeyken `Shared` değerini klonlayıp koruyucuyu hemen
bırakmanın amacı budur: `process` içindeki iş kilidin dışında çalışır, böylece
yavaş bir okuyucu yazıcıyı engellemez.

## Tuzaklar {#pitfalls}

### `RefCell` üzerinde iki `borrow_mut` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANİK — ikinci değişebilir ödünç alma
```

Ödünç alma kapsamlarını küçük tutun; bir sonraki `borrow_mut` çağrısından önce
bunları sonlandırın (`drop(r);`). Ya da iç içe değişiklikten tamamen kaçınmak
için yapıyı yeniden düzenleyin.

### `.await` boyunca `Mutex` koruyucusu tutmak {#holding-a-mutex-guard-across-await}

```verum
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // G/Ç boyunca MUTEX'İ TUTAR
guard.insert(key, resp);
```

Bu, HTTP isteği tamamlanana kadar diğer tüm çağrıcıları durdurur. Kilidin
dışında hesaplama yapacak şekilde yeniden düzenleyin:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### `Copy` ve `Clone` olmayan türler için `Cell` {#cell-for-non-copy-non-clone-types}

`Large: !Copy` olduğunda `Cell<Large>`, `.take() + restore` kullanımına zorlar —
bu hantaldır. Bu türler için `RefCell` tercih edin.

### `OnceLock` başlatıcısının paniklemesi {#oncelock-initialiser-panicking}

`OnceLock.get_or_init` işlevine verilen başlatıcı paniklerse hücre
**başlatılmamış kalır** — bir sonraki çağrı yeniden dener. "Kalıcı olarak
başarısız oldu" davranışını istiyorsanız `OnceLock.get_or_try_init(|| ...)`
kullanın ve `Err` durumunu işleyin.

## Ayrıca bakınız {#see-also}

- **[`stdlib/base`](/tr/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/tr/docs/stdlib/sync)** — iş parçacığı güvenli ilkeller.
- **[Paylaşımlı durum](/tr/docs/cookbook/shared-state)** — çok görevli
  paylaşım stratejileri.
- **[Paylaşımlı sahiplik](/tr/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/tr/docs/language/memory-model)** — içsel
  değişebilirliğin istisna oluşturduğu sahiplik temeli.
