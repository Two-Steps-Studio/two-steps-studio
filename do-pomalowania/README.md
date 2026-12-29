# Grafiki do pomalowania

Tu są czarno-białe szablony do pokolorowania. Malujesz na nich, a gotowy plik wrzucasz do strony pod **tą samą nazwą**. Strona sama podmienia line art na Twoją wersję.

- `szablony/` - pliki PNG, każdy w docelowym rozmiarze. Od nich zacznij.
- `line-art-svg/` - te same rysunki jako SVG, jeśli wolisz wektory.

## Gdzie wrzucić pomalowany plik

**`tss-website/public/art/color/<ta-sama-nazwa>.webp`** (albo `.png`, albo `.svg`).

Przykład: pomalowany `szablony/island-games.png` zapisujesz jako `tss-website/public/art/color/island-games.webp`.

Przy następnym buildzie (`npm run build` albo `npm run dev`) skrypt `tss-website/scripts/art/art-manifest.mjs` sam zauważy nowy plik i strona zacznie go pokazywać. Nie trzeba nic zmieniać w kodzie ani nigdzie wpisywać nazwy. Jeśli jakiegoś pliku jeszcze nie ma w `color/`, zostaje czarno-biały line art.

Ten folder (`do-pomalowania/`) nie trafia na stronę, to tylko materiał do pracy. Możesz tu trzymać swoje pliki robocze.

## Zasady

- **Rozmiar płótna dokładnie jak w szablonie**, bez przycinania i bez dodawania marginesów. Przy wyspach to ważne, bo mosty i chodzące duszki są ustawiane według współrzędnych z rysunku. Ulica musi zostać tam, gdzie jest, a podstawa wyspy (elipsa ziemi) też się nie przesuwa.
- **Przezroczyste tło** (PNG z kanałem alfa albo WebP). Pod spodem jest kolor działu, więc białe tło zrobi brzydki prostokąt.
- **Format:** PNG lub WebP. WebP jest kilka razy lżejszy, więc jeśli Twój program go zapisuje, wybierz WebP. Gdy w folderze są oba pliki, strona bierze WebP.
- **Nazwy:** małe litery, bez polskich znaków, dokładnie jak w tabeli poniżej.
- Kolory działów: Studio turkus `#1bbdbd`, Games czerwony `#dc3545`, Records fiolet `#ad83f8`, Dev żółty `#ffcb2f`, Films zielony `#3f9d4a`.

## Lista plików

| Nazwa pliku | Rozmiar (px) | Gdzie na stronie |
|---|---|---|
| `island-studio` | 2360 x 2586 | wyspa Studio: miasto na Odkrywaj, nagłówek /studio |
| `island-games` | 2360 x 2604 | wyspa Games: miasto, nagłówek /games, strony gier bez okładki |
| `island-records` | 2360 x 2616 | wyspa Records: miasto, nagłówek /records |
| `island-dev` | 2360 x 2666 | wyspa Dev: miasto, nagłówek /dev |
| `island-films` | 2360 x 2512 | wyspa Films: miasto, nagłówek /films |
| `empty-nothing-here` | 800 x 600 | puste listy ("nic tu jeszcze nie ma") |
| `empty-no-results` | 800 x 600 | wyszukiwarka bez wyników |
| `empty-offline` | 800 x 600 | brak internetu (aplikacja desktop) |
| `not-found-404` | 1200 x 800 | strona 404 |
| `sprite-base` | 1200 x 380 | duszki: wzór bazowy, 4 miny |
| `sprite-studio`, `sprite-games`, `sprite-records`, `sprite-dev` | 1200 x 380 | duszki działów, 4 miny |

## Do pomalowania teraz: małe wyspy podstron

Każda podstrona ma swoją małą wysepkę. Na stronie jest już ich prosta kolorowa wersja (`tss-website/public/art/scenes/`), więc nic nie czeka na malowanie. Gdy wrzucisz swoją do `public/art/color/` pod tą samą nazwą, zastąpi prostą. Wszystkie mają 1600 x 1200 px i przezroczyste tło.

Kolejność od najczęściej oglądanych. Wystarczy robić po jednej.

| Kolejność | Nazwa pliku | Gdzie na stronie |
|---|---|---|
| 1 | `scene-community` | Społeczność i strona główna |
| 2 | `scene-journal` | Journal |
| 3 | `scene-library` | Games > Biblioteka gier |
| 4 | `scene-plugins` | Records > Wtyczki |
| 5 | `scene-download` | Pobierz aplikację |
| 6 | `scene-music` | Records > Muzyka, strona albumu |
| 7 | `scene-beats` | Records > Beaty |
| 8 | `scene-podcasts` | Records > Podcasty, strona serii |
| 9 | `scene-tools` | Dev > Narzędzia |
| 10 | `scene-collaborate` | Współpraca i strona główna |
| 11 | `scene-contact` | Kontakt |
| 12 | `scene-games-about` | Games > O grach |
| 13 | `scene-dev-about` | Dev > O nas |
| 14 | `scene-recruitment` | Rekrutacja |
| 15 | `scene-search` | Szukaj |
| 16 | `scene-voice` | strona główna, ramka Discorda |
| 17 | `scene-create` | Studio, krok Create |
| 18 | `scene-build` | Studio, krok Build |
| 19 | `scene-inspire` | Studio, krok Inspire |
| 20 | `scene-cinema` | Films, dopóki nie ma tam projektów |
| 21 | `scene-welcome` | logowanie i rejestracja na szerokim ekranie |
| 22 | `scene-feedback` | zgłaszanie błędów na stronie gry |

Wysepka może wyglądać inaczej niż szablon: rysunek w środku płótna możesz zmieniać, jak chcesz. Ważne tylko, żeby nic nie wisiało w powietrzu i żeby na wyspie nie było nazwy działu.

Szablony robi skrypt `tss-website/scripts/art/scenes.py`.

Duszków chodzących po mieście (`walkers.svg`) tu nie ma. To jeden plik z kilkoma postaciami, które strona animuje, więc najpierw trzeba je rozdzielić na osobne pliki. Dopiszę je tu, kiedy będą gotowe.

## Jeśli wolisz pracować na wektorach

Te same rysunki jako SVG są w `line-art-svg/`. Pokolorowany plik SVG też zadziała, zapisz go wtedy jako `tss-website/public/art/color/<nazwa>.svg`.
