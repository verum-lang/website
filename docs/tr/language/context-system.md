---
sidebar_position: 14
title: Bağlam Sistemi
description: "Verum belgeleri: Bağlam Sistemi."
locale: "tr"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/tr/docs/language/context-system"
---

# Bağlam Sistemi {#context-system}

Bağlam sistemi, ortam durumunu — globaller, iş parçacığı-yereller,
tekil nesneler (singletons), "sihirli" bağımlılık enjeksiyonu — türlenmiş,
açıkça bildirilmiş yeteneklerle değiştirir.

## İki düzey {#two-levels}

Verum birbirini tamamlayan iki DI mekanizması sunar.

:::info{title="Hangi bağlamlar halihazırda mevcuttur"}
`using [...]` ifadesinin kabul etmesi için bir bağlamın **bildirilmiş**
olması gerekir — aksi halde `error<E605>: undefined context` hatası
verir.

Sıradan kodda en sık başvuracağınız on bağlam `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`
(tümü `core/context/standard.vr` içinde) ve `Random`'dır
(`core/context/random.vr`). Bkz.
[stdlib → bağlam](/tr/docs/stdlib/context#the-10-standard-contexts).

**Diğer bağlamlar da mevcuttur.** Bildirimlerini şununla listeleyin:

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

On dosyada otuz dört bildirim vardır. On standart çalışma zamanı
bağlamının (`core/context/standard.vr` içindeki `context Logger` ile
birlikte `core/base/log.vr` içindeki `context type Logger is protocol`
dahil) yanı sıra: `core/meta/contexts.vr` içinde on dört derleme zamanı
bağlamı — `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`,
`StageInfo`, `MacroState`, `MetaRuntime`, `MetaBench`, `BuildAssets`,
`CodeSearch`, `DepGraph`, `ProjectInfo`, `Schema`, `SourceMap` — otomatik
türev alma için üç tane (`AutodiffContext`, `GradientTape`,
`GradientAccumulation`), dağıtık iş için iki tane (`RdmaContext`,
`Supervision`), ayrıca `PrecisionMode`, `ComputeDevice`,
`AllocationContext` ve `Benchmark`. Kendi bağlamınızı yalnızca bu
listeyi kontrol ettikten sonra bildirin.

Bu sayfalarda karşılaşacağınız diğer her ad — `IO`, `Http`, `Store`,
`Network` ve benzerleri — **örneğin kendisi için bildirdiği** bir
bağlamdır. Bunlar açıklayıcı örneklerdir, hazır sunulmaz: kapsamda bir
`context Http { ... }` olmadan `using [Http]` yazmak hatadır. Birini
bildirmek tek satırdır:

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

Ayrıca bu örneklerdeki `IO` adının, hesaplama özelliği olan `IO` değil,
bir bağlam adı olduğunu da unutmayın. Özellikler (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`) derleyici tarafından çıkarılır ve hiçbir zaman
bir `using` yan tümcesinde görünmez.
:::

### Düzey 1: statik `@injectable` {#level-1-static-injectable}

Sıfır çalışma zamanı maliyetli derleme zamanı bağımlılık enjeksiyonu.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

`inject Logger` ifadesi derleme zamanında çözümlenir. Derleyici enjektör
grafını dolaşır, kapsama göre singleton / request / transient örneklerini
bir araya getirir ve `process` işlevine önceden oluşturulmuş `&Logger`
örneğini teslim eder.

### Düzey 2: dinamik `provide` / `using` {#level-2-dynamic-provide-using}

Bir işlev çalışma zamanı bağımlılıklarını `using` ile bildirir. Çağıran
taraf ise gerçekleştirimi `provide` ile seçer. Bir bağlam protokolü için,
sağlanan değer o protokolü gerçekleştirmelidir. Genel bir sağlayıcı bunu
bildirdiği sınır aracılığıyla kurabilir.

Bir bağlam `unsafe fn` ile bir işlem bildirebilir. Onu çağırmak veya
işlev değeri olarak almak `unsafe` bir blok ya da `unsafe` bir işlev
gövdesi gerektirir. Bağlamı `provide` ile sağlamak bu gereksinimi
yürürlükte tutar. Aynı sağlayıcı üzerindeki güvenli işlemler güvenli
koddan çağrılabilir kalır.

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

Burada içteki çağrı `Mirror`'dan okur. O bloktan çıkıldığında bir sonraki
çağrı yeniden dıştaki `Local`'dan okur. Bir sayı veya ilgisiz bir `read`
yöntemine sahip bir tür sağlamak `provide Store` noktasında derleme
hatası üretir.

`context Storage { fn read(key: Int) -> Int; }` gibi düz bir bağlam,
somut sağlayıcının erişilebilir yöntemlerini kullanır. Derleyici gerekli
her yöntemi o sağlayıcının tür argümanlarına, alıcı izinlerine,
parametre ve sonuç türlerine ve bildirilen bağımlılıklarına karşı
denetler.

Bir bağlam takma adı üzerinden yapılan çağrılar, `provide` noktasında
seçilen yöntemleri kullanır. Bu örnekte `lookup()` iç bloktan önce `12`,
içinde `22` ve sonrasında yeniden `12` döndürür. `scoped_reads()` ise
`46` döndürür.

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

Bir sağlayıcı, genel bir türün somut bir örneklendirmesi olabilir.
`echo<T>(value: T) -> T` gibi kendi tür parametresini tanıtan bir yöntem,
kaynak denetiminden geçebilir ve düz bir bağlama yüklendiğinde bayt kodu
doğrulamasında başarısız olabilir.

Sağlayıcılar sözcüksel kapsama (lexical scope) sahiptir.
`provide Context = value;` çevreleyen bloğun sonuna kadar sürer;
`provide Context = value in { ... }` yalnızca o gövde boyunca sürer.
İç içe bir sağlayıcı dıştaki değeri gölgeler; erken dönüş dahil çıkışta
dıştaki değer geri yüklenir. Aynı kapsamdaki yinelenen sağlayıcılar ve
bildirilmemiş bağlam adları reddedilir.

İç içe adlandırılmış bir işlev kendi bağımlılıklarını `using [...]` ile
bildirir veya kendi gövdesi içinde sağlayıcılar yükler. Bu işlevin
bildirildiği yerde etkin olan bir sağlayıcı, sözleşmesinin bir parçası
haline gelmez. Çağrılar, çağrı yerinde etkin olan sağlayıcıyı kullanır.

## İkisi arasında seçim yapma {#choosing-between-the-two}

| Statik `@injectable` kullanın | Dinamik `provide`/`using` kullanın |
|-------------------------------|------------------------------------|
| Tekil (singleton) / iyi bilinen arka uçlar | İstek kapsamlı veya çalışma zamanında seçilen |
| Sıfır ek yük gerektiğinde | Esnek geç bağlama kabul edilebilir olduğunda |
| Tek bir mantıklı örneği olan protokoller | Birden fazla geçerli örneği olan protokoller |

Bunları karıştırabilirsiniz. Bir `Database` bağlamı istek başına dinamik
olarak sağlanabilir; bir `Metrics` bağlamı ise derleme zamanı tekil
nesnesi olabilir.

## Bağlam yan tümcesi söz dizimi {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // gerekli bağlamlar
fn f_neg() using [A, !Network] { /* ... */ }       // A gerekli, Network yasak
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // koşullu
fn f_tr()  using [A.readonly()] { /* ... */ }      // dönüştürülmüş yetenek
fn f_als() using [A as primary] { /* ... */ }      // takma adlı
fn f_nam() using [db: Database] { /* ... */ }      // adlandırılmış (tanımlayıcı bağlama)
```

Tam dil bilgisi, bir bağlam listesinde beş tür öğeye izin verir:

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### Olumsuz bağlamlar {#negative-contexts}

`!Ctx`, "bu işlev `Ctx`'i kullanamaz ve çağırdığı hiçbir şey de
kullanamaz" anlamına gelir. `using [!Ctx]` bildiren bir işlev, `using`
yan tümcesinde `Ctx` içeren bir işlevi çağırırsa sözleşmeyi ihlal eder
ve derleyici bunu bildirir:

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="Derleyici bununla ne yapar"}
Bu bir **hata**dır ve derleme başarısız olur. `Verum.toml` içindeki
`[context] unresolved_policy` (veya eski küçük harfli `verum.toml`)
ciddiyet düzeyini denetler:

| `unresolved_policy` | çıkış | tanı | ileti |
|---|---|---|---|
| yok (varsayılan) | sıfırdan farklı | hata | gösterilir |
| `"error"` | sıfırdan farklı | hata | gösterilir |
| `"warn"` | 0 | uyarı | gösterilir |
| `"allow"` | 0 | yok | sessiz |

Dışlama aynı zamanda gerçek bir bağlamı adlandırır: `using [!Databse]`
sessiz bir işlem yapmayan durum değil `error<E605>: undefined context`
hatasıdır; böylece bir yazım hatası güvence gibi okunamaz.
:::

Olumsuz bağlamlar bildirilmiş çalışma zamanı bağlamlarını (`Network` veya `Database` gibi) dışlar; bunlar derleme zamanı saflığının yerine **geçmez**. Yan etkisiz işlevleri `pure fn` (derleme zamanı hesaplama özelliği) ile işaretleyin ve belirli enjekte edilmiş çalışma zamanı bağımlılıklarını yasaklamak için olumsuz bağlam gruplarını kullanın:

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### Bağlam grupları {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

Gruplar yalnızca adlandırılmış listelerdir. Birleşirler.

### Dönüştürülmüş bağlamlar {#transformed-contexts}

Bir `using` girdisi bağlam üzerinde yöntemler çağırabilir ve işlev
gövdesi o zaman bağlamı sağlandığı biçimiyle değil, o çağrıların
SONUCUNU görür:

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

Her bölüm bağlam üzerinde sıradan bir yöntemdir ve tam olarak bu
şekilde indirgenir: derleyici sağlanan bağlamı getirir, üzerinde
adlandırılmış yöntemi çağırır ve sonucu gövde için bağlam olarak yükler.
Bölümler soldan sağa zincirlenir:

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

Sabit bir dönüşüm adı listesi yoktur — bağlamın bildirdiği her şey
kullanılabilir. Bu nedenle bir dönüşümün ne anlama geldiği onu bildiren
bağlama bağlıdır: yukarıdaki `readonly()`, `write` işlemi işlem yapmayan
(no-op) veya panikleyen bir `Store` döndürür ve dil bu sözü sizin için
zorunlu kılmaz.

:::info{title="Bağlam yöntemleri derleme zamanında denetlenir"}
Bağlamın bildirmediği bir yöntemi çağırmak derleme zamanında
`error<E606>` ile reddedilir:

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### Adlandırılmış ve takma adlı bağlamlar {#named-and-aliased-contexts}

`Database as db` veya `db: Database` biçiminde yazılan bir gereksinim,
yerel `db` adını bağlar. Bu ad üzerinden yapılan çağrılar, seçilen
bağlam bildirimi için kayıtlı olan sağlayıcıyı kullanır.

Bir bildirimin iki takma adı aynı çalışma zamanı yuvasını adresler.
Eşzamanlı olarak bağımsız sağlayıcılar sunmak için her rol için bir
bağlam bildirin. Aynı bildirim için iç içe bir `provide`, sağlayıcısını
geçici olarak değiştirir ve kapsam çıkışında dıştaki bağlamayı geri
yükler.

### Koşullu bağlamlar (özellik bayrakları) {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

`using [...]` içinde `cfg.<flag>`, `Verum.toml` `[features]` tarafından
desteklenen derleme zamanı bir koşuldur; işlev gövdeleri içinde
`@cfg(feature = "...")` kullanın (bkz.
[Öznitelikler → Koşullu derleme](/tr/docs/language/attributes#conditional-compilation-cfg)).
`--features analytics_enabled` ile derlemek koşullu yeteneği etkinleştirir;
o olmadan bağlam ne gereklidir ne de üretilir.

Koşul şunlar da olabilir:

- `identifier` — bir derleme zamanı sabiti.
- `cfg.identifier` — bir derleme özelliği.
- `platform.linux`, `platform.windows`, vb. — hedef platform.
- `T: Bound` — bir tür kısıtı koşulu.
- Bunların `&&`, `||`, `!`, `(…)` ile herhangi bir mantıksal birleşimi.

## Asenkron sınırlar boyunca yayılım {#propagation-across-async-boundaries}

Bağlam yığınları **görev-yerel**dir (task-local). Asenkronluk ve
yapılandırılmış eşzamanlılık bunları korur:

- **`spawn`**, üst görevin bağlam yığınını klonlar.
- **`.await`**, askıya alma boyunca yığını korur.
- Bir üreteçteki **`for await`**, her `yield` başına yığınları korur.
- **`nursery`**, yığınları alt görevlere miras bırakır.
- **Kanal `send`/`recv`** yayılım _yapmaz_ — kanallar yetenek boruları
  değil, veri borularıdır.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // Database + Logger miras alınır
        primary_flow(req).await
    }
}
```

## Bağlam protokolleri {#context-protocols}

Bir `context protocol`, hem bir protokoldür (türler onu gerçekleştirir)
hem de bir bağlamdır (işlevler onu ister). `Logger` adının hem
`implement Logger for Console {}` hem de `using [Logger]` içinde
görünebilmesini sağlayan bu ikili roldür.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

Eşdeğer tür tanımı biçimi `context type Clock is protocol { ... };`
şeklindedir. Her iki biçim de aynı jenerik parametreleri, ilişkili
türleri, kısıtları ve bağlam yöntemi sözleşmelerini korur. Düz bir
bağlam kaydı bir protokol değildir ve bir `implement` bildiriminde
protokol olamaz; tersine, `context` olmadan bildirilen düz bir kısıt
protokolü de bir `using [...]` yan tümcesinde istenemez. Bağlam protokolü
yöntemleri doğrudan çağrılabildiği gibi yöntem değerleri olarak da
bağlanabilir.

Yeniden adlandırılmış bir `mount`, seçilen protokolün kimliğini korur.
`using` bağlaması üzerinden yapılan çağrılar, yöntemin gerektirdiği ek
bağlamlar dahil olmak üzere bildirilen argüman ve sonuç türlerini
denetler. Bir türü içe aktarmak, alanları tarafından kullanılan türleri
veya bağlamları da otomatik olarak bağlamaz; kendi kaynak kodunuzda
kullandığınız her adı açıkça `mount` edin.

## Meta bağlamlar — derleme zamanı aynası {#meta-contexts-the-compile-time-mirror}

Bağlam sistemi derleme zamanı programlamaya uzanır: `meta fn` işlevleri
yeteneklerini çalışma zamanı işlevleriyle **aynı `using [...]` söz
dizimiyle** bildirir; ancak bağlamlar derleyici tarafından sağlanır ve
sıfır çalışma zamanı maliyetiyle derleme zamanında yürütülür.

```verum
// Çalışma zamanı bağlamı — sağlayıcı çağrı yerinde açık
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// Meta bağlam — sağlayıcı derleyicidir, örtük
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

Dille birlikte on dört meta-özgül bağlam gelir: `BuildAssets`,
`TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`,
`CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`,
`MetaBench`, `StageInfo`, `Hygiene`. `MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`
gibi bileşik gruplar, çalışma zamanı bağlamları için `using WebRequest = [...]`
örüntüsünü yansıtır. Tam API yüzeyi için **[stdlib → meta](/tr/docs/stdlib/meta)**
sayfasına bakın.

## Bağlamların silindiği yerler {#where-contexts-are-erased}

Statik olarak sağlanan bağlamlar (derleme zamanı çözümlemeli `@injectable`
veya monomorfik çağrı grafında `provide` yoluyla) **tamamen silinir** —
üretilen kod doğrudan somut işlevi çağırır.

Dinamik olarak sağlanan bağlamların maliyeti, erişim başına
görev-yerel depolamadan bir işaretçi yüklemesidir (~5–30 ns).

## Bağlamların *olmadığı* şey: cebirsel etkilere bilinçli bir alternatif {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Verum bağlam sistemi bir cebirsel etki sistemi değil, **yetenek tabanlı
bağımlılık enjeksiyonu**dur. Bu ayrım bilinçli bir tasarım tercihidir ve
iki mekanizma sıklıkla birbiriyle karıştırıldığı için açılmaya değerdir.

### Etki sistemi geleneği {#the-effect-system-tradition}

**Koka**, **Effekt**, **Eff**, **Frank** ve **OCaml 5** gibi dillerde,
dış dünyayla yapılan her etkileşim (günlük kaydı, G/Ç, belirlenimsizlik,
değiştirilebilir durum, istisnalar), çevreleyen bir *işleyicinin* (handler)
yorumladığı bir *etki işlemi* olarak modellenir. İşleyiciler askıya
alınmış hesaplamayı bir değerle sürdürebilir (`resume`), sonlandırabilir
(`abort`), birçok kez çalıştırabilir (belirlenimsiz aramayı destekleyerek)
veya yorumları katmanlamak için diğer işleyicilerle birleşebilir. Bu;
bağımlılık enjeksiyonunu, istisna işlemeyi, eşyordamları (coroutines),
üreteçleri, işlemsel durumu ve mantık programlamayı tek bir zarif
mekanizmada birleştirir.

```koka
// Koka — Cebirsel bir etki olarak Logger
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // bu askıya alınabilir!
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // ne yapılacağını işleyici seçer
  }
  greet("world")
}
```

### Verum neden bunu yapmaz {#why-verum-does-not-do-this}

Etki işlemleri sıradan işlev çağrıları değildir. Bir işlem ilke olarak
kendi devamını (continuation) yakalayabilir; bu nedenle her çağrı yeri
sanki bir yığın değişimi (stack-switch) gerçekleşebilecekmiş gibi
derlenmelidir. Koka'nın kanıt-geçişi dönüşümü, Effekt'in yetenek-geçişi
biçemi ve OCaml 5'in lif tabanlı çalışma zamanı bu maliyeti azaltır;
ancak tam güçlü etki mekanizmasının bedeli hiçbir zaman gerçekten devam
etmeyen işlemler tarafından bile ödenir.

Verum'un tasarımına yön veren ampirik gözlem şudur: gerçek kodda,
**"etkili" işlemlerin ezici çoğunluğu düz bağımlılık enjeksiyonudur.**
"Bana bir `Logger` ver." "Bana bir `Database` ver." "Bana bir `Clock`
ver." Bu çağrılar devamlarını yakalamak istemez. Bir vtable gönderimi
(dispatch) ve testlerde taklit edilmenin (mock) bir yolunu isterler.

### Verum'un yaptığı ödünleşim {#the-tradeoff-verum-makes}

Verum'un bağlam sistemi, bu yaygın durumu her sistem programcısının
zaten anladığı bir mekanizmayla karşılar:

| Boyut                 | Cebirsel etkiler (Koka, Effekt, OCaml 5)      | Verum bağlamları (`using [...]`)                   |
|-----------------------|-----------------------------------------------|----------------------------------------------------|
| **Güç**               | İşleyiciler `resume`, `abort`, çoklu atış yapabilir | Düz sanal gönderim; sürdürme (resumption) yok |
| **Derleme**           | Kanıt-geçişi / CPS / lif yığın değişimi       | Görev-yerel depolamaya karşı vtable gönderimi      |
| **Çağrı başı maliyet**| Önemsiz işlemlerde bile onlarca nanosaniye    | Dinamik ~5–30 ns, monomorfize edildiğinde sıfır    |
| **Maliyet modeli**    | Her etkili işlem askıya alınabilir            | İşlem sayısından bağımsız işlev çağrısı maliyeti   |
| **Test etme**         | İşleyiciyi değiştir                           | Sağlayıcıyı değiştir (`provide X = mock`)          |
| **Asenkron etkileşim**| Etkiler asenkronluğu kapsar                   | Asenkronluk bağlamlara diktir, temizce birleşir    |
| **Zihinsel model**    | İşleyici cebri / serbest monadları öğren      | "Dil düzeyinde söz dizimine sahip DI"              |

Yeniden yorumlamanın *asıl amaç* olduğu **%5'lik durum** için —
belirlenimsiz arama, olasılıksal programlama, geri izlemeli ayrıştırıcılar,
kanıt araması — Verum metaprogramlama, taktik birleştiricileri ve açık
devamlar (`async`/`await`, eşyordam tarzı üreteçler) sunar. Bunların
hiçbiri programdaki her işleve çalışma zamanı maliyeti yüklemez.

### Bunun pratikteki anlamı {#what-this-means-in-practice}

- **Bir `Logger.info` çağrısı bir askıya alma noktası değil, bir vtable gönderimidir.**
- **Bağlam sağlayıcıları katmanlı işleyicilerle değil, sözcüksel kapsam belirlemeyle birleşir.**
- **Bir işlevin imzasına bağlam eklemek**, bir yetenek gereksinimi eklemenin dışında **ABI'sini değiştirmez**; üretilen kod yolu aynı biçimdedir.
- **Derleme zamanı ve çalışma zamanı DI tek bir yüzeyi paylaşır** — her ikisi için de `using [...]`. Etki sistemleri derleme zamanı meta programlamayı çalışma zamanı DI ile bu şekilde birleştirmez.

Koka veya OCaml 5'ten geliyorsanız zihinsel ayarlama şudur:
**Verum'un bağlamları tasarım gereği daha azını yapar.** `resume`
özelliğini kaybedersiniz. Programınız büyüdükçe düz kalan bir maliyet
modeli, bir `spawn` çağrısına bağlam yığını verip bunun doğrudan
çalışmasını sağlama yeteneği ve dil düzeyinde DI mekanizması olmayan
dillerin üste katmanlamak zorunda kaldığı çerçeve törenlerinden arınmış
eksiksiz bağımlılık enjeksiyonu cebri kazanırsınız.

## Dil bilgisi {#grammar}

[Dil bilgisi başvuru belgesinden](/tr/docs/reference/grammar-ebnf):

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## Uygulamalı örnek — bir web servisinin bağlanması {#worked-example-wiring-a-web-service}

Tipik bir üst düzey giriş noktası her bağlamı bir kez katmanlar. Bu
örnek bağımsız bir program değil yapısal bir taslaktır: `ConsoleLogger`,
`PrometheusMetrics`, `HttpServer`, `Request`/`Response` ve `ok_response`
uygulama tarafından sağlanır — `core` ise `PgConfig`, `PgAdapter`,
`LogLevel` ve `SystemClock` (`core.database.sqlite.native.l0_vfs.clock.system_clock()`
üzerinden) sağlar.

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

Çoklu `provide` biçimi virgülle ayrılmış bağlamalar ve ZORUNLU bir blok
alır — bağlamalar yalnızca bu blok boyunca kapsamdadır, başka hiçbir
yerde değil. Tek bir bağlama, çevreleyen kapsamın sonuna kadar geçerli
olmak üzere `provide X = v;` veya `provide X = v { ... }` kullanabilir.

`handle` işlevi gereksinim duyduğu her yeteneği imzasında bildirir.
Gerekli yeteneği bildirmeden (veya `provide` yoluyla sağlamadan) bir
bağlam işlemini ya da bağlam gerektiren bir işlevi çağırmak,
`error<E613>: context 'Database' used but not declared in function signature`
ile reddedilir.

Yükümlülük taşınır. Hiç bağlam bildirmeyen bir işlevden `handle(req)`
çağırmak reddedilir:

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

*Farklı* bir bağlam bildirmek de bunu karşılamaz — denetim bir `using`
yan tümcesinin varlığını değil, adları karşılaştırır. Dolayısıyla bir
gereksinim, çağrıyı bir işlev içine sarmalayarak kaybedilemez; "gizli
durum yok" ilkesinin bir anlam taşıması için bunun böyle olması gerekir.

Testler araya bir taklit (mock) yerleştirir:

```verum
@test
async fn test_handler() {
    // Tek seferde birden fazla bağlam: virgülle ayrılmış bağlamalar, TEK blok.
    // `in` TEK bir bağlamayı kapsama alır ve zincirlenmez.
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="Bu dördünden hangisi hazır gelir, hangisini siz yazarsınız"}
`core/`, standart çalışma zamanı bağlamlarını — `core/context/standard.vr`
içinde `Logger`, `Clock`, `Database`, `Metrics` ve diğer beşini, ayrıca
`core/context/random.vr` içinde `Random`'ı (`core/`'un geri kalanında 24
ek alan ve meta bağlamla birlikte) — ve yukarıdaki test ikizlerinden
birini sağlar: `NullLogger` (`core/base/log.vr`). Diğer üçü kendi
uygulamanızın şemasına göre tanımlamanız içindir:

```verum
// Örneğin araya koyduğu üç tür core tarafından değil, test tarafından bildirilir.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

Taklit çerçevesi yok. DI kapsayıcısı yok. Bağlamlar bildirilen yetenek
arayüzleridir (sıradan değer türleri değil); `provide` sözcüksel bir kapsam
için somut bir gerçeklenimi bağlar ve gerisini derleyici doğrular.

Tam kurulum [HTTP servisi öğreticisi](/tr/docs/tutorials/http-service)
içindedir.

## Ayrıca bakınız {#see-also}

- **[Stdlib → bağlam](/tr/docs/stdlib/context)** — `Provider`, `Scope`
  ve `ContextError` türleri.
- **[Asenkronluk ve eşzamanlılık](/tr/docs/language/async-concurrency)** —
  bağlamların görevler arasında nasıl aktığı.
- **[Mimari → yürütme ortamı (θ+)](/tr/docs/architecture/execution-environment)**
  — bağlamın bellek / kurtarma / eşzamanlılıkla nasıl etkileştiği.
- **[Mimari → çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)**
  — çalışma zamanının görev-yerel depolamayı nasıl gerçekleştirdiği.
- **[HTTP servisi öğreticisi](/tr/docs/tutorials/http-service)** —
  bir HTTP servisinde uçtan uca bağlam enjeksiyonu ve taklit (mock) testleri.
- **[Yemek Kitabı → paylaşılan durum](/tr/docs/cookbook/shared-state)** —
  `Mutex` ile sarmalanmış bir bağlamın ne zaman doğru biçim olduğu.
