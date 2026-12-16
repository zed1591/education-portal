package realtime

import (
	"testing"
	"time"
)

func TestHubLocalAndRemoteDelivery(t *testing.T) {
	hub := NewHub()
	ch, unsubscribe := hub.Subscribe("u-1")
	defer unsubscribe()

	if count := hub.SubscriberCount("u-1"); count != 1 {
		t.Fatalf("expected 1 subscriber, got %d", count)
	}

	// Local delivery
	hub.Publish("u-1", Event{ID: "not-1", Type: "test", Title: "Hello", Body: "World"})
	select {
	case msg := <-ch:
		if len(msg) == 0 {
			t.Fatal("expected non-empty event payload")
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for local event")
	}

	// Remote publisher relay forwards into DeliverLocal
	hub.SetRemotePublisher(func(userID string, payload []byte) error {
		hub.DeliverLocal(userID, payload)
		return nil
	})
	hub.Publish("u-1", Event{ID: "not-2", Type: "relay", Title: "Cluster", Body: "Broadcast"})
	select {
	case msg := <-ch:
		if len(msg) == 0 {
			t.Fatal("expected relayed event payload")
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for relayed event")
	}

	unsubscribe()
	if count := hub.SubscriberCount("u-1"); count != 0 {
		t.Fatalf("expected 0 subscribers after unsubscribe, got %d", count)
	}
}
