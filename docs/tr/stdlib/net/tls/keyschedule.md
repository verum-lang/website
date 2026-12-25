---
sidebar_position: 4
title: "TLS 1.3 anahtar takvimi (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret ve early → handshake → master → trafik gizli anahtar zinciri."
locale: "tr"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/tr/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 anahtar takvimi — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule`, türlenmiş aşamalarla tam early → handshake →
application gizli anahtar zincirini uygular. Takvim, ham malzemeyi
`SecretBytes` içinde saklayarak dört gizli anahtar türünden (`EarlySecret`,
`HandshakeSecret`, `MasterSecret`, `TrafficSecret`) geçer:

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

Her aşama geçişi geçerli aşama türü üzerinde bir yöntemdir:
`HandshakeSecret.derive(...)` için tuzu `EarlySecret.to_handshake_input()`
üzerinden ve `MasterSecret.derive(...)` için tuzu
`HandshakeSecret.to_master_input()` üzerinden türetirsiniz. `SecretBytes`,
türlenmiş bir gizli anahtar taşıyıcısı olarak `List<Byte>` yapısını sarar;
düşürmede otomatik sıfırlama henüz üretilmemektedir, bu nedenle gerektiğinde
çağırıcılar hassas arabellekleri açıkça düşürür veya üzerine yazar.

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

`"c hs traffic"` için bayt düzeyinde tam RFC 8446 §7.1 `HkdfLabel` teli:

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← "tls13 " ++ etiket uzunluğu (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 bayt
[0x20]                                         ← bağlam uzunluğu = 32
[Hash(ClientHello || ServerHello)]             ← bağlam baytları
```

Bkz. [`hkdf_expand_label_kat`](#references) ve
[`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Etiket kataloğu (`core.net.tls13.keyschedule.derive_secret`):

| Etiket | Amaç |
|-------|---------|
| `"ext binder"` | Harici PSK bağlayıcı anahtarı |
| `"res binder"` | Sürdürme PSK bağlayıcı anahtarı |
| `"c e traffic"` | İstemci erken trafiği (0-RTT) |
| `"e exp master"` | Erken dışa aktarıcı ana gizli anahtarı |
| `"c hs traffic"` | İstemci el sıkışma trafiği |
| `"s hs traffic"` | Sunucu el sıkışma trafiği |
| `"c ap traffic"` | İstemci uygulama trafiği |
| `"s ap traffic"` | Sunucu uygulama trafiği |
| `"exp master"` | Dışa aktarıcı ana gizli anahtarı |
| `"res master"` | Sürdürme ana gizli anahtarı |
| `"derived"` | Aşamalar arası iletme etiketi |
| `"finished"` | Finished-MAC anahtarı türetimi |
| `"key"` / `"iv"` | Kayıt başına AEAD anahtarı / IV |
| `"traffic upd"` | KeyUpdate döndürmesi |
| `"resumption"` | NST → PSK türetimi |

Bkz. [`derive_secret_label_distinct`](#references) (V1 desteği).

## Erken gizli anahtar (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK yoksa 32/48 sıfır)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)`, PSK bağlayıcıları dahil
olmak üzere tam `ClientHello` üzerinden döküm özetini alır ve
`Result<SecretBytes, HkdfError>` döndürür. Çıktısı SHA-256 için 32 bayt,
SHA-384 için 48 bayttır. Erken veri yardımcısı
(`core.net.tls13.handshake.early_data.derive`) bu yöntemi çağırır ve yanında
`client_early_traffic` değerini türetir.

`core.net.tls13.handshake.psk` içinden `derive_binder_key(&early, flavor)`
ile bir PSK bağlayıcı anahtarı seçin. Bir oturum bileti için
`BinderFlavor.ResumptionBinder`, harici olarak sağlanan bir PSK için
`BinderFlavor.ExternalBinder` kullanın. Bu seçim, anahtar takvimi tarafından
kullanılan HKDF etiketini belirler ve aynı PSK ile döküm için iki bağlayıcı
MAC’ini birbirinden ayırır.

`EarlySecret.derive_no_psk(hash)`, PSK girdisinin tamamı sıfır vektörü olduğu
PSK’sız varyantı üretir; `EarlySecret.derive_with_psk(hash, psk)` ise sağlanan
bir PSK’dan çıkarım yapar. Bkz. [`early_secret_paths`](#references) ve
[`early_data_budget`](#references).

## El sıkışma gizli anahtarı (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Ana gizli anahtar (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 sıfır)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Trafik gizli anahtarı → AEAD anahtarları {#traffic-secret-aead-keys}

Kayıt başına anahtar ve IV, `HKDF-Expand-Label` aracılığıyla
`TrafficSecret.derive_keys(key_len, 12)` tarafından türetilir:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()`, AES-128-GCM / AES-128-CCM için 16 bayt ve AES-256-GCM /
ChaCha20-Poly1305 için 32 bayt verir. `CipherSuite.is_supported()` etkin
biçimde `TlsAes128GcmSha256`, `TlsAes256GcmSha384` ve
`TlsChaCha20Poly1305Sha256` paketlerini müzakere eder.

## KeyUpdate döndürmesi (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` uygulama trafik gizli anahtarını ilerletir:

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

V2 teoremi ([`v2_key_update_theorem`](#references)) şunları doğrular:

- Sayaç monotonluğu: her yön için `generation_{N+1} = generation_N + 1`.
- Eş farkı sınırı: herhangi bir anda `|generation_tx - generation_rx| ≤ 1`.
- Kayıt başına sıra sıfırlaması: her yeni nesilde `record_seq = 0`.

## Finished MAC anahtarı {#finished-mac-key}

`TrafficSecret.finished_key()`, `Finished` iletileri için MAC anahtarını
türetir:

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## Dışa aktarıcı (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` ve
`EarlySecret.early_exporter_master(&transcript_after_ch)`, RFC 8446 §7.5
dışa aktarıcı ana gizli anahtarlarını dışa açar. Özel RFC 5705 dışa
aktarıcıları uygulayan çağırıcılar bunları
`derive_secret_with_empty_transcript` ve `hkdf_expand_label` ile birleştirir.

QUIC, paket koruması için RFC 5705 dışa aktarıcısını **kullanmaz**: RFC 9001
§5.1 uyarınca `core.net.quic.connection_sm.keys.derive_space_keys`, TLS 1.3
`TrafficSecret` değerini doğrudan `"quic key"`, `"quic iv"`, `"quic hp"` ve
(anahtar güncellemeleri için) `"quic ku"` etiketlerini kullanarak
`HKDF-Expand-Label` ile genişletir.

## V1 teoremi {#v1-theorem}

`derive_secret` etiket-birebirdir (label-injective): standart HMAC varsayımı
altında ayrı etiketler ayrı çıktı baytları üretir. V1
([`v1_derive_secret_theorem`](#references)), etiket kataloğu ayrıklığını ve
çıktı uzunluğu sözleşmesini `verum verify` aracılığıyla statik olarak doğrular.

## Başvurular {#references}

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
