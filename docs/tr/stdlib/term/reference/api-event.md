---
sidebar_position: 5
title: "API başvurusu — olaylar"
description: "Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser ve Modifiers olay türleri ile akışları."
locale: "tr"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/tr/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Olay türleri, ANSI InputParser ve senkron/asenkron olay akışları core.term.event içinde uygulanmıştır; core-tests/term/event/{keys, types} INVENTORY.md'de doğrulanmamış durumdadır."
---

# API başvurusu — olaylar {#api-reference-events}

Tüm türler `core.term.event` içinde bulunur.

## Hızlı başlangıç {#quick-start}

Niteleyicilerle klavye olayları oluşturun, bunları `Event` içine sarın ve tuş yüklemleri ile adlarını inceleyin:

```verum
mount core.term.event.{Event, KeyEvent};
mount core.term.event.keys.{KeyCode, Modifiers};

fn main() {
    let ctrl_c = KeyEvent.with_mods(KeyCode.Char('c'), Modifiers.CTRL);
    assert(ctrl_c.is_ctrl_c());
    let ev = Event.Key(ctrl_c);
    assert(ev.is_key());
    let esc = KeyEvent.press(KeyCode.Escape);
    assert(esc.is_escape());
    assert_eq(KeyCode.Enter.name(), "Enter");
    print(f"term event ok: key={KeyCode.Enter.name()}, ctrl_c={ctrl_c.is_ctrl_c()}\n");
}
```

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;
```

| Yöntem | İmza |
| --- | --- |
| `is_key` | `fn is_key(&self) -> Bool` |
| `is_mouse` | `fn is_mouse(&self) -> Bool` |
| `is_resize` | `fn is_resize(&self) -> Bool` |
| `as_key` | `fn as_key(&self) -> Maybe<KeyEvent>` |
| `as_mouse` | `fn as_mouse(&self) -> Maybe<MouseEvent>` |

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;
```

| Yöntem | İmza |
| --- | --- |
| `code` | `fn code(&self) -> KeyCode` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |
| `kind` | `fn kind(&self) -> KeyEventKind` |
| `press` | `KeyEvent.press(code: KeyCode) -> KeyEvent` |
| `with_mods` | `KeyEvent.with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent` |
| `is_ctrl_c` | `fn is_ctrl_c(&self) -> Bool` |
| `is_escape` | `fn is_escape(&self) -> Bool` |
| `is_enter` | `fn is_enter(&self) -> Bool` |

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // İşlev tuşları F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // NumLock kapalıyken sayısal tuş takımı 5
    | Null;                 // Ctrl+Space veya bir NUL baytı
```

| Yöntem | İmza |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Kitty klavye protokolü tarafından bildirilen medya ve tek başına niteleyici
tuşlar `KeyCode` içinde modellenmemiştir.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| Yöntem | İmza |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| Sabit | Bit |
|---|---|
| `Modifiers.NONE` | `0` |
| `Modifiers.SHIFT` | `0b0000_0001` |
| `Modifiers.CTRL` | `0b0000_0010` |
| `Modifiers.ALT` | `0b0000_0100` |
| `Modifiers.SUPER` | `0b0000_1000` |
| `Modifiers.HYPER` | `0b0001_0000` |
| `Modifiers.META` | `0b0010_0000` |

## `MouseEvent` {#mouseevent}

```verum
public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

| Yöntem | İmza |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

SGR çözücü bir düğme kodu ve iki pozitif 1 tabanlı koordinat alır, 0 tabanlı
`(column, row)` konumlarını döndürür. Desteklenmeyen düğme raporları, geçersiz
bir son bayt veya eksik bir konum için `Maybe.None` döndürür. Düğmesiz bir
hareket raporu `MouseEventKind.Moved` üretir. Ayrıştırıcı, `feed` çağrıları
arasında kısmi girdiyi korur. Bkz. [XTerm fare izleme](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

`ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent` ile oluşturun ve boyutları genel alanlar ya da `columns(&self) -> Int` ve `rows(&self) -> Int` üzerinden okuyun.

## `InputParser` {#inputparser}

`InputParser`, UTF-8 karakterlerini, denetim tuşlarını, CSI/SS3 dizilerini,
OSC yüklerini ve SGR fare raporlarını işleyen sonlu durumlu bir ANSI girdi
çözücüdür.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` bir bayt dilimini işler ve tanınan olay sayısını döndürür. `next_event`
kuyruktaki olayları FIFO sırasıyla çıkarır. `reset` durum makinesini temel
durumuna döndürerek tüm kısmi dizileri atar.

## `EventStream` {#eventstream}

```text
EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
EventStream.poll(&mut self, timeout: Duration) -> Maybe<Event>
EventStream.poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
EventStream.read(&mut self) -> IoResult<Event>
EventStream.try_read(&mut self) -> Maybe<Event>
EventStream.drain_pending(&mut self) -> List<Event>
EventStream.reset(&mut self)
```

Akış, tanımlayıcıyı yeniden okumadan önce kuyruktaki olayları teslim eder.
Bir zaman aşımını (`Result.Ok(Maybe.None)`), çözümlenmiş bir olayı
(`Result.Ok(Maybe.Some(event))`) ve bir girdi hatasını (`Result.Err(error)`)
ayırt etmek için `poll_result(timeout)` kullanın. Girdi sonu, kuyruktaki
son olaydan sonra `IoErrorKind.UnexpectedEof` bildirir. Kolaylık yöntemleri
olan `poll` ve `try_read` zaman aşımı veya girdi hatasında `Maybe.None`
döndürür. Akış, tanımlayıcının tek okuyucusu olmalıdır.

Tek bir ESC baytı, bir Alt tuşu veya terminal denetim dizisi için 30
milisaniyelik bir bekleme başlatır. Bu süre dolarsa, akış bir Escape tuş
olayı yayar. Kısa yoklamalar (poll) aynı zaman sınırını paylaşır.
Zamanında alınan ikinci bir bayt, ön eki bir ok tuşuna veya Alt tuşuna
dönüştürebilir.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Protokol uygulamaları:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

Linux ve macOS üzerinde `events.next_event()`, `select` içinde kullanılmak
üzere bir `StreamNext<AsyncEventStream>` döndürür. Tanımlayıcıyı tur başına
bir kez yoklar ve kısmi girdiyi akışın ayrıştırıcısında tutar. Bekleyen bir
future'ı düşürmek, bir sonraki olayı sonraki bir tüketici için kullanılabilir
bırakır. EOF veya bir okuma hatası yinelemeyi `Maybe.None` ile sonlandırır.

```verum
mount core.async.future.ready;
mount core.term.event.{AsyncEventStream, Event};

async fn event_if_ready(events: &mut AsyncEventStream) -> Maybe<Event> {
    select biased {
        event = events.next_event().await => event,
        _ = ready(()).await => Maybe.None,
    }
}
```

VBC (Verum bayt kodu) yorumlayıcısı macOS üzerinde bu tanımlayıcı yolunu
destekler. Yerel macOS derlemesi, sabit boyutlu yoklama ara belleği için
kullanılan depolamayı kanıtlarken durabilir.

## Fare protokolü yardımcıları {#mouse-protocol-helpers}

Hem `core.term.event` hem de `core.term.event.mouse` içinden yeniden dışa
aktarılır:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // izlemeyi etkinleştir (X10 + Herhangi-bir-olay + SGR)
mouse_disable_sequence() -> Text   // izlemeyi ters sırada devre dışı bırak
```
