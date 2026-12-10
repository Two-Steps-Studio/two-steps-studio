#pragma once

// Values from the TSS brand guideline and tss-website/src/app/globals.css (dark theme).
// Change them there first, then here.
namespace tss::theme
{
    // Core, dark theme (DAWs are dark).
    inline const juce::Colour background   { 0xff141416 };
    inline const juce::Colour panel        { 0xff1c1c1f };
    inline const juce::Colour control      { 0xff2a2a2e };
    inline const juce::Colour text         { 0xfff3f1ec };
    inline const juce::Colour textMuted    { 0xffa8a6a0 };
    inline const juce::Colour border       = text.withAlpha (0.10f);
    inline const juce::Colour footprintBase = textMuted;

    // Plugin accents: one per plugin, from the TSS palette only. Records is the default.
    inline const juce::Colour records { 0xffad83f8 };
    inline const juce::Colour studio  { 0xff1bbdbd };
    inline const juce::Colour dev     { 0xffffcb2f };
    inline const juce::Colour games   { 0xffdc3545 };
    inline const juce::Colour films   { 0xff3f9d4a };

    // Meters only.
    inline const juce::Colour meterOk    { 0xff6fdc8c };
    inline const juce::Colour meterWarn  { 0xffffd666 };
    inline const juce::Colour meterClip  { 0xfff87171 };

    // Sizes at 100% scale.
    constexpr int baseWidth = 800, baseHeight = 480;
    constexpr int headerHeight = 64, footerHeight = 32;
    constexpr float panelRadius = 20.0f, controlRadius = 12.0f;
    constexpr int gap = 16;
    constexpr float knobArcThickness = 3.0f;
}
