# Cast personas for the dialogue rewrite

Written 2026-11-29 on `round/personas` for workstream F2 of `docs/round-nov29/README.md`. It covers everyone who
speaks in the first half of Act 1, from Grant day through Lamp Gallery (quests 1 to 13, scenes 1 to 28). The
writer of workstream P1 rewrites the lines from this document. Nothing here changes code, and no voice clip was made.

## Summary

- Kausthubh said the lines have no personality, no accents and do not sound like people talking. The measured cause is that the whole cast talks in one rhythm. The average sentence is 4.4 words long, 4 sentences in 10 are three words or fewer, and more than half the lines are three or more short sentences, often ending on a dry joke. Dax, Gus, Tamsin, Holt, Wren and the Custodian all sound like one terse person.
- The fix gives each person a sentence shape, a way of being funny, and a thing they notice that nobody else has. Hobb runs on and bosses. Dax speaks in short whole sentences and jokes with a straight face. Gus takes the long way round. Only the Custodian and Tamsin stay clipped, and they are clipped in two different ways.
- Accents come from the voice each person is already cast with. Each region gets a small set of real words and one grammar habit: "our Dax" and "give us that hand" in Saltgate, "himself" and "gone grey" in the valley, no contractions in the Order. No respelled words, and at most one regional marker in a line.
- People say plainly what they want and why. A secret is kept by a person refusing to tell it, not by a riddle. Soft sayings go: "A lamp is a promise" and "Nobody listens to soil" become a lamplighter and a farmer talking about their work.
- The hero never speaks, so people read the hero out loud: the mud on the boots, the glove, the hand. That is how a line becomes talk with you and not talk at you.
- The writing was better than the complaint suggests. Of the 168 voiced lines in the first half, this plan changes 62 and adds 2. The other 106 already fit the new personas and keep their clips. A full re-record would be all 168, or 253 for the whole act. That choice is his.

## What is wrong now, measured

Counted over the 253 voiced lines in `public/assets/voice/voice.json`, with stage cues taken out.

| Measure | Now | What it does to the ear |
|---|---|---|
| Average sentence length, whole cast | 4.4 words | Nobody finishes a thought in one breath |
| Sentences of three words or fewer | 41% | Telegraph style: "Gate. Fence. Road. Fine." |
| Lines with three or more sentences | 136 of 253 | The same three-beat shape, ending on a joke, in every mouth |
| Lines that ask a question | 16 of 253 | People announce things at you |
| Lines where someone counts or checks twice | 11, by seven different people | The Custodian's habit became everyone's habit |

Words per sentence, by person: Dax 3.1, Gus 3.5, Tamsin 4.1, Wren 4.2, Tansy 4.4, the Custodian 4.5, Hobb 4.6, Mina 4.9,
Calla 5.0, Maren 5.3, Holt 5.3, the Green Mother 5.5. The spread from the quietest to the most talkative person is
under three words. In the rewrite it is about eight.

Four more faults the numbers do not show:

1. Six people have "few words" as their main trait: Dax, Gus, Tamsin, Holt, Wren and the Stag.
2. Some lines are sayings where a person would talk about their day: "A lamp is a promise. Somebody walks toward it." (`src/game/content/dialogue.ts:743`), "Nobody listens to soil." (`:525`), "Some things need the dark." (`:751`). This is the soft talk his notes rule out.
3. A few lines hide what the player needs. Tamsin's "Why? Later." (`:307`) gives no reason for the glove. Nobody says Calla is your escort. The Custodian's Gate "goes somewhere" (`:290`).
4. Nothing in the words says where anyone is from. The voices have accents and the text does not.

The Echo scenes (24, 26, 28) are the model for the rewrite. In them two people answer each other, tease, and use whole
sentences. They already sound human, and they mostly stay.

## How each place talks

Every voice below is written to the accent the person is cast with in `src/game/content/cast.ts`, so the words match
what the player hears. The rule for all of them: real words and grammar only. Never respell a standard word to show an
accent ("dinnae", "ye", "nothin'"), and never more than one regional marker in a line. Two lines in three should have
none.

### Saltgate and the guild hall

Hobb, Dax, Mina, the Guildmaster, and you. A port at the mouth of the Mere, and a hall full of foundlings raised by one cook.

- Rhythm: quick and front-loaded. An order first, the reason after. Contractions always.
- Family words: "our Dax", "our Mina" for anyone from the hall. "Give us that hand" for "give me". "Mind" as a tag on an order: "Read it when you land, mind."
- Other words: "aye", "daft", "lad", "the lot of us", "give over".
- Port things to reach for: the ferry and its times, the quay, the tide, crates, rope, salt, the cellar.
- Hall slang, made from the hall's own objects: a plot is called by its number, a ward is called by their plot ("the vineyard girl", "forty-one"), and something tried and failed is "chalked", after the chalk crosses on Dax's lock table.
- Hobb has all of it. Dax and Mina grew up hearing it and carry about a third: Dax says "aye" and uses hall slang, Mina uses plot numbers and survey words.

### Greenhollow valley

Maren, Gus, Wren, the townsfolk, and Tamsin after her years of living there. A river valley of farms and old wood.

- Rhythm: slower, and said by halves. A good year is "not a bad year". Trouble is "a bit of bother".
- The valley's word for the Blight is "the grey". A beast or a field has "gone grey". Only the Custodian says "Blighted".
- Measures: sacks, sheaves, rows, strips, a stretch of road, winters for years ("two winters").
- Places as people say them: the Mere, the Dawn, the Oak, the grey wood, the hill (your plot), the old grant.
- Field speech (Gus, the farmers): "is all" at the end of a plain fact, "I've no quarrel with", "there's no trick to it", "right enough".
- Wood speech (Wren): her voice is Irish, so she fronts the thing that matters ("It's two winters since he ate"), calls the boar "himself", says "grand" for good and "at all" for emphasis. At most one of these in a conversation.
- Town speech (Maren, the townsfolk): the same understatement, faster, with sums in it.

### The Order of the Dawn

The Green Mother, Calla, Brother Aldric. Chapel-trained, wherever they were born.

- No contractions, ever. Whole sentences.
- Titles in place of names: "Mother", "Majesty", "the warden", "Marked one".
- Set phrases: "the Ascended, who lit the way", "Bless you", "the Mother's own gift", "it is in my instructions".
- They speak of duty in the third person: "One does not", "the rule says", "it is not my place".
- Three strengths of it. The Green Mother wears it lightly and jokes inside it. Calla speaks it like a rulebook. Aldric starts in it and falls out halfway.
- Tamsin was trained in it and hides it. When the Order is in earshot her contractions drop away, and she sounds like Calla. That is the only sign of her past the words give.

### A thousand years ago

The Custodian, and the people in the Echoes: Auren, Ilara, the old woman.

- The Custodian speaks old court English: no contractions, "it seems", "see that you", exact figures, orders. It is the only living speaker of it apart from the Green Mother, who shares "shall", "forgive me" and "you and I". A player who notices will not know why yet.
- The Echo people do not sound old at all. They are young, they contract everything, and they tease. Auren is from this same valley, so he shares its speech with Gus and Wren across a thousand years. The point of every Echo is that the player likes him.

### Two people from the road

- Tansy carries her hive from valley to valley and is cast with a Scottish voice. She gets "aye" and "wee", and "I'll not" for "I won't". She talks in a rush and then stops short.
- Holt lit the High Road for years and is cast with a Lancashire voice. He gets "happen" for "perhaps" and "I'll not". He is formal the way a tradesman is with a customer.

### What each group calls things

| Thing | Saltgate | The valley | The Order | The Custodian |
|---|---|---|---|---|
| The Blight | "that grey" (they have only seen it on a map) | "the grey", "gone grey" | "the sickness", or they do not bring it up | "Blighted", "the Blight" |
| The Green Mother | "the priests", "that Mother of theirs" | "the Mother" | "Mother" to her face, "the Mother" otherwise | "the old woman" |
| You | "Button" (Hobb), "forty-one" (Dax) | "the ward from the hill" | "Marked one" (Aldric), "child" (the Mother) | "you" |
| The Shut Door | "your door" | "the old door", "the door on the grant" | "the ruin" | "her hall" |
| Yes | "aye" | "right enough" | "It is so." | "Yes." |

## The people

Each person has a card, how they talk, what they never say, and three lines from the game before and after.
Line references are to `src/game/content/dialogue.ts` unless another file is named.

### Hobb

| | |
|---|---|
| Who | The guild cook at Saltgate, about fifty. She raised you and forty wards before you. |
| Wants | Everyone fed, and you settled somewhere she can see is safe. |
| Fears | The empty chair. Wards leave at sixteen and most never write. She will not say she minds. |
| To you | The only parent you have. She calls you Button and has never used your name. |
| From | Saltgate. The fullest Saltgate speech in the game. |

How she talks:

- The longest sentences in the cast, joined with "and". She talks while her hands are busy. Aim for 9 to 14 words a sentence, one or two sentences a line.
- An order first, with the kindness hidden inside the order. "Get that down you" means she is glad you came.
- She asks a question and answers it herself. "Didn't I say so, Dax?"
- She talks about people who are standing right there: "our Dax", "that lad".
- She is not impressed by miracles, gods or priests. She checks the Mark the way she would check a child's hands before dinner.
- Her jokes are complaints and exaggeration, mostly about the quality of food and the state of you.
- She never says "I love you" or "I'm proud of you". She never speaks softly on purpose. She never lets a meal be skipped. She never prays.

| Where | Before | After |
|---|---|---|
| `:182`, the quay | Bread, cheese, and a note on the back of your deed. Read it when you land. Not before. | Bread and cheese, and I've written on the back of your deed. Read it when you land, mind. Not before. |
| `:184`, the quay | (fixing your collar, which was fine) Go on, then, Button. Make it a home. | (fixing your collar, which was fine) Go on, Button, before I think better of it and keep you. |
| `:685`, walk-up in chapter 2 | Three mouths, one pot. I've fed forty wards on less. Don't make me prove it. | One pot between the lot of us and nobody's gone hungry. I fed forty wards, Button. This is a holiday. |

Her narration of the opening film (`demos/opening/film.ts:27` to `:97`) already sounds like her and stays as it is.

### Dax

| | |
|---|---|
| Who | Your best friend from the hall. Sixteen, a head taller than you, a crate lid on his arm for a shield. |
| Wants | To be where you are. |
| Fears | That you are turning into something he cannot follow. He has no Mark and wants none, so he makes himself useful. |
| To you | The friend who spent his last morning finding one more lock for your key. He guards you without being asked. |
| From | The guild hall at Saltgate. Light Saltgate speech and all of the hall slang. |

How he talks:

- Short whole sentences, each with a subject and a verb. Aim for 5 to 8 words a sentence, two sentences a line. The old Dax dropped his verbs and read like a telegram. A sentence with no verb is allowed once in a conversation.
- He answers a feeling with a job. When Hobb fusses, he says where he will sleep.
- His jokes are said with a straight face, usually about himself or Hobb: "Does that work on Hobb?"
- He says "you" in most lines. He is always talking to you, never to the room.
- He calls you "forty-one" from the grant on. The hall laughed at that number, so he made it your name. This is a taste call, listed at the end.
- He never complains, never explains how he feels, never mentions the Ascended, and never says more than two sentences in a row.

| Where | Before | After |
|---|---|---|
| `:367`, on taking the watch | Gate. Fence. Road. Fine. | The watch, then. I'd have stood at your gate anyway. Now it's a job. |
| `:691`, no bed | Ground's hard. Not complaining. Saying. | I'm not complaining. But this ground's harder than the hall floor, and the hall floor was stone. |
| `:694`, walk-up in chapter 2 | Fence held. Nothing came. Checked twice. | Quiet night, forty-one. I walked the fence anyway. I like knowing where it is in the dark. |

### Mina

| | |
|---|---|
| Who | A ward your age who has read every map in the hall. Round glasses, inky fingers. |
| Wants | To be the one who draws what is behind the shut doors. |
| Fears | Being wrong in ink, and spending her life copying other people's maps while the others go and see. |
| To you | The clever one of the three of you. She looked your plot up before you asked, and she is a little jealous of it. |
| From | The guild hall at Saltgate. Survey words in place of port words. |

How she talks:

- Fast, with one long sentence that corrects itself on the way: "No, wait." "And no, it isn't autumn." The handbook gives her this habit and no line in the first half used it.
- She answers objections you did not raise. That is how she talks with a hero who is silent.
- Exact sources: "last year's survey", "plot forty-one", "a day up the Mere". Never "somewhere" or "a while".
- She is funny by accident, through being exact. Then one line of real feeling slips out, and she hides it.
- She never guesses without saying it is a guess, and she never rounds a number.

| Where | Before | After |
|---|---|---|
| `:148`, the map wall | Plot forty-one. Greenhollow, south of Hollowmere. I looked it up before you asked. | Plot forty-one, Greenhollow. A day up the Mere, then south of Hollowmere. I looked it up before you asked. |
| `:149`, the map wall | One dry field, one pond, and a sealed door in the hill. Nobody's ever opened one of those. Anywhere. | A dry field, a pond, and a sealed door in the hill. Nobody's ever opened one. I'd swap a vineyard for it. |
| `:150`, the map wall | And look. Last year's survey has the wood north of you green. This year's has it grey. I don't know why yet. | And look. Last year's survey has the wood north of you green. This year's, grey. And no, it isn't autumn. |

The vineyard is the plot the girl before you was given (`:177`). Mina is the one person in the hall who knows your plot is the better one.

### The Custodian

| | |
|---|---|
| Who | Ilara's own beast, moss and brass, with a keyhole in its back. It slept on a plinth for a thousand years until your key woke it. |
| Wants | To finish the job Ilara left it. It does not remember what the job was. |
| Fears | That it failed her, and that the pieces of its memory will prove it. |
| To you | A steward who has been handed a new and smaller master. It measures you against Ilara and you lose, for now. It rides in your pack from scene 17. |
| From | A thousand years ago. Old court English. |

How it talks:

- Clipped, exact and old-fashioned. No contractions. Two to four short sentences. It is the one person whose style stays as it is, and the rewrite makes everyone else unlike it.
- It gives the game's instructions. Each one is an order and a reason: "The fox, first. It is Blighted, not wicked. Hold out the hand."
- Exact figures: "a thousand years and sixty-one days". It is one of three people who count. The other two are Maren and Tansy. Nobody else in the cast counts or checks things twice any more.
- Its jokes are comparisons that put you down: "I have seen brighter puddles."
- Its highest praise is to stop insulting you. It never says sorry, never repeats itself, and never says "I do not know" without being angry about it.

It changes least: 3 of its 31 first-half lines. Two were vague where the player needs a plain fact, and one repeated its own joke.

| Where | Before | After |
|---|---|---|
| `:290`, asked about the arch | A Gate. It is dead. Fill the stone and it wakes. Then it goes somewhere. | A Gate. It is dead. Fill the Heartstone and it wakes, and one step takes you to the town. |
| `:767`, the pump running | It still hums. I can hear it from in here. | It still hums. And the stone reads one lower while it does. I can count, if little else. |
| `:770`, walk-up in chapter 3 | Three vaults. I marked them. I did not say they would be pleasant. | Three vaults. Each holds a keystone and a stone that remembers. I want the keystones. I need the memories. |

Its unvoiced lines in `src/game/content/people.ts:342` to `:354` (the Heartstone's steps and the pump line) follow the same rules and may change freely.

### Tamsin

| | |
|---|---|
| Who | The guild's warden in Hollowmere. Late sixties, lean, a grey coat with the badges cut off. |
| Wants | To see one child of that bloodline grow up free. That child is you, and you do not know it. |
| Fears | The Order learning who you are, and you learning what she was. |
| To you | A stranger who signed your grant and now gives you rules. She earns trust by being right. |
| From | The Order, long ago, which she hides. Years of valley speech on top. |

How she talks:

- Low, dry, slow. Two or three short sentences, each under seven words. She and the Custodian are the two clipped voices. The Custodian gives orders and scolds. Tamsin says what she has just seen and then tells you what to do about it.
- She was trained to question people, so she looks first. Her lines start from your hand, the road, the priest running.
- She gives a plain reason when your safety depends on it. She never gives a reason for how she knows.
- She is polite about the Order, and the politeness is the warning: "The Mother's kind. She's always been kind."
- She calls people by what they do: "the priest", "that girl", "the cook".
- Her contractions drop when the Order is near, and she sounds chapel-trained for a line.
- She never raises her voice, never says "trust me", never prays, and never lies. She leaves things out.

| Where | Before | After |
|---|---|---|
| `:302`, the morning after | (looking at your hand) So it opened. I've walked past that door for years. | (looking at your hand) So it opened. I've walked past that door every day for years. It never moved for me. |
| `:307`, the morning after | Why? Later. | Why? They have prayed for that mark for a thousand years. Show it, and they will never leave you be. |
| `:782`, walk-up after the glove | Glove on. Good. | Still wearing it. Good. Take it off for nobody who asks nicely. They'll ask nicely. |

The second line gives the reason for the glove without accusing anyone. It is true, the next scene proves it, and her
secret is untouched. The third sets up the Green Mother's "May I see it? You may say no." in the scene that follows.
Line `:307` carries three effects (`night.told`, `glove`, the friendship). They stay on the last line of the scene.

Her voice is still his to pick. If he picks a new one, all 16 of her lines are made again anyway, so her rewrite is free that day.

### Wren

| | |
|---|---|
| Who | The queen's forester, early twenties. A bow, a coat of pockets, something small asleep in one of them. |
| Wants | Bramble back. He is a boar she raised on a bottle, and he has been grey for two winters. |
| Fears | The day she is told to stop sitting with him and drive him off for good. |
| To you | She judges you by how beasts take to you. Your fox vouches for you before you do. |
| From | The wood north of Hollowmere. Valley speech, the wood kind, in an Irish voice. |

How she talks:

- Quiet and level, in whole sentences of 6 to 9 words. She was written clipped and should not be. A person who is patient with animals finishes her sentences.
- She speaks to the beast first and to you second, in the same line.
- "Himself" for Bramble. She fronts what matters: "It's two winters since he ate."
- With people she gives practical orders: where to stand, when to keep still.
- Her jokes are reports of what a beast thinks of you, given flat.
- She never raises her voice, never uses an exclamation mark, and never flatters.

| Where | Before | After |
|---|---|---|
| `:385`, the grey wood | (to you, not turning) Stay behind me. He hasn't eaten in two winters. He doesn't know me now. | (to you, not turning) Stay behind me. It's two winters since he ate, and he doesn't know me at all now. |
| `:388`, the grey wood | I'm Wren. The queen's forester. For what that's worth out here. | I'm Wren, the queen's forester. I'm paid to drive the grey ones off. This one I sit with. |
| `:727`, walk-up while she waits | Don't tell me. I'll know when you're ready. So will he. | Don't tell me the number. Build your hill up to five, and himself will know before I do. |

The second line says what her job is and that she is not doing it, in the valley's own word for the Blight. The third
carries the goal the Custodian set in scene 21 (`:402`): the boar's Blight is five and your Heartstone has to reach it.

### Queen Maren

| | |
|---|---|
| Who | Ruler of Greenhollow at nineteen. A crown pushed back like a hat, ink on her fingers, asleep when she can be. |
| Wants | Bread for the winter, and something to say to the priests. |
| Fears | A winter where she has to choose who eats, and being the queen who lost the valley. |
| To you | Near your age and as far out of her depth as you are. She talks to you as the one other person who has to fix things. |
| From | Hollowmere. Valley speech, the town kind. |

How she talks:

- Fast and tired. The number comes first and the decision comes last. Sentences of 6 to 9 words.
- She does sums out loud, with units: sacks, sheaves, crops a year.
- She asks straight questions and reads the answer off you: your boots, your hands, your field.
- No royal "we". She says "I", and she says when she does not know.
- Her jokes are tired arithmetic. She falls asleep mid-thought.
- She never pretends, never thanks the Ascended, and never says "miracle" without scorn.

Her granary scene is already close. 3 of her 11 first-half lines change.

| Where | Before | After |
|---|---|---|
| `:435`, the granary | You're the one from the hill. They say your field's green, and there's no pump in it. | You're the ward from the hill. They say your field's green with no pump in it. (looking at your boots) Mud. It's true. |
| `:791`, after the last pump | The priests are very polite to me now. Very. I'm counting that too. | The priests are very polite to me since the pumps came out. I trust it less than shouting. |
| `:792`, while the ledger fills | Two pumps out. Granary's at forty-six. I'm writing it in ink. | Every ledger section you fill, I pull pumps from a field. The granary's rising. I'm writing it in ink. |

The old `:792` named two pumps and forty-six sacks whatever the ledger held. The new line is true for as long as its condition holds, and it tells the player what filling a section does.

### Gus

| | |
|---|---|
| Who | A farmer whose field went grey under the newly lit road. Slow, sun-worn, a hat he takes off when it really rains. |
| Wants | A field that is not dying. |
| Fears | Being a farmer with nothing to farm. |
| To you | Your first settler, and old enough to be your father. He respects work and has no opinion of Marks. He teaches you the ground. |
| From | His father's field outside Hollowmere. Valley speech, the field kind. |

How he talks:

- Slow means long, not short. He was written in fragments ("Wet it. Rest it.") and should be the opposite: one or two unhurried sentences of 9 to 13 words that go the long way round.
- He explains ground the way a mechanic explains an engine: what was done to it, what it does now, what will mend it. No sayings about soil.
- His proof is his father and his years.
- "Is all." "I've no quarrel with." "There's no trick to it."
- His jokes are stubborn and literal. He grumbles at machines and has no quarrel with people.
- He never hurries, never exaggerates, and never speaks in a figure of speech.

| Where | Before | After |
|---|---|---|
| `:525`, on your terrace | Soil is wet, and it rests. That is all it is. Nobody listens to soil. | No miracle, Majesty. You water the ground and rest one row in four. My father did it. Nobody asked him. |
| `:716`, the morning his field went grey | Field's grey. Pump's still humming in it. Soil's not dead. Soil's tired. | That pump took three crops a year off ground good for one. It's worn out, is all. Rested, it'll come back. |
| `:713`, no bed | Slept in the barn. Barn's fine. Barn's got a draught. | I slept in the barn. I've no quarrel with the barn, only with the draught that lives in it. |

The first line now answers Maren, who has just said "Do not say a miracle" (`:523`). The second states the cause of the
grey field as a farmer would see it, a pump working ground too hard, and stops short of what the player is not yet
told about the road. The old `:525` is quoted in the handbook as his signature line, so replacing it is a taste call.

### Brother Aldric

| | |
|---|---|
| Who | The chapel's priest in Hollowmere. Forty, anxious, out of breath, in a white coat a size too large. |
| Wants | To do his duty and not be noticed doing it. |
| Fears | Being the man in charge on the day something goes wrong in front of the Mother. And you, a little: you are the holiest thing ever to turn up in his parish. |
| To you | Awe. He wants to see the Mark and does not think he is allowed. |
| From | The Order's schooling, then years of one quiet village chapel. |

How he talks:

- He starts a sentence in chapel form and loses it halfway. At most two breaks ("...") in a line, and the line still has to say one clear thing.
- "One does not." "It is not my place." "Marked one." "Majesty."
- No contractions.
- He is funny without meaning to be. He means every word.
- He never finishes a sentence calmly, never doubts the Mother, and never blames anyone.

| Where | Before | After |
|---|---|---|
| `:797`, the day the road is lit | Tonight, on the road! You will come? Do come. Bring a... bring a cloak. | Tonight at dusk, on the chapel road, we light a new stretch! You will come, Marked one? Bring a... a cloak. |
| `:798`, walk-up in chapter 2 | Bless you. Is that... may I... no. No. Bless you. | Bless you, Marked one. Might I see the... no. No, it is not my place. Bless you. |
| `:799`, after the pumps come out | The pumps were a gift. One does not... a gift is not... Good day. | Every spring I have blessed those pumps. One does not simply... I shall have to write to someone. |

The first now says when and where, which is the quest step. The third stops repeating his line from scene 27 (`:526`) and shows what he does when he is lost: he reports upward.

### The Green Mother

| | |
|---|---|
| Who | Elowen, who leads the Order of the Dawn. A small old woman with a silver braid and laughing eyes. |
| Wants | You to wake the six gods. She believes it will save everyone. |
| Fears | Losing another patient. She was a healer and once lost all of hers. This is hidden in act 1. |
| To you | The kindest person you have met. She asks before she touches, and she means it. |
| From | The old time, which is hidden. To the player she sounds like a gentle, old-fashioned woman. |

How she talks:

- Long, graceful sentences of 8 to 12 words, without contractions. "Shall", "you and I", "forgive me".
- She asks and never orders. Even her gift comes with a way to refuse it.
- A healer's habits: have you eaten, have you slept, you have the look of someone who forgets.
- She makes fun of the fuss made over her: "Up, up. The grass is wet."
- Every word she says in act 1 is true. Some are true in a way the player learns later.
- She never raises her voice, never lies, and never commands.

Her blessing scene is one of the best in the game and mostly stays. 3 of her 9 first-half lines change.

| Where | Before | After |
|---|---|---|
| `:318`, the blessing | Forgive me. We have waited a very long time for that hand. All of us. | Forgive an old woman. I have waited a very long time for that hand. Longer than you would guess. |
| `:320`, the blessing | Set it in your field. Three crops where you now get one, and nothing to wind or mend. | It is yours, if you want it. Three crops where you now get one, and nothing to wind or mend. |
| `:321`, the blessing | And this is Calla. She is cleverer than she is gentle. Forgive her that. | And this is Calla, who will see you safe in the old ruins. She is cleverer than she is gentle. Forgive her. |

The first is literally true of a woman who has waited a thousand years, and reads as modesty until act 3. The second
removes the one order she gave and matches the choice that follows (`choice.pump`, `:328`). The third says at last what
Calla is there for.

### Calla

| | |
|---|---|
| Who | An inquisitor of seventeen, left with you as an escort. A crisp grey coat, a ledger, hair tied back hard. |
| Wants | To be right about Tamsin, who trained her and then left without a word. |
| Fears | That her instructions are wrong and she has already burned something true. |
| To you | A polite jailer your own age. She is curious about you and writes that down as a fault. |
| From | The Order's school. The strictest chapel speech. |

How she talks:

- Two complete sentences of 7 to 10 words. No contractions.
- She cites the rule, and then the rule's reason, as if reading it. "It is in my instructions" is her line, at most once a scene.
- When she feels something she moves to procedure: she writes, she thanks you, she checks a seal.
- She calls Tamsin "the warden" and never by name.
- She makes no jokes. Her exactness is funny from outside.
- She never says what she feels, and never raises her voice.

| Where | Before | After |
|---|---|---|
| `:475`, outside the vault | You went in alone. You are not to go in alone. It is in my instructions. | You went in alone. My instructions are plain: the Marked one enters no ruin unescorted. I am the escort. |
| `:483`, if you show her the stone | A dead stone. They carry sickness. It is in my instructions. | A dead stone. The rule says they carry sickness and must be destroyed. I am sorry. I did not write it. |
| `:810`, walk-up in chapter 3 | That door is sealed for your safety. Please do not pick at the seal. | That door is sealed for your safety. I check every seal at dawn. Please stop picking at this one. |

The old scene said "It is in my instructions" twice in three lines. The second line now shows the crack the narrator already describes ("She does not look pleased", `:484`).

### Tansy

| | |
|---|---|
| Who | A beekeeper with a hive in a frame on her back. Round, freckled, a veil pushed up on a straw hat. |
| Wants | Land where nobody takes. |
| Fears | Packing the hive a fourth time. She has left three valleys as they went grey. |
| To you | A neighbour who came because of what you built. She approves out loud and disapproves once. |
| From | The road, valley to valley. A Scottish voice. |

How she talks:

- A warm rush of 10 or more words, then a stop of four or fewer. The stop is where she is blunt.
- She counts flowers and names plants. Flowers are the only thing she counts.
- She reports what the bees did, as her proof.
- "Aye", "wee", "I'll not". One of them, at most, in a line.
- She never threatens and never says a hard thing twice.

She may arrive before Lamp Gallery (three bee boxes, twenty flowers, three days with no farm on Take), so she is in scope.

| Where | Before | After |
|---|---|---|
| `:733`, no bed | I slept with the hive. They don't mind. I do. | I slept beside the hive again. The bees don't mind. I'm the one who wakes up with a stiff neck. |
| `:733`, no lamp | The bees go to bed at dusk. I don't. Light, please. | The bees turn in at dusk and I don't. A wee lamp by the hives would do me fine. |
| `:735`, the first time you take | You took. The bees knew before I did. I'll say it once. | You set a farm to Take. The bees went quiet before I heard. I've left three valleys over that. |

The third names what you did in the game's own word and gives her reason. The conversation is already marked to play once, so she no longer has to announce it.

### Holt

| | |
|---|---|
| Who | A lamplighter. Tall, stooped, a long pole with a hook, soot on one shoulder. |
| Wants | Lamps that light what people need to see, and nothing else. |
| Fears | Being asked what he saw under the lit road. |
| To you | A courteous stranger who asks to stay and pays in work. Old enough to be your grandfather. |
| From | The High Road, which he lit for the Order. A Lancashire voice. |

How he talks:

- Two short whole sentences of 6 to 9 words, all shop talk: wicks, oil, glass, which door, which hour.
- He is polite the way a tradesman is: "if you'll have me", "I'll not light that one".
- "Happen" for "perhaps", once in his whole set of lines.
- He gives the working reason for everything he does. That is why his one refusal stands out.
- He never talks about what light means. He never talks about the High Road at all.

He may arrive before Lamp Gallery (a lamp on every home and six lamps on your land), so he is in scope.

| Where | Before | After |
|---|---|---|
| `:743`, the day he arrives | A lamp is a promise. Somebody walks toward it. | Six lamps, and a light at every door. I walked past twice to be sure. Happen I'll stay, if you'll have me. |
| `:751`, walk-up in chapter 3 | That one by the bait field. Leave it dark. Some things need the dark. | Leave the bait field dark. Burrowers won't come up under a lamp. I'll not light that one. |
| `:742`, his wish granted | A lamp at the landing. Now the late ferry has something to steer by. | A lamp at the Hall's door. A thousand years shut, and now it has a light like any other door. |

The first gives the rule that brought him (`HOLT_LAMPS` in `src/game/content/people.ts:318`). The second gives the bait
field's real rule from quest 8. The third fixes a fact: his wish in `people.ts:220` is a lamp at the Hall's door, and the
old line thanks you for one at the landing. The old `:743` is his signature line in the handbook, so replacing it is a
taste call. His refusal at `:753` stays word for word.

### Auren, the boy and the young man in the Echoes

| | |
|---|---|
| Who | A farm boy from this valley a thousand years ago, and later its young king. Easy laugh. |
| Wants | To be king one day, and for the old woman's garden to be wet. |
| Fears | Nothing the player can see. That is the point. |
| To you | You watch him through a stone. You are meant to like him, and in the third Echo you are sitting at his table. |
| From | Greenhollow, long ago. Valley speech, young, in a Dublin voice. |

How he talks:

- Warm, quick, full of contractions. One or two sentences.
- He hands the credit to someone else every time.
- He teases people he loves and lets them win.
- He boasts the way a boy does, about what he will do "when I'm king".
- He never gives an order and never sounds grand.

| Where | Before | After |
|---|---|---|
| `:500`, the pails | Then I will be a poor sort of lord, and your garden will be wet. | Then I'll be a poor sort of lord, Nan, and your garden will be wet. |
| `:544`, eight chairs | Six realms, and not one sword drawn all year. I didn't do that. You did. | Six realms, and not one sword drawn all year. Don't look at me. That was the seven of you. |
| `:667`, the first Echo, touched again | One day there'll be water on every field in this valley. Uphill too. | When I'm king there'll be water on every field in this valley. The uphill ones too. You'll see. |

"The seven of you" says out loud what the scene is for: six friends at the table, and one more in the chair you are watching from.

### Ilara, the girl in the Echoes

| | |
|---|---|
| Who | A girl on a wall with a fox, a thousand years ago. Later the young woman who introduces a god to her friend. |
| Wants | For her friend to stop being frightened of big things. |
| Fears | Nothing the player can see yet. |
| To you | Your Mark was hers. In the first half you only know her as the girl who laughed at the boy. |
| From | Greenhollow, long ago. Valley speech, young. |

How she talks:

- She speaks for the beasts, and what the beasts say is exact: not "you're doing it wrong" but what is wrong.
- Short teasing sentences with contractions. She always gets the last word.
- She never explains how she knows what a beast thinks.

| Where | Before | After |
|---|---|---|
| `:452`, the first Echo | The fox says you're doing it wrong. | The fox says you're planting them too deep. |
| `:667`, the first Echo, touched again | Don't let him near the bees. He talks to them. They hate it. | Keep him away from the bees. He makes speeches at them. They can't stand it. |
| `:549`, the Stag's nose (second half) | He wants to meet you. I said you are frightened of big things. | He wants to meet you. I told him you're frightened of big things. |

She has only three lines in the first half, and her second one (`:454`, "It says a great deal. Mostly about you.") is right as it is. The third example is from the Seed Vault, one quest past the first half.

### People with one line

Two voices in the first half say one line each, so they cannot have three examples. Both lines stay.

| Who | Where | The line | Why it stays |
|---|---|---|---|
| The Guildmaster | `:176` | Ward of the guild, sixteen years. By right of the grant: plot forty-one, Greenhollow. | A form he has read out a hundred times. Flat and official is correct, and nobody else talks that way. |
| The old woman | `:499` | You'll be a lord one day, Auren. Lords don't carry pails. | Valley understatement, and it sets up his answer. |

If either gets another line: the Guildmaster reads from a list and does not look up, and the old woman scolds the people she likes.

### The narrator

Not a person and not voiced, so its lines can change freely. It says what the player can see and what the hero does, in
the present tense, to "you".

- Plain statements. Comparisons are rare and never soft.
- It never mentions the game, the player or the screen.
- When the story turns on something the hero does, the narrator states the act and its cause plainly.
- Some of its phrases trigger staging and must survive any rewrite. They are listed under "Keep exactly".

| Where | Before | After |
|---|---|---|
| `:201`, the door by day | You push the stone door. It is like pushing the hill. | You push the stone door with your whole weight. It does not move. |
| `:178`, the grant | You sign. The name you write is the name the game calls you. | You sign your name under plot forty-one. Nobody has signed for it before. |
| `:213`, the first night | It is thin. It is shaking. You lower your hand. | It is thin, and it is shaking. You cannot hit it. You lower your weapon. |

The third is the reason you have the Mark. The door opens because you would not strike, and the line should say so in plain words.

### The townsfolk

The twelve pooled lines at `:838` to `:851` are unvoiced and already sound like Hollowmere: understated, about wells and
roofs and the queen asleep in the granary. Keep them. If more are written, use the valley rules above, give each line
one fact about the town, and have nobody explain the Order.

## Rules for the rewriter

### The box

- A line is one box. The box is 60 characters wide and three rows tall (`src/game/views/ui-talk.view.ts:71`). Keep the words shown to 110 characters at most. Aim for 60 to 95.
- A stage cue in brackets is not shown and not spoken, so it does not count. Keep it to a few words.
- One thought to a box. If a line needs a second thought, it is two lines, and a second voiced line is a second clip.
- A voiced line should be sayable in one breath, about seven seconds. The longest clip today is eight.
- Do not make a scene longer than it is by more than one line. Scenes are staged and filmed to their length.

### Rhythm, per person

The quickest check that two people sound different. Count words per sentence after writing.

| Who | Sentences in a line | Words in a sentence | Contractions | Their mark |
|---|---|---|---|---|
| Hobb | 1 or 2 | 9 to 14 | Always | Runs on with "and". An order, then the reason. |
| Dax | 2 | 5 to 8 | Always | Whole sentences. Answers a feeling with a job. |
| Mina | 2 or 3 | One long, the rest short | Always | Corrects herself. Names her source. |
| The Custodian | 2 to 4 | 3 to 7 | Never | Orders and exact figures. |
| Tamsin | 2 or 3 | 3 to 7 | Yes, but none near the Order | Says what she saw, then what to do. |
| Wren | 2 | 6 to 9 | Always | The beast first, you second. |
| Maren | 2 or 3 | 6 to 9 | Always | The number first, the decision last. |
| Gus | 1 or 2 | 9 to 13 | Always | The long way round. "Is all." |
| Aldric | 2 or 3 | Broken | Never | Starts formal, loses it. |
| The Green Mother | 1 or 2 | 8 to 12 | Never | Asks. Never orders. |
| Calla | 2 | 7 to 10 | Never | The rule, then its reason. |
| Tansy | 2 | 10 or more, then 4 or fewer | Always | A rush, then a blunt stop. |
| Holt | 2 | 6 to 9 | Always | Shop talk. |
| Auren, Ilara | 1 or 2 | 5 to 10 | Always | They tease. |

### Carrying quest information

1. One instruction to a conversation. It comes from the person who wants the thing done, and it comes with their reason. Hobb wants an oven because she will not cook on a campfire. Maren wants a field with no pump because she needs something to say to the priests.
2. Put the instruction in the last spoken line. The quest panel repeats it, so the line only has to make the player want to.
3. State a cause in one plain sentence when the player needs it to act: why the glove, what the Gate does, why the boar will not calm, what filling the ledger does.
4. Numbers are quest facts. Say them exactly and never round them.
5. A walk-up line plays for as long as its condition holds, often a whole chapter. It must be true on the first day and the last. Do not put a one-time instruction, a count that changes, or a person who might have left into one. Read the `when` on the conversation before writing its line.
6. Do not explain what the screen already shows: rates, hearts, the bag.
7. The hero cannot answer, so let the speaker read the hero. They look at your boots, your hand, your pack, your field, and say what they see. Use this in place of questions that hang in the air.
8. A person may refuse to tell you something. They say so in plain words ("Do not ask me yet", "Ask me about any other lamp"). They do not hint in riddles.

### Two or more people in one scene

- No two speakers use the same sentence shape back to back. If Hobb has just run on, Dax is short.
- The second speaker answers the first one's words, not the air. Gus picks up Maren's "miracle". Dax confirms Hobb's "I said so".
- Each person notices a different thing in the same moment:

| Scene | Who notices what |
|---|---|
| 6, the quay | Hobb: whether you have eaten and whether you will write. Dax: the door, and when he can follow. |
| 16, the blessing | Aldric: the Mother. The Green Mother: your hand, and whether you are well. Calla: Tamsin. Tamsin says nothing at all. |
| 18, Hobb and Dax | Hobb: how thin you are, and that there is no kitchen. Dax: the gate. |
| 21, not yet | The Custodian: the number. Wren: the boar. Your fox: you. |
| 27, the pumps go quiet | Maren: the sheaf count. Gus: the ground. Aldric: whose gift it was. |

- Only the Custodian, Maren and Tansy count things. Take counting and "checked twice" out of everyone else's mouth.

### Keep exactly

Names and titles: Hobb, Dax, Mina, Tamsin, Wren, Bramble, Gus, Tansy, Holt, Calla, Brother Aldric, Queen Maren, the Green
Mother, the Custodian, Ilara, Auren, Nan, the Guildmaster, Button, the Mark, the Heartstone, the Gate, the Echo, the Order
of the Dawn, the Ascended, the Dawn, the High Road, Saltgate, the Mere, Greenhollow, Hollowmere, the Pump House, the Lamp
Gallery, Lantern Marsh, plot forty-one.

Quest facts, as numbers and words:

| Fact | Where it is said |
|---|---|
| Plot forty-one, Greenhollow, south of Hollowmere. One dry field, one pond, a sealed door in the hill. | `:148`, `:149`, `:176` |
| The wood north of your plot was green on last year's survey and grey on this year's. | `:150` |
| Sixteen years a ward. A sword, a bow or a staff, lent once. | `:159`, `:176` |
| A thousand years and sixty-one days. | `:236` |
| The boar's Blight is five and your Heartstone is at two. | `:402` |
| Forty sacks in the granary. Three crops a year from the pumps, then two, then one. | `:433`, `:434` |
| Four lit stretches of road, where there were three. Then three again. | `:445`, `:538` |
| Three vaults: south-east where the wheel turns, north-east under the hill, west under the roots. Any order. | `:466`, `:467` |
| Seventy sheaves from your terrace. Fifty-two from the best pumped field. | `:522` |
| One row in four left to rest. | `:568`, `:717` |
| Two winters since Bramble knew her. | `:385` |
| Twenty flowers. Six lamps. | `:736`, `people.ts:318` |

Code and data that must not move:

- Every conversation `id`, `npc`, `when`, `once`, `scene`, `kind` and `pool`. Every `effects` and every `choices` entry, on the line where it is now. If a line with effects is split or merged, the effects go to the last line of the pair.
- Choice button text ("Show her the Echo stone", "Leave it in its crate"). It is what the player does, not what anyone says.
- The speaker of each line and the order of speakers, unless the scene's staging in `src/game/content/scenes.ts` is checked first.
- Narrator phrases that trigger staging in `scenes.ts`: "Lamps wake", "Your hand burns", "The ring stays" (scene 11), "marked hand" (13), "into your marked hand" (15), "set down a crate" and "looks at the Mark" (16).
- "Show me" in the Custodian's line at `:237`, which shows your hand, and a line ending "You're late." at `:235`, which `src/game/hall/index.sim.ts:381` uses to open its eye.
- Lines quoted by tests: `:316`, `:491` and `:387` (`src/game/talk/talk.test.ts:109` to `:111`), "You dug them out" at `:682` (`talk.test.ts:398`), and "Hit me" at `:168` (`src/game/opening/opening.test.ts:82`).
- The test at `talk.test.ts:116` to `:118` bans "give back", "gives back" and "only keep" from every line.
- A kept line is kept to the letter. A clip is found by speaker and exact words, so one changed comma makes a new clip.
- A changed line that has an entry in `DIRECTION` (`src/game/content/cast.ts:176`) needs that entry rewritten with the same words. None of the 62 lines marked to change below has one.

What nobody says in act 1:

- That the Order is dangerous, or that the pumps, the lit road and the grey are one thing. The player sees it on the land.
- What the story means. Nobody sums up.
- Anything about killing. A grey beast is calmed or driven off.
- Anything the hero says back. The hero has no lines.
- New places, new people, new history. A small invented detail is fine when it touches no quest and contradicts nothing (Hobb's forty wards, Dax sleeping badly). List each one in the commit message so the coordinator can check it.

### Accent limits

- Real words only. Never respell a standard word.
- One regional marker in a line at most, and none in two lines out of three.
- "Himself" for Bramble, "happen", "wee", "our Dax" and "give us" each belong to one person or one place. Do not lend them out.
- If a line would not sound right in the cast voice named in `cast.ts`, it is the wrong line.

## Two scenes rewritten

### The opening of Grant day

The first three conversations of the game: waking (`scene.1`, `src/game/content/dialogue.ts:132` to `:138`), the porridge
(`grantday.porridge`, `src/game/content/opening.ts:31` to `:38`) and the last lock (`scene.2`, `dialogue.ts:139` to `:146`).

Before:

| Who | Line |
|---|---|
| Hobb | (from the door) Up, Button. Grant day. Nobody signs a deed on an empty stomach. |
| Narrator | Above your bunk: a king, six friends in gold, and the bare patch you used to hold a candle to. |
| Hobb | Sixteen years you've been staring at that wall. Never the nice bits. Always the damp. |
| Hobb | I kept your basket, you know. Don't tell Dax. He'd want it for kindling. |
| Hobb | Porridge. All of it. Then go and find Dax. He's been at the lock table since dawn. |
| Narrator | Porridge, with honey on it, and a spoon standing up in it. You eat all of it. |
| Hobb | Good. Now you'll last till noon. Dax is at the lock table. |
| Narrator | Dax at a table of locks. Every one has a chalk cross on it but one. |
| Dax | Cellar. Sea chest. Older than the hall. |
| Dax | Last lock in Saltgate you haven't tried. |
| Narrator | You take the key off its cord. It goes in all the way. It does not turn. |
| Dax | (chalking a cross on the lid) That's all of them, then. |
| Dax | So it opens something that isn't here. Good thing you're leaving. |

After:

| Who | Line | |
|---|---|---|
| Hobb | (from the door) Up, Button. Grant day. Nobody signs a deed on an empty stomach. | Kept |
| Narrator | Above your bunk: a king, six friends in gold, and the bare patch you used to hold a candle to. | Kept |
| Hobb | Sixteen years with a king and six heroes over your bed, and you only ever stared at the damp. | Changed |
| Hobb | I've still got the basket you came in. Don't tell our Dax. He'd have it on the fire. | Changed |
| Hobb | Forty wards I've sent off with a deed, and I never cried at one. Don't you start me off. | New |
| Hobb | Now, porridge, and I want to see the bottom of the bowl. Then find Dax. He's at the lock table. | Changed |
| Narrator | Porridge, with honey on it, and a spoon standing up in it. You eat all of it. | Kept |
| Hobb | There. That'll hold you till the ferry. Go on, Dax has something to show you. | Changed |
| Narrator | Dax at a table of locks. Every one has a chalk cross on it but one. | Kept |
| Dax | I found one more. A sea chest from the cellar, older than the hall. | Changed |
| Dax | That's the last lock in Saltgate your key hasn't been in. Go on. | Changed |
| Narrator | You take the key off its cord. It goes in all the way. It does not turn. | Kept |
| Dax | (chalking a cross on the lid) That's all of them, then. | Kept |
| Dax | So it opens something that isn't here. Good thing you're leaving. | Kept |

What changed and why:

- Hobb's first line stays. It is an order and its reason, which is her whole way of talking, and it is the first thing the player hears.
- Her next lines run on where they used to stop three times. "Our Dax" places her in Saltgate in two words.
- The new line says plainly what today is: you leave, as forty wards left before you, and she minds. She says it as a threat.
- Her last line before the porridge is still the instruction: eat, then find Dax.
- After the porridge she gives you a reason to go to Dax ("something to show you") and the day gets a clock ("till the ferry").
- Dax speaks in sentences. "Your key" tells a new player what the table of locks is for: he has been trying every lock in town for you, and this is the last.
- His two closing lines were already how a friend talks, and they stay.

### Hobb and Dax arrive

Scene 18, at your gate (`scene.18`, `src/game/content/dialogue.ts:355` to `:362`).

Before:

| Who | Line |
|---|---|
| Hobb | There you are, Button. Thin as a rake. I knew it. I said so to Dax. |
| Dax | (setting the crate down) She did. Every mile of the river. |
| Hobb | A miracle, they tell me. Miracles still eat breakfast. Where is your kitchen? |
| Narrator | She looks at your tent, your fire and your one pot. |
| Hobb | No kitchen. (rolling up her sleeves) Dax. The big pot. |
| Dax | I'll sleep by the gate. Somebody should. |

After:

| Who | Line | |
|---|---|---|
| Hobb | There you are, Button! Look at you, thin as a rake. I said so. Didn't I say so, Dax? | Changed |
| Dax | (setting the crate down) She did. Every mile of the river. | Kept |
| Hobb | Now give us that hand. (turning it over) Well. It's clean, I'll say that for it. | New |
| Hobb | A miracle, they tell me. Miracles still eat breakfast. Where is your kitchen? | Kept |
| Narrator | She looks at your tent, your fire and your one pot. | Kept |
| Hobb | No kitchen. (rolling up her sleeves) Right. Build me an oven and a table and I'll do the rest. Dax, the big pot. | Changed |
| Dax | I'll sleep by the gate. Somebody should. | Kept |

What changed and why:

- Hobb now hands Dax his line. She asks "Didn't I say so, Dax?" and he answers. Before, his reply answered a statement.
- The new line is the scene's point about her. A town knelt to that hand this morning, and she turns it over like a child's before dinner and finds it clean. It also leads into "A miracle, they tell me."
- "Give us that hand" is Saltgate for "give me".
- Her last line carries the quest's first step, an oven and a table, as something she demands. The joke with the pot stays.
- Dax's two lines stay. Next to Hobb's run-on sentences his short ones now read as his character and not as the house style.
- If the new line is one too many for the staging, cut it before anything else.

## Voiced lines the rewrite changes

Counted against `public/assets/voice/voice.json`. A clip is tied to the speaker and the exact words, so every changed
line is one new clip.

| | Voiced lines | Changed | New lines | Kept |
|---|---|---|---|---|
| First half, this plan | 168 | 62 | 2 | 106 |
| Second half, estimated at the same rate | 85 | about 31 | not planned | about 54 |
| Whole act, this plan | 253 | about 93 | 2 | about 160 |
| Whole act, if every line is reworded | 253 | 253 | 2 | 0 |

- The first-half numbers are exact. The 62 lines are listed below, each with its new words.
- The second half was not written for this document, so its number is a guess from the first half's rate of 37%.
- By person, first half: Hobb 10 of 21, Dax 9 of 22, Gus 6 of 7, Wren 5 of 8, and 3 each for Mina, the Custodian, Tamsin, Maren, the Green Mother, Calla, Tansy, Holt and Aldric. Auren 3 of 7 counting the boy. Ilara 2 of 3. The Guildmaster and the old woman 0 of 1.
- ElevenLabs charges by the character. The 62 old lines are 3,750 characters. Their replacements and the 2 new lines are about 5,770. Re-recording every first-half line at its present length would be 10,578, and the whole act 15,459.
- The new lines are longer because they are the ones that were telegrams. Kept lines do not grow.
- Not voiced, so free to change: the narrator, the townsfolk, the dinner asks (`src/game/content/people.ts:169` to `:216`) and the Custodian's Heartstone lines (`:342` to `:354`), and Hobb's breakfast line at `dialogue.ts:683`, which has no clip yet.
- No clip was made for this document. New clips wait for his yes.

### Every first-half voiced line marked to change

The second column is the conversation's `id`. The line number is in `src/game/content/dialogue.ts`, except the porridge line in `opening.ts`.

| Who | Conversation | Line | Before | After |
|---|---|---|---|---|
| Hobb | `scene.1` | `:135` | Sixteen years you've been staring at that wall. Never the nice bits. Always the damp. | Sixteen years with a king and six heroes over your bed, and you only ever stared at the damp. |
| Hobb | `scene.1` | `:136` | I kept your basket, you know. Don't tell Dax. He'd want it for kindling. | I've still got the basket you came in. Don't tell our Dax. He'd have it on the fire. |
| Hobb | `scene.1` | `:137` | Porridge. All of it. Then go and find Dax. He's been at the lock table since dawn. | Now, porridge, and I want to see the bottom of the bowl. Then find Dax. He's at the lock table. |
| Hobb | `grantday.porridge` | `opening.ts:35` | Good. Now you'll last till noon. Dax is at the lock table. | There. That'll hold you till the ferry. Go on, Dax has something to show you. |
| Hobb | `scene.6` | `:182` | Bread, cheese, and a note on the back of your deed. Read it when you land. Not before. | Bread and cheese, and I've written on the back of your deed. Read it when you land, mind. Not before. |
| Hobb | `scene.6` | `:184` | (fixing your collar, which was fine) Go on, then, Button. Make it a home. | (fixing your collar, which was fine) Go on, Button, before I think better of it and keep you. |
| Hobb | `scene.18` | `:356` | There you are, Button. Thin as a rake. I knew it. I said so to Dax. | There you are, Button! Look at you, thin as a rake. I said so. Didn't I say so, Dax? |
| Hobb | `scene.18` | `:360` | No kitchen. (rolling up her sleeves) Dax. The big pot. | No kitchen. (rolling up her sleeves) Right. Build me an oven and a table and I'll do the rest. Dax, the big pot. |
| Hobb | `hobb.chapter2` | `:685` | Three mouths, one pot. I've fed forty wards on less. Don't make me prove it. | One pot between the lot of us and nobody's gone hungry. I fed forty wards, Button. This is a holiday. |
| Hobb | `hobb.chapter3` | `:686` | Everyone on this hill ate today. Count them if you like. I did. | Everyone on this hill ate today, and Dax went back twice. That lad's hollow. |
| Dax | `scene.2` | `:141` | Cellar. Sea chest. Older than the hall. | I found one more. A sea chest from the cellar, older than the hall. |
| Dax | `scene.2` | `:142` | Last lock in Saltgate you haven't tried. | That's the last lock in Saltgate your key hasn't been in. Go on. |
| Dax | `took.dax.watch` | `:367` | Gate. Fence. Road. Fine. | The watch, then. I'd have stood at your gate anyway. Now it's a job. |
| Dax | `took.dax.yard` | `:368` | Carry things from there to there. Fine. | Hauling, then. Mark two chests and I'll keep them moving. Beats the lock table. |
| Dax | `dax.need.bed` | `:691` | Ground's hard. Not complaining. Saying. | I'm not complaining. But this ground's harder than the hall floor, and the hall floor was stone. |
| Dax | `dax.need.lamp` | `:691` | Can't see the road. Can't watch what I can't see. | I can't watch a road I can't see. One lamp by the gate would do it. |
| Dax | `dax.wish` | `:692` | Good post. I can see both. Thanks. | I can see the gate and the road from one spot now. That's all I wanted. Thanks. |
| Dax | `dax.chapter2` | `:694` | Fence held. Nothing came. Checked twice. | Quiet night, forty-one. I walked the fence anyway. I like knowing where it is in the dark. |
| Dax | `dax.chapter3` | `:695` | Lamps are up. I slept. First time. | With the lamps up I slept the whole night through. First time since I got here. |
| Mina | `scene.3` | `:148` | Plot forty-one. Greenhollow, south of Hollowmere. I looked it up before you asked. | Plot forty-one, Greenhollow. A day up the Mere, then south of Hollowmere. I looked it up before you asked. |
| Mina | `scene.3` | `:149` | One dry field, one pond, and a sealed door in the hill. Nobody's ever opened one of those. Anywhere. | A dry field, a pond, and a sealed door in the hill. Nobody's ever opened one. I'd swap a vineyard for it. |
| Mina | `scene.3` | `:150` | And look. Last year's survey has the wood north of you green. This year's has it grey. I don't know why yet. | And look. Last year's survey has the wood north of you green. This year's, grey. And no, it isn't autumn. |
| The Custodian | `hall.gate.asked` | `:290` | A Gate. It is dead. Fill the stone and it wakes. Then it goes somewhere. | A Gate. It is dead. Fill the Heartstone and it wakes, and one step takes you to the town. |
| The Custodian | `custodian.pump` | `:767` | It still hums. I can hear it from in here. | It still hums. And the stone reads one lower while it does. I can count, if little else. |
| The Custodian | `custodian.chapter3` | `:770` | Three vaults. I marked them. I did not say they would be pleasant. | Three vaults. Each holds a keystone and a stone that remembers. I want the keystones. I need the memories. |
| Tamsin | `scene.15` | `:302` | (looking at your hand) So it opened. I've walked past that door for years. | (looking at your hand) So it opened. I've walked past that door every day for years. It never moved for me. |
| Tamsin | `scene.15` | `:307` | Why? Later. | Why? They have prayed for that mark for a thousand years. Show it, and they will never leave you be. |
| Tamsin | `tamsin.glove` | `:782` | Glove on. Good. | Still wearing it. Good. Take it off for nobody who asks nicely. They'll ask nicely. |
| Maren | `scene.22` | `:435` | You're the one from the hill. They say your field's green, and there's no pump in it. | You're the ward from the hill. They say your field's green with no pump in it. (looking at your boots) Mud. It's true. |
| Maren | `maren.pumps` | `:791` | The priests are very polite to me now. Very. I'm counting that too. | The priests are very polite to me since the pumps came out. I trust it less than shouting. |
| Maren | `maren.ledger` | `:792` | Two pumps out. Granary's at forty-six. I'm writing it in ink. | Every ledger section you fill, I pull pumps from a field. The granary's rising. I'm writing it in ink. |
| The Green Mother | `scene.16` | `:318` | Forgive me. We have waited a very long time for that hand. All of us. | Forgive an old woman. I have waited a very long time for that hand. Longer than you would guess. |
| The Green Mother | `scene.16` | `:320` | Set it in your field. Three crops where you now get one, and nothing to wind or mend. | It is yours, if you want it. Three crops where you now get one, and nothing to wind or mend. |
| The Green Mother | `scene.16` | `:321` | And this is Calla. She is cleverer than she is gentle. Forgive her that. | And this is Calla, who will see you safe in the old ruins. She is cleverer than she is gentle. Forgive her. |
| Calla | `scene.25` | `:475` | You went in alone. You are not to go in alone. It is in my instructions. | You went in alone. My instructions are plain: the Marked one enters no ruin unescorted. I am the escort. |
| Calla | `scene.25` | `:483` | A dead stone. They carry sickness. It is in my instructions. | A dead stone. The rule says they carry sickness and must be destroyed. I am sorry. I did not write it. |
| Calla | `calla.chapter3` | `:810` | That door is sealed for your safety. Please do not pick at the seal. | That door is sealed for your safety. I check every seal at dawn. Please stop picking at this one. |
| Wren | `scene.20` | `:385` | (to you, not turning) Stay behind me. He hasn't eaten in two winters. He doesn't know me now. | (to you, not turning) Stay behind me. It's two winters since he ate, and he doesn't know me at all now. |
| Wren | `scene.20` | `:388` | I'm Wren. The queen's forester. For what that's worth out here. | I'm Wren, the queen's forester. I'm paid to drive the grey ones off. This one I sit with. |
| Wren | `scene.21` | `:403` | Then I'll wait. I'm good at it. | Then I'll wait. I've had two winters of practice. |
| Wren | `wren.edge` | `:726` | (to the boar first) Quiet today. (to you) Quiet's good. Means tired, not hungry. | (to the boar first) You're quiet today. (to you) Quiet is grand. It means himself is tired, not hungry. |
| Wren | `wren.waiting` | `:727` | Don't tell me. I'll know when you're ready. So will he. | Don't tell me the number. Build your hill up to five, and himself will know before I do. |
| Holt | `holt.wish` | `:742` | A lamp at the landing. Now the late ferry has something to steer by. | A lamp at the Hall's door. A thousand years shut, and now it has a light like any other door. |
| Holt | `holt.arrived` | `:743` | A lamp is a promise. Somebody walks toward it. | Six lamps, and a light at every door. I walked past twice to be sure. Happen I'll stay, if you'll have me. |
| Holt | `holt.chapter3` | `:751` | That one by the bait field. Leave it dark. Some things need the dark. | Leave the bait field dark. Burrowers won't come up under a lamp. I'll not light that one. |
| Gus | `scene.27` | `:525` | Soil is wet, and it rests. That is all it is. Nobody listens to soil. | No miracle, Majesty. You water the ground and rest one row in four. My father did it. Nobody asked him. |
| Gus | `gus.need.bed` | `:713` | Slept in the barn. Barn's fine. Barn's got a draught. | I slept in the barn. I've no quarrel with the barn, only with the draught that lives in it. |
| Gus | `gus.need.lamp` | `:713` | Dark comes early here. Can't see my rows. | It gets dark early under this hill, and I can't hoe a row I can't see. |
| Gus | `gus.wish` | `:714` | Row's resting. Good. Come back in two weeks. You'll see. | That row's resting now. Come back in two weeks and look at the wheat either side of it. |
| Gus | `gus.grey` | `:716` | Field's grey. Pump's still humming in it. Soil's not dead. Soil's tired. | That pump took three crops a year off ground good for one. It's worn out, is all. Rested, it'll come back. |
| Gus | `gus.chapter3` | `:717` | Wet it. Rest it. One row in four. Same as my father did. | There's no trick to it. Water the ground and rest one row in four. A pump can't do the resting for you. |
| Tansy | `tansy.need.bed` | `:733` | I slept with the hive. They don't mind. I do. | I slept beside the hive again. The bees don't mind. I'm the one who wakes up with a stiff neck. |
| Tansy | `tansy.need.lamp` | `:733` | The bees go to bed at dusk. I don't. Light, please. | The bees turn in at dusk and I don't. A wee lamp by the hives would do me fine. |
| Tansy | `tansy.took` | `:735` | You took. The bees knew before I did. I'll say it once. | You set a farm to Take. The bees went quiet before I heard. I've left three valleys over that. |
| Aldric | `aldric.road` | `:797` | Tonight, on the road! You will come? Do come. Bring a... bring a cloak. | Tonight at dusk, on the chapel road, we light a new stretch! You will come, Marked one? Bring a... a cloak. |
| Aldric | `aldric.chapter2` | `:798` | Bless you. Is that... may I... no. No. Bless you. | Bless you, Marked one. Might I see the... no. No, it is not my place. Bless you. |
| Aldric | `aldric.chapter3` | `:799` | The pumps were a gift. One does not... a gift is not... Good day. | Every spring I have blessed those pumps. One does not simply... I shall have to write to someone. |
| Auren | `scene.26` | `:500` | Then I will be a poor sort of lord, and your garden will be wet. | Then I'll be a poor sort of lord, Nan, and your garden will be wet. |
| Auren | `scene.28` | `:544` | Six realms, and not one sword drawn all year. I didn't do that. You did. | Six realms, and not one sword drawn all year. Don't look at me. That was the seven of you. |
| The girl | `scene.24` | `:452` | The fox says you're doing it wrong. | The fox says you're planting them too deep. |
| The girl | `memory.hall.again` | `:667` | Don't let him near the bees. He talks to them. They hate it. | Keep him away from the bees. He makes speeches at them. They can't stand it. |
| The boy | `memory.hall.again` | `:667` | One day there'll be water on every field in this valley. Uphill too. | When I'm king there'll be water on every field in this valley. The uphill ones too. You'll see. |

Two new voiced lines, both Hobb's:

| Conversation | After line | New line |
|---|---|---|
| `scene.1` | `:136` | Forty wards I've sent off with a deed, and I never cried at one. Don't you start me off. |
| `scene.18` | `:357` | Now give us that hand. (turning it over) Well. It's clean, I'll say that for it. |

Every other voiced line in the first half stays as it is. If he chooses the full re-record, the 106 kept lines are rewritten to the same rules, except the ones under "Keep exactly".

## Taste calls for Kausthubh

Each has two options. The first is what this document assumes.

1. **How much to re-record.**
   A: change the 62 first-half lines that sound wrong and keep the 106 that already fit. About 5,770 characters of new clips.
   B: reword every line so nothing of the old voice is left. 168 clips for the first half, 253 for the act.
2. **Tamsin and the glove.**
   A: she gives a plain reason. "They have prayed for that mark for a thousand years. Show it, and they will never leave you be."
   B: she keeps it back, as now. "Why? Later."
3. **Signature sayings.** The handbook quotes "A lamp is a promise. Somebody walks toward it." for Holt and "Soil is wet, and it rests. Nobody listens to soil." for Gus.
   A: replace both with plain talk about lamps and ground, as written above.
   B: keep both as the one soft line each man is allowed.
4. **Dax's name for you.**
   A: "forty-one", the plot number the hall laughed at.
   B: no nickname. He says "you", and only Hobb has a name for you.
5. **How strong the accents are.**
   A: light. One regional word in a line at most, and most lines have none.
   B: stronger. A marker in most lines for Hobb, Wren, Tansy and Holt. This risks caricature and needs his ear on a few clips first.
6. **"Button".** His notes ask for plain names. It is in the opening film and in five voiced lines.
   A: keep it. It is a baby name from the woman who raised you, and only she uses it.
   B: change it to a plainer name, and re-record the film line and those five.
