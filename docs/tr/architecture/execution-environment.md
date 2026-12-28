---
sidebar_position: 15
title: Yürütme Ortamı (θ+)
description: "Bellek, yetenekler, hata kurtarma ve eşzamanlılığın tek bir çalışma zamanı yapısında nasıl birleştiği — Verum çalışma zamanının gerçeklenime göre belgelenmiş iç yapısı."
locale: "tr"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/tr/docs/architecture/execution-environment"
---

# Birleşik Yürütme Ortamı (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv`, açıkça oluşturulan bir yürütme
ortamının bellek ayarlarını, yetenek bağlamalarını, kurtarma durumunu ve
görev kimliğini tutar. `ExecutionEnv.new()` tek başına bir kök oluşturur.
`core.runtime.run`, eşzamanlı bir geri çağrıya `&mut ExecutionEnv` olarak
taze bir kök sağlar. Ödünç almayı geri çağrının içinde tutun. `fork()`,
kendi kimliğine ve üst kimliğe bağlantıya sahip bir alt ortam oluşturur.

## Hızlı başlangıç {#quick-start}

Verum'un yürütme ortamı bağımlılık modelini iş başında görmek için açık bir bağlam değeri sağlayın ve bunu bir çağrı sınırı boyunca okuyun:

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## Ortam alanları {#environment-fields}

| Bölüm | İçerik |
| --- | --- |
| Başlık | Ortam kimliği, oluşturma zamanı, üst kimlik, bayraklar |
| `MemoryContext` | CBGR katmanı, ayırıcı, nesil izleyicisi, gönderme sınırı durumu |
| `CapabilityContext` | Bağlam yuvaları ve dinamik bağlamalar |
| `RecoveryContext` | Gözetmen (supervisor), devre kesiciler, yeniden deneme ilkeleri, ertelenmiş işleyiciler |
| `ConcurrencyContext` | Zamanlayıcı, G/Ç sürücüsü, yalıtım, paralellik ve görev kimliği |

## Sütun 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

Tek başına bir kökün bağlı bir ayırıcısı yoktur. Yapılandırılmış bir
ortam ayırıcıyı sahip olduğu profilden ödünç alır.

### Çalışma zamanı güvenlik katmanları (CBGR) {#runtime-safety-tiers-cbgr}

`core/runtime/env.vr` içindeki `detect_optimal_tier()`, mevcut derleme
için ortam ayarını seçer: `@cfg(debug_assertions)` altında `Tier0_Full`,
`@cfg(runtime = "embedded")` altında `Tier3_Unchecked` ve aksi durumda
`Tier1_Epoch`.

Derleyicinin gerçekten atadığı referans başına katman, `crates/verum_cbgr`
içindeki üç varyantlı `CbgrTier` türüdür; ikisinin neden birebir
örtüşmediği için bkz. [çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers).
Aşağıdaki dört varyant bu alanın kendi numaralandırmasıdır:

| Varyant           | Referans çözme başına tasarım bütçesi | Güvence                                      |
|-------------------|---------------------------------------|----------------------------------------------|
| `Tier0_Full`      | < 15 ns hedef                         | Tam CBGR: nesil + dönem + sınırlar           |
| `Tier1_Epoch`     | ~8 ns bütçe                           | Yalnızca nesil + dönem                       |
| `Tier2_Gen`       | ~3 ns bütçe                           | Yalnızca nesil                               |
| `Tier3_Unchecked` | 0 ns                                  | Çalışma zamanı denetimi yok (`unsafe` gerektirir) |

Tekil referanslar için derleyici, sağlamlığını kanıtlayabildiği en
düşük `CbgrTier` katmanını seçer. Bu seçimi yönlendiren kaçış analizi
(escape analysis) için bkz. [CBGR iç yapısı](/tr/docs/architecture/cbgr-internals).

### Çatallama (fork) semantiği (alt görevler) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // fresh generation
        send_boundary:       true,                // marks cross-task
        send_boundary_count: 0,
    }
}
```

Bir alt görev ayırıcıyı miras alır ve kendi nesil izleyicisiyle başlar.
Çatallama, `send_boundary` bayrağını ayarlar.

Her `Shared<T>` ayırması kendi güçlü ve zayıf sayaçlarını taşır. Yeni
bir sahip bir olan güçlü sayaçla başlar. Sahibi klonlamak bu sayacı
ikiye çıkarır. Klonlanan sahip bloğundan çıktığında sayaç bire döner.

## Sütun 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Değer sağlama ve alma {#providing-and-retrieving-a-value}

Mevcut bir değerden bir `CapabilityLoan<T>` oluşturun ve bu tutucuya
bir referansı `provide` işlevine geçin. Bir bağlama, tutucuyu ödünç
alınmış durumda tutar. Hem tutucu hem de değeri ortamın son kullanımına
kadar yaşamalıdır. `get<T>()` işlevi `Maybe<&T>` döndürür ve istenen
türü tutucu tarafından kaydedilen türle karşılaştırır. Özdeş alanlara
sahip farklı bir kayıt farklı bir türdür. Bu denetimli aramanın yerel
derlemesi çalışma zamanı tür sınamasında durur. Yorumlayıcı bunu kaynaktan
derlenmiş ve kaydedilmiş bayt kodunda destekler.

### Numaralı yuvalar {#numbered-slots}

`set_slot`, türlendirilmiş bir tutucuyu açık bir dizine kurar.
`get_slot<T>`, yuva sınırlarını ve kaydedilen türü denetler. Numaralı
girdiler ve dinamik girdiler ayrı haritalara sahiptir. Bir arama bir
değere erişmeden `Maybe.None` döndürebilir.

### Bağlamaları çatallama {#forking-bindings}

`fork()` her iki bağlama tablosunu da kopyalar. Üst ve alt aynı sağlanan
değeri okuyabilir. Bir alt öğenin bağlamasını değiştirmek üst tabloyu
bozulmadan bırakır. Tablolardan herhangi biri ona başvurduğu sürece
özgün tutucu canlı kalmalıdır.

## Sütun 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Gözetim ağacıyla tümleşik hata toleransı. Temel ayrıntı, yaygın
durumların yığın (heap) üzerinde değil **satır içi** olarak
saklanmasıdır: sıcak yol sıfır ayırma öder.

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` — 64 bayt {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // up to 24 UTF-8 bytes inline
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // for half-open trial
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Her ortam sekiz adet sıkı `EnvInlineCircuitBreaker` yuvasına ve bir
taşma tablosuna (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`)
sahiptir. Sıkı bir yuva en fazla 24 UTF-8 baytlık bir hizmet adını,
16 bitlik başarısızlık (`<= 65535`) ve deneme (`<= 65535`) sayaçlarını ve
milisaniye cinsinden 32 bitlik bir bekleme süresini (`<= 4294967295`)
tutar. Daha geniş ilkeler, daha uzun adlar ve ek girdiler taşma
haritasına taşar; satır içi bir hizmeti sıkı sınırların dışındaki
parametrelerle yeniden kaydetmek, satır içi yuvasını kaldırır ve onu
`overflow` içine taşır. Hizmetler `register_circuit_breaker` ile
kaydedilir ve kayıtlı olmayan bir ad için `Maybe.None` döndüren
`get_circuit_breaker` ile sorgulanır.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 bayt {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // used for per-error-type lookup
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Dört yuva satır içi yeniden deneme ilkelerini tutar (`core/runtime/env.vr`
içindeki `RecoveryContext` içinde `EnvInlineRetryPolicy`, yukarıdaki
`backoff_strategy`, `jitter_factor` ve `_padding: [Byte; 12]` düzenini
kullanır; `core/runtime/recovery.vr`, `backoff_type`, `jitter_type`,
`jitter_value` ve `_padding: [Byte; 11]` ile ayrı bir 32 baytlık
`InlineRetryPolicy` tanımlar). İsteğe bağlı `retry_policies_overflow`
haritası ortama aittir.

### Kalıtım kuralları {#inheritance-rules}

Bir alt ortam gözetmeni ve yeniden deneme ayarlarını miras alır. Boş bir
kesici tablosu ve erteleme yığını ile başlar. Üst ortam kendi
tablolarını korur.

### Ertelenmiş işleyiciler {#deferred-handlers}

`push_defer`, bu ortama bir `fn()` kaydeder. `run_defers()`, işleyicileri
ters kayıt sırasıyla kaldırır ve her birini bir kez çağırır. Bu açık
yığın, dilin sözlüksel `defer` yapısından bağımsız olarak çalıştırılabilir.

## Sütun 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

Yeni oluşturulan bir ortamın kendi görev kimliği vardır. Bir çatallama
üst kimliği kaydeder, yapılandırılmış hizmetleri miras alır ve kendi
görev yerel depolamasıyla başlar. Tek başına bir kök, yürütücüyü ve G/Ç
sürücüsünü boş bırakır.

## Yalıtım modelleri {#isolation-models}

`Shared`, `SendOnly` ve `Full` ortam ayarlarıdır. Bir `SupervisorSpawnConfig`
içinde yalıtım veya öncelik geçersiz kılması ayarlamak kapsamlı bir alt
öğeyi tanımlar. Ayrılmış gönderim API'si, zamanlayıcısının uygulayamadığı
ayarlar için geleceği (future) çağırıcıya geri döndürür.

## Çalışma zamanı profilleri {#runtime-profiles}

Standart kütüphane, `core/runtime/` ve `core/sys/` genelinde
`@cfg(runtime = "...")` ile etiketlenmiş **altı çalışma zamanı profili**
etrafında düzenlenmiştir. Taksonomi **[Çalışma zamanı katmanları ve profilleri](/tr/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**
ile eşleşir:

:::caution{title="Çalışma zamanı profili seçimi"}
Bu altı profil standart kütüphanenin amaçlanan taksonomisini tanımlar ve
modüller buna göre `@cfg(runtime = "...")` özniteliklerini taşır. Bir
profili seçmek için CLI bayrağı veya `[build] runtime` bildirim anahtarı
yoktur ve desteklenmeyen özelliklerin derleme zamanında reddedilmesi
(`no_heap` altında `Heap<T>` bağlamayı reddetmek gibi) gerçeklenmemiştir.
Standart kütüphane ön derleyicisi `verum_compiler::module_utils` içindeki
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` aracılığıyla `embedded`
ve `none` profillerini hariç tutarken, diğer dördü derlenmiş hâlde kalır.
:::

| Profil | Yürütücü | Yığın (Heap) | İş parçacıkları | G/Ç sürücüsü | Kullanım durumu |
|---|---|---|---|---|---|
| `full` | İş çalma (work-stealing) | Sistem ayırıcısı | İşletim sistemi iş parçacıkları | `io_uring` / `kqueue` / IOCP | Sunucular, CLI'lar, masaüstü uygulamaları |
| `single_thread` | İşbirlikçi | Sistem ayırıcısı | Yalnızca mevcut | Tek iş parçacıklı reaktör | WASM, tarayıcı, gömülü tek çekirdek |
| `no_async` | — | Sistem ayırıcısı | İşletim sistemi iş parçacıkları | Engellemeli POSIX / Windows | Toplu iş araçları, future olmayan CLI'lar |
| `no_heap` | İşbirlikçi | Yalnızca yığın (stack) | Yalnızca mevcut | Yalnızca yoklama | Gerçek zamanlı, güvenlik kritik |
| `embedded` | — | Yalnızca yığın (stack) | Yalnızca mevcut | Yalnızca MMIO / yazmaçlar | Mikrodenetleyiciler, bağımsız (freestanding) |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Yalnızca yığın (stack) | Yalnızca mevcut | Yok | Hiç çalışma zamanı yok — `core/sys/no_runtime.vr` |

`core/runtime/config.vr` içinde `FullRuntime`, `SingleThreadRuntime` ve
`SyncRuntime`, `PlatformIOEngine` aracılığıyla `RuntimeIoDriver`
protokolünü gerçekler (`submit` sırasında sahipli, tek teslimatlı
kuyruğa alınmış tamamlamalarla sınırlı engellemeli aktarımlar);
`@cfg(any(runtime = "no_heap", runtime = "embedded"))` ise hem `no_heap`
hem de `embedded` profillerini `EmbeddedRuntime` (`StackAllocator<4096>`,
`NoopExecutor`, `NoopDriver`) ile eşler.

## Kapsam ve görev yaşam döngüsü {#scope-and-task-lifecycle}

`core.runtime.is_initialized()`, çağıran iş parçacığının etkin bir
çalışma zamanı kapsamı içinde olup olmadığını bildirmek için
`ctx_has(RUNTIME_SCOPE_SLOT)` (`12_u8` yuvası) sınamasını yapar. `run`,
`run_operation` (`RuntimeOperation` üzerinde) ve `with_runtime<R, F>`,
iş parçacığı yerel bir bağlam çerçevesini iten ve jetonunu
`RUNTIME_SCOPE_SLOT` içine kuran doğrusal (affine) bir `RuntimeFrame`
içine girerek `Result<(), RuntimeScopeError>`
(`Initialization(RuntimeInitError) | Context(SysContextError)`) döndürür.
`with_runtime` ayrıca ilklendirilmiş profili, `Drop` işlevi geri çağrı
ve ortam çıkışından sonra `profile.shutdown()` çalıştıran doğrusal bir
`RuntimeOwner<R>` içine sarar. İç içe kapsamlar bağımsız çerçeveler iter
ve ayrı ortamlar alır; dönüşte veya geri sarmada (unwind) yorumlayıcı
önceki iş parçacığı yerel bağlam yuvalarını geri yükler. Yerel bir geri
sarma geri çağrıya ulaşmadan önce başarısız olabilir.

Ortam, kapsama özgü geri çağrıya ortam düzeyinde küresel bir arama veya
ayrı giriş/çıkış işlevleri aracılığıyla açılmak yerine doğrudan
`&mut ExecutionEnv` olarak geçirilir. `ExecutionEnv`; `id()`,
`parent_id()`, `age_nanos()`, `memory()` / `memory_mut()`,
`capabilities()` / `capabilities_mut()`, `error_recovery()` /
`error_recovery_mut()`, `concurrency()` / `concurrency_mut()` ve
`cleanup()` (ayrıca `Drop` tarafından otomatik olarak çağrılır)
yöntemlerini sunar.

`SupervisorSpawnConfig.apply_to_env(parent.fork())`, türlendirilmiş
bağlamaları ve desteklenen ortam ayarlarını kapsamlı bir alt öğeye
uygular. Döndürülen ortam sağlayıcı ödünç almalarını korur ve onların
kapsamında kalır. Ayrılmış gönderim, etkin `AsyncRuntime` ve türlendirilmiş
bir `JoinHandle` kullanır. Reddedilen bir gönderim, özgün geleceğini
`ConfiguredSpawnError` aracılığıyla geri döndürür. Bkz.
[standart kütüphane çalışma zamanı başvurusu](/tr/docs/stdlib/runtime#execution-environment-runtime-env).

Dil düzeyinde bağımlılık enjeksiyonu ve eşzamansız yoklamanın kendi
API'leri vardır. Bir uygulama `provide` ve `using` yapılarından bağımsız
olarak açık yetenek bağlamalarını kullanabilir.

## Bayt kodu ve işletim sistemi sınırı {#zero-ffi-execution-path}

Çalışma zamanı, işletim sistemi işlemlerini
`crates/verum_vbc/src/instruction.rs` içinde tanımlanan **VBC içsel
işlemleri ve sistem işlem kodları** aracılığıyla modeller. Aşağıdaki
tablolar bayt kodu sınırını tanımlar; tek başlarına bir yorumlayıcı
işleyicisinin veya yerel alçaltmanın işletim sistemine nasıl ulaştığını
belirlemezler.

### Doğrudan sistem işlem kodları (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| İşlem kodu | Ad | Rol |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Ham Linux sistem çağrısı: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Bellek eşleme bölgesi (`sys.mmap`) |
| `0xE2` | `Munmap` | Bellek eşlemesini kaldırma bölgesi (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Atomik yükleme (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Atomik saklama (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Atomik karşılaştır-ve-değiştir (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Bellek çiti (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Etkin G/Ç motoruna (`io_uring`, `kqueue`, IOCP) G/Ç işlemleri gönderme |
| `0xE8` | `IoPoll` | Tamamlamalar için etkin G/Ç motorunu yoklama |
| `0xE9` | `TlsGet` | İş parçacığı yerel depolama yuvasını okuma |
| `0xEA` | `TlsSet` | İş parçacığı yerel depolama yuvasına yazma |

### Genişletilmiş sistem ailesi geçitleri (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Genişletilmiş sistem aileleri zarflı kodlama kullanır:
`[opcode][sub_op:u8][len:varint][operands...]`:

| İşlem kodu | Geçit | Alt işlem kodu numaralandırması | Kapsanan işlemler |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Monotonik/gerçek zamanlı/CPU saatleri (`clock_gettime`), `nanosleep`, milisaniye uyku, x86_64 `rdtscp` |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, ortam/argv, bağlam yuvası işlemleri, G/Ç hazırlık beklemeleri, katman içgözlemi, yığın izleri |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Apple/Mach işlemleri: `vm_allocate` / `vm_deallocate` / `vm_protect`, Mach semaforları, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | Çapraz platform `futex` / `__ulock_wait`, döngü kilitleri (spinlocks), iş parçacığı park/unpark, bekleme grupları, atomik RMW, iş parçacığı/derleyici çitleri, TLS yuva işlemleri |

Bir cog'un bayt kodu ve bildirilen yetenekleri çevrimdışı olarak
doğrulanabilir. Bu doğrulama, yorumlayıcının veya üretilen
çalıştırılabilir dosyanın bağımlılıklarını kanıtlamaz. Konak yorumlayıcı
işleyicileri temel işletim sistemi kütüphanelerini kullanabilir; üretilen
AOT kodu katı hedef libc’siz (zero-libc) sınırını karşılamalıdır ve
hiçbir katman Verum işlemleri için proje tarafından yazılmış C/C++ ara
katmanları kullanamaz. Her iki katman da aynı bildirilen işlem
semantiğini gerçeklemelidir. Bkz.
[ayrı konak ve AOT yapıt denetimleri](/tr/docs/architecture/no-libc-architecture).

## Ayrıca bkz. {#see-also}

- **[Çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)** —
  yorumlayıcı/AOT seçimi ve θ+ yapısının her biriyle nasıl etkileştiği.
- **[Eşzamansız ve eşzamanlılık](/tr/docs/language/async-concurrency)** —
  dil düzeyinde zamanlama ve birleştirme.
- **[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals)** —
  MemoryContext semantiği.
- **[Bağlam sistemi](/tr/docs/language/context-system)** —
  CapabilityContext semantiği.
- **[Hata yönetimi](/tr/docs/language/error-handling)** —
  RecoveryContext semantiği ve gözetim ağacı.
- **[stdlib → çalışma zamanı](/tr/docs/stdlib/runtime)** — kullanıcıya
  açık API'ler (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
