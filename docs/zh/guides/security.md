---
sidebar_position: 6
title: 安全性
description: 构建安全的 Verum 程序——以及需要注意的事项。
locale: "zh"
canonicalId: "guides/security"
canonicalSha256: "525a67b9c25b5720"
slug: "/zh/docs/guides/security"
---

# 安全性 {#security}

Verum 的类型系统与验证管线在构造层面消除了整类安全漏洞。本指南概览可用工具及仍需留意的残余风险。

:::caution{title="本指南的建议与当前构建的实际支持情况"}

下表列出了各原语当前可用的执行层级。

| 此处建议的特性 | 当前构建中的状态 |
|---|---|
| ML-DSA 签名、ML-KEM-768 密钥交换 | `core.security.pq` 中的纯 Verum FIPS 203 / 204 / 205 实现（请按算法验证目标执行层级）。 |
| X25519 密钥交换 | 公钥派生与共享密钥计算可在解释器中运行。这些公开调用的原生编译可能会在定长数组降级阶段中止。 |
| HKDF、HMAC、SHA-2 | 纯 Verum；已在解释器下验证；原生 AOT 执行存在定长数组降级限制。 |
| AES-128 / AES-256 分组密码 | 已在 Tier 0 与 Tier 1 AOT 下通过 FIPS-197 测试向量校验。 |
| ChaCha20、Poly1305 与各 AEAD 算法 | 纯 Verum；已在解释器下验证；原生 AOT 执行存在定长数组降级限制。 |

因此，关于 AEAD 的建议在设计层面成立，而当前仅能在 `verum run` 下运行。在针对此表中的任何一行制定规划前，请先查阅 [`security/overview`](/zh/docs/stdlib/security/overview)——该页记录了逐原语的实测状态，并随缺陷修复持续更新。

:::

## Verum 在构造层面防止的问题 {#what-verum-prevents-by-construction}

| 漏洞类别 | 防护机制 |
|---|---|
| 释放后使用（Use-after-free） | [CBGR（基于能力与代际的引用）](/zh/docs/language/cbgr)代际检查 |
| 双重释放（Double-free） | CBGR 追踪当前代际 |
| 空指针解引用 | 无 `null`；`Maybe<T>` 强制处理缺失情况 |
| 缓冲区溢出 | 带边界检查的索引访问；精化类型证明索引在合法范围内 |
| 整数溢出 | 显式的 `checked_*` / `saturating_*` / `wrapping_*` API |
| 未初始化内存读取 | `MaybeUninit<T>` + 逃逸检查 |
| 类型混淆 | 名义类型系统；仅允许显式转换 |
| 数据竞争 | `Send` / `Sync` 在编译期强制执行线程安全性 |
| Shell 命令注入 | `sh#"..."` 自动转义插值参数；`Command.new(...).arg(...)` 避免 Shell 解析 |
| SQL / HTML 注入 | 参数化查询 API（`core.database`）与显式 HTML 编码器（在默认 CLI 管线上仅 `json#` 和 `sh#` 执行解析期检查） |
| 反序列化不匹配 | 显式 `Deserialize` 实现结合精化类型 |
| 未校验的用户输入 | 精化类型强制在边界处完成校验 |

## 仍需工程纪律把关的事项 {#what-still-requires-discipline}

- **密码学正确性** —— 使用 [`core.security`](/zh/docs/stdlib/security/overview) 下经过审查的标准库密码学原语：用于认证加密的 [`aead`](/zh/docs/stdlib/security/aead)、用于 X25519 的 [`ecc`](/zh/docs/stdlib/security/ecc)、用于 ML-KEM / ML-DSA 的 [`pq`](/zh/docs/stdlib/security/pq)、用于 HKDF 的 [`kdf`](/zh/docs/stdlib/security/kdf)。切勿自行手写密码原语——选错分组模式或截断认证标签都会灾难性地削弱安全性。
- **恒定时间代码** —— 编译器默认不保证抗侧信道攻击能力。标准库密码原语在构造上满足恒定时间特性，且任何秘密字节比较都必须使用 [`core.subtle.constant_time.constant_time_eq`](/zh/docs/stdlib/subtle)。不要在你自己的代码中基于秘密字节进行分支跳转。
- **供应链信任** —— 有关 cog 签名与安全公告，请参阅[信任模型](/zh/docs/tooling/cog-packages#trust-model)。
- **资源耗尽** —— 防范通过内存、打开文件描述符或任务队列发起的拒绝服务（DoS）攻击。请使用有界通道、信号量与 `nursery` 限流。
- **业务逻辑缺陷** —— 验证证明的是*你写下的规范*；如果规范本身有误，证明也无能为力。请将经过验证的代码与充分的测试结合使用。

## 实用安全检查清单 {#practical-checklist}

### 输入处理 {#inputs}

- 所有外部输入均通过带精化类型的显式 `Deserialize` 实现解析；若为任意 JSON 结构，则使用 `Data` 配合显式校验。
- 通过 `core.text.regex` 显式校验正则表达式（默认 CLI 管线不会自动运行 `rx#` 校验）。
- 通过 `core.database` 使用参数化查询，而不要将不可信文本插值到 SQL 字符串中。
- 通过 `Command.new(...).arg(...)` 或 `sh#"..."` 带标签字面量（会自动转义插值）运行 Shell 命令——切勿拼接字符串。
- 渲染 HTML 前显式转义不可信文本。

### 常量时间检查与机密擦除示例 {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### 认证与授权 {#authentication-authorisation}

- 敏感操作要求声明 `using [Auth]`——不存在全局隐式认证。
- 使用受能力限制的类型：例如对禁止写入的视图使用 `Database with [Read]`。
- [`security.labels`](/zh/docs/stdlib/security/labels) 提供运行时密级标签及显式比对能力。请在应用策略中落实标签比对的结果；仅仅将值包裹在 `Labeled<T>` 中并不会自动限制其数据流向。
- 工作负载身份（K8s / 多集群 / 多云）—— [`security.spiffe`](/zh/docs/stdlib/security/spiffe) 提供基于 SPIFFE-ID 的 mTLS 及自动证书轮换。

### 密钥与机密信息 {#secrets}

- 切勿让机密信息进入日志与公开响应。运行时 `Labeled<T>` 标签并不会阻止日志器输出敏感数据。
- 对于持有密钥材料的类型，实现 `Drop` 并通过 [`core.subtle.zeroize`](/zh/docs/stdlib/subtle)（字节切片使用 `secure_zero`，`Text` 使用 `secure_zero_text`）在释放前将缓冲区清零。
- 从专用密钥库而非环境变量拉取机密信息：通过 [`security.secrets`](/zh/docs/stdlib/security/secrets) 接入 HashiCorp Vault、AWS Secrets Manager 或 GCP Secret Manager。
- 当密钥库不可用时，优先使用容器机密（container secrets）而非环境变量，优先使用环境变量而非磁盘明文文件。

### 密码学 {#crypto}

- **认证加密** —— 使用 AEAD 层：[AES-128/256-GCM 或 ChaCha20-Poly1305](/zh/docs/stdlib/security/aead)。切勿直接使用裸 AES 或裸 ChaCha20——它们缺乏认证保护。
- **数字签名** —— 后量子签名使用 [ML-DSA（后量子）](/zh/docs/stdlib/security/pq)；经典与遗留系统互操作使用纯 Verum 的 [Ed25519 与 ECDSA-P256](/zh/docs/stdlib/security/ecc)。
- **密钥交换** —— [X25519](/zh/docs/stdlib/security/ecc) 与 [ML-KEM-768](/zh/docs/stdlib/security/pq) 组成的后量子混合方案是 TLS 1.3 / QUIC 的默认配置。
- **密钥派生函数（KDF）** —— 使用 [HKDF-SHA-256 / -SHA-384 / -SHA-512](/zh/docs/stdlib/security/kdf) 从高熵输入密钥材料（IKM）派生密钥，并使用纯 Verum 的 [Argon2id (RFC 9106) 与 PBKDF2-SHA256](/zh/docs/stdlib/security/auth-primitives) 进行口令哈希（支持 OWASP 参数校验与 PHC 字符串编码）。
- **消息认证码（MAC）** —— [HMAC-SHA-256](/zh/docs/stdlib/mac) 是 Cookie 签名与令牌 MAC 的合适默认选项。务必使用 `constant_time_eq` 校验标签，切勿使用 `==`。
- **绝不**在未先清零的情况下在 `[Byte; N]` 与其他类型之间进行 `unsafe` 强制转换。

### 网络 {#network}

- **仅支持 TLS 1.3。** 位于 [`core.net.tls13`](/zh/docs/stdlib/net/tls/) 的纯 Verum TLS 协议栈在设计上仅支持 1.3；不存在 `tls12_fallback` 开关。客户端会检测 `ServerHello.random` 中的 RFC 8446 §4.1.3 降级哨兵值（`"DOWNGRD\x01"` / `"DOWNGRD\x00"`）并以 `ProtocolVersion` 错误中止连接。
- 显式加载系统信任库：`ClientOptions.with_system_trust()`（H3）或 `QuicClientOptions.with_system_trust()`——两者均封装了 `TrustStore.system()`，并在 macOS / Windows 后端失败时确定性地回退为空信任库。
- 证书固定（Pinning）：通过 `TrustStore.from_der(&[...])` 从固定的 DER 证书链构建 `TrustStore`，并直接通过 `ClientOptions.default().with_trust(store)`（HTTP/3）或 `QuicClientOptions.default().with_trust(store)`（QUIC）将其附加到配置中。
- 主机名校验 —— 在 `ClientOptions` / `QuicClientOptions` 内部默认启用（`verify_hostname: true`，在受控测试桩中可通过 `.with_verify_hostname(...)` 进行配置），遵循 RFC 6125 §6.4 SAN 匹配规则。**不支持**（已废弃）回退到 CN 匹配。
- [QUIC](/zh/docs/stdlib/net/quic/) 在路径验证完成前受限于 3× 已接收字节数的防放大上限（§21.1）；无需额外配置——该限制直接在 `path.vr` 中强制执行。
- 入站限流：使用 `Semaphore` 限制并发连接数，使用漏桶（leaky bucket）控制单 IP 吞吐量。

### 并发 {#concurrency}

- 使用带有 `on_error: cancel_all` 的 `nursery` 来界定任务树生命周期。
- 使用有界通道（`bounded(N)`）限制队列深度。
- 避免可变共享状态；优先采用消息传递。
- `@verify(static)` 会在编译期捕获 `Send` / `Sync` 违规。

### FFI {#ffi}

- 每个 `extern "C"` 块都必须附带边界契约（`requires`、`ensures`、`memory_effects`、`thread_safe`、`errors_via`、`@ownership`）。
- 输入指针：校验非空并进行长度边界检查。
- 输出指针：若在出错路径返回，请先清零。
- 跨越边界的字符串：使用 `Text.from_utf8`——它返回 `Result<Text, Utf8Error>`，从而将无效输入转化为必须显式处理的值。

### 验证 {#verification}

- 安全攸关代码：使用 `@verify(thorough)`。
- 安全关键引理：使用附带证明项的 `@verify(certified)`。
- 在 CI 中对任何涉及密码学、认证或裸内存操作的模块强制执行 `@verify(certified)`。

## 审计 {#auditing}

```bash
verum audit                      # 对照安全公告库扫描依赖
verum analyze --context          # 输出每个函数的能力上下文暴露面
verum analyze --escape           # 引用层级分布统计
verum analyze --refinement       # 精化 / 验证覆盖率
verum analyze --all              # 单次遍历完成全部分析
verum smt-stats                  # 上次构建的求解器路由统计
```

## 漏洞报告 {#reporting-vulnerabilities}

如发现 Verum 本身的安全问题，请发送含概念验证（PoC）的邮件至 `security@verum-lang.org`。团队遵循 90 天协调披露政策。

## 另请参阅 {#see-also}

- **[安全标准库](/zh/docs/stdlib/security)** —— 密级标签、安全区域。
- **[工具链 → cog 软件包 → 信任模型](/zh/docs/tooling/cog-packages#trust-model)** —— 供应链信任。
- **[验证 → thorough 策略](/zh/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** —— 求解器交叉验证。
- **[FFI](/zh/docs/language/ffi)** —— 边界契约。
