---
title: "nursery ile yapılandırılmış eşzamanlılık"
description: "Alt görevleri gruplayın, bir bloğun sonunda birleştirin ve türlü bir hatayı kurtarın."
locale: "tr"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/tr/docs/cookbook/nursery"
---

# `nursery` ile yapılandırılmış eşzamanlılık {#structured-concurrency-with-nursery}

Bir **nursery**, alt görevleri gruplar. Yorumlayıcı, yerel değerleri hâlâ
hayattayken gövdeden yapılan her çıkışta bunları birleştirir (join). Bir alt
görev, çevreleyen `recover` bloğuna türlü bir hata bildirebilir.

Verum'un nursery dilbilgisi:

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## Alt görev hatasını kurtarma {#recover-a-child-failure}

Çalışan görev ve çağırıcısı `NurseryError` bildirimini paylaşır. Çağırıcı gerçek
iletiyi denetler ve `37` döndürür.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

## Zamanlama seçenekleri {#scheduling-options}

Tam sayı bir zaman aşımı, bütçeyi milisaniye cinsinden ayarlar. Yorumlayıcı,
bir alt görev yürütmeyi bıraktığında (yield) veya bir işi beklediğinde (await)
monotonik son tarihi denetler. Süre dolarsa nursery bekleyen işleri kesintiye
uğratır ve çekilmelerini bekler. Kesintiyi ele alan veya iş parçacığını
engelleyen bir alt görev bu beklemeyi uzatabilir. Yorumlayıcı `max_tasks` ve
`on_error` ayarlarını kaydeder. Bunların zamanlama davranışları dil
başvurusunda açıklanmıştır. [Nursery seçenekleri](/tr/docs/language/async-concurrency#options)

## Sınırlı paralellik {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// Kullanım:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) engelleyici olmayan eşzamanlılık
sınırını sağlar; `Mutex.lock()` (`core.sync.mutex`) eşzamanlıdır (senkron) ve
yalnızca `.await` tamamlandıktan sonra edinilir. Normal çıkışta nursery alt
görevleri birleştirir.

## Gözetim ile ateşle-ve-unut {#fire-and-forget-with-supervision}

Yeniden başlatma anlambilimine ihtiyaç duyan uzun ömürlü arka plan görevleri
için `nursery` yerine `Supervisor` kullanın:

`Supervisor`, ağaçta uygulayıcısı bulunmayan bir **protokoldür**; somut olanı
`SupervisorHandle` türüdür. Bir alt görevin başlangıç işlevi, belirtimi
üzerindeki bir alan değil `supervise` için bir argümandır — `ChildSpec` yalnızca
politika taşır: `name`, `restart`, `shutdown_timeout_ms`, `max_restarts`,
`restart_window_secs`, `priority`.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 60s içinde 5 yeniden başlatma
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Gözetmenler (supervisors), nursery anlambilimini yeniden başlatma
politikalarıyla genişletir — bkz. [`stdlib/runtime`](/tr/docs/stdlib/runtime).

## İşleyiciler {#handlers}

Bir alt görev hatasını işlemek için `recover |error| { ... }` kullanın. Gövde
ve kurtarma ifadesi aynı türü üretmelidir. Fırlatılan bir `NurseryError`
varyantını ve yükünü korur. Nursery'nin kurtarma işleyicisi olmadığında hatayı
çevreleyen işlev alır.

Erken dönüş, yerel değerleri serbest bırakmadan önce alt görevleri bekler.
`on_cancel` üzerinden dışsal iptal, zamanlayıcı desteği gerektirir.

## Tuzaklar {#pitfalls}

### Yönettiği kaynaklar için nursery dışına uzanmayın {#don-t-reach-outside-the-nursery-for-resources-it-manages}

Bir nursery bir görevi yarı yolda iptal edebilir; «dışarıya» uzanmak yarım
kalmış durum sızdırabilir:

```verum
// Yanlış: `result` iptal durumunda tutarsız kısmi durum içerebilir
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (sözdizimsel olarak reddedilir: `result` Mutex olmadan değişebilir olarak paylaşılıyor)

// Doğru: sonucu nursery gövdesiyle sınırlayın ve yalnızca `.await` sonrasında kilitleyin
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### Yeniden başlatma için `Supervisor` kullanın {#use-a-supervisor-for-restart}

`nursery` görevleri hata durumunda yeniden başlatılmaz. «Çalışan çökerse
yenisini başlat» gereksinimi olan uzun ömürlü hizmetler için `SupervisorHandle`
kullanın.

### `nursery` olmadan `spawn` hâlâ geçerlidir {#a-spawn-without-a-nursery-is-still-legal}

Çevreleyen bir nursery olmadan yapılan çıplak bir `spawn`, çağırıcının `await`
etmesi gereken bir `JoinHandle` döndürür. Bu, anlık iki görevli birleştirmeler
için doğrudur (`let h = spawn work(); ...; h.await;`) — ancak görevin
çağırıcısından daha uzun yaşayamayacağını garanti etmeyi imkânsız kılar.

### İç içe nursery blokları {#nesting-nurseries}

Bir iç nursery kendi alt görevlerini birleştirir. Bir alt görev kendi
nursery'sini oluşturduğunda dış kapsam o alt görevi tek bir görev olarak bekler.

## Ayrıca bakınız {#see-also}

- **[async → nursery](/tr/docs/stdlib/async)** — tam API.
- **[runtime → supervision](/tr/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/tr/docs/language/async-concurrency)** —
  dilbilgisi ve normatif başvuru.
- **[Dayanıklılık](/tr/docs/cookbook/resilience)** — nursery'ler üzerine
  katmanlanmış yeniden deneme, devre kesiciler, bölmeler (bulkheads).
- **[Kanallar](/tr/docs/cookbook/channels)** — nursery içinde görevler arası
  iletişim için.
- **[Asenkron işlem hattı öğreticisi](/tr/docs/tutorials/async-pipeline)** —
  üretim ölçeğinde örnek.
