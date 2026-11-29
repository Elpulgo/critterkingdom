//go:build js

package main

import "syscall/js"

// parseOptions reads the page's query string, such as ?pad=1&lang=en or
// ?preset=little-explorer&peaceful=1. The browser build always starts on the
// default map. pad and peaceful override the stored settings for this run
// only when they are in the query string: 1 turns them on, any other value
// off.
func parseOptions() options {
	params := js.Global().Get("URLSearchParams").New(js.Global().Get("location").Get("search"))
	opts := options{
		touchPad: boolParam(params, "pad"),
		peaceful: boolParam(params, "peaceful"),
		startMap: defaultStartMap,
	}
	if lang := params.Call("get", "lang"); !lang.IsNull() {
		opts.lang = lang.String()
	}
	if preset := params.Call("get", "preset"); !preset.IsNull() {
		opts.preset = preset.String()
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
