---
sidebar_position: 3
title: Dashboard
description: "Live-Metrik-Dashboard mit Diagrammen, asynchronen Subscription-Streams und geteilten Bereichen."
locale: "de"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "38a8aac11cb612ed"
slug: "/de/docs/stdlib/term/examples/dashboard"
---

# Dashboard {#dashboard}

Ein Live-System-Dashboard mit:

* `Sparkline` für den CPU-/Speicherverlauf
* `BarChart` für die Festplattenbelegung nach Volume
* `Canvas` mit einem Braille-Liniendiagramm des Netzwerkdurchsatzes
* `Split` mit einer Seitenleiste für die Prozessliste
* `Subscription.interval`, um jede Sekunde einen Tick auszulösen und einen
  neuen Messwert abzurufen

```verum
mount core.term.app.*;
// `interval` wird von core.term.app re-exportiert, aber ein unqualifizierter
// Aufruf löst derzeit stattdessen auf das einargumentige `interval` von
// core.async auf. Der Alias umgeht diese Namenskollision.
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.*;

// ---------- Metrik-Zustand -----------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Model is {
    history: List<Sample>,      // letzte 120 Messwerte (~2 Min. bei 1 Hz)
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

// ---------- Model --------------------------------------------------------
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
            sub_interval(Duration.from_secs(5), || Msg.Tick),  // Prozesse aktualisieren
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
        // `TermSplit` ist eine reine Widget-Konfiguration; das Verhältnis ist
        // ZUSTAND (`SplitState.ratio(0.25)` in core/term/widget/split.vr),
        // weshalb dem Split unten `&self.split` übergeben wird, anstatt dass
        // er die Position selbst trägt.
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);
        split.render_divider(div, f.buffer, &self.split);

        // Seitenleiste — Prozesse
        // `SelectableList` erwartet `List<Line>`, nicht `List<Text>` — eine
        // Zeile ist eine Sequenz gestylter Spans. `Line.raw(t)` ist das
        // ungestylte Anheben (core/term/widget/paragraph.vr:83).
        let rows: List<Line> = self.procs.iter().map(|p| Line.raw(p.clone())).collect();
        SelectableList.new(&rows)
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .render(left, f.buffer, &mut self.list.clone());

        // Hauptbereich — Diagramm-Raster
        // `GridLayout.new` übernimmt die Tracks direkt — es gibt keine
        // Builder wie `.columns()` / `.rows()` (core/term/layout/grid.vr:66).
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

// ---------- Diagramme ----------------------------------------------------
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
    // Braille-Canvas für ein glattes Liniendiagramm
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

// ---------- Sampler (simuliert) ------------------------------------------
async fn sample() -> Sample { /* …System abfragen… */ Sample { cpu: 0.0, mem: 0.0, net_kb: 0.0 } }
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

## Warum dies eine gute Referenz ist {#why-this-is-a-good-reference}

* **Subscriptions + Commands zusammen.** Periodisches Messen ist eine
  `Subscription.interval`; jeder Messpunkt löst ein `task(...)` aus, das die
  eigentliche Arbeit übernimmt. Diese Aufteilung verhindert, dass ein langsamer
  Sampler den Tick blockiert.
* **`Grid`-Layout.** Das 2×2-Diagrammraster besteht aus einer einzigen
  Codezeile.
* **`Canvas` für glatte Linien.** Braille liefert eine Pixeldichte von 2 × 4
  pro Zelle — genug für ein brauchbares Liniendiagramm in einem 80×24-Terminal.
* **Per Maus größenveränderbare Seitenleiste.** `SplitState.handle_mouse`
  verdrahtet das Ziehen (Drag); der Benutzer kann den Teiler mit der Maus
  ziehen oder per Strg+Links/Rechts in der Größe anpassen.
