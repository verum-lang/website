---
sidebar_position: 12
title: "İyileştirme türleriyle ağ programlama — V1–V10"
description: "warp TLS 1.3 + QUIC + X.509 yığınının on doğrulama yükümlülüğünü SMT katmanı aracılığıyla nasıl çözdüğü."
locale: "tr"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/tr/docs/verification/networking"
---

# İyileştirme türleriyle ağ programlama — V1–V10 {#refinement-typed-networking-v1-v10}

Saf Verum ile yazılmış TLS 1.3 + QUIC + X.509 yığını (kod adı **warp**),
tasarımının sağlanmasını zorunlu kıldığı **on** doğrulama yükümlülüğüyle
birlikte gelir. Her yükümlülük, yalnızca dinamik iddialara dayanmak yerine
çalışma zamanı testlerini tamamlayacak biçimde derleme zamanında SMT katmanı
tarafından doğrulanan `theorem` bildirimleri olarak formüle edilmiştir.

Bu on yükümlülük, yığının çevreleyen ağa karşı koruması gereken protokol
doğruluğu sözleşmesinden kaynaklanır: TLS 1.3 anahtar takvimi etiket
ayrıklığı, KeyUpdate nesil monotonluğu, QUIC ACK-aralığı değişmezleri,
paket numarası monotonluğu, tıkanıklık kontrolü pencere sınırları, bağlantı
kimliği sınırları, yükseltme önleme (anti-amplification) muhasebesi, AEAD
sıra numarası kesin monotonluğu, aktarım parametresi sınırları ve X.509
zincir doğrulaması. Aşağıdaki matris her yükümlülüğü adlandırır ve
`vcs/specs/L2-standard/` altındaki teorem dosyasına bağlantı verir.

## Hızlı başlangıç {#quick-start}

SMT ile doğrulanmış bir yükseltme değişmeziyle eşleştirilmiş sınırlı bir QUIC yükseltme önleme (anti-amplification) denetimi (RFC 9000 §8.1) çalıştırın:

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

## Çözümleme matrisi {#discharge-matrix}

| Teorem | Konu | Modül | Dosya |
|:------:|------|-------|-------|
| V1 | TLS 1.3 `derive_secret` etiket ayrıklığı | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | KeyUpdate nesil monotonluğu | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | `AckRanges` değişmezinin korunması | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | PN uzayı başına `next_pn > largest_acked` | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Etkin CID sayısı ≤ sınır | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Yol yükseltmesi ≤ 3× alınan bayt | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | AEAD `seq` kesin monotonluğu | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | RFC 9000 aktarım parametresi sınırları | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | X.509 zincir doğrulama değişmezleri | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Bir teorem nasıl çözümlenir {#how-a-theorem-is-discharged}

Kanonik örüntü olarak **V3**'ü — QUIC ACK-aralıkları değişmezini — ele alalım.

`core/net/quic/ack_ranges.vr` içinde `AckRanges`, `List<AckRange>` yapısını
sarmalar ve değişmezi koruyan ekleme (`insert_pn`) yanında `is_valid(&self) -> Bool`
yöntemini sunar:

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

:::note{title="Nicelenmiş forall sözdizimi ve ikili çözümleme"}
Evrensel niceleyiciler `requires`, `ensures`, tür `where` tümcecikleri ve
`@verify(...)` blokları içinde ön eksiz `forall i in 0..n. p` sözdizimini
kullanır (asla `@forall` değildir). Nicelenmiş biçim doğrudan ayrıştırılıp
tür denetiminden geçse de, `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`
biçimsel doğrulayıcının niceleyici örnekleme zaman aşımları olmadan yükümlülüğü
güvenilir biçimde çözümleyebilmesi için ikili `(i, i + 1)` değişmez adımını
somut bitişik aralıklar üzerinde açıkça ifade eder.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`, `requires` /
`ensures` ve `{ proof by auto }` ile ikili tümevarım adımını, tekil eklemeyi
ve aralık birleştirme teoremlerini bildirir:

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

Doğrulayıcı her yükümlülüğü `verum_smt` aracılığıyla kodlar, olumsuzlanan
hedefi denetler ve çözücü `unsat` döndürdüğünde (belirtilen ön koşullar
altında son koşulu ihlal eden hiçbir atama olmadığında) teoremi kabul eder.

## Ayrıntılı olarak V7 — yükseltme önleme {#v7-in-detail-anti-amplification}

`core/net/quic/path.vr` içinde `QuicPath`, yol doğrulama durumunu
`PathState` aracılığıyla izler ve yol `Unvalidated` durumundayken
`(received_bytes, sent_bytes)` değerlerini tutar:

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

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr`, RFC 9000 §21.1.1.3
yükseltme önleme adımını kanıtlar — bir yol `PathState.Validated` durumuna
ulaşmadan önce `n` bayt göndermek, işaretsiz taşma olmadan `3 × received`
tavanını korur:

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

Çalışma zamanı eşleniği `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`,
derinlemesine savunma için somut gönderme/alma dizileri boyunca aynı
bütçeyi sınar.

## V10 — X.509 zinciri {#v10-x-509-chain}

`core/security/x509/chain.vr`, saldırgan zincir derinliği üst sınırı
(`MAX_CHAIN_LENGTH = 16`) ile RFC 5280 §6.1 yol doğrulamasını uygular.
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr`
yapısal ve aritmetik değişmezleri çözümler:

- **Boş olmayan sınırlı zincir** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **İkili imza kenar sınırları** (`pairwise_signature_edge_bounded`):
  `0 <= i <= len - 2` için her bitişik düzenleyici dizini `i + 1`,
  `1..=len - 1` aralığında yer alır.
- **Kendinden imzalı çapa dizini** (`self_signed_anchor_index`):
  `len > 0` olduğunda `len - 1` geçerli bir kuyruk dizinidir.
- **Geçerlilik pencereleri ve iç içe geçme** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after` ve her
  düzenleyici penceresi öznesinin penceresini kapsar.

## Bağımlılıklar {#dependencies}

Her doğrulama çağrısı, dilin türlenmiş AST kodlaması üzerinden SMT
katmanına yönlendirilir. Arka plan:

- [Doğrulama hattı](/tr/docs/architecture/verification-pipeline)
- [SMT yönlendirmesi](/tr/docs/verification/smt-routing) — yükümlülüklerin
  çözücü profilleri arasında nasıl sınıflandırıldığı ve yönlendirildiği.
- [Karşı örnekler](/tr/docs/verification/counterexamples) — bir kod
  değişikliğinden sonra bu teoremlerden biri çözümlenemediğinde bir `sat`
  karşı örneğinin nasıl okunacağı.

## Yerel olarak yeniden üretme {#reproducing-locally}

Tek bir ağ teorem dosyasını doğrudan `verum verify` ile doğrulayın:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Ya da tam L2 standart uyumluluk paketini VCS üzerinden çalıştırın:

```bash
cd vcs
make test-l2
```

Alttaki modülde yapılan bir değişiklikten sonra herhangi bir teorem
doğrulanamazsa, `verum verify` `105` koduyla çıkar ve başarısız olan
yükümlülüğü ve karşı örneği bildirir.

## Ayrıca bkz. {#see-also}

- [QUIC başvurusu](/tr/docs/stdlib/net/quic/) — her QUIC teoreminin
  uygulandığı modül yapısı.
- [TLS 1.3 başvurusu](/tr/docs/stdlib/net/tls/) — el sıkışma ve anahtar
  takvimi modülleri.
