# Magazyn

Wspólna biblioteka zasobów studia: muzyka, dźwięki, grafiki, modele 3D, wideo, czcionki i inne pliki. Przy każdym zasobie jest podgląd, autor, licencja, tagi i wersje. Kolekcja zbiera zasoby jednego projektu, sprawdza ich licencje i daje gotową listę autorów do napisów.

Działa na NAS-ie pod adresem https://magazyn.twostepsstudio.gg. Wchodzą tylko osoby z zespołów (`/admin/teams` na stronie) oraz administratorzy, przez Discorda.

## Uruchomienie na NAS-ie

1. **Discord Developer Portal**, aplikacja z `DISCORD_CLIENT_ID`, zakładka OAuth2, Redirects: dodaj `https://magazyn.twostepsstudio.gg/auth/callback`.
2. **Cloudflare**, tunel `guidon-nas`, nowy Public Hostname: `magazyn.twostepsstudio.gg` na `http://192.168.1.106:3020`.
3. **TrueNAS Shell**:
   ```bash
   cd /mnt/Main/tss/two-steps-studio
   sudo -H -u "#$(stat -c %u .)" git pull --ff-only
   sudo bash tss-magazyn/setup.sh
   ```
   Skrypt bierze potrzebne klucze z `tss-website/.env.production`, zakłada folder `/mnt/Main/tss/magazyn`, uruchamia kontener i dodaje cron. Od tej pory nowa wersja z `main` wchodzi sama, a gdy nie wstanie, wraca poprzednia.
4. **Kopie**: w TrueNAS ustaw codzienne migawki (Periodic Snapshot Task) datasetu, w którym leży `/mnt/Main/tss/magazyn`. Kopie bazy z ostatnich 14 dni są w `backup/`, ale na tym samym dysku co reszta.

Po zmianie kluczy w `.env.production` uruchom `setup.sh` jeszcze raz.

| Ustawienie | Domyślnie | |
| --- | --- | --- |
| `MAGAZYN_DATA` | `/mnt/Main/tss/magazyn` | folder z plikami, przy `setup.sh` |
| `MAX_FILE_GB` | 4 | największy plik |
| `KEEP_FREE_GB` | 20 | tyle miejsca na dysku zawsze zostaje wolne |

## Jak to jest zrobione

- `server/` - Node 22 bez żadnych bibliotek, uruchamia TypeScript bezpośrednio. Baza to jeden plik SQLite obok plików, osobny od Supabase studia. Z Supabase czyta tylko, kto jest w zespole.
- `shared/` - rodzaje plików, licencje i kształt odpowiedzi, wspólne dla serwera i okna.
- `web/` - okno (React, Vite). Podglądy, fale dźwięku i miniatury robi przeglądarka osoby, która wrzuca plik, więc NAS nie potrzebuje do tego pamięci.
- `desktop/` - okno na Windowsa (Tauri). Otwiera tę samą stronę i dodaje przeciąganie plików prosto do innych programów. Instalator: Actions, Magazyn CI, artefakt `magazyn-windows`.

Pliki leżą w `files/` pod swoim SHA-256: ten sam plik zajmuje miejsce raz i nigdy się nie zmienia. Wysyłanie idzie w kawałkach po 32 MB, bo Cloudflare Free przyjmuje do 100 MB na zapytanie, i po zerwaniu połączenia rusza od miejsca przerwania. Kosz opróżnia się po 30 dniach.

Pomiar w kontenerze (2026-12-29): ok. 40 MB RAM bez ruchu, 131 MB w szczycie przy pliku 1 GB i 20 tys. zasobów. Limit kontenera to 512 MB.

## Praca nad kodem

```bash
npm install
npm run dev        # http://localhost:3021, logowanie bez Discorda
npm test           # serwer przez prawdziwe HTTP, z udawanym Discordem i Supabase
npm run typecheck
```

Zmiana bazy: nowy krok na końcu `MIGRATIONS` w `server/db.ts`, wydanych kroków nie zmieniać.
