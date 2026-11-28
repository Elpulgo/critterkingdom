package save

import (
	"fmt"
	"slices"
)

// MemoryStore keeps saves in memory only, so they are gone when the game
// quits. The game falls back to it when DefaultStore fails, for example in
// a private browser window, so it can still start. The zero value is ready
// to use. It is not safe for concurrent use.
type MemoryStore struct {
	saves map[string][]byte
}

// Load returns a copy of the bytes saved under key. It returns an error
// wrapping ErrInvalidKey for a bad key and ErrNotFound when nothing is saved
// there.
func (s *MemoryStore) Load(key string) ([]byte, error) {
	if !validKey(key) {
		return nil, fmt.Errorf("load %q: %w", key, ErrInvalidKey)
	}
	data, ok := s.saves[key]
	if !ok {
		return nil, fmt.Errorf("load %q: %w", key, ErrNotFound)
	}
	return slices.Clone(data), nil
}

// Save keeps a copy of data under key, replacing any earlier save. It
// returns an error wrapping ErrInvalidKey for a bad key.
func (s *MemoryStore) Save(key string, data []byte) error {
	if !validKey(key) {
		return fmt.Errorf("save %q: %w", key, ErrInvalidKey)
	}
	if s.saves == nil {
		s.saves = make(map[string][]byte)
	}
	s.saves[key] = slices.Clone(data)
	return nil
}
