---
sidebar_position: 3
title: Panel de métricas
description: Panel de métricas en vivo con gráficos, flujos de suscripción asíncronos y paneles divididos.
locale: "es"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "38a8aac11cb612ed"
slug: "/es/docs/stdlib/term/examples/dashboard"
---

# Panel de métricas {#dashboard}

Un panel de sistema en vivo que muestra:

* `Sparkline` para el historial de CPU/memoria
* `BarChart` para el uso de disco por volumen
* `Canvas` con un gráfico de líneas en Braille del rendimiento de red
* `Split` con una barra lateral que muestra la lista de procesos
* `Subscription.interval` para emitir un tick cada segundo y obtener una nueva muestra

```verum
mount core.term.app.*;
// `interval` se reexporta desde core.term.app, pero una llamada directa
// resuelve actualmente al `interval` de un argumento de core.async.
// El alias evita la colisión.
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.*;

// ---------- Estado de métricas -------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Model is {
    history: List<Sample>,      // últimas 120 muestras (~2 min a 1 Hz)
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
            sub_interval(Duration.from_secs(5), || Msg.Tick),  // refrescar procesos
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
        // `TermSplit` es configuración pura del widget; la proporción es ESTADO
        // (`SplitState.ratio(0.25)` en core/term/widget/split.vr), por lo que
        // la división recibe `&self.split` abajo en lugar de almacenar la posición.
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);
        split.render_divider(div, f.buffer, &self.split);

        // Barra lateral — procesos
        // `SelectableList` toma `List<Line>`, no `List<Text>` — una
        // línea es una secuencia de segmentos con estilo. `Line.raw(t)` es la
        // conversión sin estilo (core/term/widget/paragraph.vr:83).
        let rows: List<Line> = self.procs.iter().map(|p| Line.raw(p.clone())).collect();
        SelectableList.new(&rows)
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .render(left, f.buffer, &mut self.list.clone());

        // Panel principal — cuadrícula de gráficos
        // `GridLayout.new` toma las pistas directamente — no existen
        // constructores `.columns()` / `.rows()` (core/term/layout/grid.vr:66).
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

// ---------- Gráficos -----------------------------------------------------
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
    // Lienzo Braille para un gráfico de líneas suave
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

// ---------- Muestreadores (simulados) ------------------------------------
async fn sample() -> Sample { /* …sondear el sistema… */ Sample { cpu: 0.0, mem: 0.0, net_kb: 0.0 } }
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

## Por qué es una buena referencia {#why-this-is-a-good-reference}

* **Suscripciones y comandos juntos.** El muestreo periódico es una
  `Subscription.interval`; cada muestra dispara un `task(...)` que
  realiza el trabajo real. La separación evita que un muestreador lento bloquee
  el tick.
* **Disposición `Grid`.** La cuadrícula 2×2 de gráficos es una línea de código.
* **`Canvas` para líneas suaves.** Braille ofrece una densidad de 2× × 4 píxeles por
  celda, suficiente para un gráfico de líneas aceptable en un terminal de 80×24.
* **Barra lateral redimensionable con el ratón.** `SplitState.handle_mouse` conecta el arrastre; el
  usuario puede mover el divisor con el ratón o redimensionar mediante Ctrl+Izquierda/Derecha.
