---
sidebar_position: 15
title: "Eşzamansızlık ve Eşzamanlılık"
description: "Verum belgelendirmesi: Eşzamansızlık ve Eşzamanlılık."
locale: "tr"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/tr/docs/language/async-concurrency"
---

# Eşzamansızlık ve Eşzamanlılık {#async-and-concurrency}

Verum; `async` / `.await` sözdizimi, açık future'lar, başlatılan görevler
(spawned tasks) ve yapısal eşzamanlılık sunar. Bunları doğru birleştirmek
için zaten çalışmış bir işlem ile hâlâ yoklanması (polling) gereken bir değeri
birbirinden ayırmak gerekir.

## `async` işlevler {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

Bir `async fn` çağrısı gövdesini hemen yürütür ve bildirilen sonucunu döndürür.
Bu, yorumlayıcıda ve yerel (native) alt seviyeye indirmede dilin çağrı
modelidir. `async` belirteci sonucu bir future içine sarmaz ve doğrudan bir
çağrıya `.await` eklemek zaten yapılmış olan işi ertelemez.

Bir `async { … }` bloğu da aynı hemen yürütme kuralını izler: derhal çalışır ve
gövdesinin sonucunun türüne sahiptir. Çevreleyen işlevi eşzamansız bir bağlam
haline getirmeden blok içinde `.await` kullanımına izin verir. Blok tarafından
döndürülen referanslar sıradan ödünç alma ve yaşam süresi kısıtlamalarını
korur; `async` yerel bir değerin yaşam süresini uzatmaz. İşin ayrı bir göreve
ait olması gerektiğinde `spawn { … }` kullanın.

Açık future'ların ve başlatılan görevlerin ayrı tamamlanma mekanizmaları vardır.
Zamanlama, iptal ve katmanlar arası sınırlamaları aşağıda açıklanmıştır;
hemen çağrı yasası bu mekanizmaların eksiksiz olduğunu kanıtlamaz.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // Hemen yürütülen çağrı doğrudan Int sağlar.
    print(takes_int(answer()));
}
```

Bu durum bir zaman aşımı, iptal sınırı veya panik işleyicisine iş aktarırken
önemlidir: argümanlar, alıcı işlev çalışmadan önce değerlendirilir. Önceden
hesaplanmış bir `Result` verilen bir sarmalayıcı, bunu üreten işi kesintiye
uğratamaz veya yakalayamaz. Sınırın işlemin kendisini çevrelemesi gerektiğinde
API'nin ertelenmiş işlem biçimini (bir kapama/closure veya açık bir future)
kullanın. Çağrıyı ertelemek yalnızca bir zaman aşımı için ilk gerekliliktir:
engelleyici bir kapama geri dönene kadar iş parçacığını meşgul etmeye devam
edebilir. İşlem ve zaman aşımı API'sinin işbirlikçi yoklamayı (cooperative
polling) veya başka bir açık kesinti mekanizmasını desteklemesi gerekir.

## `.await` {#await}

Üç ayrı durum vardır:

| Beklenen ifade | Tamamlanmayı ne sürer |
|---|---|
| `Future` uygulayan açık bir değer | `poll` yöntemi `Poll.Pending` veya `Poll.Ready(value)` döndürür; `.await` bildirilen `Output` değerini verir. |
| `spawn` anahtar sözcüğünden çıkarsanan bir tutamaç (handle) | Başlatılan görevin tamamlanması, gövdesinin sonucunu verir. |
| Doğrudan bir `async fn` çağrısı | Hemen hesaplanan sonucu; çağrının kendisi bir future oluşturmaz. |

Açık protokol `core.async.future` içinde bildirilmiştir. `Output` bir ilişkili
türdür; bu nedenle bir future skaler, kayıt veya `Result<T, E>` üretebilir.
`Poll.Ready(Result.Err(error))`, future'ın bir hatayla tamamlandığı anlamına
gelir; `Poll.Pending` durumundan farklıdır.

`Output` türü genel (generic) veya yeniden adlandırılmış tür takma adları
üzerinden genişleyen sahip olunan arşivlenmiş future'lar — örneğin `IoResult<Int>`
veren `WriteFuture<TcpStream>` — sahip olunan çıktı yerleşimlerini doğrudan
`.await` noktasında çözerken, askıya alma veya dönüş sınırları boyunca ödünç
alınmış referans taşıyan future'lar ödünç alma denetimi (`E312`) tarafından
reddedilir.

**Bilinen sınırlama:** doğrulanmış sahip olunan sarmalayıcılar dışındaki keyfi
iç içe genel future çıktıları ve özel ilişkili tür birleşimleri, uygulamanızın
kullandığı yürütme kipinde doğrulama gerektirir.

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` bir görev tutamacı üretir. İşlemin kendisinin alt görev içinde
yürütülmesi gerektiğinde bir blok kullanın:

```verum
let handle = spawn { fetch(url).await };
```

Tutamak tamamlanması ve açık `Future.poll`, doğrudan bir `async fn` çağrısının
hemen alt seviyeye indirilmesinden ayrı mekanizmalardır.

`core.async.task.JoinHandle<T>` kütüphanesi `Result<T, JoinError>` türünde bir
`Future.Output` bildirir. Anahtar sözcüğün görev temsili ile bu kütüphane kaydı
tek bir denetlenen tamamlanma yolunu paylaşmaz: çıkarsanan bir anahtar sözcük
tutamacı doğrudan `T` verebilir. Bir kütüphane tür açıklaması iptal desteği
kurmaz veya bir birleştirme hatası katmanı eklemez. Özellikle `T`'nin kendisi
bir `Result` olduğunda aradaki ayrım için bkz.
[görev sonucu sınırları](/tr/docs/cookbook/async-basics#task-results-and-join-errors).

**Bilinen sınırlama:** aynı tutamacı iki kez beklemek şu anda kabul
edilmektedir. Tek tüketici tutamak disiplinini zorlamak için denetleyiciye
güvenmeyin. Görev sonuçlarını toplarken tutamaçları değer olarak tüketin.

### Bağlam iletimi {#context-forwarding}

Varsayılan olarak, başlatılan bir görev **ebeveynin bağlam yığınını devralır** —
görev, ebeveynin `spawn` çağrısı yaptığında sahip olduğu aynı `Database`,
`Logger`, `Http` ve diğer bağlamları görür.

Açık iletim, hangi bağlamların alt göreve geçeceğini adlandırır; geri kalanlar
düşürülür:

```verum
spawn using [Database, Logger] async { ... }
// ─ alt görev yalnızca Database ve Logger görür; Http / Clock / ... görmez
```

Bu hem bir güvenlik özelliğidir (görev sınırları arasında yetki sızıntılarını
önler) hem de bir denetim aracıdır (her `spawn` alt görevin neleri
kullanabileceğini tam olarak listeler).

## `select` {#select}

`select`, açık `Future` değerlerini veya `spawn` anahtar sözcüğü tarafından
üretilen tutamaçları yoklar. Hazır olan bir kol sonucunu kol gövdesine sağlar.
Bekleyen (pending) bir kol diğer kolların yoklanmasını engellemez.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

Bu örnek `7` yazdırır: ikinci kol hazır olduğunda birinci kol beklemektedir.
Her işlenen `.await` kullanmalıdır. Döndürülen değerin kendisi `Future`
uygulamadıkça, doğrudan hemen çalışan bir `async fn` sonucu katılamaz.

Muhafızlar (guards), seçime girildiğinde kaynak sırasına göre bir kez çalışır.
Yanlış bir muhafız o kolun future'ının oluşturulmasını engeller. Deseniyle
eşleşmeyen tamamlanmış bir sonuç, bu seçim için kolu kalıcı olarak devre dışı
bırakır; bir daha yoklanmaz. Etkin hiçbir kol eşleşen hazır bir sonuç
üretmezse bir taramadan sonra `else` kolu çalışır. `else` olmadan uygun tüm
kolların tükenmesi bir hata yükseltir.

`biased` ile her tarama ilk koldan başlar. Aksi takdirde seçim rastgele bir
başlangıç kolu seçer ve kolları döngüsel olarak ziyaret eder. Rastgele sıra,
deterministik bir adalet veya gecikme sınırı sağlamaz.

Adlandırılmış future'lar ve alanlar veya referanslar üzerinden ulaşılan future'lar
ödünç alınır: alıcının değiştirilmesi de dahil olmak üzere `poll` tarafından
yapılan değişiklikler sahibine görünür kalır. Geçici future'lar seçime aittir.
Temizlikleri seçilen gövdeden önce çalışır ve atılan hazır bir sonuç bildirilen
çıktı türü kullanılarak temizlenir. Desteklenmeyen sahiplik üst verisi reddedilir;
özyinelemeli sahip olunan bildirim grafikleri bu temizleme yolu tarafından
desteklenmez.

**Yürütme sınırı:** sürücü, bekleyen taramalar arasında işbirlikçi olarak
devreder (yield). Hazır olma bildirimleri üzerinde uyku moduna geçmez (park etmez).
Engelleyici bir `poll` yöntemi sürücüyü engeller ve kalıcı olarak bekleyen bir
seçim yoklamaya devam eder. Genel ölçeklenebilir eşzamansız yürütme için tam
eşzamansız durum makinesi alt seviyeye indirmesi ve reaktör entegrasyonu gerekir.

## `nursery` — yapısal eşzamanlılık {#nursery-structured-concurrency}

Bir `nursery`, gövdesinde başlatılan görevlerin kapsamını belirler. Yorumlayıcıda
her çıkış, gövdenin yerel değerlerini serbest bırakmadan önce alt görevleri bekler.
Buna erken `return`, döngü çıkışı ve istisna dahildir. Bir alt görev içindeki
sıradan bir `spawn` da bu kapsama aittir. İç içe bir `nursery` kendi alt
görevlerini izler ve daha erken olan son tarihi devralır.

`recover` parametresi `core.async.nursery.NurseryError` türüne sahiptir. Bu
örnek `37` döndürür. Alt görev, ebeveyn tarafından incelenen iletiyi sağlar.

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

### Seçenekler {#options}

| Seçenek | Kabul edilen kaynak türü veya değerler | Yorumlayıcı davranışı |
|---|---|---|
| `timeout` | `Duration` veya tamsayı milisaniye | Bir tamsayı milisaniye cinsinden monoton bir son tarih ayarlar. Süre dolumu bekleyen alt görevleri işbirlikçi askıya alma noktalarında kesintiye uğratır ve bunlar sonlandıktan sonra `NurseryError.Timeout` bildirir. |
| `max_tasks` | `Int` | Yapılandırılan sınırı kaydeder. Yorumlayıcı zamanlayıcısı daha fazla görev başlatabilir. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | İlkeyi kaydeder. Gövde sonunda yorumlayıcı, bir hatadan sonraki kalan kardeş görevler dahil tüm alt görevleri bekler. Varsayılan `cancel_all`'dır. |

### Tamamlanma ve kurtarma {#completion-and-recovery}

Başarılı bir `nursery`, gövdesinin değerini döndürür. Bir alt görev hatasında
ebeveyn bir `NurseryError` alır. Bir `recover` bloğu gövdeyle aynı türde bir
yedek değer döndürebilir. `recover` bloğu olmayan bir `nursery` hatayı yayar.
Bir alt görevden kaçan kaynak `throw 37`, `unhandled exception: 37` iletisiyle
`NurseryError.Panic` olarak görünür.

Zaman aşımı, zamanlayıcı süre dolumunu gözlemlediğinde kaç doğrudan alt görevin
beklemede olduğunu ve kaçının başarıyla tamamlandığını kaydeder. İş parçacığını
engelleyen veya kesintiyi yakalayan bir görev beklemeyi uzatabilir. Gövdeden
gelen özgün istisna temizlikten sağ çıkar. `on_cancel` sözdizimi, yorumlayıcıda
bulunmayan harici zamanlayıcı iptal desteği gerektirir.

## Üreteçler: `fn*` ve `async fn*` {#generators-fn-and-async-fn}

Verum, eşzamansızlıktan ortogonal olarak birinci sınıf dil özellikleri şeklinde
üreteçlere (generators) sahiptir. **Eşzamanlı üreteç** `fn*` bir yineleyici
üretir; **eşzamansız üreteç** `async fn*` eşzamansız bir yineleyici üretir.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### Tüketim {#consumption}

```verum
// Eşzamanlı üreteç → sıradan for döngüsü:
for i in range(10) { print(i); }

// Eşzamansız üreteç → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### Dilbilgisi {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` yalnızca bir `fn*` veya `async fn*` gövdesi içinde geçerlidir.
- Üreteçler `return expr` kullanamaz (yalnızca durdurmak için yalın `return`).
- Tüm `yield` ifadeleri uyumlu türler üretmelidir.

### Üreteçler ve `cofix` karşılaştırması {#generators-vs-cofix}

Üreteçler *buyruksal* (imperative) üretici biçimidir; `cofix` ise
*gözlemsel* (observational) üretici biçimidir. Her birinin ne zaman daha iyi bir
seçim olduğu için bkz. [ortak desenler](/tr/docs/language/copatterns).

## İptal {#cancellation}

İptal işbirlikçidir. Bir görev iptal edildi olarak işaretlenir; bir sonraki
`.await` (veya iptal kontrol noktası) bayrağı gözlemler ve yayar.
Yapısal eşzamanlılık sözleşmesi temizlik ve `on_cancel` işleyicilerini içerir.
Yerel kaynak temizliği [Mutex / RwLock](#mutex-rwlock) altında açıklanan
sınırlamaya sahiptir; iptal sözdizimi tek başına bir koruyucunun (guard) serbest
bırakıldığını kanıtlamaz.

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5` ve `join_all` tüm future'ları bekler;
`try_join`, `try_join3` ve `try_join_all` ilk `Err` durumunda hızlıca başarısız
olur.

## Kanallar {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

Kendilerini oluşturan yapıcıya göre kanal türleri:
- `bounded<T>(n)` / `channel<T>()` — MPSC: çok üretici, TEK tüketici.
  Çift `(Sender<T>, Receiver<T>)` şeklindedir; `Sender` klonlanabilir,
  `Receiver` ise kasıtlı olarak klonlanamaz.
- `broadcast_channel<T>(n)` — çok üretici, çok tüketici (her alıcı her iletiyi
  görür). Çift `(BroadcastSender<T>, BroadcastReceiver<T>)` şeklindedir ve
  `tx.subscribe()` ek alıcılar verir.
- `oneshot<T>()` — tek gönderim, tek alım:
  `(OneshotSender<T>, OneshotReceiver<T>)`. Yayınlama, gönderici düşürülmesi
  (drop), alıcı yoklaması ve alıcı düşürülmesi tek bir durum kilidi altında
  eşzamanlanır; böylece gönderilen bir değer sahte `RecvError` olmadan en fazla
  bir kez tüketilir, uç noktalardan birinin düşürülmesi bekleyen uyandırıcıları
  (wakers) ve tüketilmemiş değerleri derhal temizler ve tüm uyandırıcı geri
  çağrıları ile düşürmeler mutex koruyucusu dışında çalışır.

`Channel<T>` ise alttaki düz sınırlı halkadır — bir gönderici/alıcı çifti yerine
tek bir nesne istediğinizde `Channel.new(capacity)` ile oluşturun.

Kanallar `T: Send` olduğunda `Send`-güvenlidir.

## Send / Sync {#send-sync}

- `Send` — bu türdeki değerler iş parçacıkları arasında taşınabilir.
- `Sync` — `&T` iş parçacıkları arasında paylaşılabilir (`&T: Send` ile eşdeğerdir).

Her ikisi de otomatik olarak türetilir. Açıkça kapsam dışı bırakmak için
`!Send` / `!Sync` kullanın.

## Atomikler {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic`, açık bellek sıralamasıyla (`Relaxed`, `Acquire`, `Release`,
`AcqRel`, `SeqCst`) standart atomik türleri kullanıma sunar.

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` **eşzamanlı, engelleyici** bir işlemdir.
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>` döndürür; çağrıdan sonra
`.await` yazarak eşzamansız hale gelmez. Çekişmeli bir kilidi beklerken
işbirlikçi bir yürütücü iş parçacığını engellemekten kaçının.

Bir koruyucu (guard), korunan değerine `Deref` üzerinden erişim sağlar. Erişim
ve kaynak yaşam süresi ayrı sözleşmelerdir: bir koruyucu üzerinden başarılı
bir okuma, onu düşürmenin mutex'in kilidini açtığını göstermez.

**Bilinen sınırlama:** koruyucu yaşam süresi her iki arka uçta da eksiktir.
Yorumlayıcı, koruyucusu kapsam içinde kalırken bir mutex'in kilidinin açıldığını
bildirebilir. Yerel temizlik, kapsam çıkışından sonra kilidi tutulmuş halde
bırakabilir. Koruyucu kullanımı sırasında olduğu kadar serbest bırakılmasında
da sahipliği doğrulayın; genel yerel RAII ve iptal temizliği kurulmamıştır.
Bkz. [referanslar ve kaynak yaşam süresi](/tr/docs/language/references#resource-lifetime).

## İş çalan yürütücü {#work-stealing-executor}

Çalışma zamanı iş çalan (work-stealing) bir zamanlayıcı ve platform G/Ç
sürücüleri içerir. Bu bileşenler hemen çalışan bir işlev gövdesini askıya
alınabilir hale getirmez. Bir işlemin işbirlikçi yoklamaya katılabilmesi için
API'sinin gerçekten bir future döndürmesi ve hazır olma durumunu o future
üzerinden bildirmesi gerekir.

Yorumlayıcı ve yerel arka uç, seçilen API için ayrı doğrulama gerektirir. Bkz.
[yürütme kipleri](/tr/docs/architecture/runtime-tiers#axis-1-execution-mode).

## Çalışma zamanı yapılandırmaları {#runtime-configurations}

Zamanlayıcı yapılandırması `[runtime]` bölümünü kullanır:

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # otomatik işçi sayısı
```

Yürütme kipi `[codegen].tier` veya CLI bayrakları aracılığıyla ayrıca seçilir.
Önerilen çalışma zamanı profilleri
[çalışma zamanı profilleri](/tr/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
bölümünde açıklanmıştır; `[runtime] kind = "full"` desteklenen bir profil
seçicisi değildir.

## Uygulamalı kalıplar {#worked-patterns}

### Sınırlı eşzamanlılıkla dağıtma / toplama (fan-out / fan-in) {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

Daha fazlası için bkz. **[Yemek Kitabı → nursery](/tr/docs/cookbook/nursery)**.

### Geri basınçlı (backpressure) üretici / tüketici {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // doluysa askıya alır
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

Tam boru hattı **[eşzamansız boru hattı öğreticisinde](/tr/docs/tutorials/async-pipeline)**.

### Zaman aşımıyla yarışma {#racing-with-timeout}

Zaman aşımını ertelenmiş bir işlemin etrafında başlatın. `fetch(url)` hemen
çalışan bir `async fn` ise, `fetch(url)`'yi bir zaman aşımı yardımcısına
geçirmek yardımcı başlamadan önce getirme işlemini değerlendirir. Bir kapama
(closure) veya açık bir future geçirmek yalnızca o yardımcının API'si bunu
kabul edip sürdüğünde yararlıdır. Devretmeden engelleyen bir kapama, yalnızca
geri çağrı olarak geçirildiği için kesintiye uğratılabilir hale gelmez.

Çok adımlı bir işlem için, son tarihin tüm işlemi mi yoksa her bir ayrı
denemeyi mi kapsadığına karar verin. Örneğin, her alınan bayttan sonra zaman
aşımını sıfırlamak, yavaş bir eşin toplam istek süresini süresiz olarak
uzatmasına izin verir.

Bileşim sözlüğü için bkz. [Yemek Kitabı → dayanıklılık](/tr/docs/cookbook/resilience)
ve her API'nin değerlendirme sözleşmesini denetleyin.

## Ayrıca bkz. {#see-also}

- **[Stdlib → async](/tr/docs/stdlib/async)** — future'lar, yürütücüler, zamanlayıcılar.
- **[Stdlib → sync](/tr/docs/stdlib/sync)** — atomikler, kilitler, bariyerler.
- **[Bağlam sistemi](/tr/docs/language/context-system)** — yayılım.
- **[Çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)** — nasıl çalışır.
- **[Mimari → yürütme ortamı (θ+)](/tr/docs/architecture/execution-environment)**
  — görev başına bağlam yapısı.
- **[Yemek Kitabı → eşzamansızlık temelleri](/tr/docs/cookbook/async-basics)**
- **[Yemek Kitabı → kanallar](/tr/docs/cookbook/channels)**
- **[Yemek Kitabı → üreteçler](/tr/docs/cookbook/generators)**
- **[Yemek Kitabı → nursery](/tr/docs/cookbook/nursery)**
- **[Yemek Kitabı → zamanlayıcı](/tr/docs/cookbook/scheduler)**
- **[Eşzamansız boru hattı öğreticisi](/tr/docs/tutorials/async-pipeline)**
