---
sidebar_position: 16
title: Hata Yönetimi
description: "Verum dokümantasyonu: Hata Yönetimi."
locale: "tr"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/tr/docs/language/error-handling"
---

# Hata Yönetimi {#error-handling}

Verum, hatalar için beş katmanlı bir savunma sunar:

1. **Türlerle önleme** — iyileştirme türleri (refinement types) bütün bir hata sınıfını temsil edilemez kılar.
2. **Statik doğrulama** — SMT, yükümlülükleri çalışma zamanından önce kanıtlar.
3. **Açık yönetim** — `Result<T, E>` ve `Maybe<T>` birer değerdir.
4. **Hata toleransı** — gözetim (supervision), yeniden başlatma, devre kesiciler.
5. **Panik yalıtımı** — son çare olarak `panic`, yalıtılmış biçimde.

## `Result<T, E>` {#result}

Kanonik hata türü:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### `?` ile Yayılım {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // Err durumunda erken dön
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` operatörü `Result.Ok` veya `Maybe.Some` değerini açar. Aynı çağrılabilirdeki
bir `try` bloğunun dışında bir başarısızlık, en yakın kapsayan fonksiyondan veya
kapanıştan (closure) erken döner. Dönüş türü `FromResidual` dönüşümünü seçer.
Bir kayıt alanı, fonksiyon argümanı veya tür belirtimli yerel değişken bir ifade
için beklenen bir tür sağlayabilir; ancak bu dönüş sınırını değiştirmez.

`F: fn(Int) -> Result<Int, E>` gibi bir geri çağırma (callback) kısıtı, seçilen
çağrıdan kapanışın hata türü `E`’yi sağlar. İç içe bir geri çağırma, `?`
operatörünü kendi sonuç türü üzerinden yayar.

Adlandırılmış bir jenerik fonksiyon da kurtarma işlemini sağlayabilir.
`value: Result<T, ParseError>` verildiğinde, `value.or_else(recover)` çağrısına
`recover<X>(ParseError) -> Result<X, FrameError>` geçirmek `X = T` seçimini
yapar ve `Result<T, FrameError>` üretir. Adlandırılmış fonksiyonun her tür
parametresi çağrı tarafından belirlenmelidir.

İşlenen (operand) ve dönüş türü farklı hata türleri kullandığında,
`Result<_, F>` değeri `E: From<F>` kısıtı ile `E.from(error)` aracılığıyla
`Result<_, E>` içine yayılır. `Maybe.None` değerini bir `Result` içine yaymak
`E: Default` gerektirir ve `Result.Err(E.default())` döndürür. Tersine, bir
`Result.Err` değerini `Maybe` içine yaymak `Maybe.None` döndürür ve hatayı
atlar. Yokluk durumunun belirli bir hataya ihtiyaç duyması halinde `?` öncesinde
`ok_or` veya `ok_or_else` kullanın.

`Try` ve `FromResidual` sözleşmeleri için
[standart kütüphane dönüşüm tablosuna](/tr/docs/stdlib/base#controlflow-and-try)
bakın.

### Sonuçları Toplama ve Bölümlendirme {#collecting-and-partitioning-results}

`collect_results`, başarılı değerleri sırayla döndürür ve bir hata gördüğü
anda durur. `partition_results` girdinin tamamını tüketir ve iki çıktı
listesinin her birinin içinde özgün sırayı korur.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Özel tembel (lazy) kaynaklar `core.base.iterator.ConsumingIterator` protokolünü
uygular. `Item` türünü `Result<T, E>` olarak bildirin. Her
`into_next(self) -> Maybe<(Self.Item, Self)>` çağrısı geçerli imleci (cursor)
tüketir. Bir öğe için `Maybe.Some((item, next_cursor))`, sonda ise
`Maybe.None` döndürün. Bu, toplayıcının imlecin geri kalanını ilerletirken
veya düşürürken her öğeyi saklamasına olanak tanır. Döndürülen bir referansın
gösterdiği değer (referent), tüketilen imleçten daha uzun yaşamalıdır.
İsteğe bağlı `remaining_lower_bound` yöntemi bir kapasite ipucu sağlar ve
varsayılan olarak sıfırdır.

## `throws` {#throws}

Bazı fonksiyonlar türlendirilmiş bir hata sınırı bildirir:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // ParseError fırlatabilir
    resolve(text_addr)?                    // DnsError fırlatabilir
}
```

- `throws(E)`, fırlatılması amaçlanan hata türlerini bildirir. Eksik veya
  uyumsuz bir `throws` bildirimine sahip bir fonksiyonda `try/recover` dışında
  kullanılan `throw` şu anda bir uyarı üretir. Bu ek açıklama her hatanın
  ele alındığını kanıtlamaz.
- `throw ErrorValue` hatayı oluşturur ve yayar.
- Birden çok hata türü `throws(A | B | C)` şeklinde yazılır — derleyici toplam
  türünü (sum type) sentezler.

## `try` / `recover` / `finally` {#try-recover-finally}

Yapılandırılmış hata yönetimi:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — hata fırlatabilecek blok.
- `recover` — hata üzerinde örüntü eşleme (pattern-matching).
- `finally` — her zaman çalışır (başarı, başarısızlık veya erken dönüş).

Kapanış (closure) tarzı bir varyant:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Her kurtarma işleyicisi kendi örüntü bağlamalarının sahibidir. Bu bağlamalar
ilgili işleyicinin koruma koşulunda (guard) ve gövdesinde kullanılabilir;
kardeş işleyicilerde veya `recover` sonrasında kullanılamaz. Çevreleyen ifadenin
türü ister çıkarılsın ister açıkça belirtilsin, koruma koşulunun türü `Bool`
olmalıdır. Bir işleyici, dışarıdaki bir bağlamayı işleyici sona erdikten
sonra değiştirmeden gölgeleyebilir (shadow).

Bir istisna kapsamdan çıktığında, kapsayan işleyici istisnayı almadan önce
temizlik işlemi canlı sahipleri sonlandırır. Sıradan bir kapsam çıkışı
sırasında eşzamanlı bir `Drop.drop` yıkıcısı açık bir `throw` yükseltirse —
ister skaler bir değer ister `Heap<T>` düşürmeleri ve demet (tuple) kardeş
düşürmeleri dahil tek sahipli bir kayıt olsun — fırlatılan değer hem kaynak
derlemesinde hem de kablo VBC (Verum bayt kodu) görüntülerinde `try ... recover`
boyunca korunur ve `panic(...)` tarafından yükseltilen çalışma zamanı
`PanicInfo` paketlerinden ayrı tutulur. `throw` içine aktarılan adlandırılmış
sahipli yerel değişkenler ve `recover` tarafından yakalanan sahipli bağlamalar
birer kez temiz biçimde düşürülür. Daha önceki bir istisna zaten geri sarılırken
(unwind) bir `Drop` yöntemi hata yükseltirse, çalışma zamanı ikincil başarısızlığı
standart hataya bildirir, temizliğe devam eder ve özgün istisnayı `recover`
bloğuna iletir.

### İç İçe Çağrılabilirler ve Kurtarma {#nested-callables-and-recovery}

Bir `try` bloğunun içinde `?`, başarısızlığı o çağrılabilirdeki kurtarma
işleyicisine yönlendirir. İç içe bir fonksiyon veya kapanış kendi kurtarma
kapsamına sahiptir: dışarıdaki bir `try` içinde kapanış bildirmek, dış
`recover` bloğunun kapanışın kendi `?` operatörünü ele almasını sağlamaz.
Yerel bir `try` olmadan, `Result` döndüren bir kapanış hatasını çağırana
döndürür; bu durum, çevreleyen `try` tamamlandıktan sonra çağrıldığında da
geçerlidir.

Kapanış içindeki bir `try`, başarısızlıkları yerel olarak ele alır. Çevreleyen
çağrılabilir, sonraki ifadeler için kendi işleyicisini korur. Çağıran kişi
kendi `try` bloğunun içinde kapanışın döndürdüğü `Result` değerine `?`
uygularsa, bu ayrı yayılım çağıranın kurtarma işleyicisini kullanır.

## İyileştirmelerle Hataları Önleme {#preventing-errors-with-refinements}

İyileştirme türleri (refinement types) bütün hata kategorilerini ulaşılamaz kılar:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

`b` sıfır olamayacağı için `Err(DivByZero)` durumu yoktur — sıfır olabilecek
bir `b` ile `divide` çağırmak bir tür hatasıdır.

## Gözetim (Supervision) {#supervision}

Uzun ömürlü eşzamanlı sistemler için (`core.runtime.supervisor` içinde
`Supervisor` protokolünü gerçekleyen) `SupervisorHandle`, başarısız olan alt
görevleri bir `SupervisionStrategy` politikasına göre gözetler ve yeniden
başlatır:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise`, gözetmenin her yeniden başlatmada taze bir future oluşturabilmesi
için bir future fabrikası (`fn() -> F`) kabul eder ve bu fabrika
`SupervisorRestartStrategy` (`Permanent`, `Transient` veya `Temporary`) ile
yapılandırılmış bir `ChildSpec` ile eşleştirilir. Gözetmeni ve gözetlenen tüm
alt görevleri temiz bir şekilde durdurmak için `sup.shutdown().await` çağrısı
yapın.

Gözetim stratejileri (`SupervisionStrategy`):
- `OneForOne` — yalnızca başarısız olan alt görevi yeniden başlat, kardeşleri çalışır durumda bırak.
- `OneForAll` — başarısız olan alt görevi ve tüm kardeşlerini yeniden başlat.
- `RestForOne` — başarısız olan alt görevi ve ondan sonra başlatılan tüm alt görevleri yeniden başlat.

## Devre Kesiciler {#circuit-breakers}

Kararsız alt akış (downstream) bağımlılıkları için:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// Devre kesici kapanışları doğrudan sarmalamaz — çağrıdan önce hazır olma durumunu denetleyin.
// Bir çağrıya izin verilip verilmediğini yanıtlar ve çağrının nasıl geçtiği kendisine bildirilir.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` yukarıdaki değerlerle aynı şeyi yapar.
Ardışık `failure_threshold` başarısızlıktan sonra devre kesici açılır;
`reset_timeout_ms` geçene kadar `is_call_allowed` `false` yanıtı verir,
ardından tekrar kapanmadan önce `half_open_max_calls` adet yoklamaya izin verir.

Karar verme ile raporlamanın ayrı tutulması kasıtlıdır: devre kesici future’ın
sahipliğini hiçbir zaman almaz; dolayısıyla eşzamansız bir çağrı, engelleyici
(blocking) bir çağrı veya kendinizin saydığı bir toplu işlem (batch) için aynı
şekilde çalışır.

## Yeniden Denemeler {#retries}

Politikayı değiştirilebilir referans olarak geçirin ve her deneme için bir
future oluşturan bir fonksiyon sağlayın. Future, o denemenin değerini veya
hatasını döndürür.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` ve `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` — `cond` yanlışsa panikler (veya `@cfg(release)` + `@verify(static)`
  kanıtı ile sürüm derlemelerinde çıkarılır).
- `panic(msg)` — geçerli görevi geri sarar (unwind). Gözetimli bir bağlamda,
  nasıl yanıt verileceğine gözetmen (supervisor) karar verir. Bir gözetmen
  dışında `panic` süreci sonlandırır.

`unreachable()` ve `todo()` geleneksel anlambilime sahip paniklerdir.

## Kontrol Akışı İçin panic Kullanmayın {#don-t-use-panic-for-control-flow}

Panikler "bu asla olmamalı" durumları içindir. "Bu başarılı olmayabilir"
durumları için `Result` / `Maybe` kullanın.

## Hatalar ve `Drop` {#errors-and-drop}

API tasarımında `Drop.drop` yöntemini hatasız (infallible) temizlik olarak
ele alın. Sıradan bir eşzamanlı düşürme sırasında yükseltilen açık bir `throw`,
kapsayan bir `recover` işleyicisine yayılsa da (ve geri sarma sırasındaki ikincil
bir yıkıcı başarısızlığı özgün istisnayı birincil tutarak standart hataya
bildirilse de), meşru olarak başarısız olabilen temizlik işlemleri, çağıranların
hataları açıkça ele alabilmesi için `Result` döndüren, hata verebilen bir
`close()` yöntemi sunmalıdır.

## Çözümlü Örnek — Beş Katmanı Birleştirme {#worked-example-composing-the-five-layers}

Kararsız bir uzak hizmet için dayanıklı bir istemci, her katmana doğru sırayla
dokunur:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Yeniden deneme bir `retry` nesnesi üzerindeki bir yöntem değil,
        // yapılandırma alan SERBEST bir fonksiyondur: `core.async.spawn_with`
        // içindeki `execute_with_retry_config(f, config)`. `max_retries`
        // sonrasında döndüğü için TÜKENME DURUMU `Err` İLE TEMSİL EDİLİR —
        // sorulacak bir `retry.exhausted()` yüklemi yoktur ve yeniden deneme
        // içeride gerçekleşir.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Katman katman:

1. **Önle** — `events: NonEmpty<Event>`, boş toplu işlem uç durumunu çağrı
   sınırında ortadan kaldırır.
2. **Doğrula** — yeniden deneme bütçesi `RetryConfig` içinde taşınır; böylece
   derleyici bu dalın yalnızca yeniden deneme bütçesi tükendikten sonra
   ulaşılabilir olduğunu bilir.
3. **Ele al** — `Result` baştan sona geçirilir; devre-açık sinyalini gizleyecek
   `?` kestirmeleri kullanılmaz.
4. **Tolere et** — `CircuitBreaker` ve `RetryConfig` birleştirilir; bu
   fonksiyonun üstündeki bir gözetmen panik durumunda onu yeniden başlatır.
5. **Yalıt** — hiçbir yerde `panic` yoktur; çağıran her zaman türlendirilmiş
   bir `Error` görür.

Bu fonksiyonun etrafındaki gözetim ağacı bağlantısı için
**[Yemek Kitabı → dayanıklılık](/tr/docs/cookbook/resilience)** sayfasına bakın.

## Ayrıca Bakınız {#see-also}

- **[Fonksiyonlar](/tr/docs/language/functions)** — `throws`, `ensures`,
  `requires`.
- **[Stdlib → base](/tr/docs/stdlib/base)** — `Result`, `Maybe`, hata türleri.
- **[Doğrulama → sözleşmeler](/tr/docs/verification/contracts)** — sözleşmelerin
  hataları nasıl derleme zamanı yükümlülüklerine dönüştürdüğü.
- **[Yemek Kitabı → dayanıklılık](/tr/docs/cookbook/resilience)** — tam bir
  iş hattında yeniden deneme + devre kesici + gözetim.
- **[Eşzamansızlık ve eşzamanlılık](/tr/docs/language/async-concurrency)** —
  yapılandırılmış eşzamanlılık ve iptal işleminin hata akışıyla etkileşimi.
