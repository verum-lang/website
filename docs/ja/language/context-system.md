---
sidebar_position: 14
title: コンテキストシステム
description: "Verum ドキュメント: コンテキストシステム。"
locale: "ja"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/ja/docs/language/context-system"
---

# コンテキストシステム {#context-system}

コンテキストシステムは、グローバル変数、スレッドローカル変数、シングルトン、「マジック」な依存性注入（DI）といった暗黙の環境状態（ambient state）を、型付けされ明示的に宣言されたケイパビリティへと置き換えます。

## 2 つのレベル {#two-levels}

Verum は補完的な 2 つの DI 機構を提供します。

:::info{title="すでに存在するコンテキスト"}
コンテキストは `using [...]` に受け入れられる前に**宣言**されていなければなりません。そうでなければ `error<E605>: undefined context` となります。

通常のコードでよく使う 10 個は、`Logger`、`Database`、`Auth`、`Config`、`Cache`、`Metrics`、`Tracer`、`Clock`、`FileSystem`（すべて `core/context/standard.vr` 内）および `Random`（`core/context/random.vr`）です。[標準ライブラリ → context](/ja/docs/stdlib/context#the-10-standard-contexts) を参照してください。

**これ以外にも利用可能なコンテキストがあります。** 次のコマンドで宣言一覧を表示できます。

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

10 個のファイルにわたり 34 個の宣言があります。上記の 10 個の標準ランタイムコンテキスト（`core/context/standard.vr` の `context Logger` と並ぶ `core/base/log.vr` の `context type Logger is protocol` を含む）に加えて、`core/meta/contexts.vr` にある 14 個のコンパイル時コンテキスト（`TypeInfo`、`AstAccess`、`CompileDiag`、`Hygiene`、`StageInfo`、`MacroState`、`MetaRuntime`、`MetaBench`、`BuildAssets`、`CodeSearch`、`DepGraph`、`ProjectInfo`、`Schema`、`SourceMap`）、自動微分用の 3 個（`AutodiffContext`、`GradientTape`、`GradientAccumulation`）、分散処理用の 2 個（`RdmaContext`、`Supervision`）、さらに `PrecisionMode`、`ComputeDevice`、`AllocationContext`、`Benchmark` があります。独自のコンテキストを宣言する前に、まずこの一覧を確認してください。

これらのページで目にするその他の名前（`IO`、`Http`、`Store`、`Network` など）はすべて、**その例が独自に宣言している**コンテキストです。それらは説明用の例であり、標準で提供されているものではありません。スコープ内に `context Http { ... }` なしで `using [Http]` と書くとエラーになります。宣言は 1 行で行えます。

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

また、これらの例に出てくる `IO` はコンテキスト名であり、計算特性の `IO` ではない点にも注意してください。計算特性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）はコンパイラによって推論されるものであり、`using` 節に現れることはありません。
:::

### レベル 1: 静的な `@injectable` {#level-1-static-injectable}

実行時コストゼロのコンパイル時依存性注入です。

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

`inject Logger` 式はコンパイル時に解決されます。コンパイラはインジェクタグラフを走査し、スコープごとにシングルトン／リクエスト／トランジェントのインスタンスを組み立て、すでに構築済みの `&Logger` を `process` に渡します。

### レベル 2: 動的な `provide` / `using` {#level-2-dynamic-provide-using}

関数は実行時の依存関係を `using` で宣言します。呼び出し側は `provide` で実装を選択します。コンテキストプロトコルの場合、供給される値はそのプロトコルを実装していなければなりません。ジェネリックなプロバイダは、宣言された境界を通じてこれを保証できます。

コンテキストは `unsafe fn` を使って操作を宣言できます。それを呼び出すか、あるいは関数値として取得するには、`unsafe` ブロックまたは `unsafe` 関数本体が必要です。`provide` でコンテキストを供給してもこの要件は維持されます。同じプロバイダ上の安全な操作は、引き続き安全なコードから呼び出せます。

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

ここでは内側の呼び出しが `Mirror` から読み取ります。そのブロックを抜けると、次の呼び出しでは再び外側の `Local` から読み取ります。数値や無関係な `read` メソッドを持つ型を供給すると、`provide Store` の箇所でコンパイルエラーになります。

`context Storage { fn read(key: Int) -> Int; }` のような通常のコンテキストは、具体的なプロバイダのアクセス可能なメソッドを使用します。コンパイラは要求されたすべてのメソッドを、そのプロバイダの型引数、レシーバ権限、パラメータ型および結果型、ならびに宣言された依存関係と照合して検査します。

コンテキストエイリアスを通じた呼び出しは、`provide` 時に選択されたメソッドを使用します。次の例では、`lookup()` は内側ブロックの前で `12`、内側で `22`、その後で再び `12` を返します。`scoped_reads()` は `46` を返します。

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

プロバイダにはジェネリック型の具体的なインスタンス化を指定できます。`echo<T>(value: T) -> T` のように独自の型パラメータを導入するメソッドは、通常のコンテキストに組み込まれた場合、ソースチェックを通過してもバイトコード検証で失敗することがあります。

プロバイダはレキシカルスコープを持ちます。`provide Context = value;` は囲むブロックの終わりまで有効であり、`provide Context = value in { ... }` はその本体に対してのみ有効です。ネストしたプロバイダは外側の値をシャドウし、早期リターンを含めてスコープを抜けると外側の値が復元されます。同じスコープ内の重複プロバイダおよび未宣言のコンテキスト名は拒否されます。

ネストした名前付き関数は、自身の依存関係を `using [...]` で宣言するか、自身の本体内にプロバイダを配置します。その関数が宣言された時点で有効なプロバイダは、その関数の契約の一部にはなりません。呼び出し時には、呼び出し箇所で有効なプロバイダが使用されます。

## 2 つの使い分け {#choosing-between-the-two}

| 静的な `@injectable` を使う場合 | 動的な `provide` / `using` を使う場合 |
|--------------------------------|---------------------------------------|
| シングルトン / 既知のバックエンド | リクエストスコープまたは実行時に選択 |
| ゼロオーバーヘッドが必要 | 柔軟な遅延バインディングを許容できる |
| 妥当なインスタンスが 1 つしかないプロトコル | 複数の有効なインスタンスが存在するプロトコル |

両者を混在させることもできます。たとえば `Database` コンテキストをリクエストごとに動的に提供し、`Metrics` コンテキストをコンパイル時のシングルトンにすることができます。

## コンテキスト節の構文 {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // 必須コンテキスト
fn f_neg() using [A, !Network] { /* ... */ }       // A は必須、Network は禁止
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // 条件付き
fn f_tr()  using [A.readonly()] { /* ... */ }      // 変換されたケイパビリティ
fn f_als() using [A as primary] { /* ... */ }      // エイリアス付き
fn f_nam() using [db: Database] { /* ... */ }      // 名前付き（識別子束縛）
```

完全な文法では、コンテキストリスト内に 5 種類の項目が許可されています。

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### 否定コンテキスト {#negative-contexts}

`!Ctx` は「この関数は `Ctx` を使用してはならず、この関数が呼び出すものもすべて同様である」という意味です。`using [!Ctx]` を宣言した関数が `using` 節に `Ctx` を含む関数を呼び出すと契約違反となり、コンパイラは次のメッセージを出力します。

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="コンパイラの挙動"}
これは**エラー**となり、ビルドは失敗します。`Verum.toml`（またはレガシーな小文字の `verum.toml`）の `[context] unresolved_policy` で重大度を制御します。

| `unresolved_policy` | 終了コード | 診断 | メッセージ |
|---|---|---|---|
| 未指定（デフォルト） | 非ゼロ | error | 表示 |
| `"error"` | 非ゼロ | error | 表示 |
| `"warn"` | 0 | warning | 表示 |
| `"allow"` | 0 | なし | 非表示 |

また、除外指定にも実在するコンテキストを指定する必要があります。`using [!Databse]` は無言のノーオペレーションではなく `error<E605>: undefined context` となるため、タイプミスが誤って保証として解釈されることはありません。
:::

否定コンテキストは宣言された実行時コンテキスト（`Network` や `Database` など）を除外するものであり、コンパイル時の純粋性の代替には**なりません**。副作用のない関数には `pure fn`（コンパイル時の計算特性）を付与し、特定の注入済み実行時依存関係を禁止するには否定コンテキストグループを使用します。

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### コンテキストグループ {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

グループは単なる名前付きリストであり、合成可能です。

### 変換済みコンテキスト {#transformed-contexts}

`using` エントリではコンテキスト上のメソッドを呼び出すことができ、関数本体は提供されたコンテキストそのものではなく、それらの呼び出しの**結果**を受け取ります。

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

各セグメントはコンテキスト上の通常のメソッドであり、文字どおりその通りにローワリングされます。コンパイラは提供されたコンテキストを取得し、そのメソッドを呼び出し、その結果を本体用のコンテキストとして設定します。セグメントは左から右へ連鎖します。

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

変換メソッド名の固定リストはありません — コンテキストが宣言しているものなら何でも使用できます。したがって、ある変換が何を意味するかはそれを宣言するコンテキスト次第です。上記の `readonly()` は `write` がノーオペレーションまたはパニックになる `Store` を返しますが、言語側がその約束を強制してくれるわけではありません。

:::info{title="コンテキストのメソッドはコンパイル時に検査されます"}
コンテキストが宣言していないメソッドを呼び出すと、コンパイル時に `error<E606>` で拒否されます。

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### 名前付きおよびエイリアス付きコンテキスト {#named-and-aliased-contexts}

`Database as db` または `db: Database` と記述された要件は、ローカル名 `db` を束縛します。その名前を通じた呼び出しは、選択されたコンテキスト宣言に対して登録されているプロバイダを使用します。

1 つの宣言に対する 2 つのエイリアスは、同じ実行時スロットを指します。独立したプロバイダを同時に供給するには、役割ごとにコンテキストを宣言してください。同じ宣言に対するネストした `provide` は一時的にプロバイダを置き換え、スコープを抜けると外側の束縛を復元します。

### 条件付きコンテキスト（機能フラグ） {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

`using [...]` の内部では、`cfg.<flag>` は `Verum.toml` の `[features]` に裏打ちされたコンパイル時条件です。関数本体の内部では `@cfg(feature = "...")` を使用します（[属性 → 条件付きコンパイル](/ja/docs/language/attributes#conditional-compilation-cfg) を参照）。`--features analytics_enabled` を付けてコンパイルすると条件付きケイパビリティが有効になり、付けない場合はコンテキストは要求も出力もされません。

条件には次のものも指定できます。

- `identifier` — コンパイル時定数。
- `cfg.identifier` — ビルドフィーチャ。
- `platform.linux`、`platform.windows` など — ターゲットプラットフォーム。
- `T: Bound` — 型制約条件。
- これらを `&&`、`||`、`!`、`(…)` で組み合わせた任意の論理式。

## 非同期境界を越えた伝播 {#propagation-across-async-boundaries}

コンテキストスタックは**タスクローカル（task-local）**です。非同期処理および構造化並行性はコンテキストスタックを保持します。

- **`spawn`** は親のコンテキストスタックをクローンします。
- **`.await`** は中断（サスペンド）をまたいでスタックを保持します。
- ジェネレータ内の **`for await`** は yield ごとにスタックを保持します。
- **`nursery`** は子タスクへスタックを継承させます。
- **チャネルの `send`/`recv`** は伝播*しません* — チャネルはデータのパイプであり、ケイパビリティのパイプではないからです。

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // Database + Logger を継承する
        primary_flow(req).await
    }
}
```

## コンテキストプロトコル {#context-protocols}

`context protocol` は、プロトコル（型が実装する）とコンテキスト（関数が要求する）の両方を兼ねます。この二重の役割により、`Logger` は `implement Logger for Console {}` と `using [Logger]` の両方に登場できます。

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

等価な型定義形式は `context type Clock is protocol { ... };` です。どちらの形式も、同じジェネリックパラメータ、関連型、制約、およびコンテキストメソッド契約を保持します。通常のコンテキストレコードはプロトコルではないため、`implement` 宣言のプロトコル側には指定できません。逆に、`context` なしで宣言された通常の制約プロトコルを `using [...]` 節で要求することもできません。コンテキストプロトコルのメソッドは、直接呼び出すだけでなくメソッド値として束縛することもできます。

リネームされた `mount` は、選択されたプロトコルの同一性を保持します。その `using` 束縛を通じた呼び出しは、そのメソッドが要求する追加コンテキストを含め、宣言された引数型および結果型を検査します。型をインポートしても、そのフィールドで使われている型やコンテキストまで自動的に `mount` されるわけではありません。自身のソースで使用する名前はそれぞれ明示的に `mount` してください。

## メタコンテキスト — コンパイル時の鏡像 {#meta-contexts-the-compile-time-mirror}

コンテキストシステムはコンパイル時プログラミングにも拡張されています。`meta fn` 関数は実行時関数と**同じ `using [...]` 構文**でケイパビリティを宣言しますが、それらのコンテキストはコンパイラによって提供され、実行時コストゼロでコンパイル時に実行されます。

```verum
// 実行時コンテキスト — 呼び出し側でプロバイダを明示
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// メタコンテキスト — プロバイダはコンパイラであり暗黙
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

14 個のメタ専用コンテキストが言語に同梱されています。`BuildAssets`、`TypeInfo`、`AstAccess`、`CompileDiag`、`MetaRuntime`、`MacroState`、`CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph`、`MetaBench`、`StageInfo`、`Hygiene` です。`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` のような複合グループは、実行時コンテキストにおける `using WebRequest = [...]` パターンと対になるものです。API の全貌については **[標準ライブラリ → meta](/ja/docs/stdlib/meta)** を参照してください。

## コンテキストが消去される場所 {#where-contexts-are-erased}

静的に提供されたコンテキスト（コンパイル時解決を伴う `@injectable`、または単相化されたコールグラフ内の `provide`）は**完全に消去**されます — 生成されたコードは具象関数を直接呼び出します。

動的に提供されるコンテキストでは、アクセスごとにタスクローカルストレージからのポインタロードが 1 回発生します（約 5〜30 ns）。

## コンテキストではないもの：代数的エフェクトに対する意図的な代替設計 {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Verum のコンテキストシステムは**ケイパビリティベースの依存性注入（DI）**であり、代数的エフェクトシステムではありません。この区別は意図的な設計上の選択であり、2 つの機構がしばしば混同されるため、掘り下げて説明する価値があります。

### エフェクトシステムの系譜 {#the-effect-system-tradition}

**Koka**、**Effekt**、**Eff**、**Frank**、**OCaml 5** といった言語では、外部世界とのあらゆるやり取り（ロギング、I/O、非決定性、可変状態、例外）が*エフェクト操作（effect operation）*としてモデル化され、周囲の*ハンドラ（handler）*がそれを解釈します。ハンドラは中断された計算に値を渡して再開（resume）したり、中断（abort）したり、複数回実行したり（非決定的探索のサポート）、他のハンドラと合成して解釈を積み重ねたりできます。これにより、依存性注入、例外処理、コルーチン、ジェネレータ、トランザクション状態、論理プログラミングが単一の洗練された機構へと統合されます。

```koka
// Koka — 代数的エフェクトとしての Logger
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // ここで中断（suspend）するかもしれない！
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // 何をするかをハンドラが選ぶ
  }
  greet("world")
}
```

### Verum がこれを採用しない理由 {#why-verum-does-not-do-this}

エフェクト操作は通常の関数呼び出しではありません。原理上、ある操作が自身の継続を捕捉する可能性があるため、すべての呼び出し箇所をスタック切り替えが起きうるものとしてコンパイルする必要があります。Koka のエビデンス渡し変換、Effekt のケイパビリティ渡しスタイル、OCaml 5 のファイバベースランタイムはいずれもこのコストを削減していますが、実際には一度も再開を行わない操作であっても、完全なエフェクト機構のコストを支払うことになります。

Verum の設計を導いた経験的な知見は次のとおりです。実際のコードにおいて、**「エフェクトフルな」操作の圧倒的多数は単なる依存性注入です**。「`Logger` をくれ」「`Database` をくれ」「`Clock` をくれ」という呼び出しは、継続を捕捉したいわけではありません。それらが求めているのは vtable ディスパッチと、テスト時にモックに差し替えられる手段です。

### Verum が選ぶトレードオフ {#the-tradeoff-verum-makes}

Verum のコンテキストシステムは、システムプログラマなら誰もがすでに理解している機構でその一般的なユースケースに応えます。

| 観点                  | 代数的エフェクト（Koka, Effekt, OCaml 5）     | Verum のコンテキスト（`using [...]`）              |
|-----------------------|-----------------------------------------------|----------------------------------------------------|
| **表現力**            | ハンドラが `resume`、`abort`、複数回再開を行える | 通常の仮想ディスパッチ。再開は行わない             |
| **コンパイル方式**    | エビデンス渡し / CPS / ファイバのスタック切替 | タスクローカルストレージに対する vtable ディスパッチ |
| **呼び出しコスト**    | 些細な操作でも数十ナノ秒                      | 動的で約 5〜30 ns、単相化時はゼロ                  |
| **コストモデル**      | すべてのエフェクト操作が中断しうる            | 操作数に依存しない関数呼び出しコスト               |
| **テスト**            | ハンドラを差し替える                          | プロバイダを差し替える（`provide X = mock`）       |
| **非同期との関わり**  | エフェクトが非同期を包含する                  | 非同期とコンテキストは直交し、きれいに合成できる   |
| **メンタルモデル**    | ハンドラ代数 / フリーモナドを学ぶ             | 「言語レベル構文を備えた DI」                      |

再解釈（reinterpretation）そのものが目的となる**残り 5 % のケース** — 非決定的探索、確率的プログラミング、バックトラッキングパーサ、証明探索 — に対して、Verum はメタプログラミング、タクティクコンビネータ、および明示的な継続（`async`/`await`、コルーチン形式のジェネレータ）を提供します。これらのいずれも、プログラム内のすべての関数に実行時コストを課すことはありません。

### 実務上の意味 {#what-this-means-in-practice}

- **`Logger.info` の呼び出しは vtable ディスパッチ**であり、中断ポイントではありません。
- **コンテキストプロバイダはレキシカルスコープによって合成**され、ハンドラの積み重ねでは合成されません。
- **関数のシグネチャにコンテキストを追加しても、その ABI は変わりません**（ケイパビリティ要件が加わるだけで、生成されるコードパスは同じ形状になります）。
- **コンパイル時 DI と実行時 DI が 1 つの表層構文を共有**します — 両方とも `using [...]` を使います。エフェクトシステムは、このような形でコンパイル時のメタ機能と実行時 DI を統合しません。

Koka や OCaml 5 から移行してきた場合の思考の切り替えはこうです。**Verum のコンテキストは意図的にできることを減らしています。** `resume` は失われますが、プログラムが成長しても平坦なままのコストモデル、コンテキストスタックを `spawn` にそのまま渡して動作させられる手軽さ、そして言語レベルの DI 機構を持たない言語が上に積み上げざるを得ないフレームワークの煩雑さなしに依存性注入の代数全体を手に入れることができます。

## 文法 {#grammar}

[文法リファレンス](/ja/docs/reference/grammar-ebnf)より:

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## 実践例 — Web サービスの配線 {#worked-example-wiring-a-web-service}

典型的なトップレベルのエントリポイントでは、すべてのコンテキストを一度にレイヤリングします。ここに示すのは構造スケッチであり、単体で動作するプログラムではありません。`ConsoleLogger`、`PrometheusMetrics`、`HttpServer`、`Request`/`Response`、`ok_response` はアプリケーション側で用意するものであり、`core` が同梱しているのは `PgConfig`、`PgAdapter`、`LogLevel`、および `SystemClock`（`core.database.sqlite.native.l0_vfs.clock.system_clock()` 経由）です。

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

複数バインド形式の `provide` は、カンマ区切りの束縛と**必須の**ブロックを取ります — 束縛はそのブロック内でのみスコープに入り、それ以外では無効です。単一バインドでは、囲むスコープの終わりまで有効な `provide X = v;`、または `provide X = v { ... }` を使用できます。

`handle` 関数は必要なすべてのケイパビリティをシグネチャで宣言しています。必要なケイパビリティを宣言せず（または `provide` で供給せず）にコンテキスト操作やコンテキストを要求する関数を呼び出すと、`error<E613>: context 'Database' used but not declared in function signature` で拒否されます。

この義務は伝播します。コンテキストを一切宣言していない関数から `handle(req)` を呼び出すと拒否されます。

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

*別の*コンテキストを宣言しても満たすことはできません — チェックは `using` 節の有無ではなく名前を比較するためです。したがって、関数で呼び出しをラップすることによって要件を消し去ることはできず、まさにそれが「隠れた状態なし（no hidden state）」が意味ある保証であるための要となります。

テストではモックに差し替えます。

```verum
@test
async fn test_handler() {
    // 複数のコンテキストを同時に指定: カンマ区切りの束縛と 1 つのブロック。
    // `in` は単一の束縛をスコープ化するものであり、連鎖しない。
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="上記 4 つのうち同梱されているものと自分で書くもの"}
`core/` には標準ランタイムコンテキスト（`core/context/standard.vr` の `Logger`、`Clock`、`Database`、`Metrics` 他 5 個と `core/context/random.vr` の `Random`、さらに `core/` の他モジュールにある 24 個のドメイン／メタコンテキスト）と、上記のテストダブルのうち 1 つである `NullLogger`（`core/base/log.vr`）が同梱されています。残りの 3 つはアプリケーション自身のスキーマに合わせて定義します。

```verum
// 例の中で差し替えている 3 つは core ではなくテスト側で宣言する。
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

モックフレームワークは不要です。DI コンテナも不要です。コンテキストは宣言されたケイパビリティインターフェース（通常の値型ではありません）であり、`provide` はレキシカルスコープに対して具象実装を束縛し、残りはコンパイラが検証します。

完全なビルド例は [HTTP サービスチュートリアル](/ja/docs/tutorials/http-service) を参照してください。

## 関連項目 {#see-also}

- **[標準ライブラリ → context](/ja/docs/stdlib/context)** — `Provider`、`Scope`、および `ContextError` 型。
- **[非同期と並行処理](/ja/docs/language/async-concurrency)** — タスクをまたいだコンテキストの受け渡し。
- **[アーキテクチャ → 実行環境 (θ+)](/ja/docs/architecture/execution-environment)** — コンテキストがメモリ／リカバリ／並行性とどう相互作用するか。
- **[アーキテクチャ → ランタイムティア](/ja/docs/architecture/runtime-tiers)** — ランタイムがタスクローカルストレージをどう実装しているか。
- **[HTTP サービスチュートリアル](/ja/docs/tutorials/http-service)** — HTTP サービスにおけるエンドツーエンドのコンテキスト注入とモックテスト。
- **[クックブック → 共有状態](/ja/docs/cookbook/shared-state)** — `Mutex` でラップしたコンテキストが適切な場合。
