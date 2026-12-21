---
title: signal
description: S’abonner aux signaux de processus sous Linux et macOS
status: partial
locale: "fr"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/fr/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

Sous Linux et macOS, utilisez `core.signal` pour attendre un signal de processus ou maintenir un abonnement ouvert sur plusieurs distributions. Les noms de signaux proviennent de `core.sys.signal.Signal`.

## Attendre un signal {#wait-for-one-signal}

| Fonction | Résultat en cas de succès |
| --- | --- |
| `ctrl_c()` | `()` après `Signal.Int` |
| `terminate()` | `()` après `Signal.Term` |
| `hup()` | `()` après `Signal.Hup` |
| `shutdown_signals()` | Le premier signal observé parmi `Signal.Int`, `Signal.Term` ou `Signal.Hup` |
| `wait_for(signals)` | Un signal issu de la tranche fournie |

Chaque fonction est asynchrone et renvoie un `Result` avec le type d’erreur `SignalStreamError` (`Result<(), SignalStreamError>` pour `ctrl_c`, `terminate` et `hup` ; `Result<Signal, SignalStreamError>` pour `shutdown_signals` et `wait_for`). `wait_for` renvoie `SignalStreamError.EmptySubscription` pour une tranche vide.

## Maintenir un abonnement ouvert {#keep-a-subscription-open}

`signal_stream(signals)` enregistre les signaux demandés et renvoie `Result<SignalStream, SignalStreamError>`. Une application en terminal peut s’abonner une seule fois aux changements de taille de fenêtre et conserver le flux aux côtés de ses autres entrées.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` renvoie `Result.Ok(Maybe.Some(signal))` lorsqu’une notification est en attente ou `Result.Ok(Maybe.None)` lorsqu’il n’y en a aucune. Elle acquiert le verrou du registre et revient sans attendre de distribution.
- `stream.next().await` renvoie `Maybe.Some(Result.Ok(signal))` lors d’une distribution et `Maybe.Some(Result.Err(error))` en cas d’échec d’interrogation. Un flux vide renvoie `Maybe.None` immédiatement. Un flux actif réinterroge après une pause asynchrone de 20 ms lorsque rien n’est en attente.
- `SignalStream` implémente `AsyncIterator` avec le type d’élément `Result<Signal, SignalStreamError>`.

Chaque abonnement démarre à l’état de distribution courant. Deux abonnements qui se chevauchent peuvent tous deux observer une distribution ultérieure, et l’interrogation de l’un laisse la notification de l’autre disponible. Répéter un signal en entrée crée un seul abonnement à ce signal. Plusieurs distributions peuvent fusionner en une seule notification.

## Enregistrement et erreurs {#registration-and-errors}

Le processus conserve chaque surveillance noyau pendant toute sa durée de vie, y compris après la destruction des flux individuels. Coordonnez toute modification directe de la disposition du même signal avec ce propriétaire. Si l’enregistrement d’un ensemble échoue en cours de route, les enregistrements déjà réussis restent la propriété du processus.

`SignalStreamError.Uncatchable(signal)` identifie `Signal.Kill` ou `Signal.Stop`. `SignalStreamError.OperatingSystem(signal, error)` préserve une erreur de plateforme issue de l’enregistrement ou de l’interrogation de la surveillance. `SignalStreamError.Poisoned` signale un verrou de registre empoisonné. `SignalStreamError.SequenceExhausted(signal)` signale l’épuisement de la séquence de notifications pour ce signal.

## Rappels automatiques {#automatic-callbacks}

Sous macOS et Linux, `core.sys.signal.on_signal(signal, handler)` enregistre une fonction synchrone `fn()` sans captures. Un travailleur d’exécution reçoit les notifications du système d’exploitation et invoque le rappel courant. Le processus peut recevoir plusieurs instances d’un signal avant que le travailleur ne s’exécute. Le rappel s’exécute une fois pour ce lot. Un enregistrement ultérieur remplace le rappel pour les distributions futures.

`raise_signal` peut revenir avant que le travailleur n’invoque le rappel. Un appelant qui doit observer l’achèvement peut attendre un compteur atomique ou un `core.sys.signal.SignalFlag` (`set()`, `clear()`, `take()`, `is_set()`) mis à jour par le gestionnaire.

`core.shell.signal.SignalGuard.install(signal, handler)` associe le rappel à une garde. Libérer la garde courante restaure la disposition précédente du système d’exploitation. Libérer une garde plus ancienne laisse son remplacement actif. Un rappel qui capture des données renvoie `SignalError.RequiresOwnedRegistration(signal)` depuis `on_signal`. Utilisez un enregistrement à portée limitée pour contrôler où et quand un tel rappel s’exécute.

## Distribution de rappels à portée limitée {#scoped-callback-delivery}

Sous macOS et Linux, `core.sys.signal.SignalRegistration.install(signal, handler)` acquiert une surveillance et stocke une fonction synchrone `fn()` dans un enregistrement `affine`. Le gestionnaire peut capturer des données qui restent valides pendant la durée de l’enregistrement. Appelez `dispatch_pending()` sur le thread qui doit exécuter le gestionnaire. Elle renvoie `Result.Ok(true)` après un rappel pour un lot non vide de signaux, ou `Result.Ok(false)` lorsque la surveillance est silencieuse.

`registration.replace(handler)` renvoie l’enregistrement avec son nouveau rappel. Le nouveau rappel reçoit toute notification en attente. `close()` (ou la destruction de l’enregistrement) restaure la disposition précédente. Un enregistrement à portée limitée empêche d’autres surveillances ainsi que les opérations brutes `ignore_signal` et `reset_signal` de modifier sa disposition. En l’absence de surveillance active, `ignore_signal` installe l’action d’ignorance du système d’exploitation et `reset_signal` rétablit son action par défaut. Toutes deux rejettent `Signal.Kill` et `Signal.Stop`.

Une application native autonome sous Linux AArch64 qui installe un gestionnaire avec capture s’arrête actuellement à l’édition de liens. Ses chemins d’allocation et d’exception référencent des fonctions de mémoire et d’E/S ainsi que l’API de stockage local de thread POSIX.
