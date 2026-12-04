package pngopt

import (
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// DirResult counts what OptimizeDir did to one folder.
type DirResult struct {
	// Files is the number of PNGs looked at.
	Files int
	// Changed is the number of PNGs rewritten because they got smaller.
	Changed int
	// Saved is the number of bytes the rewritten PNGs lost together.
	Saved int64
}

// OptimizeDir passes every *.png under root, in any subfolder, through
// Optimize and rewrites the file only when the result is smaller; every
// other file is left alone. A PNG is kept lossless when lossless is set or
// when list matches its slash path relative to root. Each rewritten file is
// named on log (nil discards it). It stops at the first file it cannot read,
// optimise or write and returns an error naming it.
func OptimizeDir(root string, lossless bool, list *LosslessList, log io.Writer) (DirResult, error) {
	if log == nil {
		log = io.Discard
	}
	var res DirResult
	err := filepath.WalkDir(root, func(file string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !d.Type().IsRegular() || !strings.EqualFold(filepath.Ext(file), ".png") {
			return nil
		}
		rel, err := filepath.Rel(root, file)
		if err != nil {
			return err
		}
		data, err := os.ReadFile(file)
		if err != nil {
			return err
		}
		res.Files++
		out, err := Optimize(data, lossless || list.Match(filepath.ToSlash(rel)))
		if err != nil {
			return fmt.Errorf("%s: %w", file, err)
		}
		if len(out) >= len(data) {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		if err := os.WriteFile(file, out, info.Mode().Perm()); err != nil {
			return err
		}
		res.Changed++
		res.Saved += int64(len(data) - len(out))
		fmt.Fprintf(log, "optimised %s: %d -> %d bytes\n", file, len(data), len(out))
		return nil
	})
	return res, err
}
