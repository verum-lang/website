---
sidebar_position: 8
title: 線形型とアフィン型
description: "型レベルで厳密に 1 回および最大 1 回のリソース消費を表し、実行時コストゼロでコンパイル時に強制します。"
locale: "ja"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/ja/docs/language/linearity"
---

# 線形性 — 線形型とアフィン型 {#linearity-linear-and-affine-types}

> **要約.** *線形（linear）* 値は**厳密に 1 回**消費されなければなりません。*アフィン（affine）* 値は**最大 1 回**消費できます。通常の値は**無制限（unrestricted）**（0 回以上使用可能）です。線形性はコンパイル時の性質であり、実行時には消滅します。

```verum
type affine FileHandle is { fd: Int };   // 破棄は可能だが、複製は不可
type linear Promise<T> is { pending: Shared<Cell<T>> }; // 解決が必須
type Point is { x: Int, y: Int };        // 通常型 — 自由に複製・破棄可能
```

:::caution{title="リソースの後始末"}
リソース修飾子は値の使用回数を制約するものであり、それ自体によってあらゆる実行パス上でデストラクタが正しく実行されることが保証されるわけではありません。インタプリタとネイティブ AOT の両方が、所有されたアフィンおよび線形タプルの分配束縛（部分パターン `(key, _)` を含む `let (key, value) = entry;`）をサポートしており、インタプリタは解決済みアフィンローカル変数からレコードおよびバリアントへの転送もサポートしています。ネイティブプログラムにおけるジェネリック呼び出し、プール所有権、および一般的な自動破棄は未完成のままです。スコープ終了時にハンドルを閉じたりロックを解放したりすることに依存する前に、対象 API の後始末契約を確認してください。[実装状況](#implementation-status)を参照してください。
:::

## クイックスタート {#quick-start}

（スコープ終了時に安全に破棄される）`affine` リソースと、`redeem` によって厳密に 1 回消費されなければならない `linear` リソース（`OneTimeTicket`）を並べて宣言します:

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## なぜ線形性なのか {#why-linearity}

ほとんどの型システムは値が**何であるか**を追跡します。線形性はそれに直交する問いを追加します: **何回**それを使用できるか、という問いです。これは値が*リソース*を表すときにまさに問うべき内容です。

| リソース | 線形性がない場合の問題 | 意図されたリソース契約 |
|---|---|---|
| ファイルハンドル | 二重クローズ / リーク | close が**厳密に**（linear）または**最大**（affine）1 回実行される |
| ロックガード | 二重アンロック / 未アンロック | `MutexGuard` はロックを取得した領域の外へ逃れられない |
| ネットワーク接続 | ソケットのリーク | すべての `Connection` が `.close()` で終了する — 静的に保証 |
| データベーストランザクション | 意図しない二重コミット | `Tx` は `commit()` または `rollback()` のいずれかで消費され、両方では消費されない |
| 暗号ナンス | ナンスの再利用 | `Nonce` は線形 — 再利用は型エラーになる |
| 物理ケイパビリティ | 意図しない複製 | `AdminToken` は操作あたり 1 回のみ使用される |
| GPU バッファ | アンマップ後の解放 | マッピングがバッファを消費し、アンマップがそれを復元する |
| ワンショット送信側 | 二重送信 | `oneshot.Sender<T>` は `.send(v)` にムーブされて消滅する |

**部分構造型理論（substructural type theory）**（Girard、Wadler）および **Linear Haskell** に着想を得た Verum の解答は、型定義におけるファーストクラスの属性です。これによりコンパイラは、複製や破棄をすべきでない値を複製・破棄することを拒否します。

### 代替手法との比較 {#compared-with-alternatives}

| アプローチ | 限界 | Verum |
|---|---|---|
| Rust のムーブ/借用 | 線形性が暗黙的 — すべての非 `Copy` 型がアフィンであり、破棄を禁止する方法がない。`Drop` トレイトはスコープ終了時に実行される。 | 明示的な `linear` が消費を強制し、`affine` は Rust のデフォルトに一致する。 |
| C++ の `unique_ptr` | 複製は禁止されるが、コンパイラが挿入するデストラクタにより**常に**破棄されるため、「必ず消費しなければならない」という検査ができない。 | `linear` が消費を静的に証明する。 |
| Haskell の `LinearTypes` | 線形性が型ではなくアロー（`a %1 -> b`）に付く。伝播が冗長になる。 | **型**に線形性が付く — レコード/バリアントを通じて自動的に伝播する。 |
| セッション型（例: `session-haskell`） | 独立した DSL であり、通常のコードと混在させにくい。 | セッション型が通常の線形値になる — 単一のモデルで扱える。 |
| 実行時リソースマネージャ | 二重クローズは実行時に検出される（検出されたとしても）。 | プログラムの実行前に型チェッカーによって検出される。 |

## 3 つのリソース種別 {#the-three-resource-kinds}

Verum のすべての型には**リソース種別（resource kind）**があり、コンパイラが型定義から導出する分類です。

```
ResourceKind = Copy      // 無制限の使用
             | Affine    // 最大 1 回
             | Linear    // 厳密に 1 回
```

規則:

- 通常の値は**無制限**に使用できます。`T: Copy` 境界に対して、チェッカーは格納されているフィールドおよびバリアントペイロードに対して規範的な `Copy` 実装を検証します。不変参照は複製できます。排他的参照およびアフィンまたは線形ペイロードは拒否されます。型 `T` のジェネリックフィールドには `T: Copy` の根拠が必要です。`Drop` 特殊化は、その型引数が `Copy` によってカバーされるすべてのケースを除外する場合に共存できます。
- 型が `affine` と宣言されている**か**、いずれかのフィールドが Affine である場合、その型は **Affine** です。
- 型が `linear` と宣言されている**か**、いずれかのフィールドが Linear である場合、その型は **Linear** です。

これが*伝播則（contagion rule）* です: 構造的コンテナは、任意のペイロードが持つ最も強いリソース規律を**継承**します。これにより、アノテーションなしで線形性を合成可能にしています。

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile は自動的に Affine — Some のペイロードが Affine であるため
```

## 構文 {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Verum がコア語彙キーワードとして指定しているのは `let`、`fn`、`is` のみですが、`linear` と `affine` はいずれも字句解析器において予約トークンであり、変数束縛位置では拒否されます（`E071`）。

### 構文例 {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// 線形性を認識する内容を伴うジェネリック型
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> は伝播則により自動的に Linear になります。
```

## 最初の例 — 閉じ忘れを許さないファイル {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f はこの呼び出しにムーブされ、消費されました。
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

使用例:

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // 借用、消費しない
    close(f);                    // ここで厳密に消費する
    // close(f); // エラー: f はすでに消費されている
}
```

もし `close(f)` を忘れても、`f` は単に*破棄（drop）* されるだけです — これは `affine` が許容する振る舞いです。クローズを**必須**にしたい場合は、それを linear として宣言します。

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // スコープ末尾でエラー: f は線形値であり、まだ消費されていません
}
```

同じプログラムが、すべての制御フローパスで `close(f)` を呼び出すまでコンパイルを拒否するようになります。

## ムーブ、借用、消費 {#moving-borrowing-consuming}

任意の値に対して 3 つの操作が存在し、線形性によってどの操作が許可されるかが変化します。

| 操作 | Copy | Affine | Linear |
|---|---|---|---|
| 暗黙コピー `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| ムーブ `let b = a; use(b)` | ✓ | ✓ | ✓ |
| 破棄（スコープ末尾、消費者なし） | ✓ | ✓ | ✗ |
| 借用 `&a` / `&mut a` | ✓ | ✓ | ✓ |
| バインディングなしのパターンマッチ | ✓ | ✓ | ✗ |

借用は線形性にかかわらず**常に**許可されます。参照がその対象を消費することはありません。

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` は共有参照を受け取るため、呼び出しが戻った後も呼び出し元は引き続き線形な接続を所有しています。

## パターンマッチによる消費 {#consuming-by-pattern-matching}

線形レコードを分配束縛すると、そのレコードが消費され、それぞれの独自のリソース種別を持つ各フィールドが個別に得られます。

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o は消費され、slot は Linear になる
    slot.take().unwrap()         // ここで slot が消費される
}
```

線形の*バリアント*型では、match のすべてのアームがペイロードを消費しなければなりません。

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // sock を消費
    Live(conn)      => conn.shutdown(),  // conn を消費
    Closed          => {},                // 消費するものがない
}
```

コンパイラは**すべての**アームがペイロードを処理していることを検証します。ペイロードを消費せずに抜けると、型エラー（linear）または警告（affine + `@must_use`）になります。

## 線形値の分割 {#splitting-a-linear-value}

たとえば全二重接続を読み取り側と書き込み側に分割する場合のように、1 つの線形値を 2 つに分割する必要があることがあります。

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

返された両方の半分は線形性を継承するため、呼び出し元はそれぞれを引き続き消費しなければなりません。

名前付きの所有アフィンまたは線形タプル（`let (key, value) = entry;`、`let (key, _) = entry;` のような部分パターン、および透過的な型エイリアスを含む）の分配束縛は、クローンせずに各束縛要素の所有権を直接移動し、スキップされた要素をスコープ終了時に解放します。この動作は Tier 0 と Tier 1 AOT の両方で有効です。参照外しされた借用からのアフィンまたは線形要素のムーブや、許可されていないフィールドムーブは引き続き拒否されます。

## 線形値の借用 {#borrowing-a-linear-value}

線形性は参照を破壊**しません**。線形の `T` に対する `&T` や `&mut T` は、その生存期間中も引き続き自由にコピー可能な借用です。

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db はまだ生きており線形であるため、以下で消費する必要がある
    db.close();
}
```

経験則: **線形性は所有権を支配し、参照は生存期間を支配します。** 両者は直交して合成され、CBGR（ケイパビリティ付き世代参照システム）が GC なしで生存期間側の安全性を保証します。

## 線形関数アロー {#linear-function-arrows}

Verum はアローレベルではなく型レベルの線形性を使用します。ただし、アローが関係するケースが 1 つだけあります: **高階消費者**です。線形引数を消費するクロージャ自体は複製できません。複製できるとその単一引数が 2 回消費されてしまうためです。コンパイラはこれを自動的に推論します。

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// 渡されたクロージャは、環境内に線形値をムーブする場合、
// 線形キャプチャとして扱われます。
```

これを明示的に意識する必要はほとんどありません。クロージャのキャプチャ規則により適切な種別が自然に導かれます。

## 線形性と非同期 {#linearity-and-async}

線形パラメータを受け取る `async fn` は、呼び出されたときにそのパラメータを 1 回消費します。線形データをキャプチャするタスクをスポーンすると、2 回以上 await したり複製したりできないタスクハンドルが生成されます。

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // エラー: task は線形データをキャプチャしており、すでに await されている
}
```

線形データをキャプチャするタスクまたは `Future<T>` は線形性を継承し、1 回消費されなければなりません。

## パターン: 規範的な線形 API {#patterns-canonical-linear-apis}

### 線形 self パラメータによる型ステート {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

すべての遷移が古い状態を**消費**し、新しい状態を**生成**します。コンパイラは、閉じられた接続で送信したり、二度閉じたりすることが絶対にできないことを証明します。

### コンパイル時完全性を備えたビルダー {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

`.build()` は `.host(..)` と `.auth(..)` の後にのみ呼び出せます。中間のビルダーは線形であるため、途中で破棄することはできません。

### ワンショットチャネル {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // Sender を消費、二度送信は不可
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### ケイパビリティトークン {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n は消費され、再利用は不可能
    ...
}
```

暗号における古典的な落とし穴であるナンスの再利用は、*型エラー*になります。実行時チェックも、コードレビューの規律も不要です。

## 他機能との相互作用 {#interaction-with-other-features}

### 篩型との併用 {#with-refinement-types}

線形性と篩型は直交しています。篩型付きの線形型を定義できます。

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

篩は SMT によって検査され、線形性はリソーストラッカーによって検査されます。一方が他方を包含することはありません。

### コンテキストシステムとの併用 {#with-context-system}

コンテキスト境界を通過する線形値も引き続き線形です。

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx は action によって消費されるか、action がエラーになる
}
```

### CBGR（3 階層参照）との併用 {#with-cbgr-three-tier-references}

参照は階層にかかわらず消費を行いません。

| 参照 | 線形 `T` との相互作用 |
|---|---|
| `&T` | 線形 `T` を消費せずに借用します。生存期間は CBGR（ケイパビリティ付き世代参照）によって管理されます。 |
| `&mut T` | 排他的に借用します。借用が終了した後に呼び出し元が所有権を取り戻します。 |
| `&checked T` | 同じセマンティクス。コンパイル時の生存期間証明。 |
| `&unsafe T` | 呼び出し元は借用が線形性に違反しない理由を手動で文書化する必要があります。 |

### コパターンとの併用 {#with-copatterns}

消費側が線形に駆動するなら、`cofix` ストリームは線形値を生成できます。これが `async` ジェネレータがワンショットセマンティクスを保持する仕組みです。

## よくある落とし穴 {#common-pitfalls}

### "すべてのアームが値をムーブするため `match` を使えない" {#i-can-t-use-match-because-every-arm-moves-the-value}

まさにそれが狙いです。すべてのアームが線形値を外へムーブすれば、コンパイラは満足します。一部のアームが消費しない場合、エラーになります — そしてそれは実際のバグ、つまりそのパス上のリソースリークです。

### "タスク間で線形値を共有する必要がある" {#i-need-to-share-a-linear-value-between-tasks}

それはできません — 単一消費に違反するためです。`Shared<Cell<T>>` でラップするか、チャネルを通じて消費側タスクに渡してください。「共有所有権」と「線形性」は矛盾します。線形値は厳密に 1 つの消費者に属します。

### "線形にしたいが、フィールドが Copy である `Int` になっている" {#i-want-linear-but-my-field-is-int-which-is-copy}

線形性は**下向き**ではなく**上向き**に伝播します。線形レコードは Copy フィールドを含むことができます。パターンマッチによってそれらのフィールドを読み取ると、レコードが消費されてプリミティブが解放されます。その後、プリミティブは自由に使用できます。

### "Rust では Drop がデストラクタを実行してくれるが、なぜ Verum は違うのか" {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

**暗黙の破棄がバグを隠す**ため、Verum の `linear` は特にこの便宜的機能を禁止しています。スコープ終了時に自動的な後始末を行いたい場合は、`affine` と `@must_use` 属性を組み合わせて使用してください — コンパイラは警告を出しますが停止はさせません。

### "`if` の片方の分岐で消費し忘れた" {#i-forgot-to-consume-in-one-branch-of-an-if}

リソースチェッカーは、到達可能な**すべての**制御フローパスで線形値が消費されることを要求します。ある分岐で `tx` を消費し（たとえば `tx.commit()`）、別の分岐で消費せずに抜けると、コンパイラはその関数を拒否します。すべての分岐で `tx` を消費する（`tx.commit()` または `tx.rollback()`）か、消費する呼び出しを `if` 式の後ろへ移動してください。

## 線形性とジェネリクス {#linearity-and-generics}

`T: Any` に対するジェネリックは、`T` のリソース種別にかかわらず許可されますが、コンパイラは種別制約を伝播させます。

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

`T` が線形である型で呼び出された場合、引数 `v` は厳密に 1 つの用途に流入しなければなりません — この場合、`Some(v)` の中へ入り、それが 1 つの用途となります。ジェネリックコード側は関知せず、インスタンス化側が検査されます。

種別を明示的に要求するには、**線形性境界（linearity bound）**を使用します。

```verum
fn drop_silently<T: Affine>(_: T) {}
// T が Copy または Affine のときにのみ呼び出し可能。Linear の場合は不可
```

未知のパラメータの暗黙的な複製を必要とする関数は `T: Copy` を要求できます。呼び出し元は一致する宣言を供給しなければなりません。

コンパイルされた宣言インターフェースは、消去された呼び出し規約とは別にソースのパラメータ型と戻り値型を保持します。したがって、コンストラクタ結果や呼び出し可能オブジェクトの境界は、シリアライズ、リンク、および特殊化の後にもジェネリック所有権ウィットネスを供給できます。欠落している宣言根拠は不明のままとなり、消去された戻り値型やテキストによる型ヒントが所有権転送を認可することはできません。このメタデータ保持は、完全なジェネリック後始末やネイティブデストラクタのカバレッジを確立するものではありません。

## 線形性とプロトコル {#linearity-and-protocols}

プロトコルメソッドは `self`、`&self`、または `&mut self` を受け取ることができます。線形型上では、`fn(self)` はレシーバを**消費**します。

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // 消費
    fn size(&self) -> Int { fs_size(self.fd) } // 借用
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

線形型によって実装可能にしたいプロトコルは、レシーバを慎重に宣言する必要があります — さもとその実装者がメソッドを提供できなくなります。

## 実装状況 {#implementation-status}

| 機能 | ステータス | 注記 |
|---|---|---|
| `linear` / `affine` `type_def` | **安定（Stable）** | 型レベルで宣言 |
| リソース種別追跡 | **安定（Stable）** | 3 つの種別: Copy / Affine / Linear |
| 伝播則（フィールド駆動の種別） | **安定（Stable）** | レコードは最も厳格なフィールドの種別を継承 |
| 線形 `self` の 1 回消費 | **安定（Stable）** | 推論時に強制 |
| `if`/`match` アーム間の破棄チェック | **成熟中（Maturing）** | すべてのアームが同等に消費 / ムーブする必要あり |
| ループを跨ぐ破棄チェック | **実験的（Experimental）** | 線形性テストスイートでカバー |
| ジェネリクスにおける `Linear` / `Affine` 種別境界 | **実験的（Experimental）** | パーサーは理解するが推論は部分的 |
| アフィンおよび線形タプルの分配束縛 | **サポート済み（Supported）** | Tier 0 および Tier 1 AOT における名前付き所有ローカル、パラメータ、部分 `(k, _)`、透過エイリアス |
| レコードおよびバリアントへのアフィン転送 | 部分的（Partial） | インタプリタ内の解決済みローカル宣言。ジェネリック所有権は未完成のまま |
| ネイティブ自動破棄 | 未完成（Incomplete） | リソース修飾子はネイティブデストラクタ実行の保証ではない |
| 線形性多相アロー | 未サポート（Not supported） | — |

適合性フィクスチャは `vcs/specs/L0-critical/memory-safety/` 配下（`cbgr-analysis/linear_types.vr` および `linear_unconsumed_on_one_branch.vr` を含む）にあります。コンパイル時の使用回数チェックと実行時の後始末は別個の要件であり、一方を通過しても他方を確立することにはなりません。

## FAQ {#faq}

**線形性は `&T` に継承されますか？** いいえ。参照は常に無制限であり、背後にある所有者のみが追跡されます。

**線形型に対して `Clone` を実装できますか？** はい。明示的な `clone` は、独自の消費義務を伴う新しいリソースを構築できます。同じ線形ストレージに対して規範的な `Copy` マーカーを宣言すると E405 になります。

**線形性は実行時パフォーマンスに影響しますか？** いいえ。これはコンパイル時の規律です。生成されるコードは、Rust プログラマが手書きするものと同一です。

**`Shared<T>` と `Heap<T>` はどうなりますか？** `Shared<T>` は参照カウントされており複製可能であるため、線形ペイロードを直接ラップすることはできません。`Heap<T>` は一意な所有ボックスであり、線形ペイロードを自由に保持できます。

**Rust の所有権との違いは何ですか？** Rust の非 `Copy` 型はすでにアフィン（ムーブのみ、破棄可能）です。Verum は消費されなければならない型のための **linear** 階層を追加し、両方のレベルを型上のファーストクラス宣言にしています。

**線形フィールドと非線形フィールドを混在させられますか？** はい。レコードの種別は、そのフィールドの中で最も強いものになります。パターンマッチによって非線形フィールドを読み取ると、レコードが消費されます。

## 関連項目 {#see-also}

- [参照と CBGR](./references.md) — 借用が線形性とどのように相互作用するか。
- [メモリモデル](./memory-model.md) — Verum におけるムーブ / コピー / 破棄のセマンティクス。
- [型ステートのクックブックレシピ](../cookbook/shape-safe.md) — 完全な型ステートの例。
- [コンテキストシステム](./context-system.md) — 線形性と親和性の高い依存性注入。
