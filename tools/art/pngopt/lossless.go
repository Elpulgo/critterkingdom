package pngopt

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"path"
	"strings"
)

// LosslessList holds the asset paths whose PNGs keep every colour. A nil
// list matches nothing.
type LosslessList struct {
	patterns []string
}

// ReadLosslessList reads a lossless list from a file; see ParseLosslessList.
func ReadLosslessList(file string) (*LosslessList, error) {
	f, err := os.Open(file)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	l, err := ParseLosslessList(f)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", file, err)
	}
	return l, nil
}

// ParseLosslessList reads one asset path or path.Match glob per line,
// slash-separated and relative to the asset root (for example
// sprites/critters/fox/*.png). Blank lines and lines starting with # are
// ignored. A malformed glob is an error naming its line.
func ParseLosslessList(r io.Reader) (*LosslessList, error) {
	l := &LosslessList{}
	sc := bufio.NewScanner(r)
	for n := 1; sc.Scan(); n++ {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		if _, err := path.Match(line, ""); err != nil {
			return nil, fmt.Errorf("line %d: bad pattern %q: %w", n, line, err)
		}
		l.patterns = append(l.patterns, line)
	}
	if err := sc.Err(); err != nil {
		return nil, err
	}
	return l, nil
}

// Match reports whether rel, a slash path relative to the asset root, is listed.
func (l *LosslessList) Match(rel string) bool {
	if l == nil {
		return false
	}
	for _, p := range l.patterns {
		if ok, _ := path.Match(p, rel); ok {
			return true
		}
	}
	return false
}
