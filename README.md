# What charges you?

**[Open the page →](https://luxipux.github.io/advent-of-slop-13-energy-sources/)**

Day 13 of [Advent of AI Slop](https://advent-of-slop.quesma.com): **Energy sources**. *Where do you get your
energy from? Visualize it! With whom would you like to share it first?*

You are the glowing core in the middle. Everything that charges you, like family, friends or a good night's
sleep, sits on a ring around it and pours streams of light into it, as thick as it matters to you. Everything
that drains you, like meetings, the commute or doomscrolling, pulls light back out. The core shows how charged
you are: what charges you, as a share of everything on the ring.

- Rename, re-emoji and slide every source from 0 to 10, or flip it between charging and draining with `⇅`.
  Add your own, or pick from the ideas.
- The whole picture lives in the link: nothing is stored anywhere else. **Share my energy** sends it on (or
  copies the link). The page suggests sending it first to whoever is behind your biggest stream.
- Whoever opens the link sees your energy, with your name in the title, and can make their own.
- On a phone the picture sits above the editor.

## Sources

- Fonts: [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif) and
  [Inter Tight](https://fonts.google.com/specimen/Inter+Tight) from Google Fonts.
- Emoji are drawn with the visitor's own system emoji font.

No other libraries: plain TypeScript, two `<canvas>` layers and 2,600 particles.

## How it was made

Made with **Claude Opus 5.5** (`claude-opus-5-5`) as the agent in the Claude app, working in a cloud workspace
with a shell, git and a headless Chromium for screenshots.

It took three tries. Claude read only the title of the day and first built a river of the world's energy use
from 1800 to 2025, then a race of energy sources. I pointed out that the day's question is about *your*
energy, the people and things that recharge you, and picked this idea from three new ones. The particle
streams are carried over from the first two versions.

Tokens: about 8 million in total, most of them context read again on each step and about 170,000 written. This
is an estimate: the chat app does not show an exact count.
