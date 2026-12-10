namespace tss
{
    namespace
    {
        juce::Typeface::Ptr load (const char* data, int size)
        {
            return juce::Typeface::createSystemTypefaceFor (data, (size_t) size);
        }

        juce::Typeface::Ptr typefaceFor (int weight)
        {
            static const auto medium   = load (TssAssets::Metropolis500_otf, TssAssets::Metropolis500_otfSize);
            static const auto semiBold = load (TssAssets::Metropolis600_otf, TssAssets::Metropolis600_otfSize);
            static const auto bold     = load (TssAssets::Metropolis700_otf, TssAssets::Metropolis700_otfSize);
            return weight >= 700 ? bold : weight >= 600 ? semiBold : medium;
        }
    }

    juce::Font fonts::display (float height)
    {
        static const auto titan = load (TssAssets::TitanOneRegular_ttf, TssAssets::TitanOneRegular_ttfSize);
        return juce::Font (juce::FontOptions (titan).withHeight (height));
    }

    juce::Font fonts::text (float height, int weight)
    {
        return juce::Font (juce::FontOptions (typefaceFor (weight)).withHeight (height));
    }

    LookAndFeel::LookAndFeel (juce::Colour accentColour) : accent (accentColour)
    {
        setDefaultSansSerifTypeface (typefaceFor (500));

        using namespace theme;
        setColour (juce::ResizableWindow::backgroundColourId, background);
        setColour (juce::Label::textColourId, text);
        setColour (juce::Slider::rotarySliderFillColourId, accent);
        setColour (juce::Slider::rotarySliderOutlineColourId, control);
        setColour (juce::Slider::thumbColourId, text);
        setColour (juce::Slider::trackColourId, accent);
        setColour (juce::Slider::backgroundColourId, control);
        setColour (juce::Slider::textBoxTextColourId, text);
        setColour (juce::Slider::textBoxOutlineColourId, juce::Colours::transparentBlack);
        setColour (juce::TextButton::buttonColourId, juce::Colours::transparentBlack);
        setColour (juce::TextButton::buttonOnColourId, accent);
        setColour (juce::TextButton::textColourOffId, text);
        setColour (juce::TextButton::textColourOnId, background);
        setColour (juce::ToggleButton::textColourId, text);
        setColour (juce::ToggleButton::tickColourId, accent);
        setColour (juce::ToggleButton::tickDisabledColourId, textMuted);
        setColour (juce::ComboBox::backgroundColourId, control);
        setColour (juce::ComboBox::textColourId, text);
        setColour (juce::ComboBox::outlineColourId, border);
        setColour (juce::ComboBox::arrowColourId, textMuted);
        setColour (juce::ComboBox::focusedOutlineColourId, accent);
        setColour (juce::PopupMenu::backgroundColourId, panel);
        setColour (juce::PopupMenu::textColourId, text);
        setColour (juce::PopupMenu::highlightedBackgroundColourId, control);
        setColour (juce::PopupMenu::highlightedTextColourId, text);
    }

    void LookAndFeel::drawRotarySlider (juce::Graphics& g, int x, int y, int width, int height,
                                        float sliderPos, float startAngle, float endAngle, juce::Slider& slider)
    {
        const auto bounds = juce::Rectangle<int> (x, y, width, height).toFloat().reduced (theme::knobArcThickness);
        const auto size = juce::jmin (bounds.getWidth(), bounds.getHeight());
        const auto centre = bounds.getCentre();
        const auto arcRadius = size * 0.5f - theme::knobArcThickness * 0.5f;
        const auto bodyRadius = arcRadius - theme::knobArcThickness * 2.0f;
        const auto angle = startAngle + sliderPos * (endAngle - startAngle);
        const auto alpha = slider.isEnabled() ? 1.0f : 0.4f;
        const juce::PathStrokeType arcStroke (theme::knobArcThickness, juce::PathStrokeType::curved,
                                              juce::PathStrokeType::rounded);

        juce::Path track;
        track.addCentredArc (centre.x, centre.y, arcRadius, arcRadius, 0.0f, startAngle, endAngle, true);
        g.setColour (theme::control.withMultipliedAlpha (alpha));
        g.strokePath (track, arcStroke);

        juce::Path value;
        value.addCentredArc (centre.x, centre.y, arcRadius, arcRadius, 0.0f, startAngle, angle, true);
        g.setColour (accent.withMultipliedAlpha (alpha));
        g.strokePath (value, arcStroke);

        g.setColour (theme::control.withMultipliedAlpha (alpha));
        g.fillEllipse (juce::Rectangle<float> (bodyRadius * 2.0f, bodyRadius * 2.0f).withCentre (centre));

        const auto tip = centre.getPointOnCircumference (bodyRadius * 0.8f, angle);
        const auto base = centre.getPointOnCircumference (bodyRadius * 0.35f, angle);
        g.setColour (theme::text.withMultipliedAlpha (alpha));
        g.drawLine ({ base, tip }, juce::jmax (2.0f, size * 0.04f));

        if (slider.hasKeyboardFocus (true))
        {
            g.setColour (accent);
            g.drawEllipse (juce::Rectangle<float> (size, size).withCentre (centre), 2.0f);
        }
    }

    void LookAndFeel::drawLinearSlider (juce::Graphics& g, int x, int y, int width, int height,
                                        float sliderPos, float minSliderPos, float maxSliderPos,
                                        juce::Slider::SliderStyle style, juce::Slider& slider)
    {
        if (style != juce::Slider::LinearHorizontal && style != juce::Slider::LinearVertical)
        {
            LookAndFeel_V4::drawLinearSlider (g, x, y, width, height, sliderPos, minSliderPos, maxSliderPos, style, slider);
            return;
        }

        const auto horizontal = style == juce::Slider::LinearHorizontal;
        const auto bounds = juce::Rectangle<int> (x, y, width, height).toFloat();
        const auto thickness = 4.0f;
        const auto trackBounds = horizontal ? bounds.withSizeKeepingCentre (bounds.getWidth(), thickness)
                                            : bounds.withSizeKeepingCentre (thickness, bounds.getHeight());

        g.setColour (theme::control);
        g.fillRoundedRectangle (trackBounds, thickness * 0.5f);

        const auto filled = horizontal ? trackBounds.withRight (sliderPos)
                                       : trackBounds.withTop (sliderPos);
        g.setColour (accent.withMultipliedAlpha (slider.isEnabled() ? 1.0f : 0.4f));
        g.fillRoundedRectangle (filled, thickness * 0.5f);

        const auto thumb = horizontal ? juce::Point<float> (sliderPos, bounds.getCentreY())
                                      : juce::Point<float> (bounds.getCentreX(), sliderPos);
        g.setColour (theme::text);
        g.fillEllipse (juce::Rectangle<float> (14.0f, 14.0f).withCentre (thumb));
    }

    void LookAndFeel::drawButtonBackground (juce::Graphics& g, juce::Button& button, const juce::Colour&,
                                            bool highlighted, bool down)
    {
        // Primary = filled with the accent (toggled on), secondary = transparent with a border. No third style.
        const auto bounds = button.getLocalBounds().toFloat().reduced (0.5f);
        const auto primary = button.getToggleState();

        g.setColour (primary ? accent : theme::control.withAlpha (highlighted || down ? 1.0f : 0.0f));
        g.fillRoundedRectangle (bounds, theme::controlRadius);

        g.setColour (button.hasKeyboardFocus (true) ? accent : theme::border);
        g.drawRoundedRectangle (bounds, theme::controlRadius, button.hasKeyboardFocus (true) ? 2.0f : 1.0f);
    }

    void LookAndFeel::drawComboBox (juce::Graphics& g, int width, int height, bool,
                                    int, int, int, int, juce::ComboBox& box)
    {
        const auto bounds = juce::Rectangle<int> (width, height).toFloat().reduced (0.5f);
        g.setColour (box.findColour (juce::ComboBox::backgroundColourId));
        g.fillRoundedRectangle (bounds, theme::controlRadius);
        g.setColour (box.hasKeyboardFocus (true) ? accent : theme::border);
        g.drawRoundedRectangle (bounds, theme::controlRadius, box.hasKeyboardFocus (true) ? 2.0f : 1.0f);

        juce::Path arrow;
        const auto cx = (float) width - 18.0f, cy = (float) height * 0.5f;
        arrow.startNewSubPath (cx - 4.0f, cy - 2.0f);
        arrow.lineTo (cx, cy + 2.0f);
        arrow.lineTo (cx + 4.0f, cy - 2.0f);
        g.setColour (theme::textMuted);
        g.strokePath (arrow, juce::PathStrokeType (1.5f, juce::PathStrokeType::curved, juce::PathStrokeType::rounded));
    }

    juce::Font LookAndFeel::getTextButtonFont (juce::TextButton&, int) { return fonts::text (14.0f, 600); }
    juce::Font LookAndFeel::getComboBoxFont (juce::ComboBox&)          { return fonts::text (14.0f); }
    juce::Font LookAndFeel::getPopupMenuFont()                          { return fonts::text (14.0f); }
    juce::Font LookAndFeel::getLabelFont (juce::Label& label)           { return label.getFont(); }
}
