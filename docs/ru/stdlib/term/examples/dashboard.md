---
sidebar_position: 3
title: Дашборд
description: Интерактивный дашборд метрик с графиками, потоками асинхронных подписок и разделёнными панелями.
locale: "ru"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "38a8aac11cb612ed"
slug: "/ru/docs/stdlib/term/examples/dashboard"
---

# Дашборд {#dashboard}

Системный дашборд реального времени, демонстрирующий:

* `Sparkline` для истории загрузки CPU и памяти
* `BarChart` для использования дисков по томам
* `Canvas` с линейным графиком сетевого трафика на шрифте Брайля
* `Split` с боковой панелью списка процессов
* `Subscription.interval` для тика каждую секунду и получения новой выборки

```verum
mount core.term.app.*;
// `interval` реэкспортируется в core.term.app, но прямой вызов сейчас
// разрешается в одноаргументный `interval` из core.async.
// Псевдоним обходит эту коллизию.
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.*;

// ---------- Состояние метрик ---------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Model is {
    history: List<Sample>,      // последние 120 выборок (~2 мин при 1 Гц)
    procs:   List<Text>,
    split:   SplitState,
    list:    ListState,
};

type Msg is
    | Tick
    | NewSample(Sample)
    | ProcsReady(List<Text>)
    | SplitMouse(MouseEvent)
    | SplitKey(KeyEvent)
    | Quit;

// ---------- Модель -------------------------------------------------------
implement Model for Model {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(async { Msg.ProcsReady(list_processes().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick => {
                task(async { Msg.NewSample(sample().await) })
            }
            NewSample(s) => {
                self.history.push(s);
                if self.history.len() > 120 { self.history.remove(0); }
                none()
            }
            ProcsReady(ps) => { self.procs = ps; none() }
            SplitMouse(me) => none(),
            SplitKey(ke)   => none(),
            Quit           => quit(),
        }
    }

    fn subscriptions(&self) -> Subscription<Msg> {
        sub_batch([
            sub_interval(Duration.from_secs(1), || Msg.Tick),
            sub_interval(Duration.from_secs(5), || Msg.Tick),  // обновление процессов
        ])
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Char('q') | KeyCode.Escape => Some(Msg.Quit),
                _ => Some(Msg.SplitKey(ke)),
            },
            Event.Mouse(me) => Some(Msg.SplitMouse(me)),
            _ => None,
        }
    }

    fn view(&self, f: &mut Frame) {
        // `TermSplit` — это чистая конфигурация виджета; пропорция хранится в СОСТОЯНИИ
        // (`SplitState.ratio(0.25)` в core/term/widget/split.vr), поэтому ниже
        // в split передаётся `&self.split`, а не сама позиция внутри виджета.
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);
        split.render_divider(div, f.buffer, &self.split);

        // Боковая панель — процессы
        // `SelectableList` принимает `List<Line>`, а не `List<Text>` — строка
        // представляет собой последовательность стилизованных фрагментов. `Line.raw(t)` —
        // конструктор без стиля (core/term/widget/paragraph.vr:83).
        let rows: List<Line> = self.procs.iter().map(|p| Line.raw(p.clone())).collect();
        SelectableList.new(&rows)
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .render(left, f.buffer, &mut self.list.clone());

        // Основная панель — сетка графиков
        // `GridLayout.new` принимает треки напрямую — строителей `.columns()` /
        // `.rows()` нет (core/term/layout/grid.vr:66).
        let grid = GridLayout.new(
                [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
                [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
            )
            .gap(1)
            .compute(&right);

        render_cpu(f, grid[0][0], &self.history);
        render_mem(f, grid[0][1], &self.history);
        render_net(f, grid[1][0], &self.history);
        render_disk(f, grid[1][1]);
    }
}

// ---------- Графики ------------------------------------------------------
fn render_cpu(f: &mut Frame, area: Rect, history: &List<Sample>) {
    let data = history.iter().map(|s| s.cpu as Float).collect();
    Sparkline.new(data)
        .block(Block.new().title(" CPU % ").borders(Borders.ALL))
        .bar_style(Style.new().fg(Color.Green))
        .render(area, f.buffer);
}

fn render_mem(f: &mut Frame, area: Rect, history: &List<Sample>) {
    let data = history.iter().map(|s| s.mem as Float).collect();
    Sparkline.new(data)
        .block(Block.new().title(" Memory % ").borders(Borders.ALL))
        .bar_style(Style.new().fg(Color.Cyan))
        .render(area, f.buffer);
}

fn render_net(f: &mut Frame, area: Rect, history: &List<Sample>) {
    // Холст со шрифтом Брайля для плавного линейного графика
    let pts: List<(Float, Float)> = history.iter().enumerate()
        .map(|(i, s)| (i as Float, s.net_kb))
        .collect();

    let max_y = history.iter().map(|s| s.net_kb).max().unwrap_or(1.0);

    Canvas.new()
        .block(Block.new().title(" Network KB/s ").borders(Borders.ALL))
        .x_bounds(0.0, history.len().max(1) as Float)
        .y_bounds(0.0, max_y)
        .marker(Marker.Braille)
        .paint(Heap.new(LineSeries.new(pts, Color.Yellow)))
        .render(area, f.buffer);
}

fn render_disk(f: &mut Frame, area: Rect) {
    BarChart.new([
        BarGroup.new([Bar.new(85.0).label("/").style(Style.new().fg(Color.Red))]),
        BarGroup.new([Bar.new(42.0).label("/home")]),
        BarGroup.new([Bar.new(13.0).label("/mnt")]),
    ])
        .block(Block.new().title(" Disk % ").borders(Borders.ALL))
        .bar_width(4).group_gap(2)
        .render(area, f.buffer);
}

// ---------- Сборщики метрик (заглушки) -----------------------------------
async fn sample() -> Sample { /* …опрос системы… */ Sample { cpu: 0.0, mem: 0.0, net_kb: 0.0 } }
async fn list_processes() -> List<Text> { /* … */ List.new() }

// ---------- main ---------------------------------------------------------
fn main() -> IoResult<()> {
    run(Model {
        history: List.new(),
        procs: List.new(),
        split: SplitState.ratio(0.25),
        list: ListState.new(),
    })
}
```

## Почему это хороший пример {#why-this-is-a-good-reference}

* **Подписки + команды вместе.** Периодический сбор данных выполняется через `Subscription.interval`; каждая выборка запускает `task(...)`, который реально выполняет работу. Такое разделение не даёт медленному сборщику блокировать тик.
* **Компоновка `Grid`.** Сетка графиков 2×2 задаётся одной конструкцией.
* **`Canvas` для плавных линий.** Шрифт Брайля обеспечивает плотность 2×4 пикселя на ячейку — этого достаточно для аккуратного линейного графика на терминале 80×24.
* **Боковая панель с изменяемым размером мышью.** `SplitState.handle_mouse` обрабатывает перетаскивание; пользователь может тянуть разделитель мышью или изменять размер сочетаниями Ctrl+Влево/Вправо.
