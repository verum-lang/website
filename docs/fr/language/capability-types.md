---
sidebar_position: 28
title: Types de capacités
description: Atténuation de capacités sûre par les types avec T with [Read, Write, ...].
locale: "fr"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/fr/docs/language/capability-types"
---

# Types de capacités {#capability-types}

Verum dispose de deux mécanismes complémentaires d’injection de dépendances :

- **Contextes** (`using [Database, Logger]`) — *quelles* ressources une
  fonction nécessite.
- **Capacités** (`Database with [Read]`) — *ce qu’une* fonction est
  autorisée à faire avec une ressource qu’elle possède déjà.

Les types de capacités restreignent l’API effective d’un type au niveau du système de types,
avant tout site d’appel. Un `Database with [Read]` **ne peut pas** appeler
`.write(...)` — non pas à cause d’une vérification à l’exécution, mais parce que la résolution
de méthodes refuse de trouver le symbole.

## Démarrage rapide {#quick-start}

Exprimez dès aujourd’hui une frontière de capacités explicite à l’aide de `context`, `using [...]` et `provide` :

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## Les trois couches de capacités comparées {#three-capability-layers-compared}

| Mécanisme | Syntaxe / Module | Appliqué quand | Ce qu’il contrôle |
|---|---|---|---|
| **Système de contextes (DI)** | `using [Database, Logger]` + `provide` | Câblage à la compilation + recherche locale à la tâche | *Quelles* dépendances de service une fonction peut atteindre |
| **Types de capacités** | `Database with [Read]` | Résolution de méthodes à la compilation (0 ns) | *Quelles opérations* sont visibles sur un descripteur déjà dans la portée (atténuation uniquement) |
| **CBGR `epoch_caps` et `PermissionRouter`** | Bits de capacité `ThinRef` / `core.security.permission` | Vérification à l’exécution aux frontières mémoire/OS | Droits de lecture/écriture/délégation de pointeur et politique de ressources de l’OS hôte |

## Syntaxe {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Exemple :

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) fonctionne (la capacité Read fournit .query)
    // db.write(...) est rejeté à la vérification de types
}
```

## Le vocabulaire intégré des capacités {#the-built-in-capability-vocabulary}

D’après la grammaire :

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Tout `identifier` peut servir de capacité personnalisée, le code utilisateur n’est donc pas
limité à la liste intégrée — les noms intégrés ne sont que les conventions
connues du compilateur utilisées par la bibliothèque standard.

## Sous-typage {#subtyping}

Un type de capacité doté d’un **sur-ensemble** de capacités est un sous-type d’un
type qui en possède moins :

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Les listes de capacités doivent contenir au moins une capacité — un `T with []` vide est rejeté par l’analyseur syntaxique avec `error<E076>` (utilisez simplement `T` lorsqu’aucun qualificateur de capacité n’est nécessaire).

C’est le fondement de l’**atténuation automatique** sur les sites d’appel. Vous n’écrivez
jamais de conversion — le compilateur vérifie que les capacités exigées par l’appelé
forment un sous-ensemble de celles fournies par l’appelant.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // appelle fn log_stats(db: Database with [Read])
    migrate(db);        // appelle fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // appelle fn purge(db: Database with [Admin])
}
```

Les trois appels internes reçoivent un sous-type de ce qu’ils exigent.

## Composition par union {#composition-via-union}

Un élément de capacité unique peut être une **union** avec `|`, signifiant « n’importe laquelle de
ces capacités suffit » :

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` est un emplacement de capacité unique satisfait par l’un ou l’autre. L’union
dans une liste de capacités est distincte de l’énumération de deux capacités
séparées :

```verum
[Read | Execute]       // un emplacement, l'un des deux requis
[Read, Execute]        // deux emplacements, les deux requis
```

:::caution{title="La forme par union ne compile pas encore"}

La forme avec virgules est implémentée ; la forme par union ne l’est pas. `Resource with
[Read, Execute]` s’analyse, `Resource with [Read | Execute]` signale
`unclosed delimiter ']'` — l’analyseur lit un identifiant par
emplacement de capacité et s’arrête sur `|`. L’alternance figure dans la grammaire
(`capability_or_expr`), il s’agit donc d’une lacune de l’analyseur syntaxique, et non d’une décision
contre la fonctionnalité.
Écrivez l’exigence sous forme de liste séparée par des virgules, ou comme deux surcharges, en attendant
qu’elle soit prise en charge.

:::

## Déclarer des types raffinés {#declaring-refined-types}

Utilisez `type` pour nommer une atténuation particulière :

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="L'atténuation est appliquée, et le nom est un simple identifiant"}
`with [...]` est réel et APPLIQUÉ — un appel à une
méthode que l’atténuation retire est refusé :

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Un nom de déclaration groupé et pointé — `type File.Read is ...` — n’est pas
disponible : `type_def` prend un simple `identifier`, pas un chemin
(`grammar/verum.ebnf`), et l’analyseur syntaxique confirme en signalant `error<E044>:
expected `is` keyword in type definition`. Préfixez au lieu de grouper —
`FileRead`, `DatabaseReadOnly`, `DbAdmin` — ce que `core/` et
`core-tests/` écrivent déjà.
:::

Le préfixe n’est qu’une convention de nommage ; il n’a aucune signification à l’exécution. Ce qui
porte le sens est la liste de capacités.

Une frontière de fonction peut alors s’exprimer à l’aide du nom restreint :

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## Interaction avec le système de contextes {#interaction-with-the-context-system}

Les contextes (`using [...]`) et les types atténués par capacités (`T with [...]`) se composent orthogonalement : demandez le contexte dans `using [...]` (en le transformant éventuellement via une méthode de contexte telle que `Database.readonly()`), et passez des valeurs qualifiées par capacités via des paramètres typés :

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger et Analytics conditionnel injectés via `using` (DI)
    // `db` est restreint au niveau des types via `with [Read]`
}
```

Notez que `with [...]` est un qualificateur d’expression de type et ne s’analyse pas directement à l’intérieur d’une clause `using [...]` ; restreignez les contextes injectés soit via une méthode de contexte transformée (p. ex. `using [Database.readonly()]`), soit en passant un paramètre de type qualifié par capacités.

## Protocoles de la stdlib respectant les capacités {#stdlib-protocols-that-respect-capabilities}

Les protocoles de la bibliothèque standard sont génériques sur leur demande de capacité.
Le motif courant :

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

Une `Mutation` ne peut pas accepter un `DatabaseReadOnly` — la contrainte du protocole
l’interdit.

## Contrôles de capacités aux frontières {#capability-assertion-at-call-sites}

À l’intérieur du code Verum normal, la vérification des capacités est purement
statique — les types des paramètres de fonction (`db: Database with [Read, Write]`)
imposent l’atténuation à la compilation sans aucune macro ni conversion à
l’exécution.

Aux frontières non typées (comme les descripteurs FFI ou les descripteurs
externes), enveloppez la frontière dans un constructeur vérifié qui valide les
permissions et renvoie un `Result` portant le type de capacité restreint :

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

Une fois construit, la relation statique de sous-typage propage automatiquement
l’ensemble de capacités à travers chaque appel en aval.

## Relation avec `&T`, `&mut T` et les niveaux {#relationship-with-t-mut-t-and-tiers}

L’atténuation de capacités est indépendante des niveaux de référence. Vous pouvez
les combiner librement :

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Lorsque la liste de capacités porte sur la cible d’une référence, mettez des parenthèses :
`&(T with [R])`. La forme sans parenthèses `&T with [R]` s’analyse comme
« référence vers T, puis étendre avec [R] » — deux positions syntaxiques différentes,
même effet net, mais les parenthèses explicites sont préférables.

## Exemples {#examples}

### Descripteur de fichier en lecture seule {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) est une erreur de type ici.
}
```

### Migration réservée aux administrateurs {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Un appelant non administrateur **ne peut même pas nommer le type d’argument de la fonction**
sans avoir `[Read, Write, Admin]` dans sa portée ; les types de capacités
font remonter les échecs de privilèges à la frontière de la fonction.

### Journaliseur minimal sans authentification {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Logger est présumé pouvoir porter [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() est une erreur de type
}
```

## Grammaire {#grammar}

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## Voir aussi {#see-also}

- **[Système de contextes](/fr/docs/language/context-system)** — `using [...]`, injection de dépendances.
- **[Références](/fr/docs/language/references)** — références à trois niveaux.
- **[Types](/fr/docs/language/types)** — où les types de capacités s’insèrent dans la grammaire des types.
- **[`stdlib/security`](/fr/docs/stdlib/security)** — primitives sensibles aux capacités.
