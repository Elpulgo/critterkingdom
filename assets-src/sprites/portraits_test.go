package sprites_test

import (
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"
)

// portraitFaces are the faces every speaking character has a portrait for,
// named after the dialogue format's face values. A portrait is drawn at
// portraits/<character id>_<face>.svg.
var portraitFaces = []string{"neutral", "happy", "sad"}

// portraitFaceGroups are the ids of the groups a portrait swaps between its
// faces; everything outside them is the same in all three files.
var portraitFaceGroups = []string{"eyes", "mouth"}

// portraitOutline reads a portrait SVG and returns what it draws outside its
// eyes and mouth groups, one token per element start, element end and
// non-blank text, with attributes in name order. Comments, processing
// instructions and whitespace are left out, since they draw nothing. found
// reports which face groups (<g id="eyes"> and <g id="mouth">) the file has.
func portraitOutline(r io.Reader) (outline []string, found map[string]bool, err error) {
	isFaceGroup := make(map[string]bool, len(portraitFaceGroups))
	for _, id := range portraitFaceGroups {
		isFaceGroup[id] = true
	}
	found = make(map[string]bool)
	dec := xml.NewDecoder(r)
	skipDepth := 0 // > 0 while inside a face group
	for {
		tok, err := dec.Token()
		if errors.Is(err, io.EOF) {
			return outline, found, nil
		}
		if err != nil {
			return nil, nil, fmt.Errorf("decode svg: %w", err)
		}
		switch t := tok.(type) {
		case xml.StartElement:
			if skipDepth > 0 {
				skipDepth++
				continue
			}
			attrs := make([]string, 0, len(t.Attr))
			id := ""
			for _, a := range t.Attr {
				if a.Name.Space == "" && a.Name.Local == "id" {
					id = a.Value
				}
				name := a.Name.Local
				if a.Name.Space != "" {
					name = a.Name.Space + ":" + name
				}
				attrs = append(attrs, fmt.Sprintf("%s=%q", name, a.Value))
			}
			if t.Name.Local == "g" && isFaceGroup[id] {
				found[id] = true
				skipDepth = 1
				continue
			}
			sort.Strings(attrs)
			outline = append(outline, "<"+t.Name.Local+" "+strings.Join(attrs, " ")+">")
		case xml.EndElement:
			if skipDepth > 0 {
				skipDepth--
				continue
			}
			outline = append(outline, "</"+t.Name.Local+">")
		case xml.CharData:
			if text := strings.TrimSpace(string(t)); skipDepth == 0 && text != "" {
				outline = append(outline, text)
			}
		}
	}
}

// portraitProblems checks every portrait in dir: each file is named
// <character id>_<face>.svg, each character has all three faces, each face
// has its eyes and mouth groups, and a character's faces draw the same thing
// outside those groups. It returns one problem per finding.
func portraitProblems(dir string) ([]string, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	var problems []string
	faces := make(map[string]map[string]bool) // character id -> faces present
	var characters []string
	for _, e := range entries {
		name := e.Name()
		if e.IsDir() || !strings.EqualFold(filepath.Ext(name), ".svg") {
			continue
		}
		base := strings.TrimSuffix(name, filepath.Ext(name))
		id, face, ok := "", "", false
		for _, f := range portraitFaces {
			if c, cut := strings.CutSuffix(base, "_"+f); cut && c != "" {
				id, face, ok = c, f, true
				break
			}
		}
		if !ok {
			problems = append(problems, fmt.Sprintf("%s: want a name <character id>_<face>.svg with face one of %s", name, strings.Join(portraitFaces, ", ")))
			continue
		}
		if faces[id] == nil {
			faces[id] = make(map[string]bool)
			characters = append(characters, id)
		}
		faces[id][face] = true
	}

	sort.Strings(characters)
	for _, id := range characters {
		var first string
		var firstOutline []string
		for _, face := range portraitFaces {
			name := id + "_" + face + ".svg"
			if !faces[id][face] {
				problems = append(problems, fmt.Sprintf("%s has no %s face: %s is missing", id, face, name))
				continue
			}
			f, err := os.Open(filepath.Join(dir, name))
			if err != nil {
				return nil, err
			}
			outline, found, err := portraitOutline(f)
			f.Close()
			if err != nil {
				return nil, fmt.Errorf("%s: %w", name, err)
			}
			for _, g := range portraitFaceGroups {
				if !found[g] {
					problems = append(problems, fmt.Sprintf("%s has no <g id=%q> group; the faces swap only the eyes and mouth groups", name, g))
				}
			}
			if first == "" {
				first, firstOutline = name, outline
				continue
			}
			if diff := firstDifference(firstOutline, outline); diff != "" {
				problems = append(problems, fmt.Sprintf("%s differs from %s outside the eyes and mouth groups: %s", name, first, diff))
			}
		}
	}
	return problems, nil
}

// firstDifference describes where outline b first departs from outline a, or
// returns "" when they are the same.
func firstDifference(a, b []string) string {
	for i := 0; i < len(a) && i < len(b); i++ {
		if a[i] != b[i] {
			return fmt.Sprintf("%s instead of %s", b[i], a[i])
		}
	}
	switch {
	case len(b) > len(a):
		return fmt.Sprintf("extra %s", b[len(a)])
	case len(a) > len(b):
		return fmt.Sprintf("missing %s", a[len(b)])
	}
	return ""
}

func TestPortraits_EachCharactersThreeFacesDifferOnlyInEyesAndMouth(t *testing.T) {
	problems, err := portraitProblems("portraits")
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range problems {
		t.Error(p)
	}
}

func TestPortraits_ABrokenPortraitSetIsRejected(t *testing.T) {
	const (
		card   = `<rect x="0" y="0" width="320" height="320" rx="36" fill="#e8b796"/>`
		head   = `<g id="head"><ellipse cx="160" cy="168" rx="92" ry="76" fill="#f77622" stroke="#be4a2f" stroke-width="8"/></g>`
		eyes   = `<g id="eyes"><ellipse cx="118" cy="166" rx="15" ry="19" fill="#181425"/></g>`
		mouth  = `<g id="mouth"><path d="M 142 204 Q 160 220 178 204" fill="none" stroke="#3e2731" stroke-width="8"/></g>`
		smile  = `<g id="mouth"><path d="M 140 200 C 144 228 176 228 180 200 Z" fill="#3e2731"/></g>`
		closed = `<g id="eyes"><path d="M 104 174 Q 119 152 135 174" fill="none" stroke="#3e2731" stroke-width="8"/></g>`
	)
	portrait := func(comment string, parts ...string) string {
		return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">` +
			`<!-- ` + comment + ` -->` + strings.Join(parts, "\n") + `</svg>`
	}
	// A well-formed set: the faces differ in their eyes and mouth groups and
	// in comments, never in what they draw elsewhere.
	good := map[string]string{
		"fox_neutral.svg": portrait("neutral", card, head, eyes, mouth),
		"fox_happy.svg":   portrait("happy", card, head, closed, smile),
		"fox_sad.svg":     portrait("sad", card, head, eyes, smile),
	}

	tests := []struct {
		name  string
		edit  func(files map[string]string)
		wants []string // substrings, one per expected problem
	}{
		{
			name: "faces that differ only inside the eyes and mouth groups pass",
			edit: func(map[string]string) {},
		},
		{
			name:  "a character missing its sad face is rejected",
			edit:  func(files map[string]string) { delete(files, "fox_sad.svg") },
			wants: []string{"fox has no sad face"},
		},
		{
			name: "a face without an eyes group is rejected",
			edit: func(files map[string]string) {
				files["fox_happy.svg"] = portrait("happy", card, head, smile)
			},
			wants: []string{`fox_happy.svg has no <g id="eyes"> group`},
		},
		{
			name:  "a face without a mouth group is rejected",
			edit:  func(files map[string]string) { files["fox_sad.svg"] = portrait("sad", card, head, eyes) },
			wants: []string{`fox_sad.svg has no <g id="mouth"> group`},
		},
		{
			name: "a face whose head colour drifted is rejected",
			edit: func(files map[string]string) {
				files["fox_happy.svg"] = portrait("happy", card, strings.Replace(head, "#f77622", "#feae34", 1), closed, smile)
			},
			wants: []string{"fox_happy.svg differs from fox_neutral.svg outside the eyes and mouth groups"},
		},
		{
			name: "a face with an extra shape outside the groups is rejected",
			edit: func(files map[string]string) {
				files["fox_sad.svg"] = portrait("sad", card, head, eyes, smile, `<circle cx="210" cy="200" r="6" fill="#2ce8f5"/>`)
			},
			wants: []string{"fox_sad.svg differs from fox_neutral.svg outside the eyes and mouth groups"},
		},
		{
			name: "a portrait with a face name the dialogue does not use is rejected",
			edit: func(files map[string]string) {
				files["fox_angry.svg"] = portrait("angry", card, head, eyes, mouth)
			},
			wants: []string{"fox_angry.svg: want a name <character id>_<face>.svg"},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			files := make(map[string]string, len(good))
			for name, svg := range good {
				files[name] = svg
			}
			tc.edit(files)
			dir := t.TempDir()
			for name, svg := range files {
				if err := os.WriteFile(filepath.Join(dir, name), []byte(svg), 0o644); err != nil {
					t.Fatal(err)
				}
			}

			problems, err := portraitProblems(dir)
			if err != nil {
				t.Fatal(err)
			}

			if len(problems) != len(tc.wants) {
				t.Fatalf("problems = %q, want %d problem(s) containing %q", problems, len(tc.wants), tc.wants)
			}
			for i, want := range tc.wants {
				if !strings.Contains(problems[i], want) {
					t.Errorf("problem %d = %q, want it to contain %q", i, problems[i], want)
				}
			}
		})
	}
}
