package main

import (
	"fmt"
	"log"
	"slices"

	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/save"
)

// languages are the languages the game has string tables for.
var languages = []i18n.Lang{i18n.Swedish, i18n.English}

// openStore returns the store open gives, or, when open fails, an empty
// in-memory store, logging why. The game starts either way: on the title
// with three empty slots when nothing could be opened.
func openStore(open func() (save.Store, error)) save.Store {
	store, err := open()
	if err != nil {
		log.Printf("%v; saves are kept only until the game quits", err)
		return &save.MemoryStore{}
	}
	return store
}

// startLanguage picks the language to start in: the start option (-lang or
// ?lang=) when it is given, else the language saved in the settings, else
// Swedish. A saved language the game has no table for counts as none. A
// start option the game has no table for is returned with an error to log,
// together with the language chosen without it.
func startLanguage(option, saved string) (i18n.Lang, error) {
	fallback := i18n.Swedish
	if lang := i18n.Lang(saved); slices.Contains(languages, lang) {
		fallback = lang
	}
	if option == "" {
		return fallback, nil
	}
	if lang := i18n.Lang(option); slices.Contains(languages, lang) {
		return lang, nil
	}
	return fallback, fmt.Errorf("lang %q: no such language; starting in %s", option, fallback)
}
