---
sidebar_position: 4
title: "Escalonamento de chaves TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret e a cadeia early → handshake → master → traffic secret."
locale: "pt-br"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/pt-br/docs/stdlib/net/tls/keyschedule"
---

# Escalonamento de chaves TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implementa a cadeia completa de segredos early → handshake →
application com estágios tipados. O escalonamento passa por quatro
tipos de segredo (`EarlySecret`, `HandshakeSecret`, `MasterSecret`,
`TrafficSecret`), armazenando o material bruto em `SecretBytes`:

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

Cada transição de estágio é um método no tipo do estágio atual: você deriva o
sal para `HandshakeSecret.derive(...)` via `EarlySecret.to_handshake_input()`
e o sal para `MasterSecret.derive(...)` via
`HandshakeSecret.to_master_input()`. `SecretBytes` envolve `List<Byte>` como um
portador de segredo tipado; a zeragem automática ao descartar ainda não é emitida, portanto
os chamadores descartam ou sobrescrevem explicitamente buffers sensíveis quando necessário.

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

Representação na rede exata em bytes da RFC 8446 §7.1 para `HkdfLabel` de `"c hs traffic"`:

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← comprimento de "tls13 " ++ label (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 bytes
[0x20]                                         ← comprimento do contexto = 32
[Hash(ClientHello || ServerHello)]             ← bytes do contexto
```

Veja [`hkdf_expand_label_kat`](#references) e
[`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Catálogo de rótulos (`core.net.tls13.keyschedule.derive_secret`):

| Rótulo | Finalidade |
|--------|------------|
| `"ext binder"` | Chave de binder de PSK externa |
| `"res binder"` | Chave de binder de PSK de retomada |
| `"c e traffic"` | Tráfego inicial do cliente (0-RTT) |
| `"e exp master"` | Mestre de exportador inicial |
| `"c hs traffic"` | Tráfego de handshake do cliente |
| `"s hs traffic"` | Tráfego de handshake do servidor |
| `"c ap traffic"` | Tráfego de aplicação do cliente |
| `"s ap traffic"` | Tráfego de aplicação do servidor |
| `"exp master"` | Segredo mestre de exportador |
| `"res master"` | Segredo mestre de retomada |
| `"derived"` | Rótulo de encaminhamento entre estágios |
| `"finished"` | Derivação de chave do MAC Finished |
| `"key"` / `"iv"` | Chave / IV AEAD por registro |
| `"traffic upd"` | Rotação KeyUpdate |
| `"resumption"` | Derivação NST → PSK |

Veja [`derive_secret_label_distinct`](#references) (suporte ao V1).

## Segredo inicial (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 zeros se sem PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` recebe o resumo da transcrição
até o `ClientHello` completo, incluindo binders PSK, e retorna
`Result<SecretBytes, HkdfError>`. Sua saída tem 32 bytes para SHA-256 e 48
bytes para SHA-384. O auxiliar de dados antecipados (`core.net.tls13.handshake.early_data.derive`)
chama esse método e deriva `client_early_traffic` em conjunto.

Escolha uma chave de binder PSK com `derive_binder_key(&early, flavor)` de
`core.net.tls13.handshake.psk`. Use `BinderFlavor.ResumptionBinder` para um
tíquete de sessão e `BinderFlavor.ExternalBinder` para uma PSK provisionada
externamente. A escolha seleciona o rótulo HKDF usado pelo escalonamento de chaves e separa
os dois MACs de binder para a mesma PSK e transcrição.

`EarlySecret.derive_no_psk(hash)` produz a variante sem PSK em que a entrada de PSK
é o vetor totalmente nulo; `EarlySecret.derive_with_psk(hash, psk)`
extrai a partir de uma PSK fornecida. Veja [`early_secret_paths`](#references) e
[`early_data_budget`](#references).

## Segredo de handshake (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Segredo mestre (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 zeros)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Segredo de tráfego → chaves AEAD {#traffic-secret-aead-keys}

Chave e IV por registro são derivados por `TrafficSecret.derive_keys(key_len, 12)`
via `HKDF-Expand-Label`:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` fornece 16 bytes para AES-128-GCM / AES-128-CCM e 32 bytes
para AES-256-GCM / ChaCha20-Poly1305. `CipherSuite.is_supported()` negocia ativamente
`TlsAes128GcmSha256`, `TlsAes256GcmSha384` e
`TlsChaCha20Poly1305Sha256`.

## Rotação KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` avança o segredo de tráfego de aplicação:

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

O teorema V2 ([`v2_key_update_theorem`](#references)) verifica:

- Monotonicidade de contador: `generation_{N+1} = generation_N + 1` por direção.
- Limite de defasagem entre pares: `|generation_tx - generation_rx| ≤ 1` a qualquer momento.
- Reinicialização de sequência por registro: `record_seq = 0` em cada nova geração.

## Chave do MAC Finished {#finished-mac-key}

`TrafficSecret.finished_key()` deriva a chave de MAC para mensagens `Finished`:

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(tudo))
```

## Exportador (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` e
`EarlySecret.early_exporter_master(&transcript_after_ch)` expõem os segredos mestres
de exportador da RFC 8446 §7.5. Chamadores que implementam exportadores personalizados da RFC 5705
compõem-nos com `derive_secret_with_empty_transcript` e
`hkdf_expand_label`.

O QUIC **não** usa o exportador da RFC 5705 para proteção de pacotes: conforme
a RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` expande
o `TrafficSecret` do TLS 1.3 diretamente com `HKDF-Expand-Label` usando os rótulos
`"quic key"`, `"quic iv"`, `"quic hp"` e `"quic ku"` (para atualizações de chave).

## Teorema V1 {#v1-theorem}

`derive_secret` é injetivo nos rótulos: rótulos distintos produzem bytes de saída
distintos sob a suposição padrão de HMAC. V1
([`v1_derive_secret_theorem`](#references)) verifica estaticamente a distinção
do catálogo de rótulos e o contrato de comprimento de saída via `verum verify`.

## Referências {#references}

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
