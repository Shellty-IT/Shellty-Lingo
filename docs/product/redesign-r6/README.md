# R6 — próba wydania

Data kontroli: 2026-11-10. Wybrany kanał to wewnętrzny build EAS z profilem `beta`, po uruchomieniu osobnego API staging. Próba lokalna zakończyła się powodzeniem. Udostępnienie buildów pozostaje otwarte.

## Wyniki próby lokalnej

- Obraz `shellty-lingo-api:r6-candidate` wystartował z `APP_ENV=staging` na odizolowanym PostgreSQL. Uruchomienie zastosowało migracje, a readiness zwrócił `connected`. Pierwszy odczyt wykazał pusty katalog przed osobnym załadowaniem danych demonstracyjnych.
- Test HTTP przeszedł od rejestracji i onboardingu do ukończenia lekcji z sześcioma zapisanymi odpowiedziami, ponowieniem zapisów, przyznaniem 20 XP i eksportem danych konta.
- Produkcyjne API zwróciło HTTP 200 oraz commit `8184ec629e96beb094bdc92d75267b33a6fc36b9`. Obraz `shellty-lingo-api:r6-baseline` z tego commita uruchomił się na tej samej lokalnej bazie po migracji. Logowanie i odczyt ukończonej lekcji przeszły po cofnięciu i po ponownym uruchomieniu kandydata. W bazie pozostał jeden zapis 20 XP. [Healthcheck produkcji](https://shellty-lingo-api.onrender.com/v1/health/ready)
- `.dockerignore` usuwa z kontekstu budowania lokalne pliki środowiskowe, zależności i artefakty. Sprawdzono brak `.env` w gotowym obrazie API. Panel uruchomił się na domyślnym porcie 3002 i zwrócił HTTP 200. Kod wysyłany do przeglądarki zawierał adres API przekazany podczas kompilacji. [Dokumentacja Render](https://render.com/docs/docker-secrets) · [Dokumentacja Next.js](https://nextjs.org/docs/app/guides/self-hosting)

## Stan udostępnienia

| Kontrola       | Wynik                                                                                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API staging    | HTTP 404, `x-render-routing: no-server`. [Healthcheck stagingu](https://shellty-lingo-api-staging.onrender.com/v1/health/ready)                                         |
| GitHub Actions | Ostatnie zielone CI dotyczy commita `8184ec6`. Kandydat zawiera zmiany lokalne. Workflow wdrożenia oczekuje `staging`, a GitHub zwrócił tylko `Preview` i `Production`. |
| EAS            | Dostęp do organizacji projektu potwierdzony. Profil `beta` wskazuje staging. Podpisane buildy i testy na urządzeniach są otwarte.                                       |

Następny krok to uruchomienie usług staging z osobną bazą i podpięcie ich hooków do środowiska `staging` w GitHub. Po gotowym healthchecku należy porównać wersję API z commitem kandydata, przejść próbę na podpisanym buildzie i dopiero wtedy udostępnić kanał wewnętrzny. [Runbook wydania](../../runbooks/release-rollout.md) · [Otwarte bramki R5](../redesign-r5/README.md)

## Konfiguracja gotowa do użycia

`render.staging.yaml` zawiera wyłącznie usługi staging i oddzielną bazę. Wybrano plany Free na krótką próbę wewnętrzną. Baza wygasa po 30 dniach. W pierwszej próbie AI, dostawa push i zakupy testowe są wyłączone. Testy lekcji wymagają opublikowanego katalogu EN/TH na stagingu. [Zasoby Free w Render](https://render.com/docs/free) · [Konfiguracja środowiska](../../runbooks/foundation-deployment.md)

Workflow „Controlled deployment” sprawdza obecność obu hooków przed wysłaniem żądań i przekazuje sprawdzony w CI SHA do Rendera. Wynik staging wymaga odpowiedzi API dla tego samego SHA oraz połączenia z bazą. [Hooki Render](https://render.com/docs/deploy-hooks)

Kandydat jest przygotowywany jako lokalny commit na `release/r6`. Repozytorium docelowe jest publiczne, więc wysłanie tej gałęzi udostępni kod, dokumentację i grafiki przed betą. Konfiguracja usług Render wymaga dostępu właściciela projektu.
