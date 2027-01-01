---
sidebar_position: 2
title: time
description: "Duration, Instant, SystemTime, RFC 3339, cron, analyse de durées et Jour julien — temps monotone et heure réelle."
status: partial
status_detail: "Les tests de conformité dans l’interpréteur passent pour duration_parse, system_time, rfc3339, interval et cron (stable) ; duration, julian, stopwatch, instant et mod disposent d’une couverture partielle mesurée sous l’interpréteur, tandis que la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/fr/docs/stdlib/time"
---

# `core.time` — Durées, instants, calendriers {#core-time-durations-instants-calendars}

Temps monotone (`Instant`), heure réelle (`SystemTime`), durées signées à la nanoseconde (`Duration`), horodatages RFC 3339, ordonnancement crontab POSIX, analyse de durées lisibles par l’humain et conversions en Jour julien. `core.time` se situe dans l’**Anneau 2 (`data`)** ; les temporisateurs répétitifs (`Interval` et `AsyncInterval`) résident dans [`core.async.interval`](/fr/docs/stdlib/async#timers) (Anneau 3) parce qu’`AsyncInterval` implémente `Stream`.

| Fichier | Contenu |
|---|---|
| `duration.vr` | `Duration` — intervalle de temps signé à la nanoseconde + constructeurs postfixes sur `Int` |
| `duration_parse.vr` | Analyseur de chaînes de durée lisibles par l’humain (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — point monotone dans le temps |
| `stopwatch.vr` | `Stopwatch` — chronomètre monotone avec pause (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, utilitaires d’époque Unix (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | Analyseur et formateur d’horodatages RFC 3339 |
| `cron.vr` | Analyseur de crontab POSIX à 5 champs et ordonnanceur du prochain déclenchement |
| `julian.vr` | Conversions Jour julien ↔ Unix / Grégorien (Richards 1998) |
| `mod.vr` | Espace de noms `Time` + réexportations |

## Démarrage rapide {#quick-start}

```verum
mount core.time.{Duration, Instant};
mount core.time.rfc3339.{parse as parse_rfc3339, format_rfc3339};
mount core.time.duration_parse.{parse as parse_duration};

fn main() {
    let budget: Duration = parse_duration(&"250ms").unwrap();
    assert_eq(budget.as_millis(), 250);

    let started = Instant.now();
    let elapsed = started.elapsed();
    assert(elapsed.as_nanos() >= 0);

    let ts = parse_rfc3339(&"2026-06-15T12:30:00Z").unwrap();
    assert_eq(format_rfc3339(&ts), "2026-06-15T12:30:00Z");
}
```

### Choisir un type temporel {#choosing-a-time-type}

| Besoin | Utiliser | Garantie d’horloge |
|---|---|---|
| Intervalle de temps, délai d’expiration ou delta arithmétique | `Duration` (`core.time`) | Nanosecondes signées (`Int`) ; analysez des chaînes lisibles avec `core.time.duration_parse.parse` |
| Mesurer une latence écoulée ou des échéances | `Instant` / `Stopwatch` | Monotone — ne recule jamais lors des changements NTP ou d’heure d’été |
| Horodatage d’horloge murale pour journaux ou stockage | `SystemTime` / `core.time.rfc3339` | UTC civil / époque Unix ; peut être ajusté lors de la synchronisation d’horloge |
| Planification calendaire récurrente (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Calcul pur en UTC du prochain déclenchement au format crontab POSIX à 5 champs |
| Dates historiques / `julianday` SQLite | `core.time.julian` | Conversions grégorien proleptique ↔ Jour julien / Jour julien modifié |
| Flux périodique asynchrone | [`core.async.interval`](/fr/docs/stdlib/async#timers) | Implémente `Stream` sur les exécuteurs asynchrones de l’Anneau 3 |

## Statut du module {#module-status}

Chaque module `core.time.*` porte un statut de conformité explicite — même
contrat que [`core.base`](./base.md#module-status) et
[`core.collections`](./collections.md#module-status). La ligne de statut constitue la
table de vérité sur l’API publique du module exercée par
`core-tests/time/<module>/` sous le Niveau 0 (interpréteur) et le Niveau 1
(AOT). Tout désaccord entre les niveaux constitue en soi un échec de test.

| Statut | Signification |
|---|---|
| **complete** | Tout ce qu’exige **stable**, plus le seuil de couverture fixé par l’inventaire de conformité pour sa note maximale : lois algébriques figées par des tests de propriétés, intégration inter-stdlib vérifiée, et conclusions d’audit intégrées ou routées. Un module **stable** passe à **complete** lorsque ces éléments atterrissent — les deux ne sont pas synonymes. |
| **stable** | Chaque méthode publique testée en conformité sous interpréteur + AOT ; lois algébriques figées. |
| **partial** | Sous-ensemble stable ; le reste est bloqué par des défauts en amont, documentés par module. |
| **regression-only** | Les tests dépendent de défauts au niveau du langage (remappage d’identifiants de fonctions lors d’appels d’assistants inter-modules, résolution de `monotonic_nanos` pilotée par l’archive, …). |
| **undocumented** | Instantané tiré du source ; aucun jalon de conformité à l’exécution pour l’instant. |
| **unverified** | La suite de conformité n’a pas été exécutée contre ce module, donc rien sur sa ligne n’est une mesure. Distinct de **undocumented** : le module EST routé dans `core-tests/`, mais aucun résultat n’a été enregistré depuis la vérification de vivacité qui a commencé à en exiger un. |

| Module | Statut | Suite de conformité |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — les constructeurs/accesseurs basés sur enregistrements, la décomposition signée, la sortie `Debug` négative et la garde de multiplication `Int.MIN × -1` disposent d’une couverture de régression. Le tri d’enregistrements et `d / Int` dans le pipeline de test restent des limitations connues. Une revalidation native plus large est en attente. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — passe sous l’interpréteur et couvre l’analyse de durées lisibles et ISO 8601 ainsi que les chemins d’erreur structurés ; une validation plus large de parité AOT reste suivie. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` et `Time.monotonic` utilisent `core.intrinsics.runtime.time.monotonic_nanos`. L’arithmétique signée, les vérifications de temps écoulé et les allers-retours d’enregistrements passent sous l’interpréteur ; les cas limites de saturation et le tri d’enregistrements restent suivis séparément. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — `Stopwatch` multiplateforme adossé à `monotonic_nanos` et `Duration`, couvrant `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap` et `is_running`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — `checked_add`/`checked_sub` signés avec normalisation par retenue préservant `nanos ∈ [0, 1e9)`, sémantique de chronologie signée où `Maybe.None` signale un débordement `Int64` tandis que les horodatages antérieurs à l’époque restent valides (cohérent avec `from_timestamp(-100)`), et normalisation par partie entière inférieure des entrées négatives dans `from_timestamp_millis`. Le tri d’enregistrements reste une limitation connue. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — la couverture de l’interpréteur inclut le formatage UTC et avec décalage, le découpage euclidien des jours avant 1970 et l’analyse aller-retour. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — la couverture de l’interpréteur inclut la sémantique de partie entière inférieure de `decompose` et l’alignement à la minute pour les instants antérieurs à l’époque. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — les conversions calendaires pures sur `Int`/`Float` passent sous l’interpréteur et couvrent presque tous les cas sous AOT. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — des contrôles ciblés sous interpréteur couvrent les durées de sommeil négatives, les allers-retours constructeur/accesseur sur horloge réelle et l’encadrement monotone/`Instant` ; les cas limites de formatage restent suivis séparément. |

La couverture interpréteur et la couverture native sont distinctes. Les audits par
module consignent les vérifications natives en attente, notamment les chemins de
tranches d’octets et de distribution de méthodes. Un résultat `stable` sous
interpréteur n’établit pas la parité AOT ; la promotion vers `complete` exige la
couverture définie dans la [convention de statut](./status-convention.md).

Le tableau de statut fait foi à l’exécution, et non l’annotation `lifecycle` du
fichier : `lifecycle: Lifecycle.Definition` dans `@arch_module(...)` est la
déclaration de cycle de vie du module source, tandis que le tableau ci-dessus
consigne ce que l’environnement d’exécution fournit actuellement. Lorsque les
deux divergent, le tableau fait autorité pour les appelants.

---

## `Duration` {#duration}

Intervalle de temps avec une résolution à la nanoseconde.

### Construction {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Constructeur | Alias court | Signification |
|---|---|---|
| `Duration.zero()` | — | Durée nulle (`0 ns`) |
| `Duration.max_value()` | — | Durée signée maximale représentable (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` nanosecondes (signées) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` microsecondes (signées) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` millisecondes (signées) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` secondes (signées) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` minutes (signées) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` heures (signées) |
| `Duration.from_days(n)` | — | `n` jours de 24 heures (signés) |
| `Duration.from_weeks(n)` | — | `n` semaines de 7 jours (signées) |
| `Duration.from_secs_f64(f)` | — | Secondes fractionnaires tronquées vers zéro en nanosecondes |

`Duration` est **signée**, et chaque constructeur préserve le signe :
`Duration.from_nanos(-1).as_nanos()` vaut `-1`, et non zéro. La soustraction
conserve un résultat négatif plutôt que de borner à zéro — utilisez
`saturating_sub` lorsque vous souhaitez un bornage à zéro. C’est ce qui permet à
`duration_parse.parse(&Text.from("-15m"))` de signifier quinze minutes en
arrière, en accord avec Go, Java et C++ plutôt qu’avec Rust.

`Duration.zero()` et `Duration.max_value()` sont des méthodes statiques (il n’existe pas de constantes associées `Duration.ZERO` ou `Duration.MAX`). Les constructeurs courts (`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`, `.hours`) délèguent directement à la même représentation que leurs équivalents `from_*`.

### Sucre syntaxique pour les littéraux (sur tout entier) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// La famille s'arrête volontairement à `hours` : elle reflète exactement
// les constructeurs courts propres à `Duration`, sans synonymes. Pour des
// durées plus longues, nommez le constructeur — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Inspection {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Arithmétique {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// La mise à l'échelle se fait par `Int`. Il n'existe pas de multiplication par facteur flottant
// ni de `saturating_div` : la division ne peut échouer que sur un diviseur nul, ce que
// `checked_div` signale déjà.
```

Implémente `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug` et `Display` (et expose `public nanos: Int` ainsi que les constantes d’échelle d’unités `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`).
Tous les constructeurs purs de `Duration`, les accesseurs d’unités, `is_zero()` ainsi que les méthodes arithmétiques `checked_*` / `saturating_*` sont déclarés `pure fn`, ce qui leur permet de se composer directement dans des combinateurs synchrones tels que `Maybe.and_then` sans déclencher d’erreur de contrainte `excludes {Async}`.

---

## `Instant` — temps monotone {#instant-monotonic-time}

Avance toujours vers l’avant. Insensible aux ajustements de l’horloge réelle
(NTP, heure d’été, changements manuels d’heure). À utiliser pour mesurer le temps
écoulé.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // depuis cet instant
i.duration_since(earlier) -> Maybe<Duration>   // None si i < earlier
i.saturating_duration_since(earlier) -> Duration  // zéro si i < earlier

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // comparaison
```

`Instant` implémente `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug` et `Display` (ainsi que `Sub<Instant, Output = Duration>`).

Importez (`mount`) `core.base.protocols.Ord` pour comparer deux instants avec
`cmp`. Pour `early = Instant.from_nanos(17)` et `late = Instant.from_nanos(43)`,
`early.cmp(&late)` renvoie `Ordering.Less`. L’inversion des arguments renvoie
`Ordering.Greater`. Comparer un instant avec lui-même renvoie `Ordering.Equal`.

### Mesure typique {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — chronométrage monotone avec pause {#stopwatch}

Chronomètre monotone multiplateforme suivant le même motif à déclaration
unique qu’`Instant` et `Duration`. Les lectures d’horloge délèguent à
`core.intrinsics.runtime.time.monotonic_nanos`, et les intervalles écoulés
renvoient des valeurs `Duration` canoniques. Implémente `Clone` et `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // créé en cours d’exécution
Stopwatch.started() -> Stopwatch    // alias explicite de new()
Stopwatch.stopped() -> Stopwatch    // créé en pause à 0 ns

sw.start()                          // reprendre (sans effet si déjà en cours)
sw.stop()                           // mettre en pause, en conservant le temps écoulé cumulé
sw.reset()                          // remettre le temps écoulé à zéro et arrêter
sw.restart()                        // remettre le temps écoulé à zéro et démarrer immédiatement
sw.elapsed() -> Duration            // total cumulé + durée de la session en cours
sw.lap() -> Duration                // renvoyer le temps écoulé et remettre le compteur à zéro (conserve l’état en cours)
sw.is_running() -> Bool
```

```verum
mount core.time.{Stopwatch, Duration};

fn measure_phases() -> (Duration, Duration) {
    let mut sw = Stopwatch.started();
    let phase1 = sw.lap();
    sw.stop();
    let paused = sw.elapsed();
    sw.start();
    let phase2 = sw.elapsed();
    assert(paused >= Duration.zero());
    (phase1, phase2)
}
```

---

## `SystemTime` — heure réelle (wall-clock) {#systemtime-wall-clock-time}

Liée au temps réel. Soumise aux ajustements (NTP, heure d’été, secondes intercalaires).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (fonction statique)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // secondes Unix entières
t.timestamp_millis() -> Int              // millisecondes Unix
t.timestamp_nanos() -> Int               // nanosecondes Unix
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` est postérieur à `self`
    | Overflow;                    // l'intervalle ne tient pas dans un Int64 en nanosecondes

err.duration() -> Duration         // l'intervalle rétrograde ; zéro pour `Overflow`
```

`core.time.system_time` exporte également des fonctions libres de commodité pour les horodatages Unix en heure réelle : `now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()` et `epoch_seconds()` (alias de `now_unix_s()`).

### Assistant pour l’époque Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Quand utiliser lequel {#when-to-use-which}

| Besoin | Utiliser |
|---|---|
| Mesurer le temps écoulé | `Instant` |
| Chronométrage avec pause / reprise / tour | `Stopwatch` |
| Planifier un travail futur | `Instant.now() + duration` |
| Horodatage pour journaux, affichage utilisateur | `SystemTime` |
| Comparer avec le `mtime` du système de fichiers | `SystemTime` |
| Stocker comme enregistrement persistant | `SystemTime` (convertir vers l’époque UNIX) |

---

## Mise en veille {#sleep}

```verum
Time.sleep(duration)                            // bloquant
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // asynchrone (depuis core.async)
sleep_until(instant).await
```

---

## Intervalles répétitifs (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (bloquant `tick() -> Int`) et `AsyncInterval` (`Stream` avec `Item = ()`) résident dans **`core.async.interval`** (Anneau 3), et non dans `core.time`, parce qu’`AsyncInterval` dépend de `core.async.poll` et `core.async.stream`.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Voir **[`core.async` → Temporisateurs et intervalles](/fr/docs/stdlib/async#timers)** pour la référence complète de l’API et le tableau comparatif entre `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval` et `core.async.stream.StreamInterval`.

---

## Espace de noms `Time` {#time-namespace}

Méthodes statiques de commodité. L’heure réelle (*wall-clock*) n’est
volontairement pas présente ici : c’est une capacité, accessible via le
contexte `Clock`, et non une méthode statique que quiconque peut appeler. Pour
un point monotone, utilisez `Instant.now()`.

```verum
Time.now() -> Duration                  // monotone, depuis l'époque
Time.monotonic() -> Int                 // nanosecondes brutes
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Intrinsèques de bas niveau {#low-level-intrinsics}

Ces intrinsèques `@requires_runtime` résident dans `core.intrinsics.runtime.time`
(non réexportés depuis `core.time`) et sous-tendent les API de plus haut niveau
`Instant`, `SystemTime`, `Stopwatch` et `Time` :

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / équivalent
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / équivalent
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## Horodatages pour journaux {#timestamps-for-logs}

Idiome courant — enregistrer le temps absolu et le temps monotone écoulé :

```verum
type LogLine is {
    wall_time: SystemTime,
    elapsed_ms: Int,
    message: Text,
};

fn now_line(msg: Text, program_start: Instant) -> LogLine {
    LogLine {
        wall_time: SystemTime.now(),
        elapsed_ms: program_start.elapsed().as_millis(),
        message: msg,
    }
}
```

---

## `rfc3339` — horodatages ISO 8601 {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Analyse.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Formatage.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Grammaire RFC 3339 complète avec l’arithmétique de dates `civil-from-days` de
Howard Hinnant (sans dépendance externe aux intrinsèques mathématiques).
Séparateurs `T` / `Z` insensibles à la casse, tolérance pour l’espace à la place
de `T`, fractions à la précision de la nanoseconde (complétées ou tronquées à
9 chiffres), décalage conservé lors de l’analyse et appliqué pour décaler
`unix_seconds` vers l’UTC véritable. `core.time.rfc3339` exporte également `format_utc_with_nanos`,
`format_iso8601_basic`, `now_utc`, `add_seconds` et `diff_seconds`.
`Rfc3339Time` dérive `Eq`, `Clone` et `Debug`, et `Rfc3339Error`
(`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`) implémente
`Display`, `Debug`, `PartialEq` et `Eq`. Les secondes intercalaires `:60` antérieures à 2012
sont acceptées à l’analyse et rabattues sur `:59` dans la sortie en secondes
Unix.

## `cron` — évaluateur d’expressions crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Les planifications mal formées renvoient `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, implémentant `Display`, `Debug`, `PartialEq` et `Eq`).

Analyse la crontab POSIX à 5 champs :

```
┌─── minute (0-59)
│ ┌── heure (0-23)
│ │ ┌─ jour du mois (1-31)
│ │ │ ┌ mois (1-12 ; JAN-DEC)
│ │ │ │ ┌ jour de la semaine (0-6 ; SUN-SAT)
│ │ │ │ │
* * * * *
```

Chaque forme syntaxique (`*`, littéral, `a-b`, `a-b/s`, `*/s`, `a,b,c`), les
alias `JAN..DEC` / `SUN..SAT` insensibles à la casse, et la sémantique OU de
vixie-cron lorsque le jour du mois (DOM) et le jour de la semaine (DOW) sont
tous deux explicitement contraints (le comportement par défaut de cron depuis la
réécriture de Paul Vixie en 1987).

`next_after_unix` utilise une planification par saut du champ le plus grossier
pour réduire le balayage dans le pire cas d’un parcours minute par minute à un
parcours mois par mois lorsque l’on est loin d’une correspondance. Un plafond de
recherche de 8 ans protège contre les spécifications pathologiques qui
n’admettent aucun déclenchement.

---

## `duration_parse` — chaînes de durée lisibles par l’humain {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 h + 30 min
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1,5 s
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // durée négative
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Deux grammaires reconnues :

| Forme | Exemple | Notes |
|---|---|---|
| Compacte style Go | `1h30m`, `500ms`, `2h 30m` | espaces tolérés ; valeurs fractionnaires acceptées |
| Durée ISO 8601 | `PT1H30M`, `P1D`, `PT0.5S` | fichiers de configuration multi-langages |

### Unités prises en charge {#supported-units}

| Unité | Suffixe | Exemple |
|---|---|---|
| nanosecondes | `ns` | `100ns` |
| microsecondes | `us` / `µs` | `250us` |
| millisecondes | `ms` | `500ms` |
| secondes | `s` | `30s` |
| minutes | `m` | `5m` |
| heures | `h` | `2h` |
| jours | `d` | `7d` |
| semaines | `w` | `1w` |

Utilisé dans les fichiers de configuration (`timeout = "30s"`), les options en
ligne de commande (`--interval 5m`) et les API d’ordonnancement. Les entrées
dépassant `MAX_DURATION_INPUT_BYTES` (`256`) sont rejetées avant l’analyse.
`DurationParseError`
(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)
implémente `Display`, `Debug`, `PartialEq` et `Eq` ; les fautes de frappe
remontent comme `DurationParseError.UnknownUnit` plutôt que de prendre une
valeur par défaut silencieusement.

## `julian` — Jour julien ↔ Unix / Grégorien {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

Le jour julien (JD) est le décompte continu des jours depuis midi UTC le
4713-01-01 av. J.-C. (calendrier julien proleptique). `julianday(...)` /
`strftime('%J', ...)` de SQLite stockent les horodatages sous cette forme ; les
calculs astronomiques et d’éphémérides l’utilisent également.

### Constantes d’époque {#epoch-constants}

| Constante | Valeur | Référence |
|---|---|---|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | Base du jour julien modifié (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Échelles journalières entières (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` pour `Float64`) |

### Surface de conversion {#conversion-surface}

```verum
public fn julian_from_unix_ms(ms: Int64) -> Float64;
public fn unix_ms_from_julian(jd: Float64) -> Int64;
public fn julian_from_unix_secs(s: Int64) -> Float64;
public fn unix_secs_from_julian(jd: Float64) -> Int64;

public fn julian_from_ymd(year: Int, month: Int, day: Int) -> Float64;
public fn ymd_from_julian(jd: Float64) -> (Int, Int, Int);

public fn time_fraction_from_hms(hour: Int, min: Int, sec: Int, ms: Int) -> Float64;
public fn hms_from_julian(jd: Float64) -> (Int, Int, Int, Int);  // (h, m, s, ms)

public fn julian_from_gregorian(y: Int, mo: Int, d: Int,
                                h: Int, mi: Int, s: Int, ms: Int) -> Float64;
public fn gregorian_from_julian(jd: Float64)
    -> (Int, Int, Int, Int, Int, Int, Int);  // (y, mo, d, h, mi, s, ms)

public fn mjd_from_julian(jd: Float64) -> Float64;
public fn julian_from_mjd(mjd: Float64) -> Float64;
```

Les algorithmes sont ceux de Richards (*Mapping Time*, 1998). Le chemin du
numéro de jour procède en arithmétique entière ; seule la fraction d’heure de la
journée utilise `Float64` — la mantisse de 53 bits de `Float64` conserve une
résolution à la milliseconde sans perte sur ±80 millions d’années autour de 1970.

---

## Limitations connues {#open-defects}

`Duration` est signée : `Duration.nanos(-1).as_nanos()` et
`Duration.from_nanos(-1).as_nanos()` renvoient toutes deux `-1`, et
`duration_parse.parse(&Text.from("-15m"))` accepte une durée négative.
`duration_since` signale `Overflow` au-delà de la plage `Int64` en nanosecondes
plutôt que d’enrouler le résultat. Les limitations restantes sont répertoriées
ci-dessous.

| Module | Limitation actuelle | Notes |
|---|---|---|
| `cron.vr` | Pas de prise en charge des extensions vixie-cron (`@hourly`/`W`/`L`/`#n`). | Seules les expressions crontab POSIX standard à 5 champs sont analysées. |

## Voir aussi {#see-also}

- **[async → temporisateurs](/fr/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/fr/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/fr/docs/stdlib/sys)** — équivalents plateforme `clock_gettime` / libSystem.
- **[`stdlib/database`](/fr/docs/stdlib/database)** — SQLite natif consomme `julian` pour les horodatages `julianday(...)` / `date(...)`.
