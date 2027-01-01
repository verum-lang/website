---
sidebar_position: 4
title: "TLS 1.3 anahtar takvimi (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret ve türlendirilmiş EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret zinciri."
status: partial
status_detail: "core-tests/net/tls13/keyschedule ve özel alt modül paketleri keyschedule/{hkdf_label, derive_secret, schedule}; SHA-256 ve SHA-384 genelinde HKDF-Expand-Label kodlaması, Derive-Secret, EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret türetimi, derive_keys, finished_key ve KeyUpdate döndürmesini kapsayarak yorumlayıcı altında geçer; yerel AOT eşliği ayrı olarak takip edilir."
locale: "tr"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/tr/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 anahtar takvimi — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule`, `SecretBytes` ile desteklenen her aşama için
ayrı türler (`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`)
kullanarak tam RFC 8446 §7.1 early → handshake → application gizli anahtar
zincirini uygular:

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

Aşama geçişleri geçerli aşama türü üzerindeki açık yöntemlerdir:
`HandshakeSecret.derive(...)` için aktarım tuzunu
`EarlySecret.to_handshake_input()` ve `MasterSecret.derive(...)` için
`HandshakeSecret.to_master_input()` aracılığıyla edinin. `SecretBytes`,
türlendirilmiş bir gizli taşıyıcı olarak `List<Byte>` sarmalar; düşürme
(drop) sırasında otomatik sıfırlama henüz derleyici tarafından üretilmez,
bu nedenle çağıranlar gerektiğinde hassas arabelleklerin üzerine açıkça
yazmalıdır.

## Hızlı başlangıç {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Early -> Handshake -> Master gizli anahtar zinciri (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. AES-128-GCM anahtarı (16B) + IV (12B) türet, ardından KeyUpdate ile döndür.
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

32 baytlık SHA-256 döküm özetiyle `"c hs traffic"` için `HkdfLabel` iletim
kodlaması:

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

`core.net.tls13.keyschedule.derive_secret` içinde tanımlanan kurallı
etiketler (alan ayrımı için tümü birbirinden farklıdır):

| Etiket | Amaç |
| --- | --- |
| `"ext binder"` | Harici PSK bağlama anahtarı |
| `"res binder"` | Sürdürme PSK bağlama anahtarı |
| `"c e traffic"` | İstemci erken trafiği (0-RTT) |
| `"e exp master"` | Erken dışa aktarıcı ana gizli anahtar |
| `"c hs traffic"` | İstemci el sıkışma trafiği |
| `"s hs traffic"` | Sunucu el sıkışma trafiği |
| `"c ap traffic"` | İstemci uygulama trafiği |
| `"s ap traffic"` | Sunucu uygulama trafiği |
| `"exp master"` | Dışa aktarıcı ana gizli anahtar |
| `"res master"` | Sürdürme ana gizli anahtar |
| `"derived"` | Takvim aşamaları arasındaki aktarım etiketi |
| `"finished"` | `Finished` MAC anahtarı türetimi |
| `"key"` / `"iv"` | Kayıt başına AEAD anahtarı ve statik IV |
| `"traffic upd"` | `KeyUpdate` gizli anahtar döndürmesi |
| `"resumption"` | `NewSessionTicket` → PSK türetimi |

## Early, handshake ve master gizli anahtarları (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (all-zero PSK if none)
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- `EarlySecret.derive_no_psk(hash)` veya `EarlySecret.derive_with_psk(hash, psk)` ile oluşturun.
- `early.early_exporter_master(&client_hello_hash)` tam `ClientHello` (PSK bağlayıcıları dahil) üzerinden döküm özetini kabul eder ve SHA-256 için 32 bayt veya SHA-384 için 48 bayt döndürür. `core.net.tls13.handshake.early_data.derive` hem `client_early_traffic` hem de `early_exporter_master` değerlerini hesaplar.
- `BinderFlavor.ResumptionBinder` veya `BinderFlavor.ExternalBinder` kullanarak `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` ile PSK bağlama anahtarlarını türetin.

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

## Trafik gizli anahtarından AEAD anahtarlarına ve `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` kayıt başına AEAD anahtarını ve
12 baytlık statik IV'yi türetir:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()`, AES-128-GCM / AES-128-CCM için 16 bayt ve AES-256-GCM /
ChaCha20-Poly1305 için 32 bayt üretir. Etkin olarak müzakere edilen paketler
(`CipherSuite.is_supported()`): `TlsAes128GcmSha256`, `TlsAes256GcmSha384`
ve `TlsChaCha20Poly1305Sha256`.

### `KeyUpdate` döndürmesi (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` bir uygulama trafik gizli anahtarını
ilerletir:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Oturum/çağıran tarafından izlenen RFC 8446 §4.6.3 anahtar güncelleme protokolü değişmezleri (`TrafficSecret.next_generation()`, bir nesil sayacı saklamadan bir sonraki gizli anahtarı türetir):

- Her yön neslini monoton olarak ilerletir (`generation + 1`).
- İletim ve alım nesilleri birbirinden en fazla `1` fark içinde kalır.
- Yeni neslin `AeadState` durumunu `AeadState.new` aracılığıyla yüklemek, kayıt başına sıra sayacını `0` değerine sıfırlar.

### `Finished` MAC anahtarı ve dışa aktarıcılar (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()`, `Finished` doğrulaması için HMAC anahtarını üretmek üzere `"finished"` etiketini genişletir.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` ve `EarlySecret.early_exporter_master(&transcript_after_ch)`, RFC 5705 anahtarlama malzemesi dışa aktarıcıları (`derive_secret_with_empty_transcript` + `hkdf_expand_label`) için RFC 8446 §7.5 dışa aktarıcı ana gizli anahtarlarını açığa çıkarır.
- QUIC paket koruması RFC 5705 dışa aktarıcılarını **kullanmaz**: RFC 9001 §5.1 uyarınca `core.net.quic.connection_sm.keys.derive_space_keys`, TLS 1.3 `TrafficSecret` değerini doğrudan `"quic key"`, `"quic iv"` ve `"quic hp"` ile genişletirken, `rotate_space_keys` bir sonraki anahtarı ve IV'yi türetmeden önce gizli anahtarı `"quic ku"` ile ilerletir.

## Ayrıca bkz. {#see-also}

- [`core.net.tls13` genel bakışı](/tr/docs/stdlib/net/tls/) — modül haritası ve durumu.
- [Kayıt katmanı](/tr/docs/stdlib/net/tls/record-layer) — `TrafficKeys` değerini `AeadState` içine yükleme.
- [QUIC kriptografisi](/tr/docs/stdlib/net/quic/crypto) — TLS 1.3 trafik gizli anahtarlarından QUIC anahtar türetimi.
