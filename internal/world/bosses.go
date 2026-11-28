package world

import (
	"fmt"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// bossType is the Tiled object type of the place a boss stands.
	bossType = "boss"
	// bossProperty is the string property of a boss object that holds the
	// boss id, for example "grumbling_grub".
	bossProperty = "boss"
)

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
