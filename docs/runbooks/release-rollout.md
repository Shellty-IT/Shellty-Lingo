# Runbook: beta, rollout i rollback

## Przed betą

1. Wykonaj pełne `pnpm check`, migracje na czystej bazie i macierz Etapu 11.
2. Zweryfikuj staging, Sentry, alarmy, kolejkę supportu, backup/restore i poświadczenia sklepowe.
3. Ustaw flagi kosztowne na minimalny uzgodniony procent. Zachowaj `ai_conversations` jako natychmiastowy kill switch.
4. Uruchom `eas build --profile beta --platform android`, a następnie pobierz wygenerowany APK z EAS i zainstaluj go bezpośrednio na urządzeniu testowym. Przesłanie do Google Play/TestFlight pozostaje etapem późniejszego rollout'u.
5. Zaproś wyłącznie testerów ze zgodą beta i instrukcją zgłaszania P0/P1.

## Wydanie przebudowy R1–R4

Przed dystrybucją odczytaj [aktualny raport R5](../product/redesign-r5/README.md).
Profile EAS `development`, `staging` i `beta` wskazują API staging. Potwierdź
działanie `/v1/health/ready` tego środowiska przed zbudowaniem klienta.

Zastosuj migracje `20261108190000_conversation_lesson_context` i
`20261109120000_motivation` przed uruchomieniem nowego API. Zachowaj kopię
sprzed migracji. Nie cofaj migracji przez usuwanie historii nagród, aktywności
ani powtórek.

Po uruchomieniu API proces usuwania kont obsłuży również dotychczasowe zlecenia,
których termin już upłynął. Przed wdrożeniem sprawdź kolejkę i kopię bazy.
Na stagingu potwierdź usunięcie wyłącznie na przeznaczonym do tego koncie testowym.

Powiadomienia pozostają wyłączone przy `LEARNING_PUSH_ENABLED=false`.
Po skonfigurowaniu FCM/APNs, opcjonalnego `EXPO_PUSH_ACCESS_TOKEN` oraz
potwierdzeniu dostawy na urządzeniu włącz scheduler. Wyłączenie tej zmiennej
i restart API zatrzymują kolejne przebiegi schedulera; nie cofają powiadomień
już przyjętych przez dostawcę.

Wersja aplikacji 1.2.0 dodaje natywną integrację powiadomień. Wymaga nowego
buildu; nie należy wysyłać jej jako aktualizacji OTA do runtime 1.1.0.
Istniejący interfejs flag nie ma osobnych przełączników XP, mapy i zadań.
Nie zakładaj, że wyłączenie `learning_pilot` wyłączy wszystkie te elementy.
W razie ich regresji zatrzymaj dystrybucję i przygotuj poprawiony klient/API,
zachowując zapisane dane.

## Publikacja katalogu lekcji

Kontener API po migracjach uruchamia synchronizację zakresu `learning-tracks`
wyłącznie przy `APP_ENV=development` lub `APP_ENV=test`. Seed publikuje materiały
demonstracyjne z technicznym znacznikiem recenzji, dlatego nie może automatycznie
publikować treści na stagingu ani produkcji. W tych środowiskach migracje kończą
się uruchomieniem API, a treści wymagają recenzji i publikacji przez workflow
redakcyjny w panelu administracyjnym.

W środowiskach demonstracyjnych synchronizacja porównuje skrót kompletnej
definicji lekcji z aktualnie opublikowaną rewizją. Zmieniona lekcja otrzymuje
nowy numer rewizji; poprzednia zostaje zarchiwizowana dopiero po zapisaniu
wszystkich ćwiczeń, tłumaczeń i słownictwa. Ponowne uruchomienie tej samej wersji
jest idempotentne.

Po wdrożeniu zmiany treści sprawdź na koncie testowym, czy dashboard pokazuje
oczekiwane kursy dla każdego poziomu oraz czy nowa sesja lekcji wskazuje nową
rewizję. Trwające i historyczne sesje mają nadal wskazywać rewizję, z którą
zostały rozpoczęte.

## Codzienny przegląd

- odczytaj `/v1/release/readiness?windowDays=30` kontem administratora;
- porównaj aktywację, ukończenie lekcji/rozmowy, D1/D7, zgłoszenia AI, crash-free i koszt AI;
- przejrzyj nowe P0/P1, kolejkę supportu i zgłoszenia jakości tajskiego;
- zapisz decyzję, właściciela, godzinę oraz zmianę procentu każdej flagi.

## Rollout publiczny

1. Wymagaj zielonego CI, `recommendation=go`, zamkniętych P0/P1 i podpisu Product/QA/Operations.
2. Wdróż API/admin na production, wykonaj live/ready smoke test i dopiero potem kolejkuj build mobilny.
3. Rozpocznij phased release: 5% → 20% → 50% → 100%, nie częściej niż raz na 24 godziny.
4. Na każdym progu potwierdź crash-free, p95 API, błędy AI, support i budżet.

## Stop i rollback

Natychmiast zatrzymaj rollout przy P0, utracie danych, błędzie autoryzacji, crash-free poniżej progu, niekontrolowanym koszcie AI albo szkodliwej odpowiedzi bez działającej moderacji.

1. Wyłącz dotkniętą funkcję przez `PATCH /v1/release/flags/:key` (`enabled=false`, `rolloutPercent=0`) — jest to pierwsza i najszybsza reakcja.
2. Zatrzymaj phased release w konsoli sklepu.
3. Jeśli problem dotyczy API/admina, przywróć poprzedni zdrowy deploy. Nie cofaj automatycznie migracji.
4. Jeśli problem jest w kliencie i nie da się go odciąć flagą, przygotuj poprawiony build; wycofanie wersji sklepowej zależy od możliwości platformy.
5. Uruchom runbook incydentu, komunikację użytkowników i raport przyczynowy.
