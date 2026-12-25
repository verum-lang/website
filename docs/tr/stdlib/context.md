---
sidebar_position: 1
title: context
description: "Kapsamlar, sağlayıcılar, katmanlar, 10 standart bağlam, eşzamansız yayılım — `using` / `provide` yapılarının çalışma zamanı tarafı."
status: partial
locale: "tr"
canonicalId: "stdlib/context"
canonicalSha256: "16b674b070db8cad"
slug: "/tr/docs/stdlib/context"
---

# `core.context` — Bağımlılık enjeksiyonu temel öğeleri {#core-context-dependency-injection-primitives}

Dil düzeyindeki bağlam sisteminin çalışma zamanı tarafı. Kullanıcılar
`using [...]` ve `provide ... = ... in { ... }` aracılığıyla etkileşim kurar;
buradaki türler derleyicinin bu yapıları indirdiği türler ile sağlayıcılar,
katmanlar ve kapsamlar oluşturmaya yönelik türlenmiş bir API'dir.

Şemsiye modül; kapsamları, sağlayıcıları, bağlam hatalarını ve standart bağlam
türlerini yeniden dışa aktarır. Katman birleştirme derleyici tarafından ele alınır.

Kullanıcıya yönelik kılavuz için **[Dil → bağlam sistemi](/tr/docs/language/context-system)**
sayfasına bakın. Derleme zamanı meta bağlamları için **[stdlib → meta](/tr/docs/stdlib/meta)**
sayfasına bakın.

## Modül durumu {#module-status}

Bağlam desteği kısmidir. Kapsamlı bir geri çağırım (callback) eşzamanlı olarak
çalışır. Derleyici, gövdesindeki her çağrının ve temizlemenin askıya alınmadan
(suspend) tamamlandığını saptayamazsa bir geri çağırımı reddedebilir. Bu durum
bazı hata bildirme yollarını da içerir.

Derleyici bir yazma işleminden sonra saklanan başvuruların yaşam süresini
saptayamazsa bir sağlayıcı da reddedilebilir. `get_ref()` üzerinden yapılan
okumaları geçerli önbelleklenmiş değerin yaşam süresi içinde tutun.

## İki düzeyde bağımlılık enjeksiyonu (DI) {#two-levels-of-di}

| Düzey | Çözümleme | Ek yük | Kullanım alanı |
|---|---|---|---|
| **Statik** (`@injectable` / `inject`) | derleme zamanı | 0 ns | tekiller (singleton), iyi bilinen arka uçlar |
| **Dinamik** (`context Name` / `provide` / `using`) | görev-yerel yuvalar | ~2–30 ns | istek kapsamlı, geç bağlanan, testte taklit edilebilir |

### Statik — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — derleme zamanında çözümlenir
}
```

### Dinamik — `provide` / `using` {#dynamic-provide-using}

```verum
context Logger { fn info(&self, msg: Text); ... }

fn handle(req: Request) using [Logger, Database] {
    Logger.info(f"handling {req.path}");
    Database.query("SELECT ...")?
}

fn main() {
    provide Logger = ConsoleLogger.new(),
            Database = connect_db() {
        handle(request);
    };
}
```

---

## Kapsamlar (`scope.vr`) {#scopes-scope-vr}

```verum
type Scope is
    | Singleton     // program başına bir örnek
    | Request       // görev ağacı başına bir örnek
    | Transient;    // her enjeksiyon noktasında yeni örnek
```

### Kapsam hiyerarşisi kuralları {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>en uzun ömürlü · program başına bir adet</i>"]
    R["<b>Request</b><br/><i>görev ağacı başına bir adet</i>"]
    T["<b>Transient</b><br/><i>her enjeksiyon noktasında yeni</i>"]
    S --> R --> T
```

Bir kapsam yalnızca eşit veya daha uzun yaşam süresine sahip kapsamlara
bağımlı olabilir:

| Bağımlı kapsam | Bağımlı olabileceği kapsamlar |
|-----------------|-------------------------------|
| `Singleton` | Yalnızca `Singleton` |
| `Request` | `Singleton`, `Request` |
| `Transient` | herhangi biri |

Bunun ihlali bir derleme zamanı hatasıdır. Yukarıdaki `ScopeViolation`, derleyici
tanı kodlarından ayrı bir çalışma zamanı `ContextError` varyantıdır.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// `provide ... in { ... }` sözlüksel iç içe geçmesi için çalışma zamanı
// derinlik izleme kaydı. `root()` derinlik 0'dır; `enter()` depth+1 konumunda
// YENİ bir kapsam döndürür (alıcıyı değiştirmez).
type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // depth 0, parent 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // üst derinlik (LIFO temizleme için)
}
```

---

## Hata türü (`error.vr`) {#error-type-error-vr}

Beş varyantın genel (public) alanları vardır. Bir hatanın açıklaması için
`message()` işlevini çağırın.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError`, **çalışma zamanı** hata türüdür (bir bağlam çözümlenemediğinde
veya sağlanamadığında döndürülür/yayılır):

| Varyant | Ne zaman |
|---|---|
| `NotFound` | bağlam geçerli ortamda mevcut değil |
| `NotProvided` | `using [X]` bildirildi ancak bu çağrıya hiçbir `provide X` ulaşmadı |
| `TypeMismatch` | sağlanan değerin türü bildirilen bağlam türüyle eşleşmiyor |
| `CircularDependency` | sağlayıcılar arasındaki bağımlılık çizgesinde bir döngü var |
| `ScopeViolation` | daha uzun ömürlü bir kapsam daha kısa ömürlü bir kapsama bağımlı |

Bunlar, tür denetleyicisinin (`crates/verum_types` içinde) statik
`@injectable` / `using` çözümlemesi için ürettiği **derleme zamanı** tanı
kodlarından ayrıdır: **E611** (doğrudan) ve **E609** (geçişli) *negatif bağlam*
`!Ctx` ihlalleri, **E608** (dışlanmış bir bağlam kullanılıyor) ve **E808** (tek
bir kapsamda aynı bağlam için yinelenen `provide`). Kodlar, yetkili kaynak olan
`crates/verum_error/src/registry.rs` içindeki kodlardır. Çalışma zamanı
`ContextError` varyantları ile bu derleme zamanı kodları arasında 1'e 1 bir
eşleme yoktur — farklı katmanlarda yaşarlar.

---

## Sağlayıcılar (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — önbelleklemeli tembel fabrika {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // fabrikadan oluştur
    fn of(value: T) -> Self;              // önceden hesaplanmış değerden oluştur
    fn get(&mut self) -> T;               // çözümle (tembel; sonucu önbelleğe alır)
    fn get_ref(&mut self) -> &T;          // çözümle + klonlamadan ödünç al
    fn is_resolved(&self) -> Bool;
    fn reset(&mut self);

    // Functor / monad birleştirme (hevesli: önce self'i çözümle, sonra f'yi uygula).
    fn map<U: Clone, F: fn(T) -> U>(&mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(&mut self, f: F) -> Provider<U>;
}
```

`reset()` sağlayıcıyı çözümlenmemiş olarak işaretler. `Provider.new(factory)`
için önbelleklenmiş değeri serbest bırakır ve bir sonraki okuma fabrikayı
yeniden çağırır. `Provider.of(value)` için sağlanan değeri saklar ve bir
sonraki okuma onu yeniden çözümlenmiş olarak işaretler. `get()` sahip olunan
bir klon döndürür. `get_ref()` üzerinden ödünç alınan bir değerin kullanımı,
sağlayıcı sıfırlanmadan önce tamamlanmalıdır.

`map` / `flat_map` **heveslidir (eager)**: `self` değerini çözümler
(fabrikasını çalıştırarak) ve `f` işlevini hemen uygular; önceden çözümlenmiş
bir `Provider<U>` döndürür. Türetilmiş sağlayıcıya ilk erişilene kadar `f`'yi
erteleyen tembel bir varyant, ortam yakalayan kapanışlar (closures) gerektirir
ve kullanılamaz.

### `ScopedProvider<T>` — bir kapsamda sağlar ve temizler {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
type ScopedProvider<T> is { slot_id: Int, value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // body süresi boyunca değeri yükler
    // Hata verebilen gövde: yuva Result döndürülmeden ÖNCE çıkarılır,
    // böylece temizlik hem Ok hem Err durumunda gerçekleşir (`?` ile yayılım güvenlidir).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Bir bağlama oluşturmak için `ScopedProvider.new` kullanın. İç içe çalıştırmalar
aynı yuvadaki dış değeri geçici olarak gölgeler. Geri çağırım döndüğünde, bir
hata ürettiğinde veya geri sarıldığında (unwind) üst değer yeniden görünür
olur. Yuva köprüsü bir makine sözcüğü taşır. Tam sayı yükleri kullanın ve her
değeri sağlamak için kullandığınız türle geri alın. Bu arayüz üzerinden genel
nesne sahipliği aktarımı desteklenmez.

### Çalışma zamanı erişimcileri {#runtime-accessors}

Derleyicinin `using [Logger]` içindeki `Logger.info(...)` gibi çağrılar için
ürettiği işlevler bunlardır:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // O(1) yuva okuması, ~2 ns
has_context(slot_id: Int) -> Bool
```

Dilin bağlam köprüsü çalışma zamanı yuvalarını kullanır. Açıkça bir
`core.runtime.env.CapabilityContext` oluşturan uygulamaların kendi bağlama
tablosu vardır.

---

## `Layer` — bildirimsel bağlama (`layer.vr`) {#layer-declarative-wiring-layer-vr}

Katmanlar, modüler uygulama birleştirme için birden çok `provide` bağlamasını
gruplar. Derleyici katmanlar arası bağımlılıkları çözümler ve en uygun
başlatma sırasını üretir.

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="Katman adları uygulamaya, bağlamlar kütüphaneye aittir"}
`core/context/standard.vr` dokuz bağlam bildirir — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — ve
`layer` gerçek bir sözdizimidir (`grammar/verum.ebnf`, `layer_def`). Örneğin
bunların İÇİNE bağladığı türler size aittir: `QueryExecutor`, `Migrations`,
`PrometheusMetrics` ve `ConsoleLogger` `core/` içinde değildir ve bir katman
tam da kendi türlerinizi adlandıracağınız yerdir.

```verum
// core tarafından değil, uygulama tarafından bildirilir.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

`+` ile birleştirin (soldan sağa; derleyici bağımlılık sırasını çözümler ve
derleme zamanında döngüleri tespit eder):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // her `provide` bağlamasını bağımlılık sırasıyla açar
    run_server();
}
```

:::note{title="Yalnızca belge modülü"}
`core/context/layer.vr` **hiçbir Verum türü içermez** — `layer { … }` ve
`layer A = B + C;` `crates/verum_compiler` içinde indirgenen *derleyici*
yapılarıdır (`layer_def` / `layer_expr` dilbilgisi). Standart kütüphanede
çalışma zamanı `Layer.new().with_singleton(...).run(...)` kurucu türü yoktur;
değer düzeyinde bir `Layer` kurucusu şu anda sağlanmamaktadır (bkz.
[`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)).
:::

---

## 10 standart bağlam {#the-10-standard-contexts}

Tümü `context protocol` yapılarıdır — programınızın en üstünde somut bir
gerçeklenim sağlarsınız. Her biri aynı örüntüyü izler: `using [Name]` ile
bildirin, `provide Name = impl` ile sağlayın.

Dokuzu `core/context/standard.vr` içinde bildirilmiştir; `Random` ise
`core/context/random.vr` içinde yer alır.

### `Logger` — yapılandırılmış günlükleme (9 yöntem) {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel`, bağlam sisteminin günlük önem düzeyidir (`Trace | Debug |
Info | Warn | Error | Fatal`) — (`Fatal` içermeyen) `core.base.log.LogLevel`
türünden ayrıdır. Bu yineleme kasıtlıdır: farklı hedef kitleler, farklı varyant
kümeleri.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // severity() tersi
}
```

`from_severity`, `0..=5` aralığında `severity()` ile gidiş-dönüş eşleşir
(`from_severity(l.severity()) == Some(l)`) ve aralık dışındaki herhangi bir
sıra sayısı için `Maybe.None` döndürür — bir düzeyi sıra sayısı olarak
(ör. bir Prometheus etiketi gibi) serileştirmek için kullanışlıdır.

`ContextLogRecord`; `level`, `message`, `target`, `timestamp` ve `fields`
alanlarını sunar. Son alan, `(Text, Text)` türünde anahtar-değer çiftlerinden
oluşan bir liste tutar.

### `Database` — ilişkisel erişim (6 yöntem) {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryResult`, `rows` ve `rows_affected` alanlarını sunar. Her `QueryRow`,
`columns` ve `values` alanlarına sahiptir. Eşleşen ilk sütun adı `get` için
dizini belirler. Hem `get` hem de `get_index`, mevcut olduğunda ödünç alınmış
bir değer döndürür. Eksik bir sütun, o dizinde eksik bir değer veya veritabanı
null değeri `Maybe.None` üretir.

### `Auth` — kimlik doğrulama ve yetkilendirme (4 yöntem) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser`; `id`, `name` ve `roles` alanlarını sunar. Rol listesindeki üyeliği
sınamak için `has_role` çağrısı yapın.

### `Config` — uygulama yapılandırması (5 yöntem) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — anahtar-değer önbellekleme (5 yöntem) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — sayaçlar, göstergeler, histogramlar (5 yöntem) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — dağıtık izleme (5 yöntem) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> Span;
    fn end_span(span: Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — test edilebilir zaman (3 yöntem) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Taklit edilebilir: testlerde `provide Clock = FakeClock.at(epoch())`.

### `Random` — test edilebilir rastgelelik (5 yöntem) {#random-testable-randomness-5-methods}

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — test edilebilir dosya işlemleri (8 yöntem) {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## Eşzamansız yayılım kuralları {#async-propagation-rules}

Bir görev başlatıldığında veya askıya alındığında bağlam yığınına ne olur?

| Olay | Davranış |
|---|---|
| `spawn task` | alt görev üst görevin bağlam yığınını klonlar |
| `.await` | bağlam yığını askıya alma boyunca korunur |
| üreteç `yield` / sürdürme | yığının `yield` anında anlık görüntüsü alınır, sürdürülürken geri yüklenir |
| kanal `send` / `recv` | yayılım **yoktur** — kanallar veri borularıdır |
| `nursery { spawn ... }` | her alt görev nursery'nin yığınını miras alır |
| `provide X = v in { ... }` | `v` blok boyunca yüklenir, çıkışta bağlaması kaldırılır |

`runtime.ctx_bridge` içinde `env_ctx_get`, `env_ctx_set`, `env_ctx_end`
aracılığıyla gerçeklenir.

---

## Negatif ve dönüştürülmüş bağlamlar {#negative-and-transformed-contexts}

`using [...]` yapısının gelişmiş biçimleri:

```verum
// Negatif — bu kapsamda IO kullanımını açıkça yasakla
fn pure_compute() using [!IO] { ... }

// Dönüştürülmüş — yetkileri daralt
fn audit(db: &Database) using [Database.readonly()] { ... }

// Koşullu — yalnızca bir cfg bayrağı ayarlıysa istenir
fn optionally_log() using [Logger if cfg.debug] { ... }

// Takma adlı — aynı türden birden çok bağlam
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Negatif bağlamlar derleme zamanında zorunlu kılınır: `using [!IO]` bildiren
bir işlev, `using` tümcesi `IO` içeren hiçbir işlevi geçişli olarak
çağıramaz. İhlaller **E611** (doğrudan) veya **E609** (geçişli) üretir.

---

## CapabilityContext iç yapısı {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext`, numaralandırılmış yuvalar için bir
tablo ile `TypeId` ile anahtarlanmış ikinci bir tabloya sahiptir. Her girdi,
türlenmiş bir `CapabilityLoan` ödünç alır. Tutucu ve özgün değeri tüm
okumalar boyunca canlı kalmalıdır.

```verum
type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Çatallama (fork) anlambilimi {#fork-semantics}

`parent.fork()` her iki tabloyu da kopyalar. Alt üzerinde `provide(&loan)`
çağırmak, yeni bağlamaya sahip bir alt döndürür. `get<T>()` türlenmiş bir
dinamik girdiyi okur ve `get_slot<T>(slot)` ise `set_slot` ile yüklenen bir
girdiyi okur. Eşleşmeyen bir istenen tür `Maybe.None` üretir. Üst, kendi
bağlamalarını korur. [Çalışılmış bir örnek](/tr/docs/stdlib/runtime#execution-environment-runtime-env)
üst ve alt üzerinden iki farklı kotayı okur.

---

## Çapraz başvurular {#cross-references}

- **[Dil → bağlam sistemi](/tr/docs/language/context-system)** — kullanıcı düzeyinde yüzey.
- **[Dil → bağlam sistemi → meta bağlamlar](/tr/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — derleme zamanı yansıması.
- **[Stdlib → meta](/tr/docs/stdlib/meta)** — 14 meta yetki bağlamı.
- **[Stdlib → runtime](/tr/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Mimari → yürütme ortamı](/tr/docs/architecture/execution-environment)** — dört temel sütunun nasıl birleştiği.
