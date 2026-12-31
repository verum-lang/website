---
sidebar_position: 32
title: "verify（検証）"
description: "段階的検証レベル、証明試行ポリシーディスパッチ、証明書エンベロープ検査、AC/OC 一貫性証明書、およびカーネル健全性インベントリ。"
status: partial
status_detail: "core-tests/verify/{level, attempt, certificate, coherence}、core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems}、および core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*} 全体でインタプリタ適合性テストがパスしており、12 個すべての VerificationLevel バリアント、ProofAttempt ポリシーディスパッチ、CertificateSummary の検証、AC/OC 一貫性証明書、抽象カーネル健全性スキーマ、およびブートストラップ kernel_v0 の項、導出、型付け規則、解消補題ヘルパーをカバーしています。カーネル解消公理モジュールおよびネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/ja/docs/stdlib/verify"
---

# `core.verify` — 検証ポリシー、証明書、および健全性インベントリ {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` は、Verum のコンパイラ所有検証パイプラインに対応する Ring 4（`core/rings.toml` の `language-services`）標準ライブラリコンパニオンです。次の 2 つのサーフェスに明確に分かれています。

1. **ユーザー向けポリシーおよび証明書サーフェス** — `core.verify.*` のアンブレラルートで再エクスポートされます。
   - `core.verify.level`: 12 段階の段階的検証ラダー、順序数射影、およびケイパビリティ述語。
   - `core.verify.attempt`: コンパイラのチェック省略テーブルに一致する `ProofAttempt` および `VerificationOutcome` ポリシーディスパッチ。
   - `core.verify.certificate`: 読み取り専用の `CertificateSummary` エンベロープ検査およびスキーマ検証。
   - `core.verify.coherence`: 操作的な α-cert ⟺ ε-cert 一貫性証明書（`CoherenceCert`、`CoherenceVerdict`、`RoundTripWitness`、`IdentityCoherenceCert`）。
2. **メタ理論および健全性証明（attestation）サーフェス** — ユーザー向け名前空間を煩雑にしないよう、修飾パスで明示的にマウントします。
   - `core.verify.kernel_soundness`: 38 規則の抽象カーネルスキーマインベントリ。
   - `core.verify.kernel_v0`: ブートストラップ Calculus of Constructions（CoC）モデルおよび 10 規則の監査名簿。
   - `core.verify.kernel_self_soundness`: 述語的リフレクションタワーの解消公理。
   - `core.verify.codegen_soundness`: 6 つのコンパイラパスシミュレーション解消公理。
   - `core.verify.separation_soundness`: 分離論理サーフェス整合性の解消公理。

## 検証モジュールの選択 {#choosing-a-verification-module}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| 12 段階の段階的検証レベル（`Runtime`..`Synthesize`）のパース、比較、および整形出力 | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level`（`core.verify` で再エクスポート） |
| 目標レベルに対する `ProofAttempt` のチェック省略ポリシーを評価する | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt`（`core.verify` で再エクスポート） |
| 発行済み証明証明書エンベロープの検査およびスキーマ検証を行う | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate`（`core.verify` で再エクスポート） |
| 操作的な α-cert ⟺ ε-cert 一貫性ウィットネスを検証する | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence`（`core.verify` で再エクスポート） |
| カーネル規則名簿、CoC ブートストラップ項、または解消公理を監査する | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | 修飾付き `core.verify.*` サブモジュール |
| 形式定理、証明項、または論理コンビネータを直接記述する | [`core.proof`](./proof) または [`core.logic`](./logic) | 兄弟形式手法モジュール |

## 検証レベルと属性・CLI モードの対応 {#level-attribute-mapping}

| `@verify(...)` アノテーション | `core.verify.level.VerificationLevel` | `verum verify --mode` | 保証内容 |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | 実行時アサーション検査のみ |
| `@verify(static)` | `Static` | `proof` | 重い SMT を使わない高速な構文／データフロー解消 |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof`（デフォルト） | 篩型および契約の標準的な SMT 検証 |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | タイムアウト延長、ポートフォリオ競争、停止性および不変条件 |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | 交差検証済み証明責務＋カーネル再検証済み証明証明書 |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | AC/OC 操作的一貫性（α-cert ⟺ ε-cert の記号的／実行時／双方向） |
| `@verify(synthesize)` | `Synthesize` | `proof` | ウィットネス合成（様相的に直交する上界） |

:::note{title="ポリシーと証明（attestation）のサーフェスであり、実行時ソルバではありません"}
SMT 解決、証明抽出、カーネルリプレイ、および証明書署名はコンパイラが所有しています。`core.verify` の関数はライブラリコードに渡された純粋なポリシー値およびメタデータ値に対して動作します。`evaluate_attempt`、`validate_schema`、または `verify_alpha_epsilon_correspondence` を呼び出しても、SMT ソルバが起動されたり、カーネル検証済みの証明トレースが偽造されたりすることはありません。
:::

## クイックスタート {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## モジュールマップ {#module-map}

| サブモジュール | `core.verify` で再エクスポートされるか | 役割 |
|---|---|---|
| `core.verify.level` | はい | 12 バリアントの `VerificationLevel`、順序数射影、パース、およびケイパビリティ述語 |
| `core.verify.attempt` | はい | `ProofAttempt`、`VerificationOutcome`、`evaluate_attempt`、および結果述語 |
| `core.verify.certificate` | はい | `CERTIFICATE_SCHEMA_VERSION_MAX`、`CertificateSummary`、`validate_schema`、メタデータ検索 |
| `core.verify.coherence` | はい | α-cert ⟺ ε-cert 一貫性プロトコル、`CoherenceVerdict`、`RoundTripWitness`、`IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | いいえ（修飾マウント） | 38 規則の `KernelRule` インベントリ、`LemmaStatus` 分類、および集計クエリ |
| `core.verify.kernel_v0` | いいえ（修飾マウント） | ブートストラップ 5 コンストラクタ CoC モデル（`CoreTerm`、`Context`、`Derivation`、`DefinitionalEquality`）および `soundness_roster()` |
| `core.verify.kernel_self_soundness` | いいえ（修飾マウント） | 述語的リフレクションタワーの `@kernel_discharge` 公理 |
| `core.verify.codegen_soundness` | いいえ（修飾マウント） | 6 つのコード生成パスシミュレーション `@kernel_discharge` 公理 |
| `core.verify.separation_soundness` | いいえ（修飾マウント） | 分離論理の `.vr` ↔ カーネルサーフェス整合性 `@kernel_discharge` 公理 |

---

## 検証レベル {#verification-levels}

`core.verify.level` は可算順序数ラダー $\nu = \omega \cdot c + k$ に沿って厳密に順序付けられた 12 個の解消戦略を定義します。`Off` レベルはありません。`Runtime` ($\nu = 0$) が最下層であり、動的チェックを保持します。`Refinement` と `Termination` は独立したレベルではなく、篩型（refinement）チェックは `Static` から始まり、停止性／不変条件の証明義務は `Thorough` から入ります。

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — 動的チェック
    | Static           // ν = 1     — データフロー / CBGR / 定数畳み込み
    | Fast             // ν = 2     — 有界単一ソルバ SMT
    | Formal           // ν = ω     — フル SMT ポートフォリオ
    | Proof            // ν = ω+1   — タクティク証明 + カーネル再検査
    | Thorough         // ν = ω·2   — formal + 不変条件の義務
    | Reliable         // ν = ω·2+1 — thorough + クロスソルバ合意
    | Certified        // ν = ω·2+2 — reliable + 証明書エクスポート
    | CoherentStatic   // ν = ω·2+3 — α-cert + 記号的 ε-主張
    | CoherentRuntime  // ν = ω·2+4 — α-cert + 実行時 ε-モニタ
    | Coherent         // ν = ω·2+5 — α/ε 双方向チェック
    | Synthesize;      // ν ≤ ω·3+1 — 合成空間全体の逆探索
```

`VerificationLevel` は `PartialEq`、`Eq`、`Clone`、`Copy`、`Display`（正規の注釈文字列を描画）、および `Debug`（バリアント名を描画）を実装しています。

### 順序数ラダーとケイパビリティマトリクス {#ordinal-ladder-and-capability-matrix}

| バリアント | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### レベル照会関数 {#level-query-functions}

プロジェクトの検証レベルは周囲のグローバル状態から読み取られるのではなく、`Verum.toml` または `@verify(<strategy>)` 属性で設定されます。`core.verify.level` は指定された `VerificationLevel` に対する純粋関数を公開します。

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` は大文字・小文字を区別し、認識されない文字列に対しては `Maybe.None` を返します。
- `is_stricter_than(a, b)` は順序数ペア `(nu_omega_coeff, nu_finite_offset)` を辞書順に比較します。
- `allows_runtime_fallback` は `Runtime` と `Static` に対してのみ `true` を返します。`Fast` 以上のすべてのレベルでは成功した証明が必要です。

---

## 証明試行ディスパッチ（`core.verify.attempt`） {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` は `verum_verification::level` を反映しており、ツールやユーザーライブラリがコンパイラとまったく同じチェック省略および失敗ポリシーを適用できるようにします。

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### ポリシー決定表 {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| `Fast` から `Synthesize` まで（coherent 戦略を含む） | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` は `EmitRuntimeCheck` と `FallbackWithWarning(_)` に対して `true` を返し、`ElideCheck` と `HardFail(_)` に対して `false` を返します。
- `is_hard_failure` は `HardFail(_)` に対してのみ `true` を返します。
- `is_warning` は `FallbackWithWarning(_)` に対してのみ `true` を返します。
- `ProofAttempt` と `VerificationOutcome` はどちらも `PartialEq`、`Eq`、`Clone`、および `Debug` を実装しています。

---

## 証明書エンベロープ要約（`core.verify.certificate`） {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` は、カーネルの SMT 証明書エンベロープ（`verum_kernel::SmtCertificate`）に対する最小限の読み取り指向ビューを公開します。ユーザーコードがトレースを偽造できないよう、証明トレースバイト列を含む完全なリプレイ可能証明書の構築はカーネルに限定されています。

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` は `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX` の場合にのみ `true` を返します（バージョニング導入前のレガシーエンベロープ向けにバージョン `0` が受理されます）。
- `get_metadata` は `cert.metadata` を挿入順に走査します。同じキーが複数回出現する場合は最初に一致した値が優先されます。
- `metadata_count` は `cert.metadata.len()` を返します。
- `has_metadata` は `cert` を消費せずに参照によってキーの存在を検査します。
- `CertificateSummary` は `PartialEq`、`Eq`、`Clone`、および `Debug` を実装しています。
- VBC（Verum バイトコード）アーカイブ内の証明オブジェクトの内容アドレス指定バンドル格納については、[`core.proof.pcc`](/ja/docs/stdlib/proof#proof-carrying-code-pcc-vr) を参照してください。

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## 操作的一貫性（`core.verify.coherence`） {#operational-coherence-core-verify-coherence}

`core.verify.coherence` は **AC/OC 操作的一貫性** のための標準ライブラリ証人（witness）サーフェスを定義します — `@verify(coherent)` 戦略の下で、分節証明書（articulation certificate: $\alpha$-cert、`core.action.articulation.Articulation` 経由）と制定証明書（enactment certificate: $\varepsilon$-cert、`core.action.enactments.Enactment` 経由）の間の対応関係を検査します。

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};
```

### 関数と参照インスタンス {#functions-and-reference-instance}

| シンボル | シグネチャ / 役割 |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `CoherenceVerdict.Decidable` の場合にのみ `true` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — `"Decidable"`、`"SemiDecidable"`、または `"Undecidable"` を返す |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — 証明書の決定可能性判定を読み取る |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `cert.is_round_trip_id()` かつ `coherence_verdict_is_decidable(cert.verdict())` の場合にのみ `true` |
| `IdentityCoherenceCert` | $\alpha$-cert と $\varepsilon$-cert が一致する自明に一貫した定理向けの具象 `@derive(Clone)` `CoherenceCert` 実装（`round_trip_witness` は `Maybe.Some(RoundTripWitness.Identity)` を返し、`verdict` は `CoherenceVerdict.Decidable` を返す） |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` は `PartialEq`、`Eq`、`Display`（`"decidable"`、`"semi-decidable (<bound>)"`、`"undecidable: <reason>"`）、および `Debug` を実装しています。

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## メタ理論および健全性証明（attestation）サーフェス {#meta-theoretic-and-soundness-attestation-surface}

以下の 5 つのモジュールは `core.verify` から一括再エクスポート**されません**。監査ウォーカー、メタ理論検査、またはカーネル解消境界を引用する証明コーパスを記述する際は、修飾パスでマウントしてください。

### カーネル規則健全性インベントリ（`core.verify.kernel_soundness`） {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` は、`crates/verum_kernel/` と共有される 38 個の規則識別子（`KERNEL_RULE_COUNT = 38`）を 7 つの `RuleCategory` フラグメント（`CatStructural`、`CatCubical`、`CatRefinement`、`CatQuotient`、`CatInductive`、`CatSmtAxiom`、`CatDiakrisis`）にわたって反映しています。

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### 誠実な規則ごとの分類 {#honest-per-rule-classification}

このインベントリでは、抽象スキーマ上の分類、モデルの判定欠如、実行可能な拒否、および外部フレームワーク引用を意図的に区別しています。

| 分類 | 個数 | 規則 | 意味 |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | **抽象規則スキーマ**において証明済みとして分類されています。実行可能なチェッカの判定をモデルと結び付けるには、対応関係の証明が依然として必要です |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | 判定（様相深度の不等式、宣言レジストリ、厳密正値性、分岐の型付け、権威ある公理検索）を抽象エクスポート内で表現できない実行可能カーネルチェック |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | 実行可能カーネルによって明示的に**拒否**されるもの（認められた仮定とは異なります） |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | `core.verify.kernel_v0.lemmas.*` 経由でルーティングされた未検証の上流 `mathlib4` または `zfc` 参照を保持するもの |
| `Admitted` | 0 | (なし) | インベントリ内の明示的な無証明仮定（admission）はゼロ |

#### 公開 API {#public-api}

| モジュール / 再エクスポート | シンボル |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(レコード／バリアントのフィールドは非公開)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(レコード／バリアントのフィールドは非公開)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### ブートストラップ CoC モデル（`core.verify.kernel_v0`） {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` は、最小限の 5 コンストラクタ de Bruijn Calculus of Constructions 項言語と 10 規則の導出モデルを定義します。なお、`kernel_v0`、`kernel_v0/lemmas`、`kernel_self_soundness`、`codegen_soundness`、および `separation_soundness` 配下のアンブレラ `mod.vr` ファイルはサブモジュールを公開再エクスポートしないため、リーフのサブモジュールを直接マウントしてください（例：`core.verify.kernel_v0.soundness.soundness_roster`）。`kernel_v0.soundness` 内の `RuleSoundnessRecord` および `LemmaStatus` のフィールドは監査検査のために公開されていますが、より低水準な項／コンテキスト／導出のフィールドはモジュール非公開のままです（提供されているコンストラクタおよびアクセサを使用してください）。

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`、`Universe`、`Pi`、`Lam`、`App`、およびコンストラクタ `variable`、`universe`、`type_universe`、`product`、`abstraction`、`application`、さらに `same_term`、`substitute`、`is_strictly_positive`、`occurs_in`。
- **`Context` と `Judgment`** (`core.verify.kernel_v0.{context, judgment}`): de Bruijn 型スタック（`empty`、`depth`、`extend_context`、`lookup`、`lookup_shifted`）、`ForwardAxiomWitness`、および型付け判定 `Judgment`。
- **`Derivation` と `DefinitionalEquality`**: 10 ケースの `Derivation`（`Var`、`Univ`、`FwAx`、`Pos`、`PiForm`、`LamIntro`、`AppElim`、`BetaConv`、`EtaConv`、`Sub`）、`DefinitionalEquality`（`Refl`、`Beta`、`Eta`、`Trans`、コンストラクタ `reflexivity`、`beta_step`、`eta_step`、`then_step` を含む）、`term_of`、`type_of`、および `core.verify.kernel_v0.rules.*` 配下の規則コンストラクタ。
- **監査名簿（`core.verify.kernel_v0.soundness.soundness_roster()`）**: `LemmaStatus.{Proved, Admitted, DischargedByFramework}` を伴う 10 個の `RuleSoundnessRecord` エントリを返します。4 つの規則（`T-Var`、`T-Univ`、`T-FwAx`、`T-Pos`）が `Proved` とマークされ、6 つの規則（`T-Pi-Form`、`T-Lam-Intro`、`T-App-Elim`、`T-Beta`、`T-Eta`、`T-Sub`）は `core.verify.kernel_v0.lemmas.*` 配下のリーフファイル内の 5 つの `@framework` 補題宣言（`subst_preserves_typing`、`cartesian_closure_for_pi`、`church_rosser_confluence`、`function_extensionality`、`cumulative_universe_inclusion`）を指しています。

:::warning{title="ブートストラップモデル vs 本番ネイティブカーネル"}
`core.verify.kernel_v0` は Verum 側のブートストラップモデルであり、`crates/verum_kernel/` にある**本番ネイティブチェッカとは別個**のものです。`core.verify.kernel_v0.lemmas/` の 5 つの宣言は外部文献（`mathlib4` / `zfc`）を引用する `@framework` 公理であり、独立した機械検証済みの Verum 証明ではありません。`kernel_v0` を実行可能チェッカの独立した健全性証明として扱わないでください。
:::

### 健全性証明（attestation）モジュール（`@kernel_discharge` 公理） {#soundness-attestation-modules-kerneldischarge-axioms}

3 つの特化サブモジュールは、`@framework(...)` 引用と対になった `@kernel_discharge(...)` 公理を宣言しており、証明コーパスや監査サブコマンドがメタ理論的境界およびコンパイラ境界を明示的に参照できるようにします。

| モジュール | 宣言された `@kernel_discharge` 公理 | 範囲と信頼性に関する注記 |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | `ZFC + 2-inacc` 下でのメタ理論的リフレクションタワー境界を記録します（内部の自己無矛盾性を主張するのではなく、ゲーデルの不完全性定理を明示的に認めています） |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | `verum audit --codegen-attestation` が追跡する 6 つのコンパイラパスを反映しています。現在は機械化された Verum シミュレーション証明ではなく、公開されたシミュレーション図式の引用によって仮定されています |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | `core.logic.separation`（`HeapPredicate`、`HoareTriple`、`Capability`）と `crates/verum_kernel/` との間の構造的整合性を証明（attest）します |

---

## 適合性ステータス {#conformance-status}

| サブモジュール | ステータス | 適合性スイートと備考 |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | 検証済みポリシーおよび証明書サブモジュールのアンブレラ再エクスポート |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 レベル、パース、順序数射影、ケイパビリティ述語 |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — ポリシーディスパッチ（`evaluate_attempt`）、結果述語、および `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`、`validate_schema`、メタデータ検索、`has_metadata`、および `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — α/ε 一貫性プロトコルおよび `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — 抽象判定スキーマ、宇宙モデルレベル、規則カテゴリ、定理コーパスインベントリ、および `LemmaStatus` 分類（`judgment`、`model`、`rules`、`theorem`、`theorems`） |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — `CoreTerm` 構文／代入、de Bruijn `Context`、`Derivation`/`DefinitionalEquality`、実行可能型付け規則（`k_var`、`k_univ`、`k_pi_form`、`k_lam_intro`、`k_app_elim`、`k_beta`、`k_eta`、`k_sub`、`k_pos`）、解消補題ヘルパー（`beta`、`cartesian`、`eta`、`sub`、`subst`）、および 10 規則の `soundness_roster()` |
| `core.verify.kernel_self_soundness` | **undocumented** | リフレクションタワーの `@kernel_discharge` 公理 |
| `core.verify.codegen_soundness` | **undocumented** | コード生成パスシミュレーションの `@kernel_discharge` 公理 |
| `core.verify.separation_soundness` | **undocumented** | 分離論理整合性の `@kernel_discharge` 公理 |

## コンパイラ側実装 {#compiler-side-implementation}

これらの宣言を支えるコンパイラの検証パイプラインは次のクレートにあります。

- `crates/verum_smt/` — ソルバ非依存の形式検証ディスパッチ
- `crates/verum_kernel/` — 信頼された証明チェッカおよび証明書検証
- `crates/verum_verification/` — 検証条件生成およびレベル射影
- `crates/verum_compiler/src/phases/verification_phase.rs` — コンパイラパイプライン統合

## 関連項目 {#see-also}

- **[検証 → 段階的検証](/ja/docs/verification/gradual-verification)** — `@verify(...)` レベルがコンパイルをどのように駆動するか。
- **[検証 → 一貫性](/ja/docs/verification/coherence)** — 操作的な α/ε 一貫性セマンティクス。
- **[検証 → 信頼されたカーネル](/ja/docs/verification/trusted-kernel)** — ネイティブ証明チェッカのアーキテクチャ。
- **[検証 → カーネル v0](/ja/docs/verification/kernel-v0)** — ブートストラップ CoC 仕様。
- **[検証 → コード生成証明](/ja/docs/verification/codegen-attestation)** — コンパイラパスシミュレーション証明（attestation）。
- **[検証 → リフレクションタワー](/ja/docs/verification/reflection-tower)** — 述語的リフレクション境界。
- **[標準ライブラリ → proof](/ja/docs/stdlib/proof)** — 証明バンドル、篩リフレクション、契約、タクティク、およびカーネルブリッジ。
- **[標準ライブラリ → logic](/ja/docs/stdlib/logic)** — Kripke 様相論理、線形論理、および分離論理代数。
