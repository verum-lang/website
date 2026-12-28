---
sidebar_position: 28
title: 權能型別
description: "透過 T with [Read, Write, ...] 實現型別安全的權能衰減。"
locale: "zh-tw"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/zh-tw/docs/language/capability-types"
---

# 權能型別 {#capability-types}

Verum 具備兩種互補的相依性注入機制：

- **上下文（Contexts）**（`using [Database, Logger]`）— 函式需要*哪些*資源。
- **權能（Capabilities）**（`Database with [Read]`）— 函式被允許對已經擁有的資源做*什麼*。

權能型別會在任何呼叫點之前，於型別層級限縮型別的有效 API。`Database with [Read]` **無法**呼叫 `.write(...)` — 這並非因為執行期檢查，而是因為方法解析器拒絕尋找該符號。

## 快速開始 {#quick-start}

立即使用 `context`、`using [...]` 與 `provide` 表達明確的權能邊界：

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

## 三層權能機制比較 {#three-capability-layers-compared}

| 機制 | 語法／模組 | 何時強制執行 | 控制範圍 |
|---|---|---|---|
| **上下文系統（DI）** | `using [Database, Logger]` + `provide` | 編譯期接線 + 任務區域查找 | 函式可以觸及*哪些*服務相依性 |
| **權能型別** | `Database with [Read]` | 編譯期方法解析（0 ns） | 已在作用域內的控制代碼上可見*哪些操作*（僅限衰減） |
| **CBGR `epoch_caps` 與 `PermissionRouter`** | `ThinRef` 權能位元 / `core.security.permission` | 執行期記憶體／OS 邊界檢查 | 指標的讀取／寫入／委派權限與宿主 OS 資源原則 |

## 語法 {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

範例：

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) 可行（Read 權能提供 .query）
    // db.write(...) 會在型別檢查時被拒絕
}
```

## 內建權能詞彙表 {#the-built-in-capability-vocabulary}

取自語法定義：

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

任何 `identifier` 都能作為自訂權能使用，因此使用者程式碼並不限於內建清單 — 內建清單僅是標準程式庫所採用的編譯器已知慣例。

## 子型別關係 {#subtyping}

擁有較大權能**超集（superset）**的權能型別，是擁有較少權能型別的子型別：

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

權能清單必須包含至少一項權能 — 空的 `T with []` 會被剖析器以 `error<E076>` 拒絕（不需要權能限定詞時請直接使用純粹的 `T`）。

這是在呼叫點進行**自動衰減（automatic attenuation）**的基礎。你不需要撰寫任何轉換 — 編譯器會檢查被呼叫端所要求的權能，是否為呼叫端所提供權能的子集。

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // 呼叫 fn log_stats(db: Database with [Read])
    migrate(db);        // 呼叫 fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // 呼叫 fn purge(db: Database with [Admin])
}
```

這三個內部呼叫皆會收到各自所要求權能的子型別。

## 透過聯集進行組合 {#composition-via-union}

單一權能項目可以是使用 `|` 的**聯集（union）**，代表「具備這些權能中的任一項即可」：

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` 是一個單一權能槽位，只要滿足其中之一即可。權能清單中的聯集與列出兩個獨立權能不同：

```verum
[Read | Execute]       // 一個槽位，需具備兩者之一
[Read, Execute]        // 兩個槽位，兩者皆須具備
```

:::caution{title="聯集形式尚無法編譯"}

逗號分隔形式已經實作；聯集形式則尚未實作。`Resource with [Read, Execute]` 可以剖析，`Resource with [Read | Execute]` 則會回報 `unclosed delimiter ']'` — 剖析器在每個權能槽位只會讀取一個識別字並在遇到 `|` 時停止。交替選項（alternation）存在於語法定義（`capability_or_expr`）中，因此這是剖析器的缺口，而非反對此特性的決策。
在此功能實作完成前，請改以逗號清單或兩個多載函式來撰寫需求。

:::

## 宣告精化型別 {#declaring-refined-types}

使用 `type` 為特定的衰減組合命名：

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="衰減會實際強制執行，且名稱為一般識別字"}
`with [...]` 是真實且會強制執行的 — 呼叫被衰減所移除的方法會遭到拒絕：

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

目前並不支援分組的點號宣告名稱 — `type File.Read is ...`：`type_def` 接受的是一般的 `identifier`，而非路徑（`grammar/verum.ebnf`），剖析器也遵循此規則並回報 `error<E044>: expected `is` keyword in type definition`。請改用前綴而非分組命名 — 例如 `FileRead`、`DatabaseReadOnly`、`DbAdmin`，這也是 `core/` 與 `core-tests/` 已經採用的寫法。
:::

前綴僅為命名慣例；它沒有執行期意義。真正承載語意的是權能清單。

接著函式邊界便能使用這個狹義名稱來溝通：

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

## 與上下文系統的互動 {#interaction-with-the-context-system}

上下文（`using [...]`）與經權能衰減的型別（`T with [...]`）可以正交地組合：在 `using [...]` 中請求上下文（可選擇透過例如 `Database.readonly()` 等上下文方法進行轉換），並跨具型別參數傳遞具備權能限定的值：

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger 與條件式的 Analytics 透過 `using` 注入（DI）
    // `db` 透過 `with [Read]` 在型別層級加以限縮
}
```

請注意，`with [...]` 屬於型別運算式限定詞，無法直接在 `using [...]` 子句內部剖析；若要限縮注入的上下文，請透過轉換後的上下文方法（例如 `using [Database.readonly()]`），或改為傳遞具備權能限定的型別參數。

## 遵循權能的標準程式庫協定 {#stdlib-protocols-that-respect-capabilities}

標準程式庫中的協定對其權能需求採用泛型設計。常見模式如下：

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

`Mutation` 無法接受 `DatabaseReadOnly` — 協定約束會禁止此行為。

## 邊界上的權能檢查 {#capability-assertion-at-call-sites}

在一般的 Verum 程式碼內部，權能檢查完全屬於靜態機制——函式參數型別（`db: Database with [Read, Write]`）會在編譯時期強制執行衰減，而無須任何執行時期巨集或轉型。

在非型別化邊界（例如 FFI 控制代碼或外部描述子）處，請將邊界包裝在一個受檢的建構函式中，以驗證權限並回傳攜帶限縮後權能型別的 `Result`：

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

一旦建構完成，靜態子型別關係便會自動將權能集合傳遞至每一個下游呼叫。

## 與 `&T`、`&mut T` 及分級的關係 {#relationship-with-t-mut-t-and-tiers}

權能衰減獨立於參考分級之外。你可以自由地將兩者結合：

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

當權能清單位於參考目標上時，請加上括號：`&(T with [R])`。未加括號的形式 `&T with [R]` 會被剖析為「對 T 的參考，再以 [R] 擴展」— 兩者在語法位置上不同，雖然最終效果相同，但仍建議明確加上括號。

## 範例 {#examples}

### 唯讀檔案控制代碼 {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) 在此處會發生型別錯誤。
}
```

### 僅限管理員的遷移 {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

若作用域中沒有 `[Read, Write, Admin]`，非管理員的呼叫端**甚至無法寫出該函式的引數型別**；權能型別會在函式邊界就暴露出權限不足的錯誤。

### 最小化且具驗證安全性的記錄器 {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// 假定 Logger 可能攜帶 [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() 會產生型別錯誤
}
```

## 語法 {#grammar}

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

## 延伸閱讀 {#see-also}

- **[上下文系統](/zh-tw/docs/language/context-system)** — `using [...]`、相依性注入。
- **[參考](/zh-tw/docs/language/references)** — 三級參考模型。
- **[型別](/zh-tw/docs/language/types)** — 權能型別在型別語法中的位置。
- **[`stdlib/security`](/zh-tw/docs/stdlib/security)** — 權能感知的原語。
