---
sidebar_position: 17
title: モジュールシステム
description: Verum のコンパイル全体でローダー、レジストリ、ID アロケータ、キーワード規則、およびメソッド解決がどのように連携するか。
locale: "ja"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/ja/docs/architecture/module-system"
---

# モジュールシステム {#module-system}

モジュールサブシステムは、`core.mesh.xds.resources` のようなドット区切りパスを (a) ディスク上の具体的なファイル、および (b) インポート側から可視なエクスポート項目の安定した集合へと解決するための唯一の信頼できる情報源（Single Source of Truth）です。これが正しく機能するためには、相互に関連する 3 つの不変条件が成り立つ必要があります。

1. **モジュールごとに 1 つの正規キー。** あるソースファイルは、どのインポート形式から到達したかにかかわらず、正規化後は必ず 1 つのドット区切りパスによってのみアドレス指定できなければなりません。
2. **モジュールごとに 1 つの `ModuleId`。** 複数のサブシステムが独立して同じモジュールの解決を要求した場合でも、すべてが同じ数値の `ModuleId` に合意しなければなりません。
3. **コンパイルごとに 1 つの `ModuleRegistry`。** レジストリに対する複数の*ビュー*（`Shared<RwLock<…>>` ハンドル経由）が存在することはありますが、その背後にある状態は単一の信頼できるレコードでなければなりません。

これら 3 つのいずれかに違反すると、同じ名前と同じソースファイルが別々の ID で二重に出現し、`Conflicting export: 'X' already exported from ModuleId(Y)` 警告という同種の症状が発生します。

## クイックスタート {#quick-start}

`core.collections.map.Map` を明示的にマウントし、Verum の正規モジュールレジストリを通じて解決される自己完結型の単語カウンタを実行します：

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## 3 つのサブシステム {#the-three-subsystems}

| サブシステム | クレート | 役割 |
|-----------|-------|------|
| `ModuleLoader` | `verum_modules` | ディスク上の `.vr` ファイルを探索し、パースして AST をキャッシュする |
| `ModuleRegistry` | `verum_modules` | ロード済みの `ModuleInfo` と ID 割り当てを所有する |
| `Session` | `verum_compiler` | 信頼できるレジストリと ID アロケータを所有する |

各コンパイルは単一の `Session` を基点とします。すべてのローダーおよび下流のすべてのコンシューマ（型推論、VBC（Verum バイトコード）コード生成、検証）は、セッションのハンドルを通じて読み取ります。

## 正規化 — 不変条件 #1 の保証 {#canonicalisation-ensuring-invariant-1}

同じファイルが 2 つのドット区切りパスで現れることがあります。

- ソース内で宣言された*絶対*形式:
  `module core.mesh.xds.resources;`
- ファイルシステムから導出された*相対*形式（ローダーのルートが `core/` の場合、ファイルシステム由来のキーは `mesh.xds.resources` になります）。

どちらも同じキーに解決されなければなりません。`ModuleLoader` と `ModuleRegistry` に `cog_name` を設定することでこれが強制されます。最初のセグメントが cog 名に一致するパスはすべて、そのセグメントを取り除くことで正規化されます。`CompilationPipeline::new_core` と `CompilationPipeline::new` はどちらもセッション全体のレジストリおよびセッションから派生したすべてのローダーに対して `cog_name = "core"` を固定するため、すべてのローダーが同じ正規化規則に従います。

## 統一 ID 割り当て — 不変条件 #2 と #3 の保証 {#unified-id-allocation-ensuring-invariants-2-and-3}

独立したローダーが衝突する ID を発行しないよう、`FileId` と `ModuleId` の割り当ては `Session` が一元的に所有します。

- `Session` が所有するもの:
  - `next_file_id: Shared<AtomicU32>` — 信頼できる `FileId` アロケータ。
  - 信頼できる `ModuleRegistry` ハンドル（`ModuleId` 割り当て用の `ModuleRegistry::next_id: Shared<AtomicU32>` を所有）。
- `ModuleLoader` は別個の `next_file_id` および `next_module_id` カウンタを保持し、`set_file_id_allocator` と `set_module_id_allocator` を通じて共有アロケータを受け取ります。
- `Session::create_module_loader` は、自身が生成するすべてのローダーに両方の共有アロケータを接続します。
- `Session::module_id_allocator()` と `Session::file_id_allocator()` は、別の場所で生成された補助ローダー（`CompilationPipeline::new` の `lazy_resolver` など）に `Shared<AtomicU32>` ハンドルを配布します。

実践上のルールは次のとおりです。**コンパイル中に生成されるすべての `ModuleLoader` は、`session.create_module_loader()` 経由で構築するか、セッターを通じて両方のアロケータを明示的にアタッチしなければなりません。** `ModuleLoader::new(path)` を単独で呼び出すとプライベートカウンタが作成され、不変条件 #2 に違反します。

## クローンではなく単一のレジストリ — 不変条件 #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` は `Shared<parking_lot::RwLock<ModuleRegistry>>` 型を持っており、これは `Session` が所有するものと同じハンドル型です。`TypeChecker::set_module_registry` はレジストリの内容をクローンするのではなく共有ハンドルをクローン（参照カウントの増加）するため、セッションを通じて遅延ロードされ登録されたモジュールは、スナップショットのずれなく型検査から即座に可視になります。

## エクスポート重複排除 — もう一方の側面 {#export-deduplication-the-other-half}

不変条件 #1〜#3 が成り立っていることで、`ExportTable::add_export` は重複排除を正しく実行できます。その規則は次のとおりです。

- 同じ名前 + 同じ種類 + 同じ `source_module` → 何もしない（再エクスポートの重複排除）。
- 同じ名前 + 一方が `Module`、他方が非 `Module` → 非モジュール側が優先される（例: `public module panic;` + `public mount .panic.panic;`）。
- 同じ名前 + `Type` 対 `Function` + **同じ** `source_module` → 同一モジュール内での*バリアント対型の名前空間衝突*。専用の診断を出力します。

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- それ以外 → **真の**競合。異なる `source_module` で同じ名前と種類を持つということは、真に異なる 2 つのモジュールが両方とも同じ名前をエクスポートしていることを意味し、インポート側のスコープでは曖昧性を解消できません。次を出力します。

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="この規則でカバーされないケース"}

最後の節を文字どおりに読んでください。***インポート側のスコープ**で両側が同じ名前に解決される*、という点です。競合が発生するのはインポート側で曖昧になる場合であり、2 つのモジュールが単に同じ名前を宣言しただけでは発生しません。

3 つのモジュールからなる標準ライブラリで、2 つのモジュールがそれぞれ `public type S` を宣言し、3 つ目のモジュールがどちらをマウントすることもなく単純名を使用する場合を確認すると、ベイクは競合エクスポート診断を一切出力せず（**ゼロ**件で）完了します。宣言レイヤーでは何も異議を唱えません。

その代わりに起きていることは 1 つ下のレイヤーである型テーブルにあり、しかもそれはサイレントです。そのテーブルは *(単純名, 種類)* のペアをキーとして同一性を管理しており、独自の一貫性チェックでは同じ名前と種類を持つ 2 つのエントリは 1 つの ID を共有しなければならないと定めているため、同じ名前の 2 つのレコードはそこでは競合ではなく、1 つの型が 2 回登録されたものとして扱われます。どちらの宣言が生き残るかは、型の半分ごとに異なる規則で決められてきました。ID は最後の登録によって、フィールドレイアウトは最初の登録によって決まります。その結果、あるモジュールが自身のコンストラクタを受け取りながら、別のモジュールのフィールド数を出力する事態が起こり得ます。

標準ライブラリモジュール間で重複している型名を検査するには、次を実行します。

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

このパターンは、型名の前にある省略可能な型修飾子（`affine`、`linear`、`unique`、`shared`）をスキップし、プロトコルの関連型宣言（`type Item;`）を除外するために `is` を必須とし、大文字始まりの型識別子にマッチします。

2 つの宣言間でフィールド名をまったく共有しない衝突は、コンパイラが未知のフィールドオフセットの推測を拒否するため、コード生成箇所で明確に失敗します。フィールド名を共有する衝突がサイレントなサブセットであり、生き残ったレイアウト内にその名前が誤ったインデックスで*存在してしまっている*ために見逃されます。

:::

## AST ウォークフォールバック時の可視性制御 {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` は、エクスポートテーブルのフォールバックとしてモジュールの AST を走査する際、`Visibility::Public` を強制します。非公開の宣言はインポート側から不可視のままとなり、明示的なエクスポートテーブルと一致し、非公開型への推移的な参照がインポート側のスコープに漏れるのを防ぎます。

## 不変条件のまとめ {#invariant-summary}

| 防止される障害モード | 根本原因 | 強制メカニズム |
|---|---|---|
| 異なる ID 間にまたがる `Conflicting export: 'X' from ModuleId(N)` | 並列な ID アロケータ | 統一された `Session` カウンタ |
| 同じファイルが二重に登録される | 正規化されていない cog プレフィックス | `cog_name` の除去 |
| インポートされた `type X { Y }` の解決時の `type not found: Y` | 非公開型の可視性リーク | 公開項目のみの AST ウォーク |
| 遅延ロード後の型チェッカーにおける古いモジュール集合 | クローンされたレジストリスナップショット | 共有 `RwLock<ModuleRegistry>` ハンドル |

## 公開型名の一意性 — バリアントテーブル契約 {#public-type-name-uniqueness-variant-table-contract}

すべての直和型パターンマッチを支えるバリアントコンストラクタテーブルは、修飾パスではなく**単純名**をキーとしています。同じビルド構成で同時に有効な 2 つの `public type Foo is …` 宣言があると、両方のバリアントが同じ `Foo` キーの下に登録されます。2 つ目の登録は 1 つ目のバリアントをサイレントにシャドーイングし、後になって再宣言箇所から遠く離れた場所で実行時の *"method `Foo.X` not found"* パニックとして表面化します。

標準ライブラリ全体のラチェット機構が、`core/` 全体にわたって一意性を強制しています。このチェックは `@cfg` を認識するため、互いに排他的な `@cfg(...)` 属性（`target_os`、`target_arch`、`runtime`）の背後にある型同士は衝突**せず**、同じ単純名を共有できます。cfg バリアント間で並列な実装が真に必要な場合は、それぞれを独自の `@cfg(...)` の背後に配置し、同じ単純名を再利用してください。

2 つの実装で同じ概念名の下に別個の型が必要な場合に `core/` で用いられる命名規律は次のとおりです。

  * **ドメインプレフィックス**: より局所的／標準的でない側の実装にドメインプレフィックスを付け、より広い範囲で使われる実装がベア名を保持します。例: クロスベンダーの `core.database.common.error.DbError` は `DbError` のままにし、`core.database.sqlite.native.l7_api.database` の SQLite ネイティブ版は `SqliteApiDbError` とします。

  * **ベンダープレフィックス**: ワイヤプロトコル用には `Pg…`（Postgres）、`My…`（MySQL）を用います。例: `PgFrame` / `MyFrameError` / `MySimpleQueryResult`。

  * **レイヤープレフィックス**: sqlite-native 型用には、高レベル API サーフェスには `Sqlite…`（例: セル型である `SqliteValue`）、C-API サーフェスには `SqliteApi…`（例: `SqliteApiValue`、`SqliteApiDbError`）、`sqlite3_stmt_status`／カウンタ種別には `SqliteStat…`（例: `SqliteStatStmtKind`）を用います。

  * **機能サフィックス**: マーカー型には、トランザクションモードマーカー用の `…Mode`（`SessionMode`、`TransactionMode`、`StatementMode`）を用います。

  * **正規名**: より広範に利用される型が正規名を保持します。`Frame` → `core.term.render.frame`（ターミナル Layer 3 の中心となる TUI レンダリング用 Frame）、`core.database.postgres.wire.frame` は `PgFrame` となります。

## 予約キーワードとパラメータ名 {#reserved-keywords-and-parameter-names}

`grammar/verum.ebnf` では、文法全体を通じて無条件に予約されているのはわずか **3 つのコアキーワード**（`let`、`fn`、`is`）のみです。

**束縛位置およびパラメータ位置**（`let <name> = ...`、`fn f(<name>: T)`、およびパターン束縛）では、パーサー（`verum_fast_parser::pattern`）は**合計 54 個のキーワードトークン**を拒否します。内訳は **3 つのコア予約キーワード**（`let`、`fn`、`is`）に加えて **51 個の追加キーワード**です。

- **`is_reserved_keyword_token` により `E071` で拒否される 45 個の追加トークン**:
  制御フローキーワード（`if`、`else`、`match`、`for`、`while`、`loop`、`return`、`break`、`continue`）、宣言および修飾子キーワード（`type`、`mount`、`where`、`async`、`const`、`static`、`public`、`private`、`pub`、`unsafe`、`extern`、`ffi`、`defer`、`errdefer`、`try`、`throw`、`throws`、`finally`、`affine`、`linear`、`tensor`、`decreases`）、およびレキサー予約語（`as`、`in`、`checked`、`cofix`、`coinductive`、`inductive`、`inject`、`lift`、`move`、`quote`、`typeof`、`unknown`、`view`、`with`）。束縛位置でこれらのいずれかを使用すると、専用の診断が出力されます。

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **パターン位置で非束縛の固定的な意味を持つ 6 個のトークン**:
  `mut`、`ref`、`true`、`false`、`self`、`Self`。

残りの文脈依存キーワード（`module`、`protocol`、`implement`、`meta`、`context`、`provide`、`using`、`spawn`、`select`、`await`、`stream`、`set`、`gen`、`requires`、`ensures`、`invariant`、および証明 DSL キーワードなど）は、曖昧さがない限り束縛識別子やパラメータ識別子として受け入れられます。キーワード分類の全容については、**[リファレンス → キーワード](/ja/docs/reference/keywords)** を参照してください。

## パターン内のバイト文字列リテラル {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` は直接サポートされています。レキサーが `TokenKind::ByteString` を生成し、パターンパーサーが `parse_literal_pattern` およびリテラル／範囲ディスパッチでそれを処理します。

## 代入先におけるスマートポインタの自動参照外し {#smart-pointer-auto-deref-on-assignment-target}

スマートポインタレシーバを介したフィールド代入（`g: MutexGuard<Inner>` における `g.val = 100`）は、フィールド読み取りと同じ自動参照外し規則に従います。

`assignment_target_type` の field ブランチ（`crates/verum_types/src/infer/env.rs`）は、要求されたフィールドを持つ型が見つかるまで（あるいはさらなる `Target` が定義されなくなるまで）、最大 8 ホップの範囲で `protocol_checker.try_find_associated_type(ty, "Target")` を通じて `Deref.Target` 関連型チェーンをたどります。標準ライブラリの `Deref`/`DerefMut` プロトコル宣言が唯一の信頼できる情報源であり、スマートポインタのハードコードされたリストは存在しません。チェーンは `Shared<Mutex<T>>` → `Mutex<T>` → `T` のように自然に合成されます。

## プロトコルのメソッドレベル型パラメータスコープ {#protocol-method-level-type-param-scoping}

次のようなプロトコル宣言では、

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

impl が登録される際に 2 つの階層のジェネリクスが関わります。

- impl レベルのパラメータ（例: `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`）
- メソッドレベルのパラメータ（`map` 上の `B`、`F`）

2 つの階層が同じ綴りを共有する場合（`F` はよくある例です）、両者を構造的に区別し続けるために 3 つのガードが協調して機能する必要があります。

1. **プロトコル登録時**に、各メソッドレベルジェネリクスは専用スコープ内で新しい `TypeVar` に束縛されます。これがないと、`fn map<B, F>` は `Type::Var(fresh)` ではなく `Type::Named("B")` / `Type::Named("F")` としてローワリングされてしまい、impl スコープ内の独立した同名参照と曖昧性を解消できなくなります。

2. **`ProtocolMethod.type_param_names`** は、メソッドレベルジェネリクス名のリストを記録します。これはプロトコル定義自体のワイヤレベルでは使用されませんが、メソッドのシグネチャに対する後続の置換処理の際に読み取られます。

3. **`lookup_all_protocol_methods`** は、`substitute_type_params` を呼び出す前に、impl レベルの `subst_map` からメソッドレベルの名前を取り除きます。これにより、名前をキーとした impl レベルの束縛が、同じ綴りを持つ名前をキーとしたメソッドレベル参照を捕捉してしまうのを防ぎます。

`generalize_ordered` も同様に強化されました。新しい `generalize_with_vars` バリアントは、名前ベースの検索を行わずに順序付きの `TypeVar` リストを直接受け取ります。これは、`register_impl_block` のように呼び出し元がすでに impl レベルとメソッドレベルの両方の `TypeVar` を所有しており、位置合わせの保証を必要とするケース向けです。

### 位置合わせのための並び替え {#positional-alignment-reordering}

impl が `for_type` で言及されている数より多くの型パラメータを宣言している場合、余分なパラメータは位置合わせスロットの**後ろ**に配置されなければなりません。例:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- 宣言順: `[I, B, F]`。
- `for_type = MappedIter<I, F>` — スロットは 2 つだけ。
- 任意の呼び出し箇所での `receiver.args.len()` = 2。

`scheme.vars` を宣言順のまま格納すると、`bind_limit = 2` によって `receiver.args[0]` が `I` に、`receiver.args[1]` が `B` に束縛されてしまいます。これは完全に誤りであり、`F` のスロットがスキップされ、`B` がクロージャ型で汚染されます。その結果、`.next()` 呼び出し時に `Maybe<B>` が `Maybe<fn(Int) -> Int>` として現れ、ユーザーコードは「expected Int, found fn(Int) -> Int」という誤解を招くエラーで失敗します。

修正方法: スキーム生成時に、impl レベルの TypeVar を `for_type.free_vars()` に出現するかどうかに基づいて分割します。

1. **第 1 ブロック** — `for_type` に含まれる impl TypeVar（宣言順）。`receiver.args` はここへ位置ベースで束縛されます。
2. **第 2 ブロック** — `for_type` に含まれない impl TypeVar。自由変数のまま残され、実際の呼び出し時の境界や単一化から推論されます。
3. **第 3 ブロック** — メソッドレベルの TypeVar（メソッド自身の `<U>`）。

`impl_var_count` は第 1 ブロックのサイズを保持するため、`bind_limit = impl_var_count` が `receiver.args.len()` と一致します。これは `register_impl_block_inner` の Inherent ブランチと Protocol ブランチの両方に適用されます。

リグレッションカバレッジ: `vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — `once_with(|| 5).map(|x| x*10).next()` の再現テストです。

## プロトコルメソッドを呼び出すスマートポインタレシーバ {#smart-pointer-receivers-calling-protocol-methods}

### メソッド解決エントリでの自動参照外しカスケード {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` は、メソッド検索を実行する前にレシーバの `Deref.Target` チェーン（最大 8 ホップ）をたどります。このカスケードは現在の階層がそのメソッドを所有していることが分かった時点で停止するため、`mutex.lock()` は内部の `T` ではなく依然として `Mutex` に束縛されます。アンラップによって `Type::DynProtocol`（本質的にサイズ不定）が生じた場合、動的プロトコルが有効なメソッドレシーバとして機能するには参照の背後に置かれる必要があるため、レシーバは `&dyn ...` でラップされます。

ヘルパー `type_or_dyn_has_method` は、特定のスマートポインタ型を特別扱いすることなく、「この型はここでそのメソッドを所有しているか？」という問いに構造的に答えます。固有メソッドテーブル、プロトコル実装集合、および（動的プロトコルの場合は）プロトコル宣言を参照します。Heap/Shared/MutexGuard のハードコードされたリストはなく、標準ライブラリの `Deref.Target` 関連型宣言がカスケード全体を駆動します。

### 動的プロトコルメソッドの検索 {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` は、`Type::DynProtocol { bounds }` をファーストクラスのレシーバとして扱うようになりました。具象 impl が登録されていない場合（裸の dyn では常にそうです）、メソッドシグネチャは各境界プロトコルの `ProtocolDecl.methods` から直接提供されます。これは、これまで `(&dyn Protocol).method(...)` がディスパッチされてきた仕組みを反映したものであり、動的プロトコル型は検索パスにおいてファーストクラスの市民となりました。

### 診断フォールバック {#diagnostic-fallback}

`Heap<dyn P>.method()` の直接ディスパッチは、カスケードとカスケード後解決（下記）を通じて完全に配線されています。残存する `MethodNotFound` ヒントはセーフティネットとして残されており、上流の条件によって特定の呼び出し箇所でカスケードの伝播が妨げられた場合、手掛かりのない「no method named …」ではなく、明示的な参照外しによる回避策をユーザーに提示します。

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

通常の条件下では、この診断は `Heap<dyn P>` / `Shared<dyn P>` に対してはもはや出力されません。出力にこれが現れた場合はカスケードのバグを示しているため、報告する必要があります。

### カスケード後の動的プロトコル解決 {#post-cascade-dyn-protocol-resolution}

カスケードは `Heap<dyn P>` / `Shared<dyn P>` に対して `&dyn P` に到達しますが、（裸の `DynProtocol` レシーバにマッチする）**早期** DynProtocol ブランチはカスケードの前に実行されるため、ラップされた形式ではそのままではこのブランチを素通りしてしまいます。**カスケード後**の解決は、早期ブランチを鏡像のように再現します。

1. `recv_ty` から参照レイヤーを 1 つ（`&T`、`&checked T`、`&unsafe T`、`Ownership<T>`）剥がします。
2. 剥がされた型が `Type::DynProtocol { bounds, .. }` である場合、`bounds` を反復処理し、`protocol_checker.get_method_type(protocol_name, method)` からメソッドを提供します。
3. 引数を型検査し、プロトコルのメソッド型を返します。

カスケードと組み合わせることで、次の完全なチェーンが閉じます。

```
Heap<dyn Tracer>       (receiver)
  ↓ Deref.Target       (stdlib protocol)
dyn Tracer             (unsized — cascade wraps)
  ↓ wrap in &
&dyn Tracer            (cascade exit)
  ↓ peel reference
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer.start_span      ✔ resolved
```

`type_or_dyn_has_method` も同様に参照レイヤーを 1 つ剥がすため、カスケードの停止条件はカスケード後リゾルバと一致します。`&dyn P` がすでにそのメソッドを所有している場合、カスケードはそれ以上無駄にターゲットをたどることなく停止します。

リグレッションカバレッジ: `vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` は 3 つの形式すべて（`Heap<dyn P>`、`Shared<dyn P>`、および直接の `&dyn P`）をカバーしています。
