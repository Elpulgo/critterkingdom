package world

import (
	"fmt"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// heartsSound is the sound effect played when the paw pets the
	// companion.
	heartsSound = "hearts"
	// heartsLift is how far above the companion's feet its hearts burst
	// starts, in world pixels: just over its head.
	heartsLift = 16
	// companionLightRadius is how far the light of a companion whose ability
	// is critter.AbilityLight reaches on dark maps, in world pixels.
	companionLightRadius = 40
	// companionBodyLift raises a companion's light from its feet to the
	// middle of its body, as focusLift does for the critter's lantern.
	companionBodyLift = 8
)

// companion is the befriended critter that walks a step behind the critter:
// its species and the follower that moves it, and, when the scene renders,
// the animator that plays its idle and walk. It has no health and no
// hurt-box on purpose: no enemy or boss hazard can ever act on it.
type companion struct {
	species  *critter.Species
	follower *entity.Follower
	animator *anim.Animator
}

// SetCompanion makes a critter of species sp follow the critter a step
// behind, standing at the critter's feet to begin with; nil sends the
// companion away. Choosing the species already following changes nothing. It
// returns an error, and keeps the companion it had, when the scene renders
// with world art that lacks sp's sprite. A new companion starts its wait
// before the first nip afresh.
func (s *Scene) SetCompanion(sp *critter.Species) error {
	if sp == nil {
		s.companion = nil
		s.nipper.Reset()
		return nil
	}
	if s.companion != nil && s.companion.species.ID == sp.ID {
		return nil
	}
	c := &companion{species: sp, follower: entity.NewFollower(s.player.Pos)}
	if s.scenery != nil {
		art, ok := s.creatureArt[sp.Sprite]
		if !ok {
			return fmt.Errorf("companion %q: missing artwork %q", sp.ID, sp.Sprite)
		}
		c.animator = anim.NewAnimator(art.character)
	}
	s.companion = c
	s.nipper.Reset()
	return nil
}

// CompanionPos returns where the companion's feet are, in world pixels, and
// false when there is no companion.
func (s *Scene) CompanionPos() (geom.Vec, bool) {
	if s.companion == nil {
		return geom.Vec{}, false
	}
	return s.companion.follower.Pos, true
}

// petCompanion starts a burst of hearts above the companion and plays
// heartsSound. The paw calls it only when there is a companion.
func (s *Scene) petCompanion() {
	s.fx.add(burstHearts, s.companion.follower.Pos.Sub(geom.Vec{Y: heartsLift}))
	s.playSound(heartsSound)
}

// companionLight returns the light a companion whose ability is
// critter.AbilityLight gives off, centred on its body, and false when there
// is no companion or it has another ability.
func (s *Scene) companionLight() (Light, bool) {
	c := s.companion
	if c == nil || c.species.Ability != critter.AbilityLight {
		return Light{}, false
	}
	return Light{Pos: c.follower.Pos.Sub(geom.Vec{Y: companionBodyLift}), Radius: companionLightRadius}, true
}

// placeCompanion puts the companion, if any, at the critter's feet with an
// empty trail, as on entering a map or waking from a nap.
func (s *Scene) placeCompanion() {
	if s.companion != nil {
		s.companion.follower.Place(s.player.Pos)
	}
}

// updateCompanion moves the companion, if any, a step behind the critter
// where it stands now, and plays its walk while it moved.
func (s *Scene) updateCompanion(dt float64) {
	c := s.companion
	if c == nil {
		return
	}
	before := c.follower.Pos
	c.follower.Update(s.player.Pos)
	if c.animator != nil {
		c.animator.Update(dt, c.follower.Pos != before)
	}
}

// updateCompanionAssist lets the companion, if any, nip an enemy while the
// critter is awake. The candidates are the live, awake enemies of the map,
// by the centre of their hurt-box; bosses never are. When the scene's nipper
// says a nip is due, the enemy it picks is hit for combat.NipDamage through
// entity.Enemy.Hit, so a nip that takes the last hit point defeats the enemy
// and reports it like a swing does. The nipped enemy pops and hitSound
// plays; a defeated one also poofs and poofSound plays. A nip starts no
// hitstop.
func (s *Scene) updateCompanionAssist() {
	if s.companion == nil || s.health.Napping() {
		return
	}
	s.nipCentres, s.nipEnemies = s.nipCentres[:0], s.nipEnemies[:0]
	for _, e := range s.enemies {
		if e.Defeated() || e.Asleep() {
			continue
		}
		s.nipCentres = append(s.nipCentres, rectCenter(e.HurtBox()))
		s.nipEnemies = append(s.nipEnemies, e)
	}
	i, ok := s.nipper.Step(s.companion.follower.Pos, s.nipCentres)
	if !ok {
		return
	}
	e := s.nipEnemies[i]
	if !e.Hit(combat.NipDamage) {
		return
	}
	s.fx.add(burstPop, rectCenter(e.HurtBox()))
	s.playSound(hitSound)
	if e.Defeated() {
		s.fx.add(burstPoof, rectCenter(e.Box()))
		s.playSound(poofSound)
	}
}

// drawCompanion draws the companion with its species' creature art, posed by
// its animator and mirrored for the side view facing left, over a shadow.
func (s *Scene) drawCompanion() {
	c := s.companion
	art, ok := s.creatureArt[c.species.Sprite]
	if !ok || c.animator == nil {
		panic(fmt.Sprintf("missing companion artwork %q", c.species.Sprite))
	}
	view, mirrored := c.follower.Facing.View()
	poses := c.animator.Pose(view)
	for i := range poses {
		poses[i].Mirrored = mirrored
	}
	pos := c.follower.Pos
	s.pen.ellipse(pos.X, pos.Y, 3.5, 1.4, shadow)
	drawCharacterParts(&s.pen, pos, poses, art.images, faceDefault)
}
