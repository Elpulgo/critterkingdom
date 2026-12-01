// Package budget measures how many bytes a browser bundle sends over the
// wire, each file gzipped at the best compression, and checks the total
// against a size budget.
package budget

import (
	"compress/gzip"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
)

// Limit is the most the browser bundle may weigh over the wire, in bytes of
// gzip at BestCompression summed over every file.
const Limit = 10_000_000

// File is one file of a bundle.
type File struct {
	// Path is the file's path relative to the bundle folder, with slashes.
	Path string
	// Raw is the file's size on disk in bytes.
	Raw int64
	// Gzip is the file's size in bytes once gzipped at BestCompression.
	Gzip int64
}

// Report is the measured size of a bundle.
type Report struct {
	// Files lists every regular file under the bundle folder in lexical
	// order of their paths.
	Files []File
	// Raw and Gzip are the sums of the files' Raw and Gzip sizes.
	Raw, Gzip int64
}

// Measure gzips every regular file under dir, walking into subfolders, and
// reports the sizes. A missing folder, a path that is not a folder, or a
// folder with no files is an error: an empty bundle is a broken build, not
// a small one.
func Measure(dir string) (Report, error) {
	info, err := os.Stat(dir)
	if err != nil {
		return Report{}, fmt.Errorf("bundle folder: %w", err)
	}
	if !info.IsDir() {
		return Report{}, fmt.Errorf("bundle folder %s is not a folder", dir)
	}

	var r Report
	err = filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil || !d.Type().IsRegular() {
			return err
		}
		rel, err := filepath.Rel(dir, p)
		if err != nil {
			return err
		}
		f, err := measureFile(p)
		if err != nil {
			return err
		}
		f.Path = filepath.ToSlash(rel)
		r.Files = append(r.Files, f)
		r.Raw += f.Raw
		r.Gzip += f.Gzip
		return nil
	})
	if err != nil {
		return Report{}, err
	}
	if len(r.Files) == 0 {
		return Report{}, fmt.Errorf("bundle folder %s has no files", dir)
	}
	return r, nil
}

// measureFile returns the raw and gzipped sizes of the file at p.
func measureFile(p string) (File, error) {
	in, err := os.Open(p)
	if err != nil {
		return File{}, err
	}
	defer in.Close()

	var out countingWriter
	zw, err := gzip.NewWriterLevel(&out, gzip.BestCompression)
	if err != nil {
		return File{}, err
	}
	raw, err := io.Copy(zw, in)
	if err != nil {
		return File{}, fmt.Errorf("gzip %s: %w", p, err)
	}
	if err := zw.Close(); err != nil {
		return File{}, fmt.Errorf("gzip %s: %w", p, err)
	}
	return File{Raw: raw, Gzip: out.n}, nil
}

// countingWriter counts the bytes written to it and keeps none of them.
type countingWriter struct{ n int64 }

func (w *countingWriter) Write(p []byte) (int, error) {
	w.n += int64(len(p))
	return len(p), nil
}

// ErrOverBudget is wrapped by the error Check returns for a bundle over its
// budget.
var ErrOverBudget = errors.New("over budget")

// Check returns an error naming the gzipped total and the budget when the
// report's gzipped total is more than limit bytes, and nil otherwise. A
// total equal to the limit is within budget.
func Check(r Report, limit int64) error {
	if r.Gzip > limit {
		return fmt.Errorf("bundle is %d bytes gzipped, %w of %d bytes by %d bytes",
			r.Gzip, ErrOverBudget, limit, r.Gzip-limit)
	}
	return nil
}

// Print writes one line per file with its gzipped and raw sizes, then the
// totals against the budget of limit bytes.
func Print(w io.Writer, r Report, limit int64) error {
	for _, f := range r.Files {
		if _, err := fmt.Fprintf(w, "%12d  %12d  %s\n", f.Gzip, f.Raw, f.Path); err != nil {
			return err
		}
	}
	_, err := fmt.Fprintf(w, "%12d  %12d  total (gzip, raw), budget %d bytes gzipped, %.1f%% used\n",
		r.Gzip, r.Raw, limit, 100*float64(r.Gzip)/float64(limit))
	return err
}
