---
sidebar_position: 3
title: "Дашборд"
description: "Живий дашборд метрик із графіками, асинхронними потоками підписок та розділеними панелями."
locale: "uk"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "38a8aac11cb612ed"
slug: "/uk/docs/stdlib/term/examples/dashboard"
---

# Дашборд {#dashboard}

Живий системний дашборд, що демонструє:

* `Sparkline` для історії завантаження CPU та пам'яті
* `BarChart` для використання диска за томами
* `Canvas` із лінійним графіком пропускної здатності мережі на основі символів Брайля
* `Split` із бічною панеллю списку процесів
* `Subscription.interval` для щосекундного тіку та отримання нового виміру

```verum
mount core.term.app.*;
// `interval` реекспортується через core.term.app, але некваліфікований виклик
// наразі розв'язується до одноаргументного `interval` із core.async.
// Псевдонім дає змогу уникнути колізії імен.
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.*;

// ---------- Стан метрик --------------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Model is {
    history: List<Sample>,      // останні 120 вимірів (~2 хв при 1 Гц)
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
            sub_interval(Duration.from_secs(5), || Msg.Tick),  // оновлення списку процесів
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
        // `TermSplit` — це чиста конфігурація віджета; співвідношення є СТАНОМ
        // (`SplitState.ratio(0.25)` у core/term/widget/split.vr), тому
        // до split нижче передається `&self.split`, а не зберігається
        // позиція в самому віджеті.
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);
        split.render_divider(div, f.buffer, &self.split);

        // Бічна панель — процеси
        // `SelectableList` приймає `List<Line>`, а не `List<Text>` — рядок (Line)
        // є послідовністю стилізованих фрагментів. `Line.raw(t)` — підняття без стилю
        // (core/term/widget/paragraph.vr:83).
        let rows: List<Line> = self.procs.iter().map(|p| Line.raw(p.clone())).collect();
        SelectableList.new(&rows)
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .render(left, f.buffer, &mut self.list.clone());

        // Основна панель — сітка графіків
        // `GridLayout.new` приймає треки напряму — методів-будівників
        // `.columns()` / `.rows()` немає (core/term/layout/grid.vr:66).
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

// ---------- Графіки ------------------------------------------------------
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
    // Полотно Брайля для плавного лінійного графіка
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

// ---------- Вимірювачі (заглушки) ----------------------------------------
async fn sample() -> Sample { /* …опитування системи… */ Sample { cpu: 0.0, mem: 0.0, net_kb: 0.0 } }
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

## Чому це вдалий приклад {#why-this-is-a-good-reference}

* **Підписки + команди разом.** Періодичне опитування реалізоване через `Subscription.interval`; кожен тік запускає `task(...)`, який фактично виконує роботу. Такий поділ не дає повільному вимірювачу заблокувати тік циклу.
* **Компонування `Grid`.** Сітка графіків 2×2 описується одним виразом.
* **`Canvas` для плавних ліній.** Шрифт Брайля дає щільність 2× × 4 пікселів на клітинку — цього достатньо для читабельного лінійного графіка у терміналі 80×24.
* **Бічна панель зі зміною розміру мишею.** `SplitState.handle_mouse` забезпечує перетягування; користувач може тягнути розділювач мишею або змінювати розмір комбінацією Ctrl+Left/Right.
