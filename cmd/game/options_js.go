//go:build js

package main

import "syscall/js"

// parseOptions reads the page's query string, such as ?pad=1&lang=en or
// ?preset=little-explorer&peaceful=1&arrow=0&slot=2. The browser build never
// names a start map, so the saved map or the default map applies, and it
// starts on the title screen unless ?title=0. pad and peaceful override the
// stored settings for this run only when they are in the query string: 1
// turns them on, any other value off.
func parseOptions() options {
	params := js.Global().Get("URLSearchParams").New(js.Global().Get("location").Get("search"))
	opts := options{
		touchPad: boolParam(params, "pad"),
		peaceful: boolParam(params, "peaceful"),
		title:    params.Call("get", "title").String() != "0",
	}
	if slot := params.Call("get", "slot"); !slot.IsNull() {
		opts.slot, opts.slotGiven = slot.String(), true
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

// boolParam returns whether the query parameter name is "1", or nil when the
// query string does not have it.
func boolParam(params js.Value, name string) *bool {
	v := params.Call("get", name)
	if v.IsNull() {
		return nil
	}
	on := v.String() == "1"
	return &on
}
