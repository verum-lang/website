---
sidebar_position: 4
title: Klavye ve fare
description: "KeyCode desen eşleştirmeden SGR fare desteğine kadar her düzeyde girdi işleme."
locale: "tr"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "fa3cbab54158e0cb"
slug: "/tr/docs/stdlib/term/guides/keyboard-mouse"
status: partial
status_detail: "core.term.event klavye ve SGR fare işleme kılavuzu; core-tests/term/event/{keys, types} yorumlayıcı altında geçer (partial), canlı TTY girdi ayrıştırması ve yerel AOT denkliği ise ayrı doğrulama gerektirir."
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
`Drag(button)` olayını kullanın. `SplitState.handle_mouse` bu kalıbı
gösterir.

## Yapıştırma olayları {#paste-events}

`RawTerminal.set_bracketed_paste(true)` 2004 kipini (`?2004h` / `?2004l`) açıp
kapatır; ancak `Terminal.enter()` 2004 kipini otomatik olarak etkinleştirmez ve
`InputParser` şu anda `Event.Paste(Text)` olayını CSI `200~` / `201~` köşeli
parantezli yapıştırma dizileri yerine yalnızca OSC 52 pano yanıtlarını çözerken
üretir.

## Odak olayları {#focus-events}

1004 kipini destekleyen terminallerde `Event.FocusGained` /
`Event.FocusLost` olayları üretilir. Şunlar için kullanışlıdır:

* pencere arka plandayken animasyonları / zamanlayıcıları duraklatma
* kabuk istemleri için bir "şu anda düzenleniyor" işaretçisi yazma
* odak dışındayken değişmiş olabilecek verileri yenileme

## Varsayılan yönlendiriciler {#default-dispatchers}

Etkileşimli bileşen durum türleri `Bool` döndüren tuş işleme yardımcıları
sunar:

| Durum türü | Yöntem ve tuş bağlamaları |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs tarzı (bkz. [başvuru kılavuzu](../reference/api-widgets.md#textinput)) |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs-lite + Enter ile yeni satır ekleme |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — Arama için Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — Ctrl+Ok tuşları ile yeniden boyutlandırma |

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
