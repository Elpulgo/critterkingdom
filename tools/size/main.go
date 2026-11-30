// Command size measures the browser bundle as it goes over the wire: every
// file under the folder gzipped at the best compression. It prints each
// file's gzipped and raw size and the totals, and exits non-zero when the
// gzipped total is over the budget, or when the folder is missing or empty.
// `make web` runs it at the end of every browser build.
//
//	go run ./tools/size [-dir build/web] [-limit 10000000]
package main

import (
	"flag"
	"fmt"
	"os"

	"github.com/Elpulgo/critterkingdom/tools/size/budget"
)

func main() {
	dir := flag.String("dir", "build/web", "browser bundle folder to measure")
	limit := flag.Int64("limit", budget.Limit, "most bytes the bundle may weigh gzipped")
	flag.Parse()
	if flag.NArg() > 0 {
		fmt.Fprintf(os.Stderr, "size: unexpected arguments: %v\n", flag.Args())
		flag.Usage()
		os.Exit(2)
	}

	r, err := budget.Measure(*dir)
	if err != nil {
		fmt.Fprintln(os.Stderr, "size:", err)
		os.Exit(1)
	}
	if err := budget.Print(os.Stdout, r, *limit); err != nil {
		fmt.Fprintln(os.Stderr, "size:", err)
		os.Exit(1)
	}
	if err := budget.Check(r, *limit); err != nil {
		fmt.Fprintf(os.Stderr, "size: %s %v\n", *dir, err)
		os.Exit(1)
	}
}
