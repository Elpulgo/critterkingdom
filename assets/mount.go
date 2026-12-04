//go:build packassets

package assets

import (
	"errors"
	"io/fs"
)

// FS holds the game's files. In this build nothing is embedded: FS reads
// from the asset pack given to Mount, and every read fails until then.
var FS fs.FS = unmounted{}

// Mount makes FS read from pack, the bytes of an asset pack written by
// tools/pack, for the rest of the run. Mount it before the first asset is
// loaded. Bytes that are not a pack are an error and leave FS as it was.
func Mount(pack []byte) error {
	files, err := OpenPack(pack)
	if err != nil {
		return err
	}
	FS = files
	return nil
}

// unmounted is FS before Mount: it holds no files.
type unmounted struct{}

func (unmounted) Open(name string) (fs.File, error) {
	return nil, &fs.PathError{Op: "open", Path: name, Err: errors.New("asset pack not mounted (call assets.Mount first)")}
}
