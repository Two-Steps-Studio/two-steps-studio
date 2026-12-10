#include "ExampleView.h"

int main (int argc, char* argv[])
{
    juce::ScopedJuceInitialiser_GUI gui;
    const auto out = juce::File::getCurrentWorkingDirectory().getChildFile (argc > 1 ? argv[1] : "tss-example.png");
    const auto scale = argc > 2 ? juce::String (argv[2]).getFloatValue() : 2.0f;

    ExampleView view;
    view.gain.getSlider().setRange (-24.0, 24.0, 0.1);
    view.gain.getSlider().setTextValueSuffix (" dB");
    view.gain.getSlider().setValue (-6.0, juce::sendNotificationSync);
    view.tone.getSlider().setRange (0.0, 100.0, 1.0);
    view.tone.getSlider().setTextValueSuffix (" %");
    view.tone.getSlider().setValue (35.0, juce::sendNotificationSync);
    view.mix.getSlider().setRange (0.0, 100.0, 1.0);
    view.mix.getSlider().setTextValueSuffix (" %");
    view.mix.getSlider().setValue (80.0, juce::sendNotificationSync);

    const auto image = view.createComponentSnapshot (view.getLocalBounds(), true, scale);
    out.deleteFile();
    juce::FileOutputStream stream (out);
    return juce::PNGImageFormat().writeImageToStream (image, stream) ? 0 : 1;
}
