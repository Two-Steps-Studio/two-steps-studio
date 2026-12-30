# Repo studia

Prywatna kopia wszystkich repozytoriów studia na NAS-ie, razem z dużymi plikami (Git LFS). GitHub zostaje miejscem pracy, tu jest kopia do czytania i ratunku. To gotowy serwer [Forgejo](https://forgejo.org) i jeden skrypt, `sync.py`.

Adres: `http://192.168.1.106:3030`, tylko z sieci domowej. Nie dodawać go do tunelu Cloudflare: leży tu kod z prywatnych repo.

## Uruchomienie na NAS-ie

1. **Dwa tokeny GitHuba** (Settings, Developer settings, Fine-grained tokens), jeden z Resource owner `Two-Steps-Studio`, drugi z `kenicc`. Oba: All repositories, uprawnienie Contents: Read-only, nic więcej.
2. **TrueNAS Shell**:
   ```bash
   cd /mnt/Main/tss/two-steps-studio
   sudo -H -u "#$(stat -c %u .)" git pull --ff-only
   sudo bash tss-tools/repo/setup.sh
   ```
   Skrypt pyta o tokeny i hasło do konta `kenic`, uruchamia Forgejo, dodaje cron i robi pierwszą kopię. Dane leżą w `/mnt/Main/tss/repo-kopie`.

## Na co dzień

- **Samo**: codziennie o 4:00 czasu NAS-a. Nowe repo dochodzą same.
- **Ręcznie, wszystko**: TrueNAS, System, Advanced Settings, Cron Jobs, "Kopia repo z GitHuba", przycisk uruchomienia (Run Job). Jedno repo: w Forgejo Settings repo, Synchronize Now (bez zachowania nadpisanych gałęzi, od tego jest skrypt).
- **Czy działa**: opis na stronie organizacji w Forgejo mówi, kiedy była ostatnia kopia, czego nie udało się skopiować i do kiedy działa token. Szczegóły: `/mnt/Main/tss/repo-kopie/kopia.log`.
- **Nowy token**, gdy stary wygasa: `sudo bash tss-tools/repo/setup.sh --new-tokens`.
- **Nowsze Forgejo**: `sudo bash tss-tools/repo/setup.sh`.

## Co się dzieje, gdy coś zniknie z GitHuba

Skrypt niczego nie kasuje. Repo usunięte z GitHuba zostaje tutaj. Gałąź lub tag usunięte albo nadpisane na GitHubie zostają pod `refs/kopia/<data>/`, chyba że wszystkie ich commity są w innej gałęzi. Odzyskanie:

```bash
git ls-remote http://192.168.1.106:3030/Two-Steps-Studio/guidon 'refs/kopia/*'
git fetch http://192.168.1.106:3030/Two-Steps-Studio/guidon refs/kopia/<data>/heads/<gałąź>:refs/heads/odzyskana
```

Kopia nie obejmuje zgłoszeń, dyskusji w PR-ach, plików z Releases i sekretów GitHub Actions.
