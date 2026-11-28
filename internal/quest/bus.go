package quest

// Bus carries game events from the systems that see them happen (the world,
// the talker) to whoever listens, such as the quest Log. Delivery is
// synchronous: Publish calls every subscriber, in subscription order, before
// it returns. The game runs one tick at a time on one goroutine, so the bus
// has no queue and no locking.
type Bus struct {
	subs []func(Event)
}

// NewBus returns a bus with no subscribers.
func NewBus() *Bus {
	return &Bus{}
}

// Subscribe adds fn to the subscribers; it is called for every event
// published from now on, after the subscribers added before it.
func (b *Bus) Subscribe(fn func(Event)) {
	b.subs = append(b.subs, fn)
}

// Publish hands e to every subscriber, in subscription order, and returns
// once all of them have.
func (b *Bus) Publish(e Event) {
	for _, fn := range b.subs {
		fn(e)
	}
}
