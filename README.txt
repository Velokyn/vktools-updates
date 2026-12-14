VK TOOLS 1.14.1

Install: drag VKTools.zxp into your ZXP installer (aescripts ZXP Installer / Anastasiy's), restart After Effects, then Window > Extensions > VK Tools.

First launch: VK Tools installs its own AI tools (private Python, Whisper, Demucs, FFmpeg) into
  Windows: %APPDATA%\VKTools      Mac: ~/Library/Application Support/VKTools
It's about 2 GB, so keep the panel open until the Tools tab says it's done. If it stops, press "Try again".

Discord picture: in the Discord Developer Portal open your app > Rich Presence > Art Assets, upload vk_logo.png and name it exactly vk_logo (it can take a few minutes to show up).
Discord name: rename your app in the Discord Developer Portal to "VK Tools" so it shows "Playing VK Tools". Keep the Discord desktop app open.

1.23.0
- New Safe zones page: 9:16, 4:5, 1:1, 16:9, your comp's shape, or a custom shape such as 6:19.
- Tools sorted into Layers, Timing, Effects, Comp, Align and Project. Expressions split in two, sounds have their own Settings tab.

1.14.1
- Fixed the After Effects side of the panel not loading at all (a reserved word in the Motion presets stopped the whole script). This is why the safe zone, Flow change and Motion tools did nothing. If it ever fails to load again, the panel now shows the reason.

1.14.0
- Safe zone guide fixed: it now shows a phone-app overlay (top tabs, follow, like, comment, save and share buttons, caption, nav bar) with the unsafe areas tinted red. Press it again to remove it.
- Flow graph: select just a layer (no keyframes) and Apply eases every keyframe on it. Select a property to ease only that one. Selected keyframes still work as before.
- Cleaner buttons: flat surfaces, no hover lift or glow, and tool buttons are tidy full-width rows.

1.13.0
- New look: calmer cards, cleaner headers with a short line under each title, scrolling tabs, tidier buttons.
- Flow graph rebuilt: Editor and Presets tabs, a live preview ball that moves with your easing, number boxes for each handle, Flip curve, and handles that no longer go off the edge of the graph.
- New Motion page: Expressions (wiggle, float, pendulum, breathing pulse, bounce after keys, delayed follow, loops, each with sliders), Text (type on, soft fade, pop in, rise in by letter, word or line, and a number counter) and Keys (easy ease, linear, hold, reverse, slower, faster).
- New Export page: reformat the comp to 9:16, 4:5, 1:1 or 16:9, send to Media Encoder or the Render Queue.
- Audio page now has tabs: Split, Silence (cut dead air out of talking clips) and Clean (noise reduction, rumble cut, loudness).
- Quick tools: new Align tab.
- Pin any tool to Home with its star. New daily goal and streak in Session > Goals.

1.12.0
- Headbop: the ear and the hair at the back of the neck now move with the head, so no more hard cut or scoop beside the jaw. Soft edge where the head meets the neck.
- Headbop: face tracking is more reliable (tries the plain photo and the cutout at several zooms, checks the chin sits below the mouth).
- Cutout: three cutout AIs vote on every pixel, and small gaps (dark neck, sleeves in shade) are closed. New Settings > Cutout quality (Best or Fast).

1.11.0
- Auto subtitles now has tabs: Make, Project, FFX and Smart.
- Project: pick any .aep with a text layer in it. VK Tools finds every text layer, you pick one, and every caption copies it (font, colours, effects, animation). Choose where captions go.
- FFX: add your glow (or any .ffx) and it goes on every caption while the subtitles are made. You can also add it to subtitles already in the comp.
- Fixed .aep styles: parented text, other comp sizes and broken expressions no longer stop the copy.

1.8.0
- Settings, flow graph, notes and the last page are remembered. Named flow presets you can delete. New sounds, animations, accent colours, notes, double-click slider reset.

1.7.1
- Bop hands too: hands now move with a soft bend instead of being cut out, so sleeves and shirts no longer tear.

1.7.0
- Search (Home, side bar, or the / key), click sounds, hidden scrollbar, tighter Home page. The Discord picture is now fixed.

1.6.0
- Cleaner panel: Beat sync, Quick tools, AI puppet, Session and Settings are split into tabs.

1.5.10
- Cutout: each hand gets a second zoomed-in pass, so blurry fingers are no longer chopped off.

1.5.9
- Headbop neck: collar, jacket and neck stay on the body; no more skin tab or square notches beside the jaw.
- Headbop settings (strength, hands, lean, style, shoulders) and beat markers are now actually used.

1.5.7
- Bop hands too: the whole hand (every finger) now moves as one solid piece from the elbow. No more stretched or left-behind fingers, no outline left where the hand was, and no wall or bush stuck to the fingers.
- Background only: fully offline. Sharper first fill, then (Best, the default) a second local AI pass (Stable Diffusion inpainting) that redraws the gap with real detail, with colour and film grain matched. First Best run downloads about 2 GB. Switch to Fast in Settings > Remove character.
- Headbop and Background only now keep your picture's own size (only pictures bigger than 4K get shrunk while working), and the headbop lands exactly where the character stood, lined up with the background.
