---
sidebar_position: 15
title: "Otomatik makale üreticisi"
description: "Verum dokümantasyonu: Otomatik makale üreticisi."
locale: "tr"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/tr/docs/tooling/auto-paper"
---

# `verum doc-render` — Otomatik makale dokümantasyon üreticisi {#verum-doc-render-auto-paper-documentation-generator}

Bir Verum derlemi hem biçimsel bir kanıt hem de bir makale taslağı görevi görür.
**`verum doc-render`, `.vr` derlemini tek doğruluk kaynağı hâline getirir**:
projedeki her `theorem`, `lemma`, `corollary` ve `axiom` bildirimini
(veya `--public` ile yalnızca `public` bildirimleri) dolaşır, her öğeyi
tipli bir `DocItem` yapısına yansıtır ve doğrudan `.vr` dosyalarınızdan
Markdown, LaTeX veya HTML üretir.

## Hızlı başlangıç {#quick-start}

`verum doc-render` komutunun doğrudan LaTeX, Markdown, HTML veya bir atıf çizgesine yansıttığı, bir `.vr` dosyasındaki bağımsız bir teorem ve yürütülebilir yardımcı işlev:

```verum
/// Additivity of nonnegative sums — a theorem declaration projected by `verum doc-render`.
theorem add_zero_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn sum_range(limit: Int) -> Int {
    let mut acc = 0;
    let mut i = 1;
    while i <= limit {
        acc = acc + i;
        i = i + 1;
    }
    acc
}

fn main() {
    let total = sum_range(5);
    assert_eq(total, 15);
    print(f"auto-paper corpus item verified: sum(1..=5) = {total}");
}
```

## Neler elde edersiniz {#what-you-get}

- **LaTeX** — arXiv / Zenodo şablonlarıyla uyumlu makale taslağı gövdesi.
  Her bildirim, çapraz başvuru yapılabilir bir `\label` içeren kanonik
  `theorem` / `lemma` / `corollary` / `axiom` ortamını kullanır. Aksiyomlar
  `\begin{proof}` üretmez.
- **Markdown** — sayfa başı içindekiler tablosu, çapa kimlikleri,
  numaralandırılmış kanıt adımı listeleri ve isteğe bağlı kapanış hash
  belirtme kutuları içeren CommonMark uyumlu web çıktısı.
- **HTML** — çapa kimlikleri ve üst düzey gezinme içeren, bildirim başına
  anlamsal `<article class="verum-item verum-{kind}">` çıktısı. Doğrudan
  bir statik site üreticisine bırakılabilir.
- **DOT / JSON atıf çizgesi** — her bildirimin atıf kenarlarını Graphviz
  yönlü çizgesi (veya kenar listesi JSON’u) olarak sunar.
- **Kırık çapraz başvuru denetimi** — derlem atıflarını doğrulayan ve askıda
  kalan herhangi bir başvuruda sıfır olmayan çıkış kodu veren CI kapısı.

## Alt komut başvurusu {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Biçim takma adları:

- `md` → `markdown`
- `tex` → `latex`

`--public`, derlemi yalnızca genel görünürlüklü (`public`) bildirimlerle
sınırlar (varsayılan ayar, proje içi yardımcı savlar dahil erişilebilen her
şeyi üretir).

`--out <PATH>`, işlenmiş derlemi diske yazar; bu seçenek belirtilmezse çıktı
standart çıktıya (`stdout`) gönderilir.

### `render` {#render}

Tüm derlemi tek bir belge olarak işler. Markdown çıktı örneği:

````markdown
# Verum corpus — formal statements

Auto-generated from 142 declaration(s).  Each statement carries a
kernel-cert hash; readers can re-check via `verum cache-closure decide`.

## Table of contents

- [theorem — yoneda_full_faithful](#theorem-yoneda-full-faithful)
- [lemma — succ_pos_lemma](#lemma-succ-pos-lemma)
- ...

---

## <a id="theorem-yoneda-full-faithful"></a>Theorem `yoneda_full_faithful`

The Yoneda embedding `Y : C -> [C^op, Set]` is fully faithful.

**Signature:**

```verum
theorem yoneda_full_faithful(...)
```

**Statement (ensures):**

- `forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))`

**Proof:**

1. `intro`
2. `apply yoneda_lemma`
3. `auto`

**Cites:** [`yoneda_lemma`](#ref-yoneda-lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

Aynı öğe için LaTeX çıktısı:

```latex
\begin{theorem}[yoneda\_full\_faithful]
\label{theorem:yoneda\_full\_faithful}
The Yoneda embedding ...

\(\text{forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))}\)
\end{theorem}
\begin{proof}
\begin{enumerate}
\item \texttt{intro}
\item \texttt{apply yoneda\_lemma}
\item \texttt{auto}
\end{enumerate}
\end{proof}
\textbf{Framework citations:} \emph{lurie\_htt}: HTT 6.2.2.7
\textit{Closure hash:} \texttt{7b2a90c4...}
```

HTML çıktısı, `<kind>:<name>` biçiminden türetilmiş `id` özniteliklerine sahip
karşılık gelen `<article>` blokları üretir (Markdown alfanümerik olmayan
karakterleri `-` işaretine normalleştirir, LaTeX `\label` içindeki alt çizgileri
kaçış karakteriyle yazar, HTML ise `<kind>:<name>` biçimini korur).

Mevcut CLI yansıtmasında (`crates/verum_cli/src/commands/doc_render.rs`),
imzalar `<kind> <name>(...)` olarak biçimlendirilir; `requires` / `ensures`
tümcecikleri ve en fazla 50 kanıt gövdesi satırı ayrıştırılmış AST’den
yansıtılır; `@framework(...)` öznitelikleri çerçeve atıflarını doldurur ve
`docstring`, `closure_hash` ile `source_line` alanları,
`verum_verification::doc_render` kütüphane API’si üzerinden `DocItem` üzerinde
sağlanmadıkça sırasıyla boş / `None` / `1` varsayılan değerlerini alır.

### `graph` {#graph}

Atıf çizgesi: `citing → cited`. Düğümler öğe türüne göre renklendirilir:

- theorem → açık mavi
- lemma → açık yeşil
- corollary → açık sarı
- axiom → açık gri

```bash
$ verum doc-render graph --format dot
digraph corpus_citations {
  rankdir=LR;
  node [shape=box, style=filled];
  "yoneda_full_faithful" [fillcolor=lightblue, label="yoneda_full_faithful (theorem)"];
  "yoneda_lemma" [fillcolor=lightgreen, label="yoneda_lemma (lemma)"];
  "yoneda_full_faithful" -> "yoneda_lemma";
}
```

SVG / PNG üretmek için Graphviz’e borulayın:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

JSON çıktısı bir kenar listesidir — özel görselleştirme araçları için
kullanışlıdır:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "edges": [
    { "from": "yoneda_full_faithful", "to": "yoneda_lemma" },
    { "from": "yoneda_full_faithful", "to": "presheaf_completeness_lemma" }
  ]
}
```

### `check-refs` {#check-refs}

`DocCorpus::validate_cross_refs` kullanarak derlem genelindeki çapraz
başvuruları doğrular: başka bir derlem öğesiyle eşleşmeyen herhangi bir atıf
hedefi kırık olarak raporlanır ve sıfır olmayan çıkış koduyla sonlanır. CLI
`.vr` dosyalarından bir derlem oluştururken iki geçişli AST toplayıcısının
kanıt atıflarını yansıtılan derlem izin listesine göre filtrelediğini unutmayın;
`DocCorpus` yapısını doğrudan `verum_verification::doc_render` üzerinden
oluşturan veya seri durumdan çıkaran çağrıcılar rastgele atıf listelerini de
doğrulayabilir.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

JSON çıktısı:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "broken_count": 2,
  "broken": [
    { "citing_item": "yoneda_full_faithful",
      "broken_target": "presheaf_completeness_lemma" },
    { "citing_item": "msfs_theorem_10_4",
      "broken_target": "ac_oc_lemma" }
  ]
}
```

## Yeniden üretilebilirlik zarfı {#reproducibility-envelope}

Her `DocItem`, [`verum cache-closure`](/tr/docs/tooling/incremental-cache)
tarafından kullanılanla aynı hash biçiminde isteğe bağlı bir **kapanış hash’i**
(`closure_hash`) taşır. İşlenen öğelerde doldurulduğunda, üretilen makalenin
okuyucuları ifadeyi yerel bir kapanış önbelleğine karşı denetlemek için şu
komutu çalıştırabilir:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

CLI’nın `verum doc-render render` yansıtması şu anda `closure_hash` alanını
atanmamış (`None`) bırakır; işlenmiş çıktıya kapanış hash’leri gömmek
istediğinizde `DocItem.closure_hash` alanını `verum_verification::doc_render`
üzerinden doldurun.

## Atıf çıkarımı {#citation-extraction}

Atıf çıkarımı, ayrıştırılmış AST üzerinde iki geçişte çalışır:

1. **İzin listesi oluşturma** (`build_citation_allowlist`) — derlemdeki her
   yansıtılan `theorem`, `lemma`, `corollary` ve `axiom` bildiriminin yalın
   adını toplar (etkinse `--public` seçeneğine tabidir).
2. **AST kanıt dolaşımı** (`collect_proof_citations`) — her kanıt gövdesini
   taktik konumları boyunca (`apply`, `rewrite`, `exact`, `simp`,
   `auto with [...]`, `unfold`, yapılandırılmış `have`/`show`/`suffices`/
   `calc`/`cases` adımları ve ifadeler) ziyaret eder, nitelendirilmiş yolları
   son bileşenlerine yansıtır, derlem izin listesine göre filtreler ve kendi
   kendine atıfları eler.

Çıkarım işlemi tanımlayıcı adlandırma sezgileri yerine tipli AST üzerinde
çalıştığı için, bildirimlerin atıf çizgesinde görünmesi amacıyla özel ön eklere
veya son eklere sahip olması gerekmez.

## Görünürlük filtreleme {#visibility-filtering}

`--public`, çıktıyı `public` olarak işaretlenmiş bildirimlerle sınırlar.
Proje içi yardımcı savlar derlemde kalır (IDE’niz bunları görmeye devam eder)
ancak yayımlanan makalede yer almaz.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Dahili yardımcı, --public geçirildiğinde hariç tutulur.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Tipik CI iş akışı {#typical-ci-workflow}

```bash
# Birleştirme öncesi kapı: kırık atıflar derlemeyi başarısız kılar.
verum doc-render check-refs

# Sürümde: makale yapıtlarını yeniden üretin.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

Sürüm iş akışı `verum verify --closure-cache` komutunu çalıştıran işle aynı
aşamaya bağlanabilir; böylece her CI çalıştırması işlenmiş çıktıları yeniden
üretmeden önce derlemi doğrular.

## Çapraz başvurular {#cross-references}

- **[Taktik kataloğu](/tr/docs/tooling/tactic-catalogue)** — kanıt gövdelerinin
  içinde kullanılan taktik birleştiriciler için başvuru (varsayılan işleyici
  kanıt adımlarını düz kod öğeleri olarak üretir).
- **[Artımlı önbellek](/tr/docs/tooling/incremental-cache)** — yeniden
  üretilebilirlik zarfına güç veren kapanış hash’i.
- **[Doğrulama → kanıt derlemleri](/tr/docs/verification/proof-corpora)** —
  derlem düzeyindeki kurallar (dosya yerleşimi, çerçeve atfı, kanıt dürüstlüğü).
- **[Doğrulama → kanıt dışa aktarımı](/tr/docs/verification/proof-export)** —
  dışa aktarım durumu ve yapıt sınırları (`verum export` şu anda `typed-ir`
  ve `owl2-fs` hedeflerini etkinleştirir; Coq, Lean, Dedukti, Agda ve Metamath
  gibi yabancı kanıt hedeflerini yazmadan önce reddeder; denetlenmiş yerel
  kanıt terimleri için
  [yerel kanıt yeniden oynatma](/tr/docs/tooling/native-proof-replay)
  sayfasını kullanın).
