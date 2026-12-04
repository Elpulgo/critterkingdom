// Package assets holds the game's data files and serves them as FS.
//
// Without the packassets build tag (the desktop build, `make serve` and the
// tests) FS is the files embedded by embed.go, built into the program. With
// the tag (the browser bundle from `make web`) nothing is embedded: the page
// fetches assets.pack, which tools/pack writes, beside main.wasm, and the
// game hands it to Mount at start, which keeps the media out of main.wasm.
// Both hold the same files; a test in tools/pack/packer checks that.
//
// FS holds the fonts, such as fonts/Fredoka.ttf, the Tiled maps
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
// in audio/voices are not included.
package assets
