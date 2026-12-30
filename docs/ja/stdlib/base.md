---
sidebar_position: 1
title: base
description: "Verum プレリュード — Maybe、Result、Iterator、演算子プロトコル、panic、env、セル。"
status: partial
status_detail: "インタープリタ適合性スイートが core.base サブモジュール全体で通過しています（INVENTORY.md では base/env と base/coercion が complete、コア型が partial に分類されています）。ネイティブ AOT パリティおよび残りのイテレータ・data・display のエッジケースはサブモジュールごとに追跡されています。"
locale: "ja"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/ja/docs/stdlib/base"
---

# `core.base` — 基本型とプロトコル {#core-base-foundational-types-and-protocols}

`core.base` は、基礎となる語彙、演算子およびケイパビリティプロトコル、反復モデル、内部可変性セル、スマートポインタ、パニック／アサーションヘルパー、環境アクセス、動的 JSON データ、シリアライズ契約、ロギング、バージョニング、パターンマッチング、リトライコンビネータ、および文字列距離アルゴリズムを提供します。

### コアプリミティブの選択 {#choosing-a-core-primitive}

| 用途 | 型 / サブモジュール | 理由 |
|---|---|---|
| オプション値 | `Maybe<T>`（`core.prelude`） | ヌルポインタを使わずに存在（`Some(v)`）または不在（`None`）を明示 |
| 回復可能なエラー | `Result<T, E>`（`core.prelude`） | `?` および `try { ... } recover` による型付きエラー伝播 |
| 単一所有のヒープボックスまたは共有ハンドル | `Heap<T>`, `Shared<T>`, `Weak<T>`（`core.prelude`） | 決定論的なヒープ所有権または参照カウントによる共有 |
| シングルスレッドの内部可変性 | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>`（`core.prelude`） | 制御された可変操作または遅延 1 回限り初期化 |
| 動的 JSON 値ツリー | `Data`, `parse_json`, `to_json`（`core.base.data`） | スキーマレスな JSON パース、構築、およびパス走査 |
| リトライ、ロギング、SemVer、glob、あいまい一致 | `core.base.{retry, log, semver, glob, string_distance}` | 必要に応じて明示的にマウントする Ring 2 ユーティリティ |

## クイックスタート {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe、Result、Ordering、List、assert は core.prelude に含まれます。
    // core.base.semver などの上位リングのサブモジュールは明示的にマウントします。
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### マルチリング構成と `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base` は `core/rings.toml` の 4 つの依存リングにまたがっています。

| リング | レイヤー | `core.base` メンバー |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde`（依存関係のないシリアライズプロトコル） |
| **1** | `platform` | `base.env`（プロセス引数、環境変数、OS クエリ） |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="core.prelude が自動的にインポートするもの"}
`core.prelude`（`core/mod.vr` 内にインライン定義）は言語包含則（Language Inclusion Law）の下で**厳密に厳選**されており、`core.base.*` のディレクトリ一括インポートでは**ありません**。文法、型チェッカ、および `@derive(...)` が必要とするもののみを自動的にスコープへ導入します。具体的には、`maybe`、`result`、`ordering`、`protocols`、`ops`、`error`、コアの `iterator` プロトコル／範囲／コンストラクタ（すべてのアダプタ構造体名ではありません）、`panic`、`memory`、`cell`、`primitives`、`coercion`、および各 Ring 0 定義モジュールからの `Text`、`List`、`Map`、`Set` です。Ring 0 以外のサブモジュール（`base.serde`、`base.env`、`base.semver`、`base.semver_constraint`、`base.glob`、`base.string_distance`、`base.data`、`base.log`、`base.retry`、`base.coinductive`）は使用箇所で明示的にマウントします。
:::

### `Result` と `Maybe` のコンビネータ早見表 {#result-maybe-cheat-sheet}

| 操作 | `Maybe<T>` | `Result<T, E>` | 目的 |
|---|---|---|---|
| 内部の値を変換する | `m.map(f)` | `r.map(f)` | `Some`/`Ok` に対して `f` を適用し、`None`/`Err` はそのままにする |
| エラー値を変換する | — | `r.map_err(f)` | エラー型 `E` を `E2` に変換する |
| 失敗し得るステップを連鎖する | `m.and_then(f)` | `r.and_then(f)` | 別の `Maybe`/`Result` を返す flat-map を行う |
| フォールバックで回復する | `m.or_else(f)` | `r.or_else(f)` | `None`/`Err` の場合に代替の `Maybe`/`Result` を計算する |
| デフォルト値で取り出す | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | パニックせずに `T` を生成する |
| `Maybe` ↔ `Result` を変換する | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | 値不在と型付きエラーの間で相互変換する |
| 早期リターン伝播 | `m?` | `r?` | `None` または `Err(e)` を外側の関数へ伝播する |
| スコープ付きリカバリ | `match m { ... }` | `try { ... } recover \|e\| { ... }` | ブロック全体にわたって構造化エラーを処理する |

### サブモジュール一覧 {#submodule-index}

| ファイル | リング | 内容 |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering`（`Less`, `Equal`, `Greater`） |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | 演算子、比較、フォーマット、数値、アトミック、およびケイパビリティプロトコル（`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …） |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`、遅延アダプタ、範囲、およびトランスデューサ（`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`） |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`、生ポインタおよびアロケーションヘルパー |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | `Int`、`Float`、`Bool`、`Char`、`Byte` およびサイズ指定整数・浮動小数点数プリミティブの固有定数およびメソッド |
| `coercion.vr` | 0 | 単一化器（unifier）の強制変換マーカープロトコル（`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`） |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | プロセス引数、環境変数（`var`, `set_var`, `VarError`）、終了ステータス、プラットフォームクエリ、および標準ロケーション |
| `data.vr` | 2 | `Data` 動的 JSON 風値ツリー、`DataBuilder`、`DataError`、`parse_json`、`to_json` |
| `log.vr` | 2 | `LogLevel`、`Logger` コンテキストプロトコル、`LogRecord`、`LogRecordBuilder`、`NullLogger`、`trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | セマンティックバージョニング 2.0.0 `SemVer` パーサーおよび優先順位比較器 |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`、プレリリース対応の範囲マッチング |
| `glob.vr` | 2 | シェル形式の glob パターンマッチング（`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`） |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | 余再帰生産性および双模倣解析（`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`） |
| *(identifiers)* | 2 | 一意識別子ジェネレータ（`Uuid`, `Ulid`, `NanoId`, `Snowflake`）は [`core.id`](/ja/docs/stdlib/id) に配置されています。 |

## モジュールステータス {#module-status}

各 `core.base.*` モジュールには明示的な適合性ステータスが付与されており、検証済みの範囲と部分対応の範囲を区別できます。このステータスは、`verum test --interp`（Tier 0 VBC（Verum バイトコード）インタプリタ）および `verum test --aot`（Tier 1 LLVM AOT）の両方で `core-tests/base/<module>/` が検証するモジュールの公開 API サーフェスに対する真理値表です。同じソースファイルは両方でパスしなければならず、インタプリタと AOT の挙動の乖離自体がテスト失敗となります（検出規約については [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests) を参照してください）。

| ステータス | 意味 |
|---|---|
| **complete** | **stable** が要求するすべての要件に加え、適合性インベントリが最高評価に設定するカバレッジ基準を満たしています。すなわち、代数的法則がプロパティテストで固定され、標準ライブラリ間の統合が検証されており、モジュールの監査指摘事項が解決またはルーティング済みです。**stable** モジュールはこれらが揃った時点で **complete** に昇格します。両者は同義ではありません。 |
| **stable** | すべての公開メソッドが `--interp` と `--aot` の両方で適合性テスト済みです。代数的法則は網羅的または大規模ドメインのプロパティテストによって固定されています。標準ライブラリ間の統合も検証済みです。本番環境で安全に依存できます。 |
| **partial** | 公開 API の一部が適合性テスト済みで安定しています。残りの部分は `regression_test.vr` 内の `@ignore` 指定されたテストで検証されており、カバレッジを妨げている具体的な不具合を固定しています。無視されていない API サーフェスは安全です。それ以外の部分はモジュールごとに「未解決の不具合（Open defects）」として文書化されています。 |
| **regression-only** | モジュールは上流の標準ライブラリや言語レベルの不具合（関数 ID の再マップ、アーカイブ駆動のデフォルトメソッドディスパッチ、返された `&Text` に対する CBGR（ケイパビリティ付き世代参照）世代追跡など）によってブロックされています。公開 API テストはパスせず、バグの形状を固定するための `@ignore` 指定された回帰テストのみが存在します。昇格されるまでは本番環境での使用を避けてください。 |
| **undocumented** | このリファレンスのドキュメントは公式なものですが、モジュールは `core-tests/` 適合性スイートを通過していません。このページはソースに基づくベストエフォートのスナップショットであり、実行時の挙動と乖離している可能性があります。 |
| **unverified** | このモジュールに対して適合性スイートがまだ実行されていないため、この行に実測値は含まれません。**undocumented** とは異なり、モジュールは `core-tests/` にルーティング済みですが、実行結果を要求するライブネスチェック導入以降、結果が記録されていません。 |

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — ユニット、プロパティ、統合の各スイートが `--interp` 下でパスします。`Maybe<T>` は `Deref` を実装しており、単独の `None` は最初に登録された親ではなく期待される型に対して解決されます。 |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — ユニット、プロパティ、統合、try ブロック、try プロトコルの各スイートが `--interp` 下でパスします。 |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — ディスパッチャは `Int.cmp`、`Float.cmp`（NaN は Equal として比較）、`Bool.cmp`（false &lt; true）、および `Text.cmp` をインライン化します。参照を介した比較（`xs[0].cmp(&xs[1])`、`a.cmp(&record.f)`）も値に対する比較と同じパスを通ります。ユーザー定義の `implement Display for T` が存在する場合、`f"{x}"` はそれを経由してルーティングされます。 |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — ユニット、プロパティ、統合、回帰の各スイートが `--interp` 下でパスし、`ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop` のサーフェスをカバーします。 |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — ユニット、プロパティ、統合、プロトコル非依存の各スイートが `--interp` 下でパスし、`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into`, および `Add` から `Shr` までをカバーします。 |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — 基本、プロパティ、統合、プロトコル非依存、回帰の各スイートが `--interp` 下でパスします。ユニットスイートには文書化された先送りケースが残っています。**トランスデューサはエンドツーエンドで動作します:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect`, `.compose2` が `.transduce(…)` を通じて動作し、`.take`, `.drop`, `.drop_while`, `.dedupe` が `.transduce_stateful(…)` を通じて動作します。`Range.reduce_with` は直接動作します。**制限事項:** 別モジュールに `Iterator` 実装があるレシーバ（`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`）で `reduce_with` を呼ぶには、中間アダプタ（`.map`, `.take`, `.rev`, `.filter` など）を挟む必要があります。 |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell`, および `LazyCell` が `--interp` 下でパスします。`RefCell` ガード（`*rc.borrow()`）と `LazyCell`（`*cell`）の参照外しは内部値を直接返します。`Ref` / `RefMut` ガード経由で内部値のメソッドを呼び出すには明示的な `*` が必要です。 |
| `memory.vr`          | **partial** | インタプリタとネイティブバックエンドは、`Heap<T>` の構築、ペイロードの借用とミューテーション、生の所有権移転、および破棄を実行します。[Heap ライフサイクルテスト](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Memory 適合性スイート](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — ユニット、プロパティ、統合、回帰の各スイートが `--interp` 下でパスし、`panic`, `abort`, `exit`, `unreachable`, `todo`, `assert*` ファミリ, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult`, および `PanicHook` をカバーします。 |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — ユニット、プロパティ、統合、回帰の各スイートが `--interp` 下でパスし、プロセス引数（`args`, `arg`, `args_count`）、環境変数（`var`, `var_opt`, `set_var`, `remove_var`, `VarError`）、終了ステータスヘルパー、標準ディレクトリ（`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`）をカバーします。 |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — ユニット、プロパティ、統合、回帰の各スイートが `--interp` 下でパスし、7 バリアントの `Data` ADT（`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`）、`DataBuilder`、`parse_json`、`to_json`、およびパストラバーサルをカバーします。連鎖した `.new().set(...).build()` の戻り値に対するメソッド解決は部分的であり、必要に応じて構築済み `Data` を型付きローカル変数に束縛してください。 |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — ユニット、プロパティ、統合、回帰の各スイートが `--interp` 下でパスし、`SerdeError` ファクトリ、`SerdeResult<T>`、および `Serialize` / `Deserialize` / `Serializer` / `Deserializer` プロトコルをカバーします。ワイヤーフォーマットのラウンドトリップは `core-tests/encoding/` で検証されます。 |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`、等価比較、フォーマットがパスします。バリアントペイロードのフォーマットと `f"{...}"` 経由の `Display`/`Debug` フォーマッタディスパッチは引き続き部分的です。 |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — ユニット、プロパティ、統合、回帰の各スイートが `--interp` 下でパスし、`LogLevel`（`Trace`..`Error`）、`level_*()` コンストラクタ、`LogRecord`、`LogRecordBuilder`、および `NullLogger` をカバーします。連鎖した `LogRecordBuilder.new()...build()` 戻り値への直接フィールドアクセスは部分的であるため、構築済みレコードを先に型付きローカル変数へ束縛してください。 |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — ユニット、プロパティ、統合、回帰の各スイートが `--interp` 下でパスし、`CorecursiveCall`、`ProductivityResult`、`Observation`、および `ObservationTrace` をカバーします。`t.steps[i].payload` によるネストしたフィールドへの直接アクセスには、`t.steps[i]` を先に型付きローカル変数へ束縛する必要があります。 |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`、`wrapping_*` と `saturating_*` ファミリ、および数値定数（`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`）がパスします。キャストされたレシーバに対するメソッド `(n as Byte).count_ones()` はキャスト先の型のセマンティクスを保持します。**制限事項:** エンディアン変換の AOT パリティは[バイト変換の制限事項](/ja/docs/stdlib/intrinsics#byte-conversion-limitations)に従います。固定幅整数での `saturating_add` を通じた幅伝播や `let` 束縛キャストの畳み込みも引き続き部分的です。 |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — ユニット、プロパティ、統合、回帰の各スイートが `--interp` 下でパスし、`*`、`**`、`?`、文字クラス（`[abc]`, `[a-z]`, `[!abc]`）、エスケープ、大文字小文字区別モードにわたる `compile`、`compile_with`、`GlobPattern.matches_path` をカバーします。 |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — ユニット、プロパティ、統合の各スイートが `--interp` 下でパスし、`IntCoercible`、`Indexable`、`RangeLike`、`TensorLike`、`BytewiseFfi` マーカープロトコルおよび数値・ラッパーの強制変換ラティスをカバーします。 |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — ユニット、プロパティ、統合、プレリュード、回帰の各スイートが `--interp` 下でパスし、プレリュード再エクスポート（`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`）、型エイリアス（`Byte`, `Bytes`, `TextResult`）、バージョン定数、および `Eq`/`Ord`/`Clone` へのアクセス可能性をカバーします。既知の制限事項: 両端包含の `(1..=10).sum()` と `take(&mut x)` のリセット挙動は引き続き部分的です。 |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — ユニット、プロパティ、統合、回帰の各スイートが `--interp` 下でパスし、完全および上限付き Levenshtein 距離、Jaro / Jaro-Winkler 類似度、および `closest_text` / `closest_n` をカバーします。`List<(Text, Int)>[i].0` 経由でのタプル要素への直接アクセスには、型付きローカル変数経由の分配束縛が必要です。 |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [バージョンの優先順位](#semver-semantic-versioning-2-0-0)と各構成要素への読み取り専用アクセス。 |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — 公開時の[バージョン要件](#version-requirements)と拡張式。解析後の `SemVerConstraint.Comparator` はどの要素が省略されたかを保持します。 |
| `retry.vr`           | **partial** | [Retry 適合性テスト](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry)。リトライヘルパーは最初の成功、または操作を停止させた試行からのエラーを返します。エラー型は `Clone` 実装なしでも使用できます。 |

このステータステーブルは実行時の適合性カバレッジを反映しており、各モジュールのソースメタデータ（`lifecycle: Lifecycle.Definition`）は標準ライブラリ内での宣言ライフサイクルを記録しています。現在のバックエンド別カバレッジについては上記のテーブルを参照してください。

## バックオフ付きリトライ（`core.base.retry`） {#retry-behavior}

Ring 2（`data`）。`mount core.base.retry.{...};` で明示的にマウントします。

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // 0 始まりの試行インデックス
}
```

| バリアント | 遅延の計算式（ミリ秒） |
|---|---|
| `None` / `Immediate` | `0`（試行間の待機なし） |
| `Linear { delay_ms }` | 固定値 `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | ジッタ係数 `0.5` の `2.0^attempt` 指数バックオフ（上限 `max_ms`） |

### `RetryOptions<E>` とコンビネータ {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

`max_attempts` 引数は最初の呼び出しを含み、少なくとも 1 以上でなければなりません（エントリ時にアサートされます）。`retry_with_strategy` は、次の試行が可能な場合に現在のエラーへの参照を引数として `should_retry` を呼び出します。結果が偽の場合はスリープせずにそのエラーを直ちに返します。結果が真の場合は `delay_for_attempt(attempt)` ミリ秒（試行インデックス `0` から開始）だけスリープし、操作を再度呼び出します。最後の失敗した試行では、ヘルパーはその試行のエラーを直接返します。`E` は `Clone` を実装している必要はありません。

コンパイラが特殊化の過程でコールバックの呼び出し規約を失うと、リトライ操作のネイティブコンパイルが失敗する場合があります。

## 観測トレース {#observation-traces}

`ObservationTrace.prefix(n)` は、最大で先頭 `n` 個の観測を含む所有権付きトレースを返します。選択された各観測は独自のラベルとペイロードテキストを持ちます。元のトレースは、プレフィックスが使用中の間でも再読み取りしたりスコープを抜けたりできます。長さ 0 のプレフィックスには観測が含まれません。

## メソッドディスパッチのサーフェス {#method-dispatch-surface}

インタプリタのメソッドディスパッチフローはいくつかのメカニズムを組み合わせており、それぞれがユーザーコードの依存する挙動のクラスを提供します。特定の呼び出し箇所でどのメカニズムが発火するかを把握しておくことで、実行時の「method not found」診断の切り分けに役立ちます。

| レイヤー | ディスパッチ対象 | 例 |
|---|---|---|
| **宣言済み数値メソッド本体** | ソース本体を持ち正確に解決された数値メソッドは、プリミティブ幅ディスパッチよりも先にその宣言の契約を保持します。 | `USize` と `UInt64` は同じメソッド名に対して異なる戻り値型を宣言できます。 |
| **Tier 0 インライン** | 選択された数値ソース本体が優先されない場合にインタプリタが処理する組み込みプリミティブメソッド（`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...）。 | `42.cmp(&43) == Less` |
| **レシーバ型修飾ルックアップ** | 関数テーブルに対する `<TypeName>.<method>`。レシーバのヒープヘッダの TypeId を使用して型名を復元します。 | `MyError.message(&err)` |
| **組み込み TypeId → 正規名フォールバック** | レシーバがハードコードされた組み込み TypeId（Range/List/Map/Set/Maybe/Result/...）を保持しているが `self.types` に `TypeDescriptor` が存在しない場合、ディスパッチャは TypeId を正規名（`TypeId(517)` に対する `Range` など）にマッピングしてルックアップを再試行します。 | `range` が範囲の `TypeId` を持つ場合の `range.collect()` |
| **レシーバ型オーバーライド（修飾不一致）** | コード生成が `T.method` を出力したものの実行時レシーバが実際には別の型（エイリアスや推論のずれ）である場合、ディスパッチャは `<actual>.<bare>` で再試行します。 | `Result` レシーバに対して `Text.is_err` としてコード生成された `r.is_err()` |
| **プロトコルデフォルトメソッドフォールバック** | レシーバの `TypeDescriptor.protocols` を走査し、各実装についてプロトコルのデフォルト本体（`<ProtocolName>.<method>`）を試行します。 | `message` をオーバーライドせずに `implement ErrorProtocol` を行ったユーザーの `MyError` に対する `err.message()` |
| **Deref プロトコル自動参照外し** | ヒープ上のレシーバに対するメソッドディスパッチが失敗した場合、Deref チェーン（深さ上限 4）を辿って `deref()` を呼び出して内部値をアンラップし、修飾名でディスパッチを再試行します。 | `RefMut<List<T>>` に対する `refmut.push(item)` |
| **ターゲット型認識 `.into()` 書き換え** | コード生成時に、`T.from` が関数テーブルに存在する場合、`let x: T = expr.into()` を `T.from(expr)` へ書き換えます。 | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **一意なベアサフィックス一致** | ベア名のメソッドが関数テーブル全体で一意（`.<name>` で終わる単一の関数）である場合の最終手段。曖昧な場合はスキップされます。 | 一意な `*.next` に解決される非修飾の `it.next()` |

数値型のストレージ幅によってメソッド宣言が選択されるわけではありません。たとえば、`USize.to_be_bytes` は `List<Byte>` を宣言し、`UInt64.to_be_bytes` は `[Byte; 8]` を宣言します。ソース本体のない前方宣言は既存の組み込みフォールバックを保持します。これらの宣言ルールは、選択された各呼び出しの戻り値契約を保持します。ソースおよびデコード済みバイトコードの LLVM/JIT コントロールは可変長リストとパック固定配列の両方をカバーします。通常の AOT サポートは引き続き[バイト変換の制限事項](/ja/docs/stdlib/intrinsics#byte-conversion-limitations)の対象となります。

上記の表はディスパッチメカニズムをまとめたものであり、その順序はレシーバおよびコンパイラが選択した呼び出しにも依存します。プロトコルデフォルトと Deref 転送は未解決の呼び出しを処理します。「method not found」診断は、必要なモジュールが読み込まれていないこと、プロトコル実装が欠落していること、または呼び出し名がアーカイブされた宣言と一致しないことを示している場合があります。

---

## `Maybe<T>` — 任意値 {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

Verum における `Option` 相当の型です。値が存在しない可能性があるあらゆる場所で使用されます。

### 構築 {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // または "42".try_to_int()
```

### 検査 {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // T: Eq が必要
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### アンラップ {#unwrapping}

```verum
m.unwrap()                 // None の場合はパニック
m.expect("must exist")     // メッセージ付きでパニック
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // T: Default が必要
```

`Maybe<&T>` が参照を含んでいる場合、`expect` はその参照を返します。そのライフタイムは格納されている値に由来します。`expect` のメッセージ引数には `@noescape msg: &Text` が付与されているため、呼び出し側が返された参照を使用する前にスコープを抜けるローカルな `Text` を渡すことができます。

### 変換 {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | モナド結合（エイリアスとして `flat_map` も提供） |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`。どちらかの層が欠如している場合は `None` になります。 |

### 結合 {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // 排他的: Some/None または None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Result との相互運用 {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### ミューテーション {#mutating}

```verum
m.take()                       // -> Maybe<T>, *self = None を残す
m.replace(value)               // -> Maybe<T>, *self = Some(value) を設定
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

格納された参照は、`take()` をまたいでも元の参照先を保持します。アフィンリソースをスロットに戻した場合、`Maybe` をドロップするとそのリソースのデストラクタが 1 回実行されます。

### 反復処理 {#iteration}

```verum
for x in m.iter() { ... }       // 0 個または 1 個の要素
for x in m.iter_mut() { ... }
```

### モジュールレベルのヘルパー {#module-level-helpers}

`collect_maybe` は `ConsumingIterator<Item = Maybe<T>>` を消費します。最初の欠如した要素で `None` を返します。空のカーソルは空のリストを伴う `Some` を返します。`flatten_maybe_iter` は同じ種類のカーソルを最後まで消費し、欠如した要素をスキップして存在する値の順序を保持します。どちらのヘルパーにも `items.into_iter()` を渡してリストの所有権を移転します。

`flatten_maybe(&items)` は `List<Maybe<T>>` を借用し、存在する各要素を出力リストへクローンします。`T: Clone` が必要です。

### `?` 演算子 {#operator}

ローカルな `try` の外側では、`?` は最も近い `Maybe` を返す関数またはクロージャから `None` を伝播します。

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // 早期に None を返す
    Maybe.Some(text.slice(0, space))
}
```

### 落とし穴 — 意図しない握り潰し {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` は値が欠如していたという情報を破棄します。欠如がバグを示している可能性がある場合は、パニックが診断上の価値を持つように（正確なメッセージを添えた）`expect` を優先してください。

---

## `Result<T, E>` — 失敗可能な値 {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

正規のエラー型です。慣例として `E` には専用のエラー直和型（`type ParseError is …`）、または手早いコードでは `Text` を使用します。

### 構築 {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### 検査 {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### 変換 {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### アンラップ {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; Err 時にパニック |
| `r.unwrap_err()` | T: Debug; Ok 時にパニック |
| `r.expect("must succeed")` | `@noescape msg: &Text`；返却される借用を `msg` に束縛しない |
| `r.expect_err("must fail")` | `@noescape msg: &Text`；返却される借用を `msg` に束縛しない |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### 変換 {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // Ok に対する flatmap（エイリアス: r.flat_map(...)）
r.or_else(|e| recover(e))              // Err に対する flatmap
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

ネストされた `Result` の両方の層は、`flatten()` を呼び出すために同じエラー型を使用している必要があります。どちらかの層からのエラーはそのまま通過します。

### 借用と検査 {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // Ok 時の副作用付きパススルー
r.inspect_err(|e| log(e))  // Err 時の副作用付きパススルー
```

### 反復処理 {#iteration-1}

```verum
for v in r.iter() { ... }       // Err の場合は 0 要素、Ok の場合は 1 要素
for v in r.iter_mut() { ... }
```

### `Error`（軽量な汎用エラー） {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

`Debug + Display + Describable + Eq + Clone` を実装します。型付きのエラー階層を導入する前の用途に便利です。失敗モードが安定したら、専用のエラー直和型（`type MyError is | NotFound | Timeout(Duration)`）に置き換えてください。

### `?` 演算子 {#operator-1}

`Result<_, E>` を返す関数またはクロージャ内では、`?` は `Ok` をアンラップするか、ローカルな `try` の外側であれば早期にエラーを返します。エラー型 `F` を持つオペランドでは、変換が必要な場合に `E: From<F>` が必要となり、返されるエラーは `E.from(error)` となります。レコードフィールドやその他の式の型ヒントは、囲んでいる呼び出し可能オブジェクトの戻り値型を変更しません。

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### 落とし穴 — ライブラリにおける `unwrap` {#pitfall-unwrap-in-libraries}

`unwrap` はテストやプロトタイプでは問題ありません。ライブラリコードでは `?` を優先し、判断を呼び出し側に委ねてください。なぜパニックが唯一の妥当な応答であるかを明確に説明できる場合は、`expect("invariant: …")` が許容されます。

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

`cmp` の結果です。全順序のプリミティブを表します。

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // 辞書順チェーン
o.then_with(|| compute())   // 遅延チェーン
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // -1/0/1 からパース
```

辞書順比較のイディオム：

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` と `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

`?` の背後にあるプロトコルです。直接記述することはまれですが、カスタムの早期リターン型を支えています。

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` は成功出力と失敗残余（residual）を分離します。早期リターンのためには、最も近い囲んでいる関数またはクロージャの戻り値型が、対応する `FromResidual` 変換を提供している必要があります。オペランドに対して `Try` を実装するだけではその変換は提供されません。

標準ライブラリは、これらの失敗変換を [`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr) および [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr) で宣言しています。

| オペランド | 呼び出し可能オブジェクトの戻り値型 | 伝播される失敗 | 必要な境界 |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`（エラーは破棄されます） | — |

同じ呼び出し可能オブジェクト内の `try` はローカルな回復境界を提供します。ネストされたクロージャは独自の戻り値型とハンドラを保持し、囲んでいる呼び出し可能オブジェクトの回復スコープを継承しません。[ネストされた呼び出し可能オブジェクトと回復](/ja/docs/language/error-handling#nested-callables-and-recovery)を参照してください。

`Never`（エイリアス `!`）はボトム型であり、任意の型へ型強制できます。`panic`、`exit`、無限ループなどによって返されます。

---

## 演算子プロトコル {#operator-protocols}

これらを実装することで、対応する構文で独自の型を使えるようになります。`protocols.vr` より：

| プロトコル | 構文 | メソッド |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | （マーカー） | `PartialEq` を拡張 |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | （ソート可能） | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | ハッシュ化 | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | 暗黙コピー | `Clone` を拡張；マーカーのみ |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | スコープ終了時 | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | 算術演算 | 同様 |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | ビット演算 | 同様 |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | インプレース複合代入 |
| `Length` | `len(x)`, `is_empty(x)` | コンテナ長プロトコル + UFCS ヘルパー |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | 自動参照外し | `deref(&self) -> &Self.Target` |
| `DerefMut` | 可変自動参照外し | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | 失敗可能なバリアント | `Error` 関連型付き |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | ハッシュキー借用 | `borrow(&self) -> &B` |

`target = source.clone()` のような代入では、以前の値を破棄できるかどうかがチェックされます。その値の所有権を保持したい場合は `core.base.memory.replace(&mut target, replacement)` を呼び出してその結果を使用してください。直接の `@intrinsic("replace", slot, replacement)` 呼び出しも、検証済みスロット書き込み出所、排他的可変スロット、置換値の型付け、呼び出し借用、アフィン消費、および旧ペイロードの出所チェックを同様に強制します。既存の `Text` バッファについては、容量が十分であれば `target.clone_from(&source)` がその割り当てを再利用します。

`TypeId` をクローンすると完全な 64 ビット識別子が保持されます。また、`List<TypeId>` の要素の `Clone` 境界も満たします。アリティ 2、3、4 のタプル（`(A, B)`、`(A, B, C)`、および `(A, B, C, D)`）は、すべての構成要素の型が実装している場合に `PartialEq`、`Eq`、および `Clone` を実装します。

### 数値プロトコル {#numeric-protocols}

| プロトコル | 親プロトコル | 意味 |
|---|---|---|
| `Zero` | — | 加法単位元：`zero()` と `is_zero()` |
| `One` | — | 乗法単位元：`one()` と `is_one()` |
| `Numeric` | `Copy + Sized` | プリミティブ整数および浮動小数点数算術 |
| `SignedNumeric` | `Numeric` | 符号付き算術 |
| `Integer` | `Numeric` | 128 ビット整数を含む整数算術 |
| `SignedInteger` | `Integer` | 符号付き整数算術 |
| `Atomic` | `Copy + Sized` | アトミック操作で許容される表現 |

`Integer` は `Atomic` を含意しません。ジェネリックなアトミック算術演算およびビット演算には両方の境界 `T: Atomic + Integer` が必要です。ターゲットのサポートは別個に扱われます。選択された実行ターゲットに対しては `target_has_atomic<T>()` を使用してください。

### ケイパビリティプロトコル {#capability-protocols}

| プロトコル | 意味 |
|---|---|
| `Sized` | 明示的な固定レイアウトケイパビリティ |
| `Send` | スレッド間を安全に移動可能 |
| `Sync` | `&Self` をスレッド間で安全に共有可能 |
| `Unpin` | 構造的にピン留めされていない |
| `Any` | `type_id(&self) -> TypeId` による実行時型識別 |

`Send` と `Sync` は自動導出されます。ジェネリック境界でオプトアウトするには `!Send` / `!Sync` を使用します（`fn f<T: Send + !Sync>(x: T)`）。

`Sized` の実装はプリミティブ型と並べて宣言されます。レコード型は、そのフィールドが既知のサイズを持つというだけではこのプロトコルを取得しません。

### エラープロトコル {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### 標準ライブラリが提供する実装 {#implementations-the-stdlib-provides}

| プロトコル | 対象 |
|---|---|
| `Numeric` | すべてのプリミティブ整数 + すべての `Float*` |
| `Integer` | すべてのプリミティブ整数 |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | 8、16、32、64 ビットのプリミティブ整数、そのエイリアス、および `Bool`（128 ビット整数は除く） |
| `Hasher` | `DefaultHasher`（FxHash ベース、`wrapping_mul` コア） |

カスタムの `Hasher` は、状態を更新する `write_byte` とハッシュを読み取る `finish` を実装します。デフォルトの `write` はバイトスライスを順に処理します。デフォルトの `write_int` は 8 バイトすべてをリトルエンディアン順で供給します。バルク実装では、連続した `write_byte` 呼び出しの結果を保持しつつ `write` を特殊化できます。

### Display + Debug + Eq の 3 点セット — エラー型契約 {#the-display-debug-eq-triple-error-type-contract}

名前が `Error` で終わるすべての公開標準ライブラリ型（および値がモジュール境界を越えるすべての状態機械・ステータス・結果型）は、`Display`、`Debug`、`Eq` の**3 つすべて**を実装します。この契約は、async, base, collections, compress, database/{common,sqlite,mysql,postgres}, encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta, net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket}, runtime, security, sys/{common,linux,darwin,windows,signal}, text, time を網羅する約 280 個の標準ライブラリエラー型で強制されています。

なぜ 3 つすべてが必要なのか：

  * **`Display`** — `print(...)`、`panic(...)`、エラーレンダラー、ログ行、ネットワークプロトコルのエラーボディを経由するユーザー向けメッセージ。小文字／文頭大文字のメッセージで、内部シンボル名を含みません。例：`"connection refused: 127.0.0.1:5432"`。

  * **`Debug`** — `core.base.log.{trace,debug,info,warn,error}`、`f"{:?}"`、スナップショットシリアライザ、gdb フレンドリーなダンプを経由する構造化ログペイロード。元のソースコンストラクタにラウンドトリップできるシンボル形式の表現。例：`"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`。

  * **`Eq`** — パターンテストの規律：テスト内の `assert_eq(err, ExpectedKind)`、リトライロジック内の `if err == NetworkError.Timeout { … }`、重複排除ワークフロー内の `Set<MyError>`。

エラー型の形状別のレシピ（4 つの正規パターン）：

```verum
// パターン 1 — すべてユニットバリアント。単一バリアント型でペア形式の match に
// 影響するパス型混同を回避するためのタグ整数ヘルパー。
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// パターン 2 — ユニットバリアントとペイロード付きバリアントの混在。
// ペイロードアームでのフィールドリネームを伴う直接ペアマッチと、異種バリアントのフォールスルー。
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// パターン 3 — 単一バリアントのユニット型。自明な Eq。型チェッカがベアバリアント名を
// パス型ルックアップとして解釈する `(SoleVariant, SoleVariant) => true` 形式を意図的に避ける。
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// パターン 4 — 複数フィールドを持つレコード形式のエラー。
// すべてのフィールドを比較する構造的等価性。
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

`Eq` を追加**しない**べき場合：

  * エラーがプロトコルオブジェクト（`Heap<dyn Error>`、`List<Heap<dyn Error>>`）をラップしている場合。`Error` プロトコルは意図的に `Eq` を拡張していません — 2 つのプロトコルオブジェクトを `.message()` テキスト経由で比較することは、構造的等価性を装ったオラクルリークになってしまいます。インラインの理由コメントを添えて `Eq` を見送ってください。

  * エラーが `Span` 型（または `Eq` 実装が不安定／位置依存である任意の型）のペイロードを保持しており、構造的なスパン比較が再パース間で偽陰性を生む場合。意味のあるフィールドのみを比較し、省略した理由を文書化してください。

---

## `Iterator` とアダプタ {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... 60 以上のデフォルトメソッド
}
```

### 終端（消費）メソッド {#consuming-methods-terminal}

デフォルトの `collect<C>()` はカーソルを消費し、選択された `C.from_iter` 実装を呼び出します。デック（deque）はカーソルが要素を生成した順序を保持します。たとえば、12、40、21 を `Deque<Int>` に収集すると、その順序で値が格納されます。元の参照先が生存し続けている限り、参照のコレクションはカーソルより長生きできます。要素を保持するファクトリは、消費されたカーソルのフィールドへの参照を返すことはできません。カーソルを無視するファクトリは独自の空コレクションを返すことができます。

`last()` はカーソルを消費します。空のカーソルは `Maybe.None` を返します。`[8, 13]` のようなリストに対して `list.iter().last()` は最後の要素 13 への参照を返します。その参照が使用されている間、リストは生存し続けなければなりません。カスタムカーソルも同様に、呼び出し側から受け取った参照を返すことができます。消費されたカーソルが所有するストレージへの参照は、呼び出しを越えて生存できません。ジェネリック関数はこの操作をモジュール境界を越えて転送できます。呼び出し側は、最後の要素を供給したストレージを生かし続けなければなりません。

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

デフォルトの `fold(initial, step)` は空のカーソルに対して `initial` を返します。各要素について現在のアキュムレータと要素で `step` を呼び出し、返された値を次の呼び出しへ引き継ぎます。したがって、fold は初期アキュムレータ、要素、またはコールバックがキャプチャした値からの参照を返すことができます。その参照を供給するストレージは、結果が使用されている間生存し続けなければなりません。

呼び出し側から供給された参照を生成する `OneItem` 型のカーソルでは、この fold は最後の要素を選択します。

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

デフォルトの `reduce(step)` は `next()` を 1 回呼び出します。カーソルが空の場合、結果は `Maybe.None` です。そうでなければ、最初の要素と `step` をカーソルの `fold` に渡し、その結果を `Maybe.Some` で包んで返します。独自の `fold` を実装するカーソルは、残りの要素がどのように結合されるかを制御します。

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

デフォルトの `try_fold(initial, step)` は空のカーソルに対して `Result.Ok(initial)` を返します。成功したステップは次のアキュムレータを供給します。最初の `Result.Err` が発生すると、メソッドはそれ以上要素を要求せずに直ちにそのエラーを返します。エラーの参照先が返された結果より長生きする場合、エラーは要素からの参照を保持できます。

デフォルトの `partition(predicate)` は `Default.default()` で 2 つのアキュムレータを作成します。最初のアキュムレータは述語を満たす要素を受け取り、2 番目は残りの要素を受け取ります。受け入れられた各要素は `extend_one` で追加されます。

デフォルトの `unzip()` は `Default.default()` で 2 つのアキュムレータを開始します。各ペアに対して、最初の値で左のアキュムレータの `extend_one` を、2 番目の値で右のアキュムレータの `extend_one` を呼び出します。両方のアキュムレータはカーソル順で要素を受け取ります。

自由関数 `unzip(cursor)` は 2 つのリストを返します。カーソルを直接ポーリングし、入力順で各要素をそれぞれのリストへ移動します。`cursor.unzip()` の呼び出しは、そのカーソルに対して選択された実装を使用します。`(Int, &Int)` のようなペアに対する所有型リストカーソルの場合、最初のリストには整数が、2 番目のリストには元の参照が格納されます。それらの参照が使用される間、参照先は生存し続けなければなりません。

デフォルトの `try_collect()` は各 `Result.Ok` 要素に対して `extend_one` を呼び出し、カーソルが尽きたときにアキュムレータを `Result.Ok` に包んで返します。最初のエラーで収集は停止し、その値が `Result.Err` で返されます。

デフォルトの `sum()` は `Self.Item.zero()` から始めて各要素を順に加算します。デフォルトの `product()` は `Self.Item.one()` から始めて各要素を順に乗算します。空のカーソルは対応する単位元を返します。どちらのメソッドも、`fold` をオーバーライドするカーソル上であっても `next()` を直接呼び出します。

デフォルトの `sum_by(map)` と `product_by(map)` は、カーソル順に各要素への共有参照を引数として `map` を 1 回呼び出します。これらは結果型の加法単位元または乗法単位元から開始します。4、3、2、1 を生成するカーソルに対して下記のマッパーを適用すると、和は 14、積は 120 になります。空の整数カーソルではそれぞれ 0 と 1 になります。

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

マッパーは、参照先が結果より長生きする場合に要素内にすでに格納されている参照を転送できます。一時的な要素自身のフィールドへの参照は呼び出しの外に逃がす（エスケープさせる）ことはできません。共有参照を保持するカスタムアキュムレータレコードは、`sum_by` の実行中にインタプリタで型付き破棄エラーを引き起こす可能性があります。

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> 任意の C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool（false で短絡評価）
.any(|x| pred(x))        // -> Bool（true で短絡評価）
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

`try_find` に渡される述語は入力順に各要素を 1 回借用します。真の結果は `Result.Ok(Maybe.Some(item))` を返します。カーソルが尽きると結果は `Result.Ok(Maybe.None)` になります。最初のエラーで探索は停止します。エラーの参照先が生存している間は、エラーは要素内にすでに格納されている参照を保持できます。呼び出し側がエラーを直ちに読み取る場合でも、一時要素のインラインフィールドを借用するエラーをコンパイラは拒否します。

単一結果の極値メソッドは、勝者となる値またはキーを持つ最初の要素を返します。空のカーソルは `Maybe.None` を返します。要素が 1 つだけの場合はコンパレータやキー関数を呼び出さずにその要素を返します。2 番目以降の各要素について、`min_by` と `max_by` は候補を第 1 引数に、現在の勝者を第 2 引数に渡します。キー付きメソッドは、比較のためにこれら 2 つの要素それぞれのキーを計算します。

たとえば、キー 2、1、4、1、4 をこの順で持つ 5 つのレコードを考えます。これらのキーを通常の順序とすると、`min()` は 2 番目のレコードを返し、`max()` は 3 番目のレコードを返します。大きい順にキーを並べるコンパレータはその結果を反転させます。これら 5 つのレコードに対してコンパレータは 4 回実行されます。

カーソルは外部データへの参照を含むレコードを生成できます。参照先が結果より長生きする場合、極値メソッドはそのレコードを返すことができます。型チェッカは、消費されたカーソル自身のフィールドを借用する要素を返すことを拒否します。

`List<Int>.iter()` は `&Int` を生成するため、このカーソルに対するキー関数は `&&Int` を受け取ります。整数を比較するには 2 回参照外しを行ってください。下記のリストでは、`low` は 1、`high` は 3 になります。

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

同じカーソルに対するコンパレータは 2 つの `&&Int` 引数を取ります。たとえば `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` は背後にある整数を比較し、`l` の中への参照を返します。リストはその参照より長生きしなければなりません。

両端イテレータ（double-ended iterator）では、`items.rev().fold(initial, combine)` は `items.rfold(initial, combine)` を呼び出します。逆方向では、`items.rev().rfold(initial, combine)` は `items.fold(initial, combine)` を呼び出します。逆順イテレータは初期値とコールバックを選択されたメソッドに渡します。数字 1、2、3 に対するデフォルトの fold を備えたイテレータでは、初期値 0 とコールバック `|acc, digit| acc * 10 + digit` で逆順イテレータを fold すると 321 が生成されます。

デフォルトの `is_sorted()`、`is_sorted_by(compare)`、`is_sorted_by_key(key)` は最初の順序違反ペアで停止します。空のイテレータはソート済みとみなされます。コンパレータは前の要素を最初に受け取ります。キー関数は隣接する各ペアの両方の要素で実行されるため、入力 `1, 3, 2` に対しては `1, 3, 3, 2` を参照します。デフォルトの `is_partitioned(predicate)` は、一致しない要素の後に続く最初の一致要素で停止します。

デフォルトの `min_max_by_key(f)` はキャッシュされたキーをその `Ord.cmp` メソッドを通じて比較します。等しいキーでは入力順で最初の要素が保持されます。空でないカーソルに対しては最初の要素で `f` を 2 回、それ以降の要素で 1 回ずつ呼び出します。空のカーソルでは `f` を呼び出しません。キャッシュされたキー内の参照はカーソルが進む間ずっと有効でなければなりません。フィールド `score: &Int` と `serial: Int` を持つレコードでは、`reading.score` を含むキーは元の参照を保持します。探索は、`&reading.serial` を含むキーを、要素がドロップされた後にそのキーを保持する可能性があるため拒否します。

デフォルトの `min_max()` は 1 回の走査で両方の極値を見つけます。整数 7、2、6、9、1、4 に対しては `Maybe.Some((1, 9))` を返します。7 だけを含むカーソルは `Maybe.Some((7, 7))` を返し、空のカーソルは `Maybe.None` を返します。

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### アダプタメソッド（遅延 — 新しいイテレータを返す） {#adapter-methods-lazy-return-new-iterators}

サイクルを構築すると、カーソルの `clone()` が呼び出され、元のカーソルとコピーが並んで保存されます。カーソルは外部データへの参照をコピーできます。そのクローンが元のカーソルのインラインフィールドのアドレスを取得する場合、コンパイラは構築を拒否します。ジェネリックなリスタートステップは、アクティブなカーソルを置き換える際に厳格な型チェックに失敗します。

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — 外側の要素は IntoIterator を実装
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — (Int, Item) を生成
.peekable()                   // PeekableIter — .peek() を追加
.dedup()                      // DedupIter — 連続する等値を除去
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — 副作用付きパススルー
.fuse()                       // FuseIter — None の後は常に None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — 最大 n 要素の重複しないグループ
.windows(n)                   // WindowsIter — スライディングウィンドウ
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — (Item, Item) を生成
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — None で停止
.by_ref()                     // ByRef — 消費せずに反復
```

`take_while` は述語に失敗した最初の要素をドロップしてそこで終了します。ソースが `Maybe.None` を返した場合も終了します。`skip_while` は述語に失敗した最初の要素とそれ以降の各要素を生成します。スキップ中の一時的な終了では述語はアクティブなままになります。

`successors(first, f)` は `first` から始まる要素を生成します。各ステップで現在の要素への共有参照を引数として `f` を 1 回呼び出し、後続要素を保存して現在の要素を値で生成します。空のシードでは要素は生成されません。尽きたカーソルを後でポーリングしてもコールバックは呼び出されません。途中まで消費されたカーソルをドロップすると保留中の要素もドロップされます。ターゲットが生存している間、後続要素は先行要素にすでに格納されている参照を保持できます。

`dedup()` は連続する等値のランごとに最初の要素を生成します。比較のためにクローンを保存し、スキップした各要素をドロップします。1 度要素が生成されると、残りのすべての要素が保存された要素と等しい可能性があるため、サイズの下限は 0 になります。

`pairwise()` は構築時にソースを 1 回ポーリングします。各ペアには保存された前の要素とソースからの次の要素が含まれます。カーソルは次のペアのためにその次の要素のクローンを保存します。空および単一要素のソースはペアを生成しません。

`map_while(f)` はソースまたはコールバックからの最初の空の結果で終了します。それ以降のポーリングは空のままとなり、ソースやコールバックを二度と呼び出しません。

`chain` は前方へ進みながら最初のカーソルの終端に達すると、そのカーソルをドロップして 2 番目のカーソルへ進みます。後方からは 2 番目のカーソルを先にポーリングします。`fuse` はどちらの端からであれ最初の空ポーリング時に内部カーソルをドロップします。それ以降のポーリングは空のままになります。

`peekable().peek()` は次の要素を借用し、`peek_mut()` は呼び出し側がそれを変更できるようにします。繰り返しのピークは同じ要素を再利用します。次の `next()` 呼び出しはキャッシュされた要素を現在の値で取り出します。空のポーリングもキャッシュされます。`next()` がその空の結果を返した後、それ以降のポーリングは背後のカーソルを再開します。アダプタをドロップするとキャッシュに残っている任意の要素もドロップされます。

`chunks(n)` は連続する要素を最大 `n` 個のリストへ移動します。最後の部分グループを 1 回生成します。ソースが最初に `Maybe.None` を返した後は、カーソルは尽きたままになります。サイズは正でなければなりません。

要素型が `Clone` を実装するカーソルから `n` 個の要素の重複するグループを読み取るには `windows(n)` を使用します。各フルウィンドウはその要素を新しいリストへクローンします。最初のウィンドウの後、新しいソース要素ごとにウィンドウが 1 位置ずつ進みます。ウィンドウより短いソースは `Maybe.None` を生成します。

`zip_longest(other)` は 2 つのカーソルを独立してポーリングします。片側が終了すると、それ以降の各ペアにおけるその位置は `Maybe.None` になります。ジップされたカーソルは両側が終了したときに終わります。

`step_by(n)` は最初の要素を生成し、生成の合間にスキップする要素をドロップします。`inspect(f)` は呼び出し側が読み取る順序で、生成された各要素を 1 回コールバックへ貸し出します。呼び出し側はコールバックが戻った後に同じ要素を受け取ります。

`cloned()` はどちらの端から生成された各参照に対しても要素の `Clone.clone` を 1 回呼び出します。空のポーリングはクローンをスキップします。`cycle()` は開始カーソルのクローンを保存します。現在のカーソルが終了するとそのカーソルをドロップし、新しいクローンを 1 回ポーリングします。そのポーリングが空であれば呼び出しは `Maybe.None` を返します。

`enumerate().next_back()` は、空のカーソル上を含め、末尾をポーリングする前に内部カーソルの正確な長さを読み取ります。後方読み取りは前方読み取りと同じ 0 始まりのインデックスを維持します。

`scan(state, f)` は内部カーソルが要素を生成したときに `f` を呼び出します。コールバックは保存された状態を変更でき、`Maybe.None` を返すこともできます。それ以降のポーリングは更新された状態から続行します。

`filter(predicate)` は生成すべき要素が見つかるまで要素をテストします。述語は訪問した各要素への共有参照を受け取ります。両端カーソルでは、`next_back()` は逆順に要素をテストします。

内部カーソルが両端対応で正確なサイズを持つ場合、`take(n).next_back()` は先頭 `n` 個の要素の中で最後に残っている要素を生成します。戻る前にそのプレフィックスを超える要素をドロップします。`skip(n)` がスキップ中に `Maybe.None` に遭遇した場合、そのポーリングは `n` にカウントされます。それ以降の呼び出しは残りのスキップ回数で続行します。

`flat_map(f)` は `f` が返した各カーソルを順に読み取ります。コールバックは到達した外側の要素ごとに 1 回実行されます。現在の内部カーソルが最初に `Maybe.None` を返した後に次の外側の要素を読み取ります。外側のカーソルがフューズ（fused）されている場合、結果のカーソルもフューズされます。

`flatten()` は外側の各要素に対して `into_iter()` を呼び出し、内部の要素を順に生成します。内部カーソルからの最初の `Maybe.None` でそのカーソルは終了します。フューズされた外側のカーソルは、内部カーソルが `Maybe.None` の後に再開可能であっても、平坦化されたカーソルをフューズされた状態にします。

`intersperse(separator)` が返すカーソルは、連続する要素の各ペアの間に保存された区切り文字を 1 回クローンします。`intersperse_with(make_separator)` は同じ位置で提供されたファクトリを呼び出します。空および単一要素の入力では区切り文字は使用されません。どちらのアダプタも区切り文字を生成する前に次の要素を読み取り、次の呼び出しのためにその要素を保持します。

`interleave` は最初のカーソルから読み取り、次に 2 番目のカーソルから読み取り、両方が要素を生成する間は交互に続けます。一方のカーソルが尽きると、他方が残りの要素を供給します。同じ要素型を持つ 2 つのフューズされたカーソルはフューズされたカーソルを生成します。たとえば、`1, 2, 3` と `7` をインターリーブすると `1, 7, 2, 3` が生成されます。

### 慣用的なチェーン {#idiomatic-chains}

```verum
// 0..100 の奇数の平方和
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// 1000 より大きい最初の素数
let p = count_from(1001).find(|n| is_prime(n));

// ソート済みリストの重複を除去してカンマで結合
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// 長さごとにグループ化した Map<Int, List<Text>> を生成
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### トランスデューサ（`Transducer`、`StatefulTransducer`、`Reducer`、`ReduceResult`） {#transducers-transducer-statefultransducer-reducer-reduceresult}

トランスデューサは、基となるソースやアキュムレータから独立してシーケンス変換を合成し、ランク 2 多相ステップ関数（`fn<R>(...)`）を用いて単一パスで実行します。4 つの型すべて（さらに `Continue` および `Reduced` コンストラクタ）は `core.base` から再エクスポートされます。

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// メソッド: unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* ランク 2 多相ステップ変換 */ };
public type StatefulTransducer<A, B, S> is { /* 初期状態 + 状態付きランク 2 変換 */ };
```

#### ステートレスおよびステートフルなトランスデューサファクトリ（`Transducer` モジュール） {#stateless-and-stateful-transducer-factories-transducer-module}

| ファクトリ | 結果型 | 挙動 |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | カスタムのランク 2 ステップ変換をラップします。 |
| `Transducer.identity()` | `Transducer<A, A>` | すべての要素をそのまま通過させます。 |
| `Transducer.map(f)` | `Transducer<A, B>` | 各要素に `f: fn(A) -> B` を適用します。 |
| `Transducer.filter(pred)` | `Transducer<A, A>` | `pred(&item)` が `true` の要素を残します。 |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | `f: fn(A) -> Maybe<B>` で写像し、`Maybe.None` を除外します。 |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | `pred(&item)` が成り立つ間は要素を通過させ、その後 `ReduceResult.Reduced` を通知します。 |
| `Transducer.inspect(f)` | `Transducer<A, A>` | ストリームを変更せずに `f(&item)` を呼び出します。 |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | `first: Transducer<A, B>` の後に `second: Transducer<B, C>` を合成します。 |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | `List<Transducer<A, A>>` を左から右へ畳み込みます。 |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | 最大 `n` 個の要素を生成して早期終了します。 |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | 先頭 `n` 個の要素をスキップします。 |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | `pred` を満たす先頭要素をスキップします。 |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | 連続する重複を除去します（`A: Eq + Clone`）。 |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | 各要素を 0 始まりのインデックスとペアにします。 |

カスタムの状態付きトランスデューサは `StatefulTransducer.new(initial, transform)` で構築し、`into_parts()` で展開できます。トランスデューサは `Iterator` を通じて駆動します。

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R`（`ReduceResult.Reduced` で短絡終了します。別モジュールの `Iterator` レシーバでは、`reduce_with` を呼ぶ前に現在中間アダプタを挟む必要があります）

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### 落とし穴 — 消費済みイテレータの再利用 {#pitfall-re-using-a-consumed-iterator}

イテレータは `Clone` を実装していない限り 1 回限りの使用です。イテレータの一部だけを消費し、後で反復を続けたい場合は `.by_ref()` を使用してください。

### イテレータコンストラクタと逆順アダプタ {#iterator-constructors-and-reverse-adapter}

`core.base` は、`core.base.iterator` から独立したイテレータコンストラクタおよび型を再エクスポートします：`range`、`range_inclusive`、`empty`、`once`、`once_with`（`OnceWith`）、`repeat`、`repeat_n`、`repeat_with`（`RepeatWith`）、`count_from`、`from_fn`、`unfold`、`successors`、および両端逆順アダプタ `Rev`。

---

## セル（内部可変性） {#cells-interior-mutability}

### `Cell<T>` — コピーベース、`!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // T: Clone が必要
c.replace(100);      // 古い値を返す
c.take();            // 値を返し、Default を残す (T: Default)
c.update(|v| v + 1); // インプレースで関数を適用
```

### `RefCell<T>` — 実行時借用チェック付き、`!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // いずれかの借用がアクティブな場合はパニック
    w.push(1);
}
{
    let r = rc.borrow();           // 可変借用がアクティブな場合はパニック
    print(f"{r.len()}");
}

// パニックしないバリアント:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — 1 回のみ書き込み可能 {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — 遅延計算 {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // 初回呼び出し時に計算し、キャッシュする
```

### プロトコル実装 {#protocol-implementations}

| 型 | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | —（内部可変性） | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | —（内部可変性） | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | あり | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` と `RefCell` は意図的に **`Hash` を省略**しています — 内部可変性があると `Map<Cell<T>, V>` への挿入とルックアップの間で格納値（およびハッシュ）が変化してしまい、マップの不変条件を破るためです。`OnceCell<T>` は 1 回限り書き込み可能であり、いったん `set()` が成功すると `Eq` も `Hash` も常に同じ値を参照するため、Hash–Eq 不変条件が保たれ、`Map<OnceCell<T>, V>` は健全になります。

`Cell` / `OnceCell` の `Display` は内部値の `Display` へ透過的に委譲するため、ラッパーはユーザー向けの描画には現れません。`RefCell` の `Display` は可変借用がアクティブでない場合は同様に動作し、そうでない場合はセンチネル `<borrowed>` にフォールバックします（可変借用と同時に `fmt` 用の共有借用を渡すと動的な借用チェックに違反するため、フォーマッタ機構の内部でパニックするよりもセンチネルを出力する方が望ましいためです）。

スレッドセーフな同等型については、[`core.sync`](/ja/docs/stdlib/sync)（`AtomicInt`, `Mutex`, `RwLock`, `OnceLock`）を参照してください。

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| 型 | セマンティクス |
|---|---|
| `Heap<T>` | 一意のヒープ割り当て；CBGR（ケイパビリティ付き世代参照）追跡付き |
| `Shared<T>` | アトミック参照カウント；`T: Send + Sync` なら `Send + Sync` |
| `Weak<T>` | `Shared<T>` への非所有参照（循環参照の解消） |
| `Cow<T>` | コピーオンライト — `.to_mut()` を呼ぶまで借用 `&T` のまま |
| `Pin<T>` | 値をラップし、それへの共有アクセスを提供 |
| `ManuallyDrop<T>` | 自動ドロップを防ぐために `T` をラップ |
| `MaybeUninit<T>` | 未初期化の可能性があるメモリをラップ；安全な初期化 |

### `Heap<T>` {#heap}

`Heap<T>` は 1 つの割り当てを所有します。所有者を値で渡すと所有権が移転します。ペイロードを借用するために、`as_ref()` と `as_mut()` は所有者に保存されている世代とエポックを割り当てヘッダと比較します。不一致があるとパニックが発生します。

**構築**

```verum
Heap.new(value: T) -> Heap<T>                          // OOM 時にパニック
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // ビットパターン 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // パニックしない
```

`Heap.new_default()` と `Heap<T>` の `Default` 実装は、`T.default()` が返す値を割り当てます。レコード型はその `Default` 実装を通じて独自の初期フィールド値を提供できます。

**参照外し（CBGR チェック付き）**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // Deref プロトコルによる暗黙の参照外し — 同じ CBGR チェック
```

**ペイロードの取り出しまたは移転**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` は値をムーブアウトして割り当てを解放します。`into_raw()` は割り当てを生かしたままにし、その管理責任を呼び出し側へ移します。所有権を取り戻すには、`unsafe` ブロック内で `into_raw()` が返したポインタを渡して `Heap.from_raw(p)` を 1 回呼び出します。`leak()` は所有者を消費して可変参照を返します。所有者がスコープを抜けた後も割り当ては生存し続けます。

**CBGR イントロスペクション**

所有者とその割り当てヘッダを検査するには、次のメソッドを使用します。

```verum
h.generation()         -> UInt32     // 構築時のキャッシュ値
h.epoch()              -> UInt16     // 構築時のキャッシュ値
h.is_valid()           -> Bool       // gen と epoch の両方がヘッダと一致
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // ヘッダをアトミックに再読み取り (Acquire)
h.current_epoch()      -> UInt16     // ヘッダからエポックを再読み取り
h.header_epoch()       -> UInt32     // current_epoch のエイリアス（UInt32 形状）
h.capabilities()       -> UInt16     // ヘッダのケイパビリティビット
h.header_size()        -> Int        // CBGR ヘッダのバイトサイズ（32）
```

`generation()` と `epoch()` は所有者に保存されている値を読み取ります。`header_generation()` と `current_epoch()` は acquire オーダリングで割り当てヘッダから対応する値を読み取ります。

**プロトコル実装**

| プロトコル | 境界 | 挙動 |
|---|---|---|
| `Deref` / `DerefMut` | 常時 | `*h` は `as_ref` / `as_mut` を呼び出す（CBGR チェック付き） |
| `Drop` | 常時 | ハザードドメインが非活性であればペイロード破棄と `cbgr_dealloc` のファストパスを直接実行し、活性な場合は `core.mem.hazard.retire_cbgr_with_drop` へ委譲して世代を即時失効させ、任意の `HazardGuard` / `ThinRefGuard<T>` がブロックを保護している間はペイロード破棄と解放を遅延します。 |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — 独立した割り当て |
| `Debug` | `T: Debug` | `Heap(<inner>)` としてラップ |
| `Display` | `T: Display` | 透過的 — `T.fmt` に委譲、ラッパーは見えない |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` と `Weak<T>` {#shared-and-weak}

```verum
// ここで関連関数は `new` だけであり、残りはメソッドです。
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

弱参照ハンドルの値コピーと明示的な `clone()` は、それぞれ弱参照オブザーバを 1 つ追加します。ハンドルをレコードに格納すると、そのレコード独自のオブザーバが作られます。最後の強所有者がドロップされた後も、既存のオブザーバは引き続きコピーでき、それらの `upgrade()` 呼び出しは `Maybe.None` を返します。

`Weak<T>` は識別子ベースの **`Eq`** と **`Hash`** を備えています — 2 つの `Weak<T>` は、同じ `Shared<T>` 割り当てから生成された場合（`pointer + generation + epoch` が一致する場合）にのみ等しいと判定されます。これが弱参照ハンドルに対する唯一の健全な等価性です。内部の値を比較するにはアップグレードしてから参照外しを行う必要がありますが、別のスレッドが最後の `Shared` をドロップすると比較の途中でアップグレードが失敗し、推移律が壊れてしまうためです。識別子等価性により `Map<Weak<T>, V>` が機能します（循環解消キャッシュ、弱キーオブザーバレジストリなど）。`Weak<T>` の `Debug` は生のポインタを漏らさずに事後ダンプ用に `Weak { gen: N, epoch: M, alive }` または `… dropped }` を出力します。

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // Borrowed の場合はクローンする
```

### `Pin<T>` {#pin}

`Pin<T>`（`public type affine Pin<T> is { storage: Heap<T> }`）は、ラッパーがムーブされても安定したアドレスを持つ `Heap<T>` アロケーション内にペイロードを所有します。`get_ref()` / `as_ref()` による共有アクセスは、任意の `T` に対してペイロードをその場に保持します。

`pin.set(value)` には `T: Unpin` が必要です。置き換え用の値を格納し、以前の値を返します。呼び出し側はその値の所有権を受け取り、`T` が線形型の場合はそれを消費しなければなりません。`pin.into_inner()` を呼び出すとペイロードが取り出されます（同様に `T: Unpin` が必要です）。

### 生ポインタとメモリヘルパー {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // メモリリークする
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // 値をインプレースで交換
copy(dst, src, count)                          // 重複安全なコピー
copy_nonoverlapping(dst, src, count)           // 非重複コピー
memcmp(a, b, count)                            // 生バイト比較
slice_from_raw_parts(ptr, len)                 // unsafe &[T]
slice_from_raw_parts_mut(ptr, len)             // unsafe &mut [T]
try_alloc(layout)  try_alloc_zeroed(layout)    // 失敗可能な割り当て
try_realloc(ptr, old_layout, new_size)
```

### プロトコル実装 — Display は透過的、Debug はラップ形式 {#protocol-implementations-display-is-transparent-debug-is-wrapped}

`core.base.memory` のスマートポインタ型は、**Display** と **Debug** の間で意図的な非対称性に従います。

| 型 | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — 見えないラッパー | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — 見えないラッパー | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — 見えない | `Borrowed(<inner>)` / `Owned(<inner>)` |

**根拠**：

  * `Display` は**ユーザー向けの描画**用です — `print(x)`、`f"…{x}…"`、ネットワークプロトコルのエラーボディ、ログ行など。ボックス型ポインタはこのレイヤーでは概念的に不可視です。`print(Heap.new(42))` は `Heap(42)` ではなく `42` を出力すべきです。

  * `Debug` は**構造化ログペイロード**用です — `core.base.log.{trace,debug,info,warn,error}`、`f"…{x:?}…"`、gdb 風ダンプ、スナップショットシリアライザなど。ここではラッパー**こそ**が情報であり、生の `"hello"` ではなく `Heap("hello")` と表示されることで、インシデント解析時に「ヒープ上で所有されている」値とスタック上の値を区別できます。

この分離は前述の [Display + Debug + Eq の 3 点セット契約](#the-display-debug-eq-triple-error-type-contract)とも整合しています — すべての公開標準ライブラリポインタ型は `Display + Debug + Eq + Hash + Clone + Default + Ord`（内部型の境界によって制約）を提供します。

メモリプリミティブの全体については [`mem`](/ja/docs/stdlib/mem) を参照してください。

---

## `panic` とアサーション {#panic-and-assertions}

### パニックの発生 {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // 即時終了；巻き戻しなし
exit(code) -> !
```

### アサーション {#assertions}

コアアサーション — 常に有効で、失敗時にパニックします。

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

拡張アサーション（リファレンス品質のテストのために追加 — **[ツール → テスト](/ja/docs/tooling/testing)** を参照）：

```verum
// 許容誤差付きの浮動小数点比較 — Float 型の値には assert_eq の代わりにこちらを使用してください。
// 算術演算後の IEEE-754 直接等価比較が望ましいケースはほとんどありません。
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// 両端包含の範囲チェック: v < lo または v > hi の場合に失敗します。
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// &List<T> に対する昇順ソート済みチェック。O(n)。
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// 所属チェック。O(n) 線形探索。
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// クロージャがパニックすることを期待します。パニックした場合にのみ成功し、
// クロージャが正常に戻った場合はアサーションに失敗します。catch_unwind で実装されています。
assert_panics<T>(f: fn() -> T, msg: Text)
```

デバッグ専用バリアント — リリースビルドでは除去されます。

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### マーカー {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### パニックの捕捉 {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

コールバックが作業を `await` する場合は `catch_unwind_async` を使用してください。正常に返ると `Result.Ok(value)` になります。そのコールバックを通過して巻き戻されるパニックは、同期操作と同じメッセージとソース位置を生成します。

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### コンパイル時ヘルパー {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

巻き戻しが有効な場合、コールバックがパニックすると `catch_unwind` は `Result.Err(PanicInfo)` を返します。`panic_at` によって発生したパニックでは、`info.location()` は記録されたファイル、行、列を `Maybe.Some` で返します。`panic(message)` の場合は `Maybe.None` を返します。`resume_unwind` は元のメッセージと位置を保持します。

unsafe 関数 [`core.sys.init.set_panic_handler`](./sys.md#initialization) は、パニックが始まったときに 1 回実行されるコールバックを登録します。これは `&SysInitPanicInfo` を通じてメッセージ、ファイル、行、列を受け取ります。コンパイラは、呼び出しとキャプチャされたすべての値のクリーンアップの両方がサスペンドせずに完了することを証明できなければなりません。デフォルトハンドラはパニックの詳細を標準エラー出力に書き込みます。

### `dbg` — 出力してそのまま返す {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — プロセス環境 {#env-process-environment}

### CLI 引数 {#cli-arguments}

`args()` はプログラム名とそれに続く引数を `List<Text>` として返します。インタプリタではインデックス 0 は入力パスです。ネイティブ実行ファイルでは、オペレーティングシステムから供給されるプログラム名になります。プログラムに渡された空の引数およびリテラル `--` 値もそれぞれ 1 つの位置を占めます。

`args_count()` はエントリ数を返します。`arg(i)` は 1 つのエントリを `Maybe<Text>` として読み取り、リスト範囲外のインデックスに対しては `Maybe.None` を返します。`args_os()` は同じエントリをテキストとして反復する `Args` イテレータを返します。OS 境界では、不正な UTF-8 は標準の置換文字でデコードされます。

### 環境変数 {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // (Text, Text) に対するイテレータ
vars_list() -> List<(Text, Text)>
```

`VarError` は `NotPresent | NotUnicode(List<Byte>)` です。

`vars()` はプロセス環境のスナップショットを取得します。各ペアには名前とその値（空の値や値の中の `=` 文字を含む）が格納されます。呼び出し後に行われた変更は新しいイテレータから参照できます。

### 標準ロケーション {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME または USERPROFILE
user() -> Maybe<Text>           // USER または USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL または COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP または /tmp
```

### プラットフォーム情報 {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" または "windows"
```

### 終了 {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### パスユーティリティ {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // PATH 形式の文字列を分割
```

---

## `Data` — 動的型付き値 {#data-dynamic-typed-value}

スキーマが本当に不明な場合（たとえば任意の JSON 設定を読み取る場合など）、`Data` が JSON 風の動的な値になります。

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### 構築とパース {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### 型述語とアクセサ {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### オブジェクトと配列へのアクセス {#object-and-array-access}

オブジェクトは `Text` キーを使用し、配列は `Int` インデックスを使用します。角括弧は格納されている `Data` 値を選択するため、`root["items"][0]` のような式でネストされた値を辿ることができます。存在しないキー、範囲外のインデックス、またはコンテナの種類が異なる場合はパニックが発生します。

macOS では、配列と 2 番目のフィールドを含む `Data` オブジェクトを構築している最中に、最初のルックアップが行われる前にネイティブコードがアボートする場合があります。インタプリタでは同じオブジェクトを構築してインデックス参照できます。

| 操作 | 結果 |
|---|---|
| `value.get(key)`, `value.at(index)` | スロットが存在する場合、`Maybe.Some` に包まれた共有参照。 |
| `value.get_mut(key)`, `value.at_mut(index)` | `Maybe.Some` に包まれた可変参照。これを介して書き込むとコンテナが更新されます。 |
| `value.keys()`, `value.values()` | オブジェクトからのキーまたは値の任意リスト。 |

任意ルックアップは、存在しないキー、負または範囲外のインデックス、あるいは異なる種類のコンテナに対して `Maybe.None` を返します。`Data.Null` を含むスロットであっても `Maybe.Some` を返します。

### マージとテキスト出力 {#merging-and-text-output}

`value.merge(&other)` と `value.deep_merge(&other)` は値を結合します。`value.to_json()` は JSON を出力し、`value.to_json_pretty()` はインデントを追加します。オブジェクトのキーとテキスト値は引用符で囲まれてエスケープされます。`value.to_string()` はテキスト値の元の文字を返し、他のバリアントにはコンパクトな JSON 形式を使用します。

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

型付きのスキーマには、`@derive(Serialize, Deserialize)` を付けた専用のレコード型を優先してください — 下の [`serde.vr`](#serialisation-serialize-deserialize) を参照してください。

---

## シリアライズ — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

フォーマットは、対になる `Serializer` / `Deserializer` プロトコルの実装（JSON、TOML、YAML などフォーマットごとに 1 つ）によって提供されます。ほとんどのユーザー型は単に `@derive(Serialize, Deserialize)` を付与し、[`core.encoding`](/ja/docs/stdlib/encoding) または [`core.configuration`](/ja/docs/stdlib/configuration) のフォーマットドライバにシリアライズ処理を任せるだけです。

ヘルパービルダー：

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | フォーマットドライバはレコードを開始するときにアクティブなシリアライザを借用します。 |
| `RecordSerializer.serialize_field(name, &value)` | フィールド名を書き込み、その後値自身に同じフォーマットへシリアライズするよう求めます。 |
| `RecordSerializer.end()` | ライターを消費し、フォーマットの `serialize_none()` の出力を返します。 |

名前のエラーは、フォーマットが値を受け取る前にフィールド書き込みを停止します。値のエラーは、名前が書き込まれた後に呼び出し側へ返されます。スカラーカウンタのみを保存するフォーマットでは、フィールド書き込みの成功後またはフィールドエラーの処理後に、同じライターを `end()` で終了できます。フォーマットがフィールド値への参照を保持する場合、その値はフォーマットがそれを使用する間ずっと生存し続けなければなりません。

`SerdeError` が共通のエラー型です。コンストラクタには `unexpected_type(expected, found)`、`missing_field(name)`、`unknown_field(name)` があります。

---

## `error` — バックトレースとエラーチェーン {#error-backtraces-and-chains}

`StackFrame` は関数名、ファイル名、行、列を公開します。`Backtrace` のフレームは、`frames()` を通じて最も内側から最も外側への順で読み取ります。

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| メソッド | 結果 |
|---|---|
| `Backtrace.capture()` | インタプリタ内で現在の VBC（Verum バイトコード）コールスタックを捕捉します。ネイティブコードは空のトレースを返します。 |
| `Backtrace.from_frames(frames)` | 渡されたフレームを順序通りに保持します。 |
| `bt.frames()` | フレームのリストを借用します。 |
| `bt.is_empty()`, `bt.len()` | リストが空かどうか、および含まれるフレーム数を報告します。 |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### チェーンの描画 {#chain-rendering}

`format_error_chain(&error)` は最初の説明に続けて、各原因ごとに `caused by: ` で始まる 1 行を返します。`ErrorChain.new(&error)` は `Iterator` と `IntoIterator` の両方を実装し、同じ説明を順に生成するため、`for cause in ErrorChain.new(&error)` ループで直接消費することも、`next()` で手動で進めることもできます。イテレータが一度 `Maybe.None` を返すと、それ以降の呼び出しも `Maybe.None` を返します。

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — 構造化ロギングプロトコル {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaque */ };
```

### レベルコンストラクタ（自由関数） {#level-constructors-free-functions}

`LogLevel.Trace` よりも自由関数スタイルを好む `mount` インポート箇所向けです。

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` 自体は `Eq`、`Ord`、`Clone`、`Copy`、`Hash`、`Display`、`Debug`、`Default`（デフォルトは `Info`）を実装しています。`severity()` → `0..4` と `name()` → `"TRACE".."ERROR"` が主要なアクセサです。

### `LogRecord` の構築 {#logrecord-construction}

*チェーン可能なビルダーメソッド（それぞれ新しいレコードを返します）：*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | 3 引数の正規形式 |
| `LogRecord.simple(level, message)` | ショートカット、fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — 命令型ビルダー {#logrecordbuilder-imperative-builder}

複数の制御フローパスにまたがってレコードを組み立てる箇所向けです（例：確定前に条件付きでフィールドを付与する場合）。

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

デフォルト：`Info` / 空メッセージ / フィールドなし / ソース位置なし。

### プロバイダを使ったロギング {#logging-with-a-provider}

`trace`、`debug`、`info`、`warn`、`error` はレベルとメッセージを現在のスコープにあるロガーへ転送します。これらの操作を使用する関数には `using [Logger]` を宣言し、`provide` でバックエンドを供給してください。

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` はメッセージを破棄します。アプリケーションバックエンドを供給するには、その型に `Logger.log` と `Logger.is_enabled` を実装してください。ネストされた `provide Logger` はそのブロック内では内側のバックエンドを選択し、ブロックが終了すると外側のバックエンドを復元します。[コンテキストプロバイダ](./context.md)

---

## `coinductive` — 生産性と双模倣解析 {#coinductive-productivity-bisimulation-analysis}

再帰呼び出しとそのガード深さを記録するには `corec_call` を使用します。`check_productivity` はガードされていない呼び出しの名前を報告します。観測された振る舞いについては、`trace` を使ってラベル付き観測からトレースを構築してください。

`bisimilar_up_to(left, right, depth)` はラベルとペイロードを順に比較します。`Distinct.divergence_at` は片側にのみ存在する観測を含め、最初に異なる観測の 0 始まりインデックスです。`Bisimilar.observed_depth` は要求された上限内で一致した観測の数をカウントします。上限が 0 の場合はどちらのトレースも検査しません。

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## 強制変換マーカープロトコル（`core.base.coercion`） {#coercion-marker-protocols-core-base-coercion}

Ring 0（`primitive`、`core.prelude` により再エクスポート）。`core.base.coercion` は、型チェッカ内のハードコードされた型名リストを、型が `implement` ブロックを通じてオプトインする空のマーカープロトコルに置き換えます。

| プロトコル | 単一化器の強制変換規則 | 典型的な実装型 |
|---|---|---|
| `IntCoercible` | 算術、比較、およびインデックス文脈における双方向の `Self ↔ Int` 強制変換（実行時変換は引き続き `Cast` / `From<Int>` に依存）。 | FFI ハンドル、`FileDesc`、`Duration`、ビットフラグ |
| `TensorLike` | 数式における双方向の `Float ↔ Tensor<Float>` 強制変換。 | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **宣言的マーカーのみ** — 単一化器では読み取られません。`[i: Int]` インデックスアクセスのサポートを読み手に明示します。 | `List<T>`、スライス、`Range` |
| `RangeLike` | `(Maybe<USize>, Maybe<USize>)` スライス範囲の形状が期待される箇所で区間値を受理します。 | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | OS/ABI 境界をまたぐ双方向の `[Byte]` ↔ パック FFI レコード強制変換。 | `Sockaddr`, `SockaddrIn`、プラットフォーム `sockaddr` レコード |
| `SizedNumeric` | サイズ指定数値型およびスカララッパ間の相互強制変換。**`Numeric` とは別個**（算術メソッドは不要）。 | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | 順序付き単一パラメータコンテナ `C<T>` が期待される箇所で固定サイズ配列リテラル `[T; N]` を許容します。 | `List<T>`（順不同のセット／マップには実装**しない**こと） |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## プリミティブメソッド (`primitives.vr`) {#primitive-methods-primitives-vr}

組み込みの数値型・真偽値型・文字型上の固有メソッド（`core/base/primitives.vr`）です。主なものを抜粋しています — サイズ指定整数（`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`）の完全な一覧はソースを参照してください。

符号付きおよび符号なし整数のレシーバでは、`x.min(y)` と `x.max(y)` はレシーバの整数順序を使用して小さい方または大きい方のオペランドを選択します。`lo <= hi` に対して、`x.clamp(lo, hi)` は区間より下では `lo`、上では `hi`、区間内では `x` を返します。3 つのメソッドはいずれも `Int128` と `UInt128` を含む完全な整数幅を保持します。

数値の `value.format_width(width, fill)` はデフォルトの 10 進数テキストを描画し、左側をパディングします。符号も幅に数えられます。たとえば、埋め文字 `.` で幅 4 を指定すると `-7` は `..-7` として描画されます。数値の桁数以下の幅を指定した場合は、すべての桁が保持されます。

数値メソッド `to_ne_bytes` と `from_ne_bytes` はコンパイルターゲットのバイトオーダーを使用します。各値は自身の完全なストレージ幅を占めます。たとえば、`Int` は 8 要素の `List<Byte>` を生成し、`UInt128` は 16 要素の `List<Byte>` を生成します。これらのリストは独立して所有され、可変です。`Int32`、`UInt32`、および浮動小数点数型は固定バイト配列を使用します。`ISize` と `USize` はターゲットのポインタ幅（バイト単位）に一致する長さの `List<Byte>` を使用します。`from_ne_bytes` に渡されるリストは、レシーバ型が必要とする正確なバイト数を含んでいる必要があります。

### `Int`（64 ビット符号付き） {#int-64-bit-signed}

```text
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmetic:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
checked:      checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturating:   saturating_add, saturating_sub, saturating_mul, saturating_pow
overflowing:  overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euclidean:    div_euclid, rem_euclid
conversion:   to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

絶対値がすべての `Int` に対して収まる必要がある場合は `n.unsigned_abs()` を使用してください。その `UInt64` 結果は `Int.MIN` の絶対値を `9223372036854775808_u64` として正確に表現します。10 進テキストをパースするには、`text.parse_int()`（`core.text` 内）または `FromStr` を使用してください。

### `Float`（64 ビット IEEE 754） {#float-64-bit-ieee-754}

```text
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
constructors: Float.infinity(), Float.neg_infinity(), Float.nan()
classify:     is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmetic:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trig:         sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
bytes/bits:   to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion:   to_int, to_text, to_precision(n), format_width
```

10 進テキストを `Float` にパースするには、`text.parse_float()`（`core.text` 内）または `FromStr` を使用してください。

`Float32` は IEEE 754 binary32 精度を使用します。`Float` からのキャスト、`_f32` リテラル、`Float32` 束縛へ代入されたリテラルはすべてその精度に丸められます。たとえば、`16777217.0 as Float32` を拡幅すると `16777216.0` に戻ります。`Float32.to_bits()` は `UInt32` を返します。`1.0_f32` のエンコーディングは `0x3f800000` であり、`1e-40` は binary32 における非正規化数（subnormal）です。

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 または 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` は `Display`、`Debug`、および `ToString` を実装しています（`"true"` / `"false"` を生成します）。テキストから真偽値をパースするには、`text.parse_bool()`（`core.text` 内）を呼び出してください。

### `Char` {#char}

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

追加の Unicode 分類（`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`、ASCII ヘルパー、および `CharPattern`）は [`core.text`](/ja/docs/stdlib/text#char) にあります。

### `Byte`（`UInt8` のエイリアス） {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

`Byte` は `UInt8` の型エイリアスであるため、`UInt8` のすべての定数（`MIN = 0`, `MAX = 255`, `BITS = 8`）および数値／ビットメソッド（`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix` など）もそのまま利用できます。`Int` からの変換には明示的キャスト（`n as Byte`）またはチェック付き `TryFrom` を使用してください。

---

## バージョニング、パターンマッチング、および文字列距離 {#ids-and-versioning}

:::info{title="一意識別子は core.id にあります"}
UUID（RFC 9562 v4/v7）、ULID、NanoID、および Snowflake ID ジェネレータは Ring 2 [`core.id`](/ja/docs/stdlib/id) に属します（`mount core.id.{uuid, ulid, nanoid, snowflake};`）。
:::

### `semver` — セマンティックバージョニング 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` は公開フィールド（`major: UInt64`、`minor: UInt64`、`patch: UInt64`、`pre_release: List<Text>`、`build_meta: List<Text>`）と、アクセサメソッド `major()`、`minor()`、`patch()`（`UInt64` を返す）、および `prerelease_identifiers()`（`&List<Text>` を返し、正式版では空）を備えています。`SemVer.parse` は完全なバージョン文字列を読み取ります。`SemVer` は `Display`（ビルドメタデータを含む）、`Debug`（`SemVer(...)`）、`Eq`、`Ord`、`Clone`、および `Hash` を実装しています。

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` はメジャー、マイナー、パッチの順に比較します。これらが同じならプレリリース版は正式版よりも前に並びます。プレリリース識別子は先頭から順に比較し、数値識別子は英数字識別子よりも前に並びます。一方が他方の接頭辞であれば短いリストが先です。ビルドメタデータは優先順位に影響しません。

`compare_prerelease` はプレリリース部分だけを解析済みのリスト `&List<Text>` と比較し、識別子を検証せずに `Ordering` を返します。プレリリースの数値識別子は `UInt64` の範囲を超えてもかまいません。

### バージョン要件 {#version-requirements}

[公開する依存関係](/ja/docs/reference/verum-toml#version-requirements)の検証には `core.base.semver_constraint.parse_cargo` を使います。`parse_extended` とその別名 `parse` は、`||` による選択肢と、空白やタブで区切った比較にも対応します。各選択肢では最大 32 個の比較を指定できます。ハイフンによる範囲や丸括弧には対応していません。

両方のパーサは `Result<SemVerConstraint, SemVerConstraintError>` を返します。バージョン番号の各数値は `UInt64` に収まる必要があります。これらの数値とプレリリースの数値識別子には先頭のゼロを付けられません。プレリリースやビルドの接尾辞には完全な `major.minor.patch` が必要です。

`matches_default` は、条件を満たす選択肢にメジャー、マイナー、パッチがすべて同じプレリリースが明記されている場合に限り、プレリリースを受け入れます。`matches_allow_prerelease` はこの追加条件を外し、各比較はそのまま適用します。ビルドメタデータは判定に影響しません。

### `glob` — シェル形式のパターンマッチング {#glob-shell-style-pattern-matching}

Ring 2（`data`）。`mount core.base.glob;` でマウントします。

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * は / を越えない

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| 関数 / 型 | シグネチャ / バリアント |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>`（大文字・小文字を区別） |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool`（単発のコンパイル + マッチ。不正なパターンの場合は `false`） |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape`（`Display`, `Debug`, `Eq`） |

| 形式 | 一致対象 |
| ---- | ------- |
| `*` | 区切り文字以外の文字の並び |
| `**` | 任意の数のパスセグメント |
| `?` | 区切り文字以外の単一文字 |
| `[abc]` / `[a-z]` / `[!abc]` | 文字クラス / 範囲 / 否定（`^` も受理されます） |
| `\c` | リテラル `c` |

`**` は標準的な `.gitignore` / ワークスペースマニフェストの慣習である `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` に従います。マッチングは単一の真偽値行を用いた反復処理で実行され、最悪計算時間は `O(|pattern| * |path|)` であり、再帰的バックトラッキングは行いません。

### `string_distance` — Levenshtein & Jaro-Winkler（`core.base.string_distance`） {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Ring 2（`data`）。タイプミスの修正候補提案、あいまい検索、レコード名寄せ向けのバイトレベル編集距離および類似度ヘルパーです。`mount core.base.string_distance;` でマウントします。

| 関数 | シグネチャ | 備考 |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | 正確な編集距離（挿入／削除／置換）。ローリング行により時間 `O(m * n)`、空間 `O(min(m, n))`。 |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | 行内のすべてのセルが `max` を超えた時点で `Maybe.None` を返して早期終了します。 |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | `[0.0, 1.0]` の Jaro 類似度。 |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | 基本類似度が `0.7` 以上の場合に最大 4 バイトの共通接頭辞ブースト（`0.1 * prefix * (1 - jaro)`）を加えた Jaro 類似度。 |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | `max_distance` 以内の `(best_index, distance)` を返します。 |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | `levenshtein` の簡易 `Text` ラッパ。 |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | `jaro` の簡易 `Text` ラッパ。 |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | `jaro_winkler` の簡易 `Text` ラッパ。 |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | `max_distance` 以内の最も近い候補のクローンを返します。 |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | 距離の昇順に並んだ上位 `n` 件の `(candidate, distance)` ペア（同距離は入力順）。 |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## ルート結果エイリアスとバージョン定数 {#root-result-aliases-and-version-constants}

`core.base` はまた、便利な結果エイリアス `TextResult<T>`（`Result<T, Text>`）および `StdResult<T>`（`Result<T, Error>`）に加え、標準ライブラリバージョン定数 `VERSION`（`&Text`）、`VERSION_MAJOR` / `MAJOR_VERSION`、`VERSION_MINOR` / `MINOR_VERSION`、および `VERSION_PATCH` / `PATCH_VERSION` をエクスポートします。

---

## 関連項目 {#see-also}

- **[collections](/ja/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`。
- **[text](/ja/docs/stdlib/text)** — `Text`（UTF-8 文字列）、`Char`、フォーマッタ、正規表現、タグ付きリテラル。
- **[mem](/ja/docs/stdlib/mem)** — CBGR（ケイパビリティ付き世代参照）アロケータおよび `Heap` / `Shared` の下層実装。
- **[sync](/ja/docs/stdlib/sync)** — `Cell` のスレッドセーフな同等型、アトミック、`Mutex`、`RwLock`。
- **[言語仕様 → パターン](/ja/docs/language/patterns)** — `Maybe` / `Result` と共に使われるパターン構文。
- **[言語仕様 → エラー処理](/ja/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`。
