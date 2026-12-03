package combat

import "slices"

// Weapon ids the inventory can hold.
const (
	// WeaponStick is the stick the critter starts with.
	WeaponStick = "stick"
	// WeaponSturdyStick is the Sturdy Stick, the Glow Cave's reward.
	WeaponSturdyStick = "sturdy_stick"
	// WeaponSparkleWand is the Sparkle Wand, which shoots a slow sparkle
	// instead of hitting with the swing.
	WeaponSparkleWand = "sparkle_wand"
)

// weaponDamage is how many hit points a swing of each known weapon takes off
// an enemy.
var weaponDamage = map[string]int{
	WeaponStick:       1,
	WeaponSturdyStick: 2,
	WeaponSparkleWand: 2,
}

// WeaponDamage returns how many hit points a swing of the weapon id takes off
// each enemy it hits. No weapon ("") and an id it does not know, such as one
// from an older or newer save, swing for 1 like the stick, so a swing is never
// useless.
func WeaponDamage(id string) int {
	if d, ok := weaponDamage[id]; ok {
		return d
	}
	return 1
}

// KnownWeapon reports whether id is a weapon combat gives its own damage,
// such as WeaponStick, WeaponSturdyStick or WeaponSparkleWand.
func KnownWeapon(id string) bool {
	_, ok := weaponDamage[id]
	return ok
}

// ShootsSparkle reports whether a swing of the weapon id shoots a sparkle
// instead of hitting with the swing itself. Only the Sparkle Wand does; no
// weapon ("") and an id combat does not know swing like the stick.
func ShootsSparkle(id string) bool {
	return id == WeaponSparkleWand
}

// weaponOrder is the order the weapons come in, oldest first: Stick, Sturdy
// Stick, Sparkle Wand. The newest one owned is always the one in use.
var weaponOrder = []string{WeaponStick, WeaponSturdyStick, WeaponSparkleWand}

// WeaponInUse returns the weapon in use among the owned weapon ids: the
// newest in the weapon order (Stick, Sturdy Stick, Sparkle Wand), whatever
// order they were granted in, so a later reward never swaps back to an older
// weapon. An id combat does not know, such as one from a newer save, ranks
// below the stick, and among several such ids the last owned wins. It returns
// "" when owned is empty.
func WeaponInUse(owned []string) string {
	inUse, rank := "", -2
	for _, id := range owned {
		if r := slices.Index(weaponOrder, id); r >= rank {
			inUse, rank = id, r
		}
	}
	return inUse
}
