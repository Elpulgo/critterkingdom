// Package world is where the critter walks around Tiled maps.
package world

import (
	"cmp"
	"fmt"
	"image/color"
	"math"
	"math/rand/v2"
	"slices"
	"time"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/anim"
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
	// playerCharacter is the id of the critter's character data, loaded
	// with the scene's CharacterLoader.
	playerCharacter = "fox"
	// lanternRadius is how far the lantern the critter carries on dark maps
	// reaches, in world pixels.
	lanternRadius = 56
	// swingDamage is how many hit points a swing of the stick takes off each
	// enemy it hits.
	swingDamage = 1
	// swingSound is the sound effect played on the tick a swing starts.
	swingSound = "swing"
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
)

const (
	titleTextSize = 34 // CSS pixels
	titleWeight   = 600
	// titleWalk is how long the critter walks before the title fades, in
	// seconds, and titleFade is how long the fade takes.
	titleWalk = 0.6
	titleFade = 1.0
)

// grumblingGrub is the boss id of the Grumbling Grub, the only boss a boss
// object can name so far. It is also the id of the sticker befriending it
// earns.
const grumblingGrub = "grumbling_grub"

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
// it, or otherwise swings its stick at the map's enemies and its boss when
// the paw button is pressed, picks up the items it walks over, moves to
// another map when it walks into a warp, and meets the map's enemies and its
// boss. Enemy or boss hazards that take its last petal make it nap: after
// napTime it wakes at the last checkpoint touched on this map, or else at the
// spot it entered, with full petals. Enemies in cleared rooms stay gone; other
// enemies and bosses reset. A boss with no stars left waits hungry until the
// paw feeds it, then stays a friend for as long as the scene runs. Hits are
// soft: a swing that lands on an enemy flashes it white with a pop, a sound
// and a tiny hitstop, a defeated enemy poofs into flowers and hearts, and a
// hazard taking a petal pops on the critter with an "oof". Nothing flashes
// red and the camera never shakes.
type Scene struct {
	load     MapLoader
	mapName  string // the name m was loaded under
	m        *Map
	bounds   geom.Rect // the whole map, in world pixels
	walkable geom.Rect // where the critter's feet may go so its box stays inside bounds
	player   *entity.Player
	npcs     []*entity.NPC // the villagers of m, in the order of m.NPCs
	camera   geom.Vec      // top-left corner of the view, in world pixels
	viewSize geom.Vec      // size of the view, in world pixels
	pen      pen
	elapsed  float64 // total elapsed seconds, for tile animations and the clock

	// loadCharacter loads the critter's character in NewScene, and animator
	// plays its idle and walk, with the action chosen each tick on top.
	loadCharacter       CharacterLoader
	animator            *anim.Animator
	loadCharacterImages CharacterImageLoader
	characterImages     map[string]*ebiten.Image
	worldArt            *WorldArt
	scenery             map[string]*ebiten.Image
	villagerArt         map[string]characterArt
	villagerAnim        []*anim.Animator
	creatureArt         map[string]characterArt
	uiImages            map[string]*ebiten.Image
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
	clock     combat.Clock
	health    *combat.Health
	enemyDefs map[string]combat.EnemyDef
	// preset scales every enemy spawnEnemies builds.
	preset combat.Preset
	// peaceful puts every enemy spawnEnemies builds to sleep.
	peaceful bool
	onDefeat func(combat.EnemyDefeated)
	enemies  []*entity.Enemy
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
	// fx holds the pops and poofs under way; setMap and waking from a nap
	// clear it.
	fx effects
	// swingHit holds the enemies the swing under way has already hit, so
	// each takes at most one hit per swing.
	swingHit []*entity.Enemy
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
	// onAreaEntered, when set, is told the name of each map the critter
	// arrives on.
	onAreaEntered func(mapName string)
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
	spawner *critter.Spawner
	wild    []*wildCritter
	// actors is reused by drawOrder for the things DrawWorld draws.
	actors []actor
	// timeOfDay decides which species are about and whether the world is
	// tinted; it starts as critter.Day and flips each time the critter sleeps.
	timeOfDay critter.TimeOfDay
	mask      lightMask // darkness drawn over dark maps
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
		timeOfDay:  critter.Day,
		titleFace:  engine.NewFace(font, titleTextSize, titleWeight),
	}
	s.clock = s.now
	s.health = combat.NewHealth(s.clock)
	for _, opt := range opts {
		opt(s)
	}
	var character anim.Character
	if s.loadCharacter != nil {
		if character, err = s.loadCharacter(playerCharacter); err != nil {
			return nil, fmt.Errorf("critter character %q: %w", playerCharacter, err)
		}
	}
	if s.loadCharacterImages != nil {
		if s.loadCharacter == nil {
			return nil, fmt.Errorf("critter character images require a character loader")
		}
		images, err := s.loadCharacterImages(character)
		if err != nil {
			return nil, fmt.Errorf("critter character %q images: %w", playerCharacter, err)
		}
		s.characterImages = make(map[string]*ebiten.Image, len(images))
		for _, view := range []string{anim.ViewDown, anim.ViewUp, anim.ViewSide} {
			for _, part := range character.Layout.View(view).Parts {
				img, ok := images[part.Image]
				if !ok || img == nil || img.Bounds().Empty() {
					return nil, fmt.Errorf("critter character %q: missing image %q", playerCharacter, part.Image)
				}
				if _, exists := s.characterImages[part.Image]; !exists {
					s.characterImages[part.Image] = ebiten.NewImageFromImage(img)
				}
			}
		}
	}
	s.animator = anim.NewAnimator(character)
	rendering := s.worldArt != nil
	if rendering {
		if err := s.prepareWorldArt(); err != nil {
			return nil, fmt.Errorf("world art: %w", err)
		}
		s.worldArt = nil
		if s.loadCharacter == nil || s.characterImages == nil {
			return nil, fmt.Errorf("critter character %q: images are required", playerCharacter)
		}
	}
	if rendering || s.uiImages != nil {
		if err := engine.ValidateImages(s.uiImages, "star_full", "star_empty", "icons/berry_64", "icons/hat_64", "icons/star_64", "icons/stick_64", "icons/speech_32"); err != nil {
			return nil, fmt.Errorf("world UI art: %w", err)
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
	if s.resume && fits(m, s.startAt) {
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

// fits reports whether the critter can stand with its feet at p on m: its
// feet box lies inside the map and overlaps no solid cell.
func fits(m *Map, p geom.Vec) bool {
	return walkableArea(m.Size()).Contains(p) && m.Collision.boxOpen(critterFeet(p))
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

// spawnEnemies builds the enemies of m's enemy objects, each at its start
// position with full hit points and the stats of the scene's preset, reading
// the scene's clock, and asleep in Peaceful mode. On Little Explorer it leaves
// out the objects marked explorer_only. It returns an error naming the object
// id and the enemy id for an enemy without a definition.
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
		e.Walls = m.Collision
		if s.peaceful {
			e.Sleep()
		}
		enemies = append(enemies, e)
	}
	return enemies, nil
}

// boss is one boss of the current map: its boss id and the Grub that plays
// it.
type boss struct {
	id   string
	grub *entity.Grub
}

// spawnBosses builds the bosses of m's boss objects, each at its marker with
// the map's walls: a boss already befriended in this scene as a friend, in
// Peaceful mode one already hungry, and otherwise one with all its stars
// running its phase script on the scene's clock with the scene's preset. It
// returns an error naming the object id and the boss id for a boss object
// naming an unknown boss.
func (s *Scene) spawnBosses(m *Map) ([]boss, error) {
	var bosses []boss
	for _, mk := range m.Bosses() {
		if mk.BossID != grumblingGrub {
			return nil, fmt.Errorf("%s object %d: no boss %q", objectsLayer, mk.ObjectID, mk.BossID)
		}
		if s.scenery != nil {
			if _, ok := s.creatureArt["enemies/grumbling_grub"]; !ok {
				return nil, fmt.Errorf("%s object %d: missing boss artwork %q", objectsLayer, mk.ObjectID, "enemies/grumbling_grub")
			}
		}
		var g *entity.Grub
		switch {
		case s.friends[mk.BossID]:
			g = entity.NewFriendGrub(mk.Pos, s.clock)
		case s.peaceful:
			g = entity.NewHungryGrub(mk.Pos, s.clock)
		default:
			g = entity.NewGrub(mk.Pos, s.clock, s.preset)
		}
		g.Walls = m.Collision
		bosses = append(bosses, boss{id: mk.BossID, grub: g})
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
// it at entrance and enemies and bosses as its enemies and bosses. Its
// collision grid stops them and the villagers, its rooms start open and not
// cleared, none of its checkpoints is touched yet, and its music track is
// asked for. It tells the area sink that the critter arrived on name when
// arrived is true.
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
	s.player.Walls = m.Collision
	s.player.Place(entrance)
	s.entrance = entrance
	s.enemies = enemies
	s.bosses = bosses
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
		n.Walls = m.Collision
		s.npcs = append(s.npcs, n)
		if art, ok := s.villagerArt[n.ID]; ok {
			s.villagerAnim = append(s.villagerAnim, anim.NewAnimator(art.character))
		} else {
			s.villagerAnim = append(s.villagerAnim, nil)
		}
	}
	clear(s.taken)
	if arrived && s.onAreaEntered != nil {
		s.onAreaEntered(name)
	}
}

// followWarp moves the critter to the target spawn of the warp its feet are
// in, if any, on the warp's target map, with that map's enemies and bosses.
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
	s.setMap(w.TargetMap, m, pos, enemies, bosses, true)
	s.awaitRelease = true
	s.planned = false
	return nil
}

// Update moves the critter, the villagers, the enemies, the bosses and the
// camera by one tick, starts an interaction when the critter reaches a
// villager it was tapped towards, swings at an enemy it was tapped towards
// once in reach until the enemy is defeated, moves the critter to another map
// when its feet end the tick inside a warp, and picks up every shown item its
// feet are then within entity.PickupReach of. A swing under way hits every
// enemy its box touches, once per swing, and a sulking boss it touches (see
// updateBosses), and the critter's animator
// shows the swing until it ends. Enemy and boss hazards touching the critter
// take its petals, after which the animator shows the hurt action for the
// invulnerability second (a swing takes its place while under way). From the
// tick they take the last one the critter naps where it is for napTime,
// showing the nap action, with move, pointer and paw input ignored and no
// swing hitting; then it wakes at its last checkpoint or the map's entrance.
// Cleared rooms stay cleared, while other rooms and bosses reset. The scene's
// audio, if any, hears whether the critter walked this tick, and plays the
// sounds of a swing starting, a swing hitting or defeating enemies and a
// hazard taking a petal (see startSwing, updateEnemies and hurtCritter),
// each at most once per tick. Each enemy a swing hits and the critter, when a
// hazard takes a petal, get a pop of particles, and each defeated enemy a
// poof of flowers and hearts; they age by f.DT every tick. On the tick a swing
// hits at least one enemy a hitstop of hitstopTime starts: for the ticks it
// lasts the world step is skipped, so the game clock, the critter, its swing,
// the enemies, bosses, villagers and wild critters hold still, while the pops
// and poofs keep ageing, the audio hears a tick without walking and the camera
// follows the view size. A paw press during the hitstop is acted on in the
// first tick after it, and the pointer's press state is left as it was, so a
// press made during the hitstop still counts as one afterwards. It returns an
// error when that warp's target map or spawn does not exist, or the map has
// an enemy without a definition or an unknown boss.
func (s *Scene) Update(f engine.Frame) error {
	s.fx.update(f.DT)
	if s.hitstop > 0 {
		s.holdStill(f)
		return nil
	}
	s.elapsed += f.DT
	in := f.Input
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
	s.player.Update(f.DT, move, s.walkable)
	if err := s.followWarp(); err != nil {
		return err
	}
	s.pickUpUnderfoot()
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
	s.updateEnemies(swinging)
	s.updateBosses(swinging)
	s.updateRooms()
	s.touchCheckpoint()
	if s.health.Napping() {
		if err := s.nap(); err != nil {
			return err
		}
	}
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
	g := s.m.Collision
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

// paw acts on what pawTarget picks: it starts an interaction with a
// villager, picks up an item or reports a wild critter to the wild encounter
// sink. With none of them in reach it feeds a hungry boss within
// entity.InteractReach, sleeps when there is none and a bed is in front of
// the critter, or otherwise swings the stick, aimed by combat.Aim along the
// facing at the live enemies. A swing is not started while one is under way.
func (s *Scene) paw() {
	switch kind, i := s.pawTarget(); kind {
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
	if s.bedInReach() {
		s.sleep()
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

// startSwing swings the stick along dir, with no enemy hit by it yet, and
// plays swingSound, unless a swing is under way.
func (s *Scene) startSwing(dir geom.Vec) {
	if s.player.Swing(dir) {
		s.swingHit = s.swingHit[:0]
		s.playSound(swingSound)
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
		if propKind(s.m, obj, elapsed) == bedProp {
			points = append(points, obj.Rect().Clamp(s.player.Pos))
		}
	}
	_, ok := entity.PickInteractable(s.player.Pos, s.player.Facing, points)
	return ok
}

// sleep turns day into night and night into day, at once.
func (s *Scene) sleep() {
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
)

// pawTarget returns what the paw would act on now, picked with
// entity.PickInteractable among the villagers, the shown items and, with
// WithWildEncounter, the wild critters; on equal distance a villager wins
// over an item and an item over a wild critter. i is the index of the target
// in s.npcs, in the map's items or in s.wild, by kind; kind is pawNothing
// when there is nothing.
func (s *Scene) pawTarget() (kind pawKind, i int) {
	feet := make([]geom.Vec, 0, len(s.npcs)+len(s.m.items)+len(s.wild))
	var kinds []pawKind // the kind of each candidate in feet
	var index []int     // its index in s.npcs, s.m.items or s.wild
	add := func(k pawKind, j int, pos geom.Vec) {
		feet = append(feet, pos)
		kinds = append(kinds, k)
		index = append(index, j)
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
	if len(feet) == 0 {
		return pawNothing, 0
	}
	k, ok := entity.PickInteractable(s.player.Pos, s.player.Facing, feet)
	if !ok {
		return pawNothing, 0
	}
	return kinds[k], index[k]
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

// pickUp marks it taken for the rest of this visit to the map and hands it
// to the picked sink.
func (s *Scene) pickUp(it ItemSpawn) {
	if s.taken == nil {
		s.taken = make(map[int]bool)
	}
	s.taken[it.ObjectID] = true
	s.itemPicked(s.mapName, it)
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
// hurt-box the swing box touches for 1 damage when swinging is true and the
// swing has not hit it yet, lets each hazard that touches the critter's
// hurt-box hit it for the enemy's damage (see hurtCritter), and drops the
// enemies that have run off after their defeat. On a tick the swing hits at
// least one enemy it plays hitSound once, and poofSound once as well when at
// least one of them is defeated, and starts a hitstop of hitstopTime.
func (s *Scene) updateEnemies(swinging bool) {
	hurt := s.player.HurtBox()
	swing := s.player.SwingBox()
	hit, defeated := false, false
	kept := s.enemies[:0]
	for _, e := range s.enemies {
		e.Update(s.player.Pos, s.walkable)
		if swinging && !slices.Contains(s.swingHit, e) && combat.Overlap(e.HurtBox(), swing) {
			if e.Hit(swingDamage) {
				s.swingHit = append(s.swingHit, e)
				hit = true
				s.fx.add(burstPop, rectCenter(e.HurtBox()))
				if e.Defeated() {
					defeated = true
					s.fx.add(burstPoof, rectCenter(e.Box()))
				}
			}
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
	if hit {
		s.playSound(hitSound)
		s.hitstop = hitstopTime
	}
	if defeated {
		s.playSound(poofSound)
	}
}

// hurtCritter lets a hazard hit the critter for damage. A hit that takes
// petals records its time for the hurt action, and plays hurtSound; one that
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
	}
	s.playSound(hurtSound)
}

// updateBosses steps every boss toward the critter, hits each boss whose
// hurt-box the swing box touches for swingDamage when swinging is true (a
// boss takes a hit only while it sulks, and the hit ends the sulk, so a
// swing lands at most once), and lets each hazard touching the critter's
// hurt-box hit it for combat.GrubDamage (see hurtCritter).
func (s *Scene) updateBosses(swinging bool) {
	hurt := s.player.HurtBox()
	swing := s.player.SwingBox()
	for _, b := range s.bosses {
		b.grub.Update(s.player.Pos, s.walkable)
		if swinging && combat.Overlap(b.grub.HurtBox(), swing) {
			b.grub.Hit(swingDamage)
		}
		for _, h := range b.grub.Hazards() {
			if combat.Overlap(h, hurt) {
				s.hurtCritter(combat.GrubDamage)
			}
		}
	}
}

// feedBoss gives a berry to the nearest hungry boss whose feet are within
// entity.InteractReach of the critter's, which makes it a friend, remembers
// it in s.friends and tells the befriend sink once. It needs no berry from
// any inventory. It returns false when no hungry boss is in reach.
func (s *Scene) feedBoss() bool {
	var near *boss
	best := 0.0
	for i := range s.bosses {
		b := &s.bosses[i]
		dist := b.grub.Pos.Sub(s.player.Pos).Len()
		if !b.grub.Hungry() || dist > entity.InteractReach {
			continue
		}
		if near == nil || dist < best {
			near, best = b, dist
		}
	}
	if near == nil || !near.grub.Feed() {
		return false
	}
	s.friends[near.id] = true
	if s.onBefriend != nil {
		s.onBefriend(BossBefriended{Boss: near.id, Sticker: near.id})
	}
	return true
}

// Boss returns the first boss of the current map, or nil when the map has
// none.
func (s *Scene) Boss() *entity.Grub {
	if len(s.bosses) == 0 {
		return nil
	}
	return s.bosses[0].grub
}

// BossStars returns how many stars the first boss of the current map still
// fighting has left, out of total, for the HUD's star row. ok is false when
// no boss on the map is fighting: there is none, or each is hungry or a
// friend, as in Peaceful mode.
func (s *Scene) BossStars() (left, total int, ok bool) {
	for _, b := range s.bosses {
		if !b.grub.Hungry() && !b.grub.Friend() {
			return b.grub.Stars(), combat.GrubStars, true
		}
	}
	return 0, 0, false
}

// nap wakes the critter at the last checkpoint touched on this map visit, or
// else at the entrance. Cleared rooms stay cleared; other rooms open and take
// their fresh enemies. Every boss is rebuilt, and a befriended one stays a
// friend. Pointer walking waits for a release after the nap.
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
	s.player.Place(s.wakePoint())
	// A tapped villager is no longer walked to after a nap.
	s.tapTarget = nil
	s.enemies = s.napRooms(enemies)
	s.bosses = bosses
	s.fx.reset()
	s.health.Wake()
	s.awaitRelease = true
	return nil
}

// Lights returns the light sources of the current map: on a dark map the
// lantern the critter carries, centred on its body at the camera's focus; on
// any other map none.
func (s *Scene) Lights() []Light {
	if !s.m.Dark {
		return nil
	}
	return []Light{{Pos: s.player.Pos.Sub(geom.Vec{Y: focusLift}), Radius: lanternRadius}}
}

// NightTint reports whether the world is drawn tinted blue: at night on any
// map that is not dark. A dark map keeps only its darkness and lantern.
func (s *Scene) NightTint() bool {
	return s.timeOfDay == critter.Night && !s.m.Dark
}

// DrawWorld draws the ground and decor layers, room doors, props, checkpoint
// sunflowers, items, villagers, wild critters, enemies and bosses back to
// front by the Y of their feet (see drawOrder), then the enemies' spores, the
// bosses' glow-blobs, the pops and poofs under way (see drawEffects) and the
// above layer. Night tint and map darkness are drawn over the world.
func (s *Scene) DrawWorld(c engine.Canvas) {
	c.Image.Fill(ink)
	s.pen.begin(c, s.camera)
	view := geom.Rect{Min: s.camera, Max: s.camera.Add(s.viewSize)}
	c0, r0, c1, r1 := s.m.VisibleCells(view)
	elapsed := time.Duration(s.elapsed * float64(time.Second))

	drawTileLayer(&s.pen, s.scenery, s.m, s.m.TileLayer("ground"), c0, r0, c1, r1, elapsed)
	drawTileLayer(&s.pen, s.scenery, s.m, s.m.TileLayer("decor"), c0, r0, c1, r1, elapsed)
	drawRoomDoors(&s.pen, s.scenery, s.rooms, view)
	props := s.m.ObjectLayer("props")
	for _, a := range s.drawOrder(view) {
		switch a.kind {
		case actorProp:
			drawProp(&s.pen, s.scenery, s.m, props.Objects[a.i], elapsed)
		case actorCheckpoint:
			drawSunflowerAt(&s.pen, s.scenery, s.checkpoint.areas[a.i], s.m.TileSize)
		case actorPlayer:
			s.drawPlayer()
		case actorVillager:
			n := s.npcs[a.i]
			if art, ok := s.villagerArt[n.ID]; ok {
				view, mirrored := n.Facing.View()
				poses := s.villagerAnim[a.i].Pose(view)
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
			s.drawGrub(s.bosses[a.i].grub)
		case actorItem:
			it := s.m.items[a.i]
			s.drawItem(it)
		}
	}
	s.drawSpores(view)
	s.drawGlowBlobs(view)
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
)

// actor is one thing in the draw order: its kind, its index in s.npcs,
// s.wild, s.enemies, s.bosses, the objects of the props layer, the map's
// items or checkpoint areas, and the Y of its feet.
type actor struct {
	kind actorKind
	i    int
	y    float64
}

// drawOrder returns props, checkpoint sunflowers, shown items, villagers,
// wild critters, enemies and bosses near view and the critter, ordered by the
// Y of their feet. Flat props go behind everything else; at the same Y items
// draw over props and sunflowers, characters over them, and the critter over
// other characters. The returned slice is reused by the next call.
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
			if flatProp(propKind(s.m, obj, 0)) {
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
		if rectsOverlap(b.grub.Box(), nearBoss) {
			s.actors = append(s.actors, actor{kind: actorBoss, i: i, y: b.grub.Pos.Y})
		}
	}
	s.actors = append(s.actors, actor{kind: actorPlayer, y: s.player.Pos.Y})
	slices.SortStableFunc(s.actors, func(a, b actor) int {
		return cmp.Compare(a.y, b.y)
	})
	return s.actors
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
	near := view.Inset(-combat.GrubBlobSize)
	for _, b := range s.bosses {
		if b.grub.Stage() != combat.GrubSpit {
			continue // only the spit's hazards are blobs; the roll's is the body
		}
		for _, h := range b.grub.Hazards() {
			if rectsOverlap(h, near) {
				drawGlowBlob(&s.pen, h)
			}
		}
	}
}

// drawPlayer draws the critter from the parts of the view it faces, posed by
// its animator and mirrored for the side view facing left, and during a swing
// the stick and swoosh: behind the critter for a swing up, in front of it
// otherwise. A napping critter shows no swing and has a sleep mark above it.
func (s *Scene) drawPlayer() {
	view, mirrored := s.player.Facing.View()
	poses := s.animator.Pose(view)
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
	poses := art.character.Idle.Pose(art.character.Layout.View(view), s.elapsed+float64(w.id))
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

// DrawUI draws the title, the boss's row of stars while a boss is fighting
// (see BossStars and bossStarsAlpha) and, unless the critter is napping, the
// speech icon over the villager the paw would talk to at full screen
// resolution.
func (s *Scene) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if s.titleAlpha > 0 {
		s.drawTitle(screen, ui)
	}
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
		top = posedCharacterTop(s.villagerAnim[i].Pose(view))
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
	for _, z := range s.m.SpawnZones() {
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
