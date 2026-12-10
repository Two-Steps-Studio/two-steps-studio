namespace tss
{
    Footprints::Footprints (juce::Colour accent, juce::Colour base)
    {
        setInterceptsMouseClicks (false, false);

        // The SVG uses these two colours as placeholders (tss-footprints.svg).
        drawable = juce::Drawable::createFromImageData (TssAssets::tssfootprints_svg, TssAssets::tssfootprints_svgSize);
        jassert (drawable != nullptr);

        if (drawable != nullptr)
        {
            drawable->replaceColour (juce::Colour (0xffa9a9a9), base);
            drawable->replaceColour (juce::Colour (0xff3cd5d3), accent);
        }
    }

    void Footprints::paint (juce::Graphics& g)
    {
        if (drawable != nullptr)
            drawable->drawWithin (g, getLocalBounds().toFloat(), juce::RectanglePlacement::centred, 1.0f);
    }
}
