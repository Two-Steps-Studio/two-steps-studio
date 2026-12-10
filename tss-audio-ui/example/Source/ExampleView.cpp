#include "ExampleView.h"

ExampleView::ExampleView()
{
    setLookAndFeel (&lookAndFeel);
    addAndMakeVisible (frame);

    presets.addItemList ({ "Default", "Warm", "Bright" }, 1);
    presets.setSelectedId (1, juce::dontSendNotification);
    frame.addAndMakeVisible (presets);
    frame.addAndMakeVisible (abButton);

    for (auto* knob : { &gain, &tone, &mix })
        frame.addAndMakeVisible (*knob);

    setSize (tss::theme::baseWidth, tss::theme::baseHeight);
}

void ExampleView::resized()
{
    frame.setBounds (getLocalBounds());

    auto header = frame.getHeaderControlsBounds();
    abButton.setBounds (header.removeFromRight (56));
    header.removeFromRight (8);
    presets.setBounds (header);

    auto content = frame.getContentBounds().reduced (tss::theme::gap * 2);
    juce::FlexBox row;
    row.justifyContent = juce::FlexBox::JustifyContent::spaceAround;
    row.alignItems = juce::FlexBox::AlignItems::center;
    for (auto* knob : { &gain, &tone, &mix })
    {
        const auto size = knob->getPreferredSize();
        row.items.add (juce::FlexItem (*knob).withWidth ((float) size.getWidth()).withHeight ((float) size.getHeight()));
    }
    row.performLayout (content);
}
