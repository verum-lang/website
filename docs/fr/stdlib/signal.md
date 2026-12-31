---
sidebar_position: 3
title: signal
description: Flux de signaux asynchrones coalescents, dispositions de processus et gardes de signaux à portée sous Linux et macOS.
status: partial
status_detail: "core-tests/signal dispose d'une couverture partielle dans l'interpréteur sur les variantes Signal et les numéros de signaux POSIX ; les flux de signaux asynchrones et les gardes de processus sont exercés dans la suite de conformité du langage."
locale: "fr"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/fr/docs/stdlib/signal"
---

# `core.signal` — Gestion des signaux du système d’exploitation {#core-signal-os-signal-handling}

La gestion des signaux de processus en Verum est structurée en trois couches couvrant l’Anneau 3 (`core.sys.signal` et `core.signal`) et l’Anneau 5 (`core.shell.signal`). Sous Linux et macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`), `core.signal` fournit des abonnements asynchrones et coalescents aux signaux, adossés à des observateurs noyau appartenant au processus, tandis que `core.sys.signal` expose les identifiants de signaux, les rappels synchrones et les dispositions brutes.

| Couche | Module | Anneau | Plateforme | Cas d’usage principal |
|---|---|---|---|---|
| **Dispositions et rappels** | `core.sys.signal` | Anneau 3 | Linux, macOS (numéros `Signal` aussi mappés sous Windows) | TAD `Signal`, `SignalFlag`, dispositions brutes (`ignore_signal`, `reset_signal`, `raise_signal`), rappels automatiques sans capture (`on_signal`) et enregistrements à portée avec capture (`SignalRegistration`). |
| **Flux asynchrones coalescents** | `core.signal` | Anneau 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Attentes asynchrones uniques (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) et `SignalStream` multi-signaux (`AsyncIterator`). |
| **Gardes RAII pour shell** | `core.shell.signal` | Anneau 5 | Linux, macOS | Enveloppes CLI et scripts : `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

```mermaid
flowchart LR
    K["Kernel watch<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## Choisir une API de gestion des signaux {#choosing-a-signal-api}

| Besoin | API | Plateforme / cycle de vie |
| --- | --- | --- |
| Coordonner un arrêt gracieux ou un rechargement dans les serveurs asynchrones (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux et macOS ; flux asynchrones coalescents adossés à des observateurs noyau |
| Gestionnaire capturant distribué de manière déterministe sur un thread choisi | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux et macOS ; enregistrement à portée avec sondage explicite |
| Drapeau sans capture ou rappel léger à l’échelle du processus | `core.sys.signal.on_signal` + `SignalFlag` | Surcoût minimal ; drapeau atomique positionné depuis le contexte de signal |
| Ignorer ou restaurer la disposition noyau par défaut d’un signal (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Contrôle direct de la disposition du processus |
| Déroutements CLI / script à portée avec restauration automatique en sortie | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux et macOS ; garde RAII `@must_consume` `affine` |

---

## Démarrage rapide {#quick-start}

### Métadonnées de signal pures et état `SignalFlag` (exécutables sans signaux du système d’exploitation) {#pure-signal-helpers}

```verum
mount core.sys.signal.{Signal, SignalFlag};

fn main() {
    let sig = Signal.Term;
    assert_eq(sig.name(), "SIGTERM");
    assert(sig.is_catchable());
    assert(!Signal.Kill.is_catchable());

    let flag = SignalFlag.new();
    assert(!flag.is_set());
    flag.set();
    assert(flag.take());
    assert(!flag.is_set());
    print(f"signal ok: {sig.name()} ({sig.to_raw()})\n");
}
```

### Arrêt gracieux de serveur avec `select` et `CancellationToken` {#graceful-server-shutdown-with-select-and-cancellationtoken}

Associez `shutdown_signals()` à `CancellationTokenSource` de `core.async.cancellation` afin que `SIGINT`, `SIGTERM` ou `SIGHUP` déclenche une vidange coordonnée des travailleurs actifs :

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Accepter les connexions ou traiter les unités de travail jusqu’à l’annulation.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Ignorer SIGPIPE afin que les sockets déconnectés renvoient des erreurs au lieu de tuer le processus.
    let _ = ignore_signal(Signal.Pipe);

    let shutdown = CancellationTokenSource.new();
    let worker_token = shutdown.token();

    select {
        result = serve(worker_token).await => {
            match result {
                Result.Ok(()) => print("Serveur arrêté normalement"),
                Result.Err(msg) => print(f"Erreur serveur : {msg}"),
            }
        },
        sig = shutdown_signals().await => {
            let received: Signal = sig?;
            print(f"Reçu {received.name()}, démarrage de l’arrêt gracieux");
            shutdown.cancel();
        },
    }

    Result.Ok(())
}
```

### Rechargement à chaud de configuration sur `SIGHUP` {#live-configuration-reload-on-sighup}

Maintenez un `SignalStream` persistant ouvert entre réceptions répétées pour recharger la configuration sans redémarrer le processus :

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

async fn watch_reloads() -> Result<(), SignalStreamError> {
    let mut stream: SignalStream = signal_stream(&[Signal.Hup, Signal.Term])?;

    while let Maybe.Some(item) = stream.next().await {
        match item? {
            Signal.Hup => {
                print("Rechargement de la configuration après SIGHUP");
                reload_config();
            },
            Signal.Term => {
                print("Arrêt de l’observateur de rechargement après SIGTERM");
                break;
            },
            _ => {},
        }
    }

    Result.Ok(())
}
```

---

## Identifiants `Signal` (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal` représente les signaux POSIX standard (avec correspondances d’événements de contrôle console pour `to_raw` et `from_raw` sous Windows). Il implémente `Debug`, `Display`, `PartialEq`, `Eq`, `Clone` et `Copy`.

### Variantes et numéros par plateforme {#variants-and-platform-numbers}

| Variante | Nom POSIX | Linux | macOS | Windows `to_raw()` | Interceptable | Signification |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Oui | Raccrochage de terminal ou rechargement de configuration |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Oui | Interruption interactive (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Oui | Arrêt depuis le clavier (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Oui | Instruction illégale |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Oui | Abandon du processus |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Oui | Exception en virgule flottante |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **Non** | Terminaison inconditionnelle du processus |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Oui | Référence mémoire invalide |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Oui | Écriture dans un tube ou socket sans lecteur |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Oui | Expiration du minuteur d’alarme |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Oui | Demande de terminaison gracieuse |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Oui | Signal défini par l’utilisateur 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Oui | Signal défini par l’utilisateur 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Oui | Processus enfant arrêté ou terminé |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Oui | Reprise d’un processus arrêté |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **Non** | Arrêt inconditionnel du processus |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Oui | Arrêt du terminal (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Oui | Changement de taille de fenêtre du terminal |

### Méthodes de `Signal` {#signal-methods}

| Méthode | Signature | Comportement |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Renvoie le numéro de signal brut de la plateforme cible (`-1` pour les signaux non pris en charge sous Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Convertit un numéro de signal de la plateforme cible en `Signal`, ou `Maybe.None` s’il est inconnu (`0`, `2` et `6` correspondent à `Int`, `Term` et `Abort` sous Windows). |
| `name` | `pure fn name(&self) -> Text` | Renvoie le nom POSIX canonique (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). Également utilisé par `Display` et `Debug`. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Renvoie `false` pour `Signal.Kill` et `Signal.Stop`, et `true` pour toutes les autres variantes. |

---

## Attente asynchrone et flux (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

Tous les éléments de `core.signal` ne sont compilés que lorsque `@cfg(any(target_os = "linux", target_os = "macos"))` est vérifié.

### Fonctions asynchrones ponctuelles {#one-shot-async-functions}

| Fonction | Signature | Se termine à |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Première réception de `Signal.Int` après abonnement |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Première réception de `Signal.Term` après abonnement |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Première réception de `Signal.Hup` après abonnement |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | Première réception de `Signal.Int`, `Signal.Term` ou `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | Première réception correspondant à un signal de `signals` ; renvoie `SignalStreamError.EmptySubscription` pour une tranche vide |

### Abonnements persistants (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` valide chaque signal demandé avant d’installer le moindre observateur noyau, déduplique les entrées répétées, rafraîchit chaque observateur pour enregistrer l’époque de départ de l’abonné et renvoie un `SignalStream`.

| Méthode / Implémentation | Signature | Comportement |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Crée un curseur d’abonnement indépendant sur les observateurs noyau appartenant au processus. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Sondage non bloquant. Acquiert le mutex du registre de processus, vide les observateurs noyau en tourniquet selon l’ordre du curseur et renvoie `Maybe.Some(signal)` ou `Maybe.None`. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Sondage asynchrone. Renvoie immédiatement `Maybe.None` pour un flux vide ; sinon interroge `try_next()` et dort 20 ms de manière asynchrone tant qu’aucun signal n’est présent. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Implémente `core.async.async_iterator.AsyncIterator`, en déléguant à `SignalStream.next()`. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` implémente `Display` et `Debug`. Les échecs de sondage et d’enregistrement ne synthétisent jamais de distribution de signal.

| Variante | Cause |
|---|---|
| `Uncatchable(Signal)` | L’abonnement a demandé `Signal.Kill` ou `Signal.Stop`. Validé d’emblée avant toute installation d’observateur. |
| `OperatingSystem(Signal, OSError)` | L’installation ou le vidage du `SignalWatch` de la plateforme a échoué avec une erreur système. |
| `Poisoned` | Le mutex global du registre de signaux du processus a été empoisonné par une panique pendant son verrouillage. |
| `SequenceExhausted(Signal)` | Le compteur d’époque de distribution sur 64 bits pour `Signal` a débordé ; les notifications en attente sont tout de même délivrées avant que cette erreur ne remonte. |
| `EmptySubscription` | `wait_for(&[])` a été appelé avec une tranche de signaux vide. |

### Sémantique de distribution et de possession {#delivery-and-ownership-semantics}

- **Notifications coalescentes :** plusieurs distributions du système d’exploitation entre deux sondages n’avancent l’époque qu’une seule fois par vidage noyau non vide. `SignalStream` est un flux de notifications, et non un compteur sans perte des appels individuels à `kill(2)`.
- **Curseurs indépendants :** deux valeurs `SignalStream` se chevauchant abonnées au même signal suivent chacune leur propre époque observée. Interroger l’une avance l’époque partagée sans consommer la notification en attente de l’autre.
- **Aucune relecture des distributions antérieures :** créer un flux fixe sa ligne de base à l’époque courante afin que les signaux reçus avant `signal_stream(...)` ne soient pas rejoués.
- **Équité en tourniquet :** chaque appel à `try_next()` fait tourner son curseur de départ afin qu’un signal bruyant ne puisse pas affamer les autres signaux du même abonnement.
- **Observateurs à durée de vie du processus :** les observateurs installés via `core.signal` résident dans un registre global au processus et restent installés même après la destruction des `SignalStream` individuels. Si une demande multi-signaux échoue à mi-chemin de l’installation noyau, les observateurs déjà installés restent détenus par le registre. Coordonnez tout appel direct à `ignore_signal`, `reset_signal` ou `SignalRegistration.install` avec ce propriétaire.

---

## Dispositions et rappels synchrones (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Utilisez directement `core.sys.signal` lorsque vous avez besoin d’un contrôle brut de la disposition, d’un drapeau atomique sûr face aux signaux, de rappels automatiques de processus ou d’un rappel à portée capturant un état local.

### Fonctions libres {#free-functions}

| Fonction | Signature | Plateforme et comportement |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installe un rappel de processus sans environnement sous Linux/macOS. Un travailleur asynchrone en arrière-plan (`dispatch_async_worker`) interroge les observateurs toutes les 10 ms et exécute le gestionnaire une fois par lot coalescé. Un réenregistrement remplace le rappel. Les fermetures capturantes renvoient `SignalError.RequiresOwnedRegistration(sig)`. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Installe `SIG_IGN` sous Linux/macOS (ou met à jour un observateur automatique actif). Rejette `Kill` et `Stop`. Couramment utilisé pour `Signal.Pipe`. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Restaure `SIG_DFL` sous Linux/macOS (ou met à jour un observateur automatique actif). Rejette `Kill` et `Stop`. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Envoie `sig` au processus courant via `kill(getpid(), signum)`. Rend la main avant qu’un travailleur automatique ait nécessairement fini d’invoquer le rappel. |

### `SignalFlag` — drapeau atomique sûr face aux signaux {#signalflag-atomic-signal-safe-flag}

Parce que `raise_signal` peut rendre la main avant que le travailleur de signaux en arrière-plan n’exécute un rappel `on_signal`, communiquez l’achèvement depuis un gestionnaire vers la boucle principale via `SignalFlag` (adossé à `AtomicBool` avec ordonnancement `Acquire`/`Release`/`AcqRel` ; implémente `Debug` et `Display`) :

| Méthode | Signature | Ordonnancement et comportement |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Crée un drapeau non positionné (`false`). Sûr dans les liaisons `static`. |
| `set` | `fn set(&self)` | Positionne le drapeau (`Release`). |
| `clear` | `fn clear(&self)` | Efface le drapeau (`Release`). |
| `take` | `fn take(&self) -> Bool` | Lit atomiquement la valeur précédente et la remet à `false` (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Lit l’état courant du drapeau (`Acquire`). |

```verum
mount core.sys.signal.{Signal, SignalFlag, on_signal};

static STOP_REQUESTED: SignalFlag = SignalFlag.new();

fn mark_stop() {
    STOP_REQUESTED.set();
}

fn run_loop() {
    let _ = on_signal(Signal.Int, mark_stop);
    while !STOP_REQUESTED.is_set() {
        do_unit_of_work();
    }
    print("Sortie après SIGINT");
}
```

### `SignalRegistration` — rappels capturants à portée {#signalregistration-scoped-capturing-callbacks}

Sous Linux et macOS, `SignalRegistration` est une ressource `affine` qui possède à la fois l’observateur de disposition du système et un rappel synchrone `fn()` qui **peut capturer des données locales** valides pendant la durée de vie de l’enregistrement :

| Méthode | Signature | Comportement |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Réserve exclusivement la disposition du système pour `sig` et lie `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Remplace le rappel ; toute notification déjà en attente invoquera le remplaçant. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Vide l’observateur sur le **thread appelant**. Renvoie `Result.Ok(true)` après avoir invoqué `handler` une fois pour un lot non vide, ou `Result.Ok(false)` lorsqu’il n’y a rien. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Restaure explicitement la disposition du système qui était active avant l’installation. |
| `Drop` | `fn drop(&mut self)` | Restaure automatiquement la disposition précédente lorsque l’enregistrement est détruit. |

Tant qu’un `SignalRegistration` est actif, il détient la possession exclusive de la disposition système de ce signal : d’autres observateurs, `ignore_signal` et `reset_signal` ne peuvent pas l’écraser tant que `close()` ou la destruction ne restaure pas la disposition.

### `SignalError` {#signalerror}

`SignalError` implémente `Debug`, `Display`, `Describable`, `PartialEq` et `Eq`.

| Variante | Cause |
|---|---|
| `Uncatchable(Signal)` | Tentative de gestion, d’ignorance ou de réinitialisation de `Signal.Kill` ou `Signal.Stop`. |
| `InvalidSignal(Int)` | Numéro de signal non reconnu sur la plateforme. |
| `RequiresOwnedRegistration(Signal)` | Passage d’une fermeture capturante à `on_signal` ou `SignalGuard.install` ; utilisez `SignalRegistration.install` à la place. |
| `RegistrationFailed(Int)` | L’installation/restauration de l’observateur noyau ou de `sigaction` a échoué, ou la disposition est déjà réservée exclusivement. |
| `RaiseFailed(Signal, Int)` | `kill(2)` a échoué avec le code `errno` système porté. |
| `Unsupported(Signal)` | L’opération ne dispose d’aucun backend sur la plateforme cible (par exemple, Windows). |

---

## Gardes RAII pour shell (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

Pour les utilitaires CLI et scripts, `core.shell.signal` (Anneau 5) superpose des gardes RAII suivis par génération au-dessus de `core.sys.signal` :

| Élément | Signature | Comportement |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Détient une génération d’enregistrement de signal ; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)` et `Drop`. Libérer le garde courant restaure la disposition système précédente ; libérer un garde remplacé laisse le gestionnaire plus récent actif. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installe un gestionnaire de processus sans capture (alias pour `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Installe un gestionnaire pour `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Installe un gestionnaire pour `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Installe `handler` pour `Signal.Int`, `Signal.Term` et `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Installe `handler` via `SignalGuard` pendant la durée de `body()`, puis libère le garde (panique si l’installation échoue). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `with_trap` spécialisé pour `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Ignore `sig` pendant `body()` et restaure `SIG_DFL` ensuite. |

---

## Limitations actuelles et statut {#current-limitations-and-status}

:::warning{title="Gestionnaires capturants en environnement autonome Linux AArch64"}
Un binaire natif autonome Linux AArch64 qui installe un gestionnaire `SignalRegistration` capturant échoue actuellement à l’édition de liens parce que ses chemins d’allocation de fermeture et d’exception référencent des symboles de mémoire, d’E/S et de stockage local de thread POSIX. Les gestionnaires sans capture et les compilations avec système hôte ne sont pas affectés.
:::

- **Couverture Windows :** `Signal.to_raw` et `Signal.from_raw` mappent `Int`, `Term` et `Abort` sous Windows, mais `core.signal` et les API de rappels/dispositions de `core.sys.signal` ne disposent de backends que sous Linux et macOS (`SignalError.Unsupported` sur les autres cibles).
- **Possession exclusive de la disposition :** un seul observateur noyau (le registre global de `core.signal`, `on_signal` ou un `SignalRegistration`) peut réserver la disposition système d’un signal donné à un instant T.

| Module | Statut | Suite de tests |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## Voir aussi {#see-also}

- **[`core.sys`](/fr/docs/stdlib/sys)** — couches d’appels système de plateforme, `OSError` et détails internes de `SignalWatch`.
- **[`core.async`](/fr/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken` et temporisateurs.
- **[`core.shell`](/fr/docs/stdlib/shell)** — assistants de scripts et `core.shell.signal`.
- **[`core.sync`](/fr/docs/stdlib/sync)** — primitives atomiques soutenant `SignalFlag` et `DeliveryEpoch`.
- **[`core.runtime`](/fr/docs/stdlib/runtime)** — pool de travailleurs pilotant les rappels automatiques de signaux.
