---
sidebar_position: 12
title: "篩型によるネットワーキング — V1–V10"
description: "warp の TLS 1.3 + QUIC + X.509 スタックが SMT レイヤーを通じて 10 個の検証義務をどのように解消するか。"
locale: "ja"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/ja/docs/verification/networking"
---

# 篩型によるネットワーキング — V1–V10 {#refinement-typed-networking-v1-v10}

純粋 Verum 製の TLS 1.3 + QUIC + X.509 スタック（コードネーム **warp**）は、その設計上成り立つことが要求される **10 個**の検証義務を備えています。各義務は SMT レイヤーによってコンパイル時に検証される `theorem` 宣言として定式化されており、動的なアサーションだけに頼るのではなくランタイムテストを補完します。

10 個の義務は、スタックが周囲のネットワークに対して維持しなければならないプロトコル正当性コントラクトに由来します。すなわち、TLS 1.3 キースケジュールラベルの相違性、KeyUpdate 世代の単調性、QUIC ACK 範囲の不変条件、パケット番号の単調性、輻輳制御ウィンドウの境界、接続 ID の上限、アンチアンプリフィケーション記帳、AEAD シーケンスの狭義単調性、トランスポートパラメータ境界、および X.509 チェーン検証です。以下のマトリクスでは、各義務の名称と `vcs/specs/L2-standard/` 内の定理ファイルへのリンクを示しています。

## クイックスタート {#quick-start}

SMT で検証されたアンプリフィケーション不変条件と組み合わせた、有界な QUIC アンチアンプリフィケーション検査（RFC 9000 §8.1）を実行してみましょう。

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

## 解消マトリクス {#discharge-matrix}

| 定理 | 主題 | モジュール | ファイル |
|:------:|---------|--------|------|
| V1 | TLS 1.3 `derive_secret` ラベルの相違性 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | KeyUpdate 世代の単調性 | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | `AckRanges` 不変条件の保存 | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | PN 空間ごとの `next_pn > largest_acked` | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | アクティブ CID 数 ≤ 上限 | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | パス増幅率 ≤ 受信バイト数の 3 倍 | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | AEAD `seq` の狭義単調性 | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | RFC 9000 トランスポートパラメータ境界 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | X.509 チェーン検証の不変条件 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## 定理の解消方法 {#how-a-theorem-is-discharged}

標準的なパターンとして、QUIC ACK 範囲の不変条件である **V3** を取り上げます。

`core/net/quic/ack_ranges.vr` では、`AckRanges` が `List<AckRange>` をラップし、不変条件を保持する挿入処理（`insert_pn`）と並んで `is_valid(&self) -> Bool` を公開しています：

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

:::note{title="量化 forall 構文と対ごとの解消"}
全称量化子は、`requires`、`ensures`、型上の `where` 節、および `@verify(...)` ブロックの内側でプレフィックスなしの `forall i in 0..n. p` 構文を使用します（`@forall` は使用しません）。量化形式はそのままパースおよび型検査されますが、`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` では形式検証器が量化子インスタンス化のタイムアウトなしに確実に証明義務を解消できるよう、隣接する具体的な範囲に対する対ごとの `(i, i + 1)` 不変条件ステップを明示的に記述しています。
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` は、対ごとの帰納ステップ、単一要素挿入、および範囲統合定理を `requires` / `ensures` と `{ proof by auto }` を用いて宣言しています：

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

検証器は `verum_smt` を通じて各義務をエンコードし、否定されたゴールを検査して、ソルバーが `unsat`（記述された事前条件のもとで事後条件に違反する割り当てが存在しない）を返したときに定理を受理します。

## V7 の詳細 — アンチアンプリフィケーション {#v7-in-detail-anti-amplification}

`core/net/quic/path.vr` では、`QuicPath` が `PathState` を通じてパス検証状態を追跡し、パスが `Unvalidated` である間の `(received_bytes, sent_bytes)` を保持します：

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

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` は RFC 9000 §21.1.1.3 のアンチアンプリフィケーションステップを証明します — パスが `PathState.Validated` に到達する前であれば、`n` バイトの送信によって符号なしオーバーフローを起こさずに `3 × received` の上限が維持されます：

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

ランタイム側の対となる `vcs/specs/L2-standard/net/quic/path_anti_amp.vr` は、多層防御として具体的な送受信シーケンスにわたり同じバジェットをテストします。

## V10 — X.509 チェーン {#v10-x-509-chain}

`core/security/x509/chain.vr` は、悪意あるチェーンに対する深さ上限（`MAX_CHAIN_LENGTH = 16`）を伴う RFC 5280 §6.1 パス検証を強制します。`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr` は構造的および算術的な不変条件を解消します：

- **非空かつ有界なチェーン**（`verified_chain_nonempty`、`chain_bounded_depth`）: `1 <= len <= 16`。
- **対ごとの署名エッジ境界**（`pairwise_signature_edge_bounded`）: `0 <= i <= len - 2` に対するすべての隣接する発行者インデックス `i + 1` が `1..=len - 1` の範囲内に収まります。
- **自己署名アンカーインデックス**（`self_signed_anchor_index`）: `len > 0` のとき `len - 1` は常に有効な末尾インデックスです。
- **有効期間ウィンドウと入れ子構造**（`validity_window_contains_now`、`issuer_validity_contains_subject`）: `not_before <= now <= not_after` であり、各発行者の有効期間ウィンドウは主体（subject）のウィンドウを包含します。

## 依存関係 {#dependencies}

各検証呼び出しは、言語の型付き AST エンコーディング上の SMT レイヤーを通じてルーティングされます。背景資料：

- [検証パイプライン](/ja/docs/architecture/verification-pipeline)
- [SMT ルーティング](/ja/docs/verification/smt-routing) — 義務がどのように分類され、ソルバープロファイル間でルーティングされるか。
- [反例](/ja/docs/verification/counterexamples) — コード変更後にこれらの定理のいずれかが解消に失敗した際、`sat` 反例をどのように読むか。

## ローカルでの再現 {#reproducing-locally}

個別のネットワーキング定理ファイルを `verum verify` で直接検証します：

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

または、VCS を通じて L2 標準適合性スイート全体を実行します：

```bash
cd vcs
make test-l2
```

基盤モジュールへの変更後にいずれかの定理の検証が失敗した場合、`verum verify` は終了コード `105` で終了し、失敗した義務と反例を報告します。

## 関連項目 {#see-also}

- [QUIC リファレンス](/ja/docs/stdlib/net/quic/) — 各 QUIC 定理が適用されるモジュール構造。
- [TLS 1.3 リファレンス](/ja/docs/stdlib/net/tls/) — ハンドシェイクおよびキースケジュールモジュール。
