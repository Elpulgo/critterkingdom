package world

import (
	"fmt"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// itemType is the Tiled object type of an item lying on the map, ready
	// to be picked up.
	itemType = "item"
	// itemIDProperty is the string property of an item object that holds the
	// catalog item id, for example "berry".
	itemIDProperty = "item_id"
	// itemQuestProperty is the optional string property of an item object
	// that names the quest the item belongs to.
	itemQuestProperty = "quest"
)

// ItemSpawn is an item object of the objects layer: an item lying on the map.
type ItemSpawn struct {
	// ObjectID is the Tiled object id, unique on the map.
	ObjectID int
	// ItemID is the catalog item id, from the string property item_id.
	ItemID string
	// Quest is the quest the item belongs to, from the string property
	// quest; "" when absent.
	Quest string
	// Pos is where the item lies, in world pixels: the point of a point
	// object, or the centre of the object's rectangle.
	Pos geom.Vec
}

// Items returns one spawn per item object of the objects layer, in layer
// order. The slice is a copy; changing it does not change the map.
func (m *Map) Items() []ItemSpawn {
	return append([]ItemSpawn(nil), m.items...)
}

// readItem turns the item object o into an ItemSpawn. It returns an error
// naming the object id when o has no non-empty string property item_id.
func readItem(o Object) (ItemSpawn, error) {
	id := o.Properties.String(itemIDProperty)
	if id == "" {
		return ItemSpawn{}, fmt.Errorf("%s object %d: item has no string property %s", objectsLayer, o.ID, itemIDProperty)
	}
	area := o.Rect()
	return ItemSpawn{
		ObjectID: o.ID,
		ItemID:   id,
		Quest:    o.Properties.String(itemQuestProperty),
		Pos:      area.Min.Add(area.Max).Scale(0.5),
	}, nil
}
