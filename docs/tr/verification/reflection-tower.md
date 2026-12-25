---
sidebar_position: 9
title: "Yansıtma kulesi — yapısal tanılamalar"
description: "Bildirilen evren ayak izlerini ve sonlu yansıtma örneklerini, denetlenmiş matematiksel kanıtlarla karıştırmadan inceleyin."
slug: "/tr/docs/verification/reflection-tower"
locale: "tr"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# Yansıtma kulesi {#reflection-tower}

`verum audit --reflection-tower`, bildirilen kural ayak izlerini ve sonlu
yansıtma örneklerini inceler. Bir tutarlılık kanıtını, meta-sınıflandırma
kararlılaşmasını, bir kardinal sınırını veya boş bir mutlak katmanı yeniden
oynatmaz. Gözlemlenen her yapısal koşul geçerli olduğunda bile kanıt durumu
`structural_only` olur.

Bu ayrım raporun nasıl kullanılacağını belirler. Rapor, üstverideki ve
örneklenmiş hesaplamalardaki sapmaları ortaya çıkarabilir. Sonlu bir indis
kümesinden evrensel bir teorem kuramaz, bir atfı kanıta dönüştüremez veya
Gödel’in eksiklik teoremlerini aşamaz.

## Aşamaların tanımladıkları {#what-the-stages-describe}

Rapor, yansıtma modelinden dört adlandırılmış aşamayı korur:

| Yapıcı | İncelenen veri | Kurulamayan şey |
|---|---|---|
| `Base` | Bildirilen kural başına aksiyomlar ve erişilemez kardinal ayak izi. | Kuralın bu varsayımlardan türetilebilir olduğu. |
| `StableUnderUniverseAscent` | Seçilmiş evren indislerindeki örneklenmiş tanık bayrakları. | Her indiste kararlılaşma veya altta yatan kuramların eşdeğerliği. |
| `BoundedByOneInaccessible` | Bildirilen kardinal indislerinin yapılandırılan tavanla karşılaştırılması. | Tüm bir yansıtmalı kule için göreli tutarlılık teoremi. |
| `AbsoluteBoundaryEmpty` | Modelin kaydedilmiş sınır koşulu ve atfı. | Kaynak ifadeyi sağlayan bir matematiksel nesnenin var olmadığı. |

`ConstructiveMetaStabilisationWitness` gibi adlar ve `discharge` içeren
eski alanlar modelin API’sine aittir. Bunların boole değerleri, model
tarafından adlandırılan önermelerin sakinleri (inhabitants) değil, birer
gözlemdir. Yetkili kanıt durumu bunlara açıkça eşlik eder.

## Tanılamayı çalıştırma {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

Komut `target/audit-reports/reflection-tower.json` dosyasını yazar. Rapor
doğrulanmamış kanıt yükümlülükleri içerdiği için sıfırdan farklı çıkış kodu
verir. Olumlu bir yapısal gözlem bu kanıt geçidini geçirmez.

Rapor `schema_version: 4` kullanır ve şu alanları ayırır:

| Alan | Anlamı |
|---|---|
| `proof_status` | `structural_only`: bu denetim tarafından hiçbir matematiksel kanıt yeniden oynatılmadı. |
| `load_bearing` | `false`: yapısal tanılamalar belirtilen yükümlülükleri çözmez. |
| `structurally_consistent` | İncelenen yapısal koşulların uyuşup uyuşmadığı. |
| `structurally_positive_stage_count` | Olumlu tanılamaya sahip aşama sayısı. |
| `structurally_positive_sample_count` | Olumlu tanılamaya sahip örneklenmiş indis sayısı. |
| `discharged_stage_count` | Sıfır; olumlu aşama sayısının takma adı değildir. |
| `constructive_discharged_count` | Sıfır; olumlu örnek sayısının takma adı değildir. |
| `base_footprint.declared_footprint_within_ceiling` | Bildirilen ayak izinin yapılandırılan tavana sığıp sığmadığı. |

`stages` içindeki her girdi `diagnostic_holds`,
`proof_status: "structural_only"` ve `discharges: false` içerir. Eski
`constructive_discharges_at_sampled_indices` dizisindeki girdiler de aynı
ayrıma sahiptir. Kaynakça atıfları ve kaynak yolları hedeflenen matematiği
tanımlar; çevirisini veya kanıtını sertifikalamaz.

## Güven sınırı {#trust-boundary}

`VerificationVerdict::StructuralOnly`, birleştirmenin olumlu bir tanılamayı
kanıt olarak değerlendirmesini önler. Başka bir ifade için kabul edilmiş bir
sertifika, kalan bu yükümlülükleri çözemez.

Matematiksel iddialardan birini kanıtlamak için tam biçimsel ifadesini, tüm
varsayımlarını ve bu ifadeye karşı denetlenmiş bir kanıt terimini sağlayın.
Yerel kanıt yolu, yargıları `verum_proof` içindeki yerine koyma ve
normalleştirme denetleyicilerini kullanarak yeniden oynatır. Kaynak düzeyinde
sertifikasyon ayrıca seçilen kaynak bildiriminin sadık bir biçimde
detaylandırılmasını gerektirir. Her iki yol da yansıtma modelinin
bayraklarından dışsal bir teorem türetmez.

Gerçekleşim `crates/verum_kernel/src/reflection_tower.rs` içindedir;
CLI serileştirmesi ve çıkış davranışı `crates/verum_cli/src/commands/audit.rs`
içindedir.

## İlgili dokümantasyon {#related-documentation}

- [Kanıt dürüstlüğü denetimi](./proof-honesty.md): kanıt gövdesi biçimi ve kanıt envanterleri.
- [Kanıt dışa aktarımı](./proof-export.md): kaynak karşılığı ve sertifika sınırları.
- [Çekirdek modül haritası](./kernel-module-map.md): ayrı doğrulama ve denetim yüzeyleri.
- [Denetim protokolü](../architecture-types/audit-protocol.md): geçit başına raporların yorumlanması.
