---
sidebar_position: 4
title: Klavye ve fare
description: "KeyCode desen eşleştirmeden SGR fare desteğine kadar her düzeyde girdi işleme."
locale: "tr"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "0a00be3cff252a5b"
slug: "/tr/docs/stdlib/term/guides/keyboard-mouse"
status: unverified
status_detail: "core.term.event klavye ve SGR fare işleme kılavuzu; core-tests/term/event/{keys, types} INVENTORY.md'de doğrulanmamış durumdadır."
---

# Klavye ve fare {#keyboard-mouse}

## Hızlı başlangıç {#quick-start}

`KeyEvent` ve `ResizeEvent` değerleri oluşturun ve niteleyici, tuş adı ile olay türü yardımcılarını inceleyin:

```verum
mount core.term.event.keys.{KeyCode, Modifiers};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let quit_key = KeyEvent.with_mods(KeyCode.Char('q'), Modifiers.CTRL);
    let enter_key = KeyEvent.press(KeyCode.Enter);
    let ev = Event.Key(enter_key);
    let resize = ResizeEvent.new(120, 40);
    assert(ev.is_key());
    assert(enter_key.is_enter());
    assert_eq(resize.columns(), 120);
    assert_eq(KeyCode.Enter.name(), "Enter");
    let _q = quit_key;
    print(f"term keys ok: {resize.columns()}x{resize.rows()}");
}
```

## Tuş olayları {#key-events}

Klavye girdisi `Event.Key(ke)` olarak gelir. Tuş kodunu `ke.code()` ile okuyun
ve niteleyici (modifier) bayraklarını `ke.modifiers()` ile test edin. ANSI
`InputParser`, tanıdığı tuş dizileri için `KeyEventKind.Press` üretir.

### Eşleştirme {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // varyant `F` değil `Fn`'dir
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Yaygın kalıplar {#common-patterns}

* **Vim benzeri gezinme** — tek bir kolda `KeyCode.Char('j') | KeyCode.Down`.
* **Genel kısayol tuşları** — `handle_event` içinde kip bazlı yönlendirmeden önce yakalayın:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Kip geçişleri** — modelinizde bir `Mode` saklayın ve önce bunun üzerinde eşleştirme yapın.

## Fare olayları {#mouse-events}

SGR kipinde bir fare raporu `Event.Mouse(me)` olarak gelir. Ayrıştırıcı,
terminalin 1 tabanlı sütun ve satır değerlerini 0 tabanlı konuma dönüştürür.
Düğme eylemlerini, hareketi ve tekerlek girdisini ayırt etmek için `me.kind()`
kullanın. Shift, Alt ve Ctrl tuşlarına `me.modifiers()` üzerinden erişilebilir.

`MouseEventKind` varyantları:

* `button: Left | Right | Middle` olmak üzere `Down(button)` / `Up(button)` / `Drag(button)`
* `Moved` — düğmeye basılmadan terminal üzerindeki işaretçi hareketi
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### İsabet testi {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // bileşenin içine tıklandı
}
```

### Sürükleme işleme {#drag-handling}

Durumda bir `dragging: Bool` bayrağı tutun ve ayarlı olduğu sürece
`Drag(button)` olayını kullanın. `Split` bileşeninin `handle_mouse` yöntemi
bu kalıbı gösterir.

## Yapıştırma olayları {#paste-events}

Köşeli parantezli yapıştırma (bracketed paste) etkinse (uygulama
çerçevesinde varsayılan olarak etkindir), yapıştırılan tüm veri tek bir
`Event.Paste(Text)` olarak gelir — asla tuş vuruşlarıyla iç içe geçmez.
Bu, parola istemleri ve yapıştırma sahteciliğiyle (paste-spoofing) istismar
edilebilecek her türlü girdi için önemlidir.

## Odak olayları {#focus-events}

1004 kipini destekleyen terminallerde `Event.FocusGained` /
`Event.FocusLost` olayları üretilir. Şunlar için kullanışlıdır:

* pencere arka plandayken animasyonları / zamanlayıcıları duraklatma
* kabuk istemleri için bir "şu anda düzenleniyor" işaretçisi yazma
* odak dışındayken değişmiş olabilecek verileri yenileme

## Varsayılan yönlendiriciler {#default-dispatchers}

Yerleşik tuş işleme özelliğine sahip bileşenler `Bool` döndüren
`handle_key(ke)` yöntemini sunar:

| Bileşen | Tuş bağlamaları |
|---|---|
| `TextInput` | Emacs tarzı (bkz. [başvuru kılavuzu](../reference/api-widgets.md#textinput)) |
| `TextArea` | Emacs-lite + Enter ile yeni satır ekleme |
| `Dropdown` | Arama için Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace |
| `SplitState.handle_resize_key` üzerinden `Split` | Ctrl+Ok tuşları ile yeniden boyutlandırma |

`handle_event` yönteminiz şunları yapmalıdır:

1. Önce genel kısayol tuşlarını yönlendirin.
2. Odaklanılmış bileşenin `handle_key` yöntemine iletin.
3. Uygulama düzeyindeki eylemlere geri düşün.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Genel
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Odaklanılmış bileşen başına
    match self.focus {
        FocusSearch => Some(Msg.SearchKey(ke)),
        FocusList   => match ke.code() {
            KeyCode.Up   => Some(Msg.ListUp),
            KeyCode.Down => Some(Msg.ListDown),
            _ => None,
        },
    }
}
```

Ardından `update` içinde:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
