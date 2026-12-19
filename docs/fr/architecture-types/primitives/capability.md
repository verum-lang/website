---
sidebar_position: 2
title: "Capability — possibilité de première classe"
description: "La primitive Capability : toute permission architecturale est une valeur, conservée à travers la composition et orthogonale au système de contextes."
slug: "/fr/docs/architecture-types/primitives/capability"
locale: "fr"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "9e782772b3736f23"
---

# Capability — possibilité de première classe {#capability-first-class-possibility}

Une **capacité** (*capability*) est une permission architecturale de
première classe : une valeur de type `Capability`, déclarée explicitement,
conservée à travers la composition de cogs et vérifiée à la compilation.
Les capacités répondent à la question *« que peut faire ce cog ? »* — et
non *« que ce cog est-il autorisé à faire à l’exécution ? »* (c’est le
rôle du [système de contextes](../../language/context-system.md)) ni
*« quels effets de bord le corps porte-t-il réellement ? »* (c’est le
rôle du [système de propriétés](../../language/type-properties.md)).

L’orthogonalité de ces trois axes est documentée dans [Trois axes
orthogonaux](../orthogonality.md). Cette page se concentre sur la
primitive `Capability` elle-même.

## 1. Le type Capability {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Neuf variantes couvrent l’ensemble de la surface de permissions
architecturales. Chaque variante transporte suffisamment d’informations
pour que les auditeurs puissent distinguer deux capacités de même sorte —
`Read(File("./config"))` est distinct de `Read(File("./users"))`.

Les types de variantes auxiliaires décrivent les *cibles* de chaque
capacité :

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (nom_bibliothèque, symbole)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);          // échéance en temps Unix

public type ExpirationPolicy is
    | AtUnixTime(Int)
    | AfterDuration(Int)       // secondes
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

Les 12 variantes de `NetProtocol` couvrent l’ensemble canonique des
protocoles filaires qu’ATS-V suit au niveau architectural. La famille HTTP
distingue `Http` (HTTP/1.1) de `Http2` et `Http3` parce que les
vérifications du protocole d’audit vis-à-vis de la configuration déployée
diffèrent — `Http2` porte la surface Rapid-Reset CVE-2023-44487, `Http3`
introduit les considérations liées au transport QUIC, et `Http` (1.1)
possède sa propre bande historique de CVE. Les variantes `WebSocket` /
`Mqtt` / `Amqp` couvrent les protocoles bidirectionnels de type file de
messages où la sémantique de direction est `Bidirectional`.

## 2. Les deux emplacements — `exposes` vs `requires` {#2-the-two-slots-exposes-vs-requires}

La `Shape` d’un cog porte deux contraintes rédigées indépendamment :

- **`requires`** borne les capacités dont le composant a besoin. Le
  compilateur compare l’usage inféré dans le corps avec cette contrainte.
  Tout usage reconnu hors d’une exigence explicite constitue une erreur
  `AP-001 CapabilityEscalation`.
- **`exposes`** décrit les capacités offertes aux autres composants en
  vue de la composition. Il n’accorde pas de permissions supplémentaires au
  corps, et la seule inférence d’usage du corps ne vérifie pas cette
  surface offerte.

Un champ omis n’impose aucune contrainte sur cette surface. Une liste vide
explicite la contraint à être vide. Les métadonnées telles que
`foundation` ou `lifecycle` n’impliquent pas `requires: []`. Les
déclarations de capacités n’installent pas de fournisseurs de contexte à
l’exécution ; c’est le rôle de `provide` et `using` dans le [système de
contextes](../../language/context-system.md).

## 3. Conservation des capacités à travers la composition {#3-capability-conservation-across-composition}

La vérification structurelle de composition compare les exigences d’un
consommateur aux capacités exposées par un fournisseur. Cela vérifie les
valeurs architecturales fournies ; cela ne prouve pas à soi seul que
l’implémentation délivre effectivement ces capacités, qu’un fournisseur
d’exécution est installé, ni que le remplacement d’un composant préserve
le comportement et la propriété des ressources.

L’inférence de capacités du compilateur propage séparément les faits à
travers les appels résolus. Rendre un assistant privé ne supprime pas les
capacités qu’il requiert. Les appels non résolus et les lignes ouvertes
restent visibles dans la requête, et leur absence ne peut pas être
inférée à partir d’un graphe incomplet. Une assertion solide de
correspondance avec l’implémentation nécessite également des preuves pour
le code sélectionné, la configuration et le contrat de frontière.

## 4. Constructeurs ergonomiques {#4-ergonomic-constructors}

La plupart des cogs de production assemblent leurs listes `exposes` /
`requires` à la main, et écrire de façon répétée
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` est assez
verbeux pour brouiller l’intention. La bibliothèque standard fournit un
ensemble de **fonctions de construction ergonomiques** dans
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
qui produisent directement les valeurs `Capability` canoniques. Il s’agit
de sucre syntaxique — les constructeurs de variantes canoniques ci-dessus
restent disponibles pour la construction programmatique et le filtrage
par motif.

### 4.1 Constructeurs de capacités réseau {#4-1-network-capability-builders}

| Constructeur | Forme canonique équivalente | Usage |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 entrant (clients historiques) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 entrant (navigateurs + CLI modernes) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 entrant (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | HTTP sortant (toute version, abstrait) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | Serveur gRPC |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | Serveur WebSocket |

### 4.2 Constructeurs de capacités de persistance {#4-2-persistence-capability-builders}

| Constructeur | Forme canonique équivalente | Usage |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | Connexion SQL (par ex. `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | URI de système de fichiers / stockage objet (par ex. `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Sujet Kafka / NATS / Redis-Streams |

### 4.3 Constructeurs de capacités de génération de tâches {#4-3-spawn-capability-builders}

| Constructeur | Forme canonique équivalente | Usage |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Génération à concurrence structurée (valeur par défaut canonique) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Démon de longue durée avec arrêt contrôlé par l’opérateur |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Travailleur à échéance explicite |

### 4.4 Constructeurs de capacités bornées dans le temps {#4-4-time-bound-capability-builders}

| Constructeur | Forme canonique équivalente | Usage |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Capacité expirant après une durée typée (sessions, baux d’URL signées) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | Forme `ExpirationPolicy` sous-jacente pour un usage direct avec `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | Forme `ExpirationPolicy` sous-jacente pour des échéances absolues |

### 4.5 Comparaison idiomatique vs canonique {#4-5-idiomatic-vs-canonical-comparison}

Une déclaration de gestionnaire de registre utilisant les constructeurs
de variantes **canoniques** :

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

La même déclaration utilisant les **constructeurs ergonomiques** (idiomatique) :

```verum
@arch_module(
    exposes: [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres".to_text()),
        capability_persist_disk("s3://verum-registry-prod/".to_text()),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ],
)
module verum_registry.root;
```

Deux surfaces équivalentes, une même `Shape` compilée. La porte d’audit,
l’analyseur syntaxique du noyau et les tests de broche ne distinguent pas
les deux formes — les deux s’abaissent vers les mêmes valeurs de
variantes `Capability`. Les auteurs de cogs sont encouragés à utiliser
les constructeurs ergonomiques pour les cas fréquents (HTTP, base de
données, génération de tâches, bornes temporelles) et à réserver les
constructeurs de variantes canoniques aux combinaisons protocole/direction
inhabituelles ou à la génération programmatique.

### 4.6 Quand utiliser directement les variantes canoniques {#4-6-when-to-use-canonical-variants-directly}

Les constructeurs ergonomiques couvrent les cas fréquents. Trois
situations appellent la forme canonique :

1. **Filtrage par motif** : un consommateur de lot d’audit qui parcourt
   les branches `exposes` doit effectuer un `match` sur
   `Capability.Read(...)` / `Capability.Network(...)`, etc. — aucun
   constructeur n’intervient.
2. **Construction programmatique** : du code qui synthétise des capacités
   à l’exécution (jeux de tests, rejeu de lots d’audit) peut préférer le
   constructeur explicite par souci de clarté.
3. **Formes peu courantes** : `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` ne dispose d’aucun constructeur — les
   protocoles de files de messages sont suffisamment peu fréquents pour
   que la forme canonique soit la seule voie.

La discipline des broches ([cross-side-pin](../cross-side-pin.md))
vérifie que chaque constructeur existe avec une signature stable et
renvoie la forme canonique documentée. L’ajout d’un nouveau constructeur
impose de mettre à jour la broche de manière synchronisée.


## 5. Inférence de capacités à partir des montages {#5-capability-inference-from-mounts}

Le compilateur Verum peut *inférer* les capacités requises à partir du
graphe d’importation. Un cog qui monte `core.io.fs` hérite
automatiquement de `Capability.Read(ResourceTag.File("**"))` comme
exigence, parce que les capacités exposées de `core.io.fs` se propagent
à quiconque l’importe.

L’inférence est conservative — les capacités inférées sont ajoutées à
la liste `requires` effective du cog, mais les champs `requires` et
`exposes` *déclarés* par le cog restent souverains. Si les exigences
inférées dépassent ce que le cog déclare, le moteur d’inférence émet
un indice (*hint*) :

```text
hint[ATS-V-INFER-CAP-001]: cog `app.avatar_store` mounts
  `core.io.fs` which exposes `Read(File("**"))`. Consider
  declaring this in `requires` to make the dependency
  explicit.
```

L’indice est informatif ; supprimez-le soit (a) en listant
explicitement la capacité, soit (b) en confinant le montage à
l’intérieur d’un sous-cog privé dont la `Shape` encapsule la capacité.

## 6. Le champ `consumes` {#6-the-consumes-field}

Adjacent à `exposes` et `requires` se trouve le champ `Shape.consumes` :

```verum
public consumes: List<Text>,    // étiquettes de ressources qui sont CONSOMMÉES
```

Là où `requires` liste les capacités que le moteur d’exécution doit
fournir — typiquement *renouvelables* (un Logger persiste d’un appel à
l’autre) — `consumes` liste les capacités qui sont *dépensées*. Un cog
qui consomme `"randomness/4 bytes"` effectue un retrait unique dans le
réservoir d’entropie de l’environnement d’exécution ; le système de
types architecturaux suit ce retrait afin qu’un auditeur puisse calculer
le budget total d’aléa du programme en parcourant le graphe d’importation.

Les chaînes de `consumes` sont libres pour assurer l’extensibilité future.
Le vocabulaire canonique est le suivant :

| Étiquette | Signification |
|-----------|---------------|
| `"randomness/N"` | N octets d’aléa cryptographique |
| `"clock/monotonic"` | une lecture de l’horloge monotone |
| `"deadline/N seconds"` | N secondes du budget d’échéance de la tâche parente |
| `"file_descriptor/N"` | N allocations de descripteurs de fichiers |
| `"network_socket/N"` | N sockets réseau |

## 7. Capacité — propriété — contexte : l’orthogonalité {#7-capability-property-context-the-orthogonality}

Une erreur d’interprétation fréquente : « une capacité, c’est la même
chose qu’un effet de bord, simplement noté au niveau architectural ». Ce
n’est pas le cas. Les trois concepts sont *orthogonaux* et jouent des
rôles distincts.

| Axe | Où il vit | Quand il est vérifié | Coût |
|-----|-----------|----------------------|------|
| **Capacité** | `@arch_module(exposes: [...])` | compilation architecturale | 0 ns |
| **Propriété** | `fn f(...) -> T {...}` porte un `PropertySet` (Pure / IO / Async / Fallible / Mutates) | compilation, typage des fonctions | 0 ns |
| **Contexte** | clause `using [Database, Logger]` sur `fn` | compilation (signature DI), exécution (recherche) | ~5–30 ns par recherche |

Une fonction peut simultanément :

- *Exposer* architecturalement `Capability.Network(Grpc, Outbound)`
  (le cog a le droit d’effectuer des appels gRPC sortants).
- Porter la propriété `{Async, Fallible, IO}` (son corps effectue
  réellement des E/S asynchrones susceptibles d’échouer).
- Requérir le contexte `using [Logger, MetricsSink]` (le moteur
  d’exécution doit fournir ces fournisseurs).

Chacun des trois axes couvre un aspect différent :

- Une fonction dont le corps *effectue* des E/S réseau mais dont le cog
  n’expose PAS `Network` est une erreur `AP-001 CapabilityEscalation`.
- Une fonction marquée `{Pure}` dont le corps effectue réellement des E/S
  est une erreur de type de propriété (interceptée par le vérificateur de
  types de valeurs, et non par ATS-V).
- Une fonction `using [Logger]` dont le site d’appel ne fournit pas
  (`provide`) de Logger est une erreur de résolution de contexte
  (interceptée par le système de contextes, et non par ATS-V).

Pour la discussion complète, voir [Trois axes orthogonaux](../orthogonality.md).

## 8. Quantité substructurale {#8-substructural-quantity}

La « linéarité » d’une capacité — peut-elle être utilisée une fois,
plusieurs fois, ou ne jamais être dupliquée ? — n’est *pas* exprimée à
l’intérieur de la variante `Capability`. Verum porte déjà une discipline
de logique substructurale sur les liaisons via `@quantity(0|1|omega)` :

| Quantité | Signification |
|----------|---------------|
| `0` | la liaison peut ne pas être utilisée (logique pertinente) |
| `1` | la liaison doit être utilisée exactement une fois (linéaire) |
| `omega` | la liaison peut être utilisée librement (sans restriction) |

Une *liaison* de capacité (la valeur qui détient la capacité à
l’exécution) hérite de la discipline de quantité de la forme de liaison
environnante. Une capacité linéaire — une capacité qui peut être exercée
exactement une fois — est liée sous `@quantity(1)`. Le *type* de capacité
lui-même reste inchangé.

Cette décomposition garde `Capability` compact (neuf variantes) et
délègue la linéarité à la surface substructurale existante. ATS-V
n’introduit aucune nouvelle machinerie de quantité.

## 9. La capacité et le système de contextes — relier les deux {#9-capability-and-the-context-system-bridging-the-two}

Le système de contextes (`using [Database, Logger]`) est le mécanisme
d’injection de dépendances à l’exécution de Verum ; la primitive de
capacité est le mécanisme architectural à la compilation de Verum. Ils
coopèrent via une règle de traduction unidirectionnelle :

```text
context  →  capability    : chaque entrée de contexte implique une capacité Read(<resource>)
capability ↛ context      : une capacité n’implique PAS un contexte (la sur-déclaration est admise)
```

Une fonction déclarée `using [Database, Logger]` doit, dans son cog
englobant, lister au minimum :

- `Capability.Read(ResourceTag.Database(name))` pour Database
- `Capability.Read(ResourceTag.Logger)` pour Logger

Si la liste `exposes` du cog omet l’une de ces entrées, le vérificateur
de types émet un diagnostic `CapabilityEscalation` *au site d’appel qui
utilise le contexte*, et pas uniquement à la déclaration du cog. Cela
garantit que le diagnostic localise le code fautif.

## 10. Capacités personnalisées {#10-custom-capabilities}

Les bases de code qui ont besoin d’étiquettes de capacité au-delà de
l’ensemble canonique utilisent `Capability.CustomCapability(Text)`. Le
texte est libre et participe à la conservation des capacités tout comme
les variantes canoniques. Convention : préfixer les étiquettes
personnalisées avec l’espace de noms du cog, par ex.
`"my_app/admin_console"`.

Les capacités personnalisées sont de seconde classe en ce sens que les
portes d’audit ne savent pas comment les interpréter. Une capacité
personnalisée apparaît textuellement dans les rapports de
`verum audit --arch-discharges` ; il appartient aux auditeurs de
comprendre ce qu’elle signifie.

## 11. Exemple commenté — flux de capacités {#11-worked-example-capability-flow}

Considérons une pile à trois cogs :

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (frontière HTTP)        (logique Avatar)          (appels filaires S3)
```

Les formes architecturales (*shapes*) :

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // REMARQUE : n’expose PAS Network — encapsule s3_client
)
module app.avatar_store;

@arch_module(
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Ce que confirme le vérificateur de types :

1. `storage.s3_client` expose TCP sortant. ✓
2. `app.avatar_store` importe `s3_client`, ce qui contribue
   transitivement du TCP sortant — mais `avatar_store` n’expose *pas*
   `Network` sortant. Le corps doit donc *encapsuler* les appels réseau
   derrière des fonctions dont la surface ne manipule que des valeurs
   `Avatar`. Le compilateur parcourt le corps du cog ; si une fonction
   publique retourne ou accepte un type réseau (`TcpStream`,
   `GrpcChannel`, etc.), `AP-001 CapabilityEscalation` se déclenche.
3. `app.web_handler` expose HTTP entrant et se compose avec
   `avatar_store`. La surface publique de `web_handler` est HTTP ; il ne
   voit *pas* les appels S3 sous-jacents. ✓

La composition est bien typée au niveau architectural. Un auditeur lit
les trois Shapes et saisit l’intention architecturale sans lire un seul
corps de fonction.

## 12. Capacités et frontières de sécurité {#12-capability-and-security-boundaries}

Les capacités ATS-V constituent une discipline *architecturale*, et non
un bac à sable (*sandbox*). Elles indiquent aux auditeurs *ce que le
programme peut faire* ; elles n’empêchent pas, à elles seules, un cog
malveillant d’atteindre la couche des appels système. Pour le cloisonnement
à l’exécution, voir [security/regions](../../stdlib/security/regions.md) et
[security/labels](../../stdlib/security/labels.md), qui implémentent un
contrôle de flux d’étiquettes à l’exécution selon le même vocabulaire de
capacités.

Les capacités architecturales et les régions d’exécution coopèrent : un
cog qui déclare `Capability.Network(Tcp, Outbound)` et s’exécute dans
une région qui retire l’accès réseau à l’exécution est bien typé
architecturalement, mais *déclenchera* la vérification à l’exécution. Les
deux couches sont des portes de qualité indépendantes.

## 13. Références croisées {#13-cross-references}

- [Trois axes orthogonaux](../orthogonality.md) — Capacité / Propriété /
  Contexte.
- [Boundary](./boundary.md) — ce qui traverse le bord du cog.
- [Shape](./shape.md) — le porteur agrégé.
- [Anti-patron AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Anti-patron AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Système de contextes](../../language/context-system.md) — le mécanisme
  DI à l’exécution qui expose les capacités comme fournisseurs.
- [Propriétés de type](../../language/type-properties.md) — le système de
  propriétés computationnelles au niveau fonction.
- [Capacités de sécurité](../../stdlib/security/capabilities.md) —
  l’application à l’exécution du flux d’étiquettes.
