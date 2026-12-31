---
title: signal
description: "Linux ve macOS üzerinde eşzamansız birleştirici sinyal akışları, süreç eğilimleri ve kapsamlı sinyal korumaları."
status: partial
status_detail: "core-tests/signal, Signal varyantları ve POSIX sinyal numaraları üzerinde kısmi yorumlayıcı kapsamına sahiptir; eşzamansız sinyal akışları ve süreç korumaları dil uyumluluk paketinde çalıştırılmaktadır."
locale: "tr"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/tr/docs/stdlib/signal"
---

# `core.signal` — İşletim Sistemi Sinyal İşleme {#core-signal-os-signal-handling}

Verum'da süreç sinyali işleme, Halka 3 (`core.sys.signal` ve `core.signal`) ve
Halka 5 (`core.shell.signal`) katmanlarına yayılan üç katman halinde
yapılandırılmıştır. Linux ve macOS üzerinde (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`core.signal` süreç sahipliğindeki çekirdek izlemeleriyle desteklenen
eşzamansız, birleştirici (coalescing) sinyal abonelikleri sağlarken,
`core.sys.signal` sinyal tanımlayıcılarını, eşzamanlı geri çağırmaları ve
ham eğilimleri (dispositions) sunar.

| Katman | Modül | Halka | Platform | Birincil kullanım durumu |
|---|---|---|---|---|
| **Eğilimler ve geri çağırmalar** | `core.sys.signal` | Halka 3 | Linux, macOS (`Signal` numaraları Windows'ta da eşlenir) | `Signal` ADT, `SignalFlag`, ham eğilimler (`ignore_signal`, `reset_signal`, `raise_signal`), otomatik yakalamayan geri çağırmalar (`on_signal`) ve kapsamlı yakalayan kayıtlar (`SignalRegistration`). |
| **Eşzamansız birleştirici akışlar** | `core.signal` | Halka 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Tek seferlik eşzamansız bekleyiciler (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) ve çok sinyalli `SignalStream` (`AsyncIterator`). |
| **Kabuk RAII korumaları** | `core.shell.signal` | Halka 5 | Linux, macOS | CLI ve betik sarmalayıcıları: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

```mermaid
flowchart LR
    K["Kernel watch<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## Sinyal işleme API'si seçimi {#choosing-a-signal-api}

| Gereksinim | API | Platform / yaşam döngüsü |
| --- | --- | --- |
| Eşzamansız sunucularda zarif kapatma veya yenilemeyi koordine etmek (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux ve macOS; birleştirici çekirdek izlemeli eşzamansız akışlar |
| Seçilen bir iş parçacığında belirlenimli olarak dağıtılan yakalayan işleyici | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux ve macOS; açık yoklamalı kapsamlı kayıt |
| Süreç çapında yakalamayan bayrak veya hafif geri çağırma | `core.sys.signal.on_signal` + `SignalFlag` | Asgari ek yük; sinyal bağlamından ayarlanan atomik bayrak |
| Varsayılan çekirdek sinyal eğilimini yoksaymak veya geri yüklemek (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Doğrudan süreç eğilim denetimi |
| Çıkışta otomatik geri yüklemeli kapsamlı CLI / betik tuzakları | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux ve macOS; `@must_consume` `affine` RAII koruması |

---

## Hızlı başlangıç {#quick-start}

### Saf sinyal üstverisi ve `SignalFlag` durumu (işletim sistemi sinyalleri olmadan çalıştırılabilir) {#pure-signal-helpers}

```verum
mount core.sys.signal.{Signal, SignalFlag};

fn main() {
    let sig = Signal.Term;
    assert_eq(sig.name(), "SIGTERM");
    assert(sig.is_catchable());
    assert(!Signal.Kill.is_catchable());

    let flag = SignalFlag.new();
    assert(!flag.is_set());
    flag.set();
    assert(flag.take());
    assert(!flag.is_set());
    print(f"signal ok: {sig.name()} ({sig.to_raw()})\n");
}
```

### `select` ve `CancellationToken` ile zarif sunucu kapatma {#graceful-server-shutdown-with-select-and-cancellationtoken}

`SIGINT`, `SIGTERM` veya `SIGHUP` geldiğinde etkin çalışanlar arasında
eşgüdümlü bir boşaltma başlatmak için `shutdown_signals()` işlevini
`core.async.cancellation` içindeki `CancellationTokenSource` ile birleştirin:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // İptal edilene kadar bağlantıları kabul et veya iş birimlerini işle.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Bağlantısı kesilmiş soketlerin süreci öldürmek yerine hata döndürmesi için SIGPIPE'ı yoksay.
    let _ = ignore_signal(Signal.Pipe);

    let shutdown = CancellationTokenSource.new();
    let worker_token = shutdown.token();

    select {
        result = serve(worker_token).await => {
            match result {
                Result.Ok(()) => print("Server exited normally"),
                Result.Err(msg) => print(f"Server error: {msg}"),
            }
        },
        sig = shutdown_signals().await => {
            let received: Signal = sig?;
            print(f"Received {received.name()}, starting graceful shutdown");
            shutdown.cancel();
        },
    }

    Result.Ok(())
}
```

### `SIGHUP` üzerinde canlı yapılandırma yenileme {#live-configuration-reload-on-sighup}

Süreci yeniden başlatmadan yapılandırmayı yenilemek için yinelenen teslimatlar
boyunca kalıcı bir `SignalStream` açık tutun:

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

async fn watch_reloads() -> Result<(), SignalStreamError> {
    let mut stream: SignalStream = signal_stream(&[Signal.Hup, Signal.Term])?;

    while let Maybe.Some(item) = stream.next().await {
        match item? {
            Signal.Hup => {
                print("Reloading configuration after SIGHUP");
                reload_config();
            },
            Signal.Term => {
                print("Stopping reload watcher after SIGTERM");
                break;
            },
            _ => {},
        }
    }

    Result.Ok(())
}
```

---

## `Signal` tanımlayıcıları (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal`, standart POSIX sinyallerini temsil eder (Windows üzerinde `to_raw`
ve `from_raw` için konsol denetim-olayı eşlemeleriyle). `Debug`, `Display`,
`PartialEq`, `Eq`, `Clone` ve `Copy` uygular.

### Varyantlar ve platform numaraları {#variants-and-platform-numbers}

| Varyant | POSIX adı | Linux | macOS | Windows `to_raw()` | Yakalanabilir | Anlam |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Evet | Uçbirim bağlantısı kesilmesi veya yapılandırma yenileme |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Evet | Etkileşimli kesme (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Evet | Klavyeden çıkış (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Evet | Geçersiz yönerge |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Evet | Süreç iptali |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Evet | Kayan nokta istisnası |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **Hayır** | Koşulsuz süreç sonlandırma |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Evet | Geçersiz bellek başvurusu |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Evet | Okuyucusu olmayan bir boruya veya sokete yazma |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Evet | Alarm zamanlayıcısı doldu |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Evet | Zarif sonlandırma isteği |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Evet | Kullanıcı tanımlı sinyal 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Evet | Kullanıcı tanımlı sinyal 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Evet | Alt süreç durduruldu veya sonlandırıldı |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Evet | Durdurulmuş bir süreci sürdür |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **Hayır** | Koşulsuz süreç durdurma |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Evet | Uçbirim durdurması (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Evet | Uçbirim pencere boyutu değişti |

### `Signal` yöntemleri {#signal-methods}

| Yöntem | İmza | Davranış |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Hedef platformun ham sinyal numarasını döndürür (Windows'ta desteklenmeyen sinyaller için `-1`). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Bir hedef platform sinyal numarasını `Signal` değerine dönüştürür veya tanınmıyorsa `Maybe.None` döndürür (`0`, `2` ve `6` Windows'ta `Int`, `Term` ve `Abort` olarak eşlenir). |
| `name` | `pure fn name(&self) -> Text` | Kanonik POSIX adını döndürür (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). `Display` ve `Debug` tarafından da kullanılır. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | `Signal.Kill` ve `Signal.Stop` için `false`, diğer tüm varyantlar için `true` döndürür. |

---

## Eşzamansız bekleme ve akış (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

`core.signal` içindeki tüm öğeler yalnızca `@cfg(any(target_os = "linux", target_os = "macos"))`
koşulu sağlandığında derlenir.

### Tek seferlik eşzamansız işlevler {#one-shot-async-functions}

| İşlev | İmza | Tamamlanma koşulu |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Abonelik sonrası ilk `Signal.Int` teslimatı |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Abonelik sonrası ilk `Signal.Term` teslimatı |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Abonelik sonrası ilk `Signal.Hup` teslimatı |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | İlk `Signal.Int`, `Signal.Term` veya `Signal.Hup` teslimatı |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | `signals` içindeki herhangi bir sinyalle eşleşen ilk teslimat; boş dilim için `SignalStreamError.EmptySubscription` döndürür |

### Kalıcı abonelikler (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>`,
herhangi bir çekirdek izlemesi kurmadan önce istenen her sinyali doğrular,
yinelenen girdileri tekilleştirir, abonenin başlangıç dönemini kaydetmek için
her izlemeyi yeniler ve bir `SignalStream` döndürür.

| Yöntem / Uygulama | İmza | Davranış |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Süreç sahipliğindeki çekirdek izlemeleri üzerinde bağımsız bir abonelik imleci oluşturur. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Engellemeyen yoklama. Süreç kayıt defteri mutex'ini alır, çekirdek izlemelerini sıralı döngü (round-robin) imleç sırasıyla boşaltır ve `Maybe.Some(signal)` veya `Maybe.None` döndürür. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Eşzamansız yoklama. Boş bir akış için hemen `Maybe.None` döndürür; aksi halde `try_next()` yoklar ve sessizken eşzamansız olarak 20 ms uyur. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | `core.async.async_iterator.AsyncIterator` uygular, `SignalStream.next()` işlevine devreder. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError`, `Display` ve `Debug` uygular. Yoklama ve kayıt hataları
hiçbir zaman yapay bir sinyal teslimatı üretmez.

| Varyant | Neden |
|---|---|
| `Uncatchable(Signal)` | Abonelik `Signal.Kill` veya `Signal.Stop` istedi. Herhangi bir izleme kurulmadan önce baştan doğrulanır. |
| `OperatingSystem(Signal, OSError)` | Platform `SignalWatch` kurulumu veya boşaltması bir işletim sistemi hatasıyla başarısız oldu. |
| `Poisoned` | Süreç genelindeki sinyal kayıt defteri mutex'i kilitliyken oluşan bir panikle zehirlendi. |
| `SequenceExhausted(Signal)` | `Signal` için 64 bitlik teslimat dönem sayacı taştı; bu hata yüzeye çıkmadan önce bekleyen bildirimler yine de teslim edilir. |
| `EmptySubscription` | `wait_for(&[])` boş bir sinyal dilimiyle çağrıldı. |

### Teslimat ve sahiplik semantiği {#delivery-and-ownership-semantics}

- **Birleştirici bildirimler:** Yoklamalar arasındaki birden çok işletim sistemi teslimatı, boş olmayan çekirdek boşaltması başına dönemi bir kez ilerletir. `SignalStream`, tekil `kill(2)` çağrılarının kayıpsız bir sayacı değil, bir bildirim akışıdır.
- **Bağımsız imleçler:** Aynı sinyale abone olan iki örtüşen `SignalStream` değerinin her biri kendi gözlemlenen dönemini izler. Birini yoklamak, diğerinin bekleyen bildirimini tüketmeden paylaşılan dönemi ilerletir.
- **Önceki teslimatların yeniden oynatılmaması:** Bir akış oluşturmak taban çizgisini geçerli döneme ayarlar; böylece `signal_stream(...)` öncesinde teslim edilen sinyaller yeniden oynatılmaz.
- **Sıralı döngü (round-robin) adaleti:** Her `try_next()` çağrısı başlangıç imlecini döndürür; böylece gürültülü bir sinyal aynı abonelikteki diğer sinyalleri aç bırakmaz.
- **Süreç ömürlü izlemeler:** `core.signal` üzerinden kurulan izlemeler süreç genelindeki bir kayıt defterinde yaşar ve tekil `SignalStream` değerleri düşürüldükten sonra bile kurulu kalır. Çok sinyalli bir istek çekirdek kurulumunun ortasında başarısız olursa, halihazırda kurulu izlemeler kayıt defterinin sahipliğinde kalır. `ignore_signal`, `reset_signal` veya `SignalRegistration.install` çağrılarını doğrudan bu sahip ile koordine edin.

---

## Eğilimler ve eşzamanlı geri çağırmalar (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Ham eğilim denetimine, sinyal güvenli atomik bir bayrağa, otomatik süreç
geri çağırmalarına veya yerel durumu yakalayan kapsamlı bir geri çağırmaya
gereksinim duyduğunuzda doğrudan `core.sys.signal` kullanın.

### Serbest işlevler {#free-functions}

| İşlev | İmza | Platform ve davranış |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Linux/macOS üzerinde ortamsız bir süreç geri çağırması kurar. Arka plandaki eşzamansız bir çalışan (`dispatch_async_worker`) izlemeleri her 10 ms'de bir yoklar ve işleyiciyi birleştirilmiş toplu iş başına bir kez çalıştırır. Yeniden kayıt geri çağırmayı değiştirir. Yakalayan kapanışlar `SignalError.RequiresOwnedRegistration(sig)` döndürür. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Linux/macOS üzerinde `SIG_IGN` kurar (veya etkin bir otomatik izlemeyi günceller). `Kill` ve `Stop` reddedilir. Yaygın olarak `Signal.Pipe` için kullanılır. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Linux/macOS üzerinde `SIG_DFL` geri yükler (veya etkin bir otomatik izlemeyi günceller). `Kill` ve `Stop` reddedilir. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | `kill(getpid(), signum)` aracılığıyla geçerli sürece `sig` gönderir. Otomatik bir çalışanın geri çağırmayı çağırmayı bitirmesinden önce dönebilir. |

### `SignalFlag` — atomik sinyal güvenli bayrak {#signalflag-atomic-signal-safe-flag}

`raise_signal`, arka plan sinyal çalışanı bir `on_signal` geri çağırmasını
çalıştırmadan önce dönebileceğinden, bir işleyiciden ana döngüye tamamlanmayı
`SignalFlag` (`Acquire`/`Release`/`AcqRel` sıralamalı `AtomicBool` destekli;
`Debug` ve `Display` uygular) aracılığıyla iletin:

| Yöntem | İmza | Sıralama ve davranış |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Ayarlanmamış bir bayrak (`false`) oluşturur. `static` bağlamalarda güvenlidir. |
| `set` | `fn set(&self)` | Bayrağı ayarlar (`Release`). |
| `clear` | `fn clear(&self)` | Bayrağı temizler (`Release`). |
| `take` | `fn take(&self) -> Bool` | Önceki değeri atomik olarak okur ve `false` değerine sıfırlar (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Geçerli bayrak durumunu okur (`Acquire`). |

```verum
mount core.sys.signal.{Signal, SignalFlag, on_signal};

static STOP_REQUESTED: SignalFlag = SignalFlag.new();

fn mark_stop() {
    STOP_REQUESTED.set();
}

fn run_loop() {
    let _ = on_signal(Signal.Int, mark_stop);
    while !STOP_REQUESTED.is_set() {
        do_unit_of_work();
    }
    print("Exiting after SIGINT");
}
```

### `SignalRegistration` — kapsamlı yakalayan geri çağırmalar {#signalregistration-scoped-capturing-callbacks}

Linux ve macOS üzerinde `SignalRegistration`, hem işletim sistemi eğilim
izlemesine hem de kaydın yaşam süresi boyunca geçerli olan **yerel verileri
yakalayabilen** eşzamanlı bir `fn()` geri çağırmasına sahip olan bir `affine`
kaynaktır:

| Yöntem | İmza | Davranış |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | `sig` için işletim sistemi eğilimini münhasıran ayırır ve `handler` bağlar. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Yeni bir geri çağırmayla değiştirir; halihazırda bekleyen herhangi bir bildirim yeni geri çağırmayı çağırır. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | İzlemeyi **çağıran iş parçacığında** boşaltır. Boş olmayan bir toplu iş için `handler` bir kez çağrıldıktan sonra `Result.Ok(true)`, sessizken `Result.Ok(false)` döndürür. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Kurulumdan önce etkin olan işletim sistemi eğilimini açıkça geri yükler. |
| `Drop` | `fn drop(&mut self)` | Kayıt düşürüldüğünde önceki eğilimi otomatik olarak geri yükler. |

Bir `SignalRegistration` etkinken o sinyalin işletim sistemi eğiliminin
münhasır sahipliğini tutar: `close()` veya düşürme eğilimi geri yükleyene
kadar diğer izlemeler, `ignore_signal` ve `reset_signal` bunun üzerine yazamaz.

### `SignalError` {#signalerror}

`SignalError`, `Debug`, `Display`, `Describable`, `PartialEq` ve `Eq` uygular.

| Varyant | Neden |
|---|---|
| `Uncatchable(Signal)` | `Signal.Kill` veya `Signal.Stop` işlenmeye, yoksayılmaya veya sıfırlanmaya çalışıldı. |
| `InvalidSignal(Int)` | Tanınmayan platform sinyal numarası. |
| `RequiresOwnedRegistration(Signal)` | `on_signal` veya `SignalGuard.install` işlevine yakalayan bir kapanış geçirildi; bunun yerine `SignalRegistration.install` kullanın. |
| `RegistrationFailed(Int)` | Çekirdek izlemesi veya `sigaction` kurulumu/geri yüklemesi başarısız oldu ya da eğilim zaten münhasıran ayrılmış durumda. |
| `RaiseFailed(Signal, Int)` | `kill(2)` taşınan işletim sistemi `errno` koduyla başarısız oldu. |
| `Unsupported(Signal)` | İşlemin hedef platformda arka ucu yok (örneğin Windows). |

---

## Kabuk RAII korumaları (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

CLI araçları ve betikler için `core.shell.signal` (Halka 5), `core.sys.signal`
üzerine nesil izlemeli RAII korumaları katmanlar:

| Öğe | İmza | Davranış |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Bir sinyal kayıt neslini tutar; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)` ve `Drop`. Geçerli korumayı serbest bırakmak önceki işletim sistemi eğilimini geri yükler; yerini yenisine bırakmış bir korumayı serbest bırakmak yeni işleyiciyi etkin bırakır. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Yakalamayan bir süreç işleyicisi kurar (`on_signal` için takma ad). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | `Signal.Int` için bir işleyici kurar. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | `Signal.Term` için bir işleyici kurar. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | `Signal.Int`, `Signal.Term` ve `Signal.Hup` için `handler` kurar. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | `body()` süresince `SignalGuard` üzerinden `handler` kurar, ardından korumayı serbest bırakır (kurulum başarısız olursa panikler). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `Signal.Int` için özelleşmiş `with_trap`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | `body()` sırasında `sig` sinyalini yoksayar ve sonrasında `SIG_DFL` geri yükler. |

---

## Mevcut sınırlamalar ve durum {#current-limitations-and-status}

:::warning{title="Bağımsız Linux AArch64 yakalayan işleyicileri"}
Yakalayan bir `SignalRegistration` işleyicisi kuran bağımsız (freestanding)
bir yerel Linux AArch64 ikili dosyası, kapanış tahsisi ve istisna yolları
bellek, G/Ç ve POSIX iş parçacığı yerel depolama sembollerine başvurduğu
için şu anda bağlama (link) zamanında başarısız olur. Yakalamayan işleyiciler
ve barındırılan (hosted) derlemeler etkilenmez.
:::

- **Windows kapsamı:** `Signal.to_raw` ve `Signal.from_raw` Windows üzerinde `Int`, `Term` ve `Abort` sinyallerini eşler, ancak `core.signal` ve `core.sys.signal` içindeki geri çağırma/eğilim API'leri yalnızca Linux ve macOS üzerinde arka uca sahiptir (diğer hedeflerde `SignalError.Unsupported`).
- **Münhasır eğilim sahipliği:** Belirli bir sinyalin işletim sistemi eğilimini aynı anda yalnızca bir çekirdek izlemesi (`core.signal` genel kayıt defteri, `on_signal` veya bir `SignalRegistration`) ayırabilir.

| Modül | Durum | Test paketi |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## Ayrıca bkz. {#see-also}

- **[`core.sys`](/tr/docs/stdlib/sys)** — platform sistem çağrısı katmanları, `OSError` ve `SignalWatch` iç yapıları.
- **[`core.async`](/tr/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken` ve zamanlayıcılar.
- **[`core.shell`](/tr/docs/stdlib/shell)** — betik yardımcıları ve `core.shell.signal`.
- **[`core.sync`](/tr/docs/stdlib/sync)** — `SignalFlag` ve `DeliveryEpoch` destekleyen atomik ilkeller.
- **[`core.runtime`](/tr/docs/stdlib/runtime)** — otomatik sinyal geri çağırmalarını yürüten çalışan havuzu.
