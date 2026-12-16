# Activity

Hra pro celou třídu: učitel promítá z notebooku a každá skupina je připojená jedním mobilem. Skupiny se střídají, pojem vidí jen hráč na tahu a ostatní hádají. Body se sčítají samy.

Je to univerzální šablona: obsah (sady pojmů) se vkládá v aplikaci, kód se kvůli nové hře nemění. Vzhled a barevná témata jsou stejné jako u [Riskuj!](https://github.com/matejkus-edu/jeopardy).

## Struktura

```
index.html        stránka
app.js            celá aplikace (projektor, mobily, správa sad)
style.css         vzhled a barevná témata
fonts/            písma (Onest, Unbounded)
lib/              knihovny pro spojení (Supabase) a QR kód
```

## Zveřejnění na GitHub Pages

1. *Settings → Pages → Build and deployment → Source: Deploy from a branch*, větev `main`, složka `/ (root)` → *Save*.
2. Za minutu je hra na adrese `https://matejkus-edu.github.io/activity-game/`.

## Sady pojmů jsou tajné

Pojmy nejsou v tomto repozitáři ani v kódu stránky. Leží v databázi Supabase a server je vydá jen se správným **heslem učitele**. Žák, který klikne na „Jsem učitel“, uvidí jen přihlašovací okno.

- Heslo si prohlížeč pamatuje, dokud nezavřete záložku. V přípravě je tlačítko **Odhlásit**.
- Heslo změníte v *Upravit sady… → Změnit heslo učitele*.

## Jak hrát

1. **Projektor:** otevřete adresu hry, klikněte na **Jsem učitel** (nebo rovnou `…/?host`) a zadejte heslo.
2. **Příprava:**
   - vyberte sadu pojmů,
   - vložte jména žáků (jedno na řádek) a zvolte počet skupin a kol,
   - klikněte na **Rozlosovat skupiny**. Názvy skupin přepíšete kliknutím. Žáky přetáhněte myší do jiné skupiny (kliknutím na jméno přesunete žáka do další skupiny).
3. **Připojení:** každá skupina naskenuje QR kód, nebo otevře adresu hry a zadá čtyřpísmenný kód.
4. **Tah:**
   - aplikace ukáže, která skupina je na řadě a kdo drží mobil,
   - vy kliknete na obtížnost, kterou si skupina zvolila, a aplikace vylosuje způsob (vysvětli, nakresli, předveď),
   - pojem se ukáže jen na mobilu skupiny, a to až když hráč podrží prst na displeji.
5. **Stopky** spouštíte vy. Pak kliknete na **Uhodli**, nebo **Neuhodli**. Při „Neuhodli“ začne krádež: ostatní skupiny napíšou tip do mobilu a vy kliknete na správné tipy (+1 bod).

Během jedné hry se žádný pojem neopakuje. Na tlačítkách obtížnosti je vidět, kolik pojmů zbývá. Tlačítka −1 a +1 u skóre se objeví po najetí myší a slouží na tresty a opravy. Rozehraná hra se ukládá v prohlížeči, takže obnovení stránky nic nesmaže.

## Vytváření sad (Upravit sady…)

V přípravě klikněte na **Upravit sady…**. Tuto obrazovku nepromítejte, jsou na ní vidět pojmy.

- **+ Nová sada** – prázdná sada se třemi obtížnostmi (1, 2 a 3 body).
- **Název sady** se při hře ukazuje na projektoru i na mobilech (např. „Filmové Activity“).
- **Obtížnosti a body** – 1 až 4 obtížnosti, u každé název a počet bodů.
- **Způsoby ve hře** – vysvětli, nakresli, předveď. Vypnutý způsob se nelosuje, jeho pojmy zůstanou uložené.
- **Pojmy** – tabulka obtížnost × způsob, v každém políčku jeden pojem na řádek.
- **Uložit** (Ctrl+S) uloží sadu na server, takže je dostupná z každého počítače.
- **Kopírovat sadu**, **Smazat sadu**, **Exportovat (.txt)** – záloha nebo sdílení s kolegou.
- **Vložit jako text…** – sem jde vložit sada v textovém formátu (třeba vygenerovaná AI).
- **Importovat soubor…** – nahraje jeden nebo víc souborů `.txt` (nebo `.json`).

## Textový formát sady

```
# Filmové Activity
obtížnosti: Lehká 1, Střední 2, Těžká 3
způsoby: vysvětli, nakresli, předveď

## Lehká
### Vysvětli
režisér
scénář
### Nakresli
filmová klapka
### Předveď
kaskadér

## Těžká
### Vysvětli
kontinuální střih
```

- `# …` název sady
- `obtížnosti:` nepovinné, názvy a body oddělené čárkou. Bez nich se obtížnosti vezmou z nadpisů `##` (body 1, 2, 3…), body jdou napsat i do nadpisu: `## Těžká (3 body)`.
- `způsoby:` nepovinné. Bez nich jsou zapnuté všechny tři.
- `## …` obtížnost, `### …` způsob (Vysvětli, Nakresli, Předveď).
- pod tím pojmy, každý na nový řádek. Odrážky `-` a číslování `1.` se samy odstraní.
- řádky začínající `//` jsou poznámky.

## Tvorba sad s AI

> Vytvoř sadu pojmů pro hru Activity pro 9. třídu ZŠ na téma ___. Tři obtížnosti (Lehká, Střední, Těžká), u každé tři způsoby (Vysvětli, Nakresli, Předveď) a v každém 10 pojmů. Pojmy na předvádění musí jít zahrát beze slov, pojmy na kreslení musí jít nakreslit bez písmen. Žádný pojem se nesmí opakovat. Použij přesně tento formát: `# Název`, pak `## Obtížnost`, pod ní `### Způsob` a pod tím pojmy, každý na samostatném řádku, bez odrážek a vysvětlivek.

Výsledek zkopírujte do *Upravit sady… → Vložit jako text…*.

## Barvy

V přípravě vpravo nahoře jde vybrat barevné téma (volba se pamatuje a přenáší se i na mobily skupin):

- **Educanet** (výchozí)
- **Vánoce** – se sněžením
- **Moře**, **Švestka**, **Klasická modrá**
- **Křída** – světlé, lepší do světlé třídy

## Spojení

Mobily a projektor si posílají zprávy přes Supabase Realtime (projekt `filmove-activity`). Jména žáků zůstávají jen v prohlížeči učitele. Server ukládá jen sady pojmů a heslo (jako hash).

Bezplatný projekt Supabase se po delší nečinnosti uspí. Pokud se mobily nepřipojí nebo nejde přihlášení, otevřete projekt na supabase.com a klikněte na **Restore**.

**Test bez internetu:** `…/?host&local` pro projektor, mobily otevřete v dalších záložkách téhož prohlížeče. Testovací režim nepotřebuje heslo a sady ukládá jen v tomto prohlížeči.
