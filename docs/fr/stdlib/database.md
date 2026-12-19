---
title: "core.database — SQLite natif (nom de code « loom »)"
description: "Réimplémentation en pur Verum de SQLite 3.x — une pile de stockage à 8 couches (L0 VFS jusqu’à L7 API) avec pager basé sur des acteurs, cache de pages en arène CBGR, journal WAL + rollback, et invariants B-tree et WAL vérifiés par SMT."
status: undocumented
locale: "fr"
canonicalId: "stdlib/database"
canonicalSha256: "3061fd3d8b56bceb"
slug: "/fr/docs/stdlib/database"
---

# `core.database` — SQLite natif (« loom ») {#core-database-native-sqlite-loom}

`core.database.sqlite.native` — nom de code **loom** — est une réimplémentation
en pur Verum de SQLite 3.x. Elle ne contient aucun code C ; chaque couche, du
système de fichiers virtuel jusqu’à l’interpréteur VDBE, est écrite en Verum et
s’appuie sur l’allocateur par arène, l’environnement d’exécution asynchrone et
l’arbre de supervision de la stdlib pour l’orchestration.

loom existe parce que l’implémentation C de SQLite suppose un monde
monoprocessus de type POSIX — son intégration au sein de l’environnement
d’exécution Verum nous apporte :

- **Concurrence structurée.** Le pager est un acteur supervisé par l’arbre de
  supervision de la stdlib ; les tâches du checkpointer, du rédacteur WAL et
  des curseurs s’exécutent selon les mêmes mécanismes de durée de vie que
  n’importe quel autre sous-système Verum.
- **Cache de pages adossé à une arène.** Les pages résident dans une arène
  CBGR (références générationnelles à capacités) dotée de balises d’époque
  générationnelles, de sorte qu’un curseur égaré après un redémarrage du pager
  échoue proprement au lieu de renvoyer des octets périmés.
- **Invariants vérifiés par machine.** L’équilibrage des B-trees, les sommes de
  contrôle d’en-tête WAL et la cohérence des emplacements de pages portent des
  contrats `@verify` que la couche SMT décharge à la compilation.
- **Testabilité.** Un `MockVfs` avec injection de pannes repose sur le même
  protocole `VfsProtocol` que le `PosixVfs` de production, ce qui fait des
  tests par simulation déterministe (DST) face au vrai SQLite un mode de test
  de premier ordre.

## Architecture {#architecture}

La base de code est structurée de haut en bas en huit strates (L0 — VFS
jusqu’à L7 — API publique) selon une règle unique : chaque couche ne dépend que
des couches situées en dessous d’elle. L’analyse détaillée dans
[`Loom — SQLite engine deep-dive`](./database-sqlite-architecture)
parcourt chaque couche individuellement ; le diagramme ci-dessous offre une vue
d’ensemble.

```mermaid
flowchart TD
    L7["L7 API : Database, PreparedStatement, DbError"]
    L6["L6 Session : Connection, SchemaCache, TxMode"]
    L5["L5 SQL : lexeur, analyseur syntaxique, résolveur, planificateur, génération de code"]
    L4["L4 VDBE : VM bytecode SSA à registres, 89 opcodes"]
    L3["L3 B-tree : curseurs, disposition des pages, équilibrage"]
    L2["L2 Record : varint, affinité de type, collation"]
    L1["L1 Pager : acteur, cache de pages, journal WAL + rollback"]
    L0["L0 VFS : VfsProtocol, MemDbVfs, PosixVfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Axes orthogonaux :

| Axe | Domaine |
|-----|---------|
| **S** — Supervision | Arbre de supervision sur le pager + checkpointer ; propagation des défaillances via `core.runtime.supervisor` |
| **O** — Observabilité | Spans `core.tracing` autour de chaque couche ; compteurs / histogrammes `core.metrics` |
| **V** — Vérification | Types de raffinement `@verify` + invariants B-tree / WAL déchargés par SMT |
| **T** — Tests | DST, fuzzing (`vcs/fuzz/sqlite/`), tests différentiels contre C-SQLite |

## Réutilisation de la stdlib {#stdlib-reuse}

loom n’est explicitement *pas* un silo autonome. Il utilise :

| Primitive de la stdlib | Usage |
|------------------------|-------|
| `core.encoding.varint` | Encodage varint SQLite (en-têtes d’enregistrement, rowids) |
| `core.collections.{btree, map}` | Tables ordonnées en mémoire (tables temporaires, trieur) |
| `core.collections.list`, `core.collections.map` | Tampons de pages possédés et recherche par numéro de page dans le cache du pager |
| `core.async.{nursery, channel}` | Boîte aux lettres de l’acteur pager + travailleur checkpointer |
| `core.runtime.supervisor` | Supervision du pager + checkpointer |
| `core.tracing`, `core.metrics` | Observabilité |
| `core.sys.locking`, `core.sys.durability` | E/S plateforme, verrous POSIX, `fsync` / `fdatasync` |

## Ouvrir une base de données {#opening-a-database}

`Database.from_connection(connection)` prend possession d’une `SqliteNativeConnection` ouverte, en préservant son mode d’accès ainsi que toute transaction active.

```verum
mount core.database.sqlite.native.l7_api.{Database, DbError,
    open_memory_db, open_readwrite};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Trois niveaux de capacités — lecture seule / lecture-écriture / admin (DDL).
    let mut db: Database = open_readwrite()?;

    db.execute(&"CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL)".into())?;
    db.execute(&"INSERT INTO users (id, name) VALUES (1, 'alice'), (2, 'bob')".into())?;

    let rows = db.query_all(&"SELECT id, name FROM users ORDER BY id".into())?;
    for row in rows.iter() {
        let _id = row[0].as_int();
        let _name = row[1].as_text();
    }
    Ok(())
}
```

### Niveaux de capacités {#capability-levels}

| Mode | Peut exécuter SELECT | Peut exécuter INSERT / UPDATE / DELETE | Peut exécuter CREATE / DROP / ALTER |
|------|----------------------|----------------------------------------|-------------------------------------|
| `ConnectionMode.CmRead` | ✓ | — | — |
| `ConnectionMode.CmWrite` | ✓ | ✓ | — |
| `ConnectionMode.CmAdmin` | ✓ | ✓ | ✓ |

Tenter une opération dépassant votre capacité échoue immédiatement avec
`DbError.DbReadonly` ou `DbError.DbAuthDenied` — signalé *avant* que
l’instruction n’atteigne le VDBE, de sorte qu’aucun effet partiel ne puisse
fuiter.

## L7 — API publique {#l7-public-api}

```verum
public type Database is { conn: Connection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Descripteur de transaction affine — voir la section Transaction ci-dessous.
    public fn begin_tx(&mut self)           -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_immediate(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_exclusive(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn commit_tx(&mut self, tx: SqliteTransaction)   -> Result<(), SqliteApiDbError>;
    public fn rollback_tx(&mut self, tx: SqliteTransaction) -> Result<(), SqliteApiDbError>;
    public fn with_transaction<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);
    public fn with_transaction_immediate<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);

    public fn close(self);                                        // consommation affine
}
```

### `Transaction` affine {#affine-transaction}

`Transaction` est déclaré `affine` : il autorise **au plus une utilisation
consommatrice**. Cette déclaration n’impose pas la consommation avant la sortie
de portée. `linear` ou `@must_consume` exprime l’obligation locale de
consommation plus forte ; ces descripteurs de transaction n’ont ni l’un ni
l’autre. Voir [linéarité](/fr/docs/language/linearity).

Les appelants doivent explicitement terminer une transaction ouverte
manuellement avec `commit_tx` ou `rollback_tx` et traiter l’erreur renvoyée.
Il s’agit d’une exigence d’utilisation de l’API, et non d’une garantie déduite
d’`affine`. Un retour anticipé, une panique ou une annulation peut contourner
l’appel terminal. L’annulation automatique (rollback) et le nettoyage des
ressources sur ces chemins ne sont pas établis pour les deux backends
d’exécution. Consommer un jeton ne prouve pas non plus que l’opération en base
de données a réussi : un appel terminal peut renvoyer une erreur après avoir
pris possession du jeton.

```verum
public type affine Transaction is {
    started_at_depth: Int,    // instantané de profondeur de transaction pour vérification de cohérence
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Défense en profondeur : `commit_tx` vérifie la profondeur de transaction de la
connexion (pilotée par l’équivalent côté serveur de chaque `ReadyForQuery`) et
refuse de s’exécuter si un point de sauvegarde (savepoint) a été laissé en
suspens — en remontant `DbMisuse(...)` plutôt que de corrompre l’état
transactionnel.

### Transactions délimitées {#scoped-transactions}

`Database.with_transaction(work)` prend possession d’une connexion ouverte et la restitue avec le résultat. Elle démarre une transaction différée (`deferred`). `with_transaction_immediate(work)` démarre une transaction immédiate (`immediate`). Si une transaction est déjà ouverte, l’appelant reçoit la même connexion accompagnée d’une erreur `DbMisuse`. La transaction précédemment ouverte reste active.

Implémentez `SqliteTransactionWork`, déclarez son type associé `Output`, et implémentez `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. Le résultat peut transporter des données possédées ou une référence fournie par l’appelant dont la durée de vie dépasse celle de la transaction.

Pendant `run`, `session.execute(&sql)` exécute du SQL sur la connexion d’origine. `session.query_all(&sql)` lit des lignes possédées, et `session.inspect(observer)` prête la base de données à un observateur synchrone renvoyant `Result<(), SqliteApiDbError>`. L’opération englobante détient le contrôle transactionnel. Émettre `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` ou `RELEASE` via `session.execute` renvoie `DbMisuse`.

Une session de transaction se ferme avant que la connexion ne soit restituée. Une session conservée renvoie `DbMisuse` lors d’une utilisation ultérieure. Un résultat `Ok` valide (`commit`) les lignes modifiées. Une erreur de validation est renvoyée à l’appelant. Un résultat `Err` annule (`rollback`) les modifications de lignes et préserve l’erreur issue de l’opération. Les modifications de schéma telles que `CREATE TABLE` survivent à un rollback dans le catalogue en mémoire de la connexion native.

Ce rappel crée une table et y inscrit un paiement. L’appelant utilise la connexion restituée pour lire le montant validé de `41`.

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l4_vdbe.register.Register;
mount core.database.sqlite.native.l7_api.{
    SqliteApiDbError, SqliteTransactionSession, SqliteTransactionWork, open_admin,
};

const CREATE_PAYMENT: Text = "CREATE TABLE payment (amount INTEGER)";
const READ_PAYMENT: Text = "SELECT amount FROM payment";

type AddPayment is {};
implement SqliteTransactionWork for AddPayment {
    type Output = ();
    fn run(self, session: SqliteTransactionSession) -> Result<(), SqliteApiDbError> {
        session.execute(&CREATE_PAYMENT)?;
        session.execute(&"INSERT INTO payment VALUES (41)")
    }
}

fn payment_total() -> Result<Int, SqliteApiDbError> {
    let db = open_admin()?;
    let (mut committed, result) = db.with_transaction(AddPayment {});
    result?;
    let rows = committed.query_all(&READ_PAYMENT)?;
    if rows.len() == 1 && rows[0].len() == 1 {
        match rows[0][0] { Register.RInt(n) => Result.Ok(n), _ => Result.Ok(0) }
    } else { Result.Ok(0) }
}
```

### Sauvegarde en ligne {#online-backup}

`backup_to_path_in_one_go` copie les pages SQLite validées, ferme la
destination et rouvre le fichier achevé. Elle renvoie un `Database` ouvert ou
une erreur provenant de la copie, de la finalisation, de la fermeture ou de la
réouverture.

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l7_api.backup.backup_to_path_in_one_go;
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};

fn snapshot_to(source: &Database, path: &Text) -> Result<(), SqliteApiDbError> {
    let snapshot = backup_to_path_in_one_go(source, path)?;
    snapshot.close();
    Result.Ok(())
}
```

Pour une copie bornée, `backup_init_to_path(&source, path)` ouvre la destination.
`backup_init_into(&source, destination)` accepte une base de données accessible
en écriture existante. Le `BackupSession` affine renvoyé possède cette
destination. Passez la même connexion source à chaque `backup_step`. Utilisez
`from_n_pages(n)` pour demander un lot. Zéro ne demande aucun travail et une
valeur négative demande toutes les pages restantes. `session.page_count()` et
`session.remaining()` indiquent la progression en pages.

Une dernière étape réussie écrit les pages mises en attente, redimensionne la
destination à l’étendue de la source, vérifie sa taille physique et applique la
politique de synchronisation configurée sur la destination. Elle renvoie
`BoDone` après ces opérations. Une défaillance d’E/S renvoie `BoFailed`.
`backup_finish` et `backup_abandon` transfèrent tous deux la destination
possédée à l’appelant. Une session interrompue peut contenir des pages
partielles. Son fichier reste verrouillé en exclusif jusqu’à la fermeture de la
destination renvoyée. `Database.close()` vide les pages en attente et libère le
descripteur sous-jacent. Elle renvoie l’unité `()`. Une défaillance d’E/S lors
de la finalisation peut laisser la destination partiellement écrite.

Les fonctions d’aide à l’ouverture de fichiers utilisent des pages de
4096 octets. La source doit utiliser la journalisation par rollback et la
taille de page de son en-tête doit correspondre au pager. Utilisez le même
chemin que celui employé par SQLite pour chaque base de données et ses journaux.
Un lot maintient un verrou SQLite partagé sur la source. Entre deux lots, une
modification du nombre de pages ou du compteur de changement dans l’en-tête
SQLite redémarre la copie, y compris lors d’un commit qui conserve la même
taille de fichier. La destination détient un verrou SQLite exclusif depuis
l’initialisation jusqu’à la synchronisation finale. Un verrou conflictuel, une
transaction source active ou un pager modifié (`dirty`) renvoie `DbBusy` à
l’initialisation.

L’opération refuse une source ou une destination comportant un `-journal` ou un
`-wal` adjacent, y compris les journaux conservés après un plantage. Terminez
la récupération avec SQLite avant de copier. Une source WAL ainsi que des
modifications SQL conservées dans le catalogue en mémoire ou le stockage de
lignes de la connexion renvoient également `DbUnsupported`. Une copie dont la
source et la destination désignent le même fichier renvoie `DbMisuse`.

### Hooks au niveau de la connexion {#connection-level-hooks}

Huit surfaces d’observation (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) se branchent via
`Database.set_*_hook`. Le dernier abonné enregistré l’emporte.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` se déclenche *avant* que la connexion ne finalise le COMMIT ;
`CdAbort(msg)` le transforme en ROLLBACK forcé. Le hook `update` se déclenche
depuis les opcodes Insert / Update / Delete du VDBE L4 — le journal des
mutations est capturé par exécution de programme et rejoué par le pont de
réécriture L6 afin que les abonnés reçoivent des tuples
`(op, schema, table, rowid)` pour chaque mutation de ligne validée.

### Surface PRAGMA typée {#typed-pragma-surface}

`db.execute("PRAGMA cache_size = 1000")` brut fonctionne mais perd la sûreté
de typage — les noms mal orthographiés (`cach_size`) deviennent silencieusement
sans effet en SQLite C. La surface typée utilise l’énumération `PragmaKind` afin
que les fautes de frappe deviennent des *erreurs de compilation* :

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

La surface générique (`pragma_get` / `pragma_set`) renvoie / accepte
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
pour les appelants qui doivent manipuler la valeur de façon abstraite (pilote
CLI, REPL, rejeu de journal d’audit).

`pragmas.dispatch.execute` accepte également un `PragmaConfig` en mémoire. Il
résout les noms sans sensibilité à la casse et accepte soit un registre assigné,
soit un argument entre parenthèses. La lecture de `pragma_list` renvoie les noms
dans le même catalogue que celui utilisé pour la recherche. Les valeurs
invalides renvoient `PrError` et préservent le réglage précédent. Par exemple,
`page_size` accepte les puissances de deux de 512 à 65536. Les opérations qui
nécessitent des données de page ou de schéma, notamment `integrity_check`,
renvoient `PrError` à ce point d’entrée.

### E/S BLOB incrémentales {#incremental-blob-i-o}

Ouvrez un descripteur sur une cellule BLOB ou TEXT dans une table rowid. Les lectures copient la plage d’octets demandée. Les écritures préservent le type de stockage et la longueur d’octets d’origine. Une écriture TEXT qui produirait un UTF-8 invalide renvoie `DbDataTypeMismatch` et laisse la cellule intacte.

```verum
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};
mount core.database.sqlite.native.l7_api.blob.{blob_open, blob_write, blob_close};

fn replace_first_byte(db: &mut Database, rowid: Int64, value: Byte) -> Result<(), SqliteApiDbError> {
    let handle = blob_open(db, &"main", &"docs", &"body", rowid, true)?;
    let written = blob_write(db, handle, 0, &[value]);
    blob_close(db, handle)?;
    written
}
```

`blob_bytes` renvoie la taille enregistrée à l’ouverture. Une opération vide vérifie tout de même le descripteur, le décalage et la permission d’écriture. Un `blob_reopen` en échec invalide le descripteur. Le stockage de lignes natif identifie actuellement les lignes par position ; fermez donc les descripteurs avant de supprimer ou de réordonner des lignes dans la table.

### Mise en cache des identifiants de requêtes compilées {#caching-compiled-statement-ids}

Le module `core.database.sqlite.native.stmt_cache.cache` fournit
`StatementCache<P>` pour les appelants qui attribuent des identifiants entiers
aux requêtes compilées. Créez-en un avec `cache_new(capacity, lru())`, `lfu()`
ou `fifo()` depuis le module frère `policy`. Le cache possède la politique
fournie. Pour choisir une politique à l’exécution, passez `borrow_policy(policy)`
avec un `&dyn EvictionPolicy` actif.

`insert` et `lookup` prennent un texte SQL et un horodatage monotone en
nanosecondes. Un succès (`hit`) met à jour l’horodatage et le compteur de
réutilisation de l’entrée. Insérer une clé équivalente remplace son identifiant
de programme et enregistre une réutilisation. LRU évince l’horodatage le plus
ancien. LFU évince l’entrée la moins utilisée et départage les ex æquo par
horodatage. FIFO sélectionne par ordre d’insertion. Une politique personnalisée
peut inspecter `evictable()`, `use_count()` et `last_used_ns()` sur chaque
candidat. Un cache plein renvoie `CeNoSpace` si la politique refuse d’évincer
ou sélectionne une entrée épinglée ou hors plage.

`pin` protège une entrée contre les évictions et `clear_unpinned()`.
`stats_snapshot()` rapporte les succès, les échecs (`misses`), les évictions,
le nombre d’entrées épinglées et la capacité.
`CacheKey.positional_parameter_count()` et `named_parameter_count()` rapportent
les occurrences de paramètres anonymes et les paramètres nommés distincts.

### Lecture des postings FTS5 {#reading-fts5-postings}

Le module `core.database.sqlite.native.fts5.index` accepte les occurrences via
`InvertedIndex.add_posting(term, posting(rowid, column, position))`. `flush()`
déplace le dictionnaire de termes courant dans un segment L0. Un appel
ultérieur à `lookup(&term)` fusionne les occurrences correspondantes de chaque
segment et du tampon actif par ordre croissant d’identifiant de ligne, de
colonne et de position de jeton. `PostingList.get(index)` renvoie une
occurrence optionnelle avec ces trois coordonnées. `term_frequency()` compte
les occurrences et `unique_rowids()` compte les identifiants de ligne signés
distincts.

### Façade d’adaptateur Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` adapte les descripteurs de transaction explicites, la sauvegarde, les hooks, les PRAGMAs et les opérations BLOB vers `core.database.common.error.DbError`. Utilisez `begin_tx`, `commit_tx` et `rollback_tx` sur l’adaptateur. Utilisez `core.database.sqlite.native.l7_api.Database` pour les travaux transactionnels délimités.

### Pools de connexions et libération {#connection-pools-and-release}

`SqlitePool`, `PgPool` et `MysqlPool` possèdent leurs configurations
d’adaptateur. `launch` valide les limites et ouvre le nombre minimal de
connexions configuré. Un minimum de zéro diffère la première tentative de
connexion jusqu’à `acquire`. Lorsqu’un adaptateur renvoie une erreur
d’ouverture, le pool la transmet à l’appelant. Un `ConnectionPool<C>`
personnalisé accepte une fabrique synchrone.

Un appel réussi à `acquire` renvoie un `PooledConnection<C>` affine doté d’un
nouvel identifiant d’emprunt (`checkout ID`). Sa connexion et son arène
voyagent ensemble. Restituer un emprunt sain rend la même connexion disponible
pour réutilisation, y compris les modifications effectuées via `conn_mut()`.

Les deux méthodes de libération consomment l’emprunt. Choisissez sa
disposition sur chaque chemin de retour, y compris en cas d’erreur.

| Appel | Comportement après acquisition du verrou du pool | Limites |
|---|---|---|
| `release_healthy()` | Réinitialise l’arène de la connexion, remet la connexion et l’arène en file d’attente, décrémente le compteur d’emprunts, puis notifie un serveur en attente. | L’appelant fournit le verdict de santé ; cet appel n’effectue pas de contrôle de santé. |
| `release_discard(reason)` | Détruit l’arène, abandonne la valeur de connexion, décrémente le compteur d’emprunts, puis notifie un serveur en attente. | Il n’existe aucun appel explicite de fermeture fournisseur ; écarter la valeur ne prouve pas que ses ressources sous-jacentes ont été fermées. |

Les deux méthodes renvoient `()`. Un verrou empoisonné empêche la mise à jour
de la file et des compteurs. Une sortie de portée, une panique ou une
annulation peut laisser un emprunt actif. Arrêtez les nouvelles acquisitions
avant d’appeler `drain`. Celui-ci attend les emprunts en cours jusqu’à l’échéance
et détruit les arènes des connexions inactives. Le nettoyage de la connexion
fournisseur dépend du type de connexion.

`pool.stats()` renvoie un `PoolStatsSnapshot`. Son champ `idle` compte les
connexions en attente. `in_use` compte les connexions empruntées et les
réservations dont la fabrique est encore en train d’ouvrir une connexion. `total`
est leur somme. `total_acquired` compte les emprunts réussis, `total_timeouts`
compte les dépassements de délai d’acquisition et `total_errors` compte les
appels de fabrique en échec. Chaque libération saine incrémente
`total_arena_resets`. Un verrou de pool empoisonné produit un instantané dont
les sept champs valent zéro. [Pool de connexions](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` est une représentation protocolaire
affine distincte. Elle fournit un constructeur et des accesseurs, mais aucune
implémentation de `release`, `with_connection` ou `Drop`. Ce n’est pas le
descripteur concret renvoyé par ces pools synchrones.

Les pools asynchrones PostgreSQL et MySQL utilisent des gardes affines
différents : `AsyncPgPoolGuard` et `AsyncMysqlPoolGuard`. Leur `release().await`
explicite tente un envoi sur canal ; leurs corps `Drop` déclarés tentent un
`try_send` non bloquant. Tous deux ignorent le résultat de l’envoi et aucun
n’accepte de verdict de santé ou de mise au rebut. Ces implémentations
n’établissent pas un retour réussi ni un moment de destruction correct entre
l’exécution par interpréteur et l’exécution native, en particulier en cas de
panique ou d’annulation. Consultez les chemins de libération dans
`core/database/common/pool_impl.vr`, `core/database/postgres/async_pool.vr` et
`core/database/mysql/async_pool.vr` pour le comportement au niveau du source.

### Observation des transferts COPY {#observing-copy-transfers}

Les rédacteurs COPY PostgreSQL et de transfert en masse MySQL exposent un `CopyMetricsSnapshot`. Ses méthodes `chunks_sent()` et `bytes_sent()` comptent les écritures réussies. `cancellations()` rapporte les événements d’annulation. `last_write_us()` renvoie l’instant de la dernière écriture en microsecondes depuis l’époque Unix, avec zéro à l’initialisation.

`CopyMetrics.clone()` partage les compteurs actifs. Un instantané contient des nombres copiés et conserve ses valeurs pendant que le transfert se poursuit. Chaque compteur est échantillonné indépendamment lors d’écritures concurrentes. `microseconds_since_last_write()` renvoie `-1` avant la première écriture et borne le temps écoulé à zéro si l’horloge système a reculé.

### Réessayer une opération de base de données {#retrying-a-database-operation}

Utilisez `run_with_retry_sync(policy, body)` pour une opération qui peut être réexécutée sans danger. Le corps renvoie `Result<R, DbError>`. L’exécuteur renvoie le premier succès, ou l’erreur d’origine lorsque `DbError.is_retryable()` est faux ou que le budget de tentatives est épuisé. `RetryPolicy.default()` autorise cinq tentatives y compris la première, `aggressive()` en autorise dix et `disabled()` exécute le corps une seule fois. [Politique de nouvelle tentative](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Chaque nouvelle tentative tire un délai entre zéro et le plafond exponentiel courant. `policy.with_seed(seed)` reproduit les mêmes délais à chaque exécution. Une graine nulle sélectionne la séquence par défaut. L’exécuteur synchrone attend avant la tentative suivante. L’exécuteur asynchrone `run_with_retry` accepte le même corps et attend le minuteur avec `await`. Les variantes `run_with_retry_inspect_sync` et `run_with_retry_inspect` appellent un observateur avant chaque nouvelle tentative avec le numéro de la tentative échouée (à partir de un), le message d’erreur et le délai sélectionné en millisecondes. [Exécuteurs de nouvelle tentative](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Dimensionnement adaptatif de pool {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` démarre à une connexion par CPU, avec un minimum de un. Le plafond par défaut est le double de la taille initiale, borné à `Int.MAX`. Transmettez les latences d’acquisition en millisecondes à `record_acquire_latency`. Après avoir observé une latence positive, `tick()` compare la latence lissée à la latence minimale enregistrée. Une différence inférieure à 3 ms augmente la recommandation d’un et une différence supérieure à 6 ms la réduit d’un. Les valeurs de 3 à 6 ms inclus maintiennent la taille actuelle. `resize_count()` compte les changements apportés à la taille recommandée. [Configuration de dimensionnement](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Superviseur de pool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Descripteurs de pool typés par capacité {#capability-typed-pool-handles}

`Database<P, C>` conserve un pool partagé de type `P`. Son marqueur `C` sélectionne les méthodes d’adaptateur qu’un gestionnaire peut appeler. L’adaptateur emprunte le pool sous-jacent pour l’emprunt. Les applications peuvent inspecter le marqueur via `capability_name()` et les drapeaux d’exécution via `capabilities().has(flag)`.

Utilisez `SqliteConnection.query_all(&sql)` pour lire chaque ligne dans l’ordre du résultat. `query_first(&sql)` s’arrête après la première ligne et renvoie une liste vide lorsque la requête n’en produit aucune. Les deux méthodes acceptent une référence de connexion partagée. Elles lisent les résultats SELECT et les PRAGMAs de catalogue. Une écriture soumise via l’une ou l’autre méthode de requête renvoie le code SQLSTATE `25006`. Utilisez `SqliteConnection.execute` pour les modifications.

Montez les protocoles d’opérations depuis `core.database.sqlite` lorsque vous
utilisez un `Database<SqlitePool, C>`. Le marqueur `C` détermine quelles
opérations le descripteur peut appeler.

| Protocole | Capacité requise | Opérations |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Une requête réussie renvoyant zéro ligne renvoie une liste vide depuis
`query_rows` et `Maybe.None` depuis `query_first`. Chaque transaction conserve
un emprunt de pool jusqu’à ce que `commit()` ou `rollback()` consomme son
`SqliteTxScope<SqlitePool>`. Une base de données SQLite anonyme en mémoire
appartient à une seule connexion. Un pool avec un maximum d’un préserve ses
tables d’une libération saine à l’autre. Écarter cette connexion fait que
l’emprunt suivant ouvre une nouvelle base de données.
[Connexion SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Opérations SQLite en pool](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Un descripteur admin peut se restreindre en accès lecture/écriture/transaction ou en lecture seule. Il peut aussi déléguer explicitement COPY. Le descripteur `DbCopy` résultant porte READ, WRITE et COPY. Il peut se restreindre à `DbRead`. Un descripteur de notification PostgreSQL porte READ et NOTIFY. Créez-en un à partir d’un pool avec `notify_database_from_pool`. Le serveur de base de données applique les privilèges du rôle authentifié pour le texte SQL envoyé par une méthode. [Descripteur de base de données](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Marqueurs de capacité](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Instantanés de catalogue {#catalog-snapshots}

PostgreSQL et MySQL exposent `introspect_schema(conn, schema)` dans le module
`introspect` de chaque adaptateur. Le résultat est un
`core.database.common.schema.SchemaSnapshot`. Utilisez `snapshot.table("", name)`
pour rechercher une table dans le schéma par défaut capturé, ou passez
explicitement un nom de schéma. `schema_diff.diff(before, after)` renvoie une
liste ordonnée de changements et laisse les deux instantanés d’entrée
disponibles pour l’appelant.

Les clés étrangères composites conservent chaque colonne locale appariée à sa
colonne référencée correspondante. L’adaptateur PostgreSQL lit ces paires dans
l’ordre de la contrainte, y compris lorsque la clé étrangère nomme les colonnes
référencées dans un ordre différent de celui de l’index unique.

SQLite expose `introspect(&mut conn)` dans `core.database.sqlite.introspect`.
Il lit la version du moteur depuis `sqlite_version()` et vérifie la classe de
stockage ainsi que la position des champs de catalogue. Une version manquante,
une ligne mal formée ou une table connue sans métadonnées de colonnes renvoie
une erreur de base de données. Le moteur SQL natif ne dispose pas encore de la
génération de lignes pour les PRAGMAs de catalogue ; un instantané complet et
actif du schéma SQLite reste donc indisponible.

### Entrées du journal de migration {#migration-journal-entries}

Le protocole indépendant du fournisseur `MigrationStore` dans
`core.database.common.migrations.store` prend possession du `JournalEntry`
passé à `upsert_entry(entry)` et `execute_step(sql, entry)`. Un adaptateur
peut conserver la ligne dans son journal une fois l’appel terminé. L’instruction
passée à `execute_step` est un `&Text` partagé. L’exécuteur l’emprunte au plan
de migration pour les étapes d’avancement comme pour celles de retour arrière.

L’adaptateur SQLite natif signale `migration_atomicity_unavailable` avant
d’exécuter une étape transactionnelle, car les changements de schéma survivent
au rollback. Avec `transactional` défini à `false`, il exécute le SQL puis
écrit l’entrée de journal. Un échec SQL porte le code `migration_sql` et le
diagnostic SQLite sous-jacent.

### Surface de parité Postgres + MySQL {#postgres-mysql-parity-surface}

Les mêmes motifs architecturaux s’étendent aux autres backends :

| Capacité | SQLite | Postgres | MySQL |
|---|---|---|---|
| Transaction affine | ✓ `Transaction` | ✓ `PgTransaction` | ✓ `MysqlTransaction` |
| Annulation de requête | (sqlite3_interrupt) | ✓ `cancel_running_query` | (KILL — en attente) |
| Pub/sub LISTEN/NOTIFY | (pas d’équiv.) | ✓ `listen` / `notify` / `take_notifications` | (binlog — en attente) |
| Ingestion en masse COPY | (lot transactionnel) | ✓ `copy_in_text_lines` / `copy_out_bytes` | (LOAD DATA — en attente) |
| Requêtes préparées | ✓ `prepare` | ✓ protocole étendu | ✓ `prepare` / `execute_prepared` |
| Sauvegarde en ligne | ✓ `backup_*` | (pg_basebackup — côté serveur) | (mysqldump — côté serveur) |
| Hooks | ✓ commit/rollback/update | (réplication logique — serveur) | (binlog — serveur) |
| Pragma typé | ✓ `pragma_*` | (pas d’équiv.) | (pas d’équiv.) |
| E/S BLOB | ✓ `blob_*` | (objets volumineux — en attente) | (BLOB serveur) |

### `SqliteApiDbError` — type somme étiqueté dans le style SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Deux types d’erreur différents coexistent sous ce module et la différence
importe lors d’un `match`. Celui-ci appartient à loom, dans
`core.database.sqlite.native.l7_api`, et se nomme
**`SqliteApiDbError`**. Le type TRANS-ADAPTATEUR `DbError`
(`core/database/common/error.vr`) est un type somme entièrement différent —
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — et c’est celui que lèvent les adaptateurs Postgres ou
MySQL.

Les adaptateurs peuvent construire un `DbError.QueryFailed` avec un `SqlState`
issu de `SqlState.parse`, qui accepte cinq lettres ASCII majuscules ou
chiffres. `state.code()` emprunte le texte validé. Pour une erreur spécifique
au fournisseur, `AdapterSpecific.new(adapter, code, message, retryable)`
enregistre le code propre à l’adaptateur et son message de diagnostic. Ses
accesseurs `code()` et `message()` empruntent ces valeurs. Les messages
fournisseur peuvent contenir des détails du serveur.

L’adaptateur SQLite préserve le message natif pour `IOERR` et `CANTOPEN`. Tous
deux produisent un `DbError.Adapter` non réessayable. Une contention de verrou
(`BUSY` ou `LOCKED`) autorise une nouvelle tentative. Une instruction
interrompue produit `DbError.Cancelled`, et un échec de contrainte porte le
code SQLSTATE `23000`.

Les services peuvent utiliser `DbError.is_retryable()` pour décider d’une
nouvelle tentative et `as_constraint_violation()` pour obtenir des échecs de
contrainte structurés. La violation renvoyée expose `kind()` et
`detected_at()`, plus `column()` et `predicate()` en option. Un type de
raffinement côté client fournit sa colonne et son prédicat. Une violation côté
serveur déduit son type depuis SQLSTATE et peut fournir un nom de contrainte
entre guillemets dans `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // contention de verrou ; réessayer
    | DbLocked                     // verrou détenu par une autre transaction
    | DbOutOfMemory
    | DbReadonly                   // tentative d’écriture sur connexion en lecture seule
    | DbInterrupted                // annulation par l’utilisateur
    | DbIoError(Text)              // défaillance VFS sous-jacente
    | DbCorrupt(Text)              // violation de somme de contrôle ou de format de page
    | DbFull                       // disque plein
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // violation du contrat d’API (bogue appelable)
    | DbAuthDenied
    | DbBindRange(Int)             // indice de paramètre hors plage
    | DbNotADatabase
    | DbCompileError(CompileError) // analyseur / résolveur / planificateur
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // fonctionnalité SQL pas encore implémentée
```

La correspondance entre les erreurs L6 et `SqliteApiDbError` s’effectue dans
`db_error_from_conn` — `ConnectionError.NotWritable` de L6 devient
`DbReadonly`, `NotAdmin` devient `DbAuthDenied`, et ainsi de suite. Les erreurs
d’exécution VDBE de plus bas niveau sont enveloppées dans `DbStmtError`.

## L0 — système de fichiers virtuel {#l0-virtual-filesystem}

Le protocole `VfsProtocol` abstrait le stockage ; le code de production comme
celui de test dialoguent uniformément avec cette surface.

```verum
public type VfsProtocol is protocol {
    type File;
    fn open(&self, path: &Text, flags: OpenFlags) -> Result<Self.File, VfsError>;
    fn delete(&self, path: &Text, sync_dir: Bool) -> Result<(), VfsError>;
    fn access(&self, path: &Text, kind: AccessKind) -> Result<Bool, VfsError>;
    fn full_pathname(&self, path: &Text) -> Result<Text, VfsError>;
    fn random_bytes(&self, len: Int) -> Result<List<Byte>, VfsError>;
    fn current_time(&self) -> Timestamp;
    fn get_last_error(&self) -> Maybe<VfsError>;
    fn sleep_us(&self, micros: Int);
};
```

Chaque fournisseur déclare son type associé `File`. Les enregistrements
partagés `OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` et `ShmLockFlags`
exposent leurs champs afin que les fournisseurs puissent lire les requêtes et
signaler leurs capacités. `VfsError` expose `kind` et `message` pour permettre
aux appelants de gérer les défaillances de stockage. `flags_default`,
`flags_rwc`, `flags_ro`, `sync_default`, `sync_full` et `device_flags_default`
fournissent les valeurs initiales correspondantes.

| Backend | Rôle |
|---------|------|
| `MemDbVfs` | Pur stockage en mémoire pour bases `:memory:` et exécutions DST |
| `MockVfs` | Injection de pannes — `pwrite_returns_short`, `fsync_fails`, délais planifiés — pour les tests de déterminisme |
| `PosixVfs` | Backend de production Linux / macOS ; `open` + `pread` + `pwrite` + `fsync` + verrouillage consultatif POSIX |
| `Win32Vfs` | En attente — descripteurs de fichiers Win32 + `LockFileEx` |

### Verrouillage SQLite à cinq états {#five-state-sqlite-locking}

La machine à états de verrouillage au niveau fichier de SQLite est modélisée
dans `core.database.sqlite.native.l0_vfs.locking` :

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (lecture)
    Shared --> Reserved: acquire_reserved (intention d'écriture)
    Reserved --> Pending: acquire_pending (attente exclusif)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE` correspondent
aux constantes de décalage en octets de la spécification du format de fichier
SQLite afin que la disposition sur disque reste interopérable avec C-SQLite.

## L1 — pager (acteur) {#l1-pager-actor}

Le pager possède le cache de pages et le journal WAL / rollback. Il s’exécute
comme un acteur supervisé — chaque opération read / write / `begin_tx` /
`commit` passe par une boîte aux lettres typée, ce qui signifie que :

- Les lecteurs concurrents partagent un instantané via le WAL sans se bloquer.
- Une requête mal formée ne fait jamais paniquer l’acteur — des vérifications
  d’invariants s’exécutent avant la validation de la mutation.
- Le checkpointing s’exécute sur son propre acteur frère ; la contre-pression
  passe par la taille de la boîte aux lettres de l’acteur, et non par un mutex
  global.

## L2 — couche d’enregistrements {#l2-record-layer}

Enregistrements encodés en varint avec les règles de coercition « d’affinité de
type » de SQLite (`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). La collation
est enfichable via le protocole `Collation` ; `BINARY`, `NOCASE` et `RTRIM`
sont fournis dans l’arborescence.

## L4 — VDBE {#l4-vdbe}

Le VDBE est une machine virtuelle bytecode SSA à registres — la même machine
abstraite que celle utilisée par l’implémentation C de SQLite. Les programmes
compilés par L5 s’exécutent sur L4 via `PreparedStatement.step()`, qui renvoie
l’une des variantes suivantes :

```verum
public type StepResult is
    | Done                     // instruction terminée
    | Row(Int, Int)            // début de ligne + nombre de colonnes ; appeler column(i) pour lire
    | Yield                    // suspension de coroutine (CTE récursive, déclencheurs)
    | ExecError(Int, Text);    // code d’erreur SQLite étendu + message
```

Le pipeline SSA optionnel relève un programme à registres avec
`lift_vdbe_to_ssa(&program)`. Il renvoie `Result<SsaProgram, Text>`. Un
programme réussi peut être optimisé ou passé à `lower_ssa_to_vdbe`. Lors d’un
branchement ou d’une boucle, une lecture de registre utilise la valeur issue
de l’arête qui est effectivement entrée dans le bloc. Une lecture de registre
avant sa première écriture utilise sa valeur initiale issue de `VdbeState`.
Les états neufs initialisent les registres à `NULL` SQL, et `set_reg` peut
fournir une entrée explicite avant l’exécution. Le relèvement renvoie une
erreur avec l’adresse de l’instruction lorsqu’il rencontre une opération non
prise en charge, telle qu’une liaison de paramètre positionnel.

## L5 — frontal SQL {#l5-sql-frontend}

Pipeline classique : lexeur → analyseur syntaxique → AST → résolveur (liaison
de noms + affinité de type) → planificateur (modèle de coût sur l’espace de
recherche) → génération de code (bytecode VDBE). Couvre actuellement :

| Catégorie | Surface |
|-----------|---------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (jointures, sous-requêtes, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Expressions | arithmétique, comparaison, `IS NULL`, `IN (…)`, `CASE … WHEN`, fonctions scalaires intégrées |

L’analyseur syntaxique SQL natif accepte `ON CONFLICT … DO NOTHING` et
`ON CONFLICT … DO UPDATE SET …` dans un `INSERT`. Il préserve l’ordre des
clauses de conflit, leurs prédicats `WHERE`, ainsi que des expressions telles
que `excluded.name`. L’exécution de l’une ou l’autre forme via la base de
données native renvoie une erreur de planification avant qu’aucune ligne ne
soit modifiée.

Les fonctionnalités SQL étendues (CTE récursive, `WITHIN GROUP`, `OVER (…)`,
FTS, RTree) sont exposées à travers le catalogue `core.database.sqlite.native`
— le moteur reconnaît la forme des mots-clés et renvoie un diagnostic structuré
de *fonctionnalité non prise en charge* afin que les appelants puissent le
détecter et basculer sur une solution de repli plutôt que de planter en milieu
de requête.

## L6 — session {#l6-session}

`Connection` détient :

- le `SqliteFile` ouvert (via L0)
- le descripteur du pager (référence d’acteur)
- un `SchemaCache` — catalogue en mémoire des tables / index / déclencheurs,
  mis à jour par le DDL
- la machine à états transactionnelle (`TxState.Autocommit` / `Deferred` /
  `Immediate` / `Exclusive`)

`PreparedStatement.sql_text()` emprunte le SQL d’origine au programme compilé.
Il préserve les espaces et les commentaires entre les réinitialisations de
requête. SQLite résout chaque nom de table par rapport au catalogue de la
connexion lorsqu’il prépare une requête. Les lectures, insertions, mises à jour
et suppressions ciblent les lignes de cette table. Une requête composée peut
lire plusieurs tables sur la même connexion. Chaque requête préparée lit un
instantané des lignes en mémoire pour ses racines de table. Fermer ou rouvrir
un curseur préserve les modifications de la requête. Une fois qu’un rédacteur
manuel atteint `StepResult.Done`, passez la requête à
`Database.flush_statement`. Elle renvoie la requête en cas de succès. Une
requête en échec laisse intactes les lignes de la connexion. Si une autre
requête a modifié la même racine, préparez de nouveau le rédacteur à partir
des dernières lignes.

L’API transactionnelle de la connexion restaure ses lignes en mémoire lors d’un
rollback et les conserve lors d’un commit. Le curseur en mémoire identifie une
ligne de table par sa position. Supprimer une ligne précédente peut modifier le
ROWID rapporté de la ligne.

### Fournisseurs de tables virtuelles {#virtual-table-providers}

Un fournisseur implémente `VirtualTable` depuis `core.database.sqlite.native.vtabs.protocol`.
Ses méthodes `create` et `connect` renvoient un `VtabSchema` décrivant les
colonnes, leurs affinités et quelles colonnes sont cachées. Dans `best_index`,
le fournisseur lit les contraintes et l’ordre demandé depuis `IndexInfo`. Pour
chaque contrainte qu’il accepte, il renseigne l’entrée `constraint_usage`
correspondante. Un `arg_slot` positif attribue un argument indexé à partir de
un à la méthode `filter` du curseur. Zéro laisse la contrainte inutilisée. Ne
définissez `omit` que lorsque le curseur applique lui-même la contrainte.

## Observabilité {#observability}

Chaque couche émet des spans de traçage :

| Couche | Nom du span |
|--------|-------------|
| L7 | `db.prepare`, `db.execute`, `db.query` |
| L5 | `sql.compile`, `sql.plan` |
| L4 | `vdbe.run`, `vdbe.opcode.<NAME>` (conditionné par SQLITE_DEBUG) |
| L1 | `pager.read`, `pager.write`, `pager.checkpoint`, `wal.append` |
| L0 | `vfs.read`, `vfs.write`, `vfs.fsync` |

Compteurs de métriques :

- `db_query_total{kind="select|dml|ddl|tx"}`
- `db_query_duration_seconds` (histogramme)
- `pager_cache_hits_total`, `pager_cache_misses_total`, `pager_wal_frames_total`
- `wal_checkpoint_duration_seconds`

## Inventaire des catalogues {#catalogue-inventory}

En plus des huit couches d’exécution, loom embarque environ 360 modules de
*catalogue* — des définitions pures de données et de prédicats couvrant la
surface de SQLite. Chaque catalogue encode une fonctionnalité bien connue (un
pragma, une API C, une fonction SQL intégrée, une famille d’opcodes) sous
forme de types sommes typés + classificateurs + assistants purs, afin que le
planificateur, le VDBE et l’API puissent les citer littéralement et que la
suite de conformité puisse fixer des octets, codes et valeurs par défaut
concrets.

Les catalogues sont organisés de manière souple par thème :

| Thème | Exemples | Nombre |
|-------|----------|--------|
| **Surface C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` | ~80 |
| **PRAGMAs** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` | ~30 |
| **Opérateurs SQL / fonctions intégrées** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` | ~25 |
| **Aspects vtab** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `fts5_offsets_fn_api`, `dbpage_writeguard_api` | ~25 |
| **Éléments planificateur / VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` | ~30 |
| **Mécanismes internes Pager / WAL / B-tree** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `xshm_barrier_doc`, `lock_modes`, `iocap_flags` | ~30 |
| **Session / changeset / RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` | ~15 |
| **Extensions JSON1 / FTS5 / RTree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` | ~15 |
| **Encodage / valeurs / types** | `varint_encode_api`, `serial_type_api`, `record_*`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `expr_collation_carry`, `unicode_class_collations`, `utf16_codec` | ~20 |
| **Surface DDL / DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api`, `pragma_*` | ~50 |
| **Diagnostics / introspection** | `dbstatus_op_codes`, `db_status_api`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `cell_size_check_pragma`, `eqp_node_emitter`, `bytecode_vtab_row_shape`, `random_vtab_api`, `random_bytes_stream_api`, `dbsig_path_helper`, `print_format_api`, `printf_api`, `sqlite3_str_builder_api`, `bytecode_vtab_api`, `column_origin_name_api` | ~25 |
| **Divers / catalogues des vagues 1-30** | `sqlar_api`, `csv_vtab_api`, `dbpage_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `iocap_flags`, `shm_flags`, `access_flags`, `sync_flags`, `lock_modes`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `scanstatus_v2`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api`, `master_journal_api`, `transition_table_api` | ~40 |

Le constructeur de chaînes SQLite compte en octets. Si un ajout dépasse sa
limite, le constructeur conserve le contenu précédent et signale
`SQLITE_TOOBIG`. Les ajouts suivants conservent cette erreur jusqu’à `reset`.
Cela s’applique aussi bien aux ajouts de texte qu’aux répétitions d’octets
individuels.

Utilisez `finish_bytes` pour prendre possession de la liste d’octets, y compris
les NUL intégrés ou l’UTF-8 invalide. Utilisez `finish` pour lire un résultat
textuel. Il valide les octets accumulés et renvoie `FErr(SQLITE_MISMATCH)` en
cas d’UTF-8 invalide.

## Inventaire des fichiers couche par couche {#layer-by-layer-file-inventory}

| Couche | Fichiers | Points clés |
|--------|----------|-------------|
| **L0 VFS**       | 9   | `posix_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr` |
| **L1 Pager**     | 12  | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `journal/` |
| **L2 Record**    | 7   | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | 7   | `btree.vr`, `cursor.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `integrity.vr` |
| **L4 VDBE**      | 7   | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr` |
| **L5 SQL**       | 15  | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | 5   | `connection.vr`, `statement.vr`, `schema_cache.vr`, `bridge.vr` |
| **L7 API**       | 2   | `database.vr` |

Le moteur totalise environ 62 fichiers ; en incluant les catalogues et les
assistants, l’arborescence complète compatible SQLite compte environ
1 400 fichiers.

## Conventions de nommage {#naming-conventions}

Les auteurs de catalogues suivent une discipline de nommage réduite mais
stricte qui maintient le graphe d’imports propre et empêche tout masquage
accidentel des types de la stdlib :

1. **Noms réservés — ne jamais réutiliser comme type de catalogue.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, ainsi que les
   constructeurs de variante `Ok`, `Err`, `Some`, `None`. Un
   `public type Result is | RNull | RText` dans un catalogue masque
   silencieusement `core.Result<T, E>` pour tout module frère qui importe les
   deux, et le message d’erreur en aval est « Unknown variant constructor 'Ok'.
   Available variants: [RNull, RText] » — facile à manquer. Utilisez un nom
   préfixé par le projet tel que `JournalSizeResult`, `OctetLengthResult`,
   `CacheflushResult`.
2. **Noms de modules — singulier, snake_case, ≤ 24 caractères.** Préférez
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`) lorsque le module reflète une surface
   C-API, ou `<feature>_<piece>` (`json_group_array_fn`, `wal_frame_layout`)
   lorsqu’il reflète une fonctionnalité.
3. **Variantes — préfixées par domaine.** Une énumération `Mode` susceptible de
   coexister avec un autre `Mode` issu d’un module frère reçoit des variantes
   préfixées : `LmNormal` / `LmExclusive` pour `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` pour `journal_mode_pragma_api.JournalMode`.
4. **Nom de sous-module `mod_`** lorsque le nom naturel (`mod`, `module`,
   `iter`, `next`) entre en collision avec un mot-clé Verum ou un protocole de
   la stdlib — voir `concat_ws_fn.fn_`, `format_fn.spec_`.

Un garde-fou parcourt l’arborescence des catalogues à chaque exécution CI et
échoue lorsqu’un nom réservé quelconque est redéfini.

## Compilation et couverture {#build-coverage}

| Surface | Couverture |
|---------|------------|
| Catalogues / surface typée | ~1 400 fichiers `.vr`, ~368 modules de catalogue à travers 8 couches moteur ; 511 tests rapides `@test: typecheck-pass` au vert |
| Tests de conformité à l’exécution | 5 tests rapides `@test: run-*` : `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr`, `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Corpus différentiel face à C-SQLite | 4 jeux d’essai SQL dans `vcs/differential/sqlite/cross-impl/sql/` (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) ; pilote dans `vcs/differential/sqlite/compare.sh` |
| Bancs de performance | 1 jeu d’essai macro dans `vcs/benchmarks/macro/db_query.vr` |
| Vérification | `@verify` décharge les invariants d’équilibrage B-tree + d’en-tête WAL |

## Hygiène de compilation {#build-hygiene}

Deux garde-fous CI appliquent les invariants les plus structurants :

1. **Hygiène de nommage.** Un garde-fou CI parcourt
   `core/database/sqlite/native/` et échoue lorsqu’un catalogue définit
   `public type X is …` pour tout nom appartenant à
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err, Some, None}`
   — tous résident dans la stdlib et créent un masquage silencieux lorsqu’ils
   sont redéfinis.

2. **Déterminisme de la génération de code VBC (Verum Bytecode).** Un
   garde-fou CI lance deux processus enfants `vtest` sur un jeu d’essai fixe
   et vérifie des signatures `(exit code, stderr)` identiques octet pour octet.
   La conception à deux processus est délibérée — chaque enfant reçoit une
   graine de table de hachage neuve, de sorte que toute itération non triée
   nouvellement introduite dans le pipeline de génération de code déclenche le
   test.

## Limitations connues {#known-limitations}

* **Aller-retour multi-pages du pager** — `memdb_pager_roundtrip.vr` est
  déclaré `@test: typecheck-pass` plutôt que `run-*` : l’aller-retour
  multi-pages ne se termine pas dans le contrôle enregistré. La vérification de
  types a pris moins d’une seconde, mais l’exécution n’a produit aucune sortie
  en trois minutes, y compris le premier `print` dans `main`. La cause reste
  non identifiée ; cela n’établit pas un goulot d’étranglement du pager ou de
  la croissance des collections.

  Un contrôle distinct sur `List<Byte>.push` à 512 000 éléments s’est terminé
  en quelques secondes à un chiffre. Reproduisez la comparaison avec :

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Ce sont des contrôles enregistrés, et non une garantie de performance. Le
  contrôle monopage `page_roundtrip.vr` s’est terminé ; il n’établit pas la
  couverture multi-pages.

* **`PosixVfs`** — prêt pour la production : les chemins vers des bases
  réelles passent par `safe_open_raw` pour contourner une récursion de
  l’interpréteur de Niveau 0 lors de la coercition de paramètre `&[Byte]`.
  Les 5 primitives L0 critiques (`random_bytes`, `current_time`, `file_size`,
  `truncate`, `access`) sont câblées sur de vrais appels système ;
  l’intégration de `core.sys.locking` et `core.sys.durability` est en place.
  Le chemin shm (`MappedFileShm`) pour le WAL-index interprocessus reste en
  attente.

* **Parité de format de fichier avec C-SQLite** — un banc de diagnostic
  local ignoré par Git ouvre de vrais fichiers SQLite 3.x de bout en bout via
  le chemin VFS de production ; l’enchaînement complet
  `parse_header → schema_walker → SELECT` constitue la prochaine étape de
  diagnostic (DIAG-3..6 dans la file des tâches).

* **Coercition de paramètre `&[T]` dans l’interpréteur VBC** — l’interpréteur
  de Niveau 0 récurse jusqu’à une profondeur de 16384 lors du passage d’une
  tranche (`slice`) comme argument de fonction. Contournement : fournir un
  point d’entrée parallèle `_raw` qui prend `&Byte` au lieu de `&[Byte]` ;
  `PosixVfs.open` passe par `safe_open_raw` pour cette raison. Le correctif
  véritable réside dans la machinerie de passage d’argument de tranche VBC —
  en attente de RUNTIME-3-DEEPER.

* **Méthodes de blocs `implement` inter-modules de la stdlib.** La fonction
  `compile_module_items_lenient` de la génération de code VBC peut ignorer
  silencieusement des méthodes de blocs d’implémentation dont les corps
  référencent des fonctions inter-modules qui ne sont pas dans la portée au
  site d’appel. Les méthodes ignorées apparaissent au chargement du module sous
  la forme d’avertissements du type

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Contournement : ajoutez le module manquant à la liste `mount` du
  consommateur (par exemple, `mount core.database.sqlite.native.l5_sql.{parse_one}`
  à côté de `mount core.database.sqlite.native.l7_api.*`).

## Voir aussi {#see-also}

- [`Loom — SQLite engine deep-dive`](./database-sqlite-architecture) —
  dissection couche par couche de la pile à huit strates depuis L0 (VFS)
  jusqu’à L7 (API publique), les contrats réels portés par chaque frontière
  montante et la surface de catalogues qui accompagne le moteur.
- [`core.database.postgres`](./database-postgres) — pilote PostgreSQL v3 en
  pur Verum : SCRAM-SHA-256, protocole étendu, `PgTransaction` affine,
  annulation de requête, LISTEN/NOTIFY, diffusion COPY.
- [`core.database.mysql`](./database-mysql) — pilote MySQL 8.0 en protocole
  binaire en pur Verum : `caching_sha2_password`, requêtes préparées
  COM_STMT_PREPARE, `MysqlTransaction` affine.
- [`stdlib/encoding`](/fr/docs/stdlib/encoding) — où réside le codec varint.
- [`stdlib/runtime`](/fr/docs/stdlib/runtime) — primitives d’arbre de
  supervision utilisées par l’acteur pager.
- [`stdlib/mem`](/fr/docs/stdlib/mem) — arène CBGR soutenant le cache de
  pages.
