---
title: "İçsel değişebilirlik"
description: "Değişmez bir referans üzerinden değişiklik yapma — Cell, RefCell, OnceCell, LazyCell, Atomikler, Mutex, RwLock, OnceLock."
locale: "tr"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/tr/docs/cookbook/interior-mutability"
---

# İçsel değişebilirlik {#interior-mutability}

Bazen bir `&T` üzerinden değişiklik yapmanız gerekir — önbellekler, tembel
başlatma, referans sayımı, notlama (memoisation) ve zaman zaman ortaya çıkan
değişebilir paylaşımlı durumlar. Verum her senaryo için bir hücre (cell) sunar.

Temel kural şudur: **yalın sahipliği tercih edin; yalnızca yapamadığınızda
bir hücre kullanın**. İçsel değişebilirlik, olağan değişmezlik kurallarından
isteğe bağlı bir kaçıştır ve her kaçış bilişsel ve çalışma zamanı maliyeti ekler.

## Hızlı Başlangıç {#quick-start}

Kilitsiz sayaçlar için `AtomicInt`, korumalı güncellemeler için `Mutex<T>` ve
tek yazımlık yapılandırma için `OnceLock<T>` birleştirerek `&self` üzerinden
paylaşılan durumu değiştirin:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};
mount core.sync.mutex.{Mutex};
mount core.sync.once.{OnceLock};

type MetricsState is {
    requests: AtomicInt,
    active: Mutex<Int>,
    env: OnceLock<Text>,
};

implement MetricsState {
    fn new() -> MetricsState {
        MetricsState {
            requests: AtomicInt.new(0),
            active: Mutex.new(0),
            env: OnceLock.new(),
        }
    }

    fn record_hit(&self) {
        self.requests.fetch_add(1, MemoryOrdering.SeqCst);
        let mut guard = self.active.lock().unwrap();
        *guard += 1;
    }
}

fn main() {
    let state = MetricsState.new();
    assert(state.env.set("production").is_ok());
    assert(state.env.set("staging").is_err());

    state.record_hit();
    state.record_hit();
    assert_eq(state.requests.load(MemoryOrdering.SeqCst), 2);
    assert_eq(*state.active.lock().unwrap(), 2);
    assert_eq(*state.env.get().unwrap(), "production");
    print(f"interior ok: env={*state.env.get().unwrap()}, reqs={state.requests.load(MemoryOrdering.SeqCst)}");
}
```

## Karar matrisi {#decision-matrix}

| Hücre | Sync? | Ne zaman kullanılır |
|-------------------|-------|--------------------------------------------------------------|
| `Cell<T>` | Hayır | `T: Clone`, tek iş parçacıklı, değer değiştirme. |
| `RefCell<T>` | Hayır | Tek iş parçacıklı, çalışma zamanında denetlenen ödünç almalar. |
| `OnceCell<T>` | Hayır | Tek iş parçacıklı, **tek yazımlık**. |
| `LazyCell<T>` | Hayır | Tek iş parçacıklı, ilk erişimde başlatılan. |
| `AtomicInt`, `AtomicU64`, … | Evet | Çok iş parçacıklı, ilkel türlerle yazılmış skaler veya ham işaretçi. |
| `Mutex<T>` | Evet | Çok iş parçacıklı, herhangi bir `T: Send`; aynı anda tek sahip. |
| `RwLock<T>` | Evet | Çok iş parçacıklı, çoğunlukla okuma ağırlıklı. |
| `OnceLock<T>` | Evet | Çok iş parçacıklı, tek yazımlık. |

## `Cell<T>` — değer değiştirme {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

`inc(&self)` imzasına dikkat edin — `&mut` değil, paylaşımlı bir referans alır.
`Cell` türünün `get`, `set`, `replace`, `update` ve `swap` yöntemleri `&self`
üzerinden çalışır çünkü bu istisnayı sağlayan yapının kendisi hücredir.

`Cell<T>` işlemleri için **`T` türünün `Clone` uygulaması gerekir** (`.get()`
klonlanmış bir değer döndürür). Bir `Default` değerini klonlamadan dışarı
taşıyıp değiştirmek istediğinizde `.take()` kullanın (hücrenin değerini
`T.default()` ile değiştirir) ve `.set()` ile geri yükleyin:

```verum
let mut v: Text = cell.take();            // dışarı taşır, "" bırakır
process(&mut v);
cell.set(v);                              // geri yükler
```

## `RefCell<T>` — çalışma zamanı ödünç alma denetimi {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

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
let mut r = cell.borrow_mut();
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
mount core.base.cell.OnceCell;
mount core.base.env;

type LogSettings is {
    level: OnceCell<LogLevel>,
};

implement LogSettings {
    public fn new() -> LogSettings {
        LogSettings { level: OnceCell.new() }
    }

    public fn level(&self) -> LogLevel {
        self.level.get_or_init(|| {
            env.var_opt(&"LOG_LEVEL")
                .and_then(|s| LogLevel.parse(&s).ok())
                .unwrap_or(LogLevel.Info)
        })
    }
}
```

`.get_or_init(|| ...)` eşgüçlüdür (idempotent) — başlatıcı en fazla bir kez
çalışır, sonuç önbelleğe alınır ve yöntem `T`'yi değer olarak döndürür
(`T: Clone` gerektirir). İş parçacığı güvenli küreseller veya başarısız
olabilen başlatma için `OnceLock<T>` (`core.sync.once`) kullanın.

### `OnceCell` işlemleri {#oncecell-operations}

- `.set(v)` — başlatılmamışsa ayarlar; `Result.Ok(())` veya zaten ayarlanmışsa
  `Result.Err(v)` döndürür.
- `.get()` — `Maybe<T>` döndürür (başlatıldığında klonlar; `T: Clone`).
- `.get_or_init(|| compute())` — boşsa başlatır ve `T`'yi değer olarak
  döndürür (`T: Clone`).
- `.take()` — `Maybe<T>` çıkarır ve hücreyi boşa sıfırlar (`T: Clone`).

`OnceCell`, `get_or_try_init` sağlamaz. Başlatma başarısız olabiliyorsa ve
`Result<&T, E>` sonucuna gereksiniminiz varsa `core.sync.once.OnceLock.get_or_try_init`
kullanın.

## `LazyCell<T>` — tembel + önbellekli {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Değerle klonlama (Data: Clone gerektirir):
    public fn get(&self) -> Data { self.data.force() }

    // Deref üzerinden referansla ödünç alma (Clone gerektirmez):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

`OnceCell.get_or_init` gibidir, ancak başlatıcı hücrenin içine gömülüdür.
`force()`, `T`'yi değer olarak döndürür (`T: Clone`); referansı çözmek
(`*cell` / `&*cell`) ilk erişimde değerlendirmeyi zorlar ve `Clone`
gerektirmeden yerinde `&T` ödünç alır.

## İş parçacığı güvenli eşdeğerler (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Tek iş parçacıklı Cell<UInt64>  →  çok iş parçacıklı AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Tek iş parçacıklı RefCell<T>    →  çok iş parçacıklı Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Tek iş parçacıklı OnceCell<T>   →  çok iş parçacıklı OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Çoğunlukla okunan paylaşımlı durum      →  RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

API biçimleri kasıtlı olarak birbirini yansıtır — kod, `core.base.cell`
türlerini `core.sync` karşılıklarıyla değiştirerek tek iş parçacıklıdan
çok iş parçacıklıya taşınır.

## Atomikler {#atomics}

İlkel boyutlu atomik işlemler `core.sync.atomic` içindeki türlerden geçer:

```verum
mount core.sync.atomic.{
    AtomicInt,     // 64 bit işaretli Int
    AtomicU8,      // 8 bit işaretsiz Byte
    AtomicU16,     // 16 bit işaretsiz UInt16
    AtomicU32,     // 32 bit işaretsiz UInt32
    AtomicU64,     // 64 bit işaretsiz UInt64
    AtomicBool,    // Bool
    AtomicPtr,     // ham işaretçi (&unsafe T)
    MemoryOrdering,
};
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
let _ = counter.compare_exchange(
    old,
    new,
    MemoryOrdering.AcqRel,
    MemoryOrdering.Acquire,
);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

Bellek sıralamaları — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — C++ modelini izler. Hangi sıralamaya gereksiniminiz olduğunu
bilmiyorsanız `SeqCst` kullanın; en muhafazakâr seçim budur.

## `Mutex<T>` — tek sahip, çoklu tüketici {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // koruyucu düşer, kilit serbest kalır
```

`core.sync.Mutex`, **eşzamanlı, işletim sistemi futex destekli bir kilittir**.
`lock()`, kilit kullanılabilir olana dek çağıran iş parçacığını engeller ve
`LockResult<MutexGuard<T>>` (`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`)
döndürür. Engellemesiz bir deneme için `try_lock()` kullanın. Kritik
kesitleri kısa tutun ve hiçbir zaman bir `.await` noktası boyunca
`MutexGuard` tutmayın; eşzamansız çalışma boyunca kilitli kalması gereken
durum için bir kanal üzerinden aktör kullanın (bkz.
[Görevler arasında durum paylaşımı](/tr/docs/cookbook/shared-state)).

### Zehirlenme {#poisoning}

`Mutex` danışma amaçlı bir zehirlenme bayrağı taşır. `mutex.poison()`
çağırmak kilidi zehirlenmiş olarak işaretler; böylece `mutex.clear_poison()`
çağrılana kadar sonraki `lock()` ve `try_lock()` çağrıları
`Result.Err(PoisonError)` döndürür (`.into_inner()`, `.get_ref()` veya
`.get_mut()` aracılığıyla koruyucuyu taşır). `MutexGuard.drop` panik
açılımında (unwind) otomatik olarak zehirlemez; paniklemeden veya bir
işlemi durdurmadan önce tutarsız durum algılayan çağıranlar `mutex.poison()`
çağrısını açıkça yapmalıdır.

## `RwLock<T>` — çok sayıda okuyucu, tek yazıcı {#rwlock-many-readers-one-writer}

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

type SettingsStore is {
    entries: Shared<RwLock<Map<Text, Text>>>,
};

implement SettingsStore {
    public fn new() -> SettingsStore {
        SettingsStore { entries: Shared.new(RwLock.new(Map.new())) }
    }

    public fn get(&self, key: &Text) -> Maybe<Text> {
        let guard = self.entries.get().read().unwrap();
        guard.get(key.clone())
    }

    public fn set(&self, key: Text, value: Text) {
        let mut guard = self.entries.get().write().unwrap();
        guard.insert(key, value);
    }
}
```

`Mutex.lock()` gibi `RwLock.read()` ve `RwLock.write()` da eşzamanlıdır
ve sırasıyla `LockResult<RwLockReadGuard<T>>` ile
`LockResult<RwLockWriteGuard<T>>` döndürür. Birçok okuma koruyucusu aynı
anda var olabilirken bir yazma koruyucusu münhasırdır. `core.sync.RwLock`,
bir yazıcı kuyruktayken gelen okuyucuların yol vermesi için yazıcı
öncelikli adalet kullanır.

## Bütün değerleri takas etme — okuma ağırlıklı durum {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> mevcut değil"}
`core.sync.atomic` yalnızca `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64` ve `AtomicPtr<T>` — yani skaler
hücreler ve ham bir işaretçi sunar. Atomik olarak takas edilebilir
paylaşımlı bir işaretçi yoktur; bu nedenle bütün bir değer için
beklemesiz (wait-free) bir okuyucu yolu bulunmamaktadır.
:::

Kütüphanenin size sunduğu yapı `RwLock<Shared<T>>` türüdür: okuyucular
paylaşır, yazıcı tutamacı (handle) değiştirir ve herhangi bir okuyucu
kendi `Shared<T>` tutamacını tuttuğu sürece eski değer hayatta kalır.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Okuyucu — paylaşımlı ve ucuz, ancak beklemesiz değil:
{
    let snapshot = config.read().unwrap().clone(); // Config'i değil, Shared tutamacını klonla
    process(&snapshot);
}

// Yazıcı — seyrek, bütün tutamacı değiştirir:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

Okuma koruyucusu içindeyken `Shared` değerini klonlayıp koruyucuyu hemen
bırakmanın amacı budur: `process` içindeki iş kilidin dışında çalışır,
böylece yavaş bir okuyucu yazıcıyı engellemez.

## Tuzaklar {#pitfalls}

### `RefCell` üzerinde iki `borrow_mut` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANİK — ikinci değişebilir ödünç alma
```

Ödünç alma kapsamlarını küçük tutun; bir sonraki `borrow_mut` çağrısından
önce bunları sonlandırın (`drop(r);`). Ya da iç içe değişiklikten tamamen
kaçınmak için yapıyı yeniden düzenleyin.

### `.await` boyunca `Mutex` koruyucusu tutmak {#holding-a-mutex-guard-across-await}

```verum
// YAPMAYIN — eşzamansız bir askıya alma noktası boyunca eşzamanlı işletim sistemi kilidini tutar
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Bu, G/Ç tamamlanana kadar diğer tüm çağırıcıları durdurur ve bir işçi iş
parçacığını kilitleyebilir (deadlock). Kilidin dışında hesaplama yapacak
şekilde yeniden düzenleyin:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### Büyük veya `Clone` olmayan türler için `Cell` {#cell-for-large-or-non-clone-types}

`Cell<T>`, `T: Clone` gerektirir ve `.get()` her okumada saklanan değeri
klonlar. Büyük yapılar veya `Clone` olmayan türler için, okuyucuların
klonlamadan yerinde `&T` ödünç alabilmesi adına `RefCell<T>` tercih edin.

### `OnceLock` başlatıcısının paniklemesi karşılık `Err` döndürmesi {#oncelock-initialiser-panicking-vs-returning-err}

`OnceLock.get_or_init` işlevine geçirilen kapanış paniklerse, alttaki
`Once` yapısı `OnceState.Poisoned` durumuna geçer ve sonraki
`get_or_init` çağrıları `"Once initializer panicked"` ile panikler.
Hücreyi yalnızca `OnceLock.take(&mut self)` aracılığıyla münhasır erişim
başlatılmamış duruma sıfırlar.

Başlatma kurtarılabilir biçimde başarısız olabiliyorsa ve sonraki
çağıranların yeniden denemesini istiyorsanız `OnceLock.get_or_try_init(|| ...)`
kullanın ve `Result.Err` döndürün: bir hata döndürmek hücreyi
başlatılmamış duruma sıfırlar; böylece sonraki bir çağıran yeniden
deneyebilir.

## Ayrıca bkz. {#see-also}

- **[`stdlib/base`](/tr/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/tr/docs/stdlib/sync)** — iş parçacığı güvenli ilkeller.
- **[Paylaşımlı durum](/tr/docs/cookbook/shared-state)** — çok görevli
  paylaşım stratejileri.
- **[Paylaşımlı sahiplik](/tr/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/tr/docs/language/memory-model)** — içsel
  değişebilirliğin istisna oluşturduğu sahiplik temeli.
