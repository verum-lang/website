---
sidebar_position: 7
title: 框架公理
description: "将外部数学结论假定为带明确归属的可信公理，并通过 verum audit --framework-axioms 枚举由此形成的可信边界。"
locale: "zh"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/zh/docs/verification/framework-axioms"
---

# 框架公理 {#framework-axioms}

> 有些定理源自数学的其他领域。Verum 允许你将它们假定为公理，
> 同时保持可信边界**绝对显式**——证明所依赖的每一项外部结论
> 都会以其名称和引文形式出现在 `verum audit --framework-axioms` 与
> `verum audit --coord` 中。

## 快速开始 {#quick-start}

将领域假设显式保留在 `requires` 子句中，而非将其隐藏为未经检查的公理：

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

## 为何存在框架公理 {#why-framework-axioms-exist}

并非每条定理都能——或者应该——从第一性原理重新证明。

- **HTT 6.2.2.7**（Lurie 所著《*Higher Topos Theory*》）指出，
  小 ∞-景（∞-site）上的层（sheaf）构成的 ∞-范畴是一个 ∞-意象（∞-topos）。
  在任何证明助手中都不存在 HTT 的机械化证明。
- **Connes 2008 公理 (vii)**（Connes–Chamseddine 谱三元组重构定理中的一阶条件）
  是一个著名的 7 公理包；同样尚无人机械化其周边的重构证明。
- **Petz 1996** 对矩阵空间上的单调度量进行了分类——同样是已知但尚未机械化的结论。

如果要求在从裸类型论重新证明所有此类结论之前拒绝继续推进，
那么形式化非玩具级的物理/数学将变得不可行。如果假装这些结论属于证明本地所得，
又会使可信边界对外部审阅者不可见。

Verum 的解决方案是一种带类型的属性：**在公理处显式声明该依赖，并附带可查阅的引文。**

## 声明框架公理 {#declaring-a-framework-axiom}

其语法是置于 `axiom`（或任何你希望标记为传递依赖外部结论的
theorem / lemma / corollary）上的普通属性：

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

两个参数，始终按此顺序排列：

1. **框架标识符**——简短、机器可读的 `snake_case` 名称。
   约定：与 `core/math/frameworks/<name>.vr` 下存放该框架完整公理包的文件名匹配。
   标准库提供十一个规范包；最右列列出了各自包含的公理数量：

   | 标识符 | 来源 | 标准库文件 | 公理数 |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|-------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7      |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5      |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Theorem 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8      |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4      |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8      |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4      |
   | `diakrisis`               | Diakrisis 基础定理（108.T α/ε 对偶核心）                  | `core/math/frameworks/diakrisis.vr`                  | 5      |
   | `diakrisis_acts`          | Diakrisis Acts 名录（Articulation Calculus 作用）         | `core/math/frameworks/diakrisis_acts.vr`             | 16     |
   | `diakrisis_biadjunction`  | Diakrisis 双伴随定理                                      | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2      |
   | `diakrisis_extensions`    | Diakrisis 基础扩展                                        | `core/math/frameworks/diakrisis_extensions.vr`       | 4      |
   | `diakrisis_stack_model`   | Diakrisis 栈模型定理                                      | `core/math/frameworks/diakrisis_stack_model.vr`      | 5      |

   标准库在 `core/math/frameworks/` 下提供**跨 11 个单文件框架的 68 条框架公理**
   （另加 `core/math/frameworks/registry.vr` 中的 2 条公理），并附带多模块框架包
   （`owl2_fs/`、`msfs/` 与 `bounded_arithmetic/`）。
   添加新框架只需向 `core/math/frameworks/` 放入一个新文件并在证明中引用它。
   审计 CLI 会自动发现它们；`verum audit --framework-axioms`
   会枚举完整清单。

   每个标准库文件都遵循共同的结构：

   - 一个载体协议（例如 `Site`、`InfinityTopos`、`SpectralTriple`、
     `OperatorMonotoneFunction`、`FunctionGerm`、`Tricategory`），
     用于见证这些公理所讨论的最小代数数据；
   - 原文献中每条具名定理对应一条 `@framework(name, "citation")` 公理；
   - 携带每条定理前置条件和结论的 `requires` / `ensures` 子句，
     以便下游基于 `apply` 的证明能够实际使用它们。

2. **引文（citation）**——自由格式的字符串字面量。应足够具体，
   使审计人员能够找到确切的结论：章节号、定理编号、公理名称、页码引用。
   每条标准库内置公理都遵循 `"<short-ref> (<short-description>)"` 模式，例如
   `"HTT 6.2.2.7"`、`"DCCT §3.9 (cohesive hexagon)"`、`"Connes 2008 axiom (vii) — Poincaré duality"`。

该属性通过通用属性产生式
`identifier , [ '(' , attribute_args , ')' ]` 获得语法合法性（参见
[语法参考 — 可见性与属性](../reference/grammar-ebnf.md#2-2-visibility-and-attributes)），
并由 `verum_ast::attr::FrameworkAttr` 赋予类型。格式错误的
`@framework(...)`（参数数量错误、非字符串引文）会成为可报告的用户错误，而不会被静默接受。

## 枚举可信边界 {#enumerating-the-trusted-boundary}

在接收一个证明语料库用于发表 / 审计 / 下游使用之前，
每位审阅者都希望看到它所依赖的外部结论的精确集合。Verum 可按需输出该集合：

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

- 该工具会遍历项目根目录下的每个 `.vr` 文件，跳过
  `target/`、隐藏目录以及 `node_modules/`。
- 置于 `axiom`、`theorem`、`lemma` 和 `corollary` 声明上的标记都会被收集。
- `Item.attributes` 和 `{Theorem,Axiom}Decl.attributes` 都会被遍历，
  因此属性放置位置（在关键字外部还是声明内部）不会影响可见性。
- 格式错误的 `@framework(...)` 属性会使该命令以非零状态码退出，
  从而使 CI 可以针对“无隐藏公理”设卡门禁：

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

## 导出与证书边界 {#export-and-certificate-boundaries}

`verum export` 目前仅启用两个目标：`--to typed-ir`（带版本的类型化 AST）与 `--to owl2-fs`（OWL 2 函数式语法）。外部证明目标（`coq`、`lean`、`dedukti`、`agda` 与 `metamath`）会在写入任何输出前以失败闭合方式拒绝（退出码 `106`），且 `isabelle` 并非可识别的 CLI 目标。具体的拒绝策略与准入标准见[证明导出](./proof-export.md)。

使用 `verum export --to owl2-fs --with-provenance` 导出 OWL 2 本体时，附带的 `<output>.provenance.json` 旁路文件会将每个声明的 `framework_name` 与 `framework_citation` 记录为归属元数据（而非经过回放的证明证书）。在极简原生证书演算（`.vproof` / `verum-native/1`）中不存在框架公理构造子——任何假定前提都必须在闭合判断中显式陈述，或在独立配置下进行检查。

## 分层定理标签 {#stratified-theorem-tags}

对于需要区分*严格（rigorous）*、*框架条件性（framework-conditional）*与*分层（stratified）*定理的语料库，工作流程如下：

1. 严格核心定理本身不带 `@framework`，并且仅依赖标记了 `@framework` 的公理。
   该证明的强度等同于所引用的结论。
2. 框架条件性定理自身携带 `@framework` 标记，
   使使用者一目了然地看到它以 X 为条件。
3. 分层定理列出每一条相关标记，而审计输出让分层检查只需一次简单的 `grep`。

该约定确保：任何审阅者都能在几秒内看到每条定理的可信基，且来源信息永不泄露缺失。

## 与可信内核的交互 {#interaction-with-the-trusted-kernel}

在原生具名项检查器中，`infer` 会在提供的 `AxiomRegistry` 中按名称解析 `CoreTerm::Axiom`。
查找成功时返回注册表中存储的类型；未知名称则会失败。
当当前定理和已注册公理都具有坐标时，检查器还会应用坐标策略。
此项使用的授权来自已注册的声明，而引文记录了假定的来源。
[检查 API](../architecture/verification-pipeline.md#checking-apis)

## IOU 公理注册表——内核规则信任扩展 {#the-iou-axiom-registry-kernel-rule-trust-extension}

标记为 `@framework` 的用户声明记录了证明所作的假定。
内核规则清单描述了哪些推理规则具有抽象模式，以及这些规则仍有哪些义务未完结。
导出器会读取 `verum_kernel::soundness` 中的 `canonical_rules()`。

| 状态 | 清单记录的内容 |
|---|---|
| `Proved` | 针对所导出类型化关系的局部规则模式推导。 |
| `UnverifiedFrameworkReference` | 上游引用，附带 `lemma_path`、`framework` 和 `citation`。其对当前实现的适用性仍属未定状态。 |
| `Admitted` | 显式未解决的规则义务及其原因。导出器会省略该定理。具名 IOU 清单可通过 `iou_axiom_specs()` 获取。 |
| `Unsupported` | 可执行的拒绝或没有原生规则的推理。 |
| `ModelUnavailable` | 其所需证据在导出中缺失的原生判断。 |

例如，带引用的七条依赖函数和偶对规则在 Lean 和 Coq 模型中都有构造子证明。
应用其中一条构造子即可证明所声明的模式。将引用的上游结论导入并实例化到具体检查器上将是另一项独立的证明。
`K_FwAx` 本身处于 `ModelUnavailable` 状态，因为导出中缺乏原生检查器所使用的权威注册表查找和坐标策略。

### `--trust-extension-report` 审计 {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json` 会列出规则分类、引用和原因。
38 条记录中包含 21 条分类为 `Proved`、7 条未验证引用、5 条不支持的规则以及 5 条模型之外的原生判断。
显式 `Admitted` 计数与具名 IOU 列表当前均为零。这两项计数仅涵盖通过该机制注册的显式假定。
外部回放对每个后端具有不同的覆盖范围。[外部证明器验证](../architecture/external-prover-verification.md)

## 完整示例——桥接两个证明系统 {#worked-example-bridging-two-proof-systems}

```verum
// 文件：src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// HTT 意义下的 Grothendieck 景。
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// HTT 6.2.2.7 公理——核心结论。
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// 使用该公理的定理。其本身未标记 @framework——
/// 它在 Verum 中*以*已注册公理为模是严格的，
/// 且传递依赖对 `verum audit --framework-axioms` 可见。
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

对该文件运行 `verum audit --framework-axioms` 会输出：

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

——这正是外部审阅者在认可 `bures_topology_is_topos` 为有效结论之前所需的全部可信边界信息。

## 另请参阅 {#see-also}

- **[渐进式验证](/zh/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  ——在 13 策略光谱的语境中介绍该属性的章节。
- **[架构 → 可信内核](/zh/docs/architecture/verification-pipeline#trusted-kernel)**
  ——`AxiomRegistry::register` 如何接入 LCF 检查循环。
- **[契约](/zh/docs/verification/contracts)**——公理声明所使用的 `requires` / `ensures` 语法。
- **[证明](/zh/docs/verification/proofs)**——在策略脚本中通过 `apply` 应用公理。
