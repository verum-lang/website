---
sidebar_position: 5
title: TUI uygulamalarını test etme
description: "update için birim testleri, view için anlık görüntü testleri ve sanal terminal ile entegrasyon testleri."
locale: "tr"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/tr/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "core.term modellerini ve Buffer anlık görüntülerini test etme kılavuzu; core-tests/term/app/command stable ve core-tests/term/app/accessibility complete durumdadır, Layer 3 işleme ve tam uygulama döngüsü paketleri ise INVENTORY.md'de doğrulanmamış durumdadır."
---

# TUI uygulamalarını test etme {#testing-tui-applications}

Elm mimarisi yan etkili çalışma zamanı eylemlerini `Command` değerleri olarak somutlaştırdığı ve
`view` saf bir işlev olduğu için Verum TUI uygulamaları test edilmeye
olağanüstü derecede uygundur. Üç test katmanı tüm yığını kapsar:

## Hızlı başlangıç {#quick-start}

Bir terminal arka ucu başlatmadan doğrudan `main()` içinde belirlenimci (deterministic) bir model geçişi çalıştırın:

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. `update` için birim testi {#1-unit-test-update}

Aşağıdaki iki model kütüphaneye değil SİZE aittir — bir TUI modeli,
`update` yönteminizin üzerinde uygulandığı herhangi bir kayıt türüdür.
Hem `CounterModel` hem de `DataModel` bu sayfadaki her test bloğunun
tek başına çalışabilmesi için burada açıkça yazılmıştır:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // iyi — bir görev istedik
        _ => panic("expected Async"),
    }
}
```

`update` saf olduğu için, bir `Msg` listesiyle tüm kullanıcı yolculuklarını
yürütebilir ve son model durumunu doğrulayabilirsiniz — sahte nesne (mock)
gerekmez.

## 2. `view` için anlık görüntü testi {#2-snapshot-test-view}

Sabit boyutlu bir ara belleğe işleyin ve metin izdüşümünü karşılaştırın:

`Frame` genel bir yapıcıya sahip değildir — bir test doğrudan onu
oluşturamaz — bu nedenle bir anlık görüntü testi bir katman aşağıya, bir
bileşenin içine işlediği `Buffer` düzeyine iner. `Widget.render(area, buf)`
eklem noktasıdır:

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
}
```

`Buffer` ayrıca `from_rect`, `get`, `set_string`, `set_style`, `fill`,
`merge` ve `reset` yöntemlerini de taşır.

:::caution{title="Anlık görüntü yardımcısı yok"}
`snapshot_assert` ve `core.test.snapshot` mevcut değildir — `core/test/`
dizini yoktur. Yukarıdaki gibi hazır değerlerle karşılaştırın veya dosyayı
kendiniz yazın; kütüphanede yazıp-fark-alma işlemini yapan hiçbir şey yoktur.
:::

## 3. Sanal terminal ile entegrasyon testleri {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Sanal terminal test düzeneği yok"}
`core.term` yedi alt modül sağlar (`raw`, `event`, `style`, `render`,
`layout`, `widget` ve `app`). Bir `core.term.testing` modülü, sanal terminal
test düzeneği veya sahte saatli asenkron yürütücü sunmaz.
:::

Bellek içinde çok adımlı olay → `Msg` → işleme gidiş-dönüşlerini test etmek
için `KeyEvent.press` ile doğrudan `Event` değerleri oluşturun (veya ham
bayt dizilerini `core.term.event` içindeki `InputParser` aracılığıyla çözün),
bunları `handle_event` ve `update` yöntemlerine geçirin ve ortaya çıkan
modeli bir `Buffer` içine işleyin:

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### Belirlenimci asenkron davranış {#deterministic-async}

`core.term.app` elle yönetilen veya sahte saatli bir yürütücü sağlamadığı
için, asenkron ve zamanlanmış davranışları `update` yönteminin döndürdüğü
`Command` değerlerini (`Command.Async`, `Command.Tick`, `Command.Batch`,
`Command.Sequence`) doğrulayarak ve altta yatan `AppFuture<Msg>` ya da
yardımcı işlevleri doğrudan test ederek sınayın.

## Neleri test etmeli, neleri atlamalı {#what-to-test-what-to-skip}

Test edin:

* `update` içindeki her `Msg` → durum geçişini (olağan yol + uç durumlar).
* Her önemli model biçimi için `view` çıktısını (boş, yükleniyor, hata, dolu).
* Komut yönlendirmesi: `core.term.app.command` içindeki `task(...)`
  (`Command.Async`) ve diğer komut oluşturucuların doğru `Msg` değerlerinden
  döndürüldüğünden emin olun.
* Tuş yönlendiricileri: `Event` / `KeyEvent` girdilerini `handle_event`
  aracılığıyla `Msg` değerlerine eşleyin.

Test etmeyin:

* Çalışma zamanının olay döngüsünün kendisini (çerçeveye güvenin).
* Kesin kaçış dizisi bayt çıktısını (fark algoritması değişebilir).
* Gerçek saatlerle zamanlamaya bağlı davranışları. `update` yönteminizin
  döndürdüğü `Command` değerini (`Command.Async`, `Command.Tick`) doğrulayın
  ve bekleme işini çalışma zamanına bırakın. Bu denetim saftır ve uyutmaya
  gerek duymadan hatalı bir geçişi yakalar.

## CI anlık görüntüleri {#ci-snapshots}

Ara bellek anlık görüntülerini git deposuna kaydedin. İşleme çıktısı
bilerek değiştiğinde, saklanan ara belleği elle yeniden üretin — bugün bir
anlık görüntü güncelleme bayrağı yoktur — böylece PR içindeki fark (diff)
değişikliği satır satır incelenebilir kılar.
