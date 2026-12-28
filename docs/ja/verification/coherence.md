---
title: "運用上のコヒーレンス（VVA-6 標準ライブラリ・サーフェス）"
sidebar_position: 20
description: "α-cert / ε-cert の運用上のコヒーレンスに向けた標準ライブラリキャリア、3 値の決定可能性判定、および検証レベル。"
locale: "ja"
canonicalId: "verification/coherence"
canonicalSha256: "907b665d379d99b5"
slug: "/ja/docs/verification/coherence"
---

# 運用上のコヒーレンス（VVA-6 標準ライブラリ・サーフェス） {#operational-coherence-vva-6-stdlib-surface}

VVA Part B の **VVA-6** 章では、α-証明書（α-cert）と ε-証明書（ε-cert）を関連付ける運用上のコヒーレンス規律（MSFS §10 および Diakrisis 18.T₁ / 18.T₂ / 18.T₃ における AC/OC 双対性）が規定されています。完全なカーネルレベルの決定規則は未実装のままですが、標準ライブラリはユーザーコードと監査ウォーカーの双方が利用する型付きキャリアプロトコル、ラウンドトリップ証人表現、3 値の決定可能性判定、および検証レベルサーフェスを提供しています。

## クイックスタート {#quick-start}

`@verify(formal)` の下で複数節の事後条件（`result >= a`、`result >= b`、`result >= 0`）を証明し、同じ契約が検証戦略間で一貫して解消されることを確認します:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## 検証ラダー上のコヒーレント戦略 {#coherent-strategies-on-the-verification-ladder}

3 つの運用コヒーレンス戦略は、コンパイラの AST（`verum_ast::attr::VerificationMode`）と標準ライブラリ（`core.verify.level.VerificationLevel`）で共有されています。

| 戦略 | ν | 振る舞い |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + 記号的 ε-主張。多項式時間。CI バジェット ≤ 60 秒 |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + 実行時 ε-モニター。トレース境界付き。≤ 5 分 |
| `@verify(coherent)` | ω·2+5 | α/ε 双方向チェック（厳密）。単一指数時間。≤ 30 分 |

`core.verify.level.VerificationLevel` は 12 個のバリアント（`Runtime`、`Static`、`Fast`、`Formal`、`Proof`、`Thorough`、`Reliable`、`Certified`、`CoherentStatic`、`CoherentRuntime`、`Coherent`、`Synthesize`）を公開しており、コンパイラ AST の `verum_ast::attr::VerificationMode` は 14 個のバリアント（同じ 12 個に加えて `@verify(complexity_typed)` 用の `ComplexityTyped` および `@verify(assume)` 用の `Assume`）を定義しています。

述語 `requires_coherence_checker(level)` は、`level` が 3 つの Coherent バリアントのいずれかである場合にのみ `true` を返します。これにより、検証ディスパッチは運用コヒーレンスの証明義務を標準の SMT ポートフォリオから区別できます。

## `core/verify/coherence.vr` — 標準ライブラリ・サーフェス {#core-verify-coherence-vr-stdlib-surface}

`core.verify.coherence` モジュールは、ラウンドトリップ証人、判定分類器、双方向キャリアプロトコル、ヘルパー射影、および恒等参照インスタンスをエクスポートします。

```verum
mount core.verify.coherence;

// Diakrisis 108.T ラウンドトリップ恒等性
// α → ε(α) → α(ε(α)) ≃ α および双対 ε → α(ε) → ε(α(ε)) ≃ ε の構成的証人。
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// α-cert ⟺ ε-cert 対応のための 3 値分類器。
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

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

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` は `PartialEq`、`Eq`、`Display`、および `Debug` も実装しています。

### `RoundTripWitness` バリアント {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — α-cert と ε-cert が構成上一致する場合（たとえば自動誘導された `epsilon(α)` 具現化）の自明な構成的恒等証人。
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — ラウンドトリップ同値性を確立する分節化（articulation）タグと具現化（enactment）タグのペアを保持する明示的証人。

### `CoherenceVerdict` バリアント {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — 有限公理化された定理。Diakrisis 18.T₂ に従い、α/ε の双方が単一指数時間で停止します。本番利用可能なコヒーレンス行に期待される判定です。
* **`CoherenceVerdict.SemiDecidable { bound }`** — 一様な停止境界を持たない半決定手続きが存在する状態（例：Lurie HTT や Schreiber DCCT のように到達不可能基数にまたがるフレームワークの公理化）。`bound` は半決定手続きの形状を説明する引用テキストを保持します。
* **`CoherenceVerdict.Undecidable { reason }`** — 一般には α-cert / ε-cert 対応が決定不能である状態（例：ゲージ同値性チェックが co-RE となる分類スタック認識の MSFS 定理）。

`coherence_verdict_is_decidable` は `CoherenceVerdict.Decidable` の場合にのみ `true` を返します。`coherence_verdict_tag` は構造化監査出力向けに `"Decidable"`、`"SemiDecidable"`、または `"Undecidable"` をレンダリングします。

### `CoherenceCert` アクセサ {#coherencecert-accessors}

各アクセサは証明書を借用し、その分節化（articulation）および具現化（enactment）への参照はその借用に紐づいたままとなります。具象証明書と借用された `dyn CoherenceCert` 値のいずれも分類をサポートします。実装では `round_trip_witness`、`is_round_trip_id`、および `verdict` を純粋（pure）に保つ必要があります。

`verify_alpha_epsilon_correspondence` は証明書が宣言した判定を返し、`cert_is_production_ready` はラウンドトリップ証人の存在（`is_round_trip_id()`）と `CoherenceVerdict.Decidable` 判定の双方を要求します。

| アクセサ | 戻り値 | 証明対象 |
|---|---|---|
| `theorem_identifier()` | `Text` | 証明済み定理の安定識別子（監査ウォーカーが相互参照に使用） |
| `articulation_witness()` | `&Articulation` | AC 側の α-cert 射影（フレームワーク + 引用） |
| `enactment_witness()` | `&Enactment` | DC 側の ε-cert 射影（推論された α + ε） |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | `α(ε(α)) ≃ α` および `ε(α(ε)) ≃ ε` の構成的証人。ラウンドトリップ証人が確立されていない場合は `Maybe.None` |
| `is_round_trip_id()` | `Bool` | 導出クエリ：`round_trip_witness()` が `Maybe.Some(_)` のときのみ `true` |
| `verdict()` | `CoherenceVerdict` | 3 値の決定可能性分類 |

## 具象リファレンスインスタンス {#concrete-reference-instance}

`IdentityCoherenceCert` は、自明にコヒーレントな恒等ケース — すなわち α-cert と ε-cert が一致する定理（例：VVA §11.3 に従い ε が自動誘導された `epsilon(α)` であり、`α(epsilon(α)) = α` が Diakrisis 108.T の自動誘導ラウンドトリップとなる定理）向けのドロップイン・インスタンスです。

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` は、`round_trip_witness()` から `Maybe.Some(RoundTripWitness.Identity)`、`is_round_trip_id()` から `true`、`verdict()` から `CoherenceVerdict.Decidable` を返します。

## 監査ウォーカーとカーネル規則の境界 {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent`（および `--format json`）は、プロジェクト宣言をスキャンして `@verify(coherent)`、`@verify(coherent_static)`、および `@verify(coherent_runtime)` アノテーションを探索します。カーネルレベルの双方向対応規則が未実装である間、監査ウォーカーは一致する各宣言を `"status": "Pending"` として一覧表示します。

```bash
verum audit --coherent
verum audit --coherent --format json
```

現在ユーザーコードは `core.verify.coherence` を通じて具象の `CoherenceCert` インスタンスを構築でき、`verify_alpha_epsilon_correspondence` はカーネルによって再チェックされる対応検査が接続するための安定した呼び出しシグネチャを提供します。

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` は 12 個の検証戦略すべてを単調な ν-順序数順で公開しています。

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

`core/verify/level.vr` 内のすべての射影ヘルパー（`parse_level`、`to_annotation`、`nu_omega_coeff`、`nu_finite_offset`、`nu_render`、`requires_smt`、`allows_runtime_fallback`、`emits_certificate`、`requires_coherence_checker`、および `is_stricter_than`）が 12 個すべてのバリアントを処理します。

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

`emits_certificate` では次のようになります。

* `VerificationLevel.Coherent` は `true` を返します（`CoherenceCert` 双方向証人を出力）。
* `VerificationLevel.CoherentStatic` と `VerificationLevel.CoherentRuntime` は `false` を返します（記号的 SMT 判定または実行時トレース境界付き監視のみ）。

## 関連サーフェス {#related-surfaces}

* **[段階的検証](./gradual-verification.md)** — Coherent バリアントを含む完全な検証戦略ラダー。
* **[監査プロトコル](../architecture-types/audit-protocol.md)** — `verum audit --coherent` を含む `verum audit` ゲートのカタログ。
* **[AC/OC 双対層](./actic-dual.md)** — 双方向証人の基盤となる `core.action.*` の Articulation / Enactment キャリア。
* **[MSFS 座標](./msfs-coord.md)** — Coherent 検証レベルを持つ定理に対する `(Framework, ν, τ)` 射影。
