package assets_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/assets"
)

func TestOpenPack_BytesThatAreNotAPackAreAnError(t *testing.T) {
	for _, tc := range []struct {
		name string
		pack []byte
	}{
		{"nothing", nil},
		{"an HTML error page", []byte("<!doctype html><title>404 Not Found</title>")},
		{"a cut-off zip", []byte("PK\x03\x04\x14\x00\x00\x00\x00\x00")},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := assets.OpenPack(tc.pack); err == nil {
				t.Fatal("OpenPack succeeded")
			}
		})
	}
}
