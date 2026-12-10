namespace tss
{
    Knob::Knob (const juce::String& name, Size size) : dialSize ((int) size)
    {
        slider.setSliderStyle (juce::Slider::RotaryHorizontalVerticalDrag);
        slider.setTextBoxStyle (juce::Slider::NoTextBox, false, 0, 0);
        slider.setTitle (name);
        slider.setScrollWheelEnabled (true);
        // Shift switches to velocity mode with low sensitivity = fine adjustment.
        slider.setVelocityModeParameters (0.2, 1, 0.0, true, juce::ModifierKeys::shiftModifier);
        slider.onValueChange = [this] { updateValueText(); };
        addAndMakeVisible (slider);

        nameLabel.setText (name, juce::dontSendNotification);
        nameLabel.setFont (fonts::text (13.0f, 600));
        nameLabel.setJustificationType (juce::Justification::centred);
        nameLabel.setInterceptsMouseClicks (false, false);
        addAndMakeVisible (nameLabel);

        valueLabel.setFont (fonts::text (12.0f));
        valueLabel.setColour (juce::Label::textColourId, theme::textMuted);
        valueLabel.setJustificationType (juce::Justification::centred);
        valueLabel.setInterceptsMouseClicks (false, false);
        addAndMakeVisible (valueLabel);

        updateValueText();
    }

    void Knob::setDefaultValue (double value)
    {
        slider.setDoubleClickReturnValue (true, value);
    }

    juce::Rectangle<int> Knob::getPreferredSize() const
    {
        return { juce::jmax (dialSize, 80), dialSize + 40 };
    }

    void Knob::resized()
    {
        auto area = getLocalBounds();
        valueLabel.setBounds (area.removeFromBottom (16));
        nameLabel.setBounds (area.removeFromBottom (18));
        slider.setBounds (area.withSizeKeepingCentre (juce::jmin (area.getWidth(), area.getHeight()), area.getHeight()));
    }

    void Knob::updateValueText()
    {
        // Slider::getTextFromValue uses the parameter's own formatting (and unit) when it has an attachment.
        valueLabel.setText (slider.getTextFromValue (slider.getValue()), juce::dontSendNotification);
    }
}
