---
sidebar_position: 19
title: "Sürekli kıyaslama"
description: "Verum dokümantasyonu: Sürekli kıyaslama."
locale: "tr"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/tr/docs/tooling/benchmarking"
---

# `verum benchmark` — Coq / Lean4 / Isabelle / Agda ile birebir karşılaştırma {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark`, kanıt yardımcısı ekosistemi değerlendirmesi için birebir
karşılaştırma yüzeyidir. Sabit bir referans paketini bir veya daha fazla
sisteme karşı çalıştırın ve kanonik başarım / güven / yetenek boyutları
genelinde tipli bir karşılaştırma matrisi üretin.

Amaç **yeniden üretilebilirliktir**: herkes paketi yeniden çalıştırıp sayıları
doğrulayabilir. Pazarlama iddiaları değil — yalnızca doğrulanabilir ölçümler.

## Hızlı başlangıç {#quick-start}

`verum bench` altında istatistiksel `@bench` donanımlarını bağlamadan önce
bir iş yükünü doğrudan `core.time.Instant` ile ölçün:

```verum
mount core.time.{Instant};

fn sum_prefix(n: Int) -> Int {
    let mut acc = 0;
    for i in 1..=n {
        acc += i;
    }
    acc
}

fn main() {
    let start = Instant.now();
    let total = sum_prefix(1000);
    let elapsed_ns = start.elapsed().as_nanos();
    assert_eq(total, 500500);
    assert(elapsed_ns >= 0);
    print(f"benchmarking ok: total={total}");
}
```

## Zihinsel model {#mental-model}

Verum beş kanıt yardımcısını kıyaslar:

- **Verum** — diğerlerine karşı kıyasladığımız sistem.
- **Coq** (`rocq` takma adıyla da erişilebilir) — `coqc`.
- **Lean 4** / **Mathlib** (takma adlar: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (takma adlar: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Her (sistem, teorem) çifti için çalıştırıcı; sistem etiketini, paket + teorem
tanımlayıcılarını, ölçülen metriği, değeri, bir Unix zaman damgasını ve isteğe
bağlı bir yeniden üretilebilirlik zarfını (girdi derleminin hash’i) taşıyan bir
**BenchmarkResult** yayar. Teorem başına metrikler, `ComparisonMatrix`
aracılığıyla paket düzeyinde bir lider tablosunda toplanır.

## 9 kanonik metrik {#the-9-canonical-metrics}

| Metrik | Yön | Neyi ölçer |
|---|---|---|
| `kernel_loc` | düşük olan daha iyi | Güvenilir Hesaplama Tabanı (TCB) boyutu: çekirdek satır sayısı (LOC) + geçişli güven bağımlılıkları. |
| `lines_per_second` | yüksek olan daha iyi | Derleme / doğrulama hızı (LOC/s). |
| `theorems_per_second` | yüksek olan daha iyi | Saniye başına doğrulanan teorem sayısı. |
| `peak_rss_bytes` | düşük olan daha iyi | Teorem başına tepe yerleşik bellek kümesi boyutu (bayt). |
| `elapsed_ms` | düşük olan daha iyi | Teorem başına duvar saati süresi (milisaniye). |
| `cross_format_exports` | yüksek olan daha iyi | Kanıtı yeniden denetleyen bağımsız çekirdek biçimleri. Verum hedefi: 4 (Coq + Lean + Isabelle + Dedukti); yabancı sistemler yalnızca kendilerini yeniden denetler ⇒ 1. |
| `tactic_coverage_percent` | yüksek olan daha iyi | Taktik kütüphanesinin tek satırlık çağrılarla kapattığı standart yükümlülüklerin oranı (`[0, 100]`). |
| `trust_diversification_count` | yüksek olan daha iyi | Güven çemberinde her teorem üzerinde uzlaşan farklı çekirdek sayısı. |
| `llm_acceptance_percent` | yüksek olan daha iyi | LLM tarafından önerilen ve çekirdekten geçen kanıtların oranı (`[0, 100]`). Verum bunu LCF tarzı hata durumunda kapalı (fail-closed) döngü ile destekler (bkz. **[LLM taktik protokolü](/tr/docs/tooling/llm-tactic)**); benzer sistemlerin taban değeri %0’dır. |

`verum benchmark metrics` bu listeyi `higher_is_better` yönüyle birlikte
yazdırır.

## Alt komut başvurusu {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Paketi tek bir sisteme karşı çalıştırır. Teorem başına metrikler için her
(teorem, metrik) çifti başına bir `BenchmarkResult`, ayrıca paket düzeyindeki
metrikler (ör. `kernel_loc`) için metrik başına bir sonuç üretir.

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare` {#compare}

Paketi istenen her sisteme (`--system` verilmediğinde beşinin tümüne) karşı
çalıştırır ve karşılaştırma matrisini üretir.

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC (leader) | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s (leader) | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 (leader) | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% (leader) | 0.0% | 0.0% | 0.0% | 0.0% |
```

Markdown biçimlendirici, her metrik için kazanan hücreye bir lider işaretçisi
ekler. Markdown çıktısı doğrudan sürüm notlarına veya karşılaştırma sayfalarına
yapıştırılabilir. JSON çıktısı tam yapılandırılmış matrisin yanı sıra CI
kapıları için uygun bir `leaders` özeti de üretir.

### `metrics` {#metrics}

Desteklenen her metriği `higher_is_better` yönüyle birlikte yazdırır — belirli
bir metrik için hangi yönün "daha iyi" anlamına geldiğini bilmesi gereken CI
betikleri için kullanışlıdır.

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## Referans çalıştırıcılar ve üretim arka uçları {#reference-runners-and-production-backends}

CLI, belgelenmiş ekosistem boyutlarını yansıtan sabit taban değerleri üreten
belirlenimli **referans (`mock`) çalıştırıcılarla** birlikte gelir:

- Verum çekirdek TCB’si: tek bir inceleyici / tek oturumlu denetim bütçesinde
  tutulur — hükümleri üreten güven sınırı alt kümesidir. Çevredeki çekirdek
  altyapısı (apply-graph, ATS-V dağıtımı, bridge-audit) aynı sandığın
  parçasıdır ancak çekirdek hükümlerini üretmek yerine tüketir; bu nedenle
  iddia edilen TCB’nin dışında kalır. Buna karşılık ana akım kanıt
  yardımcıları kabaca iki büyüklük mertebesi daha büyük güvenilir tabanlarla
  dağıtılır: Coq’un çekirdeği yüz bin satır OCaml düzeyindedir, Lean 4’ün
  çekirdeği on binlerce satırdır, Isabelle on binlerin alt dilimindedir ve
  Agda benzer boyuttadır. Verum’un daha küçük TCB’si LCF tarzı tasarımın
  temel amacıdır — kıyaslama, bu daha küçük yüzeyin büyük olanlarla aynı
  kanıt yükümlülüklerini yakalayıp yakalamadığını karşılaştırır.
- Derleme hızı: Verum için hedef ≥ 50 KLOC/s; karşılaştırma kümesindeki ana
  akım önceden derleyiciler (AOT) genellikle 15–30 KLOC/s aralığında ölçülür.
- LLM kabul oranı: Verum’un LCF tarzı hata durumunda kapalı döngüsü spekülatif
  taktikleri kabul-veya-ret hükümlerine dönüştürür; ana akım karşılaştırma
  kümesinde eşdeğer bir özellik yoktur.

Bu belirlenimli taban değerler protokol biçimini, matris toplamasını, lider
tespit sözleşmesini ve `plain` / `json` / `markdown` / `csv` çıktı şemalarını
doğrular — bunlar harici `coqc`, `lean`, `isabelle` veya `agda` ikili
dosyalarının canlı duvar saati çağrıları **değildir**. Harici araç
çalıştırıcıları aynı `BenchmarkRunner` arayüzüne takılır ve birebir aynı
şemaları üretir; bu sayede `verum benchmark compare --format json` tüketen CI
iş akışlarında şema değişikliği gerekmez.

## Yeniden üretilebilirlik zarfı {#reproducibility-envelope}

Her sonuç, girdi derleminin + araç sürümünün hash’i olan isteğe bağlı bir
`repro_envelope` alanı taşır. Ayarlandığında, aynı donanımda aynı hash + aynı
araç sürümü aynı değeri yeniden üretmelidir. Zarf, denetlenebilir iddiadır:

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

Bir inceleyici zarf hash’ini alıp eşleşen derlem anlık görüntüsünü indirebilir,
eşleşen araç sürümlerini kurabilir ve yeniden çalıştırarak (donanım gürültüsü
sınırları içinde) aynı sayıyı elde edebilir. Sapma, taban çizgiye karşı bir CI
farkı olarak ortaya çıkar.

## CI kullanımı {#ci-usage}

Herhangi bir sistemdeki gerilemenin hemen ortaya çıkması için sistemler arası
lider tablosunu sabitleyin:

```bash
# .github/workflows/bench.yml — haftalık çalışır
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

Standart sürüm duyurusu iş akışı:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Çıktı şemaları {#output-schemas}

### JSON (`compare --format json`) {#json-compare-format-json}

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV (`compare --format csv`) {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`) {#markdown-compare-format-markdown}

Metrik başına lider hücreyi işaretleyen (yukarıdaki örneğe bakın), sürüm
notları ve karşılaştırma tabloları için biçimlendirilmiş bir özet tablo.

## Çapraz başvurular {#cross-references}

- **[Taktik kataloğu](/tr/docs/tooling/tactic-catalogue)** —
  `tactic_coverage_percent` metriğini besleyen birleştirici yüzeyi.
- **[LLM taktik protokolü](/tr/docs/tooling/llm-tactic)** —
  `llm_acceptance_percent` metriğini besleyen LCF tarzı hata durumunda kapalı
  döngü.
- **[Otomatik makale üreticisi](/tr/docs/tooling/auto-paper)** — dışa
  aktarılan her makale taslağı, makale şablonuna borulanan
  `verum benchmark compare --format markdown` komutuyla en güncel karşılaştırma
  matrisini içerebilir.
- **[Yabancı sistem içe aktarımı](/tr/docs/tooling/foreign-import)** —
  `cross_format_exports` metriğinin tersi: yabancı bir teoremi Verum’a içe
  aktarın.
- **[Artımlı önbellek](/tr/docs/tooling/incremental-cache)** — bir kıyaslama
  doğrulandıktan sonra kapanış önbelleği sonraki çalıştırmaları ucuzlatır.
