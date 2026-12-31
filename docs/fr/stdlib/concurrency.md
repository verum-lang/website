---
sidebar_position: 5
title: concurrency
description: "Processus du π-calcul et types de session — fondements formels de la concurrence."
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent sur core-tests/concurrency/{process,session}, couvrant les termes du pi-calcul, les noms libres, la substitution évitant la capture, l'alpha-équivalence, Clone/Eq, la dualité de Protocol de session, la compatibilité et l'égalité structurelle. La parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/fr/docs/stdlib/concurrency"
---

# `core.concurrency` — Algèbre de processus et types de session {#core-concurrency-process-algebra-session-types}

Modèles formels pour le calcul concurrent : le **π-calcul** (pour la
sémantique des processus) et les **types de session** (pour les descriptions
structurées de protocoles). Les deux modules constituent le miroir visible par
l'utilisateur des noyaux `verum_types::pi_calculus` et
`verum_types::session_types` du compilateur, en vous donnant des types de
données algébriques pour modéliser des protocoles concurrents et raisonner à
leur sujet directement en Verum.

| Fichier | Contenu |
|---|---|
| `process.vr` | `Process` (π-calcul), constructeurs intelligents, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (types de session), constructeurs intelligents, `dual`, `compatible`, `protocols_equal` |

Pour la concurrence à l'exécution (threads, tâches, canaux), voir
[`async`](/fr/docs/stdlib/async) et [`sync`](/fr/docs/stdlib/sync).

## Choisir un module de concurrence {#choosing-a-concurrency-module}

| Objectif | Module | Ce qu'il fournit |
|---|---|---|
| Lancer des tâches asynchrones, annulation structurée, canaux, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, canaux bornés/non bornés, `select` |
| Verrous de threads OS, atomiques, barrières, primitives sans attente | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Modéliser et comparer des processus concurrents du π-calcul | `core.concurrency.process` | AST `Process`, `free_names`, `substitute` évitant la capture, `alpha_eq` |
| Spécifier et vérifier des protocoles de communication entre deux parties | `core.concurrency.session` | AST `Protocol` de session, `dual`, `compatible`, `protocols_equal` structurel |

## Démarrage rapide {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. L'α-équivalence du π-calcul ignore le nommage des canaux liés
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. La dualité des types de session vérifie la complémentarité des protocoles client/serveur
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-calcul — `process.vr` {#π-calculus-process-vr}

### Algèbre de termes `Process` {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — processus inerte
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — parallèle
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — restriction de nom
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — envoi sur x, valeur y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — réception sur x, lieur z
    | Replicate { inner: Heap<Process> };                                // !P      — réplication infinie
```

`Process` implémente `PartialEq`, `Eq`, `Clone`, `Display` et `Debug`. Notez que
`PartialEq` / `Eq` vérifient l'égalité **structurelle (syntaxique)** :
`(νx) P` et `(νy) P[x:=y]` sont considérés comme inégaux par `==`. Utilisez
`alpha_eq` pour l'α-équivalence.

### Constructeurs intelligents {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Noms libres, substitution et α-équivalence {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // évitant la capture
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // α-équivalence par niveaux de de Bruijn
```

- `free_names` collecte chaque nom de canal, de message ou d'objet qui
  apparaît hors de la portée d'un lieur englobant `Restrict` ou `Recv`.
- `substitute` remplace les occurrences libres de `from` par `to`, en
  α-renommant tout lieur (`Restrict` ou `Recv`) qui capturerait autrement `to`.
- `alpha_eq` compare deux processus à un renommage cohérent près des noms liés
  en parcourant les deux arbres en parallèle à l'aide de niveaux de de Bruijn.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // l'égalité structurelle Eq compare littéralement les noms de lieurs
```

### Règle COMM {#comm-rule}

La réduction caractéristique du π-calcul :

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Se traduit directement : `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`
se réduit en `proc_par(p, substitute(q, "z", "y"))` lorsque les noms de canaux
correspondent.

---

## Types de session — `session.vr` {#session-types-session-vr}

Décrivent les protocoles de communication au niveau des types. Un type de
session est un contrat qu'une extrémité de canal s'engage à respecter.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — envoyer T, puis Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — recevoir T, puis Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — offrir un choix
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — faire un choix
    | End;                                                    // fin du protocole
```

`Protocol` implémente `PartialEq`, `Eq`, `Clone`, `Display` et `Debug`.

### Constructeurs intelligents {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Dualité et compatibilité {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // compatible ssi protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Exemple — protocole de connexion puis requête {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Vue du client
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // branche de succès
                 recv("ErrorCode", end())));       // branche d'échec

// La vue du serveur est dual(client) :
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Le module `verum_types::session_types` du compilateur utilise cette algèbre de
types de session pour analyser les protocoles de canaux — détectant
statiquement les interblocages, les poignées de main oubliées et les
incompatibilités de protocole.

---

## Pourquoi les modèles formels vivent ici {#why-formal-models-live-here}

Le π-calcul et les types de session sont des **fondements sémantiques**, et
non des primitives d'exécution. Ils sont exposés sous forme de types de
données Verum afin que vous puissiez :

- **Modéliser** des systèmes concurrents de manière symbolique avant de les
  implémenter.
- **Vérifier** qu'une implémentation concrète raffine sa spécification.
- **Traduire** entre des systèmes utilisant différents calculs de concurrence
  (CSP ↔ π-calcul ↔ acteurs).
- **Prouver des propriétés** (absence d'interblocage, aucune utilisation de
  canal après fermeture, progression) à l'aide de l'algèbre de termes et des
  techniques standard de bisimulation.

## Motifs courants {#common-patterns}

### Un protocole client-serveur à dépliage fini {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Préfixe fini déplié d'un serveur d'écho : recevoir Int, renvoyer Int, répéter.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Branchement : « réussir ou échouer » {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` contre `select` :

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — « offrir un choix à l'autre partie ; je gère
  celle des deux branches qu'elle retient » (choix externe).
- **`select(a, b)`** (`S₁ & S₂`) — « je choisis la branche ; l'autre partie
  gère celle que je retiens » (choix interne).

`dual` échange `offer` ↔ `select` et `send` ↔ `recv` pour correspondre à
l'inversion de direction, et `dual(dual(p)) == p`.

### Vérification de la linéarité {#linearity-checking}

Les types de session encodent la **linéarité** — chaque poignée de canal est
utilisée exactement une fois par étape avant d'avancer vers le protocole de
continuation :

- Aucun canal n'est utilisé après `End`.
- Aucun canal n'est laissé inutilisé tant qu'il reste des étapes.
- Aucun double envoi ni double réception sur une même poignée d'étape.

## Interaction avec l'environnement d'exécution {#interaction-with-the-runtime}

À l'exécution, le code typé par session est compilé en opérations de canal
ordinaires — `send`, `recv` et filtrage par motif sur les étiquettes
`Select`/`Offer`. Le type de session est **effacé** ; il ne reste qu'un
protocole de canal typé sans aucun surcoût au-delà d'une paire ordinaire
(`Sender<T>`, `Receiver<T>`).

Voir [`stdlib/async`](/fr/docs/stdlib/async) pour la couche d'exécution, et
[cookbook/channels](/fr/docs/cookbook/channels) pour l'usage quotidien.

## Formes étendues {#extended-forms}

### Congruences du π-calcul {#π-calculus-congruences}

La règle COMM est la réduction structurelle centrale ; des congruences
structurelles standard l'étendent :

```
P | 0 ≡ P                                (identité)
P | Q ≡ Q | P                            (commutativité)
(P | Q) | R ≡ P | (Q | R)                (associativité)
(νx)(P | Q) ≡ (νx)P | Q       si x ∉ fv(Q)   (extrusion de portée)
(νx)(νy)P ≡ (νy)(νx)P                    (la restriction commute)
!P ≡ P | !P                              (la réplication se déplie)
```

Ces congruences sont définitionnelles. `core.concurrency.process` fournit
l'algèbre de termes, `free_names`, `substitute` évitant la capture et
`alpha_eq` ; construisez des réducteurs ou des vérificateurs de congruence par
filtrage par motif sur `Process` à partir de ces primitives.

### Types de session binaires et multiparti {#binary-vs-multi-party-session-types}

`core.concurrency.session` modélise les types de session **binaires** (entre
deux parties), où la dualité d'une partie (`dual`) détermine la compatibilité.
Les protocoles multiparti (à N parties) sont traités en projetant une
spécification globale de protocole vers des types de session locaux propres à
chaque rôle.

## Statut {#status}

| Fichier | Statut | Suite de conformité |
|---|---|---|
| `mod.vr` | **partial** | — (réexportations chapeau) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Références croisées {#cross-references}

- **[async](/fr/docs/stdlib/async)** — l'implémentation d'exécution des canaux
  (`Sender`/`Receiver`).
- **[sync](/fr/docs/stdlib/sync)** — primitives de synchronisation de plus bas
  niveau.
- **[logic](/fr/docs/stdlib/logic)** — logique linéaire, la métathéorie qui
  sous-tend les types de session (les types de session correspondent aux
  propositions de logique linéaire selon la correspondance de Curry–Howard).
- **[control](/fr/docs/stdlib/control)** — continuations délimitées ; peuvent
  servir à encoder des protocoles de session.
- **[cookbook/channels](/fr/docs/cookbook/channels)** — utilisation quotidienne
  des canaux.
- **[language/async-concurrency](/fr/docs/language/async-concurrency)** —
  surface d'exécution.
