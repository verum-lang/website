---
title: "運用上のコヒーレンス（VVA-6 標準ライブラリ・プレビュー）"
sidebar_position: 20
description: "Verum ドキュメント: 運用上のコヒーレンス（VVA-6 標準ライブラリ・プレビュー）。"
locale: "ja"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/ja/docs/verification/coherence"
---

# 運用上のコヒーレンス（VVA-6 標準ライブラリ・プレビュー、M4.E） {#operational-coherence-vva-6-stdlib-preview-m4-e}

VVA Part B の **VVA-6** 章では、α-cert ⟺ ε-cert の対応関係（MSFS §10 および Diakrisis 18.T₁ / 18.T₂ / 18.T₃ における AC/OC 双対性）を決定するカーネル規則が要求されています。完全なカーネル規則はカーネル層でプレプリント待ち（preprint-blocked）となっていますが、**M4.E** では、その規則が着地した際に接続するための標準ライブラリ側のサーフェスを提供します。

## 3 段階の検証ラダー {#three-strategy-verify-ladder}

対応する `@verify(...)` 戦略はすでに Rust 側（`verum_ast::attr::VerificationMode`）に着地しており、今回 Verum 標準ライブラリ（`core/verify/level.vr::VerificationLevel`）にもミラーリングされました。

| 戦略 | ν | 振る舞い |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + 記号的 ε-主張。多項式時間。CI バジェット ≤ 60 秒 |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + 実行時 ε-モニター。トレース境界付き。≤ 5 分 |
| `@verify(coherent)` | ω·2+5 | α/ε 双方向チェック（厳密）。単一指数時間。≤ 30 分 |

M4.E 以前、標準ライブラリの `VerificationLevel` には 9 つの基本戦略しかなく、Coherent の 3 つ組は Rust 側にのみ存在していたため、標準ライブラリと Rust の間に乖離が生じていました。M4.E 以降では、両側が 12 個のバリアント（Runtime / Static / Fast / Formal / Proof / Thorough / Reliable / Certified / **CoherentStatic / CoherentRuntime / Coherent** / Synthesize）で一致しています。

新しい述語 `requires_coherence_checker(level)` は、レベルが 3 つの Coherent バリアントのいずれかである場合にのみ `true` を返します。これは SMT ディスパッチ分岐 `verum_smt::coherence` によって使用され、標準ポートフォリオではなく運用上のコヒーレンスチェッカーへルーティングします。

## `core/verify/coherence.vr` — 標準ライブラリ・サーフェス {#core-verify-coherence-vr-stdlib-surface}

このモジュールは次の要素を提供します。

```verum
mount core.verify.coherence;

// α-cert ⟺ ε-cert 対応のための 3 値分類器。
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### `CoherenceVerdict` バリアント {#coherenceverdict-variants}

* **`Decidable`** — 有限公理化された定理。Diakrisis 18.T₂ に従い、α/ε の双方が単一指数時間で停止します。コーパスの `audit-reports/round-trip.json` が「本番利用可能（ready for production）」な行に期待する判定です。
* **`SemiDecidable { bound }`** — 半決定手続きは存在するが、一様な停止境界がない状態。典型的なケースは、フレームワークの公理化が到達不可能基数にまたがる場合（Lurie HTT、Schreiber DCCT）です。`bound` は半決定手続きの形状を説明する引用テキストです。
* **`Undecidable { reason }`** — 一般には α-cert / ε-cert 対応が決定不能である状態。典型的なケースは、ゲージ同値チェッカーが co-RE となる分類スタック認識の MSFS 定理です。

### `CoherenceCert` アクセサ {#coherencecert-accessors}

各アクセサは証明書を借用します。その分節化（articulation）および具現化（enactment）への参照は、その借用に紐づいたままとなります。具象証明書と借用された `dyn CoherenceCert` のいずれも分類をサポートします。実装では `is_round_trip_id` と `verdict` を純粋（pure）に保つ必要があります。1 つ目の検証関数は証明書が宣言した判定を返します。本番準備完了のチェックでは、ラウンドトリップ恒等性と決定可能な判定の双方が必要です。

| アクセサ | 戻り値 | 証明対象 |
|---|---|---|
| `theorem_identifier()` | `Text` | 証明済み定理の安定識別子（監査ウォーカーが相互参照に使用） |
| `articulation_witness()` | `&Articulation` | AC 側の α-cert 射影（フレームワーク + 引用） |
| `enactment_witness()` | `&Enactment` | DC 側の ε-cert 射影（推論された α + ε） |
| `is_round_trip_id()` | `Bool` | `α(ε(α)) ≃ α` かつ `ε(α(ε)) ≃ ε` のときのみ `true`（Diakrisis 16.T₁₀ + 108.T） |
| `verdict()` | `CoherenceVerdict` | 3 値の決定可能性分類 |

## 具象リファレンスインスタンス {#concrete-reference-instance}

`IdentityCoherenceCert` は、自明にコヒーレントな恒等ケース — すなわち α-cert と ε-cert が同一である定理（例：VVA §11.3 に従い ε が自動誘導された `epsilon(α)` であり、`α(epsilon(α)) = α` が Diakrisis 108.T の自動誘導ラウンドトリップとなる定理）向けのドロップイン・インスタンスです。

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

このインスタンスは常に `is_round_trip_id() == true` および `verdict() == Decidable` を報告します — Diakrisis 18.T₂ により、自動誘導された具現化は有限公理化されているためです。

## アーキテクチャノート — カーネル規則のドッキング {#architectural-note-kernel-rule-docking}

M4.E 以前は、MSFS / Diakrisis コーパス内の対応する `@verify(coherent)` マーカーは `verum audit --coherent` を通じてディスパッチされ、すべての行に対して `Status::Pending` を報告していました — 標準ライブラリのキャリアより先に監査サーフェスが出荷されていたためです。M4.E 以降は以下の状態になっています。

1. キャリアプロトコルが整備されています。
2. ユーザーコードから具象インスタンスを構築できます。
3. カーネル規則が着地した際、監査ウォーカーは決定可能性を適切に分類できるようになります。

VVA-6 の完全なカーネル規則が着地すると（プレプリント依存）、純粋関数 `verify_alpha_epsilon_correspondence` はカーネルによって再チェックされる判断となります。規則導入前は監査ウォーカーがディスパッチ対象とする標準ライブラリ形状のサーフェスであり、規則導入後も同じ関数のまま、すべての呼び出し箇所でカーネル再チェックが行われるようになります。

## `core/verify/level.vr` — 拡張された VerificationLevel {#core-verify-level-vr-extended-verificationlevel}

Verum 標準ライブラリの `VerificationLevel` 列挙型は、M4.E において 9 個から 12 個のバリアントに拡張されました。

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
    | CoherentStatic   // ν = ω·2+3  (M4.E で新規追加)
    | CoherentRuntime  // ν = ω·2+4  (M4.E で新規追加)
    | Coherent         // ν = ω·2+5  (M4.E で新規追加)
    | Synthesize;      // ν ≤ ω·3+1
```

`level.vr` 内のすべての `match` ブロック（`parse_level`、`to_annotation`、`nu_omega_coeff`、`nu_finite_offset`、`emits_certificate`）は網羅性を再検証済みです。新しい述語 `requires_coherence_checker` は、3 つの Coherent バリアントに対して `true` を返します。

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

`emits_certificate` も更新され、`Coherent` は `true`（`CoherenceCert` を出力する）を報告し、`CoherentStatic` / `CoherentRuntime` は `false`（SMT 判定 / トレース境界のみ）を報告するようになりました。

## 関連サーフェス {#related-surfaces}

* **[段階的検証](./gradual-verification.md)** — 9 段階の戦略ラダーの完全なリファレンス（現在 Coherent バリアントにより 12 段階へ拡張）。
* **[`verum audit --coherent`](./actic-dual)** — 運用上のコヒーレンス監査ウォーカー（`CoherenceCert` のコンシューマー）。
* **[AC/OC 双対層](./actic-dual)** — 双方向証人の基盤となる `core.action.*` の Articulation / Enactment キャリア。
* **[MSFS 座標](./msfs-coord)** — Coherent 検証レベルを持つ定理に対する `(Framework, ν, τ)` 射影。
