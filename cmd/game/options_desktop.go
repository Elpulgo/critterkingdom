//go:build !js

package main

import "flag"

func parseOptions() options {
	pad := flag.Bool("pad", false, "steer with a floating touch pad on the left half of a touch screen")
	startMap := flag.String("map", "", "start on the named map from assets/maps, such as meadow, instead of the saved map or "+defaultStartMap)
	slot := flag.String("slot", "1", "save slot to load and autosave to: 1, 2 or 3")
	lang := flag.String("lang", "", "language to start in: sv (Swedish, the default) or en (English)")
	preset := flag.String("preset", "", "age preset, saved to the slot: explorer, or little-explorer for gentler and fewer enemies, the helper arrow and tap-to-walk (default: the slot's saved preset, else ask)")
	peaceful := flag.Bool("peaceful", false, "put every enemy to sleep, so none of them moves or attacks")
	title := flag.Bool("title", true, "start on the title screen; -title=false starts straight in the world, playing the -slot slot")
	arrow := flag.String("arrow", "", "helper arrow towards the next goal: on or off (default: on for little-explorer, off for explorer)")
	flag.Parse()
	slotGiven := false
	flag.Visit(func(f *flag.Flag) {
		if f.Name == "slot" {
			slotGiven = true
		}
	})
	return options{
		touchPad:  *pad,
		startMap:  *startMap,
		slot:      *slot,
		slotGiven: slotGiven,
		lang:      *lang,
		preset:    *preset,
		peaceful:  *peaceful,
		title:     *title,
		arrow:     *arrow,
	}
}
