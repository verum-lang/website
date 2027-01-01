---
sidebar_position: 1
title: Async komutlar ve abonelikler
description: "Verum usulü yan etkiler — somutlaştırılmış, iptal edilebilir, eşzamansız (async)."
locale: "tr"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/tr/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "core.term.app içindeki Command ve Subscription kılavuzu; core-tests/term/app/command stable durumdadır ve core-tests/term/app/subscription kısmi yorumlayıcı kapsamına sahiptir (fabrikalar ve AppStream yoklaması); canlı TTY olay döngüsü yürütmesi ve yerel AOT denkliği ise ayrıca izlenmektedir."
---

# Async komutlar ve abonelikler {#async-commands-subscriptions}

`Command` / `Subscription` ikiliği, bir TUI uygulamasının ağ, disk,
zamanlayıcılar ve akışlar gibi gerçek işleri yaparken `update` işlevini saf
tutmasının yoludur. Bu sayfa bir çalışma rehberidir; türlerin kendisi için
[Elm örüntüsü](../concepts/elm-pattern.md) sayfasına bakın.

## Hızlı başlangıç {#quick-start}

Zamanlayıcı abonelikleri (`interval`, `once`, `sub_batch`) ile birlikte paralel (`batch`) ve sıralı (`sequence`) komutları birleştirin:

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## Özet (TL;DR) {#tl-dr}

| İstediğiniz… | Bunu kullanın |
|---|---|
| Eşzamanlı bir thunk çalıştırıp dönüş değerini `Msg`'ye dönüştürmek | `perform(thunk)` |
| Bir `AppFuture<Msg>` görevi başlatıp sonucunu `Msg` olarak teslim etmek | `task(app_future)` |
| Birkaç komutu paralel olarak yürütmek | `batch([c1, c2, c3])` |
| Birkaç komutu sırayla yürütmek | `sequence([c1, c2, c3])` |
| Tek seferlik zamanlayıcı → `d` sonrasında Msg | `tick(d, \|\| Msg.Timeout)` |
| Periyodik tik | `interval(d, \|\| Msg.Tick)` |
| Zaman damgalı tik | `every(d, \|t\| Msg.Clock(t))` |
| Sahip olunan bir `Heap<dyn AppStream<Msg>>` akışından almak | `sub_from_stream(stream)` |
| Çıkış | `quit()` |

Uygulama döngüsü (`core.term.app` içindeki `run` ve `run_async`), komutları ve abonelikleri her karede `noop_context()` ile yoklanan tek bir `AppPlan` kuyruğunda işbirlikçi olarak yürütür (tik başına plan başına en fazla 64 adım). Model `Command.Quit` yaydığında veya kullanıcı `Ctrl+C` tuşlarına bastığında döngüden çıkılır ve etkin planların yoklanması durdurulur, `model.on_quit()` çağrılır, terminal geri yüklenir ve döngü döndüğünde kalan `AppPlan` öğeleri düşürülür.

## Örnek: veri getir {#example-fetch-data}

`task(fut)` işlevi, çıplak bir `async { ... }` bloğunu değil `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`) uygulayan herhangi bir türü kabul eder (`Future`'dan `AppFuture`'a genel bir uygulama yoktur):

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` ilk veri getirme işlemini başlatır.
* `Load` üzerindeki `update` yeni bir getirme başlatır.
* `Loaded(Ok|Err)` sonucu kaydeder. `update` içinde `.await` yoktur — yalnızca
  değer inşası vardır.

## Örnek: bir saat {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* self.time'ı göster */ }
}
```

## Örnek: zamanlayıcı + akış birleştirme {#example-combining-timer-stream}

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

İkisi de her karede etkin `AppPlan` kuyruğu içinde işbirlikçi olarak adımlanır.

## İptal ve kapatma {#cancellation}

`run` / `run_async` her etkin `AppPlan`'a doğrudan UI döngüsü üzerinde sahip olduğundan (ayrık arka plan görevleri veya bir MPSC kanalı başlatmadan), kapatma belirlenimcidir:

1. `Command.Quit`, `Ctrl+C`, girdi EOF veya bir terminal G/Ç hatası döngüden çıkar ve etkin `AppPlan` öğelerinin yoklanmasını durdurur.
2. `model.on_quit()` çalışır.
3. `terminal.restore()` ham moddan çıkar ve ekranı geri yükler.
4. Bekleyen `AppFuture`, `Tick` ve `Subscription` düğümleri dahil kalan `AppPlan` öğeleri, döngü döndüğünde düşürülür.

Engellemesiz arka plan G/Ç'sine ihtiyacınız varsa (örneğin UI tikini durdurmaması gereken ağ istekleri), sınırlı bir kanal üzerinden iletişim kuran `core.async.spawn` ile kendi görevinizi çalıştırın ve bir `AppFuture` veya `AppStream` bağdaştırıcısı içinde `try_recv()` yoklaması yapın.

## Geri basınç (Backpressure) {#backpressure}

Her etkin `AppPlan` **kare başına en fazla 64 kez** adımlanır, böylece hızlı üreten bir `AppStream` çizmeyi veya klavye girdisini aç bırakamaz. Yine de `AppStream` uygulamalarınızı sınırlı tutun:

1. Geçerli karenin bütçesi harcandığında `poll_msg_next` işlevinin `Poll.Pending` döndürmesi için **`AppStream` bağdaştırıcısı içinde hız sınırlayın veya birleştirin** (ya da sınırlı bir kanaldan okuyun).
   İşbirlikçi yoklama döngüsüyle ilgili ayrıntılar için [Geri basınç (Backpressure)](../concepts/event-loop.md#backpressure) bölümüne bakın.
2. **`update` içinde yinelenenleri atın.** En yeni `Msg` eskilerinin yerini alıyorsa, bekleyen durumu doğrudan üzerine yazın.

## Async komutları test etme {#testing-async-commands}

`Command` bir yan etki değil bir *değer* olduğundan, onu inceleyebilirsiniz:

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("bir async komut bekleniyordu"),
    }
}
```

Tüm yolu çalıştırmak istediğinizde gerçek bir çalışma zamanıyla tümleştirme
testine geçin.
