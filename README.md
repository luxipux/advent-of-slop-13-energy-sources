# The Energy Race

**[Open the page →](https://luxipux.github.io/advent-of-slop-13-energy-sources/)**

Day 13 of [Advent of AI Slop](https://advent-of-slop.quesma.com): **Energy sources**.

Every source of the world's energy as a jet of light, racing from 1800 to 2025. Each jet is as tall as the
terawatts that source gave the world that year, and the jets sort themselves by size as they go. The axis keeps
zooming out as the world burns more: 0.6 TW in 1800, 20 TW in 2025.

- The race plays by itself in about a minute. It slows down and throws sparks at each overtake found in the
  data: coal passes wood and dung (1902), oil passes coal (1964), nuclear passes hydro (1977), solar passes wind
  (2025). Newcomers enter with their own burst, and captions mark moments from history: the first commercial oil
  well, Edison's power station, the first grid-connected nuclear plant, the oil crisis, the pandemic year.
- The strip at the bottom is the whole 225 years as one small river of colour. Drag along it to jump to any
  year. `▶`/`❚❚` plays and pauses.
- **Linear / Log** switches the scale. The log scale shows the small sources too, and solar's climb over the
  last twenty years.
- On a phone the jets run across the screen, one row per source.
- Keys: space to play or pause, arrows to step a year (Shift for ten), `L` for the scale.
  `?year=1964` opens paused on a year, and `?scale=log` opens on the log scale.

## Sources

- [Our World in Data: global primary energy consumption by source](https://ourworldindata.org/grapher/global-energy-substitution),
  world totals from 1800 to 2025, based on:
  - Vaclav Smil, *Energy Transitions: Global and National Perspectives* (2017), for the years before 1965.
  - [Energy Institute, Statistical Review of World Energy](https://www.energyinst.org/statistical-review) (2025),
    from 1965.
  - Nuclear and renewable electricity are counted with the *substitution method*: the energy in the fossil fuel
    it would take to make the same electricity. Before 1965 the data has one point every ten years. The page
    draws smooth curves between them, so the years of overtakes before 1965 are approximate.
- Fonts: [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif) and
  [Inter Tight](https://fonts.google.com/specimen/Inter+Tight) from Google Fonts.

No other libraries: plain TypeScript on three `<canvas>` layers, with 1,600 to 5,000 particles depending on
screen size.

## How it was made

Made with **Claude Opus 5.5** (`claude-opus-5-5`) as the agent in the Claude app, working in a cloud workspace
with a shell, git and a headless Chromium for screenshots. Claude set up the repository, offered six ideas, and
built the second one, a river of light. I found the river too zoomed out to be exciting, so Claude rebuilt it
as this race. Claude found the overtakes in the data, wrote the code and pushed it.

Tokens: about 5 million in total, most of them context read again on each step and about 110,000 written. This
is an estimate: the chat app does not show an exact count.
