namespace tss
{
    PluginFrame::PluginFrame (const juce::String& pluginName, const juce::String& pluginVersion, juce::Colour accent)
        : name (pluginName), version (pluginVersion), footprints (accent)
    {
        addAndMakeVisible (footprints);
    }

    void PluginFrame::setHeaderArt (juce::Image art)
    {
        headerArt = std::move (art);
        repaint();
    }

    juce::Rectangle<int> PluginFrame::getHeaderBounds() const
    {
        return getLocalBounds().removeFromTop (theme::headerHeight);
    }

    juce::Rectangle<int> PluginFrame::getFooterBounds() const
    {
        return getLocalBounds().removeFromBottom (theme::footerHeight);
    }

    juce::Rectangle<int> PluginFrame::getContentBounds() const
    {
        return getLocalBounds().withTrimmedTop (theme::headerHeight).withTrimmedBottom (theme::footerHeight)
                               .reduced (theme::gap, 0);
    }

    juce::Rectangle<int> PluginFrame::getHeaderControlsBounds() const
    {
        return getHeaderBounds().reduced (theme::gap, 14).removeFromRight (260);
    }

    void PluginFrame::paint (juce::Graphics& g)
    {
        g.fillAll (theme::background);

        const auto header = getHeaderBounds();
        if (headerArt.isValid())
        {
            g.drawImage (headerArt, header.toFloat(), juce::RectanglePlacement::fillDestination);
            g.setColour (theme::background.withAlpha (0.6f));
            g.fillRect (header);
        }

        auto nameArea = header.reduced (theme::gap, 0).withTrimmedLeft (footprints.getRight() - theme::gap + 12);
        g.setColour (theme::text);
        g.setFont (fonts::display (28.0f));
        g.drawText (name, nameArea, juce::Justification::centredLeft, true);

        const auto panel = getContentBounds().toFloat();
        g.setColour (theme::panel);
        g.fillRoundedRectangle (panel, theme::panelRadius);
        g.setColour (theme::border);
        g.drawRoundedRectangle (panel.reduced (0.5f), theme::panelRadius, 1.0f);

        auto footer = getFooterBounds().reduced (theme::gap, 0);
        g.setColour (theme::textMuted);
        g.setFont (fonts::text (12.0f));
        g.drawText ("v" + version, footer, juce::Justification::centredLeft);
        g.drawText ("by Two Steps Studio", footer, juce::Justification::centredRight);
    }

    void PluginFrame::resized()
    {
        footprints.setBounds (getHeaderBounds().reduced (theme::gap, 12).removeFromLeft (48));
    }
}
