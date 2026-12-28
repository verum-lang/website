---
sidebar_position: 9
title: "Shape — 集約担い手"
description: "Shape レコード：cog が宣言するすべてのアーキテクチャプリミティブの集約。@arch_module を通じた Shape の読み書き。"
slug: "/ja/docs/architecture-types/primitives/shape"
locale: "ja"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — 集約担い手 {#shape-aggregate-carrier}

ATS-V における **Shape** は集約担い手です。すなわち、cog が宣言する*すべて*のアーキテクチャプリミティブを保持し、単一の型付き値としてパッケージ化した 13 フィールドのレコードです。Shape はアーキテクチャ型検査器が読み取る対象であり、監査ゲートが消費する対象であり、プロジェクトの合成代数が推論を行う対象です。

ATS-V の詳細解説を 1 つだけ読んで他の知識をまとめるとすれば、これがその 1 本です。すべてのプリミティブを 1 つに結びつけます。

## 1. Shape レコード {#1-the-shape-record}

標準ライブラリ側の担い手は `core.architecture.types.ModuleShape` です。コンパイラは `verum_kernel::arch::Shape` を使用します。どちらも、格納されるケイパビリティリストとは別にケイパビリティフィールドの存在有無（presence）を保持し、13 個のフィールドすべてを歩調を合わせて保持します。

| フィールド | 型 | 保持する内容 |
|------------|-----|--------------|
| `exposes` | `List<Capability>` | 他のコンポーネントに提供されるケイパビリティ |
| `requires` | `List<Capability>` | 本体使用推論に対して制約される必須ケイパビリティ |
| `capability_fields` | `CapabilityFieldPresence` | 空リストを含め、`requires` および `exposes` が記述されたかどうか |
| `preserves` | `List<BoundaryInvariant>` | cog が遵守すると宣言する境界不変条件 |
| `consumes` | `List<Text>` | 有界リソース消費エントリ（`<resource>/<positive_int> <unit>`） |
| `at_tier` | `Tier` | 実行配置 |
| `foundation` | `Foundation` | メタ理論プロファイル |
| `stratum` | `MsfsStratum` | 論理的許容性階層 |
| `cve_closure` | `CveClosure` | C / V / E 証明履行トリプル |
| `lifecycle` | `Lifecycle` | CVE 7 シンボル成熟ステータス |
| `composes_with` | `List<Text>` | 外向きの合成ピア cog 名 |
| `strict` | `Bool` | 厳格モードのパースおよびアンチパターン規則を適用するかどうか |
| `declarations` | `Maybe<ShapeDeclarations>` | 任意の CVE 宣言（`purpose`、`substrate`、`anchoring`、`e_sense`、`self_reference`） |

8 番目の ATS-V プリミティブである *Boundary*（`core.architecture.types.Boundary`）は、`ModuleShape` 上の `preserves` を cog のメッセージ型（`messages_in`、`messages_out`）、`capability_handoff`、`wire_encoding`、および `physical_layer` と組み合わせて表現します。

## 2. CveClosure トリプル {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` は、cog の CVE 軸の証明履行出典をレコードとして要約します。

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

3 つのフィールドはそれぞれ `Maybe` 型です。

- **`constructive`** — 構成的ウィットネスを生成する関数またはコンストラクタを名指しする `Maybe.Some(path)`。不在の場合は `Maybe.None`。
- **`verifiable_strategy`** — [検証ラダー](../../verification/gradual-verification.md)の順序付けられた 9 段階の `VerifyStrategy`（`Runtime`、`Static`、`Fast`、`Formal`、`Proof`、`Thorough`、`Reliable`、`Certified`、`Synthesize`）から 1 つを選択する `Maybe.Some(strategy)`。それ以外の場合は `Maybe.None`。
- **`executable`** — 実行可能エントリポイントまたはビルド／監査コマンドを名指しする `Maybe.Some(entry_or_command)`。それ以外の場合は `Maybe.None`。

`@arch_module(...)` の内部では、`verum_kernel::arch_parse::parse_arch_module` がレコード記法 `cve_closure: CveClosure { ... }` と 3 つのフラットフィールド `cve_closure_C`、`cve_closure_V_strategy`、`cve_closure_E` の両方を受け付けます。ヘルパー `cve_closure_degree(cve) -> Int`（0..=3）および `cve_closure_is_fully_closed(cve) -> Bool` はトリプルを直接検査します。`strict: true` モードまたは `Lifecycle.Theorem(...)` cog でいずれかの軸が欠落していると [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) が発火します。

## 3. strict フラグ {#3-the-strict-flag}

`ModuleShape.strict: Bool` は厳格なアーキテクチャ強制を制御します。デフォルトは `false` です。

`strict: true` モードでは以下が適用されます。

- **パース時の CVE 閉包**：`parse_arch_module` は 3 つの CVE 閉包フィールドすべて（`cve_closure_C`、`cve_closure_V_strategy`、`cve_closure_E`、または完全な `cve_closure: CveClosure { ... }`）を要求し、いずれかが欠落していると `ArchParseError.MissingRequired` を発生させます。
- **過渡的ステータスの禁止**：`Lifecycle.Interpretation` は [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) によって拒否されます。
- **CVE 宣言の必須化**：`declarations.purpose` の省略は [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) を発火させます。また `Lifecycle.Theorem(...)` では、`declarations.substrate` の省略が [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) を発火させます。
- **重大度の昇格**：ソフトモードでは `Warning` を発行する 4 つの検査 — `AP-001 CapabilityEscalation`、`AP-034 HypothesisWithoutMaturationPlan`、`AP-039 AnchoringOverextension`、および `AP-040 SelfReferenceWithoutOperator` — が `Error` に昇格します。

成熟した本番用 cog には `strict: true` が推奨設定です。コードベースは cog を 1 つずつ段階的に有効化できます。

## 4. `@arch_module(...)` 属性 — 完全な構文表面 {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

ソフトモードではすべてのフィールドが省略可能であり、`shape_default_for_unannotated()`（カーネルの `verum_kernel::arch::Shape::default_for_unannotated()`）にフォールバックします。

| フィールド | デフォルト |
|------------|------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | 省略された制約（`capability_fields.exposes == false`）；格納リスト `[]` |
| `requires` | 省略された制約（`capability_fields.requires == false`）；格納リスト `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]`（外向きの合成ピア未宣言） |
| `cve_closure` | すべて `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` は 13 個の基本属性フィールド名（`exposes`、`requires`、`preserves`、`consumes`、`at_tier`、`foundation`、`stratum`、`lifecycle`、`cve_closure_C`、`cve_closure_V_strategy`、`cve_closure_E`、`composes_with`、`strict`）を固定しており、`parse_arch_module` はさらにレコードフィールド `cve_closure` および `declarations` も受け付けます。フィールド名を重複させたり、1 つのモジュール境界に 2 つの `@arch_module` 属性を付与したりすると `parse_arch_module` 内で `ArchParseError.DuplicateDeclaration`（カーネル側のパーサエラー）により失敗します。

パーサは各ケイパビリティフィールドが存在したかどうかを保持します。明示的な `requires: []` は必須ケイパビリティを空集合に制約しますが、フィールドを省略した場合はそのような主張を行いません。`exposes` にも独自の存在フラグがあります。Verum の `ModuleShape` 担い手は両方のフラグを `capability_fields` に保持しており、推論されたリストが記述された意図に変わることはありません。

`@arch_module(...)` を持たない cog はアーキテクチャ検査を空虚に（vacuously）通過し、`verum audit --arch-coverage` はそれを注釈カバレッジギャップとして報告します。

## 5. Shape の検査方法 {#5-how-the-shape-is-checked}

ATS-V フェーズ（`verum_kernel::arch_phase::run_arch_phase_one_with` を呼び出す `crates/verum_compiler/src/pipeline/ats_v_phase.rs`）は、5 つの段階で cog 本体とピアレジストリに照らして Shape を検証します。

1. **属性パース。** `parse_arch_module` がすべてのフィールド名（綴りヒント付き `UnknownField`）、値の形状（`InvalidValue`）、バリアントの綴り（`UnknownVariant`）、一意性（`DuplicateDeclaration`）、および厳格モードの CVE 存在（`MissingRequired`）を検証します。
2. **本体対 Shape。** 行ベースの推移的ケイパビリティ推論が、推論された本体ケイパビリティと明示的に記述された `requires` 制約を比較します（`AP-001 CapabilityEscalation`）。省略された `requires` は未制約のまま残り、`exposes` は提供されるサーフェスを記述するだけで本体の権限を広げることはありません。未解決の呼び出しは推測されるのではなく可視のまま残ります。AT-5 は `consumes` の書式（`unit ∈ {bytes, ops, ms, ns}` による `<resource>/<positive_int> <unit>`、違反すると `AP-025 DeclarationDrift`）を検証し、証明誠実性コレクタが `AP-041`..`AP-046` を検査します。
3. **cog 横断ピアおよび推移的検査。** 解決済みの `composes_with` ピアとセッション形状レジストリが、`AP-004`（ティア混在）、`AP-005` / `AP-019`（直接および推移的な基盤互換性）、`AP-009` / `AP-024`（直接および推移的なライフサイクル順序）、`AP-026`（`phase_ats_v` における外部基盤の本体構成要素）、および `AP-033`（撤回済み引用）に入力されます。循環検出（`AP-003`）は解決済みの `mount` エッジに対して `verum audit --arch-corpus` で実行されます（`phase_ats_v` にはまだ接続されていません）。
4. **CVE 閉包と表現衛生。** `AP-010` が CVE 閉包の完全性を検査します（`Lifecycle.Theorem` では無条件、すべての `strict: true` cog でも実施）。`phase_ats_v` では `AP-034`（`@plan` が未接続のため現在はすべての `Lifecycle.Hypothesis` で発火）、`AP-035`（`strict: true`）、`AP-037`（`Purpose`）、および `AP-038`（`CognitiveSubstrate`）が直接実行される一方、`AP-036`（`observer_role_register_mismatches`）、`AP-039`（非 CHL 基盤）、および `AP-040`（`self_module_path`）は `verum_kernel::arch_anti_pattern` に存在し、`phase_ats_v` からはまだ値が設定されません。
5. **階層と証明誠実性。** `AP-011` が `MsfsStratum.LAbs` を拒否し、`AP-041`..`AP-046` が空虚な契約、暗黙の admit、裸の `Bool` ウィットネス、非空虚性ウィットネスの欠如、未認証公理、および負の対照群（negative controls）の欠如を拒否します。

各違反は安定した `ATS-V-AP-NNN` RFC コード、人間向けメッセージ、および推奨修正案を伴います。

## 6. プロジェクトの Shape を読み取る {#6-reading-a-project-s-shapes}

4 つの CLI サーフェスが個別のファイルおよびコーパス全体の Shape を検査します。

- **`verum arch query --at FILE [--json]`** — 推論されたケイパビリティ行、記述された `requires` ピン、`exposes`、昇格、未使用権限（dead rights）、および未解決のローカル呼び出しを出力します。
- **`verum arch check FILE [--strict] [--format json]`** — `.vr` ファイルに対して ATS-V フェーズを実行します。
- **`verum audit --arch-coverage`** — `.vr` ファイル全体における `@arch_module(...)` 導入密度を `target/audit-reports/arch-coverage.json` へ報告します。
- **`verum audit --arch-corpus [--format json]`** — 注釈付きのすべての cog を走査して cog 横断解析を実行し、`target/audit-reports/arch-corpus.json` に書き出します。

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. プログラムからのアクセス {#7-programmatic-access}

両側で [`cross-side-pin`](../cross-side-pin.md) によって固定された整合済みアクセサが公開されています。

**カーネル側（`verum_kernel::arch::Shape`）：**

- `Shape::default_for_unannotated()` — 未注釈時のベースライン形状を構築します。
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` — `requires: []` が明示的に記述された場合は `Some(&[])`、省略された場合は `None`。
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` — 記述された `exposes` 制約（本体の使用権限を付与することはありません）。
- `shape.lifecycle.meta()`、`.cve_glyph()`、`.tag()`、`.rank()`、`.is_mature_corpus_forbidden()` — ライフサイクル射影。

**Verum 側（`core.architecture.types`）：**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`、`lifecycle_cve_glyph`、`lifecycle_rank`、`lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`、`cve_closure_is_fully_closed`
- `capability_tag`、`foundation_tag`、`stratum_tag`、`tier_tag`

監査レポートを消費するツールは、タグ文字列やランクを独自に再導出するのではなく、これらのアクセサを使用すべきです。

## 8. Shape の消去と AOT マニフェスト検査 {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` はコンパイル時に静的に検査されます。**呼び出しごとの実行時表現は存在せず**、関数呼び出し時の実行時ディスパッチオーバーヘッドはゼロです。

ソースファイルなしでのサプライチェーン監査のために、AOT コード生成器（`verum_codegen`）は読み取り専用の `VERUM_SHAPE_MANIFEST_v1` JSON マニフェスト（`schema_version`、`tool_version`、固定されたモジュール、および推論されたケイパビリティサーフェス）をコンパイル済み AOT バイナリの専用セクションに埋め込みます。コンパイル済みの任意の AOT バイナリは次のコマンドで直接検査できます。

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

これにより監査者は、元の `.vr` ソースを必要とせず、かつ呼び出しごとの実行オーバーヘッドを一切追加することなく、コンパイル済み成果物が何を宣言し、そこからどのケイパビリティが推論されたかを検証できます。

## 9. 相互参照 {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) · [Composition](./composition.md) · [Lifecycle](./lifecycle.md) · [Foundation](./foundation.md) · [Tier](./tier.md) · [Stratum](./stratum.md) — Shape が集約する 7 つの型付きプリミティブ。
- [CVE プリミティブ](./cve.md) — `ShapeDeclarations` および `CveClosure`。
- [Corpus プリミティブ](./corpus.md) — Shape 群にわたる cog 横断不変条件。
- [CVE 概要](../cve/overview.md) — CveClosure トリプルの基盤となるフレーム。
- [アンチパターン概要](../anti-patterns/overview.md) — Shape を消費する 46 個のパターン（`AP-001`..`AP-046`）。
- [監査プロトコル](../audit-protocol.md) — ゲートランナー。
- [3 つの直交する軸](../orthogonality.md) — Capability・Property・Context の違い。
