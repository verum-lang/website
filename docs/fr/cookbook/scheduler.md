---
title: "Planifier des tâches avec `Interval`"
description: "Planification par battements, récurrence de type cron et gigue."
locale: "fr"
canonicalId: "cookbook/scheduler"
canonicalSha256: "ec4f7b9df97d99a4"
slug: "/fr/docs/cookbook/scheduler"
---

# Planification avec `Interval` {#scheduling-with-interval}

Les tâches périodiques — signaux de vie, scrutation, vidage de métriques — reposent sur
`Interval`.

### Boucle de battements basique {#basic-tick-loop}

```verum
mount core.async.*;
mount core.time.*;

async fn heartbeat() using [Logger] {
    let mut ticker = Interval.new(1.secs());
    loop {
        ticker.tick().await;
        Logger.info(&"still alive");
    }
}
```

`ticker.tick().await` renvoie un `Instant` — l'instant où le battement
s'est déclenché. L'intervalle est précis : si `tick().await` a 50 ms de retard,
le battement suivant se déclenche quand même à l'heure prévue (et non 50 ms plus tard).

### Comportement « rattrapage des battements manqués » {#catch-up-on-missed-ticks-behaviour}

:::caution{title="Non livré"}
`MissedTickBehavior` et `set_missed_tick_behavior` n'existent pas —
mesuré, non supposé : zéro occurrence dans l'arborescence. `Interval` est réel
(`core/async/interval.vr:69`) avec `new(period)` et `tick()`, mais le
comportement n'est pas configurable. À la place, il SIGNALE : `tick()`
renvoie le nombre de périodes écoulées depuis le dernier appel — « normalement 1, mais
peut renvoyer davantage si l'appelant était lent et a manqué un ou plusieurs battements » — afin que
l'appelant décide s'il faut rattraper ou ignorer.

```verum
let mut ticker = Interval.new(100.millis());
let missed = ticker.tick();           // 1 à l'heure, >1 en cas de retard
if missed > 1 { /* ignorer l'arriéré ou le rejouer — à vous de choisir */ }
```

Le tableau ci-dessous montre la forme que prendrait une politique configurable.
:::

```verum
let mut ticker = Interval.new(100.millis());
ticker.set_missed_tick_behavior(MissedTickBehavior.Skip);
```

| `MissedTickBehavior` | Ce qui se passe si plusieurs battements sont manqués |
|---|---|
| `Burst` | déclencher tous les battements manqués coup sur coup |
| `Delay` | ignorer les battements manqués, redémarrer à partir de maintenant |
| `Skip` (par défaut) | ignorer les battements manqués, conserver le calendrier d'origine |

Choisissez `Burst` pour le sourcing d'événements où chaque battement compte ; `Skip` pour
les mises à jour d'état où la fraîcheur prime sur le décompte.

### Exécuter plusieurs planifications de manière concurrente {#running-several-schedules-concurrently}

```verum
async fn scheduler() using [Logger] {
    let mut fast = Interval.new(500.millis());
    let mut slow = Interval.new(10.secs());
    let mut hourly = Interval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### Avec signal d'arrêt {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // vérification rapide du drapeau
        }
    }
}
```

### Temporisateurs avec gigue {#jittered-timers}

Les effets de troupeau (de nombreux clients rechargeant au même instant) nuisent
aux serveurs en aval. Ajoutez de la gigue :

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 secondes de gigue
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `millis`, pas `milliseconds`
        reload_config().await;
    }
}
```

### Récurrence de type cron {#cron-like-recurrence}

La bibliothèque standard ne fournit pas d'analyseur cron complet, mais pour les cas simples :

```verum
/// Exécute `task` chaque jour à HH:MM (heure locale).
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` fournit UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos. Il n'existe pas de `next_at`,
        // et `core/time` ne fournit aucun type calendaire — ni `Date`,
        // ni `DateTime` — donc « le prochain HH:MM » est un calcul
        // arithmétique que vous faites vous-même sur la seconde d'époque,
        // y compris les questions de décalage local et d'heure d'été
        // auxquelles la stdlib ne répond pas pour vous.
        let now  = Clock.system_time();
        let secs = now.timestamp();
        let today_midnight = secs - (secs % 86_400);          // UTC
        let mut target = today_midnight + hour * 3600 + minute * 60;
        if target <= secs { target = target + 86_400; }
        let wait = Duration.secs(target - secs);
        sleep(wait).await;
        task().await;
    }
}
```

### Planification haute précision {#high-precision-scheduling}

Pour une planification inférieure à la milliseconde, `Interval` n'est pas idéal — résolution du temporisateur
du système d'exploitation. Utilisez des boucles d'attente active basées sur `Instant` par courtes rafales :

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

Ne faites pas cela sur un exécuteur partagé — cela bloque le travailleur. Dédiez
un thread (`spawn_blocking`).

### Roues de temporisateurs {#timer-wheels}

Si vous avez besoin de milliers d'échéances indépendantes (par exemple, des
temporisateurs de retransmission TCP), consultez `time.TimerWheel` (au niveau bibliothèque) :
insertion et expiration en O(1) au lieu de O(n) par temporisateur.

### Voir aussi {#see-also}

- **[time](/fr/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → temporisateurs](/fr/docs/stdlib/async#timers)** — `sleep`,
  `timeout`, etc.
- **[Nursery](/fr/docs/cookbook/nursery)** — si votre planification génère des
  tâches.
