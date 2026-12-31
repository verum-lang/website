---
sidebar_position: 2
title: proof
description: "証明付きコードバンドル、篩リフレクション、事前状態契約スナップショット、標準タクティックライブラリ、およびカーネルブリッジ宣言。"
status: partial
status_detail: "インタプリタ下で core.proof.pcc は安定しており、core.proof.{reflection, contracts_old, kernel_bridge} は部分的なカバレッジを持ちます（篩リフレクション可能性、事前状態 ContractsSnapshot およびフレーム責務解析、ならびに K-Refine キャリアエイリアス）。core.proof.tactics は未監査のままです。実行時証明コンテナは成果物を保持するものであり、それ自体は論理的受容を確立するものではありません。"
locale: "ja"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/ja/docs/stdlib/proof"
---

# `core.proof` — 証明インフラストラクチャ {#core-proof-proof-infrastructure}

`core.proof` は `core/rings.toml` において **Ring 4（`language-services`）** に位置し、Verum の標準ライブラリ証明インフラストラクチャ（Proof-Carrying Code バンドル、篩リフレクション、事前状態契約フレーム解析、標準タクティックライブラリ、およびカーネルブリッジ宣言）を提供します。

`core.proof` は 5 つのサブモジュールをルートで再エクスポートせずに宣言しているため、利用者は必要なサーフェスのみをマウントします（例：`mount core.proof.pcc.*;` または `mount core.proof.tactics.*;`）。

:::warning{title="コンテナおよびブリッジは論理的受容を確立しない"}
`core.proof` の実行時コンテナは証明成果物とメタデータを保持するものであり、`ProofBundle` を構築すること、`@verify(certified)` を付与すること、または `kernel_bridge` 宣言を引用することは、いずれも論理的受容では**ありません**。ポータブルな証明チェッカーとスコープ付きソースエラボレータは、これらの実行時キャリアとは別個に存在します。[検証プロファイル](../verification/knowledge-systems.md) を参照してください。

ライブラリ内の `core.verify.kernel_v0` モデルも同様にネイティブチェッカーとは別物であり、本番カーネルの検証済み実装や健全性証明として解釈してはなりません。
:::

## 証明サブモジュールの選択 {#choosing-a-proof-submodule}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| VBC モジュール内で内容アドレス指定型の SMT 証明証明書をパッケージ化および検索する | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| 純粋な Verum 関数を SMT-LIB 宣言および定義公理へリフレクションする | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| 事前状態 `old(...)` 契約スナップショットを追跡し、フレーム責務を計算する | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| 標準の証明タクティック（算術、論理、構造、書き換え、メタ）を組み合わせる | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| K-Refine 事前条件エイリアスおよび `@framework` カーネルブリッジ型を参照する | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`、ブリッジ宣言 | `core.proof.kernel_bridge` |
| 段階的検証レベル／証明書や様相・線形・分離論理を構成する | [`core.verify`](./verify) または [`core.logic`](./logic) | 兄弟の検証・論理モジュール |

## クイックスタート {#quick-start}

`core.proof.pcc`（インタプリタ下で **stable** と検証済み）を使用して、内容アドレス指定型の `ProofBundle` を組み立てます：

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## モジュールマップ {#module-map}

| サブモジュール | 役割 | 主な項目 |
|---|---|---|
| `core.proof.pcc` | 内容アドレス指定型の Necula スタイル証明バンドル | `GoalHash`、`ProofCertificate`、`BundleMetadata`、`ProofBundle`、`empty_bundle`、`bundle_add`、`bundle_lookup`、`bundle_size`、`bundle_remove`、`bundle_clear` |
| `core.proof.reflection` | SMT-LIB 宣言および公理への純粋関数リフレクション | `ReflectedFunction`、`ReflectabilityVerdict`、`reflected_fn`、`try_reflected_fn`、`is_smtlib_simple_symbol`、`is_smtlib_sort_safe`、`is_reflectable`、`to_smtlib_decl`、`to_smtlib_axiom` |
| `core.proof.contracts_old` | 事前状態 `old(...)` 契約スナップショットとフレーム解析 | `ContractsSnapshot`、`OldExpr`、`Postcondition`、`ContractsFrame`、`FrameAnalysis`、`compute_frame_obligations`、`analysis_is_clean` |
| `core.proof.tactics` | 標準タクティックライブラリ（`mount core.proof.tactics.*;` 経由で再エクスポートされる 8 つのサブモジュール） | `basic`、`arithmetic`、`logical`、`structural`、`rewrite`、`combinators`、`forward`、`meta` |
| `core.proof.kernel_bridge` | K-Refine 事前条件エイリアスおよびカーネル組み込み関数への `@framework` ブリッジ | `StrictPos`、`NonNegInt`、`CatLevelGte1`、`True`、9 個の厳格パラメータ化ブリッジ、20 個のゼロ引数ブリッジ |

---

## 証明付きコード — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` は Necula スタイルの証明バンドルを表現します。VBC（Verum バイトコード）モジュールはコンパイル時に解決した SMT ゴールの証明書を保持できるため、下流の利用者はコンパイラ全体を呼び出すことなくオフラインで証明を再検証できます。

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // SMT-LIB ゴールの決定論的ハッシュ

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // レンダリングされた SMT-LIB ゴール
    public solver: Text,                 // 例: "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // ソルバ固有の証明項 (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` と `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

証明書はゴールハッシュダイジェストをキーとする `Map<Text, ProofCertificate>` に格納されるため、**償却 O(1)** のルックアップ（`bundle_lookup`）と **O(1)** のサイズ照会（`bundle_size`）を実現します。累積統計は `b.metadata` に保持されます：

- `empty_bundle` は `certificate_count` と `total_duration_ms` を `0` に初期化します。
- `bundle_add` はゴールハッシュの衝突に対してべき等です。既存のダイジェストを置換すると、`certificate_count` を二重計上せずに所要時間の差分だけ `total_duration_ms` を更新します。
- `bundle_remove` は古いエントリを削除し、ダイジェストが存在する場合は両カウンタをデクリメントします（存在しない場合はバンドルをそのまま返します）。
- `bundle_clear` は `compiler_version` と `source_path` を保持したまま、すべての証明書を削除し両カウンタをリセットします。

`GoalHash` と `ProofCertificate` は `PartialEq`、`Eq`、`Display`、および `Debug` を実装し、`GoalHash` はさらに `Hash` と `Clone` も実装しています。2 つのバンドルをマージするには、2 つ目のバンドルの `certificates` マップのエントリに対して `bundle_add` を畳み込みます。

### 例 {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### VBC への埋め込み {#embedding-into-vbc}

`verum_vbc` は `@verify(certified)` が有効な場合、VBC アーカイブの `proof_certificates` セクションに `ProofBundle` をシリアライズします。利用者はデプロイポリシーに従って証明書を信頼するか、`cert.goal_text` と `cert.proof_object` をチェッカーに渡してオフラインで再検証するか、あるいはバンドルが欠落または無効なアーカイブを拒否することができます。

---

## 篩リフレクション — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` は、純粋かつ全域で閉じたユーザー定義述語を非解釈シンボルのまま残すのではなく、SMT ソルバ内の定義公理として出現させるためのデータモデルと SMT-LIB レンダラを公開します。

### `ReflectedFunction` と SMT-LIB インジェクション防御 {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

リフレクトされた公理は下流のすべてのソルバクエリに入るため、構築時には節インジェクション（clause injection）を防ぐ厳格な SMT-LIB v2.6 検証が強制されます：

- `parameters.len()` は `parameter_sorts.len()` と等しくなければなりません。
- `name` およびすべての仮引数名は `is_smtlib_simple_symbol` を満たす必要があります（空でない ASCII 英字または SMT-LIB v2.6 単純シンボル記号に続き、同種文字または数字が続く形式。クォートされた `|...|` シンボルは意図的に拒否されます）。
- `return_sort` およびすべての仮引数ソートは `is_smtlib_sort_safe` を満たす必要があります（空でないこと、最大 256 バイト、括弧の対応が取れていること、および `;`、`|`、`"`、`\`、DEL、または空白とタブ以外の C0 制御バイトを含まないこと）。
- `reflected_fn` は違反時にパニックし、`try_reflected_fn` は信頼できない入力やデシリアライズされた入力に対して `Maybe.None` を返します。

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

関数は 3 つの条件すべてが成り立つときにのみ健全性ゲートを通過します：純粋であること（`Mutates` / `IO` / `Async` / `Fallible` 計算特性を持たないこと）、証明可能に全域（total）であること、そして閉じていること（自身の仮引数とすでにリフレクトされたシンボルのみを参照すること）。`ReflectabilityVerdict` は `PartialEq`、`Eq`、`Display`、および `Debug` を実装しています。

### SMT-LIB レンダリング {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` は `(declare-fun NAME (S1 ... Sn) S)` を出力します。
- `to_smtlib_axiom` は `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`、または 0 引数関数に対して `(assert (= (NAME) BODY))` を出力し、`define-fun-rec` を必要とせず一階論理フラグメントの内部に留まります。

### 例 {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## 事前状態契約スナップショット — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` は、（Eiffel、JML、Dafny、SPARK のように）`old(expr)` を介して実行後状態と実行前状態を比較する事後条件のための標準ライブラリデータ構造とフレーム解析チェッカーを提供します。

:::note{title="モジュール名が contracts_old である理由"}
`_old` 接尾辞は、関数の事後条件における **`old(expr)` 事前状態スナップショット演算子** を指しており、非推奨マーカーでは**ありません**。このモジュールは、`ensures` 節で呼び出し前の値を参照するミューテート関数にとって現役の中核コンポーネントです。
:::

### 型と操作 {#types-and-operations}

スナップショットは `Map<Text, Text>` により、事後条件とフレームは `Set<Text>` により裏付けられているため、ルックアップと所属検査は **償却 O(1)** 時間で実行され、フレーム解析は **O(|old_refs| + |modifies|)** 時間で実行されます。

| 型 | コンストラクタと関数 | セマンティクス |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`、`snapshot_record(s, loc, value)`、`snapshot_lookup(&s, loc) -> Maybe<Text>`、`snapshot_size(&s) -> Int` | ロケーション名をキーとする事前状態マップ。後書き勝ち。`Maybe.None`（未追跡）は `Maybe.Some("")`（追跡済み空文字列）と区別される |
| `OldExpr` | `OldExpr { location: Text }`、`old_expr(location: Text) -> OldExpr` | `old(...)` によって捕捉されたロケーションへの抽象参照 |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`、`postcondition_empty()`、`postcondition_with_old(p, loc)`、`postcondition_with_post(p, loc)` | `old(...)` 経由で読み取られたロケーションと、事後状態で制約されたロケーションを追跡 |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`、`frame_empty()`、`frame_with(f, loc)`、`frame_contains(&f, loc) -> Bool` | 関数が変更を許可されるロケーションの集合を宣言 |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`、`analysis_is_clean(a: &FrameAnalysis) -> Bool` | `locations_to_snapshot`、`unconstrained_modifications`（フレーム内で変更されるが `old(...)` で一度も参照されないもの）、および `redundant_old_refs`（フレーム外で `old(...)` により参照され、事後状態と同語反復的に等しいもの）を報告 |

### 例: ミューテート契約のフレーム責務の検査 {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // モデル化対象: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // 無制約の変更対象ロケーションを追加すると警告が出る
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## 標準タクティックライブラリ — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` は Verum の組み込み証明タクティックを 8 つのトピック別サブモジュールに整理し、そのすべてを公開再エクスポートしているため、`mount core.proof.tactics.*;` を 1 回行うだけでライブラリ全体をスコープに取り込めます。プロジェクトローカルのタクティック定義はインポートされた cog をシャドウし、インポートされた cog は標準ライブラリをシャドウします。

### 1. Basic（`core.proof.tactics.basic`） {#1-basic-core-proof-tactics-basic}

証明除去（discharge）ラダーで最初に試されるゼロ SMT 構造的クローザ群：

| タクティック | 振る舞い |
|---|---|
| `refl()` | 構文的な反射律（`x == x`、`x <= x`、`x >= x`、`Path<A>(a, a)`）を閉じる。簡約は行わない |
| `assumption()` | 最も新しく宣言された一致するローカル仮定を使ってゴールを閉じる |
| `trivial()` | `first { refl; assumption; simp }` を実行する |
| `exact(term: Expr)` | カーネルによって構造的に検証される明示的な証明項でゴールを閉じる |
| `by_axiom(name: Text)` | 登録済み公理を名前で検索して適用し、監査向けにそのフレームワーク帰属を保持する |

### 2. Arithmetic（`core.proof.tactics.arithmetic`） {#2-arithmetic-core-proof-tactics-arithmetic}

`first { ... }` ブロック内の算術試行は、最も安価なもの（`norm_num` / `omega`）から最も高価なもの（`nlinarith`）へと順に並べます：

| タクティック | フラグメント |
|---|---|
| `norm_num()` | 定数リテラルの正規化（`2 + 3 == 5`、`3 < 5`） |
| `omega()` | 定数スケーリングを伴う `Int` 上の量化子なし線形整数算術（LIA） |
| `linarith()` | `Float` / `Real` 上の線形実数／有理数算術（LRA） |
| `nlinarith()` | 整数および実数上の非線形多項式算術 |
| `ring()` | 可換環の多項式正規化（純粋な環恒等式に対して非線形 SMT より高速） |
| `field()` | 除算を許容する体正規化。`denominator != 0` の付帯条件を生成する |

### 3. Logical（`core.proof.tactics.logical`） {#3-logical-core-proof-tactics-logical}

| タクティック | 振る舞い |
|---|---|
| `intro()` / `intro_as(name: Text)` | 含意の前件（`P -> Q`）または全称束縛子（`forall x: T. P(x)`）を導入する |
| `split()` | 連言ゴール `P && Q` をサブゴール `P` と `Q` に分割する |
| `left()` / `right()` | 選言ゴール `P \|\| Q` の左分岐または右分岐を選択する |
| `witness(term: Expr)` | 存在ゴール `exists x: T. P(x)` に対して証人 `t` を供給する |
| `auto()` | デフォルトの主力タクティック：`trivial` → `simp` → `intro` → 構造的結合子 → `smt` フォールバック |
| `smt()` | ケイパビリティに基づく SMT ソルバディスパッチ |
| `blast()` | 複数タクティックによる並列ポートフォリオ探索（最初に成功したものが採用される） |
| `by_contradiction()` | 古典的背理法（ゴールを否定して `False` を導出する） |

### 4. Structural（`core.proof.tactics.structural`） {#4-structural-core-proof-tactics-structural}

Verum の帰納的直和型（`type T is A | B(...)`）に対して導出された帰納法および場合分けの原理を消費します：

| タクティック | 振る舞い |
|---|---|
| `induction(var: Hypothesis)` | `var` 上の構造的帰納法。再帰位置に対する帰納法の仮定とともに構成子ごとに 1 つのサブゴールを開く |
| `induction_on(measure: Expr)` | 減少測度 `m: T -> Nat` 上の整礎帰納法 |
| `destruct(var: Hypothesis)` | 新鮮なペイロード名を伴う `var` のバリアントにわたる非帰納的場合分け |
| `destruct_as(var: Hypothesis, names: List<Text>)` | 各構成子ペイロードを明示的に命名する場合分け |
| `case(prop: Expr)` | 命題に対する古典的場合分け（`P` と `¬P`） |
| `cases(var: Hypothesis)` | `destruct` に続けて各分岐を `trivial` / `auto` で閉じる略記 |

### 5. Rewrite（`core.proof.tactics.rewrite`） {#5-rewrite-core-proof-tactics-rewrite}

| タクティック | 振る舞い |
|---|---|
| `simp()` | アクティブな簡約集合を用いて不動点に達するまで正規化する |
| `simp_with(lemmas: List<Expr>)` | 明示的な補題リストに限定して簡約器を実行する |
| `rewrite(eq: Expr)` | `eq: a == b` が与えられたとき、`a` の出現を `b` に書き換える |
| `rewrite_reverse(eq: Expr)` | `eq: a == b` が与えられたとき、`b` の出現を `a` に書き換える |
| `unfold(name: Text)` / `fold(name: Text)` | `@logic` アノテーション付き定義を展開または再折りたたみする |
| `change(new_goal: Expr)` | 定義上等価な式でゴールを置き換える |
| `symm()` | `a == b` を `b == a` に反転する |
| `trans(mid: Expr)` | `a == c` を `a == mid` と `mid == c` に分割する |
| `congr()` | 一致するヘッドシンボルに対する合同性（`f(x, y) == f(a, b)` → `x == a`, `y == b`） |

### 6. Combinators（`core.proof.tactics.combinators`） {#6-combinators-core-proof-tactics-combinators}

| タクティック | サーフェス / プログラム的セマンティクス |
|---|---|
| `skip()` / `fail()` | モノイド単位元：`skip` は状態を変更せず成功し、`fail` は常に失敗する |
| `seq(first: Tactic, then: Tactic)` | 逐次合成（`first; then`）。`first` が生成したすべてのサブゴールに対して `then` を実行する |
| `orelse(primary: Tactic, fallback: Tactic)` | `primary` を試行し、失敗時に `fallback` を実行する（`primary \| fallback`） |
| `try_tactic(body: Tactic)` | 最善努力の `try { body }`（`body \| skip` と等価） |
| `repeat_n(count: Int, body: Tactic)` | 最大 `count` ステップまでの有界反復（失敗またはゴール不変で停止） |
| `repeat_until_done(body: Tactic)` | ゴールが変化しなくなった時点で自動停止する非有界反復 |
| `first_of(alternatives: List<Tactic>)` | 選択肢を順に試行し、最初の成功を保持する |
| `all_goals(body: Tactic)` | 未解決のすべてのサブゴールに `body` を独立して適用する。いずれかのサブゴールが失敗すると失敗する |
| `focus(index: Int, body: Tactic)` | 実行を `index` 番目のサブゴールに限定する |
| `case_focus(label: Text, body: Tactic)` | `intro_as` または `case` で導入された名前付きサブゴールに焦点を当てる |
| `per_goal_split(branches: List<Tactic>)` | `branches` を未解決サブゴールへ 1 対 1 で割り当てる（個数不一致時は失敗） |
| `solve(body: Tactic)` | 完全証明除去ガード：`body` を実行し、ゴールが 1 つでも残っていれば失敗する |

タクティック簡約器によって強制されるコンビネータの代数的法則：

- `skip ; t ≡ t` および `t ; skip ≡ t`（逐次合成の左／右単位元）
- `(t ; u) ; v ≡ t ; (u ; v)`（結合律）
- `fail | t ≡ t` および `t | fail ≡ t`（選択の左／右単位元）
- `repeat_n(0, t) ≡ skip` および `repeat_n(1, t) ≡ t`
- ゴールが残っている場合は常に `solve { skip } ≡ fail`

### 7. Forward reasoning（`core.proof.tactics.forward`） {#7-forward-reasoning-core-proof-tactics-forward}

| タクティック | 振る舞い |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | `proof` を介して中間事実 `ty` を証明し、ローカル仮定コンテキストに `name` として束縛する |
| `apply_with(lemma_name: Text, args: List<Expr>)` | 宣言順の明示的な型／項インスタンス化引数を伴って補題を適用する |

### 8. Tactic meta-primitives（`core.proof.tactics.meta`） {#8-tactic-meta-primitives-core-proof-tactics-meta}

| タクティック | 振る舞い |
|---|---|
| `quote(body: Tactic)` | 操作可能なハンドルとしてタクティック式を遅延させる |
| `unquote(handle: Tactic)` | クォートされたタクティックハンドルを実行する（構造的往復則 `unquote(quote(t)) ≡ t` を満たす） |
| `goal_intro()` | 形状ベースのディスパッチ向けに現在のゴール式のイミュータブルな値スナップショットを捕捉する |
| `hypotheses_intro()` | 現在のローカル仮定リストの値スナップショットを捕捉する |

### 例: 前向き推論と証明除去ガードの組み合わせ {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## カーネルブリッジ — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` は、`crates/verum_kernel/` 内のアルゴリズム的カーネルディスパッチャと対になる `@framework` 公理宣言を公開します（`verum audit --kernel-intrinsics` および `verum audit --kernel-discharged-axioms` 経由で検査されます）。

:::warning{title="信頼境界"}
`core.proof.kernel_bridge` 内のすべての宣言は独立した Verum 証明本体ではなく `@framework` 公理です。ブリッジ公理を引用すると監査グラフに対応する Rust カーネルモジュールへの依存関係が記録されますが、具象意味モデルを構築したり独立した定理の前提を証明除去したりするものではありません。
:::

### K-Refine 事前条件エイリアス {#k-refine-precondition-aliases}

4 つの篩型エイリアスはカーネルディスパッチャの事前条件を引数型へ直接持ち上げるため、不正な呼び出しはディスパッチャに到達する前にカーネルの `K-Refine` 規則の下で型構築時に失敗します：

| エイリアス | 定義 | 役割 |
|---|---|---|
| `StrictPos` | `Int{> 0}` | 非空の図式サイズ、ファイバー数、および証人レベル数 |
| `NonNegInt` | `Int{>= 0}` | 非負の順序数レベル、切断指数、および宇宙指数 |
| `CatLevelGte1` | `Int{>= 1}` | $(\infty, 1)$-圏以上のレベル（例：straightening、epi-mono 分解） |
| `True` | `Bool{== true}` | 必須のブール事前条件証人（Giraud 公理、Pronk BF1–BF5、SAFT 条件） |

### 厳格パラメータ化ブリッジ {#strict-parameterised-bridges}

| 公理 | パラメータ | 基盤となるカーネルルーチン |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | `identity_is_equivalence` カーネル規則 |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### ゼロ引数カーネルブリッジ {#zero-argument-kernel-bridges}

| ファミリ | 公理 |
|---|---|
| 米田と Kan 拡張 | `kernel_yoneda_embedding`、`kernel_kan_extension` |
| ファイブレーションと straightening | `kernel_straightening_equivalence`、`kernel_grothendieck_construction` |
| 随伴と反射部分圏 | `kernel_saft_adjunction`、`kernel_reflective_subcategory_aft` |
| 同値、極限、および切断 | `kernel_whitehead_promote`、`kernel_compute_colimit`、`kernel_specialised_limits`、`kernel_truncate_to_level` |
| 分解、分数圏、およびトポス | `kernel_epi_mono_factorisation`、`kernel_n_truncation_factorisation`、`kernel_pronk_bicat_fractions`、`kernel_infinity_topos` |
| 基礎論、タクティック、および監査ゲート | `kernel_zfc_self_recognition`、`kernel_godel_coding`、`kernel_tactics_industrial`、`kernel_cross_format_gate`、`kernel_mechanisation_roadmap`、`kernel_msfs_self_contained` |

---

## 適合性ステータス {#conformance-status}

| サブモジュール | ステータス | 適合性スイートと注記 |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`、`ProofCertificate`、`ProofBundle` の追加・検索・削除・クリア・べき等性 |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` および `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — 事前状態 `ContractsSnapshot`（`None` と `Some("")`）、`old_expr`、`Postcondition`、`ContractsFrame`、および `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | 8 つの標準タクティックサブモジュール |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — K-Refine キャリアエイリアス（`StrictPos`、`NonNegInt`、`CatLevelGte1`、`True`）。`@framework` カーネルブリッジ公理は別個です |

## 関連項目 {#see-also}

- **[Verification → refinement reflection](/ja/docs/verification/refinement-reflection)** — `@logic` リフレクションのユーザーガイド。
- **[Verification → proofs](/ja/docs/verification/proofs)** — 証明証明書を生成する定理および補題構文。
- **[Verification → tactic DSL](/ja/docs/verification/tactic-dsl)** — カスタムタクティックおよびコンビネータの作成。
- **[Verification → contracts](/ja/docs/verification/contracts)** — `requires`、`ensures`、および `old(...)` 事後条件。
- **[Verification → trusted kernel](/ja/docs/verification/trusted-kernel)** — ネイティブ証明チェッカーのアーキテクチャ。
- **[Architecture → SMT integration](/ja/docs/architecture/smt-integration)** — ソルバがリフレクトされた公理と証明書を消費する仕組み。
- **[Architecture → VBC bytecode](/ja/docs/architecture/vbc-bytecode)** — VBC アーカイブの `proof_certificates` セクション。
- **[Stdlib → verify](/ja/docs/stdlib/verify)** — 検証レベル、試行ポリシー、証明書、および健全性インベントリ。
- **[Stdlib → meta](/ja/docs/stdlib/meta)** — `core.meta.tactic` およびコンパイル時メタプログラミング。
