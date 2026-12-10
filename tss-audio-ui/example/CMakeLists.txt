# Example TSS plugin: copy this folder to start a new plugin.
#   cmake -B build -DJUCE_DIR=/path/to/JUCE && cmake --build build
cmake_minimum_required(VERSION 3.22)
project(TSS_EXAMPLE VERSION 0.1.0)

set(CMAKE_CXX_STANDARD 17)
set(JUCE_DIR "" CACHE PATH "Path to a JUCE 8 checkout")
add_subdirectory(${JUCE_DIR} JUCE)
add_subdirectory(.. tss-audio-ui)

juce_add_plugin(TssExample
    COMPANY_NAME "Two Steps Studio"
    PLUGIN_MANUFACTURER_CODE Tsss
    PLUGIN_CODE Texa
    PRODUCT_NAME "TSS Example"
    FORMATS VST3 Standalone)

target_sources(TssExample PRIVATE Source/PluginProcessor.cpp Source/ExampleView.cpp)
target_compile_definitions(TssExample PUBLIC JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0)
target_link_libraries(TssExample PRIVATE tss_audio_ui juce::juce_audio_utils
    PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_warning_flags)

# Renders the window to a PNG without a display, for screenshots in PRs: ./TssSnapshot out.png
juce_add_console_app(TssSnapshot PRODUCT_NAME "TssSnapshot")
target_sources(TssSnapshot PRIVATE Source/Snapshot.cpp Source/ExampleView.cpp)
target_compile_definitions(TssSnapshot PRIVATE JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0)
target_link_libraries(TssSnapshot PRIVATE tss_audio_ui juce::juce_gui_basics
    PUBLIC juce::juce_recommended_config_flags)
