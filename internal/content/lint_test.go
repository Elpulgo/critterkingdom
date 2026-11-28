package content_test

import (
	"fmt"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// langs are the languages every text must have.
var langs = []i18n.Lang{i18n.Swedish, i18n.English}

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
		case quest.Deliver:
			checkNPC(c, at, "npc", s.NPC, report)
			checkItem(c, at, "item", s.Item, report)
		case quest.Collect:
			checkItem(c, at, "item", s.Item, report)
		case quest.Befriend:
			if !slices.ContainsFunc(c.critters, func(sp critter.Species) bool { return sp.ID == s.Critter }) {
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

// checkNPC reports id when it is not a known villager (a dialogue file and
// a name in every language) or when no embedded map places it.
func checkNPC(c content, where, field, id string, report func(string, ...any)) {
	key := "npc." + id + ".name"
	_, hasDialogue := c.dialogues[id]
	named := true
	for _, lang := range langs {
		if c.strings[lang][key] == "" {
			named = false
		}
	}
	if !hasDialogue || !named {
		report("%s: %s %q is not a known NPC (needs a dialogue file and %s in sv and en)", where, field, id, key)
		return
	}
	for _, spawns := range c.maps {
		if slices.ContainsFunc(spawns, func(s world.NPCSpawn) bool { return s.ID == id }) {
			return
		}
	}
	report("%s: %s %q is not placed on any map", where, field, id)
}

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
