---
sidebar_position: 7
title: "フレームワーク公理"
description: "外部の数学的結果を明示的な帰属表示付きの信頼公理として要請し、それによって生じる信頼境界を verum audit --framework-axioms で列挙する仕組み。"
locale: "ja"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/ja/docs/verification/framework-axioms"
---

# フレームワーク公理 {#framework-axioms}

> 定理の中には、既存の数学体系から持ち込まれるものがあります。Verum では、信頼境界を**完全に明示的**に保ったまま、それらを公理として要請できます。証明が依存するすべての外部結果は名前と出典付きで `verum audit --framework-axioms` および `verum audit --coord` に表示されます。

## クイックスタート {#quick-start}

未検査の公理として隠すのではなく、`requires` 節でドメインの仮定を明示的に保ちます：

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## フレームワーク公理が存在する理由 {#why-framework-axioms-exist}

すべての定理を第一原理から再証明できるわけではなく、またそうすべきとも限りません。

- **HTT 6.2.2.7**（Lurie 著 *Higher Topos Theory*）は、小さい ∞-サイト上の層の ∞-圏が ∞-トポスであることを述べています。どの証明支援系にも HTT の機械化された証明は存在しません。
- **Connes 2008 公理 (vii)**（Connes–Chamseddine のスペクトル三組再構成定理における一次条件）はよく知られた 7 公理パッケージですが、周辺の再構成証明を機械化した例もまだありません。
- **Petz 1996** は行列空間上の単調計量を分類しています。これも既知の結果ですが、機械化されてはいません。

こうした結果のすべてが裸の型理論から再証明されるまで先へ進むことを拒めば、非自明な物理学や数学の形式化は実行不可能になってしまいます。一方で、その結果が証明の局所的な事実であるかのように振る舞えば、外部の査読者から信頼境界が見えなくなってしまいます。

Verum による解決策は、型付けられた属性です。**依存関係を、その公理の箇所で、参照可能な出典とともに明示的に宣言します。**

## フレームワーク公理の宣言 {#declaring-a-framework-axiom}

構文は、`axiom`（または外部結果に推移的に依存するとしてマークしたい任意の `theorem` / `lemma` / `corollary`）に付与する通常の属性です。

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

引数は常に 2 つで、順序は次のとおりです。

1. **フレームワーク識別子** — 短く、機械可読な `snake_case` 形式です。
   規約として、そのフレームワークの完全な公理パッケージが置かれている `core/math/frameworks/<name>.vr` のファイル名と一致させます。標準ライブラリは 11 個の正規パッケージを提供しており、右端の列に各パッケージの公理数を示しています。

   | 識別子                    | 出典                                                      | 標準ライブラリファイル                               | 公理数 |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|-------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7      |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5      |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Theorem 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8      |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4      |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8      |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4      |
   | `diakrisis`               | Diakrisis 基礎定理群（108.T α/ε 双対性コア）              | `core/math/frameworks/diakrisis.vr`                  | 5      |
   | `diakrisis_acts`          | Diakrisis Acts ロスター（Articulation Calculus の作用）   | `core/math/frameworks/diakrisis_acts.vr`             | 16     |
   | `diakrisis_biadjunction`  | Diakrisis 双随伴定理群                                    | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2      |
   | `diakrisis_extensions`    | Diakrisis 基礎拡張                                        | `core/math/frameworks/diakrisis_extensions.vr`       | 4      |
   | `diakrisis_stack_model`   | Diakrisis スタックモデル定理群                            | `core/math/frameworks/diakrisis_stack_model.vr`      | 5      |

   標準ライブラリは `core/math/frameworks/` 配下で **11 個の単一ファイルフレームワークにまたがる 68 個のフレームワーク公理**（加えて `core/math/frameworks/registry.vr` 内の 2 個の公理）を提供しており、これに加えてマルチモジュールフレームワークパッケージ（`owl2_fs/`、`msfs/`、および `bounded_arithmetic/`）も備えています。新しいフレームワークを追加するには、`core/math/frameworks/` に新しいファイルを配置し、証明からそれを参照するだけです。監査 CLI が自動的に検出し、`verum audit --framework-axioms` が完全なインベントリを列挙します。

   各標準ライブラリファイルは共通の構造に従います。

   - 公理が言及する最小限の代数的データを証人として持つキャリアプロトコル（例: `Site`、`InfinityTopos`、`SpectralTriple`、`OperatorMonotoneFunction`、`FunctionGerm`、`Tricategory`）
   - 原典の命名された定理ごとに 1 つの `@framework(name, "citation")` 公理
   - 下流の `apply` ベースの証明が実際に利用できるよう、各定理の事前条件と結論を担う `requires` / `ensures` 節

2. **出典（citation）** — 自由形式の文字列リテラルです。監査者が正確な結果を特定できるよう、節番号、定理番号、公理名、ページ参照などを十分に具体的に記述します。標準ライブラリに同梱されたすべての公理は `"<short-ref> (<short-description>)"` というパターンに従っています（例: `"HTT 6.2.2.7"`、`"DCCT §3.9 (cohesive hexagon)"`、`"Connes 2008 axiom (vii) — Poincaré duality"`）。

この属性は、汎用属性生成規則 `identifier , [ '(' , attribute_args , ')' ]`（[文法リファレンス — 可視性と属性](../reference/grammar-ebnf.md#2-2-visibility-and-attributes) を参照）を通じて文法的に正当であり、`verum_ast::attr::FrameworkAttr` によって型付けられます。不正な形式の `@framework(...)`（引数の数が誤っている、出典が文字列でないなど）は黙って受理されることはなく、報告可能なユーザーエラーとなります。

## 信頼境界の列挙 {#enumerating-the-trusted-boundary}

出版・監査・下流利用のために証明コーパスを受理する前には、あらゆる査読者がそのコーパスが依存している外部結果の正確な集合を確認したいと考えます。Verum は求めに応じてその集合を出力します。

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- このツールはプロジェクトルート配下のすべての `.vr` ファイルを走査し、`target/`、隠しディレクトリ、`node_modules/` をスキップします。
- `axiom`、`theorem`、`lemma`、`corollary` 宣言に付いたマーカーがすべて収集されます。
- `Item.attributes` と `{Theorem,Axiom}Decl.attributes` の両方を走査するため、属性の配置場所（キーワードの外側か宣言の内側か）によって可視性が変わることはありません。
- 不正な形式の `@framework(...)` 属性がある場合、コマンドは非ゼロで終了するため、CI で「隠れた公理がないこと」をゲートできます。

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## エクスポートと証明書の境界 {#export-and-certificate-boundaries}

`verum export` は現在、`--to typed-ir`（バージョン付き型付き AST）と `--to owl2-fs`（OWL 2 Functional-Style Syntax）の 2 つのターゲットのみを有効化しています。外部証明ターゲット（`coq`、`lean`、`dedukti`、`agda`、および `metamath`）はいかなる出力も書き出す前に終了コード `106` でフェイルクローズに拒否され、`isabelle` は認識される CLI ターゲットではありません。正確な拒否ポリシーと受理基準については[証明エクスポート](./proof-export.md)を参照してください。

`verum export --to owl2-fs --with-provenance` で OWL 2 オントロジーをエクスポートすると、付随する `<output>.provenance.json` サイドカーに各宣言の `framework_name` と `framework_citation` が帰属メタデータとして（リプレイされた証明証明書としてではなく）記録されます。最小のネイティブ証明書計算体系（`.vproof` / `verum-native/1`）にはフレームワーク公理コンストラクタが存在しないため、仮定される前提はすべて閉判断内で明示的に述べるか、別のプロファイルの下で検査する必要があります。

## 階層化された定理タグ {#stratified-theorem-tags}

*厳密（rigorous）*な定理、*フレームワーク条件付き（framework-conditional）*な定理、および*階層化（stratified）*された定理を区別するコーパスでは、ワークフローは次のようになります。

1. 厳密コア定理には自身に `@framework` を付けず、`@framework` が付いた公理にのみ依存します。その証明の強度は、引用された結果の強度に等しくなります。
2. フレームワーク条件付き定理は自身の `@framework` マーカーを持つため、利用者はそれが X を条件としていることを即座に把握できます。
3. 階層化された定理は該当するすべてのマーカーを列挙するため、監査出力に対して単純な `grep` を実行するだけで階層化を確認できます。

規約は明確です。すべての定理の信頼基盤が数秒で任意の査読者に見え、来歴が漏れ落ちることは決してありません。

## 信頼カーネルとの相互作用 {#interaction-with-the-trusted-kernel}

ネイティブの名前付き項チェッカーでは、`infer` が供給された `AxiomRegistry` 内で名前によって `CoreTerm::Axiom` を解決します。検索に成功するとレジストリに格納されている型が返され、未知の名前は失敗します。現在の定理と登録済み公理の双方が座標を持つ場合、チェッカーは座標ポリシーも適用します。この使用の認可は登録済みの宣言に由来します。出典（citation）は仮定の由来を記録します。[検査 API](../architecture/verification-pipeline.md#checking-apis)

## IOU 公理レジストリ — カーネル規則の信頼拡張 {#the-iou-axiom-registry-kernel-rule-trust-extension}

`@framework` が付いたユーザー宣言は、証明によって行われた仮定を記録します。一方、カーネル規則インベントリは、どの推論規則が抽象スキーマを持ち、それらの規則にどの義務が残っているかを記述します。エクスポータは `verum_kernel::soundness` 内の `canonical_rules()` を読み取ります。

| ステータス | インベントリが記録する内容 |
|---|---|
| `Proved` | エクスポートされた型付け関係上での局所的な規則スキーマ導出。 |
| `UnverifiedFrameworkReference` | `lemma_path`、`framework`、`citation` を伴う上流への参照。実装への適用可能性は未解決のままです。 |
| `Admitted` | 明示的に未解決の規則義務とその理由。エクスポータはその定理を省略します。名前付き IOU インベントリは `iou_axiom_specs()` を通じて参照できます。 |
| `Unsupported` | 実行可能な拒否、またはネイティブ規則を持たない推論。 |
| `ModelUnavailable` | 必要な証拠がエクスポートに欠落しているネイティブ判断。 |

たとえば、参照付きの 7 つの依存関数規則および依存対規則は、Lean および Coq モデル内にコンストラクタ証明を持っています。これらのコンストラクタの 1 つを適用すれば、宣言されたスキーマが証明されます。具体的なチェッカー向けに引用された上流結果をインポートしてインスタンス化することは、また別の証明になります。`K_FwAx` 自体は、ネイティブチェッカーが使用する権威あるレジストリ検索と座標ポリシーがエクスポートに欠けているため `ModelUnavailable` となります。

### `--trust-extension-report` 監査 {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json` は規則の分類、参照、理由を一覧表示します。38 件のエントリには、`Proved` と分類された 21 件、未検証の参照 7 件、未対応の規則 5 件、モデル外のネイティブ判断 5 件が含まれます。明示的な `Admitted` 件数と名前付き IOU リストはどちらもゼロです。これら 2 つの件数は、その仕組みを通じて登録された明示的な仮定のみを対象とします。外部リプレイのカバレッジはバックエンドごとに異なります。[外部証明器による検証](../architecture/external-prover-verification.md)

## 実例 — 2 つの証明システムを橋渡しする {#worked-example-bridging-two-proof-systems}

```verum
// ファイル: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// HTT の意味におけるグロタンディークサイト。
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// HTT 6.2.2.7 公理 — 中心となる結果。
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// この公理を利用する定理。自身には @framework を付けない —
/// 登録済み公理を法として（modulo）Verum 内で厳密であり、
/// 推移的依存関係は `verum audit --framework-axioms` から可視となる。
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

このファイルに対して `verum audit --framework-axioms` を実行すると、次のように出力されます。

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— これは、外部査読者が `bures_topology_is_topos` を有効な結果として受理する前に必要とする信頼境界の情報そのものです。

## 関連項目 {#see-also}

- **[段階的検証](/ja/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — 13 戦略スペクトルの文脈でこの属性を紹介するセクション。
- **[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/verification-pipeline#trusted-kernel)**
  — `AxiomRegistry::register` が LCF チェックループにどのように組み込まれるか。
- **[契約](/ja/docs/verification/contracts)** — 公理宣言で使われる `requires` / `ensures` 構文。
- **[証明](/ja/docs/verification/proofs)** — `apply` を介したタクティクスクリプト内での公理の適用。
