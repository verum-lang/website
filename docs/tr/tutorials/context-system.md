---
sidebar_position: 9
title: Bağlam Sistemi (DI)
description: Kirli global değişken karmaşasına dayanan bir işlevi temiz, test edilebilir ve bağlam güdümlü koda dönüştürün.
locale: "tr"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/tr/docs/tutorials/context-system"
---

# Eğitim: Bağlam Sistemi {#tutorial-context-system}

Verum'un bağlam sistemi; çevresel global durumu, iş parçacığı-yerel (thread-local)
değişkenleri ve bağımlılık enjeksiyonu (DI) çerçevelerini **tür güvenli, açık ve
derleme zamanında denetlenen** bir mekanizmayla değiştirir.

Bu eğitim, "örtük global değişkenler" tarzında yazılmış bir işlevi ele alır ve
onu adım adım yeniden düzenler. Sonunda, tüm bağımlılıkları imzasında açıkça
yer alan temiz bir işleve — ve hiçbir taklit (mocking) çerçevesine ihtiyaç
duymayan testlere — sahip olacaksınız.

**Süre: 30 dakika.**

**Önkoşullar:** [Merhaba, Dünya](/tr/docs/getting-started/hello-world).

## Başlangıç noktası — tanıdık bir karmaşa {#the-starting-point-a-familiar-mess}

```verum
// KÖTÜ KOD — yalnızca örnek amaçlıdır

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // örtük global değişkenler:
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order = db.find_order(order_id).unwrap();
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    logger.info(f"order {order_id} total = {total}");
    total
}
```

Sorunlar:

- **`static mut`** — örtük durum, imzadan gizlenmiş ve test etmeye elverişsiz.
- Erişmek için **`unsafe`** kullanımı — derleyicinin neler olduğundan haberi yok.
- **`.unwrap()`** — global değişkenler başlatılmamışsa işlev çalışma
  zamanında panikler.
- **Test etmek global sıfırlama gerektirir** — her test durumu bozabilir.

Haydi bunu düzeltelim.

## Adım 1 — Alan türlerini ve bağımlılıkları tanımlama {#step-1-define-the-domain-types-and-dependencies}

Uygulama genelinde paylaşılan alan kayıtları ve hatalarla başlayın:

```verum
// src/lib.vr
@derive(Clone, Debug)
public type Item is {
    price:    Float,
    quantity: Int,
};

@derive(Clone, Debug)
public type Order is {
    id:    Int,
    items: List<Item>,
};

@derive(Debug)
public type DbError is ConnectionLost | WriteFailed(Text);

@derive(Debug)
public type Error is OrderNotFound(Int) | Database(DbError);
```

Şimdi uygulamanın her biri için somut bir uygulama sağlayabilmesi adına `Logger` ve
`Database` yapılarını bağlam protokolleri olarak bildirin (eşdeğer biçim olan
`context type Logger is protocol { ... };` aynı anlambilime sahiptir).
`core.context.standard` modülünün genel amaçlı `Logger` ve `Database`
bağlamlarını sunduğunu unutmayın; burada `Order` kayıtlarına uyarlanmış alana
özgü bağlam protokolleri tanımlıyoruz.

```verum
public context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

public context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

Her bildirim, bir uygulamaya yöntem sözleşmesini verir ve çağırıcılara `using`
ile isteyebilecekleri bir ad sağlar. `provide` noktasında derleyici, sağlanan
değerin seçilen protokolü uyguladığını denetler.

## Adım 2 — Bağımlılıkları imzada bildirme {#step-2-declare-the-dependencies-in-the-signature}

```verum
public fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

Global değişken yok. `unsafe` yok. `.unwrap()` yok. İşlev imzası artık
işlevin neye ihtiyaç duyduğunu tüm açıklığıyla anlatıyor.

## Adım 3 — Bağlamları uygulama {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` eşzamanlıdır ve
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>` döndürür. İçteki `Mutex`
değerine `Shared.get()` üzerinden erişin.

```verum
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

public type ConsoleLogger is { prefix: Text };

implement Logger for ConsoleLogger {
    fn info(&self, msg: Text) {
        print(f"[{self.prefix} INFO] {msg}");
    }
    fn warn(&self, msg: Text) {
        print(f"[{self.prefix} WARN] {msg}");
    }
    fn error(&self, msg: Text) {
        print(f"[{self.prefix} ERR] {msg}");
    }
}

public type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement MemoryDatabase {
    public fn seeded_with(orders: List<Order>) -> MemoryDatabase {
        let mut map: Map<Int, Order> = Map.new();
        for order in orders {
            map.insert(order.id, order);
        }
        MemoryDatabase { orders: Shared.new(Mutex.new(map)) }
    }
}

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        let guard = self.orders.get().lock().unwrap();
        match (*guard).get(&id) {
            Maybe.Some(order) => Maybe.Some(order.clone()),
            Maybe.None => Maybe.None,
        }
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        let mut guard = self.orders.get().lock().unwrap();
        (*guard).insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

İki somut uygulama — biri konsola günlük kaydeden, diğeri siparişleri
bellekte saklayan. Aynı kolaylıkla `Logger` protokolünü bir dosya
günlükçüsü, bir syslog işleyicisi veya çıktıyı yok sayan bir alıcı (sink)
için de uygulayabilirsiniz.

## Adım 4 — Giriş noktasında sağlama (`provide`) {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = logger,
            Database = db {
        match order_total(42) {
            Result.Ok(total) => print(f"total: {total}"),
            Result.Err(e)    => print(f"error: {e:?}"),
        }
    }
}
```

Çoklu bağlam biçimi `provide A = x, B = y { ... }` virgülle ayrılmış bağlamalar
ve zorunlu bir blok alır. Tek bir bağlam için `provide Logger = logger;`
(çevreleyen bloğun sonuna kadar etkin), `provide Logger = logger { ... }` veya
`provide Logger = logger in { ... }` yazabilirsiniz. Kapsam içinde
`using [Context]` bildiren herhangi bir işlev sağlanan değere çözümlenir.

## Adım 5 — Testler, taklit çerçevesi olmadan {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Clone for TestLog {
    fn clone(&self) -> TestLog {
        TestLog { messages: self.messages.clone() }
    }
}

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        let mut guard = self.messages.get().lock().unwrap();
        (*guard).push(f"INFO: {msg}");
    }
    fn warn(&self, msg: Text) { }
    fn error(&self, msg: Text) { }
}

@test
fn test_order_total() {
    let log = TestLog { messages: Shared.new(Mutex.new(List.new())) };
    let db  = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = log.clone(),
            Database = db {
        let total = order_total(42).unwrap();
        assert_eq(total, 35.0);
    }

    let messages = (*log.messages.get().lock().unwrap()).clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains("computing total"));
}
```

`when(x).thenReturn(y)` yok. `@MockBean` yok. Test fikstürü kalıtım
hiyerarşisi yok. Yalnızca sıradan değerler ve `provide`.

## Adım 6 — İleri düzey: saflık kanıtları için negatif bağlamlar {#step-6-advanced-negative-contexts-for-purity-proofs}

İşlevler, **bildirilmiş hangi bağlamları kullanmayı reddettiklerini** `!` ile
belirtebilir:

```verum
context IO {
    fn write(msg: Text);
}

fn sum(xs: &List<Int>) -> Int using [!IO] {
    let mut total = 0;
    let mut i = 0;
    while i < xs.len() {
        total = total + xs[i];
        i = i + 1;
    }
    total
}
```

Eğer `sum` işlevi, `using` yan tümcesinde `IO` bulunan herhangi bir işlevi
çağırırsa derleyici bunu reddeder. Dışlanan her ad kapsamda bildirilmiş bir
bağlama işaret etmelidir (bildirilmemiş bir ad `error<E605>: undefined context`
hatasıyla reddedilir), böylece bir yazım hatası sessizce bir garanti gibi
görünemez. Yukarıdaki `IO` bağlamının uygulama tarafından bildirilmiş bir
bağlam olduğunu unutmayın — derleyici tarafından çıkarılan hesaplama özellikleri
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) ayrı olarak izlenir ve asla
`using` içinde yer almaz.

## Adım 7 — İleri düzey: koşullu bağlamlar {#step-7-advanced-conditional-contexts}

Derleme zamanı bayrakları aracılığıyla isteğe bağlı özellikler:

```verum
type Data  is { key: Text };
type Value is { body: Text };

context protocol QueryStore {
    fn query(&self, x: &Data) -> Value;
}

context protocol Cache {
    fn get(&self, key: &Text) -> Maybe<Value>;
}

context protocol Metrics {
    fn increment(&self, name: &Text);
}

fn fast_path(x: &Data) -> Value
    using [QueryStore,
           Cache if cfg.cache,
           Metrics if cfg.metrics]
{
    if cfg.cache {
        if let Maybe.Some(v) = Cache.get(&x.key) { return v; }
    }
    let result = QueryStore.query(x);
    if cfg.metrics {
        Metrics.increment(&"db_hits");
    }
    result
}
```

`--features cache` olmadan derlediğinizde `Cache` gereksinimi ortadan
kalkar; `--features cache` ile derlediğinizde çağırıcıların bir `Cache`
sağlaması zorunlu olur.

## Adım 8 — Bağlam kimliklerini seçme {#step-8-choose-context-identities}

Bir siparişin tek bir işlemde hem birincil bir veritabanına hem de bir
kopyasına yazılması gerektiğini düşünün. Her role kendi bağlam bildirimini
verin ve işlemin imzasında her ikisini de zorunlu kılın. Sağlayıcı, her rolü
farklı bir veritabanına bağlayabilir.

Bir bağımlılığın yerel adını seçmek için `Database as db` (veya `db: Database`)
gibi bir takma ad kullanın. Aynı bildirimin iki takma adı tek bir çalışma zamanı
yuvasını paylaşır.

## Neler öğrendiniz {#what-you-learned}

- **Örtük durumu** tür güvenli bağlamlara nasıl çıkaracağınızı.
- `using [...]` ifadesinin bağımlılıkları nasıl imzanın parçası haline getirdiğini.
- `provide` ile somut uygulamaların nasıl enjekte edildiğini.
- Bağlam sisteminin **testleri nasıl kolaylaştırdığını** — yalnızca farklı
  değerler sağlayarak.
- Negatif bağlamların (`!IO`) belirli bağlamları derleme zamanında nasıl dışladığını.
- Koşullu bağlamların (`X if cfg.flag`) nasıl özellik bayrağı tabanlı DI sağladığını.
- Bağımsız bağımlılıkların ne zaman ayrı bağlam bildirimleri gerektirdiğini.

## Sırada nereye gitmeli {#where-to-go-next}

- **[language/context-system](/tr/docs/language/context-system)** —
  normatif başvuru belgesi.
- **[language/capability-types](/tr/docs/language/capability-types)** —
  `Database with [Read]` tür düzeyinde yetki daraltma (attenuation).
- **[`stdlib/context`](/tr/docs/stdlib/context)** — `Provider`,
  `Scope` ve `ContextError` türleri.
- **[tutorials/async-pipeline](/tr/docs/tutorials/async-pipeline)** —
  eşzamansız sınırlar boyunca bağlam yayılımı.
- **[tutorials/http-service](/tr/docs/tutorials/http-service)** — bağlam
  öncelikli yaklaşımla geliştirilmiş gerçek bir servis.
