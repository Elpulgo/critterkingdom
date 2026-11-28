//go:build !js

package main

// namePrompt returns nil on the desktop: the title reads the name from the
// hardware keyboard.
func namePrompt() func(message string) (string, bool) { return nil }
