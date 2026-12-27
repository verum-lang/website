---
title: "Kanallar (MPSC, broadcast, one-shot)"
description: "Görevler arası ileti aktarımı — sınırlı, sınırsız, yayın (broadcast), tek seferlik (one-shot) ve her biriyle uyumlu örüntüler."
locale: "tr"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/tr/docs/cookbook/channels"
---

# Kanallar {#channels}

Bir kanal, görevler arasında tipli bir ileti kuyruğudur. `core.async` dört
çeşit sunar:

| Oluşturucu                  | Göndericiler | Alıcılar | Garantiler                                |
|-----------------------------|--------------|----------|-------------------------------------------|
| `bounded<T>(n)`             | çoklu        | tek      | FIFO, `n` ile sınırlı, geri basınç (backpressure). |
| `channel<T>()`              | çoklu        | tek      | FIFO, sınırsız — geri basınç yok.         |
| `broadcast_channel<T>(n)`   | çoklu        | çoklu    | Her alıcı her iletiyi alır; gecikme en eskiyi düşürür. |
| `oneshot<T>()`              | tek          | tek      | Tek değer; ya teslim edilir ya da düşürülür. |

`bounded_channel<T>(n)` ve `unbounded_channel<T>()` ilk iki satırın takma
adlarıdır — başka bir dilden gelen okuyucuların beklediği adlar altında aynı
işlev çiftidir. Bunların her biri kapasitesini konumsal olarak alır: Verum'da
bir çağrı argümanı her zaman bir ifadedir, asla `name: value` değildir.

## Hızlı Başlangıç {#quick-start}

`bounded<Int>(2)` ile sınırlı bir MPSC kanalı oluşturun, `try_send` aracılığıyla
geri basınç devreye girene kadar öğe gönderin ve bunları `try_recv` ile FIFO
sırasında boşaltın:

```verum
mount core.async.channel.{bounded};

fn main() {
    let (tx, mut rx) = bounded<Int>(2);
    assert(tx.try_send(10).is_ok());
    assert(tx.try_send(20).is_ok());
    assert(tx.try_send(30).is_err());

    assert_eq(rx.try_recv().unwrap(), 10);
    assert_eq(rx.try_recv().unwrap(), 20);
    assert(rx.try_recv().is_err());
    print("channels ok");
}
```

## MPSC — temel iş yükü aracı {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Üretici — sıradan bir işlevden engelleyici (blocking) biçim:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // doluyken engeller
}

// Tüketici — bir async işlevden eşzamansız biçim:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Her yönün bir engelleyici biçimi ve bir askıya alan (suspending) biçimi
vardır ve bunlar ayrı yöntemlerdir — hiçbir şey örtük olarak async değildir:

| İstenen                     | Gönderici               | Alıcı              |
|-----------------------------|-------------------------|--------------------|
| iş parçacığını engelle      | `send(v)`               | `recv()`           |
| görevi askıya al            | `send_async(v).await`   | `recv_fut().await` |
| asla bekleme                | `try_send(v)`           | `try_recv()`       |
| son tarihle engelle         | `send_timeout(v, d)`    | —                  |

- **`send`**, `Result<(), SendError<T>>` döndürür; dolu olan sınırlı bir
  kanalda bir alıcı eleman çekene kadar futex üzerinde bekler.
- **`send_async`**, çıktısı aynı `Result` olan bir `SendFut<T>` döndürür —
  doluyken `Pending` üretir ve uyandırıcıyı (waker) kaydeder.
- **`try_send`**, beklemek yerine `Result.Err(TrySendError.Full(value))`
  döndürür ve hiçbir şeyin kaybolmaması için değeri geri verir.
- **`send_timeout`**, sınırlı bir kanalda yer açılması için en fazla
  `duration` kadar bekler; zaman aşımı veya kapanma durumunda
  `Result.Err(SendError(value))` döndürür.
- **`recv`**, `Maybe<T>` döndürür; **`try_recv`**, `Result<T, TryRecvError>`
  döndürür ve hemen `TryRecvError.Empty` yanıtını verir. `Receiver<T>`
  ayrıca `Future`, `Stream` ve `AsyncIterator` uygular, bu nedenle
  `for await e in rx { ... }` doğrudan çalışır.
- **`send_cancellable`** ve **`recv_cancellable`**, işbirlikçi iptal için
  bir `&CancellationToken` kabul eder.
- **Kanalı kapatmak**, bekleyen `recv` çağrılarının `Maybe.None`, `send`
  çağrılarının ise `Result.Err(SendError(value))` döndürmesine neden olur —
  hata değeri geri taşır.

### Sınırlı ve sınırsız {#bounded-vs-unbounded}

Bir üreticinin tüketiciyi geçebildiği her yerde sınırlı (bounded) kullanın:

```verum
let (tx, rx) = bounded<Event>(100);                 // sınırlı
let (tx, rx) = channel<Event>();                    // sınırsız
```

Sınırsız kanal yalnızca kuyruk derinliği yapısal olarak küçük olduğunda
uygundur (örneğin nabız sinyali başına bir sinyal). Hızlı bir üretici
tarafından beslenen sınırsız bir kanal, uygun yükü bekleyen bir **bellek
tükenmesi (out-of-memory) hatasıdır**.

### Çoklu üreticiler {#multiple-producers}

`tx.clone()` başka bir gönderici üretir; tüm göndericiler aynı kuyruğu
besler.

```verum
let (tx, mut rx) = bounded<Event>(100);

for worker_id in 0..N {
    let tx = tx.clone();
    spawn async move {
        let events = produce(worker_id).await;
        for ev in events {
            tx.send_async(ev).await.unwrap();
        }
    };
}
drop(tx);      // iş bittiğinde tüm göndericilerin gitmiş olması için asıl olanı düşürün
```

`Sender<T>`, `Drop` uygular ve `clone` aynı sayacı artırır; bu nedenle son
göndericinin düşürülmesi "artık veri yok" sinyalini verir: kuyruk boşaltıldığında
tüketicinin `recv` çağrısı `Maybe.None` yanıtını verir.

## Tek seferlik (one-shot) — tek kullanımlık yanıt kanalı {#one-shot-single-use-reply-channel}

```verum
mount core.async.channel.{oneshot, OneshotSender, Sender};

type Job<T> is {
    req:   Request,
    reply: OneshotSender<Result<T, Error>>,
};

async fn with_reply<T>(jobs: &Sender<Job<T>>, req: Request) -> Result<T, Error> {
    let (tx, rx) = oneshot<Result<T, Error>>();
    jobs.send_async(Job { req, reply: tx }).await
        .map_err(|_| Error.new("worker queue closed"))?;
    rx.await.map_err(|_| Error.new("worker dropped"))?
}
```

Alıcı bir isteğe **tam olarak bir** yanıt beklediğinde kullanın.
Bir `oneshot` kanalı, kapasitesi 1 olan bir MPSC kanalından daha ucuzdur.

## Yayın (broadcast) — çoklu dağıtım (fan-out) {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` gönderici üzerinde yaşar ve bir alıcı daha verir.
// Çiftin kendi alıcısı zaten abonedir.
let rx_audit = tx.subscribe();

spawn async move {
    let rx = rx_first;
    while let Result.Ok(change) = rx.recv().await {
        apply_config(change);
    }
};

spawn async move {
    let rx = rx_audit;
    while let Result.Ok(change) = rx.recv().await {
        audit(change);
    }
};

// Tüm abonelere yayınla. Burada `send` eşzamanlıdır:
// `Result<Int, BroadcastSendError<T>>` döndürür ve `Int`, iletinin
// kaç alıcıya ulaştığını belirtir.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

`capacity` iletiden daha fazla geride kalan aboneler
`Result.Err(BroadcastRecvError.Lagged(n))` alır — MPSC tarafından farklı bir
hata türü olup `Closed` ve `Lagged(Int)` şeklinde iki varyantı vardır — ve
ardından hala tutulan en eski iletiden devam ederler (bunun yerine
`DropOldest` veya `DropSlowReceiver` istiyorsanız `LagPolicy` ile
`broadcast_channel_with(capacity, policy)` kullanın). Gecikmeyi ele alma
stratejileri:

- **Tolerans göster**: oku, atla, devam et.
- **Çık (Bail)**: döngüyü kır — yukarı akış yetişmeni bekliyordu.
- **Üreticiyi yavaşlat**: abone ilerlemesini gözlemleyen ayrı bir hız
  sınırlayıcı (rate limiter) kullan.

## Birden çok kanal üzerinde `select` {#select-over-multiple-channels}

```verum
mount core.async.{Receiver, sleep};

async fn merge(mut a: Receiver<Msg>, mut b: Receiver<Msg>) {
    loop {
        select {
            m = a.recv_fut().await => match m {
                Maybe.Some(msg) => handle_a(msg),
                Maybe.None      => break,
            },
            m = b.recv_fut().await => match m {
                Maybe.Some(msg) => handle_b(msg),
                Maybe.None      => break,
            },
            _ = sleep(5.secs()).await => {
                print("idle");
            }
        }
    }
}
```

`select` her kolu eşzamanlı olarak yoklar; ilk hazır olan kazanır.
Bkz. [language/async-concurrency](/tr/docs/language/async-concurrency#select).

## Geri basınç örüntüsü — sınırlı iş kuyruğu {#backpressure-pattern-bounded-work-queue}

Bir MPSC kanalının **tek** alıcısı vardır — `Receiver<T>` klonlanamaz ve
bildirim bunu yerinde açıkça söyler. Bu nedenle bir işçi havuzu her biri için
bir kanal alır ve besleyici sırayla dağıtım (round-robin) yapar; geri basınç
aynıdır, çünkü dolu bir işçi kuyruğu tıpkı paylaşılan bir kuyruk gibi
besleyiciyi askıya alır.

```verum
mount core.async.{Future};
mount core.async.channel.{bounded, Sender};

async fn process<T, Fut: Future<Output = ()>>(
    items: List<T>,
    workers: Int { self > 0 },
    f: fn(T) -> Fut,
) {
    let mut senders: List<Sender<T>> = List.new();

    nursery {
        // İşçi başına bir sınırlı kuyruk.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Besleyici — hangi işçi gerideyse onda askıya alınır.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Son gönderici gitti → her işçinin döngüsü biter.
        senders.clear();
    }
}
```

Her kuyruğun kapasitesi o işçide bekleyen işi sınırlar ve seçilen işçi
yavaşladığında `send_async` askıya alır — doğal geri basınç. Bunun yerine
tek bir paylaşılan kuyruk kullanmak, birden çok görevin okuyabileceği bir
alıcı gerektirirdi ki bu kanal bunu bilerek sağlamaz; birkaç kanalı tek bir
tüketicide birleştiren biçim için yukarıdaki `select` tarifine bakın.

## Pub/sub — konu filtreli yayın {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Filtreli abone — göndericiden abone başına bir alıcı:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Yüksek hacimde karmaşık filtreleme için gerçek bir pub-sub sistemi düşünün;
Verum'un yayını (broadcast) süreç içi hafif çoklu dağıtım (fan-out) içindir.

## Kanallardan oluşan kanal — istek/yanıt {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// İşçi:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` göndericiyi tüketir ve artık dinleyen
        // kimse yoksa değeri `Result.Err` içinde geri verir.
        let _ = req.reply.send(resp);
    }
};

// Çağırıcı:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Her istek kendi tek seferlik (one-shot) yanıt kanalını taşır. Kullanışlıdır;
mevcut yüksek paralelliğe ölçeklenir.

## Dikkat edilmesi gerekenler {#pitfalls}

### Alıcıyı boşaltmadan tüm göndericileri düşürme {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() boşaltıldıktan sonra Maybe.None yanıtlar — bir hata değil, yalnızca EOF
```

Bu doğru davranıştır — tüketiciler "bitti" durumunu böyle algılar. Sıraya
dikkat edin: birikmiş öğeler atılmaz, dolayısıyla bir tüketici `Maybe.None`
görmeden önce kuyruğa alınmış her şeyi okumaya devam eder. `rx.close()`,
işini bitiren taraf tüketici olduğunda kullanılan aynı anahtarın diğer
ucudur.

### İleti başına yavaş iş yaparken alıcıyı elde tutma {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` tüm iş parçacığını engeller ve `recv_fut().await` görevi park eder;
her iki durumda da tüketici çalışırken okuma yapmaz. Eğer bu iş *ileti
başına* yavaşsa, üreticiler kapasiteye karşı birikir. Alma döngüsünün yanıt
verebilir kalması için bu işi ayrı bir nursery gözetimli göreve taşıyın.

### Kanallar paylaşılan değiştirilebilir durum için değildir {#channels-are-not-for-shared-mutable-state}

Paylaşılan belleğe bir tutamaç olarak kanala `Shared<T>` koymayın.
Paylaşılan durum için doğrudan `Shared<Mutex<T>>` kullanın. Kanallar, bir
görevden diğerine **değer aktarmak** içindir — takma ad oluşturma (aliasing)
değil, sahiplik aktarımı içindir.

### Yavaş bir tüketiciyle yayın (broadcast) {#broadcast-with-a-slow-consumer}

Bir yayın kanalının en yavaş abonesi tüm kanalın bellek kullanımını sınırlar
(`capacity` değerine kadar). Yavaş tüketiciler
`BroadcastRecvError.Lagged(n)` alır — `n` kaçırdıkları ileti sayısıdır — ve
hala tutulan en eski iletiden devam eder. Düşürmelere (drop) tolerans
gösteremiyorsanız, her tüketiciye kendi MPSC kanalını verin.

### İşçilerde unutulan `drop(tx)` {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // eksik: drop(tx);  — ancak bu görev çıkışında zaten düşürülür
    };
}
drop(tx);    // ana tutamacı düşür
```

Görev çıkışı yakalanan değerleri düşürür; besleyicinin sonundaki açık
`drop(tx)`, tüketicilere girdi sonunu (end-of-input) bildirmenin kanonik
yoludur.

## Ayrıca bakınız {#see-also}

- **[`stdlib/async`](/tr/docs/stdlib/async)** — tam kanal API'si.
- **[Nursery](/tr/docs/cookbook/nursery)** — sınırlı paralellik örüntüleriyle
  gözetimli çoklu dağıtım (fan-out).
- **[Zamanlayıcı (Scheduler)](/tr/docs/cookbook/scheduler)** — öncelik farkında
  görev dağıtımı.
- **[Dayanıklılık (Resilience)](/tr/docs/cookbook/resilience)** — kanal
  örüntüleri üzerine katmanlanmış yeniden deneme / devre kesiciler.
- **[Eşzamansız işlem hattı eğitimi](/tr/docs/tutorials/async-pipeline)** —
  dört kanal türünün tamamını kullanan üretim ölçekli örnek.
