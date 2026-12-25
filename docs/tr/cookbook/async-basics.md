---
title: "Async / await temelleri"
description: "Hemen çalışan (eager) eşzamansız çağrılar, açık future'lar, spawn edilen görevler ve tamamlanmayı doğru yönetme."
locale: "tr"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/tr/docs/cookbook/async-basics"
---

# Async / await temelleri {#async-await-basics}

Mevcut uygulamada `async fn` çağrıları, `Future` uygulayan açık değerler ve
`spawn` ile oluşturulan görevler için farklı tamamlanma yolları vardır. Bunları
birleştirirken aşağıdaki sınırlamalar önem taşır. Sözdizimi için bkz.
[Async ve Eşzamanlılık](/tr/docs/language/async-concurrency).

## Bir `async fn` {#an-async-fn}

**Mevcut uygulama sınırlaması:** Bir `async fn` çağırmak gövdesini hemen (eager)
çalıştırır ve sonucunu döndürür. İndirgeme (lowering), başlamak için `.await`
bekleyen askıya alınmış bir future oluşturmaz. `async` niteleyicisi işlev
içinde await noktalarına izin verir; çağrının yan etkilerini geciktirmez.

Bir `spawn` bloğu işlemi bir alt göreve yerleştirir. Anahtar sözcüğün görev
tutamaçını beklemek (`.await`) o görevin sonucunu alır:

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

Beklenen çıktı:

```text
before call
double ran
after call
double ran
async-basics: ok
```

İlk `double` çağrısı `after call` yazdırılmadan önce çalışır. İkincisi ise
`spawn` edilen blok içinde çalışır. Doğrudan bir async çağrı üzerindeki `.await`,
hemen hesaplanmış bir değer etrafında bir verim (yield) noktasıdır; anahtar
sözcüğün tutamacı üzerindeki `.await` ise alt görevi bekler. Bkz.
[async çağrı semantiği](/tr/docs/language/async-concurrency#async-functions)
ve [anahtar sözcük await işleyicisi](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs).

## Açık bir future'ı çalıştırma {#driving-an-explicit-future}

Açık bir future `core.async.future.Future` protokolünü uygular. `poll` yöntemi
iş devam ederken `Poll.Pending`, tamamlandığında ise `Poll.Ready(output)`
döndürür. `.await`, ilişkili `Output` türünü verir; bu çıktının kendisi de bir
`Result` olabilir.

Bu, hemen çalışan bir async çağrının sonucunu bir değişkene atamaktan farklıdır.
Bir `Future` protokolü ek açıklaması eklemek, hemen çalışan bir `async fn`
çağrısını ertelemez.

`block_on` (`core.async.executor.block_on`), açık bir future için bir yürütücü
(executor) API'sidir. Önceden hesaplanmış bir async sonucu, yürütücünün onun
önceki yan etkilerini çalıştırmasını bekleyerek vermeyin. Bu yolu seçmeden
önce [yürütücü sınırlamalarına](/tr/docs/stdlib/async#localexecutor) danışın;
`block_on` ve açık yürütücü API'leri yukarıdaki anahtar sözcük örneğiyle aynı
doğrulanmış kapsama sahip değildir.

## Görev sonuçları ve birleştirme hataları {#task-results-and-join-errors}

Mevcut uygulama iki farklı tamamlanma yolu sunar:

| Beklenen değer | Tamamlanma değeri |
|---|---|
| `spawn` anahtar sözcüğünden çıkarımlanan bir tutamaç | Mevcut anahtar sözcük yolunda görev gövdesinin `T` sonucu. Gövde `Result<T, E>` döndürüyorsa aldığınız sonuç budur. |
| Bildirilen `Future` uygulaması üzerinden `core.async.task.JoinHandle<T>` kütüphane türü | `Result<T, JoinError>`. `T` zaten `Result<Value, WorkError>` ise tamamlanma iki `Result` katmanına sahip olur. |

Kütüphane işlevi `core.async.task.spawn(future)`, verilen `Future + Send`
değerini etkin `AsyncRuntime` (`current_runtime()`) üzerine zamanlar ve
`JoinHandle<F.Output>` döndürür. Etkin bir `AsyncRuntime` dışında
`core.async.task.spawn` çağırmak açıkça panik oluşturur. Buna karşılık,
yukarıdaki çalıştırılabilir örnek, derleyicinin anahtar sözcük görev yolunda
çalışan ve doğrudan `T` veren `spawn { ... }` anahtar sözcüğünü kullanır.

Kütüphane `JoinHandle<T>` sözleşmesi için `Result.Ok(Result.Ok(value))`
uygulama başarısı, `Result.Ok(Result.Err(error))` uygulama reddi ve
`Result.Err(JoinError.Cancelled)` veya `Result.Err(JoinError.Panicked)` bir
birleştirme (join) hatasıdır. İki `JoinError` varyantının da yükü yoktur. İptal
yöntemi `cancel()`'dır.

**Bilinen sınırlama:** anahtar sözcük görev gösterimi ile kütüphane
`JoinHandle<T>` kaydı birbirinin yerine kullanılamaz. Açık ek açıklamalar, kayıt
alanları ve içe aktarılan jenerik sarmalayıcılar farklı bir denetim veya await
yolu seçebilir. İptal veya ek bir hata katmanı elde etmek için bir anahtar sözcük
görevine kütüphane tutamacı ek açıklaması eklemeyin. Özellikle, bir anahtar sözcük
görevi başarısızlığının yalnızca o varyant kütüphanede bildirildiği için
`JoinError` olarak geleceği garanti edilmez. Bu ayrım
[denetleyici await kurallarında](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs),
[await indirgemesinde](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)
ve [kütüphane görev uygulamasında](https://github.com/verum-lang/verum/blob/main/core/async/task.vr)
görülebilir.

Anahtar sözcük tutamaçları, örneğin `let mut pending = List.new()` ile
başlatılan çıkarımlanmış bir listede toplanabilir. Koleksiyona ilgisiz
kütüphane kaydını eklemek yerine çıkarımlanan tutamaç türünü koruyun.

Görev sonuçlarını toplarken her tutamacı bir kez tüketin. İşleminiz veriyi
işlemeden (commit) önce her alt görevi bitirmeliyse, kalan alt görevleri
birleştirirken başarısızlıkları saklayın, ardından işleyip işlememeye karar
verin. İlk uygulama hatasında geri dönmek kardeş görevlerin bittiğini garanti
etmez. Yalnızca başarı örnekleri panik veya iptal temizliğini kanıtlamaz; bu
yolları dağıttığınız yürütme modunda doğrulayın.

## Zaman aşımları ve iptal {#timeouts-and-cancellation}

Argümanlar bir işlev onları almadan önce değerlendirilir. Hemen çalışan bir
async çağrıyı `timeout`, `join` veya başka bir future birleştiricisine vermek
o çağrıyı tembel (lazy) yapmaz. Sınırın işlemi sarması gerektiğinde açık bir
future veya API'nin belgelenmiş ertelenmiş işlem biçimini kullanın. Ertelenmiş
bir engelleyici çağrı bile, bir zaman aşımının işini durdurabilmesi için bir
kesme mekanizmasına veya işbirlikçi yoklamaya (polling) ihtiyaç duyar.

Bir `.await` evrensel bir iptal denetimi değildir. İptal ve temizlik işleme,
yürütücüye ve arka uca bağlıdır. Engelleyici işleri kritik bölümün dışında tutun
ve ilgisiz G/Ç beklerken kilit tutmaktan kaçının. Bkz.
[iptal API'leri](/tr/docs/stdlib/async#cancellation) ve
[koruyucu yaşam süresi sınırlamaları](/tr/docs/language/async-concurrency#mutex-rwlock).

## Göz ardı edilen sonuçlar {#discarded-results}

Hemen çalışan bir async çağrının sonucunu göz ardı etmek yine de gövdesini
çalıştırır. Açık bir future'ı göz ardı etmek onun `poll` uygulamasını
çalıştırmaz ve bir görev tutamacını göz ardı etmek alt görevinin bittiğini
garanti etmez. Uygulama sonucunu işleyin ve işleminizin tamamlanma gereksinimleri
karşılanana kadar ilgili future veya görev tutamacını elinizde tutun.

## Ayrıca bakınız {#see-also}

- [Async ve Eşzamanlılık](/tr/docs/language/async-concurrency) — sözdizimi ve yürütme sınırları.
- [`core.async`](/tr/docs/stdlib/async) — API imzaları ve arka uç sınırlamaları.
- [Nursery](/tr/docs/cookbook/nursery) — görev kapsamları.
- [Kanallar](/tr/docs/cookbook/channels) — görevler arası iletişim.
- [Üreteçler (Generators)](/tr/docs/cookbook/generators) — `fn*` ve `async fn*`.
