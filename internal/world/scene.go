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
	// bedProp is the type of the props the critter sleeps in.
	bedProp = "bed"
	// pushHold is how long, in seconds of game time, the critter must be
	// steered against a block without a break before the block moves.
	pushHold = 0.3
)

const (
	titleTextSize  = 34 // CSS pixels
	titleWeight    = 600
	bubbleTextSize = 26 // CSS pixels
	bubbleWeight   = 500
	// greetTime is how long the greeting stays up after a hop, in seconds.
	greetTime = 1.5
	// greetFade is how long the greeting takes to fade out, in seconds.
	greetFade = 0.2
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

// Interaction is an interaction the critter started with a villager. NPC is
// the villager's id.
type Interaction struct {
	NPC string
}

// Scene is the world scene: a Tiled map where the critter walks around,
// collides with solid scenery, talks to the villager or picks up the item in
// front of it, or hops and says hello, when the paw button is pressed, picks
// up the items it walks over, moves to another map when it
// walks into a warp, and meets the map's enemies. When enemy hazards take its
// last petal it naps: it wakes at the spot it entered the map at with full
// petals, and the enemies reset.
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

	// loadCharacter loads the critter's character in NewScene, and animator
	// plays its idle and walk.
	loadCharacter CharacterLoader
	animator      *anim.Animator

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
	// audio hears each map's music track and every tick's walking; nil
	// without WithAudio.
	audio Audio
	// entrance is where the critter was placed on entering the current map,
	// where it wakes from a nap.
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

	// pending is the interaction started and not yet taken with
	// TakeInteraction, or nil. lastNPC is the id of the villager last
	// interacted with, for the debug overlay.
	pending *Interaction
	lastNPC string
	// onInteract, when set, is told of each interaction as it starts.
	onInteract func(Interaction)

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
	// puzzleSolved and onSolved are the sinks of WithPuzzles; either may be
	// nil.
	puzzleSolved func(mapName, puzzleID string) bool
	onSolved     func(mapName, puzzleID string)
	// doorOpened and doorUnlock are the sinks of WithDoors; either may be
	// nil.
	doorOpened func(mapName string, objectID int) bool
	doorUnlock func(mapName string, objectID int) bool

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
	// revealed holds what the pots lifted on the current board left on their
	// cells, in the order they were lifted. It belongs to the board too: a
	// new board forgets it, as its pots stand again.
	revealed []potContent

	walked     float64 // seconds the critter has spent walking
	greet      float64 // seconds left of the greeting
	titleAlpha float64

	titleFace  *text.GoTextFace
	bubbleFace *text.GoTextFace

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
// the critter placed at the map's first player_spawn. Warps load their target
// maps with load too. opts add enemy definitions, a defeat sink, the loader
// of the critter's character and audio. It returns an error when the
// critter's character cannot be loaded, when startMap cannot be loaded, has
// no player_spawn object, or has an enemy object naming an enemy without a
// definition.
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
		titleAlpha: 1,
		timeOfDay:  critter.Day,
		titleFace:  engine.NewFace(font, titleTextSize, titleWeight),
		bubbleFace: engine.NewFace(font, bubbleTextSize, bubbleWeight),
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
	s.animator = anim.NewAnimator(character)
	enemies, err := s.spawnEnemies(m)
	if err != nil {
		return nil, fmt.Errorf("start map %q: %w", startMap, err)
	}
	s.setMap(startMap, m, spawn, enemies)
	return s, nil
}

// now returns the scene's game time: the sum of every tick's Frame.DT,
// rounded to the nanosecond.
func (s *Scene) now() time.Duration {
	return time.Duration(math.Round(s.elapsed * float64(time.Second)))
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

// setMap makes m, loaded as name, the scene's map, with the critter entering
// it at entrance and enemies as its enemies: its size bounds the critter, the
// enemies and the camera, a new puzzle board is built for it and the board's
// walls stop them and the villagers, its npc objects replace the villagers of
// the map before, and its music track is asked for. It tells the area sink
// that the critter arrived on name.
func (s *Scene) setMap(name string, m *Map, entrance geom.Vec, enemies []*entity.Enemy) {
	size := m.Size()
	s.mapName = name
	s.m = m
	if s.audio != nil {
		s.audio.SetMusic(m.Music)
	}
	s.bounds = geom.Rect{Max: size}
	s.walkable = geom.Rect{
		Min: geom.Vec{X: feetMarginX, Y: feetMarginTop},
		Max: geom.Vec{X: size.X - feetMarginX, Y: size.Y},
	}
	s.buildBoard()
	s.player.Walls = s.walls
	s.player.Place(entrance)
	s.entrance = entrance
	s.enemies = enemies
	for _, e := range enemies {
		e.Walls = s.walls
	}
	s.resetWildCritters()
	// A tapped villager belongs to the map before.
	s.tapTarget = nil
	spawns := m.NPCs()
	s.npcs = make([]*entity.NPC, 0, len(spawns))
	for _, sp := range spawns {
		// Seeding from the object id gives each villager its own wander that
		// is the same every time the map is entered.
		rng := rand.New(rand.NewPCG(uint64(sp.ObjectID), 0))
		n := entity.NewNPC(sp.ID, sp.Pos, sp.Area, rng)
		n.Walls = s.walls
		s.npcs = append(s.npcs, n)
	}
	clear(s.taken)
	if s.onAreaEntered != nil {
		s.onAreaEntered(name)
	}
}

// buildBoard builds the puzzle board of the current map, starting with the
// puzzles the solved sink of WithPuzzles reports for it already solved and
// the key doors the opened sink of WithDoors reports open, makes the board's
// grid the scene's walls, forgets a push under way, drops a carried or flying
// pot, forgets what lifted pots left behind and hands any puzzle solved by the map's own layout to
// the onSolved sink. Whoever calls it gives the new walls to everything that
// walks.
func (s *Scene) buildBoard() {
	var start BoardStart
	if s.doorOpened != nil {
		for _, p := range s.m.Puzzles() {
			if p.Kind == Door && p.Key && s.doorOpened(s.mapName, p.ObjectID) {
				start.OpenDoors = append(start.OpenDoors, p.ObjectID)
			}
		}
	}
	if s.puzzleSolved != nil {
		seen := make(map[string]bool)
		for _, p := range s.m.Puzzles() {
			if !p.Kind.solves() || seen[p.Puzzle] {
				continue
			}
			seen[p.Puzzle] = true
			if s.puzzleSolved(s.mapName, p.Puzzle) {
				start.Solved = append(start.Solved, p.Puzzle)
			}
		}
	}
	s.board = NewBoard(s.m, start)
	s.walls = s.board.Walls()
	s.pushTime = 0
	s.carrying = false
	s.thrown = nil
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
// in, if any, on the warp's target map, with that map's enemies. It returns
// the error from ResolveWarp when the target map or spawn does not exist, and
// an error naming the map when one of its enemies has no definition.
func (s *Scene) followWarp() error {
	w, ok := s.m.WarpAt(s.player.Pos)
	if !ok {
		return nil
	}
	m, pos, err := ResolveWarp(s.load, w)
	if err != nil {
		return err
	}
	enemies, err := s.spawnEnemies(m)
	if err != nil {
		return fmt.Errorf("warp to map %q: %w", w.TargetMap, err)
	}
	s.setMap(w.TargetMap, m, pos, enemies)
	s.awaitRelease = true
	s.planned = false
	return nil
}

// Update moves the critter, the villagers, the enemies and the camera by one
// tick, starts an interaction when the critter reaches a villager it was
// tapped towards, moves a thrown pot on, pushes a block the critter has been
// steered against for pushHold seconds unless it carries a pot, presses the
// step tile its feet moved onto, tells the onSolved sink of each puzzle
// solved, moves the critter to another map when its feet end the tick inside
// a warp, and picks up every shown item, and every shown heart or item a
// lifted pot left behind, its feet are then within entity.PickupReach of.
// Enemy hazards touching the critter take its petals, and
// the tick they take the last one the critter naps. The scene's audio, if
// any, hears whether the critter walked this tick. It returns an error when
// that warp's target map or spawn does not exist, or the map has an enemy
// without a definition.
func (s *Scene) Update(f engine.Frame) error {
	s.elapsed += f.DT
	in := f.Input
	from, onGrid := s.feetCell()
	pressed := in.Pointing && !s.wasPointing
	s.wasPointing = in.Pointing
	if !in.Pointing {
		s.awaitRelease = false
	}
	s.steer(in, pressed)
	if in.Paw {
		s.paw()
	}
	s.player.Update(f.DT, in.Move, s.walkable)
	s.flyThrown(f.DT)
	s.pushByWalking(in, f.DT)
	s.stepFrom(from, onGrid)
	s.reportSolved()
	if err := s.followWarp(); err != nil {
		return err
	}
	s.pickUpUnderfoot()
	s.pickUpRevealed()
	s.updateWildCritters(f.DT)
	if s.tapTarget != nil && !s.reachTapTarget() {
		if _, walking := s.player.Target(); !walking {
			// The walk ended before getting there: a wall stopped it, or the
			// stick or a warp ended it.
			s.tapTarget = nil
		}
	}
	for _, n := range s.npcs {
		n.Update(f.DT, s.player.Pos)
	}
	s.updateEnemies()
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
	s.greet = math.Max(0, s.greet-f.DT)
	if s.walked >= titleWalk {
		s.titleAlpha = math.Max(0, s.titleAlpha-f.DT/titleFade)
	}
	s.animator.Update(f.DT, s.player.Moved())

	s.viewSize = geom.Vec{X: float64(f.View.W), Y: float64(f.View.H)}
	focus := s.player.Pos.Sub(geom.Vec{Y: focusLift})
	s.camera = engine.SmoothCameraFor(focus, f.View.W, f.View.H, s.bounds, f.View.Scale)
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
// stands on now, a mushroom, a standing pot or a closed key door. It covers
// the cells from at to last, both inclusive; only a door covers more than
// one.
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
// stick or keys win and drop a tapped villager. A press on a villager makes
// it the tap target, which the critter walks to until it is in reach; a
// press anywhere else drops the target and, like a held pointer, walks the
// critter to the point.
func (s *Scene) steer(in engine.Input, pressed bool) {
	if !in.Move.IsZero() {
		s.tapTarget = nil
		return
	}
	if pressed && !s.awaitRelease {
		point := s.camera.Add(in.Point)
		s.tapTarget = s.villagerAt(point)
		if s.tapTarget != nil {
			// The rest of this press walks to the villager, not the point.
			s.awaitRelease = true
		}
	}
	if s.tapTarget != nil {
		if !s.reachTapTarget() {
			s.player.WalkTo(s.tapTarget.Pos)
		}
		return
	}
	if in.Pointing && !s.awaitRelease {
		s.walkToPointer(s.camera.Add(in.Point))
	}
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
// Otherwise it starts an interaction with the villager the critter would
// pick or picks up the item it would pick; when there is neither it acts on
// the puzzle piece in front of it (see pieceInFront): it pushes a block one
// cell the way it faces, lights a mushroom, lifts a pot or asks to unlock a
// key door. With no piece in front it sleeps when a bed is in front of it, or
// else hops and greets. A block that cannot move, a mushroom of a solved
// puzzle, or a key door that stays locked, is still what the paw acts on:
// nothing happens, and the critter does not hop.
func (s *Scene) paw() {
	if s.carrying {
		s.throw()
		return
	}
	if i, isItem, ok := s.pawTarget(); ok {
		if isItem {
			s.pickUp(s.m.items[i])
		} else {
			s.interact(s.npcs[i])
		}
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
		}
		return
	}
	if s.bedInReach() {
		s.sleep()
		return
	}
	if s.player.Hop() {
		s.greet = greetTime
	}
}

// lift lifts the standing pot with object id objectID, on cell c: the cell
// opens, the critter carries the pot, and what it hid, if anything, is left
// on the cell.
func (s *Scene) lift(objectID int, c Cell) {
	holds, ok := s.board.Lift(objectID)
	if !ok {
		return
	}
	s.carrying = true
	s.planned = false
	if holds == "" {
		return
	}
	t := s.walls.TileSize
	s.revealed = append(s.revealed, potContent{
		item:  ItemSpawn{ObjectID: objectID, ItemID: holds, Pos: geom.Vec{X: (float64(c.Col) + 0.5) * t, Y: (float64(c.Row) + 0.5) * t}},
		heart: holds == heartHolds,
	})
}

// heartHolds is what a pot's holds property says when the pot hides a heart.
const heartHolds = "heart"

// potContent is what a lifted pot left on its cell: a heart, or a catalog
// item as an ItemSpawn with the pot's object id and the middle of its cell.
// gone is set once the critter has picked it up.
type potContent struct {
	item  ItemSpawn
	heart bool
	gone  bool
}

// revealedShown reports whether r lies on its cell now: a heart until it is
// picked up, an item only while itemAvailable says so for its ItemSpawn.
func (s *Scene) revealedShown(r potContent) bool {
	if r.gone {
		return false
	}
	return r.heart || s.itemAvailable(r.item)
}

// pickUpRevealed picks up every shown heart or item a lifted pot left behind
// that the critter's feet are within entity.PickupReach of, in the order
// the pots were lifted. A heart restores one petal, never above the maximum,
// and is used up even at full petals; an item goes to the picked sink as
// pickUp hands it.
func (s *Scene) pickUpRevealed() {
	for i := range s.revealed {
		r := &s.revealed[i]
		if r.item.Pos.Sub(s.player.Pos).Len() > entity.PickupReach || !s.revealedShown(*r) {
			continue
		}
		r.gone = true
		if r.heart {
			s.health.Heal(1)
		} else {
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

// pawTarget returns what the paw would act on now, picked with
// entity.PickInteractable among the villagers and the shown items, a
// villager winning on equal distance: the index in s.npcs of a villager, or,
// with isItem true, the index in the map's items of an item. ok is false
// when there is nothing.
func (s *Scene) pawTarget() (i int, isItem bool, ok bool) {
	feet := make([]geom.Vec, 0, len(s.npcs)+len(s.m.items))
	for _, n := range s.npcs {
		feet = append(feet, n.Pos)
	}
	var items []int // the index in s.m.items of each item in feet
	for j, it := range s.m.items {
		if s.itemAvailable(it) {
			feet = append(feet, it.Pos)
			items = append(items, j)
		}
	}
	if len(feet) == 0 {
		return 0, false, false
	}
	k, ok := entity.PickInteractable(s.player.Pos, s.player.Facing, feet)
	if !ok {
		return 0, false, false
	}
	if k < len(s.npcs) {
		return k, false, true
	}
	return items[k-len(s.npcs)], true, true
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

// updateEnemies steps every enemy toward the critter, lets each hazard that
// touches the critter's hurt-box hit it for the enemy's damage, and drops the
// enemies that have run off after their defeat.
func (s *Scene) updateEnemies() {
	hurt := s.player.HurtBox()
	kept := s.enemies[:0]
	for _, e := range s.enemies {
		e.Update(s.player.Pos, s.walkable)
		for _, h := range e.Hazards() {
			if combat.Overlap(h, hurt) {
				s.health.Hit(e.Def().Damage)
			}
		}
		if !e.Gone() {
			kept = append(kept, e)
		}
	}
	clear(s.enemies[len(kept):])
	s.enemies = kept
}

// nap wakes the critter at the spot it entered the map at, with full petals,
// and rebuilds every enemy of the map at its start and the map's puzzle
// board, so unsolved puzzles start over. Pointer walking waits for a release,
// as after a warp.
func (s *Scene) nap() error {
	enemies, err := s.spawnEnemies(s.m)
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
	s.player.Place(s.entrance)
	// A tapped villager is no longer walked to after a nap.
	s.tapTarget = nil
	s.enemies = enemies
	for _, e := range enemies {
		e.Walls = s.walls
	}
	s.health.Wake()
	s.awaitRelease = true
	return nil
}

// Lights returns the light sources of the current map: on a dark map the
// lantern the critter carries, centred on its body at the camera's focus and
// unmoved by a hop; on any other map none.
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

// DrawWorld draws the ground and decor layers, then the props, the items,
// the puzzle pieces, the critter with the pot it carries, the villagers, the
// wild critters and the enemies back to front by the Y of their feet (see
// drawOrder), then the enemies' spores and the above layer.
// When NightTint is true it covers the view with the night tint; on a dark
// map it covers the view with darkness except where the lights from Lights
// shine.
func (s *Scene) DrawWorld(c engine.Canvas) {
	c.Image.Fill(ink)
	s.pen.begin(c, s.camera)
	view := geom.Rect{Min: s.camera, Max: s.camera.Add(s.viewSize)}
	c0, r0, c1, r1 := s.m.VisibleCells(view)
	elapsed := time.Duration(s.elapsed * float64(time.Second))

	drawTileLayer(&s.pen, s.m, s.m.TileLayer("ground"), c0, r0, c1, r1, elapsed)
	drawTileLayer(&s.pen, s.m, s.m.TileLayer("decor"), c0, r0, c1, r1, elapsed)
	props := s.m.ObjectLayer("props")
	for _, a := range s.drawOrder(view) {
		switch a.kind {
		case actorProp:
			drawProp(&s.pen, s.m, props.Objects[a.i], elapsed)
		case actorPlayer:
			s.drawPlayer()
		case actorVillager:
			n := s.npcs[a.i]
			drawVillager(&s.pen, n.Pos.X, n.Pos.Y, n.Facing, a.i)
		case actorWild:
			s.drawWild(s.wild[a.i])
		case actorEnemy:
			drawEnemy(&s.pen, s.enemies[a.i], s.elapsed)
		case actorItem:
			it := s.m.items[a.i]
			drawItem(&s.pen, it.Pos.X, it.Pos.Y, it.ItemID, s.elapsed)
		case actorPiece:
			s.drawPiece(s.m.puzzles[a.i])
		case actorBlock:
			t := s.walls.TileSize
			at := s.board.blocks[a.i].at
			drawPushBlock(&s.pen, float64(at.Col)*t, float64(at.Row)*t, t)
		case actorContent:
			r := s.revealed[a.i]
			if r.heart {
				drawHeart(&s.pen, r.item.Pos.X, r.item.Pos.Y)
			} else {
				drawItem(&s.pen, r.item.Pos.X, r.item.Pos.Y, r.item.ItemID, s.elapsed)
			}
		case actorThrown:
			// The pot leaves the critter's paws at carrying height and
			// sinks towards the ground as it flies.
			tp := s.thrown
			drawPotShadow(&s.pen, tp.pos.X, tp.pos.Y)
			drawPot(&s.pen, tp.pos.X, tp.pos.Y-carryLift*(1-tp.flown/throwRange))
		case actorCarried:
			drawPot(&s.pen, s.player.Pos.X, s.player.Pos.Y-carryLift-s.player.HopHeight())
		}
	}
	s.drawSpores(view)
	drawTileLayer(&s.pen, s.m, s.m.TileLayer("above"), c0, r0, c1, r1, elapsed)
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
	actorItem
	// actorPiece is a puzzle piece other than a push block: a flower
	// switch, mushroom, painting, step tile, standing pot or door.
	actorPiece
	// actorBlock is a push block, where it stands now.
	actorBlock
	// actorContent is a heart or item a lifted pot left on its cell.
	actorContent
	// actorThrown is the pot in flight.
	actorThrown
	// actorCarried is the pot the critter carries over its head.
	actorCarried
)

// actor is one thing in the draw order: its kind, its index in s.npcs,
// s.wild, s.enemies, the objects of the props layer, the map's items, the
// map's puzzle pieces, the board's blocks or s.revealed (none for the
// critter and the pots it carries or threw), and the Y of its feet.
type actor struct {
	kind actorKind
	i    int
	y    float64
}

// drawOrder returns the props, shown items, puzzle pieces, villagers, wild
// critters and enemies near view and the critter, from the back of the view
// to the front by the Y of their feet, so whatever stands lower in the view
// overlaps whatever stands behind it. A prop's feet are the bottom edge of
// its rectangle, and a flat prop such as a rug goes behind everything else;
// an item's feet are its position. Puzzle pieces are placed as
// appendPieces says. At the same Y an item is drawn over a prop, a piece
// over both, a character over all three, and the critter over the other
// characters. The pot the critter carries comes right after the critter.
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
			if flatProp(propKind(s.m, obj, 0)) {
				y = math.Inf(-1) // under everything, wherever it stands
			}
			s.actors = append(s.actors, actor{kind: actorProp, i: i, y: y})
		}
	}
	nearItem := view.Inset(-itemReach)
	for i, it := range s.m.items {
		if nearItem.Contains(it.Pos) && s.itemAvailable(it) {
			s.actors = append(s.actors, actor{kind: actorItem, i: i, y: it.Pos.Y})
		}
	}
	s.appendPieces(view)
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
// switches, step tiles and open doors lie flat and go behind everything
// else, wherever they are. Blocks, where they stand now, mushrooms,
// paintings, standing pots, closed doors and the hearts and items lifted pots
// left behind stand up, with their feet at the bottom edge of their cells.
// A lifted pot is not among them; the pot in flight is, with its feet at the
// point it flies at.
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
		case FlowerSwitch, StepTile:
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
// pressed or not, a standing pot, and a door open or closed.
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
	}
}

// paintingColours returns the colours of the mushrooms of puzzle id in their
// order, the first first. The loader has checked that their orders run
// 1..n.
func (s *Scene) paintingColours(id string) []color.NRGBA {
	var colours []color.NRGBA
	for _, op := range s.board.ordered {
		if op.piece.Kind != Mushroom || op.piece.Puzzle != id {
			continue
		}
		if n := op.piece.Order; n > len(colours) {
			colours = append(colours, make([]color.NRGBA, n-len(colours))...)
		}
		colours[op.piece.Order-1] = puzzleColour(op.piece.Colour)
	}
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
				drawSpore(&s.pen, h)
			}
		}
	}
}

// drawPlayer draws the critter from the parts of the view it faces, posed by
// its animator, mirrored for the side view facing left, and lifted by its hop.
func (s *Scene) drawPlayer() {
	view, mirrored := s.player.Facing.View()
	poses := s.animator.Pose(view)
	for i := range poses {
		poses[i].Mirrored = mirrored
	}
	drawCritter(&s.pen, s.player.Pos, s.player.HopHeight(), poses)
}

// drawWild draws one wild critter, with twinkling stars around it if it is
// rare and a "!" above it while it is noticing the player.
func (s *Scene) drawWild(w *wildCritter) {
	lift := w.HopHeight()
	drawWildCritter(&s.pen, w.Pos.X, w.Pos.Y, lift, w.Facing, speciesColor(w.species.ID))
	if w.Rare {
		// The spawn id shifts each critter's twinkle so rare critters side
		// by side do not twinkle in step.
		drawSparkle(&s.pen, w.Pos.X, w.Pos.Y-wildRadius-lift, s.elapsed, float64(w.id))
	}
	if w.Noticing() {
		drawNotice(&s.pen, w.Pos.X, w.Pos.Y-noticeTop)
	}
}

// DrawUI draws the title, the "…" bubble over the villager the paw would
// talk to and the greeting bubble at full screen resolution, in the current
// language of i18n.
func (s *Scene) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if s.titleAlpha > 0 {
		s.drawTitle(screen, ui)
	}
	if i, isItem, ok := s.pawTarget(); ok && !isItem {
		s.drawTalkBubble(screen, ui, s.npcs[i])
	}
	if s.greet > 0 {
		s.drawGreeting(screen, ui)
	}
}

func (s *Scene) drawTitle(screen *ebiten.Image, ui engine.UI) {
	u := ui.Unit
	title := i18n.T("ui.title")
	s.titleFace.Size = titleTextSize * u
	x, y := float64(screen.Bounds().Dx())/2, 24*u
	engine.DrawText(screen, title, s.titleFace, x+3*u, y+3*u, text.AlignCenter, fade(cocoa, 0.6*s.titleAlpha))
	engine.DrawText(screen, title, s.titleFace, x, y, text.AlignCenter, fade(white, s.titleAlpha))
}

// drawGreeting draws a speech bubble above the critter's head, kept on the
// screen when the critter is near an edge.
func (s *Scene) drawGreeting(screen *ebiten.Image, ui engine.UI) {
	u := ui.Unit
	greeting := i18n.T("ui.greeting")
	s.bubbleFace.Size = bubbleTextSize * u
	padX, padY, tail, margin := 14*u, 6*u, 10*u, 8*u
	w := text.Advance(greeting, s.bubbleFace) + 2*padX
	h := engine.LineHeight(s.bubbleFace) + 2*padY

	head := s.feetInView().Sub(geom.Vec{Y: critterHeight + s.player.HopHeight() + 1})
	hx, hy := ui.View.ViewToScreen(head)
	sw := float64(screen.Bounds().Dx())
	x := math.Max(w/2+margin, math.Min(hx, sw-w/2-margin))
	bottom := math.Max(hy-tail, h+margin)

	alpha := s.greet / greetFade
	fillBubble(screen, float32(x), float32(bottom), float32(w), float32(h), float32(12*u), float32(hx), float32(tail), fade(white, alpha))
	engine.DrawText(screen, greeting, s.bubbleFace, x, bottom-h+padY, text.AlignCenter, fade(cocoa, alpha))
}

// drawTalkBubble draws a small bubble with three dots above n's head, kept
// on the screen when n is near an edge. The dots are drawn rather than
// written, so the bubble needs no glyph or text.
func (s *Scene) drawTalkBubble(screen *ebiten.Image, ui engine.UI, n *entity.NPC) {
	u := ui.Unit
	w, h, tail, margin := 44*u, 22*u, 7*u, 8*u
	dot, gap := 3*u, 10*u

	head := n.Pos.Sub(s.camera).Sub(geom.Vec{Y: villagerHeight + 1})
	hx, hy := ui.View.ViewToScreen(head)
	sw := float64(screen.Bounds().Dx())
	x := math.Max(w/2+margin, math.Min(hx, sw-w/2-margin))
	bottom := math.Max(hy-tail, h+margin)

	fillBubble(screen, float32(x), float32(bottom), float32(w), float32(h), float32(10*u), float32(hx), float32(tail), white)
	cy := float32(bottom - h/2)
	for k := -1.0; k <= 1; k++ {
		vector.FillCircle(screen, float32(x+k*gap), cy, float32(dot), cocoa, true)
	}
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
