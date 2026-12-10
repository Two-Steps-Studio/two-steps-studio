#pragma once

namespace tss
{
    // Knob with its name and value (with unit) under it. Same behaviour in every plugin:
    // double-click = default value, Shift + drag = fine, mouse wheel works.
    class Knob : public juce::Component
    {
    public:
        enum class Size { small = 48, medium = 64, large = 96 };

        Knob (const juce::String& name, Size size = Size::medium);

        juce::Slider& getSlider() noexcept { return slider; }

        // Sets the default for double-click; call after the slider has its range (or attachment).
        void setDefaultValue (double value);

        // Preferred size of the whole knob (dial + two lines of text) at 100% scale.
        juce::Rectangle<int> getPreferredSize() const;

        void resized() override;

    private:
        void updateValueText();

        int dialSize;
        juce::Slider slider;
        juce::Label nameLabel, valueLabel;

        JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (Knob)
    };
}
