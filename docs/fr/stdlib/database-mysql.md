---
sidebar_position: 43
title: "core.database.mysql — pilote MySQL 8 en pur Verum"
description: "Implémentation en pur Verum du protocole binaire MySQL 8 — sans libmysqlclient ni couche FFI. Transactions affines, requêtes préparées COM_STMT_PREPARE/EXECUTE, authentification caching_sha2_password, algèbre d’ensembles GTID et diffusion CDC du binlog."
status: partial
status_detail: "Anneau 5 (domaine). La couverture sous l’interpréteur dans core-tests/database/mysql inclut auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder et wire/{backend, frame, frontend, types} ; la diffusion binlog asynchrone en direct et les chemins réseau nécessitent une validation séparée."
locale: "fr"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/fr/docs/stdlib/database-mysql"
---

# `core.database.mysql` — pilote MySQL 8 en pur Verum {#core-database-mysql-pure-verum-mysql-8-driver}

**Anneau 5 (`domain`) — Pilote du protocole binaire MySQL 8.0 en Verum pur**

`core.database.mysql` — nom de code **spindle (backend mysql)** — est une
implémentation en pur Verum du protocole binaire MySQL 8.0. Son encodeur et son
décodeur n'utilisent pas de couche FFI vers `libmysqlclient`. Cela ne supprime pas
les dépendances de l'[environnement d'exécution réseau](./net.md) sous-jacent.

L'adaptateur implémente les protocoles multi-fournisseurs définis dans
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction` affine,
`Pool`, `Row`, `Params`) afin que le code des gestionnaires soit portable entre
les backends SQLite / Postgres / MySQL — voir
[le tableau de capacités multi-fournisseurs](./database#postgres-mysql-parity-surface).

## Choisir une surface du pilote MySQL {#choosing-a-mysql-driver-surface}

| Besoin | Utiliser | Surface principale |
| --- | --- | --- |
| Requêtes synchrones, authentification `caching_sha2_password` et mise en pool explicite | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Connexions asynchrones non bloquantes, pools, sessions préparées mises en cache et descripteurs typés | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Transactions explicites ou délimitées par rappel, niveaux d’isolation et points de sauvegarde | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Requêtes préparées paramétrées du protocole binaire (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| `LOAD DATA LOCAL INFILE` en masse, diffusion CDC du binlog et points de contrôle GTID | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| `DECIMAL` binaire MySQL et décodage spatial WKB/EWKB → GeoJSON | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| Code indépendant du fournisseur portable entre SQLite, PostgreSQL et MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Démarrage rapide {#quick-start}

### Constructeur de configuration pur (exécutable sans serveur de base de données) {#pure-mysql-config}

```verum
mount core.database.mysql.{MysqlConfig};

fn main() {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let dev = MysqlConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"mysql config ok: {label}\n");
}
```

### Connexion et exécution d’une requête {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.mysql.{MysqlConfig, connect};

fn ping_mysql() -> Result<(), DbError> {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Couches architecturales {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API PUBLIQUE         MysqlConnection, MysqlTransaction  │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSION              requêtes préparées (proto binaire) │
├─────────────────────────────────────────────────────────────┤
│ L5  COMMANDES            COM_QUERY / COM_STMT_PREPARE /     │
│                          EXECUTE / CLOSE / RESET / PING     │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 caching_sha2_password (par défaut) │
├─────────────────────────────────────────────────────────────┤
│ L3  TRAMES RÉSEAU        MysqlPacket (préfixé par longueur) │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  via core.net.tls                   │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  via core.net.tcp.TcpStream         │
└─────────────────────────────────────────────────────────────┘
```

## Ouverture d'une connexion {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` prend les cinq champs de connexion de manière positionnelle.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` prend l'identifiant NUMÉRIQUE de collation, pas un nom —
// la valeur par défaut est 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// Ou, pour une instance locale éphémère :
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Un `MysqlConfig` détenu en propre implémente `Send` et peut être déplacé vers
le thread qui ouvre la connexion.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` renvoie un
handle après l'authentification. Ses clones partagent l'identifiant de connexion
issu du message d'accueil du serveur. Le worker conserve le décompte des lignes
affectées renvoyé par le serveur. `cancel_running_query().await` ouvre une
seconde connexion avec les identifiants initiaux et envoie `KILL QUERY` avec cet
identifiant. `close().await` envoie `COM_QUIT` sur la session principale.

`with_connect_timeout_ms` définit le budget de connexion TCP en millisecondes.
La valeur par défaut est 10 000. Une tentative de connexion expirée renvoie
`DbError.TimedOut` avec la phase `TpConnect`. Une connexion refusée renvoie
`DbError.ConnectionFailed` avec la cause `CekConnectRefused`.

`AsyncMysqlPool.launch` accepte un maximum positif et un minimum compris entre
zéro et ce maximum. Un minimum de zéro démarre un pool vide et diffère la
première connexion jusqu'à la première extraction. Une taille invalide renvoie
l'erreur d'adaptateur `ASYNC_POOL` avant d'ouvrir une connexion.

Les extractions synchrones de `MysqlPool` exigent une libération explicite en
tant que saine ou écartée. `AsyncMysqlPoolGuard` utilise un chemin de retour
différent basé sur des canaux ; la propriété affine n'établit pas de nettoyage
automatique. Voir
[pools de connexions et libération](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` renvoie un
`Database<AsyncMysqlPool, DbReadWriteTx>`. Importez `AsyncMysqlTransactions`
depuis `core.database.mysql` avec `mount` pour appeler `begin().await` ou
`begin_with_opts(&opts).await`. Les deux renvoient un `AsyncMysqlTxScope`.
Exécutez les instructions sur `tx.conn_ref()` et terminez la portée avec
`tx.commit().await` ou `tx.rollback().await`.

Importez `AsyncMysqlReadDatabase` pour `query_simple` et
`AsyncMysqlWriteDatabase` pour `execute_simple`. Un handle `DbRead` peut
interroger des lignes. Démarrer une transaction requiert `CanTx`, et exécuter
une écriture requiert `CanWrite`.

L'exécution d'une requête simple renvoie `MySimpleQueryResult`. Appelez
`result.rows()` pour emprunter les lignes dans l'ordre du serveur. Une requête
sans ligne correspondante renvoie une liste vide.

## `MysqlTransaction` affine {#affine-mysqltransaction}

`MysqlTransaction` est déclarée `affine`, sans exigence `@must_consume` : elle
autorise au plus une utilisation consommatrice. Les appelants doivent terminer
explicitement les transactions manuelles via `commit_tx` ou `rollback_tx` et
gérer l'erreur retournée. Le modificateur ne rejette pas tout appel terminal
oublié et n'établit pas de nettoyage à la sortie de portée. Voir
[propriété des transactions et limites de nettoyage](./database#affine-transaction).

`with_transaction` tente un commit sur un résultat `Ok` ordinaire de la fonction
de rappel et une annulation au mieux (*best-effort*) sur `Err`, en conservant
l'erreur d'origine du corps si l'annulation échoue également. Elle n'installe pas
de garde de panique ni d'annulation. Les appels terminaux consomment le jeton
même en cas d'erreur ; récupérez ou écartez la connexion avant de la réutiliser.
Les options spécifiques à MySQL suivent :

```verum
mount core.database.mysql.{
    MysqlTransaction, MyTxOpts,
    MyTkSerializable, MyAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`MyTxOpts` garde ses champs privés et sélectionne le niveau d'isolation et le mode d'accès via `my_tx_opts_default()`, `.with_isolation(...)` et `.with_mode(...)` :

| Option | Valeurs |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (par défaut du pilote), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (par défaut), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` renvoie les deux commandes dans l'ordre
d'exécution. Par exemple, les options sérialisable en lecture seule produisent
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` suivi de
`START TRANSACTION READ ONLY`. Le pilote synchrone attend la première réponse
avant d'envoyer la seconde commande sur la même connexion. Le pilote asynchrone
effectue les deux étapes dans une seule requête d'acteur. Les deux renvoient un
handle de transaction uniquement après que le serveur a accepté les deux
commandes. Le réglage d'isolation ne s'applique qu'à la transaction suivante.
[Caractéristiques des transactions MySQL](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Requêtes préparées (protocole binaire) {#prepared-statements-binary-protocol}

3 à 5× plus rapides que le protocole texte `COM_QUERY` sur des requêtes
répétées ET la seule surface sûre pour les valeurs paramétrées (la concaténation
en protocole texte ouvre la porte à l'injection SQL).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int émet SpLongLong / MY_TYPE_LONGLONG)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` et `invalidate(&sql)` comparent le texte SQL
d'origine. Les espaces à l'intérieur d'une valeur entre guillemets sont
significatifs. `insert(statement)` utilise le SQL enregistré par la requête
préparée et renvoie tout handle serveur évincé afin que l'appelant le ferme.

`AsyncMysqlPreparedSession.query_cached` conserve les requêtes préparées pour
une connexion physique. Les clones de cette connexion peuvent utiliser la même
session. Si MySQL renvoie `ER_UNKNOWN_STMT_HANDLER` (1243), la session prépare à
nouveau le SQL et l'exécute une fois avec les valeurs de paramètres d'origine.
Un second 1243 ou toute autre erreur d'exécution parvient à l'appelant.

`StmtParam` couvre l'ensemble des types du protocole binaire :

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 simple LE
    | SpString(Text)         // UTF-8 encodé avec longueur
    | SpBlob(List<Byte>);    // octets bruts encodés avec longueur
```

Les constantes `MY_TYPE_*` (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) couvrent les octets de type
de champ sur le fil.

`typed_prepared_rows(&result, &stmt)` convertit chaque ligne à l'aide des types
de colonnes enregistrés lors de la préparation de la requête. Un résultat vide
produit une liste vide. Pour décoder une seule ligne brute retournée par
`parse_binary_row`, utilisez `typed_prepared_row(&row, &column_types)`.

Le lecteur de paquets consomme le préfixe de longueur pour chaque champ de
largeur variable. Le décodeur typé préserve les positions NULL, lit les champs
entiers signés et flottants IEEE, et renvoie les contenus BLOB sous forme
d'octets. Un champ chaîne renvoie du texte pour de l'UTF-8 valide et des octets
pour toute autre entrée. Une ligne ayant un nombre différent de valeurs et de
types de colonnes renvoie `PREPARED_ROW_ARITY`. Une cellule numérique mal
dimensionnée renvoie `PREPARED_CELL`.

Un appel à `execute_prepared` avec un nombre incorrect de paramètres renvoie
`DbError.Adapter` avec le code `PARAM_COUNT_MISMATCH`.

Prise en charge de `CAP_DEPRECATE_EOF` : MySQL 8+ omet les paquets EOF
intermédiaires entre les `ColumnDefinitions`, de sorte que le pilote n'exécute
conditionnellement `recv_packet` pour un EOF que lorsque cette capacité n'est
PAS négociée.

## Décodage de lignes binlog typées {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` lit une tranche partagée de
valeurs de colonnes binlog. Passez `row.as_slice()` à `T.from_mysql_row` lorsque
vous disposez d'un `DecodedRow`. Pour décoder une seule colonne, appelez
`decode_field<T>(row.as_slice(), index)`. Les indices commencent à zéro. Le
décodeur reçoit une vue à une colonne de la ligne d'origine. Un indice inférieur
à zéro ou supérieur à la dernière colonne renvoie `DbError.Adapter` avec le
code `MYSQL_TYPED_ROW_DECODE`.

## Décodage de géométries spatiales (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` décode les valeurs géométriques binaires transportées dans les colonnes MySQL `GEOMETRY` et les événements de ligne du binlog en objets `JsonValue` GeoJSON RFC 7946 (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` et `GeometryCollection`) :

- `decode_wkb(bytes)` et `decode_ewkb(bytes)` prennent en charge les en-têtes d’ordre d’octets petit-boutiste (`1`) et gros-boutiste (`0`) (y compris les géométries imbriquées à boutisme mixte), les drapeaux de type de bit de poids fort EWKB PostGIS (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`) ainsi que les décalages ISO WKB Z/M/ZM (`+1000`, `+2000`, `+3000`).
- `decode_geometry_with_srid(bytes)` analyse le préfixe SRID petit-boutiste sur 4 octets de MySQL précédant le corps WKB et attache un membre EPSG `crs` lorsque le SRID est non nul (en préservant tout SRID EWKB interne déjà présent).
- Les tampons tronqués, les marqueurs d’ordre d’octets invalides et les codes de type géométrique inconnus renvoient `DbError.Adapter` avec le code `WKB_DECODE`.

## Champs décimaux binaires {#binary-decimal-fields}

`core.database.mysql.decimal_codec` écrit des valeurs signées `Decimal` et
`BigDecimal` dans un champ MySQL `DECIMAL(precision, scale)` via
`encode_mysql_decimal` et `encode_mysql_decimal_from_bigdecimal`. Les deux
renvoient un `Bool`. Elles tronquent les chiffres fractionnaires excédentaires
vers zéro et renvoient `false` si la partie entière dépasse la largeur de la
colonne.

`mysql_decimal_byte_length` renvoie la taille du champ en octets, ou zéro pour
une déclaration invalide. La précision va de 1 à 65 et l'échelle va de 0 à 30,
dans la limite de la précision. `decode_mysql_decimal_to_bigdecimal` préserve le
coefficient signé et l'échelle déclarée. Un champ tronqué, une déclaration
invalide ou un groupe de chiffres trop grand pour sa largeur renvoie une
`DbError`. Les événements de ligne binlog utilisent le même décodeur de champ.
[Format de stockage DECIMAL MySQL](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## Authentification `caching_sha2_password` {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — plugin par défaut de MySQL 8.
Cheminement :

1. Le serveur envoie un défi brouillé (*scramble*) dans la poignée de main initiale.
2. Le client calcule `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. Un serveur disposant d'un vérificateur de mot de passe en cache peut renvoyer
   `AuthMoreData(0x03)` suivi d'un paquet OK. `AuthMoreData(0x04)` demande une
   authentification complète. Le pilote envoie le mot de passe dans TLS ou
   demande la clé publique RSA du serveur sur une connexion en clair.

La poignée de main initiale expose le plugin d'authentification annoncé par le
serveur. Le décodeur X.509 extrait le module et l'exposant non signés d'une clé
publique RSA encodée en DER. Le pilote de connexion requiert également
l'adaptateur de flux MySQL pour achever l'authentification.

## Surface du protocole réseau {#wire-protocol-surface}

Les constructeurs + analyseurs de trames vivent sous `core.database.mysql.wire` :

| Module | Surface |
|---|---|
| `wire.frame` | `try_parse_packet` renvoie `None` tant qu'une trame est incomplète. Pour une trame complète, `outcome.into_parts()` renvoie le paquet et le nombre d'octets à consommer dans l'entrée. `MysqlPacket.sequence()` et `payload()` exposent l'octet de séquence et la charge utile. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, octets de type de champ `MY_TYPE_*` et encodeurs de paramètres pour le protocole binaire `EXECUTE` |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Drapeaux de capacités (`CAP_*`), drapeaux d'état (`STATUS_*`), opcodes `COM_*`, `SPINDLE_CLIENT_FLAGS` |

Un décodeur de paquets vérifie la longueur minimale de l'en-tête avant de lire
son étiquette (`MyFrameError` implémente `Display`, `Debug`, `PartialEq` et `Eq`).
Filtrez `MyFrameError.FeShort { wanted, available }` pour un
en-tête tronqué. Lorsque l'étiquette appartient à un autre type de paquet,
`MyFrameError.FeUnexpectedHeader { expected, actual }` porte les deux octets du
fil.

L'ensemble de capacités `SPINDLE_CLIENT_FLAGS` négocie l'ensemble des 11 drapeaux :
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Diffusion en continu d'un `local infile` {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` envoie le SQL
fourni à l'acteur de connexion et attend son accusé de réception avant de
renvoyer un rédacteur. L'appel à `writer.cancel(&reason).await` transmet cette
raison à l'acteur et attend une réponse d'annulation distincte. Si la boîte aux
lettres de requêtes ou son canal de réponse se ferme pendant l'ouverture, l'appel
renvoie `DbError.Adapter` avec le code `ACTOR_CLOSED`.

## Consommation d'événements binlog asynchrones {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` enveloppe un flux existant. Son appel
`next_change().await` renvoie `BcTableMap` lorsqu'un schéma arrive. Pour un
événement de ligne, il renvoie `BcRowsRaw` jusqu'à ce que l'identifiant de table
correspondant possède un schéma, puis `BcRowsDecoded` avec les lignes et leur
instantané de schéma. Une carte de table ultérieure pour le même identifiant
régit les lignes suivantes. Un changement décodé antérieurement conserve son
instantané d'origine. Une erreur de décodage de ligne renvoie `BcTerminated`, et
les événements sans rapport conservent leur charge utile d'origine dans `BcOther`.

## Arrêt du binlog asynchrone {#asynchronous-binlog-shutdown}

Un `AsyncMysqlBinlogStream` et ses clones consomment un unique flux d'événements.
L'appel à `close().await` demande l'arrêt, interrompt une lecture de socket en
attente et draine les événements non lus. Chaque clone reçoit le même résultat
terminal. Une erreur serveur ou de décodage déjà signalée par
`next_event_message()` est également disponible depuis `close()`. L'abandon du
dernier handle demande l'arrêt et interrompt la lecture.

Lorsque la file d'événements binlog est pleine, le worker cède la main
jusqu'à ce qu'un lecteur libère de la place. Les événements conservent leur
ordre sur le fil. Dans l'interpréteur, la lecture depuis une socket serveur
inactive peut encore occuper le thread soumetteur.

## Algèbre d’ensembles GTID et réplication avec reprise depuis un décalage {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid` (réexporté depuis `core.database.mysql`) implémente
l’analyse canonique d’ensembles GTID MySQL, leur formatage, l’algèbre
ensembliste et la sérialisation binaire sur le fil pour les événements
`COM_BINLOG_DUMP_GTID` et `ET_PREVIOUS_GTIDS`.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Analyse stricte : renvoie DbError sur des UUID ou intervalles mal formés
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Élément | Signature / Méthodes | Remarques |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Intervalle inclusif en mémoire `[start, end]` (`end >= start`) ; traduit en semi-ouvert `[start, end + 1)` sur le fil binaire |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Intervalles triés, disjoints et fusionnés au maximum par UUID source |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Ensemble canonique trié par UUID avec algèbre ensembliste complète |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | Aller-retour sur la forme textuelle `uuid:1-100:200` de MySQL ; expose `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL` et `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | Réexporté en tant que `encode_gtid_wire` / `decode_gtid_wire` pour les charges utiles binaires `COM_BINLOG_DUMP_GTID` (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | Position de départ structurée consommée par `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` et `BinlogConfig.from_gtid` |

Privilégiez `BinlogConfig.try_from_gtid_text(server_id, text)` ou
`BinlogConfig.from_gtid_set(server_id, set)` lors du chargement de points de
reprise depuis un stockage durable ; `BinlogConfig.from_gtid` se replie
silencieusement sur un `GtidSet` vide en cas d’erreur d’analyse.

## Limitations actuelles {#current-limitations}

* Avec `MtmDisable`, le flux lit et écrit directement sur TCP. Une mise à niveau
  TLS consomme la connexion. Les connexions chiffrées nécessitent un fournisseur
  d'exécution pour la poignée de main et les opérations sur les enregistrements.
* La détection de topologie de réplication de groupe et le routage de lecture
  primaire/secondaire ne sont pas implémentés.

Voir aussi : [stdlib → database](./database.md) pour la surface
multi-fournisseurs, et
[stdlib → database (postgres)](./database-postgres.md) pour l'implémentation
sœur.
