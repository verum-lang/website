---
sidebar_position: 8
title: 差分カーネル検証
description: 直接検査および NbE による証明検査、マニフェストに基づくポリシーラッパー、ならびに実装間検証の適用範囲。
slug: "/ja/docs/verification/two-kernel-architecture"
locale: "ja"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# 差分カーネル検証 {#differential-kernel-verification}

Verum のレジストリは、同一の証明書に対して複数の検証機構を実行します。直接チェッカーと NbE チェッカーは異なるアルゴリズムを使用します。`kernel_v0` スロットは、直接チェッカーを追加のマニフェスト検査およびメタ理論ポリシー検査でラップします。この区別によって、比較がどの種類の共通欠陥を検出できるかが決まります。

## クイックスタート {#quick-start}

Verum の代入チェッカーと NbE チェッカーの双方が同一に検証する、閉じた算術恒等式を検証してみましょう。

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. なぜ複数のカーネルを用いるのか {#1-why-multiple-kernels}

独立した実装同士では、代入、変換（conversion）、型付け、または宇宙レベルの処理における欠陥が原因で結果が食い違うことがあります。妥当な証明書と不正な証明書の双方でそれらを比較することで、そのような不一致を再現可能にできます。一致したとしても、仕様上の共通エラー、共有ヘルパーのバグ、または未検証のケースを排除できるわけではありません。

比較の単位はサポートされたフラグメント内の証明書であり、より広範な `verum_kernel` クレートが表現するすべての機能ではありません。結果は、参加した実装と、選択された制限の下で検査が完了したかどうかを特定する必要があります。

## 2. 信頼ベースカーネル — アルゴリズム A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` は、依存関数、依存対、宇宙レベル式、および実装された輸送除去規則（transport eliminator）を備えた同一性型を持つ de Bruijn `Term` 言語を検査します。これは明示的なシフト／代入と変換検査を実行します。

閉じた `Certificate` には項とその主張された型が含まれます。`Certificate::verify` は、空のコンテキストにおいて主張された型と項を検査します。任意の SMT、篩型、キュービカル（cubical）、およびフレームワーク公理ノードは、この言語の一部ではありません。[規則リファレンス](./trusted-kernel.md)を参照してください。

## 3. NbE カーネル — アルゴリズム B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` は、評価による正規化（Normalisation by Evaluation: NbE）を用いて同じ項言語を検査します。項は値（value）およびクロージャへと評価され、クォート（quotation）が比較のために正規形を再構成します。

評価アルゴリズムと束縛子（binder）の扱い方は、直接チェッカーとは異なります。両実装は構文、レベル表現、およびレベル用ヘルパーを含むエラー型を共有しています。そのため、共有された宇宙レベル正規化の欠陥は双方に影響を及ぼす可能性があります。「異なるアルゴリズム」であることは有用な工学的特性ですが、完全な実装独立性の主張ではありません。

## 4. kernel_v0 マニフェスト検証器 — アルゴリズム C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` は次の操作を実行します：

1. 直接チェッカーである `Certificate::verify` を呼び出します。
2. ブートストラップマニフェストの解除ステータス（discharge-status）ポリシーを検査します。
3. 宣言されたメタ理論要件を設定された上限に対して検査します。
4. 対応する厳格組み込み（strict-intrinsic）ディスパッチ結果を検査します。

このラッパーはマニフェストやポリシーの乖離（drift）を検出できます。最初のステップとすでに共有されている誤った項判定を独立に反駁することはできません。また、Verum 言語のブートストラップコーパスを別の証明チェッカーとしてコンパイルおよび実行するわけでもありません。「アルゴリズム C」というラベルはレジストリスロットを指す名称であり、変換の第 3 の独立した実装ではありません。

その権限の所在は
[`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs)
で確認できます。

## 5. 差分ゲート {#5-the-differential-gate}

意図したバイナリを選択した状態で Verum チェックアウトから実行します：

```bash
verum audit --differential-kernel --format json
```

この監査は `verum_kernel::canonical_battery` の正規バッテリーを使用します。レジストリは、全会一致の受理、全会一致の拒否、または参加チェッカーの診断情報を含む不一致を報告します。バッテリーには期待される拒否ケースが含まれています：すべての入力を受理することは成功した監査ではなく欠陥です。

`verum check-proof file.vproof` は直接チェッカーを使用します。暗黙的にレジストリ全体を実行することはありません。複数の検査を必要とするコンシューマは、選択した比較プロファイルを明示的に呼び出し、その結果を保持する必要があります。

あるチェッカーからのエラーは、未サポートの入力、リソース制限、またはポリシー制約を反映している場合があります。別のチェッカーが不正な定理を受理したと主張する前に、具体的な結果を調査してください。不正形式の証明書と偽の数学的命題もまた異なる主張です。

## 6. ミューテーションファズ層 {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

ミューテーション監査はシード証明書への変更を探索し、一致に対する反例を保持します。カバレッジはシードコーパス、ミューテーション操作、およびバジェットに依存します。最小化された不一致は有用なリグレッション証拠となりますが、不一致がないことは計算体系やその実装の網羅的な検証にはなりません。

言語間比較については次を実行します：

```bash
verum audit --differential-lean-checker --format json
```

これは Lean で記述された実行可能な Verum リファレンスチェッカーを実行します。これは Lean 内でチェッカーの健全性を証明することとは異なり、また各 Verum 証明を Lean 自身の型理論における導出としてエクスポートすることとも異なります。[Lean 比較プロトコル](../architecture/differential-lean-checker.md)を参照してください。

## 7. 活性ピン — 監査自体の検査 {#7-liveness-pin-the-audit-s-own-check}

意図的に常に受理するチェッカーは有用なテストダブルです：拒否されるべきコントロール上で不一致を起こさなければなりません。これにより、ハーネスが実際の結果を比較していることが確認されます。さらに、肯定コントロールは、壊れた常に拒否する実装が成功したかのように見えるのを防ぎます。

これらのコントロールは本番の権限から分離しておいてください。テストダブルは監査を検証するために用いることはできますが、定理を認可する投票に寄与させてはなりません。

## 8. 実務上の意義 {#8-why-this-matters-in-practice}

理論管理システムにとって、比較レシートはアーティファクト、それを検査した機構、その結果、および任意の不一致を識別します。これにより、精密なリグレッションレポートとチェッカー更新後の再検査が可能になります。[Noesis プロファイル](./knowledge-systems.md)は、この証拠を基礎的仮定や翻訳の主張から分離して保持します。

この手法には前例があります。Lean 自身のドキュメントでも独立したチェッカー実装が説明されています。Verum の貢献は、他のシステムに独立検査が欠けているという主張ではなく、実装されたカバレッジと実用的な統合によって評価されるべきです。[Lean のカーネルドキュメント](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/)。

## 9. 信頼の委譲 {#9-the-trust-delegation}

受理された各証明書は、選択されたチェッカーの正当性、デコーダ、および実行環境に引き続き条件付けられます。アルゴリズムを比較することで、一部の実装ミスへの露出は低減します。しかし、共有コード、コンパイラ、またはハードウェアへの依存関係を取り除くことはなく、形式的な命題と意図された外部の主張との対応を証明するものでもありません。

マニフェストのエントリやフレームワークの引用は追加の仮定を文書化しますが、欠落している導出の代わりにはなりません。証明検査、仮定インベントリ、およびコンパイル保存の証拠は区別して管理してください。

## 10. セルフホスティング契約 {#10-self-hosting-contract}

セルフホストされたチェッカーには、Verum による実行可能な実装、固定されたブートストラップ／コンパイラ経路、および同じ証明書言語に対する比較テストが必要です。それ自身のコンパイルとメタ理論についても、依然として明示的な信頼の論拠が必要になります。既存のマニフェストラッパーは、Verum で記述された宣言を読み取ることによってそれらの性質を確立するものではありません。

## 11. 相互参照 {#11-cross-references}

- [証明項の規則](./trusted-kernel.md)
- [カーネルの信頼境界](../architecture/trusted-kernel.md)
- [プロセス内差分プロトコル](../architecture/three-kernel-differential.md)
- [外部証明器の証明リプレイ](../architecture/external-prover-verification.md)
- [知識システム検証プロファイル](./knowledge-systems.md)
