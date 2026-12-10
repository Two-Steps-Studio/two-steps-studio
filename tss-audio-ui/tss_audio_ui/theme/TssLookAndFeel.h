#pragma once

namespace tss
{
    namespace fonts
    {
        juce::Font display (float height);                 // Titan One: plugin name only
        juce::Font text (float height, int weight = 500);  // Metropolis 500 / 600 / 700
    }

    // One LookAndFeel for every TSS plugin. The only thing a plugin chooses is its accent.
    class LookAndFeel : public juce::LookAndFeel_V4
    {
    public:
        explicit LookAndFeel (juce::Colour accent = theme::records);

        juce::Colour getAccent() const noexcept { return accent; }

        void drawRotarySlider (juce::Graphics&, int x, int y, int width, int height,
                               float sliderPos, float startAngle, float endAngle, juce::Slider&) override;

        void drawLinearSlider (juce::Graphics&, int x, int y, int width, int height,
                               float sliderPos, float minSliderPos, float maxSliderPos,
                               juce::Slider::SliderStyle, juce::Slider&) override;

        void drawButtonBackground (juce::Graphics&, juce::Button&, const juce::Colour& background,
                                   bool highlighted, bool down) override;

        void drawComboBox (juce::Graphics&, int width, int height, bool down,
                           int buttonX, int buttonY, int buttonW, int buttonH, juce::ComboBox&) override;

        juce::Font getTextButtonFont (juce::TextButton&, int buttonHeight) override;
        juce::Font getComboBoxFont (juce::ComboBox&) override;
        juce::Font getPopupMenuFont() override;
        juce::Font getLabelFont (juce::Label&) override;

    private:
        juce::Colour accent;
    };
}
