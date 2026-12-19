---
title: 'core.database — ネイティブ SQLite（コードネーム "loom"）'
description: "純粋 Verum による SQLite 3.x の再実装 — アクターベースのページャー、CBGR（ケイパビリティ付き世代参照）アリーナページキャッシュ、WAL + ロールバックジャーナル、および SMT 検証済み B-tree・WAL 不変条件を備えた 8 層ストレージスタック（L0 VFS から L7 API まで）。"
status: undocumented
locale: "ja"
canonicalId: "stdlib/database"
canonicalSha256: "3061fd3d8b56bceb"
slug: "/ja/docs/stdlib/database"
---

# `core.database` — ネイティブ SQLite（"loom"） {#core-database-native-sqlite-loom}

`core.database.sqlite.native`（コードネーム **loom**）は、SQLite 3.x を純粋な Verum で再実装したものです。C コードを一切含まず、仮想ファイルシステムから VDBE インタープリタに至るすべての層が Verum で書かれており、標準ライブラリのアリーナアロケータ、非同期ランタイム、およびスーパービジョンツリーを用いてオーケストレーションを行います。

SQLite の C 実装が POSIX 的な単一プロセス環境を前提としているのに対し、loom を Verum ランタイム内部に組み込むことで次の利点が得られます。

- **構造化並行性（Structured concurrency）** — ページャーは標準ライブラリのスーパーバイザーツリーによって監督されるアクターであり、チェックポインタ、WAL ライター、カーソルタスクは他の Verum サブシステムと同じライフタイム機構の下で動作します。
- **アリーナベースのページキャッシュ** — ページは世代エポックタグ付きの CBGR（ケイパビリティ付き世代参照）アリーナに格納されるため、ページャーの再起動をまたいで残存したカーソルは古いバイト列を返すことなく安全に失敗します。
- **機械検査された不変条件** — B-tree の平衡条件、WAL ヘッダのチェックサム、ページスロットの整合性には `@verify` 契約が付与されており、ビルド時に SMT 層によって証明されます。
- **テスト容易性** — フォールトインジェクションを備えた `MockVfs` が本番用の `PosixVfs` と同じ `VfsProtocol` プロトコル上に実装されているため、実 SQLite に対する決定論的シミュレーションテスト（DST）を第一級のテストモードとして実行できます。

## アーキテクチャ {#architecture}

コードベースは下位から上位へ 8 つの階層（L0 — VFS から L7 — パブリック API まで）に分割されており、「各層は自身より下位の層にのみ依存する」という単一のルールに従います。各層の詳細は [`Loom — SQLite エンジン詳解`](./database-sqlite-architecture) で個別に解説しています。以下の図は全体像です。

```mermaid
flowchart TD
    L7["L7 API: Database、PreparedStatement、DbError"]
    L6["L6 セッション: Connection、SchemaCache、TxMode"]
    L5["L5 SQL: 字句解析器、構文解析器、名前解決器、プランナー、コード生成器"]
    L4["L4 VDBE: レジスタ SSA バイトコード VM、89 オペコード"]
    L3["L3 B-tree: カーソル、ページレイアウト、平衡化"]
    L2["L2 レコード: varint、型アフィニティ、照合順序"]
    L1["L1 ページャー: アクター、ページキャッシュ、WAL + ロールバックジャーナル"]
    L0["L0 VFS: VfsProtocol、MemDbVfs、PosixVfs、MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

直交する 4 つの軸は次のとおりです。

| 軸 | 関心事 |
|----|--------|
| **S** — Supervision（スーパービジョン） | ページャー + チェックポインタを監督するスーパーバイザーツリー、`core.runtime.supervisor` による障害伝播 |
| **O** — Observability（可観測性） | すべての層を囲む `core.tracing` スパン、`core.metrics` カウンタ / ヒストグラム |
| **V** — Verification（検証） | `@verify` 篩型（refinement） + SMT で証明される B-tree / WAL 不変条件 |
| **T** — Testing（テスト） | DST、ファジング（`vcs/fuzz/sqlite/`）、C-SQLite との差分テスト |

## 標準ライブラリの再利用 {#stdlib-reuse}

loom は意図的に独立したサイロ（閉じた実装）と*せず*、以下の標準ライブラリプリミティブを利用しています。

| 標準ライブラリプリミティブ | 使用箇所 |
|----------------------------|----------|
| `core.encoding.varint` | SQLite の varint エンコーディング（レコードヘッダ、rowid） |
| `core.collections.{btree, map}` | インメモリ順序付きマップ（一時テーブル、ソーター） |
| `core.collections.list`、`core.collections.map` | ページャーキャッシュにおける所有済みページバッファおよびページ番号ルックアップ |
| `core.async.{nursery, channel}` | ページャーアクターのメールボックス + チェックポインタワーカー |
| `core.runtime.supervisor` | ページャー + チェックポインタのスーパービジョン |
| `core.tracing`、`core.metrics` | 可観測性 |
| `core.sys.locking`、`core.sys.durability` | プラットフォーム I/O、POSIX ロック、`fsync` / `fdatasync` |

## データベースを開く {#opening-a-database}

`Database.from_connection(connection)` は、開かれた `SqliteNativeConnection` の所有権を受け取り、そのアクセスモードおよび進行中のトランザクションをそのまま保持します。

```verum
mount core.database.sqlite.native.l7_api.{Database, DbError,
    open_memory_db, open_readwrite};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // 3 種類のケイパビリティレベル — 読み取り専用 / 読み書き / 管理者（DDL）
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

### ケイパビリティレベル {#capability-levels}

| モード | SELECT 可否 | INSERT / UPDATE / DELETE 可否 | CREATE / DROP / ALTER 可否 |
|--------|-------------|-------------------------------|----------------------------|
| `ConnectionMode.CmRead` | ✓ | — | — |
| `ConnectionMode.CmWrite` | ✓ | ✓ | — |
| `ConnectionMode.CmAdmin` | ✓ | ✓ | ✓ |

自身のケイパビリティを超える操作を試みると、ステートメントが VDBE に到達する*前*に即座に `DbError.DbReadonly` または `DbError.DbAuthDenied` で失敗するため、部分的な副作用が漏れることはありません。

## L7 — パブリック API {#l7-public-api}

```verum
public type Database is { conn: Connection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // アフィン（affine）トランザクションハンドル — 下のトランザクション節を参照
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

    public fn close(self);                                        // アフィン消費
}
```

### アフィン `Transaction` {#affine-transaction}

`Transaction` は `affine` として宣言されており、**最大 1 回の消費的使用**を許可します。この宣言はスコープ終了前の消費を強制するものではありません。より強い局所的な消費義務を表すには `linear` または `@must_consume` を用いますが、これらのトランザクションハンドルにはどちらも付いていません。[線形性（linearity）](/ja/docs/language/linearity)を参照してください。

呼び出し側は、手動で開始したトランザクションを `commit_tx` または `rollback_tx` で明示的に終了し、返されたエラーを処理する必要があります。これは API の利用上の要件であり、`affine` から推論される保証ではありません。早期リターン、パニック、またはキャンセルによって終端呼び出しがバイパスされる可能性があります。両方の実行バックエンドにおいて、それらの経路での自動ロールバックやリソース解放は確立されていません。また、トークンを消費してもデータベース操作が成功したことの証明にはなりません。終端呼び出しは所有権を受け取った後にエラーを返すことがあります。

```verum
public type affine Transaction is {
    started_at_depth: Int,    // 整合性チェック用のトランザクション深度スナップショット
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

多層防御として、`commit_tx` は接続のトランザクション深度（サーバー側のすべての `ReadyForQuery` 相当処理によって駆動されます）を確認し、セーブポイントが未解放のまま残っている場合は実行を拒否してトランザクション状態を破損させる代わりに `DbMisuse(...)` を返します。

### スコープ付きトランザクション {#scoped-transactions}

`Database.with_transaction(work)` は開かれた接続の所有権を受け取り、結果とともにその接続を返します。このメソッドは遅延（deferred）トランザクションを開始します。`with_transaction_immediate(work)` は即時（immediate）トランザクションを開始します。すでにトランザクションが開いている場合、呼び出し側には同じ接続と `DbMisuse` エラーが返されます。以前から開いていたトランザクションは引き続き有効なまま残ります。

`SqliteTransactionWork` を実装し、関連型 `Output` を宣言して、`run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>` を実装してください。結果には所有データ、またはトランザクションより長く生存する呼び出し側提供の参照を含めることができます。

`run` の実行中、`session.execute(&sql)` は元の接続上で SQL を実行します。`session.query_all(&sql)` は所有された行を読み取り、`session.inspect(observer)` は `Result<(), SqliteApiDbError>` を返す同期オブザーバにデータベースを貸与します。外側の操作がトランザクション制御を所有しているため、`session.execute` を通じて `BEGIN`、`COMMIT`、`ROLLBACK`、`SAVEPOINT`、または `RELEASE` を発行すると `DbMisuse` が返されます。

トランザクションセッションは接続が返される前に閉じられます。保持されたセッションを後から使用すると `DbMisuse` が返されます。`Ok` の結果は変更された行をコミットします。コミット時のエラーは呼び出し側へ返されます。`Err` の結果は行の変更をロールバックし、操作から返されたエラーをそのまま保持します。`CREATE TABLE` のようなスキーマ変更は、ネイティブ接続のインメモリカタログにおいてロールバック後も維持されます。

次のコールバックはテーブルを作成して支払いレコードを書き込みます。呼び出し側は返された接続を使って、コミットされた金額 `41` を読み取ります。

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

### オンラインバックアップ {#online-backup}

`backup_to_path_in_one_go` はコミット済みの SQLite ページをコピーし、コピー先を閉じたうえで完了したファイルを再度開きます。開かれた `Database`、あるいはコピー・ファイナライズ・クローズ・再オープンのいずれかで発生したエラーを返します。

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

分割された（バウンド付きの）コピーを行う場合、`backup_init_to_path(&source, path)` がコピー先を開きます。`backup_init_into(&source, destination)` は既存の書き込み可能なデータベースを受け取ります。返されるアフィン型の `BackupSession` がそのコピー先を所有します。すべての `backup_step` には同じコピー元接続を渡してください。バッチ数を指定するには `from_n_pages(n)` を使用します。0 を指定すると処理を行わず、負の値を指定すると残りのすべてのページを要求します。`session.page_count()` と `session.remaining()` は進捗をページ数で報告します。

最終ステップが成功すると、ステージングされたページが書き込まれ、コピー先がコピー元のサイズにリサイズされ、その物理サイズが確認されたうえでコピー先に設定された同期ポリシーが適用されます。これらの処理の後に `BoDone` を返します。I/O 障害が発生した場合は `BoFailed` を返します。`backup_finish` と `backup_abandon` はいずれも所有していたコピー先を呼び出し側へ返却します。中断されたセッションには部分的なページが含まれている場合があります。返却されたコピー先が閉じられるまで、そのファイルは排他ロックされたままになります。`Database.close()` は保留中のページをフラッシュして下位のハンドルを解放し、ユニット型を返します。ファイナライズ中の I/O 障害により、コピー先が途中まで書き込まれた状態になることがあります。

ファイルを開くヘルパーは 4096 バイトのページを使用します。コピー元はロールバックジャーナルを使用しており、そのヘッダのページサイズがページャーと一致している必要があります。各データベースおよびそのジャーナルに対して SQLite が使用するのと同じパス名を使用してください。1 回のバッチ処理ではコピー元に対して共有 SQLite ロックを保持します。バッチ間でページ数または SQLite ヘッダの変更カウンタが変化した場合（ファイルサイズが同じままのコミットを含む）、コピーは最初からやり直されます。コピー先は初期化から最終同期まで排他 SQLite ロックを保持します。競合するロック、アクティブなコピー元トランザクション、またはダーティなページャーがある場合、初期化時に `DbBusy` が返されます。

この操作は、隣接する `-journal` または `-wal` を持つコピー元またはコピー先（クラッシュ後に残存したジャーナルを含む）を拒否します。コピーする前に SQLite でリカバリを完了させてください。WAL モードのコピー元や、接続のインメモリカタログまたは行ストアに保持されている SQL 変更がある場合も `DbUnsupported` を返します。コピー元とコピー先が同一ファイルであるコピーは `DbMisuse` を返します。

### 接続レベルのフック {#connection-level-hooks}

8 つの観測ポイント（`commit` / `rollback` / `update` / `pre_update` / `authorizer` / `busy` / `progress` / `trace`）は、`Database.set_*_hook` を通じて登録します。後勝ち（最後に登録されたサブスクライバが有効）です。

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` は接続が COMMIT を確定させる*前*に発火し、`CdAbort(msg)` を返すと強制的な ROLLBACK に切り替わります。update フックは L4 VDBE の Insert / Update / Delete オペコードから発火します。変更ログはプログラム実行ごとに記録され、L6 ライトバックブリッジによって再生されるため、サブスクライバはコミットされたすべての行変更に対して `(op, schema, table, rowid)` タプルを受け取ります。

### 型付き PRAGMA サーフェス {#typed-pragma-surface}

生の `db.execute("PRAGMA cache_size = 1000")` も動作しますが、型安全性が失われます。C 版 SQLite ではスペルミス（`cach_size` など）があってもエラーにならず無言で no-op になってしまいます。型付きサーフェスでは `PragmaKind` 列挙型を使用するため、スペルミスは*コンパイルエラー*になります。

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

汎用サーフェス（`pragma_get` / `pragma_set`）は `PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }` を返却・受領するため、値を抽象的に保持する必要がある呼び出し側（CLI ドライバ、REPL、監査ログリプレイなど）に適しています。

`pragmas.dispatch.execute` はインメモリの `PragmaConfig` も受け付けます。名前は大文字・小文字を区別せずに解決され、代入形式または括弧付き引数のいずれも受け付けます。`pragma_list` を読み取ると、ルックアップに使用されるのと同じカタログ内の名前が返されます。不正な値を指定すると `PrError` が返され、以前の設定が維持されます。たとえば、`page_size` は 512 から 65536 までの 2 のべき乗を受け付けます。`integrity_check` をはじめとするページデータやスキーマデータを必要とする操作は、このエントリーポイントでは `PrError` を返します。

### インクリメンタル BLOB I/O {#incremental-blob-i-o}

rowid テーブル内の BLOB または TEXT セルに対してハンドルを開きます。読み取りでは要求されたバイト範囲がコピーされます。書き込みでは格納型と元のバイト長が維持されます。不正な UTF-8 を生成するような TEXT 書き込みは `DbDataTypeMismatch` を返し、セルの内容を変更せずに残します。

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

`blob_bytes` はオープン時に記録されたサイズを返します。空の操作であっても、ハンドル、オフセット、および書き込み権限のチェックは実行されます。`blob_reopen` が失敗するとハンドルは無効化されます。現在のネイティブ行ストアは位置によって行を識別しているため、テーブル内の行を削除または並べ替える前にハンドルを閉じてください。

### コンパイル済みステートメント ID のキャッシュ {#caching-compiled-statement-ids}

`core.database.sqlite.native.stmt_cache.cache` モジュールは、コンパイル済みステートメントに整数 ID を割り当てる呼び出し側向けに `StatementCache<P>` を提供します。隣接する `policy` モジュールの `lru()`、`lfu()`、または `fifo()` を使って `cache_new(capacity, lru())` のように作成します。キャッシュは渡されたポリシーの所有権を持ちます。実行時にポリシーを選択するには、生存している `&dyn EvictionPolicy` を渡して `borrow_policy(policy)` を使用します。

`insert` と `lookup` は SQL テキストとナノ秒単位の単調タイムスタンプを受け取ります。ヒットするとエントリのタイムスタンプと再利用回数が更新されます。同等のキーを挿入すると、そのプログラム ID が置き換えられ、再利用として記録されます。LRU は最も古いタイムスタンプを退避します。LFU は最も使用回数の少ないエントリを退避し、同数の場合はタイムスタンプでタイブレークします。FIFO は挿入順で選択します。カスタムポリシーでは、各候補に対して `evictable()`、`use_count()`、および `last_used_ns()` を参照できます。ポリシーが退避を拒否するか、ピン留めされたエントリや範囲外のエントリを選択した場合、満杯のキャッシュは `CeNoSpace` を返します。

`pin` は退避および `clear_unpinned()` からエントリを保護します。`stats_snapshot()` はヒット数、ミス数、退避数、ピン留め数、および容量を報告します。`CacheKey.positional_parameter_count()` と `named_parameter_count()` は、それぞれ匿名プレースホルダの出現数と重複を除いた名前付きパラメータ数を報告します。

### FTS5 ポスティングの読み取り {#reading-fts5-postings}

`core.database.sqlite.native.fts5.index` モジュールは、`InvertedIndex.add_posting(term, posting(rowid, column, position))` を通じて出現情報を受け付けます。`flush()` は現在のターム辞書を L0 セグメントへ移動します。その後の `lookup(&term)` は、すべてのセグメントとライブバッファから一致する出現情報を、rowid・列・トークン位置の昇順でマージします。`PostingList.get(index)` はこれら 3 つの座標を持つオプショナルな出現情報を返します。`term_frequency()` は出現総数を、`unique_rowids()` は重複を除いた符号付き rowid 数をカウントします。

### Spindle アダプタファサード {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` は、明示的なトランザクションハンドル、バックアップ、フック、PRAGMA、および BLOB 操作を `core.database.common.error.DbError` に適合させます。このアダプタ上では `begin_tx`、`commit_tx`、`rollback_tx` を使用してください。スコープ付きトランザクション処理には `core.database.sqlite.native.l7_api.Database` を使用してください。

### コネクションプールと解放 {#connection-pools-and-release}

`SqlitePool`、`PgPool`、および `MysqlPool` はそれぞれのアダプタ設定を所有します。`launch` は制限値を検証し、設定された最小数の接続を開きます。最小数が 0 の場合、最初の接続試行は `acquire` まで遅延されます。アダプタがオープンエラーを返した場合、プールはそのエラーを呼び出し側へ転送します。カスタムの `ConnectionPool<C>` は同期ファクトリを受け取ります。

`acquire` が成功すると、新しいチェックアウト ID を持つアフィン型の `PooledConnection<C>` が返されます。その接続とアリーナは一体となって移動します。健全なチェックアウトを返却すると、`conn_mut()` を通じて加えた変更も含めて同じ接続が再利用可能になります。

どちらの解放メソッドもチェックアウトを消費します。エラー時を含め、すべての返却経路でその処分方法を選択してください。

| 呼び出し | プールロック取得後の挙動 | 制限事項 |
|---|---|---|
| `release_healthy()` | 接続アリーナをリセットし、接続とアリーナをキューに戻し、チェックアウト数をデクリメントしてから待機者に通知します。 | 健全性の判定は呼び出し側が与えます。この呼び出し自体はヘルスチェックを行いません。 |
| `release_discard(reason)` | アリーナを破棄し、接続値を手放し、チェックアウト数をデクリメントしてから待機者に通知します。 | 明示的なベンダークローズ呼び出しはありません。値を破棄しても、下位のリソースが閉じられたことの証明にはなりません。 |

どちらのメソッドも `()` を返します。ポイズン（poisoned）状態のロックはキューとカウンタの更新を妨げます。スコープ終了、パニック、およびキャンセルによってチェックアウトが未返却のまま残ることがあります。`drain` を呼び出す前に新規の取得を停止してください。`drain` は期限まで未返却のチェックアウトを待機し、アイドル状態の接続のアリーナを破棄します。ベンダ接続のクリーンアップは接続型に依存します。

`pool.stats()` は `PoolStatsSnapshot` を返します。`idle` フィールドは待機中の接続数を、`in_use` はチェックアウト中の接続数とファクトリが接続を開いている最中の予約数の合計をカウントします。`total` はそれらの和です。`total_acquired` は成功したチェックアウト数、`total_timeouts` は取得タイムアウト数、`total_errors` は失敗したファクトリ呼び出し数をカウントします。健全な解放のたびに `total_arena_resets` がインクリメントされます。プールロックがポイズン状態の場合、7 つのフィールドすべてがゼロに設定されたスナップショットが生成されます。[コネクションプール](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` は別個のアフィンプロトコル表現です。コンストラクタとアクセサを提供しますが、`release`、`with_connection`、および `Drop` 実装はありません。これらの同期プールによって返される具象ハンドルではありません。

非同期 PostgreSQL プールおよび MySQL プールは異なるアフィンガード（`AsyncPgPoolGuard` および `AsyncMysqlPoolGuard`）を使用します。それらの明示的な `release().await` はチャネル送信を試み、宣言された `Drop` 本体は非ブロッキングの `try_send` を試みます。どちらも送信結果を破棄し、健全性や破棄の判定を受け付けません。これらの実装は、特にパニックやキャンセル時において、インタープリタ実行とネイティブ実行の双方で返却の成功や正しいデストラクタ実行タイミングを確立していません。ソースレベルの挙動については `core/database/common/pool_impl.vr`、`core/database/postgres/async_pool.vr`、および `core/database/mysql/async_pool.vr` の解放パスを参照してください。

### COPY 転送の観測 {#observing-copy-transfers}

PostgreSQL COPY および MySQL バルク転送ライターは `CopyMetricsSnapshot` を公開しています。`chunks_sent()` および `bytes_sent()` メソッドは成功した書き込み数をカウントします。`cancellations()` はキャンセルイベントを報告します。`last_write_us()` は Unix エポックからのマイクロ秒単位で最終書き込み時刻を返し、初期化時はゼロになります。

`CopyMetrics.clone()` はライブカウンタを共有します。スナップショットはコピーされた数値を保持し、転送が継続している間もその値を維持します。並行書き込み中、各カウンタは独立してサンプリングされます。`microseconds_since_last_write()` は最初の書き込み前は `-1` を返し、壁時計が逆行した場合は経過時間をゼロにクランプします。

### データベース操作のリトライ {#retrying-a-database-operation}

安全に再実行できる操作には `run_with_retry_sync(policy, body)` を使用します。`body` は `Result<R, DbError>` を返します。ランナーは最初の成功結果、あるいは `DbError.is_retryable()` が false の場合または試行予算を使い切った場合に元のエラーを返します。`RetryPolicy.default()` は初回を含めて 5 回、`aggressive()` は 10 回の試行を許可し、`disabled()` は本体を 1 回だけ実行します。[リトライポリシー](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

各リトライは、ゼロから現在の指数的上限までの間の遅延時間を選択します。`policy.with_seed(seed)` は各実行で同じ遅延シーケンスを再現します。シード値 0 はデフォルトのシーケンスを選択します。同期ランナーは次の試行の前に待機します。非同期版の `run_with_retry` は同じ本体を受け取り、タイマーを await します。`run_with_retry_inspect_sync` および `run_with_retry_inspect` バリアントは、各リトライの前に失敗した試行番号（1 始まり）、エラーメッセージ、および選択された遅延時間（ミリ秒）を渡してオブザーバを呼び出します。[リトライランナー](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### アダプティブプールサイジング {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` は CPU あたり 1 接続（最小 1）から開始します。デフォルトの上限は初期サイズの 2 倍で、`Int.MAX` でキャップされます。ミリ秒単位の取得レイテンシを `record_acquire_latency` に供給します。正のレイテンシを観測した後、`tick()` は平滑化されたレイテンシと記録された最小レイテンシを比較します。差が 3 ms 未満であれば推奨サイズを 1 増やし、6 ms を超えていれば 1 減らします。3 から 6 ms までの値は現在のサイズを維持します。`resize_count()` は推奨サイズの変更回数をカウントします。[サイジング設定](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [プールスーパーバイザ](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### ケイパビリティ型付きプールハンドル {#capability-typed-pool-handles}

`Database<P, C>` は型 `P` の共有プールを保持します。マーカー `C` によって、ハンドラが呼び出せるアダプタメソッドが決まります。アダプタはチェックアウトのために下位のプールを借用します。アプリケーションは `capability_name()` を通じてマーカーを、`capabilities().has(flag)` を通じて実行時フラグを参照できます。

すべての行を結果順に読み取るには `SqliteConnection.query_all(&sql)` を使用します。`query_first(&sql)` は最初の行の後に停止し、クエリが行を生成しない場合は空のリストを返します。どちらのメソッドも共有接続参照を受け取り、SELECT の結果およびカタログ PRAGMA を読み取ります。いずれかのクエリメソッドを通じて書き込みを実行しようとすると SQLSTATE `25006` が返されます。変更には `SqliteConnection.execute` を使用してください。

`Database<SqlitePool, C>` を使用する場合は、`core.database.sqlite` から操作プロトコルをマウントしてください。マーカー `C` によって、そのハンドルが呼び出せる操作が決まります。

| プロトコル | 必要なケイパビリティ | 操作 |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`、`query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`、`begin_immediate`、`begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

0 行を返す正常なクエリでは、`query_rows` は空のリストを、`query_first` は `Maybe.None` を返します。各トランザクションは、`commit()` または `rollback()` がその `SqliteTxScope<SqlitePool>` を消費するまで 1 つのプールチェックアウトを保持します。匿名のインメモリ SQLite データベースは 1 つの接続に属します。最大接続数 1 のプールは、健全な解放をまたいでもテーブルを保持します。その接続を破棄すると、次のチェックアウトで新しいデータベースが開かれます。[SQLite 接続](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [プール済み SQLite 操作](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

管理者ハンドルは、読み取り／書き込み／トランザクション、または読み取り専用アクセスへ権限を縮小できます。また、COPY を明示的に委譲することも可能です。結果として得られる `DbCopy` ハンドルは READ、WRITE、および COPY を持ち、さらに `DbRead` へ縮小できます。PostgreSQL 通知ハンドルは READ と NOTIFY を持ち、`notify_database_from_pool` を用いてプールから作成できます。メソッドによって送信される SQL テキストに対しては、認証済みロールの権限をデータベースサーバーが強制します。[データベースハンドル](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [ケイパビリティマーカー](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### カタログスナップショット {#catalog-snapshots}

PostgreSQL および MySQL は、各アダプタの `introspect` モジュールで `introspect_schema(conn, schema)` を公開しています。戻り値は `core.database.common.schema.SchemaSnapshot` です。キャプチャされたデフォルトスキーマ内のテーブルを検索するには `snapshot.table("", name)` を使用し、あるいはスキーマ名を明示的に渡します。`schema_diff.diff(before, after)` は変更点の順序付きリストを返し、両方の入力スナップショットを呼び出し側で利用可能なまま維持します。

複合外部キーは、各ローカル列とそれに対応する参照列のペアを保持します。PostgreSQL アダプタは、外部キーが一意インデックスとは異なる順序で参照列を指定している場合でも、それらのペアを制約の順序で読み取ります。

SQLite は `core.database.sqlite.introspect` で `introspect(&mut conn)` を公開しています。`sqlite_version()` からエンジンバージョンを読み取り、カタログフィールドのストレージクラスと位置を検査します。バージョンの欠落、不正な形式の行、または列メタデータを持たない既知のテーブルがある場合はデータベースエラーを返します。ネイティブ SQL エンジンはカタログ PRAGMA の行生成をまだ実装していないため、完全なライブ SQLite スキーマスナップショットは依然として利用できません。

### マイグレーションジャーナルエントリ {#migration-journal-entries}

`core.database.common.migrations.store` にあるベンダー中立の `MigrationStore` プロトコルは、`upsert_entry(entry)` および `execute_step(sql, entry)` に渡された `JournalEntry` の所有権を取得します。アダプタは呼び出し完了後もその行をジャーナルに保持できます。`execute_step` に渡されるステートメントは共有の `&Text` であり、ランナーは順方向ステップおよびロールバックステップの双方でマイグレーション計画からそれを借用します。

ネイティブ SQLite アダプタではスキーマ変更がロールバック後も残存するため、トランザクションステップの実行前に `migration_atomicity_unavailable` を報告します。`transactional` を `false` に設定すると、SQL を実行した後にジャーナルエントリを書き込みます。SQL の失敗時には `migration_sql` コードと下位の SQLite 診断情報が付随します。

### Postgres + MySQL パリティサーフェス {#postgres-mysql-parity-surface}

同じアーキテクチャパターンが他のバックエンドにも拡張されています。

| ケイパビリティ | SQLite | Postgres | MySQL |
|---|---|---|---|
| アフィントランザクション | ✓ `Transaction` | ✓ `PgTransaction` | ✓ `MysqlTransaction` |
| クエリキャンセル | （`sqlite3_interrupt`） | ✓ `cancel_running_query` | （KILL — 未実装） |
| LISTEN/NOTIFY pubsub | （相当機能なし） | ✓ `listen` / `notify` / `take_notifications` | （binlog — 未実装） |
| COPY バルク取り込み | （トランザクションバッチ） | ✓ `copy_in_text_lines` / `copy_out_bytes` | （LOAD DATA — 未実装） |
| プリペアドステートメント | ✓ `prepare` | ✓ 拡張プロトコル | ✓ `prepare` / `execute_prepared` |
| オンラインバックアップ | ✓ `backup_*` | （`pg_basebackup` — サーバー側） | （`mysqldump` — サーバー側） |
| フック | ✓ commit/rollback/update | （論理レプリケーション — サーバー） | （binlog — サーバー） |
| 型付き Pragma | ✓ `pragma_*` | （相当機能なし） | （相当機能なし） |
| BLOB I/O | ✓ `blob_*` | （ラージオブジェクト — 未実装） | （サーバー BLOB） |

### `SqliteApiDbError` — SQLSTATE スタイルのタグ付き直和型 {#sqliteapidberror-sqlstate-style-tagged-sum}

このモジュール配下には 2 つの異なるエラー型が存在し、`match` を行う際にはその違いが重要になります。1 つ目は loom 固有のもので、`core.database.sqlite.native.l7_api` に定義されている **`SqliteApiDbError`** です。一方、アダプタ横断の `DbError`（`core/database/common/error.vr`）はまったく別の直和型であり、`ConnectionFailed`、`QueryFailed`、`DecodeFailed`、`EncodeFailed`、`TimedOut`、`Cancelled`、`RefinementViolated`、`PoolFailure`、`AuthFailed`、`Adapter` から構成され、Postgres または MySQL アダプタが送出するものです。

アダプタは `SqlState.parse` によって生成した `SqlState` を伴う `DbError.QueryFailed` を構築できます。`SqlState.parse` は 5 文字の ASCII 大文字または数字を受け付けます。`state.code()` は検証済みテキストを借用します。ベンダー固有のエラーについては、`AdapterSpecific.new(adapter, code, message, retryable)` がアダプタ独自のコードと診断メッセージを記録します。`code()` および `message()` アクセサはそれらの値を借用します。ベンダーメッセージにはサーバー詳細が含まれる場合があります。

SQLite アダプタは `IOERR` および `CANTOPEN` に対してネイティブメッセージを保持します。どちらもリトライ不可の `DbError.Adapter` を返します。ロック競合（`BUSY` または `LOCKED`）はリトライを許可します。中断されたステートメントは `DbError.Cancelled` を返し、制約違反は SQLSTATE `23000` を保持します。

サービス側はリトライ判断に `DbError.is_retryable()` を、構造化された制約違反の取得に `as_constraint_violation()` を使用できます。返される違反情報は `kind()` と `detected_at()`、さらにオプショナルな `column()` と `predicate()` を公開します。クライアント側の篩型は自身の列と述語を提供し、サーバー側の違反は SQLSTATE から種類を導出して `predicate()` に引用符付きの制約名を提供できます。

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // ロック競合; リトライ可
    | DbLocked                     // 別トランザクションによるロック保持中
    | DbOutOfMemory
    | DbReadonly                   // 読み取り専用接続への書き込み試行
    | DbInterrupted                // ユーザーによるキャンセル
    | DbIoError(Text)              // 下位 VFS の障害
    | DbCorrupt(Text)              // ページチェックサム / フォーマット違反
    | DbFull                       // ディスク容量不足
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // API 契約違反（呼び出し側のバグ）
    | DbAuthDenied
    | DbBindRange(Int)             // パラメータインデックスの範囲外
    | DbNotADatabase
    | DbCompileError(CompileError) // パーサー / 名前解決器 / プランナー
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // 未実装の SQL 機能
```

L6 エラーから `SqliteApiDbError` へのマッピングは `db_error_from_conn` で行われます。L6 の `ConnectionError.NotWritable` は `DbReadonly` に、`NotAdmin` は `DbAuthDenied` に、といった具合に変換されます。より下位の VDBE 実行エラーは `DbStmtError` でラップされます。

## L0 — 仮想ファイルシステム {#l0-virtual-filesystem}

`VfsProtocol` プロトコルはストレージを抽象化します。本番コードもテストコードも、このサーフェスに対して一様に通信します。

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

各プロバイダは自身の関連型 `File` を宣言します。共有レコードである `OpenFlags`、`SyncFlags`、`DeviceFlags`、`Timestamp`、および `ShmLockFlags` はフィールドを公開しており、プロバイダはリクエストの読み取りとケイパビリティの報告を行えます。`VfsError` は呼び出し側がストレージ障害を処理できるよう `kind` と `message` を公開します。`flags_default`、`flags_rwc`、`flags_ro`、`sync_default`、`sync_full`、および `device_flags_default` は対応する初期値を提供します。

| バックエンド | 用途 |
|--------------|------|
| `MemDbVfs` | `:memory:` データベースおよび DST 実行向けの純粋インメモリ実装 |
| `MockVfs` | 決定論テスト向けのフォールトインジェクション（`pwrite_returns_short`、`fsync_fails`、スケジュール済み遅延） |
| `PosixVfs` | 本番 Linux / macOS バックエンド；`open` + `pread` + `pwrite` + `fsync` + POSIX アドバイザリロック |
| `Win32Vfs` | 未実装 — Win32 ファイルハンドル + `LockFileEx` |

### 5 状態の SQLite ロッキング {#five-state-sqlite-locking}

SQLite のファイルレベルロッキング状態機械は `core.database.sqlite.native.l0_vfs.locking` にモデル化されています。

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared（読み取り）
    Shared --> Reserved: acquire_reserved（書き込み意図）
    Reserved --> Pending: acquire_pending（排他ロック待機）
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`、`SHARED_SIZE` は SQLite ファイルフォーマット仕様のバイトオフセット定数と一致しているため、ディスク上のレイアウトは C-SQLite と相互にラウンドトリップ可能です。

## L1 — ページャー（アクター） {#l1-pager-actor}

ページャーはページキャッシュと WAL / ロールバックジャーナルを所有します。監督されたアクターとして動作し、すべての読み取り / 書き込み / `begin_tx` / `commit` が型付きメールボックスを経由します。これにより次の特性が得られます。

- 並行するリーダーはブロックすることなく WAL を通じてスナップショットを共有します。
- 不正なリクエストによってアクターがパニックすることはありません — 変更のコミット前に不変条件チェックが実行されます。
- チェックポイント処理は専用の兄弟アクター上で動作し、バックプレッシャーはグローバルミューテックスではなくアクターのメールボックスサイズを通じて伝播します。

## L2 — レコード層 {#l2-record-layer}

SQLite の「型アフィニティ」強制変換ルール（`TEXT`、`NUMERIC`、`INTEGER`、`REAL`、`BLOB`）を備えた varint エンコード済みレコードを扱います。照合順序は `Collation` プロトコルを通じて差し替え可能であり、`BINARY`、`NOCASE`、`RTRIM` が標準で組み込まれています。

## L4 — VDBE {#l4-vdbe}

VDBE はレジスタ SSA バイトコード仮想マシンであり、SQLite の C 実装が用いるものと同じ抽象マシンです。L5 によってコンパイルされたプログラムは `PreparedStatement.step()` を通じて L4 上で実行され、以下のいずれかを返します。

```verum
public type StepResult is
    | Done                     // ステートメント完了
    | Row(Int, Int)            // 行の開始位置 + 列数; column(i) で読み取る
    | Yield                    // コルーチンの中断（再帰 CTE、トリガー）
    | ExecError(Int, Text);    // 拡張 SQLite エラーコード + メッセージ
```

オプションの SSA パイプラインは `lift_vdbe_to_ssa(&program)` によってレジスタプログラムをリフトし、`Result<SsaProgram, Text>` を返します。成功したプログラムは最適化したり、`lower_ssa_to_vdbe` に渡したりできます。分岐やループでは、レジスタ読み取りは実際にブロックへ入ったエッジからの値を使用します。最初の書き込み前のレジスタ読み取りは、`VdbeState` の初期値を使用します。初期状態ではレジスタは SQL `NULL` で初期化され、実行前に `set_reg` で明示的な入力を供給できます。位置パラメータバインディングなどの未サポート操作に遭遇した場合、リフティングは命令アドレスを伴うエラーを返します。

## L5 — SQL フロントエンド {#l5-sql-frontend}

古典的なパイプライン構成です：字句解析器（lexer） → 構文解析器（parser） → AST → 名前解決器（resolver：名前束縛 + 型アフィニティ） → プランナー（planner：探索空間コストモデル） → コード生成器（codegen：VDBE バイトコード）。現在は以下をカバーしています。

| カテゴリ | サポート範囲 |
|----------|--------------|
| DDL | `CREATE TABLE`、`DROP TABLE`、`CREATE INDEX`、`DROP INDEX` |
| DML | `INSERT`、`UPDATE`、`DELETE`、`SELECT`（結合、サブクエリ、CTE） |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`、`COMMIT`、`ROLLBACK` |
| 式 | 算術演算、比較、`IS NULL`、`IN (…)`、`CASE … WHEN`、組み込みスカラー関数 |

ネイティブ SQL パーサーは `INSERT` 文における `ON CONFLICT … DO NOTHING` および `ON CONFLICT … DO UPDATE SET …` を受理します。conflict 句の順序、それらの `WHERE` 述語、および `excluded.name` のような式を保持します。ネイティブデータベース上でいずれかの形式を実行すると、行が変更される前にプランニングエラーが返されます。

拡張 SQL 機能（再帰 CTE、`WITHIN GROUP`、`OVER (…)`、FTS、RTree）は `core.database.sqlite.native` カタログを通じて公開されており、エンジンはキーワード構文を認識したうえで構造化された *unsupported feature（未サポート機能）* 診断を返すため、呼び出し側はクエリ途中でクラッシュすることなく検出してフォールバックできます。

## L6 — セッション {#l6-session}

`Connection` は以下を保持します。

- 開かれた `SqliteFile`（L0 経由）
- ページャーハンドル（アクター参照）
- `SchemaCache` — テーブル / インデックス / トリガーのインメモリカタログ（DDL によって更新）
- トランザクション状態機械（`TxState.Autocommit` / `Deferred` / `Immediate` / `Exclusive`）

`PreparedStatement.sql_text()` はコンパイル済みプログラムから元の SQL を借用し、ステートメントのリセットをまたいでも空白やコメントを保持します。SQLite はステートメントをプリペアする際、接続のカタログに対して各テーブル名を解決します。読み取り、挿入、更新、削除はそのテーブルの行を対象とします。複合クエリは同じ接続上の複数のテーブルを読み取ることができます。各プリペアドステートメントは、対象テーブルルートにおけるインメモリ行のスナップショットを読み取ります。カーソルを閉じたり開き直したりしても、そのステートメントによる変更は保持されます。手動ライターが `StepResult.Done` に達した後、ステートメントを `Database.flush_statement` に渡してください。成功するとそのステートメントが返されます。失敗したステートメントは接続の行を変更せずに残します。別のステートメントが同じルートを変更した場合は、最新の行からライターを再度プリペアしてください。

接続のトランザクション API はロールバック時にインメモリ行を復元し、コミット時にそれらを保持します。インメモリカーソルはテーブル行を位置によって識別するため、先行する行を削除すると後続の行で報告される ROWID が変化する場合があります。

### 仮想テーブルプロバイダ {#virtual-table-providers}

プロバイダは `core.database.sqlite.native.vtabs.protocol` の `VirtualTable` を実装します。`create` および `connect` メソッドは、列、そのアフィニティ、および非表示列を記述した `VtabSchema` を返します。`best_index` では、プロバイダは `IndexInfo` から制約と要求された並び順を読み取り、受理する各制約に対して対応する `constraint_usage` エントリを設定します。正の `arg_slot` はカーソルの `filter` メソッドへ 1 始まりの引数を割り当て、0 はその制約を未使用のままにします。カーソル自身が制約を強制する場合にのみ `omit` を設定してください。

## 可観測性 {#observability}

すべての層がトレーシングスパンを発行します。

| 層 | スパン名 |
|----|----------|
| L7 | `db.prepare`、`db.execute`、`db.query` |
| L5 | `sql.compile`、`sql.plan` |
| L4 | `vdbe.run`、`vdbe.opcode.<NAME>`（`SQLITE_DEBUG` 有効時のみ） |
| L1 | `pager.read`、`pager.write`、`pager.checkpoint`、`wal.append` |
| L0 | `vfs.read`、`vfs.write`、`vfs.fsync` |

メトリクスカウンタ：

- `db_query_total{kind="select|dml|ddl|tx"}`
- `db_query_duration_seconds`（ヒストグラム）
- `pager_cache_hits_total`、`pager_cache_misses_total`、`pager_wal_frames_total`
- `wal_checkpoint_duration_seconds`

## カタログ一覧 {#catalogue-inventory}

8 つの実行層に加えて、loom には約 360 個の*カタログ*モジュール（SQLite のサーフェス領域を定義する純粋データ + 述語定義）が含まれています。各カタログは 1 つの既知の機能（PRAGMA、C-API、組み込み SQL 関数、オペコード群など）を型付き直和型 + 分類器 + 純粋ヘルパーとしてエンコードしており、プランナー / VDBE / API 層がそのまま参照でき、適合性スイートが具体的なバイト列 / コード / デフォルト値を固定できるようになっています。

カタログはおおむねトピックごとに整理されています。

| トピック | 例 | 件数 |
|----------|-----|------|
| **C-API サーフェス** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` | ~80 |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` | ~30 |
| **SQL 演算子 / 組み込み関数** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` | ~25 |
| **仮想テーブル周辺** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `fts5_offsets_fn_api`, `dbpage_writeguard_api` | ~25 |
| **プランナー / VDBE 要素** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` | ~30 |
| **ページャー / WAL / B-tree 内部** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `xshm_barrier_doc`, `lock_modes`, `iocap_flags` | ~30 |
| **セッション / 変更セット / RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` | ~15 |
| **JSON1 / FTS5 / RTree 拡張** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` | ~15 |
| **エンコーディング / 値 / 型** | `varint_encode_api`, `serial_type_api`, `record_*`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `expr_collation_carry`, `unicode_class_collations`, `utf16_codec` | ~20 |
| **DDL / DML サーフェス** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api`, `pragma_*` | ~50 |
| **診断 / イントロスペクション** | `dbstatus_op_codes`, `db_status_api`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `cell_size_check_pragma`, `eqp_node_emitter`, `bytecode_vtab_row_shape`, `random_vtab_api`, `random_bytes_stream_api`, `dbsig_path_helper`, `print_format_api`, `printf_api`, `sqlite3_str_builder_api`, `bytecode_vtab_api`, `column_origin_name_api` | ~25 |
| **その他 / 第 1〜30 波のカタログ** | `sqlar_api`, `csv_vtab_api`, `dbpage_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `iocap_flags`, `shm_flags`, `access_flags`, `sync_flags`, `lock_modes`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `scanstatus_v2`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api`, `master_journal_api`, `transition_table_api` | ~40 |

SQLite 文字列ビルダーはバイト数をカウントします。追記によって上限を超える場合、ビルダーはそれまでの内容を維持し `SQLITE_TOOBIG` を報告します。それ以降の追記は `reset` されるまでそのエラーを保持します。これはテキスト追記と単一バイトの反復追記の双方に適用されます。

埋め込み NUL や不正な UTF-8 を含むバイト列リストの所有権を取得するには `finish_bytes` を使用します。テキスト結果を取得するには `finish` を使用し、蓄積されたバイト列を検証して不正な UTF-8 に対しては `FErr(SQLITE_MISMATCH)` を返します。

## 層別ファイル一覧 {#layer-by-layer-file-inventory}

| 層 | ファイル数 | 主なファイル |
|----|------------|--------------|
| **L0 VFS**       | 9   | `posix_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr` |
| **L1 Pager**     | 12  | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `journal/` |
| **L2 Record**    | 7   | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | 7   | `btree.vr`, `cursor.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `integrity.vr` |
| **L4 VDBE**      | 7   | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr` |
| **L5 SQL**       | 15  | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | 5   | `connection.vr`, `statement.vr`, `schema_cache.vr`, `bridge.vr` |
| **L7 API**       | 2   | `database.vr` |

エンジン本体は約 62 ファイルで構成され、カタログおよびヘルパーを含めると SQLite 互換ツリー全体は約 1,400 ファイルになります。

## 命名規約 {#naming-conventions}

カタログ作成者は、インポートグラフをクリーンに保ち、標準ライブラリ型の意図しないシャドーイングを防ぐため、小さくも厳格な命名規約に従います。

1. **予約名 — カタログの型名として絶対に再利用しない。** `Result`、`Maybe`、`List`、`Map`、`Set`、`Bytes`、`Iterator`、およびバリアントコンストラクタ `Ok`、`Err`、`Some`、`None`。カタログ内で `public type Result is | RNull | RText` を定義すると、両方をインポートする兄弟モジュールにおいて `core.Result<T, E>` を無言でシャドーイングしてしまい、下流のエラーメッセージは「Unknown variant constructor 'Ok'. Available variants: [RNull, RText]」という見落としやすいものになります。`JournalSizeResult`、`OctetLengthResult`、`CacheflushResult` のようにプロジェクト接頭辞付きの名称を使用してください。
2. **モジュール名 — 単数形、snake_case、24 文字以内。** C-API サーフェスを反映する場合は `<domain>_<aspect>_api`（例：`prepare_v3_flags_api`、`db_release_memory_per_conn_api`）、機能を反映する場合は `<feature>_<piece>`（例：`json_group_array_fn`、`wal_frame_layout`）を推奨します。
3. **バリアント — ドメイン接頭辞付き。** 兄弟モジュールの別の `Mode` と共存する可能性がある `Mode` 列挙型では、`locking_mode_pragma.Mode` の `LmNormal` / `LmExclusive` や `journal_mode_pragma_api.JournalMode` の `JmDelete` / `JmWal` のように接頭辞を付けます。
4. **サブモジュール名 `mod_`** — 自然な名前（`mod`、`module`、`iter`、`next`）が Verum のキーワードや標準ライブラリプロトコルと衝突する場合に使用します（`concat_ws_fn.fn_`、`format_fn.spec_` を参照）。

CI 実行のたびにガードレールがカタログツリーを走査し、いずれかの予約名が再定義されていれば失敗させます。

## ビルドとカバレッジ {#build-coverage}

| サーフェス | カバレッジ |
|------------|------------|
| カタログ / 型付きサーフェス | 約 1,400 個の `.vr` ファイル、8 つのエンジン層にわたる約 368 個のカタログモジュール；511 個の `@test: typecheck-pass` スモークテストがパス |
| ランタイム適合性テスト | 5 個の `@test: run-*` スモークテスト：`l0_vfs/memdb_open_write_read.vr`、`l1_pager/page_roundtrip.vr`、`l2_record/varint_roundtrip.vr`、`l2_record/crc32_vectors.vr`、`_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| C-SQLite との差分コーパス | `vcs/differential/sqlite/cross-impl/sql/` 内の 4 つの SQL フィクスチャ（`create+insert+select`、`transaction`、`join+aggregate`、`window+cte`）；ドライバは `vcs/differential/sqlite/compare.sh` |
| パフォーマンスベンチマーク | `vcs/benchmarks/macro/db_query.vr` のマクロフィクスチャ 1 件 |
| 検証 | `@verify` により B-tree 平衡条件 + WAL ヘッダ不変条件を証明 |

## ビルド衛生 {#build-hygiene}

最も重要な不変条件は 2 つの CI ガードレールによって強制されています。

1. **命名衛生** — CI ガードレールが `core/database/sqlite/native/` を走査し、`{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err, Some, None}` のいずれかに対して `public type X is …` を定義しているカタログがあれば失敗させます。これらはすべて標準ライブラリに存在し、再定義されると無言でシャドーイングを起こすためです。
2. **VBC（Verum バイトコード）コード生成の決定論性** — CI ガードレールが固定フィクスチャに対して 2 つの子 `vtest` プロセスを起動し、終了コードと stderr のシグネチャがバイト単位で一致することをアサートします。2 プロセス構成は意図的なものであり、各子プロセスには異なるハッシュテーブルシードが与えられるため、コード生成パイプラインに未ソートの反復処理が新たに混入するとテストが検出して失敗します。

## 既知の制限事項 {#known-limitations}

* **複数ページのページャー・ラウンドトリップ** — `memdb_pager_roundtrip.vr` は `run-*` ではなく `@test: typecheck-pass` として宣言されています。記録された対照テストでは複数ページのラウンドトリップが完了しません。型検査は 1 秒未満で完了しますが、実行時は `main` 内の最初の `print` を含め 3 分以内に出力が生成されませんでした。原因は未特定であり、これがページャーやコレクション伸長のボトルネックを示すものとは確立されていません。

  別途実施した 512,000 要素の `List<Byte>.push` 対照テストは 1 桁秒数で完了しました。以下のコマンドで比較を再現できます。

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  これらは記録された対照テストであり、性能保証ではありません。単一ページの `page_roundtrip.vr` 対照テストは完了しましたが、複数ページのカバレッジを示すものではありません。

* **`PosixVfs`** — 本番利用可能：実データベースのパスは、`&[Byte]` パラメータ強制変換における Tier 0 インタープリタの再帰を回避するため `safe_open_raw` を経由します。5 つの重要な L0 プリミティブ（`random_bytes`、`current_time`、`file_size`、`truncate`、`access`）はすべて実際のシステムコールに接続されており、`core.sys.locking` および `core.sys.durability` との統合も完了しています。プロセス間 WAL インデックス用の共有メモリパス（`MappedFileShm`）は未実装です。

* **C-SQLite とのファイルフォーマット互換性** — ローカルの gitignore 対象である診断ハーネスが本番 VFS パス経由で実際の SQLite 3.x ファイルをエンドツーエンドで開くところまで到達しています。完全な `parse_header → schema_walker → SELECT` の段階的検証が次の診断ステップです（タスクキューの DIAG-3..6）。

* **VBC（Verum バイトコード）インタープリタの `&[T]` パラメータ強制変換** — Tier 0 インタープリタはスライスを関数引数として渡す際に深さ 16384 まで再帰します。回避策として `&[Byte]` の代わりに `&Byte` を受け取る並列の `_raw` エントリを提供しています。`PosixVfs.open` が `safe_open_raw` を経由するのはこのためです。根本的な修正は VBC スライス引数渡し機構にあり、RUNTIME-3-DEEPER として対応待ちです。

* **標準ライブラリのモジュール横断 impl ブロックメソッド** — VBC コード生成の `compile_module_items_lenient` は、呼び出し元のスコープに存在しない他モジュール関数を本体で参照している impl ブロックメソッドを無言でドロップする場合があります。ドロップされたメソッドはモジュールロード時に次のような警告として現れます。

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  回避策：利用側の `mount` リストに不足しているモジュールを追加してください（例：`mount core.database.sqlite.native.l7_api.*` と並べて `mount core.database.sqlite.native.l5_sql.{parse_one}` を記述します）。

## 関連項目 {#see-also}

- [`Loom — SQLite エンジン詳解`](./database-sqlite-architecture) — L0（VFS）から L7（パブリック API）までの 8 層スタックの層別解剖、各上位境界が担う実際の契約、およびエンジンに併設されたカタログサーフェス。
- [`core.database.postgres`](./database-postgres) — 純粋 Verum 製 PostgreSQL v3 ドライバ：SCRAM-SHA-256、拡張プロトコル、アフィン `PgTransaction`、クエリキャンセル、LISTEN/NOTIFY、COPY ストリーミング。
- [`core.database.mysql`](./database-mysql) — 純粋 Verum 製 MySQL 8.0 バイナリプロトコルドライバ：`caching_sha2_password`、COM_STMT_PREPARE プリペアドステートメント、アフィン `MysqlTransaction`。
- [`stdlib/encoding`](/ja/docs/stdlib/encoding) — varint コーデックが置かれているモジュール。
- [`stdlib/runtime`](/ja/docs/stdlib/runtime) — ページャーアクターが使用するスーパーバイザーツリープリミティブ。
- [`stdlib/mem`](/ja/docs/stdlib/mem) — ページキャッシュを支える CBGR（ケイパビリティ付き世代参照）アリーナ。
