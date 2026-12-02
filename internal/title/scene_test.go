package title_test

import (
	"maps"
	"strings"
	"sync"
	"testing"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/title"
)

// The screen is a 1024x768 tablet at unit 1.
const screenW, screenH, unit = 1024, 768, 1

var (
	pip  = save.Critter{Name: "Pip", Species: "fox", Colour: "orange"}
	nova = save.Critter{Name: "Nova", Species: "hedgehog", Colour: "grey"}
)

// started records the calls to the scene's start callback.
type started struct {
	calls   int
	slot    int
	critter save.Critter
}

func (s *started) start(slot int, c save.Critter) {
	s.calls++
	s.slot, s.critter = slot, c
}

// newScene opens the title on store, showing every text through lookup.
func newScene(t *testing.T, store save.Store, lookup func(string) string, opts ...title.Option) (*title.Scene, *started) {
	t.Helper()
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	got := &started{}
	opts = append([]title.Option{title.WithImages(uiImages(t)), title.WithCritters(assets.LoadCharacter, assets.LoadCharacterImages)}, opts...)
	s, err := title.NewScene(font, store, lookup, nil, got.start, opts...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s, got
}

// loadUIImages decodes the game's interface images once for all the tests.
var loadUIImages = sync.OnceValues(func() (map[string]*ebiten.Image, error) {
	items, err := assets.LoadItems()
	if err != nil {
		return nil, err
	}
	images, err := assets.LoadUIImages(items)
	if err != nil {
		return nil, err
	}
	ready := make(map[string]*ebiten.Image, len(images))
	for name, img := range images {
		ready[name] = ebiten.NewImageFromImage(img)
	}
	return ready, nil
})

// uiImages returns a copy of the game's interface images, as the game
// gives them to the title.
func uiImages(t *testing.T) map[string]*ebiten.Image {
	t.Helper()
	images, err := loadUIImages()
	if err != nil {
		t.Fatalf("LoadUIImages: %v", err)
	}
	return maps.Clone(images)
}

// useStrings installs the game's string tables, starting in Swedish, for
// the length of the test.
func useStrings(t *testing.T) {
	t.Helper()
	cat, err := assets.LoadStrings()
	if err != nil {
		t.Fatalf("LoadStrings: %v", err)
	}
	i18n.Use(cat)
	t.Cleanup(func() { i18n.Use(nil) })
}

func fill(t *testing.T, store save.Store, n int, c save.Critter) {
	t.Helper()
	key, err := save.SlotKey(n)
	if err != nil {
		t.Fatalf("SlotKey(%d): %v", n, err)
	}
	if err := save.Write(store, key, save.SaveGame{Critter: c}); err != nil {
		t.Fatalf("write slot %d: %v", n, err)
	}
}

func setLastSlot(t *testing.T, store save.Store, n int) {
	t.Helper()
	if err := save.WriteSettings(store, save.Settings{LastSlot: n}); err != nil {
		t.Fatalf("WriteSettings: %v", err)
	}
}

// step runs one tick with the input in.
func step(t *testing.T, s *title.Scene, in engine.Input) {
	t.Helper()
	f := engine.Frame{Input: in, DT: 1.0 / 60, ScreenW: screenW, ScreenH: screenH, Unit: unit}
	if err := s.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

// tap is a tap on the centre of the button of kind and index on screen.
func tap(t *testing.T, screen title.Screen, kind title.Kind, index int) engine.Input {
	t.Helper()
	for _, b := range title.Layout(screenW, screenH, unit, screen, counts()).Buttons {
		if b.Kind == kind && b.Index == index {
			return engine.Input{Tap: true, TapAt: b.Rect.Min.Add(b.Rect.Max).Scale(0.5)}
		}
	}
	t.Fatalf("screen %d has no button of kind %d with index %d", screen, kind, index)
	return engine.Input{}
}

func TestScene_OneTapOrPawOnHomeStartsTheLastPlayedSlotsCritter(t *testing.T) {
	cases := []struct {
		name string
		in   func(t *testing.T) engine.Input
	}{
		{"tap on Continue", func(t *testing.T) engine.Input { return tap(t, title.Home, title.ButtonContinue, 0) }},
		{"paw", func(*testing.T) engine.Input { return engine.Input{Paw: true} }},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := save.FileStore{Dir: t.TempDir()}
			fill(t, store, 1, pip)
			fill(t, store, 3, nova)
			setLastSlot(t, store, 3)
			s, got := newScene(t, store, i18n.T)

			step(t, s, tc.in(t))

			if got.calls != 1 || got.slot != 3 || got.critter != nova {
				t.Fatalf("start called %d times, last with slot %d and %+v; want once with slot 3 and %+v",
					got.calls, got.slot, got.critter, nova)
			}
		})
	}
}

func TestScene_TappingThroughANewGameOnAnEmptySlotStartsWithThoseChoicesAndFillsTheSlot(t *testing.T) {
	store := save.FileStore{Dir: t.TempDir()}
	s, got := newScene(t, store, i18n.T)

	step(t, s, tap(t, title.Slots, title.ButtonSlot, 1))      // slot 2
	step(t, s, tap(t, title.Species, title.ButtonSpecies, 1)) // bunny
	step(t, s, tap(t, title.Colour, title.ButtonCoat, 2))     // pink
	if got.calls != 0 {
		t.Fatalf("start called before the name was picked")
	}
	step(t, s, tap(t, title.Name, title.ButtonName, 5)) // Luna

	want := save.Critter{Name: "Luna", Species: "bunny", Colour: "pink"}
	if got.calls != 1 || got.slot != 2 || got.critter != want {
		t.Fatalf("start called %d times, last with slot %d and %+v; want once with slot 2 and %+v",
			got.calls, got.slot, got.critter, want)
	}
	slot := save.ReadSlots(store)[1]
	if slot.State != save.SlotFilled || slot.Critter != want {
		t.Fatalf("slot 2 in the store is %+v, want filled with %+v", slot, want)
	}
}

func TestScene_TypeANameOnATabletAsksThePromptAndACancelKeepsTheNameScreen(t *testing.T) {
	cases := []struct {
		name string
		// answer is what the prompt gives back; ok false is a cancel.
		answer string
		ok     bool
		// then is tapped after the prompt; -1 taps nothing.
		then int
		want save.Critter
	}{
		{name: "a name given in the prompt starts the game with it", answer: "  Måns ", ok: true, then: -1,
			want: save.Critter{Name: "Måns", Species: "hedgehog", Colour: "brown"}},
		{name: "a cancelled prompt leaves the preset names to pick from", ok: false, then: 1,
			want: save.Critter{Name: "Nova", Species: "hedgehog", Colour: "brown"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := save.FileStore{Dir: t.TempDir()}
			// The prompt stands in for the browser's window.prompt.
			asked := 0
			ask := func(string) (string, bool) { asked++; return tc.answer, tc.ok }
			s, got := newScene(t, store, i18n.T, title.WithNamePrompt(ask))
			step(t, s, tap(t, title.Slots, title.ButtonSlot, 0))
			step(t, s, tap(t, title.Species, title.ButtonSpecies, 2)) // hedgehog
			step(t, s, tap(t, title.Colour, title.ButtonCoat, 0))     // brown

			step(t, s, tap(t, title.Name, title.ButtonTypeName, 0))
			if asked != 1 {
				t.Fatalf("the prompt was asked %d times, want once", asked)
			}
			if !tc.ok && got.calls != 0 {
				t.Fatalf("a cancelled prompt started the game with %+v", got.critter)
			}
			if tc.then >= 0 {
				step(t, s, tap(t, title.Name, title.ButtonName, tc.then))
			}

			if got.calls != 1 || got.slot != 1 || got.critter != tc.want {
				t.Fatalf("start called %d times, last with slot %d and %+v; want once with slot 1 and %+v",
					got.calls, got.slot, got.critter, tc.want)
			}
		})
	}
}

func TestScene_TappingTheEnglishFlagSwitchesTheLanguageAndStoresIt(t *testing.T) {
	useStrings(t)
	store := save.FileStore{Dir: t.TempDir()}
	s, got := newScene(t, store, i18n.T)

	step(t, s, tap(t, title.Slots, title.ButtonFlag, 1))

	if lang := i18n.Language(); lang != i18n.English {
		t.Errorf("language is %q after tapping the English flag, want %q", lang, i18n.English)
	}
	st, err := save.ReadSettings(store)
	if err != nil {
		t.Fatalf("ReadSettings: %v", err)
	}
	if st.Lang != "en" {
		t.Errorf("settings hold language %q, want %q", st.Lang, "en")
	}
	if got.calls != 0 {
		t.Errorf("tapping a flag started a game")
	}
}

func TestScene_EveryTextItShowsIsInBothStringTables(t *testing.T) {
	tables, err := assets.LoadStringTables()
	if err != nil {
		t.Fatalf("LoadStringTables: %v", err)
	}
	used := map[string]bool{}
	record := func(key string) string {
		used[key] = true
		return key
	}
	img := ebiten.NewImage(screenW, screenH)
	draw := func(s *title.Scene) { s.DrawUI(img, engine.UI{Unit: unit}) }

	// Slots: no slot can be continued.
	empty, _ := newScene(t, save.FileStore{Dir: t.TempDir()}, record)
	draw(empty)

	// Home, then every new critter step on the empty slot 2, typing a
	// name included, then back to Species to see a second species' coats.
	store := save.FileStore{Dir: t.TempDir()}
	fill(t, store, 1, pip)
	s, _ := newScene(t, store, record)
	draw(s)
	for _, in := range []engine.Input{
		tap(t, title.Home, title.ButtonSlot, 1),
		tap(t, title.Species, title.ButtonSpecies, 2),
		tap(t, title.Colour, title.ButtonCoat, 0),
		tap(t, title.Name, title.ButtonTypeName, 0),
	} {
		step(t, s, in)
		draw(s)
	}

	for _, key := range []string{"ui.title", "ui.title.continue", "ui.title.pick_species",
		"ui.title.pick_colour", "ui.title.pick_name", "ui.title.type_name",
		"ui.title.species.fox", "ui.title.species.bunny", "ui.title.species.hedgehog"} {
		if !used[key] {
			t.Errorf("drawing every screen never showed %q", key)
		}
	}
	for key := range used {
		for _, lang := range []i18n.Lang{i18n.Swedish, i18n.English} {
			if tables[lang][key] == "" {
				t.Errorf("the title shows %q, which has no text in %s.json", key, lang)
			}
		}
	}
}

func TestScene_ATitleMissingOneOfItsImagesIsRefusedWithThatImagesName(t *testing.T) {
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	for _, name := range []string{"panel", "button", "button_pressed", "logo", "icons/flag_sv_64", "icons/flag_en_64", "arrow_next"} {
		t.Run(name, func(t *testing.T) {
			images := uiImages(t)
			delete(images, name)

			s, err := title.NewScene(font, save.FileStore{Dir: t.TempDir()}, i18n.T, nil, func(int, save.Critter) {},
				title.WithImages(images), title.WithCritters(assets.LoadCharacter, assets.LoadCharacterImages))

			if s != nil || err == nil || !strings.Contains(err.Error(), `"`+name+`"`) {
				t.Fatalf("NewScene without %q gave scene %v and error %v; want no scene and an error naming it", name, s != nil, err)
			}
		})
	}
}
