/*
BEGIN_JUCE_MODULE_DECLARATION

 ID:                 tss_audio_ui
 vendor:             Two Steps Studio
 version:            0.1.0
 name:               TSS audio plugin UI
 description:        Shared window frame, knobs and look for all TSS audio plugins
 license:            Proprietary
 minimumCppStandard: 17
 dependencies:       juce_gui_basics

END_JUCE_MODULE_DECLARATION
*/

#pragma once

#include <juce_gui_basics/juce_gui_basics.h>

#include "theme/TssTheme.h"
#include "theme/TssLookAndFeel.h"
#include "components/TssFootprints.h"
#include "components/TssKnob.h"
#include "components/TssPluginFrame.h"
