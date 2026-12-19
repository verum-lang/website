---
sidebar_position: 7
title: "Tier — 実行配置"
description: "Tier プリミティブ：cog のコードがどこで実行されるか（Interp、Aot、Gpu、Check、MultiTier）。明示的なブリッジのないティアの不一致は AP-004 を発火させます。"
slug: "/ja/docs/architecture-types/primitives/tier"
locale: "ja"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "2ec516298c0110b1"
---

# Tier — 実行配置 {#tier-execution-placement}

ATS-V における **tier**（ティア）とは、cog のコードの実行配置です。すなわち、ランタイムが実際にどこでバイトコードを実行するかを表します。Verum の実行モデルには複数のティアがあり、同じ VBC（Verum バイトコード）を共有しつつ、コンパイル方法とディスパッチ方法が異なります：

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
- **Gpu** — MLIR ローワリング経由の GPU 向けコード。
- **Check** — 抽象解釈のみ；コードは出力されません。
- **MultiTier(...)** — 複数のティアを同時にターゲットとするコード。

cog は `@arch_module(at_tier: Tier.Aot)` を通じて自身のティアを宣言します。明示的なブリッジのない不一致は [`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004) を発火させます。

:::note{title="名称変更の固定（Rename pin）"}
初期のドラフトでは型検査専用バリアントを `TierCheck` と呼んでいました。現在の標準名称は `Check` であり、カーネル側の `verum_kernel::arch::Tier::Check` および `arch_parse::parse_tier` にあるパーサが受理する名称と一致しています。`Tier.TierCheck` を宣言している既存のソースは `UnknownVariant{kind:"Tier", value:"TierCheck"}` で失敗するため、名称変更が必要です。整合規律については[クロスサイド固定テスト](../cross-side-pin.md)を参照してください。
:::

## 1. 実行ティアの全体像 {#1-the-execution-tier-landscape}

Verum のランタイムには 3 つの主要な実行パスがあり、すべて同じ VBC（Verum バイトコード）を共有しています：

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
 Interp   Aot       Gpu        Check
 (tier 0) (tier 1)  (tier 1g)   (no exec)
```

バイトコードは同じであり、ディスパッチが異なります。パスをまたいでも正しさは同一です — `42` を返す関数はティアに関係なく `42` を返します — が、パフォーマンス、起動時間、メモリ特性は大きく異なります。

## 2. `Tier.Interp` — インタプリタ {#2-tier-interp-the-interpreter}

Tier 0 インタプリタは VBC（Verum バイトコード）を直接実行します：

- **起動:** 即時 — コンパイル手順なし。
- **定常状態速度:** ネイティブの約 10〜30 %（典型的なインタプリタ）。
- **用途:** 開発の反復、REPL、スクリプト、ホットリロード。

`Tier.Interp` と宣言された cog は、インタプリタ経由で実行されることが*期待*されています。AOT の下でコンパイルすることも可能ですが（バイトコードは同じであるため）、その cog のアーキテクチャ上の意図はインタプリタ実行です。

## 3. `Tier.Aot` — AOT コンパイラ {#3-tier-aot-the-aot-compiler}

Tier 1 パスは VBC（Verum バイトコード）を LLVM IR にローワリングし、ネイティブバイナリを出力します：

- **起動:** LLVM コンパイル時間（大規模プロジェクトでは数秒から数分）；インクリメンタルコンパイルにより負荷は償却されます。
- **定常状態速度:** ネイティブ C 同等（1× 基準）。
- **用途:** 本番バイナリ、長時間稼働するサービス、パフォーマンスが重要なコード。

`Tier.Aot` と宣言された cog は本番コードのデフォルトです。AOT ランタイムは [libc 非依存契約](/ja/docs/architecture/no-libc-architecture)に従わなければなりません：Linux/FreeBSD では直接システムコール、macOS では libSystem、Windows では kernel32/ntdll、組み込みターゲットではベアメタル機能を使用します。`Tier.Aot` を選択しただけでは適合性は証明されません。ランタイムやリンカのギャップが残っている可能性があり、生成された成果物の検査が必要です。

## 4. `Tier.Gpu` — GPU ローワリング {#4-tier-gpu-gpu-lowering}

GPU ティアは VBC（Verum バイトコード）のサブセットを GPU 実行用の MLIR にローワリングします：

- **起動:** MLIR コンパイル時間。
- **定常状態:** 並列化、ベクトル化、GPU ネイティブ。
- **用途:** テンソル演算、並列シミュレーション、並列性の恩恵を受ける暗号プリミティブ。

GPU ティアは VBC オペコードの*サブセット*のみをサポートします。`Tier.Gpu` と宣言された cog はサポートされているサブセットのみを使用する必要があり、サポートされていない演算は GPU ローワリング時に診断されます。

## 5. `Tier.Check` — 抽象解釈のみ {#5-tier-check-abstract-interpretation-only}

Check ティアはコードを出力することなく、cog を抽象解釈に通します。次の用途で使用されます：

- インターフェースを文書化することのみを役割とする仕様 cog。
- 実装待ちのスタブ cog。
- 振る舞いが静的に検査されるテスト足場（scaffolding）。

`Tier.Check` cog は監査時には許容されますが、実行時成果物を生成しません。ブリッジなしでこれを `Tier.Aot` cog と合成すると `AP-004` が発火します。

## 6. `Tier.MultiTier([...])` — マルチティアターゲット {#6-tier-multitier-multi-tier-targets}

複数のティアを正当にターゲットとする cog — たとえば、Tier 0（REPL 評価用）と Tier 1（本番用）の両方で使用される数学ライブラリなど — は、`MultiTier([Tier.Interp, Tier.Aot])` を宣言します。コンパイラは、列挙されたすべてのティアの下で cog の本体が許容されることを検証します。

`MultiTier(...)` を持つ cog は、ブリッジ属性なしで、列挙されたどのティアの cog とも合成できます。

## 7. ティア混在検査 {#7-the-tier-mixing-check}

`AP-004 TierMixing` は、ティア T1 にある cog が明示的な `@bridge_tier(...)` 属性なしに（異なる）ティア T2 にある cog を呼び出したときに発火します：

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

@arch_module(at_tier: Tier.Interp)
module my_app.repl_helpers;

// production.vr 内：
mount my_app.repl_helpers;
fn process(tx: Tx) -> ... {
    repl_helpers.dump(tx)              // <-- ここで AP-004 が発火
}
```

診断はティア横断呼び出し箇所を特定し、次のいずれかを提案します：

1. 呼び出しを削除する（本番コードは REPL ヘルパに依存すべきではありません）。
2. 受け取り側の関数に `@bridge_tier(from: Tier.Aot, to: Tier.Interp)` 属性を追加する。
3. 呼び出される側の cog を `Tier.MultiTier([Tier.Interp, Tier.Aot])` に昇格させる。

## 8. `@bridge_tier(...)` 属性 {#8-the-bridgetier-attribute}

ティアをまたぐ呼び出しが意図的なものである場合、ブリッジ属性によってその接続を明示的かつ監査可能なものにします：

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Tx) -> ()
```

このブリッジは：

- *この特定の関数*に対してアーキテクチャ上の禁止を解除します。
- 呼び出し箇所に実行時のティア遷移を挿入します（AOT 側の呼び出し元が、呼び出された関数のためにインタプリタを起動します）。
- 監査クロニクルにパフォーマンス境界コストを記録します。

監査クロニクルはレビューのためにすべてのティアブリッジを記録します。

## 9. Tier と CVE Lifecycle の相互作用 {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` の cog は `Lifecycle.Theorem(...)` を宣言できません。コード出力がなければ E 軸が存在せず、Theorem には E-positive が必須だからです。そのような cog は `Lifecycle.Definition` または `Lifecycle.Postulate(...)` でなければなりません。

`verum audit --bundle` の L4 検査がこれを強制します：

```text
warning[ATS-V-LIFECYCLE-TIER-MISMATCH]: lifecycle exceeds tier strength
  --> src/spec_only.vr:1:1
   |
 1 | @arch_module(
 2 |     at_tier:  Tier.Check,
 3 |     lifecycle: Lifecycle.Theorem("v1.0"),
 4 | )
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ Theorem requires
   |                                          executable code,
   |                                          but tier is Check.
   |
help: change lifecycle to Definition or Postulate, or
      change tier to Interp / Aot / Gpu.
```

## 10. Tier と Foundation の直交性 {#10-tier-and-foundation-orthogonality}

Tier と [Foundation](./foundation.md) は直交しており、すべての組み合わせが許容されます：

| Foundation | Tier | 典型的な用途 |
|------------|------|--------------|
| ZfcTwoInacc | Aot | 本番コード |
| ZfcTwoInacc | Interp | 開発スクリプト |
| Hott | Check | 定理のみの研究 |
| Cic | Aot | Coq 検証済み本番コード |
| Cubical | Interp | Cubical 評価器 REPL |

Foundation と Tier の互換性表は独立しています。`(Foundation.Hott, Tier.Aot)` にある cog は HoTT の AOT 抽出制限を受けます（構成的断片が抽出をサポートします）。生成された AOT ランタイムの libc 非依存契約は追加の実装および成果物要件であり、型検査だけではリンクされた出力がそれを満たしていることは証明されません。

## 11. 相互参照 {#11-cross-references}

- [Stratum プリミティブ](./stratum.md) — `AP-006 RegisterMixing` に関与する論理的許容性階層。
- [Lifecycle プリミティブ](./lifecycle.md) — Tier と相互作用する CVE 7 シンボル分類。
- [Foundation プリミティブ](./foundation.md) — Tier に直交するメタ理論プロファイル。
- [アンチパターン AP-004 TierMixing](../anti-patterns/classical.md#ap-004)。
- [アーキテクチャ → 実行ティア](../../architecture/runtime-tiers.md) — 各ティアの実装レベルの詳細。
- [アーキテクチャ → VBC バイトコード](../../architecture/vbc-bytecode.md) — 共有 IR。
