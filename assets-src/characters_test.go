package assetssrc_test

import (
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/critter"
)

// characterRules are what `make art` and the rigs need from the character
// drawings in one folder: the views each drawing has, side by side on the
// page left to right, and the parts each view must have.
type characterRules struct {
	views []string
	parts map[string][]string // required part names by view
}

// playableParts are the part names of the playable critters' rig, which the
// villagers share; the up view shows no eyes.
var (
	playableBack  = []string{"tail", "body", "foot_left", "foot_right", "ear_left", "ear_right", "head"}
	playableFront = append(slices.Clone(playableBack), "eyes", "eyes_closed", "eyes_happy")
)

// characterFolders are the folders under assets-src whose drawings are
// characters, exported part by part, with their rules. The critters folder
// holds the playable and the wild critters, so it only asks for the parts
// both have.
var characterFolders = map[string]characterRules{
	"sprites/critters/": {
		views: []string{"down", "up", "side"},
		parts: map[string][]string{"down": {"body", "eyes"}, "up": {"body"}, "side": {"body", "eyes"}},
	},
	"sprites/npcs/": {
		views: []string{"down", "up", "side"},
		parts: map[string][]string{"down": playableFront, "up": playableBack, "side": playableFront},
	},
	"sprites/enemies/": {
		views: []string{"down"},
		parts: map[string][]string{"down": {"body", "eyes", "brows", "mouth", "mouth_happy"}},
	},
}

// characterRulesFor returns the rules for the drawing at slash path rel, and
// whether it is a character drawing at all.
func characterRulesFor(rel string) (characterRules, bool) {
	for folder, rules := range characterFolders {
		if strings.HasPrefix(rel, folder) {
			return rules, true
		}
	}
	return characterRules{}, false
}

// partID matches the ids the exporter reads as a view's part, pivot or feet
// marker (tools/art/artexport/sheet.go).
var partID = regexp.MustCompile(`^(down|up|side)_[a-z0-9_]+$`)

// characterView is what a character drawing holds for one view.
type characterView struct {
	feet   bool
	parts  map[string]bool // full ids
	pivots []string        // full ids, in drawing order
}

// checkCharacter returns the problems with the part structure of the
// character drawing at path, whose manifest page size is size.
func checkCharacter(path string, size worldSize, rules characterRules) []string {
	var problems []string
	if size.w != len(rules.views)*size.h {
		problems = append(problems, fmt.Sprintf(
			"page is %d by %d world px, want %d views (%s) side by side in %d px boxes: %d by %d",
			size.w, size.h, len(rules.views), strings.Join(rules.views, ", "), size.h, len(rules.views)*size.h, size.h))
	}

	f, err := os.Open(path)
	if err != nil {
		return append(problems, err.Error())
	}
	defer f.Close()

	views := make(map[string]*characterView)
	idCount := make(map[string]int)
	var ids []string
	// owners holds, for each open element, the innermost <view>_ id at or
	// above it, or "" when there is none.
	owners := []string{""}
	dec := xml.NewDecoder(f)
	for {
		tok, err := dec.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return append(problems, "not well-formed XML: "+err.Error())
		}
		if _, ok := tok.(xml.EndElement); ok {
			owners = owners[:len(owners)-1]
			continue
		}
		start, ok := tok.(xml.StartElement)
		if !ok {
			continue
		}
		owner := owners[len(owners)-1]
		id := ""
		for _, a := range start.Attr {
			if a.Name.Space == "" && a.Name.Local == "id" {
				id = a.Value
			}
		}
		if id == "" {
			owners = append(owners, owner)
			continue
		}
		if idCount[id] == 0 {
			ids = append(ids, id)
		}
		idCount[id]++
		if !partID.MatchString(id) {
			owners = append(owners, owner)
			continue
		}
		owners = append(owners, id)
		if owner != "" {
			problems = append(problems, fmt.Sprintf(
				"%q sits inside %q; make art exports every <view>_ id as its own part, so keep parts and markers out of each other", id, owner))
		}
		name, rest, _ := strings.Cut(id, "_")
		v := views[name]
		if v == nil {
			v = &characterView{parts: make(map[string]bool)}
			views[name] = v
		}
		switch {
		case rest == "feet":
			v.feet = true
		case strings.HasSuffix(rest, "_pivot"):
			v.pivots = append(v.pivots, id)
		default:
			v.parts[id] = true
		}
	}

	for _, id := range ids {
		if n := idCount[id]; n > 1 {
			problems = append(problems, fmt.Sprintf("id %q is used %d times; ids must be unique", id, n))
		}
	}
	for _, name := range []string{"down", "up", "side"} {
		v := views[name]
		if v == nil {
			if slices.Contains(rules.views, name) {
				problems = append(problems, fmt.Sprintf("no %q view (no %s_ ids); want the views %s",
					name, name, strings.Join(rules.views, ", ")))
			}
			continue
		}
		if len(v.parts) == 0 {
			problems = append(problems, fmt.Sprintf("view %q has no parts", name))
		} else if !v.feet {
			problems = append(problems, fmt.Sprintf("view %q has parts but no %q marker", name, name+"_feet"))
		}
		for _, pivot := range v.pivots {
			if part := strings.TrimSuffix(pivot, "_pivot"); !v.parts[part] {
				problems = append(problems, fmt.Sprintf("pivot %q has no part %q", pivot, part))
			}
		}
		for _, part := range rules.parts[name] {
			if id := name + "_" + part; !v.parts[id] {
				problems = append(problems, fmt.Sprintf("no part %q; every drawing in this folder needs it", id))
			}
		}
	}
	return problems
}

func TestCharacters_LintRejectsDrawingsThatBreakMakeArtOrTheRig(t *testing.T) {
	palette := loadPalette(t, "palettes/endesga_32.gpl")
	critter := "sprites/critters/critter.svg"
	enemy := "sprites/enemies/enemy.svg"
	npc := "sprites/npcs/npc.svg"
	// A wild critter in a 16 px box: three views 128 px wide side by side.
	critterSize := worldSize{48, 16}
	critterOnly := map[string]worldSize{critter: critterSize}
	enemyOnly := map[string]worldSize{enemy: {24, 24}}
	critterPage := func(body string) string { return page(384, 128, body) }
	// wellFormedCritter has every view, feet marker and part a critter needs.
	wellFormedCritter := charView("down", "body", "eyes") + charView("up", "body") + charView("side", "body", "eyes")

	tests := []struct {
		name     string
		manifest map[string]worldSize
		files    map[string]string
		want     string // a substring of the single problem expected; "" for none
	}{
		{
			name:     "a critter, an enemy and a villager with every view, marker and part they need pass",
			manifest: map[string]worldSize{critter: critterSize, enemy: {24, 24}, npc: {96, 32}},
			files: map[string]string{
				critter: critterPage(wellFormedCritter),
				enemy:   page(192, 192, charView("down", "body", "eyes", "brows", "mouth", "mouth_happy")+charMarker("down_body_pivot")),
				npc: page(768, 256,
					charView("down", "tail", "body", "foot_left", "foot_right", "ear_left", "ear_right", "head", "eyes", "eyes_closed", "eyes_happy")+
						charView("up", "tail", "body", "foot_left", "foot_right", "ear_left", "ear_right", "head")+
						charView("side", "tail", "body", "foot_left", "foot_right", "ear_left", "ear_right", "head", "eyes", "eyes_closed", "eyes_happy")),
			},
		},
		{
			name:     "a view without its feet anchor is rejected",
			manifest: critterOnly,
			files: map[string]string{critter: critterPage(
				charShape("down_body") + charShape("down_eyes") + charView("up", "body") + charView("side", "body", "eyes"))},
			want: `view "down" has parts but no "down_feet" marker`,
		},
		{
			name:     "a pivot whose part does not exist is rejected",
			manifest: critterOnly,
			files:    map[string]string{critter: critterPage(wellFormedCritter + charMarker("down_tail_pivot"))},
			want:     `pivot "down_tail_pivot" has no part "down_tail"`,
		},
		{
			name:     "a part id nested inside another part is rejected",
			manifest: critterOnly,
			files: map[string]string{critter: critterPage(
				charMarker("down_feet") + charShape("down_body") + `<g id="down_head">` + charShape("down_eyes") + `</g>` +
					charView("up", "body") + charView("side", "body", "eyes"))},
			want: `"down_eyes" sits inside "down_head"`,
		},
		{
			name:     "an id used twice is rejected",
			manifest: critterOnly,
			files:    map[string]string{critter: critterPage(wellFormedCritter + charShape("side_body"))},
			want:     `id "side_body" is used 2 times`,
		},
		{
			name:     "a critter without eyes in its down view is rejected",
			manifest: critterOnly,
			files:    map[string]string{critter: critterPage(charView("down", "body") + charView("up", "body") + charView("side", "body", "eyes"))},
			want:     `no part "down_eyes"`,
		},
		{
			name:     "an enemy without the happy mouth for when it is defeated is rejected",
			manifest: enemyOnly,
			files:    map[string]string{enemy: page(192, 192, charView("down", "body", "eyes", "brows", "mouth"))},
			want:     `no part "down_mouth_happy"`,
		},
		{
			name:     "a three-view character missing its up view is rejected",
			manifest: critterOnly,
			files:    map[string]string{critter: critterPage(charView("down", "body", "eyes") + charView("side", "body", "eyes"))},
			want:     `no "up" view`,
		},
		{
			name:     "a view with markers but no parts is rejected",
			manifest: enemyOnly,
			files: map[string]string{enemy: page(192, 192,
				charView("down", "body", "eyes", "brows", "mouth", "mouth_happy")+charMarker("up_feet"))},
			want: `view "up" has no parts`,
		},
		{
			name:     "a three-view character on a page one box wide is rejected",
			manifest: map[string]worldSize{critter: {16, 16}},
			files:    map[string]string{critter: page(128, 128, wellFormedCritter)},
			want:     "page is 16 by 16 world px, want 3 views (down, up, side) side by side in 16 px boxes: 48 by 16",
		},
		{
			name:     "a character with no 8 px outline is rejected like a prop",
			manifest: critterOnly,
			files:    map[string]string{critter: critterPage(strings.ReplaceAll(wellFormedCritter, charOutline, `fill="#f77622"`))},
			want:     "no shape has an 8 px outline",
		},
		{
			name:     "a character outlined in ink is rejected like a prop",
			manifest: critterOnly,
			files: map[string]string{critter: critterPage(wellFormedCritter +
				`<circle cx="64" cy="64" r="20" fill="#f77622" stroke="#181425" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>`)},
			want: `stroke="#181425": characters are never outlined in ink or black`,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			root := t.TempDir()
			for rel, content := range tc.files {
				p := filepath.Join(root, filepath.FromSlash(rel))
				if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
					t.Fatal(err)
				}
				if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
					t.Fatal(err)
				}
			}

			problems := lintArt(t, root, tc.manifest, palette)

			if tc.want == "" {
				if len(problems) != 0 {
					t.Fatalf("problems = %q, want none", problems)
				}
				return
			}
			if len(problems) != 1 || !strings.Contains(problems[0], tc.want) {
				t.Fatalf("problems = %q, want exactly one containing %q", problems, tc.want)
			}
		})
	}
}

// charOutline is a fill with the 8 px round outline in its darker pair.
const charOutline = `fill="#f77622" stroke="#be4a2f" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"`

// charShape returns an outlined part with the given id.
func charShape(id string) string {
	return fmt.Sprintf(`<circle id=%q cx="64" cy="64" r="40" %s/>`, id, charOutline)
}

// charMarker returns a feet or pivot marker circle with the given id.
func charMarker(id string) string {
	return fmt.Sprintf(`<circle id=%q cx="64" cy="120" r="2" fill="#262b44"/>`, id)
}

// charView returns a view's group: its feet marker and an outlined part for
// each name.
func charView(view string, parts ...string) string {
	body := charMarker(view + "_feet")
	for _, p := range parts {
		body += charShape(view + "_" + p)
	}
	return fmt.Sprintf(`<g id="view_%s">%s</g>`, view, body)
}

// speciesWithoutDrawings returns a problem naming each species in species
// that has no character drawing at root/sprites/<sprite>.svg, the source
// `make art` exports to the sprite the game loads for it.
func speciesWithoutDrawings(root string, species []critter.Species) []string {
	var problems []string
	for _, sp := range species {
		rel := "sprites/" + sp.Sprite + ".svg"
		if _, err := os.Stat(filepath.Join(root, filepath.FromSlash(rel))); err != nil {
			problems = append(problems, fmt.Sprintf("species %q (sprite %q) has no drawing at %s", sp.ID, sp.Sprite, rel))
		}
	}
	return problems
}

func TestCharacters_EveryCritterSpeciesHasADrawing(t *testing.T) {
	data, err := os.ReadFile("../assets/critters.json")
	if err != nil {
		t.Fatal(err)
	}
	species, err := critter.LoadSpecies(data)
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range speciesWithoutDrawings(".", species) {
		t.Error(p)
	}
}

func TestCharacters_ASpeciesWithoutADrawingIsReportedByID(t *testing.T) {
	root := t.TempDir()
	dir := filepath.Join(root, "sprites", "critters")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "frog.svg"), []byte(page(384, 128, "")), 0o644); err != nil {
		t.Fatal(err)
	}
	species := []critter.Species{
		{ID: "frog", Sprite: "critters/frog"},
		{ID: "newt", Sprite: "critters/newt"},
	}

	problems := speciesWithoutDrawings(root, species)

	want := `species "newt" (sprite "critters/newt") has no drawing at sprites/critters/newt.svg`
	if len(problems) != 1 || problems[0] != want {
		t.Fatalf("problems = %q, want only %q", problems, want)
	}
}
