---
sidebar_position: 12
title: "篩型によるネットワーキング — V1–V10"
description: "warp の TLS 1.3 + QUIC + X.509 スタックが SMT レイヤーを通じて 10 個の検証義務をどのように解消するか。"
locale: "ja"
canonicalId: "verification/networking"
canonicalSha256: "41becc62dcd2315f"
slug: "/ja/docs/verification/networking"
---

# 篩型によるネットワーキング — V1–V10 {#refinement-typed-networking-v1-v10}

純粋な Verum 製 TLS 1.3 + QUIC + X.509 スタック（コードネーム **warp**）は、その設計上成り立つことが要求される **10 個**の検証義務を備えています。それぞれが呼び出し箇所で篩型付けされているため、SMT レイヤーがコンパイル時にそれらを解消します — これらはランタイムのアサーションでも、ユニットテストでもありません。

10 個の義務は、スタックが周囲のネットワークに対して維持しなければならないプロトコル正当性コントラクトに由来します。すなわち、TLS 1.3 ハンドシェイク状態機械の整形式性、QUIC パケット番号の単調性、輻輳制御における非退化ウィンドウ境界、アンチアンプリフィケーション記帳、AEAD シーケンスの狭義単調性、トランスポートパラメータ境界、および X.509 チェーン検証です。以下のマトリクスでは、それぞれの名称と証明へのリンクを示しています。

このページでは、各義務をその定理ファイル、コントラクトを運ぶ型、およびソルバーが使用する証明タクティクに対応付けます。

## 解消マトリクス {#discharge-matrix}

| 定理 | 主題 | ファイル | 証明時間 |
|:------:|---------|------|:----------:|
| V1 | TLS 1.3 `derive_secret` ラベルの相違性 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | KeyUpdate 世代の単調性 | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | `AckRanges.insert` の不変条件保存 | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | PN 空間ごとの `next_pn > largest_acked` | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | アクティブ CID 数 ≤ 上限 | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | パス増幅率 ≤ 受信バイト数の 3 倍 | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | AEAD `seq` の狭義単調性 | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | トランスポートパラメータ境界 | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | X.509 チェーン検証 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## 定理の解消方法 {#how-a-theorem-is-discharged}

標準的なパターンとして、ACK 範囲の不変条件である **V3** を取り上げます。

`AckRanges` 型は、自身の不変条件を篩（refinement）の中に保持します。

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // 狭義降順、間隔 ≥ 2
```

:::note{title="`@forall` は誤った綴りであり、`forall` が正しい構文です"}

このページの以前のリビジョンでは `@forall … => …` と書かれており、当時の警告にはこれがパースできないこと（`error<E018>: expected identifier or keyword after @`）が記録されていました。その事実自体は正しかったのですが、その綴りはこの言語のものではありませんでした。

```
grep -rn '@forall' grammar/ core/ vcs/
# 1 件だけヒットするが、それは以下で引用するまさにその仕様内のコメントであり、
# 量化形式について「List 上の @forall が必要」と述べている — 実装ではなく願望である
```

その 1 件のヒットは、件数を数えるのではなく実際に読んでみる価値があります。存在の痕跡だけでは何も証明になりません。ここでその語が出現するのは、まさにコメントがそれを要望しているからです。

当時の警告が誤っていたのはその結論です。プレフィックスなしの形式**こそが**構文です。`forall i in 0..n. p` は、`requires`、`ensures`、型上の `where` 節、および `@verify(...)` の内側でパースされます。本ページの 8 箇所はいずれも現在は `forall … .` となっており、コードブロックはコンパイルできます。

反対側からの注意点が 1 つ残ります。適合性スイート（conformance suite）の `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` では、量化形式ではなく 2 つの具体的な範囲に対する対ごとのステップを記述しています。Z3 が解消するのは (i, i+1) ステップであり量化子ではないためです。パースできることと証明できることは別の問題であり、この注記は前者のみに関するものです。

:::

`AckRanges.insert(pn)` は事後条件を伴います。

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` はこの義務を次のように宣言します。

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

`well_formed` は、その型が保持しているのと同じ `forall` 述語です。検証器は `insert`（`core/net/quic/ack_ranges.vr` に配置）の AST を取得し、`verum_smt::backend` を介してエンコードし、`(ranges, pn)` 上の検証条件 (VC) を出力します。コンパイラは [`verification/smt-routing`](/ja/docs/verification/smt-routing) の `refinement_reflection` 戦略を通じてルーティングし、`unsat`（事後条件の否定が充足不能）を返します。これが妥当性の証明となります。

## V7 の詳細 — アンチアンプリフィケーション {#v7-in-detail-anti-amplification}

`Path` は `bytes_sent` と `bytes_received` を追跡し、送信の可否を制御します。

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

V7 が述べるのは、パスが未検証（unvalidated）である間、`bytes_sent` を 3 倍の上限を超える値に押し上げる場合、`can_send` は `Ok(_)` を返せないということです。ソルバーは、含意 `requested ≤ 3*bytes_received - bytes_sent`（Ok を返す唯一の分岐）を証明することでこれを解消します。

ランタイム側の対となるテスト `path_anti_amp.vr` では、目視による二重チェック（多層防御）のために、多数の挿入シーケンスを通じて同じ性質を検証しています。

## V10 — X.509 チェーン {#v10-x-509-chain}

10 個の中で最も構造的な定理です。`VerifiedChain` は以下を保持します。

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

3 つの部分条件から成ります。非空であること、隣接するすべての辺で署名が有効であること、そしてアンカーがトラストストアに含まれていることです。`chain.validate(chain, &trust)` は戻り値型が篩型化された `VerifiedChain` である構成的関数であるため、これを呼び出してアンラップすること自体が証明成果物となります。

## 依存関係 {#dependencies}

各検証呼び出しは、言語の型付き AST エンコーディングを法とした QF_AUFLIA 上の SMT レイヤーを通じてルーティングされます。背景資料：

- [検証パイプライン](/ja/docs/architecture/verification-pipeline)
- [SMT ルーティング](/ja/docs/verification/smt-routing) — SMT、refinement reflection、およびフォールバック抽象解釈器の使い分け。
- [反例](/ja/docs/verification/counterexamples) — コード変更後にこれらの定理のいずれかが解消に失敗した際、`unsat` 以外の失敗結果をどのように読むか。

## ローカルでの再現 {#reproducing-locally}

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

基盤モジュールへの変更後にこれら 10 個のいずれかが `verify-fail` に転じた場合、その変更は型エラーと同じ規律でコンパイル時に拒否されます。CI ゲートはすべてのコミットにおいて `warp` ネットワーキングコーパスに対して各義務を実行します。

## 関連項目 {#see-also}

- [QUIC リファレンス](/ja/docs/stdlib/net/quic/) — 各定理が適用されるモジュール構造。
- [TLS 1.3 リファレンス](/ja/docs/stdlib/net/tls/) — ハンドシェイク側。
