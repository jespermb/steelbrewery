/* Toolbar snippet menus. `text` is inserted as a block on its own lines. */
(function (global) {
  'use strict';

  const S = String.raw;

  global.SteelbinderSnippets = [
    {
      label: 'Text',
      items: [
        { label: 'Heading 1', hint: '#', text: '# Chapter Title\n' },
        { label: 'Heading 2', hint: '##', text: '## Section\n' },
        { label: 'Heading 3', hint: '###', text: '### Subsection\n' },
        { section: 'Callouts' },
        { label: 'Note', hint: ':::note', text: S`:::note
#### Director's Note
Advice, rules reminders, or optional rules go here.
:::
` },
        { label: 'Sidebar', hint: ':::sidebar', text: S`:::sidebar
### Sidebar Title
Longer asides, lore, or design commentary.
:::
` },
        { label: 'Read-aloud text', hint: ':::read', text: S`:::read
The doors grind open. Heat rolls out of the dark like breath from a forge.
:::
` },
        { label: 'Quote', hint: ':::quote', text: S`:::quote
"Steel remembers every hand that has held it."

Ilsa Varn, Smith of the Ninth Gate
:::
` },
        { label: 'Framed box', hint: ':::box', text: S`:::box
#### Content Warning: Topic
A short warning or piece of Director advice in an ornamented frame.
:::
` },
        { section: 'Other' },
        { label: 'Table with caption', hint: ':::table', text: S`:::table
#### Patrol Groups
| Group | Creatures |
|:-----:|:----------|
| 1 | Four **goblin warriors** (minion squad) |
| 2 | One **goblin assassin** |
| 3 | Four **goblin spinecleavers** (minion squad) |
:::
` },
        { label: 'Plain table', hint: '| |', text: S`| d10 | Result |
|:---:|:-------|
| 1–3 | Something mundane |
| 4–7 | Something strange |
| 8–10 | Something dangerous |
` },
        { label: 'Image', hint: '![]()', text: '![Description](assets/sample-art.svg)\n' },
        { label: 'Two-column-wide section', hint: ':::wide', text: S`:::wide
Content that spans both columns.
:::
` },
      ],
    },
    {
      label: 'Draw Steel',
      items: [
        { section: 'Rules' },
        { label: 'Link to a rule…', hint: '[[ ]]', action: 'rule-link' },
        { label: 'Embed a rule…', hint: ':::rule', action: 'rule-embed' },
        { section: 'Heroes' },
        { label: 'Ability', hint: ':::ability', text: S`:::ability
### Ability Name | 3 Wrath
*A short line of flavor text.*
Keywords: Melee, Strike, Weapon
Type: Main action
Distance: Melee 1
Target: One creature
Power Roll + Might:
- ≤11: 3 + M damage
- 12-16: 6 + M damage
- 17+: 9 + M damage
Effect: Additional effect text.
:::
` },
        { label: 'Trait / Feature', hint: ':::trait', text: S`:::trait
### Feature Name
Describe what the feature does.
:::
` },
        { label: 'Test', hint: ':::test', text: S`:::test
### Climb the Wall
Test: Might or Agility
- ≤11: You fall and take 3 damage.
- 12-16: You climb up, but you're slowed until the end of your next turn.
- 17+: You climb up with ease.
:::
` },
        { label: 'Treasure / Item', hint: ':::item', text: S`:::item
### Item Name | Trinket
*What the item looks like.*
Keywords: Magic, Neck
Item Prerequisite: Something rare
Project Source: Texts or lore in a specific language
Project Roll Characteristic: Reason or Intuition
Project Goal: 150
Effect: What the item does.
:::
` },
        { section: 'Director' },
        { label: 'Monster stat block', hint: ':::statblock', text: S`:::statblock
name: Creature Name
level: Level 1 Platoon Brute
keywords: Humanoid
ev: EV 3
size: 1M
speed: 5
stamina: 30
stability: 1
free strike: 3
immunity: —
weakness: —
movement: —
with captain: —
might: +2
agility: +1
reason: -1
intuition: +0
presence: +0

### Signature Strike | Signature Ability
Keywords: Melee, Strike, Weapon
Type: Main action
Distance: Melee 1
Target: One creature or object
2d10 + 2:
- ≤11: 4 damage
- 12-16: 7 damage
- 17+: 9 damage; push 2

### Trait Name
What this creature always does.
:::
` },
        { label: 'Minion stat block', hint: ':::statblock', text: S`:::statblock
name: Minion Name
level: Level 1 Minion Harrier
keywords: Humanoid
ev: EV 3 for four minions
size: 1S
speed: 6
stamina: 4
stability: 0
free strike: 1
with captain: +2 bonus to speed
might: +0
agility: +2
reason: +0
intuition: +0
presence: -1

### Stab | Signature Ability
Keywords: Melee, Strike, Weapon
Type: Main action
Distance: Melee 1
Target: One creature or object per minion
2d10 + 2:
- ≤11: 1 damage
- 12-16: 2 damage
- 17+: 3 damage
:::
` },
        { label: 'Malice features', hint: ':::malice', text: S`:::malice
## Faction Malice
At the start of any of these creatures' turns, you can spend Malice to activate one of the following features.

### Malice Feature | 3 Malice
What happens when you spend it.

### Bigger Feature | 5 Malice
Something more dramatic.
:::
` },
      ],
    },
    {
      label: 'Adventure',
      items: [
        { section: 'Pages' },
        { label: 'Cover page', hint: ':::cover', text: S`:::cover
# Adventure Title

---

### A Quest for Draw Steel

![Cover art](assets/sample-art.svg)

## Director Book

---

*A one-line pitch for the adventure.*
:::
` },
        { label: 'Cover page with art', hint: ':::cover art=', text: S`:::cover art=https://example.com/cover.jpg dark
# Adventure Title

---

### A Quest for Draw Steel

## Director Book

---

*A one-line pitch for the adventure.*
:::
` },
        { label: 'Chapter opener', hint: '# + \\tab', text: S`\tab Part 1: Chapter Name
# Part 1: Chapter Name

Introduce the chapter here.
` },
        { label: 'Full-page art', hint: ':::art page', text: S`:::art page
![Full page illustration](assets/sample-art.svg)
:::
` },
        { label: 'Art across the top', hint: ':::art top', text: S`:::art top 45
![Illustration](assets/sample-art.svg)
:::
` },
        { label: 'Art across the bottom', hint: ':::art bottom', text: S`:::art bottom 40
![Illustration](assets/sample-art.svg)
:::
` },
        { label: 'Map / captioned figure', hint: ':::figure', text: S`:::figure
###### Fighting the Patrol
![Encounter map](assets/sample-map.svg)
:::
` },
        { section: 'Scenes' },
        { label: 'Combat encounter', hint: '### + groups', text: S`### A1. Encounter Name
Provide the following descriptions when the heroes arrive:

- "Read-aloud description of the scene."
- "A second detail the heroes notice."

:::table
#### Encounter Name Groups
| Group | Creatures |
|:-----:|:----------|
| 1 | Four **creature name** (minion squad) |
| 2 | One **creature name** |
:::

#### Encounter Adjustments
If this encounter has more or fewer than five heroes, make the following adjustments:

- For six heroes, add one **creature** to group 2.
- For four heroes, remove group 2.

#### Tactics
How the creatures fight.

#### Ending the Encounter
When the encounter ends and what the heroes earn. The heroes earn 1 Victory.
` },
        { label: 'Inline test', hint: '≤11 / 12-16 / 17+', text: S`**Search the Ruins: Reason Test**
- ≤11: The hero finds nothing useful.
- 12-16: The hero finds a clue, but it takes time.
- 17+: The hero finds a clue and a hidden cache.
- Natural 19-20: Success with a reward. The hero also finds a treasure.
` },
        { label: 'Montage test', hint: 'montage', text: S`### Montage Test: Racing the Storm
Describe the goal of the montage test.

:::table
#### Racing the Storm Test Difficulty
| Heroes | Success Limit | Failure Limit |
|:------:|:-------------:|:-------------:|
| Three | 3 | 2 |
| Four | 5 | 3 |
| Five | 6 | 4 |
| Six | 7 | 5 |
:::

##### Montage Test Challenges
The following challenges are suitable for this montage test:

**Challenge Name:** What the heroes must overcome. *Suggested Characteristics:* Might, Agility. *Skills:* Climb, Endurance.

**Another Challenge:** Description. *Suggested Characteristics:* Reason. *Skills:* Navigate.

##### Montage Test Outcomes
**Total Success:** What happens.

**Partial Success:** What happens.

**Total Failure:** What happens.
` },
        { label: 'Negotiation stats', hint: ':::negotiation', text: S`:::negotiation
name: NPC Name
interest: 2
patience: 3
impression: 5
language: Caelian

## Motivations
Peace: What appeals to this motivation.
Protection: What appeals to this motivation.

## Pitfalls
Vengeance: What invokes this pitfall.
:::

The negotiation can have the following outcomes:

**Interest 5:** Best outcome.

**Interest 3:** Middling outcome.

**Interest 0:** Worst outcome.
` },
        { label: 'Story hooks', hint: '**Label:**', text: S`**Golden Ticket:** The heroes are on their way to collect a reward.

**Lost and Found:** The heroes are escorting someone home.

**Safe Haven:** The heroes are looking for shelter.
` },
        { label: 'Title (reward)', hint: '### Title:', text: S`### Title: Name of the Title
*A line of flavor text.*

**Prerequisite:** What the hero must do to earn it.

**Effect:** What the title grants.
` },
        { section: 'Director' },
        { label: 'Hazard / dynamic terrain', hint: ':::terrain', text: S`:::terrain
name: Hazard Name
level: Level 2 Hazard Defender
ev: EV 12
description: A short description of the hazard.
stamina: —
size: One or more squares of difficult terrain
typical space: 8 × 2-square area

### Deactivate
—

### Activate
A combat round begins.
Effect: What happens.

### Trait Name
What the hazard always does.
:::
` },
        { label: 'Villain action', hint: 'in :::statblock', text: S`### Villain Action Name | Villain Action 1
Keywords: Area, Magic
Distance: 5 burst
Target: Each enemy in the area
Effect: What happens.
` },
      ],
    },
    {
      label: 'Layout',
      items: [
        { label: 'Page break', hint: '\\page', text: '\\page\n' },
        { label: 'Column break', hint: '\\column', text: '\\column\n' },
        { label: 'Vertical space', hint: '\\vspace', text: '\\vspace 40\n' },
        { label: 'Table of contents', hint: '\\toc', text: '# Contents\n\\toc\n' },
        { label: 'Running footer', hint: '\\footer', text: '\\footer Chapter 1: Title\n' },
        { label: 'Hide page number', hint: '\\nopagenum', text: '\\nopagenum\n' },
        { label: 'Title page', hint: ':::title', text: S`:::title
# Adventure Title
### A Draw Steel adventure for 1st-level heroes

---

*by Your Name*
:::
` },
      ],
    },
  ];
})(window);
