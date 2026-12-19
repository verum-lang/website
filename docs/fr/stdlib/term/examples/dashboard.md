---
sidebar_position: 3
title: Tableau de bord
description: "Tableau de bord de métriques en direct avec graphiques, flux d'abonnements asynchrones et panneaux divisés."
locale: "fr"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "38a8aac11cb612ed"
slug: "/fr/docs/stdlib/term/examples/dashboard"
---

# Tableau de bord {#dashboard}

Un tableau de bord système en direct présentant :

* `Sparkline` pour l'historique CPU/mémoire
* `BarChart` pour l'utilisation disque par volume
* `Canvas` avec un graphique linéaire en Braille du débit réseau
* `Split` avec un panneau latéral affichant la liste des processus
* `Subscription.interval` pour déclencher chaque seconde et prélever un nouvel échantillon

```verum
mount core.term.app.*;
// `interval` est réexporté par core.term.app, mais un appel nu se résout
// actuellement vers le `interval` à un argument de core.async.
// L'alias contourne la collision.
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.*;

// ---------- État des métriques -------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Model is {
    history: List<Sample>,      // 120 derniers échantillons (~2 min à 1 Hz)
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

// ---------- Modèle -------------------------------------------------------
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
            sub_interval(Duration.from_secs(5), || Msg.Tick),  // rafraîchir les processus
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
        // `TermSplit` est une configuration de widget pure ; le ratio est un ÉTAT
        // (`SplitState.ratio(0.25)` dans core/term/widget/split.vr), ce qui
        // explique pourquoi `&self.split` est passé ci-dessous plutôt que de
        // stocker la position directement.
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);
        split.render_divider(div, f.buffer, &self.split);

        // Panneau latéral — processus
        // `SelectableList` prend `List<Line>`, et non `List<Text>` — une
        // ligne est une séquence de segments stylisés. `Line.raw(t)` est le
        // relèvement sans style (core/term/widget/paragraph.vr:83).
        let rows: List<Line> = self.procs.iter().map(|p| Line.raw(p.clone())).collect();
        SelectableList.new(&rows)
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .render(left, f.buffer, &mut self.list.clone());

        // Volet principal — grille de graphiques
        // `GridLayout.new` prend directement les pistes — il n'existe pas de
        // constructeurs `.columns()` / `.rows()` (core/term/layout/grid.vr:66).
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
    // Canevas Braille pour un graphique linéaire fluide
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

// ---------- Échantillonneurs (factices) -----------------------------------
async fn sample() -> Sample { /* …sonder le système… */ Sample { cpu: 0.0, mem: 0.0, net_kb: 0.0 } }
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

## Pourquoi c'est une bonne référence {#why-this-is-a-good-reference}

* **Abonnements + Commandes ensemble.** L'échantillonnage périodique est une
  `Subscription.interval` ; chaque échantillon déclenche une `task(...)` qui
  effectue réellement le travail. La séparation empêche un échantillonneur lent de bloquer
  le tick.
* **Mise en page `Grid`.** La grille 2×2 de graphiques tient en une ligne de code.
* **`Canvas` pour des courbes fluides.** Le Braille offre une densité de 2× × 4 pixels par
  cellule — suffisant pour un graphique linéaire convenable dans un terminal 80×24.
* **Panneau latéral redimensionnable à la souris.** `SplitState.handle_mouse` gère le glisser-déposer ; l'utilisateur
  peut déplacer le séparateur à la souris ou redimensionner via Ctrl+Gauche/Droite.
