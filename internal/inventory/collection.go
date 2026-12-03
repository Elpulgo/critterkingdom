package inventory

import "slices"

// Stickers, companion and weapons are opaque ids: the inventory does not check
// them against a catalog. Sticker ids come from critter, enemy and quest data,
// and weapon stats belong to combat.

// UnlockSticker adds the sticker id to the sticker book. It returns true only
// when the sticker is new, so callers can fire the fanfare and autosave once.
func (inv *Inventory) UnlockSticker(id string) bool {
	if inv.HasSticker(id) {
		return false
	}
	inv.stickers = append(inv.stickers, id)
	return true
}

// HasSticker reports whether the sticker id is unlocked.
func (inv *Inventory) HasSticker(id string) bool {
	return slices.Contains(inv.stickers, id)
}

// Stickers returns the unlocked sticker ids in unlock order.
func (inv *Inventory) Stickers() []string {
	return slices.Clone(inv.stickers)
}

// SetCompanion makes the critter id the companion, replacing any earlier one.
// Whether the critter is befriended is for the caller to decide.
func (inv *Inventory) SetCompanion(id string) {
	inv.companion = id
}

// ClearCompanion leaves the player without a companion.
func (inv *Inventory) ClearCompanion() {
	inv.companion = ""
}

// Companion returns the chosen companion's id, and false when there is none.
func (inv *Inventory) Companion() (string, bool) {
	return inv.companion, inv.companion != ""
}

// GrantWeapon gives the player the weapon id, after the ones already owned; a
// weapon already owned changes nothing. Which owned weapon is in use is
// combat's rule (combat.WeaponInUse of Weapons), not the inventory's.
func (inv *Inventory) GrantWeapon(id string) {
	if inv.HasWeapon(id) {
		return
	}
	inv.weapons = append(inv.weapons, id)
}

// HasWeapon reports whether the player owns the weapon id.
func (inv *Inventory) HasWeapon(id string) bool {
	return slices.Contains(inv.weapons, id)
}

// Weapons returns the owned weapon ids in the order they were granted.
func (inv *Inventory) Weapons() []string {
	return slices.Clone(inv.weapons)
}

// Weapon returns the weapon granted last, and false when the player owns
// none. The weapon in use is combat.WeaponInUse of Weapons, which differs
// when an older weapon was granted after a newer one.
func (inv *Inventory) Weapon() (string, bool) {
	if len(inv.weapons) == 0 {
		return "", false
	}
	return inv.weapons[len(inv.weapons)-1], true
}
