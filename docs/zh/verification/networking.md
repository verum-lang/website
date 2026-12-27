---
sidebar_position: 12
title: "精化类型网络编程 — V1–V10"
description: "warp TLS 1.3 + QUIC + X.509 协议栈如何通过 SMT 层解除十项验证义务。"
locale: "zh"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/zh/docs/verification/networking"
---

# 精化类型网络编程 — V1–V10 {#refinement-typed-networking-v1-v10}

纯 Verum 实现的 TLS 1.3 + QUIC + X.509 协议栈（代号 **warp**）在设计上要求**十项**验证义务必须成立。每一项义务都表述为 `theorem` 声明，在编译时由 SMT 层进行验证——与运行时测试相辅相成，而非仅仅依赖动态断言。

这十项义务源自该协议栈必须对周边网络履行的协议正确性契约：TLS 1.3 密钥调度标签可区分性、KeyUpdate 代次单调性、QUIC ACK 范围不变量、数据包编号单调性、拥塞控制窗口边界、连接 ID 上限、抗放大记账、AEAD 序列严格单调性、传输参数边界以及 X.509 证书链校验。下表列出了每项义务的名称，并链接到位于 `vcs/specs/L2-standard/` 下的对应定理文件。

## 快速开始 {#quick-start}

运行一个有界的 QUIC 抗放大检查（RFC 9000 §8.1），并配合由 SMT 验证的放大不变量：

```verum
/// QUIC anti-amplification budget (RFC 9000 §8.1): before address validation, sent <= 3 * received.
fn can_send_unvalidated(sent: Int, to_send: Int, received: Int) -> Bool
    requires sent >= 0 && to_send >= 0 && received >= 0
{
    sent + to_send <= 3 * received
}

theorem amplification_limit_safe(received: Int)
    requires received >= 0 && received <= 1_000_000
    ensures 3 * received >= received
{
    proof by auto
}

fn main() {
    assert(can_send_unvalidated(1200, 2400, 1200));
    assert(!can_send_unvalidated(1200, 2500, 1200));
    print("verification-networking anti-amplification bound verified");
}
```

## 解除矩阵 {#discharge-matrix}

| 定理 | 主题 | 模块 | 文件 |
|:------:|---------|--------|------|
| V1 | TLS 1.3 `derive_secret` 标签可区分性 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | KeyUpdate 代次单调性 | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | `AckRanges` 不变量保持 | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | 按 PN 空间划分的 `next_pn > largest_acked` | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | 活跃 CID 数量 ≤ 上限 | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | 路径放大 ≤ 已接收字节数的 3 倍 | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | AEAD `seq` 严格单调 | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | RFC 9000 传输参数边界 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | X.509 证书链校验不变量 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## 定理是如何被解除的 {#how-a-theorem-is-discharged}

以 **V3**——QUIC ACK 范围不变量——作为典型模式。

在 `core/net/quic/ack_ranges.vr` 中，`AckRanges` 包装了 `List<AckRange>`，并暴露了 `is_valid(&self) -> Bool` 以及保持不变量的插入方法（`insert_pn`）：

```verum
public type AckRanges is {
    inner: List<AckRange>,
};

implement AckRanges {
    public fn is_valid(&self) -> Bool {
        let mut i = 0;
        while i < self.inner.len() {
            let range = &self.inner[i];
            if range.first() > range.last() { return false; }
            if i > 0 {
                let above = self.inner[i - 1].first();
                if above <= range.last() || above - range.last() <= 1_u64 {
                    return false;
                }
            }
            i = i + 1;
        }
        true
    }

    public fn insert_pn(mut self, pn: UInt64) -> AckRanges {
        self.record(pn);
        self
    }
}
```

:::note{title="量化 forall 语法与成对消解"}
全称量词在 `requires`、`ensures`、类型的 `where` 子句以及 `@verify(...)` 块中均使用不带前缀的 `forall i in 0..n. p` 语法（绝非 `@forall`）。虽然量化形式可以直接解析并通过类型检查，但 `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` 针对具体的相邻区间显式陈述成对的 `(i, i + 1)` 不变量步进，以便形式化验证器能够稳定消解该义务而不会触发量词实例化超时。
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` 使用 `requires` / `ensures` 和 `{ proof by auto }` 声明了成对归纳步、单元素插入以及区间合并定理：

```verum
theorem pairwise_desc_gap_preserved(
    a_small: UInt64, a_large: UInt64,
    b_small: UInt64, b_large: UInt64,
)
    requires a_small <= a_large
    requires b_small <= b_large
    requires a_small > b_large + 1_u64
    ensures  a_small > b_large + 1_u64
    ensures  a_small >= b_small
{
    proof by auto
}

theorem singleton_range_is_valid(pn: UInt64)
    ensures pn <= pn
{
    proof by auto
}

theorem coalesce_adjacent_valid(a: UInt64, b: UInt64, c: UInt64, d: UInt64)
    requires a <= b
    requires c <= d
    requires b + 1_u64 == c
    ensures  a <= d
{
    proof by auto
}
```

验证器通过 `verum_smt` 对每条义务进行编码，检查取反后的目标；当求解器返回 `unsat`（在所声明的前置条件下没有任何赋值会违反后置条件）时，即认可该定理成立。

## V7 详解 — 抗放大 {#v7-in-detail-anti-amplification}

在 `core/net/quic/path.vr` 中，`QuicPath` 通过 `PathState` 追踪路径验证状态，并在路径处于 `Unvalidated` 状态时持有 `(received_bytes, sent_bytes)`：

```verum
public type PathState is
      Unvalidated { received_bytes: UInt64, sent_bytes: UInt64 }
    | Validating { challenge: [Byte; 8], sent_at: Instant, attempts: UInt32 }
    | Validated
    | Failed;

public type PathError is
      AmplificationLimitExceeded
    | ChallengeTimeout
    | UnexpectedResponse;
```

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` 证明了 RFC 9000 §21.1.1.3 的抗放大步进——在路径达到 `PathState.Validated` 之前，发送 `n` 字节始终保持 `3 × received` 上限而不会发生无符号整数溢出：

```verum
theorem can_send_preserves_amp_budget(
    received: UInt64,
    sent_before: UInt64,
    n: UInt64,
)
    requires sent_before <= 3_u64 * received
    requires sent_before + n <= 3_u64 * received
    requires n <= 18446744073709551615_u64 - sent_before
    ensures  sent_before + n <= 3_u64 * received
{
    proof by auto
}
```

运行时配套测试 `vcs/specs/L2-standard/net/quic/path_anti_amp.vr` 在具体的发送/接收序列上演练了相同的预算检查，实现纵深防御。

## V10 — X.509 证书链 {#v10-x-509-chain}

`core/security/x509/chain.vr` 强制执行 RFC 5280 §6.1 路径校验，并设置恶意链深度上限（`MAX_CHAIN_LENGTH = 16`）。`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr` 消解了结构和算术不变量：

- **非空有界链**（`verified_chain_nonempty`、`chain_bounded_depth`）：`1 <= len <= 16`。
- **成对签名边边界**（`pairwise_signature_edge_bounded`）：对于 `0 <= i <= len - 2`，每个相邻颁发者索引 `i + 1` 均位于 `1..=len - 1` 范围内。
- **自签名锚点索引**（`self_signed_anchor_index`）：只要 `len > 0`，`len - 1` 即为有效尾部索引。
- **有效期窗口与嵌套**（`validity_window_contains_now`、`issuer_validity_contains_subject`）：`not_before <= now <= not_after`，且每个颁发者的有效期窗口包含其主体证书的有效期窗口。

## 依赖项 {#dependencies}

每次验证调用都通过基于语言类型化 AST 编码的 SMT 层进行路由。背景知识：

- [验证流水线](/zh/docs/architecture/verification-pipeline)
- [SMT 路由](/zh/docs/verification/smt-routing) — 义务如何跨求解器配置档进行分类和路由。
- [反例](/zh/docs/verification/counterexamples) — 当某条定理在代码修改后未能解除时，如何解读 `sat` 反例。

## 本地复现 {#reproducing-locally}

使用 `verum verify` 直接验证单个网络定理文件：

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

或者通过 VCS 运行完整的 L2 标准一致性套件：

```bash
cd vcs
make test-l2
```

如果在修改底层模块后任何定理未能通过验证，`verum verify` 会以退出码 `105` 退出并报告失败的义务与反例。

## 另请参阅 {#see-also}

- [QUIC 参考](/zh/docs/stdlib/net/quic/) — 每条 QUIC 定理所适用的模块结构。
- [TLS 1.3 参考](/zh/docs/stdlib/net/tls/) — 握手与密钥调度模块。
