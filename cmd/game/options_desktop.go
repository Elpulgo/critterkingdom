//go:build !js

package main

import "flag"

func parseOptions() options {
	pad := flag.Bool("pad", false, "steer with a floating touch pad on the left half of a touch screen, for this run over the stored setting")
	startMap := flag.String("map", defaultStartMap, "start on the named map from assets/maps, such as meadow")
	lang := flag.String("lang", "", "language to start in: sv (Swedish, the default) or en (English)")
	preset := flag.String("preset", "explorer", "age preset: explorer, or little-explorer for gentler and fewer enemies")
	peaceful := flag.Bool("peaceful", false, "put every enemy to sleep, so none of them moves or attacks, for this run over the stored setting")
	flag.Parse()
	opts := options{
		startMap: *startMap,
		lang:     *lang,
		preset:   *preset,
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
