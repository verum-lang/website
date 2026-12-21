---
sidebar_position: 4
title: "TLS 1.3 キースケジュール（RFC 8446 §7）"
description: "HKDF-Expand-Label、Derive-Secret、および early → handshake → master → traffic シークレットチェーン。"
locale: "ja"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/ja/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 キースケジュール — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` は、型付きの段階遷移によって early → handshake → application シークレットチェーン全体を実装します。キースケジュールは 4 種類のシークレット型（`EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`）を通過し、生の秘密バイト列を `SecretBytes` に格納します。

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

各段階遷移は現在の段階型のメソッドとして提供されます。`HandshakeSecret.derive(...)` 用のソルトは `EarlySecret.to_handshake_input()` から、`MasterSecret.derive(...)` 用のソルトは `HandshakeSecret.to_master_input()` から導出します。`SecretBytes` は `List<Byte>` を包む型付きキャリアです。ドロップ時の自動ゼロ化はまだ生成されないため、必要に応じて呼び出し側で機密バッファを明示的に破棄または上書きします。

## HKDF-Expand-Label (§7.1) {#hkdf-expand-label-7-1}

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
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};

let derived = hkdf_expand_label(
    HashKind.Sha256,
    secret_bytes,
    &LABEL_CLIENT_HS_TRAFFIC,      // "c hs traffic"
    transcript_hash.as_slice(),
    32,
)?;
```

`"c hs traffic"` に対する RFC 8446 §7.1 準拠のバイト一致 `HkdfLabel` ワイヤ表現:

```
[0x00 0x20]                                    ← 長さ = 32
[0x12]                                         ← "tls13 " ++ ラベル長 (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 バイト
[0x20]                                         ← コンテキスト長 = 32
[Hash(ClientHello || ServerHello)]             ← コンテキストバイト列
```

[`hkdf_expand_label_kat`](#references) および [`derive_secret_label_bytes`](#references) を参照してください。

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

ラベル一覧（`core.net.tls13.keyschedule.derive_secret`）:

| ラベル | 用途 |
|-------|---------|
| `"ext binder"` | 外部 PSK バインダー鍵 |
| `"res binder"` | 再開 PSK バインダー鍵 |
| `"c e traffic"` | クライアント初期トラフィック (0-RTT) |
| `"e exp master"` | 初期エクスポーターマスター |
| `"c hs traffic"` | クライアントハンドシェイクトラフィック |
| `"s hs traffic"` | サーバーハンドシェイクトラフィック |
| `"c ap traffic"` | クライアントアプリケーショントラフィック |
| `"s ap traffic"` | サーバーアプリケーショントラフィック |
| `"exp master"` | エクスポーターマスターシークレット |
| `"res master"` | 再開マスターシークレット |
| `"derived"` | 段階間の受け渡しラベル |
| `"finished"` | Finished-MAC 鍵導出 |
| `"key"` / `"iv"` | レコードごとの AEAD 鍵 / IV |
| `"traffic upd"` | KeyUpdate ローテーション |
| `"resumption"` | NST → PSK 導出 |

[`derive_secret_label_distinct`](#references)（V1 支援）を参照してください。

## Early Secret (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK なし時は 32/48 バイトのゼロ)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` は PSK バインダーを含む完全な `ClientHello` までのトランスクリプトダイジェストを受け取り、`Result<SecretBytes, HkdfError>` を返します。出力長は SHA-256 で 32 バイト、SHA-384 で 48 バイトです。アーリーデータ補助関数（`core.net.tls13.handshake.early_data.derive`）はこのメソッドを呼び出すとともに `client_early_traffic` も導出します。

PSK バインダー鍵は `core.net.tls13.handshake.psk` の `derive_binder_key(&early, flavor)` で選択します。セッションチケットには `BinderFlavor.ResumptionBinder`、外部プロビジョニングされた PSK には `BinderFlavor.ExternalBinder` を使用します。この選択により使用される HKDF ラベルが切り替わり、同一の PSK とトランスクリプトに対する 2 種類のバインダー MAC が分離されます。

`EarlySecret.derive_no_psk(hash)` はオールゼロの PSK を用いる非 PSK 版を生成し、`EarlySecret.derive_with_psk(hash, psk)` は与えられた PSK から抽出します。[`early_secret_paths`](#references) および [`early_data_budget`](#references) を参照してください。

## Handshake Secret (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Master Secret (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 バイトのゼロ)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Traffic Secret → AEAD 鍵 {#traffic-secret-aead-keys}

レコードごとの鍵と IV は、`TrafficSecret.derive_keys(key_len, 12)` によって `HKDF-Expand-Label` から導出されます。

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` は AES-128-GCM / AES-128-CCM で 16 バイト、AES-256-GCM / ChaCha20-Poly1305 で 32 バイトを返します。`CipherSuite.is_supported()` が積極的にネゴシエートするのは `TlsAes128GcmSha256`、`TlsAes256GcmSha384`、`TlsChaCha20Poly1305Sha256` です。

## KeyUpdate ローテーション (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` がアプリケーショントラフィックシークレットを次世代へ進めます。

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

V2 定理（[`v2_key_update_theorem`](#references)）は次の性質を検証します。

- カウンタ単調性: 各方向で `generation_{N+1} = generation_N + 1`。
- ピア間ギャップ上限: 常に `|generation_tx - generation_rx| ≤ 1`。
- レコードシーケンス初期化: 新世代ごとに `record_seq = 0`。

## Finished MAC 鍵 {#finished-mac-key}

`TrafficSecret.finished_key()` が `Finished` メッセージ用の MAC 鍵を導出します。

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## エクスポーター (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` および `EarlySecret.early_exporter_master(&transcript_after_ch)` は RFC 8446 §7.5 のエクスポーターマスターシークレットを公開します。独自の RFC 5705 エクスポーターを実装する呼び出し元は、これらを `derive_secret_with_empty_transcript` および `hkdf_expand_label` と組み合わせます。

QUIC はパケット保護に RFC 5705 エクスポーターを使用**しません**。RFC 9001 §5.1 に従い、`core.net.quic.connection_sm.keys.derive_space_keys` が TLS 1.3 の `TrafficSecret` に対して `"quic key"`、`"quic iv"`、`"quic hp"`、および `"quic ku"`（鍵更新用）のラベルで直接 `HKDF-Expand-Label` を適用します。

## V1 定理 {#v1-theorem}

`derive_secret` はラベルに関して単射的であり、標準的な HMAC 仮定のもとで異なるラベルは異なる出力バイト列を生成します。V1（[`v1_derive_secret_theorem`](#references)）はラベル一覧の対ごとの相違性と出力長契約を `verum verify` によって静的に検証します。

## 参照 {#references}

- `vcs/specs/L2-standard/net/tls13/hkdf_expand_label_kat.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/early_secret_paths.vr`
- `vcs/specs/L2-standard/net/tls13/early_exporter_master_kat.vr`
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
