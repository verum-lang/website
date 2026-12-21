---
sidebar_position: 2
title: proof
description: 証明付きコードバンドルと篩リフレクション — すべての公開型。
status: regression-only
locale: "ja"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/ja/docs/stdlib/proof"
---

# `core.proof` — 証明インフラストラクチャ {#core-proof-proof-infrastructure}

証明バンドルの格納、篩リフレクション、タクティックコンビネータ、および証明カーネルブリッジのためのランタイムサポートです。これらのコンテナは成果物を保持するためのものであり、バンドルを構築することや `@verify(certified)` を付与すること自体は論理的な受容を意味しません。ポータブルなチェッカーおよびスコープ付きソースエラボレータは、これらのランタイムキャリアとは別個に存在します。[検証プロファイル](../verification/knowledge-systems.md) を参照してください。

ライブラリ内の古い `core.verify.kernel_v0` モデルもネイティブチェッカーとは別物です。その未完成の代入・簡約ルーチンを、本番の証明カーネルの検証済み実装や健全性証明として解釈してはなりません。

| ファイル | 内容 |
|---|---|
| `pcc.vr` | `GoalHash`、`ProofCertificate`、`ProofBundle`、`BundleMetadata`、バンドル操作 |
| `reflection.vr` | `ReflectedFunction`、`ReflectabilityVerdict`、SMT-LIB 検証およびレンダリング |
| `kernel_bridge.vr` | AST とカーネル間の証明項変換プリミティブ |
| `tactics/` | タクティックコンビネータ、標準タクティック、およびカスタムタクティック登録 |
| `contracts_old.vr` | スナップショット `old(...)` 契約ヘルパー |

---

## 証明付きコード — `pcc.vr` {#proof-carrying-code-pcc-vr}

Necula スタイルの証明バンドルです。VBC（Verum バイトコード）モジュールはコンパイル時に解決した SMT ゴールの証明書を保持できるため、下流の利用者はコンパイラ全体を呼び出すことなく証明を再検証できます。

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SMT-LIB ゴールの SHA-256

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // レンダリングされた SMT-LIB ゴール
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // ソルバ固有の証明項 (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

累積統計はバンドル自体の `b.metadata.certificate_count` および `b.metadata.total_duration_ms` から取得できます。`empty_bundle` はこれらを 0 で初期化し、`bundle_add` はゴールハッシュ衝突に対して冪等に更新します（既存エントリを置換し、`certificate_count` を二重計上せずに差分だけ `total_duration_ms` を調整します）。`bundle_remove` は該当ダイジェストが存在する場合に両カウンタを減算し、`bundle_clear` は `compiler_version` と `source_path` を保持したまま全エントリを消去します。`GoalHash` と `ProofCertificate` は `PartialEq`、`Eq`、`Display`、`Debug` を実装しています（`GoalHash` はさらに `Hash` と `Clone` も実装しています）。2 つのバンドルを統合するには、2 つ目のバンドルの `certificates` マップのエントリに対して `bundle_add` を畳み込んでください。

### 例 {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### VBC への埋め込み {#embedding-into-vbc}

`@verify(certified)` が有効な場合、`verum_vbc` は `ProofBundle` を VBC アーカイブの `proof_certificates` セクションにシリアライズします。利用者は次のいずれかを選択できます。

- 証明書を**信頼**し、検証をスキップする；
- `cert.goal_text` + `cert.proof_object` を指定された `solver` へ戻してオフラインで**再検証**する；
- バンドルが欠落または無効な場合に**拒否**する。

---

## 篩リフレクション — `reflection.vr` {#refinement-reflection-reflection-vr}

ユーザー定義の純粋述語を SMT ソルバ内の定義として出現させられるようにします。**健全性ゲート**は、純粋かつ単一式で閉じた関数のみをリフレクション可能とするよう強制し、それ以外の関数はコンパイラによって未解釈のまま残されます。

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn` はパラメータリストとソートリストの長さ一致を検証し、安全でない SMT-LIB 識別子やソートを拒否します（信頼できない入力に対してパニックせず `Maybe.None` を返します）。

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

関数がリフレクション可能であるのは、3 つの条件すべてが成り立つ場合のみです。典型的な失敗理由には、IO 呼び出し、減少測度（decreases measure）のない非構造的再帰、環境からの自由変数キャプチャがあります。

### SMT-LIB レンダリング {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` は未解釈関数宣言である `(declare-fun NAME (S₁ … Sₙ) S)` を出力します。
- `to_smtlib_axiom` は `(assert (forall ((x₁ S₁) … (xₙ Sₙ)) (= (NAME x₁ … xₙ) BODY)))`、または 0 引数関数の場合は `(assert (= (NAME) BODY))` を出力します。再帰定義ではなく全称量化された等式を用いることで、`define-fun-rec` のサポートを必要とせず、ソルバを一階論理のフラグメント内に留めます。

### 例 {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// コンパイラは同等の ReflectedFunction を生成する:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// ソルバが参照するのは公理形式:
let ax = to_smtlib_axiom(r);
```

これにより、`Sorted<Int> is List<Int> { is_sorted(self) }` が使用可能な篩型となり、SMT ソルバが必要に応じて展開できる名前付き述語として `is_sorted` が機能します。

---

## 相互参照 {#cross-references}

- **[検証 → 篩リフレクション](/ja/docs/verification/refinement-reflection)** — ユーザー向けサーフェス。
- **[検証 → 証明](/ja/docs/verification/proofs)** — これらの証明書を生成する定理・補題 DSL。
- **[アーキテクチャ → SMT 統合](/ja/docs/architecture/smt-integration)** — ソルバがこれらの型を消費する仕組み。
- **[アーキテクチャ → VBC バイトコード](/ja/docs/architecture/vbc-bytecode)** — VBC アーカイブの `proof_certificates` セクション。
