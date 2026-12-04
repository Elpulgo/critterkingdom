package content_test

import (
	"fmt"
	"io/fs"
	"slices"
	"strings"
	"testing"

	embedded "github.com/Elpulgo/critterkingdom/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// langs are the languages every text must have.
var langs = []i18n.Lang{i18n.Swedish, i18n.English}

// nonInventoryPickups are the things an enemy or a pot may drop that are not
// items in the backpack catalog, such as a heart that refills health on
// touch. Add to it only when a new kind of pickup lands.
var nonInventoryPickups = map[string]bool{"heart": true}

// snackChoices is how many snack icons Snack Time shows, so the catalog must
// hold at least that many snacks.
const snackChoices = 3

// lint returns one human-readable problem per broken reference in c, sorted.
// It returns nil when every reference resolves.
func lint(c content) []string {
	var problems []string
	report := func(format string, args ...any) {
		problems = append(problems, fmt.Sprintf(format, args...))
	}
	for _, q := range c.quests {
		lintQuest(c, q, report)
	}
	lintSnacks(c, report)
	for id, pickup := range c.pickups {
		checkPickup(id, pickup, report)
	}
	for _, id := range c.hats {
		checkHatImage(id, report)
	}
	// The sprite fields of critters and enemies are not checked: both are
	// still drawn in code, so their sprite files do not exist yet. Add a
	// sprite rule when code loads those sprites from files.
	for _, sp := range c.critters {
		lintSpecies(c, sp, report)
	}
	for _, e := range c.enemies {
		lintEnemy(c, e, report)
	}
	for _, d := range c.potDrops {
		checkDrop(c, "pots", d, report)
	}
	for id, r := range c.bosses {
		lintBossReward(c, id, r, report)
	}
	for name, spawns := range c.maps {
		for _, s := range spawns {
			if !knownNPC(c, s.ID) {
				report("map %s: npc %q is not a known NPC (needs a dialogue file and %s in sv and en)", name, s.ID, npcNameKey(s.ID))
			}
			if !slices.Contains(c.villagers, s.ID) {
				report("map %s: npc %q has no art folder sprites/npcs/%s", name, s.ID, s.ID)
			}
		}
	}
	for _, id := range c.villagers {
		// A villager placed on a map that the game cannot show talking is
		// already reported by the map rule above.
		if !knownNPC(c, id) && !placed(c, id) {
			report("villager %s: art folder sprites/npcs/%s has no dialogue file or no %s in sv and en", id, id, npcNameKey(id))
		}
	}
	slices.Sort(problems)
	return problems
}

// lintQuest reports every reference in q that names something that does not
// exist.
func lintQuest(c content, q quest.Definition, report func(string, ...any)) {
	where := "quest " + q.ID
	for _, lang := range langs {
		if q.Title[string(lang)] == "" {
			report("%s: title has no %s text", where, lang)
		}
	}
	checkNPC(c, where, "giver", q.Giver, report)
	if q.Reward.Item != "" {
		checkItem(c, where, "reward item", q.Reward.Item, report)
	}
	for i, s := range q.Steps {
		at := fmt.Sprintf("%s step %d (%s)", where, i, s.Type)
		switch s.Type {
		case quest.Talk:
			checkNPC(c, at, "npc", s.NPC, report)
			if s.Companion != "" && !knownSpecies(c, s.Companion) {
				report("%s: companion %q is not a known species", at, s.Companion)
			}
		case quest.Deliver:
			checkNPC(c, at, "npc", s.NPC, report)
			checkItem(c, at, "item", s.Item, report)
		case quest.Collect:
			checkItem(c, at, "item", s.Item, report)
		case quest.Befriend:
			if !knownSpecies(c, s.Critter) {
				report("%s: critter %q is not a known species", at, s.Critter)
			}
		case quest.Defeat:
			if !slices.ContainsFunc(c.enemies, func(e combat.EnemyDef) bool { return e.ID == s.Enemy }) {
				report("%s: enemy %q is not a known enemy", at, s.Enemy)
			}
		case quest.GoTo:
			// For now a goto target must be an embedded map name, since no
			// code emits EnteredArea for an area or trigger yet. Once area
			// triggers land this rule widens to "a map name or a defined
			// area/trigger id"; do not drop it.
			if _, ok := c.maps[s.Target]; !ok {
				report("%s: target %q is not an embedded map", at, s.Target)
			}
		}
	}
}

// lintSnacks reports an item catalog with too few snacks for Snack Time to
// offer its three icons.
func lintSnacks(c content, report func(string, ...any)) {
	n := 0
	for _, it := range c.items {
		if it.Snack {
			n++
		}
	}
	if n < snackChoices {
		report("item catalog: %d snacks, want at least %d for Snack Time", n, snackChoices)
	}
}

// checkPickup reports the item id when its pickup image names no
// sprites/ui/<pickup>.png, which assets.LoadUIImages would fail to load.
func checkPickup(id, pickup string, report func(string, ...any)) {
	filename := "sprites/ui/" + pickup + ".png"
	if _, err := fs.Stat(embedded.FS, filename); err != nil {
		report("item %s: pickup %q has no image %s", id, pickup, filename)
	}
}

// checkHatImage reports a hat item with no drawing at sprites/hats/<id>.png,
// which assets.LoadHatImages would fail to load.
func checkHatImage(id string, report func(string, ...any)) {
	filename := "sprites/hats/" + id + ".png"
	if _, err := fs.Stat(embedded.FS, filename); err != nil {
		report("item %s: no hat image %s", id, filename)
	}
}

// lintSpecies reports a species whose liked snack is not an item or is an
// item not marked as a snack, whose name or fact lacks text in a language,
// whose habitat has no habitat.<id> string in a language for the sticker
// book, or that has no sticker image for the sticker book.
func lintSpecies(c content, sp critter.Species, report func(string, ...any)) {
	where := "species " + sp.ID
	if c.stickers[sp.ID] == nil {
		report("%s: no sticker image sprites/stickers/%s.png", where, sp.ID)
	}
	if it, ok := c.items[sp.Likes]; !ok {
		report("%s: likes %q is not in the item catalog", where, sp.Likes)
	} else if !it.Snack {
		report("%s: likes %q is not a snack", where, sp.Likes)
	}
	for _, lang := range langs {
		if sp.Name[string(lang)] == "" {
			report("%s: name has no %s text", where, lang)
		}
		if sp.Fact[string(lang)] == "" {
			report("%s: fact has no %s text", where, lang)
		}
		if key := "habitat." + sp.Habitat; c.strings[lang][key] == "" {
			report("%s: habitat %q has no %s string %s", where, sp.Habitat, lang, key)
		}
	}
}

// lintEnemy reports an enemy whose drop is neither an item nor a
// non-inventory pickup, or whose name lacks text in a language.
func lintEnemy(c content, e combat.EnemyDef, report func(string, ...any)) {
	where := "enemy " + e.ID
	for _, d := range e.Drops {
		checkDrop(c, where, d, report)
	}
	name := map[i18n.Lang]string{i18n.Swedish: e.Name.SV, i18n.English: e.Name.EN}
	for _, lang := range langs {
		if name[lang] == "" {
			report("%s: name has no %s text", where, lang)
		}
	}
}

// lintBossReward reports a boss reward whose boss id is not a registered
// boss, whose item is not in the item catalog, or whose weapon combat does
// not know.
func lintBossReward(c content, id string, r combat.BossReward, report func(string, ...any)) {
	where := "boss " + id
	if !slices.Contains(world.BossIDs(), id) {
		report("%s: not a registered boss (one of %s)", where, strings.Join(world.BossIDs(), ", "))
	}
	for _, item := range r.Items {
		checkItem(c, where, "reward item", item, report)
	}
	if r.Weapon != "" && !combat.KnownWeapon(r.Weapon) {
		report("%s: weapon %q is not a known weapon", where, r.Weapon)
	}
}

// checkDrop reports the drop d when it is neither an item nor a
// non-inventory pickup.
func checkDrop(c content, where string, d combat.Drop, report func(string, ...any)) {
	if _, ok := c.items[d.Item]; !ok && !nonInventoryPickups[d.Item] {
		report("%s: drop %q is neither in the item catalog nor a non-inventory pickup", where, d.Item)
	}
}

// checkNPC reports id when it is not a known villager (a dialogue file and
// a name in every language) or when no embedded map places it.
func checkNPC(c content, where, field, id string, report func(string, ...any)) {
	if !knownNPC(c, id) {
		report("%s: %s %q is not a known NPC (needs a dialogue file and %s in sv and en)", where, field, id, npcNameKey(id))
		return
	}
	if !placed(c, id) {
		report("%s: %s %q is not placed on any map", where, field, id)
	}
}

// placed reports whether an embedded map places the villager id.
func placed(c content, id string) bool {
	for _, spawns := range c.maps {
		if slices.ContainsFunc(spawns, func(s world.NPCSpawn) bool { return s.ID == id }) {
			return true
		}
	}
	return false
}

// knownNPC reports whether id is a villager the game can show talking: it
// has a dialogue file and a name in every language.
func knownNPC(c content, id string) bool {
	if _, ok := c.dialogues[id]; !ok {
		return false
	}
	for _, lang := range langs {
		if c.strings[lang][npcNameKey(id)] == "" {
			return false
		}
	}
	return true
}

// knownSpecies reports whether id is a species of critters.json.
func knownSpecies(c content, id string) bool {
	return slices.ContainsFunc(c.critters, func(sp critter.Species) bool { return sp.ID == id })
}

// npcNameKey is the string table key of a villager's name.
func npcNameKey(id string) string { return "npc." + id + ".name" }

// checkItem reports id when the item catalog does not have it.
func checkItem(c content, where, field, id string, report func(string, ...any)) {
	if _, ok := c.items[id]; !ok {
		report("%s: %s %q is not in the item catalog", where, field, id)
	}
}

func TestLint_AQuestNamingSomethingThatDoesNotExistIsReported(t *testing.T) {
	tests := []struct {
		name     string
		breakRef func(c *content, q *quest.Definition)
		want     []string
	}{
		{
			name:     "unknown giver",
			breakRef: func(_ *content, q *quest.Definition) { q.Giver = "grandma_hedgehogg" },
			want: []string{
				`quest missing_hat: giver "grandma_hedgehogg" is not a known NPC (needs a dialogue file and npc.grandma_hedgehogg.name in sv and en)`,
			},
		},
		{
			name:     "unknown talk npc",
			breakRef: func(_ *content, q *quest.Definition) { q.Steps[2].NPC = "grandma_hedgehogg" },
			want: []string{
				`quest missing_hat step 2 (talk): npc "grandma_hedgehogg" is not a known NPC (needs a dialogue file and npc.grandma_hedgehogg.name in sv and en)`,
			},
		},
		{
			name:     "unknown collect item",
			breakRef: func(_ *content, q *quest.Definition) { q.Steps[1].Item = "grandmas_hatt" },
			want: []string{
				`quest missing_hat step 1 (collect): item "grandmas_hatt" is not in the item catalog`,
			},
		},
		{
			name: "unknown deliver npc",
			breakRef: func(_ *content, q *quest.Definition) {
				q.Steps = append(q.Steps, quest.Step{Type: quest.Deliver, Item: "cookie", NPC: "baker_badgerr", Count: 1})
			},
			want: []string{
				`quest missing_hat step 3 (deliver): npc "baker_badgerr" is not a known NPC (needs a dialogue file and npc.baker_badgerr.name in sv and en)`,
			},
		},
		{
			name: "unknown deliver item",
			breakRef: func(_ *content, q *quest.Definition) {
				q.Steps = append(q.Steps, quest.Step{Type: quest.Deliver, Item: "cookiee", NPC: "baker_badger", Count: 1})
			},
			want: []string{
				`quest missing_hat step 3 (deliver): item "cookiee" is not in the item catalog`,
			},
		},
		{
			name:     "unknown reward item",
			breakRef: func(_ *content, q *quest.Definition) { q.Reward.Item = "cookiee" },
			want: []string{
				`quest missing_hat: reward item "cookiee" is not in the item catalog`,
			},
		},
		{
			name: "unknown befriend critter",
			breakRef: func(_ *content, q *quest.Definition) {
				q.Steps = append(q.Steps, quest.Step{Type: quest.Befriend, Critter: "frogg"})
			},
			want: []string{
				`quest missing_hat step 3 (befriend): critter "frogg" is not a known species`,
			},
		},
		{
			name:     "talk step needing a companion that is no species",
			breakRef: func(_ *content, q *quest.Definition) { q.Steps[2].Companion = "fireflyy" },
			want: []string{
				`quest missing_hat step 2 (talk): companion "fireflyy" is not a known species`,
			},
		},
		{
			name: "unknown defeat enemy",
			breakRef: func(_ *content, q *quest.Definition) {
				q.Steps = append(q.Steps, quest.Step{Type: quest.Defeat, Enemy: "sulky_slimee", Count: 1})
			},
			want: []string{
				`quest missing_hat step 3 (defeat): enemy "sulky_slimee" is not a known enemy`,
			},
		},
		{
			name:     "goto target that is no map",
			breakRef: func(_ *content, q *quest.Definition) { q.Steps[0].Target = "medow" },
			want: []string{
				`quest missing_hat step 0 (goto): target "medow" is not an embedded map`,
			},
		},
		{
			name: "quest npc placed on no map",
			breakRef: func(c *content, _ *quest.Definition) {
				for name, spawns := range c.maps {
					c.maps[name] = slices.DeleteFunc(spawns, func(s world.NPCSpawn) bool { return s.ID == "grandma_hedgehog" })
				}
			},
			want: []string{
				`quest missing_hat step 2 (talk): npc "grandma_hedgehog" is not placed on any map`,
				`quest missing_hat: giver "grandma_hedgehog" is not placed on any map`,
			},
		},
		{
			name:     "title without English",
			breakRef: func(_ *content, q *quest.Definition) { delete(q.Title, "en") },
			want:     []string{`quest missing_hat: title has no en text`},
		},
		{
			name:     "title without Swedish",
			breakRef: func(_ *content, q *quest.Definition) { delete(q.Title, "sv") },
			want:     []string{`quest missing_hat: title has no sv text`},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			c := loadContent(t)
			i := slices.IndexFunc(c.quests, func(q quest.Definition) bool { return q.ID == "missing_hat" })
			if i < 0 {
				t.Fatal("the shipped data has no missing_hat quest to break")
			}
			tc.breakRef(&c, &c.quests[i])

			if got := lint(c); !slices.Equal(got, tc.want) {
				t.Errorf("lint() =\n%q\nwant\n%q", got, tc.want)
			}
		})
	}
}

func TestLint_ACritterOrEnemyNamingSomethingThatDoesNotExistIsReported(t *testing.T) {
	tests := []struct {
		name     string
		breakRef func(sp *critter.Species, e *combat.EnemyDef)
		// breakPots, when set, breaks the pot drop table instead.
		breakPots func(pots []combat.Drop)
		want      []string
	}{
		{
			name:     "critter liking an item missing from the catalog",
			breakRef: func(sp *critter.Species, _ *combat.EnemyDef) { sp.Likes = "cookiee" },
			want:     []string{`species frog: likes "cookiee" is not in the item catalog`},
		},
		{
			name:     "critter liking an item that is not a snack",
			breakRef: func(sp *critter.Species, _ *combat.EnemyDef) { sp.Likes = "grandmas_hat" },
			want:     []string{`species frog: likes "grandmas_hat" is not a snack`},
		},
		{
			name:     "enemy dropping an unknown item",
			breakRef: func(_ *critter.Species, e *combat.EnemyDef) { e.Drops[1].Item = "berri" },
			want: []string{
				`enemy sulky_slime: drop "berri" is neither in the item catalog nor a non-inventory pickup`,
			},
		},
		{
			name: "enemy dropping only a heart",
			breakRef: func(_ *critter.Species, e *combat.EnemyDef) {
				e.Drops = []combat.Drop{{Item: "heart", Chance: 1}}
			},
			want: nil,
		},
		{
			name:      "pot dropping an unknown item",
			breakPots: func(pots []combat.Drop) { pots[0].Item = "acorn" },
			want: []string{
				`pots: drop "acorn" is neither in the item catalog nor a non-inventory pickup`,
			},
		},
		{
			name:     "critter name without Swedish",
			breakRef: func(sp *critter.Species, _ *combat.EnemyDef) { delete(sp.Name, "sv") },
			want:     []string{`species frog: name has no sv text`},
		},
		{
			name:     "critter name without English",
			breakRef: func(sp *critter.Species, _ *combat.EnemyDef) { sp.Name["en"] = "" },
			want:     []string{`species frog: name has no en text`},
		},
		{
			name:     "critter fact without Swedish",
			breakRef: func(sp *critter.Species, _ *combat.EnemyDef) { delete(sp.Fact, "sv") },
			want:     []string{`species frog: fact has no sv text`},
		},
		{
			name:     "critter fact without English",
			breakRef: func(sp *critter.Species, _ *combat.EnemyDef) { delete(sp.Fact, "en") },
			want:     []string{`species frog: fact has no en text`},
		},
		{
			name:     "critter habitat without a string in either language",
			breakRef: func(sp *critter.Species, _ *combat.EnemyDef) { sp.Habitat = "forest" },
			want: []string{
				`species frog: habitat "forest" has no en string habitat.forest`,
				`species frog: habitat "forest" has no sv string habitat.forest`,
			},
		},
		{
			name:     "enemy name without Swedish",
			breakRef: func(_ *critter.Species, e *combat.EnemyDef) { e.Name.SV = "" },
			want:     []string{`enemy sulky_slime: name has no sv text`},
		},
		{
			name:     "enemy name without English",
			breakRef: func(_ *critter.Species, e *combat.EnemyDef) { e.Name.EN = "" },
			want:     []string{`enemy sulky_slime: name has no en text`},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			c := loadContent(t)
			si := slices.IndexFunc(c.critters, func(sp critter.Species) bool { return sp.ID == "frog" })
			ei := slices.IndexFunc(c.enemies, func(e combat.EnemyDef) bool { return e.ID == "sulky_slime" })
			if si < 0 || ei < 0 {
				t.Fatal("the shipped data has no frog species or sulky_slime enemy to break")
			}
			if tc.breakRef != nil {
				tc.breakRef(&c.critters[si], &c.enemies[ei])
			}
			if tc.breakPots != nil {
				tc.breakPots(c.potDrops)
			}

			if got := lint(c); !slices.Equal(got, tc.want) {
				t.Errorf("lint() =\n%q\nwant\n%q", got, tc.want)
			}
		})
	}
}

func TestLint_ASpeciesWithoutAStickerImageIsReported(t *testing.T) {
	c := loadContent(t)
	si := slices.IndexFunc(c.critters, func(sp critter.Species) bool { return sp.ID == "frog" })
	if si < 0 {
		t.Fatal("the shipped data has no frog species to copy")
	}
	// A copy of the frog under a new id has valid texts and snack, and no
	// sticker image is exported for it.
	mole := c.critters[si]
	mole.ID = "test_mole"
	c.critters = append(c.critters, mole)
	c.stickers = loadStickers(c.critters)

	want := []string{`species test_mole: no sticker image sprites/stickers/test_mole.png`}
	if got := lint(c); !slices.Equal(got, want) {
		t.Errorf("lint() =\n%q\nwant\n%q", got, want)
	}
}

func TestLint_AHatWithoutAHatImageIsReported(t *testing.T) {
	c := loadContent(t)
	// A hat the catalog would list after the shipped ones, with no drawing
	// exported for it.
	c.hats = append(c.hats, "top_hat")

	want := []string{`item top_hat: no hat image sprites/hats/top_hat.png`}
	if got := lint(c); !slices.Equal(got, want) {
		t.Errorf("lint() =\n%q\nwant\n%q", got, want)
	}
}

func TestLint_AVillagerPlacedOnAMapThatTheGameCannotShowTalkingIsReported(t *testing.T) {
	const want = `map village: npc "mayor_owl" is not a known NPC (needs a dialogue file and npc.mayor_owl.name in sv and en)`
	tests := []struct {
		name     string
		breakRef func(c *content)
	}{
		{
			name:     "no dialogue file",
			breakRef: func(c *content) { delete(c.dialogues, "mayor_owl") },
		},
		{
			name:     "no Swedish name",
			breakRef: func(c *content) { delete(c.strings[i18n.Swedish], "npc.mayor_owl.name") },
		},
		{
			name:     "no English name",
			breakRef: func(c *content) { c.strings[i18n.English]["npc.mayor_owl.name"] = "" },
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			c := loadContent(t)
			if !slices.ContainsFunc(c.maps["village"], func(s world.NPCSpawn) bool { return s.ID == "mayor_owl" }) {
				t.Fatal("the shipped village does not place mayor_owl to break")
			}
			// Mayor Owl also gives The Sleepy Tree; leave out the quests that
			// name them so only the map rule under test reports.
			c.quests = slices.DeleteFunc(c.quests, func(q quest.Definition) bool {
				return q.Giver == "mayor_owl" || slices.ContainsFunc(q.Steps, func(s quest.Step) bool { return s.NPC == "mayor_owl" })
			})
			tc.breakRef(&c)

			if got := lint(c); !slices.Equal(got, []string{want}) {
				t.Errorf("lint() =\n%q\nwant\n%q", got, []string{want})
			}
		})
	}
}

func TestLint_ACatalogWithFewerThanThreeSnacksIsReported(t *testing.T) {
	c := loadContent(t)
	nut, ok := c.items["nut"]
	if !ok || !nut.Snack {
		t.Fatal("the shipped catalog has no nut snack to unmark")
	}
	nut.Snack = false
	c.items["nut"] = nut
	// The species that like nuts would now also be reported; their own snack
	// check is the "critter liking an item that is not a snack" case.
	c.critters = slices.DeleteFunc(c.critters, func(sp critter.Species) bool { return sp.Likes == "nut" })

	want := []string{`item catalog: 2 snacks, want at least 3 for Snack Time`}
	if got := lint(c); !slices.Equal(got, want) {
		t.Errorf("lint() =\n%q\nwant\n%q", got, want)
	}
}

func TestLint_AnItemNamingSomethingThatDoesNotExistIsReported(t *testing.T) {
	tests := []struct {
		name     string
		breakRef func(c *content)
		want     []string
	}{
		{
			name:     "pickup naming no image",
			breakRef: func(c *content) { c.pickups["berry"] = "icons/berri_64" },
			want:     []string{`item berry: pickup "icons/berri_64" has no image sprites/ui/icons/berri_64.png`},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			c := loadContent(t)
			tc.breakRef(&c)

			if got := lint(c); !slices.Equal(got, tc.want) {
				t.Errorf("lint() =\n%q\nwant\n%q", got, tc.want)
			}
		})
	}
}

func TestLint_AVillagerMissingItsArtDialogueOrNameIsReported(t *testing.T) {
	// hare is a villager with an art folder that no map places, given
	// everything the game needs to show it talking except what a case
	// leaves out.
	hare := func(c *content) {
		c.villagers = append(c.villagers, "hare_postman")
		c.dialogues["hare_postman"] = c.dialogues["mayor_owl"]
		c.strings[i18n.Swedish]["npc.hare_postman.name"] = "Brevbäraren Hare"
		c.strings[i18n.English]["npc.hare_postman.name"] = "Hare the Postman"
	}
	tests := []struct {
		name     string
		breakRef func(c *content)
		want     []string
	}{
		{
			name: "villager placed on a map without an art folder",
			breakRef: func(c *content) {
				c.villagers = slices.DeleteFunc(c.villagers, func(id string) bool { return id == "mayor_owl" })
			},
			want: []string{`map village: npc "mayor_owl" has no art folder sprites/npcs/mayor_owl`},
		},
		{
			name:     "art folder with a dialogue file and both names",
			breakRef: hare,
			want:     nil,
		},
		{
			name: "art folder without a dialogue file",
			breakRef: func(c *content) {
				hare(c)
				delete(c.dialogues, "hare_postman")
			},
			want: []string{`villager hare_postman: art folder sprites/npcs/hare_postman has no dialogue file or no npc.hare_postman.name in sv and en`},
		},
		{
			name: "art folder without a Swedish name",
			breakRef: func(c *content) {
				hare(c)
				delete(c.strings[i18n.Swedish], "npc.hare_postman.name")
			},
			want: []string{`villager hare_postman: art folder sprites/npcs/hare_postman has no dialogue file or no npc.hare_postman.name in sv and en`},
		},
		{
			name: "art folder without an English name",
			breakRef: func(c *content) {
				hare(c)
				c.strings[i18n.English]["npc.hare_postman.name"] = ""
			},
			want: []string{`villager hare_postman: art folder sprites/npcs/hare_postman has no dialogue file or no npc.hare_postman.name in sv and en`},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			c := loadContent(t)
			if !slices.Contains(c.villagers, "mayor_owl") || c.dialogues["mayor_owl"] == nil {
				t.Fatal("the shipped data has no mayor_owl villager with art and dialogue to copy or break")
			}
			tc.breakRef(&c)

			if got := lint(c); !slices.Equal(got, tc.want) {
				t.Errorf("lint() =\n%q\nwant\n%q", got, tc.want)
			}
		})
	}
}

func TestLint_ABossRewardNamingSomethingThatDoesNotExistIsReported(t *testing.T) {
	tests := []struct {
		name     string
		breakRef func(rewards map[string]combat.BossReward)
		want     []string
	}{
		{
			name: "reward for a boss that is not registered",
			breakRef: func(rewards map[string]combat.BossReward) {
				rewards["grumbling_grubb"] = rewards["grumbling_grub"]
			},
			want: []string{`boss grumbling_grubb: not a registered boss (one of bristlecone, cranky_crab, grumbling_grub, queen_grumblebee)`},
		},
		{
			name: "reward item missing from the catalog",
			breakRef: func(rewards map[string]combat.BossReward) {
				rewards["cranky_crab"] = combat.BossReward{Items: []string{"glow_seed", "big_petall"}}
			},
			want: []string{`boss cranky_crab: reward item "big_petall" is not in the item catalog`},
		},
		{
			name: "unknown weapon",
			breakRef: func(rewards map[string]combat.BossReward) {
				r := rewards["grumbling_grub"]
				r.Weapon = "sturdy_stik"
				rewards["grumbling_grub"] = r
			},
			want: []string{`boss grumbling_grub: weapon "sturdy_stik" is not a known weapon`},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			c := loadContent(t)
			if _, ok := c.bosses["grumbling_grub"]; !ok {
				t.Fatal("the shipped data has no grumbling_grub reward to break")
			}
			tc.breakRef(c.bosses)

			if got := lint(c); !slices.Equal(got, tc.want) {
				t.Errorf("lint() =\n%q\nwant\n%q", got, tc.want)
			}
		})
	}
}
