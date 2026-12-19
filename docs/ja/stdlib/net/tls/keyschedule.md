---
sidebar_position: 4
title: "TLS 1.3 キースケジュール（RFC 8446 §7）"
description: "HKDF-Expand-Label、Derive-Secret、および early → handshake → master → traffic シークレットチェーン。"
locale: "ja"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "61f112ef4db2be3b"
slug: "/ja/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 キースケジュール — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` は、型付きステージを備えた完全な early → handshake → application シークレットチェーンを実装します。スケジュールは 4 つのシークレット種別を経由します。

```
PSK?                           DHE?
  │                             │
  ▼                             ▼
EarlySecret ──────► HandshakeSecret ──────► MasterSecret
  │                             │                │
  │ binder_key                  │ c_hs_traffic   │ c_ap_traffic
  │ res/ext binder              │ s_hs_traffic   │ s_ap_traffic
  │ c_e_traffic                 │                │ exporter_master
  │ e_exp_master                │                │ resumption_master
```

すべての遷移は現在ステージの型上のメソッドです。最初に `EarlySecret.to_handshake_input()` を経由せずに `HandshakeSecret.client_traffic()` を呼び出すことはできません。

## HKDF-Expand-Label（§7.1） {#hkdf-expand-label-7-1}

```
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

API:

```verum
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};

let derived = hkdf_expand_label(
    HashKind.Sha256,
    secret_bytes,
    &LABEL_CLIENT_HS_TRAFFIC,      // "c hs traffic"
    transcript_hash.as_slice(),
    32,
)?;
```

`"c hs traffic"` に対するバイト単位の厳密な RFC 8446 §7.1 `HkdfLabel` ワイヤ表現:

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← "tls13 " ++ label の長さ (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 バイト
[0x20]                                         ← context の長さ = 32
[Hash(ClientHello || ServerHello)]             ← context バイト列
```

[`hkdf_expand_label_kat`](#references) および [`derive_secret_label_bytes`](#references) を参照してください。

## Derive-Secret（§7.1） {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

ラベルカタログ（`core.net.tls13.keyschedule.derive_secret`）:

| ラベル | 用途 |
|-------|---------|
| `"ext binder"` | 外部 PSK バインダー鍵 |
| `"res binder"` | 再開 PSK バインダー鍵 |
| `"c e traffic"` | クライアントアーリートラフィック（0-RTT） |
| `"e exp master"` | アーリーエクスポータマスター |
| `"c hs traffic"` | クライアントハンドシェイクトラフィック |
| `"s hs traffic"` | サーバーハンドシェイクトラフィック |
| `"c ap traffic"` | クライアントアプリケーショントラフィック |
| `"s ap traffic"` | サーバーアプリケーショントラフィック |
| `"exp master"` | エクスポータマスターシークレット |
| `"res master"` | 再開マスターシークレット |
| `"derived"` | ステージ間の転送ラベル |
| `"finished"` | Finished-MAC 鍵導出 |
| `"key"` / `"iv"` | レコード単位の AEAD 鍵 / IV |
| `"traffic upd"` | KeyUpdate ローテーション |
| `"resumption"` | NST → PSK 導出 |

[`derive_secret_label_distinct`](#references)（V1 サポート）を参照してください。

## アーリーシークレット（§7.1） {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK なしの場合 PSK = 32/48 バイトのゼロ)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` は、PSK バインダーを含む完全な ClientHello までのトランスクリプトダイジェストを受け取り、`Result<SecretBytes, HkdfError>` を返します。出力は SHA-256 で 32 バイト、SHA-384 で 48 バイトです。アーリーデータハンドシェイクはこのメソッドを呼び出し、クライアントトラフィックシークレットを別途導出します。

PSK バインダー鍵は `core.net.tls13.handshake.psk` の `derive_binder_key(&early, flavor)` で選択します。セッションチケットには `BinderFlavor.ResumptionBinder` を、外部からプロビジョニングされた PSK には `BinderFlavor.ExternalBinder` を使用します。この選択によりキースケジュールで使用される HKDF ラベルが決まり、同じ PSK とトランスクリプトに対する 2 つのバインダー MAC が分離されます。

`EarlySecret.derive_no_psk(hash)` は、PSK 入力が全ゼロベクタとなる PSK なしバリアントを生成します。[`early_secret_paths`](#references) および [`early_data_budget`](#references) を参照してください。

## ハンドシェイクシークレット（§7.1） {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## マスターシークレット（§7.1） {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 バイトのゼロ)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## トラフィックシークレット → AEAD 鍵 {#traffic-secret-aead-keys}

ステージのトラフィックシークレットに対する HKDF-Expand-Label によって導出されるレコード単位の鍵 / IV です。

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`key_len` は AES-128-GCM / AES-128-CCM で 16、AES-256-GCM / ChaCha20-Poly1305 で 32 です。

## KeyUpdate ローテーション（§4.6.3 + §7.1） {#keyupdate-rotation-4-6-3-7-1}

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

V2 定理（[`v2_key_update_theorem`](#references)）は以下を証明します。

- カウンタの単調性: 各方向について `generation_{N+1} = generation_N + 1`。
- ピア間ギャップの上限: 任意の時点で `|generation_tx - generation_rx| ≤ 1`。
- レコード単位シーケンスのリセット: 新しい世代ごとに `record_seq = 0`。

## Finished MAC 鍵 {#finished-mac-key}

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## エクスポータ（RFC 5705 + §7.5） {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

ハンドシェイク後に QUIC トラフィックシークレットを導出するために QUIC で使用されます（ラベル `"quic key"`、`"quic iv"`、`"quic hp"`）。

## V1 定理 {#v1-theorem}

`derive_secret` はラベル単射です。標準的な HMAC 仮定のもとで、異なるラベルは圧倒的な確率で異なる出力バイト列を生成します。V1（[`v1_derive_secret_theorem`](#references)）は、SMT レイヤーを通じてラベルカタログの相違性と出力長契約を充足します。

## 参照 {#references}

- `vcs/specs/L2-standard/net/tls13/hkdf_expand_label_kat.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/early_secret_paths.vr`
- `vcs/specs/L2-standard/net/tls13/keyschedule_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_directional_separation.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_phase_direction.vr`
- `vcs/specs/L2-standard/net/tls13/key_update_rotation_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/hash_kind_output_len.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
