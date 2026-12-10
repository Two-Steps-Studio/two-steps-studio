#pragma once

#include <tss_audio_ui/tss_audio_ui.h>

// The whole plugin window. Shared by the plugin editor and the snapshot tool.
class ExampleView : public juce::Component
{
public:
    ExampleView();
    ~ExampleView() override { setLookAndFeel (nullptr); }

    void resized() override;

private:
    tss::LookAndFeel lookAndFeel { tss::theme::records };

public:
    tss::Knob gain { "Gain" }, tone { "Tone" }, mix { "Mix", tss::Knob::Size::large };

private:
    tss::PluginFrame frame { "TSS Example", "0.1.0", tss::theme::records };
    juce::ComboBox presets;
    juce::TextButton abButton { "A/B" };
};
