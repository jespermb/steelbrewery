/* Example document shown on first launch. All content is original. */
(function (global) {
  'use strict';

  global.SteelbinderSample = String.raw`:::cover
# The Ashen Vault

---

### A Quest for Draw Steel

![Cover art](assets/sample-art.svg)

## Director Book

---

*Delve beneath a dying forge-town and wake what sleeps in the coal.*
:::

\page
\tab Introduction
\footer The Ashen Vault

# Contents
\toc

\column

:::sidebar
### Using Steel Brewery
Type on the left, see the book on the right. The **Text**, **Draw Steel**, **Adventure** and **Layout** menus above the editor insert every block shown in this example. Press **Syntax** for the full reference.

Start a new page with **\page** and jump to the next column with **\column**, each on its own line. Pages that overflow get a red outline.
:::

:::box
#### Adventure Categories
**Delves** are short, localized capers. Heroes usually earn 3 to 4 Victories.

**Quests** like this one are punchy missions with little downtime. Heroes earn 6 to 8 Victories.
:::

\page

# The Ashen Vault

*The Ashen Vault* is a quest for 1st-level heroes. It takes them beneath a mining town whose forges have gone cold, into a buried furnace-temple where a fire spirit stirs.

The heroes can earn up to six Victories over the course of this quest.

:::box
#### Content Warning: Fire and Entrapment
This quest features people trapped underground, burns, and a collapsing mine.
:::

## The Story So Far

### The Villain—Ashmother Kell
For three generations the smiths of Kell's Hollow fed their forges from a vein of ember-coal that never cooled. The coal was the slumbering heat of a bound fire spirit, and the spirit is waking.

### If She Isn't Stopped…
The spirit will burn its way to the surface, and every forge in the valley will become a door for her children.

## Starting the Quest

The heroes can stumble on Kell's Hollow by chance, or use one of the following story hooks:

**Cold Contract:** The town's master smith owes the heroes a commission and has stopped answering letters.

**Lost Apprentice:** A young smith named Tam went down the mine on a dare and hasn't come back.

**Shelter From the Storm:** A blizzard drives the heroes to the only lit window for miles.

\column

## Burned by the Vault

Heroes who fall in the Vault can be given the following title to bring them back into the fray.

### Title: Ember-Sworn
*The fire remembers you.*

**Prerequisite:** You died to fire damage within the Ashen Vault.

**Effect:** You return to life with Stamina equal to half your maximum. You have fire immunity equal to your level, and cold weakness equal to your level.

:::note
#### Director's Note
This adventure works well as a one-shot. Run Part 2 as a single montage test if you're short on time.
:::

\page
\tab Part 1: The Cold Forge

:::art top 42
![The cold forge-town at dusk](assets/sample-art.svg)
:::

# Part 1: The Cold Forge

The heroes arrive at dusk. Provide them with the following descriptions:

- "Smoke hangs over the village like a held breath. Every forge is cold."
- "A woman with a lantern and a hammer waits at the gate. She doesn't lower either."

## What Happened Here?

The headwoman, **Brenna Coalhart**, explains that the vein went dark a month ago. The heroes can look around for clues.

**Time of Collapse: Reason Test**
- ≤11: The rubble makes it impossible to tell.
- 12-16: The collapse is recent, no more than a few days old.
- 17+: The collapse was this morning, and something dug its way out.

\column

## Into the Mine

The shaft drops sixty feet. The rope ladder is half-burned.

:::test
### Descending the Shaft
Test: Agility or Might
- ≤11: The ladder snaps. The hero falls the last 20 feet and takes 6 damage.
- 12-16: The hero makes it down but drops one item of the Director's choice.
- 17+: The hero reaches the bottom and steadies the ladder for the next hero.
- Natural 19-20: The hero also spots a hidden side tunnel.
:::

\page
\tab Part 2: The Ashen Vault

# Part 2: The Ashen Vault

The Vault's halls are lined with cracked basalt and hot to the touch. See [Ashfang Skulk](#ashfang-skulk) in the appendix.

### A1. Skulk Den
Ashfang skulks nest in the furnace vents. When the heroes enter, provide the following:

- "Red eyes blink open in the vents, a dozen, then two dozen."

:::table
#### Skulk Den Groups
| Group | Creatures |
|:-----:|:----------|
| 1 | Four **ashfang skulks** (minion squad) |
| 2 | One **furnace warden** |
| 3 | Four **ashfang skulks** (minion squad) |
:::

#### Encounter Adjustments
- For six heroes, add four **ashfang skulks** to group 3.
- For four heroes, remove group 3.

#### Ending the Encounter
The heroes earn 1 Victory when the warden is destroyed.

#### Treasure: The Forge-Saint's Gift
A hero who touches the warden's cooling core can learn the following ability.

:::ability
### Cinder Lash | 3 Wrath
*A whip of burning steel answers your fury.*
Keywords: Fire, Magic, Melee, Strike, Weapon
Type: Main action
Distance: Melee 2
Target: One creature or object
Power Roll + Might:
- ≤11: 3 + M fire damage
- 12-16: 6 + M fire damage; pull 1
- 17+: 9 + M fire damage; pull 3
Effect: The target can't Disengage until the end of your next turn.
:::

\column

:::figure
###### Skulk Den
![Encounter map](assets/sample-map.svg)
:::

### A2. Racing the Collapse

:::table
#### Racing the Collapse Test Difficulty
| Heroes | Success Limit | Failure Limit |
|:------:|:-------------:|:-------------:|
| Three | 3 | 2 |
| Four | 5 | 3 |
| Five | 6 | 4 |
:::

##### Montage Test Challenges
**Shore Up the Beams:** Brace the tunnel before it falls. *Suggested Characteristics:* Might, Reason. *Skills:* Carpentry, Lift.

**Find the Draft:** Follow the air toward the surface. *Suggested Characteristics:* Intuition. *Skills:* Navigate, Track.

##### Montage Test Outcomes
**Total Success:** The heroes escape with time to spare and earn 1 Victory.

**Partial Success:** The heroes escape, but each loses 1 Recovery.

**Total Failure:** The heroes are cut off and must face the spirit without rest.

\page
\tab Part 3: The Heart of Embers

# Part 3: The Heart of Embers

At the bottom of the Vault, the spirit's last keeper still tends the binding. He will only help heroes who can convince him.

:::negotiation
name: Old Harrow
interest: 2
patience: 3
impression: 4
language: Caelian

## Motivations
Legacy: Harrow wants his family's oath to mean something.
Protection: Harrow wants the town above to survive.

## Pitfalls
Greed: Any mention of selling the coal ends his patience.
:::

The negotiation can have the following outcomes:

**Interest 5:** Harrow rebinds the spirit himself, and the heroes earn 1 Victory.

**Interest 3:** Harrow teaches the heroes the binding words.

**Interest 0:** Harrow flees, and the binding begins to fail.

\column

:::terrain
name: Ember Vent
level: Level 1 Hazard Hexer
ev: EV 3
description: A crack in the floor that breathes out burning gas.
stamina: 9
size: One square
typical space: 1 × 1 square

### Deactivate
A creature adjacent to the vent can make a **Might test** to seal it.

### Activate
A creature enters a square adjacent to the vent.
Effect: Each creature within 1 square takes 3 fire damage, and A<1 they are burning (save ends).
:::

\page
\tab Appendix: Monsters
\footer Appendix

# Appendix: Monsters

:::statblock
name: Ashfang Skulk
level: Level 2 Minion Harrier
keywords: Beast, Fire
ev: EV 4 for four minions
size: 1S
speed: 7
stamina: 5
stability: 0
free strike: 2
immunity: Fire 3
weakness: Cold 3
movement: Climb
with captain: +2 bonus to speed
might: +0
agility: +2
reason: -2
intuition: +1
presence: -1

### Smoldering Bite | Signature Ability
2d10 + 2
Keywords: Melee, Strike, Weapon
Type: Main action
Distance: Melee 1
Target: One creature or object per minion
- ≤11: 2 fire damage
- 12-16: 4 fire damage
- 17+: 5 fire damage; A<2 burning (save ends)

### Cinder Trail
Each square the skulk leaves while shifting is difficult terrain until the end of the round.
:::

:::malice
## Ashfang Malice
At the start of any ashfang's turn, you can spend Malice to activate one of the following features.

### Ember Swarm | 3 Malice
Each ashfang minion shifts up to their speed and can make a free strike.

### Kindle the Pack | 5 Malice
Until the end of the round, each ashfang's strikes deal an extra 2 fire damage.
:::

\column

:::statblock
name: Ashmother Kell
level: Level 3 Leader
keywords: Elemental, Fire
ev: EV 40
size: 2
speed: 6
stamina: 120
stability: 2
free strike: 5
immunity: Fire 10
weakness: Cold 5
movement: Fly
might: +3
agility: +1
reason: +0
intuition: +2
presence: +3

### Searing Grasp | Signature Ability
2d10 + 3
Keywords: Fire, Melee, Strike
Type: Main action
Distance: Melee 2
Target: Two creatures or objects
- ≤11: 8 fire damage
- 12-16: 12 fire damage; M<2 grabbed
- 17+: 15 fire damage; M<3 grabbed

### Flare | 2 Malice
Keywords: Area, Fire
Type: Maneuver
Distance: 2 burst
Target: Each enemy in the area
Effect: Each target takes 4 fire damage.

### Backdraft
Keywords: Fire
Type: Triggered action
Distance: Melee 1
Target: One creature
Trigger: The target deals cold damage to Kell.
Effect: The target takes 5 fire damage.

### Kindling
At the end of each of her turns, Kell can end one effect on her that a saving throw can end.

### Rise, Children | Villain Action 1
Keywords: Area, Magic
Distance: 10 burst
Target: Special
Effect: Four ashfang skulks appear in unoccupied squares.
:::
`;
})(window);
