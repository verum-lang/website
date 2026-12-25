---
title: signal
description: "Linux ve macOS'ta süreç sinyallerine abone olma"
status: partial
locale: "tr"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/tr/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

Linux ve macOS'ta bir süreç sinyalini beklemek veya birden çok teslimat
boyunca bir aboneliği açık tutmak için `core.signal` kullanın. Sinyal
adları `core.sys.signal.Signal` içinden gelir.

## Tek bir sinyali bekleme {#wait-for-one-signal}

| İşlev | Başarılı sonuç |
| --- | --- |
| `ctrl_c()` | `Signal.Int` sonrasında `()` |
| `terminate()` | `Signal.Term` sonrasında `()` |
| `hup()` | `Signal.Hup` sonrasında `()` |
| `shutdown_signals()` | İlk gözlenen `Signal.Int`, `Signal.Term` veya `Signal.Hup` |
| `wait_for(signals)` | Sağlanan dilimden bir sinyal |

Her işlev eşzamansızdır ve hata türü `SignalStreamError` olan bir `Result`
döndürür (`ctrl_c`, `terminate` ve `hup` için `Result<(), SignalStreamError>`;
`shutdown_signals` ve `wait_for` için `Result<Signal, SignalStreamError>`).
`wait_for`, boş bir dilim için `SignalStreamError.EmptySubscription` döndürür.

## Aboneliği açık tutma {#keep-a-subscription-open}

`signal_stream(signals)` istenen sinyalleri kaydeder ve
`Result<SignalStream, SignalStreamError>` döndürür. Bir uçbirim uygulaması
pencere boyutu değişikliklerine bir kez abone olabilir ve akışı diğer
girdilerinin yanında açık tutabilir.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()`, bekleyen bir bildirim için
  `Result.Ok(Maybe.Some(signal))` veya bekleyen bildirim olmadığında
  `Result.Ok(Maybe.None)` döndürür. Kayıt defteri kilidini alır ve bir
  teslimat beklemeden döner.
- `stream.next().await`, teslimatta `Maybe.Some(Result.Ok(signal))` ve
  yoklama hatasında `Maybe.Some(Result.Err(error))` döndürür. Boş bir
  akış hemen `Maybe.None` döndürür. Etkin bir akış, bekleyen bir şey
  olmadığında eşzamansız 20 ms'lik bir uykunun ardından yeniden yoklar.
- `SignalStream`, `Result<Signal, SignalStreamError>` öğe türüyle
  `AsyncIterator` protokolünü gerçekler.

Her abonelik geçerli teslimat durumundan başlar. Örtüşen iki abonelik
sonraki bir teslimatı birlikte gözlemleyebilir ve birini yoklamak
diğerinin bildirimini kullanılabilir bırakır. Girdide bir sinyali
tekrarlamak o sinyal için tek bir abonelik oluşturur. Birden çok teslimat
tek bir bildirimde birleşebilir.

## Kayıt ve hatalar {#registration-and-errors}

Süreç, tekil akışlar bırakıldıktan sonra bile her çekirdek izlemesini
ömrü boyunca elinde tutar. Aynı sinyalin işleme biçimindeki doğrudan
değişiklikleri bu sahip ile koordine edin. Bir kümenin kaydı yarıda
başarısız olursa, zaten başarılı olmuş kayıtlar sürecin sahipliğinde kalır.

`SignalStreamError.Uncatchable(signal)`, `Signal.Kill` veya `Signal.Stop`
sinyalini tanımlar. `SignalStreamError.OperatingSystem(signal, error)`
izlemeyi kaydetme veya yoklamadan kaynaklanan bir platform hatasını korur.
`SignalStreamError.Poisoned` zehirlenmiş bir kayıt defteri kilidini
bildirir. `SignalStreamError.SequenceExhausted(signal)` o sinyal için
bildirim dizisinin tükendiğini bildirir.

## Otomatik geri çağrılar {#automatic-callbacks}

macOS ve Linux'ta `core.sys.signal.on_signal(signal, handler)`, yakalaması
olmayan eşzamanlı bir `fn()` kaydeder. Bir çalışma zamanı işçisi işletim
sistemi bildirimlerini alır ve geçerli geri çağrıyı çalıştırır. İşçi
çalışmadan önce süreç bir sinyalin birden çok örneğini alabilir. Geri
çağrı o toplu grup için bir kez çalışır. Sonraki bir kayıt, gelecek
teslimatlar için geri çağrıyı değiştirir.

`raise_signal`, işçi geri çağrıyı çalıştırmadan önce dönebilir. Tamamlanmayı
gözlemlemesi gereken bir çağıran, işleyici tarafından güncellenen atomik bir
sayacı veya bir `core.sys.signal.SignalFlag` (`set()`, `clear()`,
`take()`, `is_set()`) bayrağını bekleyebilir.

`core.shell.signal.SignalGuard.install(signal, handler)` geri çağrıyı bir
korumayla ilişkilendirir. Geçerli korumayı serbest bırakmak önceki işletim
sistemi işleme biçimini geri yükler. Daha eski bir korumayı serbest
bırakmak yerine geçeni etkin bırakır. Veri yakalayan bir geri çağrı,
`on_signal` içinden `SignalError.RequiresOwnedRegistration(signal)`
döndürür. Böyle bir geri çağrının nerede ve ne zaman çalışacağını denetlemek
için kapsamlı bir kayıt kullanın.

## Kapsamlı geri çağrı teslimi {#scoped-callback-delivery}

macOS ve Linux'ta `core.sys.signal.SignalRegistration.install(signal, handler)`
bir izleme edinir ve eşzamanlı bir `fn()` işlevini `affine` bir kayıtta
saklar. İşleyici, kayıt süresince geçerli kalan verileri yakalayabilir.
İşleyiciyi çalıştırması gereken iş parçacığında `dispatch_pending()`
çağırın. Boş olmayan bir sinyal topluluğu için bir geri çağrının ardından
`Result.Ok(true)`, izleme sessiz olduğunda ise `Result.Ok(false)` döndürür.

`registration.replace(handler)` yeni geri çağrısıyla kaydı döndürür. Yeni
geri çağrı bekleyen tüm bildirimleri alır. `close()` (veya kaydı bırakmak)
önceki işleme biçimini geri yükler. Kapsamlı bir kayıt, diğer izlemelerin
ve ham `ignore_signal` ile `reset_signal` işlemlerinin kendi işleme
biçimini değiştirmesini önler.
Etkin bir izleme olmadığında `ignore_signal` işletim sisteminin yok sayma
eylemini yükler, `reset_signal` ise varsayılan eylemini yeniden devreye
alır. İkisi de `Signal.Kill` ve `Signal.Stop` sinyallerini reddeder.

Yakalayan bir işleyici yükleyen bağımsız (freestanding) bir yerel Linux
AArch64 uygulaması şu anda bağlama zamanında durur. Ayırma ve istisna
yolları bellek ve G/Ç işlevleri ile POSIX iş parçacığı yerel depolama
API'sine başvurur.