---
sidebar_position: 2
title: Elm örüntüsü
description: "Tam async entegrasyonuyla Verum'da Model / update / view / subscriptions."
locale: "tr"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "2ca7c0be08c31d84"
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
      Sub["Subscription<br/>Interval · Stream · Signal"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R["Çizim (Render)"]
    end
```

## `Model` protokolü {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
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
`Command.Tick(duration, msg)` olarak somutlaştırın.

### `view` {#view}

`self` üzerinde **saf** ve **belirlenimci** olmalıdır. Kare başına en fazla bir
kez çağrılır; sağlanan `Frame` dışında hiçbir mutasyon yapılmaz.

### `handle_event` {#handleevent}

Düşük seviyeli bir `Event`'i yüksek seviyeli bir `Msg`'ye eşler. Olayı yok
saymak için `None` döndürün. Bu yöntem aynı zamanda önemsemediğiniz olayları
filtrelemek için de doğru yerdir — örneğin uygulamanız yalnızca klavye ile
çalışıyorsa `Event.Mouse(_)` için `None` döndürmek gibi.

### `subscriptions` {#subscriptions}

Çalışma zamanının sizin için canlı tutması gereken mesaj kaynaklarını
bildirimsel olarak tanımlar: zamanlayıcılar, akışlar, sinyal işleyicileri.
Döndürülen her `Subscription`, küresel `CancellationToken`'ı gözlemleyen
ayrık bir göreve yükseltilir.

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
| `task(fut)` | `task(async { fetch(url).await })` |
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
fn clock_and_watcher<Msg>(
    watcher: Heap<dyn Stream<Item = Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Yürütme modeli {#execution-model}

Dahili olarak `run(model)` çağrısı `block_on(run_async(model))` yapar. Async
sürüm bir `CancellationTokenSource` ve sınırsız bir `Msg` MPSC kanalı
oluşturur, ilk komutu çalışma zamanı üzerinde başlatır ve olay döngüsüne girer:

```mermaid
flowchart LR
    R["Çizim (Render)"] --> D["Boşalt<br/>try_recv ×N"]
    D --> P["Olay yoklama<br/>16ms bütçe"]
    P --> R
    P --> U["Event→Msg üzerinde update"]
    U --> Disp["Cmd Dağıt"]
    Disp --> D
```

Mesaj taşmasının çizimi aç bırakmasını önlemek için boşaltma (drain) işlemi
tik başına sınırlandırılmıştır (varsayılan 64 mesaj). Kare bütçesi
varsayılan olarak 16 ms'dir (≈ 60 FPS).

Çıkışta — `Command.Quit`, `Ctrl+C` veya hata fırlatan bir `view` durumunda —
çalışma zamanı:

1. `CancellationToken`'ı iptal eder (tüm abonelikler/async komutlar uyanır ve
   bir sonraki kontrollerinde iptali görür);
2. `model.on_quit()` işlevini çağırır;
3. terminal durumunu geri yükler (alternatif ekrandan çıkış, ham mod kapalı, imleci göster);
4. döngünün `IoResult<()>` sonucunu çağırana döndürür.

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
