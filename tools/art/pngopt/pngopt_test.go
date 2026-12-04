package pngopt_test

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"testing"

	"github.com/Elpulgo/critterkingdom/tools/art/pngopt"
)

// encode writes img as a PNG at the given compression level.
func encode(t *testing.T, img image.Image, level png.CompressionLevel) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := (&png.Encoder{CompressionLevel: level}).Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

// decodeNRGBA decodes a PNG into 8-bit non-premultiplied pixels.
func decodeNRGBA(t *testing.T, data []byte) *image.NRGBA {
	t.Helper()
	img, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		t.Fatalf("decode output: %v", err)
	}
	b := img.Bounds()
	out := image.NewNRGBA(b)
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			out.SetNRGBA(x, y, color.NRGBAModel.Convert(img.At(x, y)).(color.NRGBA))
		}
	}
	return out
}

func colourCount(img *image.NRGBA) int {
	seen := map[color.NRGBA]bool{}
	b := img.Bounds()
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			seen[img.NRGBAAt(x, y)] = true
		}
	}
	return len(seen)
}

// softBlob is a 120 by 90 colour gradient (thousands of colours) whose
// alpha is 255 in the middle, fades over a soft edge and is 0 in the corners.
func softBlob() *image.NRGBA {
	img := image.NewNRGBA(image.Rect(0, 0, 120, 90))
	for y := 0; y < 90; y++ {
		for x := 0; x < 120; x++ {
			dx, dy := x-60, y-45
			d := dx*dx + dy*dy
			var a uint8
			switch {
			case d < 30*30:
				a = 255
			case d < 50*50:
				a = uint8(255 - (d-900)*254/1600)
			}
			img.SetNRGBA(x, y, color.NRGBA{R: uint8(x * 2), G: uint8(y * 2), B: uint8(x + y), A: a})
		}
	}
	return img
}

func TestOptimize_ImageWithThousandsOfColours_IsReducedTo256_KeepingSizeAndTransparency(t *testing.T) {
	in := softBlob()
	if n := colourCount(in); n < 5000 {
		t.Fatalf("test image has %d colours, want thousands", n)
	}
	data := encode(t, in, png.NoCompression)

	got, err := pngopt.Optimize(data, false)
	if err != nil {
		t.Fatalf("Optimize: %v", err)
	}
	if len(got) > len(data) {
		t.Errorf("output is %d bytes, input %d; want no more than the input", len(got), len(data))
	}
	out := decodeNRGBA(t, got)
	if out.Bounds() != in.Bounds() {
		t.Fatalf("bounds = %v, want %v", out.Bounds(), in.Bounds())
	}
	if n := colourCount(out); n > 256 {
		t.Errorf("output has %d colours, want at most 256", n)
	}
	for y := 0; y < 90; y++ {
		for x := 0; x < 120; x++ {
			a, b := in.NRGBAAt(x, y).A, out.NRGBAAt(x, y).A
			if (a == 0) != (b == 0) || (a == 255) != (b == 255) {
				t.Fatalf("pixel (%d,%d) alpha %d became %d; fully transparent and fully opaque must stay so", x, y, a, b)
			}
		}
	}
}

func TestOptimize_ImageWithAtMost256Colours_KeepsItsExactPixels(t *testing.T) {
	// 200 colours, transparent pixels with differing RGB among them.
	in := image.NewNRGBA(image.Rect(0, 0, 40, 50))
	for y := 0; y < 50; y++ {
		for x := 0; x < 40; x++ {
			i := (x + y*40) % 200
			in.SetNRGBA(x, y, color.NRGBA{R: uint8(i), G: uint8(255 - i), B: uint8(i * 3), A: uint8(i % 4 * 85)})
		}
	}
	data := encode(t, in, png.NoCompression)

	got, err := pngopt.Optimize(data, false)
	if err != nil {
		t.Fatalf("Optimize: %v", err)
	}
	if len(got) >= len(data) {
		t.Errorf("output is %d bytes, input stored uncompressed %d; want smaller", len(got), len(data))
	}
	if out := decodeNRGBA(t, got); !bytes.Equal(out.Pix, in.Pix) || out.Bounds() != in.Bounds() {
		t.Error("pixels changed; an image with at most 256 colours must come back identical")
	}
}

func TestOptimize_InputThatCannotShrink_ComesBackByteForByte(t *testing.T) {
	// A greyscale PNG: a palette adds a colour table and RGB triples the
	// pixel data, so neither re-encoding is smaller.
	in := image.NewGray(image.Rect(0, 0, 64, 64))
	for y := 0; y < 64; y++ {
		for x := 0; x < 64; x++ {
			in.SetGray(x, y, color.Gray{Y: uint8(x*3 + y)})
		}
	}
	data := encode(t, in, png.BestCompression)

	got, err := pngopt.Optimize(data, false)
	if err != nil {
		t.Fatalf("Optimize: %v", err)
	}
	if !bytes.Equal(got, data) {
		t.Errorf("output is %d bytes, input %d; want the input back byte-for-byte", len(got), len(data))
	}
}

func TestOptimize_LosslessMode_KeepsEveryColour(t *testing.T) {
	in := softBlob()
	data := encode(t, in, png.NoCompression)

	got, err := pngopt.Optimize(data, true)
	if err != nil {
		t.Fatalf("Optimize: %v", err)
	}
	if len(got) > len(data) {
		t.Errorf("output is %d bytes, input %d; want no more than the input", len(got), len(data))
	}
	if out := decodeNRGBA(t, got); !bytes.Equal(out.Pix, in.Pix) || out.Bounds() != in.Bounds() {
		t.Error("pixels changed in lossless mode")
	}
}

func TestOptimize_BytesThatAreNotAPNG_AreAnError(t *testing.T) {
	if _, err := pngopt.Optimize([]byte("png of page"), false); err == nil {
		t.Error("Optimize returned no error for bytes that are not a PNG")
	}
}
