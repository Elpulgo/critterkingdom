package avatar

import (
	"image"
	"image/color"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
)

// onePixel returns a 1x1 image holding c.
func onePixel(c color.NRGBA) *image.NRGBA {
	img := image.NewNRGBA(image.Rect(0, 0, 1, 1))
	img.SetNRGBA(0, 0, c)
	return img
}

func pixelOf(t *testing.T, img image.Image) color.NRGBA {
	t.Helper()
	return color.NRGBAModel.Convert(img.At(0, 0)).(color.NRGBA)
}

func TestRecolour_FurAndOutlineTakeTheCoatsColoursWhileEyesAndBellyStay(t *testing.T) {
	tests := []struct {
		name    string
		species string
		coat    string
		in      color.NRGBA
		want    color.NRGBA
	}{
		{name: "fox fur becomes grey fur", species: Fox, coat: "grey", in: color.NRGBA{0xf7, 0x76, 0x22, 0xff}, want: color.NRGBA{0x8b, 0x9b, 0xb4, 0xff}},
		{name: "fox outline becomes grey outline", species: Fox, coat: "grey", in: color.NRGBA{0xbe, 0x4a, 0x2f, 0xff}, want: color.NRGBA{0x5a, 0x69, 0x88, 0xff}},
		{name: "a half-transparent fur pixel keeps its alpha", species: Fox, coat: "grey", in: color.NRGBA{0xf7, 0x76, 0x22, 0x80}, want: color.NRGBA{0x8b, 0x9b, 0xb4, 0x80}},
		// (218,96,40) projects onto the fox's #f77622..#be4a2f segment at
		// t = 2699/5354 ≈ 0.504; that far from #8b9bb4 to #5a6988 is
		// (114.3, 129.8, 157.8), rounded (114, 130, 158).
		{name: "a pixel halfway between fox fur and outline is halfway between grey's", species: Fox, coat: "grey", in: color.NRGBA{218, 96, 40, 0xff}, want: color.NRGBA{114, 130, 158, 0xff}},
		{name: "an export edge pixel next to the outline counts as outline", species: Fox, coat: "grey", in: color.NRGBA{0xbe, 0x4b, 0x2f, 0xff}, want: color.NRGBA{0x5a, 0x69, 0x88, 0xff}},
		// The fox's fur shade #d77643 takes t = 0.42 on the blend: from
		// #8b9bb4 to #5a6988 that is (118.42, 134, 161.52), rounded
		// (118, 134, 162).
		{name: "the fox's fur shade becomes the matching grey shade", species: Fox, coat: "grey", in: color.NRGBA{0xd7, 0x76, 0x43, 0xff}, want: color.NRGBA{118, 134, 162, 0xff}},
		// #d67442, an export edge pixel beside the shade and 32.5 units
		// from the fur-to-outline segment, lies on the shade-to-outline
		// segment at s = 133/2961 ≈ 0.045, so t = 0.42 + 0.045*0.58 ≈ 0.446
		// and grey gives (117.15, 132.7, 160.4), rounded (117, 133, 160).
		{name: "an export edge pixel next to the fox's fur shade counts as the shade", species: Fox, coat: "grey", in: color.NRGBA{0xd6, 0x74, 0x42, 0xff}, want: color.NRGBA{117, 133, 160, 0xff}},
		{name: "the fox's eye colour stays", species: Fox, coat: "pink", in: color.NRGBA{0x18, 0x14, 0x25, 0xff}, want: color.NRGBA{0x18, 0x14, 0x25, 0xff}},
		{name: "the fox's belly cream stays", species: Fox, coat: "pink", in: color.NRGBA{0xea, 0xd4, 0xaa, 0xff}, want: color.NRGBA{0xea, 0xd4, 0xaa, 0xff}},
		{name: "bunny cream fur becomes yellow fur", species: Bunny, coat: "yellow", in: color.NRGBA{0xea, 0xd4, 0xaa, 0xff}, want: color.NRGBA{0xfe, 0xae, 0x34, 0xff}},
		{name: "the hedgehog's dark spine colour stays", species: Hedgehog, coat: "grey", in: color.NRGBA{0x3e, 0x27, 0x31, 0xff}, want: color.NRGBA{0x3e, 0x27, 0x31, 0xff}},
		{name: "the hedgehog's taupe feet stay", species: Hedgehog, coat: "grey", in: color.NRGBA{0xc2, 0x85, 0x69, 0xff}, want: color.NRGBA{0xc2, 0x85, 0x69, 0xff}},
		{name: "hedgehog outline becomes pink outline", species: Hedgehog, coat: "pink", in: color.NRGBA{0x73, 0x3e, 0x39, 0xff}, want: color.NRGBA{0xb5, 0x50, 0x88, 0xff}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := pixelOf(t, Recolour(onePixel(tc.in), tc.species, tc.coat))

			if got != tc.want {
				t.Errorf("Recolour(%v, %s, %s) = %v, want %v", tc.in, tc.species, tc.coat, got, tc.want)
			}
		})
	}
}

// A horse in another coat is that coat's colour all over its body, while
// the flaxen mane and tail hair, the tan muzzle, the hooves and the eyes
// stay as drawn: they are not chestnut.
func TestRecolour_AnotherHorseCoatRecoloursTheBodyButNotTheManeMuzzleHoovesOrEyes(t *testing.T) {
	tests := []struct {
		name string
		coat string
		in   color.NRGBA
		want color.NRGBA
	}{
		{name: "chestnut body becomes grey fur", coat: "grey", in: color.NRGBA{0xbe, 0x4a, 0x2f, 0xff}, want: color.NRGBA{0x8b, 0x9b, 0xb4, 0xff}},
		{name: "chestnut outline becomes yellow outline", coat: "yellow", in: color.NRGBA{0x73, 0x3e, 0x39, 0xff}, want: color.NRGBA{0xd7, 0x76, 0x43, 0xff}},
		{name: "the flaxen mane and tail hair stay", coat: "grey", in: color.NRGBA{0xea, 0xd4, 0xaa, 0xff}, want: color.NRGBA{0xea, 0xd4, 0xaa, 0xff}},
		{name: "the mane's outline stays", coat: "pink", in: color.NRGBA{0xc2, 0x85, 0x69, 0xff}, want: color.NRGBA{0xc2, 0x85, 0x69, 0xff}},
		{name: "the tan muzzle stays", coat: "pink", in: color.NRGBA{0xe4, 0xa6, 0x72, 0xff}, want: color.NRGBA{0xe4, 0xa6, 0x72, 0xff}},
		{name: "the dark hooves and nostrils stay", coat: "grey", in: color.NRGBA{0x3e, 0x27, 0x31, 0xff}, want: color.NRGBA{0x3e, 0x27, 0x31, 0xff}},
		{name: "the eye colour stays", coat: "yellow", in: color.NRGBA{0x18, 0x14, 0x25, 0xff}, want: color.NRGBA{0x18, 0x14, 0x25, 0xff}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := pixelOf(t, Recolour(onePixel(tc.in), Horse, tc.coat))

			if got != tc.want {
				t.Errorf("Recolour(%v, horse, %s) = %v, want %v", tc.in, tc.coat, got, tc.want)
			}
		})
	}
}

// A doll's coat is her outfit: in another coat her blue dress and shoes take
// that coat's colours, while her skin, hair, star clip and eyes stay as
// drawn.
func TestRecolour_AnotherDollCoatRecoloursTheOutfitButKeepsSkinAndHair(t *testing.T) {
	tests := []struct {
		name string
		coat string
		in   color.NRGBA
		want color.NRGBA
	}{
		{name: "the blue dress becomes grey", coat: "grey", in: color.NRGBA{0x00, 0x99, 0xdb, 0xff}, want: color.NRGBA{0x8b, 0x9b, 0xb4, 0xff}},
		{name: "the dress's outline becomes pink's outline", coat: "pink", in: color.NRGBA{0x12, 0x4e, 0x89, 0xff}, want: color.NRGBA{0xb5, 0x50, 0x88, 0xff}},
		{name: "the skin stays", coat: "grey", in: color.NRGBA{0xe8, 0xb7, 0x96, 0xff}, want: color.NRGBA{0xe8, 0xb7, 0x96, 0xff}},
		{name: "the skin's outline stays", coat: "pink", in: color.NRGBA{0xc2, 0x85, 0x69, 0xff}, want: color.NRGBA{0xc2, 0x85, 0x69, 0xff}},
		{name: "the brown hair stays", coat: "yellow", in: color.NRGBA{0x73, 0x3e, 0x39, 0xff}, want: color.NRGBA{0x73, 0x3e, 0x39, 0xff}},
		{name: "the hair's outline stays", coat: "grey", in: color.NRGBA{0x3e, 0x27, 0x31, 0xff}, want: color.NRGBA{0x3e, 0x27, 0x31, 0xff}},
		{name: "the star clip stays", coat: "yellow", in: color.NRGBA{0xfe, 0xe7, 0x61, 0xff}, want: color.NRGBA{0xfe, 0xe7, 0x61, 0xff}},
		{name: "the eye colour stays", coat: "pink", in: color.NRGBA{0x18, 0x14, 0x25, 0xff}, want: color.NRGBA{0x18, 0x14, 0x25, 0xff}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := pixelOf(t, Recolour(onePixel(tc.in), DollStar, tc.coat))

			if got != tc.want {
				t.Errorf("Recolour(%v, doll_star, %s) = %v, want %v", tc.in, tc.coat, got, tc.want)
			}
		})
	}
}

func TestRecolour_TheSpeciesFirstCoatLeavesTheImageUnchanged(t *testing.T) {
	tests := []struct {
		name    string
		species string
		coat    string
	}{
		{name: "fox in orange", species: Fox, coat: "orange"},
		{name: "bunny in cream", species: Bunny, coat: "cream"},
		{name: "hedgehog in brown", species: Hedgehog, coat: "brown"},
		{name: "an unknown coat from an old save", species: Fox, coat: "striped"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			img := image.NewNRGBA(image.Rect(0, 0, 3, 1))
			img.SetNRGBA(0, 0, color.NRGBA{0xf7, 0x76, 0x22, 0xff})
			img.SetNRGBA(1, 0, color.NRGBA{0xea, 0xd4, 0xaa, 0x80})
			img.SetNRGBA(2, 0, color.NRGBA{0xb8, 0x6f, 0x50, 0xff})
			want := append([]uint8(nil), img.Pix...)

			got, ok := Recolour(img, tc.species, tc.coat).(*image.NRGBA)

			if !ok || got.Bounds() != img.Bounds() || string(got.Pix) != string(want) {
				t.Errorf("Recolour(%s, %s) changed the image: got %v, want pixels %v", tc.species, tc.coat, got, want)
			}
		})
	}
}

func TestRecolourParts_SwapsOnlyFurPartImages(t *testing.T) {
	layout, err := anim.ParseLayout([]byte(`{"pxPerWorldPixel": 8, "views": {
		"down": {"parts": [
			{"name": "body", "image": "down_body.png", "w": 1, "h": 1},
			{"name": "head", "image": "down_head.png", "w": 1, "h": 1},
			{"name": "eyes", "image": "down_eyes.png", "w": 1, "h": 1},
			{"name": "eyes_closed", "image": "down_eyes_closed.png", "w": 1, "h": 1},
			{"name": "eyes_happy", "image": "down_eyes_happy.png", "w": 1, "h": 1},
			{"name": "muzzle", "image": "down_muzzle.png", "w": 1, "h": 1},
			{"name": "nose", "image": "down_nose.png", "w": 1, "h": 1}
		]},
		"side": {"parts": [
			{"name": "tail", "image": "side_tail.png", "w": 1, "h": 1}
		]}
	}}`))
	if err != nil {
		t.Fatal(err)
	}
	// Every image is fox fur, so any image that is swapped shows it.
	foxFur := color.NRGBA{0xf7, 0x76, 0x22, 0xff}
	names := []string{"down_body.png", "down_head.png", "side_tail.png", "down_eyes.png", "down_eyes_closed.png", "down_eyes_happy.png", "down_muzzle.png", "down_nose.png"}
	images := make(map[string]image.Image, len(names))
	for _, n := range names {
		images[n] = onePixel(foxFur)
	}

	got := RecolourParts(layout, images, Fox, "grey")

	greyFur := color.NRGBA{0x8b, 0x9b, 0xb4, 0xff}
	for _, n := range []string{"down_body.png", "down_head.png", "side_tail.png"} {
		if c := pixelOf(t, got[n]); c != greyFur {
			t.Errorf("fur part %s = %v, want grey fur %v", n, c, greyFur)
		}
	}
	for _, n := range []string{"down_eyes.png", "down_eyes_closed.png", "down_eyes_happy.png", "down_muzzle.png", "down_nose.png"} {
		if got[n] != images[n] {
			t.Errorf("part %s was swapped, want the original image", n)
		}
	}
	if c := pixelOf(t, images["down_body.png"]); c != foxFur {
		t.Errorf("the loaded body image was changed to %v, want it left as %v", c, foxFur)
	}
}
