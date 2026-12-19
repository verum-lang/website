---
sidebar_position: 12
title: "精化类型网络编程 — V1–V10"
description: "warp TLS 1.3 + QUIC + X.509 协议栈如何通过 SMT 层解除十项验证义务。"
locale: "zh"
canonicalId: "verification/networking"
canonicalSha256: "41becc62dcd2315f"
slug: "/zh/docs/verification/networking"
---

# 精化类型网络编程 — V1–V10 {#refinement-typed-networking-v1-v10}

纯 Verum 实现的 TLS 1.3 + QUIC + X.509 协议栈（代号 **warp**）在设计上要求**十项**验证义务必须成立。每一项都在调用点进行了精化类型约束，因此 SMT 层会在编译时解除它们——它们既不是运行时断言，也不是单元测试。

这十项义务源自该协议栈必须对周边网络履行的协议正确性契约：TLS 1.3 握手状态机良构性、QUIC 数据包编号单调性、拥塞控制非退化窗口边界、抗放大记账、AEAD 序列严格单调性、传输参数边界以及 X.509 证书链校验。下表列出了每一项义务并链接到其证明。

本页将每项义务映射到其定理文件、承载该契约的类型以及求解器使用的证明策略。

## 解除矩阵 {#discharge-matrix}

| 定理 | 主题 | 文件 | 证明耗时 |
|:------:|---------|------|:----------:|
| V1 | TLS 1.3 `derive_secret` 标签可区分性 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | KeyUpdate 代次单调性 | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | `AckRanges.insert` 不变量保持 | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | 按 PN 空间划分的 `next_pn > largest_acked` | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | 活跃 CID 数量 ≤ 上限 | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | 路径放大 ≤ 已接收字节数的 3 倍 | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | AEAD `seq` 严格单调 | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | 传输参数边界 | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | X.509 证书链校验 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## 定理是如何被解除的 {#how-a-theorem-is-discharged}

以 **V3**——ACK 范围不变量——作为典型模式。

`AckRanges` 类型在精化中携带了其不变量：

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // 严格递减，间隔 ≥ 2
```

:::note{title="`@forall` 是错误拼写；`forall` 才是真实语法"}

本页早期修订版本曾写为 `@forall … => …`，且当时此处的一条警告记录了它无法解析——`error<E018>: expected identifier or keyword after @`。这一点没错，因为该拼写并不属于这门语言：

```
grep -rn '@forall' grammar/ core/ vcs/
# 仅有一处命中，而且它正是下文所引规范中的一条注释，称量化形式
# “needs @forall over a List”——这只是一个愿望，而非产生式
```

这一处命中值得细读，而非仅仅计数。仅靠出现次数的指纹本身证明不了什么；在这里，该词出现恰恰是因为一条注释在请求它。

那条警告真正搞错的是结论。不带前缀的形式**正是**合法语法：`forall i in 0..n. p` 在 `requires`、在 `ensures`、在类型的 `where` 子句中以及在 `@verify(...)` 内部均可解析。本页的八处出现现在均为 `forall … .`，且这些代码块均可编译。

另一面还有一项注意事项仍需说明。一致性测试套件中的 `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` 是针对两个具体范围陈述成对步进，而非量化形式，因为 Z3 解除的是 `(i, i+1)` 步进而非量词本身。能否解析它与能否**证明**它是两个不同的问题，本注释仅讨论前者。

:::

`AckRanges.insert(pn)` 携带有后置条件：

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` 声明了该义务：

```verum
@verify(smt-backend)
theorem v3_insert_preserves_invariant
    (ranges: AckRanges, pn: UInt64) -> Bool
{
    let mut copy = ranges.clone();
    match copy.insert(pn) {
        Ok(_) => well_formed(&copy),
        Err(_) => true,
    }
}
```

`well_formed` 即该类型所携带的同一个 `forall` 谓词。验证器获取 `insert`（位于 `core/net/quic/ack_ranges.vr`）的 AST，通过 `verum_smt::backend` 对其编码，并发射关于 `(ranges, pn)` 的验证条件 (VC)。编译器通过来自 [`verification/smt-routing`](/zh/docs/verification/smt-routing) 的 `refinement_reflection` 策略进行路由并返回 `unsat`（后置条件的否定不可满足），即构成有效性证明。

## V7 详解 — 抗放大 {#v7-in-detail-anti-amplification}

`Path` 追踪 `bytes_sent` 和 `bytes_received` 并门控出站发送：

```verum
public type Path is {
    state:           PathState,
    bytes_sent:      UInt64,
    bytes_received:  UInt64,
    // ...
};

implement Path {
    public fn can_send(&self, requested: UInt64) -> Result<(), PathError>
        ensures match state {
            PathState.Validated => true,
            _ => self.bytes_sent + requested <= 3 * self.bytes_received,
        };
}
```

V7 指出：当路径尚未验证时，若会使 `bytes_sent` 超过 3 倍上限，则任何 `can_send` 都不能返回 `Ok(_)`。求解器通过证明蕴涵式 `requested ≤ 3*bytes_received - bytes_sent`（唯一返回 Ok 的分支）来解除该义务。

运行时配套测试：`path_anti_amp.vr` 通过数十个插入序列演练同一性质，实现人工复核级的纵深防御。

## V10 — X.509 证书链 {#v10-x-509-chain}

十项中最具结构性的一项。`VerifiedChain` 携带：

```verum
public type VerifiedChain is List<Certificate>
    where self.len() > 0
       && forall i in 0..self.len()-2.
              self[i+1].public_key.verify(
                  self[i].tbs_signed,
                  self[i].signature,
                  self[i].signature_alg)
       && (self[self.len()-1] in trust_store);
```

三个子条件：非空、每条相邻边签名有效、锚点位于信任库中。`chain.validate(chain, &trust)` 是返回类型为精化类型 `VerifiedChain` 的构造函数——因此调用它并解包即构成证明产物。

## 依赖项 {#dependencies}

每次验证调用都通过模语言类型化 AST 编码的 QF_AUFLIA 上的 SMT 层路由。背景知识：

- [验证流水线](/zh/docs/architecture/verification-pipeline)
- [SMT 路由](/zh/docs/verification/smt-routing) — 何时使用 SMT、精化反射或回退抽象解释器。
- [反例](/zh/docs/verification/counterexamples) — 当某条定理在代码修改后未能解除时，如何阅读 `unsat` 失败信息。

## 本地复现 {#reproducing-locally}

```bash
$ cd vcs
$ make test-l2-net
[…]
v1_derive_secret_theorem.vr      verify-pass   (2412 ms)
v2_key_update_theorem.vr         verify-pass   (2737 ms)
v3_ackranges_theorem.vr          verify-pass   (3104 ms)
v4_pn_monotonic_theorem.vr       verify-pass   (1851 ms)
v5_newreno_window_theorem.vr     verify-pass   (2189 ms)
v6_cid_cap_theorem.vr            verify-pass   (1923 ms)
v7_anti_amp_theorem.vr           verify-pass   (2037 ms)
v8_aead_seq_theorem.vr           verify-pass   (1647 ms)
v9_transport_params_theorem.vr   verify-pass   (2519 ms)
v10_chain_validation_theorem.vr  verify-pass   (3389 ms)
```

如果在修改底层模块后这十项中的任何一项翻转为 `verify-fail`，该变更会在编译时被拒绝——与类型错误的纪律完全相同。CI 门控在每次提交时都会针对 `warp` 网络语料库运行每项义务。

## 另请参阅 {#see-also}

- [QUIC 参考](/zh/docs/stdlib/net/quic/) — 每条定理所适用的模块结构。
- [TLS 1.3 参考](/zh/docs/stdlib/net/tls/) — 握手侧。
