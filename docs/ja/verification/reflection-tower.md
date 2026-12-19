---
sidebar_position: 9
title: "リフレクションタワー — 構造診断"
description: "宣言された宇宙フットプリントと有限リフレクションサンプルを検査し、検査済みの数学的証明と取り違えないようにします。"
slug: "/ja/docs/verification/reflection-tower"
locale: "ja"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# リフレクションタワー {#reflection-tower}

`verum audit --reflection-tower` は、宣言された規則のフットプリントと有限リフレクションサンプルを検査します。整合性、メタ分類の安定化、基数境界、あるいは空の絶対層（absolute stratum）の証明をリプレイするものではありません。観測されたすべての構造条件が成り立つ場合であっても、その証明ステータスは `structural_only` になります。

この区別がレポートの使い方を決めます。メタデータやサンプリングされた計算のドリフトを検出することはできますが、有限の添字集合から普遍定理を確立したり、出典参照を証明に変えたり、ゲーデルの不完全性定理を回避したりすることはできません。

## 各ステージが記述する内容 {#what-the-stages-describe}

レポートにはリフレクションモデルから次の 4 つの名前付きステージが保持されます。

| コンストラクタ | 検査対象データ | 確立されない事項 |
|---|---|---|
| `Base` | 宣言された規則ごとの公理と到達不能基数のフットプリント。 | その規則がそれらの仮定から導出可能であること。 |
| `StableUnderUniverseAscent` | 選択された宇宙添字におけるサンプリングされた証人フラグ。 | すべての添字における安定化、または基礎となる理論の等価性。 |
| `BoundedByOneInaccessible` | 宣言された基数添字と設定された上限との比較。 | リフレクションタワー全体に対する相対無矛盾性定理。 |
| `AbsoluteBoundaryEmpty` | モデルの記録された境界条件と出典参照。 | 元の言明を満たす数学的対象が存在しないこと。 |

`ConstructiveMetaStabilisationWitness` のような名前や `discharge` を含むレガシーフィールドは、モデルの API に属するものです。それらの真偽値は観測結果であり、モデルが名指す命題の住人（inhabitant）ではありません。権威ある証明ステータスはこれらに明示的に付随します。

## 診断の実行 {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

このコマンドは `target/audit-reports/reflection-tower.json` を書き出します。レポートには未検証の証明義務が含まれるため、非ゼロで終了します。肯定的な構造観測があったとしても、その証明ゲートを通過させることはできません。

レポートは `schema_version: 4` を使用し、以下のフィールドを分離しています。

| フィールド | 意味 |
|---|---|
| `proof_status` | `structural_only`: この監査では数学的証明は一切リプレイされていない。 |
| `load_bearing` | `false`: 構造診断は述べられた証明義務を解消しない。 |
| `structurally_consistent` | 検査された構造条件が整合しているかどうか。 |
| `structurally_positive_stage_count` | 肯定的な診断を持つステージの数。 |
| `structurally_positive_sample_count` | 肯定的な診断を持つサンプル添字の数。 |
| `discharged_stage_count` | ゼロ。肯定ステージ数の別名ではない。 |
| `constructive_discharged_count` | ゼロ。肯定サンプル数の別名ではない。 |
| `base_footprint.declared_footprint_within_ceiling` | 宣言されたフットプリントが設定された上限内に収まっているかどうか。 |

`stages` の各エントリには `diagnostic_holds`、`proof_status: "structural_only"`、および `discharges: false` が含まれます。レガシーの `constructive_discharges_at_sampled_indices` 配列内のエントリも同様の分離を備えています。文献参照とソースパスは意図された数学を特定しますが、その翻訳や証明を認証するものではありません。

## 信頼境界 {#trust-boundary}

`VerificationVerdict::StructuralOnly` は、集約処理が肯定的な診断を証明として扱ってしまうのを防ぎます。他の何らかの言明に対して受理された証明書があっても、残りのこれらの義務を解消することはできません。

数学的主張の 1 つを確立するには、その正確な形式的言明、すべての仮定、およびその言明に対して検査された証明項を提供してください。ネイティブ証明ルートは `verum_proof` 内の代入および正規化チェッカーを使用して判断をリプレイします。ソースレベルの認証には、選択されたソース宣言の忠実なエラボレーションも必要です。どちらのルートも、リフレクションモデルのフラグから外部定理を導出することはありません。

実装は `crates/verum_kernel/src/reflection_tower.rs` にあり、CLI のシリアライズおよび終了動作は `crates/verum_cli/src/commands/audit.rs` にあります。

## 関連ドキュメント {#related-documentation}

- [証明の誠実性監査](./proof-honesty.md): 証明本体の形状と証拠の一覧。
- [証明のエクスポート](./proof-export.md): ソースとの対応関係と証明書の境界。
- [カーネルモジュールマップ](./kernel-module-map.md): 各種検証および監査サーフェス。
- [監査プロトコル](../architecture-types/audit-protocol.md): ゲートごとのレポートの解釈。
