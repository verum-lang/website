---
sidebar_position: 1
title: Async komutlar ve abonelikler
description: "Verum usulü yan etkiler — somutlaştırılmış, iptal edilebilir, eşzamansız (async)."
locale: "tr"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/tr/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "core.term.app içindeki Command ve Subscription kılavuzu; core-tests/term/app/command stable durumdadır, abonelikler ve tam olay döngüsü yürütmesi ise INVENTORY.md'de doğrulanmamış durumdadır."
---

# Async komutlar ve abonelikler {#async-commands-subscriptions}

`Command` / `Subscription` ikiliği, bir TUI uygulamasının ağ, disk,
zamanlayıcılar ve akışlar gibi gerçek işleri yaparken `update` işlevini saf
tutmasının yoludur. Bu sayfa bir çalışma rehberidir; türlerin kendisi için
[Elm örüntüsü](../concepts/elm-pattern.md) sayfasına bakın.

## Özet (TL;DR) {#tl-dr}

| İstediğiniz… | Bunu kullanın |
|---|---|
| Eşzamanlı bir thunk çalıştırıp dönüş değerini `Msg`'ye dönüştürmek | `perform(thunk)` |
| Eşzamansız (async) bir future başlatıp sonucunu `Msg` olarak teslim etmek | `task(future)` |
| Birkaç komutu paralel olarak yürütmek | `batch([c1, c2, c3])` |
| Birkaç komutu sırayla yürütmek | `sequence([c1, c2, c3])` |
| Tek seferlik zamanlayıcı → `d` sonrasında Msg | `tick(d, \|\| Msg.Timeout)` |
| Periyodik tik | `interval(d, \|\| Msg.Tick)` |
| Zaman damgalı tik | `every(d, \|t\| Msg.Clock(t))` |
| Sahip olunan bir `Heap<dyn Stream<Item = Msg>>` akışından almak | `sub_from_stream(stream)` |
| Çıkış | `quit()` |

Tüm async işler uygulamanın küresel `CancellationToken` yapısını gözlemler
— kullanıcı çıktığında mevcut her future bilgilendirilir ve temiz biçimde
sonlanır.

## Örnek: veri getir {#example-fetch-data}

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

İkisi de eşzamanlı çalışır; döngü mesajları sırayla (round-robin) boşaltır.

## İptal {#cancellation}

`Command.Async`, `Command.Tick` ve her `Subscription` varyantından
başlatılan tüm görevler uygulamanın `CancellationToken` yapısını gözlemler.
Çıkışta:

1. Döngü kırılır (`Ok(())` veya oluşan hatayı döndürür).
2. `cancel_src.cancel()` belirteci (token) çevirir.
3. Çalışan her görev `token.is_cancelled()` denetimi yapar ve erkenden döner.
4. `Sender<Msg>` kopyaları düşürülür (drop edilir), böylece kanal kapatılır.
5. `model.on_quit()` çalışır; terminal geri yüklenir.

Nadiren açık iptal yönetimi yazmanız gerekir; her şey hazırdır. Olağan dışı
bir şey yapıyorsanız (örneğin arayüz çıktıktan sonra bir TCP bağlantısını
açık tutmak gibi), kendi görevinizi `Command` sistemi dışında
`core.async.spawn` ile başlatın.

## Geri basınç (Backpressure) {#backpressure}

Mesaj kanalı sınırsızdır. Döngünün `update` edebileceğinden daha hızlı
üreten bir akış, bellek baskısı oluşana dek kanal arabelleğini büyütecektir.
İki çözüm:

1. **Kaynağında hız sınırlama / sıçrama önleme (throttle / debounce).**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Abonelik tarafından kabul edilen akış türü için [Geri basınç (Backpressure)](../concepts/event-loop.md#backpressure) bölümüne bakın.
2. **`update` içinde yinelenenleri atma.** En yeni `Msg` eskilerinin yerini
   alıyorsa, bayat durum geçişini doğrudan göz ardı edin.

## Async komutları test etme {#testing-async-commands}

`Command` bir yan etki değil bir *değer* olduğundan, onu inceleyebilirsiniz:

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("bir async komut bekleniyordu"),
    }
}
```

Tüm yolu çalıştırmak istediğinizde gerçek bir çalışma zamanıyla tümleştirme
testine geçin.
