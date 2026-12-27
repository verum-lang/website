---
sidebar_position: 14
title: Artımlı doğrulama önbelleği
description: "Verum dokümantasyonu: Artımlı doğrulama önbelleği."
locale: "tr"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/tr/docs/tooling/incremental-cache"
---

# `verum cache-closure` — Teorem bazlı artımlı doğrulama önbelleği {#verum-cache-closure-per-theorem-incremental-verification-cache}

Yüzlerce teorem içeren derlemler için (tipik bir araştırma derlemi 30 ila
1000+ teorem aralığındadır) her kaydetmede tam yeniden denetim kabul edilemez.
Verum'un **kapanış-özeti (closure-hash) artımlı önbelleği**, disk üzerinde
teorem bazlı `(fingerprint → verdict)` kayıtları saklar; bir doğrulama
çalıştırması `Ok` kararı için parmak izi eşleşmesi gördüğünde çekirdek / SMT
yeniden denetimini tamamen atlar.

## Hızlı başlangıç {#quick-start}

`@const fn` aracılığıyla deterministik bir derleme zamanı parmak izi sabiti
hesaplayın ve çalışma zamanında özdeş sonuçları doğrulayın:

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## Zihinsel model {#mental-model}

Her teoremin türlendirilmiş bir **kapanış parmak izi** (closure fingerprint)
vardır:

```text
ClosureFingerprint = blake3(
    kernel_version       // her Verum çekirdek sürümüne sabitlenir
    +  signature         // teorem imza yükü
    +  body              // kanıt gövdesi yükü
    +  citations         // sıralanmış + tekilleştirilmiş @framework atıfları
)
```

Parmak izi şu durumlarda değişir:

- Teoremin imzası değiştiğinde (yeniden adlandırma, `requires` yan tümcesi
  ekleme, dönüş türünü değiştirme).
- Kanıt gövdesi değiştiğinde (taktik ekleme, `apply` hedefini değiştirme).
- Geçişli `@framework(name, "citation")` atıf kümesi değiştiğinde (özetleme öncesinde
  sıralama + tekilleştirme uygulanır — sıra önemsizdir).
- **Çekirdek sürümü değiştiğinde.** Herhangi bir çekirdek kuralı düzenlemesi
  sabitlenmiş çekirdek sürümünü değiştirir; bu da TÜM önbellekleri koşulsuz
  olarak geçersiz kılar — güven sınırı değişmiştir.

Önbellek araması türlendirilmiş bir **karar** (decision) döndürür:

| Karar | Anlam |
|---|---|
| `Skip` | Parmak izi eşleşiyor, önbellekteki karar Ok idi — çekirdek yeniden denetimini tamamen atla. |
| `Recheck (no_cache_entry)` | Bu teoremi ilk kez görüyoruz. |
| `Recheck (fingerprint_mismatch)` | Önbellek yazıldığından bu yana teorem değişmiş. |
| `Recheck (kernel_version_changed)` | Çekirdek sürümü kayması — tüm önbellek geçersiz kılındı. |
| `Recheck (previous_verdict_failed)` | Önbellekteki karar başarısızlıktı; yeniden doğrulanmalıdır (çekirdek yeni kurallar öğrenmiş olabilir). |

Her yeniden denetim **belirli bir nedene izlenebilir** — sessiz geçiş yoktur.
Sözleşmenin özü budur.

## Üretim bağlantısı {#production-wiring}

Önbellek, `verum verify` komutunun teorem-kanıt veri hattına bağlıdır. İki
bayrak onu denetler:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — önbelleği etkinleştirir. Varsayılan olarak kapalıdır.
- `--closure-cache-root <PATH>` — önbellek kökünü geçersiz kılar.
  `--closure-cache` bayrağını örtük olarak açar. Standart CI kullanımı, birden
  çok aracının önbelleğe alınmış kararları yeniden kullanabilmesi için bunu
  paylaşılan bir NFS yoluna yönlendirmektir.

Ayarlanmadığında önbellek kökü varsayılan olarak şuraya konumlanır:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— bu, Verum'un `target/` derleme çıktısı düzenini yansıtır.

Doğrulama çalıştırması özeti bir önbellek isabet oranı satırı içerir:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

Kapanış önbelleği CLI bayrakları aracılığıyla yapılandırılır (`verum verify`
üzerinde `--closure-cache` ve `--closure-cache-root`, `verum cache-closure`
üzerinde ise `--root`). `verum.toml` dosyasının `[verify]` bölümü
`closure_cache_*` anahtarlarını **tanımlamaz**; bunun `cache_dir`,
`cache_max_size`, `cache_ttl`, `distributed_cache` ve
`distributed_cache_trust` anahtarları ayrı genel doğrulama önbelleğini
yapılandırır (bkz. [Başvuru → verum.toml](/tr/docs/reference/verum-toml)).

## Alt komut başvurusu {#subcommand-reference}

`verum cache-closure` alt komutu önbellek için inceleme / denetim yüzeyidir:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` varsayılan önbellek konumunu geçersiz kılar (verify tarafındaki
bayrakla aynı varsayılan). Her alt komut, eksikse kök dizini otomatik olarak
oluşturur.

### `stat` {#stat}

Özet istatistikler:

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` ve `misses`, süreç içi önbellek örneği tarafından yönetilen canlı
sayaçlardır; `stat` alt komutu **diskteki** durumu ve depolanan sayaçları
bildirir (yeni tutamaçlar için 0 ile başlar — bunlar doğrulama veri hattının
çalıştırma başına telemetrisi içindir).

### `list` {#list}

Şu anda önbellekte bulunan her teorem adı, satır başına bir tane.

### `get <theorem>` {#get}

Tek bir kaydı (parmak izi + karar) yazdırır. Düz metin:

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

Eksik bir teorem adında sıfırdan farklı çıkış kodu döndürür.

### `clear` {#clear}

Her girdiyi kaldırır. Eşgüçlüdür (idempotent) (boş bir önbelleği temizlemek
`cleared: 0` ile sıfır çıkış kodu döndürür).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Önbelleği yoklayın: çekirdeği çağırmadan verilen parmak izi için Skip / Recheck
bildirin. Parmak izini üretmek için imza / gövde / atıf yükleri blake3 ile
özetlenir. Ayrıntılandırılmış (elaborated) teoremin herhangi bir kararlı
serileştirmesi çalışır (doğrulama veri hattı bunu otomatik olarak yapar);
CLI'dan anlık kullanım için yalnızca kanonik dizeleri vermeniz yeterlidir.

`--kernel-version` varsayılan olarak çalışan çekirdek sürümünü alır.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## Doğrulama sözleşmesi {#validation-contract}

<!-- Deliberately not attributed to one command: the rules below
     span several subcommands of this family, so the CLI-flag gate
     cannot read them as one command's option table. -->

| Kural | Hata |
|---|---|
| `--format` `plain`/`json` değil | `--format must be 'plain' or 'json'` |
| `decide --signature` boş | `--signature must be non-empty` |
| `decide --body` boş | `--body must be non-empty` |
| `get <theorem>` eksik | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` hatasızdır (boş bir önbellek kökünde bile çıkış 0
döndürür — kökü otomatik oluştururlar).

## Depolama düzeni {#storage-layout}

Önbellek, önbellek kökü altında teorem başına bir JSON dosyası tutar:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Dosya adı = `<sanitized_name>-<short_blake3>.json`. Adlar temizlenir
(alfasayısal / `.` / `-` / `_` korunur; geri kalan her şey `_` ile
değiştirilir); 32 bitlik bir blake3 son eki, temizlenmiş gövdeler çakışsa bile
farklı adların farklı dosyalara eşlenmesini sağlar.

JSON dosya biçimi:

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

Bozuk / okunamayan dosyalar sessizce "girdi yok" olarak ele alınır — ayrıştırma
hataları çalıştırmayı zehirlemek yerine zarif bir şekilde yeniden denetime
dönüşür.

## Dağıtık önbellek (CI) {#distributed-cache-ci}

Önbellek paylaşan CI aracıları için `--closure-cache-root` bayrağını bağlı bir
NFS yoluna yönlendirin (veya `rsync` / nesne depolama ile eşitleyin):

```bash
# CI aracısı A, 09:00'da çalışır:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# CI aracısı B, 09:05'te aynı dal üzerinde çalışır:
#   teorem 137 → SKIP (aracı A'nın çalıştırmasından isabet)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

Paylaşılan kök deseni, bir POSIX dizini sunan herhangi bir depolama arka
ucuyla (yerel disk, NFS, ZFS, EFS) çalışır. Nesne depolama veya Redis
destekli doğrulama önbelleklemesi için ayrı
`verum verify --distributed-cache URL` (`[verify].distributed_cache`)
önbellek katmanını kullanın.

## Önbellek geçersiz kılma politikaları {#cache-invalidation-policies}

Önbellek girdileri otomatik olarak geçersiz kılar — elle "bayat girdi"
algılama adımı yoktur. Dört geçersiz kılma tetikleyicisi şunlardır:

1. **Çekirdek sürümü kayması** — depolanan `kernel_version` değeri çalışan
   çekirdekten farklı olan her girdi `Recheck` olarak değerlendirilir. Çekirdek
   kuralı düzenlemeleri sürümü artırır; böylece kullanıcılar araç zinciri
   yükseltmesinde otomatik olarak yeniden doğrular.
2. **Parmak izi uyuşmazlığı** — teoremin imzasında, kanıt gövdesinde veya atıf
   kümesinde yapılan herhangi bir değişiklik yeni bir parmak izi üretir.
3. **Önceki başarısızlık** — önbelleğe alınmış bir `Failed` kararı her
   denetimde yeniden çalışır. Bu kasıtlıdır: çekirdek daha önce açık kalan bir
   yükümlülüğü kapatan yeni kurallar öğrenmiş olabilir; araç zinciri
   ilerlediyse başarısızlığa inanmaya devam etmek istemezsiniz.
4. **Elle `clear`** — `verum cache-closure clear` her girdiyi kaldırır; temiz
   bir derlemeyi ölçmeden önce kullanışlıdır.

## Çapraz başvurular {#cross-references}

- **[Doğrulama → CLI iş akışı](/tr/docs/verification/cli-workflow)**
  — `--closure-cache` tümleştirmesi dahil `verum verify` komutunun tam bayrak
  matrisi.
- **[Mimari → artımlı derleme](/tr/docs/architecture/incremental-compilation)**
  — daha geniş artımlı derleme veri hattı (derleme önbelleği, VBC önbelleği,
  kanıt önbelleği).
- **[Otomatik makale üreticisi](/tr/docs/tooling/auto-paper)** — işlenen her
  teorem, yeniden üretilebilirlik zarfı için aynı kapanış özetini taşır.
