//go:build !js

package main

import "flag"

func parseOptions() options {
	pad := flag.Bool("pad", false, "steer with a floating touch pad on the left half of a touch screen, for this run over the stored setting")
	startMap := flag.String("map", "", "start on the named map from assets/maps, such as meadow, instead of the saved map or "+defaultStartMap)
	slot := flag.String("slot", "1", "save slot to load and autosave to: 1, 2 or 3")
	lang := flag.String("lang", "", "language to start in: sv (Swedish, the default) or en (English)")
	preset := flag.String("preset", "", "age preset, saved to the slot: explorer, or little-explorer for gentler and fewer enemies, the helper arrow and tap-to-walk (default: the slot's saved preset, else ask)")
	peaceful := flag.Bool("peaceful", false, "put every enemy to sleep, so none of them moves or attacks, for this run over the stored setting")
	title := flag.Bool("title", true, "start on the title screen; -title=false starts straight in the world, playing the -slot slot")
	arrow := flag.String("arrow", "", "helper arrow towards the next goal: on or off (default: on for little-explorer, off for explorer)")
	flag.Parse()
	opts := options{
		startMap: *startMap,
		slot:     *slot,
		lang:     *lang,
		preset:   *preset,
		title:    *title,
		arrow:    *arrow,
	}
	// -pad and -peaceful override the stored settings only when given, and
	// -slot counts only when given.
	flag.Visit(func(f *flag.Flag) {
		switch f.Name {
		case "slot":
			opts.slotGiven = true
		case "pad":
			opts.touchPad = pad
		case "peaceful":
			opts.peaceful = peaceful
		}
	})
	return opts
}
