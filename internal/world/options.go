package world

import (
	"image"
	"maps"
	"math/rand/v2"
	"slices"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/avatar"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/hajimehoshi/ebiten/v2"
)

// Option changes how NewScene sets up a scene.
type Option func(*Scene)

// WithEnemies gives the scene the enemy definitions that the maps' enemy
// objects name. Without it, a map with an enemy object cannot be loaded.
func WithEnemies(defs []combat.EnemyDef) Option {
	return func(s *Scene) {
		for _, d := range defs {
			s.enemyDefs[d.ID] = d
		}
	}
}

// WithEnemyDefeated gives the scene a sink that is called once for each
// enemy defeat.
func WithEnemyDefeated(sink func(combat.EnemyDefeated)) Option {
	return func(s *Scene) {
		s.onDefeat = sink
	}
}

// WithRoomCleared gives the scene a sink that is called once for each room
// of the current map visit, on the tick the last of the enemies spawned in it
// is defeated, whether or not the room locks its doors. A room in which no
// enemy was spawned is never cleared.
func WithRoomCleared(sink func(RoomCleared)) Option {
	return func(s *Scene) {
		s.onRoomCleared = sink
	}
}

// Audio is what the scene needs from the game's sound: the music track of
// each map it enters, once per tick whether the critter walked, and the
// sound effects of its events, such as a room's doors locking.
type Audio interface {
	// SetMusic asks for the map's music track, the map's music property;
	// "" when the map has none.
	SetMusic(track string)
	// Tick reports one tick of dt seconds, walking true when the critter
	// moved during it.
	Tick(dt float64, walking bool)
	// PlaySound plays the named sound effect once, such as "room_lock".
	PlaySound(name string)
}

// WithAudio gives the scene a to play the music of each map it enters and to
// hear the critter's steps. Without it, or with a nil a, the scene is silent.
func WithAudio(a Audio) Option {
	return func(s *Scene) {
		s.audio = a
	}
}

// CharacterLoader loads the character with the given id, such as "fox": its
// part layout and the motions that animate it.
type CharacterLoader func(id string) (anim.Character, error)

// WithCharacters gives the scene the loader for the critter's character,
// which NewScene loads and animates. Without it, the critter has no parts and
// only its shadow is drawn.
func WithCharacters(load CharacterLoader) Option {
	return func(s *Scene) {
		s.loadCharacter = load
	}
}

// WithCritter makes the critter the playable species with the id species,
// such as avatar.Bunny, in its coat with the id coat, as stored in
// save.Critter: NewScene loads that species' character, and the images
// WithCharacterImages loads are that character's. An unknown species gives
// the fox, and an unknown coat the species' first coat, as avatar.Coat does.
// The fur parts of the loaded images are drawn in the coat, recoloured once
// by avatar.RecolourParts; the species' first coat draws them as exported.
// Without WithCritter the critter is the fox in its first coat.
func WithCritter(species, coat string) Option {
	return func(s *Scene) {
		if !slices.Contains(avatar.Species(), species) {
			species = avatar.Fox
		}
		s.look = critterLook{species: species, coat: avatar.Coat(species, coat)}
	}
}

// critterLook is how the player's critter looks: its species, such as
// avatar.Bunny, whose character and part images are drawn, and its coat.
type critterLook struct {
	species string
	coat    avatar.Swatch
}

// CharacterImageLoader loads the images referenced by a character's layout.
type CharacterImageLoader func(anim.Character) (map[string]image.Image, error)

// WithCharacterImages draws the player's animated parts using their images.
// A scene with character parts must have their images before it is drawn.
func WithCharacterImages(load CharacterImageLoader) Option {
	return func(s *Scene) {
		s.loadCharacterImages = load
	}
}

// WithHatImages gives the scene the hat drawings by item id, such as
// "glow_hat", as the hats' PNGs ready for drawing. The hat SetHat names is
// drawn on the critter's head from its image here; without one the critter
// is drawn bare-headed.
func WithHatImages(images map[string]*ebiten.Image) Option {
	return func(s *Scene) { s.hatImages = maps.Clone(images) }
}

// WithStickerImages gives the scene the sticker drawings by sticker id, such
// as "frog", ready for drawing. A wall slot whose sticker has an image here
// shows it; a slot whose sticker has none is drawn empty.
func WithStickerImages(images map[string]*ebiten.Image) Option {
	return func(s *Scene) { s.stickerImages = maps.Clone(images) }
}

// WithWallSlots lets the critter decorate the wall slots of a map (see
// Map.WallSlots). sticker is asked, each frame the scene draws a slot, which
// sticker hangs in the slot with Tiled object id objectID on the map mapName,
// "" for none; the slot is drawn with that sticker's WithStickerImages image,
// or as an empty outline. onPaw is called once when the critter paws a slot
// in front of it: after villagers, items, wild critters, the boss and puzzle
// pieces, and before the bed. Without WithWallSlots, or with onPaw nil, the
// paw ignores wall slots and none is drawn; with sticker nil every slot is
// drawn empty.
func WithWallSlots(sticker func(mapName string, objectID int) string, onPaw func(mapName string, objectID int)) Option {
	return func(s *Scene) {
		s.wallSticker = sticker
		s.onWallSlot = onPaw
	}
}

// WorldArt holds exported scenery and character artwork, decoded before scene
// creation. Known artwork is required; map types without exported art still
// use code-drawn placeholders.
type WorldArt struct {
	Images        map[string]image.Image
	Villagers     map[string]anim.Character
	Parts         map[string]map[string]image.Image
	Creatures     map[string]anim.Character
	CreatureParts map[string]map[string]image.Image
}

// WithWorldArt supplies the exported scenery and villager art, which
// NewScene prepares for drawing as PrepareWorldArt does. A game that starts
// more than one scene prepares the art once and passes it with
// WithPreparedWorldArt instead. Of WithWorldArt and WithPreparedWorldArt, the
// one given last applies.
func WithWorldArt(art WorldArt) Option {
	return func(s *Scene) {
		s.worldArt = &art
		s.art = nil
	}
}

// WithPreparedWorldArt supplies the exported scenery and villager art as
// PrepareWorldArt prepared it. The scene draws from art's images without
// copying them, so every scene given the same art shares one set of images.
// A nil art is the same as giving no art. Of WithWorldArt and
// WithPreparedWorldArt, the one given last applies.
func WithPreparedWorldArt(art *PreparedArt) Option {
	return func(s *Scene) {
		s.art = art
		s.worldArt = nil
	}
}

// WithUIImages supplies shared UI images for world indicators and items.
func WithUIImages(images map[string]*ebiten.Image) Option {
	return func(s *Scene) { s.uiImages = images }
}

// WithItemSprites gives the scene the image each item is drawn with while it
// lies in the world, by item id: a key of the WithUIImages images, such as
// "icons/berry_64". A heart drop is always drawn with icons/heart_64, and an
// item without an image here as a pulsing star.
func WithItemSprites(sprites map[string]string) Option {
	return func(s *Scene) { s.itemSprites = maps.Clone(sprites) }
}

// WithInteraction gives the scene a sink that is called once for each
// interaction the critter starts with a villager, on the tick it starts:
// by paw, or when a tapped walk reaches the villager. TakeInteraction still
// reports the same interactions.
func WithInteraction(sink func(Interaction)) Option {
	return func(s *Scene) {
		s.onInteract = sink
	}
}

// WithPreset spawns every enemy with the stats of the age preset p, as
// combat.EnemyDef.ForPreset gives them, and every boss with that preset's
// speeds. Without it enemies and bosses have their Explorer, base, stats.
func WithPreset(p combat.Preset) Option {
	return func(s *Scene) {
		s.preset = p
	}
}

// WithPeaceful puts every enemy the scene spawns to sleep, so none of them
// ever moves or hurts the critter. They can still be defeated. Every boss
// spawns already hungry, with no star row, waiting to be fed.
func WithPeaceful() Option {
	return func(s *Scene) {
		s.peaceful = true
	}
}

// WithSwingDamage gives the scene the function it asks, on each swing, how
// many hit points the swing takes off each enemy it hits, such as the damage
// of the player's weapon in use. It is asked again on every swing, so
// a weapon granted during a map visit applies at once. A boss still loses one
// star per hit whatever the damage. Without it every swing does 1.
func WithSwingDamage(damage func() int) Option {
	return func(s *Scene) {
		s.swingDamage = damage
	}
}

// WithSparkle gives the scene the function it asks, on each swing, whether
// the swing shoots a sparkle, such as whether the newest weapon the player
// owns is one that shoots. It is asked again on every swing, so a weapon
// granted during a map visit applies at once. A swing that shoots launches a
// sparkle from the swing's origin along the swing, which flies on and hits
// the first enemy it touches for the swing's damage (see WithSwingDamage),
// while the swing box itself hits no enemy. Without it no swing shoots.
func WithSparkle(shoots func() bool) Option {
	return func(s *Scene) {
		s.shootSparkle = shoots
	}
}

// BossBefriended is a boss the critter has fed and made a friend: Boss is
// the boss id and Sticker the id of the sticker it earns.
type BossBefriended struct {
	Boss    string
	Sticker string
}

// WithBossBefriended gives the scene a sink that is called once for each
// boss the critter befriends, on the tick the paw feeds it. A boss that
// respawns as a friend is not reported again.
func WithBossBefriended(sink func(BossBefriended)) Option {
	return func(s *Scene) {
		s.onBefriend = sink
	}
}

// WithBossFed gives the scene a function it calls once on the tick the paw
// feeds a hungry boss, before the WithBossBefriended sink, to take the snack
// the boss eats. The boss is befriended whatever take returns: false only
// means there was no snack to take. Without it a boss is fed for free.
func WithBossFed(take func() bool) Option {
	return func(s *Scene) {
		s.onBossFed = take
	}
}

// WithItems lets the scene show the item objects of its maps and pick them
// up. shown is asked, every tick, whether the item it, on the map mapName,
// lies there now; an item it says no to is neither drawn nor picked up.
// picked is called once when the critter picks up a shown item, by walking
// over it or by paw; the scene then leaves the item alone until the critter
// next enters the map. Without WithItems, or with either sink nil, a map's
// items are neither shown nor picked up.
func WithItems(shown func(mapName string, it ItemSpawn) bool, picked func(mapName string, it ItemSpawn)) Option {
	return func(s *Scene) {
		s.itemShown = shown
		s.itemPicked = picked
	}
}

// WithAreaEntered gives the scene a sink that is called with the map's name
// each time the critter arrives on a map: once for the start map in NewScene
// and once for the target map after each warp, but not when it wakes from a
// nap, nor for the start map of a scene resumed with WithStartAt.
func WithAreaEntered(sink func(mapName string)) Option {
	return func(s *Scene) {
		s.onAreaEntered = sink
	}
}

// WildEncounter is a wild critter the critter pawed. ID is the critter's
// critter.Spawned ID, which Scene.RemoveWildCritter takes, and Species its
// species.
type WildEncounter struct {
	ID      int
	Species *critter.Species
}

// WithWildEncounter makes wild critters paw targets: a paw press with a wild
// critter in front of the critter, and nothing nearer to act on, calls sink
// once with that critter instead of swinging. Without it, or with a nil sink,
// the paw passes wild critters by.
func WithWildEncounter(sink func(WildEncounter)) Option {
	return func(s *Scene) {
		s.onWildEncounter = sink
	}
}

// WithPuzzles lets the scene remember solved puzzles between visits. solved
// is asked, each time the critter enters a map or wakes from a nap, whether
// the puzzle puzzleID of the map mapName is already solved; such a puzzle
// starts solved, with its doors open and its blocks on its switches.
// onSolved is called once for each puzzle the critter solves, on the tick it
// is solved. Without WithPuzzles, or with solved nil, every puzzle starts
// unsolved on every visit; with onSolved nil nobody is told of a solve.
func WithPuzzles(solved func(mapName, puzzleID string) bool, onSolved func(mapName, puzzleID string)) Option {
	return func(s *Scene) {
		s.puzzleSolved = solved
		s.onSolved = onSolved
	}
}

// WithDoors lets key doors open. opened is asked, each time the critter
// enters a map or wakes from a nap, whether the key door with Tiled object id
// objectID on the map mapName is already open; such a door starts open.
// unlock is called when the critter paws a closed key door in front of it:
// the door opens only when unlock returns true, which the game does when it
// has taken a key for the door. Without WithDoors, or with unlock nil, key
// doors never open; with opened nil every key door starts closed.
func WithDoors(opened func(mapName string, objectID int) bool, unlock func(mapName string, objectID int) bool) Option {
	return func(s *Scene) {
		s.doorOpened = opened
		s.doorUnlock = unlock
	}
}

// WithOpenGates lets gates open. open is asked, every tick, whether the gate g
// of the map mapName is open now. A gate it says no to blocks its area, as a
// locked room door does, except while the critter's feet box overlaps the
// gate: it then closes only once the critter has left it. Without WithOpenGates,
// or with open nil, every gate stays closed.
func WithOpenGates(open func(mapName string, g Gate) bool) Option {
	return func(s *Scene) {
		s.gateOpen = open
	}
}

// WithQuestDone lets a quest_prop object pick which of its two sprites to
// show. done is asked whether the quest named by the prop's quest property
// is done; it draws sprite_after once done says yes, and sprite_before
// otherwise. Without WithQuestDone, or with done nil, every quest_prop shows
// sprite_before.
func WithQuestDone(done func(questID string) bool) Option {
	return func(s *Scene) {
		s.questDone = done
	}
}

// Catalog item ids of the gating items the scene asks the holds sink of
// WithGates about.
const (
	// SnippersItem is the item that cuts brambles.
	SnippersItem = "snippers"
	// SplashBootsItem is the item that lets the critter wade through
	// shallow water.
	SplashBootsItem = "splash_boots"
)

// WithGates lets brambles be cut and shallow water be waded. holds is asked
// whether the critter carries the catalog item itemID, SnippersItem or
// SplashBootsItem. A paw with a standing bramble in front cuts it only when
// holds(SnippersItem) says yes; the Snippers are not used up, and onCut is
// then called once with the map's name and the bramble's Tiled object id.
// Shallow water opens when the critter enters a map or wakes from a nap
// while holds(SplashBootsItem) says yes, and on the first tick on the map
// it says yes, such as the tick the boots are picked up; it then stays open
// until the critter leaves the map. cut is asked, each time the critter
// enters a map or wakes from a nap, whether the bramble with Tiled object id
// objectID on the map mapName is already cut; such a bramble starts cut and
// is not reported to onCut again. Without WithGates, or with holds nil,
// brambles and shallow water always block; with cut nil every bramble
// starts standing, and with onCut nil nobody is told of a cut.
func WithGates(holds func(itemID string) bool, cut func(mapName string, objectID int) bool, onCut func(mapName string, objectID int)) Option {
	return func(s *Scene) {
		s.gateHolds = holds
		s.brambleCut = cut
		s.onBrambleCut = onCut
	}
}

// WithStartAt resumes a saved game: NewScene puts the critter's feet at pos on
// the start map, as Scene.Position reported them, instead of at the map's
// first player_spawn. When the critter's feet box at pos would stick out of
// the map or overlap a solid cell, it starts at that spawn after all. Either
// way the critter resumed rather than arrived, so the WithAreaEntered sink is
// not told of the start map; warps afterwards are told as usual. The critter
// also wakes from a nap where it started.
func WithStartAt(pos geom.Vec) Option {
	return func(s *Scene) {
		s.startAt = pos
		s.resume = true
	}
}

// WithDrops lets defeated enemies leave things behind: on the tick an enemy
// is defeated, its definition's drop table is rolled with rng (see
// combat.RollDrops) and each dropped item lies where the enemy stood until
// the critter walks over it or leaves the map. A heart restores one petal;
// every other item id is handed to picked, once, when the critter walks over
// it. Without WithDrops, or with a nil rng, nothing is rolled or shown.
func WithDrops(rng *rand.Rand, picked func(itemID string)) Option {
	return func(s *Scene) {
		s.dropRNG = rng
		s.dropPicked = picked
	}
}

// WithPots gives the scene the drop table a pot without holds rolls when the
// critter lifts it, with the WithDrops generator; each item rolled lies on
// the pot's cell, where a pot's holds would be (see Scene.lift). Without
// WithPots, or without WithDrops, a pot without holds hides nothing.
func WithPots(drops []combat.Drop) Option {
	return func(s *Scene) {
		s.potDrops = drops
	}
}

// WithMaxPetals starts the critter with a petal maximum of n, and as many
// petals, n clamped to combat.StartPetals..combat.MaxPetals. Without it the
// critter starts with combat.StartPetals.
func WithMaxPetals(n int) Option {
	return func(s *Scene) {
		n = min(max(n, combat.StartPetals), combat.MaxPetals)
		s.health = combat.NewHealth(s.clock)
		for s.health.Max() < n {
			s.health.GrowMax()
		}
		s.health.Heal(n)
	}
}
