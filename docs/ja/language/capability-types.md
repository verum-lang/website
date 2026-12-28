---
sidebar_position: 28
title: ケイパビリティ型
description: "T with [Read, Write, ...] による型安全なケイパビリティ減衰。"
locale: "ja"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/ja/docs/language/capability-types"
---

# ケイパビリティ型 {#capability-types}

Verum には相補的な 2 つの依存性注入メカニズムがあります。

- **コンテキスト**（`using [Database, Logger]`）— 関数が*どの*リソースを必要とするか。
- **ケイパビリティ**（`Database with [Read]`）— すでに保有しているリソースに対して、関数が*何を*行うことを許されているか。

ケイパビリティ型は、呼び出し箇所に到達する前の型レベルで、型の実効的な API を狭めます。`Database with [Read]` は `.write(...)` を呼び出すことが**できません**。これは実行時チェックによるものではなく、メソッド解決がそのシンボルを見つけること自体を拒否するためです。

## クイックスタート {#quick-start}

`context`、`using [...]`、および `provide` を使って、明示的なケイパビリティ境界を今すぐ表現してみましょう。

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

## 3 つのケイパビリティ層の比較 {#three-capability-layers-compared}

| メカニズム | 構文 / モジュール | 強制されるタイミング | 制御対象 |
|---|---|---|---|
| **コンテキストシステム（DI）** | `using [Database, Logger]` + `provide` | コンパイル時の配線 + タスクローカル参照 | 関数が*どの*サービス依存関係に到達できるか |
| **ケイパビリティ型** | `Database with [Read]` | コンパイル時のメソッド解決（0 ns） | スコープ内の既存ハンドル上で*どの操作*が可視か（減衰のみ） |
| **CBGR `epoch_caps` & `PermissionRouter`** | `ThinRef` ケイパビリティビット / `core.security.permission` | 実行時のメモリ / OS 境界チェック | ポインタの読み書き・委譲権限とホスト OS リソースポリシー |

## 構文 {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

例:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) は動作する（Read ケイパビリティが .query を提供する）
    // db.write(...) は型チェックで拒否される
}
```

## 組み込みのケイパビリティ語彙 {#the-built-in-capability-vocabulary}

文法より:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

任意の `identifier` をカスタムケイパビリティとして使用できるため、ユーザーコードは組み込みリストに制限されません。組み込み語彙は、標準ライブラリが使用するコンパイラ既知の規約にすぎません。

## 部分型付け {#subtyping}

より多くのケイパビリティ（**上位集合**）を持つケイパビリティ型は、より少ないケイパビリティを持つ型の部分型（subtype）です。

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

ケイパビリティリストには少なくとも 1 つのケイパビリティが含まれている必要があります — 空の `T with []` はパーサによって `error<E076>` で拒否されます（ケイパビリティ修飾子が不要な場合は通常の `T` を使用してください）。

これが呼び出し箇所における**自動減衰（automatic attenuation）**の基盤となります。変換を明示的に書く必要は一切なく、呼び出し先が要求するケイパビリティが呼び出し元の供給するケイパビリティの部分集合であることをコンパイラが検査します。

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // fn log_stats(db: Database with [Read]) を呼び出す
    migrate(db);        // fn migrate(db: Database with [Read, Write]) を呼び出す
    purge_deleted(db);  // fn purge(db: Database with [Admin]) を呼び出す
}
```

内部の 3 つの呼び出しはすべて、それぞれが要求する型の部分型を受け取っています。

## 共用体による合成 {#composition-via-union}

単一のケイパビリティ項目は `|` による**共用体（union）**にすることができ、「これらのケイパビリティのうちいずれか 1 つがあれば十分である」ことを意味します。

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` は、そのどちらかによって満たされる 1 つのケイパビリティスロットです。ケイパビリティリストにおける共用体は、2 つの独立したケイパビリティを列挙することとは異なります。

```verum
[Read | Execute]       // 1 スロット、2 つのうち 1 つが必須
[Read, Execute]        // 2 スロット、両方が必須
```

:::caution{title="共用体形式はまだコンパイルできません"}

カンマ区切り形式は実装されていますが、共用体形式はまだ実装されていません。`Resource with [Read, Execute]` はパースできますが、`Resource with [Read | Execute]` は `unclosed delimiter ']'` を報告します — パーサがケイパビリティスロットごとに 1 つの識別子を読み取り、`|` の位置で停止するためです。選択形式自体は文法（`capability_or_expr`）に存在するため、これは機能に対する反対の決定ではなくパーサの未実装箇所です。
対応が実装されるまでは、要件をカンマ区切りリスト、または 2 つのオーバーロードとして記述してください。

:::

## 細粒度型の宣言 {#declaring-refined-types}

特定の減衰に名前を付けるには `type` を使用します。

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="減衰は強制され、名前は単一の識別子である必要があります"}
`with [...]` は実際に機能し、**強制されます** — 減衰によって取り除かれたメソッドへの呼び出しは拒否されます。

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

`type File.Read is ...` のようなドット区切りのグループ化された宣言名は使用できません。`type_def` はパスではなく単一の `identifier` を取るためであり（`grammar/verum.ebnf`）、パーサもこれに従って `error<E044>: expected `is` keyword in type definition` を報告します。グループ化する代わりに、`FileRead`、`DatabaseReadOnly`、`DbAdmin` のようにプレフィックスを付けてください。`core/` や `core-tests/` でもすでにこの記法が使われています。
:::

プレフィックスは単なる命名規約であり、実行時の意味は持ちません。意味を担うのはケイパビリティリストです。

そうすれば、関数の境界を狭い型名で記述できます。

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

## コンテキストシステムとの相互作用 {#interaction-with-the-context-system}

コンテキスト（`using [...]`）とケイパビリティで減衰された型（`T with [...]`）は直交して合成されます。コンテキストは `using [...]` で要求し（必要に応じて `Database.readonly()` のようなコンテキストメソッドを通じて変換します）、ケイパビリティ修飾された値は型付きパラメータ経由で渡します。

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger と条件付き Analytics は `using` 経由で注入される（DI）
    // `db` は `with [Read]` によって型レベルで狭められる
}
```

なお、`with [...]` は型式の修飾子であり、`using [...]` 節の内部で直接パースされることはありません。注入されたコンテキストを狭めるには、変換されたコンテキストメソッド（例：`using [Database.readonly()]`）を通すか、ケイパビリティ修飾された型パラメータを渡してください。

## ケイパビリティを尊重する標準ライブラリプロトコル {#stdlib-protocols-that-respect-capabilities}

標準ライブラリのプロトコルは、要求するケイパビリティに関してジェネリックになっています。一般的なパターンは次のとおりです。

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

`Mutation` は `DatabaseReadOnly` を受け取ることができません — プロトコル境界がそれを禁止します。

## 境界でのケイパビリティ検査 {#capability-assertion-at-call-sites}

通常の Verum コード内部では、ケイパビリティ検査は純粋に静的です — 関数のパラメータ型（`db: Database with [Read, Write]`）が、実行時マクロやキャストを一切使わずにコンパイル時に減衰を強制します。

型なし境界（FFI ハンドルや外部記述子など）では、権限を検証して狭められたケイパビリティ型を持つ `Result` を返す検査付きコンストラクタで境界をラップします。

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

構築された後は、静的な部分型関係が下流のすべての呼び出しへとケイパビリティ集合を自動的に伝播させます。

## `&T`、`&mut T`、およびティアとの関係 {#relationship-with-t-mut-t-and-tiers}

ケイパビリティの減衰は参照ティアから独立しています。自由に組み合わせることができます。

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

ケイパビリティリストが参照先の型に付く場合は、丸括弧で囲んで `&(T with [R])` とします。括弧なしの形式 `&T with [R]` は「`T` への参照、そして `[R]` で拡張」としてパースされます。構文上の位置は異なりますが最終的な効果は同じです。ただし、明示的に丸括弧を付ける方が推奨されます。

## 例 {#examples}

### 読み取り専用ファイルハンドル {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // ここで f.write(...) を呼ぶと型エラーになる。
}
```

### 管理者専用マイグレーション {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

非管理者の呼び出し元は、スコープ内に `[Read, Write, Admin]` を持たない限り**関数の引数型を名指しすることすらできません**。ケイパビリティ型は、権限不足の失敗を関数境界で表面化させます。

### 最小限の認証非依存ロガー {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Logger は [Logging, Metrics, Config, Auth] を持ち得ると想定される

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() は型エラーになる
}
```

## 文法 {#grammar}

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

## 関連項目 {#see-also}

- **[コンテキストシステム](/ja/docs/language/context-system)** — `using [...]`、DI。
- **[参照](/ja/docs/language/references)** — 3 ティアの参照。
- **[型](/ja/docs/language/types)** — ケイパビリティ型が型文法のどこに位置するか。
- **[`stdlib/security`](/ja/docs/stdlib/security)** — ケイパビリティ対応プリミティブ。
