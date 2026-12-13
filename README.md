# The River of Watts

**[Open the page →](https://luxipux.github.io/advent-of-slop-13-energy-sources/)**

Day 13 of [Advent of AI Slop](https://advent-of-slop.quesma.com): **Energy sources**.

All the energy the world used from 1800 to 2025, drawn as a river of light. Its width is the power burned
that year, in terawatts. Each grain of light is coloured by its source: wood and dung, coal, oil, gas, nuclear,
hydro, wind, solar, biofuels and other renewables. In 1800 it is a thin trickle of firewood. By 2025 it is a
20-terawatt torrent of coal, oil and gas, with a gold streak of solar at the edge.

- The page opens with the river flowing from 1800 to 2025, marking moments as it goes (the first oil well,
  Edison's coal-fired station, the first grid-connected nuclear plant, the oil crisis, the 2020 dip).
- Hover over the river or drag along it to read any year: total power, the same power as 100-watt bulbs, and
  each source's share. On a phone the river flows down the screen.
- Tap a source in the legend to light up its lane alone. `↺ Replay` runs the opening again.
- The arrow keys step through the years (hold Shift to step ten years at a time). `?year=1950` opens on a year,
  and `?iso=solar` lights up one source.

## Sources

- [Our World in Data: global primary energy consumption by source](https://ourworldindata.org/grapher/global-energy-substitution),
  world totals from 1800 to 2025, based on:
  - Vaclav Smil, *Energy Transitions: Global and National Perspectives* (2017), for the years before 1965.
  - [Energy Institute, Statistical Review of World Energy](https://www.energyinst.org/statistical-review) (2025),
    from 1965.
  - Nuclear and renewable electricity are counted with the *substitution method*: the energy in the fossil fuel
    it would take to make the same electricity. Before 1965 the data has one point every ten years, and the page
    draws smooth curves between them.
- Fonts: [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif) and
  [Inter Tight](https://fonts.google.com/specimen/Inter+Tight) from Google Fonts.

No other libraries: the river is plain TypeScript on two `<canvas>` layers, with about 2,000 to 9,000 particles
depending on screen size.

## How it was made

Made with **Claude Opus 5.5** (`claude-opus-5-5`) as the agent in the Claude app, working in a cloud workspace
with a shell, git and a headless Chromium to take screenshots. Claude set up the repository, picked the idea
with me (the river was idea 2 of 6), fetched the data, wrote the code and pushed it.

Tokens: about 2.5 million in total, most of them context read again on each step and about 60,000 written. This
is an estimate: the chat app does not show an exact count.
