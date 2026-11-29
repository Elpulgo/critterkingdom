package title

import (
	"errors"
	"fmt"
	"image"
	"log"
	"slices"
	"unicode"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/inpututil"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/avatar"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// TapSound is the sound effect a title button plays when it is pressed.
const TapSound = "menu_tap"

// flagLangs are the languages of the flags, left to right: Swedish, the
// game's first language, then English.
var flagLangs = [FlagCount]i18n.Lang{i18n.Swedish, i18n.English}

// Sounds plays sound effects; *audio.Manager is one.
type Sounds interface {
	PlaySound(name string)
}

// Scene is the title screen. It is the base scene of the stack while it is
// up, and modal, so the touch pad and the paw button stay away.
//
// A tap on a button presses it. Move steps a highlight through the screen's
// buttons in the layout's order, Continue first on Home, and Paw presses the
// highlighted one. Menu steps one screen back. Every press plays TapSound,
// except on a slot that cannot be read, which does nothing.
//
// On the Name screen the type-a-name button asks for a name through the
// prompt given with WithNamePrompt, the browser's own text prompt in the
// browser build: a name given there is confirmed, and a cancelled prompt
// leaves the Name screen up. Without a prompt the button starts typing on a
// hardware keyboard: typed characters and Backspace edit the name, and Enter
// or a second press of the button confirms it. While typing, Move and Paw
// are ignored, so the letters W, A, S, D and E and the space bar type rather
// than steer or press.
//
// Once the model yields a result, start is called once with the slot and
// the critter, and every further Update does nothing.
type Scene struct {
	model  *Model
	text   func(key string) string
	sounds Sounds
	start  func(slot int, c save.Critter)
	// askName asks for a name in a prompt of the platform's own, or is nil
	// when names are typed on a hardware keyboard.
	askName func(message string) (name string, ok bool)

	// highlight is the index of the highlighted button in the current
	// screen's Page.Buttons; it goes back to the first on a new screen.
	highlight int
	// shown is the screen the highlight belongs to.
	shown Screen
	// lastMove is the last tick's Move, so a held direction steps once.
	lastMove geom.Vec

	// typing is true while a name is being typed, and typed holds it.
	typing bool
	typed  []rune

	started bool

	logoFace, headingFace, labelFace, nameFace *text.GoTextFace

	// images are the interface images given with WithImages, and panel,
	// button and buttonPressed the panel and button images cut for
	// stretching.
	images                       map[string]*ebiten.Image
	panel, button, buttonPressed ui.NineSlice

	// loadCharacter and loadImages are the loaders given with WithCritters.
	// characters holds each playable species' character and parts its
	// part images as exported, both loaded by NewScene, and previews the
	// coat-swapped images ready to draw, made the first time a species and
	// coat is drawn, keyed by previewKey.
	loadCharacter world.CharacterLoader
	loadImages    world.CharacterImageLoader
	characters    map[string]anim.Character
	parts         map[string]map[string]image.Image
	previews      map[string]map[string]*ebiten.Image
}

// A Scene is a base scene of the stack.
var _ engine.Scene = (*Scene)(nil)

// Option changes how NewScene sets up the title.
type Option func(*Scene)

// WithNamePrompt makes the type-a-name button ask for the name with ask
// instead of reading a hardware keyboard, for screens with no keyboard such
// as a tablet's browser, where the game passes window.prompt. ask shows
// message and returns the name given and true, or false when the prompt was
// cancelled. A nil ask keeps the keyboard.
func WithNamePrompt(ask func(message string) (name string, ok bool)) Option {
	return func(s *Scene) { s.askName = ask }
}

// WithImages gives the title the interface images it draws, as
// assets.LoadUIImages loads them: the panel, button and pressed button
// images, the logo, the Swedish and English flags and the "next" arrow,
// which turned round is the back arrow and on Continue the play arrow.
func WithImages(images map[string]*ebiten.Image) Option {
	return func(s *Scene) { s.images = images }
}

// WithCritters gives the title the loaders of the playable critters'
// characters and part images, assets.LoadCharacter and
// assets.LoadCharacterImages in the game. The critters on Continue, the
// slots and the species buttons are drawn from them as the world draws the
// critter, in their coats.
func WithCritters(load world.CharacterLoader, loadImages world.CharacterImageLoader) Option {
	return func(s *Scene) { s.loadCharacter, s.loadImages = load, loadImages }
}

// NewScene returns the title over the slots and settings in store. font is
// the game's font and text looks up string-table keys in the player's
// language, i18n.T in the game. sounds plays TapSound and may be nil. start
// is called once a game should start. The title's art is required: opts
// must hold WithImages and WithCritters.
//
// A title whose art is incomplete is refused: NewScene returns nil and an
// error naming the missing image, or the species whose character or part
// images do not load. Settings that cannot be read are replaced by the
// defaults and the error is returned for logging with the scene, which is
// usable.
func NewScene(font *text.GoTextFaceSource, store save.Store, text func(key string) string, sounds Sounds, start func(slot int, c save.Critter), opts ...Option) (*Scene, error) {
	m, err := New(store)
	s := &Scene{
		model:       m,
		text:        text,
		sounds:      sounds,
		start:       start,
		shown:       m.Screen(),
		logoFace:    engine.NewFace(font, logoSize, logoWeight),
		headingFace: engine.NewFace(font, headingSize, headingWeight),
		labelFace:   engine.NewFace(font, labelSize, labelWeight),
		nameFace:    engine.NewFace(font, nameSize, nameWeight),
	}
	for _, opt := range opts {
		opt(s)
	}
	if artErr := s.prepareArt(); artErr != nil {
		return nil, fmt.Errorf("title: %w", artErr)
	}
	return s, err
}

// prepareArt checks that every image the title draws is there, cuts the
// panel and button images for stretching, and loads every playable
// species' character and part images, readying each in its first coat.
func (s *Scene) prepareArt() error {
	if err := engine.ValidateImages(s.images, titleImages...); err != nil {
		return err
	}
	for _, c := range []struct {
		name string
		dst  *ui.NineSlice
	}{{panelImage, &s.panel}, {buttonImage, &s.button}, {buttonPressedImage, &s.buttonPressed}} {
		n, err := ui.NewNineSlice(s.images[c.name])
		if err != nil {
			return fmt.Errorf("image %q: %w", c.name, err)
		}
		*c.dst = n
	}
	if s.loadCharacter == nil || s.loadImages == nil {
		return errors.New("no critter art: WithCritters is required")
	}
	s.characters = make(map[string]anim.Character)
	s.parts = make(map[string]map[string]image.Image)
	s.previews = make(map[string]map[string]*ebiten.Image)
	for _, species := range avatar.Species() {
		character, err := s.loadCharacter(species)
		if err != nil {
			return fmt.Errorf("critter %q: %w", species, err)
		}
		parts, err := s.loadImages(character)
		if err != nil {
			return fmt.Errorf("critter %q images: %w", species, err)
		}
		coat := avatar.Coat(species, "").ID
		ready, err := world.CritterImages(character.Layout, parts, species, coat)
		if err != nil {
			return fmt.Errorf("critter %q: %w", species, err)
		}
		s.characters[species], s.parts[species] = character, parts
		s.previews[previewKey(species, coat)] = ready
	}
	return nil
}

// preview returns the character of species and its part images in the coat
// coatID, ready to draw; the images are made the first time. An unknown
// species is the fox and an unknown coat the species' first coat. The
// images are nil when they cannot be made, which NewScene's check of the
// first coats rules out.
func (s *Scene) preview(species, coatID string) (anim.Character, map[string]*ebiten.Image) {
	if !slices.Contains(avatar.Species(), species) {
		species = avatar.Fox
	}
	coat := avatar.Coat(species, coatID).ID
	key := previewKey(species, coat)
	images, ok := s.previews[key]
	if !ok {
		var err error
		if images, err = world.CritterImages(s.characters[species].Layout, s.parts[species], species, coat); err != nil {
			log.Printf("title: critter %q in coat %q: %v", species, coat, err)
		}
		// A failure is kept too, so it is logged once.
		s.previews[key] = images
	}
	return s.characters[species], images
}

// previewKey is the key of a species' coat in Scene.previews.
func previewKey(species, coat string) string { return species + "/" + coat }

// Modal reports true: the title takes all the input, so the touch controls
// stay away while it is up.
func (s *Scene) Modal() bool { return true }

// Update turns this tick's taps, moves, paw and menu presses and typed
// characters into title actions, and calls start once the model yields a
// result.
func (s *Scene) Update(f engine.Frame) error {
	if s.started {
		return nil
	}
	page := s.page(f.ScreenW, f.ScreenH, f.Unit)
	in := f.Input

	var pressed *Button
	if in.Tap {
		for i := range page.Buttons {
			if page.Buttons[i].Rect.Contains(in.TapAt) {
				pressed = &page.Buttons[i]
				break
			}
		}
	}

	if s.typing {
		s.editName()
		switch {
		case pressed != nil:
			// A tap on a button wins over the keys.
		case enterPressed():
			s.confirmTyped()
		case in.Menu:
			s.typing = false
		}
	} else {
		s.steer(in.Move, len(page.Buttons))
		switch {
		case pressed != nil:
			// A tap on a button wins over paw and menu.
		case in.Paw && s.highlight < len(page.Buttons):
			pressed = &page.Buttons[s.highlight]
		case in.Menu:
			s.logErr(s.model.Back())
		}
	}
	s.lastMove = in.Move
	if pressed != nil {
		s.press(*pressed)
	}

	if scr := s.model.Screen(); scr != s.shown {
		s.shown = scr
		s.highlight = 0
		s.typing = false
		s.typed = nil
	}
	if r, ok := s.model.Result(); ok {
		s.started = true
		s.start(r.Slot, r.Critter)
	}
	return nil
}

// steer moves the highlight one button on when Move has just been pushed:
// right or down to the next button, left or up to the one before, wrapping
// round. A held direction steps once.
func (s *Scene) steer(move geom.Vec, n int) {
	if n == 0 || move.IsZero() || move == s.lastMove {
		return
	}
	step := 1
	if move.X < 0 || (move.X == 0 && move.Y < 0) {
		step = -1
	}
	s.highlight = ((s.highlight+step)%n + n) % n
}

// press does what button b does and plays TapSound. A slot that cannot be
// read does nothing and stays silent.
func (s *Scene) press(b Button) {
	if b.Kind == ButtonSlot && s.model.Slots()[b.Index].State == save.SlotUnreadable {
		return
	}
	if s.sounds != nil {
		s.sounds.PlaySound(TapSound)
	}
	switch b.Kind {
	case ButtonContinue:
		s.logErr(s.model.Continue())
	case ButtonSlot:
		s.logErr(s.model.PickSlot(b.Index + 1))
	case ButtonSpecies:
		s.logErr(s.model.PickSpecies(avatar.Species()[b.Index]))
	case ButtonCoat:
		s.logErr(s.model.PickColour(avatar.Coats(s.model.ChosenSpecies())[b.Index].ID))
	case ButtonName:
		s.logErr(s.model.PickName(avatar.PresetNames()[b.Index]))
	case ButtonTypeName:
		if s.askName != nil {
			if name, ok := s.askName(s.text("ui.title.type_name")); ok {
				s.logErr(s.model.TypeName(name))
			}
			return
		}
		if s.typing {
			s.confirmTyped()
		} else {
			s.typing = true
		}
	case ButtonBack:
		s.logErr(s.model.Back())
	case ButtonFlag:
		lang := flagLangs[b.Index]
		if err := i18n.SetLanguage(lang); err != nil {
			log.Printf("title: language %s: %v", lang, err)
		}
		s.logErr(s.model.SetLanguage(lang))
	}
}

// editName adds the printable characters typed this tick to the name, up to
// avatar.MaxNameLen letters, and takes the last letter off on Backspace.
func (s *Scene) editName() {
	if backspacePressed() && len(s.typed) > 0 {
		s.typed = s.typed[:len(s.typed)-1]
	}
	for _, r := range ebiten.AppendInputChars(nil) {
		if unicode.IsPrint(r) && len(s.typed) < avatar.MaxNameLen {
			s.typed = append(s.typed, r)
		}
	}
}

// confirmTyped gives the typed name to the model, which cleans it.
func (s *Scene) confirmTyped() {
	s.typing = false
	s.logErr(s.model.TypeName(string(s.typed)))
}

// page lays out the current screen on a screen w by h screen pixels.
func (s *Scene) page(w, h, unit float64) Page {
	return Layout(w, h, unit, s.model.Screen(), Counts{
		Species: len(avatar.Species()),
		Coats:   len(avatar.Coats(s.model.ChosenSpecies())),
		Names:   len(avatar.PresetNames()),
	})
}

// logErr logs an error from the model, which only reports what could not
// be stored: the title goes on either way.
func (s *Scene) logErr(err error) {
	if err != nil {
		log.Printf("title: %v", err)
	}
}

// backspacePressed reports whether Backspace went down this tick.
func backspacePressed() bool { return inpututil.IsKeyJustPressed(ebiten.KeyBackspace) }

// enterPressed reports whether Enter went down this tick.
func enterPressed() bool {
	return inpututil.IsKeyJustPressed(ebiten.KeyEnter) || inpututil.IsKeyJustPressed(ebiten.KeyNumpadEnter)
}
