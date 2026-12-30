---
sidebar_position: 1
title: async
description: "Future'lar, görevler, kanallar, akışlar, zamanlayıcılar, nursery, select, paralel yardımcılar."
status: partial
status_detail: "Uyumluluk kapsamı API'ye ve arka uca göre değişir. Bazı asenkron programlar yerel (native) olarak derlenip çalışır; ancak bu durum her yürütücü, son tarih, iptal veya temizleme yolu için eşitlik sağlamaz. Bu sayfanın önerdiği LocalExecutor dizisi sürülecek bir görev alır almaz panik verir ve block_on da başarısız olur; spawn ve ardından tutamacı await etmek çalışır — LocalExecutor bölümüne bakın."
locale: "tr"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/tr/docs/stdlib/async"
---

# `core.async` — Asenkron yürütme {#core-async-asynchronous-execution}

**Arka uç kontrolleri:** Yorumlayıcı HTTP kontrolleri ikili (binary)
yanıtları, üstbilgi son tarihlerini, okumadan önce iptali ve yavaş gelen
üstbilgiler boyunca genel bir son tarihi kapsar. Aynı tam HTTP yolu
yerel (native) AOT doğrulamasından yoksundur. Yerel kontroller hevesli
(eager) işleyici başarısını, türlenmiş hataları ve yakalanan panikleri
kapsar; genel iptal veya kaynak temizleme doğruluğunu kanıtlamaz. Bkz.
[hevesli asenkron değerlendirme](/tr/docs/language/async-concurrency#async-functions)
ve [koruma yaşam süresi](/tr/docs/language/async-concurrency#mutex-rwlock).

**Katman 3 (`runtime`)** içinde tam asenkron araç seti: `Future` protokolü,
yürütücüler, kanallar, asenkron akışlar, zamanlayıcılar ve aralıklar,
yapısal eşzamanlılık (`nursery`), yarıştırma (`select`), asenkron G/Ç
protokolleri, panik sınırları, tanılama, devre kesiciler, yeniden deneme
politikaları ve paralel yardımcılar.

## Asenkron ilkel seçme {#choosing-an-async-primitive}

Eşgüdüm örüntünüze uyan üst düzey ilkelle başlayın; yalnızca özel future'lar veya akışlar uygularken aşağıdaki `Poll<T>` ve `Waker` düzeyine inin.

| Gereksinim | Kullanılacak | Modül |
|---|---|---|
| Tek asenkron işlem | `async fn` + `.await` | Dil yerleşik özelliği + `core.async.future` |
| Bir kapsama bağlı eşzamanlı alt görevler | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Ayrılmış arka plan görevi | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Noktadan noktaya ileti aktarımı (MPSC / sınırlı) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Bire-çok dağıtım (fan-out) olayları | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Birden fazla asenkron dalı yarıştırma | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Asenkron değer dizisi | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Eşzamanlı işlemleri sınırlama | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Uyku, zaman aşımı veya periyodik tik | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Panikleri açık bir future içinde yalıtma | `panic_safe(future)` | `core.async.panic_fence` |

## Hızlı başlangıç {#quick-start}

Doğrudan `async fn` ve `.await` yazın ya da özel future'lar uygularken türlenmiş `Poll<T>` durum makineleri oluşturun:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Modül durumu {#module-status}

Her `core.async.*` modülü, her API yüzeyinin ölçülen kapsamını ve
arka uç çerçevesini açıklayan açık bir uyumluluk durumu taşır. Durum,
hem `verum test --interp` (Katman 0 VBC (Verum bayt kodu) yorumlayıcısı)
hem de `verum test --aot` (Katman 1 LLVM AOT, `--test-threads 1`) altında
`core-tests/async/<module>/` tarafından çalıştırılan modül API yüzeyi
üzerindeki doğruluk tablosudur.

| Durum | Anlam |
|---|---|
| **complete** | **stable** durumunun gerektirdiği her şeye ek olarak, uyumluluk envanterinin en üst düzey için belirlediği kapsam ölçütünü sağlar: özellik testleriyle sabitlenmiş cebirsel yasalar, doğrulanmış çapraz standart kütüphane entegrasyonu ve denetim bulgularının çözümlenmiş veya yönlendirilmiş olması. Tamamlanma ayrıca hem yorumlayıcıda hem de yerel AOT arka ucunda uçtan uca kontroller gerektirir; tek başına **stable** bunu ima etmez. |
| **stable** | Kapsanan paket yorumlayıcı altında geçer. Yerel (native) kapsam ayrıca belirtilmelidir; bu durum arka uç eşitliğini kanıtlamaz. Bkz. [ortak durum kuralı](./status-convention.md#status-keywords). |
| **partial** | API'nin yalnızca bir alt kümesi ölçülmüş kapsama sahiptir. Kullanmadan önce arka uca özgü sınırlamalara başvurun; tek başına geçen veya yoksayılmamış bir test üretim güvenliği garantisi değildir. |
| **regression-only** | Modül, yukarı akış standart kütüphane veya dil düzeyindeki kusurlar tarafından engellenmektedir. Genel API testleri geçmez; yalnızca `@ignore` ile işaretlenmiş regresyonlar bilinen başarısızlık biçimlerini sabitler. Üretimde kullanmaktan kaçının. |
| **undocumented** | Bu referanstaki belgeler yetkilidir, ancak modül `core-tests/` uyumluluk paketinden geçirilmemektedir; çalışma zamanı ayrıntıları için kaynak bildirimlerine başvurun. |
| **unverified** | Uyumluluk paketi bu modül üzerinde çalıştırılmamıştır; dolayısıyla bu satırdaki hiçbir şey bir ölçüm değildir. **undocumented** durumundan farklıdır: modül `core-tests/` içine yönlendirilmiştir, ancak uyumluluk envanterinde kayıtlı bir sonuç yoktur. |

| Modül | Durum | Uyumluluk paketi |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — birim, özellik, entegrasyon ve korkuluk-olarak-regresyon paketleri iki durumlu cebiri kapsar. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake`, veri adresini ve iki uyandırma geri çağırımını karşılaştırır. Bir klon, kaynağıyla eşit olarak karşılaştırılır. Bağımsız olarak oluşturulan iki `noop_waker()` değeri yorumlayıcıda eşit olmayan şekilde karşılaştırılabilir. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — oluşturma, `SelectResult` varyantları ve `Maybe` birlikte çalışabilirliği. Kendi kendini süren future'lar sahip olunan bir değer veya çağıran için tutulan bir referans döndürebilir. Genel `join` ve `select` ek sahiplik kısıtlamalarına sahiptir. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — `BackoffStrategy` varyantları, `match` kapsamı ve `random_u64` destekli `Backoff` titreşimli gecikme üreteçleri (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) `--interp` altında geçer. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — görev kimlikleri ve `join` hatası cebiri odaklanmış kapsama sahiptir; tam zamanlayıcı yürütmesi çalışma zamanı entegrasyonu ile sınırlı kalmaktadır. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — `TaskLifecycleState` yaşam döngüsü varyantları, bölümleme, son durum sınıflandırması ve `List` histogramları. Saf veri türü modülüdür — çalışma zamanı bağımlılığı yoktur. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — bekleyen bir gözlemci uyandırıcısını (waker) değiştirebilir veya bırakıldığında (drop) kaydını silebilir. İptal etme, geri çağırımları çağırmadan önce kayıtlı gözlemcileri uyandırır ve nedeni yayımlar. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — `TrySendError` ve `TryRecvError` varyant cebiri, yük (payload) kurtarma ve yeniden deneme sinyali sınıflandırması. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy` ve `Maybe` birlikte çalışabilirliği. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError` ve yarış sonucu kayıt tutma. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — `NurseryErrorBehavior` politikaları ve öncelik/önem sıralaması. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, `Priority` sıralaması ve yeniden başlatma sınıflandırması. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — `CircuitState` devre kesici yaşam döngüsü (`Closed` → `Open` → `HalfOpen` → `Closed`) ve deneme sınıflandırması. |
| `executor.vr`      | **partial** (yapılandırma yüzeyi) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — yapılandırma yüzeyi `--interp` altında geçer: `RuntimeBuilder` oluşturma, ayarlayıcıları (setter) ve tam oluşturucu zincirleri, `AsyncRuntimeConfig` ön ayarları (`default` / `cpu_bound` / `io_bound`) ve ayarlayıcı yüzeyi, yığın oluşturucu konteynerleri ve ön ayarların uyduğu cebirsel yasalar. Canlı `block_on(future)` gidiş-dönüşleri yerel çalışma zamanı eşitliğinden yoksundur. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — birim, özellik, entegrasyon ve regresyon paketleri `--interp` altında geçer; `empty` / `once` / `repeat` sınırlarındaki `size_hint` yasalarını, yoklama döngüsü tükenme yapışkanlığını, `stream_from_fn` aracılığıyla üreteç güdümlü sonlanmayı, elle bir yoklama sürücüsü üzerinden bir `List`'in boşaltılmasını ve genel öğelerin klonlanmasını kapsar. Zincirlenmiş bağdaştırıcıların (birbiri üzerine `map` / `filter` / `take`) kapsamı kısıtlı `implement` yönlendirmesi arkasında kısmi kalmaktadır. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — çalışma zamanına bağlıdır; yürütücü test düzeneği kapsamı gerektirir |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — `Sleep`, `SleepUntil` ve `Delay` için oluşturma yüzeyi, `TimerInterval`'ın anlık-karşılık-ilk-tik ayrımı, sıçrama önleme (debounce) ve hız sınırlama (throttle) durum makinesi gidiş-dönüşleri, monotonik olmayan bir anın reddedilmesi, temsili aralıklar boyunca sıfırlayıp-edinme ve `TimeoutError` eşitliği. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — engelleyici `Interval.tick()` kayma telafisi, `AsyncInterval` yapıcıları, `reset()` ve negatif periyot sıkıştırması; canlı `AsyncInterval` akış yoklaması etkin bir yürütücü gerektirir. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — bekleme, kısmi ilerleme, `WriteZero` ve G/Ç hataları boyunca `AsyncRead`, `AsyncWrite`, `AsyncBufRead` ve sahip olunan `WriteFuture<W>` yoklaması. |
| `parallel.vr` | **partial** (yorumlayıcı) | Koleksiyon yardımcıları öğeleri sırayla işler. Yorumlayıcı sahip olunan yakalamaları destekler ve bir ziyaretçideki değiştirilebilir yığın (stack) yakalamalarını reddeder. [Koleksiyon testleri](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (yorumlayıcı) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — açık bir future'ı `panic_safe(future)` ile sarın. Bekleyen (pending) bir yoklama yeniden denenebilir. Hazır (ready) bir yoklama `Result.Ok(value)` döndürür ve iç yoklama sırasındaki bir panik, mesajı ve isteğe bağlı konumuyla `Result.Err(info)` döndürür. Her iki sonuç da çiti (fence) tamamlar. Tekrar yoklamak paniğe yol açar. Çit, bırakılana kadar iç future'ını korur; böylece hazır bir değer onu ödünç alabilir. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — kuyruğa alınmış edinim, iptal, izin iadesi ve kapatma. |
| `async_iterator.vr`| **complete** (protokol yüzeyi) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — birim, özellik, entegrasyon ve regresyon paketleri yorumlayıcı altında geçer. `AsyncIterator` ve `IntoAsyncIterator` bağlamayı, protokol kısıtlı genelleri (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), `IntoAsyncIterator` kendi-kendine dönüştürme genel uygulamasını, fonksiyon sınırlarında ilişkili tür projeksiyonu `B.IntoAsyncIter`'i ve `List<A: AsyncIterator>` gidiş-dönüş imzalarını kapsar. Bir `Stream`→`AsyncIterator` genel uygulaması (blanket impl) sağlanmaz; `Stream` biçimli her tür, kendi sahip olduğu modülde doğrudan `AsyncIterator` uygulamasını taşır. |
| `intrinsics.vr`    | **partial**  | [Yoklama testleri](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) hazır yükleri, bekleyen bir future'ı ve çağıran tarafından sağlanan uyandırma bildirimini kapsar. `spawn` ve `sleep` işlemleri yapılandırılmış bir yürütücü gerektirir. |

### Arka uç kapsamı {#backend-coverage}

Temel bir hevesli asenkron program yerel bir çalıştırılabilir dosyaya derlenir:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build`, kaydedilen çıktısı `async=42` olan yerel bir ikili dosya
üretir. Bu kontrol, tam yürütücü veya kaynak temizleme doğruluğunu değil,
temel hevesli asenkron yürütmeyi kanıtlar.

Edinilen bir semafor izni bir yuva tüketir. Açık serbest bırakma ve kapsam
çıkışı her ikisi de o yuvayı bir kez iade eder. Bekleyenler kuyruk sırasıyla
edinir. Bildirim alan bir bekleyen, izni almadan önce bırakılırsa bir sonraki
canlı bekleyen uyandırılır. Semaforu kapatmak, bekleyen edinicileri
`SemaphoreError.Closed` ile uyandırır.

## `Poll<T>` — iki durumlu cebir {#poll-the-two-state-algebra}

> **Durum: partial.**
> Yorumlayıcı (`--interp`) ve AOT (`--aot --test-threads 1`) altında birim,
> özellik, entegrasyon ve korkuluk-olarak-regresyon paketleri tarafından
> kapsanmaktadır. Temsili bir `Int` yük tanım kümesi üzerinde `Functor` biçimi
> yasalarını (birim, bileşim, yutan eleman olarak `Pending`), `Maybe` eşyapılılık
> (izomorfizm) gidiş-dönüşünü ve `Eq` / `Clone` / `Default` protokollerini kapsar.
> Uyumluluk paketi:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

Temel yoklama durumu cebiri. Standart kütüphanedeki her asenkron yüzey
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, iptal
kontrolleri, …) sıcak yol tamamlanma sinyali olarak `Poll<T>` döndürür.

```verum
public type Poll<T> is
    | Ready(T)      // hesaplama değerle tamamlandı
    | Pending;      // tamamlanmadı — çağıran yeniden yoklamalıdır
```

### Yüklemler {#predicates}

```verum
p.is_ready() -> Bool         // O(1), satır içi
p.is_pending() -> Bool       // O(1), satır içi; is_ready ⊕ is_pending = true ∀ p
```

### Fonktör eşleme (map) {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` yutan elemandır: herhangi bir `f` için `Pending.map(f) == Pending`;
kapanım (closure) hiçbir zaman çağrılmaz. `Ready(t).map(f)`, `Ready(f(t))`
değerini somutlaştırır.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Değer çıkarma {#extraction}

```verum
p.unwrap(self)            -> T                  // Pending ise panik verir
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()`, `Maybe<T>` için kurallı köprüdür: `Ready(t) ↔ Some(t)`
ve `Pending ↔ None`. Ters yönü aşağıdaki `From<Maybe<T>>` uygulamasıdır;
ikisi birlikte gözlemlenebilir yüzeyde `Poll<T>` ile `Maybe<T>` arasında
yapısal bir eşyapılılık oluşturur.

### Dönüşümler {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **`Poll.Ready` oluşturma.** `Maybe<U>`'dan dönüşümün hiçbir zaman genel bir
> `From<T>` uygulamasıyla çakışmaması için yalnızca `From<Maybe<T>> for Poll<T>`
> sağlanır. Somut bir değeri sarmak için doğrudan `Poll.Ready(value)` yazın;
> açıktır, belirsizlik içermez ve doğrudan varyant yapıcısına indirgenir.

### `Poll<Result<T, E>>` — asenkron sonuç bileşimi {#poll-async-result-composition}

`map_ok` / `map_err`, `Output` türü `Result<T, E>` olan asenkron
fonksiyonların ara parçalama olmadan birleşebilmesi için `Poll<Result<T, E>>`
biçimi üzerinde yer alır.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // Ready(Ok(t)) için kısaltma
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // Ready(Err(e)) için kısaltma

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` her iki kolda da yutan eleman olarak kalır:
`Pending.map_ok(f) == Pending` ve `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (yeniden sarmalama yok); `map_err`
için simetriktir.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Protokol uygulamaları {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // Ready/Pending üzerinde yapısal
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Cebirsel yasalar {#algebraic-laws}

Tamamı `core-tests/async/poll/property_test.vr` tarafından sabitlenmiştir:

| Yasa | İfade |
|---|---|
| **Fonktör birimi** | `p.map(\|x\| x) == p` |
| **Fonktör bileşimi** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending eşlemeyi yutar** | `Pending.map(f) == Pending` |
| **Maybe gidiş-dönüşü** | `Poll.from(p.ready()) == p` |
| **Result kolu koruması** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; `map_err` için simetrik |
| **Eq yansımalı / simetrik / geçişli** | iki varyantlı taşıyıcı üzerinde standart eşitlik yasaları |
| **Default değişmezliği** | her yük türü için `Poll.default() = Pending` |

### Desen eşleme {#pattern-matching}

`Poll<T>` iki kol üzerinde kapsamlıdır; yaygın bileşik desenler için
`Maybe` veya `Result` ile iç içe kullanın:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## `Future` protokolü {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map`, girdi future'ı `Ready` ürettiğinde geri çağırımını bir kez
çağırır. Örneğin `reading` iki kez `Pending`, ardından `Ready(41)` üretiyorsa
ve `adjust` bir tam sayıya `32` ekliyorsa, `reading.map(adjust).await`
sonucu `73` döndürür.

`FutureExt.block()` future'ı tüketir ve etkisiz (no-op) bir uyandırıcıyla
yoklar. `Pending` sonrasında geçerli iş parçacığını bırakır (yield) ve
tekrar yoklar. Ardışık yoklamalarda ilerleme kaydeden future'lar için kullanın.
Kendilerini uyandırmak için bir G/Ç olayı, zamanlayıcı veya kanal gerektiren
future'lar için asenkron çalışma zamanını kullanın.

Bir future, çağıranı tarafından sağlanan bir referansı döndürebilir. Örneğin
`source: &Int` tutan bir future, bir `Bool` alanını güncellerken `Pending`
döndürebilir ve ardından `Poll.Ready(self.source)` döndürebilir. Çağıran,
sonucu kullanırken özgün tam sayıyı canlı tutmalıdır. Tüketilen future'ın
kendi alanına veya geçici yoklama bağlamına yönelik bir referans `block()`
dışına kaçamaz.

Somut bir future çağıranı tarafından sağlanan bir referansı döndürdüğünde,
`.await` o referansın yaşam süresini `Pending` ve `Ready` boyunca korur.
Eğer `poll` `&self.value` döndürüyorsa, future'ı yerel bir bağlamada tutun.
Future'ı tekrar yoklamadan veya değiştirmeden önce referansı kullanın.

Yorumlayıcıda, geçici bir future'ı beklemek (await), yoklama `Ready`
döndürdüğünde veya hata fırlattığında onu bir kez bırakır (drop). Çağıran,
özgün fırlatılan değeri alır. Adlandırılmış bir future'ı beklemek, sahibi
onu bırakana kadar onu canlı tutar.

`F: Future` türündeki bir parametreyi beklemek, seçilen `poll` yöntemini
çağırır. Genel bir asenkron fonksiyon future'ı iletebilir ve `F.Output`
döndürebilir. Çağıranın bir değerini ödünç alan bir sonuç için, o değeri
sonucun son kullanımına kadar canlı tutun. Yerel kodda, bir `select` kolu
tarafından yakalanan bir referansı dereferans etmek onun adresini
döndürebilir.

Genel bir fonksiyon hangi future'ı beklediğini yayımlayabilir. Örneğin
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` içe
aktarılabilir ve çağıran tarafından sağlanan bir referans döndüren bir
future ile çağrılabilir. Çağıranın, seçilen `poll` yönteminin o referansı
döndürdüğüne dair kanıta ihtiyacı vardır. Tüketilen future'ın içine veya
geçici yoklama bağlamına işaret eden bir sonuç `E312` alır. Yalnızca ayrı
bir geri dönüş (fallback) değeri döndüren bir fonksiyon, aynı future'ı
yoklamadan kabul edebilir.

Arşivi yalnızca `poll` bildirimini sağlayan içe aktarılmış bir uygulama,
`Poll.Ready(self.source)` tarafından döndürülenler dahil olmak üzere bir
referans sonucu için `E312` üretebilir. Denetleyicinin o referansın
kökenine ihtiyacı vardır.

### Üreticiler {#factories}

```verum
ready(value) -> ReadyFuture<T>             // hemen tamamlanır
pending<T>() -> PendingFuture<T>         // hiçbir zaman tamamlanmaz
lazy(|| compute()) -> Lazy<F, T>           // ertelenmiş kapanım
```

### Birleştiriciler (`FutureExt` üzerinde de mevcuttur) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // Result<T, E> döndüren alt görevler için
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // Err durumunda hızlı başarısızlık
select(fut1, fut2)             -> Select2                 // ilk tamamlanan kazanır
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // kazanan; kaybeden iptal edilir
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all`, biri hazır olana kadar future'ları girdi
sırasıyla yoklar. `value` ve sıfır tabanlı `index` alanları kazananı
belirler. `remaining` listesi diğer future'ları özgün sıralarıyla çağıranına
aktarır. Boş girdi `SelectError.EmptyInput` döndürür.

`core.async.select.try_first`, biri başarılı olana kadar her future'ı girdi
sırasıyla bekler. O değeri döndürür ve yoklanmamış future'ları serbest bırakır.
Her future başarısız olursa son hatayla `TryFirstError.LastError` döndürür.
Boş girdi `TryFirstError.EmptyInput` döndürür.

`try_join_all(futures).await` alt future'ları girdi sırasıyla yoklar. Bir
alt future hata döndürdüğünde çağrı hemen o hatayı döndürür ve diğer alt
future'ları serbest bırakır. Başarı durumunda, sonraki alt future'lar daha
önce tamamlansa bile değerler girdi sırasıyla görünür. Boş bir girdi boş bir
listeyle başarılı olur.

`join(left, right).await` iki girdinin sırasını korur. Her alt future
çağıran tarafından sağlanan bir referans döndürüyorsa, ikili o iki referansı
tutar. Her iki referans da hâlâ özgün tam sayılara işaret eder. Örneğin `41`
ve `32` değerlerine başvuran girdilerin sonuçlarını dereferans etmek `73`
toplamını verir.

Bekleyen bir yoklama her iki alt future'ı da canlı tutar. Bir sonraki
yoklamada her ikisi de tamamlandığında `join` çıktılarını döndürür ve her
alt future'ı bir kez serbest bırakır. `select` ile, sol alt future bekliyor
ve sağ alt future `73` döndürüyorsa sonuç `SelectResult.Right(73)` olur. Bu
yoklama döndüğünde her iki alt future da serbest bırakılmış olur.

`core.async.future.select(left, right).await` önce sol alt future'ı yoklar.
İkisi de hazırsa `SelectResult.Left` döndürür ve sağ alt future'ı bırakır.
Kazanan alt future, çağıranın sahip olduğu bir değere referans döndürebilir.
Her alt future kendi alanlarına ve yoklama bağlamına yönelik referansları
kendi yoklaması içinde tutmalıdır. Denetleyici bu yaşam süresini
kanıtlaya­mazsa çağrı `E312` alır.

---

## Görevler {#tasks}

Görev API'leri
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr)
içinde bildirilmiştir. `TaskId`'yi `Task.id()`, `JoinHandle.id()` veya
`TaskId.new()` ile edinin (`public id: Int` alanı doğrudan veya `as_int()`
aracılığıyla okunabilir) ve kimlikleri `PartialEq`, `Eq`, `Hash` ve `Debug`
protokolleriyle karşılaştırın veya özetleyin (hash). `JoinError`, `PartialEq`,
`Eq`, `Debug` ve `Display` protokollerini uygular; durumları `Cancelled` ve
`Panicked`'dır.

| İşlem | Sonuç / davranış |
| --- | --- |
| `spawn(future)` | Sağlanan future için `JoinHandle<F.Output>` |
| `spawn_blocking(f)` | `T` döndüren engelleyici (blocking) bir fonksiyon için `JoinHandle<T>` |
| `spawn_detached(future)` | Bir birleştirme tutamacı olmadan görev başlatır |
| `yield_now()` | İşbirlikçi zamanlama future'ı olan `YieldNow` |
| `h.cancel()` | Bir `JoinHandle` için iptal ister |
| `h.detach()` | Tutamacı ayırır, böylece görev bağımsız olarak çalışmaya devam eder |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | Tutamacın `Future` uygulaması üzerinden `Result<T, JoinError>` |

Engelleyici bir geri çağırım, sahip olunan bir değeri çalışanına aktarabilir.
Adlandırılmış senkron bir fonksiyon geçirin veya doğrudan `spawn_blocking`'e
bir `move` kapanımı geçirin. Yakalanan değerler ve sonuç `Send` uygulamalıdır.
Örneğin `input`, `n` değeri `74` olan bir `Send` kaydına sahipse,
`spawn_blocking(move || { input.n + 3 })` sonucu `Result.Ok(77)` ile
tamamlanan bir tutamaç üretir. Çağıranın yerel değişkenine bir referans
yakalamak aktarım kontrolünden geçemez.

`Future` uygulaması birleştirme sonucunu ekler: `T` türü
`Result<Value, WorkError>` olan bir görev için `Output` türü
`Result<Result<Value, WorkError>, JoinError>` olur. Bir uygulama hatası ve
bir birleştirme hatası farklı katmanlarda yer alır; `Cancelled` ve
`Panicked` yük taşımaz.

**Bilinen sınırlama:** `spawn` anahtar sözcüğünün ayrıca görev gövdesinin
sonucunu doğrudan üreten bir derleyici görev-tutamacı yolu da vardır.
Kütüphane kaydının yöntemleri ve `Future.Output` türü her anahtar sözcük
tutamacı için varsayılmamalı veya bir ek açıklama (annotation) eklenerek
elde edilmemelidir. Tutamaçları bir koleksiyonda veya genel bir sarmalayıcıda
saklamadan önce
[görev tamamlanma sözleşmeleri](/tr/docs/cookbook/async-basics#task-results-and-join-errors)
bölümüne bakın.

### `JoinSet<T>` — dinamik görev koleksiyonu {#joinset-dynamic-task-collection}

`JoinSet` türünü `core.async.task` modülünden açıkça içe aktarın (`core.async` kökü bunu yeniden dışa aktarmaz):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` doğrudan future'dır — `Output = Result<T, JoinError>`
// ile `implement<T> Future for JoinSet<T>`. Onu beklemek tamamlanan İLK
// görevi verir ve bu görevi kümeden kaldırır; bu nedenle döngü
// koşulu boşluk kontrolüdür. `join_next` yoktur.
// Ayrıca `len()`, `cancel_all()` ve `detach_all()` yöntemlerini de sunar.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // yük yok
    }
}
```

---

## Kanallar {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Her uç nokta afindir (affine). Bir göndericiyi bir kayda taşımak o
göndericiyi kayda aktarır. İki sahibin göndermesi gerektiğinde `tx.clone()`
çağırın. Bir göndericiyi bırakmak eşlerini bağlı tutar. Son gönderici
bırakıldıktan sonra alıcı kuyruktaki iletileri boşaltabilir, ardından
`try_recv()` sonucu `TryRecvError.Disconnected` bildirir. Alıcıyı bırakmak,
`try_send(value)` çağrısının gönderilmemiş değeri
`TrySendError.Disconnected(value)` içinde döndürmesine neden olur.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // sınırsız (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // `core.async.channel` içinde takma ad
bounded_channel<T>(cap)                                 // `core.async.channel` içinde takma ad

// Senkron API
tx.send(value)  -> Result<(), SendError<T>>               // sınırlı kanal doluysa (futex ile) bloklar
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // son tarihli

// Asenkron API — waker tabanlı geri basınç ile beklenebilir
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; kapanınca tamamlanır

// İnceleme
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Alıcı (ayrıca Future<Output = Maybe<T>> ve AsyncIterator<Item = T> uygular)
rx.recv() -> Maybe<T>                                     // senkron engelleyici
rx.recv_fut() -> RecvFut<T>                               // açık asenkron Future
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // tek kilitte buf içine toplu boşaltma
rx.recv_batch(max) -> List<T>                             // List<T> döndüren toplu boşaltma
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver, Stream<Item = T> uygular — `for await msg in rx { ... }`
// ve tüm StreamExt birleştiricileriyle (map, filter, take, vb.) çalışır.
```

### Asenkron geri basınç (backpressure) {#async-backpressure}

Gönderen uç nokta klonlanabilir. Alan uç noktanın tek bir sahibi vardır
ve taşınabilir. Sınırlı bir kanal, yeri olduğunda `send_async(value)`
çağrısını hemen kabul eder. Hazır bir gönderim, uyandırıcısını (waker)
klonlamadan tamamlanır. Kuyruk dolduğunda yoklama, göndericinin uyandırıcısını
kaydeder. Kayıt sırasında yer açılırsa veya alıcı kapanırsa, gönderici başka
bir yoklama planlar. Bir iletinin alınması, bekleyen göndericileri yeniden
denemeleri için uyandırır. Bekleyen bir gönderimi bırakmak kaydını siler.

`rx.recv_fut()` için yapılan her çağrı kendi uyandırma kaydına sahip bir
future oluşturur. Aynı uç nokta üzerinde birden fazla alma future'ı
bekleyebilir. Birini bırakmak onun beklemesini iptal eder ve diğer
okuyucuları kayıtlı bırakır. Bekleyen bir almayı tekrar yoklamak uyandırıcısını
değiştirir. Tampondaki bir ileti bir kez teslim edilir ve kapalı, boşaltılmış
bir kanal `Maybe.None` döndürür. Her iki hazır yol da uyandırıcıyı klonlamayı
atlar.

Alıcıyı kapatmak bekleyen gönderimleri uyandırır. Bir sonraki yoklama,
özgün gönderilmemiş değerle birlikte `Result.Err(SendError(value))` döndürür.
İletide saklanan bir referans, işaret edilenin (referent) yaşam süresini
korur. Kuyrukta zaten bulunan iletiler alıcı için erişilebilir kalır.
Senkron bir `send(value)`, bir işletim sistemi bekleme sözcüğü (wait word)
kullanarak aynı kapasite koşulunda bekler.

### İptal entegrasyonu {#cancellation-integration}

Her iki asenkron varyant da `*_cancellable` aracılığıyla bir
`&CancellationToken` parametresi kabul eder — belirteç tetiklendiğinde
future hemen `Err(CancellationError)` veya
`Err(CancellableSendError.Cancelled(..))` ile çözümlenir, uyandırıcısının
kaydını siler ve denetimi geri verir. Desen:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // kanal kapandı
        Err(_)      => return,   // kapatma tetiklendi
    },
    _ = idle_timeout.await => return,
}
```

### Tek seferlik — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Her uç noktanın tek bir sahibi vardır. `oneshot<T>()`, yayım (`OneshotSender.send`),
gönderici bırakma kapanışı (`Drop for OneshotSender<T>`), alıcı yoklaması
(`Future for OneshotReceiver<T>`) ve alıcı bırakma (`Drop for OneshotReceiver<T>`)
işlemlerini tek bir durum kilidi altında eşzamanlar; böylece eşzamanlı
çağıranlar, gönderici yayımlarken sahte bir `RecvError` gözlemleyemez ve
gönderilen bir değer en fazla bir kez tüketilir. Gönderilmemiş bir göndericiyi
bırakmak, bekleyen bir alıcıyı `Err(RecvError)` ile uyandırır. Alıcı zaten
bırakılmışsa `send(value)` gönderilmemiş değeri `Err(value)` içinde döndürür.
`OneshotReceiver`'ı bırakmak hem bekleyen herhangi bir uyandırıcıyı hem de
tüketilmemiş herhangi bir gönderilen değeri hemen serbest bırakır ve tüm
uyandırıcı geri çağırımları ile yük veya uyandırıcı bırakma işlemleri muteks
koruması dışında yürütülür.

### Yayın (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Gönderici
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // dinleyici sayısını döndürür
tx.clone() -> BroadcastSender<T>                           // çoklu üretici
tx.subscribe() -> BroadcastReceiver<T>                     // şimdiden başlayan yeni alıcı
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Alıcı — Future VE Stream uygular
rx.recv() -> BroadcastRecv<T>                              // beklenebilir future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Gecikme politikaları — `LagPolicy` {#lag-policies-lagpolicy}

Bir alıcı, halka okunmamış bir iletinin üzerine yazdıktan sonra bir sonraki
yoklamasında veya `try_recv()` çağrısında gecikme politikasını uygular.

| Varyant | Anlambilim |
|---|---|
| `LagTolerant` (varsayılan) | `BroadcastRecvError.Lagged(n)` döndür; erişilebilir en eski iletiye ilerle. |
| `DropOldest` | Sessizce ilerle; hiçbir zaman `Lagged` döndürme. Göndericiler hiçbir zaman bloklanmaz. |
| `DropSlowReceiver` | O aboneliği kapat ve etkin alıcı sayısını bir kez azalt. Sonraki almalar `Closed` döndürür. |

Her uç nokta afindir (affine). Onu yeni bir bağlamaya atamak tutamacı
aktarır. İkinci bir üretici için `tx.clone()` ve kendi imlecine sahip bir
alıcı için `tx.subscribe()` çağırın. Yeni bir alıcı geçerli yayım konumundan
başlar.

Her alma işlemi yayımlanan değerin türlenmiş bir kopyasını alır. `Text`
okuyucuları kendi metinlerine sahip olur ve `Shared<T>` kopyaları aynı
ayırmayı (allocation) korur. Afin bir nesneye erişimi dağıtmak (fan out) için
ona bir `Shared<T>` tutamacı yayımlayın. Bir yayın kanalından sarmalanmamış
afin bir değer okumak sahiplik kontrolünden geçemez.

`BroadcastReceiver<T>` hem `Future<Output = Result<T, BroadcastRecvError>>`
(doğrudan `.await`) hem de `Stream<Item = Result<T, BroadcastRecvError>>`
(for-await döngüleri ve birleştiriciler) protokollerini uygular. Son
göndericiyi bırakmak kanalı kapatır ve bekleyen alıcıları uyandırır. Her
alıcı, `Closed` gözlemlemeden önce kalan değerlerini boşaltabilir.
Uyandırıcılar, kanal yayım ve kayıt kilitlerini serbest bıraktıktan sonra
çalışır.

---

## Akışlar {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
};
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` sonraki öğe için bir future oluşturur. Bekleyen
bir yoklamadan sonra future'ı bırakmak, akış üzerindeki ödünç almasını
serbest bırakır. Yeni bir future aynı akışı yoklamaya devam edebilir.

### Üreticiler {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // I: Iterator gerektirir
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // sonsuz (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // hafif akış yer tutucusu; zamanlı aralıklar için core.async.interval.interval(Duration) kullanın
```

`once_future(fut)`, `Pending` sonrasında aynı future'ı yoklamayı sürdürür.
Tamamlandığında bir öğe üretir. Sonraki yoklamalar akışın sonunu döndürür.
Sağlanan future, akış bırakılana kadar canlı kalır.

`stream_repeat_n(item, n)`, ilk `n - 1` öğe için `clone()` çağırır ve son
yoklamada saklanan değeri dışarı taşır. Pozitif olmayan bir sayı, kesin
boyut ipucu sıfır olan boş bir akış verir.

`stream_unfold(initial, step)`, `step` fonksiyonunu geçerli durumla çağırır
ve döndürdüğü future'ı yoklar. `Maybe.Some((item, next_state))` öğeyi
üretir ve sonraki durumu kaydeder. Her imleç `Pending` boyunca kendi adımını
korur. Bir imleci bırakmak bekleyen adımını da bırakır. Bir adım
`Maybe.None` döndürdüğünde, sonraki yoklamalar üreticiyi tekrar çağırmadan
tükenmeyi bildirir.

### Bağdaştırıcılar (yeni akışlar döndürür) {#adapters-return-new-streams}

`first.chain(second)` aynı öğe türüne sahip iki akış türünü kabul eder. İlk
akış `Pending` döndürdüğünde ikinci akış boşta kalır. Bu noktada
bağdaştırıcıyı bırakmak her iki imleci de serbest bırakır. İlk akış tükenme
bildirdiğinde bağdaştırıcı onu bırakır ve aynı çağrıda ikinciyi yoklar.

Gözetilebilir (peekable) bir akış, `poll_next` onu çağıranına aktarana kadar
hazır bir öğeyi tutar. `peek` için yapılan yinelenen çağrılar aynı öğeyi
ödünç alır. İmleci bırakmak tampondaki bir öğeyi serbest bırakır. İmleç
ayrıca akış sonunu da önbelleğe alır. `Pending` sonrasında bir sonraki
`peek` kaynağı tekrar yoklar.

`then(make)` bir seferde bir eşlenmiş future'ı yoklar. O future `Pending`
döndürürse, bir sonraki yoklama başka bir kaynak öğesi istemeden önce onu
sürdürür. Bağdaştırıcıyı bırakmak bekleyen future'ını serbest bırakır.

Bekleyen bir kaynak atlama sayısını değiştirmez. `3`, `5`, `7`, `9`
girdisinde `skip(2)`, `7` ve `9` üretir. Bir öğenin `6`'nın altında olup
olmadığını sınayan bir `skip_while` yüklemi `3`, `5` ve `7`'yi inceler. `7`
ve `9` üretir ve üç yüklem çağrısından sonra biter.

`intersperse(separator)` bitişik öğeler arasında ayırıcının bir klonunu
üretir. `2` üreten, duraklayan, ardından `3` ve `5` üreten bir kaynak için
ayırıcı olarak `0` kullanmak `2, 0, 3, 0, 5` üretir. Bir ayırıcı ürettikten
sonra bağdaştırıcı, çağıran tekrar yoklayana veya imleci bırakana kadar
sonraki öğeyi tutar.

`fuse()` ilk akış sonunda kaynağını bırakır. Sonraki yoklamalar hemen
`Poll.Ready(Maybe.None)` döndürür. Kaynağı beklerken imleci bırakmak
kaynağı da serbest bırakır.

`filter`, `take_while`, `find`, `any` ve `all` her erişilebilir öğeyi
yükleme paylaşılan referansla geçirir. Bekleyen bir kaynak yükleme
dokunmaz. `41`, `6` ve `8` akışında bir çift sayı yüklemi `filter`'ın
sırasıyla `6` ve `8` üretmesini sağlar. Aynı girdide `find` iki öğeyi
inceledikten sonra `6` döndürür. `take_while` `41`'de durur ve sonraki
yoklamalar yükleme dokunmaz.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` her dış öğe için `into_stream()` çağrısını bir kez yapar. İç
imleci `Pending` boyunca korur ve dış akışı ilerletmeden önce onu
tamamlanana kadar yoklar. Bağdaştırıcıyı bırakmak etkin iç imlecini de
bırakır. `flat_map(f)` her dış öğeye `f` uygular, sonucunu bir akışa
dönüştürür ve bu imleci `Pending` boyunca korur.

`inspect` her hazır öğeyi gözlemler ve ardından onu değiştirmeden üretir.
`2`, `3` ve `5` girdileriyle `10`'dan başlayan, her öğeyi ekleyen ve
`Maybe.Some(total)` döndüren bir `scan` geri çağırımı `12`, `15` ve `20`
üretir. Bekleyen bir kaynak yoklaması her iki geri çağırımı da boşta
bırakır.

`buffered(capacity)` en fazla `capacity` öğe önceden okur ve bunları
kaynak sırasıyla üretir. Kapasite pozitif olmalıdır. Kaynak `Pending`
döndürse bile bağdaştırıcı tampondaki bir öğeyi yine de üretebilir. Akışın
sonunu bildirmeden önce tamponu boşaltır.

`StreamExt` üzerinde `buffer_unordered` veya `timeout_each` yöntemi yoktur.
Öğe başına bir son tarih için her future'ı bir zaman aşımı (timeout) içine
sarın.

### Tüketiciler (sonlandırıcı) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` çağrısı, `Output` türü `Maybe<Self.Item>` olan
bir `StreamNext<Self>` future'ı döndürür (`StreamExt` üzerinde `try_next`
yöntemi yoktur; hata döndürebilen akışlar için `Maybe.Some` içinde dönen
`Result<T, E>` değerini eşleyin).

`for_each_concurrent(limit, f)`, her öğe için `f`'yi çağıran ve ortaya
çıkan future'ları yoklayan bir future döndürür. Her biri `()` döndürmelidir.
Tamamlanmamış future sayısını sınırlamak için pozitif bir `n` ile
`Maybe.Some(n)` kullanın. `Maybe.None` bu sayıyı sınırsız bırakır.

Kaynak `Pending` döndürürse, hiçbir alt future çalışmıyor olsa bile tüketici
beklemede kalır. Kaynak sona erdiğinde ve tüm alt future'lar bittiğinde
tamamlanır. Bazı geri çağırımlarla derleyici `StreamForEachConcurrent.poll`
üzerindeki yinelenen çağrıları `E312` ile reddedebilir. Yoklama mantığı
`core/async/stream.vr` içindedir.

### Örnek {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## Üreteçler (Generators) {#generators}

`core.async.generator` içindeki yapıcılar isteğe bağlı olarak öğeler üretir. Tüm
senkron üreteç türleri (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>` ve
`SuccessorGenerator<T, F>`) hem `Iterator` hem de `IntoIterator` uygular;
böylece doğrudan `for` döngülerinde sürülebilirler.
`Generator.from_fn` veya `generator_from_fn`'e geçirilen senkron bir geri
çağırım her `Maybe.Some(item)` değerini üretir. İlk `Maybe.None` geri
çağırımı ve yakalamalarını serbest bırakır. `AsyncGenerator.from_fn`,
`fn(&mut Context) -> Poll<Maybe<T>>` imzasına sahip bir yoklama geri
çağırımı kabul eder. Her yoklamada çağıranın bağlamını alır. `Pending` geri
çağırımı canlı tutar ve `Ready(None)` akışı sonlandırır. `close()` etkin bir
geri çağırımı erken serbest bırakır. Sonraki yoklamalar tükenmeyi bildirir.

| Yapıcı | Dizi |
| --- | --- |
| `generator_range(start, end)` | `start`'tan dışlayıcı `end`'e kadar tam sayılar. Boş veya azalan bir aralık öğe üretmez. |
| `generator_repeat(value)` | `close()` onu serbest bırakana kadar tohumun klonları. |
| `generator_successors(first, step)` | Önce tohum, ardından `step`'in ardışık sonuçları. Öğe `Copy` uygular ve geri çağırım onu değerle alır. |
| `generator_unfold(initial, step)` | Her çağrı durumun sahipliğini alır ve `(item, next_state)` döndürür. Bu, afin durumu kabul eder. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` 15 döndürür. Bir `for` döngüsü, geri çağırım taşıyan
bir yineleyiciyi birden fazla öğe boyunca sürebilir. Geri çağırım taşıyan
aynı yerel değişken üzerindeki iki ayrı `next()` ifadesi, yakalaması olmayan
adlandırılmış bir fonksiyon için bile yaşam süresi denetimi sırasında
reddedilebilir.

Bir aralık üreteciyle `filter` ve `map` zincirlemek yöntem arama sırasında
başarısız olabilir. Bir `take` bağdaştırıcısını bir listeye toplamak
(`collect`), yorumlayıcı `FromIterator` çözümlerken başarısız olabilir.

### Üreteç fonksiyon sözdizimi {#generator-function-syntax}

`fn*` ile bildirilen üreteç fonksiyonları askıya alınmış bir dil çerçevesi
kullanır. Bayt kodu yorumlayıcısı,
`fn* numbers(seed: Int) -> Int { yield seed; }` gibi bir fonksiyonun ilk
devam ettirmesini `incompatible owned parameter calling conventions` hatasıyla
reddedebilir. Yukarıdaki geri çağırım yapıcıları sıradan yineleyici ve akış
yöntemleri üzerinden çalışır.
[Üreteç sözdizimi ve örnekler](/tr/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — senkron üreteç; `Iterator<Item=T>` döndürür.
- `async fn* name(...) -> T` — asenkron üreteç; `AsyncIterator<Item=T>` (bir `Stream<T>`) döndürür.

Bir üreteç içinde:

```verum
yield value;                // yayınla
// `return` (değersiz) üreteci sonlandırır
```

Asenkron üreteçler `.await` destekler:

```verum
// `Http.get_streaming` ve `body.next_chunk()` mevcut değildir —
// `Response` gövdesini bir `List<Byte>` alanı olarak tutar ve onu
// elinizde tuttuğunuz anda yanıt tamamen alınmış olur. Bir üretecin
// kullanabileceği `.await`, isteğin kendisidir.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — yapısal eşzamanlılık {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // alan adı yüzey sözdizimiyle eşleşir
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // tek görev hatası
    | Multiple(List<Heap<Error>>)            // WaitAll birden fazla hata topladı
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Oluşturucu
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // new için takma ad
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Kapsamlı standart kütüphane fonksiyonları:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` geri çağırıma bir `Shared<Nursery>` geçirir. Etkin çalışma
zamanına bir alt görev göndermek için `scope.get().try_spawn(future)`
çağırın. Future ve çıktısı `Send` koşulunu sağlamalıdır. Başarılı bir
çağrı, sonucu beklemek veya `abort()` ile iptal istemek için bir
`TaskHandle<T>` döndürür. Bu tutamacı bırakmak alt görevden nursery'yi
sorumlu tutmaya devam eder.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Tutamacın tüm kopyaları aynı kabul durumunu gözlemler. Normal kapsam
tamamlanmasından sonra `try_spawn` çağrısı `NurseryError.Closed` döndürür.
İptal `NurseryError.Cancelled` döndürür. Yapılandırılmış bir eşzamanlılık
sınırına ulaşmak `NurseryError.TaskLimitExceeded { limit, attempted }`
döndürür. `spawn` kolaylık yöntemi bu başarısızlıklarda panik verir.

### Sözlüksel bir nursery üzerinde son tarih {#a-deadline-on-a-lexical-nursery}

Yorumlayıcıda bu fonksiyon 504 döndürür. Uyuyan görev bir sonraki askıya
alma noktasında kesilir ve nursery dönmeden önce onu bekler. Bütçe tam
sayı milisaniye kullanır. Engelleyici bir işlem beklemeyi uzatabilir.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Garantiler {#guarantees}

- Kapsamlı fonksiyonlar, kabul edilen her üretici bitene, başarısız olana
  veya iptali onaylayana kadar bekler. Doğrudan sahip olunan bir `Nursery`'yi
  bırakmak kalan alt görevleri için iptal ister.
- `spawned_count()` kabulleri sayar. `pending_count()` ve `completed_count()`
  sonuç tüketiminden bağımsız olarak üretici emekliliğini yansıtır.
- `CancelAll` gözlemlenen ilk hatada kardeş görevlerin iptalini ister.
  `WaitAll` tüm hataları toplar. `FailFast` gözlemlenen ilk hatayı korur,
  ardından dönmeden önce kalan alt görevleri iptal eder ve boşaltır.
- Bir zaman aşımı, bekleyen ve tamamlanan sayıları kaydeder ve iptali
  başlatır. Kapsamlı fonksiyonlar ardından kalan üreticilerin emekli
  olmasını bekler.
- Başlatılan görevler bağlam yığınını devralır.

---

## İptal {#cancellation}

İşbirlikçi iptal `core.async.cancellation` tarafından uygulanır. İptal
edilen bir görev, bir *iptal noktasına* — iptal farkındalığına sahip bir
future üzerinde bir `.await`, açık bir `throw_if_cancelled` kontrolü veya
bir `CancelScope` çıkışı — ulaşana kadar çalışmaya devam eder.

### Çekirdek türler {#core-types}

```verum
// İptal bayrağı için kaynak.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // statik yapıcı; ebeveynden yayılan alt kaynak
  .token()     -> CancellationToken                  // gözlemci tutamacı (klonlaması ucuz)
  .cancel()                                          // varsayılan CancelReason.Cancelled ile
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Paylaşılan bayrağı gözlemlemek veya iptal etmek için tutamaç.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // senkron geri çağırım; RAII-kayıt silme
  .child_source() -> CancellationTokenSource          // yayılım ağacı
  .combine(&[t1, t2, ...]) -> CancellationToken       // herhangi biri toplama (statik fn)
  .with_timeout(Duration) -> CancellationToken        // otomatik iptal (statik fn)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // nöbetçi; hiçbir zaman tetiklenmez
```

`CancellationTokenSource.token()` sahip olunan bir gözlemci döndürür. Onu
kaynağıyla birlikte döndürebilir veya kaynak kapsam dışına çıktıktan sonra
tutabilirsiniz. `core.net.shutdown.GracefulShutdown.token()` (`core.async.cancellation`
değil, [`core.net`](/tr/docs/stdlib/net) içinde) tarafından döndürülen
belirteç de denetleyiciyi ödünç almadan bayrağı paylaşır.

### Paylaşılan durum — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag`, bir iptal grubundaki her `CancellationToken`,
`CancellationTokenSource` ve `CancelScope` arasında `Shared<CancellationFlag>`
aracılığıyla paylaşılan herkese açık atomik durum kaydıdır:

| Yöntem | İmza | Davranış |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Boş bekleyen, geri çağırım ve zayıf-alt kayıt defterleriyle etkin (iptal edilmemiş) bir bayrak oluşturur. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | İptal durum sözcüğüne karşı kilitsiz `Acquire` denetimi. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Kazanan iptal nedeninin bir klonunu veya etkinken `Maybe.None` döndürür. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Etkin durumdan iptal edilmiş duruma bir kez geçiş yapar; bekleyenleri, senkron geri çağırımları ve zayıf alt bayrakları kilitleri dışında boşaltır ve yalnızca kazanan çağıran için `true` döndürür. |

`CancellationToken`, `Clone` uygular. Özgün olan ve kopyaları, bir belirteç
`Maybe<CancellationToken>` içinde kopyalandığında bile tek bir iptal
bayrağını paylaşır. Bu tutamaçlardan herhangi biri üzerinde `cancel()`
çağırmak tümü için `is_cancelled()` değerini doğru yapar. Ayrı bir
`CancellationToken.new()` kendi bayrağına sahiptir.

### Yapılandırılmış nedenler {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason`, `Clone`, `Display`, `Debug`, `PartialEq` ve `Eq`
protokollerini uygular ve `message(&self) -> Maybe<&Text>` ile
`is_timeout(&self) -> Bool` yöntemlerini sunar.
İptal edilmiş bir ebeveynin alt görevleri, ebeveynin kendi nedenini değil
`ParentCancelled` görür. Bu, yapısal izlenebilirliği açık hale getirir.

### Beklenebilir (awaitable) entegrasyon {#awaitable-integration}

`token.cancelled()`, belirtecin `CancelReason` değeriyle tamamlanan bir
`CancelledFuture` döndürür. `select` ile birleştirin:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Eşdeğer bir uyandırıcıyla tekrarlanan bekleyen yoklamalar tek bir kaydı
korur. Veri adresi veya bir uyandırma geri çağırımı değiştiğinde bir sonraki
yoklama önceki uyandırıcıyı değiştirir. Belirteci iptal etmek geçerli
uyandırıcıyı bir kez uyandırır. Bekleyen future'ı bırakmak kaydını siler.

### Senkron geri çağırım köprüsü — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... işi yap ...
// `reg`'in bırakılması, iptal tetiklenmeden ÖNCE kaydı siler. İptal
// zaten gerçekleşmişse, geri çağırım `register()` içinde senkron olarak çalışmıştır.
```

### Kapsamlı iptal — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... iş ...
// `scope`'un bırakılması `token`'ı iptal eder (`scope.dismiss()` çağrılmamışsa).
```

Kapsam varyantları:

```verum
CancelScope.new()                              // bırakmada otomatik iptal
CancelScope.linked_to(&parent_token)           // alt kaynak deseni
CancelScope.with_timeout(Duration)             // otomatik iptal + zaman aşımı
scope.dismiss()                                // bırakmada iptalden vazgeçme
scope.cancel()                                 // açık
```

### Yayılım kuralları (normatif) {#propagation-rules-normative}

1. **Ebeveyn → alt görev**: `source.cancel()`, `child_source()` /
   `linked_to()` aracılığıyla bağlanan her belirtece yayılır. Alt görevler
   `CancelReason.ParentCancelled` ile tetiklenir.
2. **Birleştirme**: `CancellationToken.combine(&inputs)` ile oluşturulan
   belirteçler, girdilerden herhangi biri tetiklendiğinde tetiklenir.
3. **Eşgüçlü (Idempotent)**: bir iptalden sonra `cancel_with()` için
   yapılan sonraki çağrılar etkisizdir; ilk çağrının nedeni kazanır.
4. **Kayıtlı geri çağırımlar ve uyandırıcılar** kilit altında boşaltılır,
   ardından kilit tutulmadan çağrılır (yeniden giriş yok).
5. **Bırakılan kayıtlar / future'lar** otomatik olarak kaydını siler.

## Asenkron sinyal aboneliği — `core.signal` {#async-signal-subscription-core-signal}

Linux ve macOS üzerinde `ctrl_c()`, `terminate()` ve `hup()` sırasıyla
SIGINT, SIGTERM ve SIGHUP bekler. Üçü de `Result<(), SignalStreamError>`
döndürür. Birden fazla kapatma sinyalini işleyen servisler, yeniden
yükleme veya çıkış kararı vermek için döndürülen sinyali kullanabilir.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Yinelenen bildirimler için `signal_stream(&signals)?`,
`Result<Signal, SignalStreamError>` türünde bir `AsyncIterator` oluşturur.
Her abone bir teslimatı bağımsız olarak gözlemleyebilir ve aynı sinyalin
gelişleri birleşebilir (coalesce). Bkz.
[sinyal aboneliği referansı](./signal.md).

## Zamanlayıcılar {#timers}

Monotonik asenkron zamanlayıcılar `core.async.timer` içinde, periyodik aralık
türleri ise `core.async.interval` içinde (ayrıca `core.async.timer` içindeki
`TimerInterval` ile birlikte) yer alır.

### Uyku, gecikme ve zaman aşımı (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

**`delay` ve `timeout` işlevlerinin ilk parametre olarak `duration` ve ikinci
parametre olarak `future` aldığına** dikkat edin:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### `Debounce` ve `Throttle` durum yapıları (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` ve `Throttle` durumlu hız denetimi yapılarıdır (tek bir future'ı
saran serbest işlevler değildir):

| Tür | Yapıcılar ve yöntemler | Anlambilim |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Her `trigger()` son süreyi `delay` kadar ileri iter; `settled().await`, daha yeni bir tetikleme olmadan `delay` süresi geçtiğinde tamamlanır. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Her `interval` başına en fazla bir işleme izin verir; ilk çağrı hemen başarılı olur, sonraki çağrılar `last_allowed + interval` anına kadar bekler. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // ilk çağrıda hemen çalışır
    limiter.acquire().await;   // önceki çağrıdan 100 ms sonrasına kadar bekler
}
```

### Aralık türleri karşılaştırması {#interval-types-comparison}

Farklı yürütme modelleri için `core.async` genelinde dört aralık türü bulunur
— engelleyici bir döngü, asenkron `.tick().await` veya birleştirilebilir bir
`Stream` isteyip istemediğinize göre uygun olanı seçin:

| Tür / Üretici | Modül | API biçimi | Davranış |
|---|---|---|---|
| `Interval` | `core.async.interval` | Engelleyici `tick(&mut self) -> Int` | **Çağıran iş parçacığını** `Time.sleep` ile uyutur; geçen periyot sayısını döndürür (normalde `1`, tikler kaçırıldıysa `> 1`) ve kayma olmadan yakalar. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Her `period` aralığında `()` üreten engellemesiz akış (negatif periyotlar `0`'a sabitlenir); `StreamExt` birleştiricileriyle birleşir. |
| `TimerInterval` | `core.async.timer` | Asenkron `tick(&mut self).await -> Instant` | `sleep_until` kullanarak her tikin zamanlanmış monotonik `Instant` değerini döndüren asenkron yöntem. Yapıcılar: `TimerInterval.new(period)` ve `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | `poll_next` yöntemi şu anda hemen `Poll.Ready(Maybe.Some(()))` döndüren hafif tamsayı-milisaniye akış yer tutucusu; gerçek zamanlı aralıklar için `core.async.interval.interval(Duration)` veya `TimerInterval` tercih edin. |

### Periyodik aralıklar (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Engelleyici iş parçacığı tikleyicisi (geçen tik sayısını döndürür)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Asenkron yöntem tikleyicisi (zamanlanmış Instant döndürür)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Akış tabanlı tikleyici (StreamExt ile birleşir)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Tür | Yapıcılar ve yöntemler |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Çalışma zamanı ve yürütücü {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` ayrıca `SelectTimeoutError`'ı `TimeoutError` olarak adlandırır)
// ExecutionEnv, `core.async.executor` içinde değil `core.runtime.env` (`core.runtime`) içinde yer alır.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // son tarihli varyant yoktur
```

Çalışan bir `AsyncRuntime` içinde bir `Future` üzerindeki `.await` ona
bir uyandırıcı verir. Bu future beklerken çalışma zamanı kuyruktaki
görevlere ve zamanı gelen zamanlayıcılara hizmet verir. Bir görev, kardeş
bir görevin `JoinHandle` değerini başlattıktan hemen sonra bekleyebilir.
Kayıtlı bir çalışma zamanı dışında, tek başına bir future'ı beklemek
işbirlikçi bırakmalardan (yield) sonra onu yoklamaya devam eder.

### Genel yardımcılar {#global-helpers}

```verum
block_on(future) -> Output                 // noop_context() ile tek başına yoklama döngüsü; AsyncRuntime içine girmez
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

`!Send` future'lar için tek iş parçacıklı yürütücü:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` HİÇBİR future almaz ve
// sürdüğü görev sayısını döndürür. Önce her şeyi başlatın, sonra sürün.
// `run_until` yoktur.
let completed = exec.run_until_complete();
```

:::warning

**Bilinen sınırlama:** Yukarıdaki dizi sürülecek bir görev olur olmaz
panik verir.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Her çağrı tek başına sorunsuzdur — `new()`, tek bir `spawn_local` ve boş
bir yürütücü üzerinde `run_until_complete` çağrılarının hepsi döner. Panik
için gerçekten sürülen başlatılmış bir görev gerekir; dolayısıyla bunun
gerisinde duran bir yoklama API'yi sağlıklı olarak bildirir. `block_on` da
farklı bir şekilde başarısız olur:
`method 'poll' not found on receiver of runtime kind Int`.

**Bir future'ı `spawn` ve `.await` ile sürme:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` bir tutamaç döndürür ve tutamacı beklemek (`.await`) görevi
tamamlanana kadar sürer — bekleme senkron bir `fn main` içinden çalışır.
Asenkron görevleri sürmek için desteklenen giriş noktası budur.

:::

---

## Başlatma (Spawn) yapılandırması {#spawn-configuration}

`core.async.spawn_config.spawn_with_config`, etkin çalışma zamanına bir
future gönderir ve çıktısı için bir `JoinHandle` döndürür. Hem future hem
de çıktısı `Send` uygulamalıdır. Zamanlama, etkin çalışma zamanının
varsayılanlarını kullanır. Öncelik, yalıtım, kurtarma, yeniden başlatma,
zaman aşımı ve ad ayarlarının bu fonksiyon üzerinden hiçbir zamanlama
etkisi yoktur.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Yeniden deneme ve devre kesici {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)`, `Result<T, Text>`
döndüren senkron bir işlemi çağırır. Her başarısızlıktan sonra temel
gecikmenin başarısız deneme sayısıyla çarpımı kadar bekler. İlk başarılı
sonucu veya son hatayı döndürür. Boş bir deneme bütçesi hemen hata döndürür.

`execute_with_retry_config(f, config)` üstel geri çekilme (exponential
backoff) uygular. `RetryConfig.new` toplam deneme sayısını, milisaniye
cinsinden başlangıç gecikmesini, milisaniye cinsinden azami gecikmeyi ve
tam sayı büyüme çarpanını alır. Azami sınır ilki dahil her gecikme için
geçerlidir. Varsayılan olarak 100 ms başlangıç gecikmesi, 2 çarpanı ve 5 sn
üst sınırı ile üç denemeye izin verir.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Devre kesici {#circuit-breaker}

`CircuitBreakerConfig.new`, devreyi açan ardışık başarısızlık sayısını,
milisaniye cinsinden soğuma süresini ve kurtarma sırasındaki azami deneme
çağrısı sayısını kabul eder. Her üç değer de negatif olmamalıdır. Sıfır
başarısızlık eşiği devreyi ilk başarısızlıkta açar. Sıfır deneme sınırı,
açık bir devrenin kurtarma çağrılarını kabul etmesini engeller.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Soğuma süresinden sonra her başarılı `is_call_allowed()` kontrolü bir
deneme ayırır. Deneme sınırına ulaşıldığında sonraki kontroller `false`
döndürür. Başarılı bir deneme devreyi kapatır. Başarısız bir deneme başka
bir soğuma süresi başlatır. Devre zaten açıkken bildirilen bir başarı
devreyi açık bırakır.

---

## Paralel yardımcılar {#parallel-helpers}

Yardımcılar bir listeyi girdi sırasıyla tüketir. `parallel_map` her girdi
için bir değer döndürür, `parallel_filter_map` her `Some` yükünü korur ve
`parallel_for_each` her öğe için ziyaretçisini bir kez çağırır. Bir
eşleyici sahip olunan bir değer veya yeterince uzun yaşayan harici bir
argümana referans döndürebilir. Yorumlayıcı, değerle `Shared<AtomicInt>`
yakalayan bir ziyaretçiyi destekler. Yakalanan bir yığın (stack)
değişkenini değiştiren bir ziyaretçiyi reddeder.

`parallel_reduce` bir sol katlama (left fold) gerçekleştirir ve boş bir
liste için `Maybe.None` döndürür. Bu dört yardımcı, sıfır dahil her çalışan
sayısı için girdilerini sıralı olarak işler.

`parallel_scan_exclusive` (`core.async.parallel` içinden içe aktarılır) birleşmeli (associative) bir işlem ve bir
başlangıç değeri alır. İlk çıktısı başlangıç değeridir ve sonraki her
çıktı önceki girdileri içerir. Boş bir liste boş bir liste üretir. Boş
olmayan bir uzunluk ikinin kuvveti olmalıdır. Diğer uzunluklar panik verir.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Düşük seviyeli yerleşikler (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // core.intrinsics.runtime.async_ops üzerinden yeniden dışa aktarılır
```

`ExecutorHandle.current()`, `core.sys.common.ctx_get(0_u8)` aracılığıyla
iş parçacığına yerel bağlam yuvası `0`'ı (`SLOT_RUNTIME = 0`) okur; iş
parçacığında bir `AsyncRuntime` etkinse `Maybe.Some(ExecutorHandle { handle: ptr as Int })`,
aksi halde `Maybe.None` döndürür.
`ExecutorHandle.in_async_context()` ise `ExecutorHandle.current().is_some()` döndürür.

`future_poll_sync` bir `Future`'ı bir kez yoklar. Tamamlandığında
`Maybe.Some(output)` ve beklerken `Maybe.None` döndürür. Future, uyandırıcıyı
çağıranın `Context` nesnesinden alır. Elle bir yoklama döngüsü için
uyandırıcıyı canlı tutun ve her yoklama için ondan bir bağlam oluşturun.
Ödünç alınmış bir çıktı kaynağının yaşam süresini izler. `yield_now()`,
ilk yoklamasında `cx.waker().wake_by_ref()` çağıran ve `Poll.Pending`
döndüren, ardından bir sonraki yoklamada `Poll.Ready(())` döndüren bir
`IntrinsicsYieldNow` future'ı döndürür.

---

## `Waker` ve `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| İşlem | İmza / Davranış |
|---|---|
| `noop_waker()` | `-> Waker` — işlem yapmayan (no-op) bir uyandırıcı oluşturur |
| `noop_context()` | `-> Context` — işlem yapmayan bir uyandırıcıyla desteklenen bir yoklama bağlamı oluşturur |
| `Context.from_waker(waker: &Waker)` | `-> Context` — yoklama için ödünç alınmış bir uyandırıcıyı sarar |
| `cx.waker()` | `-> &Waker` — `Context` içindeki uyandırıcıyı ödünç alır |
| `waker.wake()` | uyandırıcıyı tüketir ve görevi kuyruğa ekler |
| `waker.wake_by_ref()` | uyandırıcıyı tüketmeden görevi kuyruğa ekler |
| `waker.will_wake(&other)` | `-> Bool` — iki uyandırıcının aynı görevi hedefleyip hedeflemediğini bildirir |
| `waker.clone()` | `-> Waker` — bildirim tutamacını klonlar |

Bir klon kendi bildirim tutamacına sahiptir ve özgün uyandırıcıdan veya
yoklama bağlamından daha uzun yaşayabilir. Ham geri çağırımlar uygulayan
bağdaştırıcılar `unsafe { Waker.from_raw(raw) }` ile bir uyandırıcı
oluşturur. Çağıran canlı bir tutamaç aktarır ve her klonun geçerli veri
ve geri çağırımları koruduğunu garanti eder. `wake_by_ref` tutamacı korur.
`wake` veya `drop` ise onu tüketir.

---

## `.await` ve `spawn` boyunca bağlam kalıtımı {#context-inheritance-across-await-and-spawn}

- `.await` geçerli bağlam yığınını birebir korur.
- `spawn` başlatma anında ebeveynin bağlam yığınının anlık görüntüsünü alır.
- `nursery { spawn ... }` — görevler nursery'nin bağlamlarını devralır.
- Kanallar bağlamları **yaymaz** (saf veri borularıdır).

Kurallar için **[Dil → bağlam sistemi](/tr/docs/language/context-system)**
sayfasına bakın.

---

## `semaphore` — işbirlikçi görev sınırlayıcı {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Beklemeden edinmeyi denemek için `try_acquire()` kullanın. İzni yuvanın
sahibi olan işleme aktarın veya erken iade etmek için `permit.release()`
çağırın. `add_permits(n)` kullanılabilir kapasiteyi artırır. Semaforu
kapatmak yeni edinimleri reddeder ve bekleyenleri uyandırır.

Tipik kullanımlar:

  - sınırlı giden dağıtım (N eşzamanlı HTTP getirme)
  - veritabanı bağlantı havuzu alımı
  - asenkron CPU'ya bağlı görevlerin hız sınırlaması (N paralel çıkarım)
  - kanal olmadan üretici/tüketici geri basıncı

## `backoff` — yeniden deneme gecikme politikaları {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Dört endüstri standardı strateji:

| Strateji | Formül | Notlar |
| -------- | ------ | ------ |
| `ExponentialNoJitter` | `base × 2^n` | deterministik |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | AWS varsayılanı |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | AWS teknik raporu; büyük filolar için en iyisi |
| `FibonacciFullJitter` | `base × F(n+1)` titreşimli | daha yumuşak artış |

Mikrosaniyeler üzerinde taşma korumalı tam sayı aritmetiği.
`base × 2^attempt` değeri `UInt64`'ü aşacak duruma geldiğinde, ham değer
`cap_us` değerinde doyar — patolojik `max_attempts` değerleri taşmak yerine
yapılandırılan tavanda sabitlenir.

---

## Asenkron G/Ç protokolleri (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Yoklama tabanlı asenkron G/Ç protokolleri ve sahip olunan tek seferlik
future bağdaştırıcıları (`core.io.protocols` modülünden `IoResult`,
`IoErrorKind` ve `StreamError` türlerini yeniden dışa aktarır):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Bağdaştırıcı / Üretici | İmza | Davranış |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; `reader.poll_read(cx, &mut self.buf)` yöntemini yoklar. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; tüm baytlar yazılana kadar kısmi yazmalar boyunca döngü yapar, boş olmayan girdi için sıfır yazmada `WriteZero` ve aralık dışı bayt sayısında `InvalidData` bildirir. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; `writer.poll_flush(cx)` yöntemini yoklar. |

Eşzamanlı `Read`/`Write`/`Seek`/`BufRead` protokolleri ve somut dosya/akış
sarmalayıcıları için [`core.io`](/tr/docs/stdlib/io) sayfasına bakın.

---

## Asenkron panik sınırı (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>`, `F.poll` sırasında yükseltilen paniklerin yürütücü görevini
sessizce çözmesi (unwind) yerine yakalanıp `Result.Err(IntrinsicPanicInfo)`
değerine dönüştürülmesi için açık bir `Future`'ı sarar:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Beklerken yeniden denenebilir:** `Poll.Pending` tamamlanma bayrağını sıfırlar; böylece sonraki yoklamalar iç future'ı normal şekilde sürer.
- **Tek seferlik tamamlanma:** Hem `Poll.Ready(Result.Ok(value))` hem de yakalanan bir panik (`Poll.Ready(Result.Err(info))`) çiti tamamlar; tekrar yoklamak `"PanicFence polled after completion"` ile panik verir.
- **Yerinde sahiplik:** Çit, kendisi bırakılana kadar `inner`'ı canlı tutar; böylece hazır bir değer `inner`'dan veya çağıranın bağlamından ödünç alabilir.
- **Açık `Future` sınırı:** Açık bir `Future` değeri geçirin; sıradan hevesli `async fn` çağrıları çağrı anında yürütülür ve bir çağrı noktası sınırı gerektirir. `panic_safe` işlevini yürütücü altyapısını toptan sarmak yerine istek başına veya bağlantı başına işleyici sınırları için ayırın.

---

## Çalışma zamanı tanılaması (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Değişiklik yüzeyi ve süreklilik kaçışı olmayan asenkron görev durumunun salt
okunur içgözlem anlık görüntüleri (`core.mem.diagnostics` ve
`core.diagnostics` eşleniği):

### `TaskLifecycleState` {#tasklifecyclestate}

`Display` (küçük harf `"pending"`..`"failed"`), `Debug`, `PartialEq` ve `Eq` uygular:

| Varyant | Soncul mu? | Anlam |
|---|---|---|
| `Pending` | Hayır | Başlatıldı ancak henüz yoklanmadı. |
| `Running` | Hayır | Şu anda bir yürütücü üzerinde çalışıyor. |
| `Parked` | Hayır | `Poll.Pending` döndürdü; bir `Waker` üzerinde bekliyor. |
| `Completed` | Evet | Bir değerle normal şekilde tamamlandı. |
| `Cancelled` | Evet | Bir değer üretmeden önce açıkça iptal edildi. |
| `Failed` | Evet | Yürütme sırasında panik verdi (ileti `last_error` içinde). |

### `TaskInfo` {#taskinfo}

`Display` (tek satırlık günlük özeti) ve `Debug` (çok satırlık ölüm sonrası döküm) uygular:

| Üye | İmza / Tür | Açıklama |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Bir görev anlık görüntüsü oluşturur. |
| `id` | `fn id(&self) -> &TaskId` | Kararlı görev tanımlayıcısı. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `Completed`, `Cancelled` veya `Failed` için `true`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | `id`, `state`, `name`, `poll_count` ve isteğe bağlı `last_error` içeren iki boşluk girintili panik bağlamı bloğu. |

---

## Ayrıca bakınız {#see-also}

- **[sync](/tr/docs/stdlib/sync)** — asenkron kod tarafından kullanılan atomikler, muteksler, koşullu değişkenler.
- **[runtime](/tr/docs/stdlib/runtime)** — `ExecutionEnv`, denetim (supervision).
- **[time](/tr/docs/stdlib/time)** — `Duration`, `Instant`, zaman yerleşikleri.
- **[Dil → asenkron ve eşzamanlılık](/tr/docs/language/async-concurrency)** — yüzey sözdizimi (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Mimari → çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)** — yürütücü iç yapısı.
