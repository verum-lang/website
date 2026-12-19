---
sidebar_position: 32
title: "verify（検証）"
description: "ユーザーコード向けのファーストクラス検証 API — コンパイラ内部の検証を人間工学的な型＋マクロ＋クエリとして Verum プログラムに組み込みます。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/verify"
canonicalSha256: "6264fef8580c511a"
slug: "/ja/docs/stdlib/verify"
---

# `core.verify` — 検証組み込み API {#core-verify-verification-embedding-api}

`core.verify` は、Verum プログラムに検証を組み込むためのユーザー向けエントリーポイントです。
コンパイラの内部検証パイプライン（SMT ディスパッチ、証明抽出、カーネルリプレイ、証明書エクスポート）に対する
標準ライブラリ側の補完機能となります。

## 設計思想 {#design-philosophy}

検証パイプライン自体はコンパイラが所有しており、このモジュールはその上に狭い人間工学的な API を
公開することで、ユーザーコードが以下を行えるようにします：

1. **値レベルで検証を呼び出す** — `assert_verified!(x > 0)` は `@verify(proof)` の意味論の下でコンパイル時に検査します。
2. **型に検証状態の証人（witness）を保持させる** — `Verified<T>` / `Proven<P>` 注釈は「この値は P を満たすことが証明済みである」ことを符号化します。
3. **現在の検証レベル／戦略を照会する** — 証明レベルと実行時レベルで振る舞いを変えるべきライブラリコードが、それに応じて分岐できます。
4. **値の位置に検証ディレクティブを付与する** — ユーザーコードから合成可能な `@verify(strategy)` / `@trigger(pattern)` / 属性群。

## 構成 {#layout}

| ファイル | 内容 |
|---|---|
| `mod.vr` | 再エクスポート + ユーザー向けサーフェス |
| `level.vr` | `VerificationLevel` 列挙型 + レベル認識述語 |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + ポリシーディスパッチおよび結果述語 |
| `certificate.vr` | 証明証明書（`Certificate`、`SerializedCertificate`） |
| `coherence.vr` | 実装一貫性検査（重複、孤児ルール） |
| `kernel_v0/` | ブートストラップ規則宣言および検査済み導出コンストラクタ |
| `kernel_soundness/` | メタ定理レジストリ — カーネル規則自体の健全性証明 |
| `codegen_soundness/` | メタ定理レジストリ — コード生成パスの健全性証明 |
| `separation_soundness/` | メタ定理レジストリ — 分離論理の健全性 |
| `kernel_self_soundness/` | メタ定理レジストリ — カーネルの自己健全性 |
| `proof_term_examples/` | 正規証明項のコーパス |

## 検証レベル {#verification-levels}

```verum
// 4 段階ではなく、1 つの順序数ラダー上の 12 レベルです。`Off` は存在しません：
// `Runtime` (ν = 0) が下限であり、それでも動的に検査を行います。
public type VerificationLevel is
    | Runtime          // ν = 0     — 動的検査
    | Static           // ν = 1     — データフロー / CBGR / 定数畳み込み
    | Fast             // ν = 2     — 有界単一ソルバ SMT
    | Formal           // ν = ω     — フル SMT ポートフォリオ
    | Proof            // ν = ω+1   — タクティク証明 + カーネル再検査
    | Thorough         // ν = ω·2   — formal + 不変条件義務
    | Reliable         // ν = ω·2+1 — thorough + クロスソルバ合意
    | Certified        // ν = ω·2+2 — reliable + 証明書エクスポート
    | CoherentStatic   // ν = ω·2+3 — α 証明書 + 記号的 ε 主張
    | CoherentRuntime  // ν = ω·2+4 — α 証明書 + 実行時 ε モニタ
    | Coherent         // ν = ω·2+5 — α/ε 双方向検査
    | Synthesize;      // ν ≤ ω·3+1 — 𝔐 全体にわたる逆探索
```

`Refinement` と `Termination` はレベルではありません — 篩検査は `Static` 以上で行われ、
停止性義務は `Thorough` で導入されます。

レベルはマニフェスト層（`[verification].level = "proof"`）で設定されます。
ユーザーコードからそれを読み戻す `current_level()` は存在しません。その代わりに
`core.verify.level` が提供するのは、ライブラリに**渡された**レベル値に対する述語群です：

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // 順序数を
public fn nu_finite_offset(level: VerificationLevel) -> Int; // ω·c + k として表現
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` は `Runtime` と `Static` に対して `true` を返します。
`Fast`、`Formal`、`Proof` およびその他すべての証明戦略またはコヒーレント戦略は、
成功した証明を要求します。`is_stricter_than` は順序数ランクを比較します。
特定の証明結果が何を許可するかを判定するには `evaluate_attempt` を使用してください。

## 型レベルの証人 {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` は「`> 0` であることが証明された `Int`」を符号化します。
証人は `try_verify` を介して構築され、`@verify(proof)` の下で SMT バックエンドへ
ディスパッチされます。`Verified<...>` 引数を消費するプログラムは、型が性質を保証しているため、
冗長な実行時検査を**省略**できます。

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` は `P` に証明が存在することを示す幽霊（phantom）証人です。基盤となる証明項は
証明書キャッシュに格納され、`proof_term` はさらなる合成のためにそれを取り出し、
`replay` は SMT ソルバを再走査することなく信頼カーネルに対してそれを再検査します。

## 検証試行 API {#verification-attempt-api}

```verum
// 証明器が見つけた結果：
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// コンパイラがそれに対して行うべき処置。汎用ではなく、証明の報告でもない —
// それは「決定」そのものです。
public type VerificationOutcome is
    | ElideCheck                    // 証明済み；実行時検査を削除
    | EmitRuntimeCheck              // 未証明；検査を残す
    | FallbackWithWarning(Text)     // 未証明；検査を残し、警告を出す
    | HardFail(Text);               // 未証明であり、レベルがそれを禁止している

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

これらの型と関数は `core.verify` および `core.verify.attempt` を通じて利用できます。
`ProofAttempt` は証明器の結果を記録し、`evaluate_attempt` はその結果と指定されたレベルを
処置結果（`VerificationOutcome`）へと写像します。

| レベル | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| `Fast` およびコヒーレントモードを含むその他すべての戦略 | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

失敗した証明は渡された理由を保持します。未試行の証明には、ソルバによる試行が
行われなかったことを説明する診断メッセージが付与されます。このポリシー関数はソルバを
呼び出したり証明を検証したりはしません。呼び出し元が試行結果を提供します。

## 一貫性 {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

これらはコンパイラの一貫性（coherence）強制をミラーしたものであり、同じレジストリを参照する必要のある
ツール群（リントルール、IDE 統合）向けに公開されています。

## 証明書キャッシュ {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

証明書は証明項のハッシュによって内容アドレス指定され、アーカイブやマシン間でのリプレイのために
シリアライズされます。`load_certificate + Proven::replay` は、SMT ソルバを再実行せずに
デプロイ時に証明を再検証するための正規の方法です。

## ステータス {#status}

| ファイル | ステータス | 備考 |
|---|---|---|
| `mod.vr` | **undocumented** | 再エクスポート — 適合性スイートはまだなし |
| `level.vr` | **regression-only** | レベル認識述語 — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **undocumented** | `attempt_verify` は安定；リトライヘルパーは未定 — 適合性スイートはまだなし |
| `certificate.vr` | **undocumented** | 完全な save/load + 内容アドレス指定 — 適合性スイートはまだなし |
| `coherence.vr` | **unverified** | 重複 + 孤児検査 — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **unverified** | 不透明な導出を持つブートストラップ規則モデル — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **unverified** | メタ定理レジストリ（すべての健全性証明が登録済み） — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **undocumented** | メタ定理レジストリ — 適合性スイートはまだなし |
| `separation_soundness/` | **undocumented** | メタ定理レジストリ — 適合性スイートはまだなし |
| `kernel_self_soundness/` | **undocumented** | 自己健全性証明 — 適合性スイートはまだなし |
| `proof_term_examples/` | **undocumented** | 正規コーパス — 適合性スイートはまだなし |

## コンパイラ側の参照先 {#compiler-side-reference}

`core.verify` は、コンパイラの検証パイプライン上に人間工学的な型＋マクロを公開します。
パイプライン自体は以下で実装されています：

  * `crates/verum_smt/` — SMT ソルバディスパッチ（Z3 バックエンド）
  * `crates/verum_kernel/` — 証明リプレイ用の最小信頼カーネル
  * `crates/verum_verification/` — 検証条件 (VC) 生成、カーネルオーケストレーション
  * `crates/verum_compiler/src/phases/verification_phase.rs` — パイプライン統合

仕様については `docs/verification/` を参照してください。`core.verify` は、
そのパイプラインのランタイム／ライブラリから可視化された射影です。
