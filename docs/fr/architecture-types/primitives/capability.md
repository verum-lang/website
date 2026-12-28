---
sidebar_position: 2
title: "Capability — possibilité de première classe"
description: "La primitive Capability : chaque permission architecturale est une valeur de première classe, conservée lors de la composition et orthogonale au système de contextes."
slug: "/fr/docs/architecture-types/primitives/capability"
locale: "fr"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — possibilité de première classe {#capability-first-class-possibility}

Une **capacité** (*capability*) est une permission architecturale de
première classe : une valeur de type `Capability`, déclarée explicitement,
conservée à travers la composition de cogs et vérifiée à la compilation.
Les capacités répondent à la question *« que peut faire ce cog ? »* — et
non *« quels fournisseurs doivent être raccordés à l’exécution ? »* (c’est le
rôle du [système de contextes](../../language/context-system.md)) ni
*« quelles propriétés computationnelles le corps porte-t-il ? »* (c’est le
rôle des
[propriétés computationnelles](../../language/functions.md#purity-and-computational-properties)).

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
architecturales. Chaque variante transporte suffisamment de charge utile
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
    | Deadlined(Int);        // durée d'échéance en millisecondes

public type ExpirationPolicy is
    | AtUnixTime(Int)        // secondes depuis l'époque Unix
    | AfterDuration(Int)     // durée en millisecondes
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
distingue `Http` (HTTP/1.x) de `Http2` et `Http3` parce que les
vérifications d’audit vis-à-vis de la configuration déployée diffèrent —
`Http2` porte la surface Rapid-Reset CVE-2023-44487, `Http3` introduit les
considérations liées au transport QUIC, et `Http` (1.x) possède son propre
profil opérationnel. Les variantes `WebSocket`, `Mqtt` et `Amqp` couvrent les
protocoles bidirectionnels de type file de messages où la sémantique de
direction est typiquement `Bidirectional`.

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

Dans le code Verum qui construit des valeurs `Capability`, `Boundary` ou
`ModuleShape` de manière programmatique (par exemple des assistants d’audit
côté Verum, des jeux de tests ou des constructeurs de formes), écrire de
façon répétée `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`
est verbeux. La bibliothèque standard fournit treize **constructeurs
ergonomiques de capacités** et deux **constructeurs d’`ExpirationPolicy`**
dans
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
qui renvoient directement les variantes `Capability` canoniques.

:::note{title="Syntaxe d’attribut vs constructeurs de bibliothèque"}
Dans les attributs `@arch_module(requires: [...], exposes: [...])`,
l’analyseur du noyau (`verum_kernel::arch_parse::parse_capability`) analyse
directement les **formes canoniques de constructeurs
`Capability.<Variant>(...)`** depuis l’AST. Utilisez les constructeurs
canoniques à l’intérieur des annotations `@arch_module(...)`, et utilisez les
fonctions `capability_*` dans le code Verum qui construit des valeurs
`Capability` au niveau bibliothèque.
:::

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

### 4.5 Déclaration en attribut vs construction en bibliothèque {#4-5-attribute-declaration-vs-library-construction}

Une déclaration de module utilisant des constructeurs de variantes
**canoniques** dans `@arch_module(...)` (analysés directement par
`arch_parse`) :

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

Construction de la même liste exacte de capacités en **code de bibliothèque
Verum** à l’aide des constructeurs ergonomiques de `core.architecture.types` :

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Les deux produisent exactement les mêmes valeurs de variantes `Capability`
canoniques. La suite d’épinglage inter-côtés
([alignement inter-côtés](../cross-side-pin.md), via
`pin_capability_variants_aligned`) épingle les neuf variantes `Capability`,
`capability_tag` et `CapabilitySchema` entre `core/architecture/types.vr` et
`verum_kernel` ; les treize constructeurs auxiliaires `capability_*` et les
deux constructeurs auxiliaires `expiration_*` sont des constructeurs de
commodité en Verum pur bâtis directement sur ces variantes.

### 4.6 Quand utiliser directement les variantes canoniques {#4-6-when-to-use-canonical-variants-directly}

Trois situations exigent ou privilégient les constructeurs canoniques :

1. **Attributs `@arch_module(...)`** : l’analyseur d’attributs du noyau
   reconnaît directement les formes de constructeurs canoniques
   `Capability.<Variant>(...)`.
2. **Filtrage par motif** : un consommateur d’audit qui parcourt `exposes` ou
   `requires` effectue un filtrage sur `Capability.Read(...)`,
   `Capability.Network(...)`, etc.
3. **Formes peu courantes** : `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` ne dispose d’aucun constructeur ergonomique —
   les constructeurs canoniques couvrent tout l’espace
   `NetProtocol × NetDirection`.

## 5. Inférence de capacités fondée sur les lignes {#5-row-based-capability-inference}

Le compilateur infère les capacités requises à partir des corps de fonctions
via une analyse transitive fondée sur les lignes
(`verum_kernel::arch_capability_inference` et `phase_ats_v`) :

- Les appels directs vers des chemins enregistrés dans `canonical_ontology()`
  (par exemple `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`)
  produisent des atomes de capacité `computed`.
- Les arêtes d’appel propagent les résumés transitivement à travers les
  assistants locaux (y compris les composantes fortement connexes mutuellement
  récursives) et les modules précédemment compilés dans la session.
- Les appels via des paramètres de protocole apportent la borne
  `@max_shape(...)` du protocole en tant que fait `cited` ; les appelés non
  résolus et les lignes de rappels ouvertes sont exposés explicitement plutôt
  que devinés.

Lorsqu’un module rédige `@arch_module(requires: [...])`, toute capacité
inférée en dehors de cette épingle déclenche
`ATS-V-AP-001 CapabilityEscalation`. Inspectez directement la surface inférée,
les épingles rédigées, les escalades, les droits morts et les appels non
résolus via :

```bash
verum arch query --at src/avatar_store.vr --json
```

Voir [Architecture ATS-V-2 centrée sur l’inférence](../ats-v2-direction.md#what-ships-today)
pour le contrat complet de requête.

## 6. Le champ `consumes` {#6-the-consumes-field}

Adjacent à `exposes` et `requires` sur `ModuleShape` se trouve
`consumes: List<Text>`, qui déclare les ressources bornées dépensées par le
cog (telles que l’entropie ou les budgets de calcul) :

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Là où `requires` liste les capacités permises pour le corps du cog,
`consumes` suit des entrées explicites de dépense. Pour prévenir l’injection
de chaînes libres dans la comptabilité en aval (fermeture `AT-5`
`kernel_arch_consumes_format_check`), chaque entrée DOIT respecter la
grammaire canonique :

```text
<resource_kind>/<positive_int> <unit>
```

où `<unit>` appartient à `{bytes, ops, ms, ns}`. Les entrées mal formées
déclenchent [`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)
au niveau de sévérité `Error`.

| Exemple d’entrée | Signification |
|------------------|---------------|
| `"randomness/16384 bytes"` | 16 384 octets d’aléa cryptographique |
| `"compute/1000000 ops"` | 1 000 000 d’opérations de calcul bornées |
| `"deadline/50 ms"` | 50 millisecondes de budget d’échéance |
| `"timer/500 ns"` | 500 nanosecondes de budget de temporisateur |

## 7. Capacité — propriété — contexte : l’orthogonalité {#7-capability-property-context-the-orthogonality}

Une erreur d’interprétation fréquente : « une capacité, c’est la même
chose qu’un effet de bord, simplement noté au niveau architectural ». Ce
n’est pas le cas. Les trois concepts sont *orthogonaux* et jouent des
rôles distincts.

| Axe | Où il vit | Quand il est vérifié | Coût |
|-----|-----------|----------------------|------|
| **Capacité** | `@arch_module(requires: [...], exposes: [...])` | compilation architecturale | 0 ns |
| **Propriété** | `fn f(...) -> T {...}` porte un `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | compilation, typage des fonctions | 0 ns |
| **Contexte** | clause `using [Database, Logger]` sur `fn` | compilation (signature DI), exécution (recherche) | ~5–30 ns par recherche |

Une fonction peut simultanément :

- Appartenir à un cog dont le `requires` autorise
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`.
- Porter les propriétés computationnelles `{Async, Fallible, IO}` (son corps
  effectue réellement des E/S asynchrones susceptibles d’échouer).
- Requérir le contexte `using [Logger, MetricsSink]` (le moteur
  d’exécution doit fournir ces fournisseurs).

Chacun des trois axes couvre un aspect différent :

- Une fonction dont le corps exerce des E/S réseau en dehors de l’épingle
  `requires` rédigée de son cog constitue une erreur
  `ATS-V-AP-001 CapabilityEscalation`.
- Une `pure fn` dont le corps effectue des E/S constitue une erreur de
  propriété computationnelle (`E503`, interceptée par la vérification de
  types, et non par ATS-V).
- Une fonction `using [Logger]` dont le site d’appel ne fournit pas
  (`provide`) de `Logger` constitue une erreur de résolution de contexte
  (`E600`, interceptée par le système de contextes, et non par ATS-V).

Pour la discussion complète, voir [Trois axes orthogonaux](../orthogonality.md).

## 8. Quantité substructurale {#8-substructural-quantity}

La multiplicité d’une capacité — qu’une liaison soit effacée, utilisée
exactement une fois ou utilisée librement — n’est *pas* exprimée à
l’intérieur de la variante `Capability`. Verum porte une discipline de
théorie des types quantitative (QTT) sur les liaisons via
`@quantity(0 | 1 | omega)` :

| Quantité | Signification |
|----------|---------------|
| `0` | effacée — liaison uniquement à la compilation / en preuve, zéro usage à l’exécution |
| `1` | linéaire — la liaison doit être utilisée exactement une fois |
| `omega` | sans restriction — la liaison peut être utilisée librement (par défaut) |

Une *liaison* de capacité hérite de la discipline de quantité de son site de
liaison. Une capacité linéaire — une capacité qui peut être exercée
exactement une fois — est liée sous `@quantity(1)` (les violations
correspondent à `AP-002 CapabilityLeak` et `AP-016 CapabilityDuplication`
dans `verum_kernel::arch_anti_pattern`, qui sont exercés via des tests et
sondes du noyau et ne sont pas encore câblés dans `PhaseInputs` ou
`verum audit --arch-corpus`). Le *type* `Capability` lui-même reste compact
(neuf variantes) et délègue la multiplicité à la surface substructurale
existante.

## 9. La capacité et le système de contextes — relier les deux {#9-capability-and-the-context-system-bridging-the-two}

Le système de contextes (`using [Database, Logger]`) est le mécanisme
d’injection de dépendances à l’exécution de Verum ; la primitive de
capacité est le mécanisme architectural à la compilation de Verum. Ils
coopèrent de façon asymétrique :

```text
context    →  capability  : using [Database, Logger] motive l'épinglage de ces ressources dans requires
capability ↛  context     : déclarer une capacité n'installe NI n'implique de fournisseur à l'exécution
```

Un cog dont les fonctions s’appuient sur `Database` et `Logger` enregistre
des épingles architecturales correspondantes dans `@arch_module(requires: [...])` —
telles que `Capability.Read(ResourceTag.Database("main"))` et
`Capability.Read(ResourceTag.Logger)` — tandis que les sites d’appel
fournissent les implémentations à l’exécution avec `provide`. Les
déclarations de capacités ne synthétisent jamais de fournisseurs à
l’exécution, et les blocs `provide` à l’exécution n’élargissent jamais
l’épingle `@arch_module(requires: [...])` rédigée d’un cog.

## 10. Capacités personnalisées {#10-custom-capabilities}

Les bases de code qui ont besoin d’étiquettes de capacité au-delà des huit
variantes intégrées utilisent `Capability.CustomCapability(Text)` côté Verum
(et `Capability.Custom("tag")` à l’intérieur de `@arch_module(...)`).

Pour fermer le vecteur d’attaque `AT-1`
(`kernel_arch_capability_ontology_check` dans `core.architecture.anti_patterns`),
les étiquettes de capacités personnalisées ne sont **pas** des chaînes libres
non validées : chaque étiquette personnalisée utilisée dans une déclaration
`@arch_module(...)` doit être enregistrée dans l’ontologie canonique des
capacités
(`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`) ou
dans un registre étendu au niveau du corpus. Les sept étiquettes
personnalisées enregistrées de référence sont :

- `"logger"`, `"metrics"`, `"tracing"` (observabilité)
- `"config_read"`, `"config_admin"` (configuration ; `config_admin` fixe
  `transfers_privilege: true`)
- `"supervisor_spawn"` (supervision de concurrence structurée)
- `"kernel_intrinsic"` (invocation de décharge noyau ;
  `transfers_privilege: true`)

Les étiquettes personnalisées non enregistrées sont rejetées lors de la phase
ATS-V plutôt que de passer silencieusement comme des privilèges non vérifiés.

## 11. Exemple commenté — flux de capacités {#11-worked-example-capability-flow}

Considérons une pile à trois cogs :

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (frontière HTTP)        (logique Avatar)          (appels filaires S3)
```

Les formes architecturales :

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // REMARQUE : n'expose PAS Network — encapsule s3_client
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Ce que confirment les vérifications architecturales :

1. `storage.s3_client` épingle le TCP sortant dans `requires` et l’offre dans
   `exposes`.
2. `app.avatar_store` se compose avec `storage.s3_client` (dont le champ
   `exposes` satisfait l’exigence TCP sortant) et n’expose que la
   lecture/écriture en base de données aux appelants en amont, sans
   réexposer `Network`.
3. `app.web_handler` se compose avec `app.avatar_store` (dont le champ
   `exposes` satisfait les exigences de base de données de `web_handler`) et
   expose HTTP entrant.

Un auditeur lit les trois `Shape` et voit l’encapsulation de capacités voulue
à travers la pile ; `verum arch query` vérifie le corps de chaque cog par
rapport à son épingle `requires` rédigée.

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
cog qui déclare `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`
et s’exécute dans une région qui retire l’accès réseau à l’exécution est bien
typé architecturalement, mais *déclenchera* la vérification à l’exécution. Les
deux couches sont des portes de qualité indépendantes.

## 13. Références croisées {#13-cross-references}

- [Trois axes orthogonaux](../orthogonality.md) — Capacité / Propriété /
  Contexte.
- [Boundary](./boundary.md) — ce qui traverse le bord du cog.
- [Shape](./shape.md) — le porteur agrégé.
- [Architecture ATS-V-2 centrée sur l’inférence](../ats-v2-direction.md) —
  inférence de capacités fondée sur les lignes et `verum arch query`.
- [Anti-patron AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Anti-patron AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Système de contextes](../../language/context-system.md) — le mécanisme
  DI à l’exécution qui expose les dépendances comme fournisseurs.
- [Fonctions — pureté et propriétés computationnelles](../../language/functions.md#purity-and-computational-properties) —
  le système de propriétés computationnelles au niveau fonction.
- [Capacités de sécurité](../../stdlib/security/capabilities.md) —
  l’application à l’exécution du flux d’étiquettes.
