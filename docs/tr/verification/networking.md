---
sidebar_position: 12
title: "İyileştirme türleriyle ağ programlama — V1–V10"
description: "warp TLS 1.3 + QUIC + X.509 yığınının on doğrulama yükümlülüğünü SMT katmanı aracılığıyla nasıl çözdüğü."
locale: "tr"
canonicalId: "verification/networking"
canonicalSha256: "e31a8992e63afe61"
slug: "/tr/docs/verification/networking"
---

# İyileştirme türleriyle ağ programlama — V1–V10 {#refinement-typed-networking-v1-v10}

Saf Verum ile yazılmış TLS 1.3 + QUIC + X.509 yığını (kod adı **warp**),
tasarımının sağlanmasını zorunlu kıldığı **on** doğrulama yükümlülüğüyle birlikte
gelir. Her biri çağrı noktasında iyileştirme türleriyle ifade edilmiştir;
dolayısıyla SMT katmanı bunları derleme zamanında çözümler — bunlar çalışma
zamanı doğrulamaları (assert) veya birim testleri değildir.

Bu on yükümlülük, yığının çevreleyen ağa karşı koruması gereken protokol
doğruluğu sözleşmesinden kaynaklanır: TLS 1.3 el sıkışma durum makinesinin
iyi biçimliliği, QUIC paket numarası monotonluğu, tıkanıklık kontrolünde
bozulmayan pencere sınırları, yükseltme önleme (anti-amplification) muhasebesi,
AEAD sıra numarası kesin monotonluğu, aktarım parametresi sınırları ve X.509
zincir doğrulaması. Aşağıdaki matris her birini adlandırır ve kanıtına bağlantı
verir.

Bu sayfa her yükümlülüğü teorem dosyasıyla, sözleşmeyi taşıyan türle ve
çözücünün kullandığı kanıt taktiğiyle eşleştirir.

## Çözümleme matrisi {#discharge-matrix}

| Teorem | Konu | Dosya | Kanıt süresi |
|:------:|------|-------|:------------:|
| V1 | TLS 1.3 `derive_secret` etiket ayrıklığı | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | KeyUpdate nesil monotonluğu | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | `AckRanges.insert` değişmezinin korunması | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | PN uzayı başına `next_pn > largest_acked` | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | Etkin CID sayısı ≤ sınır | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | Yol yükseltmesi ≤ 3× alınan bayt | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | AEAD `seq` kesin monoton | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | Aktarım parametreleri sınırları | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | X.509 zincir doğrulaması | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## Bir teorem nasıl çözümlenir {#how-a-theorem-is-discharged}

Kanonik örnek olarak **V3** — ACK aralıkları değişmezini — ele alalım.

`AckRanges` türü değişmezini bir iyileştirme türü içinde taşır:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // kesin azalan, boşluk >= 2
```

:::note{title="Nicelenmiş `forall` sözdizimi ve ikili çözümleme"}

Evrensel niceleyiciler `requires`, `ensures`, tür `where` yan tümceleri ve
`@verify(...)` blokları içinde ön eksiz `forall i in 0..n. p` sözdizimini
kullanır (asla `@forall` değildir). Nicelenmiş biçim doğrudan ayrıştırılıp
tür denetiminden geçse de,
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` dosyası ikili
`(i, i + 1)` değişmez adımını somut komşu aralıklar üzerinde açıkça ifade
eder; böylece biçimsel doğrulayıcı yükümlülüğü niceleyici örnekleme zaman
aşımlarına takılmadan güvenilir biçimde çözümler.

:::

`AckRanges.insert(pn)` bir son koşul (postcondition) taşır:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` yükümlülüğü bildirir:

```verum
@verify(formal)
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

`well_formed`, türün taşıdığı `forall` yükleminin aynısıdır. Doğrulayıcı
`insert` işlevinin AST'sini (`core/net/quic/ack_ranges.vr` içinde yaşar) alır,
`verum_smt::backend` üzerinden kodlar ve `(ranges, pn)` üzerinde doğrulama
koşulunu (VC) üretir. Derleyici
[`verification/smt-routing`](/tr/docs/verification/smt-routing) içindeki
`refinement_reflection` stratejisi üzerinden yönlendirir ve `unsat` (son koşulun
değillemesinin sağlanamaz olması) döndürür; bu da geçerliliğin kanıtıdır.

## Ayrıntılı olarak V7 — yükseltme önleme {#v7-in-detail-anti-amplification}

`Path`, `bytes_sent` ve `bytes_received` değerlerini izler ve giden paket
üretimini denetler:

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

V7 şunu ifade eder: yol henüz doğrulanmamışken, `bytes_sent` değerini 3×
tavanının üzerine çıkaracak hiçbir `can_send` çağrısı `Ok(_)` döndüremez.
Çözücü bunu şu gerektirmeyi kanıtlayarak çözümler: `requested ≤
3*bytes_received - bytes_sent` (`Ok` döndüren tek dal).

Çalışma zamanı eşleniği: `path_anti_amp.vr` derinlemesine savunma amacıyla
aynı özelliği onlarca ekleme dizisi üzerinden sınar.

## V10 — X.509 zinciri {#v10-x-509-chain}

On yükümlülük arasında yapısal olarak en kapsamlı olanıdır. `VerifiedChain`
şunu taşır:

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

Üç alt koşul: boş olmaması, her komşu kenarın imzasının geçerli olması ve
kök çapanın güven deposunda bulunması. `chain.validate(chain, &trust)` dönüş
türü iyileştirilmiş `VerifiedChain` olan yapıcı işlevdir — dolayısıyla onu
çağırıp açmak kanıt yapıtının kendisidir.

## Bağımlılıklar {#dependencies}

Her doğrulama çağrısı, dilin türlenmiş AST kodlaması modülo QF_AUFLIA
üzerinden SMT katmanına yönlendirilir. Arka plan:

- [Doğrulama ardışık düzeni](/tr/docs/architecture/verification-pipeline)
- [SMT yönlendirme](/tr/docs/verification/smt-routing) — SMT'nin, iyileştirme
  yansımasının (refinement reflection) veya yedek soyut yorumlayıcının ne zaman
  kullanılacağı.
- [Karşı örnekler](/tr/docs/verification/counterexamples) — bir kod
  değişikliğinden sonra bu teoremlerden biri çözümlenemediğinde bir `unsat`
  başarısızlığının nasıl okunacağı.

## Yerel olarak yeniden üretme {#reproducing-locally}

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

Altta yatan modülde yapılan bir değişiklikten sonra bu on teoremden herhangi
biri `verify-fail` durumuna düşerse değişiklik derleme zamanında reddedilir
— bir tür hatasıyla aynı disipline sahiptir. CI kapısı her commit'te her
yükümlülüğü `warp` ağ derlemine karşı çalıştırır.

## Ayrıca bkz. {#see-also}

- [QUIC başvurusu](/tr/docs/stdlib/net/quic/) — her teoremin uygulandığı
  modül yapısı.
- [TLS 1.3 başvurusu](/tr/docs/stdlib/net/tls/) — el sıkışma tarafı.
