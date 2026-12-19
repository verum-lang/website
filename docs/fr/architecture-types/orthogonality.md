---
sidebar_position: 10
title: "Trois axes orthogonaux — Capacité, Propriété, Contexte"
description: "Pourquoi Verum maintient trois dimensions indépendantes de suivi statique, ce que chacune suit, et pourquoi les fusionner est une erreur de catégorie."
slug: "/fr/docs/architecture-types/orthogonality"
locale: "fr"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "4ae8917a2aee52c0"
---

# Trois axes orthogonaux — Capacité, Propriété, Contexte {#three-orthogonal-axes-capability-property-context}

Une mauvaise lecture fréquente de Verum consiste à penser : *« les
capacités, les propriétés et le système de contextes décrivent tous ce que
fait une fonction — n’est-ce pas la même chose sous trois syntaxes ? »*
Ce n’est pas le cas. Les trois sont **orthogonaux** : chacun suit un
aspect différent, s’exécute à une phase différente, a un coût différent et
échoue pour une raison différente. Les confondre est une erreur de catégorie
qui laisse les bases de code sous-spécifiées de façon subtile.

Cette page explique, exemples à l’appui, pourquoi Verum maintient ces trois
axes distincts, comment ils coopèrent, et quelle classe de bogues chacun
détecte que les autres ne peuvent pas intercepter.

## 1. Les trois axes — vue d’ensemble {#1-the-three-axes-at-a-glance}

| Axe | Où il vit | Ce qu’il suit | Phase | Coût | Mode d’échec |
|-----|------------|---------------|-------|------|--------------|
| **Capacité** | `@arch_module(exposes: [...], requires: [...])` | Ce que le cog est *autorisé* à faire | compilation architecturale | 0 ns | `AP-001 CapabilityEscalation` — le corps requiert X au-delà de sa contrainte d’exigence explicite |
| **Propriété** | `PropertySet` porté sur les types de fonctions | Ce que le *corps* de la fonction fait réellement | compilation, typage des fonctions | 0 ns | Incompatibilité du système de propriétés — une fonction `{Pure}` appelle une fonction `{IO}` |
| **Contexte** | clause `using [Database, Logger]` sur `fn` | Quels fournisseurs l’exécution doit injecter *maintenant* | compilation (signature DI) ; exécution (recherche) | ~5–30 ns | `unresolved_provider` — le site d’appel ne comporte pas de bloc `provide` |

Trois axes, trois phases, trois surfaces d’échec — choisis parce qu’ils
correspondent à trois *questions d’ingénierie* distinctes qu’un relecteur
pose à une fonction :

- *« Est-ce autorisé dans cette partie du système ? »* — capacité.
- *« Que calcule réellement cette fonction ? »* — propriété.
- *« De quoi cette fonction a-t-elle besoin au moment de l’appel ? »* —
  contexte.

Un mécanisme unique ne peut pas répondre aux trois sans perdre en précision
sur au moins deux d’entre elles.

## 2. Démonstration de l’orthogonalité {#2-the-orthogonality-demonstrated}

Considérons quatre fonctions, portant chacune des combinaisons différentes
des trois axes :

### 2.1 Arithmétique pure — aucun des trois {#2-1-pure-arithmetic-none-of-the-three}

```verum
fn square(x: Int) -> Int { x * x }
```

- **Capacité :** aucune — calcul pur.
- **Propriété :** `{Pure}` — aucun effet de bord.
- **Contexte :** aucun — aucun fournisseur requis.

La fonction la plus simple possible. Les trois axes sont à zéro. Le
vérificateur de types confirme chacun séparément ; aucun n’est impliqué
par les autres.

### 2.2 Journalisation — propriété + contexte, sans capacité {#2-2-logging-property-context-no-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capacité :** le *cog* doit déclarer
  `Capability.Read(ResourceTag.Logger)` dans son `requires`. La fonction
  elle-même n’introduit pas de nouvelle capacité.
- **Propriété :** `{IO}` — le corps effectue des entrées-sorties via Logger.
- **Contexte :** `using [Logger]` — le moteur d’exécution doit injecter un
  fournisseur Logger.

Une fonction qui *utilise* un contexte *requiert* implicitement la capacité
correspondante au niveau du cog. Une fonction qui possède une propriété ne
requiert pas nécessairement un contexte (par ex., `{IO}` provoqué par des
appels système directs sur fichier sans aucun fournisseur de contexte).

### 2.3 Écriture directe de fichier — capacité + propriété, sans contexte {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capacité :** le cog doit exposer
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Propriété :** `{IO, Fallible}` — le corps effectue des entrées-sorties
  sur fichier susceptibles d’échouer.
- **Contexte :** aucun — `write_bytes` est une fonction libre dans
  `core.io.file`, et non une capacité tirée d’un fournisseur.

Capacités et propriétés évoluent ici de concert, mais pas les contextes.
La fonction atteint le fichier à travers une couche sans état qui aboutit
à un appel système ; le contexte d’exécution est vide.

### 2.4 Le triplet complet — gRPC sortant + DI + propriété {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user);
    Tracer.end_span(span);
    result
}
```

- **Capacité :** le cog expose
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`
  (FraudClient communique en gRPC sortant) et requiert
  `Capability.Read(ResourceTag.Logger)` ainsi que `Read(Tracer)`.
- **Propriété :** `{Async, Fallible, IO}`.
- **Contexte :** `using [FraudClient, Logger, Tracer]`.

Les trois axes sont non triviaux. Chacun intercepte une classe de bogues
différente :

- *Capacité* intercepterait : le cog affirme ne *pas* communiquer en gRPC
  sortant, mais le corps appelle FraudClient — `AP-001`.
- *Propriété* intercepterait : un appelant déclaré `{Pure}` invoque
  `fetch_score` — erreur du système de propriétés.
- *Contexte* intercepterait : le site d’appel ne fournit pas (`provide`) de
  FraudClient — erreur d’injection de dépendances à l’exécution.

Supprimer l’un quelconque des trois axes laisserait silencieusement passer
l’une de ces classes de bogues.

## 3. Pourquoi ne pas les unifier ? {#3-why-not-unify-them}

Un réflexe naturel de conception consiste à dire « cela semble redondant ;
fusionnons les trois en un seul mécanisme ». Les raisons qui s’y opposent :

### 3.1 Niveaux d’abstraction différents {#3-1-different-abstraction-levels}

- **Capacité** vit au niveau du *cog* — un fait architectural statique
  concernant l’unité de compilation.
- **Propriété** vit au niveau de la *fonction* — un fait statique
  concernant le corps d’une fonction particulière.
- **Contexte** vit au niveau de l’*appel* — une dépendance dynamique
  résolue par appel.

Chacun prend son sens à une portée différente. Un axe unique à l’une de
ces portées fait perdre de l’information aux autres.

### 3.2 Publics différents {#3-2-different-audiences}

- La capacité s’adresse à l’**architecte / auditeur** : « que peut faire
  ce cog ? »
- La propriété s’adresse à l’**appelant** : « à quoi dois-je m’attendre
  lorsque j’invoque ceci ? »
- Le contexte s’adresse au **moteur d’exécution / opérateur** : « quels
  fournisseurs dois-je raccorder ? »

Un mécanisme unifié obligerait chaque public à trier des informations
destinées aux autres.

### 3.3 Profils de coût différents {#3-3-different-cost-profiles}

- Les vérifications de capacité et de propriété ont lieu purement à la
  compilation ; coût nul.
- La résolution de contexte s’effectue à l’exécution — la recherche de
  fournisseur coûte ~5–30 ns par appel.

Promouvoir le contexte au niveau architectural (capacité) fait perdre sa
résolution dynamique ; rétrograder la capacité à l’exécution fait perdre son
application à la compilation. L’asymétrie de coût impose la séparation.

### 3.4 Modes de reprise sur erreur différents {#3-4-different-failure-recoveries}

- Une défaillance de capacité est une erreur *architecturale* — le code
  ne passe pas la revue et ne compile pas.
- Une incompatibilité de propriété est une erreur de *typage* — les
  attentes de l’appelant sont erronées.
- Un échec de résolution de contexte est une erreur de *déploiement* — le
  binaire est correct mais l’environnement d’exécution est mal configuré.

Chaque catégorie d’erreur exige une discipline de remédiation distincte.

## 4. Comment ils coopèrent — la chaîne d’implication {#4-how-they-cooperate-the-implication-chain}

Les trois axes sont indépendants dans l’échec, mais liés dans la
suffisance :

```text
context     →  capability   :  using [Database] implique que le cog requiert Read(Database)
property    →  capability   :  la propriété {IO} du corps implique que le cog touche une ressource I/O
capability  ↛  property     :  exposer une capacité n’implique PAS que le corps l’utilise
property    ↛  context      :  {IO} dans le corps n’implique PAS des E/S pilotées par contexte
```

Le compilateur exploite ces implications :

- Une fonction déclarée `using [Database]` contribue automatiquement à la
  liste `requires` effective de son cog. Si la liste `requires` *déclarée*
  du cog omet `Read(Database)`, un indice (*hint*) est émis.
- Une fonction dont le corps possède la propriété `{Network}` (détectée
  par le vérificateur de types de propriétés) contribue automatiquement au
  champ `exposes` du cog si l’opération réseau est sortante.

Les implications sont conservatives — la sur-déclaration est permise,
la sous-déclaration constitue l’erreur.


## 5. La séparation compilation / exécution {#5-the-compile-time-runtime-split}

Le travail à la compilation se déroule en trois phases séquentielles :

```text
   ┌──────────────────────────────────────────────────┐
   │  Phase 1 : vérification des types de valeurs     │
   │  (Hindley-Milner + types de raffinement)         │
   │                                                  │
   │  → vérifie les incompatibilités de propriétés    │
   │  → vérifie les signatures de résolution contexte │
   └────────────────────────┬─────────────────────────┘
                            │
                            ▼
   ┌──────────────────────────────────────────────────┐
   │  Phase 2 : vérification architecturale ATS-V     │
   │  (Shape par rapport au corps)                    │
   │                                                  │
   │  → vérifie la discipline des capacités           │
   │  → vérifie la préservation des frontières        │
   │  → vérifie l’ordonnancement du cycle de vie      │
   └────────────────────────┬─────────────────────────┘
                            │
                            ▼
   ┌──────────────────────────────────────────────────┐
   │  Phase 3 : catalogue d’anti-patrons              │
   │  (32 vérifications codifiées RFC)                │
   │                                                  │
   │  → AP-001 .. AP-032                              │
   └──────────────────────────────────────────────────┘
```

La phase 1 et la phase 2 sont indépendantes — la vérification des
propriétés et des contextes ne consulte pas la vérification
architecturale, et réciproquement. La phase 3 consomme les sorties des deux.

À l’exécution, *seule* l’injection de dépendances du système de contextes
persiste. Les capacités et les propriétés sont effacées ; elles n’existent
qu’à la compilation.

## 6. Surfaces de diagnostic concrètes {#6-concrete-diagnostic-surfaces}

Chaque axe dispose de sa propre famille de diagnostics, avec des codes
d’erreur stables et des URL de renvoi.

### 6.1 Diagnostics de capacité — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error[ATS-V-AP-001]: capability escalation
  --> src/payment.vr:42:5
   |
42 |     net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                     does not expose Network capability.
   |
note: cog `payment.settlement` declares
        @arch_module(exposes: [Capability.Read(Database("ledger"))])
note: this body requires Capability.Network(Tcp, Outbound)
help: add `Capability.Network(Tcp, Outbound)` to `exposes`,
      or move the network call into a child cog whose Shape
      encapsulates the capability.
```

### 6.2 Diagnostics de propriété — `VERUM-TYPE-PROP-NNN` {#6-2-property-diagnostics-verum-type-prop-nnn}

```text
error[VERUM-TYPE-PROP-002]: property mismatch
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ this expression has
   |                                 properties {Async, IO},
   |                                 but `pure_calc` requires
   |                                 properties {Pure}.
```

### 6.3 Diagnostics de contexte — `VERUM-CTX-NNN` {#6-3-context-diagnostics-verum-ctx-nnn}

```text
error[VERUM-CTX-003]: unresolved provider
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider.
   |
help: add a `provide { FraudClient = …; }` block at the
      enclosing scope, or wire FraudClient into the
      application's root context.
```

Les trois familles de diagnostics sont stables d’une version à l’autre et
sont indexées dans [Référence → registre des diagnostics](/fr/docs/reference/glossary).

## 7. Exemple commenté — le même code, trois perspectives {#7-worked-example-the-same-code-three-perspectives}

Une même fonction vue depuis chaque axe :

```verum
@arch_module(
    exposes:  [Capability.Network(Grpc, Outbound),
               Capability.Read(ResourceTag.Database("users"))],
    requires: [Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Clock)],
)
module payment.score;

public fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Clock]
{
    let now = Clock.now();
    Logger.info(f"scoring user {uid} at {now}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw)
}
```

La même fonction sous chaque angle :

| Angle | Ce qu’il nous apprend |
|-------|-----------------------|
| **Architecte** (axe capacité) | Ce cog communique en gRPC sortant et lit la base de données `users`. Il a besoin d’un Logger et d’une Clock provenant du système environnant. |
| **Appelant** (axe propriété) | Cette fonction est `{Async, Fallible, IO}` — elle peut suspendre, échouer et effectuer des E/S. |
| **Opérateur** (axe contexte) | À l’exécution, le site d’appel doit fournir (`provide`) un FraudClient, un Logger et une Clock. |

Trois publics, trois spécifications indépendantes, toutes portées par le
même code. Aucune des trois n’est dérivable des autres sans perte
d’information.

## 8. L’orthogonalité en pratique — choisir le bon axe {#8-the-orthogonality-applied-choosing-the-right-axis}

Un guide pour les relecteurs de code :

- *« Ce cog ne doit jamais écrire sur le disque. »* → Contrainte de
  **Capacité**. À exprimer via `@arch_module(exposes: [...])` en
  s’appuyant sur AP-001 pour la faire respecter.
- *« Cette fonction ne doit pas bloquer. »* → Contrainte de
  **Propriété**. À exprimer via le `PropertySet` de la fonction (par ex.,
  rejeter `{IO}` dans une boucle critique).
- *« Cet appel a besoin d’un journaliseur maintenant. »* → Contrainte de
  **Contexte**. À exprimer via `using [Logger]` sur la fonction.

Choisissez l’axe qui correspond au niveau de granularité. Une contrainte
de capacité s’applique à *tout* le code du cog ; une contrainte de
propriété s’applique à *une* fonction ; une contrainte de contexte
s’applique à *un* appel.

## 9. Confusions fréquentes levées {#9-common-confusions-resolved}

### « `using [Logger]` n’est-il pas déjà une capacité ? » {#isn-t-using-logger-already-a-capability}

Non. `using [Logger]` est une *liaison d’injection de dépendances à
l’exécution* — la valeur du journaliseur doit être disponible au site
d’appel. La capacité correspondante est
`Capability.Read(ResourceTag.Logger)`, qui est une permission
architecturale. La fonction `using [Logger]` *implique* que le cog doit
requérir la capacité (le compilateur l’impose), mais les deux vivent à
des couches différentes.

### « N’est-ce pas exactement ce que sont les effets algébriques ? » {#aren-t-algebraic-effects-exactly-this}

Verum ne possède *pas* d’effets algébriques au sens de Koka. Le système
de propriétés est un suivi d’effets *non algébrique* — il étiquette les
types de fonctions avec un `PropertySet`, mais ne fournit aucune
machinerie de gestionnaires (*handlers*). Le système de contextes n’est
*pas* du tout un système d’effets — c’est de l’injection de dépendances
avec typage par capacités. Confondre « propriétés » et « effets » est une
erreur de catégorie propre à Verum.

### « Pourquoi ne pas placer les capacités sur les fonctions plutôt que sur les cogs ? » {#why-not-put-capabilities-on-functions-instead-of-cogs}

Les capacités par fonction existent en tant que vue inférée (le système
de propriétés suit ce que fait le corps d’une fonction). La capacité
*déclarée* vit au niveau du cog parce que la revue architecturale est à
la granularité du cog — les auditeurs s’intéressent aux *modules*, pas
aux *fonctions*. Une déclaration de capacités par fonction multiplierait
la charge d’annotation par 100 sans ajouter de précision.

## 10. Références croisées {#10-cross-references}

- [Primitive Capability](./primitives/capability.md) — le type de
  permission architecturale.
- [Propriétés de type](../language/type-properties.md) — le suivi
  d’effets au niveau fonction.
- [Système de contextes](../language/context-system.md) — le mécanisme
  d’injection de dépendances à l’exécution.
- [Anti-patron AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Anti-patron AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — le même axe détourné à la frontière.
- [Vérification → portes de validité](../verification/soundness-gates.md)
  — la confirmation au niveau audit que les trois axes restent
  indépendants d’une version à l’autre.
