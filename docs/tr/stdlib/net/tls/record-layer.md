---
sidebar_position: 5
title: "TLS 1.3 kayıt katmanı (RFC 8446 §5)"
description: "Dış düz metin çerçeveleme, iç düz metin dolgusu, AEAD mühürleme/açma ve sıra sayacı monotonluğu."
locale: "tr"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/tr/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 kayıt katmanı — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record`, el sıkışma mesajı yayımı ile ağ arasında yer alan
kayıt sarmalamasını gerçekleştirir. İki taşıyıcıya sahiptir:

- **TLSPlaintext** — şifreleme öncesi kayıtlar (erken el sıkışma, ara kutu
  uyumluluğu için sahte ChangeCipherSpec).
- **TLSCiphertext** — anahtar kurulumundan sonraki AEAD ile mühürlenmiş kayıtlar.

## Dış kayıt (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, one of {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

`ContentType` kod noktaları (`core.net.tls13.record.content_type`):

| Kod | Ad | Kullanım |
|:---:|------|-----|
| 0 | `Invalid` | Hiçbir zaman yazılmaz; alındığında reddedilir |
| 20 | `ChangeCipherSpec` | Eski sahte kayıt, §D.4 ara kutu uyumluluğu |
| 21 | `Alert` | Uyarı/ölümcül alarmlar (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Tüm şifreli kayıtların dış türü |
| other | `Unknown(UInt8)` | Tanınmayan tel kod noktası |

Sabitler: `legacy_record_version` tel üzerinde her zaman `0x0303` değerindedir
(TLS 1.2 nöbetçi değeri — gerçek sürüm `supported_versions` üzerinden
müzakere edilir).

`core.net.tls13.record.plaintext` içindeki parça uzunluğu üst sınırları:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) ve `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode`, `MAX_PLAINTEXT_SIZE` değerinden büyük
parçaları `RecordEncodeError.FragmentTooLarge(Int)` ile reddeder.
`TlsPlaintext` alanları `public(in core.net)` görünürlüğündedir; bu nedenle
düz metin kayıtları `core.net` içindeki el sıkışma ve oturum katmanları
tarafından oluşturulur:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Boş bir Handshake kaydı için bayt düzeyinde kesin yerleşim:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  type legacy ver. length = 0
```

Bkz. [`tls_plaintext_encode_kat`](#references).

## İç düz metin (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Anahtar kurulumundan sonra tel şifreli metin taşır; şifresi çözülen iç veri
bloğu şu biçimdedir:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← real type
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

İç tür ne olursa olsun *dış* ContentType her zaman `ApplicationData` (23) olur.
Şifre çözme sonrasında `parse_inner_plaintext`, gerçek `ContentType` baytını
bulmak için sondaki sıfır baytlarını geriye doğru tarar:

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

Reddetme koşulları (`core.net.tls13.record.plaintext` içindeki `RecordDecodeError`):

- **`RecordDecodeError.NoContentType`** — boş veya tamamen sıfırlardan oluşan
  veri bloğu (dolgudan başka bir şey yok; sıfır olmayan bir content-type baytı
  mevcut değil).
- **`RecordDecodeError.InvalidInnerType`** — çözülen iç içerik türü
  `ContentType.Invalid` (`0`) olduğunda ayrılmış hata varyantı.

Bkz. [`inner_plaintext_roundtrip`](#references).

## AEAD mühürleme / açma (§5.2) {#aead-seal-open-5-2}

Yön başına `AeadState`, trafik anahtarını, statik IV'yi ve monoton olarak artan
sıra sayacını tutar (alanlar özeldir; `AeadState.new(kind, key, iv)` ile
oluşturun ve sayacı `seq(&self)` ile inceleyin):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Kayıt başına tek seferlik sayı (nonce) (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq`, big-endian bayt sırasıyla `iv`'nin *son 8 baytına* XOR uygulanarak
birleştirilir; `iv`'nin ilk 4 baytı değişmeden geçer.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. `seq >= 0xFFFFFFFFFFFFFFFF_u64` ise `Tls13RecordError.SequenceOverflow` döndürün.
2. İç düz metni oluşturun (`content || content_type || zeros[padding_len]`).
   `inner.len() > MAX_PLAINTEXT_SIZE` ise `Tls13RecordError.PlaintextTooLarge(inner.len())`
   ile reddedin (dolayısıyla dolgusuz bir kayıt en fazla `MAX_PLAINTEXT_SIZE - 1`
   içerik baytı taşır).
3. `ct_len = inner.len() + tag_len` olmak üzere AAD = 5 baytlık dış başlık
   `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` değerini hesaplayın.
4. Yukarıdaki gibi nonce değerini hesaplayın ve `inner` verisini `(key, nonce, aad)`
   ile mühürleyin.
5. `seq += 1` artırımı yapın ve dış başlık + şifreli metni yayın.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. `seq >= 0xFFFFFFFFFFFFFFFF_u64` ise `SequenceOverflow`, `record.len() < 5 + tag_len`
   ise `CiphertextTooShort` ile reddedin.
2. Dış tür olarak `ApplicationData` gerektirir (aksi hâlde `BadContentType`).
   16 bitlik başlık uzunluğunun `ct_len <= MAX_CIPHERTEXT_SIZE` ve
   `record.len() == 5 + ct_len` olduğunu doğrulayın (aksi hâlde `CiphertextTooShort`).
3. Statik IV ve geçerli sıra numarasından nonce türetin ve şifreli metni AAD olarak
   5 baytlık dış başlıkla doğrulayın. Geçersiz bir etiket veya yanlış anahtar
   `Tls13RecordError.AeadFailure` döndürür ve `seq` değerini değiştirilmeden bırakır.
4. Doğrulama başarılı olduktan sonra `seq += 1` artırımı yapın ve iç içerik türü ile
   yükü ayrıştırın. Bozuk bir iç düz metin, artırımdan sonra
   `Tls13RecordError.InnerPlaintextMalformed` döndürür.

Sıra sayacı monotonluk sözleşmesi [`v8_aead_seq_theorem`](#references) içinde
denetlenir.

## Hata kataloğu {#error-catalogue}

Kayıt katmanı hatalarını eşleştirmek için `core.net.tls13` (veya
`core.net.tls13.record`) modülünden `Tls13RecordError` türünü bağlayın:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — sıra sayacı `UInt64` üst sınırına (`2⁶⁴ − 1`) ulaştı;
  çağıran anahtarı yenilemeli veya bağlantıyı kapatmalıdır.
- `AeadFailure` — etiket doğrulaması başarısız oldu, anahtar uzunluğu `AeadKind`
  ile uyuşmadı veya şifre ailesi mühürleme/açma için desteklenmiyor. Hem kurcalama
  hem de yanlış anahtar durumları [`aead_state_roundtrip`](#references) içinde
  kapsanmaktadır.
- `PlaintextTooLarge(Int)` — iç düz metin uzunluğu `MAX_PLAINTEXT_SIZE` sınırını aştı.
- `CiphertextTooShort` — kayıt `5 + tag_len` değerinden kısa, uzunluk alanı
  `MAX_CIPHERTEXT_SIZE` üstünde veya dış uzunluk arabellek uzunluğuyla uyuşmuyor.
- `BadContentType` — anahtar kurulumundan sonra alınan dış kaydın türü
  ≠ `ApplicationData`.
- `InnerPlaintextMalformed` — doğrulanan yük geçerli bir iç `ContentType`
  içermiyordu.

## AEAD şifre aileleri {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // key 16, tag 16 — mandatory §9.1
    | Aes256Gcm                  // key 32, tag 16 — recommended §9.1
    | ChaCha20Poly1305           // key 32, tag 16 — mandatory §9.1
    | Aes128Ccm                  // key 16, tag 16 — parsed, not negotiated
    | Aes128Ccm8                 // key 16, tag 8  — parsed, not negotiated
    | Unknown;
```

`AeadKind`; `key_len()`, `iv_len()` (her zaman `12`) ve `tag_len()` (`Aes128Ccm8`
için `8`, aksi durumda `16`) yöntemlerini sunar; bkz. [`aead_kind_sizes`](#references).
`AeadState.seal` ve `AeadState.open`, `Aes128Gcm`, `Aes256Gcm` ve
`ChaCha20Poly1305` algoritmalarını gerçekleştirir; `Aes128Ccm`, `Aes128Ccm8` ve
`Unknown` şifre paketi tanılaması için ayrıştırılır ve `seal` veya `open` işlevlerine
iletildiğinde `Tls13RecordError.AeadFailure` döndürür.

## Parçalama (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` iki yardımcı sunar:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  `data` verisini en fazla `MAX_PLAINTEXT_SIZE` baytlık parçalara böler ve her
  birini sıfır dolguyla mühürler (boş bir dilim sıfır bayt üretir ve `seq`
  sayacını ilerletmez). `AeadState.seal` işlevinin 1 baytlık iç `ContentType`
  eklendikten sonra `inner.len() <= MAX_PLAINTEXT_SIZE` koşulunu denetlediğine
  dikkat edin; bu nedenle tek bir dolgusuz kayıt en fazla `MAX_PLAINTEXT_SIZE - 1`
  içerik baytı barındırır ve tam `MAX_PLAINTEXT_SIZE` baytlık parçalar
  `PlaintextTooLarge` hatasını tetikler.
- `HandshakeReassembler` — açılmış `Handshake` kayıt yüklerini
  `push(&mut self, bytes: &[Byte])` aracılığıyla arabelleğe alır, arabelleğe
  alınan uzunluğu `buffered(&self) -> Int` ile bildirir ve tam 4 bayt çerçeveli
  el sıkışma mesajlarını (1 bayt tür + 24 bit big-endian uzunluk + gövde)
  `take_next(&mut self) -> Maybe<List<Byte>>` ile boşaltır.

Bkz. [`fragment_reassembler`](#references) ve
[`seal_all_fragmenting`](#references).

## Kaynaklar {#references}

- `vcs/specs/L2-standard/net/tls13/tls_plaintext_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/inner_plaintext_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_state_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_kind_sizes.vr`
- `vcs/specs/L2-standard/net/tls13/content_type_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/seal_all_fragmenting.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/alert_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/alert_close_notify.vr`
