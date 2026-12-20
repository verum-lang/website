---
sidebar_position: 2
title: proof
description: 証明付きコードバンドルと篩リフレクション — すべての公開型。
status: regression-only
locale: "ja"
canonicalId: "stdlib/proof"
canonicalSha256: "dea312a186f00af0"
slug: "/ja/docs/stdlib/proof"
---

# `core.proof` — 証明インフラストラクチャ {#core-proof-proof-infrastructure}

証明バンドルの格納とリフレクションのためのランタイムサポートです。公開ファイルが 2 つ、レガシーファイルが 1 つあります。これらのコンテナは成果物を保持するためのものであり、バンドルを構築することや `@verify(certified)` を付与すること自体は論理的な受容を意味しません。ポータブルなチェッカーおよびスコープ付きソースエラボレータは、これらのランタイムキャリアとは別個に存在します。[検証プロファイル](../verification/knowledge-systems.md) を参照してください。

ライブラリ内の古い `core.verify.kernel_v0` モデルもネイティブチェッカーとは別物です。その未完成の代入・簡約ルーチンを、本番の証明カーネルの検証済み実装や健全性証明として解釈してはなりません。

| ファイル | 内容 |
|---|---|
| `pcc.vr` | `GoalHash`、`ProofCertificate`、`ProofBundle`、`BundleMetadata`、`BundleCert`、バンドル操作 |
| `reflection.vr` | `ReflectedFunction`、`ReflectabilityVerdict`、リフレクション用 SMT-LIB レンダリング |
| `contracts_old.vr` | レガシー契約機構（内部用；`verum_verification` の Hoare 論理に置換済み） |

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
type BundleCert is { hash: GoalHash, cert: ProofCertificate };

type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

// v0.1 サーフェス（正規仕様 — core/proof/pcc.vr を参照）
public fn empty_bundle(compiler_version: Text, source_path: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
```

累積統計はバンドル自体の `b.metadata.certificate_count` および `b.metadata.total_duration_ms` から取得できます。コンストラクタ `empty_bundle` が初期値を設定し、`bundle_add` が挿入ごとにこれらをインクリメントするため、呼び出し側に別個のアクセサは不要です。マージの意味論（2 つのバンドルの統合）は将来のリリースに先送りされており、現在呼び出し側は 2 つ目のバンドルの `certificates` リストに対して `bundle_add` を畳み込み（fold）ます。

### 例 {#example}

```verum
let mut bundle = empty_bundle("verum-0.32", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    duration_ms = 3,
    timestamp = "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(bundle.clone(), "g/binary_search/postcond#1") {
    Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    None    => print("no certificate found"),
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
```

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
