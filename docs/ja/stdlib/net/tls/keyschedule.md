---
sidebar_position: 4
title: "TLS 1.3 キースケジュール（RFC 8446 §7）"
description: "HKDF-Expand-Label、Derive-Secret、および型付き EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret チェーン。"
status: partial
status_detail: "core-tests/net/tls13/keyschedule および専用のサブモジュールスイート keyschedule/{hkdf_label, derive_secret, schedule} はインタープリタ環境で合格しており、HKDF-Expand-Label エンコーディング、Derive-Secret、EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret の導出、derive_keys、finished_key、および SHA-256 と SHA-384 にわたる KeyUpdate ローテーションを網羅しています。ネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/ja/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 キースケジュール — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` は、`SecretBytes` に裏付けられた各段階ごとの独立した型（`EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`）を用いて、RFC 8446 §7.1 の early → handshake → application シークレットチェーン全体を実装します。

```text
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

段階遷移は現在の段階型上の明示的なメソッドとして提供されます。`HandshakeSecret.derive(...)` 用のフォワーディングソルトは `EarlySecret.to_handshake_input()` から、`MasterSecret.derive(...)` 用のフォワーディングソルトは `HandshakeSecret.to_master_input()` から取得します。`SecretBytes` は型付きシークレットキャリアとして `List<Byte>` をラップします。ドロップ時の自動ゼロ化はまだコンパイラによって生成されないため、必要に応じて呼び出し側で機密バッファを明示的に上書きしてください。

## クイックスタート {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Early -> Handshake -> Master シークレットチェーン（SHA-256）。
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. AES-128-GCM 鍵（16B）+ IV（12B）を導出し、KeyUpdate でローテーションする。
    assert(c_ap.derive_keys(16, 12).is_ok());
    let next_gen = c_ap.next_generation().unwrap();
    assert(next_gen.derive_keys(16, 12).is_ok());
    print("tls13 full key schedule ok\n");
}
```

## `HKDF-Expand-Label` (§7.1) {#hkdf-expand-label-7-1}

```text
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};
mount core.security.kdf.hkdf.{HkdfError};

fn derive_client_hs(
    secret_bytes: &[Byte],
    transcript_hash: &List<Byte>,
) -> Result<List<Byte>, HkdfError> {
    hkdf_expand_label(
        HashKind.Sha256,
        secret_bytes,
        &LABEL_CLIENT_HS_TRAFFIC,  // "c hs traffic"
        transcript_hash.as_slice(),
        32,
    )
}

fn main() {
    let secret: [Byte; 32] = [0x11 as Byte; 32];
    let mut hash: List<Byte> = [];
    let mut i = 0;
    while i < 32 {
        hash.push(0x22 as Byte);
        i = i + 1;
    }
    let key = derive_client_hs(&secret, &hash).unwrap();
    assert_eq(key.len(), 32);
    print(f"tls13 keyschedule ok: {key.len()}B\n");
}
```

32 バイトの SHA-256 トランスクリプトダイジェストを伴う `"c hs traffic"` の `HkdfLabel` ワイヤエンコーディング:

```text
[0x00 0x20]                                    // length = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 bytes
[0x20]                                         // context length = 32
[Hash(ClientHello || ServerHello)]             // 32 context bytes
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

`core.net.tls13.keyschedule.derive_secret` で定義されている正規ラベル（ドメイン分離のためにすべて互いに異なります）:

| ラベル | 目的 |
| --- | --- |
| `"ext binder"` | 外部 PSK バインダ鍵 |
| `"res binder"` | 再開 PSK バインダ鍵 |
| `"c e traffic"` | クライアント初期トラフィック（0-RTT） |
| `"e exp master"` | 初期エクスポータマスター |
| `"c hs traffic"` | クライアントハンドシェイクトラフィック |
| `"s hs traffic"` | サーバーハンドシェイクトラフィック |
| `"c ap traffic"` | クライアントアプリケーショントラフィック |
| `"s ap traffic"` | サーバーアプリケーショントラフィック |
| `"exp master"` | エクスポータマスターシークレット |
| `"res master"` | 再開マスターシークレット |
| `"derived"` | スケジュール段階間のフォワーディングラベル |
| `"finished"` | `Finished` MAC 鍵導出 |
| `"key"` / `"iv"` | レコード単位の AEAD 鍵と静的 IV |
| `"traffic upd"` | `KeyUpdate` シークレットローテーション |
| `"resumption"` | `NewSessionTicket` から PSK への導出 |

## 初期・ハンドシェイク・マスターシークレット (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (ない場合はオールゼロ PSK)
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- `EarlySecret.derive_no_psk(hash)` または `EarlySecret.derive_with_psk(hash, psk)` で構築します。
- `early.early_exporter_master(&client_hello_hash)` は完全な `ClientHello`（PSK バインダを含む）までのトランスクリプトダイジェストを受け取り、SHA-256 なら 32 バイト、SHA-384 なら 48 バイトを返します。`core.net.tls13.handshake.early_data.derive` は `client_early_traffic` と `early_exporter_master` の両方を計算します。
- PSK バインダ鍵は `BinderFlavor.ResumptionBinder` または `BinderFlavor.ExternalBinder` を指定して `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` で導出します。

### `HandshakeSecret` {#handshakesecret}

```text
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared secret)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

### `MasterSecret` {#mastersecret}

```text
MasterSecret      = HKDF-Extract(derived_hs, 0x00..)
c_ap_traffic      = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic      = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master   = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## トラフィックシークレットから AEAD 鍵と `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` はレコードごとの AEAD 鍵と 12 バイトの静的 IV を導出します。

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` は AES-128-GCM / AES-128-CCM に対して 16 バイト、AES-256-GCM / ChaCha20-Poly1305 に対して 32 バイトを返します。積極的にネゴシエートされるスイート（`CipherSuite.is_supported()`）は `TlsAes128GcmSha256`、`TlsAes256GcmSha384`、および `TlsChaCha20Poly1305Sha256` です。

### `KeyUpdate` ローテーション (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` はアプリケーショントラフィックシークレットを前進させます。

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

セッション／呼び出し元によって追跡される RFC 8446 §4.6.3 鍵更新プロトコル不変条件（`TrafficSecret.next_generation()` は世代カウンタを保持せずに次のシークレットを導出します）:

- 各方向で世代が単調に進行します（`generation + 1`）。
- 送信世代と受信世代の差は最大 `1` 以内に保たれます。
- `AeadState.new` によって新しい世代の `AeadState` をインストールすると、レコードごとのシーケンスカウンタは `0` にリセットされます。

### `Finished` MAC 鍵とエクスポータ (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` は `"finished"` を展開して `Finished` 検証用の HMAC 鍵を生成します。
- `MasterSecret.exporter_master(&transcript_after_server_fin)` および `EarlySecret.early_exporter_master(&transcript_after_ch)` は、RFC 5705 鍵マテリアルエクスポータ（`derive_secret_with_empty_transcript` + `hkdf_expand_label`）向けに RFC 8446 §7.5 エクスポータマスターシークレットを公開します。
- QUIC パケット保護では RFC 5705 エクスポータを使用**しません**。RFC 9001 §5.1 に従い、`core.net.quic.connection_sm.keys.derive_space_keys` は TLS 1.3 `TrafficSecret` を `"quic key"`、`"quic iv"`、および `"quic hp"` で直接展開し、`rotate_space_keys` が次の鍵と IV を導出する前に `"quic ku"` でシークレットを進めます。

## 関連項目 {#see-also}

- [`core.net.tls13` の概要](/ja/docs/stdlib/net/tls/) — モジュールマップとステータス。
- [レコードレイヤー](/ja/docs/stdlib/net/tls/record-layer) — `AeadState` への `TrafficKeys` のインストール。
- [QUIC 暗号処理](/ja/docs/stdlib/net/quic/crypto) — TLS 1.3 トラフィックシークレットからの QUIC 鍵導出。
