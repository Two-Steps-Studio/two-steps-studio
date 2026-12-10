#pragma once

namespace tss
{
    // The TSS footprints logo: grey base, lines in the plugin's accent.
    class Footprints : public juce::Component
    {
    public:
        explicit Footprints (juce::Colour accent, juce::Colour base = theme::footprintBase);

        void paint (juce::Graphics&) override;

    private:
        std::unique_ptr<juce::Drawable> drawable;
        JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (Footprints)
    };
}
