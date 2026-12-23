# R0 Shellty Lingo — raport otwarcia

**Stan na 8 listopada 2026 r.** Rozpoczęto diagnozę. Wykonano przegląd kodu pomiarowego, policzono treści demonstracyjne oraz sprawdzono publiczny katalog i bramy CI. Diagnoza techniczna zamyka R0 i daje podstawę do wdrożenia R1. Błędy raportu i konfigurację środowisk przeniesiono do odrębnych zadań. Zakres wynika z [planu rozbudowy, §12](../../../plan_rozbudowy.md).

## Środowiska i gotowość wydania

| Obszar                            | Ustalenie                                                                                                                                                                                                 | Następny dowód lub działanie                                                                                                    |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Produkcja                         | Publiczne `/v1/health/live` i `/v1/health/ready` zwróciły 200. Baza zgłosiła `connected`, a wersja API odpowiada lokalnemu commitowi `8184ec6`.                                                           | Zachować identyfikator API, builda mobilnego i aktualizacji OTA użytej w badaniu.                                               |
| CI dla `8184ec6`                  | Zielone formatowanie, lint, typy, testy, migracje i E2E z PostgreSQL, build, gitleaks i audyt zależności według progu CI.                                                                                 | Ponowić dla wersji, która rzeczywiście trafi do pilota.                                                                         |
| Staging i beta                    | Render definiuje osobne API i bazę staging. Próba publicznego odczytu przewidywanego adresu staging zwróciła 404. W `eas.json` profile `staging` i `beta` mają wpisany ten sam adres API co `production`. | Potwierdzić docelowy adres oraz bazę i sprawdzić faktyczny URL w buildzie testowym. Sama nazwa profilu EAS nie oddziela danych. |
| Konto i dane                      | Logowanie i onboarding mają ścieżki w kodzie. Eksport i usunięcie tworzą żądania. Brak dowodu pełnego wykonania tych procesów i dostawy wiadomości konta.                                                 | Przejść procesy end-to-end na kontrolowanym koncie, z potwierdzeniem wyniku.                                                    |
| Push                              | Istnieją preferencje i kolejka dostaw.                                                                                                                                                                    | Potwierdzić faktyczne odebranie, ciszę nocną i anulowanie po wykonaniu celu.                                                    |
| Billing                           | `verifyPurchase` zwraca błąd braku adaptera, gdy sandbox jest wyłączony.                                                                                                                                  | Beta bez zakupu. Przed płatnym wydaniem wymagane są dowody zakupu, odtworzenia i zwrotu.                                        |
| Odtworzenie bazy i odbiór natywny | Historyczny raport wymienia je jako otwarte. W R0 brak aktualnych wyników odtworzenia, testów urządzeń i recenzji tajskiego.                                                                              | Próba restore na stagingu, macierz iOS/Android i odbiór przez recenzenta TH.                                                    |

Dowody: [CI dla 8184ec6](https://github.com/Shellty-IT/Shellty-Lingo/actions/runs/41254616475), [health ready](https://shellty-lingo-api.onrender.com/v1/health/ready), [konfiguracja EAS](../../../apps/mobile/eas.json), [konfiguracja Render](../../../render.yaml), [raport gotowości](../stage-11/RELEASE_READINESS.md), [serwis płatności](../../../apps/api/src/billing/billing.service.ts).

## Pokrycie treści EN i TH

Lewa część tabeli pochodzi z publicznego katalogu produkcji odczytanego 8 listopada. Endpoint zwraca kursy i moduły. Liczby lekcji i zadań po prawej pochodzą wyłącznie z wykonania lokalnego modułu `learningTracks` dla commita `8184ec6`. To dwa różne źródła.

| Kurs      | Poziom | Kursy / moduły w publicznym katalogu | Lekcje / zadania w lokalnym `learningTracks` | Słuchanie / wpisywanie lokalnie |
| --------- | ------ | -----------------------------------: | -------------------------------------------: | ------------------------------: |
| EN        | A1     |                                3 / 5 |                                       6 / 42 |                           3 / 3 |
| EN        | A2     |                                3 / 3 |                                       8 / 62 |                           4 / 4 |
| EN        | B1     |                                3 / 3 |                                       7 / 56 |                           4 / 4 |
| EN        | B2     |                                4 / 7 |                                     23 / 166 |                         15 / 18 |
| EN        | C1     |                                1 / 1 |                                       3 / 32 |                           0 / 0 |
| TH        | A1     |                                3 / 5 |                                       3 / 22 |                           1 / 1 |
| TH        | A2     |                                3 / 3 |                                       4 / 28 |                           2 / 2 |
| TH        | B1     |                                3 / 3 |                                       4 / 28 |                           2 / 2 |
| TH        | B2     |                                1 / 1 |                                       2 / 16 |                           0 / 0 |
| **Razem** |        |                          **24 / 31** |                                 **60 / 452** |                     **31 / 34** |

Osobny plik `basic-lessons.ts` zawiera po 11 lekcji A1 dla EN i TH w trzech modułach na język. Nie wliczono ich do kolumny `learningTracks`. Starszy plik `baseline.json` opisuje poprzedni snapshot 51 lekcji i 380 zadań, więc nie należy nim zastępować obecnego pomiaru.

Liczba opublikowanych, niezależnie zrecenzowanych lekcji pozostaje nieustalona dla wszystkich poziomów. Aby ją uzupełnić, redaktor zestawia aktywne rewizje z historią recenzji i kompletem PL/EN/TH. Znacznik seeda nie potwierdza oceny eksperta. Sam format zadania jest wskaźnikiem pokrycia technicznego. Na przykład brak odsłuchów w lokalnym TH B2 uzasadnia sprawdzenie pokrycia słuchania, ale nie rozstrzyga o całym wdrożonym kursie. Ścieżkę pisma i tonów oraz osobny sprawdzian EN C1 należy policzyć oddzielnie.

Do pierwszej recenzji proponowane są cztery rozdziały pilota: EN A1 „Uprzejme prośby”, EN A2 „Zmiana terminu spotkania”, TH A1 „Pierwsze znaki i odsłuch” oraz TH A2 „Zamawianie jedzenia”. To propozycje celów rozdziałów. Przed wyborem potrzebne są kompletne materiały i recenzja językowa, zwłaszcza dla składu tajskiego, audio i transliteracji. W EN A2 i TH A2 można wykorzystać istniejące szkice pilotażowe.

Źródła: [publiczny katalog](https://shellty-lingo-api.onrender.com/v1/content/courses), [ścieżki](../../../apps/api/prisma/learning-tracks.ts), [lekcje podstawowe](../../../apps/api/prisma/basic-lessons.ts), [starszy snapshot](../learning-rollout/baseline.json), [szkice pilota](../../../packages/api-contracts/src/pilot-lessons.ts).

## Jakość telemetrii

Zidentyfikowane problemy odnoszą się do znaczenia metryk i jakości danych. Przykłady obliczono lokalnie na sztucznych zdarzeniach przy użyciu obecnej funkcji `calculateProductBaseline`.

| ID       | Wynik                                                                                                                                                                                               | Konsekwencja i warunek odbioru                                                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M01 · P1 | Pięć `review_completed` dla jednego ucznia daje 5 „sesji”. Istniejący `review_batch_completed` pochodzi z klienta i może oznaczać także paczkę w całości pominiętą.                                 | Wskaźnik porównawczy liczy jedną ukończoną paczkę. Sprawdzić zwykłe ukończenie, pominięcia, wyjście, restart i ponowienie.                                          |
| M02 · P1 | Start lekcji użytkownika A i ukończenie lekcji użytkownika B dają 100%. Raport dzieli niezależne liczniki zdarzeń, a wynik ogranicza do 100%.                                                       | Liczyć unikalne sesje po `LearningSession.id` w kohorcie rozpoczęć. Przypadek A/B ma dać 0 ukończeń z jednego startu.                                               |
| M03 · P1 | Raport wyklucza role inne niż `learner`. Nie rozróżnia pracownika testującego na koncie ucznia i uczestnika badania. Zwraca jeden przekrój EN/TH bez podziału na wersje klienta.                    | Odizolować testy syntetyczne i zdefiniować kohortę oraz wersje objęte pomiarem. Potwierdzić zgodność segmentów z listą uczestników bez kopiowania danych osobowych. |
| M04 · P1 | Ukończenie lekcji oraz ocena powtórki zapisują dane domenowe przed osobnym zapisem zdarzenia. Pomiędzy zapisami może wystąpić awaria. Ponowienie nie jest dowodem odzyskania brakującego zdarzenia. | W raporcie korzystać z potwierdzonych rekordów ukończeń. Sprawdzić awarię po zapisie domenowym i rozliczyć rozbieżność przed rozpoczęciem okna.                     |
| M05 · P1 | Filtr telemetrii przepuszcza wartości tekstowe do 80 znaków pod dozwolonym kluczem. Dla takich pól jak `language` albo `locale` limit długości nie egzekwuje dopuszczalnych wartości.               | W osobnym zadaniu ograniczyć wartości pól do schematu i sprawdzić odrzucenie dowolnego tekstu. Przy ręcznej próbie użyć wartości fikcyjnych.                        |
| M06 · P2 | Dotychczasowy raport używa zera dla procentu bez mianownika. Zdarzenia wyboru i widoku Dziś kojarzy po użytkowniku w całym oknie.                                                                   | Przy braku próby raportować „brak danych” wraz z licznościami. Oddzielić sam wybór od faktycznego uruchomienia.                                                     |

Źródła: [algorytm baseline](../../../apps/api/src/release/release-engine.ts), [zapytanie i filtr telemetrii](../../../apps/api/src/release/release.service.ts), [lekcje](../../../apps/api/src/learning/lesson-session.service.ts), [SRS](../../../apps/api/src/learning/review.service.ts), [widok paczek](../../../apps/mobile/src/learning-flow.tsx).

## Definicje do zatwierdzenia przed pomiarem

Zachować raport `/v1/release/baseline?windowDays=14` jako dotychczasową miarę diagnostyczną. Poniższa propozycja wyznacza osobną wersję pomiaru redesignu. Różnic między wersjami nie należy interpretować jako zmiany zachowania uczniów.

| Wskaźnik                 | Proponowana definicja                                                                                                                                                                                                                                                                                                                  |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wartościowe sesje / WAU  | Tygodniowa suma kwalifikujących ukończeń podzielona przez unikalnych uczniów z co najmniej jednym takim ukończeniem. Raportować osobno typy aktywności i EN/TH, a w sumie usuwać podwójne liczenie osób uczących się obu języków. Samo otwarcie aplikacji nie kwalifikuje ucznia.                                                      |
| Kwalifikujące ukończenie | Jedna zakończona sesja lekcji. Jedna domknięta paczka SRS z co najmniej pięcioma ocenionymi kartami lub oceną wszystkich należnych kart, jeśli przy otwarciu było ich mniej niż pięć. Rozmowa zakończona podsumowaniem po co najmniej trzech turach ucznia. Listening Lab liczyć oddzielnie do czasu ustalenia definicji pełnej sesji. |
| Ukończenie lekcji        | Sesje rozpoczęte w oknie i ukończone w ciągu 24 h od startu / wszystkie unikalne sesje rozpoczęte w oknie. Raport końcowy najwcześniej 24 h po jego zakończeniu.                                                                                                                                                                       |
| Pierwsza lekcja          | Dwie miary: ukończenia wśród nowych kont i ukończenia wśród rozpoczynających pierwszą lekcję. Obok mediana konto → pierwsze ukończenie tylko wśród kończących, z podaną liczebnością.                                                                                                                                                  |
| Aktywacja                | W ciągu 24 h od założenia zweryfikowanego konta użytkownik kończy onboarding, wybiera wykonanie lub świadome pominięcie testu i rozpoczyna pierwszą lekcję. Przed użyciem wskaźnika potwierdzić dostępność danych o weryfikacji konta i pominięciu testu.                                                                              |
| Retencja D7              | Wśród dojrzałej kohorty aktywowanych użytkowników odsetek osób z kwalifikującym ukończeniem w siódmym dniu kalendarzowym po aktywacji w strefie przypisanej do kursu. D7 ± 1 publikować jako odrębną miarę.                                                                                                                            |
| Rekomendacja na Dziś     | Oddzielić wyświetlenie, wybór i rzeczywisty start w obrębie tej samej ekspozycji. Jeśli brakuje klucza powiązania, dotychczasowy odsetek wyboru raportować wyłącznie jako przybliżenie.                                                                                                                                                |

Najmniejszy zakres B01 to pomiar ukończeń lekcji z istniejących sesji oraz weryfikacja danych o paczce SRS. Jeżeli paczki nie mają trwałej tożsamości i potwierdzenia ukończenia po stronie serwera, raportować liczby lekcji, ocen kart i rozmów osobno. Zsumowany wskaźnik sesji pozostaje wtedy niedostępny.

## Decyzja po diagnozie

R0 jest zakończony w zmienionym zakresie. Wdrożenie systemu wizualnego rozpoczyna się w działającej aplikacji. Raport baseline można później wykorzystać po poprawieniu definicji metryk i sprawdzeniu środowiska. Dotychczasowy protokół badań pozostaje materiałem pomocniczym.

Wykonano lokalne odtworzenie dwóch błędów raportu i odczyt modułów treści przez Node.js. Wyniki pełnej bramy pochodzą z GitHub Actions dla wskazanego commita. Publiczny odczyt potwierdził dostępność API i bazy produkcji oraz liczbę kursów i modułów. Stan recenzji językowych wymaga potwierdzenia przy publikacji konkretnych treści.
