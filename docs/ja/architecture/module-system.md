---
title: "モジュールシステム"
description: "ローダ、レジストリ、および ID アロケータがどのように協調動作するか"
locale: "ja"
canonicalId: "architecture/module-system"
canonicalSha256: "882a7b2788debb5b"
slug: "/ja/docs/architecture/module-system"
---

# モジュールシステム {#module-system}

モジュールサブシステムは、`core.mesh.xds.resources` のようなドット区切りパスを (a) ディスク上の具体的なファイル、および (b) インポート側から可視なエクスポート項目の安定した集合へと解決するための唯一の信頼できる情報源（Single Source of Truth）です。これが正しく機能するためには、互いに噛み合う 3つの不変条件が成り立つ必要があります。

1. **モジュールごとに 1つの正規キー。** どのインポート形式で到達したかにかかわらず、特定のソースファイルは正規化後、ただ 1つのドット区切りパスでアドレス指定できなければなりません。
2. **モジュールごとに 1つの `ModuleId`。** 複数のサブシステムが独立して同じモジュールの解決を要求した場合でも、すべて同じ数値の `ModuleId` に一致しなければなりません。
3. **コンパイルごとに 1つの `ModuleRegistry`。** （`Shared<RwLock<…>>` ハンドルを通じて）レジストリへの複数の*ビュー*が存在することはあっても、その背後にある状態は単一の権威あるレコードでなければなりません。

これら 3つのいずれかに違反すると、同じ種類の症状が発生します。すなわち、同じ名前と同じソースファイルが別々の ID の下で 2回出現し、`Conflicting export: 'X' already exported from ModuleId(Y)` という警告が出ます。

## 3つのサブシステム {#the-three-subsystems}

| サブシステム | クレート | 役割 |
|--------------|----------|------|
| `ModuleLoader` | `verum_modules` | ディスク上の `.vr` ファイルを探索し、パースし、AST をキャッシュする |
| `ModuleRegistry` | `verum_modules` | ロード済みの `ModuleInfo` と ID 割り当てを所有する |
| `Session` | `verum_compiler` | 権威あるレジストリと ID アロケータを所有する |

各コンパイルは単一の `Session` にアンカーされます。すべてのローダおよび下流のすべてのコンシューマ（型推論、VBC（Verum バイトコード）コード生成、検証）は、セッションのハンドル経由で読み取ります。

## 正規化 — 不変条件 #1 の保証 {#canonicalisation-ensuring-invariant-1}

同じファイルが 2つのドット区切りパスの下で現れることがあります。

- ソース内で宣言された*絶対*形式:
  `module core.mesh.xds.resources;`
- ファイルシステムから導出された*相対*形式（ローダのルートが `core/` であるため、ファイルシステム由来のキーは `mesh.xds.resources` になります）。

どちらも同じキーに解決されなければなりません。これを担うのが `ModuleLoader` と `ModuleRegistry` 上の `cog_name` です。これが設定されていると、最初のセグメントが cog 名に一致するパスは、そのセグメントを剥がすことで正規化されます。`Pipeline::new_core` と `Pipeline::new` はどちらもセッション全体のレジストリとセッションから派生したすべてのローダに `cog_name = "core"` を固定します。

設定されている場合、ローダとセッション全体のレジストリの両方が、最初のセグメントが cog 名に一致するパスからそのセグメントを剥がして正規化します。`Pipeline::new_core` と `Pipeline::new` はそれぞれセッションの cog 名として `core` を固定するため、セッションから派生したすべてのローダが同じ正規化規則を参照します。

## 統合 ID 割り当て — 不変条件 #2 と #3 の保証 {#unified-id-allocation-ensuring-invariants-2-and-3}

統合以前は、3つの単調増加カウンタが独立して `ModuleId` 値を払い出していました。

- `Session::next_file_id`（一部の経路では `ModuleId` 用にも使われていた `FileId` カウンタ）
- `ModuleRegistry::next_id`
- `ModuleLoader::next_file_id`（`FileId` *と* `ModuleId` の両方のアロケータとして使われていた同一フィールド — これ自体が別のバグでした）

3つのカウンタが独立して動作していたため、一方で割り当てられた `ModuleId` が、すでに他方で使用中の `ModuleId` と容易に衝突していました。修正内容は次のとおりです。

- `Session` は以下を所有します:
  - `next_file_id: Shared<AtomicU32>` — 権威ある `FileId` アロケータ。
  - 間接的に `ModuleRegistry::next_id: Shared<AtomicU32>` アロケータ（`Session` がレジストリハンドルを所有しているため）。
- `ModuleLoader` には `set_file_id_allocator` と `set_module_id_allocator` があります。どちらもオプショナルで、接続されるとローダはローカルカウンタの代わりに共有カウンタを使用します。
- `Session::create_module_loader` は、作成するすべてのローダに両方のアロケータを配線します。
- `Session::module_id_allocator()` と `Session::file_id_allocator()` は、別の場所で作成された二次ローダ（例: `Pipeline::new` の `lazy_resolver`）に `Shared<AtomicU32>` ハンドルを渡します。
- `ModuleLoader::next_file_id` は `next_file_id`（`FileId`）と `next_module_id`（`ModuleId`）の 2つのフィールドに分割されました。両者の混同はバグでした。

実務上のルール: **コンパイル中に作成されるすべての `ModuleLoader` は、`session.create_module_loader()` を通じて構築するか、セッタ経由で両方のアロケータを手動で接続しなければなりません**。`ModuleLoader::new(path)` だけで近道をするローダは独自のプライベートカウンタを持ち、不変条件 #2 を破ります。

## クローンではなく単一レジストリ — 不変条件 #3 {#one-registry-not-a-clone-invariant-3}

以前は `TypeChecker::set_module_registry` がセッションレジストリの内容を `.read().clone()` して 2つ目の `Shared<ModuleRegistry>` を作っていました。2つのコピーは乖離しました。遅延ロードされたモジュールはセッション側のレジストリに入りますが、型チェッカ側のローカルスナップショットは古い状態を保持したままでした。

現在、`TypeChecker::module_registry` フィールドは `Shared<parking_lot::RwLock<ModuleRegistry>>` であり、`Session` が所有するものと**同じ**型かつ**同じ**ハンドルです。`set_module_registry` は内容ではなくハンドルを複製する（参照カウントを増やす）だけです。`self.module_registry` と `self.session_registry` の両方が、今や単一の権威あるレジストリを指しています。

## エクスポート重複排除 — もう半分の仕組み {#export-deduplication-the-other-half}

不変条件 #1〜#3 が成り立っている状態で、`ExportTable::add_export` は正しく重複排除を行えます。その規則は次のとおりです。

- 同じ名前 + 同じ種類 + 同じ `source_module` → 何もしない（再エクスポートの重複排除）。
- 同じ名前 + 一方が `Module`、他方が非 `Module` → 非モジュールが優先（例: `public module panic;` + `public mount .panic.panic;`）。
- 同じ名前 + `Type` 対 `Function` + **同じ** `source_module` → 1つのモジュール内における*バリアント対型の名前空間衝突*。ターゲットを絞った診断を発行します:

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- それ以外 → **真の**競合。同じ名前と種類で異なる `source_module` であることは、真に異なる 2つのモジュールが同じ名前をエクスポートしていることを意味し、インポート側のスコープでは曖昧性を解消できません。次を発行します:

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="この規則がカバーしない範囲"}

最後の節を文字どおりに読んでください: ***インポート側のスコープ**で両者が同じ名前に解決される*。競合が発生するのはインポート側が曖昧になる場合であり、2つのモジュールが単に同じ名前を宣言したときではありません。

3モジュールの標準ライブラリで、2つのモジュールがそれぞれ `public type S` を宣言し、3つ目のモジュールがどちらもマウントせずにその裸の名前を使う場合を検証したところ、ベイク処理は競合エクスポート診断を **ゼロ件** 出力して完了します。宣言レイヤでは何も異議を唱えません。

代わりに起きるのは 1層下の型テーブル内であり、しかも無音で発生します。そのテーブルは同一性を *(単純名, 種類)* の組でキー付けしており、自身の整合性検査では同じ名前と種類を持つ 2つのエントリが 1つの ID を共有しなければならないと定めているため、同名の 2つのレコード型はそこでは競合ではなく「1つの型が 2回登録されたもの」になります。どちらの宣言が生き残るかは、型の半分ごとに異なる規則で決まっていました。ID は後の主張が勝ち、フィールドレイアウトは最初の登録が勝っていました。その結果、あるモジュールが自身のコンストラクタを受け取りつつ、別のモジュールのフィールド数を出力する事態が起こり得ました。

標準ライブラリモジュール間で重複する型名を調査するには、次を実行します:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

このパターンの 3つの要素は不可欠であり、導入前はいずれも誤った数値を返していました。`type affine SqliteTxScope` はキーワードと名前の間に修飾子（MODIFIER）を置くため、次の単語をそのまま拾うパターンでは `affine` を 41回カウントしてしまいます。`is` を必須にすることで `type Item;`——定義ではなくプロトコル内の関連型——を除外でき、そうしないとこれが 326件で最上位になります。また先頭を大文字に限定することで、小文字の修飾子を完全に排除します。

したがってこれはコーナーケースではなく一般的なケースです。2つの宣言がフィールド名を共有しない衝突は、出力箇所で大声で失敗します——`FIELD-GUESS-HARD-1` がオフセットの推測を拒否します。フィールド名を共有する衝突は、生き残ったレイアウト内にその名前が（誤ったインデックスで）存在してしまうため、無音のサブセットとなります。

:::

## AST ウォークフォールバック時の可視性検査 {#privacy-at-ast-walk-fallback}

以前は `find_type_declaration_in_module` が可視性を無視して名前一致のみでモジュール AST を走査していました。そのため、エクスポートテーブルに項目がないインポート側へと非公開型が漏れ出し、インポート側は（誤った）自身のスコープに対してその非公開型の推移的な型依存関係を解決しようとして、誤解を招く「type not found: X」エラーを生成していました。

この検査は現在 `Visibility::Public` を尊重するようになっており、明示的なエクスポートテーブルと一致して、非公開宣言はインポート側から不可視になっています。

## 発生しなくなった障害モード {#failure-modes-we-no-longer-see}

| 観測された症状 | 根本原因 | 修正方法 |
|----------------|----------|----------|
| `Conflicting export: 'X' from ModuleId(N)`（複数の異なる N） | 並列 ID アロケータ | 統合カウンタ |
| 同一ファイルの二重登録 | パス正規化漏れ | `cog_name` の剥離 |
| インポートされた `type X { Y }` の解決時に `type not found: Y` | 非公開型の漏洩 | 公開項目のみの AST ウォーク |
| 遅延ロード後に型チェッカが古いモジュール集合を参照する | レジストリクローンの乖離 | 共有ハンドルでの重複排除 |

## 公開型名の一意性 — バリアントテーブル契約 {#public-type-name-uniqueness-variant-table-contract}

すべての直和型パターンマッチを支えるバリアントコンストラクタテーブルは、修飾パスではなく**単純名**でキー付けされています。同じビルド構成で同時に有効な 2つの `public type Foo is …` 宣言があると、両方のバリアントが同じ `Foo` キーの下に登録されます。2番目の登録が最初のバリアントを無音でシャドウイングし、後から再宣言箇所から遠く離れた場所で実行時パニック *「method `Foo.X` not found」* として表面化します。

標準ライブラリ全体のラチェット機構により、`core/` 全体にわたって一意性が強制されます。この検査は `@cfg` を認識しており、排他的な `@cfg(...)` 属性（`target_os`、`target_arch`、`runtime`）の背後にある型は衝突**せず**、同じ単純名を共有できます。cfg バリアント間で並列な実装が真に必要な場合は、それぞれを独自の `@cfg(...)` の背後に配置して同じ単純名を再利用してください。

同じ概念名の下で異なる型が必要になった場合に `core/` で用いられる命名規律は次のとおりです。

  * よりローカル／非正規な実装に**ドメイン接頭辞**を付け、より広い適用範囲を持つ実装が裸の名前を保持します。例: ベンダー横断の `core.database.common.error.DbError` は `DbError` を保持し、`core.database.sqlite.native.l7_api.database` にある SQLite ネイティブ版は `SqliteApiDbError` になります。

  * ワイヤプロトコル用の**ベンダー接頭辞**: `Pg…`（Postgres）、`My…`（MySQL）。例: `PgFrame` / `MyFrameError` / `MySimpleQueryResult`。

  * sqlite-native 型用の**レイヤ接頭辞**: 高レベル API サーフェスには `Sqlite…`（例: セル型 `SqliteValue`）、C-API サーフェスには `SqliteApi…`（例: `SqliteApiValue`、`SqliteApiDbError`）、`sqlite3_stmt_status` / カウンタ種別には `SqliteStat…`（例: `SqliteStatStmtKind`）。

  * マーカー型用の**機能接尾辞**: トランザクションモードマーカーには `…Mode`（`SessionMode`、`TransactionMode`、`StatementMode`）。

  * **正規名**はより広い適用範囲の型に残します: `Frame` → `core.term.render.frame`（ターミナル Layer 3 の中心となる TUI レンダリングフレーム）。`core.database.postgres.wire.frame` は `PgFrame` になります。

## 予約語と仮引数名 {#reserved-keywords-and-parameter-names}

以前: キーワードを仮引数名として使う（`fn f(mount: Text)`、`fn f(fn: Int)`）と、汎用的な `expected pattern` パースエラーが発生していました。

現在、パーサレキサは中央の `is_reserved_keyword_token` 検査を備えており、識別子が要求される箇所にキーワードが現れると次を出力します:

> 'mount' cannot be used as an identifier here — rename to
> `mount_` or similar

Verum が無条件に予約しているのはわずか 3語のみです: `let`、`fn`、`is`（`grammar/verum.ebnf` の「Reserved」）。それ以外——`type`、`match`、`mount`、`where`、制御フロー語、および 109語の残りのリスト——は**文脈依存（CONTEXTUAL）**です。文法上期待される位置ではキーワードとなり、それ以外の場所では通常の識別子になります。パーサの識別子位置検査は、それを受け入れると曖昧になる位置でのみ文脈依存キーワードを拒否し、上記の診断を報告します。

## パターン内のバイト文字列リテラル {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` — 以前はパターンパーサが `expected pattern` で失敗していました。レキサはすでに `TokenKind::ByteString` を生成していたため、現在パーサは `parse_literal_pattern` とリテラル／範囲ディスパッチの両方でこれを受理します。

## 代入ターゲット上のスマートポインタ自動参照外し {#smart-pointer-auto-deref-on-assignment-target}

`g: MutexGuard<Inner>` に対する `g.val = 100` は、以前は「field 'val' not found in type 'MutexGuard'」で失敗していました。読み取りモードのフィールドアクセス（`let x: Int = g.val`）はすでにスマートポインタレシーバを自動参照外ししていましたが、代入モードではそうなっていませんでした。

`check_expr_assignment_target` の Field 分岐は現在、要求されたフィールドを持つ型が現れる（またはそれ以上 Target が定義されなくなる）まで、`protocol_checker.try_find_associated_type(ty, "Target")` を通じて `Deref::Target` 連鎖を辿ります。ホップ数は最大 8回に制限されています。標準ライブラリの `Deref`/`DerefMut` プロトコル宣言が唯一の信頼できる情報源であり、スマートポインタのハードコードされたリストはありません。連鎖は自然に合成されます: `Shared<Mutex<T>>` → `Mutex<T>` → `T`。

## プロトコルメソッド単位の型パラメータスコープ {#protocol-method-level-type-param-scoping}

次のようなプロトコル宣言には、

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
}
```

impl を登録する際に 2層のジェネリクスが関わります。

- impl レベルのパラメータ（例: `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`）
- メソッドレベルのパラメータ（`map` 上の `B`、`F`）

2つの層が同じ綴りを共有する場合（`F` が典型的な例です）、それらを構造的に区別し続けるために 3つのガードが協調して動作する必要があります。

1. **プロトコル登録時に**、各メソッドレベルジェネリックは専用スコープ内で新しい `TypeVar` に束縛されます。これがないと、`fn map<B, F>` は `Type::Var(fresh)` ではなく `Type::Named("B")` / `Type::Named("F")` としてローワリングされ、impl スコープ内の自由な同名参照と区別できなくなってしまいます。

2. **`ProtocolMethod.type_param_names`** はメソッドレベルジェネリック名のリストを記録します。これはプロトコル定義自体のワイヤレベルでは使われませんが、そのメソッドのシグネチャに対する後続の代入処理中に読み取られます。

3. **`lookup_all_protocol_methods`** は `substitute_type_params` を呼び出す前に、impl レベルの `subst_map` からメソッドレベルの名前を刈り込みます。これにより、Named キーの impl レベル束縛が、同じ綴りを持つ Named キーのメソッドレベル参照を捕獲するのを防ぎます。

`generalize_ordered` も同様に強化されました。新しい `generalize_with_vars` バリアントは名前ベースのルックアップを行わずに `TypeVar` の順序付きリストを直接受け取り、呼び出し元が impl レベルとメソッドレベルの両方の `TypeVar` をすでに所有していて位置整合保証を望む場合（`register_impl_block` など）に対応します。

### 位置整合の再並べ替え {#positional-alignment-reordering}

impl が `for_type` に現れるよりも多くの型パラメータを宣言している場合、余分なパラメータは位置整合スロットの**後ろ**に配置する必要があります。例:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- 宣言順: `[I, B, F]`。
- `for_type = MappedIter<I, F>` — スロットは 2つのみ。
- 任意の呼び出し箇所での `receiver.args.len()` = 2。

もし `scheme.vars` が宣言順で格納されていると、`bind_limit = 2` は `receiver.args[0]` を `I` に、`receiver.args[1]` を `B` に束縛してしまいます——これは完全に誤りであり、`F` のスロットが飛ばされ、`B` がクロージャ型で汚染されてしまいます。すると `Maybe<B>` は `.next()` 呼び出し時に `Maybe<fn(Int) -> Int>` として現れ、ユーザーコードは誤解を招く「expected Int, found fn(Int) -> Int」で失敗します。

修正: スキーム形成時に、impl レベルの `TypeVar` を `for_type.free_vars()` に出現するかどうかで分割します。

1. **第1ブロック** — `for_type` 内に**ある** impl `TypeVar`（宣言順）。`receiver.args` はここに位置で束縛されます。
2. **第2ブロック** — `for_type` 内に**ない** impl `TypeVar`。自由のまま残され、実際の呼び出し時の境界や単一化から推論されます。
3. **第3ブロック** — メソッドレベルの `TypeVar`（メソッド独自の `<U>`）。

`impl_var_count` は第1ブロックのサイズを保持するため、`bind_limit = impl_var_count` が `receiver.args.len()` と一致します。これは `register_impl_block_inner` の Inherent 分岐と Protocol 分岐の両方に適用されます。

リグレッションカバレッジ: `vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — `once_with(|| 5).map(|x| x*10).next()` の再現テストです。

## プロトコルメソッドを呼び出すスマートポインタレシーバ {#smart-pointer-receivers-calling-protocol-methods}

### メソッド解決入口での自動参照外しカスケード {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` はメソッドルックアップを実行する前に、レシーバの `Deref::Target` 連鎖（最大 8ホップ）を辿るようになりました。カスケードは現在のレベルがメソッドを所有した時点で停止するため、`mutex.lock()` は依然として内側の `T` ではなく `Mutex` に束縛されます。アンラップによって（本質的にサイズ不定である）`Type::DynProtocol` が生成された場合、dyn プロトコルは有効なメソッドレシーバとして機能するために参照の背後に置かれる必要があるため、レシーバは `&dyn ...` でラップされます。

ヘルパ `type_or_dyn_has_method` は、特定のスマートポインタ型を特別扱いすることなく「この型はここでメソッドを所有しているか？」を構造的に判定します。具体的には、固有メソッドテーブル、プロトコル実装集合、および（dyn プロトコルの場合は）プロトコル宣言を問い合わせます。`Heap`/`Shared`/`MutexGuard` のハードコードされたリストはなく、標準ライブラリの `Deref::Target` 関連型宣言がカスケード全体を駆動します。

### Dyn プロトコルメソッドのルックアップ {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` は `Type::DynProtocol { bounds }` をファーストクラスのレシーバとして扱うようになりました。（裸の dyn では常にそうであるように）具体的な実装が登録されていない場合、メソッドシグネチャは境界にある各プロトコルの `ProtocolDecl.methods` から直接提供されます。これは `(&dyn Protocol).method(...)` が従来ディスパッチしていた方法を反映したものであり、dyn プロトコル型は現在ルックアップ経路におけるファーストクラス市民となっています。

### 診断フォールバック {#diagnostic-fallback}

`Heap<dyn P>.method()` の直接ディスパッチは、カスケードとカスケード後解決（後述）を通じて完全に接続されています。残存する `MethodNotFound` ヒントはセーフティネットとして残されており、上流の条件によって特定の呼び出し箇所でカスケードの伝播が妨げられた場合、単なる無言の「no method named …」ではなく、明示的な参照外し回避策を指し示すようになっています。

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

通常の条件下では、この診断は `Heap<dyn P>` / `Shared<dyn P>` に対して発行されなくなりました。出力にこれが現れた場合はカスケードのバグを示しているため、報告する必要があります。

### カスケード後の dyn プロトコル解決 {#post-cascade-dyn-protocol-resolution}

カスケードは `Heap<dyn P>` / `Shared<dyn P>` に対して `&dyn P` に着地しますが、（裸の `DynProtocol` レシーバにマッチする）**早期** `DynProtocol` 分岐はカスケードより前に実行されるため、ラップされた形式はそれを取り逃がしてしまいます。**カスケード後**の解決はこの早期分岐をミラーリングします:

1. `recv_ty` から参照層（`&T`、`&checked T`、`&unsafe T`、`Ownership<T>`）を 1枚剥がす。
2. 剥がされた型が `Type::DynProtocol { bounds, .. }` であれば、`bounds` を反復し、`protocol_checker.get_method_type(protocol_name, method)` からメソッドを提供する。
3. 引数を型検査し、プロトコルのメソッド型を返す。

カスケードと組み合わせることで、連鎖全体が完結します:

```
Heap<dyn Tracer>       (レシーバ)
  ↓ Deref::Target      (標準ライブラリプロトコル)
dyn Tracer             (サイズ不定 — カスケードがラップ)
  ↓ & でラップ
&dyn Tracer            (カスケード出口)
  ↓ 参照を剥がす
dyn Tracer             (カスケード後)
  ↓ protocol_checker
Tracer::start_span     ✔ 解決完了
```

`type_or_dyn_has_method` も同様に参照層を 1枚剥がすため、カスケードの停止条件はカスケード後リゾルバと一致します。`&dyn P` がすでにメソッドを所有していれば、カスケードはさらにターゲットを無駄に辿ることなく停止します。

リグレッションカバレッジ: `vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` が `Heap<dyn P>`、`Shared<dyn P>`、および直接の `&dyn P` の 3形式すべてをカバーしています。
