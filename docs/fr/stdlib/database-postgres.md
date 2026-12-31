---
sidebar_position: 42
title: "core.database.postgres — pilote PostgreSQL en pur Verum"
description: "Implémentation en pur Verum du protocole réseau PostgreSQL v3 — sans libpq ni shim FFI. Transactions affines, annulation de requêtes, LISTEN/NOTIFY, flux COPY, authentification SCRAM-SHA-256, protocole étendu avec cache de requêtes préparées."
status: partial
status_detail: "Anneau 5 (domaine). La couverture sous l'interpréteur dans core-tests/database/postgres inclut auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* et async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database} ; les E/S réseau en direct et la parité AOT native nécessitent une validation séparée."
locale: "fr"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/fr/docs/stdlib/database-postgres"
---

# `core.database.postgres` — pilote PostgreSQL en pur Verum {#core-database-postgres-pure-verum-postgresql-driver}

**Anneau 5 (`domain`) — Pilote du protocole filaire PostgreSQL v3 en pur Verum**

`core.database.postgres` — nom de code **spindle (backend Postgres)** —
est une implémentation en pur Verum du protocole réseau PostgreSQL v3.
L'encodeur et le décodeur du protocole sont écrits en Verum, sans shim
FFI `libpq`. Cela ne supprime pas les dépendances de
l'[environnement d'exécution réseau](./net.md) sous-jacent.

L'adaptateur implémente les protocoles inter-fournisseurs définis dans
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction`
affine, `Pool`, `Row`, `Params`) afin que le code des gestionnaires soit
portable entre les backends SQLite / Postgres / MySQL — voir
[le tableau de capacités inter-fournisseurs](./database#postgres-mysql-parity-surface).

## Choisir une surface du pilote PostgreSQL {#choosing-a-postgres-driver-surface}

| Besoin | Utiliser | Surface principale |
| --- | --- | --- |
| Requêtes synchrones sur connexion unique, authentification SCRAM et mise en pool explicite | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Requêtes asynchrones non bloquantes, pools de connexions et descripteurs de base typés | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Transactions ACID explicites ou délimitées par rappel et points de sauvegarde | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Requêtes préparées à haut débit, pipelining côté client et `COPY` en masse | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Notifications pub/sub en temps réel (`LISTEN`/`NOTIFY`), sauvegardes de base et CDC logique | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Code indépendant du fournisseur portable entre SQLite, PostgreSQL et MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Démarrage rapide {#quick-start}

### Constructeur de configuration pur (exécutable sans serveur de base de données) {#pure-pg-config}

```verum
mount core.database.postgres.{PgConfig};

fn main() {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let dev = PgConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"pg config ok: {label}\n");
}
```

### Connexion et exécution d’une requête {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.postgres.{PgConfig, connect};

fn ping_postgres() -> Result<(), DbError> {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Couches architecturales {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API PUBLIQUE         PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSION              cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  PROTOCOLE ÉTENDU     Parse / Bind / Execute / Sync ;    │
│                          cache préparé par connexion        │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 SCRAM-SHA-256-PLUS, liaison canal  │
├─────────────────────────────────────────────────────────────┤
│ L3  TRAMES RÉSEAU        types frontend / backend / message │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  via core.net.tls                   │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  via core.net.tcp.TcpStream         │
└─────────────────────────────────────────────────────────────┘
```

## Ouverture d'une connexion {#opening-a-connection}

Les connexions en clair sous l'interpréteur prennent en charge
l'authentification SCRAM, les requêtes préparées, les paramètres binaires
et textuels, la reprise après erreur SQL et la fermeture explicite. Le
rejet d'authentification et le refus TLS libèrent également leurs sockets TCP.

La validation sous l'interpréteur couvre le chemin de stockage PostgreSQL
du registre : écritures et lectures entre processus distincts, octets
stockés exacts, réessais identiques, enregistrements conflictuels et
écrivains concurrents sous un rôle éditeur restreint. Cela établit le
comportement de stockage testé ; la publication HTTP complète, la reprise
après panne et la réutilisation prolongée de sessions en pool nécessitent
encore une validation applicative. La publication de registre adossée à
PostgreSQL n'est pas prête pour la production. La compilation native
rejette encore les lectures de tableaux compacts à travers le flot de
contrôle. Les connexions TLS nécessitent une validation de bout en bout séparée.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` prend les cinq champs de connexion de manière positionnelle.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Ou, pour une instance locale jetable :
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Un `PgConfig` possédé implémente `Send` et peut être déplacé vers le thread qui ouvre la connexion.

`AsyncPgPool.launch` accepte un maximum positif et un minimum compris
entre zéro et ce maximum. Un minimum de zéro démarre un pool vide et
diffère la première connexion jusqu'à l'acquisition. Une taille invalide
renvoie l'erreur d'adaptateur `ASYNC_POOL` avant d'ouvrir une connexion.

Les acquisitions synchrones sur `PgPool` exigent une libération explicite
en état sain ou une mise au rebut. Les gardes asynchrones ont des chemins
de retour distincts par canal ; le nettoyage automatique n'est pas établi
par leur déclaration affine. Voir
[pools de connexions et libération](./database#connection-pools-and-release).

`async_database_from_pool(pool)` renvoie un `Database<AsyncPgPool, DbReadWriteTx>`.
Importez `AsyncPgTransactions` depuis `core.database.postgres` pour appeler
`begin().await` ou `begin_with_opts(&opts).await`. Les deux renvoient un
`AsyncPgTxScope`. Exécutez les instructions sur `tx.conn_ref()` et
terminez la portée avec `tx.commit().await` ou `tx.rollback().await`.

Importez `AsyncPgReadDatabase` pour `query_simple` et `AsyncPgWriteDatabase`
pour `execute_simple`. Un descripteur `DbRead` peut interroger des lignes.
Le démarrage d'une transaction exige `CanTx`, et l'exécution d'une écriture
exige `CanWrite`.

## `PgTransaction` affine {#affine-pgtransaction}

`PgTransaction` suit la même discipline affine déclarée que le descripteur
SQLite : au plus une utilisation consommatrice, sans exigence `@must_consume`.
Les appelants doivent terminer les transactions manuelles via `commit_tx` ou
`rollback_tx` et gérer les erreurs ; un descripteur inutilisé n'est pas
rejeté du simple fait qu'il est affine. Voir
[propriété des transactions et limites de nettoyage](./database#affine-transaction).

`with_transaction` tente une validation (commit) après que le rappel a
renvoyé `Ok`, ou une annulation (rollback) au mieux après `Err`. Un échec
de rollback ne remplace pas l'erreur initiale du corps. Le nettoyage en cas
de panique ou d'annulation n'est garanti ni par cet assistant ni par la
déclaration affine.

L'API de transaction asynchrone renvoie un `AsyncPgTransaction` après que
l'acteur de connexion a acquitté `BEGIN`. La validation et l'annulation
consomment ce jeton. Les assistants de transaction et de point de sauvegarde
renvoient une erreur d'adaptateur avec le code `ACTOR_CLOSED` si la boîte
aux lettres rejette une requête ou si le canal de réponse se ferme. Si une
réponse est perdue après soumission, l'appelant ne peut pas déduire l'issue
en base de données à partir de cette erreur.

`core.database.postgres.async_connection.connect(&cfg, capacity).await`
renvoie le descripteur une fois que le serveur atteint `ReadyForQuery`.
Les clones soumettent les requêtes à la même session primaire.
`execute(&sql).await` renvoie l'étiquette de commande du serveur.
`cancel_running_query().await` ouvre un socket séparé et envoie
l'identifiant de processus et le secret issus de `BackendKeyData`. Si le
serveur a omis la clé, l'annulation renvoie `CANCEL_NO_KEY`.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Recommandé — combinateur à rappel.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` garde ses champs privés et construit les options de transaction via `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)` et `.with_deferrable(...)` :

| Option | Valeurs |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (par défaut), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (par défaut), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (par défaut), `PgDfDeferrable`, `PgDfNotDeferrable` |

Défense en profondeur : `commit_tx` vérifie `conn.tx_status()` (piloté par
chaque `ReadyForQuery` côté serveur) et refuse de s'exécuter si la
connexion est dans l'état `TxFailedTransaction` (Postgres exige `ROLLBACK`
après erreur) ou `TxIdle` (aucune transaction en cours) — il remonte
`DbMisuse(...)` plutôt que d'émettre un `NOTICE` d'avertissement silencieux.

`rollback_tx` renvoie `Ok` immédiatement pour `TxIdle`, état dans lequel le
serveur a déjà terminé la transaction. Sinon, il envoie `ROLLBACK`, ce qui
peut échouer. Les deux fonctions terminales consomment le descripteur même
lorsqu'elles renvoient une erreur ; récupérez ou mettez au rebut la connexion
avant réutilisation au lieu d'essayer de réutiliser ce jeton. Dans le code
manuel, traitez les erreurs de requête avant de retourner afin qu'un `?`
précoce n'omette pas la tentative de rollback.

## Annulation de requête {#query-cancellation}

Protocole Postgres §6.1.7 : l'annulation doit transiter sur une connexion
TCP *séparée* (le socket d'origine est occupé par la requête active).
Le pilote capture `(process_id, secret_key)` depuis la trame de démarrage
`BackendKeyData` et propose deux points d'entrée :

```verum
// Pratique — utilise le backend_key stocké sur la connexion.
conn.cancel_running_query(&"localhost", 5432)?;

// Autonome — pour les appelants qui détiennent le tuple hors d'une PgConnection
// (réservations de pool, chiens de garde superviseurs, rejeu de journaux d'audit).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Passez `Maybe.Some(local_addr)` pour lier le socket d'annulation à un point
de terminaison local. Avec `Maybe.None`, le système d'exploitation choisit
l'adresse source. Les deux formes résolvent conjointement le nom d'hôte et
le port, y compris les littéraux IPv6. Un retour réussi signifie que le
pilote a écrit la requête complète. PostgreSQL n'envoie aucune réponse et
peut déjà avoir terminé la requête.

`PgConnection.cancel_running_query` utilise l'adresse IP locale de la
connexion primaire et l'identifiant d'interface IPv6 lorsqu'ils sont
disponibles. Le système d'exploitation alloue un port local distinct pour
le socket d'annulation afin que la session primaire puisse rester connectée.

## LISTEN / NOTIFY {#listen-notify}

```verum
// S'abonner.
conn.listen(&"orders_channel")?;

// Publier (échappe les apostrophes simples de la charge utile selon le standard SQL).
conn.notify(&"orders_channel", &"order_id=42")?;

// Drainer toutes les entrées NotificationResponse en attente au niveau filaire.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Bloquer jusqu'à ce qu'au moins une notification arrive sur la connexion.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` est la trame filaire interne (ses champs sont privés et ses accesseurs ont une portée limitée à `core.database.postgres`). Pour une publication/abonnement au niveau applicatif avec les champs publics `channel`, `payload` et `sender_pid` sur `Notification`, utilisez `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (synchrone) ou `connect_listener_async` / `AsyncPgListener` (asynchrone, voir [Écouteurs asynchrones et sauvegardes de base](#asynchronous-listeners-and-base-backups)).

Implémentation : `read_message` démultiplexe automatiquement les trames
`BmNotification(...)` dans `conn.notifications` chaque fois que le serveur
en pousse une entre les échanges de requêtes. Les appelants de haut niveau
ne voient que des flux de réponses synchrones ; les notifications
s'accumulent de manière transparente.

## COPY FROM / TO — flux en masse {#copy-from-to-bulk-streaming}

5 à 10× plus rapide que même des `INSERT` pipelinés pour l'ingestion en
masse, car le serveur évite les allers-retours Parse+Bind par ligne :

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Ingestion en masse — une ligne par entrée List<Text>, séparée par des tabulations.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Exportation en masse.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Méthodes du pilote sur `PgConnection` (bas niveau) :

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — ajoute automatiquement les retours à la ligne
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — interrompt en cours de flux
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## Authentification SCRAM-SHA-256-PLUS {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` implémente SCRAM-SHA-256 et vérifie
la signature du serveur avant que l'authentification ne réussisse. Lorsque
TLS est actif et que le serveur propose `SCRAM-SHA-256-PLUS`, le pilote
utilise le hachage du certificat serveur pour la liaison de canal ;
l'absence de hachage de certificat fait échouer l'authentification.

Le client exige des attributs de nonce, de sel et d'itération ordonnés,
rejette les extensions obligatoires non prises en charge ainsi que les
attributs d'authentification dupliqués, et exige que le nonce serveur
prolonge le nonce client. Les défis mal formés laissent le client dans son
état d'échec. Des vecteurs cryptographiques indépendants couvrent les
preuves simples, les preuves liées au canal et la vérification du serveur.

Les défis en mot de passe en clair et MD5 sont rejetés à l'exécution. Un
serveur utilisant `trust` peut envoyer un succès d'authentification sans
défi de mot de passe ; configurez le serveur pour exiger SCRAM. Il
n'existe aucune option `@allow_legacy_auth`.

`PgConfig.with_connect_timeout_ms(ms)` définit le délai maximal de
connexion TCP sur l'ensemble des adresses résolues. Zéro sélectionne des
tentatives de connexion TCP bloquantes. La négociation TLS et
l'authentification SCRAM utilisent les lectures et écritures bloquantes du
flux connecté.

`PtmDisable` utilise du texte en clair. Les autres modes envoient d'abord
un `SSLRequest` sur la connexion TCP. `PtmAllow` accepte un refus du
serveur en clair. Les autres modes signalent `TLS_REJECTED_BY_SERVER`
lorsque le serveur refuse TLS. Si le serveur accepte et que le fournisseur
TLS échoue, le pilote signale `TLS_HANDSHAKE_FAILED`. `PtmVerifyCa` et
`PtmVerifyFull` demandent tous deux une vérification complète du certificat,
y compris du nom d'hôte.

## Protocole étendu {#extended-protocol}

`core.database.postgres.extended` couvre Parse / Bind / Describe /
Execute / Sync. Le cache LRU par connexion dans
`core.database.postgres.pg_stmt_cache` conserve 128 requêtes préparées par
défaut. Un succès dans le cache évite Parse.

`PgStmtCache.lookup(&sql)` et `invalidate(&sql)` comparent le texte SQL
d'origine. Les espaces à l'intérieur d'une valeur entre guillemets sont
significatifs. `insert(statement)` utilise le SQL enregistré par la
requête préparée et renvoie tout descripteur serveur évincé pour que
l'appelant le ferme.

Utilisez une `AsyncPgPreparedSession` avec une seule connexion physique,
y compris les clones de son descripteur asynchrone. Si une exécution signale
SQLSTATE `26000` (`invalid_sql_statement_name`), `query_cached` prépare de
nouveau le SQL et l'exécute une fois avec les paramètres typés d'origine.
Un second `26000` ou toute autre erreur d'exécution remonte à l'appelant.

### Lots en pipeline {#pipeline-batches}

`PgPipeline.submit` accepte la requête encodée et renvoie un
`PipelineHandle` affine. Le pilote de connexion écrit un lot terminé par
un unique `Sync` et achemine les réponses vers leurs descripteurs dans
l'ordre de soumission. Après avoir pompé la connexion, appelez
`handle.wait()` une fois pour récupérer son résultat. Les descripteurs
peuvent être collectés dans un ordre différent de celui de soumission.

Au niveau réseau, `flush_into` renvoie zéro tant qu'un tour `Sync` est en
cours. Un `ErrorResponse` parvient à l'instruction qui a échoué. À
`ReadyForQuery`, les instructions suivantes envoyées dans le même lot
reçoivent `PIPELINE_ABORTED`. Les instructions mises en file après le
vidage restent disponibles pour le lot suivant. Un `ReadyForQuery`
prématuré avec une réponse terminale manquante produit
`PIPELINE_INCOMPLETE` pour les instructions concernées. La fermeture ou la
destruction du pipeline réveille les descripteurs en attente.

## Surface du protocole réseau {#wire-protocol-surface}

Les constructeurs et analyseurs de trames résident sous `core.database.postgres.wire` :

| Module | Surface |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` lit une trame préfixée par sa longueur. `into_frame()` renvoie le `PgFrame` décodé. `into_parts()` renvoie la trame et le nombre d'octets d'entrée consommés, y compris l'étiquette et le champ de longueur. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, assistants SCRAM |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage` ; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / etc. |
| `wire.types` | constantes d'octet `BE_*` / `FE_*`, octets d'état `TX_*`, sous-codes SASL `AUTH_*` |

Dans un `DataRow`, une longueur de colonne de `-1` désigne SQL NULL et une
longueur de zéro désigne une valeur vide présente. Les deux décodeurs de
lignes rejettent les colonnes tronquées, les autres longueurs négatives et
les octets excédentaires après les colonnes déclarées. `parse_data_row_arena(payload, formats, arena)`
décode chaque colonne non NULL dans la `SpindleArena` de la connexion sous
forme d'`ArenaSlice` encapsulé dans une `ArenaWireRow`, en s'exécutant dans
un `ArenaScope` par ligne afin qu'une ligne en échec annule ses allocations
partielles.

Lisez les lignes adossées à une arène avec la même `SpindleArena` qui les a
produites. Parce que `SpindleArena` délègue à la croissance par blocs
épinglés de `GenerationalArena`, l'agrandissement de l'arène alloue un
nouveau bloc et épingle les blocs précédents sur place au lieu de déplacer
ou de libérer la mémoire antérieure ; les valeurs `ArenaSlice` décodées et
les résultats `ArenaWireRow` restent vivants à leurs adresses sous-jacentes
à travers la croissance au sein d'une même ligne comme sur plusieurs lignes.
L'abandon d'une portée de requête (`ArenaScope.discard` / `with_query_scope`)
rembobine l'instantané à travers tous les blocs ajoutés dans cette portée et
expire les allocations qui y ont été effectuées (y compris les champs vides
présents), tout en laissant lisibles les allocations des portées antérieures.
La réinitialisation (`SpindleArena.reset()`, exécutée lorsqu'une connexion en
pool est libérée en état sain) libère les blocs retirés, réutilise le tampon
actif et fait avancer la génération partagée de sorte que chaque `ArenaSlice`
et `ArenaWireRow` antérieur devient périmé ; `destroy()` libère tous les
blocs et invalide toutes les tranches. Pour conserver des octets de colonne
au-delà d'un rembobinage de portée ou d'une réinitialisation d'arène, appelez
`slice.to_owned(&arena)` tant que la tranche est active.

## Codecs de types binaires {#binary-type-codecs}

`core.database.postgres.wire.codec` embarque le codec binaire au niveau réseau
pour les types scalaires, tableaux, plages et composites intégrés de PostgreSQL.
Le codec sépare les chemins d'encodage et de décodage
afin que la liaison de paramètres (valeur Verum → octets PG) et le décodage
de lignes (octets PG → valeur Verum) puissent évoluer indépendamment par type.

La table de répartition `supports_binary` renvoie `true` pour chaque type
pris en charge par le chemin binaire ; les types absents de la table se
rabattent sur la représentation textuelle `FmtText` afin que la connexion
ne reste jamais bloquée sur un OID exotique.

### Matrice de couverture {#coverage-matrix}

| Type PG                  | Décodage | Encodage | Remarques |
|--------------------------|----------|----------|-----------|
| `BOOL` / `BYTEA`         | ✓        | ✓        | Transmission directe. |
| `INT2` / `INT4` / `INT8` | ✓        | ✓        | Ordre d'octets réseau. |
| `FLOAT4` / `FLOAT8`      | ✓        | ✓        | IEEE 754. |
| `TEXT` / `VARCHAR`       | ✓        | ✓        | UTF-8. |
| `UUID`                   | ✓        | ✓        | 16 octets. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓     | Époque Postgres à précision µs. |
| `INTERVAL`               | ✓        | ✓        | Triplet (mois, jours, µs). |
| `JSON` / `JSONB`         | ✓        | ✓        | Octet de version JSONB préservé. |
| `INET` / `CIDR`          | ✓        | ✓        | Octet de famille + préfixe. |
| **`NUMERIC`**            | ✓        | ✓        | Chemin rapide entier plus encodeurs binaires `Decimal` / `BigDecimal` / texte. |
| **`tsvector`**           | ✓        | —        | Décodage binaire ; encodage côté serveur via `to_tsvector`. |
| **`composite` / `record`** | ✓      | ✓        | `(type_oid, ArenaSlice)` par champ via `decode_composite` / `encode_composite`. |
| **`array<T>`** pour tout `T` ci-dessus | ✓ | ✓ | En-tête + répartition par élément. |
| `range<T>`               | ✓        | ✓        | `(lower, upper, flags)`. |

Les codecs réseau couvrent les types scalaires, tableaux et composites
intégrés de PostgreSQL, y compris `NUMERIC` et `tsvector`. La liaison de
paramètres utilise ces codecs sans se rabattre sur `FmtText` pour les types
intégrés.

### Paramètres numériques {#numeric-parameters}

Utilisez `encode_numeric_from_int` pour les nombres entiers. Les encodeurs
décimal et textuel acceptent le même tampon de sortie et l'arène de
connexion mutable. Chacun renvoie un booléen indiquant si le paramètre a
été écrit. Le décodeur binaire prend la tranche d'entrée et son arène.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Lecture d'un vecteur de recherche textuelle {#reading-a-text-search-vector}

Appelez `decode_tsvector(&slice, &arena)` et utilisez `lexemes()` sur le
vecteur renvoyé. Chaque lexème expose son texte sous forme de tranche
d'arène et ses positions sous forme de séquence empruntée. Un lexème
dépouillé (stripped) possède une séquence vide. Les positions PostgreSQL
comptent les mots à partir de un. Les poids D, C, B et A ont
respectivement les valeurs 0, 1, 2 et 3.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Champs composites {#composite-fields}

Appelez `decode_composite(&slice, &arena)` pour lire un enregistrement
binaire. La valeur décodée expose `field_count()` et `into_fields()`.
Chaque champ fournit son OID de type PostgreSQL via `type_oid()`. Sa
méthode consommatrice `into_parts()` renvoie l'OID et une tranche d'arène
optionnelle. Une tranche absente signifie SQL NULL. Utilisez la même arène
lors de la lecture d'un champ présent.

`encode_composite(buf, arena, fields)` écrit une séquence de champs dans
un `ArenaWireBuf` via une `SpindleArena` mutable.

Pour un accès typé, `decode_composite_at` renvoie `Result<TypedValue, DbError>` encapsulant `TypedValue.TvComposite(TypedComposite)`. Les méthodes `arity()` et `field_at(index)` du `TypedComposite` interne exposent les champs dans l'ordre de déclaration PostgreSQL. Chaque champ conserve son OID de type réseau même lorsque sa valeur est SQL NULL.

Utilisez `populate_from_pg_type` avec une connexion et un
`CompositeRegistry` pour rechercher les champs par nom. La connexion
asynchrone utilise `populate_from_pg_type_async`. Un nom de type non
qualifié suit le `search_path` de la connexion. Les identifiants qualifiés
par un schéma et entre guillemets suivent la syntaxe des noms de types de
PostgreSQL. Une seule requête sur le catalogue lit le type visible et ses
champs ordonnés, y compris la disposition vide d'un composite sans
attributs. Le pilote enregistre l'instantané après avoir décodé chaque ligne.

`field_by_name` emprunte le champ sélectionné lorsque le nom existe, que
les arités concordent et que l'OID de ce champ correspond au schéma. Un
SQL NULL présent possède un champ dont `value()` vaut `Maybe.None`. Un nom
manquant, une arité obsolète ou un OID incompatible font que la recherche
elle-même renvoie `Maybe.None`.

## Modèle d'erreurs {#error-model}

Les décodeurs de charge utile backend renvoient `BackendDecodeError` pour
les réponses mal formées. Le pilote traduit les messages `ErrorResponse` du
serveur via `dberr_from_pg`. La classe SQLSTATE `08` produit
`DbError.ConnectionFailed`, et la classe `28` produit `DbError.AuthFailed`.
Les autres classes produisent `DbError.QueryFailed` avec le SQLSTATE, le
message du serveur et la position numérique optionnelle dans la requête. Un
SQLSTATE manquant ou invalide utilise `XX000`.

L'exécuteur de migrations renvoie le `DbError` initial lorsqu'une étape
échoue et que le nettoyage réussit. Si l'enregistrement de l'échec,
l'annulation d'une étape antérieure ou la libération du verrou échoue
également, l'exécuteur renvoie une erreur d'adaptateur avec le code
`migration_cleanup_failed`. Son message conserve les deux causes et nomme
la phase de nettoyage. L'erreur combinée renvoie `false` depuis `is_retryable()`.

## Décodage de lignes réseau typées {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` lit une tranche partagée de
`TypedValue` et une description de ligne optionnelle. Pour décoder une
colonne, appelez `decode_field<T>(cells, index, desc)`. Les indices
commencent à zéro. Le décodeur reçoit une vue sur une colonne de la ligne
d'origine et la description fournie. Un indice inférieur à zéro ou au-delà
de la dernière colonne renvoie `DbError.Adapter` avec le code
`TYPED_ROW_DECODE`.

## Façade de ligne typée — `PgRow` (réexportée sous `core.database.postgres.Row`) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (définie dans `core.database.postgres.row` et réexportée depuis le
module chapeau sous le nom `core.database.postgres.Row`) est une vue indexée
par nom de colonne au-dessus du couple réseau `(RowDescription, List<WireValue>)`
renvoyé par `PgConnection.simple_query` et `execute_prepared_typed`. Onze
accesseurs typés couvrent les familles scalaires et tableaux de texte
PostgreSQL enregistrées, avec des gardes par OID, une discipline NULL stricte
et une couverture des formats réseau TEXT + BINARY sur chaque chemin.

```verum
mount core.database.postgres.{Row};
// Chemin de définition équivalent : mount core.database.postgres.row.PgRow;

let guard = pool.acquire().await?;
let row_result = guard.query_one(
    &"SELECT id, name, active, verified, payload, created_at FROM users WHERE id = $1",
    [Maybe.Some(TvInt4(42))],
).await;
guard.release().await;
let row: Row = row_result?;

let id:         Int               = row.get_int("id")?;
let name:       Text              = row.get_text("name")?;
let active:     Bool              = row.get_bool("active")?;
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // BOOL nullable
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // TEXT nullable
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // BYTEA nullable
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

Les onze accesseurs typés :

| Méthode | Type de retour | Famille d'OID | Formats réseau | Gestion de NULL |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY convergent) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY convergent) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) ou `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) ou `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Texte décimal (TEXT) ou grand-boutiste avec extension de signe (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Texte décimal (TEXT) ou grand-boutiste avec extension de signe (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` selon `bytea_output=hex` (TEXT) ou octets bruts (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` selon `bytea_output=hex` (TEXT) ou octets bruts (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Texte PostgreSQL normalisé ou int64 µs depuis l'époque PG (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Texte PostgreSQL normalisé ou int64 µs depuis l'époque PG (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | littéral `{a,b,"c"}` (TEXT) ou tableau binaire 1D (un tableau vide peut avoir 0 dimension) | `DbError.DecodeFailed` sur colonne NULL ; les éléments NULL deviennent `""`, tandis que `"NULL"` entre guillemets conserve son texte |

Plus l'introspection : `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, `PgRow.new(description, values)` pour le câblage
d'adaptateur (`PgRow` dérive `Clone` et `Debug`). Les erreurs passent par `DbError.DecodeFailed { fault:
DecodeFault { column_index, column_name, expected_type, found_oid,
detail } }` pour les incompatibilités de famille de types, et
`DbError.Adapter(AdapterSpecific)` avec le code d'adaptateur
`PG_ROW_COL_NOT_FOUND` pour les noms de colonnes inconnus.

**Discipline NULL.** `get_X` lève une erreur lorsque la colonne est SQL
NULL ; `get_X_opt` renvoie `Result.Ok(Maybe.None)`. Les appelants qui interrogent des
colonnes nullables DOIVENT utiliser la forme `_opt` — appeler `get_text`
sur une colonne NULL est une erreur de programmation.

## API de requêtes paramétrées — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

Quatre méthodes sur `AsyncPgPoolGuard` préparent et exécutent une
instruction, puis tentent `close_prepared` après un résultat d'exécution ou
une erreur d'exécution. Chaque `PgRow` conserve les valeurs binaires et
les valeurs SQL NULL de ses colonnes. L'accesseur d'horodatage renvoie des
nanosecondes pour les microsecondes avant et après l'époque PostgreSQL, et
signale une erreur de décodage pour les horodatages infinis. Conservez le
garde jusqu'à la fin de l'opération, capturez son résultat, puis tentez
explicitement la libération avant de propager une erreur de requête
ordinaire. `release().await` ne renvoie aucun accusé de réception ni
verdict de santé ; le nettoyage en cas de panique ou d'annulation reste
soumis aux [limitations du pool](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Capturez le résultat afin qu'une erreur de requête ordinaire n'omette pas la libération.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Méthode | Résultat en cas de succès |
|---|---|
| `query` | Toutes les lignes sous forme de `List<PgRow>`. |
| `query_one` | La première `PgRow` ; signale SQLSTATE `02000` lorsqu'aucune ligne n'est disponible. |
| `query_one_opt` | La première ligne sous forme de `Maybe<PgRow>`, avec `Maybe.None` pour un résultat vide. Les lignes fournies sans description produisent une erreur d'adaptateur. |
| `execute_with_params` | L'étiquette de commande sous forme de `Text`, par exemple `UPDATE 3`. |

Plus quatre délégations sans paramètre relayant vers le
`AsyncPgConnection` interne : `execute(sql)`, `simple_query(sql)`,
`ping()`, `prepare(sql)`.

**Encodage des paramètres.** L'appelant fournit une `List<Maybe<TypedValue>>`
— généralement construite via les constructeurs `Tv*` de
`core.database.postgres.wire.typed`. `Maybe.None` s'encode en SQL NULL ;
`Maybe.Some(value)` passe par l'encodeur binaire par OID et aboutit dans la
section de paramètres de la trame Bind.

**Projection des résultats.** Chaque cellule de `List<List<TypedValue>>`
renvoyée par `execute_prepared_typed` est encodée en `WireValue` au
format binaire (`WireFormat.FmtBinary`) via
`core.database.postgres.wire.typed.encode_result_cells`, en préservant les
valeurs SQL NULL afin que `PgRow` traite à la fois les résultats TEXT
des requêtes simples et les résultats binaires des requêtes préparées à
travers ses accesseurs unifiés vérifiés par OID.

## Écouteurs asynchrones et sauvegardes de base {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` renvoie le descripteur une fois que
le worker s'est authentifié et a configuré le socket. Appelez
`subscribe(channel, capacity).await` pour créer un récepteur local, puis
`listen(channel).await` pour enregistrer le canal auprès de PostgreSQL.
Lisez `channel`, `payload` et `sender_pid` depuis chaque notification.

`AsyncPgListener` distribue les notifications reçues pendant
l'acquittement d'une commande `LISTEN` ou `UNLISTEN` avant de lire la trame
suivante. Chaque abonné correspondant disposant de place dans sa file
reçoit une copie. Une file pleine abandonne la copie de cet abonné.
Lorsque tous les émetteurs de commandes se déconnectent, l'écouteur envoie
un message `Terminate` à PostgreSQL et ferme le socket.

Chaque entrée de tablespace indique son OID PostgreSQL (`oid`), son chemin
source (`location`) et sa taille estimée en blocs de 1024 octets
(`size_kb`). Un bloc de tablespace transporte son indice base zéro et ses
octets dans `BseTsChunk { ts_idx, bytes }`.

Les descripteurs `AsyncBaseBackupSession` clonés consomment un même flux
d'événements. L'appel à `close().await` vide les événements non lus et
renvoie le résultat terminal du worker. Chaque descripteur peut récupérer
l'erreur de base de données d'origine même après qu'un lecteur a consommé
`BseFailed`. La destruction du dernier descripteur interrompt une lecture
en attente sur le socket.

Dans l'interpréteur, l'écouteur cède la main entre les lectures sur le
socket, permettant aux appelants de s'abonner, d'émettre des commandes et
de recevoir des notifications sur la même connexion. Lorsque la file
d'événements de sauvegarde est pleine, le worker cède la main jusqu'à ce
qu'un lecteur libère de la place. Les morceaux de tablespace, les morceaux
de manifeste et l'événement final conservent l'ordre du protocole. Dans
l'interpréteur, une lecture en cours sur le socket de sauvegarde peut
encore occuper le thread soumetteur.

## Réplication en flux {#streaming-replication}

Une connexion de réplication passe en mode flux lorsque PostgreSQL envoie
`CopyBothResponse`. La première trame WAL reste disponible pour le lecteur.
Les clones d'une connexion asynchrone partagent le socket. Les lectures
extraient les trames à la demande. La négociation initiale et les commandes
utilisent un transport synchrone, et les lectures de flux inactives
relâchent le verrou de session entre les tentatives temporisées.

`AsyncPgReplicationConnection.attach_cancellation_token` et
`LsnTracker.attach_cancellation_token` acceptent `&CancellationToken`.
L'appelant peut passer `source.token()` et garder le contrôle via
`source.cancel()`. La connexion accepte un jeton déjà annulé. La fermeture
de la connexion retire ses enregistrements en attente.

La fermeture d'une session de réplication active envoie une trame
PostgreSQL `Terminate` et libère le socket. Si l'écriture de la trame
échoue, `close().await` renvoie l'erreur de transport. Une lecture
ultérieure signale l'erreur terminale une fois, puis renvoie `Maybe.None`.
Une seconde fermeture sur la session partagée réussit.

Pour la réplication logique avec `pgoutput`, chaque modification de ligne
porte la description de relation en vigueur lorsque la modification a été
décodée. `PgoRelationCache.record` stocke un descripteur par identifiant
de relation et renvoie un `Shared<RelationMessage>`. Une recherche partage
ce même descripteur. Une annonce de schéma ultérieure remplace l'entrée du
cache. Les événements déjà livrés conservent leurs noms de colonnes et OID
de types précédents, même après la libération du cache.

`decode_pgoutput` lit une charge utile à la fois. Un début de flux
distingue le premier segment d'une continuation. Un abandon de flux porte
l'identifiant de transaction de niveau supérieur et l'identifiant de
sous-transaction abandonnée. Son champ optionnel `position` contient à la
fois la position WAL et l'horodatage d'abandon. PostgreSQL envoie ce couple
lorsque le streaming parallèle est activé à partir de la version 4 du
protocole. Le décodeur rejette les drapeaux mal formés, les paires
partielles et les octets excédentaires sur les messages reconnus. Il
préserve la charge utile des étiquettes de messages inconnues.
[Formats des messages de réplication logique PostgreSQL](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Appelez `update_received` lorsqu'un consommateur reçoit du WAL,
`confirm_flush` après stockage durable et `confirm_apply` après
application en aval. Le suivi signale le préfixe appliqué jusqu'à la
position de vidage confirmée. Son arrêt attend l'arrêt des retours
périodiques et rend la main lorsque la trame d'état finale a été écrite
sur le socket. PostgreSQL expose les positions signalées sous les noms
`write_lsn`, `flush_lsn` et `replay_lsn` dans `pg_stat_replication`.

## Limitations actuelles {#whats-not-in-this-module-yet}

* Schémas de résilience du pool de connexions (reconnexion automatique + réessai).
* Codec typé `pgvector`.

Voir aussi : [stdlib → database](./database.md) pour la
surface inter-fournisseurs, et
[stdlib → database (mysql)](./database-mysql.md) pour
l'implémentation sœur.