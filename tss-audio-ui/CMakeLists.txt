# Shared look for every TSS audio plugin (brand guideline: "Wtyczki audio - szablon").
# In a plugin's CMakeLists.txt, after JUCE is added:
#   add_subdirectory(path/to/tss-audio-ui tss-audio-ui)
#   target_link_libraries(MyPlugin PRIVATE tss_audio_ui)

juce_add_module(${CMAKE_CURRENT_LIST_DIR}/tss_audio_ui)

juce_add_binary_data(tss_audio_ui_assets
    HEADER_NAME TssAssets.h
    NAMESPACE TssAssets
    SOURCES
        tss_audio_ui/fonts/TitanOne-Regular.ttf
        tss_audio_ui/fonts/Metropolis-500.otf
        tss_audio_ui/fonts/Metropolis-600.otf
        tss_audio_ui/fonts/Metropolis-700.otf
        tss_audio_ui/assets/tss-footprints.svg)

target_link_libraries(tss_audio_ui INTERFACE tss_audio_ui_assets)
