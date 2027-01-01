---
sidebar_position: 3
title: Tableau de bord
description: "Tableau de bord de métriques en direct avec graphiques, flux d'abonnements asynchrones et panneaux divisés."
locale: "fr"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "02d99bb00779e1ab"
slug: "/fr/docs/stdlib/term/examples/dashboard"
status: partial
status_detail: "Exemple détaillé utilisant la mise en page, les widgets et les abonnements de core.term ; core-tests/term/app/command est stable, layout/{rect, flex, grid, responsive, shortcuts} et 18 suites de widgets sur 19 réussissent sous l'interpréteur avec une couverture partielle dans layout/constraint, tandis que l'exécution en direct des abonnements et de la boucle d'événements TTY nécessite une validation distincte."
---

# Tableau de bord {#dashboard}

Un tableau de bord système en direct combinant :

* `Sparkline` pour l'historique CPU et mémoire
* `BarChart` pour l'occupation disque par volume
* `Canvas` avec une courbe en Braille du débit réseau
* `TermSplit` (`Split`) avec une barre latérale redimensionnable affichant la liste des processus
* `Subscription.Interval` (`core.term.app.subscription.interval`) pour déclencher
  des battements réguliers et relever de nouveaux échantillons

## Démarrage rapide {#quick-start}

Calculez la séparation redimensionnable et le `GridLayout` 2×2 de graphiques du tableau de bord, puis effectuez le rendu d'un `Sparkline` dans un `Buffer` hors écran sans TTY réel :

```verum
mount core.collections.list.List;
mount core.term.layout.rect.Rect;
mount core.term.layout.grid.{GridLayout, GridTrack};
mount core.term.render.buffer.Buffer;
mount core.term.widget.block.{Block, Borders};
mount core.term.widget.sparkline.Sparkline;
mount core.term.widget.split.{TermSplit, SplitState};
mount core.term.widget.protocol.Widget;

fn main() {
    let screen = Rect.new(0, 0, 100, 30);
    let split = TermSplit.horizontal().min_first(20);
    let state = SplitState.ratio(0.25);
    let (sidebar, _div, main_pane) = split.layout(screen, &state);
    assert(sidebar.width() >= 20);

    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cells = GridLayout.new(cols, rows).gap(1).compute(&main_pane);
    assert_eq(cells.len(), 2);
    assert_eq(cells[0].len(), 2);

    let mut buf = Buffer.new(100, 30);
    let samples: List<Float> = [12.0, 45.0, 68.0, 52.0, 80.0];
    let chart = Sparkline.new(samples)
        .block(Block.new().title(" CPU % ").borders(Borders.ALL));
    chart.render(cells[0][0], &mut buf);
    print(f"dashboard headless ok: pane={main_pane.width()}x{main_pane.height()}\n");
}
```

## Programme interactif complet {#full-interactive-program}

```verum
mount core.base.memory.Heap;
mount core.io.IoResult;
mount core.time.Duration;
mount core.term.*;
mount core.term.app.{sub_batch};
// Alias pour `interval` afin de le distinguer de l'`interval` à un argument de `core.async`.
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.canvas.{Canvas, CanvasMode, LineSeries, Shape};
mount core.term.widget.split.{TermSplit, SplitState};
mount core.term.widget.protocol.Widget;

// ---------- État des métriques -------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Dashboard is {
    history: List<Sample>,      // 120 derniers échantillons (~2 min à 1 Hz)
    procs:   List<Text>,
    split:   SplitState,
    area:    Rect,
};

type Msg is
    | Tick
    | RefreshProcs
    | NewSample(Sample)
    | ProcsReady(List<Text>)
    | Resized(ResizeEvent)
    | SplitMouse(MouseEvent)
    | SplitKey(KeyEvent)
    | Quit;

// ---------- Adaptateur Widget pour le séparateur -------------------------
type DividerView is { split: TermSplit, state: SplitState };

implement Widget for DividerView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        self.split.render_divider(area, buf, &self.state);
    }
}

// ---------- Model --------------------------------------------------------
implement Model for Dashboard {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        Command.Perform(probe_procs)
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Tick         => Command.Perform(probe_sample),
            Msg.RefreshProcs => Command.Perform(probe_procs),
            Msg.NewSample(s) => {
                self.history.push(s);
                if self.history.len() > 120 { self.history.remove(0); }
                none()
            }
            Msg.ProcsReady(ps) => { self.procs = ps; none() }
            Msg.Resized(r)     => { self.area = Rect.new(0, 0, r.columns, r.rows); none() }
            Msg.SplitMouse(me) => {
                let split = TermSplit.horizontal().min_first(20);
                let _ = self.split.handle_mouse(&split, self.area, me);
                none()
            }
            Msg.SplitKey(ke) => {
                let split = TermSplit.horizontal().min_first(20);
                let _ = self.split.handle_resize_key(&split, self.area, ke, 2);
                none()
            }
            Msg.Quit => quit(),
        }
    }

    fn subscriptions(&self) -> Subscription<Msg> {
        sub_batch([
            sub_interval(Duration.from_secs(1), emit_tick),
            sub_interval(Duration.from_secs(5), emit_refresh),
        ])
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.Some(Msg.SplitKey(k)),
                }
            }
            Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
            Event.Resize(r) => Maybe.Some(Msg.Resized(r)),
            _ => Maybe.None,
        }
    }

    fn view(&self, f: &mut Frame) {
        // `TermSplit` est une configuration pure ; le ratio vit dans `SplitState`.
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);

        // Dessine directement le séparateur de panneaux interactif dans le tampon de la trame.
        split.render_divider(div, f.buffer_mut(), &self.split);

        // Barre latérale — processus affichés dans un panneau encadré
        let mut rows: List<Line> = List.new();
        for p in &self.procs { rows.push(Line.raw(p.clone())); }
        let proc_pane = Paragraph.new()
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .text(rows);
        f.render_widget(&proc_pane, left);

        // Zone principale — grille 2x2 de graphiques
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

// ---------- Graphiques ---------------------------------------------------
fn render_cpu(f: &mut Frame, area: Rect, history: &List<Sample>) {
    let mut data: List<Float> = List.new();
    for s in history { data.push(s.cpu); }
    let chart = Sparkline.new(data)
        .block(Block.new().title(" CPU % ").borders(Borders.ALL))
        .bar_style(Style.new().fg(Color.Green));
    f.render_widget(&chart, area);
}

fn render_mem(f: &mut Frame, area: Rect, history: &List<Sample>) {
    let mut data: List<Float> = List.new();
    for s in history { data.push(s.mem); }
    let chart = Sparkline.new(data)
        .block(Block.new().title(" Memory % ").borders(Borders.ALL))
        .bar_style(Style.new().fg(Color.Cyan));
    f.render_widget(&chart, area);
}

fn render_net(f: &mut Frame, area: Rect, history: &List<Sample>) {
    let mut pts: List<(Float, Float)> = List.new();
    let mut max_y = 1.0;
    let mut i = 0;
    for s in history {
        pts.push((i as Float, s.net_kb));
        if s.net_kb > max_y { max_y = s.net_kb; }
        i = i + 1;
    }

    let series = Heap.new(LineSeries.new(pts, Color.Yellow)) as Heap<dyn Shape>;
    let canvas = Canvas.new()
        .block(Block.new().title(" Network KB/s ").borders(Borders.ALL))
        .x_bounds(0.0, (history.len().max(1)) as Float)
        .y_bounds(0.0, max_y)
        .mode(CanvasMode.Braille)
        .paint(series);
    f.render_widget(&canvas, area);
}

fn render_disk(f: &mut Frame, area: Rect) {
    let chart = BarChart.new([
        BarGroup.new([Bar.new(85.0).label("/").style(Style.new().fg(Color.Red))]),
        BarGroup.new([Bar.new(42.0).label("/home")]),
        BarGroup.new([Bar.new(13.0).label("/mnt")]),
    ])
        .block(Block.new().title(" Disk % ").borders(Borders.ALL))
        .bar_width(4)
        .group_gap(2);
    f.render_widget(&chart, area);
}

// ---------- Sondes et émetteurs de battements ----------------------------
fn emit_tick() -> Msg    { Msg.Tick }
fn emit_refresh() -> Msg { Msg.RefreshProcs }
fn probe_sample() -> Msg { Msg.NewSample(Sample { cpu: 0.0, mem: 0.0, net_kb: 0.0 }) }
fn probe_procs() -> Msg  { Msg.ProcsReady([]) }

// ---------- main ---------------------------------------------------------
fn main() -> IoResult<()> {
    run(Dashboard {
        history: List.new(),
        procs:   List.new(),
        split:   SplitState.ratio(0.25),
        area:    Rect.new(0, 0, 120, 40),
    })
}
```

## Pourquoi c’est une bonne référence {#why-this-is-a-good-reference}

* **Abonnements et commandes réunis.** Les battements périodiques proviennent
  de `Subscription.Interval` (`core.term.app.subscription.interval`) ; chaque
  battement déclenche une commande (`Command.Perform` pour des relevés rapides
  ou `Command.Async` avec un `AppFuture<Msg>` pour des E/S en plusieurs étapes),
  ce qui découple la cadence du temporisateur du travail de collecte.
* **`GridLayout`.** La grille 2×2 de graphiques se configure directement par
  `GridLayout.new(columns, rows).gap(1).compute(&right)`.
* **`Canvas` pour des courbes fines.** `CanvasMode.Braille` offre une densité
  de 2 × 4 points par cellule — suffisante pour un graphique lisible dans un
  terminal 80×24.
* **Barre latérale redimensionnable à la souris et au clavier.**
  `SplitState.handle_mouse` gère le glisser-déposer du séparateur et
  `SplitState.handle_resize_key` redimensionne via Ctrl+Gauche/Droite ;
  `DividerView` illustre comment `TermSplit.render_divider` dessine dans
  `&mut Buffer` via un adaptateur `Widget`.
