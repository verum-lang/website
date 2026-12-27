---
sidebar_position: 4
title: "Рендеринг"
description: "Клітинки, буфери, дифування, синхронізований вивід — як кадр перетворюється на байти термінала."
locale: "uk"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "95fea388c1789947"
slug: "/uk/docs/stdlib/term/concepts/rendering"
status: unverified
status_detail: "Концептуальний посібник із core.term.render; набори тестів core-tests/term/render/{diff, graphics, viewport} залишаються неперевіреними в INVENTORY.md."
---

# Рендеринг {#rendering}

`Frame` — це доступне лише для запису подання буфера `Buffer`. `Buffer` — це плоский `List<RenderCell>`, індексований за формулою `y * width + x` (`core.term.render` реекспортує `RenderCell` як `Cell`). Кожна клітинка зберігає розширений графемний кластер (текст UTF-8) разом зі своїм стилем `Style`.

```verum
public type RenderCell is {
    grapheme: Text,    // розширений кластер UAX #29, напр. "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // друга клітинка широкого кластера
};
```

## Швидкий старт {#quick-start}

Виділіть автономний `Buffer`, запишіть стилізований текст за координатами клітинок і перевірте межі:

```verum
mount core.term.render.{Buffer};
mount core.term.style.{Style};

fn main() {
    let mut buf = Buffer.new(20, 4);
    buf.set_string(2, 1, &"Verum TUI", Style.new());
    assert_eq(buf.width(), 20);
    assert_eq(buf.height(), 4);
    assert(buf.in_bounds(2, 1));
    print(f"term render ok: {buf.width()}x{buf.height()}");
}
```

## Подвійна буферизація {#double-buffering}

`Terminal` володіє двома буферами:

```mermaid
flowchart LR
    V[model.view] -->|запис| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T["Байти термінала"]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)` заповнює `next`.
* `flush_diff` проходить `prev` і `next` поклітинково та формує мінімальні escape-послідовності для переходу `prev → next` на реальному терміналі.
* Буфери міняються місцями; старий `next` стає новим `prev`.

Для моделі, яка малює безпосередньо, викличте `terminal.begin_frame()?`, щоб очистити буфер малювання й підхопити зміни розміру термінала. Передайте `terminal.frame_mut()` до подання, а потім викличте `terminal.present()?`, щоб записати зміни й застосувати потрібну позицію курсора. `terminal.draw(callback)` виконує ті самі три кроки.

Після `terminal.init()?` викличте `terminal.restore()`, щоб відновити курсор, вийти з альтернативного екрана та повернути початкові налаштування вводу. Відновлення намагається виконати кожен набутий крок і повертає першу помилку вводу-виводу. Після помилки можна повторити спробу. Повторний виклик після успішного відновлення не генерує жодного виводу в термінал.

## Алгоритм дифування {#diff-algorithm}

`flush_diff` має три швидкі шляхи:

| Швидкий шлях | Умова спрацьовування | Згенеровані байти |
|---|---|---|
| **Пропуск рядка** | Увесь рядок однаковий у `prev` і `next` | 0 |
| **Природне просування** | Наступна клітинка — `(cursor_x + 1, cursor_y)` | 0 (лише сама клітинка) |
| **Одиничний CUF/CUB** | Переміщення горизонтальне в межах того самого рядка | `ESC [ n C` або `ESC [ n D` |
| Запасний варіант | Будь-яке інше переміщення | абсолютний `CUP (y;x)` |

Переходи стилів об'єднуються: послідовні клітинки з однаковим стилем використовують одну послідовність SGR. Коли модифікатор *скидається* (наприклад, перехід від жирного шрифту до звичайного), алгоритм виводить `CSI 0 m` для скидання, а потім повторно встановлює цільовий стиль — більшість терміналів не мають однобайтової послідовності SGR для «вимкнення жирного».

## Синхронізований вивід (режим 2026) {#synchronized-output-mode-2026}

Увесь кадр обгортається в послідовність:

```
ESC [ ? 2026 h   (початок синхронізованого оновлення)
 … увесь diff …
ESC [ ? 2026 l   (кінець)
```

Сумісні термінали буферизують усю послідовність і або застосовують її атомарно, або залишаються на старому кадрі — без розривів зображення. Несумісні термінали ігнорують приватну послідовність режиму DECSET/DECRST (`?2026h` / `?2026l`) і рендерять так, ніби її немає.

## Ширина клітинок (Unicode) {#cell-widths-unicode}

`RenderCell.width()` (також доступна як `Cell.width()`) обчислюється функцією `grapheme_width()`, яка апроксимує UAX #11 + UTS #51:

* **0 стовпців** — комбінувальні знаки (Mn/Me, багато писемностей), ZWJ, селектори варіантів, символи форматування BiDi, м'який перенос.
* **2 стовпці** — East Asian Wide / Fullwidth, CJK Unified Ideographs, склади хангиль, Extended_Pictographic.
* **перевизначення подання емодзі** — піктографічна основа + `U+FE0F` (VS16) примусово займає 2 стовпці; піктографічна основа + `U+FE0E` (VS15) повертається до 1 стовпця.
* **прапори** — два сусідні символи Regional Indicator у кластері рендеряться разом як 2 стовпці.

Широкі кластери займають дві сусідні клітинки; друга позначається прапорцем `skip`, щоб рендерер дифування не вивів випадкову половину гліфа.

## Режими області перегляду (Viewport) {#viewport-modes}

```verum
// Реекспортується модулем `core.term.render` як `Viewport` (псевдонім `RenderViewport`)
public type Viewport is
    | Fullscreen                       // займає весь термінал
    | Inline { public height: Int }    // останні `height` рядків, історія прокрутки вище
    | Fixed { public area: Rect };     // явний прямокутник для вбудовування
```

`core.term.render.viewport` визначає `Viewport` (`RenderViewport`) для моделювання
геометрії повноекранного, вбудованого (inline) та фіксованого рендерингу.
Наразі `Terminal.new()` завжди ініціалізує `Fullscreen`, а `Terminal.enter()`
безумовно переходить на альтернативний екран; вбудованими та фіксованими
сесіями потрібно керувати безпосередньо поверх `RawTerminal` і `Buffer` / `flush_diff`.

## Графічні протоколи {#graphics-protocols}

Модуль: `core.term.render.graphics`

```verum
public type GraphicsRenderer is protocol {
    fn render_image(&mut self, @noescape data: &[Byte], format: ImageFormat, area: Rect) -> IoResult<()>;
    fn clear_images(&mut self, area: Rect) -> IoResult<()>;
};

public fn create_graphics_renderer(
    caps: &TermCapabilities,
    w: &mut (dyn EscapeWriter),
) -> Heap<dyn GraphicsRenderer>;
```

`create_graphics_renderer` автоматично обирає:

1. **Графічний протокол Kitty** (base64 APC, пріоритетний)
2. **Sixel** — приймає пікселі у форматі RGB24. Інші формати повертають `IoErrorKind.Unsupported` ще до того, як рендерер запише керуючу послідовність.
3. **Вбудовані зображення iTerm2** (OSC 1337)
4. **Резервний режим Braille** (U+2800..U+28FF, працює всюди)

## Налаштування продуктивності {#performance-knobs}

* **Алокації.** `Buffer.new(w, h)` виділяє один `List<RenderCell>` розміром `w * h`; зміна розміру трапляється рідко. Уникайте створення одноразових об'єктів `Buffer` на кожен кадр — змінюйте буфер кадру на місці.
* **Порядок накладання стилів.** `buf.set_style(rect, style)` оновлює кожну клітинку; краще передавати цільовий стиль безпосередньо в `Buffer.set_string` та `RenderCell.set_char`, щоб уникнути другого проходу.
* **Чутливість пропуску рядків.** Якщо ваш застосунок перемальовує все однаково на кожному кадрі, швидкий шлях рівня рядка гарантує, що буде згенеровано нуль байтів, і цикл блокуватиметься в `poll` на весь бюджет кадру.
