# Narzędzia studia

Wewnętrzne programy, których używa zespół. Strona, bot, aplikacja i baza leżą osobno w głównym folderze repo.

| Folder | Co to jest | Gdzie działa |
| --- | --- | --- |
| [`magazyn/`](magazyn/README.md) | Magazyn (TSS Assets): wspólna biblioteka muzyki, dźwięków, grafik i modeli | https://assets.twostepsstudio.gg |
| [`repo/`](repo/README.md) | Repo studia: prywatne kopie wszystkich repo z GitHuba | http://192.168.1.106:3030, tylko sieć domowa |

## Nowe narzędzie

- Własny folder z `README.md`, wpis w tabeli wyżej i w `.github/dependabot.yml`, jeśli ma biblioteki.
- Na NAS-ie: `docker-compose.yml` z własną nazwą, dane poza repo (`/mnt/Main/tss/<nazwa>`), uruchamianie przez `setup.sh`. Zadanie crona dodaje `cron_job` z `cron.sh`.

`tss-magazyn` i `tss-repo` w głównym folderze to linki do tych narzędzi. NAS uruchamiał je spod starych ścieżek. Można je usunąć, gdy zadania crona na NAS-ie mają w poleceniu `tss-tools/`.
