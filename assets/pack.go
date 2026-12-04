package assets

import (
	"archive/zip"
	"bytes"
	"fmt"
	"io/fs"
)

// OpenPack reads an asset pack written by tools/pack, a zip archive of the
// files FS holds, and returns its files. The pack's bytes are read in place,
// so the caller must not change them afterwards. Bytes that are not a zip
// archive are an error.
func OpenPack(pack []byte) (fs.FS, error) {
	r, err := zip.NewReader(bytes.NewReader(pack), int64(len(pack)))
	if err != nil {
		return nil, fmt.Errorf("asset pack: %w", err)
	}
	return r, nil
}
