package save

import (
	"reflect"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

// gameInProgress is a save of a playthrough with the Missing Hat done, Berry
// Pie at 2 of 5 berries and three meadow objects picked up.
func gameInProgress() SaveGame {
	return SaveGame{
		Version: 2,
		Critter: Critter{Name: "Pip", Species: "fox", Colour: "red"},
		Progress: &Progress{
			Map: "meadow",
			X:   312.5,
			Y:   148,
			Session: session.State{
				Quests: quest.State{Quests: map[string]quest.QuestState{
					"missing_hat": {Status: "done"},
					"berry_pie":   {Status: "active", Step: 1, Count: 2},
				}},
				Inventory: inventory.State{
					Items:    map[string]int{"berry": 2},
					Stickers: []string{"hat_finder"},
				},
				Picked: []session.ItemKey{
					{Map: "meadow", ObjectID: 3},
					{Map: "meadow", ObjectID: 7},
					{Map: "meadow", ObjectID: 12},
				},
			},
		},
	}
}

func TestFileStore_AGameInProgressReadsBackWithItsMapPositionAndSession(t *testing.T) {
	store := FileStore{Dir: t.TempDir()}
	sg := gameInProgress()

	if err := Write(store, "slot1", sg); err != nil {
		t.Fatalf("Write(slot1) unexpected error: %v", err)
	}
	got, err := Read(store, "slot1")
	if err != nil {
		t.Fatalf("Read(slot1) unexpected error: %v", err)
	}

	if !reflect.DeepEqual(got, gameInProgress()) {
		t.Errorf("Read(slot1) = %+v\nwith progress %+v,\nwant %+v\nwith progress %+v",
			got, got.Progress, sg, sg.Progress)
	}
}

func TestSaveGame_ASaveWithNoPlaythroughHasNoProgress(t *testing.T) {
	data, err := Encode(SaveGame{Critter: Critter{Name: "Pip", Species: "fox", Colour: "red"}})
	if err != nil {
		t.Fatalf("Encode unexpected error: %v", err)
	}
	if strings.Contains(string(data), `"progress"`) {
		t.Errorf("Encode(save without progress) = %s, want no \"progress\" key", data)
	}

	got, err := Decode([]byte(`{"version":2,"critter":{"name":"Pip","species":"fox","colour":"red"}}`))
	if err != nil {
		t.Fatalf("Decode unexpected error: %v", err)
	}
	if got.Progress != nil {
		t.Errorf("Decode(save without progress).Progress = %+v, want nil", got.Progress)
	}
}
