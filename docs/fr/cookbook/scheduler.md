---
title: "Planifier des tâches avec des intervalles et cron"
description: "Temporisateurs périodiques (TimerInterval, Interval, AsyncInterval), planifications cron, gigue et tas d'échéances."
locale: "fr"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/fr/docs/cookbook/scheduler"
---

# Planifier des tâches avec des intervalles et cron {#scheduling-work-with-intervals-and-cron}

Le travail périodique — signaux de vie, scrutation, vidage de métriques et
planifications calendaires — s'appuie sur trois primitives de temporisation dans
`core.async` ainsi que sur les expressions cron POSIX à 5 champs dans
`core.time.cron` :

| Primitive | Module | API de battement | Quand l'utiliser |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Boucles asynchrones et branches `select`. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (bloquant) | Threads dédiés ou boucles bloquantes inspectant les périodes manquées. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Pipelines de flux (combinateurs `StreamExt`). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Planifications récurrentes à l'heure murale. |

## Démarrage rapide {#quick-start}

Analysez une expression cron POSIX à 5 champs avec `CronExpr.parse` et calculez
les horodatages planifiés consécutifs avec `next_after_unix` :

```verum
mount core.time.cron.{CronExpr};

fn main() {
    let expr = CronExpr.parse(&"*/5 * * * *").unwrap();
    let t0 = 1700000000;
    let next1 = expr.next_after_unix(t0).unwrap();
    let next2 = expr.next_after_unix(next1).unwrap();
    assert(next1 > t0);
    assert_eq(next2 - next1, 300);
    print(f"scheduler ok: next1={next1}, delta={next2 - next1}s");
}
```

### Boucle de battements asynchrone de base {#basic-async-tick-loop}

Utilisez `TimerInterval` (`core.async.timer`, également réexporté par
`core.async`) pour des boucles périodiques non bloquantes :

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;
mount core.time.Instant;

async fn heartbeat() using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    loop {
        let _fired_at: Instant = ticker.tick().await;
        Logger.info("still alive");
    }
}
```

`TimerInterval.tick().await` retourne l'échéance `Instant` à laquelle le
battement s'est déclenché et avance la prochaine échéance de `period`. Utilisez
`TimerInterval.immediate(period)` si le premier battement doit se déclencher
immédiatement, et `ticker.reset()` pour redémarrer la cadence à partir de
maintenant.

### Gérer les battements manqués (`Interval` bloquant) {#handling-missed-ticks-blocking-interval}

Lorsque vous exécutez un thread bloquant dédié — ou lorsque vous devez savoir
exactement combien de périodes se sont écoulées pendant que la boucle était
occupée — utilisez le type bloquant `Interval` de `core.async.interval`. Son
`tick()` est synchrone et retourne le nombre de périodes écoulées (`Int`) : `1`
à l'heure, ou strictement supérieur à `1` lorsque l'appelant a pris du retard.

Il n'existe aucun mutateur `set_missed_tick_behavior` ; l'appelant décide
directement d'ignorer l'arriéré, de rejouer chaque période manquée ou de
redémarrer la cadence avec `reset()` :

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1 à l'heure, >1 en retard
        if elapsed > 1 {
            // Ignorez l'arriéré (un seul traitement), rejouez `elapsed` ticks en boucle
            // pour l'event-sourcing, ou redémarrez la planification maintenant :
            ticker.reset();
        }
        poll_once();
    }
}
```

Pour les combinateurs de flux, `core.async.interval.{interval, interval_ms}`
retourne un `AsyncInterval` implémentant `Stream<Item = ()>`.

### Exécuter plusieurs planifications de manière concurrente {#running-several-schedules-concurrently}

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;

async fn scheduler() using [Logger] {
    let mut fast = TimerInterval.new(500.millis());
    let mut slow = TimerInterval.new(10.secs());
    let mut hourly = TimerInterval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### Avec un signal d'arrêt {#with-a-stop-signal}

```verum
mount core.async.timer.{TimerInterval, sleep};
mount core.base.memory.Shared;
mount core.context.standard.Logger;
mount core.sync.{AtomicBool, MemoryOrdering};

async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    while !stop.get().load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await      => do_work().await,
            _ = sleep(50.millis()).await => continue,   // vérification rapide du drapeau
        }
    }
}
```

### Temporisateurs avec gigue {#jittered-timers}

Les effets de troupeau (de nombreux clients rechargeant au même instant)
surchargent les serveurs en aval. Ajoutez une gigue aléatoire autour de
l'intervalle de base :

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30s ± 5s de gigue
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Planifications cron {#cron-schedules}

`core.time.cron` (également réexporté depuis `core.time`) fournit un analyseur
et évaluateur cron POSIX à 5 champs (`CronExpr`, `CronError`). Les champs sont
`minute hour day-of-month month day-of-week`, prenant en charge `*`, les
littéraux, `a-b`, `a-b/s`, `*/s`, les listes séparées par des virgules,
`JAN..DEC` et `SUN..SAT` insensibles à la casse, ainsi que la sémantique OU
standard de vixie-cron lorsque jour-du-mois et jour-de-la-semaine sont tous
deux contraints.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Exécute `task` à chaque déclenchement d'une expression cron UTC à 5 champs.
async fn run_cron<F: Future<Output = ()>>(
    spec: &Text,
    task: fn() -> F,
) -> Result<(), CronError>
    using [Clock]
{
    let cron = CronExpr.parse(spec)?;
    loop {
        let now_unix = Clock.system_time().timestamp();
        let next_unix = cron.next_after_unix(now_unix)?;
        let wait_secs = next_unix - now_unix;
        if wait_secs > 0 {
            sleep(Duration.secs(wait_secs)).await;
        }
        task().await;
    }
}

// Exemple : toutes les 5 minutes pendant les heures ouvrées en semaine (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` décompose les secondes Unix en UTC sans consultation de base
de fuseaux horaires ; décalez `after_unix` de votre décalage UTC local si votre
planification est définie en heure locale. `core.time` fournit également
`Rfc3339Time` (`core.time.rfc3339`) pour analyser et formater les horodatages
ISO 8601 / RFC 3339, et `core.time.julian` pour l'arithmétique calendaire en
jours juliens.

### Planification haute précision {#high-precision-scheduling}

Pour des échéances inférieures à la milliseconde, la résolution des temporisateurs
du système d'exploitation est trop grossière. Utilisez une boucle d'attente
active basée sur `Instant` par courtes rafales :

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

N'exécutez pas une boucle d'attente active sur un travailleur d'exécuteur
asynchrone partagé — cela affame les autres tâches. Déchargez-la sur un thread
dédié avec `core.async.task.spawn_blocking`.

### Gérer de nombreuses échéances indépendantes {#managing-many-independent-deadlines}

Lorsqu'un même ordonnanceur suit des centaines ou des milliers d'échéances
indépendantes (telles que des expirations par connexion ou des files de
réessai), stockez un enregistrement nommé implémentant `Ord` dans un tas min à l'aide de
`core.collections.heap.{BinaryHeap, Reverse}` (les tuples n'implémentent pas
`Ord`, et le champ interne de `Reverse` est privé — extrayez-le avec
`into_inner()`) et armez un unique `sleep_until` pour l'entrée la plus proche :

```verum
mount core.async.timer.sleep_until;
mount core.base.ordering.Ordering;
mount core.collections.heap.{BinaryHeap, Reverse};
mount core.time.Instant;

@derive(PartialEq, Eq)
type ScheduledTask is {
    deadline: Instant,
    task_id: Int,
};

implement Ord for ScheduledTask {
    fn cmp(&self, other: &ScheduledTask) -> Ordering {
        match self.deadline.cmp(&other.deadline) {
            Ordering.Equal => self.task_id.cmp(&other.task_id),
            ord            => ord,
        }
    }
}

async fn drain_deadlines(mut queue: BinaryHeap<Reverse<ScheduledTask>>) {
    while let Maybe.Some(entry) = queue.pop() {
        let task = entry.into_inner();
        sleep_until(task.deadline).await;
        fire_timeout(task.task_id).await;
    }
}
```

L'insertion d'une nouvelle échéance et l'extraction de la prochaine échéance due
sont toutes deux en `O(log n)`, sans créer une tâche de temporisation par
élément en attente.

### Voir aussi {#see-also}

- **[time](/fr/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → temporisateurs](/fr/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/fr/docs/cookbook/nursery)** — si votre planification crée des
  tâches enfants.
