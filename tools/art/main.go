// Command art exports the Inkscape drawings in assets-src/ that changed
// since their last export: character parts to PNGs plus a part JSON, and
// props, hats, tiles and every other drawing to one PNG each, at 8 PNG pixels
// per world pixel. Every exported PNG is reduced to at most 256 colours and
// compressed as tightly as it goes (see tools/art/pngopt), except the paths
// listed in tools/art/lossless.txt, which keep every colour.
//
//	go run ./tools/art [-src assets-src] [-out assets] [-inkscape inkscape] [-lossless-list tools/art/lossless.txt] [-force]
package main

import (
	"flag"
	"fmt"
	"os"

	"github.com/Elpulgo/critterkingdom/tools/art/artexport"
	"github.com/Elpulgo/critterkingdom/tools/art/pngopt"
)

func main() {
	src := flag.String("src", "assets-src", "source root holding sprites/ and tiles/")
	out := flag.String("out", "assets", "output root for the PNGs and part JSON")
	inkscape := flag.String("inkscape", "inkscape", "Inkscape 1.x executable, a name on PATH or a path")
	force := flag.Bool("force", false, "export every drawing, changed or not")
	losslessList := flag.String("lossless-list", "tools/art/lossless.txt", "file listing the PNGs, relative to -out, that keep every colour")
	flag.Parse()
	if flag.NArg() > 0 {
		fmt.Fprintf(os.Stderr, "art: unexpected arguments: %v\n", flag.Args())
		flag.Usage()
		os.Exit(2)
	}

	lossless, err := pngopt.ReadLosslessList(*losslessList)
	if err != nil {
		fmt.Fprintln(os.Stderr, "art:", err)
		os.Exit(1)
	}

	err = artexport.Run(artexport.Options{
		SrcDir:   *src,
		OutDir:   *out,
		Force:    *force,
		Inkscape: artexport.NewInkscape(*inkscape),
		Log:      os.Stdout,
		Lossless: lossless,
	})
	if err != nil {
		fmt.Fprintln(os.Stderr, "art:", err)
		os.Exit(1)
	}
}
