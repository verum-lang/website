---
sidebar_position: 11
title: "コード生成アテステーション — CompCert スタイルの検証済みコンパイル"
description: "6 つのコード生成パスに対するパス単位のカーネル解決アテステーション。Discharged、DischargedByFramework、AdmittedWithIou、および NotYetAttested の各ステータスを追跡します。"
slug: "/ja/docs/verification/codegen-attestation"
locale: "ja"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# コード生成アテステーション — CompCert スタイルの検証済みコンパイル {#codegen-attestation-compcert-style-verified-compilation}

`theorem T` の証明が健全であると言えるのは、実行バイナリを生成した*コンパイラ*が健全である範囲に限られます。Verum の検証パイプラインは証明を `verum_kernel` に通し、コード生成パイプライン（VBC → LLVM → マシンコード）はそれらを 6 つの正規パスに通します。**コード生成アテステーション（Codegen attestation）** は、各パスの意味保存不変条件がカーネルで解決（kernel-discharged）されているか、公開された IOU 付きで承認されているか、あるいは未アテスト（`NotYetAttested`）かを*パス単位で*追跡する監査サーフェスです。

この規律は、各コンパイラフェーズが観測可能振る舞いを保存することを証明するパス単位の*シミュレーション定理*を備えた **CompCert**（Leroy 2009）に倣っています。`verum_kernel::codegen_attestation` にある Verum のアテステーションマニフェストは、各パスの不変条件、証明義務、および解決ステータスを記録しており、パスごとに承認済み IOU から引用フレームワーク証明やカーネル解決済み証明へと個別に昇格できるようになっています。

このページでは、6 つのパス識別子、4 つのアテステーションステータス、`PassAttestation` レコードと JSON スキーマ、および監査ゲートについて説明します。

## クイックスタート {#quick-start}

Verum の正規コード生成パス全体で記録されるパス単位のアテステーションステータスをモデル化します：

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. 6 つの正規コード生成パス {#1-the-six-canonical-codegen-passes}

Verum の AOT コード生成パイプラインは、6 つの正規パスを順に通過します：

```text
   VBC バイトコード
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  汎用レジスタ割り当て不変条件
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  線形スキャン割り当て器
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  LLVM IR 最終形状
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  LLVM ブラックボックス境界
   └──────────────────────────┘
        ↓
   ネイティブバイナリ
```

`CodegenPassId` の各エントリには、そのパスが観測可能振る舞いを保存することを主張する*シミュレーション不変条件*が紐付けられており、`kernel_<pass_tag>_preserves_semantics` という名前のカーネル解決組み込み関数および `core/verify/codegen_soundness/<pass_tag>.vr` 配下の引用モジュールと対になっています。

| パス | タグ | 実装 | カーネル組み込み関数 |
|---|---|---|---|
| VBC ローワリング | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA 構築 | `ssa_construction` | LLVM `mem2reg`（委譲） | `kernel_ssa_construction_preserves_semantics` |
| レジスタ割り当て | `register_allocation` | 汎用不変条件 | `kernel_register_allocation_preserves_semantics` |
| 線形スキャンレジスタ割り当て | `linear_scan_regalloc` | デフォルトの割り当て器 | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR 出力 | `llvm_emission` | AOT パイプラインの末尾 | `kernel_llvm_emission_preserves_semantics` |
| マシンコード出力 | `machine_code_emission` | LLVM バックエンド（ブラックボックス） | `kernel_machine_code_emission_preserves_semantics` |

`MachineCodeEmission` 境界は*信頼の遷移点（trust transition）*です — これ以降の処理は Verum の TCB 外である LLVM の内部で行われます。したがってこのパスにおけるアテステーションは、内部解決の証明ではなく、*境界マーカー*（ペイロードは「この時点で LLVM を信頼する」ことを示す）となります。

## 2. 4 つのアテステーションステータス {#2-the-four-attestation-statuses}

`AttestationStatus` は、kernel_v0 マニフェストと共有される正規の [`DischargeStatus`](./trusted-kernel.md) 列挙型の型エイリアスです。健全性解決を追跡するすべての Verum マニフェストにわたって単一の真実の情報源となっています。

`DischargeStatus` には 4 つのコンストラクタがあります：

| ステータス | ペイロード | 意味 |
|---|---|---|
| `Discharged` | — | カーネルによって内部的に証明済み。 |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — 例: `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`、`framework = "mathlib4"`、`citation = "Mathlib.Computability.Lambda.ChurchRosser"`。 | 登録済みの上流フレームワークによって解決済み。 |
| `AdmittedWithIou` | `{ iou }` — 名前付きだが未解決の証明義務の識別子。 | 明示的に承認されたギャップ；監査クリーンではない。 |
| `NotYetAttested` | — | アテステーション記録なし；コードレビューのみで信頼。 |

| ステータス | 監査クリーン | 意味 |
|--------|:-----------:|---------|
| `Discharged` | はい | パスが*カーネル解決済み*のシミュレーション証明を保持しています。関連する証明義務は機械化され、信頼基盤を通じて再検証されています。 |
| `DischargedByFramework` | はい | パスの IOU は、登録済みフレームワーク（CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy）における検証済みの上流証明によって**解決済み**です。引用の 3 つ組 `(lemma_path, framework, citation)` により、査読者が独立に検証できる具体的な上流成果物が固定されます。**L4 許容可能。** |
| `AdmittedWithIou { iou }` | いいえ | パスは*名前付きだが未解決の*構造的特性 IOU 付きで承認されています。`iou` ペイロードは欠落している補題を明示しており、ギャップを明示するものの、固定された上流引用またはカーネル証明がないため L4 許容可能ではありません。 |
| `NotYetAttested` | いいえ | パスにはアテステーションが*ありません* — コードレビューのみで信頼されています。 |

### 2.1 解決ライフサイクル {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (証明なし)          (名前付きだが        (引用された上流証明        (証明済み、
                       未解決の IOU)        により解決済み)            カーネル検証済み)
   コードレビュー      欠落補題を伴う       L4 許容可能な              負荷を担う
   による信頼          誠実なギャップ        信頼委譲                   CompCert 同等性
```

各遷移により信頼拡張サーフェスが 1 レベルずつ縮小します。`is_audit_clean()` 述語は右端の 2 つの状態に対して true を返し、どちらも監査ゲートの *clean* 判定において L4 許容可能です。

`verum_kernel::codegen_attestation::manifest()` の各パスは、具体的な文献 IOU（CompCert §5.2、Beringer-Stark 2002 §3、George-Appel 1996 §6、Poletto-Sarkar 1999 §3、Mössenböck-Pfeiffer 2002 §4、Vellvm POPL 2012 §4–5、および Wang-Wilke-Leroy POPL 2020 §6）と対応する `core/verify/codegen_soundness/<tag>.vr` 宣言を備えた `AdmittedWithIou` を持ちます。`DischargedByFramework` への昇格には、各上流引用を構造化された 3 つ組 `(lemma_path, framework, citation)` として固定することが必要です。

`DischargedByFramework` エントリの具体例として、`kernel_v0` マニフェストはフレームワークで解決された 6 つの規則 — `K-Pi-Form`、`K-Lam-Intro`、`K-App-Elim`、`K-Beta`、`K-Eta`、および `K-Sub` — を `mathlib4` / `lean4_stdlib` の引用とともに記録しています。[kernel_v0](./kernel-v0.md) §7 を参照してください。

## 3. PassAttestation レコード {#3-the-passattestation-record}

`verum_kernel::codegen_attestation::manifest()` の各エントリは 4 つのフィールドを持つ `PassAttestation` です（`kernel_intrinsic` は `pass.kernel_intrinsic_name()` から導出され、JSON 監査レポートに含まれます）：

| フィールド | 役割 |
|---|---|
| `pass` | アテスト対象となるコード生成パスの `CodegenPassId` 識別子（`vbc_lowering`、`ssa_construction` など）。 |
| `semantic_invariant` | そのパスが保存する観測可能振る舞いの 1 行記述。 |
| `proof_obligation` | 不変条件を解決するために必要な具体的なシミュレーション定理または境界義務。 |
| `status` | アテステーションステータス（`AttestationStatus`、`DischargeStatus` のエイリアス）。 |

`proof_obligation` は形式的なシミュレーション目標を監査レポートにそのまま記載します：

- **VBC Lowering**: 型付けされた任意の AST 項 `e` と評価コンテキスト `K` について、VBC 操作的意味論において `K[e] ⇓ v` であることと `lower(K)[lower(e)] ⇓ lower(v)` であることが同値である。
- **SSA Construction**: SSA 値 `v` へ持ち上げられるすべての `alloca` 箇所 `a` について、`a` の定義ストアに支配されるロードは `mem2reg` 後に `store(v)` と評価される。
- **Register Allocation**: すべての仮想レジスタの生存区間／インターバル被覆が、すべてのプログラム点において入力データフローと一致する。

不変条件と証明義務は監査出力にそのまま（verbatim）表示されるため、監査人は翻訳を介さずに直接確認できます。

## 4. 監査ゲート — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` は `verum_kernel::codegen_attestation::manifest()` を読み込み、保留以外の（non-pending）すべてのエントリに対応する `core/verify/codegen_soundness/<tag>.vr` 引用ファイルと登録済みの `kernel_<tag>_preserves_semantics` 組み込みディスパッチャの両方が存在することをクロスチェックし、プレーンテキストまたは JSON のサマリ（`--format plain|json`）を出力して、`target/audit-reports/codegen-attestation.json`（`schema_version: 2`）を書き出します：

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

JSON レポートには、`schema_version`、`kernel_version`、`pass_count`、`attested_count`、`admitted_count`、`pending_count`、`all_attested_claim_supported`、`vr_citations_missing`、`dispatchers_missing`、`cross_check_passed`、およびパスごとの完全な配列（`pass`、`display_name`、`kernel_intrinsic`、`semantic_invariant`、`proof_obligation`、`status`、`iou`）が記録されます。`.vr` 引用またはカーネルディスパッチャが欠落している場合、クロスチェックは失敗します。

## 5. 信頼委譲図 {#5-the-trust-delegation-diagram}

コード生成アテステーションレイヤーは、カーネル側の `theorem T` の証明と実行バイナリの*間*に位置します：

```text
   theorem T ─[ カーネル再検証 ]─────► 証明が承認される
                                              │
                                              │ ユーザーが verum build を実行
                                              ▼
   T のプログラムの VBC バイトコード
                │
                │  6 つのコード生成パス（それぞれが
                │  意味保存アテステーションを保持）
                ▼
                ┌──────────────────────────────────────┐
                │  Discharged            → カーネル証明│
                │  DischargedByFramework → 引用済み証明│
                │  AdmittedWithIou       → IOU 名前付き│
                │  NotYetAttested        → レビューのみ│
                └──────────────────────────────────────┘
                │
                ▼
   運用上 T を満たす実行バイナリ
```

バイナリが完全に検証されたと言えるのは、*すべての*パスが解決（discharge）された場合のみです。そうでなければ、どのパスが解決済みで、どれが引用フレームワークに委譲され、どれが IOU を持ち、どれがレビューのみであるかというギャップを監査記録（audit chronicle）が明示的に記録するため、信頼境界は常に列挙可能です。

## 6. 実務上これが重要な理由 {#6-why-this-matters-in-practice}

コード生成アテステーションがなければ、「カーネルは `T` を承認したが、LLVM が誤コンパイルするかもしれない」というギャップは監査記録から見えなくなってしまいます。たとえば SSA 構築のバグにより、`verum verify` が成功を報告しているにもかかわらず、実際には `T` に違反するバイナリが黙って生成されてしまう可能性があります。

CompCert は、現実的な C コンパイラに対してこのギャップをパス単位で追跡し閉じられることを実証しました。Verum は、同じパス単位のアテステーション規律を VBC → LLVM → マシンコードのパイプラインに適用しています。

監査ゲートの役割は信頼境界を明示的に記録することです。Verum でビルドされたバイナリの監査記録を読む監査人は、どのパスに解決済み証明があり、どれが名前付き IOU を持ち、どれがコードレビューに依拠しているかを把握できます。

## 7. 関連する機械化監査ゲート {#7-the-mechanisation-roadmap}

領域別の機械化状況は `verum_kernel::mechanisation_roadmap` と `verum_kernel::codegen_attestation` で管理されており、3 つの監査フラグから参照できます：

- `verum audit --htt-roadmap` — Lurie Higher Topos Theory（高次トポス理論）機械化カバレッジ表（`Mechanised`、`Partial`、`SkeletonOnly`、`AxiomCited`、`Pending`）。
- `verum audit --ar-roadmap` — Adámek-Rosický 局所表現可能圏（locally presentable category）の機械化カバレッジ表。
- `verum audit --codegen-attestation` — パス単位のコード生成アテステーション追跡ツール（本ゲート）。

## 8. 相互参照 {#8-cross-references}

- [信頼カーネル](./trusted-kernel.md) — コード生成アテステーションがその上に構築されるカーネル解決レイヤー。
- [3 カーネルアーキテクチャ](./two-kernel-architecture.md) — カーネルに対する差分検証。
- [リフレクションタワー](./reflection-tower.md) — メタ健全性レイヤー。
- [健全性ゲート](./soundness-gates.md) — 述語レベルの形式化。
- [監査プロトコル](../architecture-types/audit-protocol.md) — 監査ゲートの完全なカタログ。
- [アーキテクチャ → コード生成](../architecture/codegen.md) — 実装レベルのコード生成パイプライン。
- [アーキテクチャ → VBC バイトコード](../architecture/vbc-bytecode.md) — VbcLowering への入力。
