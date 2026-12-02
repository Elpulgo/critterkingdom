package world

import (
	"fmt"
	"slices"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// bossType is the Tiled object type of the place a boss stands.
	bossType = "boss"
	// bossProperty is the string property of a boss object that holds the
	// boss id, for example "grumbling_grub".
	bossProperty = "boss"
)

// grumblingGrub is the boss id of the Grumbling Grub, and also the id of the
// sticker befriending it earns.
const grumblingGrub = "grumbling_grub"

// bristlecone is the boss id of the Bristlecone, and also the id of the
// sticker befriending it earns.
const bristlecone = "bristlecone"

// crankyCrab is the boss id of the Cranky Crab, and also the id of the
// sticker befriending it earns.
const crankyCrab = "cranky_crab"

// queenGrumblebee is the boss id of the Queen Grumblebee, and also the id of
// the sticker befriending her earns.
const queenGrumblebee = "queen_grumblebee"

// bossActor is what any boss registered in bossKinds does in the world,
// whichever one it is: where it stands, its row of stars and whether it is
// hungry or already a friend, taking a hit or a feeding, stepping its own
// behaviour toward the critter over the walls it collides with, the boxes
// that hurt the critter and the boxes used to hit and draw it. The scene
// runs every boss through this interface alone; only its registered draw
// function and the id-specific tests know its concrete type.
type bossActor interface {
	// Position returns where the boss's feet touch the ground, in world
	// pixels.
	Position() geom.Vec
	// SetWalls sets the walls the boss's own movement slides along.
	SetWalls(entity.Walls)
	// Stars returns how many stars the boss has left in its row.
	Stars() int
	// Hungry reports whether the boss has lost its last star and is
	// waiting for a berry.
	Hungry() bool
	// Friend reports whether the boss has been fed and is a friend.
	Friend() bool
	// Hit lands a hit for damage and returns true only while the boss is
	// vulnerable to it; see the Grub's Hit for the rules every boss keeps.
	Hit(damage int) bool
	// Feed gives a hungry boss its berry, turning it into a friend, and
	// returns true only the first time.
	Feed() bool
	// Update steps the boss's behaviour toward target and moves it, its
	// feet kept inside area.
	Update(target geom.Vec, area geom.Rect)
	// Hazards returns the boxes that hurt the critter after the last
	// Update. A hungry boss or a friend has none.
	Hazards() []geom.Rect
	// Box returns the boss's sprite box, with its bottom centre at its
	// position.
	Box() geom.Rect
	// HurtBox returns the part of the boss a swing must touch to hit it.
	HurtBox() geom.Rect
}

// bossKind is how a registered boss id is built and drawn: its fighting,
// hungry and friend constructors (see spawnBosses), its draw function and
// the creature art sprite key its drawing needs loaded.
type bossKind struct {
	fighting func(pos geom.Vec, clock combat.Clock, preset combat.Preset) bossActor
	hungry   func(pos geom.Vec, clock combat.Clock) bossActor
	friend   func(pos geom.Vec, clock combat.Clock) bossActor
	draw     func(s *Scene, actor bossActor)
	sprite   string
}

// bossKinds are the registered bosses, by boss id. A boss object naming an
// id not here fails to load (see spawnBosses). Each boss's sprite box may be
// its own size: the Grub's Box is combat.GrubSize square; a later boss is
// free to be larger, such as the 48 px ART-BIBLE calls for, by sizing its
// own Box the same way without touching the Grub or this registry.
var bossKinds = map[string]bossKind{
	grumblingGrub: {
		fighting: func(pos geom.Vec, clock combat.Clock, preset combat.Preset) bossActor {
			return entity.NewGrub(pos, clock, preset)
		},
		hungry: func(pos geom.Vec, clock combat.Clock) bossActor {
			return entity.NewHungryGrub(pos, clock)
		},
		friend: func(pos geom.Vec, clock combat.Clock) bossActor {
			return entity.NewFriendGrub(pos, clock)
		},
		draw: func(s *Scene, actor bossActor) {
			s.drawGrub(actor.(*entity.Grub))
		},
		sprite: "enemies/grumbling_grub",
	},
	bristlecone: {
		fighting: func(pos geom.Vec, clock combat.Clock, preset combat.Preset) bossActor {
			return entity.NewBristlecone(pos, clock, preset)
		},
		hungry: func(pos geom.Vec, clock combat.Clock) bossActor {
			return entity.NewHungryBristlecone(pos, clock)
		},
		friend: func(pos geom.Vec, clock combat.Clock) bossActor {
			return entity.NewFriendBristlecone(pos, clock)
		},
		draw: func(s *Scene, actor bossActor) {
			s.drawBristlecone(actor.(*entity.Bristlecone))
		},
		sprite: "enemies/bristlecone",
	},
	crankyCrab: {
		fighting: func(pos geom.Vec, clock combat.Clock, preset combat.Preset) bossActor {
			return entity.NewCrankyCrab(pos, clock, preset)
		},
		hungry: func(pos geom.Vec, clock combat.Clock) bossActor {
			return entity.NewHungryCrankyCrab(pos, clock)
		},
		friend: func(pos geom.Vec, clock combat.Clock) bossActor {
			return entity.NewFriendCrankyCrab(pos, clock)
		},
		draw: func(s *Scene, actor bossActor) {
			s.drawCrankyCrab(actor.(*entity.CrankyCrab))
		},
		sprite: "enemies/cranky_crab",
	},
	queenGrumblebee: {
		fighting: func(pos geom.Vec, clock combat.Clock, preset combat.Preset) bossActor {
			return entity.NewQueenGrumblebee(pos, clock, preset)
		},
		hungry: func(pos geom.Vec, clock combat.Clock) bossActor {
			return entity.NewHungryQueenGrumblebee(pos, clock)
		},
		friend: func(pos geom.Vec, clock combat.Clock) bossActor {
			return entity.NewFriendQueenGrumblebee(pos, clock)
		},
		draw: func(s *Scene, actor bossActor) {
			s.drawQueenGrumblebee(actor.(*entity.QueenGrumblebee))
		},
		sprite: "enemies/queen_grumblebee",
	},
}

// BossSpriteIDs lists the creature art sprite key of every registered boss,
// so the art loader can load one without having to know the boss ids. A new
// boss registered in bossKinds has its sprite loaded automatically; nothing
// elsewhere needs a second edit.
func BossSpriteIDs() []string {
	sprites := make([]string, 0, len(bossKinds))
	for _, kind := range bossKinds {
		sprites = append(sprites, kind.sprite)
	}
	return sprites
}

// BossIDs returns the id of every registered boss, sorted, so data that
// names a boss, such as the boss rewards, can be checked against bossKinds.
func BossIDs() []string {
	ids := make([]string, 0, len(bossKinds))
	for id := range bossKinds {
		ids = append(ids, id)
	}
	slices.Sort(ids)
	return ids
}

// BossMarker is a boss object of the objects layer: which boss stands where
// when the map is entered.
type BossMarker struct {
	// ObjectID is the Tiled object id, for error messages.
	ObjectID int
	// BossID is the boss id from the string property boss.
	BossID string
	// Pos is the object's position in world pixels.
	Pos geom.Vec
}

// Bosses returns every boss object of the objects layer, in layer order. The
// slice is a copy; changing it does not change the map.
func (m *Map) Bosses() []BossMarker {
	return append([]BossMarker(nil), m.bosses...)
}

// readBoss turns the boss object o into a BossMarker. It returns an error
// naming the objects layer and the object id when o has no non-empty string
// property boss.
func readBoss(o Object) (BossMarker, error) {
	id := o.Properties.String(bossProperty)
	if id == "" {
		return BossMarker{}, fmt.Errorf("%s object %d: boss has no string property %s", objectsLayer, o.ID, bossProperty)
	}
	return BossMarker{
		ObjectID: o.ID,
		BossID:   id,
		Pos:      geom.Vec{X: o.X, Y: o.Y},
	}, nil
}
