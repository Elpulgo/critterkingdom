package save

import (
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

// Capture returns the playthrough as an autosave writes it: critter
// unchanged, and as progress the map and the critter's feet position that
// where reports now, with play's quests, inventory and picked map items.
// where is the running scene's Position in the game.
func Capture(critter Critter, play *session.Session, where func() (mapName string, pos geom.Vec)) SaveGame {
	mapName, pos := where()
	return SaveGame{
		Critter: critter,
		Progress: &Progress{
			Map:     mapName,
			X:       pos.X,
			Y:       pos.Y,
			Session: play.Snapshot(),
		},
	}
}
