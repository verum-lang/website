---
sidebar_position: 5
title: concurrency
description: "Processus du π-calcul et types de session — fondements formels de la concurrence."
status: regression-only
locale: "fr"
canonicalId: "stdlib/concurrency"
canonicalSha256: "2f753be395ade1f7"
slug: "/fr/docs/stdlib/concurrency"
---

# `core.concurrency` — Algèbre de processus et types de session {#core-concurrency-process-algebra-session-types}

Modèles formels pour le calcul concurrent : le **π-calcul** (pour la
sémantique des processus) et les **types de session** (pour les descriptions
formelles de protocoles). Utilisés en interne par le compilateur pour les
analyses d'absence d'interblocage et par le code utilisateur qui raisonne sur
les protocoles au niveau des types.

| Fichier | Contenu |
|---|---|
| `process.vr` | `Process` (π-calcul), `substitute` |
| `session.vr` | `Protocol` (types de session), `dual`, `compatible` |

Pour la concurrence à l'exécution (threads, tâches, canaux), voir
[`async`](/fr/docs/stdlib/async) et [`sync`](/fr/docs/stdlib/sync).

---

## π-calcul — `process.vr` {#π-calculus-process-vr}

### Algèbre de termes `Process` {#process-term-algebra}

```verum
type Process is
    | Zero                                                               // 0 — processus inerte
    | Par      { left: Heap<Process>, right: Heap<Process> }             // P | Q   — parallèle
    | Restrict { name: Text, body: Heap<Process> }                       // (νx) P  — restriction de nom
    | Send     { channel: Text, message: Text, cont: Heap<Process> }     // x⟨y⟩. P — envoi sur x, valeur y
    | Recv     { channel: Text, binder: Text, cont: Heap<Process> }      // x(z). P — réception sur x, lieur z
    | Replicate{ inner: Heap<Process> };                                 // !P      — réplication infinie
```

### Constructeurs intelligents {#smart-constructors}

```verum
proc_zero() -> Process
proc_par(p: Process, q: Process) -> Process
proc_restrict(name: Text, body: Process) -> Process
proc_send(channel: Text, message: Text, cont: Process) -> Process
proc_recv(channel: Text, binder: Text, cont: Process) -> Process
proc_replicate(inner: Process) -> Process
```

### Substitution {#substitution}

```verum
substitute(p: Process, from: Text, to: Text) -> Process   // évitant la capture
```

### Règle COMM {#comm-rule}

La réduction caractéristique du π-calcul :

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Se traduit directement : `proc_par(proc_send("x", "y", P), proc_recv("x", "z", Q))`
se réduit en `proc_par(P, substitute(Q, "z", "y"))` lorsque les noms de canaux correspondent.

---

## Types de session — `session.vr` {#session-types-session-vr}

Décrivent les protocoles de communication au niveau des types. Un type de
session est un « contrat » qu'un canal s'engage à respecter.

### `Protocol` {#protocol}

```verum
type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }       // !T. Rest — envoyer T, puis Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }       // ?T. Rest — recevoir T, puis Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — offrir un choix
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — faire un choix
    | End;                                                  // fin du protocole
```

### Constructeurs intelligents {#smart-constructors-1}

```verum
send(payload: Text, rest: Protocol) -> Protocol
recv(payload: Text, rest: Protocol) -> Protocol
offer(left: Protocol, right: Protocol) -> Protocol
select(left: Protocol, right: Protocol) -> Protocol
end() -> Protocol
```

### Dualité et compatibilité {#duality-and-compatibility}

```verum
dual(p: Protocol) -> Protocol
    // send ↔ recv, offer ↔ select, end ↔ end
compatible(a: Protocol, b: Protocol) -> Bool
    // compatible ssi b == dual(a)
protocols_equal(a: Protocol, b: Protocol) -> Bool
```

### Exemple — protocole de connexion puis requête {#example-login-then-query-protocol}

```verum
// Vue du client
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // branche de succès
                 recv("ErrorCode", end())));       // branche d'échec

// La vue du serveur doit être exactement dual(client) :
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Le compilateur utilise les types de session dans le module
`verum_types.session_types` pour vérifier le typage de l'utilisation des
canaux dans le code `async` — détectant les interblocages, les poignées de
main oubliées et les violations de protocole à la compilation.

---

## Pourquoi les modèles formels vivent ici {#why-formal-models-live-here}

Le π-calcul et les types de session sont des **fondements sémantiques**, et
non des primitives d'exécution. Ils sont exposés sous forme de types de
données Verum afin que vous puissiez :

- **Modéliser** des systèmes concurrents de manière symbolique avant de les implémenter.
- **Vérifier** qu'une implémentation concrète raffine sa spécification.
- **Traduire** entre des systèmes utilisant différents calculs de concurrence
  (CSP ↔ π-calcul ↔ acteurs).
- **Prouver des propriétés** (absence d'interblocage, aucune utilisation de canal
  après fermeture, progression) à l'aide de l'algèbre de termes et des tactiques
  standard de bisimulation.

Le propre module `verum_types.session_types` du compilateur utilise ces données
pour **vérifier le typage de l'utilisation des canaux** dans le code `async` —
les interblocages, les poignées de main oubliées et les violations de protocole
sont détectés à la compilation lorsque le programmeur déclare le protocole d'un
canal.

## Motifs courants {#common-patterns}

### Un protocole client-serveur avec récursion {#a-client-server-protocol-with-recursion}

```verum
// Serveur d'écho : recevoir Int, renvoyer Int, boucler.
fn echo_protocol() -> Protocol {
    let rec = Protocol.Recv { payload: "Int", rest: Heap.new(/* suite */) };
    // Sans véritable primitive de récursion, représenter le nombre de répétitions
    // comme une réplication ou comme un préfixe fini déplié.
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Branchement : « réussir ou échouer » {#branching-either-succeed-or-fail}

```verum
// Le client envoie les identifiants, puis le serveur offre :
//   - succès : envoyer UserData, terminer
//   - échec : envoyer ErrorCode, terminer
let client = send("Credentials",
    offer(
        recv("UserData", end()),
        recv("ErrorCode", end()),
    ));
let server = dual(&client);
assert(compatible(&client, &server));
```

`offer` contre `select` :

- **`offer(a, b)`** — « l'autre partie choisit ; je gère l'un ou l'autre »
  (choix externe).
- **`select(a, b)`** — « je choisis ; l'autre partie gère celui que je retiens »
  (choix interne).

`dual` échange `offer` ↔ `select` pour correspondre à l'inversion de direction.

### Vérification de la linéarité {#linearity-checking}

Les types de session encodent la **linéarité** — chaque poignée de canal ne
peut être utilisée qu'une seule fois avant d'être consommée. Le vérificateur
garantit :

- Aucun canal n'est utilisé après `end`.
- Aucun canal n'est laissé inutilisé (sauf les protocoles `End`).
- Aucun double envoi ni double réception sur une même poignée.

## Interaction avec l'environnement d'exécution {#interaction-with-the-runtime}

À l'exécution, le code typé par session est compilé en opérations de canal
ordinaires — `send`, `recv`, filtrage par motif sur les étiquettes `Select`/`Offer`.
Le type de session est **effacé** ; il ne reste qu'un protocole de canal typé
direct, sans aucun surcoût au-delà d'une paire ordinaire (`Sender<T>`, `Receiver<T>`).

Voir [`stdlib/async`](/fr/docs/stdlib/async) pour la couche d'exécution, et
[cookbook/channels](/fr/docs/cookbook/channels) pour l'usage quotidien.

## Formes étendues {#extended-forms}

### Réductions du π-calcul {#π-calculus-reductions}

La règle COMM est la seule réduction structurelle ; des congruences l'étendent :

```
P | 0 ≡ P                                (identité)
P | Q ≡ Q | P                            (commutativité)
(P | Q) | R ≡ P | (Q | R)                (associativité)
(νx)(P | Q) ≡ (νx)P | Q       si x ∉ fv(Q) (extrusion de portée)
(νx)(νy)P ≡ (νy)(νx)P                    (la restriction commute)
!P ≡ P | !P                              (la réplication se déplie)
```

Ces congruences sont définitionnelles. Le module fournit l'algèbre de termes
et `substitute` évitant la capture ; il ne fournit ni réducteur ni oracle de
congruence. Construisez ces opérations à partir de `substitute` et du filtrage
par motif sur `Process`.

### Types de session multiparti {#multi-party-session-types}

La dualité à une seule partie suffit pour les protocoles à 2 parties ; pour les
protocoles à N parties, utilisez des **types globaux** — ceux-ci se projettent
dans le type local de chaque rôle. Le modèle actuel de Verum ne prend en charge
que les types de session binaires ; les extensions multiparti sont expérimentales
(voir `vcs/specs/L3-extended/multi_party/`).

## Références croisées {#cross-references}

- **[async](/fr/docs/stdlib/async)** — l'implémentation d'exécution des canaux
  (`Sender`/`Receiver`).
- **[sync](/fr/docs/stdlib/sync)** — primitives de synchronisation de plus bas niveau.
- **[logic](/fr/docs/stdlib/logic)** — logique linéaire, la métathéorie qui
  sous-tend les types de session (les types de session sont des propositions de
  logique linéaire selon une correspondance de type Curry–Howard).
- **[control](/fr/docs/stdlib/control)** — continuations délimitées ; peuvent
  servir à encoder des protocoles de session.
- **[cookbook/channels](/fr/docs/cookbook/channels)** — utilisation quotidienne
  des canaux.
- **[language/async-concurrency](/fr/docs/language/async-concurrency)** —
  surface d'exécution.
