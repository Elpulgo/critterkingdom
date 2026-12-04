//go:build !js || !packassets

package main

// mountAssets does nothing: this build reads the files embedded in the
// assets package.
func mountAssets() {}
