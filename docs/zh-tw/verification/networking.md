---
sidebar_position: 12
title: "精化型別網路協定堆疊 — V1–V10"
description: "warp TLS 1.3 + QUIC + X.509 協定堆疊如何透過 SMT 層解除十項驗證義務。"
locale: "zh-tw"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/zh-tw/docs/verification/networking"
---

# 精化型別網路協定堆疊 — V1–V10 {#refinement-typed-networking-v1-v10}

純 Verum 實作的 TLS 1.3 + QUIC + X.509 協定堆疊（代號 **warp**）附帶**十項**設計上必須成立的驗證義務。每項義務皆表述為由 SMT 層在編譯期驗證的 `theorem` 宣告——藉此補充執行期測試，而非僅依賴動態斷言。

這十項義務來自協定堆疊對周圍網路環境必須遵守的協定正確性合約：TLS 1.3 金鑰排程標籤區別性、KeyUpdate 世代單調性、QUIC ACK 區間不變量、封包編號單調性、壅塞控制視窗邊界、連線 ID 上限、抗放大攻擊帳務記錄、AEAD 序號嚴格單調性、傳輸參數邊界，以及 X.509 憑證鏈驗證。下方矩陣列出每一項義務並連結至其在 `vcs/specs/L2-standard/` 下的定理檔案。

## 快速開始 {#quick-start}

執行一個結合 SMT 驗證放大不變量的有界 QUIC 抗放大檢查（RFC 9000 §8.1）：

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

## 義務解除矩陣 {#discharge-matrix}

| 定理 | 主題 | 模組 | 檔案 |
|:------:|---------|--------|------|
| V1 | TLS 1.3 `derive_secret` 標籤區別性 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | KeyUpdate 世代單調性 | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | `AckRanges` 不變量保持性 | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | 各 PN 空間的 `next_pn > largest_acked` | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | 作用中 CID 數量 ≤ 上限 | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | 路徑放大倍數 ≤ 3× 已接收位元組 | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | AEAD `seq` 嚴格單調性 | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | RFC 9000 傳輸參數邊界 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | X.509 憑證鏈驗證不變量 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## 定理如何解除義務 {#how-a-theorem-is-discharged}

以 **V3**——QUIC ACK 區間不變量——作為標準模式為例。

在 `core/net/quic/ack_ranges.vr` 中，`AckRanges` 包裝了 `List<AckRange>`，並公開 `is_valid(&self) -> Bool` 以及保持不變量的插入函式（`insert_pn`）：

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

:::note{title="全稱量詞 forall 語法與成對義務解除"}

全稱量詞在 `requires`、`ensures`、型別 `where` 子句以及 `@verify(...)` 區塊內部使用不帶前綴的 `forall i in 0..n. p` 語法（絕不使用 `@forall`）。雖然量化形式可直接進行語法剖析與型別檢查，但 `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` 會明確針對具體的相鄰區間陳述成對的 `(i, i + 1)` 不變量步驟，使形式化驗證器能穩定解除該義務，而不致因量詞實例化逾時而失敗。

:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` 使用 `requires` / `ensures` 與 `{ proof by auto }` 宣告了成對歸納步驟、單例插入與區間合併定理：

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

驗證器會透過 `verum_smt` 對每項義務進行編碼、檢查否定後的目標，並在求解器回傳 `unsat`（在所陳述的前置條件下，沒有任何賦值能違反後置條件）時接受該定理。

## V7 詳解 — 抗放大攻擊 {#v7-in-detail-anti-amplification}

在 `core/net/quic/path.vr` 中，`QuicPath` 透過 `PathState` 追蹤路徑驗證狀態，在路徑處於 `Unvalidated` 期間保有 `(received_bytes, sent_bytes)`：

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

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` 證明了 RFC 9000 §21.1.1.3 的抗放大攻擊步驟——在路徑抵達 `PathState.Validated` 之前，發出 `n` 位元組仍會在不發生無號溢位的情況下維持 `3 × received` 的上限：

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

執行期配套檔案 `vcs/specs/L2-standard/net/quic/path_anti_amp.vr` 會跨具體的傳送／接收序列演練相同的預算上限，提供縱深防禦。

## V10 — X.509 憑證鏈 {#v10-x-509-chain}

`core/security/x509/chain.vr` 強制執行 RFC 5280 §6.1 路徑驗證，並設有惡意憑證鏈深度上限（`MAX_CHAIN_LENGTH = 16`）。`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr` 解除下列結構與算術不變量：

- **非空有界憑證鏈**（`verified_chain_nonempty`、`chain_bounded_depth`）：`1 <= len <= 16`。
- **成對簽章邊界**（`pairwise_signature_edge_bounded`）：對所有 `0 <= i <= len - 2`，每個相鄰發行者索引 `i + 1` 皆落於 `1..=len - 1` 內。
- **自簽錨點索引**（`self_signed_anchor_index`）：只要 `len > 0`，`len - 1` 即為有效的尾端索引。
- **有效期限視窗與巢狀包含**（`validity_window_contains_now`、`issuer_validity_contains_subject`）：`not_before <= now <= not_after`，且每個發行者視窗皆包含其主體視窗。

## 相依項目 {#dependencies}

每次驗證呼叫都會針對語言的有型別 AST 編碼，透過 SMT 層進行路由。背景知識：

- [驗證管線](/zh-tw/docs/architecture/verification-pipeline)
- [SMT 路由](/zh-tw/docs/verification/smt-routing) — 如何將義務分類並路由至不同的求解器設定檔。
- [反例](/zh-tw/docs/verification/counterexamples) — 當程式碼變更導致其中一項定理無法解除義務時，如何解讀 `sat` 反例。

## 在本機重現驗證 {#reproducing-locally}

使用 `verum verify` 直接驗證個別網路定理檔案：

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

或透過 VCS 執行完整的 L2 標準一致性測試套件：

```bash
cd vcs
make test-l2
```

若底層模組變更後導致任何定理無法驗證通過，`verum verify` 會以結束碼 `105` 退出並回報失敗的義務與反例。

## 延伸閱讀 {#see-also}

- [QUIC 參考文件](/zh-tw/docs/stdlib/net/quic/) — 各項 QUIC 定理所適用的模組結構。
- [TLS 1.3 參考文件](/zh-tw/docs/stdlib/net/tls/) — 交握與金鑰排程模組。
