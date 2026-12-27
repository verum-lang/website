---
sidebar_position: 14
title: 增量验证缓存
description: "Verum 文档：增量验证缓存。"
locale: "zh"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/zh/docs/tooling/incremental-cache"
---

# `verum cache-closure` — 按定理粒度的增量验证缓存 {#verum-cache-closure-per-theorem-incremental-verification-cache}

对于包含数百条定理的语料库（典型研究语料库的规模在 30 到 1000+ 条定理之间），每次保存都执行全量重新检查是不可接受的。Verum 的**闭包哈希增量缓存**会在磁盘上存储按定理粒度的 `(fingerprint → verdict)` 记录；当一次验证运行命中状态为 `Ok` 的指纹时，就会完全跳过内核 / SMT 重新检查。

## 快速开始 {#quick-start}

通过 `@const fn` 计算确定性的编译期指纹常量，并在运行时确认结果一致：

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## 心智模型 {#mental-model}

每条定理都有一个带类型的**闭包指纹**：

```text
ClosureFingerprint = blake3(
    kernel_version       // 按 Verum 内核发行版固定
    +  signature         // 定理签名载荷
    +  body              // 证明体载荷
    +  citations         // 排序并去重后的 @framework 引用
)
```

当发生以下情况时，指纹会发生变化：

- 定理签名发生变化（重命名、添加 `requires` 子句、修改返回类型）。
- 证明体发生变化（添加策略、替换 `apply` 目标）。
- 传递性的 `@framework(name, "citation")` 引用集合发生变化（哈希前会先排序并去重——顺序无关）。
- **内核版本发生变化。** 对内核规则的任何修改都会改变固定的内核版本号，从而无条件使所有缓存失效——因为信任边界已经发生改变。

缓存查询会返回一个带类型的**决策**：

| 决策 | 含义 |
|---|---|
| `Skip` | 指纹匹配，且缓存的判定结果为 Ok —— 完全跳过内核重新检查。 |
| `Recheck (no_cache_entry)` | 首次遇到该定理。 |
| `Recheck (fingerprint_mismatch)` | 自写入缓存以来该定理已发生变化。 |
| `Recheck (kernel_version_changed)` | 内核版本漂移 —— 整个缓存失效。 |
| `Recheck (previous_verdict_failed)` | 缓存的判定结果为失败；必须重新确认（内核可能已学到新规则）。 |

每次重新检查都可以**追溯到具体原因** —— 不存在静默回退。这是该契约的核心。

## 生产环境接入 {#production-wiring}

该缓存已接入 `verum verify` 的定理证明流水线，由两个标志控制：

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — 启用缓存。默认关闭。
- `--closure-cache-root <PATH>` — 覆盖缓存根目录，并隐式启用 `--closure-cache`。在 CI 中的标准用法是将其指向共享的 NFS 路径，使多个代理能够复用缓存的判定结果。

未设置时，缓存根目录默认为：

```
<input.parent>/target/.verum_cache/closure-hashes/
```

—— 与 Verum 的 `target/` 构建输出布局保持一致。

验证运行摘要中会包含一行缓存命中率信息：

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

闭包缓存通过 CLI 标志进行配置（`verum verify` 上的 `--closure-cache` 与 `--closure-cache-root`，以及 `verum cache-closure` 上的 `--root`）。`verum.toml` 的 `[verify]` 配置节**不**定义 `closure_cache_*` 键；其中的 `cache_dir`、`cache_max_size`、`cache_ttl`、`distributed_cache` 与 `distributed_cache_trust` 键用于配置独立的通用验证缓存（参见[参考 → verum.toml](/zh/docs/reference/verum-toml)）。

## 子命令参考 {#subcommand-reference}

`verum cache-closure` 子命令是该缓存的检查与控制接口：

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` 用于覆盖默认缓存位置（默认值与验证侧标志相同）。如果根目录不存在，每个子命令都会自动创建它。

### `stat` {#stat}

汇总统计信息：

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` 和 `misses` 是由进程内缓存实例管理的实时计数器；`stat` 子命令报告的是**磁盘上**的状态加上存储的计数器（对于新创建的句柄，其初始值为 0 —— 它们主要用于验证流水线的单次运行遥测）。

### `list` {#list}

列出当前已缓存的所有定理名称，每行一个。

### `get <theorem>` {#get}

打印单条记录（指纹 + 判定结果）。纯文本格式：

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

若定理名称缺失，则返回非零退出码。

### `clear` {#clear}

移除所有条目。该操作是幂等的（清空空缓存时以退出码 0 退出，并输出 `cleared: 0`）。

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

探测缓存：针对给定的指纹报告 Skip / Recheck，而不实际调用内核。`signature` / `body` / `citations` 载荷会使用 blake3 进行哈希以生成指纹。任何稳定的繁饰后定理序列化形式均可工作（验证流水线会自动完成此过程）；在 CLI 中临时使用时，只需传入规范字符串即可。

`--kernel-version` 默认为当前运行的内核版本。

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## 验证契约 {#validation-contract}

<!-- 刻意不归属于单一命令：以下规则横跨该命令族的多个子命令，
     因此 CLI 标志门禁无法将它们作为单一命令的选项表来读取。 -->

| 规则 | 错误 |
|---|---|
| `--format` 不是 `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` 为空 | `--signature must be non-empty` |
| `decide --body` 为空 | `--body must be non-empty` |
| `get <theorem>` 缺失 | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` 不会失败（即使缓存根目录为空也会返回退出码 0 —— 它们会自动创建该目录）。

## 存储布局 {#storage-layout}

缓存在缓存根目录下为每条定理生成一个 JSON 文件：

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

文件名格式为 `<sanitized_name>-<short_blake3>.json`。名称会经过规范化处理（保留字母数字、`.`、`-`、`_`，其余字符替换为 `_`）；32 位的 blake3 后缀确保即使规范化后的词干发生冲突，不同名称仍会映射到不同的文件。

JSON 文件结构：

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

损坏或不可读的文件会被静默视为“无条目” —— 解析失败会优雅地降级为重新检查，而不会污染整次运行。

## 分布式缓存（CI） {#distributed-cache-ci}

对于需要共享缓存的 CI 代理，可将 `--closure-cache-root` 指向已挂载的 NFS 路径（或通过 `rsync` / 对象存储进行同步）：

```bash
# CI 代理 A，于 09:00 运行：
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# CI 代理 B，于 09:05 针对同一分支运行：
#   theorem 137 → SKIP（命中代理 A 运行产生的缓存）
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

共享根目录模式适用于任何提供 POSIX 目录的存储后端（本地磁盘、NFS、ZFS、EFS）。若需基于对象存储或 Redis 的验证缓存，请使用独立的 `verum verify --distributed-cache URL`（`[verify].distributed_cache`）缓存层。

## 缓存失效策略 {#cache-invalidation-policies}

缓存会自动使条目失效 —— 无需手动执行“过期条目”检测步骤。四个失效触发条件如下：

1. **内核版本漂移** — 任何存储的 `kernel_version` 与当前运行内核不一致的条目都会被视为 `Recheck`。内核规则的修改会递增版本号，因此用户在升级工具链时会自动重新验证。
2. **指纹不匹配** — 定理的签名、证明体或引用集合发生的任何变更都会产生新的指纹。
3. **先前的失败** — 缓存的 `Failed` 判定结果会在每次检查时重新运行。这是有意为之：内核可能已经学到了能够闭合此前未决义务的新规则；当工具链向前演进时，你不希望继续沿用旧的失败结论。
4. **手动 `clear`** — `verum cache-closure clear` 会移除所有条目；适合在针对全新构建进行基准测试前执行。

## 交叉引用 {#cross-references}

- **[验证 → CLI 工作流](/zh/docs/verification/cli-workflow)** — `verum verify` 命令的完整标志矩阵，包括 `--closure-cache` 集成。
- **[架构 → 增量编译](/zh/docs/architecture/incremental-compilation)** — 更广泛的增量编译流水线（构建缓存、VBC 缓存、证明缓存）。
- **[自动论文生成器](/zh/docs/tooling/auto-paper)** — 每条生成的定理都带有相同的闭包哈希，用于构建可复现性包络。
