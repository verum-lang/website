---
sidebar_position: 12
title: "精化型別網路協定堆疊 — V1–V10"
description: "warp TLS 1.3 + QUIC + X.509 協定堆疊如何透過 SMT 層解除十項驗證義務。"
locale: "zh-tw"
canonicalId: "verification/networking"
canonicalSha256: "e31a8992e63afe61"
slug: "/zh-tw/docs/verification/networking"
---

# 精化型別網路協定堆疊 — V1–V10 {#refinement-typed-networking-v1-v10}

純 Verum 實作的 TLS 1.3 + QUIC + X.509 協定堆疊（代號 **warp**）附帶**十項**設計上必須成立的驗證義務。每項義務都在呼叫端透過精化型別約束，因此 SMT 層會在編譯期將其解除——它們既非執行期斷言，也不是單元測試。

這十項義務來自協定堆疊對周圍網路環境必須遵守的協定正確性合約：TLS 1.3 交握狀態機的良構性（well-formedness）、QUIC 封包編號的單調性、壅塞控制的非退化視窗邊界、抗放大攻擊帳務記錄、AEAD 序號的嚴格單調性、傳輸參數邊界，以及 X.509 憑證鏈驗證。下方矩陣列出每一項義務並連結至其證明檔案。

本頁將每項義務對應至其定理檔案、承載合約的型別，以及求解器所使用的證明策略。

## 義務解除矩陣 {#discharge-matrix}

| 定理 | 主題 | 檔案 | 證明耗時 |
|:------:|---------|------|:----------:|
| V1 | TLS 1.3 `derive_secret` 標籤區別性 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | KeyUpdate 世代單調性 | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | `AckRanges.insert` 不變量保持性 | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | 各 PN 空間的 `next_pn > largest_acked` | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | 作用中 CID 數量 ≤ 上限 | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | 路徑放大倍數 ≤ 3× 已接收位元組 | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | AEAD `seq` 嚴格單調 | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | 傳輸參數邊界 | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | X.509 憑證鏈驗證 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## 定理如何解除義務 {#how-a-theorem-is-discharged}

以 **V3**——ACK 區間不變量——作為標準模式為例。

`AckRanges` 型別在精化約束中承載其不變量：

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // strictly desc, gap ≥ 2
```

:::note{title="全稱量詞 `forall` 語法與成對義務解除"}

全稱量詞在 `requires`、`ensures`、型別 `where` 子句以及 `@verify(...)` 區塊內部使用不帶前綴的 `forall i in 0..n. p` 語法（絕不使用 `@forall`）。雖然量化形式可直接進行語法剖析與型別檢查，但 `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` 會明確針對具體的相鄰區間陳述成對的 `(i, i + 1)` 不變量步驟，使形式化驗證器能穩定解除該義務，而不致因量詞實例化逾時而失敗。

:::

`AckRanges.insert(pn)` 帶有後置條件：

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` 宣告了該義務：

```verum
@verify(formal)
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

`well_formed` 即是該型別所承載的同一個 `forall` 述詞。驗證器會取得 `insert` 的 AST（位於 `core/net/quic/ack_ranges.vr`），透過 `verum_smt::backend` 進行編碼，並針對 `(ranges, pn)` 發出驗證條件 (VC)。編譯器會路由至 [`verification/smt-routing`](/zh-tw/docs/verification/smt-routing) 中的 `refinement_reflection` 策略並傳回 `unsat`（後置條件的否定為不可滿足），這即代表有效性證明成立。

## V7 詳解 — 抗放大攻擊 {#v7-in-detail-anti-amplification}

`Path` 會追蹤 `bytes_sent` 與 `bytes_received`，並藉此管制外送封包的發射：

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

V7 的規定為：在路徑尚未通過驗證期間，若會導致 `bytes_sent` 超過 3 倍上限，則任何 `can_send` 呼叫都不可傳回 `Ok(_)`。求解器透過證明蘊涵關係 `requested ≤ 3*bytes_received - bytes_sent`（唯一會傳回 `Ok` 的分支）來解除此義務。

執行期配套測試：`path_anti_amp.vr` 會透過數十組插入序列演練相同性質，作為雙重人工檢視的縱深防禦。

## V10 — X.509 憑證鏈 {#v10-x-509-chain}

這是十項之中最具結構性的一項。`VerifiedChain` 承載以下約束：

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

包含三個子條件：非空、每條相鄰邊的簽章皆有效，以及錨點憑證位於信任存放區（trust store）中。`chain.validate(chain, &trust)` 是構造性函式，其傳回型別即為精化後的 `VerifiedChain`——因此呼叫該函式並解開結果本身就是證明產物。

## 相依項目 {#dependencies}

每次驗證呼叫都會針對語言的有型別 AST 編碼，透過 QF_AUFLIA 上的 SMT 層進行路由。背景知識：

- [驗證管線](/zh-tw/docs/architecture/verification-pipeline)
- [SMT 路由](/zh-tw/docs/verification/smt-routing) — 何時使用 SMT、精化反射（refinement reflection），或退回抽象直譯器。
- [反例](/zh-tw/docs/verification/counterexamples) — 當程式碼變更導致其中一項定理無法解除義務時，如何解讀非 `unsat` 失敗。

## 在本機重現驗證 {#reproducing-locally}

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

若底層模組變更後導致這十項中的任何一項轉為 `verify-fail`，該變更就會在編譯期遭到拒絕——其嚴格程度與型別錯誤完全相同。CI 關卡會在每次提交時針對 `warp` 網路語料庫執行每項驗證義務。

## 延伸閱讀 {#see-also}

- [QUIC 參考文件](/zh-tw/docs/stdlib/net/quic/) — 各項定理所適用的模組結構。
- [TLS 1.3 參考文件](/zh-tw/docs/stdlib/net/tls/) — 交握側實作。
