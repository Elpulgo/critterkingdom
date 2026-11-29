//go:build js

package main

import "syscall/js"

// parseOptions reads the page's query string, such as ?pad=1&lang=en or
// ?preset=little-explorer&peaceful=1&arrow=0&slot=2. The browser build never
// names a start map, so the saved map or the default map applies, and it
// starts on the title screen unless ?title=0.
func parseOptions() options {
	params := js.Global().Get("URLSearchParams").New(js.Global().Get("location").Get("search"))
	opts := options{
		touchPad: params.Call("get", "pad").String() == "1",
		peaceful: params.Call("get", "peaceful").String() == "1",
		title:    params.Call("get", "title").String() != "0",
		slot:     1,
	}
	if slot := params.Call("get", "slot"); !slot.IsNull() {
		opts.slot = slotOption(slot.String())
	}
	if lang := params.Call("get", "lang"); !lang.IsNull() {
		opts.lang = lang.String()
	}
	if preset := params.Call("get", "preset"); !preset.IsNull() {
		opts.preset = preset.String()
	}
	if arrow := params.Call("get", "arrow"); !arrow.IsNull() {
		opts.arrow = arrow.String()
	}
	return opts
}
