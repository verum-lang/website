---
sidebar_position: 7
title: "Tier — 実行配置"
description: "Tier プリミティブ：cog のコードがどこで実行されるか（Interp、Aot、Gpu、Check、MultiTier）。明示的なブリッジのないティアの不一致は AP-004 を発火させます。"
slug: "/ja/docs/architecture-types/primitives/tier"
locale: "ja"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — 実行配置 {#tier-execution-placement}

ATS-V における **tier**（ティア）とは、cog のコードの実行配置です。すなわち、ランタイムが実際にどこでバイトコードを実行するかを表します。Verum の実行モデルには、標準 IR として VBC（Verum バイトコード）を共有しつつ、コンパイル方法とディスパッチ方法が異なる複数のティアがあります：

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

5 つのバリアントがあります：

- **Interp** — Tier 0 インタプリタ。即時起動、コンパイルなし。
- **Aot** — LLVM 経由の Tier 1 AOT ネイティブバイナリ。
- **Gpu** — GPU ローワリングバックエンド経由の GPU 向けコンパイル。
- **Check** — 型検査と静的解析のみ；実行可能コードは出力されません。
- **MultiTier(...)** — 列挙された複数のティアを同時にターゲットとするコード。

cog は `@arch_module(at_tier: Tier.Aot)` を通じて自身のティアを宣言します。互換性のないティアの合成やティア横断呼び出しは [`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004) を発火させます。

:::note{title="クロスサイドの整合性"}
検査専用バリアントは、`core.architecture.types.Tier` と `verum_kernel::arch::Tier::Check` の両方で `Tier.Check` と綴られ、`verum_kernel::arch_parse::parse_tier` によってパースされます。認識されないバリアント名はすべて `ArchParseError.UnknownVariant` でパースに失敗します。整合規律については[クロスサイド固定テスト](../cross-side-pin.md)を参照してください。
:::

## 1. 実行ティアの全体像 {#1-the-execution-tier-landscape}

Verum のランタイムパスは、標準の中間表現として VBC（Verum バイトコード）を共有しています：

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (tier 0)  (tier 1)  (GPU)      (no exec)
```

バイトコード表現は共有されていますが、ディスパッチ、起動レイテンシ、ランタイム特性はバックエンドごとに異なります。現在のバックエンド実行境界および既知のインタプリタ／AOT 間のパリティギャップについては、[ランタイムティアとプロファイル](../../architecture/runtime-tiers.md)を参照してください。

## 2. `Tier.Interp` — インタプリタ {#2-tier-interp-the-interpreter}

Tier 0 インタプリタは VBC（Verum バイトコード）を直接実行します：

- **起動:** LLVM コンパイル手順なしで即時起動。
- **定常状態速度:** インタプリタのスループットであり、対話的作業に適しています。
- **用途:** 開発の反復、REPL、スクリプト、高速なフィードバックループ。

`Tier.Interp` と宣言された cog は、アーキテクチャ上の配置としてインタプリタ実行であることを明示します。

## 3. `Tier.Aot` — AOT コンパイラ {#3-tier-aot-the-aot-compiler}

Tier 1 パスは VBC（Verum バイトコード）を LLVM IR にローワリングし、ネイティブバイナリを出力します：

- **起動:** AOT の LLVM コンパイルが行われ、インクリメンタルビルドによって負荷が償却されます。
- **定常状態速度:** ネイティブ C 同等目標（1× 基準）。
- **用途:** 本番バイナリ、長時間稼働するサービス、パフォーマンスが重要なコード。

アノテーションのない cog のデフォルトは `Tier.MultiTier([Tier.Interp, Tier.Aot])`（`shape_default_for_unannotated()` と一致）であり、インタプリタ実行へフォールバックしてはならない本番モジュールは明示的に `Tier.Aot` を固定します。AOT ランタイムは [libc 非依存契約](/ja/docs/architecture/no-libc-architecture)に従わなければなりません：Linux/FreeBSD では直接システムコール、macOS では `libSystem`、Windows では `kernel32`/`ntdll`、組み込みターゲットではベアメタル機能を使用します。`Tier.Aot` を選択しただけでは適合性は証明されません。ランタイムやリンカのギャップが残っているため、生成された成果物の検査が必要です。

## 4. `Tier.Gpu` — GPU ローワリング {#4-tier-gpu-gpu-lowering}

GPU ティアは GPU 向けのコンパイルおよび実行を指定します：

- **起動:** GPU バックエンドのコンパイル時間。
- **定常状態:** 並列、ベクトル化された GPU ネイティブ実行。
- **用途:** テンソル演算、並列シミュレーション、データ並列ワークロード。

GPU ティアは VBC 演算のサブセットをサポートします。Tier 0 インタプリタでは、`GpuSubOpcode::Launch` と `GpuSubOpcode::LaunchCooperative` は `0` を返す CPU フォールバックスタブとして動作し、`GpuSubOpcode::LaunchMultiDevice` は CPU スレッドシミュレータを実行し、未知の GPU サブオペコードは `NotImplemented` を返します。ネイティブの GPU ワークロードは AOT/GPU バックエンドパス（`verum run --aot --gpu` または `verum build`）を通じてコンパイルされます。

## 5. `Tier.Check` — 抽象解釈のみ {#5-tier-check-abstract-interpretation-only}

Check ティアは実行可能コードを出力することなく、cog を静的に検査します。次の用途で使用されます：

- インターフェースや理論を文書化することを役割とする仕様 cog。
- ランタイム実装待ちのスタブ cog。
- 実行時には一度も動かない静的検証用の足場（scaffolding）。

`Tier.Check` cog は検査時・監査時には許容されますが、実行時成果物を生成しません。`tier_compatible_with(Tier.Check, other)` はすべての実行可能ティア（`Interp`、`Aot`、`Gpu`）に対して `false` を返すため、`Tier.Check` cog を実行可能な cog と合成すると `AP-004` が発火します。

## 6. `Tier.MultiTier([...])` — マルチティアターゲット {#6-tier-multitier-multi-tier-targets}

複数のティアを正当にターゲットとする cog — たとえば、Tier 0（REPL 評価用）と Tier 1（本番用）の両方で使用される数学ライブラリなど — は、`Tier.MultiTier([Tier.Interp, Tier.Aot])` を宣言します。

`tier_compatible_with`（およびカーネルの `verum_kernel::arch::Tier::compatible_with`）の下では、`MultiTier` cog は、その許可リストに含まれるティアを持つ任意の cog と `AP-004` を発火させることなく直接合成できます。2 つの `MultiTier` Shape が `A ⊗ B` の下で合成される場合、それらの許可ティアリストの積集合が取られます。

## 7. ティア混在検査 {#7-the-tier-mixing-check}

`AP-004 TierMixing`（`ATS-V-AP-004`）は、ティア `T1` にある cog が互換性のないティア `T2` にある cog に依存または合成したとき（すなわち `!tier_compatible_with(T1, T2)` のとき）に発火します：

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // repl_helpers が Tier.Interp の場合に AP-004 が発火
}
```

`AP-004` が発火した場合、次のいずれかで不一致を解消します：

1. ティア横断依存を削除する（本番コードはインタプリタ専用ヘルパに依存すべきではありません）。
2. 両方のティアが実際にサポートされている場合は、呼び出される側の cog を `Tier.MultiTier([Tier.Interp, Tier.Aot])` に昇格させる。
3. `@bridge_tier(...)` で明示的なブリッジ境界を文書化する（現行のコンパイラ接続状況については以下の §8 を参照）。

## 8. `@bridge_tier(...)` 属性 {#8-the-bridgetier-attribute}

ティア横断境界が意図的なものである場合、Verum は型付き属性 `@bridge_tier(from: ..., to: ...)` を認識します：

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

属性パーサ（`verum_kernel::arch_parse::parse_bridge_tier`）は、必須の名前付き引数（`from` と `to`）の両方を `Tier` に対して検証し、`verum_kernel::arch::BridgeTier` 値を生成します（現在はカーネルのユニットテストで検証されており、コンパイラや CLI からの呼び出し元はまだありません）。

:::caution{title="現在の制約"}
`parse_bridge_tier` はまだコンパイラや CLI ドライバに接続されておらず、コンパイラは呼び出し箇所で実行時の AOT からインタプリタへの遷移サンクを自動合成しません。また、`check_tier_mixing` は `@bridge_tier(...)` を参照せずに、宣言されたモジュール Shape および解決済みピアの `callee_tiers` に対して `verum_kernel::arch::Tier::compatible_with` を検査します。インタプリタビルドとネイティブビルドの間で共有されるコードには、`Tier.MultiTier([Tier.Interp, Tier.Aot])` の使用を推奨します。
:::

## 9. Tier と CVE Lifecycle の相互作用 {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` は実行可能コードを出力しませんが、`Lifecycle.Theorem(...)` は 3 つの軸すべて — 構成的（Constructive、`C`）、検証可能（Verifiable、`V`）、実行可能（Executable、`E`）— にわたる完全な CVE+ 閉包にコミットします。

この境界は 2 つの独立した検査によって強制されます：

- **`AP-004 TierMixing`:** `Tier.Check` は `Tier.Interp`、`Tier.Aot`、`Tier.Gpu` と非互換であり、検査専用の仕様モジュールが暗黙のうちに実行可能な合成へ混入することを防ぎます。
- **`AP-010 CveIncomplete`（`check_theorem_cve_required_v`）:** `Lifecycle.Theorem(...)` を宣言するすべての cog は、`strict` フラグにかかわらず、3 つの CVE 軸すべて（`constructive`、`verifiable_strategy`、`executable`）を提供しなければなりません。

したがって、実行可能成果物を持たない検査専用の仕様モジュールは、`Lifecycle.Definition` または `Lifecycle.Postulate(...)` を使用します：

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Tier と Foundation の直交性 {#10-tier-and-foundation-orthogonality}

Tier と [Foundation](./foundation.md) は直交しており、すべての組み合わせが許容されます：

| Foundation | Tier | 典型的な用途 |
|------------|------|--------------|
| ZfcTwoInacc | Aot | 本番コード |
| ZfcTwoInacc | Interp | 開発スクリプト |
| Hott | Check | 定理のみの研究 |
| Cic | Aot | 検証済み本番コード |
| Cubical | Interp | Cubical 評価器 REPL |

Foundation と Tier の互換性表は独立しています。`(Foundation.Hott, Tier.Aot)` にある cog は HoTT の AOT 抽出制限を受けます（構成的断片が抽出をサポートします）。生成された AOT ランタイムの libc 非依存契約は追加の実装および成果物要件であり、型検査だけではリンクされた出力がそれを満たしていることは証明されません。

## 11. 相互参照 {#11-cross-references}

- [Stratum プリミティブ](./stratum.md) — `AP-011 AbsoluteBoundaryAttempt`（および `CorpusInvariant.NoLAbsClaim`）によって強制される論理的許容性階層。
- [Lifecycle プリミティブ](./lifecycle.md) — Tier と相互作用する CVE 7 シンボル分類。
- [Foundation プリミティブ](./foundation.md) — Tier に直交するメタ理論プロファイル。
- [アンチパターン AP-004 TierMixing](../anti-patterns/classical.md#ap-004)。
- [アーキテクチャ → 実行ティア](../../architecture/runtime-tiers.md) — 各ティアの実装レベルの詳細。
- [アーキテクチャ → VBC バイトコード](../../architecture/vbc-bytecode.md) — 共有 IR。
