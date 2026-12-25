---
sidebar_position: 4
title: Harmonogram kluczy TLS 1.3 (RFC 8446 §7)
description: HKDF-Expand-Label, Derive-Secret oraz łańcuch sekretów wczesnych → uzgadniania → głównych → ruchu.
locale: "pl"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/pl/docs/stdlib/net/tls/keyschedule"
---

# Harmonogram kluczy TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implementuje pełny łańcuch sekretów: wczesne →
uzgadniania → aplikacyjne z typowanymi etapami. Harmonogram przechodzi przez
cztery typy sekretów (`EarlySecret`, `HandshakeSecret`, `MasterSecret`,
`TrafficSecret`), przechowując surowy materiał w `SecretBytes`:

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

Każde przejście między etapami jest metodą na typie bieżącego etapu: sól dla
`HandshakeSecret.derive(...)` wyprowadza się poprzez
`EarlySecret.to_handshake_input()`, a sól dla `MasterSecret.derive(...)`
poprzez `HandshakeSecret.to_master_input()`. `SecretBytes` opakowuje
`List<Byte>` jako typowany nośnik sekretu; automatyczne zerowanie przy
zwalnianiu nie jest jeszcze emitowane, więc w razie potrzeby wywołujący
zwalniają lub nadpisują wrażliwe bufory jawnie.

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

Dokładny co do bajtu układ sieciowy `HkdfLabel` z RFC 8446 §7.1 dla `"c hs traffic"`:

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← długość "tls13 " ++ label (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 bajtów
[0x20]                                         ← długość kontekstu = 32
[Hash(ClientHello || ServerHello)]             ← bajty kontekstu
```

Zobacz [`hkdf_expand_label_kat`](#references) oraz
[`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Katalog etykiet (`core.net.tls13.keyschedule.derive_secret`):

| Etykieta | Przeznaczenie |
|----------|---------------|
| `"ext binder"` | Klucz wiązania zewnętrznego PSK |
| `"res binder"` | Klucz wiązania PSK dla wznawiania sesji |
| `"c e traffic"` | Wczesny ruch klienta (0-RTT) |
| `"e exp master"` | Wczesny sekret główny eksportera |
| `"c hs traffic"` | Ruch uzgadniania klienta |
| `"s hs traffic"` | Ruch uzgadniania serwera |
| `"c ap traffic"` | Ruch aplikacyjny klienta |
| `"s ap traffic"` | Ruch aplikacyjny serwera |
| `"exp master"` | Sekret główny eksportera |
| `"res master"` | Sekret główny wznawiania sesji |
| `"derived"` | Etykieta przekazywania między etapami |
| `"finished"` | Wyprowadzanie klucza MAC dla `Finished` |
| `"key"` / `"iv"` | Klucz / IV AEAD dla rekordu |
| `"traffic upd"` | Rotacja `KeyUpdate` |
| `"resumption"` | Wyprowadzanie NST → PSK |

Zobacz [`derive_secret_label_distinct`](#references) (wsparcie V1).

## Sekret wczesny (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 zer w przypadku braku PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` przyjmuje skrót transkryptu
obejmujący cały `ClientHello`, włącznie z wiązaniami PSK, i zwraca
`Result<SecretBytes, HkdfError>`. Jego wynik ma 32 bajty dla SHA-256 i 48
bajtów dla SHA-384. Funkcja pomocnicza wczesnych danych
(`core.net.tls13.handshake.early_data.derive`) wywołuje tę metodę i wyprowadza
wraz z nią `client_early_traffic`.

Wybierz klucz wiązania PSK za pomocą `derive_binder_key(&early, flavor)`
z `core.net.tls13.handshake.psk`. Użyj `BinderFlavor.ResumptionBinder` dla
biletu sesji oraz `BinderFlavor.ExternalBinder` dla zewnętrznie dostarczonego
PSK. Wybór ten określa etykietę HKDF używaną przez harmonogram kluczy
i rozdziela oba kody MAC wiązania dla tego samego PSK i transkryptu.

`EarlySecret.derive_no_psk(hash)` tworzy wariant bez PSK, w którym wejście PSK
jest wektorem złożonym z samych zer; `EarlySecret.derive_with_psk(hash, psk)`
ekstrahuje z dostarczonego PSK. Zobacz [`early_secret_paths`](#references) oraz
[`early_data_budget`](#references).

## Sekret uzgadniania (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Sekret główny (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 zer)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Sekret ruchu → klucze AEAD {#traffic-secret-aead-keys}

Klucz oraz IV dla pojedynczego rekordu są wyprowadzane przez
`TrafficSecret.derive_keys(key_len, 12)` za pomocą `HKDF-Expand-Label`:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` daje 16 bajtów dla AES-128-GCM / AES-128-CCM oraz 32
bajty dla AES-256-GCM / ChaCha20-Poly1305. `CipherSuite.is_supported()` aktywnie
negocjuje `TlsAes128GcmSha256`, `TlsAes256GcmSha384` oraz
`TlsChaCha20Poly1305Sha256`.

## Rotacja KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` przesuwa sekret ruchu aplikacyjnego
do kolejnej generacji:

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

Twierdzenie V2 ([`v2_key_update_theorem`](#references)) weryfikuje:

- Monotoniczność licznika: `generation_{N+1} = generation_N + 1` dla każdego kierunku.
- Ograniczenie różnicy między stronami: `|generation_tx - generation_rx| ≤ 1` w dowolnym momencie.
- Reset sekwencji dla rekordu: `record_seq = 0` przy każdej nowej generacji.

## Klucz MAC komunikatu Finished {#finished-mac-key}

`TrafficSecret.finished_key()` wyprowadza klucz MAC dla komunikatów `Finished`:

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## Eksporter (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` oraz
`EarlySecret.early_exporter_master(&transcript_after_ch)` udostępniają sekrety
główne eksportera z RFC 8446 §7.5. Wywołujący implementujący własne eksportery
RFC 5705 komponują je z `derive_secret_with_empty_transcript` oraz
`hkdf_expand_label`.

QUIC **nie** używa eksportera RFC 5705 do ochrony pakietów: zgodnie z RFC 9001
§5.1, `core.net.quic.connection_sm.keys.derive_space_keys` rozwija
`TrafficSecret` z TLS 1.3 bezpośrednio poprzez `HKDF-Expand-Label` z etykietami
`"quic key"`, `"quic iv"`, `"quic hp"` oraz `"quic ku"` (dla aktualizacji kluczy).

## Twierdzenie V1 {#v1-theorem}

`derive_secret` jest injektywne względem etykiet: różne etykiety produkują
różne bajty wyjściowe przy standardowym założeniu dotyczącym HMAC. V1
([`v1_derive_secret_theorem`](#references)) weryfikuje statycznie rozłączność
katalogu etykiet i kontrakt długości wyjścia za pomocą `verum verify`.

## Odnośniki {#references}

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
