---
sidebar_position: 11
title: "Lean 差分チェッカー"
description: "Verum の信頼ベースカーネルと独立した Lean 実行ファイル（`verum_replay_checker`）との間の、証明書ごとの一致ゲート。24個の正規証明書バッテリーを両方で実行し、証明書ごとの判定結果が一致する必要があります。3証明器リプレイが健全性エクスポートのメタ理論的形状を検証するのに対し、このゲートは運用カーネル——すなわち再実装と同一の受理・拒否判定を行うか——を検証します。"
locale: "ja"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "af94458ade3c550b"
slug: "/ja/docs/architecture/differential-lean-checker"
---

# Lean 差分チェッカー {#differential-lean-checker}

> ステータス: 耐負荷 CI ゲート（load-bearing CI gate）。24個の正規証明書バッテリーは、リリースのたびに信頼ベースカーネルおよび Lean の `ReferenceChecker` で実行されます。証明書ごとの判定に不一致があると監査は失敗します。

## 1. このゲートが存在する理由 {#1-why-this-gate-exists}

スキーマ監査は宣言された規則インベントリを検査し、抽象型付け判断をエクスポートします。Lean と Coq はサポートされる規則スキーマをリプレイでき、Isabelle は構造フラグメントを検証し、Agda はインベントリを記録します。[外部証明器による検証](./external-prover-verification.md)

差分チェッカーは、ネイティブチェッカーと Lean 側の実装が同じ証明書を受理するか拒否するかを検証します。

いずれかのカーネルに存在するバグのうち、メタ理論的形状の不一致として表に出ないもの——誤った de Bruijn シフト、見落とされた η ケース、不正な代入、宇宙レベルの算術における 1 ずれ（off-by-one）——は、まさにメタ理論チェッカーでは捕捉できない種類のバグです。これを防ぐための本質的な対策が、**同じ証明書を両方の実装に通して判定結果を比較すること**です。

これが `--differential-lean-checker` です。この設計パターンが検出する代表的なバグクラスについては、[§5](#5-bug-class-this-gate-is-designed-to-catch) を参照してください。

## 2. 2つのカーネル {#2-the-two-kernels}

| カーネル | 実装 |
|----------|------|
| **信頼ベース（Trusted-base）** | de Bruijn `Term` 計算体系上の、カーネルの双方向型チェッカー。判定の権威（verdict authority）を持ちます。 |
| **Lean リファレンス** | 構造的に同一の `Term` ADT 上で構築された Lean 4 による独立した再実装（`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`）。4つの DEFECT 修正（η 完全性、宇宙オーバーフロー保護、WHNF 燃料上限、`claimed_type` が型であることの検証）をすべて反映しています。 |

2つの実装は同じ抽象仕様（`docs/research/proof-tree-formalization.md` の型付け規則。ただしこの文書はいずれのリポジトリにも存在せず、仕様は代わりに `crates/verum_kernel/src/proof_tree.rs` が担っています）に基づいて個別に作成されており、いずれかにバグがある場合にのみ不一致が生じるよう意図されています。

## 3. 24証明書の正規テストバッテリー {#3-the-24-cert-canonical-battery}

このテストバッテリー（カーネルクレート内の `canonical_battery`）は、あらゆる重要なカーネル経路を実行するよう手作業で作成されており、単一の信頼できる情報源（Single Source of Truth）としてカーネルクレート内に配置されています。同じ 24個の証明書がこのゲート（Rust↔Lean 間の言語横断チェック）**および**インプロセス N カーネルゲート（[3カーネル差分検証](./three-kernel-differential.md)）の両方に流れます。バッテリーの編集は 1か所で行うだけで、両方のゲートが新しいカバレッジを自動的に取り込みます。

バッテリーは 4つの直交する軸をカバーします。

### 構造フラグメント（両カーネルが受理すべき部分） {#structural-fragment-the-parts-both-kernels-must-accept}

| 証明書 ID | 項（Term） | 要求型（Claimed type） | 検証目的 |
|-----------|------------|------------------------|----------|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | 最下位宇宙での T-Univ |
| `univ-3-in-4` | `Universe(3)` | `Universe(4)` | 宇宙階層中段での T-Univ |
| `id-at-univ0` | `λ.0` | `Π Universe(0). Universe(0)` | 型 0 における恒等関数 |
| `id-at-univ1` | `λ.0` | `Π Universe(1). Universe(1)` | 型 1 における恒等関数 |
| `polymorphic-id-shape` | `λ. λ. 0` | `Π Universe(0). Π 0. 0` | 多相恒等関数 |
| `pi-form-univ0` | `Π Universe(0). Universe(0)` | `Universe(1)` | T-Pi-Form |
| `app-elim-correct` | `(λ.0) Universe(0)` | `Universe(0)` | 正しい引数を用いた T-App-Elim |
| `nested-binders-deep4` | 4段ネストされた λ | 対応する Π 連鎖 | 深い de Bruijn シフト |
| `const-function` | `λ. λ. 1` | 定数関数型 | 変数シャドウイング |
| `eta-redex-via-app` | `Π U(0).U(0)` における `(λ.0) (λ.0)` | `λ.0` 形状 | η 同値性 |

### 負例ケース（両カーネルが拒否すべきケース） {#negative-cases-both-kernels-must-reject}

| 証明書 ID | 拒否される理由 |
|-----------|----------------|
| `univ-mismatch` | T-Univ 違反: `Universe(0) : Universe(2)`（レベルを 1 段飛ばしている） |
| `app-on-non-function` | 関数でないものへの T-App 適用 |
| `app-elim-domain-mismatch` | 誤った定義域型での T-App-Elim |
| `unbound-var-deep` | Γ の長さを超えた de Bruijn インデックス |
| `claimed-not-a-type` | `claimed_type` 自体が宇宙カインドを持たない |

### 境界固定証明書（リグレッションバッテリー） {#boundary-pin-certs-regression-battery}

| 証明書 ID | 固定する対象 |
|-----------|--------------|
| `defect-1-mirror` | 依存余域（dependent codomain）における代入捕獲 |
| `defect-2-univ-max-overflows` | `u32::MAX` における宇宙オーバーフロー |
| `defect-2-univ-max-minus-one-ok` | 階層最上部境界: `MAX-1 : MAX` の受理 |
| `defect-3-mirror` | 束縛変数型のカインド検査なしの Pi 導入 |
| `defect-4-claimed-is-value` | `claimed_type` の検証: それ自体が型でなければならない |
| `defect-4-claimed-is-pi-of-value` | `claimed_type` の検証（ネストされたケース） |

### 多相・相互インスタンス化シェイプ {#polymorphic-cross-instantiation-shapes}

| 証明書 ID | 検証目的 |
|-----------|----------|
| `polymorphic-id-applied` | `Universe(0)` でインスタンス化された恒等関数 |
| `polymorphic-id-instantiated-at-univ1` | `Universe(1)` でインスタンス化された恒等関数 |
| `nested-app-pipeline` | 構造フラグメントを通じた 3段ネストされた App |

合計 24証明書です。このバッテリーはリグレッションに対して閉じており、カーネルに対する新たな欠陥が見つかるたびに `defect-N-mirror` 証明書が追加されます。

## 4. プロトコル {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  load_differential_battery()     │
        │  → 24個の BatteryCert 構造体      │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌──────────────────┐             ┌────────────────────┐
  │ 信頼ベースカーネル │             │ バッテリーをシリアライズ │
  │                  │             │ → JSON ファイル      │
  │ Certificate::    │             └─────────┬──────────┘
  │ verify(cert)     │                       │
  │ 各証明書を実行     │                       ▼
  │                  │             ┌────────────────────┐
  │ → Vec<Verdict>   │             │ lake build         │
  └────────┬─────────┘             │ verum_replay_      │
           │                       │ checker (Lean exe) │
           │                       └─────────┬──────────┘
           │                                 │
           │                                 ▼
           │                       ┌────────────────────┐
           │                       │ Lean 実行ファイルを実行│
           │                       │   バイナリパス:      │
           │                       │   .lake/build/     │
           │                       │   bin/verum_       │
           │                       │   replay_checker   │
           │                       │ → JSON 判定結果    │
           │                       └─────────┬──────────┘
           │                                 │
           └─────────────────┬───────────────┘
                             ▼
                  ┌──────────────────────┐
                  │ クロスチェック        │
                  │ 証明書ごとの ok       │
                  │ フィールドの一致確認   │
                  └──────────┬───────────┘
                             │
                             ▼
                ┌──────────────────────────┐
                │ Total: 24, Agreements:   │
                │ 24, Disagreements: 0     │
                └──────────────────────────┘
```

Lean 実行ファイル（`verum_replay_checker`）は `verification/external/lean/lakefile.toml` で定義された Lake ターゲットです。Rust の監査ハーネスは必要に応じてこれをビルドし（初回ビルド後はキャッシュされます）、バッテリー JSON のパスを `argv[0]` として渡して起動します。出力は標準出力から読み取られてパースされ、Rust 側の判定結果と相互比較されます。

判定結果は `ok : Bool` フィールドのみで比較されます。エラータグは診断読み取り用に保存されますが、実装間での一致は**要求されません**（異なるエラーカテゴリは実装上の選択であり、正当性の主張ではないためです）。

## 5. このゲートが検出する設計上のバグクラス {#5-bug-class-this-gate-is-designed-to-catch}

差分パターンは、構造的に異なる 2つのカーネルが同じ入力に対して異なる結果を出したときに初めて可視化されるアルゴリズム上の乖離を捕捉します。リグレッションバッテリーの代表的な事例が、宇宙階層最上部の境界です。カーネルの証明書検証器が `claimed_type` のカインドを推論する際、`Universe(u32::MAX)` はその後継（successor）で `UniverseOverflow` を引き起こします——たとえ `claimed_type` 自体が宇宙階層の最上部における有効な型であってもです。Lean の `Nat` は非有界であるため、素朴な Lean 実装は証明書を受理する一方で、信頼ベースカーネルは誤って拒否してしまいます。

Verum の解決策は次のとおりです。証明書検証は、カインド検査ステップからの `UniverseOverflow` を「`claimed_type` は宇宙階層の最上部に位置するが、依然として型である」と扱います。続く推論結果と要求結果との定義的同値性検査（definitional-equality check）が、下流での真の型不一致を捕捉します。この境界証明書（`defect-2-univ-max-minus-one-ok`）は、リグレッションバッテリーに恒久的に組み込まれています。

## 一般トレース証明書 {#general-trace-certificates}

ポータブルチェッカーは、完全な一階データ型宣言、所有コンストラクタ、依存コンストラクタフィールド、添字付き族（indexed families）、依存帰納法、および検査済みローカル定義をサポートしています。添字の定義域は依存テレスコープ（dependent telescope）を形成し、コンストラクタ結果の添字と再帰フィールドの添字はそれに対して検査される必要があります。`verification/certificates/check_indexed_induction.py` は一般的な添字付きベクタ長の定理をリプレイし、変更された添字や帰納法証拠を拒否します。独立した Lean リファレンスチェッカーは同じシリアライズ済み証明書を消費し、定理名やメタデータから証明規則を選択することはありません。

`verification/certificates/generate_conservative_refinement.py` は、有限実行と観測保存（observation preservation）に関する閉じた一般証明を構築します。これらは状態型・アクション型、遷移関数、状態依存アクションリフティング、および射影にわたって量化します。実行されるすべての許容アクションにおいてステップ可換性（step commutation）が必要です。結論は、訪問状態と、区別された継続（continue）・停止（stop）・拒否（refuse）の各結果（終了ペイロードおよび拒否ペイロードを含む）を保存します。観測保存にはさらに、各点での観測可換性（pointwise observation commutation）が必要です。

Verum リポジトリのルートから受け入れチェックを実行するには、次のようにします。

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

ランナーは実際の有界ネイティブプロセスと独立した Lean リプレイを使用します。負例コントロールは、元の形式的な主張を保ったまま、継続状態、結果分類、ペイロード、再帰的許容性、および観測証拠を改変します。拒否は証明チェックに到達しなければならず、デコードエラーやリソース予算の枯渇は成功した負例コントロールとはみなされません。

これらの証明は条件付きの実行法則です。学習・探索・選択の品質、初期リフト状態の普遍的な利用可能性、あるいは特定のランタイムにおける遷移・配送の前提条件の実装を確立するものではありません。また、独立したリファレンスチェッカーとの一致は、Rust チェッカーの実装の正当性を証明するものでもありません。

## 6. ローカルでの実行 {#6-running-locally}

コマンドは Verum リポジトリのルートから実行してください。`verification/external/lean/lean-toolchain` が正確な Lean バージョンを選択するため、2つ目のバージョンを維持するのではなく、ローカルチェックと CI の両方でその固定バージョンを使用してください。

```bash
# デフォルト — 信頼ベースカーネル + Lean 実行ファイルを実行し、証明書ごとの判定結果を報告する
verum audit --differential-lean-checker

# 機械可読用の JSON 出力。バッテリーと Rust 判定結果は
# target/audit-reports/differential-lean/battery.json に保存され、
# Lean 判定結果と最終判定は標準出力に出力される
verum audit --differential-lean-checker --format json
```

前提条件:
- elan 経由の Lean 4: <https://leanprover.github.io/get_started/>
- Lake のビルドステップはインクリメンタルです（初回実行は約30秒、2回目以降は約1秒）。

## 7. CI への組み込み {#7-wiring-in-ci}

このゲートは `verum audit --bundle`（包括監査）の一部です。3証明器リプレイと並べて GitHub Actions マトリクスに追加してください。

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake（両方のゲートで必要）
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

CI 失敗時の挙動: いずれかの証明書で不一致が生じると、ハーネスは非ゼロ終了コードで終了し、不一致となった証明書 ID と両方の判定結果を出力します。デバッグ時の調査パターンは次のとおりです。

1. バッテリー JSON から該当証明書の `term` と `claimed_type` を読み取ります。
2. 両方の実装をステップ実行します（カーネル側は `cargo test -p verum_kernel proof_checker -- --nocapture`、Lean 側は `ReferenceChecker.lean` 上での `lake env lean` REPL）。
3. `docs/research/proof-tree-formalization.md` の型付け規則に照らして*誤った*判定を出している方のカーネルにバグがあります。

## 8. 保守 {#8-maintenance}

バッテリーに**新しい証明書を追加する**場合:

1. `load_differential_battery()` に `BatteryCert` を追記します。将来のリグレッション参考文献として参照できるよう、安定した ID を使用してください。
2. `verum audit --differential-lean-checker` を実行します。新しい証明書は、マージ前に 24+1 の満場一致に達する必要があります。

**カーネルの不一致を発見した**（すなわちゲートが失敗した）場合:

1. 失敗する最小形状を捉えた `defect-N-mirror` 証明書をバッテリーに追加します。
2. カーネルを修正し、監査台帳（`docs/architecture/verum-kernel-audit-2026.md`）に欠陥を記録します。
3. 該当証明書が満場一致に切り替わることを確認します。

## 9. 相互参照 {#9-cross-references}

- 生成される規則スキーマの適用範囲と前提については、[外部証明器による検証](./external-prover-verification.md) で説明されています。
- [信頼カーネル](./trusted-kernel.md) — このゲートがセカンドオピニオンの1層として機能する対象である TCB（Trusted Computing Base）。
- [`verum audit` CLI サーフェス](../tooling/cli.md#kernel-soundness-band-13-gates) — 監査フラグの全一覧表。
