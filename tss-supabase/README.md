# Baza TSS na TrueNAS

Własny Supabase (oficjalny zestaw Docker, `self-hosted/v0.8.7`) obok strony na NAS-ie. Kod strony i bota działa bez zmian, zmienia się tylko adres i klucze.

Obecna baza na supabase.com zostaje nietknięta do kroku 6. Kroki 1-5 można robić na spokojnie, strona cały czas działa po staremu.

| Co | Gdzie |
| --- | --- |
| Supabase, dane i hasła | `/mnt/Main/tss/supabase` |
| Kopie zapasowe | `/mnt/Main/tss/supabase-backups`, zaszyfrowane dla komputera: `/mnt/Main/tss/supabase-backups-pc` |
| Adres publiczny | `https://api.twostepsstudio.gg` (tunel `guidon-nas`) |
| Panel (Studio) | `http://192.168.1.106:8100`, tylko w sieci domowej |

Wszystkie komendy: TrueNAS > System > Shell, w folderze repo:

```bash
cd /mnt/Main/tss/two-steps-studio && git pull
```

## 1. Sprawdź NAS

```bash
free -h; docker compose version; df -h /mnt/Main
```

Potrzeba: około 2 GB wolnego RAM (kolumna `available`), Docker Compose 2.24 lub nowszy i 10 GB na dysku. Sam Supabase bierze bez ruchu około 1 GB.

## 2. Zainstaluj

```bash
sudo sh tss-supabase/setup.sh
```

Skrypt generuje hasła i uruchamia bazę. Jeśli zgłosi `dataset refuses chown`, utwórz w TrueNAS dataset z presetem **Generic** i dopisuj jego ścieżkę do każdej komendy z tej instrukcji, np. `sudo STACK_DIR=/mnt/Main/baza/supabase sh tss-supabase/setup.sh`.

Skopiuj plik `/mnt/Main/tss/supabase/.env` do menedżera haseł. Bez niego nie da się odtworzyć logowania.

## 3. Logowanie przez Discorda i Google

1. Supabase.com > Authentication > Sign In / Providers: otwórz Discord i Google, skopiuj Client ID i Secret.
2. `sudo nano /mnt/Main/tss/supabase/.env` i uzupełnij linie, które już tam są:

   ```
   DISCORD_ENABLED=true
   DISCORD_CLIENT_ID=...
   DISCORD_SECRET=...
   GOOGLE_ENABLED=true
   GOOGLE_CLIENT_ID=...
   GOOGLE_SECRET=...
   ```

3. **Dodaj** (nie podmieniaj) adres powrotu `https://api.twostepsstudio.gg/auth/v1/callback`:
   - [Discord Developer Portal](https://discord.com/developers/applications) > aplikacja > OAuth2 > Redirects
   - [Google Cloud Console](https://console.cloud.google.com/apis/credentials) > klient OAuth > Authorized redirect URIs
4. `sudo sh tss-supabase/setup.sh` (wczytuje zmiany, danych nie rusza).

Maile (reset hasła, zmiana adresu) idą przez Resend, klucz jest brany z `tss-website/.env.production`.

## 4. Adres publiczny

Cloudflare > Zero Trust > Networks > Tunnels > `guidon-nas` > Public hostname > Add:

- Subdomain `api`, domain `twostepsstudio.gg`
- **Path**: `^/(auth|rest|storage)/v1/`
- Service: `HTTP`, `192.168.1.106:8100`

Path jest ważny: bez niego panel bazy byłby widoczny z internetu. Sprawdź oba adresy:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://api.twostepsstudio.gg/auth/v1/health   # ma być 401 (działa, chce klucza)
curl -s -o /dev/null -w '%{http_code}\n' https://api.twostepsstudio.gg/                 # ma być 404
```

Jeśli w Cloudflare jest włączony Bot Fight Mode (Security > Bots), wyłącz go: blokowałby bota Discord.

## 5. Kopia próbna i kopie zapasowe

`copy` uruchamiaj zalogowany jako `root`, **bez `sudo`**: na TrueNAS `sudo`
przerywa je błędem `envp mismatch`.

```bash
sh tss-supabase/migrate.sh copy
```

Za pierwszym razem skrypt utworzy `/mnt/Main/tss/supabase/migrate.env` i napisze, co w nim uzupełnić. Potem ta sama komenda kopiuje konta z hasłami, tabele, uprawnienia i pliki, poprawia zapisane linki i porównuje obie bazy. Na końcu ma być `OK: identical`. Różnica kilku wierszy przy działającej stronie jest normalna.

Stara baza musi w tym czasie działać. Jeśli nie odpowiada, zrestartuj projekt w panelu Supabase.

Jeśli kopiowanie przerwie się na plikach, popraw przyczynę i dokończ bez kopiowania bazy od nowa: `sh tss-supabase/migrate.sh resume`.

Kopie zapasowe:

1. Sprawdź ręcznie: `sudo sh tss-supabase/backup.sh run`. Ma być `OK ... opened and read: N accounts`. Skrypt za każdym razem uruchamia świeżą kopię i czyta z niej konta.
2. TrueNAS > System > Advanced > Cron Jobs > Add: komenda `sh /mnt/Main/tss/two-steps-studio/tss-supabase/backup.sh run`, użytkownik `root`, codziennie o 4:00.
3. Kopia na komputerze z Windowsem, patrz niżej.
4. Opcjonalnie alarm na Discordzie, gdy kopia się nie uda: dopisz `BACKUP_ALERT_WEBHOOK=<adres webhooka>` do `/mnt/Main/tss/supabase/.env`.

Zostaje 14 ostatnich kopii.

### Próba odtworzenia

Zrób ją raz przed krokiem 6, dopóki strona nie korzysta z nowej bazy. Dopisz do nowej bazy tabelę, której nie ma w kopii, i wgraj kopię:

```bash
sudo docker exec supabase-db psql -U postgres -d postgres -c 'create table public.tss_test_kopii(id int)'
sudo sh tss-supabase/backup.sh restore /mnt/Main/tss/supabase-backups/<data>
sudo sh tss-supabase/migrate.sh check
```

Po odtworzeniu `tss_test_kopii` ma zniknąć, a `check` ma pokazać `OK: identical` albo różnicę kilku wierszy.

### Kopia na komputerze

`backup.sh run` zapisuje też te same kopie zaszyfrowane w `/mnt/Main/tss/supabase-backups-pc`. Komputer sam je stamtąd pobiera.

1. Zapisz hasło do kopii w menedżerze haseł. Bez niego plików z komputera nie da się otworzyć:

   ```bash
   sudo grep BACKUP_PASSWORD /mnt/Main/tss/supabase/.env
   ```

2. TrueNAS > Credentials > Users > Add: użytkownik `kopie` z hasłem, SMB Access włączone, bez innych uprawnień.
3. TrueNAS > Shares > Windows (SMB) Shares > Add: ścieżka `/mnt/Main/tss/supabase-backups-pc`, nazwa `tss-kopie`, **Export Read Only** włączone. Jeśli zapyta, zgódź się na uruchomienie usługi SMB.
4. Na komputerze wpisz w Eksploratorze `\\192.168.1.106\tss-kopie`, zaloguj się jako `kopie` i zaznacz "Zapamiętaj poświadczenia". Mają być widoczne pliki `.enc`.
5. W PowerShellu (zwykłym, nie jako administrator) dodaj codzienne pobieranie. `D:\TSS-kopie` możesz zmienić:

   ```powershell
   $a = New-ScheduledTaskAction -Execute robocopy.exe -Argument '\\192.168.1.106\tss-kopie D:\TSS-kopie *.enc /XC /XO /R:3 /W:30'
   $t = New-ScheduledTaskTrigger -Daily -At 12:00
   $s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
   Register-ScheduledTask -TaskName 'Kopia bazy TSS' -Action $a -Trigger $t -Settings $s
   Start-ScheduledTask -TaskName 'Kopia bazy TSS'
   ```

Gdy komputer był wyłączony o 12:00, pobierze kopię po włączeniu i zalogowaniu. Zadanie tylko dodaje pliki i niczego u Ciebie nie usuwa, więc awaria NAS-a nie skasuje kopii. Raz na miesiąc sprawdź, czy przybywa nowych plików, a bardzo stare usuń ręcznie.

Komputer stoi w tym samym domu co NAS, więc pożar lub kradzież może zabrać oba. Co jakiś czas skopiuj folder na dysk trzymany gdzie indziej.

Nie przechodź dalej, dopóki w `D:\TSS-kopie` nie ma co najmniej jednego pliku z datą i jednego `files-...`.

## 6. Przełączenie (około 30 minut przerwy)

Wcześniej:

- Wydaj aplikację desktopową 2.1.1. Wersje 2.1.0 i starsze pobierają gry tylko ze starego adresu.
- Uprzedź ludzi, że będą musieli zalogować się jeszcze raz. Hasła zostają te same.
- Wyłącz automatyczne wdrażanie: TrueNAS > System > Advanced > Cron Jobs > "Aktualizacja strony TSS", odznacz Enabled. Inaczej uruchomi stronę w trakcie przenosin. Do końca przełączenia nic nie scalaj do `main`, bo bot też aktualizuje się sam.

Zatrzymaj bota tam, gdzie działa. Potem na NAS-ie, po jednej komendzie:

```bash
docker compose --env-file tss-website/.env.production stop tss-website
sudo sh tss-supabase/migrate.sh freeze   # stara baza przestaje przyjmować zapisy
sudo sh tss-supabase/migrate.sh reset    # czyści kopię próbną
sh tss-supabase/migrate.sh copy          # teraz musi być OK: identical
sudo sh tss-supabase/backup.sh run
sudo sh tss-supabase/migrate.sh live     # nowy adres i klucze w .env.production
sudo bash scripts/nas-setup.sh           # buduje stronę z nowym adresem
```

Bot działa na tym samym NAS-ie, więc adres i klucz wpisze mu skrypt. Tworzy nowy tajny klucz, zapisuje go w bazie, na stronie i u bota, restartuje je i sprawdza, że stary klucz jest odrzucany:

```bash
sh tss-supabase/rotate-key.sh /mnt/Main/apps/tss/tss-dc-bot/.env
sh tss-supabase/backup.sh run            # kopia z nowym kluczem
```

`live` wypisuje klucz na ekran, więc jego wyniku nigdzie nie wklejaj. `nas-setup.sh` ma skończyć na "Strona jest aktualna.". Jeśli napisze, że aktualizacja się nie udała, zrób krok 7.

Jeśli `copy` nie skończy się `OK: identical`, nie rób `live`: wpisz `sudo sh tss-supabase/migrate.sh unfreeze`, uruchom stronę i bota jak wcześniej. Nic się nie zmieniło.

Sprawdź: logowanie hasłem, Discordem i Google, awatar na profilu, zapis w ustawieniach, reset hasła mailem, komendę bota, pobranie gry w aplikacji.

Włącz z powrotem zadanie "Aktualizacja strony TSS".

Na koniec w Supabase SQL Editor nowego panelu (`http://192.168.1.106:8100`) wklej `tss-website/src/db/rebuild-all.sql`, jeśli nie był uruchomiony na starej bazie. Można go uruchamiać wielokrotnie.

## 7. Powrót na starą bazę

```bash
sudo sh tss-supabase/migrate.sh back
sudo bash scripts/nas-setup.sh
```

W `.env` bota przywróć stare dwie linie. Trwa to kilka minut.

**Zmiany zapisane na NAS-ie po przełączeniu nie wracają na starą bazę.** Powrót ma więc sens w pierwszych godzinach. Później, przy awarii, odtwarza się kopię:

```bash
sudo sh tss-supabase/backup.sh restore /mnt/Main/tss/supabase-backups/<data>
```

Na nowej maszynie najpierw `setup.sh`. Potem wgraj na nią pliki `.enc` z komputera, rozpakuj je i odtwórz kopię:

```bash
sudo sh tss-supabase/backup.sh unpack /mnt/Main/tss/<folder z plikami .enc>
sudo sh tss-supabase/backup.sh restore /mnt/Main/tss/supabase-backups/<data>
```

Starego projektu nie kasuj przez co najmniej miesiąc. Supabase sam go uśpi po około tygodniu bez ruchu, można go wtedy wznowić z panelu.

## Utrzymanie

- Tajny klucz trafił na czat, do logu lub na zrzut ekranu: `sh tss-supabase/rotate-key.sh /mnt/Main/apps/tss/tss-dc-bot/.env`, potem `backup.sh run`.
- Pliki zwracają 503, a reszta działa: TrueNAS włącza IPv6 w sieciach Dockera, a Storage słucha tylko na IPv4. Nasza sieć ma je wyłączone w `docker-compose.tss.yml`. Jeśli wróci, w `/mnt/Main/tss/supabase` wpisz `docker compose down`, a potem uruchom `setup.sh`.
- Aktualizacja Supabase, mniej więcej co miesiąc: `backup.sh run`, potem w `/mnt/Main/tss/supabase` komenda `sudo sh update.sh`, na koniec `setup.sh`.
- Aplikacja desktopowa: sekret `NEXT_PUBLIC_SUPABASE_URL` na GitHubie zmień na nowy adres dopiero, gdy stary projekt jest usunięty.
- Limit pliku to 100 MB (tyle przepuszcza darmowy Cloudflare).
- Gdy w domu nie ma prądu lub internetu, nie działa ani strona, ani bot, ani logowanie w aplikacji.
