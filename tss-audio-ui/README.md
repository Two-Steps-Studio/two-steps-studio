# tss-audio-ui

Wspólny wygląd wszystkich wtyczek audio TSS (JUCE 8). Zasady są w przewodniku marki, sekcja
"Rodziny produktów" > "Wtyczki audio - szablon". Ten moduł je wdraża, żeby każda wtyczka
wyglądała tak samo bez kopiowania kodu.

![Przykładowa wtyczka](docs/example.png)

## Co jest w środku

| Element | Plik | Co robi |
| --- | --- | --- |
| `tss::theme` | `theme/TssTheme.h` | Kolory (ciemny motyw TSS, akcenty z palety), rozmiary okna i rogów |
| `tss::LookAndFeel` | `theme/TssLookAndFeel.*` | Gałki, suwaki, przyciski, listy w stylu TSS; fonty Metropolis i Titan One |
| `tss::PluginFrame` | `components/TssPluginFrame.*` | Okno 800 x 480: nagłówek ze stopami i nazwą, panel, stopka "by Two Steps Studio" |
| `tss::Knob` | `components/TssKnob.*` | Gałka 48 / 64 / 96 px z nazwą i wartością pod spodem |
| `tss::Footprints` | `components/TssFootprints.*` | Logo stóp w kolorze wtyczki |

Fonty (OFL) i SVG stóp są dołączane przez `juce_add_binary_data`, więc moduł działa tylko z CMake.

## Nowa wtyczka

Najprościej skopiować `example/` i podmienić nazwę, kody wtyczki i parametry.

```cmake
add_subdirectory(${JUCE_DIR} JUCE)
add_subdirectory(path/to/tss-audio-ui tss-audio-ui)
target_link_libraries(MojaWtyczka PRIVATE tss_audio_ui)
```

```cpp
tss::LookAndFeel lookAndFeel { tss::theme::records };   // jeden akcent na wtyczkę
tss::PluginFrame frame { "TSS Warmth", "1.0.0", tss::theme::records };
tss::Knob drive { "Drive", tss::Knob::Size::large };
```

Zasady: producent "Two Steps Studio", nazwa "TSS <Nazwa>", akcent tylko z `tss::theme`,
własne kontrolki kładziemy w `frame.getContentBounds()`, preset i A/B w `frame.getHeaderControlsBounds()`.

## Budowanie przykładu i zrzut okna

```bash
cmake -B build -S example -DJUCE_DIR=/path/to/JUCE
cmake --build build --target TssExample_VST3 TssExample_Standalone
cmake --build build --target TssSnapshot && ./build/TssSnapshot_artefacts/Release/TssSnapshot okno.png 2
```

Na Linuksie JUCE potrzebuje m.in. `libx11-dev libxrandr-dev libxinerama-dev libxcursor-dev libfreetype-dev libfontconfig1-dev libasound2-dev`.
Sprawdzone z JUCE 8.0.9.
