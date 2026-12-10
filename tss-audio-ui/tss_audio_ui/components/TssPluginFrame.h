#pragma once

namespace tss
{
    // The TSS plugin window: header (footprints + name, controls on the right), panel, footer.
    // Put the plugin's own controls inside getContentBounds() and getHeaderControlsBounds().
    class PluginFrame : public juce::Component
    {
    public:
        PluginFrame (const juce::String& pluginName, const juce::String& version, juce::Colour accent);

        // Optional strip of TSS style 2 art behind the name, darkened to 40% so text stays readable.
        void setHeaderArt (juce::Image art);

        juce::Rectangle<int> getContentBounds() const;
        juce::Rectangle<int> getHeaderControlsBounds() const;  // right side of the header: preset, A/B

        void paint (juce::Graphics&) override;
        void resized() override;

    private:
        juce::Rectangle<int> getHeaderBounds() const;
        juce::Rectangle<int> getFooterBounds() const;

        juce::String name, version;
        Footprints footprints;
        juce::Image headerArt;

        JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (PluginFrame)
    };
}
