# WManagment
Projekt symulatora pracy magazyniera przyjmującego dostawy towarów (mechanika w stylu *Papers, Please*). Gracz wciela się w pracownika rampy, którego zadaniem jest weryfikacja dokumentów przewozowych, sprawdzanie towaru i podejmowanie decyzji o przyjęciu lub odrzuceniu transportu pod presją uciekającego czasu.

Projekt realizowany w metodyce **Specification-Driven Development (SDD)** w oparciu o standard **BMAD** oraz normę jakościową **ISO/IEC 25002 (SQuaRE)**. Na obecnym etapie projekt stanowi specyfikację inżynierską z prototypem wizualnym (makiety ekranów).

---
##  Pętla rozgrywki
1. Przyjeżdża ciężarówka z towarem i kierowca przekazuje manifest dostawy.

2. Gracz sprawdza w **Dzienniku zasad** wytyczne obowiązujące w danym dniu (np. wymagany podpis, zgodność pieczęci, terminy ważności).

3. Gracz weryfikuje dane z dokumentu, a opcjonalnie zagląda do naczepy i sprawdza fizyczne etykiety ładunku.

4. Przybija stempel: **PRZYJMIJ** lub **ODRZUĆ**.

5. Zmiana trwa od 06:00 do 12:00 czasu gry (dokładnie 5 minut czasu rzeczywistego).

6. Po 12:00 system wyświetla raport dobowy: podsumowuje wypłatę, premie za bezbłędne przyjęcia oraz potrącenia za pomyłki.

---

## Makiety prototypu

Wizualna koncepcja interfejsu została podzielona na trzy główne ekrany:
* **Biurko dyspozytora:** główny widok gry z zegarem, manifestem, dziennikiem reguł i stemplami decyzyjnymi.
![Biurko dyspozytora](docs/prototypes/01_desktop.png)
* **Wnętrze naczepy:** podgląd ładunku umożliwiający inspekcję skrzyń i beczek.
![Wnętrze naczepy](docs/prototypes/02_truck_inside.png)
* **Raport końcowy:** podsumowanie finansowe po zakończeniu 5-minutowej zmiany.
![Raport końcowy](docs/prototypes/03_end_report.png)
---
## Struktura dokumentacji
```text
├── docs/
│   ├── prd.md                     # Wymagania biznesowe, funkcjonalne i NFR wg ISO/IEC 25002
│   ├── user-stories.md            # 5x User Stories
│   ├── diagrams/
│   │   ├── use-case.png           # Diagram przypadków użycia UML
│   │   └── sysml-requirements.png # Diagram wymagań SysML
│   └── prototypes/
│       ├── 01_desktop.png         # Widok biurka
│       ├── 02_truck_inside.png    # Widok paki
│       └── 03_end_report.png      # Raport dzienny
└── README.md
```

## Wykorzystanie AI:
- generowanie grafiki
- generowanie stylów css
- wyszukiwanie informacji
- utworzenie testów

## HighFi Mockups i User Flow wykonywane w Figma:
* **Mockup:** https://www.figma.com/design/dRMn49f1CpqYTapDuNnH93/ChemZero---UI-UX?t=yofow5wUgrAaRK6S-1
* **User Flow Diagram:** https://www.figma.com/board/iuIK9OJVj4vmkAErUVScqz/ChemZero---User-Journey---Flows?node-id=0-1&t=yofow5wUgrAaRK6S-1

## Uruchomienie db
`docker compose up`

## Uruchomienie aplikacji
`npm run dev`

## Testy
* **Testy UAT:** `npx playwright test` w /frontend
* **Testy wydajnościowe:** `node tests/performance/load.test.js` w /backend
* **Testy integracyjne (backend):** `npx vitest run tests/integration` w /backend
* **Testy komomponentowe (frontend):** `npx vitest run tests/integration` w /frontend
* **Testy jednostkowe:** `npx vitest run tests/unit` w /frontend oraz /backend
* **Testy jednostkowe (rust-wasm):** `cargo test && wasm-pack test --node` w /wasm_rust/saves
