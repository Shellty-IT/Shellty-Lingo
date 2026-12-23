# Plan rozbudowy Shellty Lingo

Data: 8 listopada 2026 r. Status: plan bezpośredniego wdrożenia w działającej aplikacji.

## 1. Cel i decyzja kierunkowa

Shellty Lingo ma łączyć prostotę codziennej nauki znaną z Duolingo z własną identyfikacją Shellty: granatem, cyjanem, niebieskimi akcentami i technologicznym charakterem. Główne doświadczenie to krótka, prowadzona sesja: **wiem, co zrobić → zaczynam jednym dotknięciem → ćwiczę → rozumiem błąd → widzę postęp → wiem, co dalej**.

Przebudowa powinna rozwijać obecne monorepo. Nie uzasadnia wymiany React Native, NestJS, Prisma ani budowy nowego backendu. Najpierw należy poprawić ścieżkę kursu, spójność wizualną i jakość nauki; następnie rozbudować motywację. Ligi, waluta i rozbudowane animacje są późniejszymi eksperymentami.

### 1.1. Rezultat pierwszego wydania przebudowy

- Android i iOS z pięcioma stałymi obszarami: Dziś, Nauka, Praktyka, Postępy, Profil.
- Czytelna mapa kursu z rozdziałami, węzłami lekcji, powtórkami i sprawdzianami.
- Krótkie lekcje z jednym głównym działaniem, wyraźnym feedbackiem i bezpiecznym zapisem odpowiedzi.
- Spójny system wizualny Shellty w trybie jasnym, ciemnym i kontrastowym.
- Seria nauki, tygodniowy cel i odznaki oparte na rzeczywistych aktywnościach; XP jako dodatkowa informacja.
- Integracja słownika, teorii, SRS i rozmowy AI w jedną pętlę nauki.
- Osobny postęp EN/TH oraz pełna obsługa interfejsów PL/EN/TH.
- Sprawne przejście od otwarcia aplikacji do lekcji, wyniku i powtórek, przy zachowaniu jakości treści.

### 1.2. Zakres i granice

Produkt pozostaje przeznaczony dla dorosłych. Kursy obejmują angielski i tajski; ambicją katalogu są ścieżki A1–B2, angielski B2 i istniejący sprawdzian C1. Zakres dostępny użytkownikowi musi odpowiadać faktycznie zrecenzowanym materiałom, a nie samym etykietom poziomów w bazie.

Pierwsze wydanie przebudowy nie obejmuje rozmów głosowych w czasie rzeczywistym, oceny fonetycznej wymowy, pełnego offline, publicznego czatu społecznościowego, nowych języków ani osobnej aplikacji webowej ucznia. Obecna krótka wiadomość głosowa z transkrypcją pozostaje w zakresie. Next.js nadal służy panelowi administracyjnemu.

## 2. Podstawa planu i rzeczywisty punkt wyjścia

### 2.1. Źródła i ograniczenia analizy

Plan oparto na [README](./README.md), [planie budowy](./PLAN_BUDOWY.md), [audycie projektu](./AUDYT_PROJEKTU.md), dokumentacji redesignu 0–4, dokumentach produktu oraz odczycie wybranych komponentów mobilnych, kontraktu tokenów UI, serwisów growth i schematu Prisma. Nie wykonywano pełnego audytu kodu ani testów działającej aplikacji na urządzeniach.

Stylistykę shellty.pl sprawdzono w publicznym HTML i [arkuszu CSS](https://shellty.pl/static/css/main.fb4271ae.css). Parser strony nie renderuje jej aplikacji JavaScript; poniższe ustalenia dotyczą deklaracji stylów, a nie oceny wykonanej na zrzutach ekranu. R1 przenosi kolory i charakter strony do działających ekranów. Nazwa pliku CSS jest wersjonowana i może się zmienić.

Porównanie Duolingo oparto na publicznych materiałach producenta, w tym opisach ekranów i mechanizmów. Nie wykonano zalogowanego przeglądu wszystkich wariantów iOS/Android. Dostępność funkcji może różnić się między kursami, platformami i eksperymentami.

### 2.2. Co istnieje, co rozbudować

| Obszar           | Stan potwierdzony w repozytorium                                                  | Działanie w przebudowie                                                                |
| ---------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Fundament        | Expo/React Native, NestJS REST, Next.js admin, PostgreSQL/Prisma, wspólne pakiety | Zachować; zmieniać przyrostowo                                                         |
| Nawigacja i kurs | Pięć obszarów, trwała zmiana EN/TH, skupione sesje                                | Ujednolicić wygląd i zachowanie powrotu                                                |
| Dziś             | Jedna rekomendacja, bezpośredni start lekcji i SRS                                | Dodać kontekst ścieżki, serię i tygodniowy cel                                         |
| Nauka            | Katalog kursów/modułów/lekcji w `dashboard-view.tsx`                              | Przedstawić istniejące treści jako mapę; zachować listę                                |
| Lekcje           | Typy ćwiczeń, teoria, feedback, słownik, podsumowanie                             | Dopracować komponenty, rytm i powiązania dydaktyczne                                   |
| Powtórki         | `ReviewItem`, `ReviewAttempt`, `srs-v1`, rewizje harmonogramu                     | Pokazać cel powtórki i integrować rekomendacje; nie zmieniać od razu algorytmu         |
| Zapis odpowiedzi | Idempotencja, trwała kolejka prób na mobile, obsługa konfliktów                   | Zachować gwarancje przy nowych ekranach i nagrodach                                    |
| Praktyka AI      | Scenariusze, tryby korekt, podsumowanie, asynchroniczny głos                      | Wiązać scenariusz z lekcją i powracającymi błędami                                     |
| Motywacja        | Seria oraz dwie podstawowe odznaki wyliczane w `GrowthService`                    | Utrwalić osiągnięcia, rozbudować cel tygodniowy; XP zaprojektować jako nową funkcję    |
| Design system    | Tokeny light/dark/highContrast, fonty, odstępy, promienie                         | Zapewnić rzeczywiste użycie motywów we wszystkich ekranach                             |
| Wydanie          | Prototyp integracyjny; historyczne raporty wskazują otwarte bramy                 | Ponownie sprawdzić blokery, nie traktować dokumentacji jako dowodu bieżącego wdrożenia |

Obecne `colors` wskazuje paletę jasną. Samo istnienie `darkColors` nie dowodzi kompletnego trybu ciemnego. Obecna seria jest wyliczana ze zdarzeń; zapytanie w `GrowthService` ogranicza historię do 366 dni. Przed promowaniem wieloletnich serii trzeba zweryfikować i usunąć to ograniczenie. Odznaka pięciu dni wyliczana z bieżącej serii wymaga rozdzielenia od trwałego osiągnięcia.

### 2.3. Kontynuacja istniejących etapów 0–4

| Dotychczasowy etap                                                  | Zachować                                                       | Uzupełnić                                                 |
| ------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------- |
| [0 — diagnoza](./docs/product/ui-redesign-stage-0/README.md)        | Katalog zdarzeń, filtr danych, protokół badań                  | Ustalenia techniczne i lista zadań do dalszych etapów     |
| [1 — nawigacja](./docs/product/ui-redesign-stage-1/README.md)       | Pięć kart, przełącznik kursu, Profil, tokeny                   | Pełne motywy i komponenty Shellty                         |
| [2 — codzienna nauka](./docs/product/ui-redesign-stage-2/README.md) | Jedna rekomendacja i skupiony tryb                             | Połączenie rekomendacji z mapą i spokojne zamknięcie celu |
| [3 — lekcja](./docs/product/ui-redesign-stage-3/README.md)          | Hierarchia zadania, trzy wyniki, słownik, bezpieczne słuchanie | Lepsza prezentacja odpowiedzi i pętla poprawki            |
| [4 — rozmowa](./docs/product/ui-redesign-stage-4/README.md)         | Cel, role, korekty, limity, podsumowanie                       | Personalizacja scenariusza i powrót błędów do nauki       |

Nowe prace otrzymują oznaczenia R0–R6, aby nie mylić ich z historycznymi etapami produktu 0–13 ani redesignu 0–4.

### 2.4. Rozbieżności wymagające decyzji w R0

1. Starsze decyzje MVP opisują EN A1/A2 i TH Pre-A1/A1, a aktualny README szerszy katalog. Utworzyć macierz: język × poziom × umiejętność × liczba opublikowanych, zrecenzowanych jednostek. Rozróżniać demonstrację od materiału produkcyjnego.
2. Starszy zakres wyklucza głos, a README opisuje już krótkie nagrania. Przyjąć aktualny tryb asynchroniczny; osobno potwierdzić adaptery i politykę obsługi nagrań.
3. Definicje aktywacji, sesji powtórek i retencji różnią się między dokumentami metryk a raportem baseline. Zamrozić wersjonowany słownik pomiaru przed eksperymentem.
4. README opisuje awans profilu na C1 po 80% z 32 pytań. Zachować istniejący wynik przy migracji, ale oznaczyć go jako wewnętrzny sprawdzian zakresu C1. Zmiana komunikatu nie może sugerować zewnętrznej certyfikacji ani pełnej oceny mówienia.
5. [Historyczny raport wydania](./docs/product/stage-11/RELEASE_READINESS.md) i audyt wskazują m.in. push, płatności, procesy konta, restore oraz testy urządzeń jako otwarte. Sporządzić aktualny rejestr dowodów; nie uznawać ich automatycznie za nadal zepsute ani za naprawione.

## 3. Duolingo jako wzorzec: co przenieść i co zmienić

Duolingo wykorzystuje prowadzoną ścieżkę, krótkie aktywności, serię i XP. Ścieżka porządkuje również powtórki i aktywności kontekstowe. To użyteczny wzorzec ograniczania liczby decyzji przed nauką. [Opis ścieżki](https://blog.duolingo.com/new-duolingo-home-screen-design/), [przewodnik po aplikacji](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/).

| Wzorzec                           | Rozwiązanie Shellty Lingo                                                        | Priorytet |
| --------------------------------- | -------------------------------------------------------------------------------- | --------- |
| Ścieżka z węzłami                 | Mapa rozdziałów z wyraźnym aktualnym krokiem i nazwami umiejętności              | P0        |
| Krótka lekcja                     | 6–10 zadań, zwykle 5–8 minut; konkretne osiągnięcie językowe                     | P0        |
| Jedno zadanie na ekranie          | Polecenie, materiał, odpowiedź, feedback i jedno CTA                             | P0        |
| Natychmiastowa informacja zwrotna | Wynik deterministyczny od razu po zapisie; wyjaśnienie i ćwiczenie poprawki      | P0        |
| Duże, wyraziste kontrolki         | Zaokrąglone przyciski z wyczuwalnym stanem naciśnięcia w palecie Shellty         | P0        |
| Seria i cel                       | Istniejąca seria kursowa plus tygodniowy cel 3/5/7 dni                           | P1        |
| XP i zadania dzienne              | Przejrzyste nagrody za ukończenie wartościowych aktywności                       | P1        |
| Postać przewodnika                | Własny, oszczędnie używany motyw postaci Shellty                                 | P1        |
| Liga i znajomi                    | Dobrowolny eksperyment po potwierdzeniu retencji i wielkości społeczności        | P2        |
| Serca/energia                     | Bez dodatkowej blokady nauki po pomyłkach; limity planu wyjaśnione przed startem | P0        |
| Klejnoty i sklep                  | Ewentualne kosmetyczne nagrody; poza pierwszym wydaniem                          | P2        |

**Aktualizacja porównania:** Duolingo opisuje Energy jako następcę Hearts, z odnową i nagrodami za poprawne odpowiedzi. Nie należy przedstawiać pięciu serc jako jedynego aktualnego modelu. Producent ogłosił też bezpłatne ćwiczenia w Practice oraz Explain My Answer. Sama dostępność powtórek i wyjaśnień nie stanowi więc wystarczającej przewagi Shellty. [Energy](https://blog.duolingo.com/duolingo-energy/), [Practice](https://blog.duolingo.com/guide-to-duolingo-practice-hub/).

Przenosimy zasady interakcji i hierarchii. Grafiki, postać, ikony, teksty i kompozycje Shellty mają być własne. Nie używać sowy Duo, firmowych ilustracji ani niemal identycznych ekranów z podmienionym kolorem.

## 4. Kierunek wizualny: Shellty, które sprzyja nauce

### 4.1. Ustalenia dotyczące shellty.pl

Publiczne style zawierają ciemne tło `#070B14`, cyjan `#0CC0FF`, niebieski `#0062B0`, fiolet `#7B5CFF`, jasny tekst `#F1F5F9`, półprzezroczyste panele, subtelne obramowania i poświaty. Gradient tekstu łączy cyjan, niebieski i fiolet. HTML ładuje Inter, Orbitron i JetBrains Mono; CSS używa Inter w treści, Orbitron m.in. w logo/nawigacji, JetBrains Mono dla kodu. [Strona Shellty](https://shellty.pl/), [odczytany CSS](https://shellty.pl/static/css/main.fb4271ae.css).

Do aplikacji przenieść kolory, subtelne krawędzie, charakter nagłówków i motyw technologiczny. Przezroczystość, poświaty i gradienty ograniczyć do nagłówków, mapy i podsumowania. Zadania wymagają jednolitego tła i spokojnego pola czytania.

### 4.2. Tokeny i motywy

| Rola                      | Propozycja                             | Pochodzenie / użycie                                        |
| ------------------------- | -------------------------------------- | ----------------------------------------------------------- |
| Marka — cyjan             | `#0CC0FF`                              | shellty.pl; aktywny węzeł i dekoracja                       |
| Marka — niebieski         | `#0062B0`                              | shellty.pl; mocniejsze powierzchnie marki                   |
| Marka — fiolet            | `#7B5CFF`                              | shellty.pl; ograniczony akcent osiągnięć                    |
| CTA w jasnym motywie      | `#1F6FEB`                              | Istniejący token `actionPrimary`; zachować na start         |
| Tło jasne / karta         | `#F3F7FC` / `#FFFFFF`                  | Istniejące tokeny; główny tryb lekcji                       |
| Tekst jasnego motywu      | `#0E2038` / `#52647C`                  | Istniejące kolory treści i opisu                            |
| Tło ciemne                | `#070B14` jako kandydat                | Zbliżenie do strony po sprawdzeniu wszystkich par kontrastu |
| Sukces / częściowo / błąd | Istniejące tokeny semantyczne          | Odrębne od dekoracyjnej palety marki                        |
| Focus                     | Istniejący token dostosowany do motywu | Wyraźna obwódka, nie sama poświata                          |

Wartości są propozycją integracji, nie zatwierdzonym zestawem kontrastów. Cyjan nie powinien służyć jako drobny tekst na bieli. W ciemnym motywie tekst przycisku musi mieć własny token koloru na powierzchni CTA; automatyczne użycie bieli może być nieczytelne.

W `packages/ui` zachować semantyczne nazwy i dodać brakujące role, np. powierzchnię węzła, krawędź przycisku i tekst na CTA. Motyw: systemowy domyślnie, ręczne nadpisanie w Profilu. Przełączenie ma obejmować również formularze, modal słownika, błędy, klawiaturę tam, gdzie wspiera to platforma, i ekrany logowania.

### 4.3. Typografia i układ

- Zachować obecne Plus Jakarta Sans dla treści, Space Grotesk dla nagłówków i Noto Sans Thai dla tajskiego. Zmiana wszystkich fontów zwiększa zakres bez dowodu poprawy czytelności.
- Orbitron rozważyć wyłącznie w znaku Shellty lub krótkim elemencie marki, jeżeli poprawia spójność marki. Nie używać go do poleceń, odpowiedzi i akapitów. JetBrains Mono tylko przy autentycznych fragmentach kodu w ścieżce IT.
- Tekst podstawowy 16–18 jednostek logicznych, nagłówki 24–30; większa interlinia dla tajskiego. Nie stosować sztucznego rozstrzelenia tajskich znaków.
- Zachować skalę odstępów opartą na 4 i 8. Karty zwykle z promieniem 16–22, przycisk główny minimum 52 wysokości.
- Jeden dominujący przycisk na ekranie, maksymalnie dwie drugorzędne akcje w bezpośrednim sąsiedztwie.
- Na tabletach ograniczyć szerokość treści lekcji do około 680 jednostek logicznych; nie rozciągać zdań na całą szerokość ekranu.

### 4.4. Komponenty do zaprojektowania

| Komponent             | Wymagane warianty                                                           |
| --------------------- | --------------------------------------------------------------------------- |
| Przycisk główny       | domyślny, naciśnięty, focus, disabled, loading; stabilna etykieta           |
| Węzeł ścieżki         | dostępny, aktualny, rozpoczęty, ukończony, wymagający powtórki, zablokowany |
| Karta rozdziału       | poziom, cel komunikacyjny, liczba lekcji, postęp, krótka teoria             |
| Odpowiedź             | niezaznaczona, wybrana, poprawna, częściowa, błędna, oczekująca na ocenę    |
| Panel feedbacku       | wynik, krótka przyczyna, oczekiwana odpowiedź, dalsza akcja                 |
| Pasek nauki           | zamknięcie, licznik ćwiczeń, postęp, status synchronizacji                  |
| Podsumowanie          | umiejętność, wynik, powtórki, nagroda, następny krok                        |
| Wskaźnik regularności | seria, tydzień, przerwa, powrót; jawna nazwa kursu                          |
| Panel słownika        | loading, wynik kursowy/automatyczny, TTS, zapis do SRS, błąd                |

Specyfikacja każdego komponentu obejmuje trzy motywy, PL/EN/TH, powiększony tekst oraz stany ładowania i błędu. Wykorzystać istniejące `PrimaryButton` i `StatePanel`; nie tworzyć konkurencyjnych wersji.

### 4.5. Postacie i ikony Shellty

Maja jest główną przewodniczką Shellty Lingo. Pojawia się w cyjanowym płaszczu na ekranie powitalnym i na ekranie Dzisiaj, w krótkiej kurtce i kucyku przy zadaniach, jako nauczycielka w Praktyce i w ścieżce pisma tajskiego oraz w eleganckim topie przy podsumowaniu lekcji.

| Format                | Postać                         |
| --------------------- | ------------------------------ |
| Wpisywanie odpowiedzi | Ink, kot z tabletem i rysikiem |
| Układanie kolejności  | Raku, żółw układający klocki   |
| Słuchanie             | Echo, nietoperz w słuchawkach  |

Pupile pojawiają się przy przypisanych ćwiczeniach. Echo towarzyszy też zadaniom w laboratorium słuchania. Pozostałe typy ćwiczeń prowadzi Maja. Ikony nawigacji wykorzystują sześciokąt i ścieżki obwodu z identyfikacji Shellty. Aktywną kartę wskazują ikona, etykieta i stan dostępności.

Ilustracje pozostają statyczne w R1. W lekcji postać towarzyszy nagłówkowi, a zadanie i główna akcja zachowują własne miejsce. Dekoracja nie zastępuje polecenia ani informacji o poprawności.

## 5. Architektura informacji i kluczowe ekrany

### 5.1. Stała nawigacja

| Obszar   | Główne pytanie użytkownika | Zawartość                                                       |
| -------- | -------------------------- | --------------------------------------------------------------- |
| Dziś     | Co mam zrobić teraz?       | Jedna rekomendacja, cel, seria, skrót do aktualnego rozdziału   |
| Nauka    | Gdzie jestem w kursie?     | Mapa/lista, rozdziały, teoria, test, alfabet i tony TH          |
| Praktyka | Co chcę przećwiczyć?       | Rozmowy, słuchanie, powtórki i zapisane słowa                   |
| Postępy  | Co już potrafię?           | Umiejętności, regularność, opanowanie materiału, odznaki        |
| Profil   | Jak dostosować aplikację?  | Konto, język UI, motyw, dźwięk, powiadomienia, plan, prywatność |

Praktyka zostaje rozszerzona o skróty do istniejących silników SRS i słownika. Nie powstaje drugi harmonogram ani druga lista zapisanych słów. Nazwy i pozycje nawigacji pozostają stabilne; funkcja wyłączona ma wyjaśniony stan niedostępności.

### 5.2. Onboarding

1. Krótka obietnica i wybór języka interfejsu z ustawieniem systemowym jako propozycją.
2. Wybór EN/TH i celu: codzienność, podróż, praca, IT.
3. Wybór czasu 5/10/15 minut oraz celu tygodniowego; wartości można później zmienić.
4. Wybór poziomu i propozycja testu. Początkujący może rozpocząć bez testu; osoba zaawansowana otrzymuje uczciwy szacunek jego długości.
5. Pierwsza lekcja dopasowana do dostępnego, zrecenzowanego programu.
6. Po doświadczeniu wartości: dobrowolne przypomnienie i wyjaśnienie serii.

Nie dokładać do pierwszego startu ankiet motywacyjnych, wyboru awatara i oferty płatnej. Zachować obecny model konta w pierwszym wydaniu; tryb gościa wymaga osobnego projektu scalenia danych. Kryterium: początkujący trafia do pierwszego zadania w maksymalnie 3 minuty w kontroli ścieżki bez pełnego testu poziomującego. Czas testu raportować oddzielnie.

### 5.3. Dziś

Kolejność: kurs → cel i seria → „Polecane teraz” → aktualny fragment ścieżki → opcjonalne „Następnie”. Główna karta wyjaśnia wybór, np. „Powtórz 8 zwrotów przed kolejną lekcją — około 4 min”. Jedno dotknięcie uruchamia istniejący `LearningIntent`.

Po wykonaniu celu ekran mówi „Plan na dziś wykonany”. Użytkownik może zakończyć albo świadomie wybrać dodatkową praktykę. Przełączenie EN/TH zmienia cały kontekst, bez kopiowania postępu, SRS i celu. Podczas aktywnej sesji globalny przełącznik pozostaje ukryty.

### 5.4. Mapa Nauki

Hierarchia: **język → poziom → rozdział z celem komunikacyjnym → węzły aktywności**. Ścieżki specjalistyczne są filtrami lub gałęziami programu, a nie oddzielnymi kopiami tych samych lekcji.

Mapa ma pionowy przebieg z niewielkim przesunięciem węzłów na boki. Każdy węzeł pokazuje ikonę rodzaju aktywności i krótką nazwę. Stan ukończenia ma symbol i etykietę. Bieżący krok jest wyróżniony rozmiarem i obwódką. Zablokowany krok wyjaśnia wymaganie; dotknięcie nie kończy się bez reakcji.

Przykład rozdziału EN A2 „Załatw prostą sprawę w hotelu”:

1. Zwroty i znaczenie: prośba o pomoc.
2. Słuchanie: rozpoznanie problemu.
3. Budowanie wypowiedzi: uprzejma prośba.
4. Powtórka dopasowana do zaległości użytkownika.
5. Rozmowa: zgłoszenie problemu w pokoju.
6. Sprawdzian: nowa sytuacja bez podpowiedzi.

Praktyka AI jest polecana, ale jej awaria lub wyczerpany limit nie blokuje odblokowania podstawowej ścieżki. Wymagany cel komunikacyjny musi mieć zrecenzowaną alternatywę bez AI. Węzeł SRS reprezentuje aktualną sesję powtórek; nie kopiuje kart ani terminów.

Przejście dalej opiera się na ukończeniu obowiązkowych aktywności i wyniku sprawdzianu. Roboczy próg 80% zatwierdza metodyk; po niepowodzeniu użytkownik dostaje celowaną powtórkę i kolejny równoważny zestaw. Test poziomujący pozwala ominąć opanowany materiał, lecz nie generuje fikcyjnej historii wykonanych lekcji.

Mapa otwiera się przy aktualnym rozdziale, ma przycisk „Wróć do mojego miejsca” oraz równoważny widok listy. Przy dużym tekście i czytniku ekranu lista zachowuje tę samą kolejność. Nie stosować swobodnego płótna wymagającego przesuwania w dwóch osiach.

### 5.5. Lekcja

Ekran: zamknięcie i postęp → cel/numer zadania → jedno polecenie → materiał → odpowiedź → feedback → CTA. Po zaznaczeniu odpowiedzi „Sprawdź”, po ocenie „Dalej”, na końcu „Zobacz podsumowanie”. Przy klawiaturze lub tekście 200% dolna akcja nie zasłania treści; układ może przejść do naturalnego przewijania.

Pierwsza iteracja wykorzystuje obecne wybory, uzupełnianie, układanie, pary i słuchanie. Układanie musi działać przez dotknięcia, bez obowiązkowego przeciągania. Nowe formaty dodawać tylko tam, gdzie służą brakującej umiejętności, np. samodzielna wypowiedź po wcześniejszych zadaniach rozpoznawania.

Feedback podaje poprawność, krótkie wyjaśnienie i właściwe rozwiązanie. Przy błędzie uczeń może wykonać krótką poprawkę; na końcu wraca 1–2 razy do problematycznej umiejętności w zmienionym kontekście. Wynik pierwszej próby pozostaje oddzielony od wyniku po pomocy. Użycie słownika nie odbiera nagrody za ukończenie, ale jest uwzględnione w ocenie samodzielnego opanowania.

Słuchanie nie ujawnia transkrypcji przed odpowiedzią. Transkrypcja jako pomoc jest dostępna świadomie i oznacza próbę wspomaganą. Brak TTS lub uprawnienia audio prowadzi do komunikatu oraz dozwolonej alternatywy, bez udawania zaliczenia słuchania.

Przy oczekiwaniu na AI pokazać „Sprawdzam odpowiedź” i możliwość ponowienia po błędzie. Nie obiecywać natychmiastowej oceny wszystkich wypowiedzi otwartych. Błąd zapisu zachowuje odpowiedź i jej klucz; kolejny ekran nie może naliczyć postępu przed potwierdzeniem serwera.

### 5.6. Podsumowanie i powrót

Najpierw konkret: „Potrafisz poprosić o zmianę terminu”, następnie wynik pierwszych prób, najważniejsza poprawka, przygotowane powtórki i seria. XP pojawia się niżej. Jedno główne CTA prowadzi do rekomendowanego kroku, a drugorzędne pozwala zakończyć naukę. Nie wyświetlać kilku obowiązkowych ekranów nagród po jednej lekcji.

### 5.7. Praktyka i postępy

Rozmowę uruchamia karta z rolą, sytuacją, celem, poziomem, czasem i pozostałym limitem. Domyślna korekta dotyczy ważnych błędów; inne istniejące tryby pozostają dostępne. Po rozmowie: mocne strony, maksymalnie trzy najważniejsze poprawki, zapis wybranych zwrotów i rekomendacja powtórki.

Postępy pokazują oddzielnie regularność, ukończenie programu i umiejętności. Etykieta „opanowane” wymaga poprawnego odtworzenia po czasie, nie jednego kliknięcia w lekcji. Wykres umiejętności ma tabelaryczny odpowiednik i pokazuje brak danych zamiast pozornie dokładnego wyniku. XP nie wyznacza poziomu językowego.

## 6. Model nauki i personalizacji

### 6.1. Program oparty na celach

Każdy rozdział opisuje, co uczeń ma umieć zrobić, potrzebne słownictwo, konstrukcje, wymagania wstępne i sposób sprawdzenia. Lekcja przechodzi od rozpoznania do przypomnienia i zastosowania. Krótka teoria jest dostępna przed ćwiczeniem i po błędzie, a nie jako obowiązkowa długa lektura.

W tajskim połączyć pismo, odsłuch, rozpoznawanie tonów i praktyczne sytuacje. Transliterację stopniowo ograniczać na podstawie wyboru użytkownika oraz wyników; nie wyłączać jej nagle. Materiały muszą uwzględniać rejestr, partykuły i naturalne użycie języka. Recenzja native speakera poprzedza publikację.

### 6.2. Powtórki i rekomendacja na dziś

Rozłożone w czasie aktywne przypominanie jest podstawą projektu SRS. Duolingo również włącza powtórki do ścieżki; przewagą Shellty ma być czytelność planu i związek z własnymi błędami, a nie samo posiadanie SRS. [Opis spaced repetition](https://blog.duolingo.com/spaced-repetition-for-learning/).

Pierwsza wersja rekomendacji pozostaje deterministyczna:

1. Zaproponuj wznowienie bezpiecznie zapisanej aktywności.
2. Jeżeli są zaległości, przygotuj porcję powtórek mieszczącą się w celu czasu.
3. Następnie wybierz kolejny dostępny węzeł programu.
4. Po odpowiedniej jednostce zaproponuj scenariusz praktyczny powiązany z celem.
5. Po osiągnięciu celu zamknij plan i pozostaw wybór dodatkowej nauki.

Duża kolejka nie może tworzyć wielogodzinnego obowiązku. Pokazać wielkość zaległości, dzisiejszą porcję i możliwość rozłożenia nadrabiania na kolejne dni. Kolejność uwzględnia termin i trudność, ale nie usuwa zaplanowanych kart.

Zachować `srs-v1` przy zmianie UI. Ewentualny nowy algorytm to oddzielny eksperyment z wersją, migracją harmonogramu i oceną przypominania po 7/30 dniach. Nie zakładać automatycznie, że bardziej złożony model da lepszy wynik przy małej liczbie danych.

### 6.3. Zamknięcie pętli błędu

`Błąd w lekcji lub rozmowie → wyjaśnienie → krótka poprawka → karta/umiejętność w SRS → zastosowanie w nowym zdaniu → późniejszy sprawdzian`.

Każdy krok zachowuje pochodzenie: kurs, lekcję/scenariusz, umiejętność i wersję materiału. Podobne błędy łączyć w istniejący element, zamiast mnożyć identyczne fiszki. Podsumowanie wyjaśnia, dlaczego element wraca. Propozycje AI muszą mieć walidowaną strukturę; nie publikują samodzielnie nowych treści do wspólnego kursu.

### 6.4. Jakość katalogu i panel redakcyjny

Panel administracyjny rozbudować o podgląd mapy, kolejności i warunków odblokowania, kontrolę osieroconych węzłów oraz macierz pokrycia umiejętności. Zachować workflow autor → niezależny recenzent → publikacja i historię wersji.

Minimalny pilot to dwa spójne rozdziały EN i dwa TH, po 4–6 krótkich lekcji, z powtórką, sprawdzianem i powiązaną praktyką. Jest to zakres walidacji nowego doświadczenia, nie pełny kurs ani uzasadnienie ograniczenia dostępu do istniejących materiałów. Następnie przenosić katalog partiami po kontroli jakości.

Warunek publikacji: jasny cel, komplet PL/EN/TH, jednoznaczne odpowiedzi i akceptowane warianty, wyjaśnienia, sprawdzone audio, brak ujawnionej odpowiedzi w promptach oraz podpisana recenzja językowa w workflow. Dane demonstracyjne z seeda nie spełniają tego warunku samym znacznikiem `verifiedAt`.

## 7. Gamifikacja wspierająca regularność

### 7.1. Reguły pierwszej wersji

| Mechanizm       | Proponowana reguła                                                                                       | Zabezpieczenie jakości                                      |
| --------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Seria kursowa   | Dzień z kwalifikującą aktywnością w strefie kursu; przed dzisiejszą nauką seria może kończyć się wczoraj | Serwerowe ukończenia; jedna data najwyżej raz               |
| Cel tygodniowy  | 3, 5 lub 7 aktywnych dni                                                                                 | Daje sens powrotu po przerwanej serii                       |
| XP              | Lekcja 20; paczka 5 należnych powtórek 10; ukończony scenariusz z min. 3 turami ucznia 20                | Wartości robocze, wersjonowane; bez premii za samą szybkość |
| Zadania dzienne | Maks. 3: lekcja, należne powtórki, użycie poznanego zwrotu                                               | Dobór do czasu i dostępnych funkcji, bez wymuszonego AI     |
| Odznaki         | Pierwsza lekcja, 5 aktywnych dni, 20 utrwalonych zwrotów, pierwsza rozmowa                               | Raz zdobyta pozostaje; warunek i data widoczne              |
| Ochrona serii   | Późniejszy wariant: 1 darmowy dzień ochrony po 7 aktywnych dniach, magazyn maks. 1                       | Chroniony dzień nie zwiększa liczby dni rzeczywistej nauki  |

Kwalifikująca aktywność w nowym modelu to ukończona lekcja, paczka co najmniej 5 ocenionych powtórek albo ukończona praktyka z minimalnym zakresem określonym dla jej typu. Mniejsza kolejka SRS może zaliczyć dzień po wykonaniu wszystkich należnych elementów. Regułę zatwierdzić w R0 i wdrożyć od określonej daty; historycznej serii nie skracać wstecz.

XP jest prywatnym licznikiem kursu. Pierwsze przejście lekcji otrzymuje pełną nagrodę; ponowne ukończenie tej samej lekcji tego samego dnia może dostać 5 XP tylko raz. Nagroda za powtórkę przysługuje raz na dane wystąpienie harmonogramu. Sam zapis słowa, otwarcie aplikacji i prośba o podpowiedź nie generują XP. Powtórne żądanie HTTP nie tworzy kolejnej nagrody.

Cel czasu, seria i XP są oddzielne. Nie przeliczać automatycznie jednego XP na minutę ani deklarować rzeczywistego czasu na podstawie obecnych estymacji zdarzeń. Dokładny czas aktywny wymaga pomiaru z odjęciem tła i długiej bezczynności.

### 7.2. Przerwy, strefy i synchronizacja

Zachować strefę IANA przypisaną do kursu. Zmiana strefy działa na przyszłe naliczenia i jest audytowalna; nie przelicza ponownie wszystkich historycznych dni. Testy obejmują północ, DST, podróż i dwa urządzenia.

Do zatwierdzenia nowej polityki offline nagrody przyznaje serwer po synchronizacji, a UI pokazuje stan oczekujący. Docelowa tolerancja synchronizacji, np. 24 godziny, wymaga czasu rozpoczęcia sesji potwierdzonego przez serwer i kontroli wiarygodności czasu klienta. Nie przyznawać wielodniowej serii wyłącznie na podstawie dowolnej daty przesłanej z telefonu.

### 7.3. Powiadomienia

Zgoda po pierwszej wartościowej sesji; wybór pory i dni, cisza nocna, strefa użytkownika. Startowo najwyżej jedno przypomnienie o nauce dziennie, wycofywane po wykonaniu celu. Treść odnosi się do konkretnej aktywności: „Masz 6 zwrotów do powtórki — około 3 minuty”. Powiadomienie otwiera właściwy kurs i rekomendację. Nie stosować zawstydzania ani fałszywego alarmu o utracie postępu.

### 7.4. Ligi i waluta — dopiero po walidacji

Duolingo opisuje tygodniową rywalizację i dobór osób o podobnych nawykach oraz strefach. Shellty może później testować dobrowolne małe grupy, lecz potrzebuje wystarczającej liczby aktywnych uczestników. [Opis lig](https://blog.duolingo.com/duolingo-leagues-leaderboards/).

Warunek rozpoczęcia pilota: stabilne naliczanie XP, opt-in, pseudonimy, rezygnacja z rankingu i przynajmniej 200 chętnych aktywnych tygodniowo w obsługiwanej puli. Przy mniejszej grupie stosować osobisty cel tygodniowy; nie uzupełniać tabel fikcyjnymi użytkownikami. Wynik ligi nie może premiować kupionych mnożników. Remis oznacza wspólne miejsce. Publiczne komunikatory pozostają poza zakresem.

Waluta ma sens dopiero przy realnym katalogu kosmetycznych nagród. Nie wprowadzać jej tylko po to, by skopiować licznik Duolingo. Koszt ekonomii, obsługi zwrotów i nadużyć musi mieć uzasadnienie w badaniach.

## 8. Obszary możliwej przewagi nad Duolingo

To hipotezy przewagi w wybranych zastosowaniach. Nie stanowią twierdzenia, że Shellty już osiąga lepsze wyniki.

| Obszar                                | Konkretna propozycja                                                                  | Jak sprawdzić przewagę                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Tajski dla polskojęzycznych dorosłych | Pismo, tony, rejestr, wyjaśnienia PL i kontrolowana transliteracja w jednej ścieżce   | Zadanie odsłuchowe i sytuacyjne po 4 tygodniach, oceniane przez eksperta                     |
| Angielski zawodowy i IT               | Scenariusze zgłoszenia incydentu, stand-upu, rozmowy z klientem i wyjaśnienia decyzji | Ślepa ocena wykonania zadania przed/po kursie według wspólnej rubryki                        |
| Informacja zwrotna                    | Wyjaśnienie błędu → poprawka → SRS → nowa sytuacja, z widocznym uzasadnieniem         | Spadek nawrotów tego samego błędu po 7 i 30 dniach                                           |
| Kontrola nad nauką                    | Mapa i lista, podgląd programu, własne słowa, jawne powody rekomendacji               | Uczeń samodzielnie znajduje cel i wyjaśnia, dlaczego wraca materiał                          |
| Mniejsza presja                       | Cel tygodniowy, brak dodatkowych kar za pomyłkę, opcjonalna rywalizacja               | Retencja po przerwie, deklarowana presja i odsetek wyłączonych przypomnień                   |
| Dostępność i czytelność               | Pełne motywy, tajski, duży tekst, alternatywy dla audio i przeciągania                | Ukończenie kluczowych zadań z VoiceOver/TalkBack i przez osoby z ograniczeniami motorycznymi |
| Uczciwy obraz postępu                 | Oddzielenie XP, ukończenia i trwałego opanowania                                      | Zgodność wskazań z późniejszym testem transferu, nie tylko z wynikiem treningu               |

W porównaniu badawczym dobrać ten sam cel, poziom początkowy i czas nauki. Nie porównywać wyników osób, które korzystały z produktów przez różną liczbę godzin. Przy małej próbie raportować obserwacje i niepewność zamiast reklamowego „skuteczniejsze niż Duolingo”.

## 9. Plan techniczny

### 9.1. Architektura i odpowiedzialności

```text
Expo / React Native
  widoki i dostępność → TanStack Query → REST API
  lokalne preferencje → Zustand
  istniejąca kolejka prób → synchronizacja z idempotencją

NestJS
  content: kurs, publikacja, wersje i układ ścieżki
  learning: sesje, odpowiedzi, postęp, SRS
  growth: rekomendacja, regularność i nagrody
  billing: uprawnienia i limity
  release/operations: flagi, telemetria i wdrożenie
  adaptery AI: dialog, ocena, tłumaczenie i głos

PostgreSQL / Prisma + istniejący magazyn mediów
Next.js admin → zarządzanie treścią i podgląd publikacji
```

Nie dodawać mikroserwisów, brokera zdarzeń ani Redis do samej przebudowy. Najpierw wykorzystać transakcje i indeksy PostgreSQL. Kolejka zadań jest uzasadniona przy rzeczywistych dostawach push i ciężkich operacjach; wybór zależy od istniejącego wdrożenia i pomiaru obciążenia.

### 9.2. Mapa zmian w repozytorium

| Miejsce                                                                                  | Planowana zmiana                                                           |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `packages/ui/src/index.ts`                                                               | Tokeny marki, role motywów, stany interakcji                               |
| `apps/mobile/src/home/`                                                                  | Dziś, nawigacja, Praktyka, Postępy i Profil                                |
| `apps/mobile/src/learning/dashboard-view.tsx`                                            | Wejście do mapy/listy z aktualnego katalogu                                |
| `apps/mobile/src/learning/lesson-view.tsx`, `exercise-frame.tsx`, `exercise-answers.tsx` | Spójny ekran zadania i zachowanie CTA                                      |
| `apps/mobile/src/learning/summary-view.tsx`, `dictionary-sheet.tsx`                      | Podsumowanie, nagrody, zachowanie kontekstu                                |
| `apps/mobile/src/queries/`, `learning-intent.ts`                                         | Zapytania mapy i bezpośrednie wejścia do aktywności                        |
| `apps/mobile/src/attempt-outbox.ts`, `learning/use-reliable-attempt.ts`                  | Integracja nowych widoków z istniejącą trwałością, bez równoległej kolejki |
| `packages/api-contracts`, `packages/i18n`                                                | Walidowane kontrakty, wszystkie komunikaty PL/EN/TH                        |
| `apps/api/src/content`, `learning`, `growth`                                             | Projekcja ścieżki, warunki odblokowania i naliczanie nagród                |
| `apps/api/prisma`                                                                        | Addytywne migracje i kontrolowane uzupełnienie danych                      |
| `apps/admin`                                                                             | Edycja układu, walidacja treści, podgląd i raporty                         |

Wydzielenie fizycznych tras Expo Router wykonywać, gdy wymaga tego poprawny Back, deep link lub odtwarzanie sesji. Nie łączyć reorganizacji całego routingu z pierwszą zmianą wyglądu.

### 9.3. Dane i modele

Zachować `Course`, `CourseModule`, `Lesson`, `ContentRevision`, `UserCourse`, `LearningSession`, `LessonProgress`, `ReviewItem`, `ReviewAttempt` i `LearningEvent` jako podstawę. Pierwszą mapę wyprowadzić z istniejącego porządku modułów i lekcji.

Nowe struktury wprowadzać zgodnie z etapem:

| Proponowana struktura                                         | Cel i minimalne zasady                                                                                   |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `PathNode` i wersja układu, jeśli potrzebne są mieszane węzły | Kurs, rozdział, rodzaj, pozycja, referencja do treści, wymagania; bez kopii treści lekcji                |
| `RewardLedger`                                                | Użytkownik/kurs, zdarzenie źródłowe, typ, wartość, wersja reguł; unikalność źródła i typu nagrody        |
| `AchievementGrant`                                            | Kurs, identyfikator odznaki, czas zdobycia, wersja warunku; jedno przyznanie                             |
| `DailyActivity`                                               | Kurs, lokalna data, strefa przy naliczeniu, aktywność/ochrona; agregat pozwalający obsłużyć długie serie |
| `QuestProgress`, dopiero przy zadaniach                       | Zadanie, okres, licznik i stan odbioru; unikalność kurs + zadanie + okres                                |

Nie tworzyć drugiego modelu postępu lekcji dla mapy. Stan węzła wynika z istniejącego postępu i zależności. Węzeł aktywności opcjonalnej nie blokuje wymaganej lekcji. Walidator publikacji wykrywa cykle, brakujące referencje i nieosiągalne jednostki.

`RewardLedger` jest źródłem sumy XP; można dodać odtwarzalny agregat po pomiarze kosztu odczytu. Ukończenie i nagroda zapisują się w jednej transakcji. Jeżeli nagroda będzie przetwarzana asynchronicznie, wymagany jest transakcyjny outbox z unikalnym źródłem. Sam callback w aplikacji nie może przyznawać punktów.

### 9.4. API

Rozszerzyć istniejące `GET /v1/growth/today` i `GET /v1/growth/progress` o dane potrzebne nowym ekranom. Proponowany nowy `GET /v1/learning/path?language=en` zwraca wersję układu, rozdziały, węzły, ich stan, powód blokady i wskazanie aktualnego kroku. Ostateczne nazwy uzgodnić z obecnymi kontrolerami i kontraktami.

Istniejące operacje rozpoczęcia i ukończenia sesji pozostają autorytatywne. Odpowiedź ukończenia może addytywnie zawierać przyznane XP, nową odznakę i zmianę regularności. Nie tworzyć klientowego endpointu „dodaj XP”. Własność kursu i sesji sprawdza backend.

Mapa jest stronicowana lub pobiera aktualną sekcję i sąsiednie rozdziały. Renderować widoczne węzły w liście wirtualizowanej; nie montować całego wieloletniego programu naraz. Obrazy i audio mają rozmiary oraz warianty dostosowane do urządzenia. Optymalizacje potwierdzać profilem na średniej klasy Androidzie.

### 9.5. Migracja i zgodność

1. Zinwentaryzować identyfikatory treści, wersje, aktywne sesje i stan kolejki; przygotować odtworzenie na stagingu.
2. Dodać nullable pola lub nowe tabele. Wdrożyć API tolerujące stary i nowy klient.
3. Zbudować mapowanie istniejących modułów na ścieżkę bez zmiany `lessonId` i harmonogramów SRS.
4. Uzupełniać agregaty partiami, z możliwością ponowienia i raportem zgodności. Nie naliczać retroaktywnie XP bez jawnej decyzji; odznaki historyczne przyznawać tylko przy wystarczającym dowodzie.
5. Aktywne lekcje zachowują przypisaną `ContentRevision`. Nowy układ mapy nie zmienia treści rozpoczętej sesji.
6. Włączyć nową prezentację flagą. Wyłączenie flagi przywraca listę i dotychczasowy ekran, zachowując zapisany postęp.
7. Usuwanie starych pól lub widoków dopiero po zakończeniu okresu zgodności i potwierdzeniu minimalnej wersji klienta.

Migracja nie może zmniejszać zaliczonego postępu, mieszać EN/TH ani wytwarzać osieroconych kart. Rollback wydania powinien być przede wszystkim wyłączeniem funkcji; cofanie migracji przez usuwanie danych nie jest standardową ścieżką.

### 9.6. AI, limity i odporność

Zachować pośrednictwo API, wersjonowanie promptów, limity i ewaluacje. Dla nowej pętli korekt przygotować zbiór co najmniej 100 przykładów EN i 100 TH: poprawne warianty, typowe błędy, wypowiedzi niejednoznaczne, brak odpowiedzi, próby zmiany instrukcji i błędne transkrypcje. Metodyk określa akceptowalną ocenę; testy mierzą przede wszystkim fałszywe odrzucenia i mylące wyjaśnienia.

Timeout, niedostępność modelu i wykorzystany limit mają odrębne komunikaty. Nie zastępować błędu technicznego informacją „odpowiedź niepoprawna”. Ponowienie nie zużywa drugi raz limitu. Awaria AI nie blokuje deterministycznej lekcji ani SRS. Zgłaszanie nieprawidłowej oceny zachowuje niezbędny kontekst w systemie obsługi zgłoszeń, a nie w telemetrii UX.

## 10. Dostępność, lokalizacja i odporność interfejsu

Docelowo spełniać odpowiednie kryteria WCAG 2.2 AA i natywne zachowania dostępności. Tekst zwykły wymaga kontrastu minimum 4,5:1, duży 3:1. Projektowe cele dotykowe pozostają co najmniej 44 pt iOS i 48 dp Android; są większe niż minimum 24 CSS px opisane dla WCAG 2.2 i nie należy utożsamiać tych jednostek. [Kontrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [rozmiar celu](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).

- Etykiety i stan przycisków, węzłów, postępu oraz odpowiedzi dostępne dla VoiceOver/TalkBack.
- Kolor zawsze wsparty tekstem lub symbolem; logiczna kolejność fokusu zgodna z kolejnością lekcji.
- Słownik izoluje modal i po zamknięciu oddaje fokus do właściwego elementu.
- Tekst 200% nie ucina CTA ani znaków tajskich; sprawdzenie małych ekranów i klawiatury ekranowej.
- Opcje odpowiedzi mają pełne etykiety; tekst nie jest ucinany tylko po to, by zachować jednakowe wysokości.
- Każdy gest ma alternatywę przyciskową. Słuchanie i głos mają jawne warianty dla osób, które nie mogą ich użyć.
- Brak mikrofonu, brak audio, wolna sieć, pusty katalog, limit AI, nieudana synchronizacja i wygaśnięta sesja otrzymują zrozumiały następny krok.
- Lokalizować liczbę mnogą, daty, liczby i komunikaty dostępności; nie składać zdań przez doklejanie fragmentów.
- Nazwa kursu pozostaje tekstowa; flaga nie jest jedyną reprezentacją języka.
- Sprawdzić tajskie łamanie wierszy, znaki łączące, metryki fontu i oznaczenia tonów z ekspertem.

## 11. Odbiór działającej aplikacji

Etapy odbieramy po wykonaniu krótkich kontroli na aktualnym kodzie i uruchomionej aplikacji. R1 trafia bezpośrednio do ekranów produktu. Rozpoczęcie i odbiór implementacji nie zależą od czasu zbierania telemetrii, rekrutacji testerów ani przygotowania osobnego prototypu.

| Obszar                   | Kryterium odbioru                                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Dziś                     | Główna akcja jest widoczna i uruchamia wskazaną lekcję lub powtórkę jednym działaniem.                                            |
| Wygląd                   | Systemowy, jasny, ciemny i kontrastowy wygląd działa na głównych ekranach. Wybrana preferencja odtwarza się po ponownym otwarciu. |
| Nawigacja                | Pięć obszarów zachowuje kolejność. Aktywny kurs jest widoczny. Sesja skupiona ukrywa globalną nawigację.                          |
| Lekcja                   | Można sprawdzić odpowiedź, zobaczyć wynik i przejść dalej. Powrót i ponowienie nie gubią zapisanego postępu.                      |
| Lokalizacja i dostępność | Czytelne etykiety PL/EN/TH, kontrast i zachowanie kontrolek przy większym tekście.                                                |

Istniejąca telemetria pozostaje pomocna w diagnozie problemów eksploatacyjnych. Stwierdzone błędy raportu należy poprawić, jeśli ma służyć do porównywania zachowania uczniów. Nie stanowią bramy wdrożenia interfejsu. Szczegóły zawiera [diagnoza R0](./docs/product/ui-redesign-stage-0/README.r0.md).

## 12. Kolejność realizacji

Pracę organizujemy jako kolejne przyrosty w istniejącej aplikacji. Pierwsza sesja robocza obejmuje domknięcie diagnozy i wdrożenie R1. Kolejne etapy następują po technicznym sprawdzeniu ich zależności.

| Etap                   | Rezultat                                                                   | Kryterium przejścia dalej                                                           |
| ---------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| R0 — stan i diagnoza   | Stan repozytorium, treści, CI i lista usterek                              | Rozpoznane ryzyka techniczne i jasny zakres R1.                                     |
| R1 — system wizualny   | Motywy, wspólne komponenty i odświeżone działające ekrany                  | Ścieżka Dziś → lekcja → wynik działa, wygląd jest spójny i zapamiętywany.           |
| R2 — mapa i nawigacja  | Mapa/lista, aktualny krok, zgodne API, migracja układu                     | Zachowany postęp i poprawny powrót w EN i TH.                                       |
| R3 — lekcja i praktyka | Czytelne zadania, poprawki, SRS, podsumowanie i powiązanie rozmów z kursem | Krytyczne ścieżki przechodzą kontrole, a publikowane treści mają recenzję językową. |
| R4 — motywacja         | Trwałe odznaki, cel tygodniowy, XP i przypomnienia                         | Ponowienia i dwa urządzenia nie naliczają nagród drugi raz.                         |
| R5 — jakość wydania    | Kontrole buildów, zapisów, dostępności i konfiguracji                      | Wersja gotowa technicznie do udostępnienia.                                         |
| R6 — udostępnienie     | Wydanie na wybrany kanał, kontrola działania i możliwość wycofania         | Podstawowe przepływy działają na wydanej wersji.                                    |

Procesy konta, push i płatności mają osobne kryteria odbioru. Zakres wydania wynika z funkcji potwierdzonych dla danego środowiska.

### Stan wdrożenia R3

Zakres programistyczny obejmuje podsumowanie pierwszych prób, powrót do błędów i zapisanej poprawki, przejście do SRS lub następnej lekcji oraz rozpoczęcie rozmowy z celem ukończonej lekcji. API sprawdza właściciela, język, poziom i ukończenie sesji. Cel rozmowy jest zapisywany jako trwały kontekst. Podsumowanie rozmowy pokazuje najwyżej trzy poprawki, które można wybrać do powtórek. Powtórny zapis tego samego błędu na tym samym poziomie zachowuje termin i historię karty.

Kontrole objęły testy aplikacji i API, integrację z odizolowanym PostgreSQL, równoczesny zapis powtórek i przejście w Chrome od lekcji przez rozmowę do SRS. Próba przeglądarkowa korzystała z symulowanego API. Android i iOS sprawdzono przez eksport Expo. Wdrożenie API wymaga migracji `20261108190000_conversation_lesson_context`.

Te kontrole potwierdzają działanie kodu. Niezależna recenzja językowa katalogu i próby na fizycznych telefonach wymagają osobnego potwierdzenia przed wydaniem.

### Stan wdrożenia R4

Postęp pokazuje cel 3, 5 lub 7 aktywnych dni od poniedziałku, serię, XP i cztery odznaki z warunkami oraz datami zdobycia. Dziś pokazuje maksymalnie trzy zadania dobrane do planu i dostępnych aktywności. Odznaki pozostają po przerwaniu serii. Migracja odtwarza dni z udokumentowanych ukończeń w dotychczasowej strefie kursu. Zmiany strefy obowiązują przy kolejnych zapisach. Historyczne ukończenia zachowują postęp i odznaki bez dopisania XP.

Serwer zapisuje nagrodę w tej samej transakcji co ukończenie. Reguły pierwszej wersji przyznają 20 XP za pierwsze ukończenie lekcji, 5 XP za jedną powtórkę danej lekcji na lokalny dzień, 10 XP za każde pięć rozliczonych należnych powtórek w tym samym dniu oraz 20 XP za ukończoną rozmowę po co najmniej trzech turach ucznia. Opróżnienie mniejszej kolejki może zaliczyć aktywny dzień i zadanie.

Profil umożliwia włączenie przypomnienia po pierwszym aktywnym dniu. Dni tygodnia, lokalna godzina i cisza nocna są zapisane na koncie. Scheduler stosuje aktywny kurs, wybiera powtórki albo plan dnia i pomija dzień z kwalifikującą aktywnością. Dostawa dotyczy ostatniego zarejestrowanego urządzenia. Wymagane ustawienia przed uruchomieniem dostaw opisuje [runbook powiadomień](docs/product/stage-9/README.md).

Odbiór kodu obejmuje migrację i równoczesne zapisy na PostgreSQL, sprawdzenie schedulera z symulowanymi odpowiedziami Expo oraz próbę ekranów w Chrome. Przed włączeniem dostaw pozostaje sprawdzenie push na fizycznych urządzeniach z konfiguracją FCM i APNs.

### 12.1. Backlog do pierwszej realizacji

Szacunki oznaczają osobodni inżynierskie i nie sumują się wprost do tygodni kalendarzowych. Nie zawierają pełnego tworzenia katalogu treści, badań ani oczekiwania na sklepy.

| ID  | Zadanie                                      | Priorytet | Szacunek | Zależność / odbiór                                            |
| --- | -------------------------------------------- | --------- | -------- | ------------------------------------------------------------- |
| B01 | Korekta metryk raportu                       | P1        | 3–5      | Osobne zadanie. Źródła ukończeń i paczek SRS są jednoznaczne. |
| B02 | Motywy i komponenty Shellty                  | P0        | 8–12     | R1; wszystkie warianty i języki                               |
| B03 | Projekcja ścieżki i walidacja układu         | P0        | 6–10     | R1; brak cykli i osieroconych lekcji                          |
| B04 | Mapa/lista oraz wejście do aktualnego kroku  | P0        | 8–12     | B02/B03; czytnik ekranu i duży tekst                          |
| B05 | Nowe Dziś i powroty z aktywności             | P0        | 4–6      | B04; jedna rekomendacja i poprawny kurs                       |
| B06 | Ekrany ćwiczeń, audio i feedback             | P0        | 10–15    | B02; regresja typów ćwiczeń                                   |
| B07 | Podsumowanie i połączenie błędu z SRS        | P0        | 6–10     | B06; brak duplikatów kart i utraty historii                   |
| B08 | Praktyka powiązana z celem kursu             | P1        | 6–10     | B07; dostępna alternatywa przy awarii AI                      |
| B09 | Trwałe osiągnięcia, seria i XP               | P1        | 8–12     | B07; retry, dwa urządzenia, strefy                            |
| B10 | Zadania i przypomnienia                      | P1        | 5–8      | B09 i gotowa dostawa push                                     |
| B11 | Podgląd mapy i kontrola publikacji w adminie | P0        | 5–8      | B03; akceptacja metodyka                                      |
| B12 | Regresja, profilowanie, rollout i rollback   | P0        | 12–18    | B02–B11 w wydawanym zakresie                                  |

Łącznie około 81–126 osobodni prac inżynierskich przed rezerwą na nieznane blokery. Dwie osoby nie wykonają ich w połowie tego czasu bez ograniczeń: mobile, recenzje i testy natywne tworzą zależności. Budżet pieniężny obliczyć z faktycznych stawek zespołu, kosztu redakcji/audio, środowisk i pomiaru użycia AI. Zachować 20–30% rezerwy na integracje i korekty.

### 12.2. Co odłożyć przy ograniczonym budżecie

Kolejność cięć: ligi i waluta → animowana postać → rozbudowane zadania dzienne → ochrona serii → dodatkowe ekrany statystyk. Zachować mapę/listę, niezawodny zapis, podstawową serię, czytelne zadania, jakość treści i dostępność. Pionowy pilot można oddać wcześniej, ale nie nazywać go pełnym ukończeniem przebudowy.

### Stan kontroli R5

Kontrole lokalne obejmują testy z PostgreSQL, migracje, odtworzenie kopii, pakowanie aplikacji i interfejs. Profile testowe EAS kierują do stagingu. Eksport danych i wykonanie usunięcia konta są zweryfikowane lokalnie. Przed dystrybucją pozostają kontrole urządzeń, treści i środowiska wydania. [Raport R5](./docs/product/redesign-r5/README.md)

## 13. Testy, wydanie i kryteria odbioru

### 13.1. Weryfikacja dopasowana do ryzyka

| Warstwa                   | Najważniejsze kontrole                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| Jednostkowa               | Stany węzłów, wymagania, naliczanie XP, odznaki, granice dnia, definicje metryk          |
| Integracyjna z PostgreSQL | Równoległe ukończenie, unikalność nagrody, migracja danych, cofnięcie flagi, rewizje SRS |
| Kontraktowa               | Stary i nowy klient, brak wymaganych pól, nieznany węzeł, własność sesji                 |
| UI                        | Każdy typ odpowiedzi, feedback, słownik, duży tekst, wszystkie motywy i języki           |
| Natywna E2E               | Onboarding → lekcja → SRS → praktyka → postęp; przełączenie kursu                        |
| Odporność                 | Utrata sieci przed/po zapisie, restart, błąd dysku, zmiana konta, podwójne kliknięcie    |
| Językowa                  | Niezależna recenzja EN i TH, alternatywne odpowiedzi, tony, naturalność dialogu          |
| AI                        | Zestaw referencyjny, fałszywe odrzucenia, awarie, zgłoszenia, koszty i limity            |

Korzystać z istniejącego zestawu testów i narzędzi. Natywną automatyzację dobrać do wykrytych luk; nie wdrażać kilku konkurencyjnych frameworków. Uruchamiać `corepack pnpm@11.13.0 check`, właściwe testy E2E z izolowaną bazą i aktualne kontrole CI. Zielony eksport webowy Expo nie zastępuje buildu i testu iOS/Android.

Macierz ręczna obejmuje mały i większy iPhone, średniej klasy Android oraz tablet kontrolnie; tryby systemowe, PL/EN/TH, tekst 100/200%, VoiceOver/TalkBack, słabą sieć i odmowę mikrofonu. Wygląd sprawdzać na referencyjnych zrzutach: Dziś, mapa, zadanie, błąd, słownik, podsumowanie, rozmowa i Profil.

### 13.2. Bramki wydania

1. Brak potwierdzonej utraty odpowiedzi, podwójnego XP, pomieszania kursów i regresji harmonogramu SRS.
2. 100% publikowanego pilota ma recenzję językową i pełny komplet wymaganych lokalizacji.
3. Kluczowe przepływy są wykonalne z czytnikiem i tekstem 200%; brak krytycznych obcięć i niedostępnych akcji.
4. Dostępne dowody testów urządzeń, CI, migracji i odtworzenia kopii; żadnych deklaracji bezpieczeństwa opartych wyłącznie na starym raporcie.
5. Bezpłatna beta ma zamknięte wymagane procesy konta i zgód, rzeczywistą obsługę danych i kontrolę kosztu AI. Płatności są wyłączone do zatwierdzenia integracji.
6. Publiczne płatne wydanie dodatkowo przechodzi purchase/restore/refund/grace/expiry oraz kontrolę naliczania limitów.
7. Aktualny build przechodzi kontrolę podstawowych przepływów przed udostępnieniem.

### 13.3. Stopniowe udostępnianie

Flagi osobno dla mapy, nowego podsumowania, XP i zadań. Rollout: zespół → zaproszeni testerzy → 5% → 25% → 100%. Przy małej liczbie użytkowników stosować nazwane grupy zamiast pozornej precyzji procentów. Po każdym udostępnieniu sprawdzić działanie podstawowych przepływów i reagować na potwierdzone usterki.

Natychmiast zatrzymać rollout przy potwierdzonej utracie postępu, podwójnym naliczaniu, krytycznej regresji dostępności lub błędnej publikacji treści. Wycofać flagę, zachować dane do diagnozy i wykorzystać [runbook wydania](./docs/runbooks/release-rollout.md). Właściciel wydania podejmuje decyzję, QA dokumentuje dowody, backend odpowiada za zgodność danych.

## 14. Model biznesowy i koszty utrzymania

Zachować bezpłatną betę zgodnie z [ADR freemium](./docs/adr/0005-freemium-entitlements.md). W pierwszym wdrożeniu wyglądu nie zmieniać jednocześnie cen i limitów, aby nie mieszać efektu redesignu z efektem monetyzacji.

Istniejące decyzje przewidują m.in. limit nowych lekcji i należnych powtórek w Free. Propozycja produktowa do osobnego eksperymentu: otworzyć należne SRS szerzej i monetyzować większy zakres praktyki AI oraz dodatkowe programy. Wymaga to jawnej aktualizacji ADR, entitlementów, komunikatów i kalkulacji kosztu; niniejszy plan nie zmienia tych reguł samym opisem.

Użytkownik zna limit przed rozpoczęciem. System nie przerywa rozpoczętej lekcji ekranem zakupu; dostęp należy sprawdzić i ewentualnie zarezerwować na starcie. Brak dodatkowych serc lub energii oznacza brak nowej kary za błędy, a nie obietnicę nieograniczonego finansowania AI.

Raport miesięczny obejmuje aktywnych uczniów, ukończone rozmowy, koszt modeli/transkrypcji/TTS, przechowywanie i transfer mediów, monitoring, redakcję oraz obsługę zgłoszeń. Koszt pozyskania i przychód badać po potwierdzeniu retencji. Robocze ceny z wcześniejszych dokumentów pozostają hipotezą, nie nową rekomendacją cenową.

## 15. Ryzyka i decyzje kontrolne

| Ryzyko                                | Wczesny sygnał                                    | Odpowiedź / właściciel                                           |
| ------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------- |
| Nowa grafika ukrywa niedokończone MVP | Ekrany działają, procesy konta lub publikacja nie | Osobna brama gotowości; właściciel wydania                       |
| Zbyt duży zakres                      | R2/R3 tracą termin przez ligi i animacje          | Odłożyć P2, chronić pion lekcji; Product Owner                   |
| Mapa dezorientuje                     | Użytkownicy nie potrafią znaleźć bieżącego kroku  | Widok listy i nazwy umiejętności; UX                             |
| Gamifikacja wypiera naukę             | XP rośnie, test odroczony stoi lub spada          | Ograniczyć premiowanie łatwych powtórzeń; metodyk i analityk     |
| Motyw Shellty pogarsza czytelność     | Słaby kontrast, zmęczenie efektami                | Jednolite tła lekcji i ograniczenie ruchu; designer              |
| Słaba jakość tajskiego                | Rozbieżne odpowiedzi ekspertów, błędne audio      | Wstrzymać publikację danej jednostki; reviewer TH                |
| Błędne oceny AI                       | Wzrost zgłoszeń lub fałszywych odrzuceń           | Powrót wersji promptu/modelu, fallback; backend i metodyk        |
| Utrata postępu po migracji            | Inna liczba ukończeń lub terminów SRS             | Wstrzymać flagę, porównać dane; backend                          |
| Mała próba badawcza                   | Wahania retencji bez stabilnego kierunku          | Wydłużyć zbieranie, oprzeć decyzje na zadaniach; Product Owner   |
| Koszty przekraczają założenia         | Wzrost kosztu na wartościową sesję                | Limity, cache zrecenzowanych treści, kontrola adapterów; backend |

## 16. Pierwsze konkretne zadania

1. Utworzyć aktualny rejestr gotowości produktu i pokrycia treści, z dowodem przy każdym statusie.
2. Wydzielić błędy telemetrii jako osobne zadania.
3. Zebrać referencyjne zrzuty shellty.pl oraz obecnych ekranów Lingo; opracować tablicę kolorów, typografii i komponentów.
4. Wdrożyć wspólne motywy i styl w istniejących ekranach Dziś, Nauka, Praktyka, Postępy i Profil oraz w sesji nauki.
5. Sprawdzić działanie na aktualnym buildzie, w tym lokalizację i dostępność kluczowych kontrolek.
6. Wybrać cztery rozdziały pilota i rozpocząć recenzję treści równolegle z komponentami UI.
7. Zrealizować jeden pełny pion produkcyjny za flagą: istniejąca lekcja na mapie, nowy wygląd, bezpieczny zapis, podsumowanie i odświeżenie Dziś.

## 17. Kryterium ukończenia całej przebudowy

Przebudowa jest ukończona, gdy użytkownik rozpoznaje spójny styl Shellty, samodzielnie rozpoczyna właściwą aktywność, rozumie wynik i następny krok, a całość działa niezawodnie dla EN/TH oraz PL/EN/TH na obu platformach. Mapa, lekcje, SRS, praktyka i motywacja korzystają z jednej historii nauki. Potwierdzają to aktualne kontrole działającej wersji. Opublikowany zakres treści i integracji jest jawny. Ligi i pozostałe eksperymenty P2 nie blokują tego odbioru.

### Kontrola niniejszego dokumentu

Plan powstał po odczycie dokumentacji i wybranych miejsc implementacji oraz sprawdzeniu publicznych źródeł. Weryfikacja dokumentu obejmuje zgodność odnośników lokalnych, obecność wymaganych obszarów i kontrolę zmian. Nie uruchamiano testów aplikacji, nie zmieniano jej działania i nie potwierdzano stanu produkcji. Estymacje, proponowane reguły XP, cele metryk i projekt wizualny są założeniami do walidacji, nie wynikami wykonanych badań.
