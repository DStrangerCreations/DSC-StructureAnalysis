# DSC StructureAnalysis

Structuuranalyse van code, zonder AI. Plak code of kies een bestand, en de pagina laat zien:

- functies, methoden, classes en variabelen
- imports, met een link naar de documentatie (npm, Node, PyPI, Python-stdlib)
- een aanroepdiagram (welke functie welke aanroept)
- commentaar, regelaantallen en complexiteit per functie
- een export naar JSON

Alles draait in de browser. Er wordt niets naar een server gestuurd.

Ondersteunde talen: JavaScript, TypeScript en Python. Andere talen tonen alleen regelstatistieken.

## Gebruik

Zet `index.html` en `analyzer.js` in dezelfde map en open `index.html` in een browser.

## Opzet

- `analyzer.js`: de analyse-engine. JavaScript/TypeScript via een eigen tokenizer, Python via inspringing. Geen externe libraries.
- `index.html`: de interface, inclusief stijl.

## Beperkingen

- Aanroepen worden gekoppeld op naam binnen één bestand.
- Complexiteit is een schatting: 1 + het aantal beslispunten (if, for, while, case, catch, `&&`, `||`, `??`, `?:`).
- Geneste functies tellen mee in de complexiteit van de bovenliggende functie.
- JSX-tekst met apostrofs kan de tokenizer in de war brengen.
