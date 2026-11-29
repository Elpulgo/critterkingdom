//go:build js

package main

import (
	"log"
	"syscall/js"
)

// namePrompt returns a prompt that asks for the critter's name with the
// browser's own window.prompt, which brings up the on-screen keyboard on a
// tablet, where the game's canvas cannot. It returns nil when the page has
// no window.prompt, so the title falls back to a hardware keyboard.
func namePrompt() func(message string) (string, bool) {
	window := js.Global().Get("window")
	if window.IsUndefined() || window.IsNull() || window.Get("prompt").Type() != js.TypeFunction {
		return nil
	}
	return func(message string) (name string, ok bool) {
		defer func() {
			// A page that forbids dialogs may throw; that counts as a
			// cancelled prompt.
			if r := recover(); r != nil {
				log.Printf("name prompt: %v", r)
				name, ok = "", false
			}
		}()
		v := window.Call("prompt", message, "")
		if v.Type() != js.TypeString {
			// null: the prompt was cancelled.
			return "", false
		}
		return v.String(), true
	}
}
