# R5 — kontrola gotowości wydania

Data: 2026-11-09. Zakres: bieżący lokalny stan aplikacji po R1–R4.

Część kodowa R5 i weryfikacja lokalna zakończone. Bramka wydania pozostaje otwarta ze względu na stan stagingu i brak wyników kontroli na urządzeniach.

## Poprawki

- Profile EAS `development`, `staging` i `beta` kierują do API staging zdefiniowanego w `render.yaml`. Wcześniej wszystkie wskazywały produkcję. Test regresji odrzucił wszystkie trzy stare konfiguracje. Produkcyjny profil zachowuje swój adres. Dostępność serwera staging trzeba potwierdzić przed dystrybucją buildu.
- Podpisy dolnej nawigacji zawijają się w granicach przycisków. Kontrola tekstu 200% przy szerokości 320 px ujawniła ich wcześniejsze nakładanie się.
- CI oprócz buildu webowego eksportuje bundle Android/iOS. To kontrola pakowania JavaScript, a nie podpisana kompilacja natywna.
- Profil pobiera dane konta w JSON po uwierzytelnionym żądaniu. API pomija dane uwierzytelniające oraz tokeny push. Przeglądarka pobiera plik, a klient natywny zapisuje go do folderu wskazanego przez użytkownika.
- Profil pokazuje termin usunięcia także po ponownym otwarciu. Ponowienie zwraca ten sam termin. Proces API co minutę przetwarza zlecenia po upływie terminu i usuwa konto wraz z danymi powiązanymi w bazie. Uwierzytelnianie sprawdza istnienie konta i jego aktualną rolę.

## Potwierdzone kontrole

Pełne `corepack pnpm@11.13.0 check` zakończyło się kodem 0: formatowanie, ESLint, TypeScript, testy oraz buildy API, Next.js i Expo web. Osobny `expo export --platform all` zakończył się kodem 0 dla Android/iOS/web. Generator OpenAPI utworzył dokument z 75 ścieżkami. Eksport Expo zgłosił wymuszone zakończenie procesu po zapisaniu artefaktów; nie oznacza to przetestowania natywnego uruchomienia aplikacji.

Po poprawce nawigacji powtórzono kontrolę przeglądarkową na końcowym buildzie: tekst powiększony do 200% w Dziś, widoczność dolnych akcji oraz uruchomienie lekcji klawiszem Enter. Zrzut lokalny: `.tmp/r5/text-200.png`. Logi lokalne: `.tmp/r5-check-final.log`, `.tmp/r5-tests.log`, `.tmp/r5-export.log` i `.tmp/r5-audit.json`; są ignorowane przez Git.

Po wdrożeniu procesów konta `pnpm check` i eksport Expo na trzy platformy przeszły ponownie. Zestaw z PostgreSQL przeszedł w 71 plikach i 489 testach. Test HTTP potwierdził izolację eksportu, ponowienie zlecenia, usunięcie po terminie przez dwa współbieżne wykonania i odrzucenie tokenów usuniętego konta. Chrome z odpowiedziami testowymi potwierdził pobranie JSON z Profilu i wyświetlenie zapisanego terminu po odświeżeniu. Logi końcowe są w `.tmp/r5-finish-check.log`, `.tmp/r5-finish-tests.log` i `.tmp/r5-finish-export.log`.

| Kontrola                      | Wynik i zakres                                                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Testy z prawdziwym PostgreSQL | 71 plików, 488 testów przeszło. Obejmuje auth, izolację kursów, ponowienia zapisów, równoległe ukończenia, XP, SRS i scheduler z symulowanym transportem push.                 |
| Migracje                      | Wszystkie 21 migracji zastosowane na pustym PostgreSQL 17.                                                                                                                     |
| Odtworzenie kopii             | `pg_dump -Fc` i `pg_restore --exit-on-error` do oddzielnej bazy; porównanie pełnej zawartości 49 tabel i 7053 rekordów po załadowaniu danych demonstracyjnych — identyczne.    |
| Schemat po restore            | `prisma migrate status`: aktualny; `prisma migrate diff --exit-code`: brak różnic.                                                                                             |
| Interfejs w Chrome            | Lekcja → podsumowanie XP → rozmowa → zapis poprawki do SRS, przełączenie EN/TH, cel tygodniowy, odznaki, formularz przypomnienia. API zastąpione kontrolowanymi odpowiedziami. |
| Mały ekran i motywy           | Dziś, Nauka, Postęp i Profil przy 320 px w trzech motywach, bez poziomego przepełnienia strony.                                                                                |
| Audyt zależności              | `pnpm audit --prod --audit-level high`: kod 0 przy istniejących wyjątkach. Raport: 3 low, 16 moderate, 2 high ignorowane konfiguracją. Nie oznacza braku podatności high.      |

Kontrole bazy używały wyłącznie lokalnego kontenera `shellty-r5-test-20261109` na porcie 55434. Kopia zawierała dane demonstracyjne, nie dane produkcyjne. Ten test nie zastępuje próby odzyskania kopii od dostawcy produkcyjnej bazy.

## Warunki nadal otwarte przed udostępnieniem

1. **Środowisko.** Publiczny healthcheck stagingu zwrócił HTTP 404. Do potwierdzenia pozostają działające API staging, stan migracji na tym środowisku, odzyskanie kopii dostawcy i przebieg zdalnego CI z kontrolą sekretów. [Healthcheck stagingu](https://shellty-lingo-api-staging.onrender.com/v1/health/ready)
2. **Urządzenia.** Podpisane buildy iOS/Android i próba zapisu JSON, VoiceOver/TalkBack, tekstu systemowego 200%, odmowy mikrofonu, restartu i przerwania sieci.
3. **Push.** Konfiguracja FCM/APNs oraz dostawa na telefonie przed włączeniem wysyłki.
4. **Treść.** Niezależna recenzja publikowanego EN/TH.
5. **Płatności.** Potwierdzenie cyklu purchase/restore/refund/grace/expiry na urządzeniach przed płatną dystrybucją.

Powyższa lista nie wymaga wielodniowych badań ani rekrutacji testerów. Oddziela sprawdzone działanie kodu od implementacji procesów i integracji, które muszą rzeczywiście działać przed wydaniem.
