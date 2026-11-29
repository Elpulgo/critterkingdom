//go:build !js

package main

import "flag"

func parseOptions() options {
	pad := flag.Bool("pad", false, "steer with a floating touch pad on the left half of a touch screen, for this run over the stored setting")
	startMap := flag.String("map", "", "start on the named map from assets/maps, such as meadow, instead of the saved map or "+defaultStartMap)
	slot := flag.String("slot", "1", "save slot to load and autosave to: 1, 2 or 3")
	lang := flag.String("lang", "", "language to start in: sv (Swedish, the default) or en (English)")
	preset := flag.String("preset", "explorer", "age preset: explorer, or little-explorer for gentler and fewer enemies")
	peaceful := flag.Bool("peaceful", false, "put every enemy to sleep, so none of them moves or attacks, for this run over the stored setting")
	arrow := flag.String("arrow", "", "helper arrow towards the next goal: on or off (default: on for little-explorer, off for explorer)")
	flag.Parse()
	opts := options{
		startMap: *startMap,
		slot:     slotOption(*slot),
		lang:     *lang,
		preset:   *preset,
		arrow:    *arrow,
	}
	// -pad and -peaceful override the stored settings only when given.
	flag.Visit(func(f *flag.Flag) {
		switch f.Name {
		case "pad":
			opts.touchPad = pad
		case "peaceful":
			opts.peaceful = peaceful
		}
	})
	return opts
}
