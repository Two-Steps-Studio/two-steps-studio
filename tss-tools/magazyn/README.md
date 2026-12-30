# Magazyn (TSS Assets)

Wspólna biblioteka zasobów studia: muzyka, dźwięki, grafiki, modele 3D, wideo, czcionki i inne pliki. Przy każdym zasobie jest podgląd, autor, licencja, tagi i wersje. Kolekcja zbiera zasoby jednego projektu, sprawdza ich licencje i daje gotową listę autorów do napisów. Wszystko jest po polsku i po angielsku, język wybiera przeglądarka albo przełącznik PL/EN.

Działa na NAS-ie pod adresem https://assets.twostepsstudio.gg. Wchodzą tylko osoby z zespołów (`/admin/teams` na stronie) oraz administratorzy, przez Discorda.

## Uruchomienie na NAS-ie

1. **Discord Developer Portal**, aplikacja z `DISCORD_CLIENT_ID`, zakładka OAuth2, Redirects: dodaj `https://assets.twostepsstudio.gg/auth/callback`.
2. **Cloudflare**, tunel `guidon-nas`, nowy Public Hostname: `assets.twostepsstudio.gg` na `http://192.168.1.106:3020`.
3. **TrueNAS Shell**:
   ```bash
   cd /mnt/Main/tss/two-steps-studio
   sudo -H -u "#$(stat -c %u .)" git pull --ff-only
   sudo bash tss-tools/magazyn/setup.sh
   ```
   Skrypt bierze potrzebne klucze z `tss-website/.env.production` (muszą być prawdziwe, przy przykładowych się zatrzyma), zakłada folder `/mnt/Main/tss/magazyn`, uruchamia kontener i dodaje cron. Od tej pory nowa wersja z `main` wchodzi sama, a gdy nie wstanie, wraca poprzednia.
4. **Kopie**: w TrueNAS ustaw codzienne migawki (Periodic Snapshot Task) datasetu, w którym leży `/mnt/Main/tss/magazyn`. Kopie bazy z ostatnich 14 dni są w `backup/`, ale na tym samym dysku co reszta.

Po zmianie kluczy w `.env.production` uruchom `setup.sh` jeszcze raz.

| Ustawienie | Domyślnie | |
| --- | --- | --- |
| `MAGAZYN_DATA` | `/mnt/Main/tss/magazyn` | folder z plikami, przy `setup.sh` |
| `MAX_FILE_GB` | 4 | największy plik |
| `KEEP_FREE_GB` | 20 | tyle miejsca na dysku zawsze zostaje wolne |

## Praca z plikami na komputerze

- **Do folderu gry** (w kolekcji) pobiera zasoby do wskazanego folderu, np. `Assets/Magazyn` w Unity. Następnym razem tylko nowe i zmienione. Nowa wersja trafia w miejsce starej, więc gra jej nie gubi. Plików zmienionych ręcznie nie nadpisuje i niczego nie usuwa. Stan trzyma w `.magazyn.json`; dodaj go do repo gry.
- **Na komputer** (w menu) robi to samo z całą biblioteką, do pracy bez internetu.
- **Aplikacja na Windowsa**: administrator wrzuca do magazynu plik `TSS Assets_..._x64-setup.exe`, a w oknie "Na komputer" pojawia się przycisk dla całego zespołu.

Kopiowanie do folderu działa w Chrome i Edge. W aplikacji na Windowsa powinno działać tak samo, ale nie było tam jeszcze sprawdzone.

## Jak to jest zrobione

- `server/` - Node 22 bez żadnych bibliotek, uruchamia TypeScript bezpośrednio. Baza to jeden plik SQLite obok plików, osobny od Supabase studia. Z Supabase czyta tylko, kto jest w zespole.
- `shared/` - rodzaje plików, licencje i kształt odpowiedzi, wspólne dla serwera i okna.
- `web/` - okno (React, Vite). Podglądy, fale dźwięku, tempo, tonację, kolory i rozpakowanie ZIP-ów robi przeglądarka osoby, która wrzuca plik, więc NAS nie potrzebuje do tego pamięci.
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

Teksty zawsze w obu językach: `t("po polsku", "in English")` w oknie, `both(...)` na serwerze.

Zmiana bazy: nowy krok na końcu `MIGRATIONS` w `server/db.ts`, wydanych kroków nie zmieniać.
