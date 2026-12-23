# Etap 9 — operacje, prywatność i powiadomienia

**Status:** przypomnienia o nauce mają scheduler i integrację z Expo Push. Profil umożliwia pobranie danych i zaplanowanie usunięcia konta.

`POST /v1/auth/me/export` generuje plik JSON z danymi zalogowanego użytkownika w odpowiedzi bez buforowania. `DELETE /v1/auth/me` zwraca termin, a ponowienie zachowuje pierwotną datę. API sprawdza kolejkę usuwania co minutę i obsługuje istniejące zlecenia po terminie. Zapis konta, dane powiązane w bazie oraz log audytowy przypisany do tego konta znikają w jednej transakcji.

Zaimplementowany przyrost obejmuje granularne preferencje `learning_reminder`, `review_due` i `product_updates`, strefę IANA, lokalną godzinę oraz quiet hours. Domyślnie wszystkie kanały są wyłączone. Każda zmiana zapisuje wersjonowaną zgodę i zdarzenie audytowe.

Zadanie `POST /v1/operations/maintenance` jest dostępne wyłącznie dla administratora. Obsługuje retencję oraz kolejkę pozostałych typów powiadomień. Przypomnienia o nauce sprawdza co minutę proces API z ustawieniem `LEARNING_PUSH_ENABLED=true`. Klucz dostawy jest unikalny dla użytkownika, typu i lokalnego dnia.

Retencja usuwa treść ukończonych rozmów po 30 dniach, rekordy zakończonych zleceń eksportu po 7 dniach, historię dostaw po 90 dniach i log audytowy po 365 dniach. Dane z eksportu trafiają do pliku użytkownika bez zapisywania kopii pliku na serwerze.

Przed uruchomieniem dostaw zastosuj migrację `20261109120000_motivation`, skonfiguruj FCM i APNs dla projektu Expo i przygotuj natywne kompilacje 1.2.0. Jeśli projekt Expo wymaga uwierzytelniania żądań push, ustaw `EXPO_PUSH_ACCESS_TOKEN` na serwerze. Włącz przypomnienie na telefonie i sprawdź dostawę, przejście do odpowiedniego kursu oraz wyciszenie po ukończeniu aktywności.

Scheduler sprawdza potwierdzenia Expo i usuwa nieważne rejestracje urządzeń. Przy niejednoznacznym wyniku wysyłki zapisuje błąd bez ponownej próby tego samego dnia, żeby ograniczyć duplikaty. Odbiór dostawy zależy od uprawnień urządzenia i konfiguracji dostawcy.
