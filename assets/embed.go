// Package assets embeds the game's data files, so the browser build is a
// single file. Exported art and sounds join the fonts and maps here.
package assets

import "embed"

// FS holds the embedded files, such as fonts/Fredoka.ttf, the Tiled maps
// maps/*.tmj (village, house, meadow, dark_test, testroom with one of each
// enemy, grubroom with the Grumbling Grub, puzzle_test with one room per
// puzzle, gate_test with a bramble and shallow water, glow_cave, the
// five-room Glow Cave, and woods, the stub Whispering Woods over the meadow's
// bridge), which internal/assets.MapNames lists, the item catalog
// data/items.json, the enemy definitions data/enemies.json, the pot drop table
// data/pots.json, the boss rewards data/bosses.json, the string tables
// data/strings/sv.json and data/strings/en.json, critters.json, the playable
// characters' data data/rigs/<id>.json (one per internal/avatar.Species) with
// their exported part sheets and PNGs in sprites/critters/<id>/, which
// internal/assets.LoadCharacter joins, villager parts in sprites/npcs/<id>/
// (one folder per villager, which internal/assets.VillagerIDs lists) and
// portraits in sprites/portraits/, the hats worn on the playable critter in
// sprites/hats/<item id>.png (internal/assets.LoadHatImages), scenery in
// sprites/ and tiles/, the music
// loops audio/music/*.ogg (internal/assets.LoadMusic) and the
// sound effects audio/sfx/*.ogg (internal/assets.LoadSound). The critter voices
// in audio/voices are not embedded.
//
//go:embed fonts maps critters.json
//go:embed fonts maps data sprites tiles audio/music audio/sfx
var FS embed.FS
