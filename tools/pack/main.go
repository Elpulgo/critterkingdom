// Command pack writes the asset pack, build/web/assets.pack for `make web`:
// the files the assets package embeds (see tools/pack/packer.Roots), as a
// stored zip archive that the browser build mounts with assets.Mount instead
// of embedding them in main.wasm. Two runs over the same files write the same
// bytes.
//
//	go run ./tools/pack [-src assets] -out build/web/assets.pack
package main

import (
	"bytes"
	"flag"
	"fmt"
	"os"

	"github.com/Elpulgo/critterkingdom/tools/pack/packer"
)

func main() {
	src := flag.String("src", "assets", "assets folder to pack")
	out := flag.String("out", "", "pack file to write")
	flag.Parse()
	if *out == "" || flag.NArg() > 0 {
		fmt.Fprintln(os.Stderr, "pack: -out is required and takes no other arguments")
		flag.Usage()
		os.Exit(2)
	}

	var buf bytes.Buffer
	n, err := packer.Write(&buf, os.DirFS(*src))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	if err := os.WriteFile(*out, buf.Bytes(), 0o644); err != nil {
		fmt.Fprintln(os.Stderr, "pack:", err)
		os.Exit(1)
	}
	fmt.Printf("%s: %d files, %d bytes\n", *out, n, buf.Len())
}
