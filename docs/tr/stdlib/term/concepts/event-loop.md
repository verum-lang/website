---
sidebar_position: 3
title: Olay döngüsü
description: "Olayların termios'tan update'e akışı ve async komutların gidiş-dönüş yolu."
locale: "tr"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/tr/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "core.term olay döngüsüne yönelik kavramsal kılavuz; core-tests/term/app/command stable, core-tests/term/app/accessibility complete durumundadır ve core-tests/term/event/{keys, types} ile app/prompt yorumlayıcı altında geçer (partial), tam canlı TTY döngüsü yürütmesi ise ayrı doğrulama gerektirir."
---

# Olay döngüsü {#the-event-loop}

Çalışma zamanının döngüsünü anlamak, bir TUI uygulamasında başarım, sıralama ve
eşzamanlılık hakkında akıl yürütmenin anahtarıdır. Bu sayfa döngünün tek bir
tikini uçtan uca inceler.

## Hızlı başlangıç {#quick-start}

`Event.Key` ve `Event.Resize` girdilerini oluşturun ve sınıflandırma yardımcılarını inceleyin:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## Tik {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Kullanıcı
    participant K as Çekirdek (tty)
    participant S as EventStream
    participant L as Ana döngü
    participant Q as AppPlan kuyruğu
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: etkin planları adımla (plan başına en fazla 64 adım, noop_context)
    Q-->>L: hazır Msg
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: AppPlan kuyruğa ekle
    U->>K: tuşa basış
    K->>S: bayt akışı
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: AppPlan kuyruğa ekle
    L->>L: sonraki tik
```

Her tik **çizim → etkin planları ilerlet → yokla** adımlarını yürütür. Yük
olmadığında `run_loop`, `events.poll_result(frame_budget)` içinde en fazla bir
kare süresi (16 ms) boyunca bekler, ardından bir olay ya da zaman aşımı
üzerine uyanır — boşta bile kararlı ~60 FPS temposu sağlar, böylece
`Subscription.Interval` ve `Once` zamanlayıcıları zamanında tetiklenir.

## Kare bütçesi {#frame-budget}

Kare bütçesi `run` ve `run_async` içinde 16 ms (~60 FPS) olarak sabitlenmiştir.
Farklı bir yoklama zaman aşımı gerektiren uygulamalar `Terminal` ve
`EventStream.poll_result` yapılarını doğrudan sürer.

## Mesaj önceliği {#message-priority}

Tek bir tik içinde etkin komut ve abonelik planları olay yoklamasından
**önce** ilerletilir. Bu nedenle `Command.Async`, zamanlayıcılar veya akışlar
tarafından üretilen mesajlar, bir sonraki tuş basışı işlenmeden önce model
durumunu günceller. Yoğun bir üreticinin terminal girdisini aç bırakmaması
için her plan tik başına en fazla 64 adımla sınırlandırılır.

## Async komutlar — gidiş dönüş {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["AppPlan kuyruğu"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M[Model.update]
    M -->|Command| P
```

* `Command.Async`, `core.term.app.command` modülündeki `task(fut)` aracılığıyla
  oluşturulan bir `Heap<dyn AppFuture<Msg>>` yapısını sarmalar ve her tikte
  `run_loop` içinde `noop_context()` ile işbirlikçi biçimde yoklanır.
* `poll_msg`, `Poll.Ready(msg)` döndürdüğünde mesaj doğrudan `model.update(msg)`
  işlevine iletilir ve ortaya çıkan her komut etkin plan kuyruğuna girer.
* `Command.Quit` veya `Ctrl+C` durumunda `run_loop` tik döngüsünden çıkar,
  `model.on_quit()` işlevini çağırır ve `terminal.restore()` ile terminali
  geri yükler.

## Abonelikler — gidiş dönüş {#subscriptions-round-trip}

`model.subscriptions()` başlangıçta etkin bir `AppPlan` olarak kaydedilir:

| Varyant | Çalışma zamanı davranışı |
|---|---|
| `Interval(d, f)` | Her tikte monoton `Instant.now()` değerini yoklar ve her `d` süresi dolduğunda `f()` üretir |
| `Every(d, f)` | `Interval` ile aynıdır, tik `Instant` değerini `f(now)` işlevine geçirir |
| `Once(d, f)` | `d` süresi dolduktan sonra `f()` işlevini bir kez tetikler ve tamamlanır |
| `StreamSub(s)` | `Heap<dyn AppStream<Msg>>` yapısını `poll_msg_next` ile yoklar, `Maybe.None` olana kadar öğeler üretir |
| `Batch([s…])` | Alt abonelikleri plan içinde eşzamanlı iş düğümleri olarak genişletir |

`Command.Quit` veya `Ctrl+C` döngüden çıktığında etkin planların yoklanması durur,
`model.on_quit()` ve `terminal.restore()` çalışır ve kalan planlar döngü
döndüğünde bırakılır (drop edilir).

## Sıralama garantileri {#ordering-guarantees}

* Tek bir `update` çağrısından üretilen komutlar `Batch`/`Sequence` içinde
  yazıldıkları sırayla kuyruğa alınır.
* `Sequence(a, b)` komutu, `b` başlamadan önce `a`'nın tamamlanacağını garanti eder.
* `Batch(a, b)` komutu alt komutları kesin bir tamamlanma sırası olmaksızın paralel dağıtır.
* Bir tik içinde hazır düğümler, plan başına 64 adımlık sınıra kadar FIFO sırasıyla boşaltılır.

## Küresel kısayollar {#global-hotkeys}

`handle_event` işlevinden bağımsız olarak çalışma zamanı şunları yakalar:

* `Ctrl+C` → zarif çıkış (döngüden çıkar, `model.on_quit()` çağrılır ve
  terminali geri yükler).
* `SIGTSTP`/`SIGCONT` işbirliğiyle `Ctrl+Z` askıya alma / sürdürme henüz
  uygulanmamıştır.

`Ctrl+C` denetimi `handle_event`'ten *önce* çalışır ve koşulsuzdur; bu nedenle
`handle_event` onu bastıramaz.

## Geri basınç (Backpressure) {#backpressure}

Her etkin plan tik başına en fazla 64 kez ilerlediği için hızlı akışlar
tik başına bütçelerini doldurabilir. Yüksek frekanslı üreticileri
`core.async.stream.StreamExt` modülündeki `throttle`/`debounce` ile sarmalayın:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream`, sahip olunan bir `Heap<dyn AppStream<Msg>>` alır. Halihazırda
bu nitelik-nesnesi (trait-object) türüne sahip bir akış geçirin. Örneğin,
`stream_once(7)` üzerinden kısıtlanmış akışa `Heap.new` uygulamak somut türünü
içeren bir yığın (heap) üretir; bu değeri doğrudan `sub_from_stream`'e geçirmek
`E400` hatasına yol açar.
