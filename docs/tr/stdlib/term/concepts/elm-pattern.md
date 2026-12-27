---
sidebar_position: 2
title: Elm örüntüsü
description: "Tam async entegrasyonuyla Verum'da Model / update / view / subscriptions."
locale: "tr"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
slug: "/tr/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "core.term.app'in Model / Command / Subscription mimarisine yönelik kavramsal kılavuz; core-tests/term/app/command stable ve core-tests/term/app/accessibility complete durumdadır, tam olay döngüsü ve istemler ise INVENTORY.md'de doğrulanmamış durumdadır."
---

# Verum'da Elm örüntüsü {#the-elm-pattern-in-verum}

Verum'un TUI çatısı The Elm Architecture (TEA) etrafında inşa edilmiştir: saf
bir durum geçiş işlevi, saf bir görünüm işlevi ve çalışma zamanının
gerçekleştirmesi gereken yan etkili çalışma zamanı eylemlerinin (komutların)
somutlaştırılmış (reified) bir tanımı — Verum'un derleme zamanı hesaplama
özelliklerinden ayrıdır. TEA yalnızca biçimsel bir tercih değildir — çatının size yapısal
eşzamanlılığı, belirlenimci (deterministic) testleri ve güvenli iptali
doğrudan sunabilmesini sağlayan temel yapıdır.

```mermaid
flowchart LR
    subgraph Runtime["Çalışma Zamanı"]
      E["Olay<br/>Klavye / Fare / Yeniden Boyutlandırma"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[("Yeni durum")]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R["Çizim (Render)"]
    end
```

## Hızlı başlangıç {#quick-start}

Saf bir TEA `update` durum makinesini doğrudan `main()` içinde sürün ve üretilen `Command` değerlerini doğrulayın:

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## `Model` protokolü {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

Yalnızca `update` ve `view` zorunludur. Diğerlerinin makul varsayılanları vardır.

### `init` {#init}

Başlangıçta dağıtılacak ilk `Command`'ı döndürür. Kalıcı durumu yüklemek,
önbellekleri hazırlamak veya tek seferlik bir karşılama zamanlayıcısı kaydetmek
için kullanın.

### `update` {#update}

**Saf** olmalıdır. Verilen bir `Msg` için `self`'i günceller ve *çalışma
zamanının bundan sonra ne yapması gerektiğini* açıklayan bir `Command`
döndürür. Burada G/Ç yapmayın; bunu `Command.Async(future)` veya
`Command.Tick(duration, thunk)` olarak somutlaştırın.

### `view` {#view}

`self` üzerinde **saf** ve **belirlenimci** olmalıdır. Kare başına en fazla bir
kez çağrılır; sağlanan `Frame` dışında hiçbir mutasyon yapılmaz.

### `handle_event` {#handleevent}

Düşük seviyeli bir `Event`'i yüksek seviyeli bir `Msg`'ye eşler. Olayı yok
saymak için `None` döndürün. Bu yöntem aynı zamanda önemsemediğiniz olayları
filtrelemek için de doğru yerdir — örneğin uygulamanız yalnızca klavye ile
çalışıyorsa `Event.Mouse(_)` için `None` döndürmek gibi.

### `subscriptions` {#subscriptions}

Çalışma zamanının her karede yoklaması gereken mesaj kaynaklarını bildirimsel olarak tanımlar: zamanlayıcılar (`interval`, `every`, `once`) ve özel `AppStream<Msg>` bağdaştırıcıları (`sub_from_stream`). Döngü etkin abonelikleri işbirlikçi `AppPlan` kuyruğu içinde izler ve çıkışta bunları otomatik olarak düşürür.

### `on_quit` {#onquit}

Olay döngüsü sonlandıktan sonra ve terminal geri yüklenmeden önce çağrılır.
Durumu diske yazmak, son bir özet günlüğü kaydetmek vb. için kullanın.

## Komutlar — dışa dönük çalışma zamanı eylemleri {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // eşzamanlı thunk
    | Async(Heap<dyn AppFuture<Msg>>)               // async future
    | Batch(List<Command<Msg>>)                     // paralel dağıtım
    | Sequence(List<Command<Msg>>)                  // seri zincir
    | Tick(Duration, fn() -> Msg)                   // gecikmeli thunk
    | Quit;                                         // çalışma zamanından çık
```

### Oluşturucular {#builders}

| Üretici | Örnek |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(FetchUsersTask.new(url))` (`fut: F where F: AppFuture<Msg>`) |
| `batch([a, b])` | ikisini paralel olarak başlatır |
| `sequence([a, b])` | `b` başlamadan önce `a` tamamlanır |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | tek seferlik |
| `quit()` | zarif kapanış |

### Birleştiriciler {#combinators}

`Command`, applicative tarzda bir DSL sunar:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // paralel dağıtım
    .then(perform(|| Msg.Ready));       // seri
```

`and`, `Noop` değerini yutar ve iç içe geçmiş `Batch` yapılarını düzleştirir;
`then` ise iç içe geçmiş `Sequence` yapılarını düzleştirir. İkisi de sıralama
anlambilimini korur.

## Abonelikler — gelen akışlar {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Her 60 ms'de bir animasyon tik'i için `interval(Duration.from_millis(60), on_tick)`
işlevine `fn() -> Msg` türünde bir geri çağrı geçirin.
Bir saat ile bir dosya sistemi izleyicisini birleştirmek için izleyicinin sahip
olunan akışını aboneliğe geçirin.

```verum
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Yürütme modeli {#execution-model}

Hem `run(model)` hem de `run_async(model)` aynı işbirlikçi `run_loop(model)` (`core/term/app/app.vr`) işlevini sürer. Döngü etkin `List<AppPlan<M.Msg>>` kuyruğunu `model.init()` ve `model.subscriptions()` ile tohumlar, ardından şunu yineler:

```mermaid
flowchart LR
    R["Kare Çizimi (Render Frame)"] --> S["AppPlan Adımla<br/>≤64 adım / plan"]
    S --> U["model.update → AppPlan kuyruğa al"]
    U --> P["Olay yoklama<br/>16ms bütçe"]
    P --> R
    P --> E["handle_event → update"]
    E --> S
```

Her etkin `AppPlan`, `noop_context()` ile tik başına en fazla 64 adım yoklanır (mesaj taşmasının çizimi aç bırakmasını önleyerek) ve terminal girdisi 16 ms'lik bir kare bütçesiyle (≈ 60 FPS) yoklanır.

Çıkışta — `Command.Quit`, `Ctrl+C`, girdi EOF veya bir terminal G/Ç hatası durumunda — çalışma zamanı:

1. tik döngüsünden çıkar ve etkin `AppPlan` düğümlerini yoklamayı durdurur;
2. `model.on_quit()` işlevini çağırır;
3. terminal durumunu geri yükler (alternatif ekrandan çıkış, ham mod kapalı, imleci göster);
4. döngü dönerken kalan `AppPlan` düğümlerini düşürür ve `IoResult<()>` sonucunu çağırana geri verir.

## `update` işlevini test etme {#testing-update}

`update` saf olduğu için birim test yazmak son derece kolaydır:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

`view` işlevi de sahte (mock) bir `Frame`/`Buffer` karşısında aynı derecede
test edilebilirdir. Anlık görüntü testi, ortaya çıkan `Buffer.to_lines()`
sonucunu depoya kaydedilmiş beklenen çıktıyla karşılaştırır — bkz.
[test rehberi](../guides/testing-tui.md).
