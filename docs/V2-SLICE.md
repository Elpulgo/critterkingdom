# The v2 slice: is 3D worth porting the rest?

The slice is the checkpoint of [v2](../v2/README.md), the rebuild of Critter Kingdom
in 3D for the browser: the village in 3D, one critter to play, walking, collision, a
conversation and one quest. Its look and its frame rate on a real tablet were to decide
whether the rest of the game is ported.

**The decision is "go", and it was made before anything here was measured.** The rest of
v1 has been ported since (#145), all but the sound (#143). But v2 has not been deployed,
measured on the tablet or played by children. The tables below are still empty for the
person who does that. Delete this paragraph once they are filled in.

## What is left to do

A human has to do all of this. Issue #132 stays open until every box is ticked, also
after the code of the slice is merged. The measurements still matter after the "go": they
show whether v2 keeps to its budgets now that the rest of the game is in it.

This is not the check that lets v2 replace v1. For that, a human plays both games from
start to end with [the parity checklist](V2-PARITY.md#what-a-human-still-does).

- [ ] Deploy v2 beside v1, as
      [Preview build](../v2/README.md#preview-build) describes
- [ ] Fill in [the tablet](#the-tablet)
- [ ] [Measure](#how-to-measure) v2 and v1 on it, and fill in [the numbers](#the-numbers)
- [ ] [Playtest](#playtest) with children of 5 to 9 years
- [ ] [Compare v2 with v1](#side-by-side-with-v1), side by side on the same tablet
- [x] Write down [the decision](#the-decision)
- [x] After a "go": freeze v1 for new features

## The two links

Add these to the address of the deployed v2, which ends in `/v2/`:

| Link                                          | What it is for                                             |
| --------------------------------------------- | ---------------------------------------------------------- |
| `?map=village&title=0&preset=little-explorer` | Walking, collision, talking and the frame rate             |
| `?map=meadow&title=0&preset=little-explorer`  | The quest, [Fix the Bridge][bridge], from beginning to end |

- **`&title=0` skips the [title](../v2/README.md#the-title)**, so that the game starts the
  same way every time. It plays the slot that was played last, or a new game as the fox
  when nothing was played.
- **`&preset=little-explorer` answers the question who is playing**, which the game asks in
  a new game. It also turns on the arrow that leads to the goal of a quest.
- **Add `&debug` when measuring**, for example
  `?map=village&title=0&preset=little-explorer&debug`. It shows the overlay with the
  numbers. Leave it out for the playtest.
- **Do not use the plain address.** It shows the title first, and without `?map=` the game
  opens the saved map, so what you get depends on what was played before, in v1 too.
- **`?map=` only chooses the map.** The quests and what is in the backpack come from the
  save, or from v1's save when v2 has none yet, so a quest that was finished before is not
  offered again. Use a new private tab for a new game, as the [playtest](#playtest) does.
- The texts are in Swedish, unless English was chosen on the settings screen, or in v1 on
  the same address. Add `&lang=en` or `&lang=sv` to be sure of the language.

Each link starts with one button, "Spela!" or "Play!", which can be pressed once
everything is loaded. Until then a bar under it shows the progress.

**The quest to test is on the meadow because all of it is on that one map.** The village
has quests too. [Berry Pie, The Missing Hat and Slimes in the Berry Patch][across] can be
finished by walking to the meadow and back, and the guide arrow shows the way there and
back. [Scared Little Mouse][mouse] needs the night and a companion. The last
one, [The Sleepy Tree][tree], needs all four bosses.

[bridge]: ../v2/README.md#playing-fix-the-bridge
[across]: ../v2/README.md#playing-across-maps
[mouse]: ../v2/README.md#playing-scared-little-mouse
[tree]: ../v2/README.md#playing-the-sleepy-tree

## The tablet

Use the oldest iPad with a screen of 2048 by 1536 pixels that the children actually play
on. A newer one would hide the problems that they would have.

| What                          | Fill in |
| ----------------------------- | ------- |
| Exact model                   |         |
| iPadOS version                |         |
| Date of the measurements      |         |
| Commit that v2 was built from |         |
| Commit that v1 was built from |         |

## How to measure

Measure both games on that tablet, in Safari and on the same network. Turn off Low Power
Mode, which lowers the frame rate, and close the other tabs.

Measure the start and the download first, because they need a browser that has seen
neither game.

### Start and download

**Use the real host.** Load times from `npm run preview` say nothing, because those files
come from a computer in the same room. The frame rate can be read that way.

**Clearing the site's data deletes the saves of both games on this tablet.** Ask the
children first.

**Only a first visit counts.** On the first visit, as soon as the button can be pressed,
v2's own service worker starts to [store the whole build][offline] on the tablet. Every
later visit starts from those copies, so its times say nothing about the network. That is
why step 1 comes before every measurement. It does not matter which of the two games you
open first, because v1's service worker ignores `v2/`.

[offline]: ../v2/README.md#installing-and-offline-play

1. Close every tab with either game. Then delete the site's data in the iPad's settings:
   Safari > Advanced > Website Data, search for the site's domain, swipe left on it and
   delete. Newer versions of iPadOS have Safari under Apps.
2. Open `?map=village&title=0&preset=little-explorer&debug` in v2, wait until the button
   can be pressed, and press it. The overlay now shows:
   - `Start`: `ready` is the time from opening the page until the button could be
     pressed. `first frame` is the time from the press until the village was drawn.
     Neither includes the time you took to press. They
     [mean something else with the title](#the-start-times-with-the-title).
   - `Download`: the size of all files so far, compressed as they were sent, and how many
     there are. It grows while the maps next to the village, and the files of all the other
     maps for the guide arrow, load in the background. Stand
     still until it stops, and write that number down. It does not count what the service
     worker downloads to store the build.
3. Do steps 1 and 2 three times and write down the middle value of each number.
4. Do step 1 again, and open v1 with `?title=0&preset=explorer`. This skips the title
   screen and the age question, so v1 goes straight to its village as well. v1 does not
   show its start times, so film the screen, for example with a phone, and read them from
   the film: from opening the page until the play button shows, and from the press until
   the village shows. Do this three times too, with step 1 before each.
5. For v1's download, connect [Web Inspector](#memory) after v1 has started, and run this
   in its console. It adds up the same sizes as v2's `Download`, in kB:

   ```js
   ["navigation", "resource"]
     .flatMap((type) => performance.getEntriesByType(type))
     .reduce((sum, { encodedBodySize }) => sum + encodedBodySize, 0) / 1000;
   ```

v1 downloads the whole game before it starts. v2 starts with only the map you are on, then
loads the ones next to it and the bare files of the others, and meanwhile its service
worker downloads the whole build, which `Download` leaves out. Remember that when you
compare the two sizes.

#### The start times with the title

The numbers here are measured with `&title=0`. Without it the overlay shows the same two
names, but they measure other things:

- **`ready`** is the time from opening the page until the title shows. By then the village
  and all the playable critters are loaded for the picture behind the title, but not yet
  the game that is played.
- **`first frame`** is the time from choosing a game on the title until its first frame is
  drawn. It includes reading the save and loading the map, which with `&title=0` are part
  of `ready`.

So never compare a time with the title to one without it. To know how long a child waits,
measure with the title too, and write that under [the decision](#the-decision).

### Frame rate

Read `FPS` in the overlay, without Web Inspector connected. It is an average over half a
second, so it may move by one or so when the game runs steadily. Watch it for a minute,
and write down what it shows most of the time and the lowest you saw.

First open v2 once, choose a game, and wait until its service worker has stored the build,
so that the download does not disturb the reading. The first check of
[the installed app](../v2/README.md#still-to-check-by-hand) says how to tell.

- **Walking:** open `?map=village&title=0&preset=little-explorer&demo=walk&debug`. The
  critter walks a loop by itself.
- **Talking:** open `?map=village&title=0&preset=little-explorer&debug`, without
  `demo=walk`, because that turns the controls off. Tap Mayor Owl, a little to the left of
  and below where the critter starts. Watch `FPS` while the camera moves to the mayor,
  while the text types out, and while the box waits for a tap.
- **The Glow Cave:** open `?map=glow_cave&title=0&preset=little-explorer&debug`. It is dark,
  and has four point lights instead of the sun. Walk through all five rooms: up to the first
  one, right to the room with the block, down through the door there, and right to the last
  one. The door opens when you push the block two cells to the right, onto the switch. The
  first room above the start and the one below the block lock until you defeat their
  enemies. Watch `Frame time` as well as `FPS`, also while the block slides. Measure this in
  v2 only, because v1 has no link that opens the cave in the browser.
- **v1:** only a debug build shows its frame rate. Run `make serve TAGS=debug` and
  [open it on the tablet](../README.md#playing-on-a-tablet-during-development), with
  `?title=0&preset=explorer` as above. Walk around the same part of the village and talk
  to Mayor Owl. `fps` is on the overlay's first line.

If v2 does not reach 60 FPS, also try `&dpr=1`, which draws fewer pixels, and write the
result under [the decision](#the-decision). It tells whether the number of pixels is what
costs the time.

### Memory

Measure both games with Safari's Web Inspector, which needs a Mac. Do not compare v2 with
the figure of about 300 MB in v1's README: that is `sys`, the memory that Go has taken
from the browser, and not the memory of the whole page. The `JS heap` line in v2's overlay
does not help either. It is only a part of the memory, and Safari does not tell it, so it
says `n/a` there.

1. On the iPad, turn on Web Inspector in Safari's settings, under Advanced. On the Mac,
   turn on "Show features for web developers" in Safari's settings, under Advanced.
2. Connect the iPad with a cable and open the game on the iPad: v2 with
   `?map=village&title=0&preset=little-explorer`, v1 with `?title=0&preset=explorer`, both
   from the real host.
3. On the Mac, choose the iPad and then the page in Safari's Develop menu.
4. In the Timelines tab, record the Memory timeline only. Walk around the village for a
   minute, talk to Mayor Owl, and stand still for a moment.
5. Write down the total at the end and the highest total.

We do not know whether this total includes everything that a game keeps on the GPU. So use
it to compare the two games, not as an exact figure.

### The other budgets

- **Draw calls:** `Draw calls` in v2's overlay, while walking. The first reading is higher
  than the rest, because it includes drawing the shadows.
- **Textures:** the overlay's `Textures` is only how many there are. The
  [README](../v2/README.md#performance-budget) says how to work out their memory.
- **JavaScript:** run `npm run size` in `v2/`.
- **Pixel ratio:** this is a setting, not a reading. Write down the one that the frame rate
  was measured with: 1.5, unless you used `?dpr=` or chose another one on the settings
  screen.

v1 has no figure for these four, so leave its cells empty.

## The numbers

The budgets are those of v2's [README](../v2/README.md#performance-budget).

| What                  | Budget                         | v2 measured | v1 measured  |
| --------------------- | ------------------------------ | ----------- | ------------ |
| Frame rate, walking   | 60 FPS                         |             |              |
| Frame rate, talking   | 60 FPS                         |             |              |
| Frame rate, Glow Cave | 60 FPS                         |             | Not measured |
| Frame time, Glow Cave | 16.7 ms, which is 60 FPS       |             | Not measured |
| Draw calls per frame  | At most 100                    |             |              |
| Texture memory        | At most 64 MB                  |             |              |
| JavaScript            | At most 250 000 bytes, gzipped |             |              |
| Pixel ratio           | 1.5                            |             |              |

These have no budget yet, only something of v1's to compare with:

| What                             | v1's reference point                                                               | v2 measured | v1 measured |
| -------------------------------- | ---------------------------------------------------------------------------------- | ----------- | ----------- |
| Opening the page to button ready | v1's own time on the same tablet                                                   |             |             |
| Press to first frame             | v1's own time on the same tablet                                                   |             |             |
| Download size                    | At most 15 MB gzipped, v1's limit for its whole bundle                             |             |             |
| Memory                           | About 300 MB, v1's limit for `sys`, which is [not the memory of the page](#memory) |             |             |

## Playtest

Let children of 5 to 9 years play both links, without `&debug`: first the village, then
the meadow. Watch, and do not explain. The links skip the title, so this does not test how
children make a new critter.

**Open each link in a new private tab, and close the one before it.** Then every child
starts a new game. Otherwise the game goes on from the save, and the Beaver does not offer
the quest to a child when it is done already, or when two side quests from the village are
still active.

**A child who gets stuck on a quest from the village may not have failed to understand
it.** Most of those quests [lead to other maps](#the-two-links). The arrow shows the way to
the meadow for Berry Pie and The Missing Hat, but Scared Little Mouse and The Sleepy Tree
have no arrow at first. Say so, and open the meadow.

**Start each child from nothing.** The game saves the quests, so after one child has
finished Fix the Bridge it is done for the next one too. Close both games and delete the
site's data between two children, as for [the start and the download](#start-and-download).
That deletes the saves of v1 on the tablet as well.

Write down ages, not names.

| Age | Date | Has played v1 before? |
| --- | ---- | --------------------- |
|     |      |                       |
|     |      |                       |
|     |      |                       |

| What                                             | Understood | Not understood |
| ------------------------------------------------ | ---------- | -------------- |
| Pressing the button to start                     |            |                |
| Walking by tapping the ground                    |            |                |
| What is in the way, and how to get around it     |            |                |
| Starting a conversation with a villager          |            |                |
| Getting through the conversation, and the choice |            |                |
| Accepting the quest, and what to look for        |            |                |
| The quest tracker and the arrow                  |            |                |
| Picking up the planks                            |            |                |
| Bringing them to the Beaver                      |            |                |
| The celebration                                  |            |                |

Anything else they said or did:

## Side by side with v1

Open both games on the same tablet, in the village, and look at one after the other. v2 has
no sound yet (#143), and its backpack is without v1's pages for quests and hats: the hats
are among the items. Leave those out of the comparison.

| What                                               | v1  | v2  | Which is better, and why |
| -------------------------------------------------- | --- | --- | ------------------------ |
| The look: colours, light, depth                    |     |     |                          |
| Sharpness of the picture                           |     |     |                          |
| Seeing where you can walk, and who you can talk to |     |     |                          |
| How walking feels                                  |     |     |                          |
| Talking                                            |     |     |                          |
| Waiting for the game to start                      |     |     |                          |
| Which one the children want to play again          |     |     |                          |

## The decision

**What decides:** the budgets in v2's [README](../v2/README.md#performance-budget), above
all 60 FPS while walking and while talking.

The start times, the download size and the memory are compared with v1. None of them means
"no-go" by itself, but whatever is clearly worse than in v1 has to be explained here. After
this first measurement, also set a limit for the time to first frame.

**Decision: go.**

| What                                      | Fill in                                                                                                        |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Date, and who decided                     | 23 December 2026, Oscar Larsson                                                                                |
| Why, with the numbers that decided it     | Decided on the look of the slice, before [the numbers](#the-numbers) were measured                             |
| What is clearly worse than in v1, and why | Not known until the numbers are in                                                                             |
| Limit for the time to first frame         | Not set until the start times are measured                                                                     |
| What to change, if the course changes     | One change of course from the slice: the characters become 3D models, see [ART-DIRECTION.md](ART-DIRECTION.md) |

**v1 is frozen for new features from 23 December 2026.** From then on it only gets bug
fixes, so that the two games do not drift apart. New features go into v2.
