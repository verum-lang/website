---
sidebar_position: 11
title: "コード生成アテステーション — CompCert スタイルの検証済みコンパイル"
description: "6 つのコード生成パスに対するパス単位のカーネル解決アテステーション。明示的な Discharged / AdmittedWithIou / NotYetAttested ステータスを備えた CompCert 同等性ロードマップ。"
slug: "/ja/docs/verification/codegen-attestation"
locale: "ja"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "1535ea9687f9b639"
---

# コード生成アテステーション — CompCert スタイルの検証済みコンパイル {#codegen-attestation-compcert-style-verified-compilation}

`theorem T` の証明が健全であると言えるのは、実行バイナリを生成した*コンパイラ*が健全である範囲に限られます。Verum の検証パイプラインは証明を `verum_kernel` に通し、コード生成パイプライン（VBC → LLVM → マシンコード）はそれらを 6 つの正規パスに通します。**コード生成アテステーション（Codegen attestation）** は、各パスの意味保存不変条件がカーネルで解決（kernel-discharged）されているか、公開された IOU 付きで承認されているか、あるいは未アテスト（not yet attested）かを*パス単位で*追跡する監査サーフェスです。

この規律は、各コンパイラフェーズが観測可能振る舞いを保存することを証明するパス単位の*シミュレーション定理*を備えた先駆的な検証済みコンパイラ研究である **CompCert**（Leroy 2009）に倣っています。Verum の V0 ベースラインは「コードレビューのみで信頼（trusted by code-review only）」であり、解決作業は複数年にわたる取り組みとして、カーネル側の証明が揃うにつれて項目が個別に切り替わっていきます。

このページでは、6 つのパス識別子、アテステーションのステータス、マニフェスト形式、および監査ゲートについて説明します。

## 1. 6 つの正規コード生成パス {#1-the-six-canonical-codegen-passes}

Verum の AOT コード生成パイプラインは次の順序で実行されます：

```text
   VBC バイトコード
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  VBC IR → LLVM IR
   └─[2]──────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  RegisterAllocation      │  汎用レジスタ割り当て不変条件
   └─[5]──────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  LinearScanRegalloc      │  デフォルトの割り当て器
   └──────────────────────────┘
        ↓
   ┌─[7]──────────────────────┐
   │  LlvmEmission            │  LLVM IR 最終形状
   └──────────────────────────┘
        ↓
   ┌─[8]──────────────────────┐
   │  MachineCodeEmission     │  LLVM ブラックボックス境界
   └──────────────────────────┘
        ↓
   ネイティブバイナリ
```

`CodegenPassId` には 6 つのエントリがあります（上記の 7 番目と 8 番目のラベルは重複番号付けの産物であり、正規の一覧は 6 つです）。各パスの*シミュレーション不変条件*は「このパスは観測可能振る舞いを保存する」であり、各不変条件には `kernel_<pass_tag>_preserves_semantics` という名前のカーネル解決組み込み関数（intrinsic）があります。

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
| `AdmittedWithIou` | `{ iou }` — 名前付きだが未解決の証明義務の識別子。 | ギャップを誠実に承認済み；まだ監査クリーンではない。 |
| `NotYetAttested` | — | アテステーション記録なし；コードレビューのみで信頼。 |

| ステータス | 監査クリーン | 意味 |
|--------|:-----------:|---------|
| `Discharged` | ✓ | パスが*カーネル解決済み*のシミュレーション証明を保持しています。関連する証明義務は機械化され、信頼基盤を通じて再検証されています。 |
| `DischargedByFramework` | ✓ | パスの IOU は、登録済みフレームワーク（CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy）における検証済みの上流証明によって**解決済み**です。引用の 3 つ組 `(lemma_path, framework, citation)` により、査読者が独立に検証できる具体的な上流成果物が固定されます。**L4 許容可能。** |
| `AdmittedWithIou { iou }` | ✗ | パスは*名前付きだが未解決の*構造的特性 IOU 付きで承認されています。`iou` ペイロードは欠落している補題を明示しており、ギャップについて誠実ですが、上流の引用が固定されていないため*まだ* L4 許容可能ではありません。 |
| `NotYetAttested` | ✗ | パスにはアテステーションが*ありません* — コードレビューのみで信頼されています。アテステーション導入前のベースラインです。 |

### 2.1 解決ライフサイクル {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (証明なし)          (名前付きだが        (引用された上流証明        (証明済み、
                       未解決の IOU)        により解決済み)            カーネル検証済み)
   コードレビュー      欠落補題を伴う       L4 許容可能な              負荷を担う
   による信頼          誠実なギャップ        信頼委譲                   CompCert 同等性
```

各遷移により信頼拡張サーフェスが 1 レベルずつ縮小します。`is_audit_clean()` 述語は右端の 2 つの状態に対して true を返し、どちらも監査ゲートの *clean* 判定において L4 許容可能です。

現在のコード生成パスサーフェスでは、すべてのパスが具体的な IOU（CompCert §5.2 / Beringer-Stark 2002 §3 / George-Appel 1996 §6 / Poletto-Sarkar 1999 §3 / Mössenböck-Pfeiffer 2002 §4 / Vellvm POPL 2012 §5 / Wang-Wilke-Leroy POPL 2020 §6）を持つ `AdmittedWithIou` にあります。`DischargedByFramework` への昇格には各上流引用を構造化された 3 つ組として固定することが必要であり、これが CompCert 同等性作業の次フェーズとなります。

（昇格の具体例として、kernel_v0 マニフェストはすでに 6 つすべての `AdmittedWithIou` 規則 — K-Pi-Form、K-Lam-Intro、K-App-Elim、K-Beta、K-Eta、K-Sub — を mathlib4 / lean4_stdlib の引用付きで `DischargedByFramework` へ昇格させています。[kernel_v0](./kernel-v0.md) §7 を参照してください。）

## 3. PassAttestation レコード {#3-the-passattestation-record}

パス単位の完全なレコード：

`PassAttestation` は 4 つのフィールドを持ちます：

| フィールド | 役割 |
|---|---|
| `pass_id` | アテスト対象となるコード生成パスの識別子。 |
| `status` | アテステーションステータス（上記で定義した `DischargeStatus` のエイリアス）。 |
| `proof_obligation` | そのパスが保存することを約束する意味不変条件。 |
| `kernel_intrinsic` | その証明義務を解決するカーネル組み込み関数の名前。 |

`proof_obligation` はパスが約束する*意味不変条件*です。例：

- VBC ローワリング：「ローワリング後の IR の外部観測トレースは、ABI 上の些細な差異（呼び出し規約の調整、スタックフレームレイアウト）を除き、VBC IR の外部観測トレースと一致する。」
- SSA 構築：「すべての変数 `v` について、SSA 形式の到達定義スタイルの読み出しは、SSA 化前のロードと一致する。」
- レジスタ割り当て：「すべてのプログラム点とすべての観測について、割り当ての下で観測される値は、割り当て前の IR が観測する値と一致する。」

証明義務は監査レポートに*そのまま（verbatim）*記載され、監査人は翻訳を介さずに直接読み取ります。

## 4. 監査ゲート — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

```text
$ verum audit --codegen-attestation
        --> Codegen attestation · CompCert-parity tracker

  pass                       status
  ────────────────────────   ─────────────────
  VBC Lowering               not_yet_attested
  SSA Construction           not_yet_attested
  Register Allocation        not_yet_attested
  Linear-Scan Regalloc       not_yet_attested
  LLVM IR Emission           not_yet_attested
  Machine-Code Emission      not_yet_attested

  6 / 6 passes — 0 discharged, 0 admitted_with_iou, 6 not_yet_attested
  V0 baseline; CompCert-parity progression in flight.

  output: target/audit-reports/codegen-attestation.json
```

JSON レポートには各パスの完全な `PassAttestation` が含まれ、該当する場合には `iou` ペイロードも記録されます。この JSON はアーカイブ保存向けにスキーマバージョニングされています。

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
                ┌─────────────────────────────────┐
                │  Discharged パス   → 証明済み    │
                │  AdmittedWithIou   → IOU 名前付き│
                │  NotYetAttested    → レビューのみ│
                └─────────────────────────────────┘
                │
                ▼
   運用上 T を満たす実行バイナリ
```

バイナリが完全に検証されたと言えるのは、*すべての*パスが解決（discharge）された場合のみです。それまでは、どのパスが解決済みで、どれが IOU を持ち、どれがレビューのみであるかというギャップを監査記録（audit chronicle）が明示的に記録します。信頼境界は列挙可能です。

## 6. 実務上これが重要な理由 {#6-why-this-matters-in-practice}

コード生成アテステーションがなければ、「カーネルは T を承認したが、LLVM が誤コンパイルするかもしれない」というギャップは監査記録から見えなくなってしまいます。たとえば SSA 構築のバグにより、`verum verify` が成功を報告しているにもかかわらず、実際には T に違反するバイナリが黙って生成されてしまう可能性があります。

CompCert は、現実の C コンパイラに対してこのギャップを閉じられることを証明しました。Verum も同様に、VBC → LLVM → マシンコードのパイプラインに対して同じ取り組みを進めています。

監査ゲートの役割は*現在の状態に対する誠実さ*です。Verum でビルドされたバイナリの監査記録を読む監査人は、どのパスに解決済み証明があり、どのパスがレビューのみの信頼に依拠しているかを正確に把握できます。

## 7. 機械化ロードマップ {#7-the-mechanisation-roadmap}

完全なロードマップは `mechanisation_roadmap` モジュールで追跡されており、次のコマンドから参照できます：

- `verum audit --htt-roadmap` — Lurie HTT 機械化ロードマップ。
- `verum audit --ar-roadmap` — Arnold-Stability 機械化ロードマップ。
- `verum audit --codegen-attestation` — コード生成パスロードマップ（本ゲート）。

これら 3 つのロードマップゲートを合わせることで、Verum の「検証済みコンパイル同等性（verified-compilation parity）」の全体軌道が網羅されます。

## 8. 相互参照 {#8-cross-references}

- [信頼カーネル](./trusted-kernel.md) — コード生成アテステーションがその上に構築されるカーネル解決レイヤー。
- [3 カーネルアーキテクチャ](./two-kernel-architecture.md) — カーネルに対する差分検証。
- [リフレクションタワー](./reflection-tower.md) — メタ健全性レイヤー。
- [健全性ゲート](./soundness-gates.md) — 述語レベルの形式化。
- [監査プロトコル](../architecture-types/audit-protocol.md) — 約 45 個のゲートを網羅する完全なカタログ。
- [アーキテクチャ → コード生成](../architecture/codegen.md) — 実装レベルのコード生成パイプライン。
- [アーキテクチャ → VBC バイトコード](../architecture/vbc-bytecode.md) — VbcLowering への入力。
