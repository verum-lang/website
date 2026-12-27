---
sidebar_position: 2
title: sync
description: "Atomik işlemler, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — iş parçacığı eşzamanlılık ilkelleri."
status: partial
status_detail: "Eşzamanlılık API'leri kısmi arka uç kapsamına sahiptir. Mutex koruyucu (guard) yaşam süresi her iki yürütme arka ucunda da henüz eksiktir. Yerel (native) OnceLock, macOS üzerinde yarışan iş parçacıklarından bir tamsayıyı yayımlamayı ve okumayı destekler. Genel (generic) başlatıcı çağrıları ve ödünç alınmış bir kaydı ileten bazı sarmalayıcılar sınırlı yerel desteğe sahiptir."
status_defects:
  - area: "MutexGuard"
    summary: "Yorumlayıcı, koruyucusu (guard) hâlâ kapsam içindeyken bir kilidin serbest bırakıldığını bildirebilir. Yerel kapsam çıkışı temizliği de henüz eksiktir."
  - area: "Condvar"
    summary: "lock veya notify_one çağıran bir ThreadBuilder çalışanı tür denetimi sırasında reddedilebilir. Yerel koruyucu temizliği ve hedefe özgü futex desteği engelleyici beklemeleri sınırlar."
  - area: "OnceLock"
    summary: "Yerel derleme, genel bir başlatıcı üzerinden yapılan çağrıları reddedebilir. Saklanan bir kayda referans ileten bir sarmalayıcı, çağrıcı bir alanı okuduğunda başarısız olabilir."
locale: "tr"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/tr/docs/stdlib/sync"
---

# `core.sync` — Eşzamanlılık ilkelleri {#core-sync-synchronisation-primitives}

Atomik işlemler, kilitleme türleri, koşul değişkenleri, bariyerler ve
`Send`/`Sync` işaretçi protokolleri.

### Halka katmanlaması ve bağlama (mount) yolları {#ring-layering-and-mount-paths}

`core.sync`, atomik ilkeller donanım/sistem çağrısı sınırında, kilit kapsayıcıları ise veri katmanında yer aldığı için iki standart kütüphane halkasına yayılır:

| Katman | Modül | Halka | `core.sync` tarafından yeniden dışa aktarılır mı? |
|---|---|---|---|
| **Atomikler ve düşük düzeyli kilitler** | `core.sync.atomic` | **Halka 1 (`platform`, bütünsel)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence` yeniden dışa aktarılır; `SpinLock` ve `FutexLock` türlerini açıkça `core.sync.atomic` üzerinden bağlayın. |
| **Üst düzey ilkeller** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Halka 2 (`data`)** | Temel türler `core.sync` tarafından yeniden dışa aktarılır; `OnceLock` türünü açıkça `core.sync.once` üzerinden, `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` türlerini ise `core.sync.mutex` üzerinden bağlayın. |

| Dosya | Halka | İçeriği |
|---|---|---|
| `atomic.vr` | Halka 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), `AtomicOrdering` takma adı, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Halka 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Halka 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Halka 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Halka 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Halka 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Halka 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Halka 2 | `WaitGroup` |
| `mod.vr` | Halka 2 | Üst düzey yeniden dışa aktarımlar + `Send`/`Sync` işaretçi-protokolü uygulamaları + `prelude` |

Bu modüldeki tüm kilitler **futex desteklidir**: çekişme durumunda iş
parçacığı (veya asenkron çalışma zamanlarında görev) meşgul-döngüye
girmek yerine park edilir.

## Hızlı başlangıç {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### Bir eşzamanlama ilkelinin seçilmesi {#choosing-a-primitive}

| Gereksinim | İlkel | Notlar |
|---|---|---|
| Tek kilitsiz sayaç, bayrak veya işaretçi | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | En düşük ek yük; açık `MemoryOrdering` seçin. |
| Paylaşılan değiştirilebilir durum üzerinde karşılıklı dışlama | `Mutex<T>` | Özel erişim; tavsiye niteliğinde zehirlenme (`mutex.poison()`). |
| Seyrek yazıcılarla okuma ağırlıklı paylaşılan durum | `RwLock<T>` | Eşzamanlı okuyucular, özel yazıcı öncelikli yazmalar. |
| Tek seferlik tembel başlatma | `Once` / `OnceLock<T>` | Bir başlatıcıyı bir kez çalıştırır; `OnceLock<T>` sonucu depolar. |
| Sınırlı eşzamanlılık izinleri | `Semaphore` / `SemaphoreGuard` | Sayma izinleri; `Semaphore.binary()`, `new(1)` ile eşdeğerdir. |
| Bir yüklem doğru olana dek bekleme | `Condvar` + `Mutex<T>` | `wait_while` aracılığıyla bir döngüde yüklemi yeniden denetleyin. |
| Sabit boyutlu N iş parçacıklı buluşma / aşamalar | `Barrier` / `Phaser` / `CountDownLatch` | `Barrier` nesli başına bir `is_leader()`. |
| Dinamik bir görev grubunun bitmesini bekleme | `WaitGroup` | Başlatmadan önce `add(n)`, çalışan başına `done()`, katılmak için `wait()`. |
| Bir yürütücü üzerinde engellemeyen asenkron görevler | [`core.async`](/tr/docs/stdlib/async) | İşletim sistemi iş parçacıklarını engellemek yerine asenkron kanalları, `AsyncSemaphore` ve `Nursery` yapılarını tercih edin. |

## Modül durumu {#module-status}

Her `core.sync.*` modülü açık bir uyumluluk durumu taşır —
[`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) ve
[`core.time`](./time.md#module-status) ile aynı sözleşme geçerlidir. Durum
satırı, yorumlayıcı (Katman 0) ve yerel AOT (Katman 1) için
`core-tests/sync/<module>/` tarafından sınanan modülün genel API’si
üzerindeki doğruluk tablosudur. Her satırın kapsamını aşağıdaki arka uç
sınırlamalarıyla birlikte okuyun; bir yorumlayıcı sonucu yerel-eşdeğerlik
garantisi değildir. Durum adları
[ortak sözleşmeyi](./status-convention.md#status-keywords) izler.

| Modül | Durum | Uyumluluk paketi |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — `MemoryOrdering` varyant ayrıklığı, `name()` kanonik-belirteç birebirliği ve `Eq` yasaları; tek iş parçacıklı `AtomicInt`/`AtomicBool` load/store/fetch_add gidiş-dönüşleri. Canlı atomik çekişme dil düzeyindeki uyumluluk paketinde kapsanır. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — oluşturma ve zehirlenme-durumu denetimleri koruyucu yaşam süresini doğrulamaz. Aşağıdaki arka uç sınırlamalarına bakın. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — kaynak kod yazıcı tercihini, zehirlenme kurtarmasını ve ayrı bekleme kuyruklarını tanımlar; eşzamanlı koruyucu devri hâlâ uçtan uca çalışma zamanı doğrulaması gerektirir. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — ardışık `try_acquire`/`release`/`try_acquire_many`/`release_many` döngüleri, `add_permits` kapasite ve kullanılabilirlik güncellemeleri, `forget_permit` ve `binary()` yönteminin `new(1)` ile denkliği. Canlı çekişme L2 belirtimlerindedir. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — genel API yüklem beklemelerini, zaman aşımlarını ve koruyucu kurtarmasını destekler. Engelleyici iletimin aşağıda açıklanan yorumlayıcı ve yerel sınırlamaları vardır. [Koşul değişkeni](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, erişimciler, `BarrierWaitResult`, `Default`, `Phaser.new`, atomik erişimciler ve `CountDownLatch.new` sıfır-sayaç hızlı yolu geçer; futex bağımlı bekleme yolları L2’de kapsanır. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — `crates/verum_vbc/src/interpreter/waitgroup.rs` içindeki Katman-0 yorumlayıcı tutamaç tablosu ile desteklenir; canlı eşzamanlı `wait()`/`done()` kapsamı L2’dedir. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — `OnceState` varyant ayrıklığı, `name()` kanonik belirteçleri (`New` / `InProgress` / `Done` / `Poisoned`) ve `Eq` yasaları. Çok iş parçacıklı `Once.call_once` / `call_once_force` kapsamı L2’dedir. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — üst düzey yeniden dışa aktarım çözümlemesi, alt modül-doğrudan denkliği ve seçkin başlangıç yüklemesi çözümlemesi (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

Yukarıdaki durum tablosu, her dosyanın `@arch_module(..., lifecycle: Lifecycle.Definition)`
kaynak bildiriminden bağımsız olarak güncel çalışma zamanı uyumluluğunu
kaydeder. Bir arka ucun bugün ne sunduğunu değerlendirirken yukarıdaki
tabloya ve bağlantılı uyumluluk paketlerine güvenin.

---

## Atomik işlemler {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // atomik bağlamlar için takma ad
```

`MemoryOrdering`, `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
protokollerini uygular — durum makinesi savları (assertions) için
kullanışlıdır:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Atomik tamsayı türleri {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` ve
`AtomicBool`, skaler değerler üzerinde işlemler sunar (tümü `Default`
ve `Debug` uygular; `AtomicPtr`, `SpinLock` ve `FutexLock` da `Default`
uygular). `AtomicBool` yalnızca `new`, `load`, `store`, `swap`,
`compare_exchange`, `compare_exchange_weak` ve `get_mut` sunar (`fetch_*`
yöntemleri yoktur); `AtomicInt` ek olarak `increment(order)` ve
`decrement(order)` sağlar.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bit düzeyinde (yalnızca AtomicU8 üzerinde fetch_xor)
a.fetch_max(value, order) / fetch_min                   // tekdüze (AtomicInt)
a.get_mut() -> &mut V                                   // benzersiz erişim
```

Bir `AtomicU16` üzerinde `swap`, `fetch_add`, `fetch_sub`, `fetch_and` ve
`fetch_or` önceki 16 bitlik değeri döndürür. Toplama ve çıkarma 65.536
modunda sarılır. Başarılı bir `compare_exchange` önceki değeri `Ok`
içinde döndürür. Başarısız bir karşılaştırma gözlenen değeri `Err` içinde
döndürür ve sayacı değiştirmeden bırakır. Her işlem adreslenen sayaca
erişir.

Atomik yükleme, saklama, karşılaştır-ve-değiştir ve oku-değiştir-yaz
işlemleri, Katman 0 ve Katman 1 boyunca hem açığa çıkarılmış yerel skaler
yazmaçlarda hem de kayıt alanlarında çağrı sınırları ötesinde tekdüze
çalışırken, uyumsuz taşıyıcıları (yönetilen yığın nesne başlıkları,
uyumsuz skaler genişlikler, kullanımdan kaldırılmış açığa çıkarılmış
yazmaç adresleri, tamsayı olmayan işlenenler ve salt okunur ödünç almalar
üzerinden yapılan yazmalar) bellek erişiminden önce temiz bir şekilde reddeder.

### Bellek çiti {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // bağımsız donanım bariyeri (x86_64'te mfence/lfence/sfence;
                                       // aarch64'te dmb varyantları)
compiler_fence(MemoryOrder.SeqCst);    // yalnızca derleyici yeniden sıralamasını önler (core.intrinsics üzerinden bağlanır)
```

`core.sync`, `fence(order: MemoryOrdering)` işlevini `core.sync.atomic` içinden yeniden dışa aktarırken; `compiler_fence(order: MemoryOrder)`, `core.sync` tarafından yeniden dışa aktarılmaz ve açıkça `core.intrinsics` (veya `core.intrinsics.atomic`) üzerinden bağlanmalıdır.

### Sıralama kılavuzu {#ordering-guide}

| Sıralama | Ne zaman kullanılır |
|---|---|
| `Relaxed` | sayaçlar, istatistikler — iş parçacıkları arası sıralama gerekmez |
| `Acquire` | önceki `Release` yazmalarını görmesi gereken yükleme (kilidin okuma tarafı) |
| `Release` | önceki yazmaları yayımlayan saklama (kilidin yazma tarafı) |
| `AcqRel`  | hem edinen (acquire) hem de bırakan (release) oku-değiştir-yaz |
| `SeqCst`  | tüm `SeqCst` işlemleri arasında tam sıralama (en güçlü; şüphedeyseniz kullanın) |

### Yığın sahipliği ve atomik işaretçiler {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` boş bir adres yuvası oluşturur. `Heap.new(value)`
ayrılan değer için bir sahip oluşturur.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange`, her ikisi de `&unsafe T` türünde olan
beklenen bir adres ve bir yedek adres alır. Başarılı bir değişim adresi
yayımlar. Çağrıcı, tüm okuyucular bitene kadar ayırmayı canlı tutmalı ve
`Heap.into_raw()` ile dışarı verilen her ayırmayı özgün öğe türüyle
`unsafe { Heap.from_raw(raw) }` aracılığıyla tam olarak bir kez geri
almalıdır.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // tavsiye niteliğinde — açık çağrı, panik kaynaklı değil
m.clear_poison()
m.is_locked() -> Bool                    // en iyi çaba (best-effort)

m.get_mut() -> LockResult<&mut T>        // benzersiz ödünç alma, kilitsiz
m.into_inner() -> LockResult<T>          // tüketir
```

`MutexGuard<T>`, `Deref<Target=T>` + `DerefMut` uygular. Sözleşmesi,
koruyucu düşürülene (drop) kadar kilidi tutmak ve yok edildiğinde serbest
bırakmaktır.

**Bilinen sınırlama:** bu yaşam süresi sözleşmesi her iki arka uçta da
henüz güvenilir değildir. Yorumlayıcı, koruyucusu hâlâ kapsam içindeyken
kilidi açılmış bir mutex bildirebilir; yerel koruyucu temizliği kapsam
çıkışında kilidi serbest bırakmakta başarısız olabilir. Aşağıdaki amaçlanan
kapsam çıkışı örüntüsüne doğrulanmış bir eşzamanlılık garantisi olarak
güvenmeyin.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // amaçlanan serbest bırakma noktası; yukarıdaki yaşam süresi sınırlamasına bakın
```

### Verum’da zehirlenme tavsiye niteliğindedir {#poisoning-is-advisory-in-verum}

Rust’tan farklı olarak Verum, koruyucu düşürme sırasındaki panikte
otomatik zehirlenme YAPMAZ — dil henüz «şu anda çözülüyor (unwinding)»
yüklemini sunmamaktadır. Koruyucuyu tutarken tutarsız durum saptayan
çağrıcılar, yükseltmeden (raise) önce `mutex.poison()` çağrısını açıkça
yapmalıdır. Bkz. `core/sync/mutex.vr` ve [gerileme paketinde](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr)
sabitlenmiştir.

---

## `RwLock<T>` {#rwlock}

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

Birden fazla okuyucu kilidi birlikte tutabilir. Bir yazıcının özel erişime
gereksinimi vardır. Bir okuyucu kuyruğa alınmış bir yazıcıyı gözlemlediğinde,
o yazıcıyı geciktirmeden bir koruyucu edinebilene kadar bekler. Son
okuyucu bekleyen bir yazıcıyı uyandırır. Bir yazıcı kilidi serbest bırakır
ve uygun okuyucuların birlikte ilerleyebilmesi için her iki kuyruğa da
sinyal verir. Tekil bir yazıcının ne kadar bekleyeceğini zamanlama belirler.

Başarılı bir edinim bir koruyucu döndürür. Zehirlenmiş bir edinim ise
koruyucuyu içeren bir hata döndürür. Korunan değeri incelemek veya
onarmak için zehirlenme hatası üzerinde `into_inner()` kullanın.
`try_read()` ve `try_write()` çekişme durumunda `WouldBlock` döndürür.
[RwLock uygulaması](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — tek seferlik başlatma {#once-one-time-initialisation}

`Once.call_once(f)` tek bir eşzamanlı başlatıcı çalıştırır. Başlatma
sırasında gelen bir çağrıcı tamamlanmasını bekler. Tamamlanmış bir
`Once` gören bir çağrıcı hemen döner. `state()` işlevi `OnceState.New`,
`InProgress`, `Done` veya `Poisoned` bildirir ve `is_completed()`
başlatmanın tamamlanıp tamamlanmadığını raporlar.

Başlatıcı panik oluşturursa çağrıcı paniği alır ve daha sonraki bir
`call_once` çağrısı hücrenin zehirlendiğini bildirir. `call_once_force`
zehirlenmiş bir hücreyi sahiplenip bir kurtarma başlatıcısı
çalıştırabilir. `try_call_once` ayrıca `Result` döndüren bir başlatıcı
kabul eder. `Err(e)` döndürmek hatayı çağrıcıya geri iletir ve hücreyi
başka bir deneme için kullanılabilir kılar.

`OnceLock<T>`, kazanan başlatıcının ürettiği değeri saklar (`is_initialized()` ödünç almadan varlığı denetler). `get()`
işlevi `Maybe<&T>` döndürür. Saklanan değeri ödünç almak veya önce
başlatmak için `get_or_init(f)` kullanın. `take(&mut self)` değeri
dışarı taşıyıp yuvayı yeniden kullanılabilir hale getirmeden önce ödünç
alma sona ermelidir.

```verum
mount core.sync.once.OnceLock;

fn read_limit() -> Int { 64 }

fn probe_limit() -> Int {
    let mut limit: OnceLock<Int> = OnceLock.new();
    {
        let value: &Int = limit.get_or_init(read_limit);
        if *value != 64 { return 0; }
    }
    match limit.take() {
        Maybe.Some(64) => 1,
        _ => 0,
    }
}
```

`set(value)` değeri yüklediğinde `Ok(())` döndürür. `try_get_or_set(value)`
kazanan çağrıcıya `Ok(&T)` döndürür. Yuva zaten başlatılmışsa her ikisi
de çağrıcının sağladığı değeri `Err(value)` içinde geri döndürür.
`get_or_try_init(f)` başlatıcı bir hata döndürdüğünde yuvayı
kullanılabilir bırakır. Bir başlatıcı panikledikten sonra münhasır
`take()` zehirlenmeyi temizler.

macOS üzerinde `set` ve `try_get_or_set` için yarışan çağrılar, her iş
parçacığının daha sonra `get()` üzerinden okuduğu bir tamsayıyı
yayımlayabilir. Yerel derleme hâlâ genel (generic) bir başlatıcı
üzerinden yapılan bir çağrıyı reddedebilir. Ödünç alınmış bir kaydı bir
sarmalayıcı üzerinden iletmek de çağrıcı bir alanı okuduğunda başarısız
olabilir. [Çalışma zamanı kapsamı](./runtime.md#submodule-status-overview)

---

## `Semaphore` — izin sayma {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // new(1) için takma ad

sem.acquire()                            // kullanılabilir olana dek futex üzerinden engeller
sem.try_acquire() -> Bool                // engelleyici olmayan
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // negatif olmayacak şekilde sıkıştırılmış
sem.max_permits() -> Int
sem.add_permits(n)                       // hem kapasiteyi HEM kullanılabilirliği artırır
sem.forget_permit()                      // kapasiteyi kalıcı olarak küçültür
```

`SemaphoreGuard`, düşürüldüğünde (drop) tutulan izinleri serbest bırakır (izinleri geri vermeden koruyucuyu tüketmek için `guard.forget()` çağırın).

### Kaçırılan uyandırma sıralama gerekçesi {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()`, bekleyen kaydının `release()` /
`release_many()` / `add_permits()` içindeki `Acquire` yüklemesiyle
eşzamanlanması (synchronises-with) için `waiters.fetch_add` üzerinde
`Release` sıralaması kullanır. `Relaxed` ile eşzamanlı bir serbest
bırakıcı, bekleyenin artışı görünür olmadan önce `waiters == 0`
okuyabilir ve `futex_wake` çağrısını atlayabilir. Bkz.
`core/sync/semaphore.vr`.

---

## `Condvar` — koşul değişkeni {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // koşulsuz — `if waiters > 0` kapısı yok
cv.notify_all()
cv.waiter_count() -> Int
```

Bir bekleyen, mutex’i tutarken 32 bitlik bir dizinin anlık görüntüsünü
alır, koruyucuyu serbest bırakır ve dizi hâlâ eşleşiyorsa park eder. Her
bildirim bekleyenleri uyandırmadan önce diziyi artırır. Bu aynı zamanda
bildirimden önce yüklem mutex’ini serbest bırakan bir üreticiyi de
kapsar. `wait_while` her uyanmadan sonra yeniden edinilen mutex altında
yüklemi denetler.

`wait_timeout`, `LockResult<(MutexGuard<T>, Bool)>` döndürür: yeniden edinilen koruyucu doğrudan bir boole zaman aşımı bayrağıyla eşleştirilmiştir (zaman aşımında `true`, bildirimde veya sahte uyanmada `false`). Pozitif olmayan bir süre hemen yeniden edinim ister. Zehirlenmiş bir mutex, hem koruyucuyu hem de zaman aşımı bayrağını taşıyan bir `PoisonError<(MutexGuard<T>, Bool)>` döndürür. `core.sync.condvar` ayrıca `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) ve `CondvarNotifyGuard` (bırakıldığında `notify_one()` veya `notify_all()` çağıran RAII koruyucusu) türlerini dışa aktarır.

Yorumlayıcı, tek bir kuyruk kilidi altında diziyi karşılaştırır ve
bekleyeni kaydeder. Boş bir adresi uyandırmak sıfır döndürür. Bir yayın
(broadcast) yalnızca o adreste kayıtlı iş parçacıklarına ulaşır.
`Mutex.lock` veya `Condvar.notify_one` çağıran bir `ThreadBuilder.spawn`
geri çağrısı, derleyici içe aktarılan yöntem için eşzamanlı özellik
kanıtından yoksun olduğundan reddedilebilir. Yerel engelleme ayrıca
koruyucu temizliğine ve hedefin futex uygulamasına bağlıdır (hedef-üçlüsü
denetimleri aracılığıyla macOS'ta Darwin `__ulock_wait`/`__ulock_wake` ve
Linux'ta doğrudan `SYS_futex` seçilir). [Yorumlayıcı park etme uygulaması](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Yerel futex uygulaması](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` korunmasını
// istediğiniz her şeyi alır. Kitaplıkta yalın bir `Queue` yoktur — `Deque`
// çift uçlu olandır.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Üretici
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Tüketici
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: arka değil, ön
}
```

---

## `Barrier` — N iş parçacıklı buluşma noktası {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: her eşzamanlamada tam olarak bir tane
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // yaklaşık
barrier.generation() -> Int               // her geçişte artar
```

`Barrier` yeniden kullanılabilir — tüm N iş parçacığı her ulaştığında
`generation` artar ve bariyer bir sonraki grubu kabul etmek için
sıfırlanır.

### `Phaser` — yeniden kullanılabilir, büyütülebilir, sonlandırılabilir bariyer {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // geçerli fazı döndürür
phaser.arrive_and_await() -> Int          // az önce tamamlanan fazı döndürür
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Sıkıştırılmış durum kodlaması** (bkz. `core/sync/barrier.vr`):

```
Bitler 0-15:  taraflar (≤ 0xFFFF)
Bitler 16-31: ulaşanlar (≤ 0xFFFF)
Bitler 32-61: faz (30 bit = ~1,07 milyar faz)
Bit    62:    sonlandırıldı
Bit    63:    KULLANILMIYOR (işaret biti — tarihsel olarak terminated bitini
              tutuyordu, bu da aritmetik sağa kaydırma yoluyla faz çözmeyi
              sessizce bozuyordu; bayrak artık bit 62'de yer alıyor)
```

Eşzamanlı `register` / `arrive_and_await` altında faz ilerlemesi,
`TERMINATED_BIT` değerini koruması GEREKEN bir CAS döngüsü kullanır —
bunu kaybetmek bir sonraki varışta phaser’ın sonlandırılmasını sessizce
kaldırır. `arrive_and_deregister` düzeltmesiyle aynı veri kaybı sınıfıdır;
ikisi de [core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr)
içinde sabitlenmiştir.

### `CountDownLatch` — tek kullanımlık geri sayım bariyeri {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // Debug uygular
```

`wait_for_zero_timeout` mutex altında yüklem üzerinde döngü kurar ve her
yinelemede mutlak monotonik bir son tarihe göre kalan nanosaniyeyi
yeniden hesaplar. Sahte uyanmalar zaman aşımı bildirmek yerine yüklemi
yeniden denetlemelidir. Bkz. `core/sync/barrier.vr` içindeki `CountDownLatch.wait_for_zero_timeout`.

---

## `WaitGroup` — Go tarzı görev tamamlama bariyeri {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // sayaç == 0 olana dek engeller
wg.try_wait() -> Bool                     // engelleyici olmayan
wg.destroy();                             // tutamaç-tablosu yuvasını açıkça serbest bırak
```

### Katman-0 yorumlayıcı tutamaç tablosu {#tier-0-interpreter-handle-table}

Yorumlayıcı (`crates/verum_vbc/src/interpreter/waitgroup.rs`),
`WaitGroup`’u destekleyen iş parçacığı güvenli bir tutamaç tablosu sağlar
(`__waitgroup_new_raw`, `__waitgroup_add_raw`, `__waitgroup_done_raw`,
`__waitgroup_wait_raw`, `__waitgroup_try_wait_raw`,
`__waitgroup_destroy_raw`). Tutamaç tablosu her `new()` çağrısı için yeni,
tekdüze artan tutamaçlar ayırır, her grubun sayacını bir `Mutex` altında
izler ve zaten tükenmiş bir sayaçta `done()` çağrısını alt taşmaya (underflow)
uğratmak yerine sıkıştırır.

### Tek alanlı `WaitGroup` üzerinde yöntem dağıtımı {#single-field-record-add-intercept-removed}

Tek alanlı kayıt kutusuzlaştırması (unboxing) altında bile
`WaitGroup.add(delta)`, `WaitGroup`’un kendi yöntem gövdesi ve
`__waitgroup_add_raw` üzerinden dağıtılırken, `Duration`’ın `Add.add`
yöntemi kendi standart kitaplık gövdesi ve `time_duration_add` üzerinden
ayrıca dağıtılır.

---

## `Send` ve `Sync` {#send-and-sync}

`core.base.protocols` modülünden içe aktarılan ve `core.sync` tarafından yeniden
dışa aktarılan işaretçi protokolleri. `core/sync/mod.vr`; uygun
`T: Send` / `T: Send + Sync` kısıtları altında ilkel türler, `Text`, `Heap<T>`,
`Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`, `Mutex<T>`, `Maybe<T>`,
`Result<T, E>`, `AtomicInt` ve `AtomicBool` için gerçeklemeler sağlar.
Eşzamansız ileti aktarım kanalları `core.sync` içinde değil,
[`core.async.channel`](/tr/docs/stdlib/async#channels) (`Sender<T>` ve
`Receiver<T>`) içinde yer alır.

```verum
type Send is protocol {};      // değerler iş parçacıkları arasında aktarılabilir
type Sync is protocol {};      // &T iş parçacıkları arasında paylaşılabilir
```

### Otomatik türetme tablosu {#auto-derivation-table}

| Tür | Ne zaman `Send` | Ne zaman `Sync` |
|---|---|---|
| ilkel türler (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | her zaman | her zaman |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (kilit dışlamayı garanti eder) |
| `Maybe<T>` / `Result<T, E>` | tüm üyeler `Send` | tüm üyeler `Send + Sync` |
| `AtomicInt` / `AtomicBool` | her zaman | her zaman |

### Kapsam dışı bırakma {#opting-out}

```verum
// Genel sınırlamalarda veya koşullu protokol uygulamalarında Sync'i dışlayın:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Başlangıç yüklemesi (Prelude) {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

Seçkin başlangıç yüklemesini, tam `core.sync` şemsiyesini veya yalnızca alt modüllere özgü türleri içe aktarın:

```verum
mount core.sync.prelude.*;                              // seçkin temel eşzamanlılık türleri ve Send/Sync işaretçileri
mount core.sync.*;                                      // şemsiye yeniden dışa aktarımları
mount core.sync.once.OnceLock;                          // yalnızca alt modülde (core.sync şemsiyesinde yok)
mount core.sync.atomic.{SpinLock, FutexLock};           // yalnızca alt modülde düşük düzeyli kilitler
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Çapraz başvurular {#cross-references}

- **[base → Cell/RefCell](/tr/docs/stdlib/base)** — iş parçacığı güvenli olmayan eşdeğerler (kilitleme olmadan değiştirme).
- **[async](/tr/docs/stdlib/async)** — asenkron farkındalıklı kilitleri destekleyen yürütücü.
- **[intrinsics](/tr/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/tr/docs/stdlib/runtime)** — genel çalışma zamanı bağlamı önyüklemesi (`Once` kullanır).
