---
title: Görevler arasında durum paylaşımı
description: "Mutex, RwLock, aktörler, kanallar — doğru olanı seçin."
locale: "tr"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/tr/docs/cookbook/shared-state"
---

# Görevler arasında durum paylaşımı {#sharing-state-across-tasks}

Mantıksal bir durum parçanız var; birkaç görevin bunu okuması/yazması
gerekiyor. Hangi temel yapı uygun?

:::caution{title="Mutex koruma yaşam süresi hâlâ eksiktir"}

`Shared` ile sarmalanmış atomik alıcılar, yorumlayıcı ve yerel (native)
yürütmede saklanan atomik değeri korur. Bu denetim temel alıcı kimliğini
kapsar; aşağıdaki her eşzamanlı bileşimi kapsamaz.

Mutex koruma sahipliği ve temizliği yorumlayıcı ile yerel AOT arasında
hâlâ farklılık göstermektedir: bir kilit çok erken serbest bırakılabilir
veya kapsam çıkışından sonra tutulmaya devam edebilir. Tam yaşam süresi
davranışı doğrulanana kadar mutex tabanlı örnekleri API kılavuzu olarak
değerlendirin. Bkz. [eşzamanlama sınırlamaları](/tr/docs/stdlib/sync).
:::

## Hızlı Başlangıç {#quick-start}

Salt okunur yapılandırmayı `Shared<T>` ile, kilit gerektirmeyen değiştirilebilir
sayaçları ise `Shared<AtomicInt>` kullanarak klonlar arasında paylaşın:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

fn main() {
    let frozen: Shared<Int> = Shared.new(8080);
    let frozen_copy = frozen.clone();
    assert_eq(*frozen_copy, 8080);

    let hits = Shared.new(AtomicInt.new(0));
    let worker = hits.clone();
    hits.fetch_add(1, MemoryOrdering.SeqCst);
    worker.fetch_add(4, MemoryOrdering.SeqCst);
    assert_eq(hits.load(MemoryOrdering.SeqCst), 5);
    assert_eq(worker.load(MemoryOrdering.SeqCst), 5);
    print(f"shared-state ok: port={*frozen}, hits={hits.load(MemoryOrdering.SeqCst)}");
}
```

## Karar matrisi {#the-decision-matrix}

| Durum | Çekişme | Kullanın |
|---|---|---|
| Salt okunur, başlangıçta dondurulmuş | — | `Shared<T>` (kilit yok) |
| Çoğunlukla okuma, nadir yazmalar | Düşük | `Shared<RwLock<T>>` |
| Okuma-yazma, basit CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Okuma-yazma, kısa kritik kesitler | Düşük–orta | `Shared<Mutex<T>>` |
| Okuma-yazma, uzun kritik kesitler | Herhangi | `channel` üzerinden aktör |
| Yalnızca eklemeli günlük | Yüksek | `channel` / `broadcast_channel` (çok okuyucu varsa) |
| Çok yazıcılı biriktirici | Yüksek | Atomik + yelpaze girişi (fan-in) |

---

## `Shared<T>` — başlangıçta dondurulmuş {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // değişmez; kilit yok
    };
}
```

En ucuz seçenek. Veri oluşturulduktan sonra hiç değişmediğinde kullanın.

---

## `Shared<Mutex<T>>` — kısa kritik kesitler {#shared-short-critical-sections}

```verum
mount core.sync.{Mutex};

let state = Shared.new(Mutex.new(Counter { value: 0 }));

let c = state.clone();
spawn async {
    for _ in 0..1000 {
        let mut g = c.get().lock().unwrap();
        g.value += 1;
    }
};
```

`Mutex.lock()` eşzamanlıdır ve `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`
döndürür. **Kural**: kritik kesitler bir `.await` noktasını kapsamamalıdır.
Duruma sahipken G/Ç veya başka gelecekleri beklemeleri gerekiyorsa bunun
yerine bir aktör kullanın.

---

## `Shared<RwLock<T>>` — çoğunlukla okuma {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Hızlı yol: okuyucu kilidi (eşzamanlı)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Yavaş yol: kilidi tutmadan hesapla, ardından yazıcı kilidini edin
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Birden çok eşzamanlı okuyucu; kesinlikle tek yazıcı. `core.sync.RwLock`
yazıcı öncelikli adalet kullanır — bir yazıcı kuyruktayken gelen
okuyucular bekler.

---

## Atomikler — kilitsiz sayaçlar / bayraklar {#atomics-lock-free-counters-flags}

```verum
mount core.sync.{AtomicU64, AtomicBool, MemoryOrdering};
mount core.async.timer.{sleep};

let counter = Shared.new(AtomicU64.new(0));
let stopped = Shared.new(AtomicBool.new(false));

spawn async {
    while !stopped.get().load(MemoryOrdering.Acquire) {
        counter.get().fetch_add(1, MemoryOrdering.Relaxed);
        sleep(10.millis()).await;
    }
};
```

İş parçacıkları arası sıralama kısıtlaması olmayan sayaçlar için
`MemoryOrdering.Relaxed`; el sıkışmalar için `Acquire`/`Release`.
Şüphede kaldığınızda `SeqCst` kullanın — doğrudur; yalnızca profilleme
yaptıktan sonra zayıflatın.

---

## Aktör — uzun kritik kesitler {#actor-long-critical-sections}

Kilitlemek yerine, durumu adanmış bir göreve verin ve kanal üzerinden
iletişim kurun:

```verum
mount core.async.channel.{bounded, oneshot, Sender, Receiver, OneshotSender};

type Req is
    | Get { key: Text, reply: OneshotSender<Maybe<Value>> }
    | Put { key: Text, value: Value }
    | Shutdown;

async fn actor_loop(mut rx: Receiver<Req>) {
    let mut store: Map<Text, Value> = Map.new();
    while let Maybe.Some(req) = rx.recv_fut().await {
        match req {
            Req.Get { key, reply } => {
                let _ = reply.send(store.get(key));
            }
            Req.Put { key, value } => {
                store.insert(key, value);
            }
            Req.Shutdown => break,
        }
    }
}

// İstemci
fn start_actor() -> ActorHandle {
    let (tx, rx) = bounded<Req>(128);
    let _task = spawn actor_loop(rx);
    ActorHandle { tx }
}

type ActorHandle is { tx: Sender<Req> };

implement ActorHandle {
    async fn get(&self, key: &Text) -> Maybe<Value> {
        let (reply, wait) = oneshot<Maybe<Value>>();
        self.tx.send_async(Req.Get { key: key.clone(), reply }).await.unwrap();
        wait.await.unwrap()
    }
    async fn put(&self, key: Text, value: Value) {
        self.tx.send_async(Req.Put { key, value }).await.unwrap();
    }
}
```

Avantajlar:

- Kilit çekişmesi yok — istekler kuyruğa girer.
- Aktör içinde keyfi asenkron işlemler (DB çağrıları vb.).
- Durum mutasyonları aktör üzerinde doğrusallaşır.
- Testler için uygulamaları değiştirmek kolaydır.

Ödünleşim: işlem başına bir gidiş-dönüş gecikmesi.

---

## Tuzak — bir mutex içinde `await` {#pitfall-await-inside-a-mutex}

`core.sync.Mutex` eşzamanlı futex destekli bir kilit olduğundan, korumasını
bir `.await` boyunca tutmak çağıranları sıraya sokar ve yürütücüyü
durdurabilir veya kilitlenmeye (deadlock) yol açabilir:

```verum
// YAPMAYIN
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // await boyunca çağıranları engeller!
guard.commit(response);
```

Gerekeni alın, korumayı bırakın, ardından `await` yapın:

```verum
type ClientState is { url: Text, last: Maybe<Response> };

implement ClientState {
    fn build_request(&self) -> Request { Request { url: self.url.clone() } }
    fn commit(&mut self, resp: Response) { self.last = Maybe.Some(resp); }
}

let req = {
    let g = mu.lock().unwrap();
    g.build_request()
};
let response = fetch_remote(&req.url).await?;
{
    let mut g = mu.lock().unwrap();
    g.commit(response);
}
```

---

## Tuzak — kilit sıralamasından kaynaklanan kilitlenme {#pitfall-deadlock-from-lock-ordering}

İki kilit + iki görev + ters edinme sırası = kilitlenme (deadlock).
Azaltmak için:

- **Kurallı bir kilit sırası** tanımlayın (ve belgeleyin!). Tüm görevler
  aynı sırada edinsin.
- Çok sayıda kilit yerine **tek kilit** (veya aktör) tercih edin.
- Birden çok kilidi edinmeniz gerekiyorsa yeniden denemeli `try_lock`
  kullanın.

---

## Ayrıca bakınız {#see-also}

- **[sync](/tr/docs/stdlib/sync)** — atomikler, mutex, rwlock, condvar.
- **[async → kanallar](/tr/docs/stdlib/async#channels)** — aktörün
  iletişim temel yapısı.
- **[Performans](/tr/docs/guides/performance)** — kilitleme darboğaz
  haline geldiğinde.
