// Package world is where the critter walks around Tiled maps.
package world

import (
	"cmp"
	"fmt"
	"image/color"
	"maps"
	"math"
	"math/rand/v2"
	"slices"
	"time"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/avatar"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
)

const (
	// feetMarginX and feetMarginTop keep the critter's 12 by 10 feet box inside
	// the map bounds when its feet position is clamped to walkable.
	feetMarginX   = 6
	feetMarginTop = 10
	// focusLift raises the camera's focus from the critter's feet to the
	// middle of its body.
	focusLift = 8
	// playerCharacter is the species the critter is when NewScene gets no
	// WithCritter option, in that species' first coat. It is also the id of
	// the character data loaded with the scene's CharacterLoader.
	playerCharacter = avatar.Fox
	// lanternRadius is how far the lantern the critter carries on dark maps
	// reaches, in world pixels.
	lanternRadius = 56
	// defaultSwingDamage is how many hit points a swing takes off each enemy
	// it hits when the scene has no WithSwingDamage option.
	defaultSwingDamage = 1
	// swingSound is the sound effect played on the tick a swing starts.
	swingSound = "swing"
	// wandSound is the sound effect played instead of swingSound on the
	// tick a swing that shoots a sparkle starts.
	wandSound = "wand"
	// hitSound is the sound effect played on a tick a swing hits at least
	// one enemy.
	hitSound = "hit_pop"
	// poofSound is the sound effect played on a tick a swing defeats at
	// least one enemy, as well as hitSound.
	poofSound = "poof"
	// hurtSound is the critter's "oof", played on a tick a hazard takes a
	// petal.
	hurtSound = "hurt"
	// napTime is how long the critter sleeps where it lost its last petal
	// before it wakes at a checkpoint or the map's entrance, in game time.
	napTime = 1500 * time.Millisecond
	// hitstopTime is how long the world holds still after a swing lands, in
	// real tick time: three 1/60 s ticks.
	hitstopTime = 50 * time.Millisecond
	// bedProp is the type of the props the critter sleeps in.
	bedProp = "bed"
	// fightRange is how near, in world pixels, an awake, undefeated enemy's
	// feet must be to the critter's for the critter to be in a fight.
	fightRange = 96
	// fightCooldown is how long after the critter last lost a petal it is
	// still in a fight, in game time.
	fightCooldown = 5 * time.Second
	// pushHold is how long, in seconds of game time, the critter must be
	// steered against a block without a break before the block moves.
	pushHold = 0.3
)

const (
	titleTextSize = 34 // CSS pixels
	titleWeight   = 600
	// titleWalk is how long the critter walks before the title fades, in
	// seconds, and titleFade is how long the fade takes.
	titleWalk = 0.6
	titleFade = 1.0
)

// The tap box of a villager, in world pixels from its feet: a press inside it
// taps the villager rather than the ground behind it.
const (
	tapHalfWidth = 10
	tapAbove     = 24
	tapBelow     = 2
)

// enemyTapMargin is how far a press may land outside a live enemy's sprite
// box, on each side, and still tap the enemy: generous for small fingers.
const enemyTapMargin = 4

// Interaction is an interaction the critter started with a villager. NPC is
// the villager's id.
type Interaction struct {
	NPC string
}

// Scene is the world scene: a Tiled map where the critter walks around,
// collides with solid scenery, talks to the villager or picks up the item in
// front of it, with WithWildEncounter reports the wild critter in front of it,
// feeds the hungry boss in reach, sleeps in the bed in front of
// it, pets the companion in front of it, or otherwise swings its stick at the map's enemies and its boss when
// the paw button is pressed, picks up the items it walks over, moves to
// another map when it walks into a warp, and meets the map's enemies and its
// boss. Enemy or boss hazards that take its last petal make it nap: after
// napTime it wakes at the last checkpoint touched on this map, or else at the
// spot it entered, with full petals. Enemies in cleared rooms stay gone; other
// enemies and bosses reset. A boss with no stars left waits hungry until the
// paw feeds it, then stays a friend for as long as the scene runs. Hits are
// soft: a swing that lands on an enemy flashes it white with a pop, a sound
// and a tiny hitstop, a defeated enemy poofs into flowers and hearts, and a
// hazard taking a petal pops on the critter with an "oof". Rewards sparkle:
// an item picked up sparkles where it lay, a pot heart sends up hearts, and a
// befriended boss, or a wild critter cheered with CheerWildCritter, gets
// hearts and sparkles. A warp or a sleep does not cut: the picture from before
// crossfades into the new one over transitionTime, while the map or time of
// day changes on that tick. Nothing flashes red, nothing fills the screen
// with white, nothing strobes and the camera never shakes; the only white
// flashes are a hit enemy and the hurt critter themselves.
type Scene struct {
	load    MapLoader
	mapName string // the name m was loaded under
	m       *Map
	// board holds the live puzzle pieces of m. It is built again each time
	// the critter enters a map or wakes from a nap.
	board *Board
	// walls is board's collision grid: m's grid with the pieces that stand in
	// the way solid. The critter, the villagers, the enemies, the wild
	// critters and pointer routing all walk on it.
	walls    *Grid
	bounds   geom.Rect // the whole map, in world pixels
	walkable geom.Rect // where the critter's feet may go so its box stays inside bounds
	player   *entity.Player
	npcs     []*entity.NPC // the villagers of m, in the order of m.NPCs
	camera   geom.Vec      // top-left corner of the view, in world pixels
	viewSize geom.Vec      // size of the view, in world pixels
	pen      pen
	elapsed  float64 // total elapsed seconds, for tile animations and the clock

	// loadCharacter loads the character of look's species in NewScene, and
	// animator plays its idle and walk, with the action chosen each tick on
	// top. look is the critter's species and coat, set by WithCritter.
	loadCharacter       CharacterLoader
	animator            *anim.Animator
	loadCharacterImages CharacterImageLoader
	characterImages     map[string]*ebiten.Image
	worldArt            *WorldArt    // the WithWorldArt art until NewScene prepares it
	art                 *PreparedArt // shared with every scene given the same art
	scenery             map[string]*ebiten.Image
	villagerArt         map[string]characterArt
	villagerAnim        []*anim.Animator
	creatureArt         map[string]characterArt
	uiImages            map[string]*ebiten.Image
	// itemSprites is the uiImages key each item lying in the world is drawn
	// with, by item id (see WithItemSprites).
	itemSprites map[string]string
	look        critterLook
	// hatImages are the hat drawings by item id (see WithHatImages), and
	// hat is the item id of the hat the critter wears, or "" (see SetHat).
	hatImages map[string]*ebiten.Image
	hat       string
	// stickerImages are the sticker drawings by sticker id (see
	// WithStickerImages); wallSticker and onWallSlot are the sinks of
	// WithWallSlots, either may be nil.
	stickerImages map[string]*ebiten.Image
	wallSticker   func(mapName string, objectID int) string
	onWallSlot    func(mapName string, objectID int)
	// action is the animation the animator shows on top of idle and walk
	// this tick (anim.AnimNap, anim.AnimSwing, anim.AnimHurt or "" for none),
	// actionTime how many seconds into it.
	action     string
	actionTime float64
	// hurt is true once a hazard has taken a petal, and hurtAt is the game
	// time of the latest such hit: the hurt action plays from it for
	// combat.InvulnerableFor.
	hurt   bool
	hurtAt time.Duration
	// napAt is the game time the hit that took the last petal landed, when
	// the current or latest nap began.
	napAt time.Duration

	// clock returns elapsed as game time; health and every enemy read it.
	clock  combat.Clock
	health *combat.Health
	// regrowth regrows health's petals while the critter is out of a fight
	// (see fighting).
	regrowth  *combat.Regrowth
	enemyDefs map[string]combat.EnemyDef
	// preset scales every enemy spawnEnemies builds.
	preset combat.Preset
	// peaceful puts every enemy spawnEnemies builds to sleep.
	peaceful bool
	// swingDamage, when set, is asked on each swing how many hit points it
	// takes off each enemy it hits.
	swingDamage func() int
	// shootSparkle, when set, is asked on each swing whether it shoots a
	// sparkle instead of hitting with the swing box.
	shootSparkle func() bool
	onDefeat     func(combat.EnemyDefeated)
	enemies      []*entity.Enemy
	// rooms is the state of each of the map's rooms on this visit, in the
	// order of Map.Rooms.
	rooms []roomState
	// onRoomCleared, when set, is told of each room as it is cleared.
	onRoomCleared func(RoomCleared)
	// checkpoint is the map's checkpoints on this visit and the one the
	// critter touched last, where it wakes from a nap.
	checkpoint checkpointState
	// bosses are the bosses of the current map, in the order of m.Bosses().
	bosses []boss
	// friends holds the id of every boss befriended in this scene; such a
	// boss spawns as a friend.
	friends map[string]bool
	// onBefriend, when set, is told of each boss as it is befriended.
	onBefriend func(BossBefriended)
	// onBossFed, when set, takes the snack of each boss as the paw feeds
	// it, before onBefriend hears of it.
	onBossFed func() bool
	// fx holds the pops, poofs, sparkles and hearts under way; setMap and
	// waking from a nap clear it.
	fx effects
	// swingHit holds the enemies the swing under way has already hit, so
	// each takes at most one hit per swing.
	swingHit []*entity.Enemy
	// swingShot is whether the swing under way shot a sparkle; its swing box
	// then hits nothing.
	swingShot bool
	// hitstop is how much of the hitstop started by a landed swing is left;
	// while it is above zero Update skips the world step. pawHeld remembers a
	// paw press made during the hitstop for the first tick after it.
	hitstop time.Duration
	pawHeld bool
	// audio hears each map's music track and every tick's walking; nil
	// without WithAudio.
	audio Audio
	// entrance is where the critter was placed on entering the current map,
	// where it wakes from a nap until it touches a checkpoint.
	entrance geom.Vec

	// awaitRelease ignores pointer walking until the pointer has been let go:
	// after a warp, so a held tap does not walk the critter straight back, and
	// after a press on a villager, which walks to the villager instead.
	awaitRelease bool
	// planned is true while plannedFor holds the cell the current pointer
	// route was planned for, and toTap whether that route ends on the
	// pointer rather than on the nearest reachable cell.
	planned    bool
	plannedFor Cell
	toTap      bool
	// wasPointing is whether the pointer was held on the tick before, so a
	// press can be told from a hold.
	wasPointing bool
	// tapTarget is the villager the critter walks to because it was tapped,
	// or nil. Reaching it starts an interaction.
	tapTarget *entity.NPC
	// tapEnemy is the enemy the critter walks to and swings at because it
	// was tapped, or nil. It is dropped once the enemy is defeated.
	tapEnemy *entity.Enemy

	// pending is the interaction started and not yet taken with
	// TakeInteraction, or nil. lastNPC is the id of the villager last
	// interacted with, for the debug overlay.
	pending *Interaction
	lastNPC string
	// onInteract, when set, is told of each interaction as it starts.
	onInteract func(Interaction)
	// onWildEncounter, when set, is told of each wild critter the paw
	// reaches; without it wild critters are not paw targets.
	onWildEncounter func(WildEncounter)

	// itemShown and itemPicked are the sinks of WithItems; with either nil
	// the scene shows no items. taken holds the object ids of the items
	// picked up since the critter entered the current map, so each is
	// handed to itemPicked only once.
	itemShown  func(mapName string, it ItemSpawn) bool
	itemPicked func(mapName string, it ItemSpawn)
	taken      map[int]bool
	// dropRNG and dropPicked are the generator and sink of WithDrops; with
	// dropRNG nil no drops are rolled. drops holds what defeated enemies left
	// on the current map since the critter entered it.
	dropRNG    *rand.Rand
	dropPicked func(itemID string)
	drops      []groundDrop
	// potDrops is the WithPots drop table, rolled for a pot without holds
	// when it is lifted (see lift).
	potDrops []combat.Drop
	// onAreaEntered, when set, is told the name of each map the critter
	// arrives on.
	onAreaEntered func(mapName string)
	// puzzleSolved and onSolved are the sinks of WithPuzzles; either may be
	// nil.
	puzzleSolved func(mapName, puzzleID string) bool
	onSolved     func(mapName, puzzleID string)
	// doorOpened and doorUnlock are the sinks of WithDoors; either may be
	// nil.
	doorOpened func(mapName string, objectID int) bool
	doorUnlock func(mapName string, objectID int) bool
	// gateOpen is the answer of WithOpenGates, or nil; gates is the state of
	// each gate of the current map on the current walls, in the order of
	// Map.Gates.
	gateOpen func(mapName string, g Gate) bool
	gates    []gateState
	// gateHolds, brambleCut and onBrambleCut are the sinks of WithGates;
	// any may be nil.
	gateHolds    func(itemID string) bool
	brambleCut   func(mapName string, objectID int) bool
	onBrambleCut func(mapName string, objectID int)
	// questDone is the answer of WithQuestDone, or nil; a quest_prop prop
	// asks it whether its quest is done to pick its sprite.
	questDone func(questID string) bool

	// pushTime is how long the critter has been steered, without a break,
	// against the block on pushCell while facing pushFacing.
	pushTime   float64
	pushCell   Cell
	pushFacing entity.Facing
	// carrying is whether the critter carries a pot over its head, and
	// thrown is the pot in flight, or nil. Both belong to the board: a new
	// board drops them, and its pots stand again.
	carrying bool
	thrown   *thrownPot
	// sparkles are the sparkles in flight, oldest first. A new board drops
	// them, like the thrown pot, and so does the start of a nap.
	sparkles []sparkleShot
	// revealed holds what the pots lifted on the current board left on their
	// cells, in the order they were lifted. It belongs to the board too: a
	// new board forgets it, as its pots stand again.
	revealed []potContent
	// startAt, when resume is true, is where WithStartAt asked NewScene to
	// put the critter's feet on the start map.
	startAt geom.Vec
	resume  bool

	walked     float64 // seconds the critter has spent walking
	titleAlpha float64

	titleFace *text.GoTextFace

	// species and rng are set by AddWildCritters; with rng nil the scene has
	// no wild critters.
	species []critter.Species
	rng     *rand.Rand
	// spawner decides which critters are present in the current map's
	// zones, and wild holds the entity of each, in zone order.
	// updateWildCritters builds the next wild in spareWild, swapping the two
	// each tick, and lists a zone's critters in present.
	spawner   *critter.Spawner
	wild      []*wildCritter
	spareWild []*wildCritter
	present   []critter.Spawned
	// companion is the befriended critter following the critter a step
	// behind, or nil; see SetCompanion.
	companion *companion
	// nipper decides when the companion nips an enemy and which, on the
	// scene's clock; nipCentres and nipEnemies are reused by
	// updateCompanionAssist for the candidates it hands the nipper.
	nipper     *combat.Nipper
	nipCentres []geom.Vec
	nipEnemies []*entity.Enemy
	// tickDefeats holds the enemies defeated on the current tick, by a
	// swing or a nip, for cheerOpenField; updateEnemies empties it.
	tickDefeats []*entity.Enemy
	// actors is reused by drawOrder for the things DrawWorld draws.
	actors []actor
	// poses is the buffer every character drawn by DrawWorld and DrawUI is
	// posed into (see anim.Animator.AppendPose), one character at a time, so
	// drawing a frame makes no new pose slices. Each draw site fills it with
	// s.poses[:0] and is done with it before the next one does.
	poses []anim.PartPose
	// lights is the slice Lights fills and returns on a dark map, reused by
	// the next call so asking for the lights every frame makes no new slice.
	lights []Light
	// pawFeet and pawCands are reused by pawTargetBesidesCompanion, which
	// DrawUI asks every frame, for the candidates it picks the paw's target
	// from: the feet of each and its kind and index.
	pawFeet  []geom.Vec
	pawCands []pawCandidate
	// slotPoints is reused by wallSlotInFront for the point of each wall
	// slot nearest the critter's feet.
	slotPoints []geom.Vec
	// colours is reused by paintingColours for the colours of the painting
	// being drawn.
	colours []color.NRGBA
	// particles is reused by drawEffects for the particles of the bursts
	// under way.
	particles []particle
	// hudRow is reused by DrawUI for the boxes of the petal row and the
	// boss's star row, one row at a time.
	hudRow []geom.Rect
	// timeOfDay decides which species are about and whether the world is
	// tinted; it starts as critter.Day and flips each time the critter sleeps.
	timeOfDay critter.TimeOfDay
	mask      lightMask // darkness drawn over dark maps
	// transition is the crossfade from the picture before the last warp or
	// sleep to the world now; snapshot holds that picture, drawn once on that
	// tick into an image reused until the canvas size changes. shot is the shape
	// of the canvas DrawWorld last drew on, which the snapshot is drawn at;
	// before the first DrawWorld it is empty and nothing is captured.
	transition transition
	snapshot   *ebiten.Image
	shot       canvasShape
}

// canvasShape is the size of a canvas's image, in screen pixels, how many
// screen pixels a world pixel covers and where the view's top-left corner
// lands relative to the image's top-left corner.
type canvasShape struct {
	w, h       int
	scale      float64
	offX, offY float64
}

// NewScene returns a world scene on the map startMap, loaded with load, with
// the critter placed at the map's first player_spawn, or, with WithStartAt, at
// the given position when the critter fits there. Warps load their target
// maps with load too. opts add enemy definitions, a defeat sink, the loader
// of the critter's character and audio. It returns an error when the
// critter's character or its images cannot be loaded, when startMap cannot
// be loaded, has no player_spawn object, has an enemy object naming an enemy
// without a definition, or has a boss object naming an unknown boss.
func NewScene(font *text.GoTextFaceSource, load MapLoader, startMap string, opts ...Option) (*Scene, error) {
	if load == nil {
		return nil, fmt.Errorf("map loader is nil")
	}
	m, err := load(startMap)
	if err != nil {
		return nil, fmt.Errorf("start map %q: %w", startMap, err)
	}
	if m == nil {
		return nil, fmt.Errorf("start map %q: loader returned no map", startMap)
	}
	spawn, ok := m.DefaultSpawn()
	if !ok {
		return nil, fmt.Errorf("start map %q has no player_spawn object in %s layer", startMap, objectsLayer)
	}
	s := &Scene{
		load:       load,
		player:     entity.NewPlayer(spawn),
		enemyDefs:  make(map[string]combat.EnemyDef),
		friends:    make(map[string]bool),
		titleAlpha: 1,
		look:       critterLook{species: playerCharacter, coat: avatar.Coat(playerCharacter, "")},
		timeOfDay:  critter.Day,
		titleFace:  engine.NewFace(font, titleTextSize, titleWeight),
	}
	s.clock = s.now
	s.health = combat.NewHealth(s.clock)
	s.nipper = combat.NewNipper(s.clock)
	for _, opt := range opts {
		opt(s)
	}
	s.regrowth = combat.NewRegrowth(s.health)
	var character anim.Character
	if s.loadCharacter != nil {
		if character, err = s.loadCharacter(s.look.species); err != nil {
			return nil, fmt.Errorf("critter character %q: %w", s.look.species, err)
		}
	}
	if s.loadCharacterImages != nil {
		if s.loadCharacter == nil {
			return nil, fmt.Errorf("critter character images require a character loader")
		}
		images, err := s.loadCharacterImages(character)
		if err != nil {
			return nil, fmt.Errorf("critter character %q images: %w", s.look.species, err)
		}
		if s.characterImages, err = CritterImages(character.Layout, images, s.look.species, s.look.coat.ID); err != nil {
			return nil, fmt.Errorf("critter character %q: %w", s.look.species, err)
		}
	}
	s.animator = anim.NewAnimator(character)
	if s.worldArt != nil {
		if s.art, err = PrepareWorldArt(*s.worldArt); err != nil {
			return nil, err
		}
		s.worldArt = nil
	}
	rendering := s.art != nil
	if rendering {
		s.scenery, s.villagerArt, s.creatureArt = s.art.scenery, s.art.villagers, s.art.creatures
		if s.loadCharacter == nil || s.characterImages == nil {
			return nil, fmt.Errorf("critter character %q: images are required", s.look.species)
		}
	}
	if rendering || s.uiImages != nil {
		if err := engine.ValidateImages(s.uiImages, "star_full", "star_empty", "icons/star_64", "icons/stick_64", "icons/wand_64", "icons/speech_32", "icons/heart_64", "petal_full", "petal_empty"); err != nil {
			return nil, fmt.Errorf("world UI art: %w", err)
		}
		for _, id := range slices.Sorted(maps.Keys(s.itemSprites)) {
			if err := engine.ValidateImages(s.uiImages, s.itemSprites[id]); err != nil {
				return nil, fmt.Errorf("world UI art: item %q: %w", id, err)
			}
		}
	}
	if err := s.validateVillagerArt(m); err != nil {
		return nil, fmt.Errorf("start map %q: %w", startMap, err)
	}
	enemies, err := s.spawnEnemies(m)
	if err != nil {
		return nil, fmt.Errorf("start map %q: %w", startMap, err)
	}
	bosses, err := s.spawnBosses(m)
	if err != nil {
		return nil, fmt.Errorf("start map %q: %w", startMap, err)
	}
	entrance := spawn
	if s.resume && fits(NewBoard(m, s.boardStart(startMap, m)).Walls(), m.Size(), s.startAt) {
		entrance = s.startAt
	}
	// A resumed critter did not arrive on the start map, so the area sink
	// does not hear it.
	s.setMap(startMap, m, entrance, enemies, bosses, !s.resume)
	return s, nil
}

// walkableArea returns where the critter's feet may go on a map of size size
// so that its feet box stays inside the map, edges included.
func walkableArea(size geom.Vec) geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: feetMarginX, Y: feetMarginTop},
		Max: geom.Vec{X: size.X - feetMarginX, Y: size.Y},
	}
}

// fits reports whether the critter can stand with its feet at p on a map of
// size size with walls g: its feet box lies inside the map and overlaps no
// solid cell. A puzzle board's walls make a block's cell or a closed door's
// cell solid too.
func fits(g *Grid, size, p geom.Vec) bool {
	return walkableArea(size).Contains(p) && g.boxOpen(critterFeet(p))
}

// Petals returns how many petals the critter has now and the most it can
// hold.
func (s *Scene) Petals() (petals, maxPetals int) {
	return s.health.Petals(), s.health.Max()
}

// GrowMaxPetals raises the critter's petal maximum by one, as a collected
// Big Petal does, without changing how many petals it has: the new petal
// starts empty and regrows like any other. It returns false, changing
// nothing, when the maximum is already combat.MaxPetals.
func (s *Scene) GrowMaxPetals() bool {
	return s.health.GrowMax()
}

// Position returns the name of the map the critter is on and where its feet
// are, in world pixels.
func (s *Scene) Position() (mapName string, pos geom.Vec) {
	return s.mapName, s.player.Pos
}

// now returns the scene's game time: the sum of every tick's Frame.DT,
// rounded to the nanosecond.
func (s *Scene) now() time.Duration {
	return time.Duration(math.Round(s.elapsed * float64(time.Second)))
}

// SetPreset changes the age preset during play. It applies from the next
// spawn, on entering a map or waking from a nap: enemies and bosses spawned
// then get p's stats, and on Little Explorer the explorer_only enemies are
// left out. Enemies and bosses already on the map keep the stats they have.
func (s *Scene) SetPreset(p combat.Preset) {
	s.preset = p
}

// Preset returns the age preset the next spawn uses: the one given with
// WithPreset or, after that, with SetPreset.
func (s *Scene) Preset() combat.Preset {
	return s.preset
}

// spawnEnemies builds the enemies of m's enemy objects, each at its start
// position with full hit points and the stats of the scene's preset, reading
// the scene's clock, and asleep in Peaceful mode. On Little Explorer it leaves
// out the objects marked explorer_only. The enemies get no walls: whoever puts
// them in the scene gives them the scene's. It returns an error naming the
// object id and the enemy id for an enemy without a definition.
func (s *Scene) spawnEnemies(m *Map) ([]*entity.Enemy, error) {
	var enemies []*entity.Enemy
	for _, mk := range m.Enemies() {
		def, ok := s.enemyDefs[mk.EnemyID]
		if !ok {
			return nil, fmt.Errorf("%s object %d: no enemy definition %q", objectsLayer, mk.ObjectID, mk.EnemyID)
		}
		if mk.ExplorerOnly && s.preset == combat.PresetLittleExplorer {
			continue
		}
		if s.scenery != nil {
			if _, ok := s.creatureArt[def.Sprite]; !ok {
				return nil, fmt.Errorf("%s object %d: missing enemy artwork %q", objectsLayer, mk.ObjectID, def.Sprite)
			}
		}
		e, err := entity.NewEnemy(def.ForPreset(s.preset), mk.Pos, s.clock, s.onDefeat)
		if err != nil {
			return nil, fmt.Errorf("%s object %d: %w", objectsLayer, mk.ObjectID, err)
		}
		if s.peaceful {
			e.Sleep()
		}
		enemies = append(enemies, e)
	}
	return enemies, nil
}

// SetPeaceful turns Peaceful mode on or off while the scene runs. On puts
// every enemy on the current map to sleep at once; off wakes them, and a
// woken enemy notices and telegraphs afresh before it attacks. Defeated
// enemies keep running off either way. Enemies of every map entered later,
// and those rebuilt by a nap, spawn asleep when Peaceful is on and awake
// when it is off. On also turns every boss on the current map that is still
// fighting into a hungry one where it stands, star row and hazards gone, so
// one paw befriends it; off leaves a hungry boss hungry until it is next
// built, on entering its map or after a nap. A room already locked stays
// locked until its enemies are defeated, and no room locks while Peaceful is
// on.
func (s *Scene) SetPeaceful(on bool) {
	s.peaceful = on
	for _, e := range s.enemies {
		if on {
			e.Sleep()
		} else {
			e.Wake()
		}
	}
	if !on {
		return
	}
	for i := range s.bosses {
		b := &s.bosses[i]
		if b.actor.Friend() || b.actor.Hungry() {
			continue
		}
		actor := bossKinds[b.id].hungry(b.actor.Position(), s.clock)
		actor.SetWalls(s.walls)
		b.actor = actor
	}
}

// boss is one boss of the current map: its boss id and the bossActor from
// its registered bossKind that plays it.
type boss struct {
	id    string
	actor bossActor
}

// spawnBosses builds the bosses of m's boss objects, each at its marker with
// the map's walls: a boss already befriended in this scene as a friend, in
// Peaceful mode one already hungry, and otherwise one with all its stars
// running its phase script on the scene's clock with the scene's preset. It
// returns an error naming the object id and the boss id for a boss object
// naming a boss id with no bossKind registered for it, and for one whose
// registered sprite has no creature art loaded.
func (s *Scene) spawnBosses(m *Map) ([]boss, error) {
	var bosses []boss
	for _, mk := range m.Bosses() {
		kind, ok := bossKinds[mk.BossID]
		if !ok {
			return nil, fmt.Errorf("%s object %d: no boss %q", objectsLayer, mk.ObjectID, mk.BossID)
		}
		if s.scenery != nil {
			if _, ok := s.creatureArt[kind.sprite]; !ok {
				return nil, fmt.Errorf("%s object %d: missing boss artwork %q", objectsLayer, mk.ObjectID, kind.sprite)
			}
		}
		var actor bossActor
		switch {
		case s.friends[mk.BossID]:
			actor = kind.friend(mk.Pos, s.clock)
		case s.peaceful:
			actor = kind.hungry(mk.Pos, s.clock)
		default:
			actor = kind.fighting(mk.Pos, s.clock, s.preset)
		}
		actor.SetWalls(m.Collision)
		bosses = append(bosses, boss{id: mk.BossID, actor: actor})
	}
	return bosses, nil
}

func (s *Scene) validateVillagerArt(m *Map) error {
	if s.scenery == nil {
		return nil
	}
	for _, npc := range m.NPCs() {
		if _, ok := s.villagerArt[npc.ID]; !ok {
			return fmt.Errorf("missing villager artwork %q", npc.ID)
		}
	}
	return nil
}

// setMap makes m, loaded as name, the scene's map, with the critter entering
// it at entrance and enemies and bosses as its enemies and bosses: its size
// bounds the critter, the enemies and the camera, a new puzzle board is built
// for it and the board's walls stop them, the bosses and the villagers, its
// rooms start open and not cleared, its gates close where the game says they
// are closed and the critter is not standing, none of its checkpoints is
// touched yet, its npc objects replace the villagers of the map before, the
// companion's wait before its next nip starts over, and its music track is
// asked for. It tells the area sink that the critter arrived on
// name when arrived is true.
func (s *Scene) setMap(name string, m *Map, entrance geom.Vec, enemies []*entity.Enemy, bosses []boss, arrived bool) {
	size := m.Size()
	s.mapName = name
	s.resetRooms(m, enemies) // before s.m changes: it opens the old map's doors
	s.m = m
	if s.audio != nil {
		s.audio.SetMusic(m.Music)
	}
	s.bounds = geom.Rect{Max: size}
	s.walkable = walkableArea(size)
	s.buildBoard()
	s.player.Walls = s.walls
	s.player.Place(entrance)
	s.updateGates()
	s.placeCompanion()
	s.nipper.Reset()
	s.entrance = entrance
	s.enemies = enemies
	for _, e := range enemies {
		e.Walls = s.walls
	}
	s.bosses = bosses
	for _, b := range bosses {
		b.actor.SetWalls(s.walls)
	}
	s.fx.reset()
	s.resetWildCritters()
	// A tapped villager or enemy belongs to the map before.
	s.tapTarget = nil
	s.tapEnemy = nil
	spawns := m.NPCs()
	s.npcs = make([]*entity.NPC, 0, len(spawns))
	s.villagerAnim = make([]*anim.Animator, 0, len(spawns))
	for _, sp := range spawns {
		// Seeding from the object id gives each villager its own wander that
		// is the same every time the map is entered.
		rng := rand.New(rand.NewPCG(uint64(sp.ObjectID), 0))
		n := entity.NewNPC(sp.ID, sp.Pos, sp.Area, rng)
		n.Walls = s.walls
		s.npcs = append(s.npcs, n)
		if art, ok := s.villagerArt[n.ID]; ok {
			s.villagerAnim = append(s.villagerAnim, anim.NewAnimator(art.character))
		} else {
			s.villagerAnim = append(s.villagerAnim, nil)
		}
	}
	clear(s.taken)
	clear(s.drops)
	s.drops = s.drops[:0]
	if arrived && s.onAreaEntered != nil {
		s.onAreaEntered(name)
	}
}

// boardStart returns how the board of m, loaded as name, starts: with the key
// doors the doorOpened sink remembers open, the puzzles the puzzleSolved
// sink remembers solved, the brambles the brambleCut sink remembers cut, and
// wading when the gateHolds sink says the critter carries the Splash Boots.
func (s *Scene) boardStart(name string, m *Map) BoardStart {
	var start BoardStart
	if s.brambleCut != nil {
		for _, p := range m.Puzzles() {
			if p.Kind == Bramble && s.brambleCut(name, p.ObjectID) {
				start.CutBrambles = append(start.CutBrambles, p.ObjectID)
			}
		}
	}
	start.Wading = s.carries(SplashBootsItem)
	if s.doorOpened != nil {
		for _, p := range m.Puzzles() {
			if p.Kind == Door && p.Key && s.doorOpened(name, p.ObjectID) {
				start.OpenDoors = append(start.OpenDoors, p.ObjectID)
			}
		}
	}
	if s.puzzleSolved != nil {
		seen := make(map[string]bool)
		for _, p := range m.Puzzles() {
			if !p.Kind.solves() || seen[p.Puzzle] {
				continue
			}
			seen[p.Puzzle] = true
			if s.puzzleSolved(name, p.Puzzle) {
				start.Solved = append(start.Solved, p.Puzzle)
			}
		}
	}
	return start
}

// buildBoard builds the puzzle board of the current map, starting with the
// puzzles the solved sink of WithPuzzles reports for it already solved, the
// key doors the opened sink of WithDoors reports open, and the brambles and
// shallow water as WithGates has them (see boardStart), makes the board's
// grid the scene's walls, forgets a push under way, drops a carried or flying
// pot, forgets what lifted pots left behind and hands any puzzle solved by the map's own layout to
// the onSolved sink. The map's gates start open on the new walls; whoever
// calls it gives the new walls to everything that walks and then closes the
// gates the game says are closed with updateGates.
func (s *Scene) buildBoard() {
	s.board = NewBoard(s.m, s.boardStart(s.mapName, s.m))
	s.walls = s.board.Walls()
	s.resetGates()
	s.pushTime = 0
	s.carrying = false
	s.thrown = nil
	s.sparkles = s.sparkles[:0]
	s.revealed = s.revealed[:0]
	s.planned = false
	s.reportSolved()
}

// reportSolved hands every puzzle id the board has newly solved to the
// onSolved sink, with the map's name.
func (s *Scene) reportSolved() {
	for _, id := range s.board.TakeSolved() {
		if s.onSolved != nil {
			s.onSolved(s.mapName, id)
		}
	}
}

// followWarp moves the critter to the target spawn of the warp its feet are
// in, if any, on the warp's target map, with that map's enemies and bosses,
// and starts a crossfade from the old map's picture (see startCrossfade).
// It returns the error from ResolveWarp when the target map or spawn does not
// exist, and an error naming the map when one of its enemies has no
// definition or one of its bosses is unknown.
func (s *Scene) followWarp() error {
	w, ok := s.m.WarpAt(s.player.Pos)
	if !ok {
		return nil
	}
	m, pos, err := ResolveWarp(s.load, w)
	if err != nil {
		return err
	}
	if err := s.validateVillagerArt(m); err != nil {
		return fmt.Errorf("warp to map %q: %w", w.TargetMap, err)
	}
	enemies, err := s.spawnEnemies(m)
	if err != nil {
		return fmt.Errorf("warp to map %q: %w", w.TargetMap, err)
	}
	bosses, err := s.spawnBosses(m)
	if err != nil {
		return fmt.Errorf("warp to map %q: %w", w.TargetMap, err)
	}
	s.startCrossfade()
	s.setMap(w.TargetMap, m, pos, enemies, bosses, true)
	s.awaitRelease = true
	s.planned = false
	return nil
}

// startCrossfade draws the world as it looks now into the snapshot and
// starts the transition, which fades that picture out over the world drawn
// from then on. The snapshot is the world alone, without an earlier
// snapshot on top, so a crossfade started mid-fade starts over from the old
// world. With no canvas drawn on yet nothing is captured and the crossfade
// draws nothing, though the transition still runs.
func (s *Scene) startCrossfade() {
	s.transition.start()
	sh := s.shot
	if sh.w < 1 || sh.h < 1 {
		return
	}
	if s.snapshot == nil || s.snapshot.Bounds().Dx() != sh.w || s.snapshot.Bounds().Dy() != sh.h {
		if s.snapshot != nil {
			s.snapshot.Deallocate()
		}
		s.snapshot = ebiten.NewImage(sh.w, sh.h)
	}
	s.drawWorld(engine.Canvas{Image: s.snapshot, Scale: sh.scale, OffX: sh.offX, OffY: sh.offY})
}

// Update moves the critter, the villagers, the enemies, the bosses and the
// camera by one tick, starts an interaction when the critter reaches a
// villager it was tapped towards, swings at an enemy it was tapped towards
// once in reach until the enemy is defeated, moves a thrown pot on, pushes a
// block the critter has been steered against for pushHold seconds unless it
// carries a pot or naps, presses the step tile its feet moved onto, tells the
// onSolved sink of each puzzle solved, moves the critter to another map when
// its feet end the tick inside a warp, moves the companion, if any, a step
// behind the critter where it then stands (see SetCompanion), and picks up
// every shown item, every shown heart or item a lifted pot left behind, and
// every ground drop its feet are then within entity.PickupReach of. A swing
// under way hits every enemy its box
// touches, once per swing, and a sulking boss it touches (see updateBosses),
// and the critter's animator shows the swing until it ends. Enemy and boss
// hazards touching the critter take its petals, after which the animator
// shows the hurt action for the invulnerability second (a swing takes its
// place while under way). From the tick they take the last one the critter
// naps where it is for napTime, showing the nap action, with move, pointer
// and paw input ignored and no swing hitting; then it wakes at its last
// checkpoint or the map's entrance. Cleared rooms stay cleared, while other
// rooms, bosses and unsolved puzzles reset. Out of a fight (see fighting)
// the tick's game time counts toward regrowing a petal, one per
// combat.RegrowEvery up to the maximum; in a fight or a nap the time counted
// so far is kept. The scene's audio, if any, hears
// whether the critter walked this tick, and plays the sounds of a swing
// starting, a swing hitting or defeating enemies and a hazard taking a petal
// (see startSwing, updateEnemies and hurtCritter), each at most once per
// tick. Each enemy a swing hits and the critter, when a hazard takes a petal,
// get a pop of particles, and each defeated enemy a poof of flowers and
// hearts. While the critter is awake the companion, if any, nips the
// nearest awake enemy near it every combat.NipInterval, with the pop and
// sounds of a swing hit but no hitstop (see updateCompanionAssist); no
// hazard ever acts on the companion. Each item picked up sparkles where it lay, each pot heart picked
// up sends up hearts, and a boss befriended by a paw gets both (see pickUp,
// pickUpRevealed and feedBoss). A swing that shoots (see WithSparkle)
// launches a sparkle instead of hitting with its box; each sparkle in flight
// moves on every tick and lands its hit on the first enemy or fighting boss
// it touches like a swing does (see flySparkles). Every burst ages by f.DT every tick, and so
// does the crossfade a warp or a sleep starts (see followWarp and sleep). On
// the tick a swing or a sparkle hits at least one enemy a hitstop of
// hitstopTime starts: for the ticks it lasts the world step is skipped, so
// the game clock, the critter, its swing, the sparkles, the enemies, bosses,
// villagers and wild critters hold still, while the bursts and the
// crossfade keep ageing, the audio hears a tick without walking and the
// camera follows the view size. A paw press
// during the hitstop is acted on in the first tick after it, and the pointer's
// press state is left as it was, so a press made during the hitstop still
// counts as one afterwards. It returns an error when that warp's target map or
// spawn does not exist, or the map has an enemy without a definition or an
// unknown boss.
func (s *Scene) Update(f engine.Frame) error {
	s.fx.update(f.DT)
	s.transition.update(f.DT)
	if s.hitstop > 0 {
		s.holdStill(f)
		return nil
	}
	before := s.now()
	s.elapsed += f.DT
	in := f.Input
	from, onGrid := s.feetCell()
	pressed := in.Pointing && !s.wasPointing
	s.wasPointing = in.Pointing
	if !in.Pointing {
		s.awaitRelease = false
	}
	napping := s.health.Napping()
	move := in.Move
	chasing := false
	if napping {
		// A napping critter hears no input.
		move = geom.Vec{}
	} else {
		chasing = s.steer(in, pressed)
		if in.Paw || s.pawHeld {
			s.paw()
		}
	}
	s.pawHeld = false
	// The swing box is live on every tick a swing is under way at the start
	// of, the tick it starts and the tick it ends included, unless the
	// critter is napping.
	swinging := s.player.Swinging() && !napping
	s.updateGates()
	s.player.Update(f.DT, move, s.walkable)
	s.flyThrown(f.DT)
	if napping {
		// A napping critter pushes nothing.
		s.pushTime = 0
	} else {
		s.pushByWalking(in, f.DT)
	}
	s.stepFrom(from, onGrid)
	s.reportSolved()
	if err := s.followWarp(); err != nil {
		return err
	}
	s.updateCompanion(f.DT)
	s.pickUpUnderfoot()
	s.pickUpRevealed()
	s.pickUpDrops()
	s.wadeWhenBooted()
	s.updateWildCritters(f.DT)
	if s.tapTarget != nil && !s.reachTapTarget() {
		if _, walking := s.player.Target(); !walking {
			// The walk ended before getting there: a wall stopped it, or the
			// stick or a warp ended it.
			s.tapTarget = nil
		}
	}
	if chasing && s.tapEnemy != nil {
		if _, walking := s.player.Target(); !walking && !s.inSwingReach(s.tapEnemy) {
			// A wall stopped this tick's walk to the tapped enemy.
			s.tapEnemy = nil
		}
	}
	for i, n := range s.npcs {
		before := n.Pos
		n.Update(f.DT, s.player.Pos)
		if s.villagerAnim[i] != nil {
			s.villagerAnim[i].Update(f.DT, n.Pos != before)
		}
	}
	s.updateEnemies(swinging, f.DT)
	s.updateBosses(swinging)
	s.updateCompanionAssist()
	s.cheerOpenField()
	s.updateRooms()
	s.touchCheckpoint()
	if s.health.Napping() {
		if err := s.nap(); err != nil {
			return err
		}
	}
	s.regrowth.Update(s.now()-before, s.fighting())
	if s.player.Moved() {
		s.walked += f.DT
	}
	if s.audio != nil {
		s.audio.Tick(f.DT, s.player.Moved())
	}
	if s.walked >= titleWalk {
		s.titleAlpha = math.Max(0, s.titleAlpha-f.DT/titleFade)
	}
	s.animator.Update(f.DT, s.player.Moved())
	s.action, s.actionTime = s.pickAction()
	s.animator.SetAction(s.action, s.actionTime)

	s.follow(f.View)
	return nil
}

// pushByWalking pushes the block the critter is steered against once it has
// been steered against it for pushHold seconds of game time without a break.
// The critter is steered against a block when it is steered this tick (see
// steering), did not move, and the block is what stops it the way the
// steering faces it (see blockStopping). Each push starts the time over, so
// the critter has to catch up with the block and be stopped by it for
// pushHold seconds again before it moves on. Anything else is a break, and
// a critter carrying a pot never pushes.
func (s *Scene) pushByWalking(in engine.Input, dt float64) {
	dir, byPointer := s.steering(in)
	if s.carrying || dir.IsZero() || s.player.Moved() || s.walls == nil || s.walls.TileSize <= 0 {
		s.pushTime = 0
		return
	}
	f := s.player.Facing.Toward(dir)
	ahead, ok := s.blockStopping(f, byPointer)
	if !ok {
		s.pushTime = 0
		return
	}
	if s.pushTime > 0 && (ahead != s.pushCell || f != s.pushFacing) {
		s.pushTime = 0
	}
	s.pushCell, s.pushFacing = ahead, f
	// A held pointer does not turn the critter while it stands; it leans
	// into the block it pushes.
	s.player.Facing = f
	s.pushTime += dt
	if s.pushTime < pushHold {
		return
	}
	s.pushTime = 0
	s.push(ahead, f)
}

// touchSlack is how far, in world pixels, blockStopping looks past the
// leading edge of the critter's feet box. Grid.Slide leaves the box flush
// against what stops it, give or take rounding.
const touchSlack = 0.5

// blockStopping returns the cell of the block that stops the critter going
// towards f, and false when no block does. It looks at the cells just past
// the leading edge of the critter's feet box, across every row (or column)
// the box overlaps, since the box is stopped by any of them: exactly one of
// them must hold a block and none of the others may be solid, so a block
// that moves frees the critter's way. The box may overlap two rows (or
// columns) and its middle need not be in line with the block.
//
// A held pointer on a block does not walk the critter up against it: the
// route ends in the middle of the cell next to it, a few pixels short. So
// with byPointer the leading edge is first moved up to the side of the cell
// it is in.
func (s *Scene) blockStopping(f entity.Facing, byPointer bool) (Cell, bool) {
	box := s.player.Box()
	t := s.walls.TileSize
	lead := func(v float64, up bool) float64 {
		if !byPointer {
			return v
		}
		if up {
			return math.Ceil(v/t) * t
		}
		return math.Floor(v/t) * t
	}
	edge := box
	switch f {
	case entity.FacingRight:
		x := lead(box.Max.X, true)
		edge.Min.X, edge.Max.X = x, x+touchSlack
	case entity.FacingLeft:
		x := lead(box.Min.X, false)
		edge.Min.X, edge.Max.X = x-touchSlack, x
	case entity.FacingUp:
		y := lead(box.Min.Y, false)
		edge.Min.Y, edge.Max.Y = y-touchSlack, y
	default:
		y := lead(box.Max.Y, true)
		edge.Min.Y, edge.Max.Y = y, y+touchSlack
	}
	var found Cell
	blocks := 0
	c0, r0, c1, r1 := s.walls.cellRange(edge)
	for row := r0; row <= r1; row++ {
		for col := c0; col <= c1; col++ {
			c := Cell{Col: col, Row: row}
			switch {
			case s.board.blockAt(c) >= 0:
				found = c
				blocks++
			case s.walls.Solid(col, row):
				return Cell{}, false
			}
		}
	}
	return found, blocks == 1
}

// steering returns the way the critter is steered this tick: the stick or
// keys when they are used, or else, while a held pointer walks the critter
// and points outside the cell it stands in, from its feet towards the
// pointer, with byPointer true. It is zero when the critter is not steered.
func (s *Scene) steering(in engine.Input) (dir geom.Vec, byPointer bool) {
	if !in.Move.IsZero() {
		return in.Move, false
	}
	if !in.Pointing || s.awaitRelease || s.tapTarget != nil || s.walls == nil || s.walls.TileSize <= 0 {
		return geom.Vec{}, false
	}
	p := s.walkable.Clamp(s.camera.Add(in.Point))
	if s.walls.cellAt(p) == s.standingCell() {
		return geom.Vec{}, false
	}
	return p.Sub(s.player.Pos), true
}

// standingCell returns the cell holding the middle of the critter's feet
// box.
func (s *Scene) standingCell() Cell {
	box := s.player.Box()
	return s.walls.cellAt(box.Min.Add(box.Max).Scale(0.5))
}

// push pushes the block on cell c one cell towards f and reports whether it
// moved. A route planned for the pointer before the push is planned again.
func (s *Scene) push(c Cell, f entity.Facing) bool {
	if !s.board.Push(c, f) {
		return false
	}
	s.planned = false
	return true
}

// pawPiece is a puzzle piece the paw can act on: a push block on the cell it
// stands on now, a mushroom, a standing pot, a closed key door or a standing
// bramble. It covers the cells from at to last, both inclusive; only a door
// covers more than one.
type pawPiece struct {
	kind     PieceKind
	objectID int
	at, last Cell
}

// pieceInFront returns the puzzle piece the paw would act on, picked with
// entity.PickInteractable on the point of each piece's cells nearest the
// critter's feet, as for the bed, and false when there is none.
func (s *Scene) pieceInFront() (pawPiece, bool) {
	if s.walls == nil || s.walls.TileSize <= 0 {
		return pawPiece{}, false
	}
	var pieces []pawPiece
	for _, bl := range s.board.blocks {
		pieces = append(pieces, pawPiece{kind: PushBlock, objectID: bl.piece.ObjectID, at: bl.at, last: bl.at})
	}
	for _, op := range s.board.ordered {
		if op.piece.Kind == Mushroom {
			pieces = append(pieces, pawPiece{kind: Mushroom, objectID: op.piece.ObjectID, at: op.piece.Min, last: op.piece.Min})
		}
	}
	for _, p := range s.board.pots {
		if !p.lifted {
			pieces = append(pieces, pawPiece{kind: Pot, objectID: p.piece.ObjectID, at: p.piece.Min, last: p.piece.Min})
		}
	}
	for _, d := range s.board.doors {
		if d.piece.Key && !d.open {
			pieces = append(pieces, pawPiece{kind: Door, objectID: d.piece.ObjectID, at: d.piece.Min, last: d.piece.Max})
		}
	}
	for _, br := range s.board.brambles {
		if !br.cut {
			pieces = append(pieces, pawPiece{kind: Bramble, objectID: br.piece.ObjectID, at: br.piece.Min, last: br.piece.Min})
		}
	}
	if len(pieces) == 0 {
		return pawPiece{}, false
	}
	t := s.walls.TileSize
	points := make([]geom.Vec, len(pieces))
	for i, p := range pieces {
		points[i] = cellsRect(p.at, p.last, t).Clamp(s.player.Pos)
	}
	i, ok := entity.PickInteractable(s.player.Pos, s.player.Facing, points)
	if !ok {
		return pawPiece{}, false
	}
	return pieces[i], true
}

// stepFrom presses the step tile, if any, on the cell under the critter's
// feet (see standingCell) when that is another cell than from, the one they
// were in at the start of the tick; onGrid is false when the map had no grid
// then, and nothing is pressed. Standing or walking about inside one
// cell never presses its tile again.
func (s *Scene) stepFrom(from Cell, onGrid bool) {
	if !onGrid {
		return
	}
	if c, _ := s.feetCell(); c != from {
		s.board.Step(c)
	}
}

// feetCell returns standingCell, and false when the map has no grid to
// stand on.
func (s *Scene) feetCell() (Cell, bool) {
	if s.walls == nil || s.walls.TileSize <= 0 {
		return Cell{}, false
	}
	return s.standingCell(), true
}

// holdStill is a tick of the hitstop: it counts the hitstop down by f.DT,
// remembers a paw press for after it, tells the audio of a tick without
// walking and keeps the camera on the critter for the view's size. Nothing
// else in the world moves, the game clock included.
func (s *Scene) holdStill(f engine.Frame) {
	s.hitstop -= time.Duration(math.Round(f.DT * float64(time.Second)))
	if f.Input.Paw {
		s.pawHeld = true
	}
	if s.audio != nil {
		s.audio.Tick(f.DT, false)
	}
	s.follow(f.View)
}

// follow sets the view size to view's and moves the camera toward the
// critter's body.
func (s *Scene) follow(view engine.View) {
	s.viewSize = geom.Vec{X: float64(view.W), Y: float64(view.H)}
	focus := s.player.Pos.Sub(geom.Vec{Y: focusLift})
	s.camera = engine.SmoothCameraFor(focus, view.W, view.H, s.bounds, view.Scale)
}

// pickAction returns the action the animator shows on top of idle and walk,
// and how many seconds into it: the nap while napping, otherwise the swing
// while one is under way, otherwise the hurt action until
// combat.InvulnerableFor has passed since a hazard last took a petal,
// otherwise none.
func (s *Scene) pickAction() (string, float64) {
	if s.health.Napping() {
		return anim.AnimNap, (s.now() - s.napAt).Seconds()
	}
	if s.player.Swinging() {
		return anim.AnimSwing, s.player.SwingProgress() * entity.SwingTime
	}
	if s.hurt {
		if since := s.now() - s.hurtAt; since < combat.InvulnerableFor {
			return anim.AnimHurt, since.Seconds()
		}
	}
	return "", 0
}

// walkToPointer walks the critter to p, the pointer's world position, around
// solid scenery. It plans a new route when the critter is not walking or p is
// in another cell than the current route was planned for; otherwise only the
// route's end follows p, when the route ends on the pointer, moved to where
// the critter's box fits in p's cell.
func (s *Scene) walkToPointer(p geom.Vec) {
	tap := s.walkable.Clamp(p)
	g := s.walls
	if g == nil || g.TileSize <= 0 {
		s.player.WalkTo(tap)
		return
	}
	box := s.player.Box()
	r := router{grid: g, box: box.Max.Sub(box.Min)}
	cell := g.cellAt(tap)
	if _, walking := s.player.Target(); walking && s.planned && cell == s.plannedFor {
		if s.toTap {
			// The route ends in this open cell; end it where the box fits,
			// as plan does.
			s.player.Retarget(r.fit(tap))
		}
		return
	}
	route, toTap := r.plan(s.player.Pos, tap)
	s.player.WalkAlong(route)
	s.planned, s.plannedFor, s.toTap = true, cell, toTap
}

// steer turns this tick's movement input into where the critter goes. The
// stick or keys win and drop a tapped villager or enemy. A press on a
// villager makes it the tap target, which the critter walks to until it is in
// reach; otherwise a press on a live enemy makes it the tapped enemy, which
// the critter walks to and swings at until it is defeated (see
// chaseTapEnemy); a press anywhere else drops both and, like a held pointer,
// walks the critter to the point. It returns true when it walked the critter
// toward the tapped enemy this tick.
func (s *Scene) steer(in engine.Input, pressed bool) bool {
	if !in.Move.IsZero() {
		s.tapTarget = nil
		s.tapEnemy = nil
		return false
	}
	if pressed && !s.awaitRelease {
		point := s.camera.Add(in.Point)
		s.tapTarget = s.villagerAt(point)
		s.tapEnemy = nil
		if s.tapTarget == nil {
			s.tapEnemy = s.enemyAt(point)
		}
		if s.tapTarget != nil || s.tapEnemy != nil {
			// The rest of this press walks to the villager or the enemy,
			// not the point.
			s.awaitRelease = true
		}
	}
	if s.tapTarget != nil {
		if !s.reachTapTarget() {
			s.player.WalkTo(s.tapTarget.Pos)
		}
		return false
	}
	if s.tapEnemy != nil {
		return s.chaseTapEnemy()
	}
	if in.Pointing && !s.awaitRelease {
		s.walkToPointer(s.camera.Add(in.Point))
	}
	return false
}

// enemyAt returns the live enemy whose sprite box, grown by enemyTapMargin on
// each side, holds the world point p, the one standing lowest in the view
// when boxes overlap, as it is drawn on top, or nil when there is none.
func (s *Scene) enemyAt(p geom.Vec) *entity.Enemy {
	var hit *entity.Enemy
	for _, e := range s.enemies {
		if e.Defeated() || !e.Box().Inset(-enemyTapMargin).Contains(p) {
			continue
		}
		if hit == nil || e.Pos.Y >= hit.Pos.Y {
			hit = e
		}
	}
	return hit
}

// chaseTapEnemy moves the critter on against the tapped enemy, dropping it
// once it is defeated. In swing reach of the enemy the critter stops and,
// when no swing is under way, swings straight at it. Out of reach it walks
// toward the enemy in a straight line, and chaseTapEnemy returns true.
func (s *Scene) chaseTapEnemy() bool {
	e := s.tapEnemy
	if e.Defeated() {
		s.tapEnemy = nil
		return false
	}
	if !s.inSwingReach(e) {
		s.player.WalkTo(e.Pos)
		// This walk is no pointer route for walkToPointer to retarget.
		s.planned = false
		return true
	}
	s.player.Place(s.player.Pos)
	if !s.player.Swinging() {
		s.startSwing(s.aimAt(e))
	}
	return false
}

// aimAt returns the direction from the swing's origin to the centre of e's
// hurt-box.
func (s *Scene) aimAt(e *entity.Enemy) geom.Vec {
	hb := e.HurtBox()
	return hb.Min.Add(hb.Max).Scale(0.5).Sub(s.player.SwingOrigin())
}

// inSwingReach reports whether a swing aimed from the critter straight at e
// would hit it: the swing box along aimAt overlaps e's hurt-box.
func (s *Scene) inSwingReach(e *entity.Enemy) bool {
	box := combat.SwingBox(s.player.SwingOrigin(), s.aimAt(e), entity.StickLength)
	return combat.Overlap(box, e.HurtBox())
}

// villagerAt returns the villager whose tap box holds the world point p, the
// one standing lowest in the view when boxes overlap, as it is drawn on top,
// or nil when there is none.
func (s *Scene) villagerAt(p geom.Vec) *entity.NPC {
	var hit *entity.NPC
	for _, n := range s.npcs {
		box := geom.Rect{
			Min: geom.Vec{X: n.Pos.X - tapHalfWidth, Y: n.Pos.Y - tapAbove},
			Max: geom.Vec{X: n.Pos.X + tapHalfWidth, Y: n.Pos.Y + tapBelow},
		}
		if box.Contains(p) && (hit == nil || n.Pos.Y >= hit.Pos.Y) {
			hit = n
		}
	}
	return hit
}

// reachTapTarget checks whether the critter's feet are within reach of the
// tapped villager. If so, the critter stops, faces it and starts an
// interaction with it, the target is dropped and it returns true.
func (s *Scene) reachTapTarget() bool {
	n := s.tapTarget
	off := n.Pos.Sub(s.player.Pos)
	if off.Len() > entity.InteractReach {
		return false
	}
	s.player.Place(s.player.Pos)
	s.player.Facing = s.player.Facing.Toward(off)
	s.interact(n)
	s.tapTarget = nil
	return true
}

// paw throws the pot the critter carries, whatever is in front of it.
// Otherwise it acts on what pawTarget picks: it starts an interaction with a
// villager, picks up an item or reports a wild critter to the wild encounter
// sink. With none of them in reach it feeds a hungry boss within
// entity.InteractReach. When there is none of these it acts on the puzzle
// piece in front of it (see pieceInFront): it pushes a block one cell the way
// it faces, lights a mushroom, lifts a pot, asks to unlock a key door or
// cuts a bramble when the critter carries the Snippers. A block that cannot
// move, a mushroom of a solved puzzle, a key door that stays locked, or a
// bramble without the Snippers, is still what the paw acts on: nothing else
// happens. With no piece in front it reports the wall slot in front of it to
// the WithWallSlots sink (see wallSlotInFront), sleeps when a bed is in front
// of it,
// pets the companion when pawTarget picked it and the stick has nothing to
// swing at in front (see swingTargetInFront and petCompanion), or otherwise
// swings the stick, aimed by combat.Aim along the facing at the live enemies.
// A swing is not started while one is under way.
func (s *Scene) paw() {
	if s.carrying {
		s.throw()
		return
	}
	kind, i := s.pawTarget()
	switch kind {
	case pawVillager:
		s.interact(s.npcs[i])
		return
	case pawItem:
		s.pickUp(s.m.items[i])
		return
	case pawWild:
		w := s.wild[i]
		s.onWildEncounter(WildEncounter{ID: w.id, Species: w.species})
		return
	}
	if s.feedBoss() {
		return
	}
	if p, ok := s.pieceInFront(); ok {
		switch p.kind {
		case PushBlock:
			s.push(p.at, s.player.Facing)
		case Mushroom:
			s.board.Light(p.objectID)
		case Pot:
			s.lift(p.objectID, p.at)
		case Door:
			s.unlock(p.objectID)
		case Bramble:
			s.cut(p.objectID)
		}
		return
	}
	if id, ok := s.wallSlotInFront(); ok {
		s.onWallSlot(s.mapName, id)
		return
	}
	if s.bedInReach() {
		s.sleep()
		return
	}
	if kind == pawCompanion && !s.swingTargetInFront() {
		s.petCompanion()
		return
	}
	if s.player.Swinging() {
		return
	}
	var targets []geom.Vec
	for _, e := range s.enemies {
		if !e.Defeated() {
			hb := e.HurtBox()
			targets = append(targets, hb.Min.Add(hb.Max).Scale(0.5))
		}
	}
	s.startSwing(combat.Aim(s.player.SwingOrigin(), s.player.Facing.Dir(), targets))
}

// swingTargetInFront reports whether the stick has something to swing at in
// front of the critter: a live enemy, or a boss still fighting (neither
// hungry nor a friend), whose hurt-box centre is inside the aim-assist cone
// from the swing's origin along the facing (see combat.InAimCone). The
// companion stands a step behind on the trail, so it is in front whenever
// the critter turns back; then the paw must still swing, not pet it.
func (s *Scene) swingTargetInFront() bool {
	origin, facing := s.player.SwingOrigin(), s.player.Facing.Dir()
	for _, e := range s.enemies {
		if !e.Defeated() && combat.InAimCone(origin, facing, rectCenter(e.HurtBox())) {
			return true
		}
	}
	for _, b := range s.bosses {
		if !b.actor.Hungry() && !b.actor.Friend() && combat.InAimCone(origin, facing, rectCenter(b.actor.HurtBox())) {
			return true
		}
	}
	return false
}

// startSwing swings the stick along dir, with no enemy hit by it yet, and
// plays swingSound, unless a swing is under way. When WithSparkle says the
// swing shoots (see shootsSparkle), it launches a sparkle from the swing's
// origin along the swing and plays wandSound instead, and the swing box hits
// no enemy.
func (s *Scene) startSwing(dir geom.Vec) {
	if s.player.Swing(dir) {
		s.swingHit = s.swingHit[:0]
		s.swingShot = s.shootsSparkle()
		sound := swingSound
		if s.swingShot {
			s.launchSparkle()
			sound = wandSound
		}
		s.playSound(sound)
	}
}

// lift lifts the standing pot with object id objectID, on cell c: the cell
// opens, the critter carries the pot, and what it hid is left on the cell. A
// pot with holds hid exactly that; a pot without holds rolls the WithPots
// drop table with the WithDrops generator and leaves each item rolled, and
// nothing without either option.
func (s *Scene) lift(objectID int, c Cell) {
	holds, ok := s.board.Lift(objectID)
	if !ok {
		return
	}
	s.carrying = true
	s.planned = false
	t := s.walls.TileSize
	pos := geom.Vec{X: (float64(c.Col) + 0.5) * t, Y: (float64(c.Row) + 0.5) * t}
	if holds == "" {
		if s.dropRNG == nil {
			return
		}
		for _, id := range combat.RollDrops(s.potDrops, s.dropRNG) {
			s.revealed = append(s.revealed, potContent{
				item:   ItemSpawn{ObjectID: objectID, ItemID: id, Pos: pos},
				heart:  id == heartDrop,
				rolled: true,
			})
		}
		return
	}
	s.revealed = append(s.revealed, potContent{
		item:  ItemSpawn{ObjectID: objectID, ItemID: holds, Pos: pos},
		heart: holds == heartHolds,
	})
}

// heartHolds is what a pot's holds property says when the pot hides a heart.
const heartHolds = "heart"

// potContent is what a lifted pot left on its cell: a heart, or a catalog
// item as an ItemSpawn with the pot's object id and the middle of its cell.
// rolled is set when it came from the WithPots drop table rather than the
// pot's holds, and gone once the critter has picked it up.
type potContent struct {
	item   ItemSpawn
	heart  bool
	rolled bool
	gone   bool
}

// revealedShown reports whether r lies on its cell now: a heart or a rolled
// item until it is picked up, an item from holds only while itemAvailable
// says so for its ItemSpawn.
func (s *Scene) revealedShown(r potContent) bool {
	if r.gone {
		return false
	}
	return r.heart || r.rolled || s.itemAvailable(r.item)
}

// pickUpRevealed picks up every shown heart or item a lifted pot left behind
// that the critter's feet are within entity.PickupReach of, in the order
// the pots were lifted. A heart restores one petal, never above the maximum,
// is used up even at full petals and sends up a hearts burst where it lay;
// an item from holds goes to the picked sink, with its sparkle, as pickUp
// hands it. What the pot rolled is picked up like a ground drop: a heart
// also plays heartPickupSound, and an item goes to the WithDrops picked sink,
// plays pickupSound and sparkles.
func (s *Scene) pickUpRevealed() {
	for i := range s.revealed {
		r := &s.revealed[i]
		if r.item.Pos.Sub(s.player.Pos).Len() > entity.PickupReach || !s.revealedShown(*r) {
			continue
		}
		r.gone = true
		switch {
		case r.heart:
			s.health.Heal(1)
			s.fx.add(burstHearts, r.item.Pos)
			if r.rolled {
				s.playSound(heartPickupSound)
			}
		case r.rolled:
			if s.dropPicked != nil {
				s.dropPicked(r.item.ItemID)
			}
			s.playSound(pickupSound)
			s.fx.add(burstSparkle, r.item.Pos)
		default:
			s.pickUp(r.item)
		}
	}
}

// unlock asks the unlock sink of WithDoors to unlock the closed key door with
// object id objectID, and opens it on the board only when the sink says yes.
// Without the sink the door stays closed.
func (s *Scene) unlock(objectID int) {
	if s.doorUnlock == nil || !s.doorUnlock(s.mapName, objectID) {
		return
	}
	if s.board.Unlock(objectID) {
		s.planned = false
	}
}

// carries reports whether the gateHolds sink of WithGates says the critter
// carries the catalog item itemID; without the sink it carries nothing.
func (s *Scene) carries(itemID string) bool {
	return s.gateHolds != nil && s.gateHolds(itemID)
}

// cut cuts the standing bramble with object id objectID when the critter
// carries the Snippers, and tells the onBrambleCut sink of WithGates.
// Without the Snippers the bramble stays standing.
func (s *Scene) cut(objectID int) {
	if !s.carries(SnippersItem) || !s.board.Cut(objectID) {
		return
	}
	s.planned = false
	if s.onBrambleCut != nil {
		s.onBrambleCut(s.mapName, objectID)
	}
}

// wadeWhenBooted opens the shallow water of the current map once the critter
// carries the Splash Boots; open water stays open for the life of the board.
func (s *Scene) wadeWhenBooted() {
	if len(s.board.water) == 0 || s.board.Wading() || !s.carries(SplashBootsItem) {
		return
	}
	s.board.Wade()
	s.planned = false
}

// throw throws the carried pot from the critter's feet the way it faces; the
// critter carries nothing from now on. A pot still in flight from an earlier
// throw is replaced.
func (s *Scene) throw() {
	s.carrying = false
	s.thrown = throwPot(s.player.Pos, s.player.Facing)
}

// flyThrown moves the thrown pot on by dt seconds and drops it once it has
// broken.
func (s *Scene) flyThrown(dt float64) {
	if s.thrown == nil {
		return
	}
	s.thrown.fly(dt, s.walls, s.bounds)
	if s.thrown.broken {
		s.thrown = nil
	}
}

// Carrying reports whether the critter carries a pot over its head.
func (s *Scene) Carrying() bool {
	return s.carrying
}

// wallSlotInFront returns the Tiled object id of the wall slot the paw would
// reach: the slot whose rectangle's point nearest the critter's feet the
// critter would pick to interact with, as bedInReach aims at the bed. ok is
// false when WithWallSlots gave no onPaw sink or no slot is in reach.
func (s *Scene) wallSlotInFront() (objectID int, ok bool) {
	if s.onWallSlot == nil || len(s.m.wallSlots) == 0 {
		return 0, false
	}
	s.slotPoints = s.slotPoints[:0]
	for _, w := range s.m.wallSlots {
		s.slotPoints = append(s.slotPoints, w.Rect.Clamp(s.player.Pos))
	}
	i, ok := entity.PickInteractable(s.player.Pos, s.player.Facing, s.slotPoints)
	if !ok {
		return 0, false
	}
	return s.m.wallSlots[i].ObjectID, true
}

// drawWallSlots draws every wall slot of the map near view, when WithWallSlots
// gave an onPaw sink: the slot's sticker, as the wallSticker sink names it,
// fitted in the slot's rectangle when WithStickerImages has its image, and
// otherwise a faint dashed outline that shows the child where to paw.
func (s *Scene) drawWallSlots(view geom.Rect) {
	if s.onWallSlot == nil {
		return
	}
	near := view.Inset(-reach)
	for _, w := range s.m.wallSlots {
		if !rectsOverlap(w.Rect, near) {
			continue
		}
		var img *ebiten.Image
		if s.wallSticker != nil {
			if id := s.wallSticker(s.mapName, w.ObjectID); id != "" {
				img = s.stickerImages[id]
			}
		}
		if img == nil {
			drawEmptyWallSlot(&s.pen, w.Rect)
			continue
		}
		drawStickerOnWall(&s.pen, img, w.Rect)
	}
}

// bedInReach reports whether the paw would reach a bed: a prop of type bed
// whose rectangle's point nearest the critter's feet the critter would pick
// to interact with. Aiming at the nearest point rather than the middle lets
// the paw reach a solid bed of any size from any side.
func (s *Scene) bedInReach() bool {
	props := s.m.ObjectLayer("props")
	if props == nil {
		return false
	}
	elapsed := s.gameTime()
	var points []geom.Vec
	for _, obj := range props.Objects {
		if propKind(s.m, obj, elapsed, s.questDone) == bedProp {
			points = append(points, obj.Rect().Clamp(s.player.Pos))
		}
	}
	_, ok := entity.PickInteractable(s.player.Pos, s.player.Facing, points)
	return ok
}

// sleep turns day into night and night into day. The time of day, and with
// it the night tint, changes on this tick, but the picture does not snap: a
// crossfade from the world as it looked before (see startCrossfade) fades
// the old tint out over the new one.
func (s *Scene) sleep() {
	s.startCrossfade()
	if s.timeOfDay == critter.Night {
		s.timeOfDay = critter.Day
	} else {
		s.timeOfDay = critter.Night
	}
}

// TimeOfDay returns the scene's time of day: day when the scene starts, and
// changed only by sleeping in a bed.
func (s *Scene) TimeOfDay() critter.TimeOfDay {
	return s.timeOfDay
}

// MapName returns the name of the map the critter is on, as the map loader
// knows it, for example "village".
func (s *Scene) MapName() string {
	return s.mapName
}

// PlayerPos returns where the critter's feet are, in world pixels.
func (s *Scene) PlayerPos() geom.Vec {
	return s.player.Pos
}

// ViewRect returns the part of the map the camera showed on the last tick,
// in world pixels. It is empty before the first Update.
func (s *Scene) ViewRect() geom.Rect {
	return geom.Rect{Min: s.camera, Max: s.camera.Add(s.viewSize)}
}

// NPCPos returns where the feet of the villager id are now on the current
// map, in world pixels, and false when no villager of the map has that id.
func (s *Scene) NPCPos(id string) (geom.Vec, bool) {
	for _, n := range s.npcs {
		if n.ID == id {
			return n.Pos, true
		}
	}
	return geom.Vec{}, false
}

// pickVillager returns the index in s.npcs of the villager the paw would
// interact with now, and false when there is none.
func (s *Scene) pickVillager() (int, bool) {
	if len(s.npcs) == 0 {
		return 0, false
	}
	feet := make([]geom.Vec, len(s.npcs))
	for i, n := range s.npcs {
		feet[i] = n.Pos
	}
	return entity.PickInteractable(s.player.Pos, s.player.Facing, feet)
}

// pawKind is the kind of thing the paw would act on.
type pawKind int

const (
	pawNothing pawKind = iota
	pawVillager
	pawItem
	pawWild
	// pawCompanion is the companion, which the paw pets. It is the last
	// choice: it is only the target when no villager, item or wild critter
	// is, and paw acts on it only when nothing else is there to act on, not
	// even an enemy or a fighting boss to swing at.
	pawCompanion
)

// pawTarget returns what the paw would act on now, picked with
// entity.PickInteractable among the villagers, the shown items and, with
// WithWildEncounter, the wild critters; on equal distance a villager wins
// over an item and an item over a wild critter. When none of them qualifies
// it is the companion, if there is one and entity.PickInteractable picks it.
// i is the index of the target in s.npcs, in the map's items or in s.wild, by
// kind, and 0 for the companion; kind is pawNothing when there is nothing.
func (s *Scene) pawTarget() (kind pawKind, i int) {
	if kind, i := s.pawTargetBesidesCompanion(); kind != pawNothing {
		return kind, i
	}
	if s.companion != nil {
		feet := [1]geom.Vec{s.companion.follower.Pos}
		if _, ok := entity.PickInteractable(s.player.Pos, s.player.Facing, feet[:]); ok {
			return pawCompanion, 0
		}
	}
	return pawNothing, 0
}

// pawCandidate is one thing the paw could act on: its kind and its index in
// s.npcs, s.m.items or s.wild.
type pawCandidate struct {
	kind pawKind
	i    int
}

// pawTargetBesidesCompanion is pawTarget among the villagers, the shown items
// and the wild critters only. It gathers the candidates in s.pawFeet and
// s.pawCands, so asking every frame makes no new slices.
func (s *Scene) pawTargetBesidesCompanion() (kind pawKind, i int) {
	s.pawFeet, s.pawCands = s.pawFeet[:0], s.pawCands[:0]
	add := func(k pawKind, j int, pos geom.Vec) {
		s.pawFeet = append(s.pawFeet, pos)
		s.pawCands = append(s.pawCands, pawCandidate{kind: k, i: j})
	}
	for j, n := range s.npcs {
		add(pawVillager, j, n.Pos)
	}
	for j, it := range s.m.items {
		if s.itemAvailable(it) {
			add(pawItem, j, it.Pos)
		}
	}
	if s.onWildEncounter != nil {
		for j, w := range s.wild {
			add(pawWild, j, w.Pos)
		}
	}
	if len(s.pawFeet) == 0 {
		return pawNothing, 0
	}
	k, ok := entity.PickInteractable(s.player.Pos, s.player.Facing, s.pawFeet)
	if !ok {
		return pawNothing, 0
	}
	return s.pawCands[k].kind, s.pawCands[k].i
}

// itemAvailable reports whether it, an item of the current map, lies there
// to be picked up now: WithItems was given, it was not picked up since the
// critter entered the map, and the shown sink says it is shown.
func (s *Scene) itemAvailable(it ItemSpawn) bool {
	if s.itemShown == nil || s.itemPicked == nil || s.taken[it.ObjectID] {
		return false
	}
	return s.itemShown(s.mapName, it)
}

// pickUpUnderfoot picks up every shown item the critter's feet are within
// entity.PickupReach of, in layer order.
func (s *Scene) pickUpUnderfoot() {
	for _, it := range s.m.items {
		if it.Pos.Sub(s.player.Pos).Len() <= entity.PickupReach && s.itemAvailable(it) {
			s.pickUp(it)
		}
	}
}

// pickUp marks it taken for the rest of this visit to the map, hands it to
// the picked sink and starts a sparkle burst where it lay.
func (s *Scene) pickUp(it ItemSpawn) {
	if s.taken == nil {
		s.taken = make(map[int]bool)
	}
	s.taken[it.ObjectID] = true
	s.itemPicked(s.mapName, it)
	s.fx.add(burstSparkle, it.Pos)
}

// interact starts an interaction with n, replacing one not yet taken, and
// tells the interaction sink of it.
func (s *Scene) interact(n *entity.NPC) {
	s.pending = &Interaction{NPC: n.ID}
	s.lastNPC = n.ID
	if s.onInteract != nil {
		s.onInteract(Interaction{NPC: n.ID})
	}
}

// TakeInteraction returns the interaction the critter started since the last
// call, and false when it started none.
func (s *Scene) TakeInteraction() (Interaction, bool) {
	if s.pending == nil {
		return Interaction{}, false
	}
	in := *s.pending
	s.pending = nil
	return in, true
}

// updateEnemies steps every enemy toward the critter, hits each enemy whose
// hurt-box the swing box touches for the swing's damage (see
// currentSwingDamage) when swinging is true, the swing shot no sparkle and
// it has not hit the enemy yet, lets each hazard that touches the critter's
// hurt-box hit it for the enemy's damage (see hurtCritter), drops the
// enemies that have run off after their defeat, and then moves the sparkles
// in flight on by dt seconds, each hitting the first enemy it touches (see
// flySparkles). Swing and sparkle hits are landed alike (see hitEnemy). On a
// tick a swing or a sparkle hits at least one enemy it plays hitSound once,
// and poofSound once as well when at least one of them is defeated, and
// starts a hitstop of hitstopTime.
func (s *Scene) updateEnemies(swinging bool, dt float64) {
	hurt := s.player.HurtBox()
	swing := s.player.SwingBox()
	hit, defeated := false, false
	damage := s.currentSwingDamage()
	s.tickDefeats = s.tickDefeats[:0]
	kept := s.enemies[:0]
	for _, e := range s.enemies {
		e.Update(s.player.Pos, s.walkable)
		if swinging && !s.swingShot && !slices.Contains(s.swingHit, e) && combat.Overlap(e.HurtBox(), swing) {
			h, d := s.hitEnemy(e, damage)
			if h {
				s.swingHit = append(s.swingHit, e)
			}
			hit = hit || h
			defeated = defeated || d
		}
		for _, h := range e.Hazards() {
			if combat.Overlap(h, hurt) {
				s.hurtCritter(e.Def().Damage)
			}
		}
		if !e.Gone() {
			kept = append(kept, e)
		}
	}
	clear(s.enemies[len(kept):])
	s.enemies = kept
	h, d := s.flySparkles(dt)
	hit = hit || h
	defeated = defeated || d
	if hit {
		s.playSound(hitSound)
		s.hitstop = hitstopTime
	}
	if defeated {
		s.playSound(poofSound)
	}
}

// hitEnemy hits e for damage, as a swing or a sparkle does, and reports
// whether the hit landed and whether it defeated e. A landed hit pops at e's
// hurt-box; a defeat also poofs, joins tickDefeats and rolls e's drops (see
// rollDrops).
func (s *Scene) hitEnemy(e *entity.Enemy, damage int) (hit, defeated bool) {
	// Hit lands on no enemy already defeated, so a defeat seen after a
	// landed hit is new.
	if !e.Hit(damage) {
		return false, false
	}
	s.fx.add(burstPop, rectCenter(e.HurtBox()))
	if !e.Defeated() {
		return true, false
	}
	s.tickDefeats = append(s.tickDefeats, e)
	s.fx.add(burstPoof, rectCenter(e.Box()))
	s.rollDrops(e.Def().Drops, e.Pos)
	return true, true
}

// currentSwingDamage returns how many hit points a swing takes off each
// enemy it hits: the WithSwingDamage answer, asked now so a weapon granted
// mid-visit applies at once, else defaultSwingDamage.
func (s *Scene) currentSwingDamage() int {
	if s.swingDamage == nil {
		return defaultSwingDamage
	}
	return s.swingDamage()
}

// hurtCritter lets a hazard hit the critter for damage. A hit that takes
// petals records its time for the hurt action and the fight cooldown (see
// fighting), and plays hurtSound; one that
// takes the last petal also records its time for the nap. During the
// invulnerability second after a hit the hazard does nothing, so hurtSound
// plays at most once per tick.
func (s *Scene) hurtCritter(damage int) {
	if !s.health.Hit(damage) {
		return
	}
	s.hurt, s.hurtAt = true, s.now()
	s.fx.add(burstPop, rectCenter(s.player.HurtBox()))
	if s.health.Napping() {
		s.napAt = s.now()
		s.sparkles = s.sparkles[:0]
	}
	s.playSound(hurtSound)
}

// updateBosses steps every boss toward the critter, hits each boss whose
// hurt-box the swing box touches for the swing's damage when swinging is
// true and the swing shot no sparkle (a boss takes a hit only while it
// sulks, loses exactly one star whatever the damage, and the hit ends the
// sulk, so a swing lands at most once; a sparkle swing's hits on bosses are
// the sparkle's, see flySparkles), and lets each hazard touching the
// critter's hurt-box hit it for combat.GrubDamage (see hurtCritter).
func (s *Scene) updateBosses(swinging bool) {
	hurt := s.player.HurtBox()
	swing := s.player.SwingBox()
	for _, b := range s.bosses {
		b.actor.Update(s.player.Pos, s.walkable)
		if swinging && !s.swingShot && combat.Overlap(b.actor.HurtBox(), swing) {
			b.actor.Hit(s.currentSwingDamage())
		}
		for _, h := range b.actor.Hazards() {
			if combat.Overlap(h, hurt) {
				s.hurtCritter(combat.GrubDamage)
			}
		}
	}
}

// fighting reports whether the critter is in a fight, which keeps its petals
// from regrowing: a boss on the map is fighting (BossStars is ok), the
// critter's feet are in a room whose doors are locked, an awake, undefeated
// enemy's feet are within fightRange of the critter's, or less than
// fightCooldown has passed since the critter last lost a petal. Sleeping
// enemies, as in Peaceful mode, and defeated ones running off never count.
func (s *Scene) fighting() bool {
	if _, _, ok := s.BossStars(); ok {
		return true
	}
	if s.inLockedRoom() {
		return true
	}
	if s.hurt && s.now()-s.hurtAt < fightCooldown {
		return true
	}
	for _, e := range s.enemies {
		if !e.Asleep() && !e.Defeated() && e.Pos.Sub(s.player.Pos).Len() <= fightRange {
			return true
		}
	}
	return false
}

// feedBoss gives a berry to the nearest hungry boss whose feet are within
// entity.InteractReach of the critter's, which makes it a friend, remembers
// it in s.friends, calls the boss-fed function once to take the berry,
// sends up a hearts burst and a sparkle burst from the middle of its
// hurt-box, tells the befriend sink once and cheers the companion. The boss
// becomes a friend whether or not a berry was taken. It returns false when no
// hungry boss is in reach.
func (s *Scene) feedBoss() bool {
	var near *boss
	best := 0.0
	for i := range s.bosses {
		b := &s.bosses[i]
		dist := b.actor.Position().Sub(s.player.Pos).Len()
		if !b.actor.Hungry() || dist > entity.InteractReach {
			continue
		}
		if near == nil || dist < best {
			near, best = b, dist
		}
	}
	if near == nil || !near.actor.Feed() {
		return false
	}
	s.friends[near.id] = true
	if s.onBossFed != nil {
		// No snack to take is no failure: the boss is befriended anyway.
		s.onBossFed()
	}
	middle := rectCenter(near.actor.HurtBox())
	s.fx.add(burstHearts, middle)
	s.fx.add(burstSparkle, middle)
	if s.onBefriend != nil {
		s.onBefriend(BossBefriended{Boss: near.id, Sticker: near.id})
	}
	s.cheerCompanion()
	return true
}

// Boss returns the first boss of the current map as a Grub, or nil when the
// map has none or its first boss is not one.
func (s *Scene) Boss() *entity.Grub {
	if len(s.bosses) == 0 {
		return nil
	}
	g, _ := s.bosses[0].actor.(*entity.Grub)
	return g
}

// BossStars returns how many stars the first boss of the current map still
// fighting has left, out of total, for the HUD's star row. ok is false when
// no boss on the map is fighting: there is none, or each is hungry or a
// friend, as in Peaceful mode.
func (s *Scene) BossStars() (left, total int, ok bool) {
	for _, b := range s.bosses {
		if !b.actor.Hungry() && !b.actor.Friend() {
			return b.actor.Stars(), combat.GrubStars, true
		}
	}
	return 0, 0, false
}

// nap wakes the critter at the last checkpoint touched on this map visit, or
// else at the entrance, with full petals. Cleared rooms stay cleared; other
// rooms open and take their fresh enemies. Every boss is rebuilt, and a
// befriended one stays a friend. The map's puzzle board is rebuilt too, so
// unsolved puzzles start over, and so does the companion's wait before its
// next nip. Pointer walking waits for a release after the nap.
func (s *Scene) nap() error {
	if s.now()-s.napAt < napTime {
		s.player.Place(s.player.Pos)
		s.tapTarget = nil
		s.tapEnemy = nil
		return nil
	}
	enemies, err := s.spawnEnemies(s.m)
	if err != nil {
		return fmt.Errorf("map %q: %w", s.mapName, err)
	}
	bosses, err := s.spawnBosses(s.m)
	if err != nil {
		return fmt.Errorf("map %q: %w", s.mapName, err)
	}
	s.buildBoard()
	s.player.Walls = s.walls
	for _, n := range s.npcs {
		n.Walls = s.walls
	}
	for _, w := range s.wild {
		w.Walls = s.walls
	}
	s.player.Place(s.wakePoint())
	s.updateGates()
	s.placeCompanion()
	s.nipper.Reset()
	// A tapped villager is no longer walked to after a nap.
	s.tapTarget = nil
	s.enemies = s.napRooms(enemies)
	for _, e := range s.enemies {
		e.Walls = s.walls
	}
	s.bosses = bosses
	for _, b := range bosses {
		b.actor.SetWalls(s.walls)
	}
	s.fx.reset()
	s.health.Wake()
	s.awaitRelease = true
	return nil
}

// Lights returns the light sources of the current map: on a dark map the
// lantern the critter carries, centred on its body at the camera's focus, and
// the light of a companion that lights the dark (see companionLight); on any
// other map none. The slice returned is owned by the scene and is
// overwritten by the next call to Lights; a caller that keeps the lights
// past that must copy them.
func (s *Scene) Lights() []Light {
	if !s.m.Dark {
		return nil
	}
	s.lights = append(s.lights[:0], Light{Pos: s.player.Pos.Sub(geom.Vec{Y: focusLift}), Radius: lanternRadius})
	if l, ok := s.companionLight(); ok {
		s.lights = append(s.lights, l)
	}
	return s.lights
}

// NightTint reports whether the world is drawn tinted blue: at night on any
// map that is not dark. A dark map keeps only its darkness and lantern.
func (s *Scene) NightTint() bool {
	return s.timeOfDay == critter.Night && !s.m.Dark
}

// DrawWorld draws the ground and decor layers, room doors, wall slots (see
// drawWallSlots), props, checkpoint
// sunflowers, items, ground drops, puzzle pieces, closed gates, the critter
// with the pot it carries, its companion, villagers, wild critters, enemies and
// bosses back to front by the Y of their feet (see drawOrder), then the
// enemies' spores, the bosses'
// glow-blobs, the pops and poofs under way (see drawEffects) and the above
// layer. Night tint and map darkness are drawn over the world, and while a
// crossfade is under way the picture from before the last warp or sleep is
// drawn over all of it, as opaque as the transition says. DrawWorld remembers
// the shape of c for the next warp's or sleep's snapshot.
func (s *Scene) DrawWorld(c engine.Canvas) {
	b := c.Image.Bounds()
	s.shot = canvasShape{w: b.Dx(), h: b.Dy(), scale: c.Scale, offX: c.OffX - float64(b.Min.X), offY: c.OffY - float64(b.Min.Y)}
	s.drawWorld(c)
	a := s.transition.alpha()
	if a <= 0 || s.snapshot == nil || s.snapshot.Bounds().Size() != b.Size() {
		return
	}
	var op ebiten.DrawImageOptions
	op.GeoM.Translate(float64(b.Min.X), float64(b.Min.Y))
	op.ColorScale.ScaleAlpha(float32(a))
	c.Image.DrawImage(s.snapshot, &op)
}

// drawWorld draws the world on c as DrawWorld says, without the crossfade.
func (s *Scene) drawWorld(c engine.Canvas) {
	c.Image.Fill(ink)
	s.pen.begin(c, s.camera)
	view := geom.Rect{Min: s.camera, Max: s.camera.Add(s.viewSize)}
	c0, r0, c1, r1 := s.m.VisibleCells(view)
	elapsed := time.Duration(s.elapsed * float64(time.Second))

	drawTileLayer(&s.pen, s.scenery, s.m, s.m.TileLayer("ground"), c0, r0, c1, r1, elapsed)
	drawTileLayer(&s.pen, s.scenery, s.m, s.m.TileLayer("decor"), c0, r0, c1, r1, elapsed)
	drawRoomDoors(&s.pen, s.scenery, s.rooms, view)
	s.drawWallSlots(view)
	props := s.m.ObjectLayer("props")
	for _, a := range s.drawOrder(view) {
		switch a.kind {
		case actorProp:
			drawProp(&s.pen, s.scenery, s.m, props.Objects[a.i], elapsed, s.questDone)
		case actorCheckpoint:
			drawSunflowerAt(&s.pen, s.scenery, s.checkpoint.areas[a.i], s.m.TileSize)
		case actorPlayer:
			s.drawPlayer()
		case actorCompanion:
			s.drawCompanion()
		case actorVillager:
			n := s.npcs[a.i]
			if art, ok := s.villagerArt[n.ID]; ok {
				view, mirrored := n.Facing.View()
				s.poses = s.villagerAnim[a.i].AppendPose(s.poses[:0], view)
				poses := s.poses
				for i := range poses {
					poses[i].Mirrored = mirrored
				}
				drawCharacterImages(&s.pen, n.Pos, poses, art.images)
			} else {
				panic(fmt.Sprintf("missing villager artwork %q", n.ID))
			}
		case actorWild:
			s.drawWild(s.wild[a.i])
		case actorEnemy:
			s.drawEnemy(s.enemies[a.i])
		case actorBoss:
			s.drawBoss(s.bosses[a.i])
		case actorItem:
			it := s.m.items[a.i]
			s.drawItem(it.ItemID, it.Pos)
		case actorPiece:
			s.drawPiece(s.m.puzzles[a.i])
		case actorBlock:
			t := s.walls.TileSize
			at := s.board.blocks[a.i].at
			drawPushBlock(&s.pen, float64(at.Col)*t, float64(at.Row)*t, t)
		case actorContent:
			r := s.revealed[a.i]
			if r.heart {
				drawHeartItem(&s.pen, r.item.Pos.X, r.item.Pos.Y)
			} else {
				s.drawItem(r.item.ItemID, r.item.Pos)
			}
		case actorThrown:
			// The pot leaves the critter's paws at carrying height and
			// sinks towards the ground as it flies.
			tp := s.thrown
			drawPotShadow(&s.pen, tp.pos.X, tp.pos.Y)
			drawPot(&s.pen, tp.pos.X, tp.pos.Y-carryLift*(1-tp.flown/throwRange))
		case actorSparkle:
			s.drawSparkleShot(s.sparkles[a.i].pos)
		case actorCarried:
			drawPot(&s.pen, s.player.Pos.X, s.player.Pos.Y-carryLift)
		case actorGate:
			drawClosedGate(&s.pen, s.gates[a.i].gate)
		case actorDrop:
			d := s.drops[a.i]
			s.drawItem(d.itemID, d.pos)
		}
	}
	s.drawSpores(view)
	s.drawGlowBlobs(view)
	s.drawBristleconePinecones(view)
	s.drawCrabBubbles(view)
	s.drawQueenHoney(view)
	s.drawEffects(view)
	drawTileLayer(&s.pen, s.scenery, s.m, s.m.TileLayer("above"), c0, r0, c1, r1, elapsed)
	if s.NightTint() {
		s.pen.rect(view.Min.X, view.Min.Y, s.viewSize.X, s.viewSize.Y, nightTint)
	}
	if s.m.Dark {
		s.mask.draw(c, s.camera, s.viewSize, s.Lights())
	}
}

// actorKind is the kind of thing in the draw order.
type actorKind int

const (
	actorVillager actorKind = iota
	actorWild
	actorEnemy
	actorPlayer
	actorProp
	actorBoss
	actorItem
	actorCheckpoint
	// actorPiece is a puzzle piece other than a push block: a flower
	// switch, mushroom, painting, step tile, standing pot or door.
	actorPiece
	// actorBlock is a push block, where it stands now.
	actorBlock
	// actorContent is a heart or item a lifted pot left on its cell.
	actorContent
	// actorThrown is the pot in flight.
	actorThrown
	// actorSparkle is a sparkle in flight.
	actorSparkle
	// actorCarried is the pot the critter carries over its head.
	actorCarried
	// actorDrop is a ground drop a defeated enemy left.
	actorDrop
	// actorCompanion is the befriended critter following the critter.
	actorCompanion
	// actorGate is a closed gate.
	actorGate
)

// actor is one thing in the draw order: its kind, its index in s.npcs,
// s.wild, s.enemies, s.bosses, the objects of the props layer, the map's
// items, checkpoint areas or puzzle pieces, the board's blocks, s.revealed,
// s.drops or s.sparkles (none for the critter, its companion and the pots it
// carries or threw), and the Y of its feet.
type actor struct {
	kind actorKind
	i    int
	y    float64
}

// drawOrder returns props, checkpoint sunflowers, shown items, ground drops,
// puzzle pieces, closed gates, villagers, wild critters, enemies and bosses
// near view, the companion and the critter, ordered by the Y of their feet, so
// whatever stands lower in the view overlaps whatever stands behind it. A
// prop's feet are the bottom edge of its rectangle, and a flat prop such as a
// rug goes behind everything else; an item's or a ground drop's feet are its
// position. Puzzle pieces, the pot in flight and the sparkles in flight are
// placed as appendPieces says. At the same Y an
// item or a drop is drawn over a prop or sunflower, a piece over those, a
// character over all of them, the companion over the other characters and the
// critter over the companion. The pot the critter carries comes right after
// the critter.
// The returned slice is reused by the next call.
func (s *Scene) drawOrder(view geom.Rect) []actor {
	s.actors = s.actors[:0]
	// Props go in first and the critter last, so the stable sort draws
	// characters over props and the critter over the others at the same Y.
	if props := s.m.ObjectLayer("props"); props != nil {
		near := view.Inset(-reach)
		for i, obj := range props.Objects {
			r := obj.Rect()
			if !rectsOverlap(r, near) {
				continue
			}
			y := r.Max.Y
			if flatProp(propKind(s.m, obj, 0, s.questDone)) {
				y = math.Inf(-1) // under everything, wherever it stands
			}
			s.actors = append(s.actors, actor{kind: actorProp, i: i, y: y})
		}
	}
	for i, a := range s.checkpoint.areas {
		if rectsOverlap(sunflowerBox(a, s.m.TileSize), view.Inset(-reach)) {
			s.actors = append(s.actors, actor{kind: actorCheckpoint, i: i, y: a.Max.Y})
		}
	}
	nearItem := view.Inset(-itemReach)
	for i, it := range s.m.items {
		if nearItem.Contains(it.Pos) && s.itemAvailable(it) {
			s.actors = append(s.actors, actor{kind: actorItem, i: i, y: it.Pos.Y})
		}
	}
	for i, d := range s.drops {
		if nearItem.Contains(d.pos) {
			s.actors = append(s.actors, actor{kind: actorDrop, i: i, y: d.pos.Y})
		}
	}
	s.appendPieces(view)
	nearGate := view.Inset(-reach - gateNeedIcon)
	for i, g := range s.gates {
		if g.closed && rectsOverlap(g.gate.Rect, nearGate) {
			s.actors = append(s.actors, actor{kind: actorGate, i: i, y: g.gate.Rect.Max.Y})
		}
	}
	for i, n := range s.npcs {
		s.actors = append(s.actors, actor{kind: actorVillager, i: i, y: n.Pos.Y})
	}
	nearWild := view.Inset(-wildReach)
	for i, w := range s.wild {
		if nearWild.Contains(w.Pos) {
			s.actors = append(s.actors, actor{kind: actorWild, i: i, y: w.Pos.Y})
		}
	}
	nearEnemy := view.Inset(-enemyReach)
	for i, e := range s.enemies {
		if rectsOverlap(e.Box(), nearEnemy) {
			s.actors = append(s.actors, actor{kind: actorEnemy, i: i, y: e.Pos.Y})
		}
	}
	nearBoss := view.Inset(-grubReach)
	for i, b := range s.bosses {
		if rectsOverlap(b.actor.Box(), nearBoss) {
			s.actors = append(s.actors, actor{kind: actorBoss, i: i, y: b.actor.Position().Y})
		}
	}
	if s.companion != nil {
		s.actors = append(s.actors, actor{kind: actorCompanion, y: s.companion.follower.Pos.Y})
	}
	s.actors = append(s.actors, actor{kind: actorPlayer, y: s.player.Pos.Y})
	if s.carrying {
		s.actors = append(s.actors, actor{kind: actorCarried, y: s.player.Pos.Y})
	}
	slices.SortStableFunc(s.actors, func(a, b actor) int {
		return cmp.Compare(a.y, b.y)
	})
	return s.actors
}

// appendPieces adds the puzzle pieces near view to s.actors. Flower
// switches, step tiles, open doors and shallow water lie flat and go behind
// everything else, wherever they are. Blocks, where they stand now,
// mushrooms, paintings, standing pots, closed doors, standing brambles and
// the hearts and items lifted pots left behind stand up, with their feet at
// the bottom edge of their cells. A lifted pot and a cut bramble are not
// among them; the pot in flight is, with its feet at the point it flies at,
// and so is every sparkle in flight.
func (s *Scene) appendPieces(view geom.Rect) {
	if s.board == nil || s.walls == nil || s.walls.TileSize <= 0 {
		return
	}
	t := s.walls.TileSize
	near := view.Inset(-reach)
	for i, p := range s.m.puzzles {
		r := cellsRect(p.Min, p.Max, t)
		if !rectsOverlap(r, near) {
			continue
		}
		y := r.Max.Y
		switch p.Kind {
		case PushBlock:
			continue // drawn from the board, where it stands now
		case Pot:
			if !s.board.PotStanding(p.ObjectID) {
				continue
			}
		case Bramble:
			if !s.board.BrambleStanding(p.ObjectID) {
				continue
			}
		case FlowerSwitch, StepTile, ShallowWater:
			y = math.Inf(-1)
		case Door:
			if s.board.DoorOpen(p.ObjectID) {
				y = math.Inf(-1)
			}
		}
		s.actors = append(s.actors, actor{kind: actorPiece, i: i, y: y})
	}
	for i, bl := range s.board.blocks {
		if r := cellsRect(bl.at, bl.at, t); rectsOverlap(r, near) {
			s.actors = append(s.actors, actor{kind: actorBlock, i: i, y: r.Max.Y})
		}
	}
	for i, rv := range s.revealed {
		c := s.walls.cellAt(rv.item.Pos)
		if r := cellsRect(c, c, t); rectsOverlap(r, near) && s.revealedShown(rv) {
			s.actors = append(s.actors, actor{kind: actorContent, i: i, y: r.Max.Y})
		}
	}
	if s.thrown != nil && view.Inset(-potReach).Contains(s.thrown.pos) {
		s.actors = append(s.actors, actor{kind: actorThrown, y: s.thrown.pos.Y})
	}
	for i, sp := range s.sparkles {
		if view.Inset(-sparkleSize).Contains(sp.pos) {
			s.actors = append(s.actors, actor{kind: actorSparkle, i: i, y: sp.pos.Y})
		}
	}
}

// cellsRect returns the world rectangle covering the cells from first to
// last, both inclusive, on a grid of t world pixel tiles.
func cellsRect(first, last Cell, t float64) geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: float64(first.Col) * t, Y: float64(first.Row) * t},
		Max: geom.Vec{X: float64(last.Col+1) * t, Y: float64(last.Row+1) * t},
	}
}

// drawPiece draws puzzle piece p, other than a push block, as the board has
// it now: a switch on while a block stands on it, a mushroom lit or not, a
// painting with the colours of its puzzle's mushrooms in order, a step tile
// pressed or not, a standing pot, a door open or closed, a standing bramble
// in its props/bramble art, and shallow water.
func (s *Scene) drawPiece(p PuzzlePiece) {
	t := s.walls.TileSize
	r := cellsRect(p.Min, p.Max, t)
	x, y := r.Min.X, r.Min.Y
	switch p.Kind {
	case FlowerSwitch:
		drawFlowerSwitch(&s.pen, x, y, t, s.board.blockAt(p.Min) >= 0)
	case Mushroom:
		drawGlowMushroom(&s.pen, x, y, t, puzzleColour(p.Colour), s.board.Lit(p.ObjectID))
	case Painting:
		drawPainting(&s.pen, x, y, t, s.paintingColours(p.Puzzle))
	case StepTile:
		drawStepTile(&s.pen, x, y, t, p.Order, s.board.Pressed(p.ObjectID))
	case Pot:
		drawPotShadow(&s.pen, x+t/2, r.Max.Y-2)
		drawPot(&s.pen, x+t/2, r.Max.Y-2)
	case Door:
		drawGate(&s.pen, x, y, r.Max.X-x, r.Max.Y-y, p.Key, s.board.DoorOpen(p.ObjectID))
	case Bramble:
		drawScenery(&s.pen, s.scenery, "", brambleType, x, y, t, t, p.Min.Col, p.Min.Row)
	case ShallowWater:
		drawShallowWater(&s.pen, x, y, r.Max.X-x, r.Max.Y-y)
	}
}

// paintingColours returns the colours of the mushrooms of puzzle id in their
// order, the first first. The loader has checked that their orders run
// 1..n. The returned slice is s.colours, reused by the next call.
func (s *Scene) paintingColours(id string) []color.NRGBA {
	colours := s.colours[:0]
	for _, op := range s.board.ordered {
		if op.piece.Kind != Mushroom || op.piece.Puzzle != id {
			continue
		}
		for len(colours) < op.piece.Order {
			colours = append(colours, color.NRGBA{})
		}
		colours[op.piece.Order-1] = puzzleColour(op.piece.Colour)
	}
	s.colours = colours
	return colours
}

// drawSpores draws the spores of the puffs near view, over everyone.
func (s *Scene) drawSpores(view geom.Rect) {
	nearEnemy := view.Inset(-enemyReach)
	for _, e := range s.enemies {
		if e.Def().Behaviour != combat.BehaviourPuff {
			continue // only a puff's hazards are spores; the others are bodies
		}
		for _, h := range e.Hazards() {
			if rectsOverlap(h, nearEnemy) {
				s.drawWorldImage("effects/spore_cloud", h.Min.X, h.Min.Y, h.Max.X-h.Min.X, h.Max.Y-h.Min.Y)
			}
		}
	}
}

// drawGlowBlobs draws the glow-blobs the bosses near view have spat, over
// everyone.
func (s *Scene) drawGlowBlobs(view geom.Rect) {
	drawBossSpitHazards(s, view, combat.GrubBlobSize, func(a bossActor) ([]geom.Rect, bool) {
		g, ok := a.(*entity.Grub)
		if !ok || g.Stage() != combat.GrubSpit {
			return nil, false // only the spit's hazards are blobs; the roll's is the body
		}
		return g.Hazards(), true
	}, drawGlowBlob)
}

// drawBristleconePinecones draws the pinecones the Bristlecones near view
// have shed, over everyone.
func (s *Scene) drawBristleconePinecones(view geom.Rect) {
	near := view.Inset(-combat.BristleconeShedSize)
	for _, b := range s.bosses {
		br, ok := b.actor.(*entity.Bristlecone)
		if !ok || br.Stage() != combat.BristleconeShed {
			continue // only the shed's hazards are pinecones; the roll's is the body
		}
		for _, h := range br.Hazards() {
			if rectsOverlap(h, near) {
				drawPinecone(&s.pen, h)
			}
		}
	}
}

// drawCrabBubbles draws the bubbles the Crabs near view have spat, over
// everyone.
func (s *Scene) drawCrabBubbles(view geom.Rect) {
	drawBossSpitHazards(s, view, combat.CrabBubbleSize, func(a bossActor) ([]geom.Rect, bool) {
		cr, ok := a.(*entity.CrankyCrab)
		if !ok || cr.Stage() != combat.CrabBubbleSpit {
			return nil, false // only the spit's hazards are bubbles; the scuttle's is the body
		}
		return cr.Hazards(), true
	}, drawBubble)
}

// drawQueenHoney draws the honey-blobs the Queen Grumblebees near view have
// spat, over everyone.
func (s *Scene) drawQueenHoney(view geom.Rect) {
	drawBossSpitHazards(s, view, combat.QueenBlobSize, func(a bossActor) ([]geom.Rect, bool) {
		q, ok := a.(*entity.QueenGrumblebee)
		if !ok || q.Stage() != combat.QueenSpit {
			return nil, false // only the spit's hazards are honey-blobs; the flight's is the body
		}
		return q.Hazards(), true
	}, drawHoneyBlob)
}

// drawBossSpitHazards draws the in-flight spit hazards (glow-blobs, bubbles,
// honey-blobs, ...) of every boss near view, over everyone: only the spit's
// hazards are the boss's projectiles, not its body. spitHazardsOf reads one
// boss actor and reports its current spit hazards, or false when that actor
// is not the right kind of boss or is not spitting right now; draw renders
// one hazard box.
func drawBossSpitHazards(s *Scene, view geom.Rect, size float64, spitHazardsOf func(bossActor) ([]geom.Rect, bool), draw func(*pen, geom.Rect)) {
	near := view.Inset(-size)
	for _, b := range s.bosses {
		hazards, ok := spitHazardsOf(b.actor)
		if !ok {
			continue
		}
		for _, h := range hazards {
			if rectsOverlap(h, near) {
				draw(&s.pen, h)
			}
		}
	}
}

// drawPlayer draws the critter from the parts of the view it faces, posed by
// its animator and mirrored for the side view facing left, with the hat it
// wears over all its parts (see drawHat), and during a swing
// the stick and swoosh: behind the critter for a swing up, in front of it
// otherwise. A napping critter shows no swing and has a sleep mark above it.
func (s *Scene) drawPlayer() {
	view, mirrored := s.player.Facing.View()
	s.poses = s.animator.AppendPose(s.poses[:0], view)
	poses := s.poses
	for i := range poses {
		poses[i].Mirrored = mirrored
	}
	p := s.player
	napping := s.health.Napping()
	swinging := p.Swinging() && !napping
	behind := swinging && p.Facing == entity.FacingUp
	if behind {
		s.drawSwing(p.SwingOrigin(), p.SwingDir(), p.SwingProgress())
	}
	if len(poses) > 0 && s.characterImages == nil {
		panic("missing player character images")
	}
	drawCharacterImages(&s.pen, p.Pos, poses, s.characterImages)
	s.drawHat(p.Pos, poses)
	if swinging && !behind {
		s.drawSwing(p.SwingOrigin(), p.SwingDir(), p.SwingProgress())
	}
	if napping {
		top := -float64(critterHeight)
		if len(poses) > 0 {
			top = posedCharacterTop(poses)
		}
		s.drawSleepMark(p.Pos.X+5, p.Pos.Y+top-1)
	}
}

// drawWild draws one wild critter, with twinkling stars around it if it is
// rare and a "!" above it while it is noticing the player.
func (s *Scene) drawWild(w *wildCritter) {
	lift := w.HopHeight()
	art, ok := s.creatureArt[w.species.Sprite]
	if !ok {
		panic(fmt.Sprintf("missing wild critter artwork %q", w.species.Sprite))
	}
	view, mirrored := w.Facing.View()
	s.poses = art.character.Idle.AppendPose(s.poses[:0], art.character.Layout.View(view), s.elapsed+float64(w.id))
	poses := s.poses
	for i := range poses {
		poses[i].Mirrored = mirrored
	}
	s.pen.ellipse(w.Pos.X, w.Pos.Y, 3.5, 1.4, shadow)
	drawCharacterParts(&s.pen, w.Pos.Sub(geom.Vec{Y: lift}), poses, art.images, faceDefault)
	top := posedPartsTop(poses) - lift
	sparkleY := w.Pos.Y + top/2
	noticeY := math.Min(w.Pos.Y-noticeTop, w.Pos.Y+top-10)
	if w.Rare {
		// The spawn id shifts each critter's twinkle so rare critters side
		// by side do not twinkle in step.
		s.drawSparkle(w.Pos.X, sparkleY, s.elapsed, float64(w.id))
	}
	if w.Noticing() {
		s.drawWorldImage("emotes/exclamation", w.Pos.X-4, noticeY, 8, 8)
	}
}

// DrawUI draws the title, the critter's petal row (also during a nap), the
// boss's row of stars while a boss is fighting (see BossStars and
// bossStarsAlpha) and, unless the critter is napping, the speech icon over
// the villager the paw would talk to at full screen resolution.
func (s *Scene) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if s.titleAlpha > 0 {
		s.drawTitle(screen, ui)
	}
	s.drawPetals(screen, ui)
	if alpha := s.bossStarsAlpha(); alpha > 0 {
		left, total, _ := s.BossStars()
		s.drawBossStars(screen, ui, left, total, alpha)
	}
	if s.health.Napping() {
		return
	}
	if kind, i := s.pawTarget(); kind == pawVillager {
		s.drawTalkBubble(screen, ui, i)
	}
}

// bossStarsAlpha returns how strongly DrawUI draws the boss's row of stars,
// from 0 (not at all) to 1: 0 while BossStars is not ok, and otherwise
// 1 - titleAlpha. The row sits at the top of the screen where the title
// does, so it stays hidden while the title shows and fades in as the title
// fades out.
func (s *Scene) bossStarsAlpha() float64 {
	if _, _, ok := s.BossStars(); !ok {
		return 0
	}
	return 1 - s.titleAlpha
}

func (s *Scene) drawTitle(screen *ebiten.Image, ui engine.UI) {
	u := ui.Unit
	title := i18n.T("ui.title")
	s.titleFace.Size = titleTextSize * u
	x, y := float64(screen.Bounds().Dx())/2, 24*u
	engine.DrawText(screen, title, s.titleFace, x+3*u, y+3*u, text.AlignCenter, fade(cocoa, 0.6*s.titleAlpha))
	engine.DrawText(screen, title, s.titleFace, x, y, text.AlignCenter, fade(white, s.titleAlpha))
}

// drawTalkBubble draws the speech icon above n's head, kept on screen near edges.
func (s *Scene) drawTalkBubble(screen *ebiten.Image, ui engine.UI, i int) {
	n := s.npcs[i]
	u := ui.Unit
	top := -float64(villagerHeight)
	if s.villagerAnim[i] != nil {
		view, _ := n.Facing.View()
		s.poses = s.villagerAnim[i].AppendPose(s.poses[:0], view)
		top = posedCharacterTop(s.poses)
	}
	head := n.Pos.Sub(s.camera).Add(geom.Vec{Y: top - 1})
	hx, hy := ui.View.ViewToScreen(head)
	r := talkBubbleBox(hx, hy, float64(screen.Bounds().Dx()), float64(screen.Bounds().Dy()), u)
	engine.DrawImageRect(screen, engine.RequireImage(s.uiImages, "icons/speech_32"), r.Min.X, r.Min.Y, r.Max.X-r.Min.X, r.Max.Y-r.Min.Y, 1)
}

func talkBubbleBox(hx, hy, screenW, screenH, unit float64) geom.Rect {
	margin := 8 * unit
	size := math.Max(0, math.Min(48*unit, math.Min(screenW-2*margin, screenH-2*margin)))
	x := math.Max(margin, math.Min(hx-size*0.3, screenW-margin-size))
	y := math.Max(margin, math.Min(hy-size*0.9, screenH-margin-size))
	return geom.Rect{Min: geom.Vec{X: x, Y: y}, Max: geom.Vec{X: x + size, Y: y + size}}
}

// feetInView returns where the critter's feet are in the view.
func (s *Scene) feetInView() geom.Vec {
	return s.player.Pos.Sub(s.camera)
}

// DebugLines adds the map's name, the critter's position, the camera, the
// critter's petals, the number of villagers, the villager last interacted
// with, the walk target and the number of wild critters to the debug overlay.
func (s *Scene) DebugLines() []string {
	p := s.player
	lines := []string{
		"map " + s.mapName,
		fmt.Sprintf("critter %.1f,%.1f facing %s", p.Pos.X, p.Pos.Y, p.Facing),
		fmt.Sprintf("camera %.0f,%.0f", s.camera.X, s.camera.Y),
		fmt.Sprintf("petals %d/%d", s.health.Petals(), s.health.Max()),
		fmt.Sprintf("villagers %d", len(s.npcs)),
	}
	if s.lastNPC != "" {
		lines = append(lines, "talked to "+s.lastNPC)
	}
	if t, ok := p.Target(); ok {
		lines = append(lines, fmt.Sprintf("walk to %.0f,%.0f", t.X, t.Y))
	}
	lines = append(lines, fmt.Sprintf("wild critters %d", len(s.wild)))
	return lines
}

// DrawDebug outlines where the critter may walk and the map's spawn zones,
// and marks the critter's feet and its walk target. Sizes are in world
// pixels, so the marks grow with the view.
func (s *Scene) DrawDebug(c engine.Canvas) {
	k := float32(c.Scale)
	s.strokeWorldRect(c, s.walkable, debugColor)
	// The map's own zones, not the copy SpawnZones makes, so a frame with
	// the overlay up does not allocate one.
	for _, z := range s.m.zones {
		s.strokeWorldRect(c, z.Rect, zoneDebug)
	}

	fx, fy := c.At(s.feetInView())
	vector.FillRect(c.Image, fx-k, fy-k, 2*k, 2*k, debugColor, true)

	if t, ok := s.player.Target(); ok {
		x, y := c.At(t.Sub(s.camera))
		vector.StrokeLine(c.Image, x-3*k, y-3*k, x+3*k, y+3*k, k, debugColor, true)
		vector.StrokeLine(c.Image, x-3*k, y+3*k, x+3*k, y-3*k, k, debugColor, true)
	}
}

// strokeWorldRect outlines r, given in world pixels, with a line one world
// pixel wide.
func (s *Scene) strokeWorldRect(c engine.Canvas, r geom.Rect, clr color.Color) {
	k := float32(c.Scale)
	left, top := c.At(r.Min.Sub(s.camera))
	size := r.Max.Sub(r.Min)
	vector.StrokeRect(c.Image, left, top, float32(size.X)*k, float32(size.Y)*k, k, clr, true)
}
