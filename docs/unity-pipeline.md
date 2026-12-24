# Pipeline gier Unity

Wszystkie gry studia korzystają z jednego pliku:
`.github/workflows/unity-game.yml` w tym repo. Gra ma u siebie tylko
`.github/workflows/game.yml`, który go wywołuje.

## Co robi

- **Każdy push i PR:** szuka nierozwiązanych konfliktów, plików bez `.meta`
  i paczek, które są tylko na czyimś komputerze. Bez Unity, pół minuty.
- **Push na `main`:** buduje grę na Windows. Zip jest w Actions → przebieg →
  Artifacts przez 14 dni.
- **Tag `v<wersja>`** (np. `v0.2.0`): dodatkowo szkic wydania z zipem.

## Włączenie budowania (raz na grę)

Unity wymaga licencji także na GitHubie. Darmowa Personal wystarczy.

1. Unity Hub → Preferences → Licenses → Add → *Get a free personal license*.
2. Otwórz `C:\ProgramData\Unity\Unity_lic.ulf` w Notatniku.
3. Repo gry → Settings → Secrets and variables → Actions → New repository
   secret, trzy sztuki: `UNITY_LICENSE` (cała treść pliku), `UNITY_EMAIL`
   i `UNITY_PASSWORD` (konto Unity).

Bez tych sekretów budowanie się pomija, a sprawdzanie plików działa dalej.

## Nowa gra

Skopiuj `game.yml` z innej gry i zmień `name`.
