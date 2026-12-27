---
sidebar_position: 18
title: Kanıt REPL'i
description: "Verum belgeleri: Kanıt REPL'i."
locale: "tr"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/tr/docs/tooling/proof-repl"
---

# `verum proof-repl` — Adım adım geri bildirimli canlı kanıt REPL'i {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl`, kanıt REPL'i durum makinesinin etkileşimli
olmayan toplu (batch) sürücüsüdür. Taktikler uygulayın, geri al /
yinele (undo / redo) ile gezinin, ipucu isteyin ve ortaya çıkan
kanıt ağacını Graphviz DOT olarak yayınlayın — bunların hepsini
kabuktan, her adımda tam çekirdek düzeyinde geri bildirimle yapın.

Üç hedef kitle için tasarlanmıştır:

- Bir betik dosyasında adım adım kanıt üzerinde çalışan ve bunu
  deterministik olarak yeniden oynatan **matematikçiler**.
- Aynı durum makinesini gömen ve bunu bir bölme olarak sunan
  **IDE / TUI entegrasyonları** (doğal üretim tüketicisi).
- Kanıt dökümlerini gerileme (regression) testi olarak sabitleyen
  **CI betikleri**.

## Hızlı başlangıç {#quick-start}

`verum proof-repl` içinde adım adım ilerlemeye hazır küçük bir aritmetik yardımcı sav ve yürütülebilir denetim:

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## Zihinsel model {#mental-model}

Bir REPL oturumu üç bileşenden oluşur:

1. Bir **teorem** (ad + odaklanılan önerme) ve çekirdek
   denetleyicisinin `apply NAME` adımlarını doğrulamak için
   kullandığı bir **yardımcı sav kapsamı**.
2. Kabul edilen taktiklerden oluşan bir **geçmiş yığını** — her
   `apply` başarı durumunda yığına ekler. `undo` en üsttekini bir
   yineleme (redo) yığınına çıkarır; `undo` sonrası yeni bir
   `apply`, yineleme yığınını temizler.
3. Bir **kanıt ağacı** — Graphviz DOT olarak görselleştirmeye uygun,
   kabul edilen adımların yönlü çevrimsiz çizgesi (DAG).

Her komut, yeni durumun anlık görüntüsüyle birlikte adım kararını
(Accepted / Rejected ve nedeni / NoOp / Hints / Tree) taşıyan
türlendirilmiş bir yanıt üretir. Reddedilen adımlar **durumu
değiştirmez** — LCF fail-closed (hata durumunda kapalı kalma)
sözleşmesi baştan sona korunur.

Toplu CLI oturumu (`DefaultReplSession`), her taktik adımını
`PatternKernelChecker` aracılığıyla doğrular (kurallı taktik
biçimlerini denetler ve `apply NAME` çağrısını sağlanan `--lemma`
kapsamına göre çözümler). Tam anlamsal kanıt kapatma işlemi
`verum verify` ve `verum elaborate-proof` tarafından gerçekleştirilir.

## Alt komut başvurusu {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Bir dizi REPL komutunu etkileşimli olmayan biçimde çalıştırır.
Komutlar bir dosyadan (`--commands`) ve/veya tekrarlanan `--cmd`
bayraklarından gelir; iki akış CLI sırasına göre birleştirilir
(önce dosya, sonra satır içi).

#### Komut betiği sözdizimi {#command-script-syntax}

Satır başına bir komut. Boş satırlar ve `#`-yorumları atlanır.

| Satır | Komut |
|---|---|
| `apply <tactic>` (veya yalın `<tactic>`) | Bir taktik uygula. |
| `undo` | Son kabul edilen adımı geri al. |
| `redo` | En son geri alınan adımı yeniden uygula. |
| `status` | Açık hedef anlık görüntüsünü yazdır. |
| `show-goals` | `status` ile aynı (takma ad). |
| `show-context` | `status` ile aynı (kapsamdaki hipotezler + yardımcı savlar). |
| `visualise` (veya `visualize`) | Geçerli kanıt ağacını DOT olarak işle. |
| `hint` | En fazla 5 sıralı sonraki adım önerisi. |
| `hint <N>` | En fazla `N` öneri. |
| `# anything` | Yorum, atlanır. |

Anahtar sözcükle eşleşmeyen yalın satırlar, kullanım kolaylığı için
`apply <line>` olarak değerlendirilir — `intro` ile `apply intro`
eşdeğerdir.

#### Düz metin çıktısı {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### JSON çıktısı {#json-output}

Yapılandırılmış veri yükü IDE / CI tüketimine uygundur:

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### Çıkış kodu {#exit-code}

`batch` **herhangi bir çekirdek reddinde** sıfır olmayan çıkış
koduyla sonlanır — bu, CI dostu sözleşmedir: daha önce kabul
edilmiş bir dökümü bozan bir gerileme derlemeyi başarısız kılar.

### `tree` {#tree}

Bir dizi `--apply <STEP>` bayrağını uygular ve ortaya çıkan kanıt
ağacını Graphviz DOT olarak yayar. Tüm komutların `apply` olduğu
ve sonunda `visualise` çalıştırılan `batch` ile ruh olarak
eşdeğerdir; ancak yalnızca DOT yayar — döküm yok, özet yok.
Graphviz'e borulayın:

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Herhangi bir çekirdek reddinde sıfır olmayan çıkış kodu döndürür.

## Doğrulama sözleşmesi — `verum proof-repl batch` {#validation-contract}

| Kural | Hata |
|---|---|
| `--theorem` boş | `--theorem must be non-empty` |
| `--goal` boş | `--goal must be non-empty` |
| `--format` `plain`/`json` değil | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` hatalı biçimlendirilmiş (`:::` yok) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` ad veya imza boş | `--lemma name + signature must be non-empty` |
| Taktik olmadan yalın `apply` | `line <N>: apply: tactic must be non-empty` |
| Komut betiği sözdizimi hatası | `line <N>: <error>` |
| `batch` sırasında herhangi bir ret | sıfır olmayan çıkış, ``REPL rejected `<tactic>`: <reason>`` |
| `tree` sırasında herhangi bir ret | sıfır olmayan çıkış, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Yardımcı sav kapsamı {#lemma-scope}

`--lemma name:::signature[:::lineage]` bayrağı
**[kanıt taslağı oluşturma](/tr/docs/tooling/proof-drafting)**
yüzeyini yansıtır: kapsamdaki her yardımcı sav çekirdek
denetleyicisi tarafından geçerli bir `apply NAME` hedefi olarak
tanınır. Soy çizgisi varsayılan olarak `repl` değerini alır.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## Kanıt ağacı DOT biçimi {#the-proof-tree-dot-format}

Kabul edilen her adım bir düğüm haline gelir; kenarlar ardılları
birbirine zincirler:

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

Görselleştirme için `dot -Tsvg` / `dot -Tpng` komutlarına
borulayın; işlenen çizge otomatik makale çıktısına gömülebilir
(bkz. **[Otomatik makale üreticisi](/tr/docs/tooling/auto-paper)**).

## CI kullanımı {#ci-usage}

Derlemdeki gelecekteki bir değişikliğin anında yüzeye çıkması için
bir kanıt dökümünü sabitleyin:

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Herhangi bir çekirdek düzeyi gerilemesi veya `apply` hedefi yeniden
adlandırması sıfır olmayan çıkış kodu üreterek derlemeyi başarısız
kılar. `.repl` dosyası insan tarafından okunabilir bir kanıt
betiğidir — farkını (diff) almak ve gözden geçirmek kolaydır.

## Zihinsel model özeti {#mental-model-summary}

- Bir REPL oturumu, her seferinde bir `apply` ile açık hedef
  yığınını başlangıç teoreminden boş yığına kadar yürütür.
- Her komut türlendirilmiş bir yanıt üretir (Accepted / Rejected /
  Undone / Redone / NoOp / Hints / Tree / Status / Error).
- Geçmiş yığını (yineleme desteğiyle) etkileşimli keşfi ucuzlatır:
  yanlış bir adımı geri alın, başkasını deneyin.
- Kanıt ağacı görselleştirme ve belgelendirme için kabul edilen
  her adımı kaydeder.
- `batch` etkileşimli olmayan sürücüdür; etkileşimli TUI aynı
  durum makinesinin ayrı bir tüketicisidir.

## Çapraz başvurular {#cross-references}

- **[Taktik kataloğu](/tr/docs/tooling/tactic-catalogue)** — her
  taktiğin uyması gereken birleştirici (combinator) yüzeyi.
- **[Kanıt taslağı oluşturma](/tr/docs/tooling/proof-drafting)** —
  bir hedefte takıldığınızda, REPL'in `hint` komutu aynı öneri
  motorunu tüketir.
- **[Kanıt onarımı](/tr/docs/tooling/proof-repair)** — bir adım
  başarısız olduğunda, onarım motoru sıralı yapılandırılmış
  düzeltmeler üretir.
- **[LLM taktik protokolü](/tr/docs/tooling/llm-tactic)** — LLM'lerin
  taktik önermesine izin veren LCF tarzı fail-closed döngü; REPL
  çekirdek denetleyicisi aynı yüzeydir.
- **[Otomatik makale üreticisi](/tr/docs/tooling/auto-paper)** —
  işlenen her teorem, makale taslağı için kendi kanıt ağacını (DOT)
  gömebilir.
