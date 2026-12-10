#include "PluginProcessor.h"

namespace
{
    juce::AudioProcessorValueTreeState::ParameterLayout createLayout()
    {
        using Attributes = juce::AudioParameterFloatAttributes;
        return {
            std::make_unique<juce::AudioParameterFloat> (juce::ParameterID { "gain", 1 }, "Gain",
                juce::NormalisableRange<float> (-24.0f, 24.0f, 0.1f), 0.0f, Attributes().withLabel ("dB")),
            std::make_unique<juce::AudioParameterFloat> (juce::ParameterID { "tone", 1 }, "Tone",
                juce::NormalisableRange<float> (0.0f, 100.0f, 1.0f), 50.0f, Attributes().withLabel ("%")),
            std::make_unique<juce::AudioParameterFloat> (juce::ParameterID { "mix", 1 }, "Mix",
                juce::NormalisableRange<float> (0.0f, 100.0f, 1.0f), 100.0f, Attributes().withLabel ("%")),
        };
    }

    class Editor : public juce::AudioProcessorEditor
    {
    public:
        explicit Editor (TssExampleProcessor& p) : AudioProcessorEditor (p)
        {
            addAndMakeVisible (view);
            for (auto [knob, id] : { std::pair { &view.gain, "gain" }, { &view.tone, "tone" }, { &view.mix, "mix" } })
            {
                attachments.add (std::make_unique<juce::AudioProcessorValueTreeState::SliderAttachment> (p.state, id, knob->getSlider()));
                knob->setDefaultValue (p.state.getParameter (id)->convertFrom0to1 (p.state.getParameter (id)->getDefaultValue()));
            }

            // 100 / 150 / 200% scale, same proportions.
            setResizable (true, true);
            setResizeLimits (tss::theme::baseWidth, tss::theme::baseHeight, tss::theme::baseWidth * 2, tss::theme::baseHeight * 2);
            getConstrainer()->setFixedAspectRatio ((double) tss::theme::baseWidth / tss::theme::baseHeight);
            setSize (tss::theme::baseWidth, tss::theme::baseHeight);
        }

        void resized() override
        {
            view.setTransform (juce::AffineTransform::scale ((float) getWidth() / tss::theme::baseWidth));
            view.setBounds (0, 0, tss::theme::baseWidth, tss::theme::baseHeight);
        }

    private:
        ExampleView view;
        juce::OwnedArray<juce::AudioProcessorValueTreeState::SliderAttachment> attachments;
    };
}

TssExampleProcessor::TssExampleProcessor()
    : AudioProcessor (BusesProperties().withInput ("Input", juce::AudioChannelSet::stereo())
                                       .withOutput ("Output", juce::AudioChannelSet::stereo())),
      state (*this, nullptr, "state", createLayout())
{
}

void TssExampleProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer&)
{
    // Example only: gain. Tone and mix are there to show the knob layout.
    buffer.applyGain (juce::Decibels::decibelsToGain (state.getRawParameterValue ("gain")->load()));
}

juce::AudioProcessorEditor* TssExampleProcessor::createEditor() { return new Editor (*this); }

void TssExampleProcessor::getStateInformation (juce::MemoryBlock& data)
{
    if (auto xml = state.copyState().createXml())
        copyXmlToBinary (*xml, data);
}

void TssExampleProcessor::setStateInformation (const void* data, int size)
{
    if (auto xml = getXmlFromBinary (data, size))
        state.replaceState (juce::ValueTree::fromXml (*xml));
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new TssExampleProcessor(); }
