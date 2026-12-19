---
sidebar_position: 2
title: time
description: "Duration, Instant, SystemTime, Interval — temps monotone et heure réelle (wall-clock)."
status: partial
locale: "fr"
canonicalId: "stdlib/time"
canonicalSha256: "68a27c2fe22d9018"
slug: "/fr/docs/stdlib/time"
---

# `core.time` — Durées, instants, temporisateurs {#core-time-durations-instants-timers}

Temps monotone (`Instant`), heure réelle (`SystemTime`), durées et flux d’intervalles.

| Fichier | Contenu |
|---|---|
| `duration.vr` | `Duration` — intervalle de temps |
| `duration_parse.vr` | Analyseur de chaînes de durée lisibles par l’humain (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — point monotone dans le temps |
| `system_time.vr` | `SystemTime`, `SystemTimeError` |
| `interval.vr` | `Interval`, `AsyncInterval` — flux de battements (*tick streams*) |
| `rfc3339.vr` | Analyseur et formateur d’horodatages RFC 3339 |
| `cron.vr` | Analyseur de crontab POSIX à 5 champs et ordonnanceur du prochain déclenchement |
| `julian.vr` | Conversions Jour julien ↔ Unix / Grégorien (Richards 1998) |
| `mod.vr` | Espace de noms `Time` + réexportations |

## Statut du module {#module-status}

Chaque module `core.time.*` porte un statut de conformité explicite — même
contrat que [`core.base`](./base.md#module-status) et
[`core.collections`](./collections.md#module-status). La ligne de statut constitue la
table de vérité sur l’API publique du module exercée par
`core-tests/time/<module>/` sous le Niveau 0 (interpréteur) et le Niveau 2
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
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — vert sous l’interpréteur ; l’AOT passe la majeure partie de la suite (une petite queue demeure ; la sous-suite unitaire repasse à 34/34 — les échecs résiduels relèvent de l’instabilité de plantage à la compilation de couche 4, et non de défauts de valeur ; la paire historique sur le chemin d’erreur est CLOSE via quatre correctifs empilés aboutissant au contrat de plausibilité sans texte). |
| `instant.vr` | **unverified** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` et `Time.monotonic` utilisent `core.intrinsics.runtime.time.monotonic_nanos`. L’arithmétique signée et les allers-retours d’enregistrements disposent de contrôles ciblés ; le tri d’enregistrements reste figé. L’horloge est relative au processus, donc les contrôles de soustraction doivent partir loin de zéro. |
| `system_time.vr`    | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — interpréteur 55/56 (1 rouge = épinglage du tri). `checked_add`/`checked_sub` signés avec normalisation par retenue (l’invariant `nanos ∈ [0,1e9)` ne tenait pour les durées négatives avant correctif que par chance) ; **sémantique de chronologie signée** — `Maybe.None` signale uniquement un débordement Int64, les résultats antérieurs à l’époque sont valides (cohérent avec `from_timestamp(-100)`) ; `from_timestamp_millis` normalise par partie entière inférieure les entrées négatives. Épinglé dans `regression_test.vr §B–§D`. |
| `interval.vr` | **stable** | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) — la couverture de l’interpréteur inclut l’intégration bloquante de `tick()` et le bornage des périodes négatives. Le scrutin (*polling*) asynchrone en direct nécessite une couverture distincte de l’exécuteur. |
| `rfc3339.vr`        | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — vert sous l’interpréteur. **Formatage pré-1970 corrigé** (découpage en jours tronquant → euclidien ; `format_utc(-1)` affichait "1970-01-01T00:00:01Z" avant le correctif) et aller-retour épinglé (`regression_test.vr §E`). Les tests unitaires de décalage étaient eux-mêmes défectueux (dates de 2026 avec des attentes ancrées à l’époque) — corrigés. |
| `cron.vr`           | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — la suite complète passe sous l’interpréteur, y compris la sémantique de partie entière inférieure de `decompose` et l’alignement à la minute pour les instants antérieurs à l’époque. |
| `julian.vr`         | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — vert sous l’interpréteur, et tous les cas sauf un sous AOT — le meilleur de la famille, étant du pur calcul Int/Float sans parcours de tranches d’octets. |
| `mod.vr` | **unverified** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — des contrôles ciblés sous interpréteur couvrent les durées de sommeil négatives, les allers-retours constructeur/accesseur sur horloge réelle, l’encadrement monotone/`Instant` et le blocage de `Interval.tick()`, ainsi que le comportement en période manquée et période nulle. |

La couverture interpréteur et la couverture native sont distinctes. Les audits par
module consignent les vérifications natives en attente, notamment les chemins de
tranches d’octets et de distribution de méthodes. Un résultat `stable` sous
interpréteur n’établit pas la parité AOT ; la promotion vers `complete` exige la
couverture définie dans la [convention de statut](./status-convention.md).

Le tableau de statut fait foi à l’exécution, et non l’annotation `lifecycle` du
fichier : `lifecycle: Lifecycle.Theorem("v0.1")` est le cycle de vie de
*spécification* (ce que le contrat promet) ; le tableau ci-dessus est le cycle de
vie *d’implémentation* (ce que l’environnement d’exécution fournit actuellement).
Lorsque les deux divergent, le tableau fait autorité pour les appelants.

---

## `Duration` {#duration}

Intervalle de temps avec une résolution à la nanoseconde.

### Construction {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| | |
|---|---|
| `Duration.from_secs(secs)` |  |
| `Duration.from_millis(ms)` |  |
| `Duration.from_micros(us)` |  |
| `Duration.from_nanos(ns)` |  |
| `Duration.from_secs_f64(f)` |  |
| `Duration.ZERO` |  |
| `Duration.MAX` |  |

`Duration` est **signée**, et chaque constructeur préserve le signe :
`Duration.from_nanos(-1).as_nanos()` vaut `-1`, et non zéro. La soustraction
conserve un résultat négatif plutôt que de borner à zéro — utilisez
`saturating_sub` lorsque vous souhaitez un bornage à zéro. C’est ce qui permet à
`duration_parse.parse(&Text.from("-15m"))` de signifier quinze minutes en
arrière, en accord avec Go, Java et C++ plutôt qu’avec Rust.

Chaque constructeur possède un alias court sans le préfixe `from_` —
`Duration.nanos(n)`, `.micros(n)`, `.millis(n)`, `.secs(n)` — et les deux
orthographes désignent la même fonction.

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

Implémente `Eq`, `Ord`, `Clone`, `Copy`, `Hash`, `Debug`, `Display`.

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
i + duration        i - duration
i < other    i == other                   // comparaison
```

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

## `SystemTime` — heure réelle (wall-clock) {#systemtime-wall-clock-time}

Liée au temps réel. Soumise aux ajustements (NTP, heure d’été, secondes intercalaires).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH                    // 1970-01-01T00:00:00Z

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.elapsed() -> Result<Duration, SystemTimeError>
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` est postérieur à `self`
    | Overflow;                    // l'intervalle ne tient pas dans un Int64 en nanosecondes

err.duration() -> Duration         // l'intervalle rétrograde ; zéro pour `Overflow`
```

### Assistant pour l’époque Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH)
    .unwrap_or(Duration.ZERO)
    .as_millis();
```

### Quand utiliser lequel {#when-to-use-which}

| Besoin | Utiliser |
|---|---|
| Mesurer le temps écoulé | `Instant` |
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

## `Interval` — temporisateur répétitif {#interval-repeating-timer}

Deux types existent, et choisir le mauvais est l’erreur classique : `Interval`
**bloque le fil d’exécution appelant**, tandis que `AsyncInterval` est un `Stream`.

```verum
Interval.new(period: Duration) -> Interval        // premier battement après une période
Interval.immediate(period: Duration) -> Interval  // premier battement immédiat

iv.tick() -> Int          // BLOQUE jusqu'au prochain battement ; voir ci-dessous
iv.period() -> Duration
iv.reset()                // prochain battement une période complète à partir de maintenant
```

`tick()` renvoie **combien de périodes se sont écoulées**, normalement `1`. Un
appelant lent qui a manqué des battements reçoit le nombre de périodes de retard,
et l’échéancier avance au-delà — ainsi l’intervalle n’accumule pas de dérive,
et vous décidez ce que signifie un battement manqué :

```verum
let mut iv = Interval.new(1.secs());
loop {
    let missed = iv.tick() - 1;
    if missed > 0 {
        print(f"fell behind by {missed} tick(s)");
    }
    heartbeat();
}
```

Il n’existe aucun paramètre `MissedTickBehavior` : la valeur de retour sert de
compte rendu, et le rattrapage constitue la politique fixe.

### `AsyncInterval` — la forme en flux {#asyncinterval-the-stream-form}

```verum
interval(period: Duration) -> AsyncInterval
interval_ms(ms: Int) -> AsyncInterval
AsyncInterval.new(period) -> AsyncInterval
aiv.reset()
```

Il implémente `Stream` avec `Item = ()`, si bien qu’il se compose avec les
combinateurs de flux plutôt que d’être cadencé manuellement :

```verum
interval(Duration.millis(100))
    .take(5)
    .for_each(|_| { print("tick"); })
    .await;
```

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

```verum
monotonic_nanos() -> UInt64              // CLOCK_MONOTONIC / équivalent
realtime_nanos() -> UInt64               // CLOCK_REALTIME / équivalent
realtime_secs() -> Int64
sleep_ms(ms)                             sleep_ns(ns)
```

Il s’agit d’intrinsèques `@requires_runtime` qui sous-tendent l’API de plus haut
niveau.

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
`unix_seconds` vers l’UTC véritable. Les champs hors plage sont typés
`Rfc3339Error.OutOfRange`. Les secondes intercalaires `:60` antérieures à 2012
sont acceptées à l’analyse et rabattues sur `:59` dans la sortie en secondes
Unix.

## `cron` — évaluateur d’expressions crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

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
ligne de commande (`--interval 5m`) et les API d’ordonnancement. Les fautes de
frappe remontent comme `DurationParseError.UnknownUnit` plutôt que de prendre une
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

## Défauts ouverts {#open-defects}

`Duration` est signée : `Duration.nanos(-1).as_nanos()` et
`Duration.from_nanos(-1).as_nanos()` renvoient toutes deux `-1`, et
`duration_parse.parse(&Text.from("-15m"))` accepte une durée négative.
`duration_since` signale `Overflow` au-delà de la plage Int64 en nanosecondes
plutôt que d’enrouler le résultat. Les limitations restantes sont répertoriées
ci-dessous.

| ID | Module | Surface | Piste de résolution |
|---|---|---|---|
| `cron §A` | `cron.vr` | Pas de prise en charge des extensions vixie-cron (`@hourly`/`W`/`L`/`#n`). | Une lacune fonctionnelle documentée ; la forme qu’elle prendrait est un indicateur de constructeur `extensions: bool`. |
| `rfc3339 §A/§B/§C` | `rfc3339.vr` | Jalons manquants pour fraction vide / troncature à 10+ chiffres / décalage hors plage. | Jalons pour les trois cas plus une garde aux bornes. |
| `interval §A/§B` | `interval.vr` | Tests en direct bloquants de `Interval.tick()` et `AsyncInterval.poll_next` conditionnés au marqueur `@slow` + harnais d’exécuteur. | À épingler dans `vcs/specs/L2-standard/async/` une fois le harnais d’exécuteur atterri. |

## Voir aussi {#see-also}

- **[async → temporisateurs](/fr/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/fr/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/fr/docs/stdlib/sys)** — équivalents plateforme `clock_gettime` / libSystem.
- **[`stdlib/database`](/fr/docs/stdlib/database)** — SQLite natif consomme `julian` pour les horodatages `julianday(...)` / `date(...)`.
