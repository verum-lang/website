---
sidebar_position: 10
title: "Trois axes orthogonaux — Capacité, Propriété, Contexte"
description: "Pourquoi Verum maintient trois dimensions indépendantes de suivi statique et d’injection de dépendances, ce que chacune suit, et pourquoi les fusionner constitue une erreur de catégorie."
slug: "/fr/docs/architecture-types/orthogonality"
locale: "fr"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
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
|-----|-----------|---------------|-------|------|--------------|
| **Capacité** | `@arch_module(exposes: [...], requires: [...])` | Ce que le cog est *autorisé* à faire | compilation architecturale | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — le corps exerce une capacité au-delà de sa contrainte `requires` explicite |
| **Propriété** | `PropertySet` porté sur les types de fonctions (vérifications `pure fn`) | Ce que le *corps* de la fonction fait réellement | compilation, typage des fonctions | 0 ns | `E503` — une `pure fn` invoque une opération `IO`, `Async`, `Mutates`, `FFI` ou `Spawns` |
| **Contexte** | clause `using [Database, Logger]` sur `fn` | Quels fournisseurs l’exécution doit injecter *maintenant* | compilation (signature DI) ; exécution (recherche) | ~5–30 ns | `E600` / `E613` — `provide` manquant au site d’appel ou contexte non déclaré dans `using [...]` |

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
pure fn square(x: Int) -> Int { x * x }
```

- **Capacité :** aucune — calcul pur.
- **Propriété :** `{Pure}` — aucune E/S, asynchronie, mutation ni lecture/écriture externe.
- **Contexte :** aucun — aucun fournisseur requis.

La fonction la plus simple possible. Les trois axes sont à zéro. Le
vérificateur de types confirme chacun séparément ; aucun n’est impliqué
par les autres.

### 2.2 Journalisation — propriété + contexte, capacité au niveau du cog {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capacité :** le *cog* déclare
  `Capability.Read(ResourceTag.Logger)` (ou la capacité personnalisée canonique écrite `Capability.Custom("logger")` à l’intérieur de `@arch_module(...)`, correspondant à la variante Verum `Capability.CustomCapability("logger")` dans `core.architecture.types.Capability`) dans son `requires` lorsqu’il
  épingle sa surface architecturale de capacités. La fonction elle-même
  n’introduit pas de nouvelle déclaration architecturale.
- **Propriété :** `{IO}` — le corps effectue des entrées-sorties via `Logger`.
- **Contexte :** `using [Logger]` — le moteur d’exécution doit injecter un
  fournisseur `Logger`.

Une fonction qui *utilise* un contexte porte une exigence d’injection de
dépendances à l’exécution, tandis que le cog épingle séparément ses capacités
architecturales. Une fonction qui possède une propriété computationnelle ne
requiert pas nécessairement un contexte (par ex., `{IO}` provoqué par des
opérations directes sur fichier sans aucun fournisseur de contexte).

### 2.3 Écriture directe de fichier — capacité + propriété, sans contexte {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capacité :** l’épingle architecturale du cog prend en compte
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Propriété :** `{IO, Fallible}` — le corps effectue des entrées-sorties
  sur fichier susceptibles d’échouer.
- **Contexte :** aucun — `write_bytes` est une fonction libre dans
  `core.io.file`, et non un fournisseur tiré de `using [...]`.

Capacités et propriétés évoluent ici de concert, mais pas les contextes.
La fonction atteint le fichier à travers une couche de bibliothèque sans
état ; la liste de contextes à l’exécution est vide.

### 2.4 Le triplet complet — gRPC sortant + DI + propriété {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Capacité :** le cog épingle
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` (pour le
  gRPC sortant), `Capability.Read(ResourceTag.Logger)` et
  `Capability.Custom("tracing")` dans `@arch_module(...)` (représentée par `Capability.CustomCapability("tracing")` sur l’énumération Verum `Capability` et enregistrée dans `core.architecture.capability_ontology`).
- **Propriété :** `{Async, Fallible, IO}`.
- **Contexte :** `using [FraudClient, Logger, Tracer]`.

Les trois axes sont non triviaux. Chacun intercepte une classe de bogues
différente :

- *Capacité* intercepte : le cog épingle `requires` sans autoriser le gRPC
  sortant, alors que le corps l’exerce — `ATS-V-AP-001`.
- *Propriété* intercepte : une `pure fn` invoque `fetch_score` — erreur de
  propriété computationnelle (`E503`).
- *Contexte* intercepte : le site d’appel ne fournit pas (`provide`) de
  `FraudClient` — erreur de vérification de contexte (`E600`).

Supprimer l’un quelconque des trois axes laisserait silencieusement passer
l’une de ces classes de bogues.

## 3. Pourquoi ne pas les unifier ? {#3-why-not-unify-them}

Un réflexe naturel de conception consiste à dire « cela semble redondant ;
fusionnons les trois en un seul mécanisme ». Les raisons qui s’y opposent :

### 3.1 Niveaux d’abstraction différents {#3-1-different-abstraction-levels}

- **Capacité** vit au niveau du *cog* — un fait architectural statique
  concernant l’unité de compilation.
- **Propriété** vit au niveau de la *fonction* — un fait statique
  concernant le corps d’une fonction particulière et ses appelés.
- **Contexte** vit au niveau de l’*appel* — une dépendance dynamique
  résolue par appel à travers les portées `provide`.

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
répartition dynamique ; rétrograder la capacité à l’exécution fait perdre son
application à la compilation. L’asymétrie de coût impose la séparation.

### 3.4 Modes de reprise sur erreur différents {#3-4-different-failure-recoveries}

- Une défaillance de capacité est un défaut *architectural* — les appels
  effectifs du cog excèdent son épingle `requires` déclarée.
- Une incompatibilité de propriété est une erreur de *contrat de fonction* —
  une `pure fn` viole sa borne de pureté.
- Un échec de résolution de contexte est une erreur de *câblage* — la portée
  englobante n’a pas fourni (`provide`) la dépendance requise.

Chaque catégorie d’erreur exige une discipline de remédiation distincte.

## 4. Comment ils coopèrent — la chaîne d’implication {#4-how-they-cooperate-the-implication-chain}

Les trois axes sont indépendants dans l’échec, mais liés dans la
suffisance :

```text
context     →  capability   :  using [Database] motive l'épinglage de Read(Database) dans requires
property    →  capability   :  {IO} / Reads(Network) / Writes(FileSystem) du corps reflète les E/S du cog
capability  ↛  property     :  déclarer une capacité n'implique PAS que chaque corps de fonction l'utilise
property    ↛  context      :  {IO} dans le corps n'implique PAS une DI pilotée par contexte
```

Comment le compilateur vérifie la frontière :

- L’inférence de capacités fondée sur les lignes (`phase_ats_v` et
  `verum arch query`) extrait les atomes de capacité des appels primitifs
  reconnus dans les corps de fonctions, les propage transitivement à travers
  les appels résolus et les bornes `@max_shape` des protocoles, et les juge
  par rapport à une épingle `@arch_module(requires: [...])` rédigée.
- `exposes` déclare indépendamment la surface offerte aux cogs pairs lors de
  la composition (`B.requires ⊆ A.exposes`) ; il n’élargit pas ce que le
  corps est autorisé à exercer.
- La sur-déclaration remonte séparément comme `dead_rights` lorsque la
  surface inférée est close ; la sous-déclaration par rapport à une épingle
  `requires` explicite constitue l’erreur d’escalade `AP-001`.

## 5. La séparation compilation / exécution {#5-the-compile-time-runtime-split}

Le travail à la compilation se déroule en phases séquentielles :

```text
   ┌──────────────────────────────────────────────────┐
   │  Phase 1 : vérification des types de valeurs     │
   │  (Hindley-Milner + types de raffinement)         │
   │                                                  │
   │  → vérifie les propriétés computationnelles      │
   │  → vérifie les signatures de contexte (E6xx)     │
   └────────────────────────┬─────────────────────────┘
                            │
                            ▼
   ┌──────────────────────────────────────────────────┐
   │  Phase 2 : vérification architecturale ATS-V     │
   │  (phase_ats_v : Shape + inférence par lignes)    │
   │                                                  │
   │  → vérifie la discipline des capacités           │
   │  → vérifie les épingles de frontière & cycle     │
   │  → vérifie les entrées d'honnêteté des preuves   │
   └────────────────────────┬─────────────────────────┘
                            │
                            ▼
   ┌──────────────────────────────────────────────────┐
   │  Phase 3 : catalogue d'anti-patrons              │
   │  (46 vérifications codifiées RFC)                │
   │                                                  │
   │  → AP-001 .. AP-046                              │
   └──────────────────────────────────────────────────┘
```

La vérification des types de valeurs et la vérification architecturale ATS-V
sont des couches indépendantes ; le catalogue à 46 motifs consomme la `Shape`
analysée, la surface de capacités inférées, le registre inter-cogs et les
entrées d’honnêteté des preuves.

À l’exécution, *seule* l’injection de dépendances du système de contextes
persiste. Les capacités et les propriétés computationnelles sont effacées ;
elles n’existent qu’à la compilation.

## 6. Surfaces de diagnostic concrètes {#6-concrete-diagnostic-surfaces}

Chaque axe dispose de sa propre famille de diagnostics, avec des codes
d’erreur stables :

### 6.1 Diagnostics de capacité — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 Diagnostics de propriétés computationnelles — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 Diagnostics de contexte — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

Voir le [Glossaire](/fr/docs/reference/glossary) et
l’[Aperçu des anti-patrons](./anti-patterns/overview.md) pour la terminologie
canonique et le registre `ATS-V-AP-NNN`.

## 7. Exemple commenté — le même code, trois perspectives {#7-worked-example-the-same-code-three-perspectives}

Une même fonction vue depuis chaque axe :

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

La même fonction sous chaque angle :

| Angle | Ce qu’il nous apprend |
|-------|-----------------------|
| **Architecte** (axe capacité) | L’épingle `requires` de ce cog autorise le gRPC sortant, la lecture de la base de données `users`, la journalisation et la lecture de la configuration `fraud` ; sa surface `exposes` offre la lecture de la base aux pairs. |
| **Appelant** (axe propriété) | Cette fonction porte `{Async, Fallible, IO}` — elle suspend, peut retourner `Err` et effectue des E/S. |
| **Opérateur** (axe contexte) | À l’exécution, le site d’appel doit fournir (`provide`) un `FraudClient`, un `Logger` et un fournisseur `Config`. |

Trois publics, trois spécifications indépendantes, toutes portées par le
même code. Aucune des trois n’est dérivable des autres sans perte
d’information.

## 8. L’orthogonalité en pratique — choisir le bon axe {#8-the-orthogonality-applied-choosing-the-right-axis}

Un guide pour les relecteurs de code :

- *« Ce cog ne doit jamais écrire sur le disque. »* → Contrainte de
  **Capacité**. À exprimer via `@arch_module(requires: [...])` en
  s’appuyant sur `AP-001` (et `verum arch query`) pour la faire respecter.
- *« Cette fonction ne doit pas effectuer d’E/S ni muter l’état de l’appelant. »* →
  Contrainte de **Propriété**. Marquer la fonction `pure fn` afin que le
  compilateur rejette `IO`, `Async`, `Mutates`, `ReadsExternal`,
  `WritesExternal`, `FFI` et `Spawns`.
- *« Cet appel a besoin d’un journaliseur maintenant. »* → Contrainte de
  **Contexte**. À exprimer via `using [Logger]` sur la fonction.

Choisissez l’axe qui correspond au niveau de granularité. Une contrainte
de capacité s’applique à *tout* le code du cog ; une contrainte de
propriété s’applique à *une* fonction ; une contrainte de contexte
s’applique à *un* appel.

## 9. Confusions fréquentes levées {#9-common-confusions-resolved}

### « `using [Logger]` n’est-il pas déjà une capacité ? » {#isn-t-using-logger-already-a-capability}

Non. `using [Logger]` est une *liaison d’injection de dépendances à
l’exécution* — un fournisseur `Logger` doit être fourni via `provide` au site
d’appel. La capacité architecturale correspondante est
`Capability.Read(ResourceTag.Logger)` (ou l’écriture `@arch_module(...)` `Capability.Custom("logger")`, représentée par `Capability.CustomCapability("logger")` dans `core.architecture.types.Capability`), qui est une permission architecturale à la compilation dans `@arch_module(...)`.
Les deux résident à des couches différentes et répondent à des questions
différentes.

### « N’est-ce pas exactement ce que sont les effets algébriques ? » {#aren-t-algebraic-effects-exactly-this}

Verum ne possède *pas* d’effets algébriques. Le système de propriétés
computationnelles suit `PropertySet` (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Divergent`, `Allocates`, `Deallocates`, `ReadsExternal`,
`WritesExternal`, `FFI`, `Spawns`, ainsi que `Reads` / `Writes` / `SpawnsKind`
étiquetés par ressource) à la compilation sans aucune machinerie de
gestionnaires. Le système de contextes est une injection de dépendances dotée
d’une vérification statique des exigences, et non des gestionnaires d’effets
algébriques. Appeler « effets algébriques » les propriétés computationnelles
dénature les deux mécanismes.

### « Pourquoi ne pas placer les capacités sur les fonctions plutôt que sur les cogs ? » {#why-not-put-capabilities-on-functions-instead-of-cogs}

Les lignes de capacités par fonction existent en tant que vue *inférée*
(`verum arch query` émet par fonction `functions[].atoms` ainsi que les
variables de ligne `open_over`, et les jonctions de protocoles bornent les
implémentations via `@max_shape(...)`). L’épingle de capacités *déclarée*
principale vit au niveau du cog parce que la revue architecturale est à la
granularité du cog — les auditeurs inspectent les modules et les jonctions de
composition plutôt que de maintenir des annotations dupliquées sur chaque
assistant privé.

## 10. Références croisées {#10-cross-references}

- [Primitive Capability](./primitives/capability.md) — le type de
  permission architecturale.
- [Fonctions — pureté et propriétés computationnelles](../language/functions.md#purity-and-computational-properties) —
  vérification au niveau fonction de `pure fn` et de `PropertySet`.
- [Système de contextes](../language/context-system.md) — le mécanisme
  d’injection de dépendances à l’exécution (`context`, `provide`, `using`).
- [Architecture ATS-V-2 centrée sur l’inférence](./ats-v2-direction.md) —
  inférence de capacités fondée sur les lignes et `verum arch query`.
- [Anti-patron AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Anti-patron AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — escalade de capacités multi-sauts à travers des chaînes de composition.
- [Vérification → portes de sûreté](../verification/soundness-gates.md)
  — portes de vérification au niveau audit d’une version à l’autre.
