//go:build js && packassets

package main

import (
	"log"
	"syscall/js"

	embedded "github.com/Elpulgo/critterkingdom/assets"
)

// packGlobal is the JS global the page's loader puts the bytes of
// assets.pack in before the game starts.
const packGlobal = "critterKingdomAssets"

// mountAssets copies assets.pack from the page into Go and mounts it as the
// game's files, then deletes the page's copy. The global may hold a
// Uint8Array or an ArrayBuffer. This build embeds no assets, so a missing
// pack, or bytes that are not one, stop the game.
func mountAssets() {
	global := js.Global()
	v := global.Get(packGlobal)
	uint8Array := global.Get("Uint8Array")
	if v.Type() == js.TypeObject && v.InstanceOf(global.Get("ArrayBuffer")) {
		v = uint8Array.New(v)
	}
	if v.Type() != js.TypeObject || !v.InstanceOf(uint8Array) {
		log.Fatalf("assets.pack is missing: the page did not hand it to the game (globalThis.%s is %s)", packGlobal, v.Type())
	}
	pack := make([]byte, v.Length())
	js.CopyBytesToGo(pack, v)
	global.Delete(packGlobal)
	if err := embedded.Mount(pack); err != nil {
		log.Fatalf("assets.pack is not an asset pack: %v", err)
	}
}
