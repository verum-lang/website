---
sidebar_position: 3
title: runtime
description: "core.runtime — Verum çalışma zamanı (ExecutionEnv, yürütücü, gözetim, iş parçacığı havuzu, kurtarma, zamanlayıcılar, TLS), core/runtime içindeki uygulamaya göre belgelenmiştir."
status: partial
status_detail: "Yorumlayıcıda gözetmen erişimi çalışır; tembel başlatma erişimcileri üzerinden ödünç alınan sonuçların yerel kullanımı başarısız olabilir. Mutex koruma yaşam süresi ve genel yerel kaynak temizliği henüz tamamlanmamıştır. Aşağıdaki API ve alt modül sınırlamalarına başvurun."
status_defects:
  - area: "yorumlayıcıda yerel iş parçacıkları"
    summary: "pthread oluşturma, birleştirme (join) ve ayırma (detach) açıkça reddedilir. Yorumlayıcı, yerel iş parçacığı geri çağrılarının yalıtılmış eşzamanlı yürütmesini sağlamaz."
  - area: "iş parçacığı havuzu"
    summary: "İş gönderme ve PoolTaskHandle.join aracılığıyla tamsayı sonuçları birleştirme yorumlayıcı altında çalışır; genel tipli dönüş değerleri için sonuçlar hâlâ bir kanal üzerinden aktarılır."
  - area: "bağlam köprüsü"
    summary: "Bağlam yuvaları tek bir görevden doğru biçimde okunur ve yazılır. İki görevin aynı yuvaya paralel olarak yazması tutarlı değildir; bir bağlamı onu sağlayan görevle sınırlandırın."
  - area: "yığın ayırma"
    summary: "Ayırıcılar kendi kendine yeterlidir ve kullanılabilir durumdadır; ancak bir const jeneriği ile parametrelendirilmiş bir implement bloğundaki yöntem çözümlenmez ve bu da ergonomik yüzeyin çoğunu oluşturur. Serbest fonksiyonları doğrudan çağırın."
  - area: "metin"
    summary: "Bir Unicode büyük/küçük harf kategorisi çifti yanlış sınıflandırılmaktadır. Çalışma zamanı metin yüzeyindeki diğer her şey doğrudur."
  - area: "asenkron işlemler"
    summary: "Bir uyku (sleep) boyunca geçen süreyi ölçmek yorumlayıcı altında güvenilir değildir. Bunun yerine her iki tarafta doğrudan saati okuyun."
locale: "tr"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/tr/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Durum açıklaması.** Bkz. [standart kütüphane durum rozeti sistemi](/tr/docs/stdlib/overview#stdlib-status-badge-system).

Çalışma zamanı modülü, dilin işletim sistemiyle buluştuğu tek noktadır.
Altında bir `sys.*` çağrısı bulunan her şey — zamanlama, future'lar, iş
parçacıkları, zamanlayıcılar, bellek arenaları, TLS, yeniden deneme
döngüleri — burada yer alır. `core/runtime/`, altı profilli sınıflandırma
içindeki yalın `none` profiliyle (`core/sys/no_runtime.vr`) birlikte beş
çalışma zamanı profili (`full`, `single_thread`, `no_async`, `no_heap`,
`embedded`) tanımlar; her profil, aşağıdaki arayüzlerin uyumlu bir
uygulamasını yerine koyar. Hangi profili ne zaman seçeceğiniz için bkz.
[çalışma zamanı katmanları → profiller](/tr/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

Burada belgelenen her şey `core/runtime/` içindeki `.vr` kaynaklarıyla
birebir eşleşir. *(protokol)* olarak işaretlenen öğeler birden fazla
profilin uyguladığı türlenmiş arayüzlerdir; *(kayıt)* olarak işaretlenen
öğeler ise somut türlerdir.

## Çalışma zamanı yüzeyi seçme {#choosing-a-runtime-surface}

| Amaç | Alt modül | Temel türler ve giriş noktaları |
|---|---|---|
| Görev başına bellek, yetenek, kurtarma ve eşzamanlılık sütunlarını taşıma | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Hedef çalışma zamanı profili seçme (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Yeniden başlatılabilir alt görevleri ve ağaçları gözetme | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Geçici hataları yeniden deneme veya basamaklı hataları kesme | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Engelleyici işleri sınırlı işçi iş parçacıklarına aktarma | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| İşletim sistemi iş parçacıklarını doğrudan başlatma veya inceleme | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Sabit tamponlu / yığıtsız (no-heap) bellek ayırma arenaları | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Hızlı başlangıç {#quick-start}

`core.runtime.env` üzerinden CBGR yürütme katmanı sözleşmelerini ve kök görev kimliğini inceleyin:

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## Alt modül durum özeti {#submodule-status-overview}

Aşağıdaki tablo `core-tests/runtime/` genelindeki alt modül bazlı
uyumluluk durumunu özetler (Halka 3; `runtime.thread` ve `runtime.pool`,
`core.async` için alttaki işletim sistemi iş parçacığı ve işçi havuzu
ilkellerini sağlar):

| Modül | Durum | Uyumluluk paketi ve notlar |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — CBGR çalışma zamanı yüzeyinin kanonik yeniden dışa aktarımı |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — `spin_loop_hint` için ince yeniden dışa aktarım (`core.intrinsics.runtime.sync` içinden) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — ham sistem çağrısı içsel öğelerinin ince kanonik yeniden dışa aktarımı |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — `core.intrinsics.runtime.time` ince yeniden dışa aktarımı |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — iş parçacığına yerel yuva yeniden dışa aktarımları |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — metin ayrıştırma, biçimlendirme, UTF-8 kodlama ve karakter sınıflandırma içsel öğeleri |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — bir uyku boyunca ölçülen geçen süre yorumlayıcı altında güvenilir değildir |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — etkin yorumlayıcı ve yerel testler geçer; tek bir bağlam yuvasına paralel yazmalar izlenmektedir |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — gönderme ve birleştirme çalışır; `ThreadPool`, `fn(Int) -> Int` / `fn(Int)` geri çağrılarını kabul eder |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))` kapsamındadır; yerel macOS iş parçacıkları başlatma/birleştirme/ayırmayı desteklerken yorumlayıcı yerel iş parçacığı oluşturmayı reddeder |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — profil yapılandırması (`RuntimeConfig`, `IoOp`); iki görüntüleme yolu eksik |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — yığın, arena ve havuz ayırıcılar kaynak derlemeli ve kayıtlı VBC'de çalışır; const jenerik yöntemler için arşiv aramasının ayrı bir sınırlaması vardır |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — yeniden deneme politikaları ve devre kesiciler; bir kapsam koruması üzerindeki yabancı `Drop` çalıştırılmaz |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — yapılandırılmış ayrık görevler seçenekleri için zamanlayıcı desteği gerektirir |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — jenerik kuyruklar halka başına bir mutex kullanır; yerel eşzamanlılık ayrı doğrulama gerektirir |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — yorumlayıcı kök-gözetmen erişimi geçer; yerel ödünç alınmış kök-gözetmen erişimi başarısız olabilir |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — senkron kapsamlar yorumlayıcıda iş parçacığına yerel durumu geri yükler; yerel geri çağrı girişinde bir sahiplik sınırlaması vardır |

Arka uç kapsamı ayrı olarak doğrulanmalıdır. Başarılı yorumlayıcı
denetimleri, yerel döndürülen referans veya kaynak yaşam süresi
doğruluğunu kanıtlamaz.

**Bilinen sınırlamalar:** tekrarlı kök-gözetmen erişimi yorumlayıcı
altında çalışır. Yerel yürütmede tembel başlatma beklenen değeri bir kez
üretir; ancak `root_supervisor()` tarafından kullanılan erişimci zinciri
üzerinden ödünç alınan sonucun kullanılması başarısız olabilir. Başlatmanın
tek başına başarılı olması, döndürülen referansa güvenli erişimi
kanıtlamaz.

Mutex koruma yaşam süresi de henüz tamamlanmamıştır: bir yorumlayıcı
denetimi, koruma hâlâ kapsam içindeyken mutex'in kilidinin açıldığını
bildirebilir. Genel yerel sahipli kaynak yok etme ve kilit koruması
temizliği de henüz eksiktir. Bkz. [mutex sınırlamaları](./sync.md#mutex) ve
[kaynak yaşam süresi](/tr/docs/language/references#resource-lifetime).

## Modül haritası {#module-map}

| Alt modül         | İçerik                                                            |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — bellek / yetenekler / kurtarma / eşzamanlılık. |
| `runtime.config`  | `RuntimeConfig` protokolü ve profile özgü uygulamalar.            |
| `runtime.executor` | `RuntimeExecutor` protokolü ve `NoopExecutor`.                   |
| `runtime.supervisor` | Gözetim ağacı — `Supervisor`, `SupervisorHandle`, `ChildSpec`, yeniden başlatma stratejileri. |
| `runtime.recovery` | Yeniden deneme politikaları, devre kesiciler, geri çekilme (backoff) ve titreşim (jitter). |
| `runtime.pool`    | Engelleyici işler, sınırlı işçi kuyrukları ve sonuç tutamakları (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | İşletim sistemi iş parçacıkları (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns` işlevlerini yeniden dışa aktarır. |
| `runtime.tls`     | İş parçacığına yerel depolama ilkel öğesi.                        |
| `runtime.stack_alloc` | Sabit tamponlu `StackAllocator`, `ArenaAllocator` ve `PoolAllocator`. |
| `runtime.task_queue` | İş çalan (work-stealing) ve sınırlı kuyruklar (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Platform `sys.*` içsel (intrinsic) içe aktarımları.               |
| `runtime.sync`    | Yalnızca `spin_loop_hint` için ince yeniden dışa aktarım (`core.intrinsics.runtime.sync` içinden). |
| `runtime.cbgr`    | CBGR-çalışma zamanı bağlantısı: nesil / çağ (epoch) izleyicileri. |
| `runtime.ctx_bridge` | Yuva tabanlı bağlam erişimi ile dilin `using [...]` tümcesi arasında köprü kurar. |
| `runtime.text`    | Çalışma zamanı metin içsel öğelerini yeniden dışa aktarır.        |
| `runtime.async_ops` | İşlem kodu (op-code) düzeyinde `await` / `select` uygulaması.    |
| `runtime.spawn`   | Kapsamlı ortam seçenekleri ve etkin asenkron yürütücüye türlenmiş gönderim. |

## Yürütme ortamı — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` bağlı bir ayırıcı, yürütücü veya G/Ç sürücüsü
olmayan bağımsız bir kök oluşturur; `root.fork()` ise yetenek
bağlamalarını, yeniden deneme politikalarını ve yapılandırılmış çalışma
zamanı hizmetlerini devralırken yeni bir kimlik (ID), nesil izleyicisi,
devre kesici tablosu ve erteleme (defer) yığını ile bir alt öğe oluşturur.
Dört temel sütunu `MemoryContext` (`ExecutionTier` taşır),
`CapabilityContext`, `RecoveryContext` ve `ConcurrencyContext`
(`EnvIsolationLevel` ve `RuntimeRestartPolicy` taşır) türleridir.
`ExecutionEnv`; `id()`, `parent_id()`, `age_nanos()`,
`memory()` / `memory_mut()`, `capabilities()` / `capabilities_mut()`,
`error_recovery()` / `error_recovery_mut()`, `concurrency()` /
`concurrency_mut()` ve `cleanup()` (`Drop` tarafından otomatik olarak
çağrılır) üyelerini sunar.

Bir ortamı senkron bir işleme kapsamlandırmak için
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`
çağrısını yapın veya `RuntimeOperation` protokolünü (`fn apply(self, env: &mut ExecutionEnv)`)
uygulayıp değeri `run_operation` işlevine iletin. Kapsamlı giriş, iş
parçacığına yerel bir bağlam çerçevesi iter ve çerçeve belirtecini
`RUNTIME_SCOPE_SLOT` (yuva `12_u8`) içine kaydeder; böylece
`core.runtime.is_initialized()` çağıran iş parçacığının etkin bir
çalışma zamanı kapsamı içinde olup olmadığını bildirir; ortamın kendisi
çevresel bir genel erişimci üzerinden alınmak yerine geri çağrıya açıkça
`&mut ExecutionEnv` olarak geçirilir. İç içe çağrılar bağımsız çerçeveler
iter ve farklı ortamlar alır; dahili afin `RuntimeFrame` korumasının
düşürülmesi (drop) yorumlayıcıda hem normal dönüşte hem de geri sarmada
(unwind) çerçeveyi çıkarır. Başlatma ve bağlam çerçevesi hataları
`RuntimeScopeError` (`Initialization(RuntimeInitError) | Context(SysContextError)`)
döndürür. Yerel geri çağrı girişi, sahipli bir değer kopyası sırasında
başarısız olabilir.

`CapabilityLoan<T>` (`CapabilityLoan.new(&value)`), `CapabilityBinding.from(&loan)`
aracılığıyla `CapabilityContext`'in numaralandırılmış `slots` veya dinamik
`dynamic_ctx` tablolarında sakladığı türlenmiş bir ödünç alma tutar. Hem
değeri hem de ödünç tutucuyu, kendilerini ödünç alan her ortam için canlı
tutun. Bu örnek bir alt öğede bir kotayı geçersiz kılar ve her iki kotayı
geri okur. Denetlenen arama yorumlayıcıda çalışır; yerel derleme dinamik
tür sınamasında durur.

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext`, sıcak yolda yığın (heap) ayırmadan kaçınmak için
göreve yerel hata toleransı durumunu satır içi olarak gömer:

- **Devre kesiciler (`EnvCircuitBreakers`):** sekiz adet satır içi 64 baytlık
  `EnvInlineCircuitBreaker` yuvası, adları 24 UTF-8 baytına sığan ve
  politika sınırları `failures_to_open <= 65535`, `trial_limit <= 65535`
  ve `cooldown_ms <= 4294967295` koşullarına uyan hizmetleri saklar. Daha
  geniş politikalar, daha uzun adlar ve sekizin üzerindeki girdiler
  sahipli bir yığın eşlemesine (`overflow: Maybe<Map<Text, CircuitBreaker>>`)
  taşar; bir satır içi hizmeti kompakt sınırların dışındaki parametrelerle
  yeniden kaydetmek, satır içi yuvasını kaldırır ve onu `overflow` içine
  taşır. Hizmetleri `register_circuit_breaker(name, config)` ve
  `get_circuit_breaker(&name)` ile kaydedin ve sorgulayın.
- **Yeniden deneme politikaları ve ertelemeler:** isteğe bağlı bir
  `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>` ile
  birlikte dört adet satır içi 32 baytlık `EnvInlineRetryPolicy` yuvası
  ve `push_defer` / `run_defers` tarafından sürülen bir LIFO `defer_stack`
  (`Drop` üzerinde `ExecutionEnv.cleanup` tarafından otomatik olarak
  yürütülür).

`SupervisorSpawnConfig.with_context(&holder)` (ayrıca bir görev
`PriorityLevel` değeriyle `SpawnConfigBuilder` üzerinden de
oluşturulabilir), aynı türden bir bağlamayı `apply_to_env(parent.fork())`
işlevine sağlar. Ayrık `spawn_with`, `Send`
çıktılı bir `Send` future kabul eder ve bir `Result` döndürür. Başarı
değeri etkin yürütücünün türlenmiş birleştirme tutamacıdır. Her hata girdi
future'ının sahipliğini alır. `NoActiveExecutor` eksik bir yürütücüyü,
`ScopedEnvironment` açıkça etkin bir ödünç alınmış ortamı ve
`UnsupportedConfiguration` yürütücünün yoklamalar (polls) arasında
koruyamadığı bir geçersiz kılmayı bildirir. Bkz.
[ortam alanları ve fork semantiği](/tr/docs/architecture/execution-environment).

## Çalışma zamanı yapılandırması {#runtime-configuration}

`with_runtime<R, F>(operation)`, `R: RuntimeConfig` profilini başlatır,
bir `RUNTIME_SCOPE_SLOT` çerçevesine girer, profilin ayırıcısına (ve
`async` / `io` özellikleri etkin olduğunda yürütücüsüne ve G/Ç
sürücüsüne) ödünç alınmış tutamaklarla yapılandırılmış bir `ExecutionEnv`
oluşturur ve `(&R, &mut ExecutionEnv)` çiftini senkron geri çağrıya ödünç
verir. Dahili bir afin `RuntimeOwner<R>` koruması, `profile.shutdown()`
işleminin geri çağrı ve ortamı tamamlandıktan sonra yorumlayıcıda hem
normal dönüşte hem de geri sarmada bir kez çalışmasını garanti eder.
`run` ve `run_operation`, özel bir profil başlatmadan bir kapsam
oluşturur.

Konak profilleri (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`),
`RuntimeAllocator` yapılarını `TieredAllocator` veya `SimpleAllocator` ile
destekler (macOS üzerinde `ProfileTls` iş parçacığına yerel kiralama
izlemesi ile eşleşir); `EmbeddedRuntime` ise `NoopExecutor` ve
`NoopDriver` ile satır içi `StackAllocator<4096>` kullanır.

`core.runtime.config.RuntimeConfig`, her profili bir ayırıcı, bir
yürütücü ve bir G/Ç sürücüsü ile ilişkilendirir. Her yürütücünün bir
yaşam döngüsü vardır. `RuntimeExecutor` üzerinde jenerik olan kod,
yürütücünün görev sayısını inceleyebilir ve onu kapatabilir. Örneğin,
senkron profilin zamanlanmış asenkron işi yoktur.

Bir profil kendi hizmetlerini `allocator_ref()`, `executor_handle()` ve
`io_driver_ref()` aracılığıyla ödünç verir. Bunları çağırmak için
`RuntimeConfig`'i bağlayın (`mount`). Bu yöntemler, uygulama hiçbir paket
özelliğini etkinleştirmese bile her profilde protokolün parçasıdır. Özel
profiller her üç erişimciyi de uygular. Senkron profiller `NoopExecutor`,
gömülü profiller ise `NoopDriver` döndürebilir. Hangi işlemlerin
çalışacağını somut hizmet belirler.

Bir istek hazırlamak için `core.runtime.config` içinden `IoOp`'u bağlayın
(sürücüler `RuntimeIoDriver` uygular, `IoCompletion` üretir ve hataları
`RuntimeIoError` ile bildirir).
Her varyant, kendisini oluşturmak için gereken alanları sunar. `Read` ve
`Write` bir tanımlayıcı, ödünç alınmış bir tampon ve bir ofset alır.
`Connect` bir tanımlayıcı ve ödünç alınmış bir soket adresi alır.
`Accept` ve `Close` bir tanımlayıcı alır. Bir istek oluşturmak G/Ç
gerçekleştirmez.

Tam profilin sürücüsü işlemi `submit` sırasında gerçekleştirir ve
çağıranı engelleyebilir. Başarılı bir gönderim opak bir `IoHandle`
döndürür. Sonucu bir kez tüketmek için bunu aynı sürücüde `wait`
işlevine iletin. Gönderim başarılı olsa bile bir işlem başarısız olabilir.

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### Çalışma zamanı profili seçme {#choosing-a-runtime-profile}

x86-64 veya ARM64 üzerinde macOS ve Linux ile x86-64 üzerinde Windows
için varsayılan yapılandırma `runtime = "full"` seçeneğini etkinleştirir.
Açık bir çalışma zamanı ayarı bu varsayılanın yerini alır. Bir
kütüphaneyi hazırlamak için kullanılan profil, arşivinin hangi bildirimleri
içereceğini belirler. İndirgenmiş bir arşiv, `FullRuntime` isteyen bir
uygulamaya bunu sağlayamaz.

`full` ve `single_thread` profilleri `core.runtime.task_queue` modülünü
sunar. Bir `WorkDeque` sahibi en yeni görevi çıkarır. Bir hırsız
(stealer) en eskisini alır. Meşgul bir halka `steal()` çağrısına
`StealResult.Retry` verir. Halka mutex'ini bekleyen işlemler arasında
`push`, `pop`, `try_pop` ve `steal_retry` bulunur. Yürütücü, zamanlanmış
görevler için ayrı bir kuyruk kullanır.

`full`, `single_thread` ve `no_async` içindeki platform G/Ç sürücüsü,
işlemi `submit` sırasında gerçekleştirir. Gönderim engelleyici olabilir.
Sürücü sonucu kuyruğa alır ve dönmeden önce çağıranın ödünç alınmış
tamponunu serbest bırakır. Okuma ve yazma işlemleri gönderim başına en
fazla 4096 bayt ile kısmen tamamlanabilir. Her sonucu `wait(handle)` veya
`poll` ile bir kez tüketin. Eksik bir tutamak, sürücü açıkken
`WouldBlock` verir.

`FullRuntime` ve `SingleThreadRuntime`, `ProfileExecutor` kullanır.
`AsyncExecutor` sözleşmesi iki işlem ekler. `block_on(future)` somut
future'ın ilişkili `Output` değerini döndürür. `spawn(future)` bir
`JoinHandle<F.Output>` döndürür ve hem future'ın hem de çıktısının `Send`
koşulunu sağlamasını gerektirir. Her iki işleme de gereksinim duyan kod
bir `AsyncExecutor` sınırı bildirebilir.

## Asenkron işçileri yapılandırma {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` profilin işçi sayısını
geçersiz kılar. Sıfır, yoklamayı çağıran iş parçacığında tutar. Pozitif
bir değer o kadar sayıda işçi ister. Negatif bir değer hata döndürür.

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

Doğrulanmış yapılandırmayı `AsyncRuntime.with_config` işlevine iletin.
Tam profil konağın mantıksal CPU sayısını ister. Tek iş parçacıklı profil
sayıyı sıfıra ayarlar ve iş çalmayı (work stealing) devre dışı bırakır.

## Çalışma zamanı metrikleri ve kıyaslama — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime`, `@bench` fonksiyonları tarafından kullanılan hafif
`Runtime` metrik cephesini ve yerleşik kıyaslama düzeneğini de tanımlar:

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

`Runtime` cephe yöntemleri `0` bildiren (`current_epoch`,
`memory_usage`, `allocation_count`) veya boş işlem (no-op) çağrıları
yapan (`advance_epoch`, `validate_all`) yer tutucu erişimcilerdir.

Yineleme tabanlı zamanlama için `core.runtime`; `Bencher` (`new`, `iter`,
`ns_per_iter`, `elapsed`, `with_iterations`), `benchmark(name, f) -> BenchmarkResult`
yardımcısı, `BenchmarkResult` (`name`, `ns_per_iter`, `iterations`,
`total_ns`) ve `Benchmark` bağlamını (`new`, `run`, `report`) sağlar.

`core.runtime`, yürütücü ve gözetmen bağlantısı için `core.intrinsics`
modülünden düşük düzeyli çalışma zamanı içsel işlevlerini de yeniden dışa
aktarır: `global_allocator`, `default_executor`, `default_io_driver`,
`middleware_chain_empty`, `single_thread_block_on`, `exec_with_recovery`,
`spawn_supervised`, `supervisor_log_escalation` ve `supervisor_set_parent`.

## Gözetim — `runtime.supervisor` {#supervision-runtime-supervisor}

Asenkron görevler üzerinde Erlang/OTP tarzı gözetim. Bir gözetmen bir
grup alt öğeye sahiptir; her alt öğenin, gözetmenin alt öğe başarısız
olduğunda nasıl tepki vereceğini bildiren bir `ChildSpec` tanımı vardır.

### Temel türler {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // yalnızca başarısız olan alt öğeyi yeniden başlat
    | OneForAll          // herhangi bir hatada tüm alt öğeleri yeniden başlat
    | RestForOne;        // başarısız olan alt öğeyi ve ardıllarını yeniden başlat

// `RestartStrategy` DEĞİLDİR — o ad `runtime.env` içindeki farklı bir türe
// aittir. Gözetmeninki ön eklidir.
public type SupervisorRestartStrategy is
    | Permanent          // her zaman yeniden başlat
    | Transient          // yalnızca olağandışı çıkışta yeniden başlat
    | Temporary;         // asla yeniden başlatma

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // operatör tarafından başlatılan yeniden başlatma
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// Bir ayar çifti değil, bir izleyicidir: sayaçlar atomiktir ve türün
// içinde yaşar, böylece bir gözetmen pencereyi kilit olmadan okur.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// `start` fabrikası, `modules` listesi, `ty` veya `significant` yoktur —
// bir alt öğe adlandırılır ve zamanlanır; iş ise belirtimde saklanmak
// yerine `SupervisorHandle.supervise` işlevine teslim edilir.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // yüksek değer daha erken başlar, daha geç durur
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // iptal et, bekle, sonra zorla
    | Brutal   { public timeout_ms: UInt32 }   // asgari bir zaman aşımından sonra zorla
    | Infinite;                                // sonsuza kadar bekle
```

`ChildSpec.new(name)` Transient / 5000 ms / 60 s başına 10 yeniden
başlatma / öncelik 100 değerlerini verir; `ChildSpec.permanent(name)`
yalnızca yeniden başlatma stratejisinde farklılık gösterir.
`ShutdownStrategy.graceful()` 5000 ms ve `ShutdownStrategy.brutal()`
100 ms'dir.

`ChildSpec` ve `SupervisorRestartStrategy`, `Clone` protokolünü uygular.
Bir alt öğe belirtimini klonlamak adını, yeniden başlatma politikasını,
sınırlarını, zaman aşımını ve önceliğini korur. Bir yapılandırma ayrıca
isteğe bağlı bir alt öğe belirtimini tutabilir ve klonlayabilir.

### Gözetmen oluşturma {#creating-a-supervisor}

```verum
// Pencere burada iki yalın sayı olarak yaşar; `RestartIntensity`
// gözetmenin bunlardan oluşturduğu çalışma zamanı izleyicisidir.
// `AutoShutdownStrategy` yoktur ve ad `Maybe<Text>` değil, `Text` türündedir.
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // ve diğer ikisi
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

Her yeniden başlatmanın taze bir future oluşturması için `supervise`
işlevine bir fabrika iletin. Kayıtlı ve çalışan alt öğe sayılarını
incelemek için `status()` kullanın. `shutdown()` sırasında gözetmen
kaydı kapatır ve alt öğelerini öncelik sırasına göre durdurur.

`set_parent(&parent)` zayıf bir bağlantı tutar. Üst birime iletmeleri
alması gerektiği sürece üst öğeye yönelik bir tutamak tutun. Bir
gözetmeni kendisine veya alt öğelerinden birine bağlamaya çalışmak
`SupervisorError.InvalidSpec` döndürür ve mevcut üst öğesini korur.

### Yerleşik kısayollar {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### Üst birime iletme {#escalation}

Bir gözetmen `RestartIntensity` sınırını aştığında, `EscalationPolicy`
uyarınca üst gözetmenine iletir:

```verum
public type EscalationPolicy is
    | RestartSubtree         // bu gözetmenin her alt öğesini yeniden başlat
    | EscalateToParent       // @default kolu
    | Terminate              // tüm ağacı durdur
    | LogAndIgnore;          // kritik olmayan alt öğeler için

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent`, başka bir politikaya sahip bir gözetmene ulaşana
kadar canlı üst bağlantıları izler. Zincirdeki son gözetmen de
`EscalateToParent` kullanıyorsa hatayı günlüğe kaydeder ve alt öğelerini
kapatır. Üst birime iletme iletisi, kaynak hatayı ve onu ileten
gözetmenlerin kimliklerini içerir.

## Kurtarma — `runtime.recovery` {#recovery-runtime-recovery}

Yeniden deneme döngüleri, devre kesiciler, geri çekilme (backoff) ve
titreşim (jitter). Her profilde kullanılabilir (`no_async` dahil —
senkron biçim aynı türleri kullanır).

### Yeniden deneme {#retry}

Bu modüldeki her ad bir `Recovery` ön eki taşır — ön eksiz
`BackoffStrategy` ve `RetryPolicy` bildirilmemiştir. Gecikmeler `Duration`
değil milisaniye cinsindendir ve Fibonacci kolu yoktur.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // anında yeniden deneme

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // çarpan 2
}

// Bir fonksiyon türü değil, bir toplam türüdür.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // zaman aşımları, bağlantı sıfırlama
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // gecikmenin %0-100 yüzdesi
    | Fixed(UInt64)                    // artı veya eksi bu kadar ms
    | Full;                            // 0 .. delay

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// Yapılandırma ve politika iki ayrı türdür: politika çalışan
// durumu taşır.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // kaydedilen yeniden denemeler; sıfırdan başlar
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

Yeniden deneme politikası `record_retry(message)` işlevine geçirilen
iletinin sahipliğini alır. En son ileti `last_error` içinde bulunur.
`reset()` çağrısı bunu temizler ve `current_attempt` değerini sıfırlar.
Yaşam boyu sayaç `total_retries` korunur.

### Devre kesici {#circuit-breaker}

```verum
// Üç yalın varyant — son tarih ve deneme sayısı durum üzerindeki yük
// değil, kesici üzerindeki durumdur.
public type RecoveryCircuitState is
    | Closed                 // normal
    | Open                   // reddediyor
    | HalfOpen;              // kurtarmayı sınıyor

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // bu süreden sonra Open -> HalfOpen
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* atomik durum */ };
public type CircuitBreakerStats is { /* sayaçlar */ };
public type CircuitBreakerError<E> is
    | Open                     // kesici çağrıyı reddetti; iç hata yok
    | Failed(E);               // çağrı çalıştı ve E ile başarısız oldu
```

`execute_with_retry`, değiştirilebilir bir politika ve sıfır argümanlı
bir fonksiyon alır. Her deneme `Output = Result<T, E>` ile taze bir
future oluşturmak için o fonksiyonu çağırır. `execute_with_circuit_breaker`
paylaşılan bir kesici ve aynı türden bir fonksiyon alır. Açık bir kesici,
fonksiyonu çağırmadan önce `CircuitBreakerError.Open` döndürür. Başarısız
olan bir çağrı, yapılandırılan yüklem o hatayı hata sayacından hariç
tutsa bile `CircuitBreakerError.Failed(error)` döndürür.

Her iki yardımcı da fabrikanın zaten tuttuğu bir referansı
döndürebilir. Referans verilen nesne, döndürülen sonuçtan daha uzun
yaşamalıdır. Bir future askıya alınıp ardından o referansı döndürebilir.
Geçici future'ın sahip olduğu bir alana referans döndürmek çağıranda
sallanan bir referans bırakacağından, derleyici bu uygulamayı reddeder.

### Satır içi varyantlar {#the-inline-variants}

`InlineCircuitBreaker` ve `InlineRetryPolicy` sıcak yolda bir yığın
ayırmasından kaçınmak için değer olarak saklanır; yukarıdaki
`RecoveryCircuitBreaker` ve `RecoveryRetryPolicy` ise görevler arasında
paylaşılan uzun ömürlü durum içindir. `RuntimeRecoveryStrategy` bunlar
arasında seçim yapar.

## İş parçacıkları — `runtime.thread` {#threads-runtime-thread}

İşletim sistemi düzeyinde iş parçacıkları. Yalnızca iş parçacığı desteği
olan profillerde (`full`, `no_async`) kullanılabilir. `single_thread`,
`no_heap`, `embedded` profillerinde askıya alınmıştır. Modül,
desteklenen platform sınırı olarak
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
bildirir; FreeBSD, bir konak uygulamasına geri düşmek yerine modül
sınırında hariç tutulur.

macOS üzerinde `ThreadId.current()` ve `Thread.current_id()`, çağıran
iş parçacığı için Darwin çekirdek tanımlayıcısını döndürür. Yürütmeyi
bırakma (yielding) bu kimliği korur. `Thread.available_parallelism()`,
sürece açık olan işlemci sayısını bildirir. `Thread.sleep_ms(n)` ve
`Thread.sleep(duration)` çağıran iş parçacığını askıya alır. Sıfır veya
negatif bir süre hemen döner. Zamanlama, pozitif bir uykunun istenenden
daha uzun sürmesine neden olabilir.

Yerel macOS üzerinde `Thread.builder().name("sum").spawn(calculate)`
birleştirilebilir bir iş parçacığı başlatır. `calculate` `19 * 4 - 3`
döndürürse, tutamacı birleştirmek `Result.Ok(73)` döndürür. Geri çağrı
senkron olmalı ve hiçbir değer yakalamamalıdır. Yakalanmış bir yerel
değişken içeren bir kapanış (closure) veya reddedilen bir yığın boyutu,
geri çağrı çalışmadan önce `ThreadError.SpawnFailed` verir. Başlatma
hatasını işlemek için `ThreadBuilder.spawn` kullanın. Kolaylık işlevi
`Thread.spawn` hata durumunda panik verir. Üst düzey oluşturucu, yerel
Linux ve Windows üzerinde `SpawnFailed` döndürür.

Bir tutamak bir kez birleştirilebilir. İşçi başladığında tanımlayıcısı
kullanılabilir hale gelir. Birleştirme işçiyi bekler ve sonucunu
çağırana taşır. Geri çağrıdaki bir panik `ThreadError.Panicked` üretir.
Başarısız bir yerel birleştirme `ThreadError.JoinFailed` üretir.
Birleştirilmemiş bir tutamağın düşürülmesi (drop) işçiyi ayırır.
İşçi tamamlandığında sonucu serbest bırakılır.

Yorumlayıcı, açık bir yabancı bağlantı adına sahip bildirimler de dahil
olmak üzere `pthread_create`, `pthread_join` ve `pthread_detach` için
desteklenmeyen işlem bildirir. Ham Linux `clone` ve `clone3` sistem
çağrılarını da reddeder.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* özel alanlar */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()`, en içteki çağrıdan başlayarak çağıran iş
parçacığındaki en fazla 64 etkin çerçeveyi kaydeder. Yorumlayıcı
fonksiyon adlarını ve mevcut kaynak konumlarını sağlar. Çerçeveleri
sıfır yönerge işaretçisine sahiptir. Yerel macOS çerçeveleri dönüş
adreslerini içerir. Sembol ve kaynak alanları boştur. Diğer yerel
hedefler boş bir iz döndürebilir.

`trace.frames()` dizisini indekslemeden önce `trace.len()` veya
`trace.is_empty()` kullanın. Örneğin, `trace.frames()[0].ip` yerel macOS
üzerinde en içteki dönüş adresini okur. `StackTrace.empty()`, her
katmanda boş bir iz oluşturur.

## Engelleyici işçi havuzları {#blocking-worker-pools}

Tamsayı argümanlı engelleyici işler için `ThreadPool` kullanın.
Serbest bir fonksiyon veya yakalanmış değeri olmayan bir kapanış
kullanın. Gönderim, çağrılabilir nesne başka bir fonksiyon üzerinden
gelse bile onu denetler. Bir değer veya referans yakalayan geri çağrı,
iş kuyruğa girmeden önce reddedilir.

Yerel bir havuz işçilerini yeniden kullanır. Süreç genelindeki havuz ilk
gönderimde başlar. `pool.submit(func, arg)` bir örnek yöntemiyken
`ThreadPool.global_submit(func, arg)` `ThreadPool` üzerinde **statik** bir
yöntemdir; her ikisi de `fn(Int) -> Int` kabul eder ve bir `PoolTaskHandle`
döndürür, böylece işler herhangi bir sırada toplanabilir.

| Yöntem | Tür | İmza |
|---|---|---|
| `ThreadPool.new` | Statik | `fn new(num_workers: Int) -> ThreadPool` (`<= 0` olduğunda varsayılan `4`) |
| `ThreadPool.submit` | Örnek | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Statik | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Örnek | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Statik | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Örnek | `fn join(&mut self) -> Int` (eşgüçlü; sonraki çağrılar `0` döndürür) |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

Yorumlayıcı `submit` ve `global_submit` ile gönderilen işleri çağıran
iş parçacığında yürütür. Darwin üzerinde yerel işçiler geri çağrıyı
işletim sistemi iş parçacıklarında yürütür. Diğer yerel hedefler bu
havuzu sağlamaz. Pozitif bir işçi sayısı yerel havuzun boyutunu seçer.
Sıfır veya negatif bir sayı geçirmek dört işçi seçer.

Kendi tamamlanmasını yayımlayan bir iş için `pool.dispatch(callback, arg)`
veya `ThreadPool.global_dispatch(callback, arg)` kullanın. Her ikisi de
`fn(Int)` alır ve `Unit` döndürür. Genel havuz geri çağrıları askıya
alınmadan tamamlanmalıdır. Darwin üzerinde dispatch, kuyruk işi kabul
ettiğinde döner. Dolu bir kuyruk kapasite için bekler. Yorumlayıcı yerel
bir geri çağrıyı gönderim sırasında çalıştırır ve iç içe genel geri
çağrıları bir sonraki zamanlayıcı turu için kuyruğa alır. Yerel bir
havuzu kapatmak kabul edilen işlerini boşaltır.

Asenkron veritabanı işçileri ve dosya sistemi izleyicileri ayrı bir
zamanlayıcı işlemi üzerinden girer. Yorumlayıcı işçiyi ilk yönergesini
çalıştırmadan önce kuyruğa alır ve bir yürütme bırakma (yield) boyunca
yerel değerlerini korur.

Yerel havuzu düşürmek (drop) işçilerini birleştirir. Bir tamamlama
tutamacı o havuzdan daha uzun yaşayabilir. İlk `join()` çağrısı geri
çağrı sonucunu döndürür ve sonraki çağrılar sıfır döndürür. Toplanmamış
bir tutamağı düşürmek tamamlanmayı bekler ve sonucu atar.

## Zaman — `runtime.time` {#time-runtime-time}

`runtime.time`, `core.intrinsics.runtime.time` içindeki kanonik ve
bağlı bildirimlerin ince bir yeniden dışa aktarımıdır — her iki katman
için tek doğruluk kaynağıdır ve çalışma zamanı ağaçlarını çoğaltmak
yerine tek bir kanonik tanımı korur. `Instant`, `Duration` ve takvim
türleri burada değil, [`core.time`](/tr/docs/stdlib/time) içinde yer
alır.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — monotone nanoseconds
    realtime_secs,     // fn() -> Int64  — Unix seconds
    realtime_nanos,    // fn() -> UInt64 — Unix nanoseconds
    num_cpus,          // fn() -> Int    — logical CPU count
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Tüketici `mount` bildirimleri her yeniden dışa aktarımın nitelikli
hedefini korur. `core-tests/runtime/time/`, `monotonic_nanos` ve
`num_cpus` işlevlerini amaçlanan çalışma zamanı uygulamalarına ulaşmaları
için bu ara katman (shim) üzerinden denetler.

## İş parçacığına yerel depolama — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls`, `core.intrinsics.runtime.tls`'nin ince bir yeniden dışa
aktarımıdır — ayrılmış bir `user_tls_slots` deposu üzerindeki ham yuva
API'sidir (VBC işlem kodları `TlsGet` `0xE9` / `TlsSet` `0xEA`,
`SyncExtended` `0xF3` `TlsSlot*` alt işlem kodları `0x50–0x54` ve
`PushContext` / `PopContext` `0xB3` / `0xB4`; bağlam sistemi ayrı yüksek
yuvaları doldurur ve çakışamaz).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — dengeli çift:
    tls_frame_pop,     // fn()                  — EN ÜST çerçeveyi çıkarır
    tls_read_ptr, tls_write_ptr,      // <T> ham ofset erişimi
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Çerçeve disiplinine dikkat edin: `tls_frame_pop()` HİÇBİR argüman almaz
— belirteç adresli bir geri yükleme değil, dengeli yığın çıkarmadır.

## Yığın / arena / havuz ayırıcılar — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Sabit `[Byte; SIZE]` tamponları üzerinde belirlenimci gecikmeli
ayırıcılar. BİRİNCİL kullanım alanı `no_heap` / `embedded` profilleridir
(EmbeddedRuntime'ın ayırıcısı). Modül `cfg` ile kapılı değildir; kendi
kendine yeterli uygulamaları tam çalışma zamanında da (istek arenaları,
bağlantı havuzları) kullanılabilir. Gerçek API yüzeyi:

```verum
public type StackAllocator<const SIZE: Int> is { /* tampon + artan tepe + yüksek su işareti */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* parçalı */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* serbest liste */ };
// Ön ayarlar: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // yalnızca LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // yaşam boyu yüksek su işaretini korur
    public fn reset_all(&mut self);   // yüksek su işaretini de temizler
}
```

Üç ayırıcı da `core.mem.allocator.Alloc` protokolünü uygular. Yığın
ayırmaları döndürülen adresi destekleyici tampon içinde hizalar. Bir
arena, istenen boyut ve hizalama geçerli parçaya sığmadığında sonraki bir
parçaya geçer. Bir havuz, makine sözcüğünden daha küçük bloklar dahil
olmak üzere serbest bloklarını içeriklerinden ayrı olarak izler. Aşırı
büyük veya tükenmiş bir istek canlı ayırmaları korur. Yeniden ayırma,
yeni boyuta sığan başlatılmış ön eki korur.

Bu havuzda bir blokluk yer vardır. İkinci ayırma tükenme bildirir ve
ilk bloktaki bayt serbest bırakılana kadar okunabilir kalır.

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

Somut türler ve `Alloc` üzerinden çağrılar kaynak derlemeli ve kayıtlı
VBC'de çalışır. Standart kütüphane arşivi üzerinden bir const jenerik
yöntem yüklemenin ayrı bir yöntem arama sınırlaması vardır.

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>` ve `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>`, bir
`StackAllocator` veya `ArenaAllocator` üzerinde değiştirilebilir bir
ödünç almayı sarar ve `Drop` üzerinde kayıt noktasını otomatik olarak
geri yükler. Kolaylık takma adları arasında `SmallArena` (4 KiB × 16),
`MediumArena` (16 KiB × 32) ve `ConnectionPool` (`PoolAllocator<1024, 128>`)
yer alır.

Derleme zamanında profil zorlaması — örneğin `no_heap` altında
`Heap.new(v)` kullanımını reddetmek — uygulanmamıştır; bkz.
[çalışma zamanı katmanları → profiller](/tr/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Bağlam köprüsü — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge`, AOT tarafından üretilen `CtxGet`, `CtxProvide`,
`CtxEnd` ve başlatma (spawn) sıçrama noktalarını `core.sys.common` içindeki
kanonik yuva deposuna bağlar (AOT altında platform TLS yuvaları; Katman 0
altında yorumlayıcının `ContextStack` yapısı).

| İşlev | İmza | Davranış |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | `slot_id` için ham yuva sözcüğünü okur; ayarlanmamış veya aralık dışı ise `0` döndürür. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | `value` değerini `slot_id` yuvasına yükler; `slot_id`, `0..CONTEXT_SLOT_COUNT` dışındaysa panikler. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Kapsam çıkışında `slot_id` yuvasını temizler; `slot_id`, `0..CONTEXT_SLOT_COUNT` dışındaysa panikler. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | `0..CONTEXT_SLOT_COUNT` aralığında şu anda dolu olan bağlam yuvalarını sayar. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Bir üst başlatma arabelleğinden `count` adet paketlenmiş 16 baytlık `(slot_id: Int64, value: Int64)` girdisini null, negatif sayı ve taşma korumalarıyla alt iş parçacığının TLS yuvalarına kopyalar. |

## İş çalma ve sınırlı kuyruklar — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue`, (yürütücünün dahili sabit boyutlu `ChaseLevDeque`
yapısından ayrı olarak) mutex korumalı jenerik iş çalan çift uçlu kuyruklar
ve sınırlı bir MPMC FIFO kuyruğu sağlar. Sahipler en yeni görevlerini
çıkarırken (`pop_back`), hırsızlar en eski görevi alır (`pop_front`).

| Tür | Temel yöntemler | Anlambilim |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Engelleyici olmayan bir çalma girişiminin sonucu (kurban kuyruğun kilidi çekişmeli olduğunda `Retry`). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Sahip tarafı çift uçlu kuyruk (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). `T: Send` olduğunda `Send` + `Sync` uygular. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Klonlanabilir hırsız tutamacı. `steal()` meşgul halkaları `Retry` ile atlar; `steal_retry()` ve `steal_batch()` kilidi bekler. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Başarı durumunda `start_index` değerini ilerleten döngüsel (round-robin) eş çalmalı işçi başına çift uçlu kuyruk koleksiyonu. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | Sınırlı MPMC FIFO (kapasite ikinin kuvvetine yukarı yuvarlanır, en az 2). Dolu bir kuyruk öğeyi düşürmeden `Result.Err(value)` döndürür. |

## Türlenmiş eşzamanlılık — `core.concurrency` {#typed-concurrency-core-concurrency}

`core.async` ve `core.sync` dışındaki daha üst düzey türlenmiş eşzamanlılık
modelleri için **[`core.concurrency`](/tr/docs/stdlib/concurrency)** belgesine
bakın:

- `core.concurrency.process` — eşzamanlı süreçlerin türlenmiş kanallar
  üzerinde birleştiği Hoare-CSP ve π-kalkülüsü süreç cebri.
- `core.concurrency.session` — protokol uyuşmazlıklarını ve kilitlenmeleri
  önlemek için derleme zamanında denetlenen Honda-Vasconcelos-Kubo oturum
  türlü kanal protokolleri (`Send`, `Recv`, `End`).

İşletim sistemi alt süreç yürütümü (`Command`, `Child`, `ExitStatus`,
`Stdio`) için **[`core.io`](/tr/docs/stdlib/io)** (`core.io.process`)
belgesine bakın.
Terminal ve TTY denetimi için **[`core.term`](/tr/docs/stdlib/term)**
belgesine bakın.

## Ayrıca bkz. {#see-also}

- **[mimari → yürütme ortamı](/tr/docs/architecture/execution-environment)**
  — tam θ+ yerleşimi ve yaşam döngüsü.
- **[mimari → çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)**
  — yürütme modu, CBGR güvenlik katmanları ve altı çalışma zamanı profili.
- **[stdlib → async](/tr/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, kanallar, akışlar.
- **[stdlib → concurrency](/tr/docs/stdlib/concurrency)** — π-kalkülüsü
  süreç cebri ve oturum türlü protokoller.
- **[stdlib → io](/tr/docs/stdlib/io)** — dosyalar, akışlar ve alt süreçler (`core.io.process`).
- **[stdlib → sync](/tr/docs/stdlib/sync)** — mutex'ler, rwlock'lar,
  atomikler, bariyerler.
- **[stdlib → term](/tr/docs/stdlib/term)** — terminal stillendirmesi, düzeni ve TTY ilkelleri.
- **[dil → asenkron ve eşzamanlılık](/tr/docs/language/async-concurrency)**
  — kullanıcıya dönük dil yapıları.
- **[dil → hata işleme](/tr/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
