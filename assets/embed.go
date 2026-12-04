//go:build !packassets

package assets

import (
	"embed"
	"io/fs"
)

// The directories are embedded without their dot and underscore files, the
// same files tools/pack/packer.Roots puts in the asset pack.
//
//go:embed fonts maps data sprites tiles audio/music audio/sfx critters.json
var embedded embed.FS

// FS holds the game's files, embedded in the binary in this build.
var FS fs.FS = embedded
