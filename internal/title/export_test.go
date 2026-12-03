package title

import "github.com/Elpulgo/critterkingdom/internal/geom"

// Label sizes the title draws a species' name with, in CSS pixels, so the
// title_test package can measure the names the way the title draws them.
const (
	LabelWeight         = labelWeight
	MinSpeciesLabelSize = minSpeciesLabelSize
)

// SpeciesLabelArea returns the strip a species button at r draws its name
// in, at unit u.
func SpeciesLabelArea(r geom.Rect, u float64) geom.Rect {
	_, label := speciesSplit(r.Inset(inset*u), u)
	return label
}
