// Command art exports the Inkscape drawings in assets-src/ that changed
// since their last export: character parts to PNGs plus a part JSON, and
// props, hats, tiles and every other drawing to one PNG each, at 8 PNG pixels
// per world pixel. Every exported PNG is reduced to at most 256 colours and
// compressed as tightly as it goes (see tools/art/pngopt), except the paths
// listed in tools/art/lossless.txt, which keep every colour.
//
//	go run ./tools/art [-src assets-src] [-out assets] [-inkscape inkscape] [-lossless-list tools/art/lossless.txt] [-force]
//
// With -optimize it needs no Inkscape: it passes every PNG already in the
// folders it is given through the same optimiser, rewriting only the PNGs
// that get smaller, and prints the files changed and the bytes saved. The
// lossless list is matched against paths relative to each folder; with
// -lossless every PNG keeps every colour. make artopt runs it over assets and,
// lossless, web/icons.
//
//	go run ./tools/art -optimize [-lossless] [-lossless-list tools/art/lossless.txt] folder...
package main

import (
	"flag"
	"fmt"
	"io"
	"os"

	"github.com/Elpulgo/critterkingdom/tools/art/artexport"
	"github.com/Elpulgo/critterkingdom/tools/art/pngopt"
)

func main() {
	src := flag.String("src", "assets-src", "source root holding sprites/ and tiles/")
	out := flag.String("out", "assets", "output root for the PNGs and part JSON")
	inkscape := flag.String("inkscape", "inkscape", "Inkscape 1.x executable, a name on PATH or a path")
	force := flag.Bool("force", false, "export every drawing, changed or not")
	losslessList := flag.String("lossless-list", "tools/art/lossless.txt", "file listing the PNGs, relative to -out (or to each -optimize folder), that keep every colour")
	optimize := flag.Bool("optimize", false, "optimise the PNGs already in the folders given as arguments instead of exporting")
	allLossless := flag.Bool("lossless", false, "with -optimize, keep every colour of every PNG")
	flag.Parse()
	switch {
	case *optimize && flag.NArg() == 0:
		fmt.Fprintln(os.Stderr, "art: -optimize needs at least one folder")
		flag.Usage()
		os.Exit(2)
	case !*optimize && flag.NArg() > 0:
		fmt.Fprintf(os.Stderr, "art: unexpected arguments: %v\n", flag.Args())
		flag.Usage()
		os.Exit(2)
	case !*optimize && *allLossless:
		fmt.Fprintln(os.Stderr, "art: -lossless only goes with -optimize")
		flag.Usage()
		os.Exit(2)
	}

	lossless, err := pngopt.ReadLosslessList(*losslessList)
	if err != nil {
		fmt.Fprintln(os.Stderr, "art:", err)
		os.Exit(1)
	}

	if *optimize {
		if err := optimizeDirs(flag.Args(), *allLossless, lossless, os.Stdout); err != nil {
			fmt.Fprintln(os.Stderr, "art:", err)
			os.Exit(1)
		}
		return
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

// optimizeDirs runs pngopt.OptimizeDir over each folder and prints a summary
// line per folder: files changed out of files looked at, and bytes saved.
func optimizeDirs(dirs []string, lossless bool, list *pngopt.LosslessList, log io.Writer) error {
	for _, dir := range dirs {
		res, err := pngopt.OptimizeDir(dir, lossless, list, log)
		if err != nil {
			return err
		}
		fmt.Fprintf(log, "%s: %d of %d PNGs changed, %d bytes saved\n", dir, res.Changed, res.Files, res.Saved)
	}
	return nil
}
